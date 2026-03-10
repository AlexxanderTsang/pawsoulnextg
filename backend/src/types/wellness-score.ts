/**
 * Wellness Score Data Models
 * Implements interfaces for AI-calculated overall health metrics
 */

export interface WellnessScore {
  id: string;
  petId: string;
  overallScore: number; // 0-100
  components: WellnessScoreComponents;
  lastUpdated: Date;
  trendDirection: 'improving' | 'stable' | 'declining';
  explanation: string;
  createdAt: Date;
}

export interface WellnessScoreComponents {
  glucoseStability: number; // 0-100
  activityLevel: 'High' | 'Moderate' | 'Low';
  moodIndicator: 'Playful' | 'Calm' | 'Energetic' | 'Unknown';
  goalProgress: number; // 0-100
}

export interface WellnessScoreHistory {
  petId: string;
  scores: WellnessScoreSnapshot[];
}

export interface WellnessScoreSnapshot {
  timestamp: Date;
  overallScore: number;
  components: WellnessScoreComponents;
}

export interface WellnessScoreCalculationInput {
  petId: string;
  recentGlucoseReadings: GlucoseReading[];
  recentBehavioralData: BehavioralData[];
  goalAchievements: GoalAchievement[];
}

export interface GlucoseReading {
  value: number;
  timestamp: Date;
  status: 'normal' | 'slightly_high' | 'high' | 'low';
}

export interface BehavioralData {
  type: 'activity' | 'mood' | 'social' | 'eating' | 'sleeping';
  value: number; // normalized 0-1
  timestamp: Date;
}

export interface GoalAchievement {
  goalId: string;
  targetValue: number;
  currentValue: number;
  achievementPercentage: number;
}
