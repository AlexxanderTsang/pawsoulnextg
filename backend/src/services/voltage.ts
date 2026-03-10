/**
 * Voltage Processing Service
 * Handles voltage reading processing and glucose conversion coordination
 */

import { VoltageReading, GlucoseConversion, GlucoseTestResult, MQTTVoltageMessage, DEVICE_CALIBRATION_FACTORS, DeviceType } from '@/types/voltage';
import { validateVoltageRange } from '@/utils/voltage-validation';
import { DatabaseService } from './database';
import { GlucoseAnalysisService } from './glucose-analysis';
import { GlucoseBaselineService } from './glucose-baseline';
import { WellnessScoreService } from './wellness-score';
import { 
  HardwareError, 
  HardwareErrorCode, 
  createHardwareError,
  DeviceMetadataValidation,
  ConversionQualityAssessment
} from '@/types/hardware-errors';
import { logger, LogLevel } from './logger';
import { performanceMonitor } from './performance-monitor';
import { v4 as uuidv4 } from 'uuid';

export class VoltageService {
  private db: DatabaseService;
  private glucoseAnalysisService: GlucoseAnalysisService;
  private glucoseBaselineService: GlucoseBaselineService;
  private wellnessScoreService: WellnessScoreService;

  constructor(
    db: DatabaseService, 
    glucoseAnalysisService?: GlucoseAnalysisService,
    glucoseBaselineService?: GlucoseBaselineService,
    wellnessScoreService?: WellnessScoreService
  ) {
    this.db = db;
    this.glucoseBaselineService = glucoseBaselineService || new GlucoseBaselineService(db);
    this.glucoseAnalysisService = glucoseAnalysisService || new GlucoseAnalysisService(db);
    this.wellnessScoreService = wellnessScoreService || new WellnessScoreService(db);
  }

  async processVoltageReading(voltageReading: VoltageReading, originalMessage: MQTTVoltageMessage): Promise<GlucoseTestResult> {
    const operationId = uuidv4();
    performanceMonitor.startOperation(operationId, 'voltage_conversion', {
      deviceId: voltageReading.deviceId,
      petId: voltageReading.petId
    });
    
    try {
      const latestDeviceStatus = await this.getLatestDeviceStatus(voltageReading.deviceId);
      const lastCalibrationDate = latestDeviceStatus?.lastCalibrationDate;

      // Persist latest communication telemetry whenever a reading arrives.
      await this.recordDeviceStatus({
        deviceId: voltageReading.deviceId,
        petId: voltageReading.petId,
        userId: originalMessage.userId,
        batteryLevel: originalMessage.batteryLevel,
        signalQuality: originalMessage.signalQuality,
        calibrationStatus: latestDeviceStatus?.calibrationStatus,
        lastCalibrationDate
      });

      // Validate device metadata first
      const deviceValidation = this.validateDeviceMetadata({
        deviceId: voltageReading.deviceId,
        calibrationVersion: voltageReading.deviceCalibrationVersion,
        batteryLevel: originalMessage.batteryLevel ?? latestDeviceStatus?.batteryLevel,
        signalQuality: originalMessage.signalQuality ?? latestDeviceStatus?.signalQuality,
        lastCalibrationDate
      });

      // If device has critical errors, fail immediately
      const criticalErrors = deviceValidation.errors.filter(e => e.severity === 'critical');
      if (criticalErrors.length > 0) {
        const testResult: GlucoseTestResult = {
          id: uuidv4(),
          petId: voltageReading.petId,
          userId: originalMessage.userId,
          originalVoltage: voltageReading.voltageValue,
          glucoseValue: 0,
          timestamp: voltageReading.timestamp,
          status: 'low',
          processingStatus: 'failed',
          deviceMetadata: {
            deviceId: voltageReading.deviceId,
            calibrationVersion: voltageReading.deviceCalibrationVersion,
            reagentBatchId: voltageReading.reagentBatchId,
            batteryLevel: originalMessage.batteryLevel,
          },
          error: criticalErrors[0]
        };
        
        await this.storeGlucoseTestResult(testResult);
        await this.handleConversionError(voltageReading, criticalErrors[0], 'Device validation');
        
        performanceMonitor.endOperation(operationId, false, { error: 'device_validation_failed' });
        return testResult;
      }

      // Store the voltage reading
      const voltageId = await this.storeVoltageReading(voltageReading);
      
      // Convert voltage to glucose
      const conversion = await this.convertVoltageToGlucose(voltageReading);
      
      // Assess conversion quality
      const calibrationAge = lastCalibrationDate
        ? Math.max(
            0,
            Math.floor((voltageReading.timestamp.getTime() - lastCalibrationDate.getTime()) / (1000 * 60 * 60 * 24))
          )
        : 0;
      const qualityAssessment = this.assessConversionQuality(
        voltageReading,
        conversion.glucoseValue,
        calibrationAge,
        deviceValidation.deviceHealth
      );
      
      // Create glucose test result
      const testResult: GlucoseTestResult = {
        id: uuidv4(),
        petId: voltageReading.petId,
        userId: originalMessage.userId,
        originalVoltage: voltageReading.voltageValue,
        glucoseValue: conversion.glucoseValue,
        timestamp: voltageReading.timestamp,
        status: this.determineGlucoseStatus(conversion.glucoseValue),
        processingStatus: conversion.validationStatus === 'valid' ? 'processed' : 'failed',
        deviceMetadata: {
          deviceId: voltageReading.deviceId,
          calibrationVersion: voltageReading.deviceCalibrationVersion,
          reagentBatchId: voltageReading.reagentBatchId,
          batteryLevel: originalMessage.batteryLevel,
        },
        qualityAssessment,
        deviceValidation,
        error: conversion.error
      };

      // Store the glucose test result
      await this.storeGlucoseTestResult(testResult);
      
      // If processing was successful, trigger glucose analysis
      if (testResult.processingStatus === 'processed') {
        try {
          await this.glucoseAnalysisService.analyzeGlucoseResult(testResult);
          
          // Check if baseline should be updated
          const shouldUpdate = await this.glucoseBaselineService.shouldUpdateBaseline(testResult.petId);
          if (shouldUpdate) {
            await this.glucoseBaselineService.updatePersonalBaseline(testResult.petId);
          }
          
          // Update wellness score in real-time after new glucose conversion
          await this.wellnessScoreService.updateWellnessScoreAfterGlucoseTest(testResult.petId);
        } catch (analysisError) {
          console.error('Error during glucose analysis:', analysisError);
          // Don't fail the entire process if analysis fails
        }
      }
      
      performanceMonitor.endOperation(operationId, testResult.processingStatus === 'processed', {
        glucoseValue: testResult.glucoseValue,
        status: testResult.status
      });
      
      return testResult;
      
    } catch (error) {
      console.error('Error processing voltage reading:', error);
      performanceMonitor.endOperation(operationId, false, { error: 'exception' });
      throw error;
    }
  }

