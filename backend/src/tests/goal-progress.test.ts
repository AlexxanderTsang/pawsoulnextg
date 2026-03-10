/**
 * Property-Based Test for Individual Goal Progress Tracking
 * **Feature: pawsoul-backend-api, Property 9: Individual Goal Progress Tracking**
 * **Validates: Requirements 6.2**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { GoalService } from '../services/goal.js';
import { GoalEvaluationService } from '../services/goal-evaluation.js';
import { DatabaseService } from '../services/database.js';
import { v4 as uuidv4 } from 'uuid';
import { GlucoseReading, ActivityData, HydrationData, CalorieData } from '../types/goal.js';

describe('Property 9: Individual Goal Progress Tracking', () => {
  let db: DatabaseService;
  let goalService: GoalService;
  let evaluationService: GoalEvaluationService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    goalService = new GoalService(db);
    evaluationService = new GoalEvaluationService(db, goalService);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 9: Individual Goal Progress Tracking
   * For any established goal with target metrics, the system should calculate specific achievement percentages comparing target vs. actual performance
   */
  it('should calculate achievement percentage for glucose stability goals', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetValue: fc.integer({ min: 80, max: 120 }),
          readingCount: fc.integer({ min: 5, max: 20 }),
          baseGlucose: fc.integer({ min: 70, max: 130 })
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create glucose stability goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Glucose Stability',
            'Maintain stable glucose levels',
            'glucose_stability',
            'stability_score',
            data.targetValue,
            'score',
            timeline
          );

          // Create glucose readings with some variation
          const glucoseReadings: GlucoseReading[] = [];
          for (let i = 0; i < data.readingCount; i++) {
            const variation = (Math.random() - 0.5) * 20;
            const glucoseValue = data.baseGlucose + variation;
            const status = glucoseValue >= 70 && glucoseValue <= 120 ? 'normal' : 
                          glucoseValue > 120 ? 'slightly_high' : 'low';
            
            glucoseReadings.push({
              value: glucoseValue,
              timestamp: new Date(Date.now() - (data.readingCount - i) * 24 * 60 * 60 * 1000),
              status
            });
          }

          // Evaluate goal progress
          const result = await evaluationService.evaluateGlucoseStabilityGoal(goal, glucoseReadings);

          // Property: Progress value should be calculated
          expect(result.progressValue).toBeGreaterThanOrEqual(0);
          expect(result.progressValue).toBeLessThanOrEqual(100);

          // Property: Contributing factors should be provided
          expect(result.contributingFactors).toBeInstanceOf(Array);
          expect(result.contributingFactors.length).toBeGreaterThan(0);

          // Property: Confidence should be between 0 and 1
          expect(result.confidence).toBeGreaterThanOrEqual(0);
          expect(result.confidence).toBeLessThanOrEqual(1);

          // Property: More readings should increase confidence
          if (data.readingCount >= 15) {
            expect(result.confidence).toBeGreaterThan(0.7);
          }

          // Property: Contributing factors should mention reading count
          const factorsText = result.contributingFactors.join(' ');
          expect(factorsText).toContain(data.readingCount.toString());
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate achievement percentage for activity goals', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetSteps: fc.integer({ min: 5000, max: 15000 }),
          dayCount: fc.integer({ min: 3, max: 14 }),
          averageSteps: fc.integer({ min: 3000, max: 18000 })
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create activity goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Daily Steps',
            'Achieve daily step target',
            'activity',
            'daily_steps',
            data.targetSteps,
            'steps',
            timeline
          );

          // Create activity data
          const activityData: ActivityData[] = [];
          for (let i = 0; i < data.dayCount; i++) {
            const variation = (Math.random() - 0.5) * 2000;
            activityData.push({
              steps: Math.max(0, data.averageSteps + variation),
              exerciseMinutes: 30,
              timestamp: new Date(Date.now() - (data.dayCount - i) * 24 * 60 * 60 * 1000)
            });
          }

          // Evaluate goal progress
          const result = await evaluationService.evaluateActivityGoal(goal, activityData);

          // Property: Progress value should be calculated
          expect(result.progressValue).toBeGreaterThanOrEqual(0);

          // Property: Achievement percentage should reflect actual vs target
          const expectedPercentage = (data.averageSteps / data.targetSteps) * 100;
          // Allow for variation due to random fluctuation
          expect(Math.abs(result.progressValue - expectedPercentage)).toBeLessThan(20);

          // Property: Contributing factors should be provided
          expect(result.contributingFactors).toBeInstanceOf(Array);
          expect(result.contributingFactors.length).toBeGreaterThan(0);

          // Property: Confidence should increase with more days
          expect(result.confidence).toBeGreaterThanOrEqual(0);
          expect(result.confidence).toBeLessThanOrEqual(1);
          
          if (data.dayCount >= 7) {
            expect(result.confidence).toBeGreaterThanOrEqual(0.9);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate achievement percentage for hydration goals', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetWater: fc.integer({ min: 500, max: 2000 }),
          dayCount: fc.integer({ min: 3, max: 14 }),
          averageWater: fc.integer({ min: 300, max: 2500 })
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create hydration goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Daily Hydration',
            'Maintain adequate water intake',
            'hydration',
            'daily_water',
            data.targetWater,
            'ml',
            timeline
          );

          // Create hydration data
          const hydrationData: HydrationData[] = [];
          for (let i = 0; i < data.dayCount; i++) {
            const variation = (Math.random() - 0.5) * 200;
            hydrationData.push({
              waterIntakeMl: Math.max(0, data.averageWater + variation),
              timestamp: new Date(Date.now() - (data.dayCount - i) * 24 * 60 * 60 * 1000)
            });
          }

          // Evaluate goal progress
          const result = await evaluationService.evaluateHydrationGoal(goal, hydrationData);

          // Property: Progress value should be calculated
          expect(result.progressValue).toBeGreaterThanOrEqual(0);

          // Property: Achievement percentage should reflect actual vs target
          const expectedPercentage = (data.averageWater / data.targetWater) * 100;
          // Allow for variation due to random fluctuation
          expect(Math.abs(result.progressValue - expectedPercentage)).toBeLessThan(15);

          // Property: Contributing factors should mention water intake
          const factorsText = result.contributingFactors.join(' ');
          expect(factorsText.toLowerCase()).toContain('water');

          // Property: Confidence should be reasonable
          expect(result.confidence).toBeGreaterThanOrEqual(0);
          expect(result.confidence).toBeLessThanOrEqual(1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate achievement percentage for calorie intake goals', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetCalories: fc.integer({ min: 800, max: 2000 }),
          dayCount: fc.integer({ min: 3, max: 14 }),
          averageCalories: fc.integer({ min: 600, max: 2500 })
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create calorie intake goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Daily Calories',
            'Maintain target calorie intake',
            'calorie_intake',
            'daily_calories',
            data.targetCalories,
            'kcal',
            timeline
          );

          // Create calorie data
          const calorieData: CalorieData[] = [];
          for (let i = 0; i < data.dayCount; i++) {
            const variation = (Math.random() - 0.5) * 200;
            calorieData.push({
              caloriesConsumed: Math.max(0, data.averageCalories + variation),
              timestamp: new Date(Date.now() - (data.dayCount - i) * 24 * 60 * 60 * 1000)
            });
          }

          // Evaluate goal progress
          const result = await evaluationService.evaluateCalorieIntakeGoal(goal, calorieData);

          // Property: Progress value should be calculated
          expect(result.progressValue).toBeGreaterThanOrEqual(0);

          // Property: Achievement percentage should reflect actual vs target
          const expectedPercentage = (data.averageCalories / data.targetCalories) * 100;
          // Allow for variation due to random fluctuation
          expect(Math.abs(result.progressValue - expectedPercentage)).toBeLessThan(15);

          // Property: Contributing factors should mention calories
          const factorsText = result.contributingFactors.join(' ');
          expect(factorsText.toLowerCase()).toContain('calorie');

          // Property: Confidence should be reasonable
          expect(result.confidence).toBeGreaterThanOrEqual(0);
          expect(result.confidence).toBeLessThanOrEqual(1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should track progress over time with multiple evaluations', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          evaluationCount: fc.integer({ min: 2, max: 5 })
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Progress Tracking',
            'Track progress over time',
            'glucose_stability',
            'stability',
            100,
            'score',
            timeline
          );

          // Perform multiple evaluations with increasing progress
          for (let i = 0; i < data.evaluationCount; i++) {
            const progressValue = 20 + (i * 15); // Increasing progress
            await goalService.updateGoalProgress(
              goal.id,
              progressValue,
              [`evaluation_${i + 1}`],
              0.8
            );
          }

          // Get progress history
          const history = await goalService.getGoalProgressHistory(goal.id);

          // Property: All evaluations should be recorded
          expect(history.length).toBe(data.evaluationCount);

          // Property: Progress should generally increase over time (most recent first)
          for (let i = 0; i < history.length - 1; i++) {
            // History is ordered most recent first, so values should generally decrease
            expect(history[i].progressValue).toBeGreaterThanOrEqual(history[i + 1].progressValue - 5);
          }

          // Property: Achievement percentages should be calculated for each
          for (const entry of history) {
            expect(entry.achievementPercentage).toBeGreaterThanOrEqual(0);
            expect(entry.achievementPercentage).toBeLessThanOrEqual(100);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle goals with no data gracefully', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          goalType: fc.constantFrom('glucose_stability', 'activity', 'hydration', 'calorie_intake')
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Test Goal',
            'Test goal with no data',
            data.goalType,
            'test_metric',
            100,
            'units',
            timeline
          );

          // Evaluate with no data
          let result;
          switch (data.goalType) {
            case 'glucose_stability':
              result = await evaluationService.evaluateGlucoseStabilityGoal(goal, []);
              break;
            case 'activity':
              result = await evaluationService.evaluateActivityGoal(goal, []);
              break;
            case 'hydration':
              result = await evaluationService.evaluateHydrationGoal(goal, []);
              break;
            case 'calorie_intake':
              result = await evaluationService.evaluateCalorieIntakeGoal(goal, []);
              break;
          }

          // Property: Should return zero progress with no data
          expect(result.progressValue).toBe(0);

          // Property: Should indicate no data available
          expect(result.contributingFactors.length).toBeGreaterThan(0);
          const factorsText = result.contributingFactors.join(' ').toLowerCase();
          expect(factorsText).toContain('no');

          // Property: Confidence should be zero with no data
          expect(result.confidence).toBe(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should calculate correct achievement percentage comparing target vs actual', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetValue: fc.integer({ min: 50, max: 200 }),
          actualValue: fc.integer({ min: 0, max: 250 })
        }),
        async (data) => {
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Achievement Test',
            'Test achievement calculation',
            'glucose_stability',
            'test_metric',
            data.targetValue,
            'units',
            timeline
          );

          // Update with actual value
          await goalService.updateGoalProgress(
            goal.id,
            data.actualValue,
            ['test_data'],
            0.9
          );

          // Get updated goal
          const updatedGoal = await goalService.getGoalById(goal.id);

          // Property: Current value should match actual
          expect(updatedGoal!.currentValue).toBe(data.actualValue);

          // Property: Achievement percentage should be correct
          const expectedPercentage = Math.min(100, (data.actualValue / data.targetValue) * 100);
          
          // Get progress history to verify percentage
          const history = await goalService.getGoalProgressHistory(goal.id);
          expect(history.length).toBe(1);
          expect(history[0].achievementPercentage).toBeCloseTo(expectedPercentage, 1);

          // Property: Goal should be achieved if actual >= target
          if (data.actualValue >= data.targetValue) {
            expect(updatedGoal!.status).toBe('achieved');
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
