/**
 * Admin Dashboard Service
 * Provides system health metrics, user overview, and data management capabilities
 */

import { DatabaseService } from './database';

export interface SystemHealthMetrics {
  apiResponseTime: number;
  errorRate: number;
  hardwareConnectivityRate: number;
  glucoseConversionSuccessRate: number;
  activeUsers: number;
  totalGlucoseTests: number;
  timestamp: Date;
}

export interface UserOverview {
  totalUsers: number;
  activeUsersToday: number;
  activeUsersThisWeek: number;
  activeUsersThisMonth: number;
  newUsersToday: number;
  newUsersThisWeek: number;
  newUsersThisMonth: number;
}

export interface UserEngagementMetrics {
  userId: string;
  email: string;
  glucoseTestsPerWeek: number;
  appSessionDuration: number;
  lastActiveAt: Date;
  featureUsage: {
    glucoseTests: number;
    journalEntries: number;
    wellnessScoreViews: number;
    weeklyReportViews: number;
  };
}

export interface PetDataSummary {
  id: string;
  name: string;
  breed: string;
  gender?: 'male' | 'female' | 'unknown' | null;
  type: 'dog' | 'cat';
  userId: string;
  ownerEmail: string;
  glucoseTestCount: number;
  lastTestDate: Date | null;
  createdAt: Date;
}

export class AdminDashboardService {
  constructor(
    private db: DatabaseService,
    private adminAuthService?: any
  ) {}

