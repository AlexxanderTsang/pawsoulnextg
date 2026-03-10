/**
 * Behavioral Context Service
 * Correlates glucose readings with recent behavioral journal entries
 */

import { DatabaseService } from './database';
import { BehavioralContext, BehavioralFactor, ContextualGlucoseInsight } from '@/types/behavioral-context';
import { GlucoseTestResult } from '@/types/voltage';

export class BehavioralContextService {
  private db: DatabaseService;

  constructor(db: DatabaseService) {
    this.db = db;
  }

  /**
   * Get recent behavioral context for a pet within the last 24 hours
   */
  async getRecentBehavioralContext(petId: string, referenceTime: Date): Promise<BehavioralContext[]> {
    const twentyFourHoursAgo = new Date(referenceTime.getTime() - 24 * 60 * 60 * 1000);
    
    const journalEntries = await this.db.all(`
      SELECT * FROM journal_entries 
      WHERE pet_id = ? 
        AND timestamp >= ? 
        AND timestamp <= ?
        AND entry_type IN ('manual', 'behavioral')
      ORDER BY timestamp DESC
      LIMIT 10
    `, [petId, twentyFourHoursAgo.toISOString(), referenceTime.toISOString()]);
    
    const contexts: BehavioralContext[] = [];
    
    for (const entry of journalEntries) {
      const extractedFactors = this.extractBehavioralFactors(entry.content, new Date(entry.timestamp));
      
      if (extractedFactors.length > 0) {
        const relevanceScore = this.calculateRelevanceScore(
          new Date(entry.timestamp),
          referenceTime,
          extractedFactors
        );
        
        contexts.push({
          journalEntryId: entry.id,
          petId: entry.pet_id,
          timestamp: new Date(entry.timestamp),
          extractedFactors,
          relevanceScore
        });
      }
    }
    
    return contexts;
  }

  /**
   * Extract behavioral factors from journal entry text using NLP
   */
  private extractBehavioralFactors(content: string, timestamp: Date): BehavioralFactor[] {
    const factors: BehavioralFactor[] = [];
    const contentLower = content.toLowerCase();
    
    // Treat detection
    const treatPatterns = [
      /treat/i, /snack/i, /extra food/i, /gave.*food/i, /fed.*extra/i,
      /cookie/i, /biscuit/i, /reward/i
    ];
    if (treatPatterns.some(pattern => pattern.test(content))) {
      factors.push({
        type: 'treat',
        description: 'Extra treats or snacks given',
        confidence: 0.8,
        timestamp
      });
    }
    
    // Activity detection
    const activityPatterns = [
      /walk/i, /run/i, /play/i, /exercise/i, /active/i, /energetic/i,
      /fetch/i, /park/i, /hike/i, /jog/i
    ];
    if (activityPatterns.some(pattern => pattern.test(content))) {
      factors.push({
        type: 'activity',
        description: 'Increased physical activity',
        confidence: 0.85,
        timestamp
      });
    }
    
    // Meal detection
    const mealPatterns = [
      /meal/i, /breakfast/i, /lunch/i, /dinner/i, /ate/i, /eating/i,
      /fed/i, /food/i, /kibble/i
    ];
    if (mealPatterns.some(pattern => pattern.test(content))) {
      factors.push({
        type: 'meal',
        description: 'Regular meal or feeding',
        confidence: 0.9,
        timestamp
      });
    }
    
    // Stress detection
    const stressPatterns = [
      /stress/i, /anxious/i, /nervous/i, /scared/i, /upset/i,
      /vet visit/i, /grooming/i, /fireworks/i, /thunder/i
    ];
    if (stressPatterns.some(pattern => pattern.test(content))) {
      factors.push({
        type: 'stress',
        description: 'Stressful event or anxiety',
        confidence: 0.75,
        timestamp
      });
    }
    
    // Medication detection
    const medicationPatterns = [
      /medication/i, /medicine/i, /pill/i, /dose/i, /insulin/i,
      /prescription/i, /treatment/i
    ];
    if (medicationPatterns.some(pattern => pattern.test(content))) {
      factors.push({
        type: 'medication',
        description: 'Medication administered',
        confidence: 0.95,
        timestamp
      });
    }
    
    return factors;
  }

