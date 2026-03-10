/**
 * Property-Based Test for Batch Historical Sync Processing
 * **Feature: pawsoul-backend-api, Property 23: Batch Historical Sync Processing**
 * **Validates: Requirements 11.1, 11.2**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { VoltageService } from '@/services/voltage';
import { DatabaseService } from '@/services/database';
import { VOLTAGE_VALIDATION_RANGES } from '@/types/voltage';

describe('Property 23: Batch Historical Sync Processing', () => {
  let db: DatabaseService;
  let voltageService: VoltageService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    voltageService = new VoltageService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 23: Batch Historical Sync Processing
   * For any batch upload of historical voltage readings, the system should process each reading 
   * with its original timestamp and maintain chronological order
   */
  it('should process batch of historical readings with original timestamps in chronological order', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
                max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
              sequenceNumber: fc.integer({ min: 1, max: 1000 })
            }),
            { minLength: 1, maxLength: 30 }
          )
        ),
        async ([userId, deviceId, petId, readings]) => {
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            syncTimestamp
          );

          // Property: Result should have a sync ID
          expect(result.syncId).toBeDefined();
          expect(typeof result.syncId).toBe('string');

          // Property: Total received should match input count
          expect(result.totalReceived).toBe(readings.length);

          // Property: All counts should sum to total received
          const totalCounted = result.successfullyProcessed + 
                              result.duplicatesSkipped + 
                              result.validationFailures + 
                              result.processingErrors;
          expect(totalCounted).toBe(result.totalReceived);

          // Property: Results array should have same length as input
          expect(result.results).toHaveLength(readings.length);

          // Property: Results should be in chronological order by timestamp
          for (let i = 1; i < result.results.length; i++) {
            expect(result.results[i].timestamp.getTime()).toBeGreaterThanOrEqual(
              result.results[i - 1].timestamp.getTime()
            );
          }

          // Property: Sync timestamp should be preserved
          expect(result.syncTimestamp.getTime()).toBe(syncTimestamp.getTime());
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should handle batch with maximum size (30 readings)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
                max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
              sequenceNumber: fc.integer({ min: 1, max: 1000 })
            }),
            { minLength: 30, maxLength: 30 }
          )
        ),
        async ([userId, deviceId, petId, readings]) => {
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            syncTimestamp
          );

          // Property: Should handle maximum batch size
          expect(result.totalReceived).toBe(30);
          expect(result.results).toHaveLength(30);

          // Property: All readings should be processed (no batch size errors)
          const totalCounted = result.successfullyProcessed + 
                              result.duplicatesSkipped + 
                              result.validationFailures + 
                              result.processingErrors;
          expect(totalCounted).toBe(30);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle batch with single reading', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.record({
            voltageValue: fc.integer({ 
              min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
              max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
            }).map(v => v / 10),
            timestamp: fc.date({ 
              min: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
              max: new Date()
            }),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
            sequenceNumber: fc.integer({ min: 1, max: 1000 })
          })
        ),
        async ([userId, deviceId, petId, reading]) => {
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            [reading],
            syncTimestamp
          );

          // Property: Should handle single reading batch
          expect(result.totalReceived).toBe(1);
          expect(result.results).toHaveLength(1);

          // Property: Single reading should be processed
          expect(result.results[0].timestamp.getTime()).toBe(reading.timestamp.getTime());
          expect(result.results[0].voltageValue).toBe(reading.voltageValue);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should preserve original timestamps', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
                max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 5, maxLength: 15 }
          )
        ),
        async ([userId, deviceId, petId, readings]) => {
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            syncTimestamp
          );

          // Create a set of original timestamps for verification
          const originalTimestamps = new Set(readings.map(r => r.timestamp.getTime()));

          // Property: All result timestamps should be from the original set
          result.results.forEach((res) => {
            expect(originalTimestamps.has(res.timestamp.getTime())).toBe(true);
          });

          // Property: All original timestamps should appear in results
          const resultTimestamps = new Set(result.results.map(r => r.timestamp.getTime()));
          originalTimestamps.forEach(ts => {
            expect(resultTimestamps.has(ts)).toBe(true);
          });
        }
      ),
      { numRuns: 50 }
    );
  });
});