  private async storeVoltageReading(reading: VoltageReading): Promise<string> {
    const id = uuidv4();
    
    await this.db.run(`
      INSERT INTO voltage_readings (
        id, device_id, pet_id, voltage_value, timestamp, calibration_version, 
        reagent_batch_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id,
      reading.deviceId,
      reading.petId,
      reading.voltageValue,
      reading.timestamp.toISOString(),
      reading.deviceCalibrationVersion,
      reading.reagentBatchId || null,
      new Date().toISOString()
    ]);
    
    return id;
  }

  async convertVoltageToGlucose(voltageReading: VoltageReading): Promise<GlucoseConversion> {
    const startTime = Date.now();
    const warnings: string[] = [];
    
    // Validate voltage is in physiological range
    const rangeValidation = validateVoltageRange(voltageReading.voltageValue);
    
    if (!rangeValidation.isPhysiological) {
      // Determine specific error code based on voltage value
      let errorCode: HardwareErrorCode;
      if (voltageReading.voltageValue < 50) {
        errorCode = HardwareErrorCode.VOLTAGE_TOO_LOW;
      } else if (voltageReading.voltageValue > 4000) {
        errorCode = HardwareErrorCode.VOLTAGE_TOO_HIGH;
      } else {
        errorCode = HardwareErrorCode.VOLTAGE_OUT_OF_RANGE;
      }
      
      const error = createHardwareError(errorCode, 'error', rangeValidation.reason);
      await this.handleConversionError(voltageReading, error, 'Voltage range validation');
      
      // Log conversion failure
      logger.logVoltageConversion(LogLevel.ERROR, 'Voltage conversion failed - out of range', {
        deviceId: voltageReading.deviceId,
        petId: voltageReading.petId,
        voltageValue: voltageReading.voltageValue,
        calibrationSource: 'device_default',
        calibrationFactors: { slope: 0, intercept: 0, temperatureCorrection: 0 },
        validationStatus: 'out_of_range',
        processingTimeMs: Date.now() - startTime
      });
      
      return {
        voltageReading,
        glucoseValue: 0,
        conversionConfidence: 0,
        calibrationFactors: { slope: 0, intercept: 0, temperatureCorrection: 0 },
        validationStatus: 'out_of_range',
        error
      };
    }

    // Get calibration factors with reagent batch support
    const deviceType = this.extractDeviceType(voltageReading.deviceId);
    const calibrationResult = await this.getCalibrationFactors(
      deviceType, 
      voltageReading.reagentBatchId,
      voltageReading.timestamp
    );
    
    // Check if calibration is valid
    if (!calibrationResult.slope || !calibrationResult.intercept) {
      const error = createHardwareError(
        HardwareErrorCode.CALIBRATION_INVALID,
        'error',
        'Missing or invalid calibration parameters'
      );
      await this.handleConversionError(voltageReading, error, 'Calibration validation');
      
      // Log calibration error
      logger.logVoltageConversion(LogLevel.ERROR, 'Voltage conversion failed - invalid calibration', {
        deviceId: voltageReading.deviceId,
        petId: voltageReading.petId,
        voltageValue: voltageReading.voltageValue,
        calibrationSource: calibrationResult.source,
        calibrationFactors: { slope: 0, intercept: 0, temperatureCorrection: 0 },
        validationStatus: 'error',
        processingTimeMs: Date.now() - startTime
      });
      
      return {
        voltageReading,
        glucoseValue: 0,
        conversionConfidence: 0,
        calibrationFactors: { slope: 0, intercept: 0, temperatureCorrection: 0 },
        validationStatus: 'error',
        error
      };
    }
    
    // Log calibration source
    if (calibrationResult.source === 'reagent_batch') {
      console.log(`Using reagent batch calibration: ${calibrationResult.batchId}`);
    } else if (!DEVICE_CALIBRATION_FACTORS[deviceType]) {
      warnings.push(`Unknown device type for ${voltageReading.deviceId}, using default calibration`);
    }
    
    // Convert voltage to glucose using calibration equation
    // Glucose (mg/dL) = (voltage * slope) + intercept + temperature_correction
    const rawGlucose = (voltageReading.voltageValue * calibrationResult.slope) + calibrationResult.intercept;
    const glucoseValue = Math.max(0, rawGlucose + calibrationResult.temperatureCorrection);
    
    // Calculate conversion confidence based on voltage quality
    const confidence = this.calculateConversionConfidence(voltageReading.voltageValue, glucoseValue);
    
    // Validate glucose is in expected physiological range for pets
    const validationStatus = this.validateGlucoseRange(glucoseValue);
    
    // Check for low confidence
    if (confidence < 0.5) {
      const error = createHardwareError(
        HardwareErrorCode.LOW_CONVERSION_CONFIDENCE,
        'warning',
        `Confidence: ${(confidence * 100).toFixed(0)}%`
      );
      warnings.push(error.message);
    }
    
    // Store conversion metadata with calibration source
    const processingTime = Date.now() - startTime;
    await this.storeConversionMetadata(
      voltageReading, 
      calibrationResult, 
      confidence, 
      processingTime, 
      warnings
    );
    
    // Log successful conversion
    logger.logVoltageConversion(
      validationStatus === 'valid' ? LogLevel.INFO : LogLevel.WARN,
      `Voltage conversion ${validationStatus === 'valid' ? 'completed' : 'completed with warnings'}`,
      {
        deviceId: voltageReading.deviceId,
        petId: voltageReading.petId,
        voltageValue: voltageReading.voltageValue,
        calibrationSource: calibrationResult.source,
        calibrationFactors: {
          slope: calibrationResult.slope,
          intercept: calibrationResult.intercept,
          temperatureCorrection: calibrationResult.temperatureCorrection
        },
        glucoseValue: Math.round(glucoseValue * 10) / 10,
        conversionConfidence: confidence,
        validationStatus,
        processingTimeMs: processingTime
      }
    );
    
    return {
      voltageReading,
      glucoseValue: Math.round(glucoseValue * 10) / 10, // Round to 1 decimal place
      conversionConfidence: confidence,
      calibrationFactors: {
        slope: calibrationResult.slope,
        intercept: calibrationResult.intercept,
        temperatureCorrection: calibrationResult.temperatureCorrection
      },
      validationStatus
    };
  }

  private extractDeviceType(deviceId: string): DeviceType {
    // Extract device type from device ID
    if (deviceId.includes('v2') || deviceId.includes('V2')) {
      return 'pawsoul-v2';
    }
    return 'pawsoul-v1'; // Default to v1
  }

  /**
   * Get calibration factors with reagent batch support
   * Priority: 1) Reagent batch specific, 2) Device type default
   */
  private async getCalibrationFactors(
    deviceType: DeviceType,
    reagentBatchId?: string,
    timestamp?: Date
  ): Promise<{
    slope: number;
    intercept: number;
    temperatureCorrection: number;
    source: 'reagent_batch' | 'device_default';
    batchId?: string;
  }> {
    // Try to get reagent batch specific calibration if batch ID provided
    if (reagentBatchId) {
      try {
        const batchCalibration = await this.db.get(`
          SELECT * FROM reagent_batch_calibrations 
          WHERE batch_id = ? 
          AND device_type = ?
          AND valid_from <= ?
          AND (valid_until IS NULL OR valid_until >= ?)
        `, [
          reagentBatchId,
          deviceType,
          timestamp?.toISOString() || new Date().toISOString(),
          timestamp?.toISOString() || new Date().toISOString()
        ]);

        if (batchCalibration) {
          return {
            slope: batchCalibration.slope,
            intercept: batchCalibration.intercept,
            temperatureCorrection: batchCalibration.temperature_correction,
            source: 'reagent_batch',
            batchId: reagentBatchId
          };
        }
      } catch (error) {
        console.warn(`Failed to fetch reagent batch calibration for ${reagentBatchId}:`, error);
      }
    }

    // Fall back to device type default calibration
    const defaultCalibration = DEVICE_CALIBRATION_FACTORS[deviceType] || DEVICE_CALIBRATION_FACTORS['pawsoul-v1'];
    return {
      slope: defaultCalibration.slope,
      intercept: defaultCalibration.intercept,
      temperatureCorrection: defaultCalibration.temperatureCorrection,
      source: 'device_default'
    };
  }

  private calculateConversionConfidence(voltage: number, glucose: number): number {
    // Calculate confidence based on multiple factors
    let confidence = 1.0;
    
    // Factor 1: Voltage quality (30% weight)
    // Optimal voltage range: 200-3000 mV
    if (voltage < 50) {
      confidence *= 0.3; // Very low voltage - likely insufficient sample
    } else if (voltage < 100) {
      confidence *= 0.5; // Low voltage - questionable reading
    } else if (voltage < 200) {
      confidence *= 0.7; // Below optimal but acceptable
    } else if (voltage > 3500) {
      confidence *= 0.5; // Very high voltage - possible saturation
    } else if (voltage > 3000) {
      confidence *= 0.7; // High voltage - edge of range
    }
    
    // Factor 2: Glucose physiological plausibility (40% weight)
    // Normal pet glucose: 60-200 mg/dL
    if (glucose < 20 || glucose > 500) {
      confidence *= 0.3; // Extreme values - likely error
    } else if (glucose < 30 || glucose > 400) {
      confidence *= 0.5; // Very concerning values
    } else if (glucose < 40 || glucose > 300) {
      confidence *= 0.7; // Concerning but possible
    } else if (glucose < 50 || glucose > 250) {
      confidence *= 0.85; // Outside normal but not extreme
    }
    
    // Factor 3: Voltage-glucose relationship consistency (30% weight)
    // Expected glucose range for typical voltage ranges
    const expectedGlucoseMin = voltage * 0.03; // Rough lower bound
    const expectedGlucoseMax = voltage * 0.08; // Rough upper bound
    
    if (glucose < expectedGlucoseMin * 0.5 || glucose > expectedGlucoseMax * 2) {
      confidence *= 0.6; // Inconsistent voltage-glucose relationship
    } else if (glucose < expectedGlucoseMin * 0.7 || glucose > expectedGlucoseMax * 1.5) {
      confidence *= 0.8; // Somewhat inconsistent
    }
    
    return Math.max(0.1, Math.min(1.0, confidence));
  }

  private validateGlucoseRange(glucose: number): 'valid' | 'out_of_range' | 'error' {
    // Pet glucose physiological ranges with detailed validation
    // Dogs: 70-143 mg/dL normal, Cats: 75-159 mg/dL normal
    // Hypoglycemia: < 60 mg/dL, Hyperglycemia: > 200 mg/dL
    // Life-threatening: < 30 mg/dL or > 600 mg/dL
    
    if (glucose < 10 || glucose > 800) {
      return 'error'; // Clearly impossible values - sensor error
    }
    
    if (glucose < 30 || glucose > 600) {
      return 'out_of_range'; // Life-threatening values - immediate attention needed
    }
    
    // Values between 30-60 or 400-600 are concerning but physiologically possible
    if (glucose < 60 || glucose > 400) {
      return 'out_of_range';
    }
    
    return 'valid';
  }

  private determineGlucoseStatus(glucose: number): 'normal' | 'slightly_high' | 'high' | 'low' {
    // Simplified glucose status determination
    // These ranges should be refined based on veterinary guidelines
    
    if (glucose < 60) {
      return 'low';
    } else if (glucose <= 150) {
      return 'normal';
    } else if (glucose <= 200) {
      return 'slightly_high';
    } else {
      return 'high';
    }
  }

  private async storeGlucoseTestResult(result: GlucoseTestResult): Promise<void> {
    await this.db.run(`
      INSERT INTO glucose_test_results (
        id, pet_id, user_id, original_voltage, glucose_value, timestamp,
        status, processing_status, device_id, calibration_version, 
        reagent_batch_id, battery_level, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      result.id,
      result.petId,
      result.userId,
      result.originalVoltage,
      result.glucoseValue,
      result.timestamp.toISOString(),
      result.status,
      result.processingStatus,
      result.deviceMetadata.deviceId,
      result.deviceMetadata.calibrationVersion,
      result.deviceMetadata.reagentBatchId || null,
      result.deviceMetadata.batteryLevel || null,
      new Date().toISOString()
    ]);
  }