  /**
   * Get system health metrics
   */
  async getSystemHealthMetrics(): Promise<SystemHealthMetrics> {
    // Get API response time (average from recent workflow executions)
    const workflowStats = await this.db.get(`
      SELECT AVG(total_duration) as avg_duration
      FROM workflow_executions
      WHERE created_at >= datetime('now', '-1 hour')
    `);

    // Get error rate (percentage of failed workflows)
    const errorStats = await this.db.get(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as errors
      FROM workflow_executions
      WHERE created_at >= datetime('now', '-1 hour')
    `);

    // Get hardware connectivity rate (successful voltage readings)
    const hardwareStats = await this.db.get(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN id IS NOT NULL THEN 1 ELSE 0 END) as successful
      FROM voltage_readings
      WHERE created_at >= datetime('now', '-1 hour')
    `);

    // Get glucose conversion success rate
    const conversionStats = await this.db.get(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN processing_status = 'processed' THEN 1 ELSE 0 END) as successful
      FROM glucose_test_results
      WHERE created_at >= datetime('now', '-1 hour')
    `);

    // Get active users (users with activity in last 24 hours)
    const activeUsersResult = await this.db.get(`
      SELECT COUNT(DISTINCT user_id) as count
      FROM glucose_test_results
      WHERE created_at >= datetime('now', '-1 day')
    `);

    // Get total glucose tests
    const totalTestsResult = await this.db.get(`
      SELECT COUNT(*) as count
      FROM glucose_test_results
    `);

    return {
      apiResponseTime: workflowStats?.avg_duration || 0,
      errorRate: errorStats?.total > 0 ? (errorStats.errors / errorStats.total) * 100 : 0,
      hardwareConnectivityRate: hardwareStats?.total > 0 ? (hardwareStats.successful / hardwareStats.total) * 100 : 100,
      glucoseConversionSuccessRate: conversionStats?.total > 0 ? (conversionStats.successful / conversionStats.total) * 100 : 100,
      activeUsers: activeUsersResult?.count || 0,
      totalGlucoseTests: totalTestsResult?.count || 0,
      timestamp: new Date()
    };
  }

  /**
   * Get user overview statistics
   */
  async getUserOverview(): Promise<UserOverview> {
    const totalUsersResult = await this.db.get('SELECT COUNT(*) as count FROM users');

    const activeToday = await this.db.get(`
      SELECT COUNT(DISTINCT user_id) as count
      FROM glucose_test_results
      WHERE created_at >= datetime('now', '-1 day')
    `);

    const activeThisWeek = await this.db.get(`
      SELECT COUNT(DISTINCT user_id) as count
      FROM glucose_test_results
      WHERE created_at >= datetime('now', '-7 days')
    `);

    const activeThisMonth = await this.db.get(`
      SELECT COUNT(DISTINCT user_id) as count
      FROM glucose_test_results
      WHERE created_at >= datetime('now', '-30 days')
    `);

    const newToday = await this.db.get(`
      SELECT COUNT(*) as count
      FROM users
      WHERE created_at >= datetime('now', '-1 day')
    `);

    const newThisWeek = await this.db.get(`
      SELECT COUNT(*) as count
      FROM users
      WHERE created_at >= datetime('now', '-7 days')
    `);

    const newThisMonth = await this.db.get(`
      SELECT COUNT(*) as count
      FROM users
      WHERE created_at >= datetime('now', '-30 days')
    `);

    return {
      totalUsers: totalUsersResult?.count || 0,
      activeUsersToday: activeToday?.count || 0,
      activeUsersThisWeek: activeThisWeek?.count || 0,
      activeUsersThisMonth: activeThisMonth?.count || 0,
      newUsersToday: newToday?.count || 0,
      newUsersThisWeek: newThisWeek?.count || 0,
      newUsersThisMonth: newThisMonth?.count || 0
    };
  }

  /**
   * Get user engagement metrics
   */
  async getUserEngagementMetrics(limit: number = 100): Promise<UserEngagementMetrics[]> {
    const rows = await this.db.all(`
      SELECT 
        u.id as user_id,
        u.email,
        COUNT(DISTINCT g.id) as glucose_tests,
        COUNT(DISTINCT j.id) as journal_entries,
        MAX(g.created_at) as last_active
      FROM users u
      LEFT JOIN glucose_test_results g ON u.id = g.user_id
      LEFT JOIN journal_entries j ON u.id = j.user_id
      GROUP BY u.id, u.email
      ORDER BY last_active DESC
      LIMIT ?
    `, [limit]);

    return rows.map(row => ({
      userId: row.user_id,
      email: row.email,
      glucoseTestsPerWeek: row.glucose_tests || 0,
      appSessionDuration: 0, // Would need session tracking
      lastActiveAt: row.last_active ? new Date(row.last_active) : new Date(),
      featureUsage: {
        glucoseTests: row.glucose_tests || 0,
        journalEntries: row.journal_entries || 0,
        wellnessScoreViews: 0, // Would need view tracking
        weeklyReportViews: 0 // Would need view tracking
      }
    }));
  }

  /**
   * Get all pets with summary data
   */
  async getAllPets(limit: number = 100, offset: number = 0): Promise<PetDataSummary[]> {
    const rows = await this.db.all(`
      SELECT 
        p.id,
        p.name,
        p.breed,
        p.gender,
        p.type,
        p.user_id,
        u.email as owner_email,
        COUNT(g.id) as glucose_test_count,
        MAX(g.timestamp) as last_test_date,
        p.created_at
      FROM pets p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN glucose_test_results g ON p.id = g.pet_id
      GROUP BY p.id, p.name, p.breed, p.gender, p.type, p.user_id, u.email, p.created_at
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `, [limit, offset]);

    return rows.map(row => ({
      id: row.id,
      name: row.name,
      breed: row.breed || '',
      gender: row.gender ?? null,
      type: row.type as 'dog' | 'cat',
      userId: row.user_id,
      ownerEmail: row.owner_email,
      glucoseTestCount: row.glucose_test_count || 0,
      lastTestDate: row.last_test_date ? new Date(row.last_test_date) : null,
      createdAt: new Date(row.created_at)
    }));
  }

  /**
   * Get pet by ID with detailed information
   */
  async getPetById(petId: string): Promise<any> {
    const pet = await this.db.get(`
      SELECT 
        p.*,
        u.email as owner_email,
        COUNT(g.id) as glucose_test_count,
        MAX(g.timestamp) as last_test_date
      FROM pets p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN glucose_test_results g ON p.id = g.pet_id
      WHERE p.id = ?
      GROUP BY p.id
    `, [petId]);

    if (!pet) return null;

    return {
      id: pet.id,
      name: pet.name,
      breed: pet.breed,
      birthDate: pet.birth_date ? new Date(pet.birth_date) : null,
      gender: pet.gender ?? null,
      type: pet.type,
      userId: pet.user_id,
      ownerEmail: pet.owner_email,
      profileImage: pet.profile_image,
      glucoseTestCount: pet.glucose_test_count || 0,
      lastTestDate: pet.last_test_date ? new Date(pet.last_test_date) : null,
      createdAt: new Date(pet.created_at)
    };
  }

  /**
   * Update pet profile
   */
  async updatePet(petId: string, updates: {
    name?: string;
    breed?: string;
    birthDate?: Date;
    gender?: 'male' | 'female' | 'unknown' | null;
    type?: 'dog' | 'cat';
    profileImage?: string;
  }, adminId?: string): Promise<void> {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.breed !== undefined) {
      fields.push('breed = ?');
      values.push(updates.breed);
    }
    if (updates.birthDate !== undefined) {
      fields.push('birth_date = ?');
      values.push(updates.birthDate.toISOString());
    }
    if (updates.gender !== undefined) {
      fields.push('gender = ?');
      values.push(updates.gender);
    }
    if (updates.type !== undefined) {
      fields.push('type = ?');
      values.push(updates.type);
    }
    if (updates.profileImage !== undefined) {
      fields.push('profile_image = ?');
      values.push(updates.profileImage);
    }

    if (fields.length === 0) return;

    fields.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(petId);

    await this.db.run(
      `UPDATE pets SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    // Log audit trail if admin auth service is available
    if (this.adminAuthService && adminId) {
      await this.adminAuthService.logAuditAction(
        adminId,
        'update',
        'pet',
        petId,
        { updates }
      );
    }
  }

