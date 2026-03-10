/**
 * Property-Based Test for Voltage Reading Reception
 * **Feature: pawsoul-backend-api, Property 1: Hardware Communication**
 * **Validates: Requirements 1.1**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { VoltageReading, MQTTVoltageMessage, VOLTAGE_VALIDATION_RANGES } from '@/types/voltage';
import { validateVoltageReading } from '@/utils/voltage-validation';
import { VoltageService } from '@/services/voltage';
import { DatabaseService } from '@/services/database';

describe('Property 1: Hardware Communication', () => {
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
   * Property 1: Hardware Communication
   * For any voltage reading from glucose testing hardware, the system should receive and validate the data via MQTT/Bluetooth communication
   */
  it('should validate and process any valid voltage reading from hardware communication', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate valid voltage readings
        fc.record({
          deviceId: fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ 
            min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
            max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
          }).map(v => v / 10), // Convert back to float with 1 decimal precision
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0', '2.0.0', '2.1.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          batteryLevel: fc.option(fc.integer({ min: 0, max: 100 }))
        }),
        async (data) => {
          // Create voltage reading
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          // Create MQTT message
          const mqttMessage: MQTTVoltageMessage = {
            messageId: `test_${Date.now()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: new Date().toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion,
            batteryLevel: data.batteryLevel || undefined
          };

          // Validate voltage reading
          const validation = validateVoltageReading(voltageReading);
          
          // Property: All valid voltage readings should pass validation
          expect(validation.isValid).toBe(true);
          expect(validation.errors).toHaveLength(0);

          // Process the voltage reading
          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Processing should always produce a result
          expect(result).toBeDefined();
          expect(result.id).toBeDefined();
          expect(result.petId).toBe(data.petId);
          expect(result.userId).toBe(data.userId);
          expect(result.originalVoltage).toBe(data.voltageValue);
          
          // Property: Glucose value should be non-negative
          expect(result.glucoseValue).toBeGreaterThanOrEqual(0);
          
          // Property: Processing status should be valid
          expect(['pending', 'processed', 'failed']).toContain(result.processingStatus);
          
          // Property: Status should be valid glucose status
          expect(['normal', 'slightly_high', 'high', 'low']).toContain(result.status);
          
          // Property: Device metadata should be preserved
          expect(result.deviceMetadata.deviceId).toBe(data.deviceId);
          expect(result.deviceMetadata.calibrationVersion).toBe(data.deviceCalibrationVersion);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should reject invalid voltage readings with appropriate error messages', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate invalid voltage readings
        fc.oneof(
          // Invalid voltage values - too low
          fc.record({
            deviceId: fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
            petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
            voltageValue: fc.integer({ min: -1000, max: 0 }).map(v => v / 10),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
          }),
          // Invalid voltage values - too high
          fc.record({
            deviceId: fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
            petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
            voltageValue: fc.integer({ min: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) + 1, max: 100000 }).map(v => v / 10),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
          }),
          // Invalid device ID
          fc.record({
            deviceId: fc.oneof(
              fc.string({ maxLength: 7 }), // Too short
              fc.string({ minLength: 33 }), // Too long
              fc.string().filter(s => /[^a-zA-Z0-9-]/.test(s)) // Invalid characters
            ),
            petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
            voltageValue: fc.integer({ 
              min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
              max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
            }).map(v => v / 10),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
          }),
          // Missing required fields
          fc.record({
            deviceId: fc.constant(''),
            petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
            voltageValue: fc.integer({ 
              min: Math.round(VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE * 10), 
              max: Math.round(VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE * 10) 
            }).map(v => v / 10),
            deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
          })
        ),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          // Validate voltage reading
          const validation = validateVoltageReading(voltageReading);
          
          // Property: Invalid voltage readings should fail validation
          expect(validation.isValid).toBe(false);
          expect(validation.errors.length).toBeGreaterThan(0);
          
          // Property: Error messages should be descriptive
          validation.errors.forEach(error => {
            expect(typeof error).toBe('string');
            expect(error.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should handle edge cases in voltage validation ranges', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.string({ minLength: 8, maxLength: 32 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.constantFrom(
            VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE, // Minimum boundary
            VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE, // Maximum boundary
            VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE + 0.1, // Just above minimum
            VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE - 0.1  // Just below maximum
          ),
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '1.1.0'),
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const validation = validateVoltageReading(voltageReading);
          
          // Property: Boundary values should be valid
          expect(validation.isValid).toBe(true);
          expect(validation.errors).toHaveLength(0);
        }
      ),
      { numRuns: 50 }
    );
  });
});