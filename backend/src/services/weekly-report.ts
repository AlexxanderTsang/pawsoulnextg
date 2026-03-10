/**
 * Weekly Report Generation Service
 * Implements weekly goal achievement reporting with comprehensive health summaries
 * Requirements 6.1, 6.2, 6.3, 6.4
 */

import { DatabaseService } from './database.js';
import { GoalService } from './goal.js';
import { WellnessScoreService } from './wellness-score.js';
import {
  WeeklyReport,
  GoalProgressMetrics,
  GlucoseSummary,
  WeeklyReportGenerationInput
} from '../types/weekly-report.js';
import { BehavioralGoal, GoalProgress } from '../types/goal.js';
import { randomUUID } from 'crypto';

export class WeeklyReportService {
  constructor(
    private db: DatabaseService,
    private goalService: GoalService,
    private wellnessScoreService: WellnessScoreService
  ) {}

  /**
   * Generate weekly report for a pet
   * Requirement 6.1: Generate goal achievement reports with Weekly_Report_Score percentages
   */
  async generateWeeklyReport(input: WeeklyReportGenerationInput): Promise<WeeklyReport> {
    const { petId, userId, weekStartDate, weekEndDate } = input;

    // Get all goals for the pet (active and achieved within the week)
    const goals = await this.getGoalsForWeek(petId, weekStartDate, weekEndDate);

    // Calculate goal progress metrics for each goal
    const goalProgress = await this.calculateGoalProgressMetrics(goals, weekStartDate, weekEndDate);

    // Calculate overall goal achievement score (0-100%)
    const goalAchievementScore = this.calculateOverallGoalAchievementScore(goalProgress);

    // Get glucose summary for the week
    const glucoseSummary = await this.calculateGlucoseSummary(petId, weekStartDate, weekEndDate);

    // Get current wellness score
    const currentWellnessScore = await this.wellnessScoreService.getCurrentWellnessScore(petId);
    const wellnessScore = currentWellnessScore?.overallScore || 50;

    // Generate insights based on goal progress and glucose trends
    const insights = this.generateInsights(goalProgress, glucoseSummary, wellnessScore);

    // Generate actionable recommendations
    const recommendations = this.generateRecommendations(goalProgress, glucoseSummary);

    // Create weekly report
    const report: WeeklyReport = {
      id: randomUUID(),
      petId,
      userId,
      weekStartDate,
      weekEndDate,
      goalAchievementScore,
      wellnessScore,
      goalProgress,
      glucoseSummary,
      insights,
      recommendations,
      createdAt: new Date()
    };

    // Store weekly report
    await this.storeWeeklyReport(report);

    return report;
  }

  /**
   * Get goals for the specified week
   */
  private async getGoalsForWeek(
    petId: string,
    weekStartDate: Date,
    weekEndDate: Date
  ): Promise<BehavioralGoal[]> {
    const rows = await this.db.all(
      `SELECT * FROM behavioral_goals 
       WHERE pet_id = ? 
       AND (
         (status = 'active' AND created_at <= ?)
         OR (status = 'achieved' AND updated_at >= ? AND updated_at <= ?)
       )
       ORDER BY created_at ASC`,
      [petId, weekEndDate.toISOString(), weekStartDate.toISOString(), weekEndDate.toISOString()]
    );

    return rows.map(row => ({
      id: row.id,
      petId: row.pet_id,
      userId: row.user_id,
      title: row.title,
      description: row.description,
      goalType: row.goal_type,
      targetMetric: row.target_metric,
      targetValue: row.target_value,
      currentValue: row.current_value,
      unit: row.unit,
      timeline: new Date(row.timeline),
      status: row.status,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    }));
  }