  async getGlucoseTestResult(resultId: string): Promise<GlucoseTestResult | null> {
    const row = await this.db.get(`
      SELECT * FROM glucose_test_results WHERE id = ?
    `, [resultId]);
    
    if (!row) return null;
    
    return {
      id: row.id,
      petId: row.pet_id,
      userId: row.user_id,
      originalVoltage: row.original_voltage,
      glucoseValue: row.glucose_value,
      timestamp: new Date(row.timestamp),
      status: row.status,
      processingStatus: row.processing_status,
      deviceMetadata: {
        deviceId: row.device_id,
        calibrationVersion: row.calibration_version,
        batteryLevel: row.battery_level,
      }
    };
  }

  async getVoltageReadingsByPetId(
    petId: string,
    limit: number,
    offset: number
  ): Promise<{
    readings: Array<{
      id: string;
      deviceId: string;
      petId: string;
      voltageValue: number;
      timestamp: Date;
      calibrationVersion: string;
      reagentBatchId?: string;
    }>;
    total: number;
  }> {
    const totalRow = await this.db.get(
      'SELECT COUNT(*) as total FROM voltage_readings WHERE pet_id = ?',
      [petId]
    ) as { total: number } | undefined;

    const rows = await this.db.all(
      `
        SELECT id, device_id, pet_id, voltage_value, timestamp, calibration_version, reagent_batch_id
        FROM voltage_readings
        WHERE pet_id = ?
        ORDER BY timestamp DESC
        LIMIT ? OFFSET ?
      `,
      [petId, limit, offset]
    ) as Array<{
      id: string;
      device_id: string;
      pet_id: string;
      voltage_value: number;
      timestamp: string;
      calibration_version: string;
      reagent_batch_id: string | null;
    }>;

    return {
      readings: rows.map(row => ({
        id: row.id,
        deviceId: row.device_id,
        petId: row.pet_id,
        voltageValue: row.voltage_value,
        timestamp: new Date(row.timestamp),
        calibrationVersion: row.calibration_version,
        reagentBatchId: row.reagent_batch_id || undefined
      })),
      total: totalRow?.total ?? 0
    };
  }

