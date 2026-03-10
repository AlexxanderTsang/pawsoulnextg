/**
 * Veterinarian Access Service
 * Manages veterinarian access to pet health data with owner consent
 */

import { v4 as uuidv4 } from 'uuid';
import { DatabaseService } from './database';
import { AdminAuthService } from './admin-auth';

export type ConsentStatus = 'pending' | 'granted' | 'denied' | 'expired' | 'revoked';

export interface VeterinarianAccess {
  id: string;
  vetId: string;
  petId: string;
  ownerId: string;
  accessGrantedAt: Date | null;
  accessExpiresAt: Date | null;
  consentStatus: ConsentStatus;
  consentRequestedAt: Date;
  consentRespondedAt: Date | null;
  accessLog: VeterinarianAccessLog[];
}

export interface VeterinarianAccessLog {
  id: string;
  accessId: string;
  vetId: string;
  timestamp: Date;
  action: string;
  dataAccessed: string[];
  ipAddress?: string;
}

export interface ConsentRequest {
  vetId: string;
  petId: string;
  ownerId: string;
  requestMessage?: string;
  accessDurationDays?: number; // Default 90 days
}

export interface ConsentResponse {
  accessId: string;
  approved: boolean;
  reason?: string;
}

export interface VeterinarianProfile {
  vetId: string;
  email: string;
  licenseNumber?: string;
  clinicName?: string;
  specialization?: string;
}

export class VeterinarianAccessService {
  private db: DatabaseService;
  private adminAuthService: AdminAuthService;
  private readonly defaultAccessDurationDays = 90;

  constructor(db: DatabaseService, adminAuthService: AdminAuthService) {
    this.db = db;
    this.adminAuthService = adminAuthService;
  }

