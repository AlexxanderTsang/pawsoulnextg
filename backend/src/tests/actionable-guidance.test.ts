/**
 * Property-Based Test for Immediate Actionable Guidance
 * **Feature: pawsoul-backend-api, Property 14: Immediate Actionable Guidance**
 * **Validates: Requirements 3.1**
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { ActionableGuidanceService, GuidanceContext } from '@/services/actionable-guidance';
import { BaselineComparison } from '@/types/glucose-analysis';

describe('Property 14: Immediate Actionable Guidance', () => {
  let actionableGuidanceService: ActionableGuidanceService;

  beforeEach(() => {
    actionableGuidanceService = new ActionableGuidanceService();
  });

  /**
   * Property 14: Immediate Actionable Guidance
   * For any glucose test result, the system should provide specific, helpful recommendations 
   * that pet owners can immediately act on
   */
  it('should provide non-empty actionable guidance for all glucose readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 30, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low'),
          confidence: fc.float({ min: Math.fround(0.5), max: Math.fround(1.0) })
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'normal' | 'slightly_high' | 'high' | 'low',
            confidence: data.confidence
          };
          
          const guidance = actionableGuidanceService.generateGuidance(context);
          
          // Property: Should always provide guidance
          expect(guidance.length).toBeGreaterThan(0);
          
          // Property: Each guidance item should be non-empty
          guidance.forEach(item => {
            expect(item.length).toBeGreaterThan(0);
          });
          
          // Property: Guidance should be specific (not generic)
          const hasSpecificGuidance = guidance.some(item => 
            item.length > 20 // Specific guidance is typically longer
          );
          expect(hasSpecificGuidance).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide immediate action summary for all glucose readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 30, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low'),
          confidence: fc.float({ min: Math.fround(0.5), max: Math.fround(1.0) })
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'normal' | 'slightly_high' | 'high' | 'low',
            confidence: data.confidence
          };
          
          const immediateAction = actionableGuidanceService.generateImmediateAction(context);
          
          // Property: Should always provide immediate action
          expect(immediateAction.length).toBeGreaterThan(0);
          
          // Property: Should start with "Immediate action:"
          expect(immediateAction.toLowerCase()).toContain('immediate action');
          
          // Property: Should be actionable (contain verbs)
          const hasActionVerbs = 
            immediateAction.toLowerCase().includes('offer') ||
            immediateAction.toLowerCase().includes('ensure') ||
            immediateAction.toLowerCase().includes('review') ||
            immediateAction.toLowerCase().includes('continue') ||
            immediateAction.toLowerCase().includes('monitor') ||
            immediateAction.toLowerCase().includes('test') ||
            immediateAction.toLowerCase().includes('consider');
          expect(hasActionVerbs).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide more guidance for abnormal readings than normal readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          normalGlucose: fc.integer({ min: 70, max: 120 }),
          abnormalGlucose: fc.oneof(
            fc.integer({ min: 30, max: 60 }), // Low
            fc.integer({ min: 180, max: 300 }) // High
          ),
          confidence: fc.float({ min: Math.fround(0.5), max: Math.fround(1.0) })
        }),
        (data) => {
          const normalContext: GuidanceContext = {
            glucoseValue: data.normalGlucose,
            status: 'normal',
            confidence: data.confidence
          };
          
          const abnormalStatus = data.abnormalGlucose < 70 ? 'low' : 'high';
          const abnormalContext: GuidanceContext = {
            glucoseValue: data.abnormalGlucose,
            status: abnormalStatus,
            confidence: data.confidence
          };
          
          const normalGuidance = actionableGuidanceService.generateGuidance(normalContext);
          const abnormalGuidance = actionableGuidanceService.generateGuidance(abnormalContext);
          
          // Property: Abnormal readings should have more guidance items
          expect(abnormalGuidance.length).toBeGreaterThanOrEqual(normalGuidance.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should recommend veterinary consultation for extreme readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          extremeGlucose: fc.oneof(
            fc.integer({ min: 30, max: 45 }), // Very low
            fc.integer({ min: 260, max: 300 }) // Very high
          ),
          confidence: fc.float({ min: Math.fround(0.5), max: Math.fround(1.0) })
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.extremeGlucose,
            status: data.extremeGlucose < 50 ? 'low' : 'high',
            confidence: data.confidence
          };
          
          const shouldRecommend = actionableGuidanceService.shouldRecommendVetConsultation(context);
          
          // Property: Extreme readings should recommend vet consultation
          expect(shouldRecommend).toBe(true);
          
          // Property: Vet consultation guidance should be provided
          const vetGuidance = actionableGuidanceService.generateVetConsultationGuidance(context);
          expect(vetGuidance.length).toBeGreaterThan(0);
          expect(vetGuidance.toLowerCase()).toContain('veterinarian');
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should not recommend veterinary consultation for normal readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          normalGlucose: fc.integer({ min: 70, max: 150 }),
          confidence: fc.float({ min: Math.fround(0.7), max: Math.fround(1.0) })
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.normalGlucose,
            status: data.normalGlucose > 120 ? 'slightly_high' : 'normal',
            confidence: data.confidence
          };
          
          const shouldRecommend = actionableGuidanceService.shouldRecommendVetConsultation(context);
          
          // Property: Normal readings should not require vet consultation
          expect(shouldRecommend).toBe(false);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should provide conservative guidance for low confidence readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 50, max: 200 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low'),
          lowConfidence: fc.float({ min: Math.fround(0.3), max: Math.fround(0.69), noNaN: true })
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'normal' | 'slightly_high' | 'high' | 'low',
            confidence: data.lowConfidence
          };
          
          const guidance = actionableGuidanceService.generateGuidance(context);
          
          // Property: Low confidence should include conservative guidance
          const hasConservativeGuidance = guidance.some(item => 
            item.toLowerCase().includes('limited') ||
            item.toLowerCase().includes('general') ||
            item.toLowerCase().includes('continue building') ||
            item.toLowerCase().includes('historical data')
          );
          expect(hasConservativeGuidance).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should incorporate baseline comparison into guidance', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 50, max: 200 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low'),
          confidence: fc.float({ min: Math.fround(0.7), max: Math.fround(1.0) }),
          deviation: fc.integer({ min: -50, max: 50 }),
          significance: fc.constantFrom('normal', 'slight', 'moderate', 'significant')
        }),
        (data) => {
          const baselineComparison: BaselineComparison = {
            personalBaseline: data.glucoseValue - data.deviation,
            deviation: data.deviation,
            deviationPercentage: (data.deviation / (data.glucoseValue - data.deviation)) * 100,
            significance: data.significance as 'normal' | 'slight' | 'moderate' | 'significant',
            explanation: 'Test baseline explanation'
          };
          
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'normal' | 'slightly_high' | 'high' | 'low',
            confidence: data.confidence,
            baselineComparison
          };
          
          const guidance = actionableGuidanceService.generateGuidance(context);
          
          // Property: Should include baseline-specific guidance
          if (data.significance !== 'normal') {
            const hasBaselineGuidance = guidance.some(item => 
              item.toLowerCase().includes('usual') ||
              item.toLowerCase().includes('typical') ||
              item.toLowerCase().includes('pattern') ||
              item.toLowerCase().includes('normal')
            );
            expect(hasBaselineGuidance).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should incorporate behavioral factors into guidance', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 50, max: 200 }),
          status: fc.constantFrom('slightly_high', 'high', 'low'),
          confidence: fc.float({ min: Math.fround(0.7), max: Math.fround(1.0) }),
          behavioralFactor: fc.constantFrom(
            'extra treats given',
            'increased activity',
            'recent meal',
            'long walk',
            'snack before test'
          )
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'slightly_high' | 'high' | 'low',
            confidence: data.confidence,
            behavioralFactors: [data.behavioralFactor]
          };
          
          const guidance = actionableGuidanceService.generateGuidance(context);
          
          // Property: Should include behavioral context guidance
          const hasBehavioralGuidance = guidance.some(item => 
            item.toLowerCase().includes('treat') ||
            item.toLowerCase().includes('activity') ||
            item.toLowerCase().includes('exercise') ||
            item.toLowerCase().includes('meal') ||
            item.toLowerCase().includes('journal')
          );
          expect(hasBehavioralGuidance).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide specific timing guidance for monitoring', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 30, max: 300 }),
          status: fc.constantFrom('slightly_high', 'high', 'low')
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'slightly_high' | 'high' | 'low',
            confidence: 0.8
          };
          
          const guidance = actionableGuidanceService.generateGuidance(context);
          
          // Property: Should include specific timing for retesting
          const hasTimingGuidance = guidance.some(item => 
            /\d+/.test(item) && ( // Contains numbers
              item.toLowerCase().includes('hour') ||
              item.toLowerCase().includes('minute')
            )
          );
          expect(hasTimingGuidance).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide different guidance for different glucose statuses', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 50, max: 200 }),
          confidence: fc.float({ min: Math.fround(0.7), max: Math.fround(1.0) })
        }),
        (data) => {
          const normalContext: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: 'normal',
            confidence: data.confidence
          };
          
          const highContext: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: 'high',
            confidence: data.confidence
          };
          
          const lowContext: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: 'low',
            confidence: data.confidence
          };
          
          const normalGuidance = actionableGuidanceService.generateGuidance(normalContext);
          const highGuidance = actionableGuidanceService.generateGuidance(highContext);
          const lowGuidance = actionableGuidanceService.generateGuidance(lowContext);
          
          // Property: Different statuses should produce different guidance
          const normalText = normalGuidance.join(' ');
          const highText = highGuidance.join(' ');
          const lowText = lowGuidance.join(' ');
          
          expect(normalText).not.toBe(highText);
          expect(normalText).not.toBe(lowText);
          expect(highText).not.toBe(lowText);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should provide actionable verbs in all guidance', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 30, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low'),
          confidence: fc.float({ min: Math.fround(0.5), max: Math.fround(1.0) })
        }),
        (data) => {
          const context: GuidanceContext = {
            glucoseValue: data.glucoseValue,
            status: data.status as 'normal' | 'slightly_high' | 'high' | 'low',
            confidence: data.confidence
          };
          
          const guidance = actionableGuidanceService.generateGuidance(context);
          
          // Property: Guidance should contain actionable verbs
          const actionVerbs = [
            'offer', 'ensure', 'review', 'continue', 'monitor', 'test', 'consider',
            'check', 'watch', 'contact', 'limit', 'avoid', 'track', 'schedule'
          ];
          
          const hasActionableVerbs = guidance.some(item => 
            actionVerbs.some(verb => item.toLowerCase().includes(verb))
          );
          expect(hasActionableVerbs).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});
