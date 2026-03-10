/**
 * Property-Based Test for Hardware Error Handling and Recovery
 * **Feature: pawsoul-backend-api, Property 12: Hardware Error Recovery**
 * **Validates: Requirements 1.4, 2.4**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { VoltageReading } from '@/types/voltage';
import { HardwareErrorCode, createHardwareError } from '@/types/hardware-errors';
import { VoltageService } from '@/services/voltage';
import { DatabaseService } from '@/services/database';

describe('Property 12: Hardware Error Recovery', () => {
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
   * Property 12: Hardware Error Recovery
   * For any hardware communication failure or invalid voltage reading, 
   * the system should provide specific error codes and recovery instructions
   */
  it('should provide specific error codes for out-of-range voltage readings', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-test', 'pawsoul-v2-test'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.oneof(
            fc.integer({ min: 1, max: 490 }).map(v => v / 10), // Too low (< 50mV)
            fc.integer({ min: 40010, max: 100000 }).map(v => v / 10) // Too high (> 4000mV)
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

          // Property: Out-of-range voltages should fail processing
          expect(result.processingStatus).toBe('failed');
          
          // Property: Error should be present
          expect(result.error).toBeDefined();
          
          // Property: Error should have a specific hardware error code
          if (result.error) {
            expect(result.error.code).toBeDefined();
            expect(result.error.code).toMatch(/^HW\d{4}$/); // Format: HWxxxx
            
            // Property: Error should provide recovery instructions
            expect(result.error.recoveryInstructions).toBeDefined();
            expect(result.error.recoveryInstructions.userMessage).toBeDefined();
            expect(result.error.recoveryInstructions.actionSteps).toBeDefined();
            expect(Array.isArray(result.error.recoveryInstructions.actionSteps)).toBe(true);
            expect(result.error.recoveryInstructions.actionSteps.length).toBeGreaterThan(0);
            
            // Property: Error should indicate if it's retryable
            expect(typeof result.error.recoveryInstructions.retryable).toBe('boolean');
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide recovery instructions for low battery conditions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-battery', 'pawsoul-v2-battery'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ min: 2000, max: 3000 }).map(v => v / 10), // Valid voltage range to ensure device validation runs
          batteryLevel: fc.integer({ min: 10, max: 19 }), // Low battery but not critical (10-19%)
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          timestampOffset: fc.integer({ min: 0, max: 10000000 }) // Unique timestamp offset
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(Date.now() + data.timestampOffset),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}_${Math.random()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: voltageReading.timestamp.toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion,
            batteryLevel: data.batteryLevel
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Device validation should be present for valid voltage readings
          expect(result.deviceValidation).toBeDefined();
          
          if (result.deviceValidation) {
            const batteryWarnings = result.deviceValidation.warnings.filter(
              (w: any) => w.code === HardwareErrorCode.DEVICE_LOW_BATTERY
            );
            
            // Property: Low battery (10-19%) should generate warning
            expect(batteryWarnings.length).toBeGreaterThan(0);
            
            // Property: Battery status should be tracked as low
            expect(result.deviceValidation.deviceHealth.batteryStatus).toBe('low');
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should assess conversion quality and provide warnings for low confidence', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-quality', 'pawsoul-v2-quality'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.oneof(
            fc.integer({ min: 500, max: 1000 }).map(v => v / 10), // Low voltage - lower confidence
            fc.integer({ min: 35000, max: 40000 }).map(v => v / 10) // High voltage - lower confidence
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

          // Property: Quality assessment should be present for processed readings
          if (result.processingStatus === 'processed') {
            expect(result.qualityAssessment).toBeDefined();
            
            if (result.qualityAssessment) {
              // Property: Confidence should be between 0 and 1
              expect(result.qualityAssessment.confidence).toBeGreaterThanOrEqual(0);
              expect(result.qualityAssessment.confidence).toBeLessThanOrEqual(1);
              
              // Property: Quality score should be between 0 and 100
              expect(result.qualityAssessment.qualityScore).toBeGreaterThanOrEqual(0);
              expect(result.qualityAssessment.qualityScore).toBeLessThanOrEqual(100);
              
              // Property: Quality factors should be present
              expect(result.qualityAssessment.factors).toBeDefined();
              expect(result.qualityAssessment.factors.voltageStability).toBeDefined();
              expect(result.qualityAssessment.factors.deviceHealth).toBeDefined();
              expect(result.qualityAssessment.factors.sampleQuality).toBeDefined();
              
              // Property: Quality factors should all be between 0 and 1
              expect(result.qualityAssessment.factors.voltageStability).toBeGreaterThanOrEqual(0);
              expect(result.qualityAssessment.factors.voltageStability).toBeLessThanOrEqual(1);
              expect(result.qualityAssessment.factors.deviceHealth).toBeGreaterThanOrEqual(0);
              expect(result.qualityAssessment.factors.deviceHealth).toBeLessThanOrEqual(1);
              expect(result.qualityAssessment.factors.sampleQuality).toBeGreaterThanOrEqual(0);
              expect(result.qualityAssessment.factors.sampleQuality).toBeLessThanOrEqual(1);
              
              // Property: Warnings should be provided for low confidence
              if (result.qualityAssessment.confidence < 0.7) {
                expect(result.qualityAssessment.warnings.length).toBeGreaterThan(0);
              }
              
              // Property: Recommendations should be provided when needed
              if (result.qualityAssessment.confidence < 0.8) {
                expect(result.qualityAssessment.recommendations).toBeDefined();
              }
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should validate device metadata and detect calibration issues', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-calib', 'pawsoul-v2-calib'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ min: 1000, max: 3000 }).map(v => v / 10),
          deviceCalibrationVersion: fc.oneof(
            fc.constant('unknown'), // Missing calibration
            fc.constant('1.0.0'),
            fc.constant('2.0.0')
          ),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          timestamp: fc.integer({ min: 0, max: 1000000 }) // Add unique timestamp offset
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(Date.now() + data.timestamp), // Unique timestamp
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}_${Math.random()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: voltageReading.timestamp.toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Device validation should be present
          expect(result.deviceValidation).toBeDefined();
          
          if (result.deviceValidation) {
            // Property: Calibration status should be tracked
            expect(result.deviceValidation.deviceHealth.calibrationStatus).toBeDefined();
            expect(['valid', 'expired', 'missing', 'unknown']).toContain(
              result.deviceValidation.deviceHealth.calibrationStatus
            );
            
            // Property: Missing calibration should generate error
            if (data.deviceCalibrationVersion === 'unknown') {
              expect(result.deviceValidation.deviceHealth.calibrationStatus).toBe('missing');
              const calibrationErrors = result.deviceValidation.errors.filter(
                (e: any) => e.code === HardwareErrorCode.CALIBRATION_MISSING
              );
              expect(calibrationErrors.length).toBeGreaterThan(0);
              expect(result.processingStatus).toBe('failed');
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should provide pet-friendly error messages in recovery instructions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          HardwareErrorCode.VOLTAGE_TOO_LOW,
          HardwareErrorCode.VOLTAGE_TOO_HIGH,
          HardwareErrorCode.DEVICE_LOW_BATTERY,
          HardwareErrorCode.CALIBRATION_MISSING,
          HardwareErrorCode.GLUCOSE_OUT_OF_RANGE
        ),
        (errorCode) => {
          const error = createHardwareError(errorCode);
          
          // Property: Error message should be user-friendly (no technical jargon)
          expect(error.message).toBeDefined();
          expect(error.message.length).toBeGreaterThan(10);
          expect(error.message).not.toMatch(/exception|stack|null|undefined/i);
          
          // Property: Recovery instructions should be actionable
          expect(error.recoveryInstructions.actionSteps).toBeDefined();
          expect(error.recoveryInstructions.actionSteps.length).toBeGreaterThan(0);
          
          // Property: Each action step should be clear and specific
          error.recoveryInstructions.actionSteps.forEach(step => {
            expect(step.length).toBeGreaterThan(5);
            expect(typeof step).toBe('string');
          });
          
          // Property: User message should be reassuring and clear
          expect(error.recoveryInstructions.userMessage).toBeDefined();
          expect(error.recoveryInstructions.userMessage.length).toBeGreaterThan(20);
          
          // Property: Retryable flag should be boolean
          expect(typeof error.recoveryInstructions.retryable).toBe('boolean');
          
          // Property: Error should have appropriate severity
          expect(['critical', 'error', 'warning']).toContain(error.severity);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should log conversion errors with recovery instructions to database', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          deviceId: fc.constantFrom('pawsoul-v1-log', 'pawsoul-v2-log'),
          petId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          voltageValue: fc.integer({ min: 1, max: 400 }).map(v => v / 10), // Very low voltage - will fail
          deviceCalibrationVersion: fc.constantFrom('1.0.0', '2.0.0'),
          userId: fc.string({ minLength: 8, maxLength: 36 }).filter(s => /^[a-zA-Z0-9-]+$/.test(s)),
          timestampOffset: fc.integer({ min: 0, max: 10000000 }) // Unique timestamp offset
        }),
        async (data) => {
          const voltageReading: VoltageReading = {
            deviceId: data.deviceId,
            petId: data.petId,
            voltageValue: data.voltageValue,
            timestamp: new Date(Date.now() + data.timestampOffset),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const mqttMessage = {
            messageId: `test_${Date.now()}_${Math.random()}`,
            deviceId: data.deviceId,
            petId: data.petId,
            userId: data.userId,
            voltageValue: data.voltageValue,
            timestamp: voltageReading.timestamp.toISOString(),
            deviceCalibrationVersion: data.deviceCalibrationVersion
          };

          const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);

          // Property: Failed conversions should be logged
          expect(result.processingStatus).toBe('failed');
          
          // Query the database for error logs
          const errorLogs = await db.all(`
            SELECT * FROM conversion_errors 
            WHERE device_id = ? AND pet_id = ? AND voltage_value = ?
          `, [data.deviceId, data.petId, data.voltageValue]);
          
          // Property: Error should be logged in database
          expect(errorLogs.length).toBeGreaterThan(0);
          
          // Property: Error log should contain error code
          const latestError = errorLogs[errorLogs.length - 1];
          expect(latestError.error_code).toBeDefined();
          expect(latestError.error_code).toMatch(/^HW\d{4}$/);
          
          // Property: Error log should contain recovery instructions
          if (latestError.recovery_instructions) {
            const recoveryInstructions = JSON.parse(latestError.recovery_instructions);
            expect(recoveryInstructions.userMessage).toBeDefined();
            expect(recoveryInstructions.actionSteps).toBeDefined();
            expect(Array.isArray(recoveryInstructions.actionSteps)).toBe(true);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should maintain error recoverability consistency', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          HardwareErrorCode.VOLTAGE_OUT_OF_RANGE,
          HardwareErrorCode.DEVICE_LOW_BATTERY,
          HardwareErrorCode.CALIBRATION_EXPIRED,
          HardwareErrorCode.DUPLICATE_MESSAGE
        ),
        (errorCode) => {
          const error = createHardwareError(errorCode);
          
          // Property: Recoverable flag should match retryable flag
          expect(error.recoverable).toBe(error.recoveryInstructions.retryable);
          
          // Property: Non-retryable errors should not suggest retry in action steps
          if (!error.recoveryInstructions.retryable) {
            const actionStepsText = error.recoveryInstructions.actionSteps.join(' ').toLowerCase();
            expect(actionStepsText).not.toMatch(/try again|retry|repeat/);
          }
          
          // Property: Retryable errors should provide estimated recovery time
          if (error.recoveryInstructions.retryable) {
            // Most retryable errors should have estimated recovery time
            // (though not strictly required for all)
            if (error.recoveryInstructions.estimatedRecoveryTime) {
              expect(error.recoveryInstructions.estimatedRecoveryTime.length).toBeGreaterThan(0);
            }
          }
        }
      ),
      { numRuns: 50 }
    );
  });
});
