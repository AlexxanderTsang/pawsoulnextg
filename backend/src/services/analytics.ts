/**
 * Analytics Service
 * Tracks user engagement metrics and system performance analytics
 */

import { DatabaseService } from './database.js';
import { v4 as uuidv4 } from 'uuid';
import {
  UserEngagementMetrics,
  UserInteractionEvent,
  DailyActiveUserMetrics,
  UserRetentionMetrics
} from '../types/analytics.js';

export class AnalyticsService {
  constructor(private db: DatabaseService) {}

  /**
   * Initialize analytics tables in the database
   */
  async initializeTables(): Promise<void> {
    // User interaction events table
    await this.db.run(`
      CREATE TABLE IF NOT EXISTS user_interaction_events (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        pet_id TEXT,
        event_type TEXT CHECK(event_type IN ('glucose_test', 'journal_entry', 'wellness_score_view', 'weekly_report_view', 'session_start', 'session_end')) NOT NULL,
        timestamp TEXT NOT NULL,
        metadata TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // User engagement metrics table
    await this.db.run(`
      CREATE TABLE IF NOT EXISTS user_engagement_metrics (
        user_id TEXT PRIMARY KEY,
        daily_active_users INTEGER NOT NULL DEFAULT 0,
        glucose_tests_per_week INTEGER NOT NULL DEFAULT 0,
        app_session_duration INTEGER NOT NULL DEFAULT 0,
        glucose_tests INTEGER NOT NULL DEFAULT 0,
        journal_entries INTEGER NOT NULL DEFAULT 0,
        wellness_score_views INTEGER NOT NULL DEFAULT 0,
        weekly_report_views INTEGER NOT NULL DEFAULT 0,
        last_active_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Daily active users aggregation table
    await this.db.run(`
      CREATE TABLE IF NOT EXISTS daily_active_users (
        date TEXT PRIMARY KEY,
        active_user_count INTEGER NOT NULL DEFAULT 0,
        new_user_count INTEGER NOT NULL DEFAULT 0,
        returning_user_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      )
    `);

    // User retention metrics table
    await this.db.run(`
      CREATE TABLE IF NOT EXISTS user_retention_metrics (
        user_id TEXT PRIMARY KEY,
        first_active_date TEXT NOT NULL,
        last_active_date TEXT NOT NULL,
        total_active_days INTEGER NOT NULL DEFAULT 1,
        retention_rate REAL NOT NULL DEFAULT 100.0,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `);

    // Create indexes for performance
    await this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_user_interaction_events_user_timestamp 
      ON user_interaction_events (user_id, timestamp);
    `);

    await this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_user_interaction_events_type_timestamp 
      ON user_interaction_events (event_type, timestamp);
    `);

    await this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_user_engagement_metrics_last_active 
      ON user_engagement_metrics (last_active_at);
    `);

    await this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_daily_active_users_date 
      ON daily_active_users (date DESC);
    `);
  }