  /**
   * Calculate goal progress metrics for all goals
   * Requirement 6.2: Add individual goal progress metrics (target vs. achieved percentages)
   */
  private async calculateGoalProgressMetrics(
    goals: BehavioralGoal[],
    weekStartDate: Date,
    weekEndDate: Date
  ): Promise<GoalProgressMetrics> {
    const metrics: GoalProgressMetrics = {};

    for (const goal of goals) {
      // Get progress records for this goal during the week
      const progressRecords = await this.getGoalProgressForWeek(goal.id, weekStartDate, weekEndDate);

      // Calculate average progress for the week
      const averageProgress = progressRecords.length > 0
        ? progressRecords.reduce((sum, p) => sum + p.progressValue, 0) / progressRecords.length
        : goal.currentValue;

      const achievementPercentage = Math.min(100, (averageProgress / goal.targetValue) * 100);

      // Categorize by goal type
      if (goal.goalType === 'activity' && goal.targetMetric.includes('steps')) {
        metrics.dailySteps = {
          target: goal.targetValue,
          achieved: Math.round(averageProgress),
          percentage: Math.round(achievementPercentage)
        };
      } else if (goal.goalType === 'calorie_intake') {
        metrics.calorieIntake = {
          target: goal.targetValue,
          achieved: Math.round(averageProgress),
          percentage: Math.round(achievementPercentage)
        };
      } else if (goal.goalType === 'hydration') {
        metrics.hydration = {
          target: goal.targetValue,
          achieved: Math.round(averageProgress),
          percentage: Math.round(achievementPercentage)
        };
      } else if (goal.goalType === 'glucose_stability') {
        metrics.glucoseStability = {
          target: `${goal.targetValue}% stability`,
          achieved: `${Math.round(averageProgress)}% stability`,
          percentage: Math.round(achievementPercentage)
        };
      } else {
        // Custom goals
        if (!metrics.customGoals) {
          metrics.customGoals = [];
        }
        metrics.customGoals.push({
          title: goal.title,
          target: goal.targetValue,
          achieved: Math.round(averageProgress),
          percentage: Math.round(achievementPercentage),
          unit: goal.unit
        });
      }
    }

    return metrics;
  }

  /**
   * Get goal progress records for a specific week
   */
  private async getGoalProgressForWeek(
    goalId: string,
    weekStartDate: Date,
    weekEndDate: Date
  ): Promise<GoalProgress[]> {
    const rows = await this.db.all(
      `SELECT * FROM goal_progress 
       WHERE goal_id = ? 
       AND timestamp >= ? 
       AND timestamp <= ?
       ORDER BY timestamp ASC`,
      [goalId, weekStartDate.toISOString(), weekEndDate.toISOString()]
    );

    return rows.map(row => ({
      goalId: row.goal_id,
      petId: row.pet_id,
      timestamp: new Date(row.timestamp),
      progressValue: row.progress_value,
      achievementPercentage: row.achievement_percentage,
      contributingFactors: JSON.parse(row.contributing_factors),
      confidence: row.confidence
    }));
  }

  /**
   * Calculate overall goal achievement score (0-100%)
   * Requirement 6.1: Create weekly goal achievement score calculation (0-100%)
   */
  private calculateOverallGoalAchievementScore(metrics: GoalProgressMetrics): number {
    const percentages: number[] = [];

    if (metrics.dailySteps) percentages.push(metrics.dailySteps.percentage);
    if (metrics.calorieIntake) percentages.push(metrics.calorieIntake.percentage);
    if (metrics.hydration) percentages.push(metrics.hydration.percentage);
    if (metrics.glucoseStability) percentages.push(metrics.glucoseStability.percentage);
    if (metrics.customGoals) {
      metrics.customGoals.forEach(g => percentages.push(g.percentage));
    }

    if (percentages.length === 0) {
      return 0; // No goals to track
    }

    // Calculate average achievement percentage across all goals
    const averagePercentage = percentages.reduce((sum, p) => sum + p, 0) / percentages.length;

    return Math.round(Math.min(100, Math.max(0, averagePercentage)));
  }

