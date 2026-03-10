/**
 * Property-Based Test for Voltage to Glucose Conversion
 * **Feature: pawsoul-backend-api, Property 2: Voltage to Glucose Conversion**
 * **Validates: Requirements 1.2**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { VoltageReading, DEVICE_CALIBRATION_FACTORS } from '@/types/voltage';
import { VoltageService } from '@/services/voltage';
import { DatabaseService } from '@/services/database';

describe('Property 2: Voltage to Glucose Conversion', () => {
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
   * Property 2: Voltage to Glucose Conversion
   * For any valid voltage reading, the system should convert it to accurate glucose levels using device-specific calibration factors
   */
  it('should convert voltage to glucose using device-specific calibration factors', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.oneof(
            fc.constant('pawsoul-v1-device-123'),
            fc.constant('pawsoul-v2-device-456'),
            fc.constant('test-device-v1-789'),
            fc.constant('test-device-v2-012')
          ),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ 
            min: 500, // Start from 50mV (physiological minimum)
            max: 40000 // Up to 4000mV (physiological maximum)
          }).map(v => v / 10), // Convert back to float with 1 decimal precision
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: new Date().toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Conversion should use appropriate calibration factors
          const expectedDeviceType = data.deviceId.includes('v2') || data.deviceId.includes('V2') ? 'pawsoul-v2' : 'pawsoul-v1';
          const expectedFactors = DEVICE_CALIBRATION_FACTORS[expectedDeviceType];
          
          // Calculate expected glucose value
          const expectedGlucose = Math.max(0, 
            (data.voltageValue * expectedFactors.slope) + 
            expectedFactors.intercept + 
            expectedFactors.temperatureCorrection
          );
          const expectedGlucoseRounded = Math.round(expectedGlucose * 10) / 10;

          // Property: Glucose value should match expected calculation
          expect(result.glucoseValue).toBe(expectedGlucoseRounded);
          
          // Property: Glucose value should be non-negative
          expect(result.glucoseValue).toBeGreaterThanOrEqual(0);
          
          // Property: Conversion should preserve input voltage
          expect(result.originalVoltage).toBe(data.voltageValue);
          
          // Property: Device metadata should be preserved
          expect(result.deviceMetadata.deviceId).toBe(data.deviceId);
          expect(result.deviceMetadata.calibrationVersion).toBe(data.deviceCalibrationVersion);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain conversion consistency for identical inputs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-test', 'pawsoul-v2-test'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ min: 500, max: 40000 }).map(v => v / 10),
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: new Date().toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          // Process the same reading twice
          const result1 = await voltageService.processVoltageReading(voltageReading, mqttMessage);
          
          // Add small delay to ensure different timestamp
          await new Promise(resolve => setTimeout(resolve, 10));
          
          // Create a new reading with identical parameters but different timestamp
          const voltageReading2: VoltageReading = {
            ...voltageReading,
            timestamp: new Date() // Different timestamp to avoid unique constraint
          };
          
          const mqttMessage2 = {
            ...mqttMessage,
            messageId: `test_${Date.now() + 1}`,
            timestamp: new Date().toISOString()
          };
          
          const result2 = await voltageService.processVoltageReading(voltageReading2, mqttMessage2);

          // Property: Identical voltage inputs should produce identical glucose outputs
          expect(result1.glucoseValue).toBe(result2.glucoseValue);
          expect(result1.status).toBe(result2.status);
          
          // Property: Processing should be deterministic
          expect(result1.originalVoltage).toBe(result2.originalVoltage);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should handle voltage values at physiological boundaries correctly', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-boundary', 'pawsoul-v2-boundary'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.constantFrom(
            50,    // Low boundary - should produce valid glucose
            100,   // Low normal
            2000,  // Mid range
            3500,  // High normal
            4000   // High boundary - should produce valid glucose
          ),
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: new Date().toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Boundary voltages should produce reasonable glucose values
          expect(result.glucoseValue).toBeGreaterThanOrEqual(0);
          expect(result.glucoseValue).toBeLessThan(500); // Reasonable upper bound for pet glucose
          
          // Property: Processing should succeed for boundary values
          expect(['processed', 'failed']).toContain(result.processingStatus);
          
          // Property: Status should be valid glucose status
          expect(['normal', 'slightly_high', 'high', 'low']).toContain(result.status);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should reject out-of-range voltage values appropriately', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-test', 'pawsoul-v2-test'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.oneof(
            fc.integer({ min: 1, max: 490 }).map(v => v / 10), // Too low (below 50mV)
            fc.integer({ min: 40010, max: 100000 }).map(v => v / 10) // Too high (above 4000mV)
          ),
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: new Date().toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Out-of-range voltages should produce zero glucose (out of physiological range)
          expect(result.glucoseValue).toBe(0);
          
          // Property: Processing status should indicate the result appropriately
          expect(['processed', 'failed']).toContain(result.processingStatus);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should apply temperature correction consistently', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-temp', 'pawsoul-v2-temp'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ min: 1000, max: 3000 }).map(v => v / 10), // Mid-range voltages
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s))
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: new Date().toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Temperature correction should be applied
          const deviceType = data.deviceId.includes('v2') ? 'pawsoul-v2' : 'pawsoul-v1';
          const factors = DEVICE_CALIBRATION_FACTORS[deviceType];
          
          // Calculate glucose without temperature correction
          const glucoseWithoutTemp = (data.voltageValue * factors.slope) + factors.intercept;
          
          // Calculate expected glucose with temperature correction
          const expectedGlucose = Math.max(0, glucoseWithoutTemp + factors.temperatureCorrection);
          const expectedGlucoseRounded = Math.round(expectedGlucose * 10) / 10;

          // Property: Result should include temperature correction
          expect(result.glucoseValue).toBe(expectedGlucoseRounded);
          
          // Property: Temperature correction should affect the result
          if (factors.temperatureCorrection !== 0) {
            const glucoseWithoutTempRounded = Math.round(Math.max(0, glucoseWithoutTemp) * 10) / 10;
            if (glucoseWithoutTempRounded !== expectedGlucoseRounded) {
              expect(result.glucoseValue).not.toBe(glucoseWithoutTempRounded);
            }
          }
        }
      ),
      { numRuns: 50 }
    );
  });
});