  async recordDeviceStatus(input: {
    deviceId: string;
    petId?: string;
    userId: string;
    batteryLevel?: number;
    signalQuality?: number;
    calibrationStatus?: string;
    lastCalibrationDate?: Date;
  }): Promise<void> {
    const now = new Date().toISOString();
    const existing = await this.db.get(
      'SELECT id FROM device_status WHERE device_id = ?',
      [input.deviceId]
    ) as { id: string } | undefined;

    if (existing) {
      await this.db.run(
        `
          UPDATE device_status
          SET pet_id = COALESCE(?, pet_id),
              user_id = ?,
              battery_level = COALESCE(?, battery_level),
              signal_quality = COALESCE(?, signal_quality),
              calibration_status = COALESCE(?, calibration_status),
              last_calibration_date = COALESCE(?, last_calibration_date),
              last_seen_at = ?,
              updated_at = ?
          WHERE device_id = ?
        `,
        [
          input.petId ?? null,
          input.userId,
          input.batteryLevel ?? null,
          input.signalQuality ?? null,
          input.calibrationStatus ?? null,
          input.lastCalibrationDate ? input.lastCalibrationDate.toISOString() : null,
          now,
          now,
          input.deviceId
        ]
      );
      return;
    }

    await this.db.run(
      `
        INSERT INTO device_status (
          id, device_id, pet_id, user_id, battery_level, signal_quality,
          calibration_status, last_calibration_date, last_seen_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        uuidv4(),
        input.deviceId,
        input.petId ?? null,
        input.userId,
        input.batteryLevel ?? null,
        input.signalQuality ?? null,
        input.calibrationStatus ?? null,
        input.lastCalibrationDate ? input.lastCalibrationDate.toISOString() : null,
        now,
        now,
        now
      ]
    );
  }

  async getDevicesByUserId(userId: string): Promise<Array<{
    id: string;
    deviceId: string;
    petId?: string;
    petName?: string;
    batteryLevel?: number;
    signalQuality?: number;
    calibrationStatus?: string;
    lastCalibrationDate?: Date;
    lastSeenAt: Date;
  }>> {
    const rows = await this.db.all(
      `
        SELECT
          ds.id,
          ds.device_id,
          ds.pet_id,
          ds.battery_level,
          ds.signal_quality,
          ds.calibration_status,
          ds.last_calibration_date,
          ds.last_seen_at,
          p.name as pet_name
        FROM device_status ds
        LEFT JOIN pets p ON p.id = ds.pet_id
        WHERE ds.user_id = ?
        ORDER BY ds.last_seen_at DESC
      `,
      [userId]
    ) as Array<{
      id: string;
      device_id: string;
      pet_id: string;
      battery_level: number | null;
      signal_quality: number | null;
      calibration_status: string | null;
      last_calibration_date: string | null;
      last_seen_at: string;
      pet_name: string | null;
    }>;

    return rows.map(row => ({
      id: row.id,
      deviceId: row.device_id,
      petId: row.pet_id || undefined,
      petName: row.pet_name || undefined,
      batteryLevel: row.battery_level ?? undefined,
      signalQuality: row.signal_quality ?? undefined,
      calibrationStatus: row.calibration_status ?? undefined,
      lastCalibrationDate: row.last_calibration_date ? new Date(row.last_calibration_date) : undefined,
      lastSeenAt: new Date(row.last_seen_at)
    }));
  }

  async isDeviceOwnedByUser(deviceId: string, userId: string): Promise<boolean> {
    const row = await this.db.get(
      'SELECT id FROM device_status WHERE device_id = ? AND user_id = ?',
      [deviceId, userId]
    ) as { id: string } | undefined;

    return !!row;
  }

  async getDeviceByIdForUser(deviceId: string, userId: string): Promise<{
    id: string;
    deviceId: string;
    petId?: string;
    batteryLevel?: number;
    signalQuality?: number;
    calibrationStatus?: string;
    lastCalibrationDate?: Date;
    lastSeenAt: Date;
  } | null> {
    const row = await this.db.get(
      `
        SELECT
          id,
          device_id,
          pet_id,
          battery_level,
          signal_quality,
          calibration_status,
          last_calibration_date,
          last_seen_at
        FROM device_status
        WHERE device_id = ? AND user_id = ?
      `,
      [deviceId, userId]
    ) as {
      id: string;
      device_id: string;
      pet_id: string | null;
      battery_level: number | null;
      signal_quality: number | null;
      calibration_status: string | null;
      last_calibration_date: string | null;
      last_seen_at: string;
    } | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      deviceId: row.device_id,
      petId: row.pet_id || undefined,
      batteryLevel: row.battery_level ?? undefined,
      signalQuality: row.signal_quality ?? undefined,
      calibrationStatus: row.calibration_status ?? undefined,
      lastCalibrationDate: row.last_calibration_date ? new Date(row.last_calibration_date) : undefined,
      lastSeenAt: new Date(row.last_seen_at)
    };
  }

  async createCalibrationRequest(input: {
    deviceId: string;
    petId?: string;
    userId: string;
    calibrationType: string;
    metadata?: Record<string, unknown>;
  }): Promise<{
    calibrationId: string;
    requestedAt: Date;
    status: 'queued' | 'sent';
  }> {
    const calibrationId = `cal_${uuidv4()}`;
    const requestedAt = new Date();
    const now = requestedAt.toISOString();

    await this.db.run(
      `
        INSERT INTO calibration_requests (
          id, device_id, pet_id, user_id, calibration_type, status,
          requested_at, metadata, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        calibrationId,
        input.deviceId,
        input.petId ?? null,
        input.userId,
        input.calibrationType,
        'queued',
        now,
        input.metadata ? JSON.stringify(input.metadata) : null,
        now,
        now
      ]
    );

    return {
      calibrationId,
      requestedAt,
      status: 'queued'
    };
  }

