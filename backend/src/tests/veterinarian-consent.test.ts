/**
 * Property-Based Test for Veterinarian Consent Management
 * **Feature: pawsoul-backend-api, Property 21: Veterinarian Consent Management**
 * **Validates: Requirements 10.3**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { VeterinarianAccessService, ConsentStatus } from '@/services/veterinarian-access';
import { AdminAuthService } from '@/services/admin-auth';
import { AuthService } from '@/services/auth';
import { DatabaseService } from '@/services/database';
import { v4 as uuidv4 } from 'uuid';

describe('Property 21: Veterinarian Consent Management', () => {
  let db: DatabaseService;
  let adminAuthService: AdminAuthService;
  let authService: AuthService;
  let veterinarianAccessService: VeterinarianAccessService;
  let superAdminId: string;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    adminAuthService = new AdminAuthService(db);
    authService = new AuthService(db);
    veterinarianAccessService = new VeterinarianAccessService(db, adminAuthService);

    // Create a super admin for creating veterinarians
    const superAdmin = await adminAuthService.createAdmin(
      {
        email: 'superadmin@test.com',
        password: 'SuperAdmin123!@#',
        role: 'super_admin'
      },
      'system'
    );
    superAdminId = superAdmin.id;
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 21: Veterinarian Consent Management
   * For any veterinarian access request, the system should require explicit owner consent and maintain detailed access logs
   */
  it('should require explicit owner consent for all veterinarian access requests', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          vetEmailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          ownerEmailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          petName: fc.string({ minLength: 3, maxLength: 20 }),
          petType: fc.constantFrom('dog', 'cat'),
          accessDurationDays: fc.integer({ min: 7, max: 365 }),
          shouldApprove: fc.boolean()
        }),
        async (data) => {
          // Create unique identifiers for this test run
          const timestamp = Date.now();
          const randomSuffix = Math.random().toString(36).substring(7);
          const vetEmail = `${data.vetEmailPrefix}_${timestamp}_${randomSuffix}@vet.com`;
          const ownerEmail = `${data.ownerEmailPrefix}_${timestamp}_${randomSuffix}@owner.com`;

          // Create veterinarian
          const vet = await adminAuthService.createAdmin(
            {
              email: vetEmail,
              password: 'VetPassword123!@#',
              role: 'veterinarian'
            },
            superAdminId
          );

          // Create owner
          const owner = await authService.register({
            email: ownerEmail,
            password: 'OwnerPassword123!@#',
            confirmPassword: 'OwnerPassword123!@#'
          });

          // Create pet
          const petId = uuidv4();
          await db.run(`
            INSERT INTO pets (id, user_id, name, breed, birth_date, type, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [
            petId,
            owner.user.id,
            data.petName,
            'Test Breed',
            new Date('2020-01-01').toISOString(),
            data.petType,
            new Date().toISOString()
          ]);

          // Property 1: Veterinarian can request access
          const accessRequest = await veterinarianAccessService.requestAccess({
            vetId: vet.id,
            petId,
            ownerId: owner.user.id,
            requestMessage: 'Request for medical review',
            accessDurationDays: data.accessDurationDays
          });

          // Property 2: Initial status must be 'pending'
          expect(accessRequest.consentStatus).toBe('pending');
          expect(accessRequest.vetId).toBe(vet.id);
          expect(accessRequest.petId).toBe(petId);
          expect(accessRequest.ownerId).toBe(owner.user.id);
          expect(accessRequest.accessGrantedAt).toBeNull();
          expect(accessRequest.accessExpiresAt).toBeNull();

          // Property 3: Veterinarian should NOT have active access before consent
          const hasAccessBefore = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
          expect(hasAccessBefore).toBe(false);

          // Owner responds to request
          const response = await veterinarianAccessService.respondToAccessRequest(
            accessRequest.id,
            owner.user.id,
            {
              accessId: accessRequest.id,
              approved: data.shouldApprove,
              reason: data.shouldApprove ? 'Approved for consultation' : 'Not needed at this time'
            }
          );

          // Property 4: Consent status must reflect owner's decision
          if (data.shouldApprove) {
            expect(response.consentStatus).toBe('granted');
            expect(response.accessGrantedAt).not.toBeNull();
            expect(response.accessExpiresAt).not.toBeNull();

            // Property 5: Access expiration should be set correctly
            const grantedAt = response.accessGrantedAt!.getTime();
            const expiresAt = response.accessExpiresAt!.getTime();
            const expectedDuration = data.accessDurationDays * 24 * 60 * 60 * 1000;
            const actualDuration = expiresAt - grantedAt;
            
            // Allow for small timing differences (within 1 minute)
            expect(Math.abs(actualDuration - expectedDuration)).toBeLessThan(60000);

            // Property 6: Veterinarian should have active access after approval
            const hasAccessAfter = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
            expect(hasAccessAfter).toBe(true);

            // Property 7: Access logs should be created when data is accessed
            await veterinarianAccessService.logDataAccess(
              vet.id,
              petId,
              'view_glucose_data',
              ['glucose_test_results', 'wellness_scores']
            );

            const accessLogs = await veterinarianAccessService.getAccessLogsForPet(
              petId,
              owner.user.id
            );

            expect(accessLogs.length).toBeGreaterThan(0);
            expect(accessLogs[0].vetId).toBe(vet.id);
            expect(accessLogs[0].action).toBe('view_glucose_data');
            expect(accessLogs[0].dataAccessed).toContain('glucose_test_results');
            expect(accessLogs[0].dataAccessed).toContain('wellness_scores');

          } else {
            expect(response.consentStatus).toBe('denied');
            expect(response.accessGrantedAt).toBeNull();
            expect(response.accessExpiresAt).toBeNull();

            // Property 8: Veterinarian should NOT have active access after denial
            const hasAccessAfter = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
            expect(hasAccessAfter).toBe(false);

            // Property 9: Data access should fail without consent
            await expect(
              veterinarianAccessService.logDataAccess(
                vet.id,
                petId,
                'view_glucose_data',
                ['glucose_test_results']
              )
            ).rejects.toThrow();
          }

          // Property 10: Owner can view all access requests
          const ownerRequests = await veterinarianAccessService.getAccessRequestsForOwner(owner.user.id);
          expect(ownerRequests.length).toBeGreaterThan(0);
          expect(ownerRequests.some(r => r.id === accessRequest.id)).toBe(true);
        }
      ),
      { numRuns: 20 } // Run 20 iterations for faster testing
    );
  }, 30000); // 30 second timeout for property test

  /**
   * Property: Owner can revoke access at any time
   */
  it('should allow owner to revoke veterinarian access at any time', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          vetEmailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          ownerEmailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          petName: fc.string({ minLength: 3, maxLength: 20 }),
          revocationReason: fc.string({ minLength: 10, maxLength: 100 })
        }),
        async (data) => {
          // Create unique identifiers
          const timestamp = Date.now();
          const randomSuffix = Math.random().toString(36).substring(7);
          const vetEmail = `${data.vetEmailPrefix}_${timestamp}_${randomSuffix}@vet.com`;
          const ownerEmail = `${data.ownerEmailPrefix}_${timestamp}_${randomSuffix}@owner.com`;

          // Create veterinarian and owner
          const vet = await adminAuthService.createAdmin(
            {
              email: vetEmail,
              password: 'VetPassword123!@#',
              role: 'veterinarian'
            },
            superAdminId
          );

          const owner = await authService.register({
            email: ownerEmail,
            password: 'OwnerPassword123!@#',
            confirmPassword: 'OwnerPassword123!@#'
          });

          // Create pet
          const petId = uuidv4();
          await db.run(`
            INSERT INTO pets (id, user_id, name, breed, birth_date, type, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [
            petId,
            owner.user.id,
            data.petName,
            'Test Breed',
            new Date('2020-01-01').toISOString(),
            'dog',
            new Date().toISOString()
          ]);

          // Request and grant access
          const accessRequest = await veterinarianAccessService.requestAccess({
            vetId: vet.id,
            petId,
            ownerId: owner.user.id,
            accessDurationDays: 90
          });

          await veterinarianAccessService.respondToAccessRequest(
            accessRequest.id,
            owner.user.id,
            { accessId: accessRequest.id, approved: true }
          );

          // Verify access is granted
          const hasAccessBefore = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
          expect(hasAccessBefore).toBe(true);

          // Property: Owner can revoke access
          await veterinarianAccessService.revokeAccess(
            accessRequest.id,
            owner.user.id,
            data.revocationReason
          );

          // Property: Access should be revoked immediately
          const hasAccessAfter = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
          expect(hasAccessAfter).toBe(false);

          // Property: Access status should be 'revoked'
          const revokedAccess = await veterinarianAccessService.getAccessById(accessRequest.id);
          expect(revokedAccess.consentStatus).toBe('revoked');

          // Property: Data access should fail after revocation
          await expect(
            veterinarianAccessService.logDataAccess(
              vet.id,
              petId,
              'view_glucose_data',
              ['glucose_test_results']
            )
          ).rejects.toThrow();
        }
      ),
      { numRuns: 20 }
    );
  }, 30000); // 30 second timeout

  /**
   * Property: Access should expire automatically after duration
   */
  it('should automatically expire access after the specified duration', async () => {
    // Create veterinarian and owner
    const vet = await adminAuthService.createAdmin(
      {
        email: 'vet_expire@test.com',
        password: 'VetPassword123!@#',
        role: 'veterinarian'
      },
      superAdminId
    );

    const owner = await authService.register({
      email: 'owner_expire@test.com',
      password: 'OwnerPassword123!@#',
      confirmPassword: 'OwnerPassword123!@#'
    });

    // Create pet
    const petId = uuidv4();
    await db.run(`
      INSERT INTO pets (id, user_id, name, breed, birth_date, type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      petId,
      owner.user.id,
      'Test Pet',
      'Test Breed',
      new Date('2020-01-01').toISOString(),
      'dog',
      new Date().toISOString()
    ]);

    // Request and grant access
    const accessRequest = await veterinarianAccessService.requestAccess({
      vetId: vet.id,
      petId,
      ownerId: owner.user.id,
      accessDurationDays: 90
    });

    await veterinarianAccessService.respondToAccessRequest(
      accessRequest.id,
      owner.user.id,
      { accessId: accessRequest.id, approved: true }
    );

    // Verify access is granted
    const hasAccessBefore = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
    expect(hasAccessBefore).toBe(true);

    // Manually expire the access by setting expiration to past
    await db.run(`
      UPDATE veterinarian_access 
      SET access_expires_at = ? 
      WHERE id = ?
    `, [new Date(Date.now() - 1000).toISOString(), accessRequest.id]);

    // Property: Expired access should be detected
    const hasAccessAfter = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
    expect(hasAccessAfter).toBe(false);

    // Property: Access status should be updated to 'expired'
    const expiredAccess = await veterinarianAccessService.getAccessById(accessRequest.id);
    expect(expiredAccess.consentStatus).toBe('expired');
  });

  /**
   * Property: Veterinarian cannot access data without consent
   */
  it('should prevent veterinarian from accessing data without owner consent', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          vetEmailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          ownerEmailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          petName: fc.string({ minLength: 3, maxLength: 20 })
        }),
        async (data) => {
          const timestamp = Date.now();
          const randomSuffix = Math.random().toString(36).substring(7);
          const vetEmail = `${data.vetEmailPrefix}_${timestamp}_${randomSuffix}@vet.com`;
          const ownerEmail = `${data.ownerEmailPrefix}_${timestamp}_${randomSuffix}@owner.com`;

          // Create veterinarian and owner
          const vet = await adminAuthService.createAdmin(
            {
              email: vetEmail,
              password: 'VetPassword123!@#',
              role: 'veterinarian'
            },
            superAdminId
          );

          const owner = await authService.register({
            email: ownerEmail,
            password: 'OwnerPassword123!@#',
            confirmPassword: 'OwnerPassword123!@#'
          });

          // Create pet
          const petId = uuidv4();
          await db.run(`
            INSERT INTO pets (id, user_id, name, breed, birth_date, type, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `, [
            petId,
            owner.user.id,
            data.petName,
            'Test Breed',
            new Date('2020-01-01').toISOString(),
            'dog',
            new Date().toISOString()
          ]);

          // Property: Veterinarian should NOT have access without consent
          const hasAccess = await veterinarianAccessService.hasActiveAccess(vet.id, petId);
          expect(hasAccess).toBe(false);

          // Property: Data access should fail without consent
          await expect(
            veterinarianAccessService.logDataAccess(
              vet.id,
              petId,
              'view_glucose_data',
              ['glucose_test_results']
            )
          ).rejects.toThrow('Veterinarian does not have active access to this pet');
        }
      ),
      { numRuns: 20 }
    );
  }, 30000); // 30 second timeout
});
