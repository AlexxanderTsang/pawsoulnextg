/**
 * Database Service
 * SQLite database management for voltage readings, glucose conversions, and wellness scores
 */

import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';

export class DatabaseService {
  private db: Database | null = null;

  constructor(private dbPath?: string) {
    const defaultPath = process.env.DATABASE_URL || './data/pawsoul.db';
    this.dbPath = dbPath || defaultPath;
  }

  async initialize(): Promise<void> {
    // Ensure data directory exists
    const dataDir = join(process.cwd(), 'data');
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }
    
    this.db = await open({
      filename: this.dbPath!,
      driver: sqlite3.Database
    });
    
    await this.initializeTables();
    await this.runMigrations();
  }

  private async runMigrations(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    // Migration: Add sex column to pets table if it doesn't exist
    try {
      const tableInfo = await this.db.all(`PRAGMA table_info(pets)`);
      const hasSexColumn = tableInfo.some((col: any) => col.name === 'sex');
      
      if (!hasSexColumn) {
        console.log('Running migration: Adding sex column to pets table');
        // SQLite doesn't support adding columns with CHECK constraints directly
        // We need to recreate the table
        await this.db.exec(`
          BEGIN TRANSACTION;
          
          -- Create new pets table with sex column
          CREATE TABLE pets_new (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            breed TEXT,
            birth_date TEXT,
            type TEXT CHECK(type IN ('dog', 'cat')) NOT NULL,
            sex TEXT CHECK(sex IN ('male', 'female')) NOT NULL DEFAULT 'male',
            profile_image TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
          );
          
          -- Copy data from old table (set default sex to 'male' for existing pets)
          INSERT INTO pets_new (id, user_id, name, breed, birth_date, type, sex, profile_image, created_at, updated_at)
          SELECT id, user_id, name, breed, birth_date, type, 'male', profile_image, created_at, updated_at
          FROM pets;
          
          -- Drop old table
          DROP TABLE pets;
          
          -- Rename new table
          ALTER TABLE pets_new RENAME TO pets;
          
          COMMIT;
        `);
        console.log('Migration completed: sex column added to pets table');
      }
    } catch (error) {
      console.error('Migration error:', error);
      throw error;
    }
  }

  private async initializeTables(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    // Users table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_login_at TEXT,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Admin users table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT CHECK(role IN ('super_admin', 'admin', 'veterinarian', 'support')) NOT NULL,
        permissions TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        last_login_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Admin audit log table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL,
        action TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT,
        details TEXT,
        ip_address TEXT,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (admin_id) REFERENCES admin_users (id)
      )
    `);

    // Indexes for admin tables
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users (email);
      CREATE INDEX IF NOT EXISTS idx_admin_users_role ON admin_users (role);
      CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin_timestamp ON admin_audit_log (admin_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_admin_audit_log_resource ON admin_audit_log (resource_type, resource_id);
    `);

    // Pets table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS pets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        breed TEXT,
        birth_date TEXT,
        type TEXT CHECK(type IN ('dog', 'cat')) NOT NULL,
        sex TEXT CHECK(sex IN ('male', 'female')) NOT NULL,
        profile_image TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Device status table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS device_status (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL UNIQUE,
        pet_id TEXT,
        user_id TEXT NOT NULL,
        battery_level INTEGER,
        signal_quality REAL,
        calibration_status TEXT,
        last_calibration_date TEXT,
        last_seen_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Calibration requests table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS calibration_requests (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        pet_id TEXT,
        user_id TEXT NOT NULL,
        calibration_type TEXT NOT NULL,
        status TEXT NOT NULL,
        requested_at TEXT NOT NULL,
        dispatched_at TEXT,
        completed_at TEXT,
        metadata TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Voltage readings table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS voltage_readings (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        voltage_value REAL NOT NULL,
        timestamp TEXT NOT NULL,
        calibration_version TEXT NOT NULL,
        reagent_batch_id TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Glucose test results table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS glucose_test_results (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        original_voltage REAL NOT NULL,
        glucose_value REAL NOT NULL,
        timestamp TEXT NOT NULL,
        status TEXT CHECK(status IN ('normal', 'slightly_high', 'high', 'low')) NOT NULL,
        processing_status TEXT CHECK(processing_status IN ('pending', 'processed', 'failed')) NOT NULL,
        device_id TEXT NOT NULL,
        calibration_version TEXT NOT NULL,
        reagent_batch_id TEXT,
        battery_level INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Wellness scores table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS wellness_scores (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        overall_score INTEGER NOT NULL CHECK(overall_score >= 0 AND overall_score <= 100),
        glucose_stability REAL,
        activity_level TEXT,
        mood_indicator TEXT,
        goal_progress REAL,
        last_updated TEXT NOT NULL,
        trend_direction TEXT CHECK(trend_direction IN ('improving', 'stable', 'declining')),
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Journal entries table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS journal_entries (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        content TEXT NOT NULL,
        entry_type TEXT CHECK(entry_type IN ('manual', 'glucose_auto', 'behavioral')) DEFAULT 'manual',
        timestamp TEXT NOT NULL,
        processing_status TEXT CHECK(processing_status IN ('pending', 'processed', 'failed')) DEFAULT 'pending',
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Create indexes for better performance
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_voltage_readings_pet_timestamp ON voltage_readings (pet_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_glucose_results_pet_timestamp ON glucose_test_results (pet_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_wellness_scores_pet_updated ON wellness_scores (pet_id, last_updated);
      CREATE INDEX IF NOT EXISTS idx_journal_entries_pet_timestamp ON journal_entries (pet_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_device_status_user_seen ON device_status (user_id, last_seen_at);
      CREATE INDEX IF NOT EXISTS idx_device_status_pet ON device_status (pet_id);
      CREATE INDEX IF NOT EXISTS idx_calibration_requests_device_requested ON calibration_requests (device_id, requested_at);
    `);

    // Conversion metadata table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversion_metadata (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        voltage_value REAL NOT NULL,
        calibration_slope REAL NOT NULL,
        calibration_intercept REAL NOT NULL,
        temperature_correction REAL NOT NULL,
        calibration_source TEXT CHECK(calibration_source IN ('reagent_batch', 'device_default')) NOT NULL DEFAULT 'device_default',
        reagent_batch_id TEXT,
        confidence REAL NOT NULL,
        processing_time_ms INTEGER NOT NULL,
        warnings TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Conversion errors table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversion_errors (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        voltage_value REAL NOT NULL,
        error_code TEXT NOT NULL,
        error_message TEXT NOT NULL,
        error_type TEXT NOT NULL,
        recovery_instructions TEXT,
        context TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Additional indexes for conversion tracking
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_conversion_metadata_pet_timestamp ON conversion_metadata (pet_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_conversion_errors_device_timestamp ON conversion_errors (device_id, created_at);
    `);

    // Glucose analysis results table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS glucose_analysis_results (
        id TEXT PRIMARY KEY,
        glucose_test_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        glucose_value REAL NOT NULL,
        timestamp TEXT NOT NULL,
        interpretation_status TEXT NOT NULL,
        interpretation_message TEXT NOT NULL,
        interpretation_confidence REAL NOT NULL,
        baseline_comparison TEXT,
        actionable_guidance TEXT NOT NULL,
        contextual_factors TEXT,
        journal_entry_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (glucose_test_id) REFERENCES glucose_test_results (id),
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id)
      )
    `);

    // Personal glucose baselines table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS personal_glucose_baselines (
        pet_id TEXT PRIMARY KEY,
        average_glucose REAL NOT NULL,
        standard_deviation REAL NOT NULL,
        sample_size INTEGER NOT NULL,
        last_updated TEXT NOT NULL,
        confidence REAL NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Indexes for glucose analysis
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_glucose_analysis_pet_timestamp ON glucose_analysis_results (pet_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_glucose_analysis_test_id ON glucose_analysis_results (glucose_test_id);
    `);

    // Behavioral goals table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS behavioral_goals (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        goal_type TEXT CHECK(goal_type IN ('glucose_stability', 'activity', 'hydration', 'calorie_intake', 'custom')) NOT NULL,
        target_metric TEXT NOT NULL,
        target_value REAL NOT NULL,
        current_value REAL NOT NULL DEFAULT 0,
        unit TEXT NOT NULL,
        timeline TEXT NOT NULL,
        status TEXT CHECK(status IN ('active', 'achieved', 'missed', 'paused')) NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Goal progress table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS goal_progress (
        id TEXT PRIMARY KEY,
        goal_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        progress_value REAL NOT NULL,
        achievement_percentage REAL NOT NULL,
        contributing_factors TEXT NOT NULL,
        confidence REAL NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (goal_id) REFERENCES behavioral_goals (id),
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Goal notifications table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS goal_notifications (
        id TEXT PRIMARY KEY,
        goal_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        notification_type TEXT CHECK(notification_type IN ('milestone', 'achieved', 'missed', 'reminder')) NOT NULL,
        message TEXT NOT NULL,
        context TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (goal_id) REFERENCES behavioral_goals (id),
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Indexes for goal tracking
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_behavioral_goals_pet_status ON behavioral_goals (pet_id, status);
      CREATE INDEX IF NOT EXISTS idx_goal_progress_goal_timestamp ON goal_progress (goal_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_goal_notifications_pet_timestamp ON goal_notifications (pet_id, timestamp);
    `);

    // Weekly reports table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS weekly_reports (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        week_start_date TEXT NOT NULL,
        week_end_date TEXT NOT NULL,
        goal_achievement_score INTEGER NOT NULL CHECK(goal_achievement_score >= 0 AND goal_achievement_score <= 100),
        wellness_score INTEGER NOT NULL CHECK(wellness_score >= 0 AND wellness_score <= 100),
        goal_progress TEXT NOT NULL,
        glucose_summary TEXT NOT NULL,
        insights TEXT NOT NULL,
        recommendations TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Indexes for weekly reports
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_weekly_reports_pet_week ON weekly_reports (pet_id, week_start_date);
    `);

    // Sync history table for tracking batch uploads
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS sync_history (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        sync_timestamp TEXT NOT NULL,
        readings_received INTEGER NOT NULL,
        readings_processed INTEGER NOT NULL,
        duplicates_skipped INTEGER NOT NULL,
        validation_failures INTEGER NOT NULL,
        processing_errors INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Indexes for sync history
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_sync_history_device_timestamp ON sync_history (device_id, sync_timestamp);
      CREATE INDEX IF NOT EXISTS idx_sync_history_pet_timestamp ON sync_history (pet_id, sync_timestamp);
    `);

    // Composite index for duplicate detection on voltage readings
    await this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_voltage_readings_duplicate_check 
      ON voltage_readings (device_id, timestamp, voltage_value);
    `);

    // Reagent batch calibrations table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS reagent_batch_calibrations (
        batch_id TEXT PRIMARY KEY,
        device_type TEXT NOT NULL,
        slope REAL NOT NULL,
        intercept REAL NOT NULL,
        temperature_correction REAL NOT NULL,
        valid_from TEXT NOT NULL,
        valid_until TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    // Index for active reagent batch lookups
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_reagent_batch_device_valid 
      ON reagent_batch_calibrations (device_type, valid_from, valid_until);
    `);

    // Workflow executions table for monitoring end-to-end workflow
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_executions (
        id TEXT PRIMARY KEY,
        success INTEGER NOT NULL,
        total_duration INTEGER NOT NULL,
        stages TEXT NOT NULL,
        errors TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);

    // Index for workflow monitoring queries
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_workflow_created_at 
      ON workflow_executions (created_at DESC);
    `);

    // Veterinarian access table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS veterinarian_access (
        id TEXT PRIMARY KEY,
        vet_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        consent_status TEXT CHECK(consent_status IN ('pending', 'granted', 'denied', 'expired', 'revoked')) NOT NULL,
        consent_requested_at TEXT NOT NULL,
        consent_responded_at TEXT,
        access_granted_at TEXT,
        access_expires_at TEXT,
        access_revoked_at TEXT,
        request_message TEXT,
        response_reason TEXT,
        revocation_reason TEXT,
        access_duration_days INTEGER NOT NULL DEFAULT 90,
        created_at TEXT NOT NULL,
        FOREIGN KEY (vet_id) REFERENCES admin_users (id),
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (owner_id) REFERENCES users (id)
      )
    `);

    // Veterinarian access log table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS veterinarian_access_log (
        id TEXT PRIMARY KEY,
        access_id TEXT NOT NULL,
        vet_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        action TEXT NOT NULL,
        data_accessed TEXT NOT NULL,
        ip_address TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (access_id) REFERENCES veterinarian_access (id),
        FOREIGN KEY (vet_id) REFERENCES admin_users (id),
        FOREIGN KEY (pet_id) REFERENCES pets (id)
      )
    `);

    // Indexes for veterinarian access
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_vet_access_vet_pet ON veterinarian_access (vet_id, pet_id);
      CREATE INDEX IF NOT EXISTS idx_vet_access_owner ON veterinarian_access (owner_id);
      CREATE INDEX IF NOT EXISTS idx_vet_access_status ON veterinarian_access (consent_status);
      CREATE INDEX IF NOT EXISTS idx_vet_access_log_access_timestamp ON veterinarian_access_log (access_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_vet_access_log_pet_timestamp ON veterinarian_access_log (pet_id, timestamp);
    `);

    // Veterinary reports table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS veterinary_reports (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        vet_id TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        format TEXT CHECK(format IN ('json', 'pdf', 'csv')) NOT NULL,
        notes TEXT,
        recommendations TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (vet_id) REFERENCES admin_users (id)
      )
    `);

    // Veterinarian notes table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS veterinarian_notes (
        id TEXT PRIMARY KEY,
        pet_id TEXT NOT NULL,
        vet_id TEXT NOT NULL,
        note_type TEXT CHECK(note_type IN ('observation', 'recommendation', 'diagnosis', 'treatment_plan')) NOT NULL,
        content TEXT NOT NULL,
        related_data_ids TEXT,
        timestamp TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (pet_id) REFERENCES pets (id),
        FOREIGN KEY (vet_id) REFERENCES admin_users (id)
      )
    `);

    // Indexes for veterinary reports and notes
    await this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_vet_reports_pet ON veterinary_reports (pet_id);
      CREATE INDEX IF NOT EXISTS idx_vet_reports_vet ON veterinary_reports (vet_id);
      CREATE INDEX IF NOT EXISTS idx_vet_notes_pet_timestamp ON veterinarian_notes (pet_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_vet_notes_vet ON veterinarian_notes (vet_id);
    `);

    console.log('Database tables initialized successfully');
  }

  // Generic query methods
  async run(sql: string, params: any[] = []): Promise<any> {
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.run(sql, params);
  }

  async get(sql: string, params: any[] = []): Promise<any> {
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.get(sql, params);
  }

  async all(sql: string, params: any[] = []): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');
    return await this.db.all(sql, params);
  }

  // Close database connection
  async close(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.db = null;
    }
  }

  // Health check
  async isHealthy(): Promise<boolean> {
    try {
      if (!this.db) return false;
      await this.db.get('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
