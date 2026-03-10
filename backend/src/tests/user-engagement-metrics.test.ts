/**
 * User Engagement Metrics Property-Based Tests
 * **Feature: pawsoul-backend-api, Property 19: User Engagement Metrics Tracking**
 * **Validates: Requirements 9.1**
 * 
 * Property 19: User Engagement Metrics Tracking
 * For any user interaction with the system, engagement metrics should be accurately recorded and aggregated for analytics
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseService } from '../services/database.js';
import { AnalyticsService } from '../services/analytics.js';
import { AuthService } from '../services/auth.js';
import { v4 as uuidv4 } from 'uuid';
import * as fc from 'fast-check';

describe('Property 19: User Engagement Metrics Tracking', () => {
  let db: DatabaseService;
  let analyticsService: AnalyticsService;
  let authService: AuthService;
  let testUsers: string[] = [];

  beforeEach(async () => {
    db = new DatabaseService(':memory:');
    await db.initialize();
    analyticsService = new AnalyticsService(db);
    await analyticsService.initializeTables();
    authService = new AuthService(db);
  });

  afterEach(async () => {
    // Clean up test users
    for (const userId of testUsers) {
      try {
        await db.run('DELETE FROM users WHERE id = ?', [userId]);
        await db.run('DELETE FROM user_interaction_events WHERE user_id = ?', [userId]);
        await db.run('DELETE FROM user_engagement_metrics WHERE user_id = ?', [userId]);
      } catch (error) {
        // Ignore cleanup errors
      }
    }
    testUsers = [];
    await db.close();
  });

  /**
   * Helper function to create a test user
   */
  async function createTestUser(): Promise<string> {
    const userId = uuidv4();
    const email = `test-${userId}@example.com`;
    const now = new Date().toISOString();
    
    // Directly insert user into database to avoid auth service issues
    await db.run(
      `INSERT INTO users (id, email, password_hash, created_at, last_login_at)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, email, 'test_hash', now, now]
    );
    
    testUsers.push(userId);
    
    return userId;
  }

  /**
   * Property Test: For any user interaction, the system should accurately record the event
   */
  it('should accurately record all user interaction events', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            eventType: fc.constantFrom(
              'glucose_test',
              'journal_entry',
              'wellness_score_view',
              'weekly_report_view',
              'session_start',
              'session_end'
            ),
            petId: fc.option(fc.uuid(), { nil: undefined }),
            metadata: fc.option(
              fc.dictionary(fc.string(), fc.oneof(fc.string(), fc.integer(), fc.boolean())),
              { nil: undefined }
            )
          }),
          { minLength: 1, maxLength: 20 }
        ),
        async (interactions) => {
          // Create a test user
          const userId = await createTestUser();

          // Track all interactions
          for (const interaction of interactions) {
            await analyticsService.trackInteraction(
              userId,
              interaction.eventType,
              interaction.petId,
              interaction.metadata
            );
          }

          // Verify all events were recorded
          const events = await db.all(
            'SELECT * FROM user_interaction_events WHERE user_id = ? ORDER BY timestamp ASC',
            [userId]
          );

          // Should have recorded all interactions
          expect(events.length).toBe(interactions.length);

          // Verify each event matches the tracked interaction
          for (let i = 0; i < interactions.length; i++) {
            expect(events[i].event_type).toBe(interactions[i].eventType);
            expect(events[i].user_id).toBe(userId);
            
            if (interactions[i].petId) {
              expect(events[i].pet_id).toBe(interactions[i].petId);
            }
            
            if (interactions[i].metadata) {
              const storedMetadata = JSON.parse(events[i].metadata);
              expect(storedMetadata).toEqual(interactions[i].metadata);
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any sequence of glucose test interactions, the counter should accurately reflect the count
   */
  it('should accurately count glucose test interactions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 50 }),
        async (glucoseTestCount) => {
          // Create a test user
          const userId = await createTestUser();

          // Track glucose test interactions
          for (let i = 0; i < glucoseTestCount; i++) {
            await analyticsService.trackInteraction(userId, 'glucose_test');
          }

          // Get engagement metrics
          const metrics = await analyticsService.getUserEngagementMetrics(userId);

          // Should accurately count glucose tests
          expect(metrics).not.toBeNull();
          expect(metrics!.featureUsage.glucoseTests).toBe(glucoseTestCount);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any sequence of journal entry interactions, the counter should accurately reflect the count
   */
  it('should accurately count journal entry interactions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 50 }),
        async (journalEntryCount) => {
          // Create a test user
          const userId = await createTestUser();

          // Track journal entry interactions
          for (let i = 0; i < journalEntryCount; i++) {
            await analyticsService.trackInteraction(userId, 'journal_entry');
          }

          // Get engagement metrics
          const metrics = await analyticsService.getUserEngagementMetrics(userId);

          // Should accurately count journal entries
          expect(metrics).not.toBeNull();
          expect(metrics!.featureUsage.journalEntries).toBe(journalEntryCount);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any sequence of wellness score view interactions, the counter should accurately reflect the count
   */
  it('should accurately count wellness score view interactions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 50 }),
        async (wellnessScoreViewCount) => {
          // Create a test user
          const userId = await createTestUser();

          // Track wellness score view interactions
          for (let i = 0; i < wellnessScoreViewCount; i++) {
            await analyticsService.trackInteraction(userId, 'wellness_score_view');
          }

          // Get engagement metrics
          const metrics = await analyticsService.getUserEngagementMetrics(userId);

          // Should accurately count wellness score views
          expect(metrics).not.toBeNull();
          expect(metrics!.featureUsage.wellnessScoreViews).toBe(wellnessScoreViewCount);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any sequence of weekly report view interactions, the counter should accurately reflect the count
   */
  it('should accurately count weekly report view interactions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 50 }),
        async (weeklyReportViewCount) => {
          // Create a test user
          const userId = await createTestUser();

          // Track weekly report view interactions
          for (let i = 0; i < weeklyReportViewCount; i++) {
            await analyticsService.trackInteraction(userId, 'weekly_report_view');
          }

          // Get engagement metrics
          const metrics = await analyticsService.getUserEngagementMetrics(userId);

          // Should accurately count weekly report views
          expect(metrics).not.toBeNull();
          expect(metrics!.featureUsage.weeklyReportViews).toBe(weeklyReportViewCount);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any combination of different interaction types, all counters should be accurate
   */
  it('should accurately track multiple interaction types simultaneously', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          glucoseTests: fc.integer({ min: 0, max: 20 }),
          journalEntries: fc.integer({ min: 0, max: 20 }),
          wellnessScoreViews: fc.integer({ min: 0, max: 20 }),
          weeklyReportViews: fc.integer({ min: 0, max: 20 })
        }),
        async (interactionCounts) => {
          // Create a test user
          const userId = await createTestUser();

          // Track all interaction types
          for (let i = 0; i < interactionCounts.glucoseTests; i++) {
            await analyticsService.trackInteraction(userId, 'glucose_test');
          }
          for (let i = 0; i < interactionCounts.journalEntries; i++) {
            await analyticsService.trackInteraction(userId, 'journal_entry');
          }
          for (let i = 0; i < interactionCounts.wellnessScoreViews; i++) {
            await analyticsService.trackInteraction(userId, 'wellness_score_view');
          }
          for (let i = 0; i < interactionCounts.weeklyReportViews; i++) {
            await analyticsService.trackInteraction(userId, 'weekly_report_view');
          }

          // Get engagement metrics
          const metrics = await analyticsService.getUserEngagementMetrics(userId);

          // All counters should be accurate
          expect(metrics).not.toBeNull();
          expect(metrics!.featureUsage.glucoseTests).toBe(interactionCounts.glucoseTests);
          expect(metrics!.featureUsage.journalEntries).toBe(interactionCounts.journalEntries);
          expect(metrics!.featureUsage.wellnessScoreViews).toBe(interactionCounts.wellnessScoreViews);
          expect(metrics!.featureUsage.weeklyReportViews).toBe(interactionCounts.weeklyReportViews);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any user interaction, the last active timestamp should be updated
   */
  it('should update last active timestamp for any interaction', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          'glucose_test',
          'journal_entry',
          'wellness_score_view',
          'weekly_report_view',
          'session_start',
          'session_end'
        ),
        async (eventType) => {
          // Create a test user
          const userId = await createTestUser();

          // Record time before interaction
          const beforeInteraction = new Date();

          // Small delay to ensure timestamp difference
          await new Promise(resolve => setTimeout(resolve, 10));

          // Track interaction
          await analyticsService.trackInteraction(userId, eventType);

          // Get engagement metrics
          const metrics = await analyticsService.getUserEngagementMetrics(userId);

          // Last active timestamp should be after the interaction
          expect(metrics).not.toBeNull();
          expect(metrics!.lastActiveAt.getTime()).toBeGreaterThanOrEqual(beforeInteraction.getTime());
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any user with interactions, aggregated metrics should reflect individual user metrics
   */
  it('should aggregate metrics correctly across multiple users', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            glucoseTests: fc.integer({ min: 0, max: 10 }),
            journalEntries: fc.integer({ min: 0, max: 10 })
          }),
          { minLength: 2, maxLength: 5 }
        ),
        async (userInteractions) => {
          // Get baseline metrics before adding test data
          const baselineMetrics = await analyticsService.getAggregatedEngagementMetrics();
          
          // Create test users and track their interactions
          const userIds: string[] = [];
          let totalGlucoseTests = 0;
          let totalJournalEntries = 0;

          for (const interactions of userInteractions) {
            const userId = await createTestUser();
            userIds.push(userId);

            for (let i = 0; i < interactions.glucoseTests; i++) {
              await analyticsService.trackInteraction(userId, 'glucose_test');
            }
            for (let i = 0; i < interactions.journalEntries; i++) {
              await analyticsService.trackInteraction(userId, 'journal_entry');
            }

            totalGlucoseTests += interactions.glucoseTests;
            totalJournalEntries += interactions.journalEntries;
          }

          // Get aggregated metrics after adding test data
          const aggregated = await analyticsService.getAggregatedEngagementMetrics();

          // Aggregated totals should match baseline + sum of individual interactions
          expect(aggregated.totalGlucoseTests).toBe(baselineMetrics.totalGlucoseTests + totalGlucoseTests);
          expect(aggregated.totalJournalEntries).toBe(baselineMetrics.totalJournalEntries + totalJournalEntries);
          expect(aggregated.totalUsers).toBeGreaterThanOrEqual(baselineMetrics.totalUsers + userIds.length);
        }
      ),
      { numRuns: 50 }
    );
  });
});