  /**
   * Calculate glucose summary for the week
   * Requirement 6.3: Create glucose trend analysis for weekly summaries
   */
  private async calculateGlucoseSummary(
    petId: string,
    weekStartDate: Date,
    weekEndDate: Date
  ): Promise<GlucoseSummary> {
    const rows = await this.db.all(
      `SELECT glucose_value, status FROM glucose_test_results 
       WHERE pet_id = ? 
       AND timestamp >= ? 
       AND timestamp <= ?
       AND processing_status = 'processed'`,
      [petId, weekStartDate.toISOString(), weekEndDate.toISOString()]
    );

    if (rows.length === 0) {
      return {
        averageGlucose: 0,
        trend: 'stable',
        testCount: 0,
        normalReadingsPercentage: 0,
        highReadingsCount: 0,
        lowReadingsCount: 0
      };
    }

    // Calculate average glucose
    const glucoseValues = rows.map(r => r.glucose_value);
    const averageGlucose = glucoseValues.reduce((sum, val) => sum + val, 0) / glucoseValues.length;

    // Count readings by status
    const normalCount = rows.filter(r => r.status === 'normal').length;
    const highCount = rows.filter(r => r.status === 'high' || r.status === 'slightly_high').length;
    const lowCount = rows.filter(r => r.status === 'low').length;

    const normalReadingsPercentage = (normalCount / rows.length) * 100;

    // Determine trend by comparing first half vs second half of week
    const midpoint = Math.floor(rows.length / 2);
    const firstHalfAvg = rows.slice(0, midpoint).reduce((sum, r) => sum + r.glucose_value, 0) / midpoint;
    const secondHalfAvg = rows.slice(midpoint).reduce((sum, r) => sum + r.glucose_value, 0) / (rows.length - midpoint);

    let trend: 'stable' | 'improving' | 'concerning';
    const trendDifference = secondHalfAvg - firstHalfAvg;

    if (Math.abs(trendDifference) < 5) {
      trend = 'stable';
    } else if (trendDifference < 0 && averageGlucose > 100) {
      // Decreasing when high is improving
      trend = 'improving';
    } else if (trendDifference > 0 && averageGlucose < 100) {
      // Increasing when low is improving
      trend = 'improving';
    } else if (highCount > normalCount || lowCount > normalCount / 2) {
      trend = 'concerning';
    } else {
      trend = 'stable';
    }

    return {
      averageGlucose: Math.round(averageGlucose * 10) / 10,
      trend,
      testCount: rows.length,
      normalReadingsPercentage: Math.round(normalReadingsPercentage),
      highReadingsCount: highCount,
      lowReadingsCount: lowCount
    };
  }

  /**
   * Generate insights based on goal progress and glucose trends
   */
  private generateInsights(
    goalProgress: GoalProgressMetrics,
    glucoseSummary: GlucoseSummary,
    wellnessScore: number
  ): string[] {
    const insights: string[] = [];

    // Wellness score insight
    if (wellnessScore >= 80) {
      insights.push(`Excellent wellness score of ${wellnessScore}/100 this week!`);
    } else if (wellnessScore >= 60) {
      insights.push(`Good wellness score of ${wellnessScore}/100 with room for improvement.`);
    } else {
      insights.push(`Wellness score of ${wellnessScore}/100 indicates areas needing attention.`);
    }

    // Glucose trend insights
    if (glucoseSummary.testCount > 0) {
      if (glucoseSummary.trend === 'improving') {
        insights.push(`Glucose levels are trending in a positive direction with ${glucoseSummary.normalReadingsPercentage}% normal readings.`);
      } else if (glucoseSummary.trend === 'concerning') {
        insights.push(`Glucose levels show concerning patterns with ${glucoseSummary.highReadingsCount} high readings this week.`);
      } else {
        insights.push(`Glucose levels remain stable with ${glucoseSummary.testCount} tests completed.`);
      }
    }

    // Goal achievement insights
    if (goalProgress.dailySteps && goalProgress.dailySteps.percentage >= 80) {
      insights.push(`Great job meeting activity goals with ${goalProgress.dailySteps.percentage}% achievement!`);
    } else if (goalProgress.dailySteps && goalProgress.dailySteps.percentage < 50) {
      insights.push(`Activity levels are below target - consider increasing daily walks or playtime.`);
    }

    if (goalProgress.glucoseStability && goalProgress.glucoseStability.percentage >= 80) {
      insights.push(`Glucose stability goal is on track at ${goalProgress.glucoseStability.percentage}%.`);
    }

    return insights;
  }