  async updateCalibrationRequestStatus(calibrationId: string, status: 'queued' | 'sent' | 'completed' | 'failed'): Promise<void> {
    const now = new Date().toISOString();
    await this.db.run(
      `
        UPDATE calibration_requests
        SET status = ?, dispatched_at = CASE WHEN ? = 'sent' THEN ? ELSE dispatched_at END, updated_at = ?
        WHERE id = ?
      `,
      [status, status, now, now, calibrationId]
    );
  }

  private async getLatestDeviceStatus(deviceId: string): Promise<{
    batteryLevel?: number;
    signalQuality?: number;
    calibrationStatus?: string;
    lastCalibrationDate?: Date;
  } | null> {
    const row = await this.db.get(
      `
        SELECT battery_level, signal_quality, calibration_status, last_calibration_date
        FROM device_status
        WHERE device_id = ?
      `,
      [deviceId]
    ) as {
      battery_level: number | null;
      signal_quality: number | null;
      calibration_status: string | null;
      last_calibration_date: string | null;
    } | undefined;

    if (!row) {
      return null;
    }

    return {
      batteryLevel: row.battery_level ?? undefined,
      signalQuality: row.signal_quality ?? undefined,
      calibrationStatus: row.calibration_status ?? undefined,
      lastCalibrationDate: row.last_calibration_date ? new Date(row.last_calibration_date) : undefined
    };
  }

