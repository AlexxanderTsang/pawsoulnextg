/**
 * Wellness Score Service
 * Calculates overall wellness scores combining glucose stability, activity, mood, and goals
 */

import { DatabaseService } from './database';
import { 
  WellnessScore, 
  WellnessScoreComponents,
  WellnessScoreCalculationInput,
  GlucoseReading,
  BehavioralData,
  GoalAchievement,
  WellnessScoreHistory,
  WellnessScoreSnapshot
} from '@/types/wellness-score';
import { logger, LogLevel } from './logger';
import { performanceMonitor } from './performance-monitor';
import { v4 as uuidv4 } from 'uuid';

export class WellnessScoreService {
  private db: DatabaseService;
  
  // Weights for overall score calculation
  private readonly GLUCOSE_WEIGHT = 0.40;
  private readonly ACTIVITY_WEIGHT = 0.25;
  private readonly MOOD_WEIGHT = 0.15;
  private readonly GOAL_WEIGHT = 0.20;
  
  // Lookback period for data collection (days)
  private readonly LOOKBACK_DAYS = 7;

  constructor(db: DatabaseService) {
    this.db = db;
  }

  /**
   * Calculate and update wellness score for a pet
   */
  async calculateWellnessScore(petId: string): Promise<WellnessScore> {
    const startTime = Date.now();
    const operationId = uuidv4();
    performanceMonitor.startOperation(operationId, 'wellness_score', { petId });
    
    try {
      // Gather input data
      const input = await this.gatherCalculationInput(petId);
      
      // Calculate components
      const components = await this.calculateComponents(input);
      
      // Calculate overall score
      const overallScore = this.calculateOverallScore(components);
      
      // Determine trend direction
      const trendDirection = await this.determineTrendDirection(petId, overallScore);
      
      // Generate explanation
      const explanation = this.generateExplanation(components, overallScore);
      
      // Build reasoning chain
      const reasoningChain = [
        `Gathered ${input.recentGlucoseReadings.length} glucose readings from last ${this.LOOKBACK_DAYS} days`,
        `Glucose stability score: ${components.glucoseStability.toFixed(1)} (weight: ${this.GLUCOSE_WEIGHT})`,
        `Activity level: ${components.activityLevel} (weight: ${this.ACTIVITY_WEIGHT})`,
        `Mood indicator: ${components.moodIndicator} (weight: ${this.MOOD_WEIGHT})`,
        `Goal progress: ${components.goalProgress.toFixed(1)} (weight: ${this.GOAL_WEIGHT})`,
        `Overall score calculated: ${overallScore.toFixed(1)} → ${Math.round(overallScore)}`,
        `Trend direction: ${trendDirection}`
      ];
      
      // Create wellness score object
      const wellnessScore: WellnessScore = {
        id: uuidv4(),
        petId,
        overallScore: Math.round(overallScore),
        components,
        lastUpdated: new Date(),
        trendDirection,
        explanation,
        createdAt: new Date()
      };
      
      // Store wellness score
      await this.storeWellnessScore(wellnessScore);
      
      const calculationTime = Date.now() - startTime;
      
      // Log wellness score calculation with reasoning chain
      logger.logWellnessScore(LogLevel.INFO, 'Wellness score calculated', {
        petId,
        overallScore: Math.round(overallScore),
        components,
        decisionInputs: {
          recentGlucoseReadings: input.recentGlucoseReadings.map(r => r.value),
          behavioralIndicators: input.recentBehavioralData,
          goalAchievements: input.goalAchievements
        },
        reasoningChain,
        calculationTimeMs: calculationTime
      });
      
      performanceMonitor.endOperation(operationId, true, {
        overallScore: Math.round(overallScore),
        trendDirection
      });
      
      return wellnessScore;
    } catch (error) {
      performanceMonitor.endOperation(operationId, false, { error: 'exception' });
      throw error;
    }
  }

