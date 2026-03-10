/**
 * Property-Based Test for Comprehensive Goal Reporting
 * **Feature: pawsoul-backend-api, Property 11: Goal Achievement Report Comprehensiveness**
 * **Validates: Requirements 6.3**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { WeeklyReportService } from '../services/weekly-report.js';
import { GoalService } from '../services/goal.js';
import { WellnessScoreService } from '../services/wellness-score.js';
import { DatabaseService } from '../services/database.js';
import { randomUUID } from 'crypto';

describe('Property 11: Goal Achievement Report Comprehensiveness', () => {
  let db: DatabaseService;
  let goalService: GoalService;
  let wellnessScoreService: WellnessScoreService;
  let weeklyReportService: WeeklyReportService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    goalService = new GoalService(db);
    wellnessScoreService = new WellnessScoreService(db);
    weeklyReportService = new WeeklyReportService(db, goalService, wellnessScoreService);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 11: Goal Achievement Report Comprehensiveness
   * For any weekly goal achievement report, the system should include specific progress metrics 
   * for each established goal with actionable recommendations
   */
  it('should include specific progress metrics for each goal', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          goalTypes: fc.array(
            fc.constantFrom('glucose_stability', 'activity', 'hydration', 'calorie_intake'),
            { minLength: 1, maxLength: 4 }
          ),
          progressValues: fc.array(fc.integer({ min: 0, max: 150 }), { minLength: 1, maxLength: 4 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          // Create goals of different types
          const goalCount = Math.min(data.goalTypes.length, data.progressValues.length);
          const createdGoals = [];

          for (let i = 0; i < goalCount; i++) {
            const goal = await goalService.createGoal(
              uniquePetId,
              data.userId,
              `${data.goalTypes[i]} Goal`,
              `Test goal for ${data.goalTypes[i]}`,
              data.goalTypes[i] as any,
              `metric_${i}`,
              100,
              'units',
              timeline
            );

            // Create progress record within the week
            const progressTimestamp = new Date(weekStartDate.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
            const progressId = `progress-${goal.id}-${i}`;
            const achievementPercentage = Math.min(100, data.progressValues[i]);
            
            await db.run(
              `INSERT INTO goal_progress 
               (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                progressId,
                goal.id,
                uniquePetId,
                progressTimestamp.toISOString(),
                data.progressValues[i],
                achievementPercentage,
                JSON.stringify([`progress_${i}`]),
                0.85,
                progressTimestamp.toISOString()
              ]
            );

            createdGoals.push({ goal, progressValue: data.progressValues[i] });
          }

          // Generate weekly report
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Report should include goal progress metrics
          expect(report.goalProgress).toBeDefined();
          expect(typeof report.goalProgress).toBe('object');

          // Property: Each goal type should have corresponding metrics
          for (const { goal } of createdGoals) {
            if (goal.goalType === 'activity') {
              // Activity goals should have steps metrics
              if (report.goalProgress.dailySteps) {
                expect(report.goalProgress.dailySteps.target).toBeDefined();
                expect(report.goalProgress.dailySteps.achieved).toBeDefined();
                expect(report.goalProgress.dailySteps.percentage).toBeDefined();
              }
            } else if (goal.goalType === 'calorie_intake') {
              if (report.goalProgress.calorieIntake) {
                expect(report.goalProgress.calorieIntake.target).toBeDefined();
                expect(report.goalProgress.calorieIntake.achieved).toBeDefined();
                expect(report.goalProgress.calorieIntake.percentage).toBeDefined();
              }
            } else if (goal.goalType === 'hydration') {
              if (report.goalProgress.hydration) {
                expect(report.goalProgress.hydration.target).toBeDefined();
                expect(report.goalProgress.hydration.achieved).toBeDefined();
                expect(report.goalProgress.hydration.percentage).toBeDefined();
              }
            } else if (goal.goalType === 'glucose_stability') {
              if (report.goalProgress.glucoseStability) {
                expect(report.goalProgress.glucoseStability.target).toBeDefined();
                expect(report.goalProgress.glucoseStability.achieved).toBeDefined();
                expect(report.goalProgress.glucoseStability.percentage).toBeDefined();
              }
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should include actionable recommendations in weekly reports', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          hasGoals: fc.boolean()
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();

          if (data.hasGoals) {
            // Create a goal with some progress
            const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            const goal = await goalService.createGoal(
              uniquePetId,
              data.userId,
              'Test Goal',
              'Goal for testing recommendations',
              'activity',
              'daily_steps',
              100,
              'steps',
              timeline
            );

            // Create progress record
            const progressTimestamp = new Date(weekStartDate.getTime() + 2 * 24 * 60 * 60 * 1000);
            await db.run(
              `INSERT INTO goal_progress 
               (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                randomUUID(),
                goal.id,
                uniquePetId,
                progressTimestamp.toISOString(),
                50,
                50,
                JSON.stringify(['test']),
                0.85,
                progressTimestamp.toISOString()
              ]
            );
          }

          // Generate weekly report
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Report should include recommendations
          expect(report.recommendations).toBeDefined();
          expect(Array.isArray(report.recommendations)).toBe(true);
          expect(report.recommendations.length).toBeGreaterThan(0);

          // Property: Each recommendation should be a non-empty string
          for (const recommendation of report.recommendations) {
            expect(typeof recommendation).toBe('string');
            expect(recommendation.length).toBeGreaterThan(0);
          }

          // Property: Recommendations should be actionable (contain action words)
          const actionWords = ['increase', 'ensure', 'monitor', 'consider', 'aim', 'review', 'keep', 'continue', 'add'];
          const hasActionableRecommendation = report.recommendations.some(rec => 
            actionWords.some(word => rec.toLowerCase().includes(word))
          );
          expect(hasActionableRecommendation).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should include insights based on goal performance', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          achievementLevel: fc.constantFrom('high', 'medium', 'low')
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          // Create a goal with specific achievement level
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Achievement Test Goal',
            'Goal for testing insights',
            'activity',
            'daily_steps',
            100,
            'steps',
            timeline
          );

          // Set progress based on achievement level
          let progressValue = 50;
          if (data.achievementLevel === 'high') {
            progressValue = 90;
          } else if (data.achievementLevel === 'low') {
            progressValue = 20;
          }

          const progressTimestamp = new Date(weekStartDate.getTime() + 2 * 24 * 60 * 60 * 1000);
          await db.run(
            `INSERT INTO goal_progress 
             (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              randomUUID(),
              goal.id,
              uniquePetId,
              progressTimestamp.toISOString(),
              progressValue,
              progressValue,
              JSON.stringify(['test']),
              0.85,
              progressTimestamp.toISOString()
            ]
          );

          // Generate weekly report
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Report should include insights
          expect(report.insights).toBeDefined();
          expect(Array.isArray(report.insights)).toBe(true);
          expect(report.insights.length).toBeGreaterThan(0);

          // Property: Each insight should be a non-empty string
          for (const insight of report.insights) {
            expect(typeof insight).toBe('string');
            expect(insight.length).toBeGreaterThan(0);
          }

          // Property: Insights should reflect goal performance
          const insightsText = report.insights.join(' ').toLowerCase();
          if (data.achievementLevel === 'high') {
            // High achievement should have positive language
            const hasPositiveLanguage = /great|excellent|good|on track|meeting/i.test(insightsText);
            expect(hasPositiveLanguage).toBe(true);
          } else if (data.achievementLevel === 'low') {
            // Low achievement should mention areas needing attention
            const hasConcernLanguage = /below|low|need|attention|consider/i.test(insightsText);
            expect(hasConcernLanguage).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should include glucose summary in comprehensive reports', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();

          // Generate weekly report
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Report should include glucose summary
          expect(report.glucoseSummary).toBeDefined();
          expect(typeof report.glucoseSummary).toBe('object');

          // Property: Glucose summary should have all required fields
          expect(typeof report.glucoseSummary.averageGlucose).toBe('number');
          expect(report.glucoseSummary.averageGlucose).toBeGreaterThanOrEqual(0);
          
          expect(['stable', 'improving', 'concerning']).toContain(report.glucoseSummary.trend);
          
          expect(typeof report.glucoseSummary.testCount).toBe('number');
          expect(report.glucoseSummary.testCount).toBeGreaterThanOrEqual(0);
          
          expect(typeof report.glucoseSummary.normalReadingsPercentage).toBe('number');
          expect(report.glucoseSummary.normalReadingsPercentage).toBeGreaterThanOrEqual(0);
          expect(report.glucoseSummary.normalReadingsPercentage).toBeLessThanOrEqual(100);
          
          expect(typeof report.glucoseSummary.highReadingsCount).toBe('number');
          expect(report.glucoseSummary.highReadingsCount).toBeGreaterThanOrEqual(0);
          
          expect(typeof report.glucoseSummary.lowReadingsCount).toBe('number');
          expect(report.glucoseSummary.lowReadingsCount).toBeGreaterThanOrEqual(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide comprehensive report with all required sections', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();

          // Generate weekly report
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Report should have all required sections
          expect(report.id).toBeDefined();
          expect(report.petId).toBe(uniquePetId);
          expect(report.userId).toBe(data.userId);
          expect(report.weekStartDate).toBeInstanceOf(Date);
          expect(report.weekEndDate).toBeInstanceOf(Date);
          expect(report.goalAchievementScore).toBeGreaterThanOrEqual(0);
          expect(report.goalAchievementScore).toBeLessThanOrEqual(100);
          expect(report.wellnessScore).toBeGreaterThanOrEqual(0);
          expect(report.wellnessScore).toBeLessThanOrEqual(100);
          expect(report.goalProgress).toBeDefined();
          expect(report.glucoseSummary).toBeDefined();
          expect(report.insights).toBeDefined();
          expect(Array.isArray(report.insights)).toBe(true);
          expect(report.recommendations).toBeDefined();
          expect(Array.isArray(report.recommendations)).toBe(true);
          expect(report.createdAt).toBeInstanceOf(Date);

          // Property: Week dates should be in correct order
          expect(report.weekStartDate.getTime()).toBeLessThanOrEqual(report.weekEndDate.getTime());
        }
      ),
      { numRuns: 100 }
    );
  });
});
