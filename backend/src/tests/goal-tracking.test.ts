/**
 * Property-Based Test for Glucose Goal Tracking
 * **Feature: pawsoul-backend-api, Property 8: Glucose Goal Tracking**
 * **Validates: Requirements 4.2**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { GoalService } from '../services/goal.js';
import { DatabaseService } from '../services/database.js';
import { v4 as uuidv4 } from 'uuid';

describe('Property 8: Glucose Goal Tracking', () => {
  let db: DatabaseService;
  let goalService: GoalService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    goalService = new GoalService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 8: Glucose Goal Tracking
   * For any glucose-related health goal, the system should evaluate progress using actual glucose readings and update achievement metrics
   */
  it('should track glucose goal progress using actual glucose readings', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetValue: fc.integer({ min: 50, max: 200 }),
          currentValue: fc.integer({ min: 0, max: 250 }),
          daysUntilDeadline: fc.integer({ min: 1, max: 90 })
        }),
        async (data) => {
          // Create a glucose stability goal
          const timeline = new Date(Date.now() + data.daysUntilDeadline * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            data.petId,
            data.userId,
            'Maintain Stable Glucose',
            'Keep glucose readings within target range',
            'glucose_stability',
            'average_glucose',
            data.targetValue,
            'mg/dL',
            timeline
          );

          // Update goal progress with glucose readings
          const progress = await goalService.updateGoalProgress(
            goal.id,
            data.currentValue,
            ['glucose_reading_1', 'glucose_reading_2'],
            0.85
          );

          // Property: Progress should be tracked
          expect(progress).toBeDefined();
          expect(progress.goalId).toBe(goal.id);
          expect(progress.petId).toBe(data.petId);
          expect(progress.progressValue).toBe(data.currentValue);

          // Property: Achievement percentage should be calculated correctly
          const expectedPercentage = Math.min(100, (data.currentValue / data.targetValue) * 100);
          expect(progress.achievementPercentage).toBeCloseTo(expectedPercentage, 1);

          // Property: Contributing factors should be stored
          expect(progress.contributingFactors).toEqual(['glucose_reading_1', 'glucose_reading_2']);

          // Property: Confidence should be preserved
          expect(progress.confidence).toBe(0.85);

          // Property: Goal should be marked as achieved if progress >= 100%
          const updatedGoal = await goalService.getGoalById(goal.id);
          if (data.currentValue >= data.targetValue) {
            expect(updatedGoal!.status).toBe('achieved');
          } else {
            expect(updatedGoal!.status).toBe('active');
          }

          // Property: Current value should be updated in goal
          expect(updatedGoal!.currentValue).toBe(data.currentValue);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate goal achievement metrics correctly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          targetValue: fc.integer({ min: 100, max: 200 }),
          currentValue: fc.integer({ min: 0, max: 250 }),
          daysUntilDeadline: fc.integer({ min: 1, max: 60 })
        }),
        async (data) => {
          const timeline = new Date(Date.now() + data.daysUntilDeadline * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            data.petId,
            data.userId,
            'Glucose Target',
            'Achieve target glucose level',
            'glucose_stability',
            'glucose_average',
            data.targetValue,
            'mg/dL',
            timeline
          );

          // Update progress
          await goalService.updateGoalProgress(
            goal.id,
            data.currentValue,
            ['glucose_test'],
            0.9
          );

          const achievement = await goalService.calculateGoalAchievement(goal.id);

          // Property: Achievement calculation should be provided
          expect(achievement).toBeDefined();
          expect(achievement.goalId).toBe(goal.id);
          expect(achievement.targetValue).toBe(data.targetValue);
          expect(achievement.currentValue).toBe(data.currentValue);

          // Property: Achievement percentage should be correct
          const expectedPercentage = Math.min(100, (data.currentValue / data.targetValue) * 100);
          expect(achievement.achievementPercentage).toBeCloseTo(expectedPercentage, 1);

          // Property: Days remaining should be calculated correctly
          expect(achievement.daysRemaining).toBeGreaterThanOrEqual(0);
          expect(achievement.daysRemaining).toBeLessThanOrEqual(data.daysUntilDeadline + 1);

          // Property: Status should reflect achievement state
          if (data.currentValue >= data.targetValue) {
            expect(achievement.status).toBe('achieved');
          } else if (data.daysUntilDeadline === 0) {
            expect(achievement.status).toBe('at_risk');
          } else {
            expect(['on_track', 'behind', 'at_risk']).toContain(achievement.status);
          }

          // Property: Projected completion should be reasonable
          expect(achievement.projectedCompletion).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain goal progress history', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          progressUpdates: fc.array(fc.integer({ min: 0, max: 150 }), { minLength: 2, maxLength: 10 })
        }),
        async (data) => {
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            data.petId,
            data.userId,
            'Glucose Progress',
            'Track glucose improvements',
            'glucose_stability',
            'glucose_level',
            100,
            'mg/dL',
            timeline
          );

          // Add multiple progress updates
          for (const progressValue of data.progressUpdates) {
            await goalService.updateGoalProgress(
              goal.id,
              progressValue,
              [`reading_${progressValue}`],
              0.8
            );
          }

          const history = await goalService.getGoalProgressHistory(goal.id);

          // Property: History should contain all updates
          expect(history.length).toBe(data.progressUpdates.length);

          // Property: Each history entry should have required fields
          for (const entry of history) {
            expect(entry.goalId).toBe(goal.id);
            expect(entry.petId).toBe(data.petId);
            expect(entry.timestamp).toBeInstanceOf(Date);
            expect(entry.progressValue).toBeGreaterThanOrEqual(0);
            expect(entry.achievementPercentage).toBeGreaterThanOrEqual(0);
            expect(entry.achievementPercentage).toBeLessThanOrEqual(100);
            expect(entry.contributingFactors).toBeInstanceOf(Array);
            expect(entry.confidence).toBeGreaterThanOrEqual(0);
            expect(entry.confidence).toBeLessThanOrEqual(1);
          }

          // Property: History should be ordered by timestamp (most recent first)
          for (let i = 0; i < history.length - 1; i++) {
            expect(history[i].timestamp.getTime()).toBeGreaterThanOrEqual(history[i + 1].timestamp.getTime());
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle multiple concurrent goals for the same pet', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          goalCount: fc.integer({ min: 2, max: 5 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts across iterations
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          const goals = [];

          // Create multiple glucose-related goals
          for (let i = 0; i < data.goalCount; i++) {
            const timeline = new Date(Date.now() + (30 + i * 10) * 24 * 60 * 60 * 1000);
            const goal = await goalService.createGoal(
              uniquePetId,
              data.userId,
              `Glucose Goal ${i + 1}`,
              `Description ${i + 1}`,
              'glucose_stability',
              `metric_${i}`,
              100 + i * 10,
              'mg/dL',
              timeline
            );
            goals.push(goal);
          }

          // Update progress for each goal
          for (let i = 0; i < goals.length; i++) {
            await goalService.updateGoalProgress(
              goals[i].id,
              50 + i * 10,
              [`glucose_reading_${i}`],
              0.85
            );
          }

          // Retrieve all goals for the pet
          const retrievedGoals = await goalService.getGoalsByPetId(uniquePetId);

          // Property: All goals should be retrievable
          expect(retrievedGoals.length).toBe(data.goalCount);

          // Property: Each goal should maintain independent progress
          for (let i = 0; i < goals.length; i++) {
            const retrievedGoal = retrievedGoals.find(g => g.id === goals[i].id);
            expect(retrievedGoal).toBeDefined();
            expect(retrievedGoal!.currentValue).toBe(50 + i * 10);
            expect(retrievedGoal!.targetValue).toBe(100 + i * 10);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should filter active goals correctly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          activeCount: fc.integer({ min: 1, max: 3 }),
          inactiveCount: fc.integer({ min: 1, max: 3 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts across iterations
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          // Create active goals
          for (let i = 0; i < data.activeCount; i++) {
            const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            await goalService.createGoal(
              uniquePetId,
              data.userId,
              `Active Goal ${i}`,
              'Active goal description',
              'glucose_stability',
              'glucose',
              100,
              'mg/dL',
              timeline
            );
          }

          // Create inactive goals (achieved or paused)
          for (let i = 0; i < data.inactiveCount; i++) {
            const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            const goal = await goalService.createGoal(
              uniquePetId,
              data.userId,
              `Inactive Goal ${i}`,
              'Inactive goal description',
              'glucose_stability',
              'glucose',
              100,
              'mg/dL',
              timeline
            );
            
            // Mark as achieved or paused
            await goalService.updateGoalStatus(goal.id, i % 2 === 0 ? 'achieved' : 'paused');
          }

          const activeGoals = await goalService.getActiveGoalsByPetId(uniquePetId);

          // Property: Only active goals should be returned
          expect(activeGoals.length).toBe(data.activeCount);
          
          for (const goal of activeGoals) {
            expect(goal.status).toBe('active');
            expect(goal.petId).toBe(uniquePetId);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should create goal notifications for achievements', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          notificationType: fc.constantFrom('milestone', 'achieved', 'missed', 'reminder')
        }),
        async (data) => {
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            data.petId,
            data.userId,
            'Glucose Achievement',
            'Test goal for notifications',
            'glucose_stability',
            'glucose',
            100,
            'mg/dL',
            timeline
          );

          const notification = await goalService.createGoalNotification(
            goal.id,
            data.petId,
            data.userId,
            data.notificationType,
            `Goal ${data.notificationType} notification`,
            'Test context'
          );

          // Property: Notification should be created with correct data
          expect(notification).toBeDefined();
          expect(notification.goalId).toBe(goal.id);
          expect(notification.petId).toBe(data.petId);
          expect(notification.userId).toBe(data.userId);
          expect(notification.notificationType).toBe(data.notificationType);
          expect(notification.message).toContain(data.notificationType);
          expect(notification.context).toBe('Test context');
          expect(notification.timestamp).toBeInstanceOf(Date);
        }
      ),
      { numRuns: 100 }
    );
  });
});