  /**
   * Request access to pet health data
   */
  async requestAccess(request: ConsentRequest): Promise<VeterinarianAccess> {
    // Verify veterinarian exists and has correct role
    const vet = await this.adminAuthService.getAdminById(request.vetId);
    if (!vet) {
      throw new Error('Veterinarian not found');
    }

    if (vet.role !== 'veterinarian') {
      throw new Error('User is not a veterinarian');
    }

    // Verify pet exists and belongs to owner
    const pet = await this.db.get('SELECT * FROM pets WHERE id = ? AND user_id = ?', [
      request.petId,
      request.ownerId
    ]);

    if (!pet) {
      throw new Error('Pet not found or does not belong to owner');
    }

    // Check for existing active access
    const existingAccess = await this.db.get(`
      SELECT * FROM veterinarian_access 
      WHERE vet_id = ? AND pet_id = ? AND consent_status IN ('pending', 'granted')
    `, [request.vetId, request.petId]);

    if (existingAccess) {
      throw new Error('Access request already exists for this veterinarian and pet');
    }

    // Create access request
    const accessId = uuidv4();
    const now = new Date().toISOString();

    await this.db.run(`
      INSERT INTO veterinarian_access (
        id, vet_id, pet_id, owner_id, consent_status, 
        consent_requested_at, request_message, access_duration_days, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      accessId,
      request.vetId,
      request.petId,
      request.ownerId,
      'pending',
      now,
      request.requestMessage || null,
      request.accessDurationDays || this.defaultAccessDurationDays,
      now
    ]);

    // Log audit trail
    await this.adminAuthService.logAuditAction(
      request.vetId,
      'request_access',
      'veterinarian_access',
      accessId,
      { petId: request.petId, ownerId: request.ownerId }
    );

    return await this.getAccessById(accessId);
  }

  /**
   * Respond to access request (owner grants or denies)
   */
  async respondToAccessRequest(
    accessId: string,
    ownerId: string,
    response: ConsentResponse
  ): Promise<VeterinarianAccess> {
    const access = await this.db.get('SELECT * FROM veterinarian_access WHERE id = ?', [accessId]);

    if (!access) {
      throw new Error('Access request not found');
    }

    if (access.owner_id !== ownerId) {
      throw new Error('Only the pet owner can respond to this access request');
    }

    if (access.consent_status !== 'pending') {
      throw new Error('Access request has already been responded to');
    }

    const now = new Date().toISOString();
    const newStatus: ConsentStatus = response.approved ? 'granted' : 'denied';

    let accessGrantedAt = null;
    let accessExpiresAt = null;

    if (response.approved) {
      accessGrantedAt = now;
      const expiresDate = new Date();
      expiresDate.setDate(expiresDate.getDate() + access.access_duration_days);
      accessExpiresAt = expiresDate.toISOString();
    }

    await this.db.run(`
      UPDATE veterinarian_access 
      SET consent_status = ?, 
          consent_responded_at = ?,
          access_granted_at = ?,
          access_expires_at = ?,
          response_reason = ?
      WHERE id = ?
    `, [newStatus, now, accessGrantedAt, accessExpiresAt, response.reason || null, accessId]);

    // Log audit trail
    await this.adminAuthService.logAuditAction(
      ownerId,
      response.approved ? 'grant_access' : 'deny_access',
      'veterinarian_access',
      accessId,
      { vetId: access.vet_id, petId: access.pet_id, reason: response.reason }
    );

    return await this.getAccessById(accessId);
  }

  /**
   * Revoke access (owner can revoke at any time)
   */
  async revokeAccess(accessId: string, ownerId: string, reason?: string): Promise<void> {
    const access = await this.db.get('SELECT * FROM veterinarian_access WHERE id = ?', [accessId]);

    if (!access) {
      throw new Error('Access not found');
    }

    if (access.owner_id !== ownerId) {
      throw new Error('Only the pet owner can revoke access');
    }

    if (access.consent_status !== 'granted') {
      throw new Error('Access is not currently granted');
    }

    const now = new Date().toISOString();

    await this.db.run(`
      UPDATE veterinarian_access 
      SET consent_status = 'revoked', 
          access_revoked_at = ?,
          revocation_reason = ?
      WHERE id = ?
    `, [now, reason || null, accessId]);

    // Log audit trail
    await this.adminAuthService.logAuditAction(
      ownerId,
      'revoke_access',
      'veterinarian_access',
      accessId,
      { vetId: access.vet_id, petId: access.pet_id, reason }
    );
  }

  /**
   * Check if veterinarian has active access to pet data
   */
  async hasActiveAccess(vetId: string, petId: string): Promise<boolean> {
    const access = await this.db.get(`
      SELECT * FROM veterinarian_access 
      WHERE vet_id = ? AND pet_id = ? AND consent_status = 'granted'
    `, [vetId, petId]);

    if (!access) {
      return false;
    }

    // Check if access has expired
    if (access.access_expires_at) {
      const expiresAt = new Date(access.access_expires_at);
      if (expiresAt < new Date()) {
        // Mark as expired
        await this.db.run(`
          UPDATE veterinarian_access 
          SET consent_status = 'expired' 
          WHERE id = ?
        `, [access.id]);
        return false;
      }
    }

    return true;
  }

  /**
   * Log veterinarian data access
   */
  async logDataAccess(
    vetId: string,
    petId: string,
    action: string,
    dataAccessed: string[],
    ipAddress?: string
  ): Promise<void> {
    // Verify active access
    const hasAccess = await this.hasActiveAccess(vetId, petId);
    if (!hasAccess) {
      throw new Error('Veterinarian does not have active access to this pet');
    }

    // Get access record
    const access = await this.db.get(`
      SELECT id FROM veterinarian_access 
      WHERE vet_id = ? AND pet_id = ? AND consent_status = 'granted'
    `, [vetId, petId]);

    if (!access) {
      throw new Error('Access record not found');
    }

    // Create access log entry
    const logId = uuidv4();
    const now = new Date().toISOString();

    await this.db.run(`
      INSERT INTO veterinarian_access_log (
        id, access_id, vet_id, pet_id, timestamp, action, data_accessed, ip_address, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      logId,
      access.id,
      vetId,
      petId,
      now,
      action,
      JSON.stringify(dataAccessed),
      ipAddress || null,
      now
    ]);

    // Log audit trail
    await this.adminAuthService.logAuditAction(
      vetId,
      'access_data',
      'pet_health_data',
      petId,
      { action, dataAccessed, accessId: access.id },
      ipAddress
    );
  }

