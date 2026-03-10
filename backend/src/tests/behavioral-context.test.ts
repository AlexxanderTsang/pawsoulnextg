/**
 * Property-Based Test for Behavioral Context Integration
 * **Feature: pawsoul-backend-api, Property 4: Behavioral Context Integration**
 * **Validates: Requirements 3.3**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { BehavioralContextService } from '@/services/behavioral-context';
import { DatabaseService } from '@/services/database';
import { GlucoseTestResult } from '@/types/voltage';
import { v4 as uuidv4 } from 'uuid';

describe('Property 4: Behavioral Context Integration', () => {
  let db: DatabaseService;
  let behavioralContextService: BehavioralContextService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    behavioralContextService = new BehavioralContextService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 4: Behavioral Context Integration
   * For any glucose reading with recent behavioral observations, the system should correlate the data to provide enhanced contextual interpretations
   */
  it('should correlate glucose readings with recent behavioral journal entries', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          glucoseValue: fc.integer({ min: 40, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>,
          journalContent: fc.constantFrom(
            'Gave extra treats today',
            'Long walk in the park',
            'Regular meal at 6pm',
            'Vet visit - seemed stressed',
            'Administered insulin medication'
          ),
          hoursAgo: fc.integer({ min: 1, max: 23 }) // Within 24 hours
        }),
        async (data) => {
          // Create a journal entry with behavioral content
          const journalTimestamp = new Date(Date.now() - data.hoursAgo * 60 * 60 * 1000);
          
          await db.run(`
            INSERT INTO journal_entries (
              id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            uuidv4(),
            data.petId,
            data.userId,
            data.journalContent,
            'manual',
            journalTimestamp.toISOString(),
            'processed',
            new Date().toISOString()
          ]);

          const testResult: GlucoseTestResult = {
            id: uuidv4(),
            petId: data.petId,
            userId: data.userId,
            originalVoltage: 1500,
            glucoseValue: data.glucoseValue,
            timestamp: new Date(),
            status: data.status,
            processingStatus: 'processed',
            deviceMetadata: {
              deviceId: 'test-device',
              calibrationVersion: '1.0.0'
            }
          };

          const contextualInsight = await behavioralContextService.correlateGlucoseWithBehavior(testResult);

          // Property: Correlation should always return an insight
          expect(contextualInsight).toBeDefined();
          expect(contextualInsight.glucoseValue).toBe(data.glucoseValue);
          expect(contextualInsight.status).toBe(data.status);

          // Property: Contextual explanation should be provided
          expect(contextualInsight.contextualExplanation).toBeDefined();
          expect(typeof contextualInsight.contextualExplanation).toBe('string');
          expect(contextualInsight.contextualExplanation.length).toBeGreaterThan(0);

          // Property: Confidence should be between 0 and 1
          expect(contextualInsight.confidence).toBeGreaterThanOrEqual(0);
          expect(contextualInsight.confidence).toBeLessThanOrEqual(1);

          // Property: Correlated behaviors should be an array
          expect(Array.isArray(contextualInsight.correlatedBehaviors)).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should extract behavioral factors from journal content', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          behaviorType: fc.constantFrom('treat', 'activity', 'meal', 'stress', 'medication')
        }),
        async (data) => {
          // Map behavior types to journal content
          const contentMap = {
            'treat': 'Gave my pet some extra treats as a reward',
            'activity': 'Went for a long walk and played fetch',
            'meal': 'Fed regular meal at dinner time',
            'stress': 'Vet visit today - pet seemed anxious',
            'medication': 'Administered insulin medication as prescribed'
          };

          const journalContent = contentMap[data.behaviorType];
          const journalTimestamp = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago

          await db.run(`
            INSERT INTO journal_entries (
              id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            uuidv4(),
            data.petId,
            data.userId,
            journalContent,
            'manual',
            journalTimestamp.toISOString(),
            'processed',
            new Date().toISOString()
          ]);

          const contexts = await behavioralContextService.getRecentBehavioralContext(
            data.petId,
            new Date()
          );

          // Property: Should extract at least one context
          expect(contexts.length).toBeGreaterThan(0);

          // Property: Extracted factors should match the behavior type
          const firstContext = contexts[0];
          expect(firstContext.extractedFactors.length).toBeGreaterThan(0);
          
          const hasMatchingFactor = firstContext.extractedFactors.some(
            factor => factor.type === data.behaviorType
          );
          expect(hasMatchingFactor).toBe(true);

          // Property: Each factor should have required properties
          firstContext.extractedFactors.forEach(factor => {
            expect(factor.type).toBeDefined();
            expect(factor.description).toBeDefined();
            expect(factor.confidence).toBeGreaterThanOrEqual(0);
            expect(factor.confidence).toBeLessThanOrEqual(1);
            expect(factor.timestamp).toBeDefined();
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should calculate relevance score based on time proximity', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          hoursAgo1: fc.integer({ min: 1, max: 5 }), // Recent
          hoursAgo2: fc.integer({ min: 15, max: 23 }) // Older
        }),
        async (data) => {
          // Create two journal entries at different times
          const recentTimestamp = new Date(Date.now() - data.hoursAgo1 * 60 * 60 * 1000);
          const olderTimestamp = new Date(Date.now() - data.hoursAgo2 * 60 * 60 * 1000);

          await db.run(`
            INSERT INTO journal_entries (
              id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            uuidv4(),
            data.petId,
            data.userId,
            'Gave extra treats',
            'manual',
            recentTimestamp.toISOString(),
            'processed',
            new Date().toISOString()
          ]);

          await db.run(`
            INSERT INTO journal_entries (
              id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            uuidv4(),
            data.petId,
            data.userId,
            'Gave extra treats',
            'manual',
            olderTimestamp.toISOString(),
            'processed',
            new Date().toISOString()
          ]);

          const contexts = await behavioralContextService.getRecentBehavioralContext(
            data.petId,
            new Date()
          );

          // Property: Should retrieve both contexts
          expect(contexts.length).toBeGreaterThanOrEqual(2);

          // Property: More recent entries should have higher relevance scores
          const recentContext = contexts.find(c => 
            Math.abs(c.timestamp.getTime() - recentTimestamp.getTime()) < 1000
          );
          const olderContext = contexts.find(c => 
            Math.abs(c.timestamp.getTime() - olderTimestamp.getTime()) < 1000
          );

          if (recentContext && olderContext) {
            expect(recentContext.relevanceScore).toBeGreaterThan(olderContext.relevanceScore);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should provide contextual explanations based on glucose status and behaviors', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          status: fc.constantFrom('high', 'slightly_high', 'low', 'normal') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>
        }),
        async (data) => {
          // Create appropriate journal content based on status
          const contentMap = {
            'high': 'Gave extra treats today',
            'slightly_high': 'Gave extra treats today',
            'low': 'Long walk and lots of exercise',
            'normal': 'Regular meal and normal activity'
          };

          const journalContent = contentMap[data.status];
          const journalTimestamp = new Date(Date.now() - 2 * 60 * 60 * 1000);

          await db.run(`
            INSERT INTO journal_entries (
              id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            uuidv4(),
            data.petId,
            data.userId,
            journalContent,
            'manual',
            journalTimestamp.toISOString(),
            'processed',
            new Date().toISOString()
          ]);

          const glucoseValueMap = {
            'low': 50,
            'normal': 100,
            'slightly_high': 170,
            'high': 250
          };

          const testResult: GlucoseTestResult = {
            id: uuidv4(),
            petId: data.petId,
            userId: data.userId,
            originalVoltage: 1500,
            glucoseValue: glucoseValueMap[data.status],
            timestamp: new Date(),
            status: data.status,
            processingStatus: 'processed',
            deviceMetadata: {
              deviceId: 'test-device',
              calibrationVersion: '1.0.0'
            }
          };

          const contextualInsight = await behavioralContextService.correlateGlucoseWithBehavior(testResult);

          // Property: Explanation should be contextual to status and behaviors
          const explanation = contextualInsight.contextualExplanation.toLowerCase();

          if (data.status === 'high' || data.status === 'slightly_high') {
            // Property: High glucose with treats should mention treats
            expect(explanation).toMatch(/treat|food/);
          } else if (data.status === 'low') {
            // Property: Low glucose with activity should mention activity
            expect(explanation).toMatch(/activity|exercise/);
          }

          // Property: Should have correlated behaviors
          expect(contextualInsight.correlatedBehaviors.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should handle cases with no recent behavioral context', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          glucoseValue: fc.integer({ min: 40, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>
        }),
        async (data) => {
          // Don't create any journal entries - test with no context

          const testResult: GlucoseTestResult = {
            id: uuidv4(),
            petId: data.petId,
            userId: data.userId,
            originalVoltage: 1500,
            glucoseValue: data.glucoseValue,
            timestamp: new Date(),
            status: data.status,
            processingStatus: 'processed',
            deviceMetadata: {
              deviceId: 'test-device',
              calibrationVersion: '1.0.0'
            }
          };

          const contextualInsight = await behavioralContextService.correlateGlucoseWithBehavior(testResult);

          // Property: Should still provide an insight even without context
          expect(contextualInsight).toBeDefined();
          expect(contextualInsight.glucoseValue).toBe(data.glucoseValue);
          expect(contextualInsight.status).toBe(data.status);

          // Property: Should have empty or minimal correlated behaviors
          expect(Array.isArray(contextualInsight.correlatedBehaviors)).toBe(true);

          // Property: Should provide a default explanation
          expect(contextualInsight.contextualExplanation).toBeDefined();
          expect(typeof contextualInsight.contextualExplanation).toBe('string');

          // Property: Confidence should be lower without context
          expect(contextualInsight.confidence).toBeLessThan(0.5);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should only consider journal entries within 24 hours', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          hoursAgo: fc.integer({ min: 25, max: 48 }) // Outside 24-hour window
        }),
        async (data) => {
          // Create a journal entry outside the 24-hour window
          const oldTimestamp = new Date(Date.now() - data.hoursAgo * 60 * 60 * 1000);

          await db.run(`
            INSERT INTO journal_entries (
              id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            uuidv4(),
            data.petId,
            data.userId,
            'Gave extra treats',
            'manual',
            oldTimestamp.toISOString(),
            'processed',
            new Date().toISOString()
          ]);

          const contexts = await behavioralContextService.getRecentBehavioralContext(
            data.petId,
            new Date()
          );

          // Property: Should not retrieve entries outside 24-hour window
          expect(contexts.length).toBe(0);
        }
      ),
      { numRuns: 50 }
    );
  });
});
