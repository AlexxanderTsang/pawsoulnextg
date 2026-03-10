/**
 * Goal Progress Evaluation Service
 * Implements progress evaluation for glucose stability, activity, hydration, and calorie intake goals
 * Requirements 4.2, 4.3
 */

import { DatabaseService } from './database.js';
import { GoalService } from './goal.js';
import {
  BehavioralGoal,
  GoalEvaluationInput,
  GlucoseReading,
  ActivityData,
  HydrationData,
  CalorieData
} from '../types/goal.js';

export class GoalEvaluationService {
  constructor(
    private db: DatabaseService,
    private goalService: GoalService
  ) {}

  /**
   * Evaluate progress toward glucose stability goals
   * Requirement 4.2: Evaluate progress toward glucose stability goals
   */
  async evaluateGlucoseStabilityGoal(
    goal: BehavioralGoal,
    recentGlucoseReadings: GlucoseReading[]
  ): Promise<{ progressValue: number; contributingFactors: string[]; confidence: number }> {
    if (recentGlucoseReadings.length === 0) {
      return {
        progressValue: 0,
        contributingFactors: ['No glucose readings available'],
        confidence: 0
      };
    }

    // Calculate glucose stability metrics
    const glucoseValues = recentGlucoseReadings.map(r => r.value);
    const averageGlucose = glucoseValues.reduce((sum, val) => sum + val, 0) / glucoseValues.length;
    const variance = glucoseValues.reduce((sum, val) => sum + Math.pow(val - averageGlucose, 2), 0) / glucoseValues.length;
    const standardDeviation = Math.sqrt(variance);

    // Calculate stability score (lower standard deviation = more stable)
    // Target: standard deviation < 15 mg/dL is excellent, < 25 is good
    const stabilityScore = Math.max(0, 100 - (standardDeviation * 4));

    // Count readings in normal range
    const normalReadings = recentGlucoseReadings.filter(r => r.status === 'normal').length;
    const normalPercentage = (normalReadings / recentGlucoseReadings.length) * 100;

    // Combine metrics for overall progress
    const progressValue = (stabilityScore * 0.6) + (normalPercentage * 0.4);

    const contributingFactors = [
      `${recentGlucoseReadings.length} glucose readings analyzed`,
      `Average glucose: ${averageGlucose.toFixed(1)} mg/dL`,
      `Standard deviation: ${standardDeviation.toFixed(1)} mg/dL`,
      `${normalPercentage.toFixed(0)}% readings in normal range`
    ];

    // Confidence based on sample size
    const confidence = Math.min(1.0, recentGlucoseReadings.length / 20);

    return {
      progressValue: Math.round(progressValue),
      contributingFactors,
      confidence
    };
  }

  /**
   * Evaluate progress toward activity goals
   * Requirement 4.3: Add activity goal tracking (daily steps, exercise)
   */
  async evaluateActivityGoal(
    goal: BehavioralGoal,
    recentActivityData: ActivityData[]
  ): Promise<{ progressValue: number; contributingFactors: string[]; confidence: number }> {
    if (recentActivityData.length === 0) {
      return {
        progressValue: 0,
        contributingFactors: ['No activity data available'],
        confidence: 0
      };
    }

    // Calculate average daily steps or exercise minutes based on target metric
    let progressValue = 0;
    const contributingFactors: string[] = [];

    if (goal.targetMetric.includes('steps')) {
      const totalSteps = recentActivityData.reduce((sum, data) => sum + data.steps, 0);
      const averageSteps = totalSteps / recentActivityData.length;
      progressValue = (averageSteps / goal.targetValue) * 100;
      
      contributingFactors.push(
        `${recentActivityData.length} days of activity tracked`,
        `Average daily steps: ${Math.round(averageSteps)}`,
        `Target: ${goal.targetValue} steps/day`
      );
    } else if (goal.targetMetric.includes('exercise')) {
      const totalExercise = recentActivityData.reduce((sum, data) => sum + data.exerciseMinutes, 0);
      const averageExercise = totalExercise / recentActivityData.length;
      progressValue = (averageExercise / goal.targetValue) * 100;
      
      contributingFactors.push(
        `${recentActivityData.length} days of activity tracked`,
        `Average daily exercise: ${Math.round(averageExercise)} minutes`,
        `Target: ${goal.targetValue} minutes/day`
      );
    }

    // Confidence based on sample size (at least 7 days for good confidence)
    const confidence = Math.min(1.0, recentActivityData.length / 7);

    return {
      progressValue: Math.round(progressValue),
      contributingFactors,
      confidence
    };
  }

  /**
   * Evaluate progress toward hydration goals
   * Requirement 4.3: Implement hydration goal monitoring
   */
  async evaluateHydrationGoal(
    goal: BehavioralGoal,
    recentHydrationData: HydrationData[]
  ): Promise<{ progressValue: number; contributingFactors: string[]; confidence: number }> {
    if (recentHydrationData.length === 0) {
      return {
        progressValue: 0,
        contributingFactors: ['No hydration data available'],
        confidence: 0
      };
    }

    // Calculate average daily water intake
    const totalWater = recentHydrationData.reduce((sum, data) => sum + data.waterIntakeMl, 0);
    const averageWater = totalWater / recentHydrationData.length;
    const progressValue = (averageWater / goal.targetValue) * 100;

    const contributingFactors = [
      `${recentHydrationData.length} days of hydration tracked`,
      `Average daily water intake: ${Math.round(averageWater)} ml`,
      `Target: ${goal.targetValue} ml/day`
    ];

    // Confidence based on sample size
    const confidence = Math.min(1.0, recentHydrationData.length / 7);

    return {
      progressValue: Math.round(progressValue),
      contributingFactors,
      confidence
    };
  }