  /**
   * Track a user interaction event
   */
  async trackInteraction(
    userId: string,
    eventType: UserInteractionEvent['eventType'],
    petId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    const id = uuidv4();
    const timestamp = new Date().toISOString();

    await this.db.run(
      `INSERT INTO user_interaction_events (id, user_id, pet_id, event_type, timestamp, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, petId || null, eventType, timestamp, metadata ? JSON.stringify(metadata) : null, timestamp]
    );

    // Update engagement metrics in real-time
    await this.updateEngagementMetrics(userId, eventType);
  }

  /**
   * Update user engagement metrics based on interaction
   */
  private async updateEngagementMetrics(
    userId: string,
    eventType: UserInteractionEvent['eventType']
  ): Promise<void> {
    const now = new Date().toISOString();

    // Get or create engagement metrics for user
    const existing = await this.db.get(
      'SELECT * FROM user_engagement_metrics WHERE user_id = ?',
      [userId]
    );

    if (!existing) {
      // Create new metrics record
      await this.db.run(
        `INSERT INTO user_engagement_metrics 
         (user_id, glucose_tests, journal_entries, wellness_score_views, weekly_report_views, last_active_at, updated_at)
         VALUES (?, 0, 0, 0, 0, ?, ?)`,
        [userId, now, now]
      );
    }

    // Increment appropriate counter based on event type
    let updateField = '';
    switch (eventType) {
      case 'glucose_test':
        updateField = 'glucose_tests = glucose_tests + 1';
        break;
      case 'journal_entry':
        updateField = 'journal_entries = journal_entries + 1';
        break;
      case 'wellness_score_view':
        updateField = 'wellness_score_views = wellness_score_views + 1';
        break;
      case 'weekly_report_view':
        updateField = 'weekly_report_views = weekly_report_views + 1';
        break;
      default:
        // For session events, just update last_active_at
        updateField = '';
    }

    if (updateField) {
      await this.db.run(
        `UPDATE user_engagement_metrics 
         SET ${updateField}, last_active_at = ?, updated_at = ?
         WHERE user_id = ?`,
        [now, now, userId]
      );
    } else {
      await this.db.run(
        `UPDATE user_engagement_metrics 
         SET last_active_at = ?, updated_at = ?
         WHERE user_id = ?`,
        [now, now, userId]
      );
    }

    // Update daily active users
    await this.updateDailyActiveUsers(userId);

    // Update retention metrics
    await this.updateRetentionMetrics(userId);
  }

  /**
   * Update daily active users count
   */
  private async updateDailyActiveUsers(userId: string): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const now = new Date().toISOString();

    // Check if user was created today
    const user = await this.db.get('SELECT created_at FROM users WHERE id = ?', [userId]);
    const userCreatedToday = user && user.created_at.startsWith(today);

    // Get or create daily active users record
    const existing = await this.db.get(
      'SELECT * FROM daily_active_users WHERE date = ?',
      [today]
    );

    if (!existing) {
      await this.db.run(
        `INSERT INTO daily_active_users (date, active_user_count, new_user_count, returning_user_count, updated_at)
         VALUES (?, 1, ?, ?, ?)`,
        [today, userCreatedToday ? 1 : 0, userCreatedToday ? 0 : 1, now]
      );
    } else {
      // Check if this user was already counted today
      const alreadyCounted = await this.db.get(
        `SELECT COUNT(*) as count FROM user_interaction_events 
         WHERE user_id = ? AND date(timestamp) = ?`,
        [userId, today]
      );

      if (alreadyCounted.count === 1) {
        // First interaction today, increment count
        await this.db.run(
          `UPDATE daily_active_users 
           SET active_user_count = active_user_count + 1,
               new_user_count = new_user_count + ?,
               returning_user_count = returning_user_count + ?,
               updated_at = ?
           WHERE date = ?`,
          [userCreatedToday ? 1 : 0, userCreatedToday ? 0 : 1, now, today]
        );
      }
    }
  }

  /**
   * Update user retention metrics
   */
  private async updateRetentionMetrics(userId: string): Promise<void> {
    const now = new Date().toISOString();
    const today = new Date().toISOString().split('T')[0];

    const existing = await this.db.get(
      'SELECT * FROM user_retention_metrics WHERE user_id = ?',
      [userId]
    );

    if (!existing) {
      // Create new retention record
      await this.db.run(
        `INSERT INTO user_retention_metrics 
         (user_id, first_active_date, last_active_date, total_active_days, retention_rate, updated_at)
         VALUES (?, ?, ?, 1, 100.0, ?)`,
        [userId, today, today, now]
      );
    } else {
      // Update retention metrics
      const firstActiveDate = new Date(existing.first_active_date);
      const lastActiveDate = new Date(existing.last_active_date);
      const todayDate = new Date(today);

      let totalActiveDays = existing.total_active_days;
      
      // Only increment if this is a new day
      if (lastActiveDate.toISOString().split('T')[0] !== today) {
        totalActiveDays += 1;
      }

      // Calculate retention rate (active days / total days since first active)
      const daysSinceFirstActive = Math.max(
        1,
        Math.floor((todayDate.getTime() - firstActiveDate.getTime()) / (1000 * 60 * 60 * 24)) + 1
      );
      const retentionRate = (totalActiveDays / daysSinceFirstActive) * 100;

      await this.db.run(
        `UPDATE user_retention_metrics 
         SET last_active_date = ?, total_active_days = ?, retention_rate = ?, updated_at = ?
         WHERE user_id = ?`,
        [today, totalActiveDays, retentionRate, now, userId]
      );
    }
  }

  /**
   * Get user engagement metrics for a specific user
   */
  async getUserEngagementMetrics(userId: string): Promise<UserEngagementMetrics | null> {
    const metrics = await this.db.get(
      'SELECT * FROM user_engagement_metrics WHERE user_id = ?',
      [userId]
    );

    if (!metrics) {
      return null;
    }

    // Calculate glucose tests per week
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    
    const weeklyTests = await this.db.get(
      `SELECT COUNT(*) as count FROM user_interaction_events 
       WHERE user_id = ? AND event_type = 'glucose_test' AND timestamp >= ?`,
      [userId, oneWeekAgo.toISOString()]
    );

    // Calculate app session duration (sum of all session durations)
    const sessions = await this.db.all(
      `SELECT timestamp, event_type FROM user_interaction_events 
       WHERE user_id = ? AND event_type IN ('session_start', 'session_end')
       ORDER BY timestamp ASC`,
      [userId]
    );

    let totalSessionDuration = 0;
    for (let i = 0; i < sessions.length - 1; i++) {
      if (sessions[i].event_type === 'session_start' && sessions[i + 1].event_type === 'session_end') {
        const start = new Date(sessions[i].timestamp);
        const end = new Date(sessions[i + 1].timestamp);
        totalSessionDuration += (end.getTime() - start.getTime()) / 1000; // Convert to seconds
      }
    }

    return {
      userId: metrics.user_id,
      dailyActiveUsers: metrics.daily_active_users,
      glucoseTestsPerWeek: weeklyTests.count,
      appSessionDuration: totalSessionDuration,
      featureUsage: {
        glucoseTests: metrics.glucose_tests,
        journalEntries: metrics.journal_entries,
        wellnessScoreViews: metrics.wellness_score_views,
        weeklyReportViews: metrics.weekly_report_views
      },
      lastActiveAt: new Date(metrics.last_active_at)
    };
  }

  /**
   * Get daily active users metrics for a date range
   */
  async getDailyActiveUsers(startDate: string, endDate: string): Promise<DailyActiveUserMetrics[]> {
    const results = await this.db.all(
      `SELECT date, active_user_count, new_user_count, returning_user_count 
       FROM daily_active_users 
       WHERE date >= ? AND date <= ?
       ORDER BY date DESC`,
      [startDate, endDate]
    );

    return results.map(row => ({
      date: row.date,
      activeUserCount: row.active_user_count,
      newUserCount: row.new_user_count,
      returningUserCount: row.returning_user_count
    }));
  }

  /**
   * Get user retention metrics
   */
  async getUserRetentionMetrics(userId: string): Promise<UserRetentionMetrics | null> {
    const metrics = await this.db.get(
      'SELECT * FROM user_retention_metrics WHERE user_id = ?',
      [userId]
    );

    if (!metrics) {
      return null;
    }

    return {
      userId: metrics.user_id,
      firstActiveDate: new Date(metrics.first_active_date),
      lastActiveDate: new Date(metrics.last_active_date),
      totalActiveDays: metrics.total_active_days,
      retentionRate: metrics.retention_rate
    };
  }

  /**
   * Get aggregated engagement metrics for all users
   */
  async getAggregatedEngagementMetrics(): Promise<{
    totalUsers: number;
    activeUsersToday: number;
    averageGlucoseTestsPerWeek: number;
    averageSessionDuration: number;
    totalGlucoseTests: number;
    totalJournalEntries: number;
  }> {
    const today = new Date().toISOString().split('T')[0];

    const totalUsers = await this.db.get('SELECT COUNT(*) as count FROM users');
    
    const activeToday = await this.db.get(
      'SELECT active_user_count FROM daily_active_users WHERE date = ?',
      [today]
    );

    const avgTests = await this.db.get(
      'SELECT AVG(glucose_tests_per_week) as avg FROM user_engagement_metrics'
    );

    const avgDuration = await this.db.get(
      'SELECT AVG(app_session_duration) as avg FROM user_engagement_metrics'
    );

    const totalTests = await this.db.get(
      'SELECT SUM(glucose_tests) as total FROM user_engagement_metrics'
    );

    const totalEntries = await this.db.get(
      'SELECT SUM(journal_entries) as total FROM user_engagement_metrics'
    );

    return {
      totalUsers: totalUsers.count || 0,
      activeUsersToday: activeToday?.active_user_count || 0,
      averageGlucoseTestsPerWeek: avgTests.avg || 0,
      averageSessionDuration: avgDuration.avg || 0,
      totalGlucoseTests: totalTests.total || 0,
      totalJournalEntries: totalEntries.total || 0
    };
  }
}