/**
 * Property-Based Test for Duplicate Detection
 * **Feature: pawsoul-backend-api, Property 24: Duplicate Detection**
 * **Validates: Requirements 11.3**
 */
describe('Property 24: Duplicate Detection', () => {
  let db: DatabaseService;
  let voltageService: VoltageService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    voltageService = new VoltageService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 24: Duplicate Detection
   * For any historical reading that matches an existing reading by device ID, timestamp, 
   * and voltage value, the system should identify it as a duplicate and skip reprocessing
   */
  it('should detect and skip duplicate readings based on device ID, timestamp, and voltage value', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL): 200mV -> 30 mg/dL with slope=0.05, intercept=20
                max: 15000  // 1500mV -> 95 mg/dL (well within valid range)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
              sequenceNumber: fc.integer({ min: 1, max: 1000 })
            }),
            { minLength: 3, maxLength: 10 }
          ).map(readings => {
            // Ensure each reading is unique by adding milliseconds to timestamp
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          })
        ),
        async ([userId, deviceId, petId, readings]) => {
          // Reset database state for each property test iteration
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          // First batch: Process initial readings
          const firstResult = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            syncTimestamp
          );

          // Property: First batch should have no duplicates (all readings are unique)
          expect(firstResult.duplicatesSkipped).toBe(0);
          expect(firstResult.successfullyProcessed).toBe(readings.length);

          // Second batch: Send the same readings again
          const secondResult = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            new Date()
          );

          // Property: All readings in second batch should be detected as duplicates
          expect(secondResult.duplicatesSkipped).toBe(readings.length);
          expect(secondResult.successfullyProcessed).toBe(0);

          // Property: All results in second batch should have 'duplicate' status
          secondResult.results.forEach((result) => {
            expect(result.status).toBe('duplicate');
            expect(result.errorMessage).toContain('already exists');
          });

          // Property: Total counts should match
          expect(secondResult.totalReceived).toBe(readings.length);
          expect(
            secondResult.successfullyProcessed + 
            secondResult.duplicatesSkipped + 
            secondResult.validationFailures + 
            secondResult.processingErrors
          ).toBe(secondResult.totalReceived);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should detect duplicates within the same batch', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.record({
            voltageValue: fc.integer({ 
              min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL): 200mV -> 30 mg/dL with slope=0.05, intercept=20
              max: 15000  // 1500mV -> 95 mg/dL (well within valid range)
            }).map(v => v / 10),
            timestamp: fc.date({ 
              min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
              max: new Date()
            }),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
            sequenceNumber: fc.integer({ min: 1, max: 100 })
          }),
          fc.integer({ min: 2, max: 5 })
        ),
        async ([userId, deviceId, petId, reading, duplicateCount]) => {
          // Reset database state for each property test iteration
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          // Create a batch with the same reading repeated multiple times (exact duplicates)
          const duplicateReadings = Array(duplicateCount).fill(null).map(() => ({...reading}));

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            duplicateReadings,
            syncTimestamp
          );

          // Property: First occurrence should be processed, rest should be duplicates
          expect(result.successfullyProcessed).toBe(1);
          expect(result.duplicatesSkipped).toBe(duplicateCount - 1);

          // Property: Total should match input count
          expect(result.totalReceived).toBe(duplicateCount);

          // Property: Exactly one result should have 'processed' status
          const processedResults = result.results.filter(r => r.status === 'processed');
          expect(processedResults).toHaveLength(1);

          // Property: Remaining results should have 'duplicate' status
          const duplicateResults = result.results.filter(r => r.status === 'duplicate');
          expect(duplicateResults).toHaveLength(duplicateCount - 1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should only detect duplicates with exact match on device ID, timestamp, and voltage', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.record({
            voltageValue: fc.integer({ 
              min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL): 200mV -> 30 mg/dL
              max: 15000  // Leave room for +10 variation, 1500mV -> 95 mg/dL
            }).map(v => v / 10),
            timestamp: fc.date({ 
              min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
              max: new Date(Date.now() - 2 * 60 * 1000) // At least 2 minutes in past to allow +1 minute variation
            }),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
            sequenceNumber: fc.integer({ min: 1, max: 100 })
          })
        ),
        async ([userId, deviceId, petId, reading]) => {
          // Reset database state for each property test iteration
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          // First: Process original reading
          const firstResult = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            [reading],
            syncTimestamp
          );

          // Ensure first reading was processed successfully
          expect(firstResult.successfullyProcessed).toBe(1);

          // Create variations that should NOT be detected as duplicates
          const variations = [
            // Different voltage value (same device, same timestamp)
            {
              ...reading,
              voltageValue: reading.voltageValue + 10.0
            },
            // Different timestamp (same device, same voltage)
            {
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + 60000) // +1 minute
            }
          ];

          for (const variation of variations) {
            const result = await voltageService.processBatchVoltageReadings(
              userId,
              deviceId,
              petId,
              [variation],
              new Date()
            );

            // Property: Variations should NOT be detected as duplicates
            expect(result.duplicatesSkipped).toBe(0);
            expect(result.successfullyProcessed).toBe(1);
          }

          // Now send exact duplicate
          const duplicateResult = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            [reading],
            new Date()
          );

          // Property: Exact match SHOULD be detected as duplicate
          expect(duplicateResult.duplicatesSkipped).toBe(1);
          expect(duplicateResult.successfullyProcessed).toBe(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle mixed batch with some duplicates and some new readings', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL): 200mV -> 30 mg/dL
                max: 15000  // 1500mV -> 95 mg/dL (well within valid range)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 5, maxLength: 10 }
          ).map(readings => {
            // Ensure each reading is unique by adding milliseconds to timestamp
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          })
        ),
        async ([userId, deviceId, petId, readings]) => {
          // Reset database state for each property test iteration
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          // Split readings into two groups
          const midpoint = Math.floor(readings.length / 2);
          const firstBatch = readings.slice(0, midpoint);
          const secondBatch = readings.slice(midpoint);

          // Process first batch
          const firstResult = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            firstBatch,
            syncTimestamp
          );

          // Ensure first batch was processed successfully
          expect(firstResult.successfullyProcessed).toBe(firstBatch.length);

          // Create mixed batch: some from first batch (duplicates) + all from second batch (new)
          const mixedBatch = [...firstBatch, ...secondBatch];

          const mixedResult = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            mixedBatch,
            new Date()
          );

          // Property: Duplicates should equal first batch size
          expect(mixedResult.duplicatesSkipped).toBe(firstBatch.length);

          // Property: New readings should be processed
          expect(mixedResult.successfullyProcessed).toBe(secondBatch.length);

          // Property: Total should match mixed batch size
          expect(mixedResult.totalReceived).toBe(mixedBatch.length);

          // Property: All counts should sum correctly
          expect(
            mixedResult.successfullyProcessed + 
            mixedResult.duplicatesSkipped + 
            mixedResult.validationFailures + 
            mixedResult.processingErrors
          ).toBe(mixedResult.totalReceived);
        }
      ),
      { numRuns: 50 }
    );
  });
});