  private async storeConversionMetadata(
    voltageReading: VoltageReading, 
    calibrationResult: {
      slope: number;
      intercept: number;
      temperatureCorrection: number;
      source: 'reagent_batch' | 'device_default';
      batchId?: string;
    }, 
    confidence: number, 
    processingTime: number, 
    warnings: string[]
  ): Promise<void> {
    const metadataId = uuidv4();
    
    await this.db.run(`
      INSERT INTO conversion_metadata (
        id, device_id, pet_id, voltage_value, calibration_slope, calibration_intercept,
        temperature_correction, calibration_source, reagent_batch_id, confidence, 
        processing_time_ms, warnings, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      metadataId,
      voltageReading.deviceId,
      voltageReading.petId,
      voltageReading.voltageValue,
      calibrationResult.slope,
      calibrationResult.intercept,
      calibrationResult.temperatureCorrection,
      calibrationResult.source,
      calibrationResult.batchId || null,
      confidence,
      processingTime,
      JSON.stringify(warnings),
      new Date().toISOString()
    ]);
  }

  /**
   * Validate device metadata and assess device health
   */
  validateDeviceMetadata(
    deviceMetadata: {
      deviceId: string;
      calibrationVersion: string;
      batteryLevel?: number;
      signalQuality?: number;
      lastCalibrationDate?: Date;
      firmwareVersion?: string;
    }
  ): DeviceMetadataValidation {
    const errors: HardwareError[] = [];
    const warnings: HardwareError[] = [];
    
    // Validate battery level
    let batteryStatus: 'good' | 'low' | 'critical' | 'unknown' = 'unknown';
    if (deviceMetadata.batteryLevel !== undefined) {
      if (deviceMetadata.batteryLevel < 10) {
        batteryStatus = 'critical';
        errors.push(createHardwareError(
          HardwareErrorCode.DEVICE_LOW_BATTERY,
          'critical',
          `Battery level: ${deviceMetadata.batteryLevel}%`
        ));
      } else if (deviceMetadata.batteryLevel < 20) {
        batteryStatus = 'low';
        warnings.push(createHardwareError(
          HardwareErrorCode.DEVICE_LOW_BATTERY,
          'warning',
          `Battery level: ${deviceMetadata.batteryLevel}%`
        ));
      } else {
        batteryStatus = 'good';
      }
    }
    
    // Validate calibration status
    let calibrationStatus: 'valid' | 'expired' | 'missing' | 'unknown' = 'unknown';
    if (deviceMetadata.lastCalibrationDate) {
      const daysSinceCalibration = (Date.now() - deviceMetadata.lastCalibrationDate.getTime()) / (1000 * 60 * 60 * 24);
      
      if (daysSinceCalibration > 30) {
        calibrationStatus = 'expired';
        warnings.push(createHardwareError(
          HardwareErrorCode.CALIBRATION_EXPIRED,
          'warning',
          `Last calibration: ${Math.floor(daysSinceCalibration)} days ago`
        ));
      } else {
        calibrationStatus = 'valid';
      }
    } else if (!deviceMetadata.calibrationVersion || deviceMetadata.calibrationVersion === 'unknown') {
      calibrationStatus = 'missing';
      errors.push(createHardwareError(
        HardwareErrorCode.CALIBRATION_MISSING,
        'error',
        'No calibration data found'
      ));
    }
    
    // Validate signal quality
    if (deviceMetadata.signalQuality !== undefined && deviceMetadata.signalQuality < 0.5) {
      warnings.push(createHardwareError(
        HardwareErrorCode.VOLTAGE_UNSTABLE,
        'warning',
        `Signal quality: ${(deviceMetadata.signalQuality * 100).toFixed(0)}%`
      ));
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      deviceHealth: {
        batteryLevel: deviceMetadata.batteryLevel,
        batteryStatus,
        calibrationStatus,
        lastCalibrationDate: deviceMetadata.lastCalibrationDate,
        firmwareVersion: deviceMetadata.firmwareVersion,
        signalQuality: deviceMetadata.signalQuality
      }
    };
  }

  /**
   * Assess conversion quality and confidence
   */
  assessConversionQuality(
    voltageReading: VoltageReading,
    glucoseValue: number,
    calibrationAge: number,
    deviceHealth: DeviceMetadataValidation['deviceHealth']
  ): ConversionQualityAssessment {
    const warnings: HardwareError[] = [];
    const recommendations: string[] = [];
    
    // Calculate voltage stability score (0-1)
    let voltageStability = 1.0;
    if (voltageReading.voltageValue < 100 || voltageReading.voltageValue > 3500) {
      voltageStability = 0.6;
      warnings.push(createHardwareError(
        HardwareErrorCode.VOLTAGE_UNSTABLE,
        'warning',
        `Voltage at edge of range: ${voltageReading.voltageValue}mV`
      ));
    }
    
    // Calculate calibration age score (0-1)
    let calibrationAgeScore = 1.0;
    if (calibrationAge > 30) {
      calibrationAgeScore = Math.max(0.3, 1.0 - (calibrationAge - 30) / 60);
      recommendations.push('Consider recalibrating your device for improved accuracy');
    }
    
    // Calculate device health score (0-1)
    let deviceHealthScore = 1.0;
    if (deviceHealth.batteryStatus === 'low') {
      deviceHealthScore *= 0.8;
      recommendations.push('Charge your device soon to maintain optimal performance');
    } else if (deviceHealth.batteryStatus === 'critical') {
      deviceHealthScore *= 0.5;
    }
    
    if (deviceHealth.signalQuality !== undefined && deviceHealth.signalQuality < 0.7) {
      deviceHealthScore *= 0.7;
      recommendations.push('Ensure device is on a stable surface during testing');
    }
    
    // Calculate sample quality score (0-1)
    let sampleQuality = 1.0;
    if (glucoseValue < 30 || glucoseValue > 400) {
      sampleQuality = 0.5;
      warnings.push(createHardwareError(
        HardwareErrorCode.GLUCOSE_OUT_OF_RANGE,
        'warning',
        `Glucose value: ${glucoseValue} mg/dL`
      ));
    } else if (glucoseValue < 40 || glucoseValue > 300) {
      sampleQuality = 0.7;
    }
    
    // Calculate overall confidence (weighted average)
    const confidence = (
      voltageStability * 0.3 +
      calibrationAgeScore * 0.2 +
      deviceHealthScore * 0.2 +
      sampleQuality * 0.3
    );
    
    // Calculate quality score (0-100)
    const qualityScore = Math.round(confidence * 100);
    
    // Add low confidence warning if needed
    if (confidence < 0.7) {
      warnings.push(createHardwareError(
        HardwareErrorCode.LOW_CONVERSION_CONFIDENCE,
        'warning',
        `Confidence: ${(confidence * 100).toFixed(0)}%`
      ));
      recommendations.push('Consider retaking the test for a more reliable reading');
    }
    
    return {
      confidence,
      qualityScore,
      factors: {
        voltageStability,
        calibrationAge: calibrationAgeScore,
        deviceHealth: deviceHealthScore,
        sampleQuality
      },
      warnings,
      recommendations
    };
  }

  /**
   * Enhanced error handling for conversion failures
   */
  async handleConversionError(
    voltageReading: VoltageReading, 
    error: Error | HardwareError,
    context?: string
  ): Promise<void> {
    const errorId = uuidv4();
    
    let errorCode: string;
    let errorMessage: string;
    let recoveryInstructions: string | null = null;
    
    if ('code' in error && 'recoveryInstructions' in error) {
      // It's a HardwareError
      const hwError = error as HardwareError;
      errorCode = hwError.code;
      errorMessage = hwError.message;
      recoveryInstructions = JSON.stringify(hwError.recoveryInstructions);
    } else {
      // It's a regular Error
      errorCode = HardwareErrorCode.CONVERSION_FAILED;
      errorMessage = error.message;
    }
    
    await this.db.run(`
      INSERT INTO conversion_errors (
        id, device_id, pet_id, voltage_value, error_code, error_message, 
        error_type, recovery_instructions, context, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      errorId,
      voltageReading.deviceId,
      voltageReading.petId,
      voltageReading.voltageValue,
      errorCode,
      errorMessage,
      error.constructor.name,
      recoveryInstructions,
      context || null,
      new Date().toISOString()
    ]);
    
    console.error(`Conversion error ${errorId} [${errorCode}]:`, errorMessage, context || '');
  }

