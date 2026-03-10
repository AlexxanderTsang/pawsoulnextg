/**
 * Goal Management Service
 * Implements goal definition storage, progress tracking, and achievement calculation
 */

import { DatabaseService } from './database.js';
import {
  BehavioralGoal,
  GoalProgress,
  GoalAchievementNotification,
  GoalEvaluationInput,
  GoalAchievementCalculation
} from '../types/goal.js';
import { randomUUID } from 'crypto';

export class GoalService {
  constructor(private db: DatabaseService) {}

  /**
   * Create a new goal for a pet
   * Requirement 4.1: Store goal definitions with target metrics and timelines
   */
  async createGoal(
    petId: string,
    userId: string,
    title: string,
    description: string,
    goalType: 'glucose_stability' | 'activity' | 'hydration' | 'calorie_intake' | 'custom',
    targetMetric: string,
    targetValue: number,
    unit: string,
    timeline: Date
  ): Promise<BehavioralGoal> {
    const goalId = randomUUID();
    const now = new Date().toISOString();

    await this.db.run(
      `INSERT INTO behavioral_goals 
       (id, pet_id, user_id, title, description, goal_type, target_metric, target_value, current_value, unit, timeline, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [goalId, petId, userId, title, description, goalType, targetMetric, targetValue, 0, unit, timeline.toISOString(), 'active', now, now]
    );

    return {
      id: goalId,
      petId,
      userId,
      title,
      description,
      goalType,
      targetMetric,
      targetValue,
      currentValue: 0,
      unit,
      timeline,
      status: 'active',
      createdAt: new Date(now),
      updatedAt: new Date(now)
    };
  }

  /**
   * Get goal by ID
   */
  async getGoalById(goalId: string): Promise<BehavioralGoal | null> {
    const row = await this.db.get(
      'SELECT * FROM behavioral_goals WHERE id = ?',
      [goalId]
    );

    if (!row) return null;

    return this.mapRowToGoal(row);
  }

  /**
   * Get all goals for a pet
   */
  async getGoalsByPetId(petId: string): Promise<BehavioralGoal[]> {
    const rows = await this.db.all(
      'SELECT * FROM behavioral_goals WHERE pet_id = ? ORDER BY created_at DESC',
      [petId]
    );

    return rows.map(row => this.mapRowToGoal(row));
  }

  /**
   * Get active goals for a pet
   */
  async getActiveGoalsByPetId(petId: string): Promise<BehavioralGoal[]> {
    const rows = await this.db.all(
      'SELECT * FROM behavioral_goals WHERE pet_id = ? AND status = ? ORDER BY timeline ASC',
      [petId, 'active']
    );

    return rows.map(row => this.mapRowToGoal(row));
  }

  /**
   * Update goal progress
   * Requirement 4.1: Track goal progress with glucose and behavioral indicators
   */
  async updateGoalProgress(
    goalId: string,
    progressValue: number,
    contributingFactors: string[],
    confidence: number
  ): Promise<GoalProgress> {
    const goal = await this.getGoalById(goalId);
    if (!goal) {
      throw new Error(`Goal ${goalId} not found`);
    }

    const now = new Date();
    const progressId = randomUUID();

    // Calculate achievement percentage
    const achievementPercentage = Math.min(100, (progressValue / goal.targetValue) * 100);

    // Store progress record
    await this.db.run(
      `INSERT INTO goal_progress 
       (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        progressId,
        goalId,
        goal.petId,
        now.toISOString(),
        progressValue,
        achievementPercentage,
        JSON.stringify(contributingFactors),
        confidence,
        now.toISOString()
      ]
    );

    // Update current value in goal
    await this.db.run(
      'UPDATE behavioral_goals SET current_value = ?, updated_at = ? WHERE id = ?',
      [progressValue, now.toISOString(), goalId]
    );

    // Check if goal is achieved
    if (achievementPercentage >= 100 && goal.status === 'active') {
      await this.updateGoalStatus(goalId, 'achieved');
    }

    return {
      goalId,
      petId: goal.petId,
      timestamp: now,
      progressValue,
      achievementPercentage,
      contributingFactors,
      confidence
    };
  }

  /**
   * Calculate goal achievement
   * Requirement 4.1: Add goal achievement calculation logic
   */
  async calculateGoalAchievement(goalId: string): Promise<GoalAchievementCalculation> {
    const goal = await this.getGoalById(goalId);
    if (!goal) {
      throw new Error(`Goal ${goalId} not found`);
    }

    const achievementPercentage = Math.min(100, (goal.currentValue / goal.targetValue) * 100);
    
    // Calculate days remaining
    const now = new Date();
    const daysRemaining = Math.max(0, Math.ceil((goal.timeline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

    // Calculate projected completion based on current progress rate
    const daysSinceStart = Math.ceil((now.getTime() - goal.createdAt.getTime()) / (1000 * 60 * 60 * 24));
    const progressRate = daysSinceStart > 0 ? goal.currentValue / daysSinceStart : 0;
    const projectedCompletion = progressRate > 0 ? (goal.targetValue / progressRate) : Infinity;

    // Determine status
    let status: 'on_track' | 'behind' | 'achieved' | 'at_risk';
    if (achievementPercentage >= 100) {
      status = 'achieved';
    } else if (daysRemaining === 0) {
      status = 'at_risk';
    } else if (projectedCompletion <= daysRemaining) {
      status = 'on_track';
    } else {
      status = 'behind';
    }

    return {
      goalId,
      targetValue: goal.targetValue,
      currentValue: goal.currentValue,
      achievementPercentage,
      status,
      daysRemaining,
      projectedCompletion: Math.round(projectedCompletion)
    };
  }

  /**
   * Update goal status
   */
  async updateGoalStatus(
    goalId: string,
    status: 'active' | 'achieved' | 'missed' | 'paused'
  ): Promise<void> {
    await this.db.run(
      'UPDATE behavioral_goals SET status = ?, updated_at = ? WHERE id = ?',
      [status, new Date().toISOString(), goalId]
    );
  }

  /**
   * Create goal achievement notification
   */
  async createGoalNotification(
    goalId: string,
    petId: string,
    userId: string,
    notificationType: 'milestone' | 'achieved' | 'missed' | 'reminder',
    message: string,
    context: string
  ): Promise<GoalAchievementNotification> {
    const notificationId = randomUUID();
    const now = new Date();

    await this.db.run(
      `INSERT INTO goal_notifications 
       (id, goal_id, pet_id, user_id, notification_type, message, context, timestamp, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [notificationId, goalId, petId, userId, notificationType, message, context, now.toISOString(), now.toISOString()]
    );

    return {
      goalId,
      petId,
      userId,
      notificationType,
      message,
      timestamp: now,
      context
    };
  }

  /**
   * Get goal progress history
   */
  async getGoalProgressHistory(goalId: string): Promise<GoalProgress[]> {
    const rows = await this.db.all(
      'SELECT * FROM goal_progress WHERE goal_id = ? ORDER BY timestamp DESC',
      [goalId]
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
   * Helper method to map database row to BehavioralGoal
   */
  private mapRowToGoal(row: any): BehavioralGoal {
    return {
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
    };
  }
}