  /**
   * Gather all necessary data for wellness score calculation
   */
  private async gatherCalculationInput(petId: string): Promise<WellnessScoreCalculationInput> {
    const lookbackDate = new Date(Date.now() - this.LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    
    // Get recent glucose readings
    const glucoseRows = await this.db.all(`
      SELECT glucose_value, timestamp, status
      FROM glucose_test_results
      WHERE pet_id = ?
        AND processing_status = 'processed'
        AND timestamp >= ?
      ORDER BY timestamp DESC
      LIMIT 50
    `, [petId, lookbackDate.toISOString()]);
    
    const recentGlucoseReadings: GlucoseReading[] = glucoseRows.map(row => ({
      value: row.glucose_value,
      timestamp: new Date(row.timestamp),
      status: row.status
    }));
    
    // Get recent behavioral data from journal entries
    const behavioralRows = await this.db.all(`
      SELECT content, timestamp, entry_type
      FROM journal_entries
      WHERE pet_id = ?
        AND timestamp >= ?
        AND processing_status = 'processed'
      ORDER BY timestamp DESC
      LIMIT 30
    `, [petId, lookbackDate.toISOString()]);
    
    const recentBehavioralData: BehavioralData[] = this.extractBehavioralData(behavioralRows);
    
    // Get goal achievements (placeholder - will be implemented in goal tracking task)
    const goalAchievements: GoalAchievement[] = [];
    
    return {
      petId,
      recentGlucoseReadings,
      recentBehavioralData,
      goalAchievements
    };
  }

  /**
   * Extract behavioral data from journal entries
   */
  private extractBehavioralData(journalRows: any[]): BehavioralData[] {
    const behavioralData: BehavioralData[] = [];
    
    for (const row of journalRows) {
      const content = row.content.toLowerCase();
      const timestamp = new Date(row.timestamp);
      
      // Extract activity indicators
      if (/walk|run|play|exercise|active|energetic|fetch|park|hike|jog/i.test(content)) {
        // Determine activity intensity
        let value = 0.5; // moderate default
        if (/very active|high energy|intense|vigorous/i.test(content)) {
          value = 0.9;
        } else if (/light|gentle|short/i.test(content)) {
          value = 0.3;
        }
        
        behavioralData.push({
          type: 'activity',
          value,
          timestamp
        });
      }
      
      // Extract mood indicators
      if (/playful|happy|excited|energetic|calm|relaxed|content/i.test(content)) {
        let value = 0.7; // positive default
        if (/very playful|extremely happy|excited/i.test(content)) {
          value = 0.9;
        } else if (/calm|relaxed|content/i.test(content)) {
          value = 0.6;
        }
        
        behavioralData.push({
          type: 'mood',
          value,
          timestamp
        });
      }
      
      // Extract eating patterns
      if (/ate|eating|meal|food|appetite/i.test(content)) {
        let value = 0.7; // normal default
        if (/good appetite|ate well|finished meal/i.test(content)) {
          value = 0.9;
        } else if (/poor appetite|didn't eat|refused/i.test(content)) {
          value = 0.3;
        }
        
        behavioralData.push({
          type: 'eating',
          value,
          timestamp
        });
      }
    }
    
    return behavioralData;
  }

  /**
   * Calculate wellness score components
   */
  private async calculateComponents(input: WellnessScoreCalculationInput): Promise<WellnessScoreComponents> {
    // Calculate glucose stability score
    const glucoseStability = this.calculateGlucoseStability(input.recentGlucoseReadings);
    
    // Determine activity level
    const activityLevel = this.determineActivityLevel(input.recentBehavioralData);
    
    // Determine mood indicator
    const moodIndicator = this.determineMoodIndicator(input.recentBehavioralData);
    
    // Calculate goal progress
    const goalProgress = this.calculateGoalProgress(input.goalAchievements);
    
    return {
      glucoseStability,
      activityLevel,
      moodIndicator,
      goalProgress
    };
  }

  /**
   * Calculate glucose stability score (0-100)
   */
  private calculateGlucoseStability(readings: GlucoseReading[]): number {
    if (readings.length === 0) {
      return 50; // Neutral score with no data
    }
    
    // Calculate percentage of normal readings
    const normalReadings = readings.filter(r => r.status === 'normal').length;
    const normalPercentage = (normalReadings / readings.length) * 100;
    
    // Calculate coefficient of variation (CV) for stability
    const values = readings.map(r => r.value);
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
    const stdDev = Math.sqrt(variance);
    const cv = (stdDev / mean) * 100;
    
    // Lower CV = more stable = higher score
    // CV < 10% is excellent, CV > 30% is poor
    let stabilityScore = 100;
    if (cv > 30) {
      stabilityScore = 40;
    } else if (cv > 20) {
      stabilityScore = 60;
    } else if (cv > 10) {
      stabilityScore = 80;
    }
    
    // Combine normal percentage and stability
    const glucoseScore = (normalPercentage * 0.6) + (stabilityScore * 0.4);
    
    return Math.round(Math.max(0, Math.min(100, glucoseScore)));
  }

  /**
   * Determine activity level from behavioral data
   */
  private determineActivityLevel(behavioralData: BehavioralData[]): 'High' | 'Moderate' | 'Low' {
    const activityData = behavioralData.filter(d => d.type === 'activity');
    
    if (activityData.length === 0) {
      return 'Moderate'; // Default when no data
    }
    
    // Calculate average activity value
    const avgActivity = activityData.reduce((sum, d) => sum + d.value, 0) / activityData.length;
    
    if (avgActivity >= 0.7) {
      return 'High';
    } else if (avgActivity >= 0.4) {
      return 'Moderate';
    } else {
      return 'Low';
    }
  }

  /**
   * Determine mood indicator from behavioral data
   */
  private determineMoodIndicator(behavioralData: BehavioralData[]): 'Playful' | 'Calm' | 'Energetic' | 'Unknown' {
    const moodData = behavioralData.filter(d => d.type === 'mood');
    const activityData = behavioralData.filter(d => d.type === 'activity');
    
    if (moodData.length === 0 && activityData.length === 0) {
      return 'Unknown';
    }
    
    // Calculate average mood and activity
    const avgMood = moodData.length > 0 
      ? moodData.reduce((sum, d) => sum + d.value, 0) / moodData.length 
      : 0.5;
    const avgActivity = activityData.length > 0
      ? activityData.reduce((sum, d) => sum + d.value, 0) / activityData.length
      : 0.5;
    
    // Determine mood based on combination
    if (avgMood >= 0.7 && avgActivity >= 0.7) {
      return 'Playful';
    } else if (avgActivity >= 0.7) {
      return 'Energetic';
    } else if (avgMood >= 0.6) {
      return 'Calm';
    } else {
      return 'Calm'; // Default to calm for moderate values
    }
  }

  /**
   * Calculate goal progress score (0-100)
   */
  private calculateGoalProgress(goalAchievements: GoalAchievement[]): number {
    if (goalAchievements.length === 0) {
      return 50; // Neutral score with no goals
    }
    
    // Calculate average achievement percentage
    const avgProgress = goalAchievements.reduce((sum, g) => sum + g.achievementPercentage, 0) / goalAchievements.length;
    
    return Math.round(Math.max(0, Math.min(100, avgProgress)));
  }

  /**
   * Calculate overall wellness score from components
   */
  private calculateOverallScore(components: WellnessScoreComponents): number {
    // Convert activity level to numeric score
    let activityScore = 50;
    if (components.activityLevel === 'High') {
      activityScore = 85;
    } else if (components.activityLevel === 'Moderate') {
      activityScore = 70;
    } else {
      activityScore = 50;
    }
    
    // Convert mood indicator to numeric score
    let moodScore = 50;
    if (components.moodIndicator === 'Playful') {
      moodScore = 90;
    } else if (components.moodIndicator === 'Energetic') {
      moodScore = 85;
    } else if (components.moodIndicator === 'Calm') {
      moodScore = 75;
    } else {
      moodScore = 50;
    }
    
    // Calculate weighted overall score
    const overallScore = 
      (components.glucoseStability * this.GLUCOSE_WEIGHT) +
      (activityScore * this.ACTIVITY_WEIGHT) +
      (moodScore * this.MOOD_WEIGHT) +
      (components.goalProgress * this.GOAL_WEIGHT);
    
    return Math.max(0, Math.min(100, overallScore));
  }

  /**
   * Determine trend direction by comparing with recent history
   */
  private async determineTrendDirection(
    petId: string, 
    currentScore: number
  ): Promise<'improving' | 'stable' | 'declining'> {
    // Get previous wellness scores (last 3)
    const previousScores = await this.db.all(`
      SELECT overall_score, last_updated
      FROM wellness_scores
      WHERE pet_id = ?
      ORDER BY last_updated DESC
      LIMIT 3
    `, [petId]);
    
    if (previousScores.length < 2) {
      return 'stable'; // Not enough history
    }
    
    // Calculate average of previous scores
    const avgPreviousScore = previousScores.reduce((sum, s) => sum + s.overall_score, 0) / previousScores.length;
    
    // Determine trend
    const difference = currentScore - avgPreviousScore;
    
    if (difference >= 5) {
      return 'improving';
    } else if (difference <= -5) {
      return 'declining';
    } else {
      return 'stable';
    }
  }

  /**
   * Generate explanation for wellness score
   */
  private generateExplanation(components: WellnessScoreComponents, overallScore: number): string {
    const factors: string[] = [];
    
    // Glucose stability factor
    if (components.glucoseStability >= 80) {
      factors.push('excellent glucose stability');
    } else if (components.glucoseStability >= 60) {
      factors.push('good glucose control');
    } else {
      factors.push('glucose levels need attention');
    }
    
    // Activity factor
    factors.push(`${components.activityLevel.toLowerCase()} activity level`);
    
    // Mood factor
    if (components.moodIndicator !== 'Unknown') {
      factors.push(`${components.moodIndicator.toLowerCase()} mood`);
    }
    
    // Goal progress factor
    if (components.goalProgress >= 80) {
      factors.push('strong goal progress');
    } else if (components.goalProgress >= 60) {
      factors.push('steady goal progress');
    }
    
    // Construct explanation
    let explanation = `Your pet's wellness score is ${Math.round(overallScore)}/100. `;
    
    if (overallScore >= 80) {
      explanation += `This is excellent! Contributing factors: ${factors.join(', ')}.`;
    } else if (overallScore >= 60) {
      explanation += `This is good. Contributing factors: ${factors.join(', ')}.`;
    } else {
      explanation += `There's room for improvement. Key factors: ${factors.join(', ')}.`;
    }
    
    return explanation;
  }

  /**
   * Store wellness score in database
   */
  private async storeWellnessScore(score: WellnessScore): Promise<void> {
    await this.db.run(`
      INSERT INTO wellness_scores (
        id, pet_id, overall_score, glucose_stability, activity_level,
        mood_indicator, goal_progress, last_updated, trend_direction, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      score.id,
      score.petId,
      score.overallScore,
      score.components.glucoseStability,
      score.components.activityLevel,
      score.components.moodIndicator,
      score.components.goalProgress,
      score.lastUpdated.toISOString(),
      score.trendDirection,
      score.createdAt.toISOString()
    ]);
  }

  /**
   * Get current wellness score for a pet
   */
  async getCurrentWellnessScore(petId: string): Promise<WellnessScore | null> {
    const row = await this.db.get(`
      SELECT * FROM wellness_scores
      WHERE pet_id = ?
      ORDER BY last_updated DESC
      LIMIT 1
    `, [petId]);
    
    if (!row) return null;
    
    return {
      id: row.id,
      petId: row.pet_id,
      overallScore: row.overall_score,
      components: {
        glucoseStability: row.glucose_stability,
        activityLevel: row.activity_level,
        moodIndicator: row.mood_indicator,
        goalProgress: row.goal_progress
      },
      lastUpdated: new Date(row.last_updated),
      trendDirection: row.trend_direction,
      explanation: this.generateExplanation({
        glucoseStability: row.glucose_stability,
        activityLevel: row.activity_level,
        moodIndicator: row.mood_indicator,
        goalProgress: row.goal_progress
      }, row.overall_score),
      createdAt: new Date(row.created_at)
    };
  }

  /**
   * Get wellness score history for a pet
   */
  async getWellnessScoreHistory(petId: string, days: number = 30): Promise<WellnessScoreHistory> {
    const lookbackDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    
    const rows = await this.db.all(`
      SELECT * FROM wellness_scores
      WHERE pet_id = ?
        AND last_updated >= ?
      ORDER BY last_updated ASC
    `, [petId, lookbackDate.toISOString()]);
    
    const scores: WellnessScoreSnapshot[] = rows.map(row => ({
      timestamp: new Date(row.last_updated),
      overallScore: row.overall_score,
      components: {
        glucoseStability: row.glucose_stability,
        activityLevel: row.activity_level,
        moodIndicator: row.mood_indicator,
        goalProgress: row.goal_progress
      }
    }));
    
    return {
      petId,
      scores
    };
  }

  /**
   * Trigger wellness score update after new glucose conversion
   */
  async updateWellnessScoreAfterGlucoseTest(petId: string): Promise<WellnessScore> {
    return await this.calculateWellnessScore(petId);
  }
}
