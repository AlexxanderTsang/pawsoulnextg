/**
 * Goal Management Data Models
 * Implements interfaces for goal definition, tracking, and achievement calculation
 */

export interface BehavioralGoal {
  id: string;
  petId: string;
  userId: string;
  title: string;
  description: string;
  goalType: 'glucose_stability' | 'activity' | 'hydration' | 'calorie_intake' | 'custom';
  targetMetric: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  timeline: Date;
  status: 'active' | 'achieved' | 'missed' | 'paused';
  createdAt: Date;
  updatedAt: Date;
}

export interface GoalProgress {
  goalId: string;
  petId: string;
  timestamp: Date;
  progressValue: number;
  achievementPercentage: number;
  contributingFactors: string[];
  confidence: number;
}

export interface GoalAchievementNotification {
  goalId: string;
  petId: string;
  userId: string;
  notificationType: 'milestone' | 'achieved' | 'missed' | 'reminder';
  message: string;
  timestamp: Date;
  context: string;
}

export interface GoalEvaluationInput {
  goal: BehavioralGoal;
  recentGlucoseReadings?: GlucoseReading[];
  recentActivityData?: ActivityData[];
  recentHydrationData?: HydrationData[];
  recentCalorieData?: CalorieData[];
}

export interface GlucoseReading {
  value: number;
  timestamp: Date;
  status: 'normal' | 'slightly_high' | 'high' | 'low';
}

export interface ActivityData {
  steps: number;
  exerciseMinutes: number;
  timestamp: Date;
}

export interface HydrationData {
  waterIntakeMl: number;
  timestamp: Date;
}

export interface CalorieData {
  caloriesConsumed: number;
  timestamp: Date;
}

export interface GoalAchievementCalculation {
  goalId: string;
  targetValue: number;
  currentValue: number;
  achievementPercentage: number;
  status: 'on_track' | 'behind' | 'achieved' | 'at_risk';
  daysRemaining: number;
  projectedCompletion: number;
}