/**
 * Property-Based Test for Independent Validation
 * **Feature: pawsoul-backend-api, Property 25: Independent Validation**
 * **Validates: Requirements 11.4**
 */
describe('Property 25: Independent Validation', () => {
  let db: DatabaseService;
  let voltageService: VoltageService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    voltageService = new VoltageService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 25: Independent Validation
   * For any batch of historical readings, each reading should be validated independently 
   * with individual success or failure status reported
   */
  it('should validate each reading independently without blocking other readings', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
              sequenceNumber: fc.integer({ min: 1, max: 1000 })
            }),
            { minLength: 5, maxLength: 15 }
          ).map(readings => {
            // Ensure each reading is unique by adding milliseconds to timestamp
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          }),
          fc.integer({ min: 1, max: 3 }) // Number of invalid readings to inject
        ),
        async ([userId, deviceId, petId, validReadings, numInvalid]) => {
          // Reset database state for each property test iteration
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          // Create a mixed batch with some invalid readings
          const mixedReadings = [...validReadings];
          
          // Inject invalid readings at random positions
          for (let i = 0; i < numInvalid && i < validReadings.length; i++) {
            const invalidIndex = Math.floor(Math.random() * mixedReadings.length);
            mixedReadings[invalidIndex] = {
              ...mixedReadings[invalidIndex],
              voltageValue: VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE + 100 // Out of range
            };
          }

          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            mixedReadings,
            syncTimestamp
          );

          // Property: Total received should match input count
          expect(result.totalReceived).toBe(mixedReadings.length);

          // Property: Results array should have same length as input (all readings processed independently)
          expect(result.results).toHaveLength(mixedReadings.length);

          // Property: Each result should have an individual status
          result.results.forEach((res) => {
            expect(['processed', 'duplicate', 'validation_failed', 'processing_error']).toContain(res.status);
          });

          // Property: All counts should sum to total received (no readings lost)
          const totalCounted = result.successfullyProcessed + 
                              result.duplicatesSkipped + 
                              result.validationFailures + 
                              result.processingErrors;
          expect(totalCounted).toBe(result.totalReceived);

          // Property: Invalid readings should be marked as validation_failed, not block processing
          const validationFailedCount = result.results.filter(r => r.status === 'validation_failed').length;
          expect(validationFailedCount).toBeGreaterThan(0); // At least some should fail validation

          // Property: Valid readings should still be processed despite invalid ones in batch
          const processedCount = result.results.filter(r => r.status === 'processed').length;
          expect(processedCount).toBeGreaterThan(0); // At least some should be processed

          // Property: Each failed reading should have an error message
          result.results.forEach((res) => {
            if (res.status === 'validation_failed' || res.status === 'processing_error') {
              expect(res.errorMessage).toBeDefined();
              expect(typeof res.errorMessage).toBe('string');
              expect(res.errorMessage!.length).toBeGreaterThan(0);
            }
          });

          // Property: Successfully processed readings should have glucose values
          result.results.forEach((res) => {
            if (res.status === 'processed') {
              expect(res.glucoseValue).toBeDefined();
              expect(typeof res.glucoseValue).toBe('number');
              expect(res.conversionId).toBeDefined();
            }
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should process valid readings even when batch contains all invalid readings at start', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 3, maxLength: 8 }
          ).map(readings => {
            // Ensure each reading is unique
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          }),
          fc.integer({ min: 1, max: 3 }) // Number of invalid readings at start
        ),
        async ([userId, deviceId, petId, validReadings, numInvalidAtStart]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          // Create batch with invalid readings at the start (with earlier timestamps)
          const invalidReadings = Array(numInvalidAtStart).fill(null).map((_, i) => ({
            voltageValue: VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE - 50, // Below minimum
            timestamp: new Date(validReadings[0].timestamp.getTime() - (numInvalidAtStart - i) * 1000),
            deviceCalibrationVersion: '1.0.0',
            sequenceNumber: i + 1
          }));

          const mixedReadings = [...invalidReadings, ...validReadings];
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            mixedReadings,
            syncTimestamp
          );

          // Property: All readings should be processed (none skipped due to earlier failures)
          expect(result.totalReceived).toBe(mixedReadings.length);
          expect(result.results).toHaveLength(mixedReadings.length);

          // Property: Invalid readings at start should not prevent valid readings from being processed
          expect(result.validationFailures).toBeGreaterThanOrEqual(numInvalidAtStart);
          expect(result.successfullyProcessed).toBeGreaterThan(0);

          // Property: Valid readings should have successful status despite invalid ones before them
          const processedResults = result.results.filter(r => r.status === 'processed');
          expect(processedResults.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should process valid readings even when batch contains all invalid readings at end', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date(Date.now() - 60000) // At least 1 minute in past
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 3, maxLength: 8 }
          ).map(readings => {
            // Ensure each reading is unique
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          }),
          fc.integer({ min: 1, max: 3 }) // Number of invalid readings at end
        ),
        async ([userId, deviceId, petId, validReadings, numInvalidAtEnd]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          // Create batch with invalid readings at the end (with later timestamps)
          const lastValidTimestamp = validReadings[validReadings.length - 1].timestamp;
          const invalidReadings = Array(numInvalidAtEnd).fill(null).map((_, i) => ({
            voltageValue: VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE + 100, // Above maximum
            timestamp: new Date(lastValidTimestamp.getTime() + (i + 1) * 1000),
            deviceCalibrationVersion: '1.0.0',
            sequenceNumber: validReadings.length + i + 1
          }));

          const mixedReadings = [...validReadings, ...invalidReadings];
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            mixedReadings,
            syncTimestamp
          );

          // Property: All readings should be processed independently
          expect(result.totalReceived).toBe(mixedReadings.length);
          expect(result.results).toHaveLength(mixedReadings.length);

          // Property: Valid readings should be processed successfully
          expect(result.successfullyProcessed).toBeGreaterThan(0);
          expect(result.validationFailures).toBeGreaterThanOrEqual(numInvalidAtEnd);

          // Property: Each reading should have individual status regardless of position
          const processedResults = result.results.filter(r => r.status === 'processed');
          expect(processedResults.length).toBeGreaterThan(0);

          const failedResults = result.results.filter(r => r.status === 'validation_failed');
          expect(failedResults.length).toBeGreaterThanOrEqual(numInvalidAtEnd);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle batch where every reading fails validation independently', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 100, 
                max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 1000
              }).map(v => v / 10), // All out of range
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 3, maxLength: 10 }
          ).map(readings => {
            // Ensure each reading is unique
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000)
            }));
          })
        ),
        async ([userId, deviceId, petId, invalidReadings]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            invalidReadings,
            syncTimestamp
          );

          // Property: All readings should be processed (not aborted early)
          expect(result.totalReceived).toBe(invalidReadings.length);
          expect(result.results).toHaveLength(invalidReadings.length);

          // Property: All should fail validation
          expect(result.validationFailures).toBe(invalidReadings.length);
          expect(result.successfullyProcessed).toBe(0);

          // Property: Each failed reading should have individual error message
          result.results.forEach((res) => {
            expect(res.status).toBe('validation_failed');
            expect(res.errorMessage).toBeDefined();
            expect(res.errorMessage).toContain('physiological range');
          });

          // Property: Sync should still complete with summary
          expect(result.syncId).toBeDefined();
          expect(result.syncTimestamp.getTime()).toBe(syncTimestamp.getTime());
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should report individual status for each reading in mixed success/failure batch', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.oneof(
                // Valid voltage that produces valid glucose
                fc.integer({ 
                  min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                  max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
                }).map(v => v / 10),
                // Invalid voltage (too high)
                fc.integer({ 
                  min: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 100, 
                  max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 500
                }).map(v => v / 10),
                // Invalid voltage (too low)
                fc.integer({ 
                  min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10) - 500, 
                  max: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10) - 100
                }).map(v => v / 10)
              ),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 5, maxLength: 15 }
          ).map(readings => {
            // Ensure each reading is unique by timestamp
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000)
            }));
          })
        ),
        async ([userId, deviceId, petId, mixedReadings]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            mixedReadings,
            syncTimestamp
          );

          // Property: Every reading should have a result
          expect(result.results).toHaveLength(mixedReadings.length);

          // Property: Results are sorted by timestamp, so create a sorted version for comparison
          const sortedMixedReadings = [...mixedReadings].sort((a, b) => 
            a.timestamp.getTime() - b.timestamp.getTime()
          );

          // Property: Each result should correspond to a sorted input reading
          result.results.forEach((res, index) => {
            expect(res.voltageValue).toBe(sortedMixedReadings[index].voltageValue);
            expect(res.timestamp.getTime()).toBe(sortedMixedReadings[index].timestamp.getTime());
          });

          // Property: Each reading should have a valid status
          result.results.forEach((res) => {
            expect(['processed', 'duplicate', 'validation_failed', 'processing_error']).toContain(res.status);
          });

          // Property: All counts should sum correctly
          expect(
            result.successfullyProcessed + 
            result.duplicatesSkipped + 
            result.validationFailures + 
            result.processingErrors
          ).toBe(result.totalReceived);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/**
 * Property-Based Test for Sync Summary Completeness
 * **Feature: pawsoul-backend-api, Property 26: Sync Summary Completeness**
 * **Validates: Requirements 11.5**
 */