  /**
   * Get access by ID
   */
  async getAccessById(accessId: string): Promise<VeterinarianAccess> {
    const row = await this.db.get('SELECT * FROM veterinarian_access WHERE id = ?', [accessId]);

    if (!row) {
      throw new Error('Access not found');
    }

    // Get access logs
    const logs = await this.getAccessLogs(accessId);

    return {
      id: row.id,
      vetId: row.vet_id,
      petId: row.pet_id,
      ownerId: row.owner_id,
      accessGrantedAt: row.access_granted_at ? new Date(row.access_granted_at) : null,
      accessExpiresAt: row.access_expires_at ? new Date(row.access_expires_at) : null,
      consentStatus: row.consent_status as ConsentStatus,
      consentRequestedAt: new Date(row.consent_requested_at),
      consentRespondedAt: row.consent_responded_at ? new Date(row.consent_responded_at) : null,
      accessLog: logs
    };
  }

  /**
   * Get all access requests for a pet owner
   */
  async getAccessRequestsForOwner(ownerId: string): Promise<VeterinarianAccess[]> {
    const rows = await this.db.all(`
      SELECT * FROM veterinarian_access 
      WHERE owner_id = ? 
      ORDER BY consent_requested_at DESC
    `, [ownerId]);

    return Promise.all(rows.map(async (row) => {
      const logs = await this.getAccessLogs(row.id);
      return {
        id: row.id,
        vetId: row.vet_id,
        petId: row.pet_id,
        ownerId: row.owner_id,
        accessGrantedAt: row.access_granted_at ? new Date(row.access_granted_at) : null,
        accessExpiresAt: row.access_expires_at ? new Date(row.access_expires_at) : null,
        consentStatus: row.consent_status as ConsentStatus,
        consentRequestedAt: new Date(row.consent_requested_at),
        consentRespondedAt: row.consent_responded_at ? new Date(row.consent_responded_at) : null,
        accessLog: logs
      };
    }));
  }

  /**
   * Get all pets a veterinarian has access to
   */
  async getPetsForVeterinarian(vetId: string): Promise<string[]> {
    const rows = await this.db.all(`
      SELECT DISTINCT pet_id FROM veterinarian_access 
      WHERE vet_id = ? AND consent_status = 'granted'
    `, [vetId]);

    // Filter out expired access
    const activePets: string[] = [];
    for (const row of rows) {
      if (await this.hasActiveAccess(vetId, row.pet_id)) {
        activePets.push(row.pet_id);
      }
    }

    return activePets;
  }

  /**
   * Get access logs for an access record
   */
  async getAccessLogs(accessId: string, limit: number = 100): Promise<VeterinarianAccessLog[]> {
    const rows = await this.db.all(`
      SELECT * FROM veterinarian_access_log 
      WHERE access_id = ? 
      ORDER BY timestamp DESC 
      LIMIT ?
    `, [accessId, limit]);

    return rows.map(row => ({
      id: row.id,
      accessId: row.access_id,
      vetId: row.vet_id,
      timestamp: new Date(row.timestamp),
      action: row.action,
      dataAccessed: JSON.parse(row.data_accessed),
      ipAddress: row.ip_address
    }));
  }

  /**
   * Get all access logs for a pet (for owner review)
   */
  async getAccessLogsForPet(petId: string, ownerId: string, limit: number = 100): Promise<VeterinarianAccessLog[]> {
    // Verify ownership
    const pet = await this.db.get('SELECT * FROM pets WHERE id = ? AND user_id = ?', [petId, ownerId]);
    if (!pet) {
      throw new Error('Pet not found or does not belong to owner');
    }

    const rows = await this.db.all(`
      SELECT * FROM veterinarian_access_log 
      WHERE pet_id = ? 
      ORDER BY timestamp DESC 
      LIMIT ?
    `, [petId, limit]);

    return rows.map(row => ({
      id: row.id,
      accessId: row.access_id,
      vetId: row.vet_id,
      timestamp: new Date(row.timestamp),
      action: row.action,
      dataAccessed: JSON.parse(row.data_accessed),
      ipAddress: row.ip_address
    }));
  }

  /**
   * Cleanup expired access records
   */
  async cleanupExpiredAccess(): Promise<number> {
    const now = new Date().toISOString();

    const result = await this.db.run(`
      UPDATE veterinarian_access 
      SET consent_status = 'expired' 
      WHERE consent_status = 'granted' 
        AND access_expires_at IS NOT NULL 
        AND access_expires_at < ?
    `, [now]);

    return result.changes || 0;
  }
}