  /**
   * Delete pet and all associated data
   */
  async deletePet(petId: string, adminId?: string): Promise<void> {
    // Get pet info before deletion for audit log
    const pet = await this.getPetById(petId);
    
    // Delete in order to respect foreign key constraints
    await this.db.run('DELETE FROM glucose_analysis_results WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM glucose_test_results WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM voltage_readings WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM wellness_scores WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM journal_entries WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM behavioral_goals WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM goal_progress WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM weekly_reports WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM personal_glucose_baselines WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM conversion_metadata WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM conversion_errors WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM sync_history WHERE pet_id = ?', [petId]);
    await this.db.run('DELETE FROM pets WHERE id = ?', [petId]);

    // Log audit trail if admin auth service is available
    if (this.adminAuthService && adminId && pet) {
      await this.adminAuthService.logAuditAction(
        adminId,
        'delete',
        'pet',
        petId,
        {
          petName: pet.name,
          petType: pet.type,
          ownerId: pet.userId,
          ownerEmail: pet.ownerEmail
        }
      );
    }
  }

  /**
   * Get glucose data for a pet
   */
  async getGlucoseData(petId: string, limit: number = 100): Promise<any[]> {
    const rows = await this.db.all(`
      SELECT *
      FROM glucose_test_results
      WHERE pet_id = ?
      ORDER BY timestamp DESC
      LIMIT ?
    `, [petId, limit]);

    return rows.map(row => ({
      id: row.id,
      petId: row.pet_id,
      userId: row.user_id,
      originalVoltage: row.original_voltage,
      glucoseValue: row.glucose_value,
      timestamp: new Date(row.timestamp),
      status: row.status,
      processingStatus: row.processing_status,
      deviceId: row.device_id,
      calibrationVersion: row.calibration_version,
      batteryLevel: row.battery_level,
      createdAt: new Date(row.created_at)
    }));
  }

  /**
   * Get all users with basic information
   */
  async getAllUsers(limit: number = 100, offset: number = 0): Promise<any[]> {
    const rows = await this.db.all(`
      SELECT 
        u.id,
        u.email,
        u.created_at,
        u.last_login_at,
        COUNT(DISTINCT p.id) as pet_count,
        COUNT(DISTINCT g.id) as glucose_test_count
      FROM users u
      LEFT JOIN pets p ON u.id = p.user_id
      LEFT JOIN glucose_test_results g ON u.id = g.user_id
      GROUP BY u.id, u.email, u.created_at, u.last_login_at
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `, [limit, offset]);

    return rows.map(row => ({
      id: row.id,
      email: row.email,
      createdAt: new Date(row.created_at),
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at) : null,
      petCount: row.pet_count || 0,
      glucoseTestCount: row.glucose_test_count || 0
    }));
  }

  /**
   * Suspend user account
   */
  async suspendUser(userId: string): Promise<void> {
    // In a real implementation, we'd add an is_active field to users table
    // For now, we'll just log this action
    console.log(`User ${userId} suspended`);
  }

  /**
   * Get hardware status
   */
  async getHardwareStatus(): Promise<any> {
    const recentReadings = await this.db.all(`
      SELECT 
        device_id,
        COUNT(*) as reading_count,
        MAX(timestamp) as last_reading,
        AVG(voltage_value) as avg_voltage
      FROM voltage_readings
      WHERE created_at >= datetime('now', '-24 hours')
      GROUP BY device_id
      ORDER BY last_reading DESC
    `);

    return {
      activeDevices: recentReadings.length,
      devices: recentReadings.map(row => ({
        deviceId: row.device_id,
        readingCount: row.reading_count,
        lastReading: new Date(row.last_reading),
        avgVoltage: row.avg_voltage
      }))
    };
  }

  /**
   * Log data export action for audit trail
   */
  async logDataExport(
    adminId: string,
    reportType: string,
    format: string,
    anonymized: boolean
  ): Promise<void> {
    if (this.adminAuthService) {
      await this.adminAuthService.logAuditAction(
        adminId,
        'export',
        'report',
        `${reportType}-${Date.now()}`,
        {
          reportType,
          format,
          anonymized,
          timestamp: new Date().toISOString()
        }
      );
    }
  }
}
