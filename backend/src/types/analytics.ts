/**
 * Analytics Types
 * Type definitions for user engagement metrics and analytics
 */

export interface UserEngagementMetrics {
  userId: string;
  dailyActiveUsers: number;
  glucoseTestsPerWeek: number;
  appSessionDuration: number; // in seconds
  featureUsage: {
    glucoseTests: number;
    journalEntries: number;
    wellnessScoreViews: number;
    weeklyReportViews: number;
  };
  lastActiveAt: Date;
}

export interface UserInteractionEvent {
  id: string;
  userId: string;
  petId?: string;
  eventType: 'glucose_test' | 'journal_entry' | 'wellness_score_view' | 'weekly_report_view' | 'session_start' | 'session_end';
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface DailyActiveUserMetrics {
  date: string;
  activeUserCount: number;
  newUserCount: number;
  returningUserCount: number;
}

export interface UserRetentionMetrics {
  userId: string;
  firstActiveDate: Date;
  lastActiveDate: Date;
  totalActiveDays: number;
  retentionRate: number; // percentage
}