  /**
   * Generate actionable recommendations
   * Requirement 6.3: Implement actionable recommendations generation based on goal performance
   */
  private generateRecommendations(
    goalProgress: GoalProgressMetrics,
    glucoseSummary: GlucoseSummary
  ): string[] {
    const recommendations: string[] = [];

    // Activity recommendations
    if (goalProgress.dailySteps && goalProgress.dailySteps.percentage < 70) {
      recommendations.push('Increase daily walks by 10-15 minutes to meet activity goals.');
      recommendations.push('Try interactive play sessions to boost activity levels.');
    }

    // Hydration recommendations
    if (goalProgress.hydration && goalProgress.hydration.percentage < 70) {
      recommendations.push('Ensure fresh water is always available and encourage drinking.');
      recommendations.push('Consider adding water to meals to increase hydration.');
    }

    // Calorie recommendations
    if (goalProgress.calorieIntake) {
      if (goalProgress.calorieIntake.percentage > 110) {
        recommendations.push('Monitor treat portions - calorie intake is above target.');
      } else if (goalProgress.calorieIntake.percentage < 80) {
        recommendations.push('Ensure adequate food intake - calories are below target.');
      }
    }

    // Glucose recommendations
    if (glucoseSummary.highReadingsCount > 3) {
      recommendations.push('Review diet and treat frequency - multiple high glucose readings detected.');
      recommendations.push('Consider consulting your veterinarian about glucose management.');
    } else if (glucoseSummary.lowReadingsCount > 2) {
      recommendations.push('Monitor for signs of low energy - several low glucose readings detected.');
      recommendations.push('Ensure consistent meal timing and adequate food portions.');
    }

    // General recommendations
    if (glucoseSummary.testCount < 3) {
      recommendations.push('Aim for at least 3-4 glucose tests per week for better health tracking.');
    }

    if (recommendations.length === 0) {
      recommendations.push('Keep up the great work with your current routine!');
      recommendations.push('Continue regular glucose monitoring and activity tracking.');
    }

    return recommendations;
  }

  /**
   * Store weekly report in database
   */
  private async storeWeeklyReport(report: WeeklyReport): Promise<void> {
    await this.db.run(
      `INSERT INTO weekly_reports (
        id, pet_id, user_id, week_start_date, week_end_date,
        goal_achievement_score, wellness_score, goal_progress,
        glucose_summary, insights, recommendations, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        report.id,
        report.petId,
        report.userId,
        report.weekStartDate.toISOString(),
        report.weekEndDate.toISOString(),
        report.goalAchievementScore,
        report.wellnessScore,
        JSON.stringify(report.goalProgress),
        JSON.stringify(report.glucoseSummary),
        JSON.stringify(report.insights),
        JSON.stringify(report.recommendations),
        report.createdAt.toISOString()
      ]
    );
  }

  /**
   * Get weekly report by ID
   */
  async getWeeklyReportById(reportId: string): Promise<WeeklyReport | null> {
    const row = await this.db.get(
      'SELECT * FROM weekly_reports WHERE id = ?',
      [reportId]
    );

    if (!row) return null;

    return this.mapRowToWeeklyReport(row);
  }

  /**
   * Get weekly reports for a pet
   */
  async getWeeklyReportsByPetId(petId: string, limit: number = 10): Promise<WeeklyReport[]> {
    const rows = await this.db.all(
      'SELECT * FROM weekly_reports WHERE pet_id = ? ORDER BY week_start_date DESC LIMIT ?',
      [petId, limit]
    );

    return rows.map(row => this.mapRowToWeeklyReport(row));
  }

  /**
   * Get most recent weekly report for a pet
   */
  async getMostRecentWeeklyReport(petId: string): Promise<WeeklyReport | null> {
    const row = await this.db.get(
      'SELECT * FROM weekly_reports WHERE pet_id = ? ORDER BY week_start_date DESC LIMIT 1',
      [petId]
    );

    if (!row) return null;

    return this.mapRowToWeeklyReport(row);
  }

  /**
   * Helper method to map database row to WeeklyReport
   */
  private mapRowToWeeklyReport(row: any): WeeklyReport {
    return {
      id: row.id,
      petId: row.pet_id,
      userId: row.user_id,
      weekStartDate: new Date(row.week_start_date),
      weekEndDate: new Date(row.week_end_date),
      goalAchievementScore: row.goal_achievement_score,
      wellnessScore: row.wellness_score,
      goalProgress: JSON.parse(row.goal_progress),
      glucoseSummary: JSON.parse(row.glucose_summary),
      insights: JSON.parse(row.insights),
      recommendations: JSON.parse(row.recommendations),
      createdAt: new Date(row.created_at)
    };
  }
}
