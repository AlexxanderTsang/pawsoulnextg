/**
 * Reagent Calibration Integration Tests
 * Tests end-to-end calibration resolution workflow
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseService } from '@/services/database';
import { VoltageService } from '@/services/voltage';
import { ReagentCalibrationService } from '@/services/reagent-calibration';
import { VoltageReading, MQTTVoltageMessage, DEVICE_CALIBRATION_FACTORS } from '@/types/voltage';
import { v4 as uuidv4 } from 'uuid';

describe('Reagent Calibration Workflow Integration Tests', () => {
  let db: DatabaseService;
  let voltageService: VoltageService;
  let reagentCalibrationService: ReagentCalibrationService;
  let testUserId: string;
  let testPetId: string;

  beforeEach(async () => {
    // Initialize database with in-memory SQLite
    db = new DatabaseService(':memory:');
    await db.initialize();
    
    // Initialize services
    voltageService = new VoltageService(db);
    reagentCalibrationService = new ReagentCalibrationService(db);
    
    // Create test user and pet
    testUserId = uuidv4();
    testPetId = uuidv4();
    
    await db.run(`
      INSERT INTO users (id, email, password_hash, created_at)
      VALUES (?, ?, ?, ?)
    `, [testUserId, 'test@example.com', 'hash', new Date().toISOString()]);
    
    await db.run(`
      INSERT INTO pets (id, user_id, name, type, created_at)
      VALUES (?, ?, ?, ?, ?)
    `, [testPetId, testUserId, 'TestPet', 'dog', new Date().toISOString()]);
  });

  afterEach(async () => {
    await db.close();
  });

  describe('Calibration Resolution Priority', () => {
    it('should use reagent batch calibration when available', async () => {
      // Create a reagent batch calibration with distinct values
      const batchId = 'BATCH-001';
      const batchCalibration = {
        batchId,
        deviceType: 'pawsoul-v1' as const,
        slope: 0.06, // Different from default 0.05
        intercept: 25, // Different from default 20
        temperatureCorrection: 3.0, // Different from default 2.0
        validFrom: new Date('2024-01-01'),
        validUntil: new Date('2025-12-31')
      };
      
      await reagentCalibrationService.upsertReagentBatchCalibration(batchCalibration);
      
      // Create voltage reading with reagent batch ID
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v1-device-001',
        petId: testPetId,
        voltageValue: 1000, // 1000 mV
        timestamp: new Date('2024-06-01'),
        deviceCalibrationVersion: '1.0.0',
        reagentBatchId: batchId
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        reagentBatchId: batchId,
        batteryLevel: 80
      };
      
      // Process voltage reading
      const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      // Calculate expected glucose using batch calibration
      // Glucose = (voltage * slope) + intercept + temperatureCorrection
      const expectedGlucose = (1000 * 0.06) + 25 + 3.0; // = 88.0
      
      expect(result.processingStatus).toBe('processed');
      expect(result.glucoseValue).toBeCloseTo(expectedGlucose, 1);
      
      // Verify conversion metadata shows reagent batch was used
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata).toBeDefined();
      expect(metadata.calibration_source).toBe('reagent_batch');
      expect(metadata.reagent_batch_id).toBe(batchId);
      expect(metadata.calibration_slope).toBe(0.06);
      expect(metadata.calibration_intercept).toBe(25);
    });

    it('should fall back to device default when reagent batch not found', async () => {
      // Create voltage reading with non-existent reagent batch ID
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v1-device-002',
        petId: testPetId,
        voltageValue: 1000,
        timestamp: new Date(),
        deviceCalibrationVersion: '1.0.0',
        reagentBatchId: 'NON-EXISTENT-BATCH'
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        reagentBatchId: 'NON-EXISTENT-BATCH',
        batteryLevel: 80
      };
      
      // Process voltage reading
      const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      // Calculate expected glucose using device default calibration
      const defaultCalibration = DEVICE_CALIBRATION_FACTORS['pawsoul-v1'];
      const expectedGlucose = (1000 * defaultCalibration.slope) + defaultCalibration.intercept + defaultCalibration.temperatureCorrection;
      
      expect(result.processingStatus).toBe('processed');
      expect(result.glucoseValue).toBeCloseTo(expectedGlucose, 1);
      
      // Verify conversion metadata shows device default was used
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata).toBeDefined();
      expect(metadata.calibration_source).toBe('device_default');
      expect(metadata.reagent_batch_id).toBeNull();
    });

    it('should fall back to device default when no reagent batch ID provided', async () => {
      // Create voltage reading without reagent batch ID
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v2-device-001',
        petId: testPetId,
        voltageValue: 1500,
        timestamp: new Date(),
        deviceCalibrationVersion: '2.0.0'
        // No reagentBatchId
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        batteryLevel: 90
      };
      
      // Process voltage reading
      const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      // Calculate expected glucose using device default calibration for v2
      const defaultCalibration = DEVICE_CALIBRATION_FACTORS['pawsoul-v2'];
      const expectedGlucose = (1500 * defaultCalibration.slope) + defaultCalibration.intercept + defaultCalibration.temperatureCorrection;
      
      expect(result.processingStatus).toBe('processed');
      expect(result.glucoseValue).toBeCloseTo(expectedGlucose, 1);
      
      // Verify conversion metadata shows device default was used
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata).toBeDefined();
      expect(metadata.calibration_source).toBe('device_default');
      expect(metadata.reagent_batch_id).toBeNull();
    });
  });

  describe('Validity Period Enforcement', () => {
    it('should use reagent batch calibration within validity period', async () => {
      const batchId = 'BATCH-VALID';
      const now = new Date();
      const validFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
      const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
      
      await reagentCalibrationService.upsertReagentBatchCalibration({
        batchId,
        deviceType: 'pawsoul-v1',
        slope: 0.055,
        intercept: 22,
        temperatureCorrection: 2.5,
        validFrom,
        validUntil
      });
      
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v1-device-003',
        petId: testPetId,
        voltageValue: 1200,
        timestamp: now, // Within validity period
        deviceCalibrationVersion: '1.0.0',
        reagentBatchId: batchId
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        reagentBatchId: batchId,
        batteryLevel: 75
      };
      
      const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      expect(result.processingStatus).toBe('processed');
      
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata.calibration_source).toBe('reagent_batch');
      expect(metadata.reagent_batch_id).toBe(batchId);
    });

    it('should fall back to device default when reading is before validity period', async () => {
      const batchId = 'BATCH-FUTURE';
      const now = new Date();
      const validFrom = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
      const validUntil = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 days from now
      
      await reagentCalibrationService.upsertReagentBatchCalibration({
        batchId,
        deviceType: 'pawsoul-v1',
        slope: 0.055,
        intercept: 22,
        temperatureCorrection: 2.5,
        validFrom,
        validUntil
      });
      
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v1-device-004',
        petId: testPetId,
        voltageValue: 1200,
        timestamp: now, // Before validity period
        deviceCalibrationVersion: '1.0.0',
        reagentBatchId: batchId
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        reagentBatchId: batchId,
        batteryLevel: 75
      };
      
      const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      expect(result.processingStatus).toBe('processed');
      
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata.calibration_source).toBe('device_default');
      expect(metadata.reagent_batch_id).toBeNull();
    });

    it('should fall back to device default when reading is after validity period', async () => {
      const batchId = 'BATCH-EXPIRED';
      const now = new Date();
      const validFrom = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000); // 60 days ago
      const validUntil = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 days ago
      
      await reagentCalibrationService.upsertReagentBatchCalibration({
        batchId,
        deviceType: 'pawsoul-v1',
        slope: 0.055,
        intercept: 22,
        temperatureCorrection: 2.5,
        validFrom,
        validUntil
      });
      
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v1-device-005',
        petId: testPetId,
        voltageValue: 1200,
        timestamp: now, // After validity period
        deviceCalibrationVersion: '1.0.0',
        reagentBatchId: batchId
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        reagentBatchId: batchId,
        batteryLevel: 75
      };
      
      const result = await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      expect(result.processingStatus).toBe('processed');
      
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata.calibration_source).toBe('device_default');
      expect(metadata.reagent_batch_id).toBeNull();
    });
  });

  describe('Metadata Tracking', () => {
    it('should track calibration source in conversion metadata', async () => {
      const batchId = 'BATCH-METADATA';
      
      await reagentCalibrationService.upsertReagentBatchCalibration({
        batchId,
        deviceType: 'pawsoul-v1',
        slope: 0.052,
        intercept: 21,
        temperatureCorrection: 2.2,
        validFrom: new Date('2024-01-01'),
        validUntil: new Date('2025-12-31')
      });
      
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v1-device-006',
        petId: testPetId,
        voltageValue: 1100,
        timestamp: new Date('2024-06-01'),
        deviceCalibrationVersion: '1.0.0',
        reagentBatchId: batchId
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        reagentBatchId: batchId,
        batteryLevel: 85
      };
      
      await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      // Verify all metadata fields are tracked correctly
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata).toBeDefined();
      expect(metadata.calibration_source).toBe('reagent_batch');
      expect(metadata.reagent_batch_id).toBe(batchId);
      expect(metadata.calibration_slope).toBe(0.052);
      expect(metadata.calibration_intercept).toBe(21);
      expect(metadata.temperature_correction).toBe(2.2);
      expect(metadata.voltage_value).toBe(1100);
      expect(metadata.device_id).toBe(voltageReading.deviceId);
      expect(metadata.pet_id).toBe(testPetId);
    });

    it('should track device default calibration source when no batch used', async () => {
      const voltageReading: VoltageReading = {
        deviceId: 'pawsoul-v2-device-007',
        petId: testPetId,
        voltageValue: 1300,
        timestamp: new Date(),
        deviceCalibrationVersion: '2.0.0'
      };
      
      const mqttMessage: MQTTVoltageMessage = {
        messageId: uuidv4(),
        deviceId: voltageReading.deviceId,
        petId: testPetId,
        userId: testUserId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion: voltageReading.deviceCalibrationVersion,
        batteryLevel: 70
      };
      
      await voltageService.processVoltageReading(voltageReading, mqttMessage);
      
      const metadata = await db.get(`
        SELECT * FROM conversion_metadata 
        WHERE device_id = ? AND pet_id = ?
        ORDER BY created_at DESC LIMIT 1
      `, [voltageReading.deviceId, testPetId]);
      
      expect(metadata).toBeDefined();
      expect(metadata.calibration_source).toBe('device_default');
      expect(metadata.reagent_batch_id).toBeNull();
      
      // Verify device default calibration values for v2
      const defaultCalibration = DEVICE_CALIBRATION_FACTORS['pawsoul-v2'];
      expect(metadata.calibration_slope).toBe(defaultCalibration.slope);
      expect(metadata.calibration_intercept).toBe(defaultCalibration.intercept);
      expect(metadata.temperature_correction).toBe(defaultCalibration.temperatureCorrection);
    });
  });

  describe('Batch Processing with Reagent Calibration', () => {
    it('should apply reagent batch calibration to historical readings', async () => {
      const batchId = 'BATCH-HISTORICAL';
      
      await reagentCalibrationService.upsertReagentBatchCalibration({
        batchId,
        deviceType: 'pawsoul-v1',
        slope: 0.058,
        intercept: 23,
        temperatureCorrection: 2.8,
        validFrom: new Date('2024-01-01'),
        validUntil: new Date('2025-12-31')
      });
      
      const readings = [
        {
          voltageValue: 1000,
          timestamp: new Date('2024-06-01T10:00:00Z'),
          deviceCalibrationVersion: '1.0.0',
          reagentBatchId: batchId
        },
        {
          voltageValue: 1100,
          timestamp: new Date('2024-06-01T11:00:00Z'),
          deviceCalibrationVersion: '1.0.0',
          reagentBatchId: batchId
        },
        {
          voltageValue: 1200,
          timestamp: new Date('2024-06-01T12:00:00Z'),
          deviceCalibrationVersion: '1.0.0',
          reagentBatchId: batchId
        }
      ];
      
      const result = await voltageService.processBatchVoltageReadings(
        testUserId,
        'pawsoul-v1-device-008',
        testPetId,
        readings,
        new Date()
      );
      
      expect(result.successfullyProcessed).toBe(3);
      expect(result.validationFailures).toBe(0);
      expect(result.processingErrors).toBe(0);
      
      // Verify all readings used reagent batch calibration
      const metadataRecords = await db.all(`
        SELECT * FROM conversion_metadata 
        WHERE pet_id = ? AND device_id = ?
        ORDER BY created_at ASC
      `, [testPetId, 'pawsoul-v1-device-008']);
      
      expect(metadataRecords).toHaveLength(3);
      metadataRecords.forEach(metadata => {
        expect(metadata.calibration_source).toBe('reagent_batch');
        expect(metadata.reagent_batch_id).toBe(batchId);
        expect(metadata.calibration_slope).toBe(0.058);
      });
    });
  });
});