  // Batch processing for historical sync
  async processBatchVoltageReadings(
    userId: string,
    deviceId: string,
    petId: string,
    readings: Array<{
      voltageValue: number;
      timestamp: Date;
      deviceCalibrationVersion: string;
      sequenceNumber?: number;
      reagentBatchId?: string;
    }>,
    syncTimestamp: Date
  ): Promise<{
    syncId: string;
    totalReceived: number;
    successfullyProcessed: number;
    duplicatesSkipped: number;
    validationFailures: number;
    processingErrors: number;
    results: Array<{
      sequenceNumber?: number;
      timestamp: Date;
      voltageValue: number;
      status: 'processed' | 'duplicate' | 'validation_failed' | 'processing_error';
      glucoseValue?: number;
      conversionId?: string;
      errorMessage?: string;
    }>;
    syncTimestamp: Date;
  }> {
    const syncId = uuidv4();
    const results: Array<{
      sequenceNumber?: number;
      timestamp: Date;
      voltageValue: number;
      status: 'processed' | 'duplicate' | 'validation_failed' | 'processing_error';
      glucoseValue?: number;
      conversionId?: string;
      errorMessage?: string;
    }> = [];

    let successfullyProcessed = 0;
    let duplicatesSkipped = 0;
    let validationFailures = 0;
    let processingErrors = 0;

    // Sort readings by timestamp to process in chronological order
    const sortedReadings = [...readings].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    // Process each reading independently
    for (const reading of sortedReadings) {
      try {
        // Check for duplicate
        const isDuplicate = await this.checkDuplicate(deviceId, reading.timestamp, reading.voltageValue);
        
        if (isDuplicate) {
          duplicatesSkipped++;
          results.push({
            sequenceNumber: reading.sequenceNumber,
            timestamp: reading.timestamp,
            voltageValue: reading.voltageValue,
            status: 'duplicate',
            errorMessage: 'Reading already exists in the system'
          });
          continue;
        }

        // Create voltage reading object
        const voltageReading: VoltageReading = {
          deviceId,
          petId,
          voltageValue: reading.voltageValue,
          timestamp: reading.timestamp,
          deviceCalibrationVersion: reading.deviceCalibrationVersion,
          reagentBatchId: reading.reagentBatchId
        };

        // Validate voltage reading
        const validation = validateVoltageRange(reading.voltageValue);
        if (!validation.isPhysiological) {
          validationFailures++;
          results.push({
            sequenceNumber: reading.sequenceNumber,
            timestamp: reading.timestamp,
            voltageValue: reading.voltageValue,
            status: 'validation_failed',
            errorMessage: 'Voltage value outside physiological range'
          });
          continue;
        }

        // Create MQTT message format for processing
        const mqttMessage = {
          messageId: `batch_${syncId}_${reading.sequenceNumber || Date.now()}`,
          deviceId,
          petId,
          userId,
          voltageValue: reading.voltageValue,
          timestamp: reading.timestamp.toISOString(),
          deviceCalibrationVersion: reading.deviceCalibrationVersion,
          reagentBatchId: reading.reagentBatchId,
          batteryLevel: undefined
        };

        // Process the voltage reading
        const testResult = await this.processVoltageReading(voltageReading, mqttMessage);

        if (testResult.processingStatus === 'processed') {
          successfullyProcessed++;
          results.push({
            sequenceNumber: reading.sequenceNumber,
            timestamp: reading.timestamp,
            voltageValue: reading.voltageValue,
            status: 'processed',
            glucoseValue: testResult.glucoseValue,
            conversionId: testResult.id
          });
        } else {
          processingErrors++;
          results.push({
            sequenceNumber: reading.sequenceNumber,
            timestamp: reading.timestamp,
            voltageValue: reading.voltageValue,
            status: 'processing_error',
            errorMessage: 'Failed to process voltage reading'
          });
        }

      } catch (error) {
        processingErrors++;
        results.push({
          sequenceNumber: reading.sequenceNumber,
          timestamp: reading.timestamp,
          voltageValue: reading.voltageValue,
          status: 'processing_error',
          errorMessage: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    // Store sync history
    await this.storeSyncHistory({
      id: syncId,
      deviceId,
      petId,
      userId,
      syncTimestamp,
      readingsReceived: readings.length,
      readingsProcessed: successfullyProcessed,
      duplicatesSkipped,
      validationFailures,
      processingErrors
    });

    return {
      syncId,
      totalReceived: readings.length,
      successfullyProcessed,
      duplicatesSkipped,
      validationFailures,
      processingErrors,
      results,
      syncTimestamp
    };
  }

  private async checkDuplicate(deviceId: string, timestamp: Date, voltageValue: number): Promise<boolean> {
    const existing = await this.db.get(`
      SELECT id FROM voltage_readings 
      WHERE device_id = ? AND timestamp = ? AND voltage_value = ?
    `, [deviceId, timestamp.toISOString(), voltageValue]);
    
    return !!existing;
  }

  private async storeSyncHistory(syncHistory: {
    id: string;
    deviceId: string;
    petId: string;
    userId: string;
    syncTimestamp: Date;
    readingsReceived: number;
    readingsProcessed: number;
    duplicatesSkipped: number;
    validationFailures: number;
    processingErrors: number;
  }): Promise<void> {
    await this.db.run(`
      INSERT INTO sync_history (
        id, device_id, pet_id, user_id, sync_timestamp,
        readings_received, readings_processed, duplicates_skipped,
        validation_failures, processing_errors, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      syncHistory.id,
      syncHistory.deviceId,
      syncHistory.petId,
      syncHistory.userId,
      syncHistory.syncTimestamp.toISOString(),
      syncHistory.readingsReceived,
      syncHistory.readingsProcessed,
      syncHistory.duplicatesSkipped,
      syncHistory.validationFailures,
      syncHistory.processingErrors,
      new Date().toISOString()
    ]);
  }
}