  /**
   * Calculate relevance score based on time proximity and factor importance
   */
  private calculateRelevanceScore(
    behaviorTime: Date,
    glucoseTime: Date,
    factors: BehavioralFactor[]
  ): number {
    // Calculate time difference in hours
    const timeDiffHours = Math.abs(glucoseTime.getTime() - behaviorTime.getTime()) / (1000 * 60 * 60);
    
    // Time decay: more recent behaviors are more relevant
    let timeScore = 1.0;
    if (timeDiffHours <= 2) {
      timeScore = 1.0;
    } else if (timeDiffHours <= 6) {
      timeScore = 0.8;
    } else if (timeDiffHours <= 12) {
      timeScore = 0.5;
    } else {
      timeScore = 0.3;
    }
    
    // Factor importance: average confidence of extracted factors
    const avgConfidence = factors.reduce((sum, f) => sum + f.confidence, 0) / factors.length;
    
    // Combined relevance score
    return timeScore * avgConfidence;
  }

  /**
   * Correlate glucose reading with behavioral context
   */
  async correlateGlucoseWithBehavior(
    testResult: GlucoseTestResult
  ): Promise<ContextualGlucoseInsight> {
    const contexts = await this.getRecentBehavioralContext(
      testResult.petId,
      testResult.timestamp
    );
    
    // Filter for highly relevant contexts (relevance > 0.5)
    const relevantContexts = contexts.filter(c => c.relevanceScore > 0.5);
    
    // Collect all relevant behavioral factors
    const correlatedBehaviors: BehavioralFactor[] = [];
    for (const context of relevantContexts) {
      correlatedBehaviors.push(...context.extractedFactors);
    }
    
    // Generate contextual explanation
    const contextualExplanation = this.generateContextualExplanation(
      testResult.glucoseValue,
      testResult.status,
      correlatedBehaviors
    );
    
    // Calculate confidence based on number and quality of correlations
    const confidence = this.calculateCorrelationConfidence(correlatedBehaviors, relevantContexts);
    
    return {
      glucoseValue: testResult.glucoseValue,
      status: testResult.status,
      correlatedBehaviors,
      contextualExplanation,
      confidence
    };
  }

  /**
   * Generate contextual explanation based on correlated behaviors
   */
  private generateContextualExplanation(
    glucoseValue: number,
    status: string,
    behaviors: BehavioralFactor[]
  ): string {
    if (behaviors.length === 0) {
      return 'No recent behavioral factors identified that might affect this reading.';
    }
    
    const explanations: string[] = [];
    
    // Group behaviors by type
    const behaviorsByType = behaviors.reduce((acc, b) => {
      if (!acc[b.type]) acc[b.type] = [];
      acc[b.type].push(b);
      return acc;
    }, {} as Record<string, BehavioralFactor[]>);
    
    // Generate explanations based on glucose status and behaviors
    if (status === 'high' || status === 'slightly_high') {
      if (behaviorsByType['treat']) {
        explanations.push('likely due to extra treats recorded in recent journal entries');
      }
      if (behaviorsByType['meal']) {
        explanations.push('possibly related to recent meal timing');
      }
      if (behaviorsByType['stress']) {
        explanations.push('stress can temporarily elevate glucose levels');
      }
    } else if (status === 'low') {
      if (behaviorsByType['activity']) {
        explanations.push('increased activity may have lowered glucose levels');
      }
      if (behaviorsByType['medication']) {
        explanations.push('check if medication timing affected glucose');
      }
    } else if (status === 'normal') {
      if (behaviorsByType['activity'] && behaviorsByType['meal']) {
        explanations.push('good balance of activity and nutrition');
      }
    }
    
    if (explanations.length === 0) {
      const factorTypes = Object.keys(behaviorsByType).join(', ');
      return `Recent behavioral factors noted: ${factorTypes}`;
    }
    
    return explanations.join('; ');
  }

  /**
   * Calculate confidence in the correlation
   */
  private calculateCorrelationConfidence(
    behaviors: BehavioralFactor[],
    contexts: BehavioralContext[]
  ): number {
    if (behaviors.length === 0) {
      return 0.3; // Low confidence with no behavioral context
    }
    
    // Base confidence on number of behaviors and their individual confidence
    const avgBehaviorConfidence = behaviors.reduce((sum, b) => sum + b.confidence, 0) / behaviors.length;
    
    // Boost confidence if we have multiple relevant contexts
    const contextBoost = Math.min(contexts.length * 0.1, 0.3);
    
    return Math.min(avgBehaviorConfidence + contextBoost, 1.0);
  }

  /**
   * Update glucose interpretation with behavioral context
   */
  async enhanceInterpretationWithContext(
    glucoseTestId: string,
    contextualFactors: string[]
  ): Promise<void> {
    // Update the glucose analysis result with contextual factors
    await this.db.run(`
      UPDATE glucose_analysis_results 
      SET contextual_factors = ?
      WHERE glucose_test_id = ?
    `, [JSON.stringify(contextualFactors), glucoseTestId]);
  }
}
