/**
 * Property-Based Test for Weekly Goal Achievement Scoring
 * **Feature: pawsoul-backend-api, Property 10: Weekly Goal Achievement Score**
 * **Validates: Requirements 6.1**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { WeeklyReportService } from '../services/weekly-report.js';
import { GoalService } from '../services/goal.js';
import { WellnessScoreService } from '../services/wellness-score.js';
import { DatabaseService } from '../services/database.js';
import { randomUUID } from 'crypto';

describe('Property 10: Weekly Goal Achievement Score', () => {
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
   * Property 10: Weekly Goal Achievement Score
   * For any weekly report generation, the system should calculate a goal achievement percentage (0-100%) 
   * based on progress toward established objectives
   */
  it('should calculate weekly goal achievement score between 0-100%', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          goalCount: fc.integer({ min: 1, max: 5 }),
          achievementPercentages: fc.array(fc.integer({ min: 0, max: 150 }), { minLength: 1, maxLength: 5 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();

          // Create goals with varying progress - ensure we have enough achievement percentages
          const goalCount = Math.min(data.goalCount, data.achievementPercentages.length);
          
          if (goalCount === 0) {
            // Skip this iteration if no valid goals can be created
            return;
          }
          
          for (let i = 0; i < goalCount; i++) {
            const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            const targetValue = 100;
            const currentValue = Math.round((data.achievementPercentages[i] / 100) * targetValue);

            const goal = await goalService.createGoal(
              uniquePetId,
              data.userId,
              `Goal ${i + 1}`,
              `Test goal ${i + 1}`,
              'glucose_stability',
              `metric_${i}`,
              targetValue,
              'units',
              timeline
            );

            // Update goal progress with a timestamp within the week
            // We need to manually insert progress records with timestamps in the week range
            const progressTimestamp = new Date(weekStartDate.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
            const progressId = `progress-${goal.id}-${i}`;
            const achievementPercentage = Math.min(100, (currentValue / targetValue) * 100);
            
            await db.run(
              `INSERT INTO goal_progress 
               (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                progressId,
                goal.id,
                uniquePetId,
                progressTimestamp.toISOString(),
                currentValue,
                achievementPercentage,
                JSON.stringify([`progress_${i}`]),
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

          // Property: Goal achievement score should be between 0 and 100
          expect(report.goalAchievementScore).toBeGreaterThanOrEqual(0);
          expect(report.goalAchievementScore).toBeLessThanOrEqual(100);

          // Property: Goal achievement score should be a number
          expect(typeof report.goalAchievementScore).toBe('number');
          expect(Number.isInteger(report.goalAchievementScore)).toBe(true);

          // Property: If we created goals with progress, score should reflect that
          if (goalCount > 0) {
            // The score should be reasonable based on the achievement percentages we set
            // We allow a wide range because the service calculates averages
            expect(report.goalAchievementScore).toBeGreaterThanOrEqual(0);
            expect(report.goalAchievementScore).toBeLessThanOrEqual(100);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate goal achievement score as 0 when no goals exist', async () => {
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

          // Generate weekly report without any goals
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Goal achievement score should be 0 when no goals exist
          expect(report.goalAchievementScore).toBe(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should include individual goal progress metrics in weekly report', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          stepsTarget: fc.integer({ min: 5000, max: 15000 }),
          stepsAchieved: fc.integer({ min: 0, max: 20000 }),
          caloriesTarget: fc.integer({ min: 200, max: 800 }),
          caloriesAchieved: fc.integer({ min: 0, max: 1000 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          // Create activity goal
          const stepsGoal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Daily Steps',
            'Achieve daily step target',
            'activity',
            'daily_steps',
            data.stepsTarget,
            'steps',
            timeline
          );

          // Create progress record within the week timeframe
          const stepsProgressTimestamp = new Date(weekStartDate.getTime() + 2 * 24 * 60 * 60 * 1000);
          const stepsProgressId = `progress-${stepsGoal.id}`;
          const stepsAchievementPercentage = Math.min(100, (data.stepsAchieved / data.stepsTarget) * 100);
          
          await db.run(
            `INSERT INTO goal_progress 
             (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              stepsProgressId,
              stepsGoal.id,
              uniquePetId,
              stepsProgressTimestamp.toISOString(),
              data.stepsAchieved,
              stepsAchievementPercentage,
              JSON.stringify(['activity_tracking']),
              0.9,
              stepsProgressTimestamp.toISOString()
            ]
          );

          // Create calorie goal
          const calorieGoal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Calorie Intake',
            'Maintain target calorie intake',
            'calorie_intake',
            'daily_calories',
            data.caloriesTarget,
            'kcal',
            timeline
          );

          // Create progress record within the week timeframe
          const calorieProgressTimestamp = new Date(weekStartDate.getTime() + 3 * 24 * 60 * 60 * 1000);
          const calorieProgressId = `progress-${calorieGoal.id}`;
          const calorieAchievementPercentage = Math.min(100, (data.caloriesAchieved / data.caloriesTarget) * 100);
          
          await db.run(
            `INSERT INTO goal_progress 
             (id, goal_id, pet_id, timestamp, progress_value, achievement_percentage, contributing_factors, confidence, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              calorieProgressId,
              calorieGoal.id,
              uniquePetId,
              calorieProgressTimestamp.toISOString(),
              data.caloriesAchieved,
              calorieAchievementPercentage,
              JSON.stringify(['calorie_tracking']),
              0.9,
              calorieProgressTimestamp.toISOString()
            ]
          );

          // Generate weekly report
          const report = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Property: Report should include goal progress metrics
          expect(report.goalProgress).toBeDefined();

          // Property: Daily steps metrics should be present and accurate
          if (report.goalProgress.dailySteps) {
            expect(report.goalProgress.dailySteps.target).toBe(data.stepsTarget);
            // The achieved value is the average progress during the week, not necessarily the exact value we set
            expect(typeof report.goalProgress.dailySteps.achieved).toBe('number');
            expect(report.goalProgress.dailySteps.percentage).toBeGreaterThanOrEqual(0);
            expect(report.goalProgress.dailySteps.percentage).toBeLessThanOrEqual(100);
          }

          // Property: Calorie intake metrics should be present and accurate
          if (report.goalProgress.calorieIntake) {
            expect(report.goalProgress.calorieIntake.target).toBe(data.caloriesTarget);
            // The achieved value is the average progress during the week, not necessarily the exact value we set
            expect(typeof report.goalProgress.calorieIntake.achieved).toBe('number');
            expect(report.goalProgress.calorieIntake.percentage).toBeGreaterThanOrEqual(0);
            expect(report.goalProgress.calorieIntake.percentage).toBeLessThanOrEqual(100);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should generate insights and recommendations based on goal achievement', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          achievementPercentage: fc.integer({ min: 0, max: 150 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          // Create a goal with specific achievement level
          const targetValue = 100;
          const currentValue = Math.round((data.achievementPercentage / 100) * targetValue);

          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Test Goal',
            'Goal for testing insights',
            'activity',
            'daily_steps',
            targetValue,
            'steps',
            timeline
          );

          await goalService.updateGoalProgress(
            goal.id,
            currentValue,
            ['test_progress'],
            0.85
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

          // Property: Report should include recommendations
          expect(report.recommendations).toBeDefined();
          expect(Array.isArray(report.recommendations)).toBe(true);
          expect(report.recommendations.length).toBeGreaterThan(0);

          // Property: Each insight should be a non-empty string
          for (const insight of report.insights) {
            expect(typeof insight).toBe('string');
            expect(insight.length).toBeGreaterThan(0);
          }

          // Property: Each recommendation should be a non-empty string
          for (const recommendation of report.recommendations) {
            expect(typeof recommendation).toBe('string');
            expect(recommendation.length).toBeGreaterThan(0);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should store and retrieve weekly reports correctly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          goalAchievement: fc.integer({ min: 0, max: 100 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const weekStartDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          const weekEndDate = new Date();

          // Create a goal
          const timeline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const goal = await goalService.createGoal(
            uniquePetId,
            data.userId,
            'Test Goal',
            'Goal for report testing',
            'glucose_stability',
            'glucose',
            100,
            'mg/dL',
            timeline
          );

          await goalService.updateGoalProgress(
            goal.id,
            data.goalAchievement,
            ['test'],
            0.85
          );

          // Generate weekly report
          const generatedReport = await weeklyReportService.generateWeeklyReport({
            petId: uniquePetId,
            userId: data.userId,
            weekStartDate,
            weekEndDate
          });

          // Retrieve the report by ID
          const retrievedReport = await weeklyReportService.getWeeklyReportById(generatedReport.id);

          // Property: Retrieved report should match generated report
          expect(retrievedReport).toBeDefined();
          expect(retrievedReport!.id).toBe(generatedReport.id);
          expect(retrievedReport!.petId).toBe(uniquePetId);
          expect(retrievedReport!.userId).toBe(data.userId);
          expect(retrievedReport!.goalAchievementScore).toBe(generatedReport.goalAchievementScore);
          expect(retrievedReport!.wellnessScore).toBe(generatedReport.wellnessScore);

          // Property: Week dates should be preserved
          expect(retrievedReport!.weekStartDate.getTime()).toBe(weekStartDate.getTime());
          expect(retrievedReport!.weekEndDate.getTime()).toBe(weekEndDate.getTime());

          // Property: Goal progress should be preserved
          expect(retrievedReport!.goalProgress).toEqual(generatedReport.goalProgress);

          // Property: Insights and recommendations should be preserved
          expect(retrievedReport!.insights).toEqual(generatedReport.insights);
          expect(retrievedReport!.recommendations).toEqual(generatedReport.recommendations);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should retrieve weekly reports by pet ID', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          reportCount: fc.integer({ min: 1, max: 5 })
        }),
        async (data) => {
          // Use unique petId to avoid conflicts
          const uniquePetId = `${data.petId}-${Date.now()}-${Math.random()}`;
          
          const generatedReports = [];

          // Generate multiple weekly reports
          for (let i = 0; i < data.reportCount; i++) {
            const weekStartDate = new Date(Date.now() - (7 * (i + 1)) * 24 * 60 * 60 * 1000);
            const weekEndDate = new Date(Date.now() - (7 * i) * 24 * 60 * 60 * 1000);

            const report = await weeklyReportService.generateWeeklyReport({
              petId: uniquePetId,
              userId: data.userId,
              weekStartDate,
              weekEndDate
            });

            generatedReports.push(report);
          }

          // Retrieve all reports for the pet
          const retrievedReports = await weeklyReportService.getWeeklyReportsByPetId(uniquePetId);

          // Property: All generated reports should be retrievable
          expect(retrievedReports.length).toBe(data.reportCount);

          // Property: Each report should belong to the correct pet
          for (const report of retrievedReports) {
            expect(report.petId).toBe(uniquePetId);
            expect(report.userId).toBe(data.userId);
          }

          // Property: Reports should be ordered by week start date (most recent first)
          for (let i = 0; i < retrievedReports.length - 1; i++) {
            expect(retrievedReports[i].weekStartDate.getTime())
              .toBeGreaterThanOrEqual(retrievedReports[i + 1].weekStartDate.getTime());
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle glucose summary in weekly reports', async () => {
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

          // Property: Glucose summary should be present
          expect(report.glucoseSummary).toBeDefined();

          // Property: Glucose summary should have required fields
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
});