describe('Property 26: Sync Summary Completeness', () => {
  let db: DatabaseService;
  let voltageService: VoltageService;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    voltageService = new VoltageService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 26: Sync Summary Completeness
   * For any completed historical sync operation, the system should return a comprehensive 
   * summary including total received, processed, duplicates skipped, and errors
   */
  it('should return comprehensive sync summary with all required fields for any batch', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.oneof(
                // Valid voltage that produces valid glucose
                fc.integer({ 
                  min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                  max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
                }).map(v => v / 10),
                // Invalid voltage (too high) - to test validation failures
                fc.integer({ 
                  min: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 100, 
                  max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 500
                }).map(v => v / 10)
              ),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
              sequenceNumber: fc.integer({ min: 1, max: 1000 })
            }),
            { minLength: 1, maxLength: 30 }
          ).map(readings => {
            // Ensure each reading is unique by adding milliseconds to timestamp
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000)
            }));
          })
        ),
        async ([userId, deviceId, petId, readings]) => {
          // Reset database state for each property test iteration
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            syncTimestamp
          );

          // Property: Sync summary must have a unique sync ID
          expect(result.syncId).toBeDefined();
          expect(typeof result.syncId).toBe('string');
          expect(result.syncId.length).toBeGreaterThan(0);

          // Property: Sync summary must include total received count
          expect(result.totalReceived).toBeDefined();
          expect(typeof result.totalReceived).toBe('number');
          expect(result.totalReceived).toBe(readings.length);

          // Property: Sync summary must include successfully processed count
          expect(result.successfullyProcessed).toBeDefined();
          expect(typeof result.successfullyProcessed).toBe('number');
          expect(result.successfullyProcessed).toBeGreaterThanOrEqual(0);

          // Property: Sync summary must include duplicates skipped count
          expect(result.duplicatesSkipped).toBeDefined();
          expect(typeof result.duplicatesSkipped).toBe('number');
          expect(result.duplicatesSkipped).toBeGreaterThanOrEqual(0);

          // Property: Sync summary must include validation failures count
          expect(result.validationFailures).toBeDefined();
          expect(typeof result.validationFailures).toBe('number');
          expect(result.validationFailures).toBeGreaterThanOrEqual(0);

          // Property: Sync summary must include processing errors count
          expect(result.processingErrors).toBeDefined();
          expect(typeof result.processingErrors).toBe('number');
          expect(result.processingErrors).toBeGreaterThanOrEqual(0);

          // Property: Sync summary must include detailed results array
          expect(result.results).toBeDefined();
          expect(Array.isArray(result.results)).toBe(true);
          expect(result.results).toHaveLength(readings.length);

          // Property: Sync summary must include sync timestamp
          expect(result.syncTimestamp).toBeDefined();
          expect(result.syncTimestamp instanceof Date).toBe(true);
          expect(result.syncTimestamp.getTime()).toBe(syncTimestamp.getTime());

          // Property: All counts must sum to total received (accounting completeness)
          const totalCounted = result.successfullyProcessed + 
                              result.duplicatesSkipped + 
                              result.validationFailures + 
                              result.processingErrors;
          expect(totalCounted).toBe(result.totalReceived);

          // Property: Each result in detailed results must have required fields
          result.results.forEach((res, index) => {
            // Must have timestamp
            expect(res.timestamp).toBeDefined();
            expect(res.timestamp instanceof Date).toBe(true);

            // Must have voltage value
            expect(res.voltageValue).toBeDefined();
            expect(typeof res.voltageValue).toBe('number');

            // Must have status
            expect(res.status).toBeDefined();
            expect(['processed', 'duplicate', 'validation_failed', 'processing_error']).toContain(res.status);

            // If processed successfully, must have glucose value and conversion ID
            if (res.status === 'processed') {
              expect(res.glucoseValue).toBeDefined();
              expect(typeof res.glucoseValue).toBe('number');
              expect(res.conversionId).toBeDefined();
              expect(typeof res.conversionId).toBe('string');
            }

            // If failed or duplicate, must have error message
            if (res.status === 'validation_failed' || res.status === 'processing_error' || res.status === 'duplicate') {
              expect(res.errorMessage).toBeDefined();
              expect(typeof res.errorMessage).toBe('string');
              expect(res.errorMessage!.length).toBeGreaterThan(0);
            }

            // If sequence number was provided, it should be preserved
            if (readings[index].sequenceNumber !== undefined) {
              expect(res.sequenceNumber).toBeDefined();
            }
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide complete summary even when all readings are duplicates', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 3, maxLength: 10 }
          ).map(readings => {
            // Ensure each reading is unique
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          })
        ),
        async ([userId, deviceId, petId, readings]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          // First batch: Process initial readings
          await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            new Date()
          );

          // Second batch: Send same readings (all duplicates)
          const syncTimestamp = new Date();
          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            readings,
            syncTimestamp
          );

          // Property: Summary must be complete even when all are duplicates
          expect(result.syncId).toBeDefined();
          expect(result.totalReceived).toBe(readings.length);
          expect(result.successfullyProcessed).toBe(0);
          expect(result.duplicatesSkipped).toBe(readings.length);
          expect(result.validationFailures).toBe(0);
          expect(result.processingErrors).toBe(0);
          expect(result.results).toHaveLength(readings.length);
          expect(result.syncTimestamp.getTime()).toBe(syncTimestamp.getTime());

          // Property: All results should indicate duplicate status with error messages
          result.results.forEach((res) => {
            expect(res.status).toBe('duplicate');
            expect(res.errorMessage).toBeDefined();
            expect(res.errorMessage).toContain('already exists');
          });
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should provide complete summary even when all readings fail validation', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 100, 
                max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 1000
              }).map(v => v / 10), // All out of range
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 3, maxLength: 10 }
          ).map(readings => {
            // Ensure each reading is unique
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000)
            }));
          })
        ),
        async ([userId, deviceId, petId, invalidReadings]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            invalidReadings,
            syncTimestamp
          );

          // Property: Summary must be complete even when all fail validation
          expect(result.syncId).toBeDefined();
          expect(result.totalReceived).toBe(invalidReadings.length);
          expect(result.successfullyProcessed).toBe(0);
          expect(result.duplicatesSkipped).toBe(0);
          expect(result.validationFailures).toBe(invalidReadings.length);
          expect(result.processingErrors).toBe(0);
          expect(result.results).toHaveLength(invalidReadings.length);
          expect(result.syncTimestamp.getTime()).toBe(syncTimestamp.getTime());

          // Property: All results should indicate validation failure with error messages
          result.results.forEach((res) => {
            expect(res.status).toBe('validation_failed');
            expect(res.errorMessage).toBeDefined();
            expect(res.errorMessage!.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should provide complete summary with accurate counts for mixed success/failure batch', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 8000, // Minimum voltage that produces valid glucose >= 60 mg/dL (800mV -> 60 mg/dL)
                max: 15000  // Safe maximum that produces valid glucose (1500mV -> 95 mg/dL)
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 6, maxLength: 15 }
          ).map(readings => {
            // Ensure each reading is unique
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          })
        ),
        async ([userId, deviceId, petId, readings]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          // Split readings into groups for mixed scenario
          const third = Math.floor(readings.length / 3);
          const firstBatch = readings.slice(0, third); // Will be processed first
          const duplicates = readings.slice(0, third); // Same as first batch (duplicates)
          const newReadings = readings.slice(third, third * 2); // New valid readings
          const invalidReadings = readings.slice(third * 2).map(r => ({
            ...r,
            voltageValue: VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE + 100 // Make invalid
          }));

          // Process first batch
          await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            firstBatch,
            new Date()
          );

          // Create mixed batch: duplicates + new + invalid
          const mixedBatch = [...duplicates, ...newReadings, ...invalidReadings];
          const syncTimestamp = new Date();

          const result = await voltageService.processBatchVoltageReadings(
            userId,
            deviceId,
            petId,
            mixedBatch,
            syncTimestamp
          );

          // Property: Summary must accurately reflect all categories
          expect(result.syncId).toBeDefined();
          expect(result.totalReceived).toBe(mixedBatch.length);
          expect(result.duplicatesSkipped).toBe(duplicates.length);
          expect(result.successfullyProcessed).toBe(newReadings.length);
          expect(result.validationFailures).toBe(invalidReadings.length);
          expect(result.results).toHaveLength(mixedBatch.length);
          expect(result.syncTimestamp.getTime()).toBe(syncTimestamp.getTime());

          // Property: Counts must sum to total
          expect(
            result.successfullyProcessed + 
            result.duplicatesSkipped + 
            result.validationFailures + 
            result.processingErrors
          ).toBe(result.totalReceived);

          // Property: Results should match expected statuses
          const processedCount = result.results.filter(r => r.status === 'processed').length;
          const duplicateCount = result.results.filter(r => r.status === 'duplicate').length;
          const validationFailedCount = result.results.filter(r => r.status === 'validation_failed').length;

          expect(processedCount).toBe(result.successfullyProcessed);
          expect(duplicateCount).toBe(result.duplicatesSkipped);
          expect(validationFailedCount).toBe(result.validationFailures);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should provide complete summary with sync ID that is unique across multiple syncs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.tuple(
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          fc.array(
            fc.record({
              voltageValue: fc.integer({ 
                min: 1600,
                max: 3500
              }).map(v => v / 10),
              timestamp: fc.date({ 
                min: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                max: new Date()
              }),
              deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
              sequenceNumber: fc.integer({ min: 1, max: 100 })
            }),
            { minLength: 2, maxLength: 5 }
          ).map(readings => {
            return readings.map((reading, index) => ({
              ...reading,
              timestamp: new Date(reading.timestamp.getTime() + index * 1000),
              voltageValue: reading.voltageValue + (index * 0.1)
            }));
          }),
          fc.integer({ min: 2, max: 5 }) // Number of sync operations
        ),
        async ([userId, deviceId, petId, readings, numSyncs]) => {
          // Reset database state
          await db.close();
          db = new DatabaseService(':memory:');
          await db.initialize();
          voltageService = new VoltageService(db);

          const syncIds = new Set<string>();

          // Perform multiple sync operations
          for (let i = 0; i < numSyncs; i++) {
            // Create unique readings for each sync
            const uniqueReadings = readings.map((r, idx) => ({
              ...r,
              timestamp: new Date(r.timestamp.getTime() + i * 10000 + idx * 1000),
              voltageValue: r.voltageValue + i * 10
            }));

            const result = await voltageService.processBatchVoltageReadings(
              userId,
              deviceId,
              petId,
              uniqueReadings,
              new Date()
            );

            // Property: Each sync must have a unique sync ID
            expect(result.syncId).toBeDefined();
            expect(syncIds.has(result.syncId)).toBe(false);
            syncIds.add(result.syncId);

            // Property: Each sync must have complete summary
            expect(result.totalReceived).toBe(uniqueReadings.length);
            expect(result.results).toHaveLength(uniqueReadings.length);
          }

          // Property: All sync IDs must be unique
          expect(syncIds.size).toBe(numSyncs);
        }
      ),
      { numRuns: 50 }
    );
  });
});
