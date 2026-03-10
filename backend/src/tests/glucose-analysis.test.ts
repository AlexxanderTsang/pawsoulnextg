/**
 * Property-Based Test for Glucose Analysis from Conversion
 * **Feature: pawsoul-backend-api, Property 3: Glucose Analysis from Conversion**
 * **Validates: Requirements 3.1**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { GlucoseTestResult } from '@/types/voltage';
import { GlucoseAnalysisService } from '@/services/glucose-analysis';
import { DatabaseService } from '@/services/database';
import { v4 as uuidv4 } from 'uuid';

describe('Property 3: Glucose Analysis from Conversion', () => {
  let db: DatabaseService;
  let glucoseAnalysisService: GlucoseAnalysisService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    glucoseAnalysisService = new GlucoseAnalysisService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 3: Glucose Analysis from Conversion
   * For any converted glucose level, the system should generate contextual AI interpretation with actionable guidance
   */
  it('should generate AI interpretation with actionable guidance for any glucose reading', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          glucoseValue: fc.integer({ min: 20, max: 400 }).map(v => v + Math.random() * 0.9), // 20-400 mg/dL with decimals
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>,
          deviceId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          calibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0')
        }),
        async (data) => {
          const testResult: GlucoseTestResult = {
            id: uuidv4(),
            petId: data.petId,
            userId: data.userId,
            originalVoltage: 1500, // Not critical for this test
            glucoseValue: Math.round(data.glucoseValue * 10) / 10,
            timestamp: new Date(),
            status: data.status,
            processingStatus: 'processed',
            deviceMetadata: {
              deviceId: data.deviceId,
              calibrationVersion: data.calibrationVersion,
              batteryLevel: 85
            }
          };

          const analysisResult = await glucoseAnalysisService.analyzeGlucoseResult(testResult);

          // Property: Analysis should always generate an interpretation
          expect(analysisResult.interpretation).toBeDefined();
          expect(analysisResult.interpretation.message).toBeDefined();
          expect(typeof analysisResult.interpretation.message).toBe('string');
          expect(analysisResult.interpretation.message.length).toBeGreaterThan(0);

          // Property: Analysis should always provide actionable guidance
          expect(analysisResult.interpretation.actionableGuidance).toBeDefined();
          expect(Array.isArray(analysisResult.interpretation.actionableGuidance)).toBe(true);
          expect(analysisResult.interpretation.actionableGuidance.length).toBeGreaterThan(0);
          
          // Property: Each guidance item should be a non-empty string
          analysisResult.interpretation.actionableGuidance.forEach(guidance => {
            expect(typeof guidance).toBe('string');
            expect(guidance.length).toBeGreaterThan(0);
          });

          // Property: Interpretation should include confidence score
          expect(analysisResult.interpretation.confidence).toBeDefined();
          expect(analysisResult.interpretation.confidence).toBeGreaterThanOrEqual(0);
          expect(analysisResult.interpretation.confidence).toBeLessThanOrEqual(1);

          // Property: Status should match input
          expect(analysisResult.interpretation.status).toBe(testResult.status);

          // Property: Analysis should preserve glucose value
          expect(analysisResult.glucoseValue).toBe(testResult.glucoseValue);

          // Property: Analysis should preserve pet and user IDs
          expect(analysisResult.petId).toBe(testResult.petId);
          expect(analysisResult.userId).toBe(testResult.userId);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should create journal entry for every glucose analysis', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          glucoseValue: fc.integer({ min: 40, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>
        }),
        async (data) => {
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

          const analysisResult = await glucoseAnalysisService.analyzeGlucoseResult(testResult);

          // Property: Journal entry should be created
          expect(analysisResult.journalEntryId).toBeDefined();
          expect(typeof analysisResult.journalEntryId).toBe('string');
          expect(analysisResult.journalEntryId.length).toBeGreaterThan(0);

          // Property: Journal entry should exist in database
          const journalEntry = await db.get(
            'SELECT * FROM journal_entries WHERE id = ?',
            [analysisResult.journalEntryId]
          );
          
          expect(journalEntry).toBeDefined();
          expect(journalEntry.pet_id).toBe(data.petId);
          expect(journalEntry.user_id).toBe(data.userId);
          expect(journalEntry.entry_type).toBe('glucose_auto');
          expect(journalEntry.processing_status).toBe('processed');
          
          // Property: Journal content should include glucose value
          expect(journalEntry.content).toContain(data.glucoseValue.toString());
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide baseline comparison when sufficient history exists', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          baselineGlucose: fc.integer({ min: 70, max: 150 }),
          currentGlucose: fc.integer({ min: 40, max: 300 }),
          sampleSize: fc.integer({ min: 5, max: 50 })
        }),
        async (data) => {
          // Delete any existing baseline for this pet (to avoid UNIQUE constraint violation)
          await db.run('DELETE FROM personal_glucose_baselines WHERE pet_id = ?', [data.petId]);
          
          // Create a personal baseline for the pet
          await db.run(`
            INSERT INTO personal_glucose_baselines (
              pet_id, average_glucose, standard_deviation, sample_size, last_updated, confidence
            ) VALUES (?, ?, ?, ?, ?, ?)
          `, [
            data.petId,
            data.baselineGlucose,
            15.0, // Standard deviation
            data.sampleSize,
            new Date().toISOString(),
            0.9
          ]);

          const testResult: GlucoseTestResult = {
            id: uuidv4(),
            petId: data.petId,
            userId: data.userId,
            originalVoltage: 1500,
            glucoseValue: data.currentGlucose,
            timestamp: new Date(),
            status: 'normal',
            processingStatus: 'processed',
            deviceMetadata: {
              deviceId: 'test-device',
              calibrationVersion: '1.0.0'
            }
          };

          const analysisResult = await glucoseAnalysisService.analyzeGlucoseResult(testResult);

          // Property: Baseline comparison should be included when baseline exists
          expect(analysisResult.interpretation.baselineComparison).toBeDefined();
          
          if (analysisResult.interpretation.baselineComparison) {
            const comparison = analysisResult.interpretation.baselineComparison;
            
            // Property: Baseline comparison should have correct baseline value
            expect(comparison.personalBaseline).toBe(data.baselineGlucose);
            
            // Property: Deviation should be calculated correctly
            const expectedDeviation = data.currentGlucose - data.baselineGlucose;
            expect(comparison.deviation).toBeCloseTo(expectedDeviation, 1);
            
            // Property: Deviation percentage should be calculated correctly
            const expectedPercentage = (expectedDeviation / data.baselineGlucose) * 100;
            expect(comparison.deviationPercentage).toBeCloseTo(expectedPercentage, 1);
            
            // Property: Significance should be one of the valid values
            expect(['normal', 'slight', 'moderate', 'significant']).toContain(comparison.significance);
            
            // Property: Explanation should be a non-empty string
            expect(typeof comparison.explanation).toBe('string');
            expect(comparison.explanation.length).toBeGreaterThan(0);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should generate appropriate guidance based on glucose status', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>
        }),
        async (data) => {
          // Map status to appropriate glucose values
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

          const analysisResult = await glucoseAnalysisService.analyzeGlucoseResult(testResult);

          // Property: Guidance should be contextual to the status
          const guidance = analysisResult.interpretation.actionableGuidance.join(' ').toLowerCase();
          
          if (data.status === 'low') {
            // Property: Low glucose should suggest food/snack
            expect(guidance).toMatch(/snack|food|eat/);
          } else if (data.status === 'high' || data.status === 'slightly_high') {
            // Property: High glucose should mention treats, exercise, or monitoring
            expect(guidance).toMatch(/treat|exercise|activity|monitor|test/);
          } else if (data.status === 'normal') {
            // Property: Normal glucose should encourage continuation
            expect(guidance).toMatch(/continue|maintain|keep/);
          }

          // Property: All guidance should be actionable (contain verbs)
          const actionVerbs = ['consider', 'monitor', 'ensure', 'test', 'review', 'offer', 'check', 'continue', 'keep', 'consult'];
          const hasActionVerb = actionVerbs.some(verb => guidance.includes(verb));
          expect(hasActionVerb).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain interpretation consistency for similar glucose values', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          glucoseValue: fc.integer({ min: 80, max: 120 }) // Normal range
        }),
        async (data) => {
          const testResult1: GlucoseTestResult = {
            id: uuidv4(),
            petId: data.petId,
            userId: data.userId,
            originalVoltage: 1500,
            glucoseValue: data.glucoseValue,
            timestamp: new Date(),
            status: 'normal',
            processingStatus: 'processed',
            deviceMetadata: {
              deviceId: 'test-device-1',
              calibrationVersion: '1.0.0'
            }
          };

          const testResult2: GlucoseTestResult = {
            ...testResult1,
            id: uuidv4(),
            glucoseValue: data.glucoseValue + 1, // Very similar value
            deviceMetadata: {
              deviceId: 'test-device-2',
              calibrationVersion: '1.0.0'
            }
          };

          const analysis1 = await glucoseAnalysisService.analyzeGlucoseResult(testResult1);
          const analysis2 = await glucoseAnalysisService.analyzeGlucoseResult(testResult2);

          // Property: Similar glucose values should produce similar interpretations
          expect(analysis1.interpretation.status).toBe(analysis2.interpretation.status);
          
          // Property: Confidence should be similar for similar values
          expect(Math.abs(analysis1.interpretation.confidence - analysis2.interpretation.confidence)).toBeLessThan(0.2);
          
          // Property: Both should have actionable guidance
          expect(analysis1.interpretation.actionableGuidance.length).toBeGreaterThan(0);
          expect(analysis2.interpretation.actionableGuidance.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should store analysis results in database correctly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          glucoseValue: fc.integer({ min: 40, max: 300 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low') as fc.Arbitrary<'normal' | 'slightly_high' | 'high' | 'low'>
        }),
        async (data) => {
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

          const analysisResult = await glucoseAnalysisService.analyzeGlucoseResult(testResult);

          // Property: Analysis result should be retrievable from database
          const retrievedResult = await glucoseAnalysisService.getAnalysisResult(analysisResult.id);
          
          expect(retrievedResult).toBeDefined();
          expect(retrievedResult!.id).toBe(analysisResult.id);
          expect(retrievedResult!.glucoseTestId).toBe(testResult.id);
          expect(retrievedResult!.petId).toBe(data.petId);
          expect(retrievedResult!.userId).toBe(data.userId);
          expect(retrievedResult!.glucoseValue).toBe(data.glucoseValue);
          
          // Property: Interpretation should be preserved
          expect(retrievedResult!.interpretation.status).toBe(data.status);
          expect(retrievedResult!.interpretation.message).toBe(analysisResult.interpretation.message);
          expect(retrievedResult!.interpretation.confidence).toBe(analysisResult.interpretation.confidence);
        }
      ),
      { numRuns: 100 }
    );
  });
});
