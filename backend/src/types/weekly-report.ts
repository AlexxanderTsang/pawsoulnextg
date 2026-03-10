/**
 * Weekly Report Data Models
 * Implements interfaces for weekly goal achievement reporting
 */

export interface WeeklyReport {
  id: string;
  petId: string;
  userId: string;
  weekStartDate: Date;
  weekEndDate: Date;
  goalAchievementScore: number; // 0-100% overall goal progress
  wellnessScore: number; // 0-100 current health status
  goalProgress: GoalProgressMetrics;
  glucoseSummary: GlucoseSummary;
  insights: string[];
  recommendations: string[];
  createdAt: Date;
}

export interface GoalProgressMetrics {
  dailySteps?: { target: number; achieved: number; percentage: number };
  calorieIntake?: { target: number; achieved: number; percentage: number };
  hydration?: { target: number; achieved: number; percentage: number };
  glucoseStability?: { target: string; achieved: string; percentage: number };
  customGoals?: Array<{
    title: string;
    target: number;
    achieved: number;
    percentage: number;
    unit: string;
  }>;
}

export interface GlucoseSummary {
  averageGlucose: number;
  trend: 'stable' | 'improving' | 'concerning';
  testCount: number;
  normalReadingsPercentage: number;
  highReadingsCount: number;
  lowReadingsCount: number;
}

export interface WeeklyReportGenerationInput {
  petId: string;
  userId: string;
  weekStartDate: Date;
  weekEndDate: Date;
}