  /**
   * Evaluate progress toward calorie intake goals
   * Requirement 4.3: Implement calorie intake goal monitoring
   */
  async evaluateCalorieIntakeGoal(
    goal: BehavioralGoal,
    recentCalorieData: CalorieData[]
  ): Promise<{ progressValue: number; contributingFactors: string[]; confidence: number }> {
    if (recentCalorieData.length === 0) {
      return {
        progressValue: 0,
        contributingFactors: ['No calorie data available'],
        confidence: 0
      };
    }

    // Calculate average daily calorie intake
    const totalCalories = recentCalorieData.reduce((sum, data) => sum + data.caloriesConsumed, 0);
    const averageCalories = totalCalories / recentCalorieData.length;
    const progressValue = (averageCalories / goal.targetValue) * 100;

    const contributingFactors = [
      `${recentCalorieData.length} days of calorie tracking`,
      `Average daily calories: ${Math.round(averageCalories)} kcal`,
      `Target: ${goal.targetValue} kcal/day`
    ];

    // Confidence based on sample size
    const confidence = Math.min(1.0, recentCalorieData.length / 7);

    return {
      progressValue: Math.round(progressValue),
      contributingFactors,
      confidence
    };
  }

  /**
   * Evaluate goal progress based on goal type
   * Automatically selects the appropriate evaluation method
   */
  async evaluateGoalProgress(input: GoalEvaluationInput): Promise<void> {
    const { goal, recentGlucoseReadings, recentActivityData, recentHydrationData, recentCalorieData } = input;

    let result: { progressValue: number; contributingFactors: string[]; confidence: number };

    switch (goal.goalType) {
      case 'glucose_stability':
        result = await this.evaluateGlucoseStabilityGoal(goal, recentGlucoseReadings || []);
        break;
      
      case 'activity':
        result = await this.evaluateActivityGoal(goal, recentActivityData || []);
        break;
      
      case 'hydration':
        result = await this.evaluateHydrationGoal(goal, recentHydrationData || []);
        break;
      
      case 'calorie_intake':
        result = await this.evaluateCalorieIntakeGoal(goal, recentCalorieData || []);
        break;
      
      default:
        throw new Error(`Unsupported goal type: ${goal.goalType}`);
    }

    // Update goal progress
    await this.goalService.updateGoalProgress(
      goal.id,
      result.progressValue,
      result.contributingFactors,
      result.confidence
    );
  }

  /**
   * Evaluate all active goals for a pet
   */
  async evaluateAllGoalsForPet(petId: string): Promise<void> {
    const activeGoals = await this.goalService.getActiveGoalsByPetId(petId);

    for (const goal of activeGoals) {
      // Fetch recent data based on goal type
      const input: GoalEvaluationInput = {
        goal
      };

      if (goal.goalType === 'glucose_stability') {
        input.recentGlucoseReadings = await this.getRecentGlucoseReadings(petId, 14); // Last 14 days
      } else if (goal.goalType === 'activity') {
        input.recentActivityData = await this.getRecentActivityData(petId, 7); // Last 7 days
      } else if (goal.goalType === 'hydration') {
        input.recentHydrationData = await this.getRecentHydrationData(petId, 7); // Last 7 days
      } else if (goal.goalType === 'calorie_intake') {
        input.recentCalorieData = await this.getRecentCalorieData(petId, 7); // Last 7 days
      }

      await this.evaluateGoalProgress(input);
    }
  }

  /**
   * Helper: Get recent glucose readings for a pet
   */
  private async getRecentGlucoseReadings(petId: string, days: number): Promise<GlucoseReading[]> {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    
    const rows = await this.db.all(
      `SELECT glucose_value, timestamp, status 
       FROM glucose_test_results 
       WHERE pet_id = ? AND timestamp >= ? 
       ORDER BY timestamp DESC`,
      [petId, cutoffDate.toISOString()]
    );

    return rows.map(row => ({
      value: row.glucose_value,
      timestamp: new Date(row.timestamp),
      status: row.status
    }));
  }

  /**
   * Helper: Get recent activity data for a pet
   * Note: This would need an activity_data table in production
   */
  private async getRecentActivityData(petId: string, days: number): Promise<ActivityData[]> {
    // Placeholder - would query activity_data table
    return [];
  }

  /**
   * Helper: Get recent hydration data for a pet
   * Note: This would need a hydration_data table in production
   */
  private async getRecentHydrationData(petId: string, days: number): Promise<HydrationData[]> {
    // Placeholder - would query hydration_data table
    return [];
  }

  /**
   * Helper: Get recent calorie data for a pet
   * Note: This would need a calorie_data table in production
   */
  private async getRecentCalorieData(petId: string, days: number): Promise<CalorieData[]> {
    // Placeholder - would query calorie_data table
    return [];
  }
}
