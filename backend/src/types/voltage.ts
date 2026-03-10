/**
 * Voltage Reading Data Models
 * Implements interfaces for hardware communication and glucose conversion
 */

export interface VoltageReading {
  deviceId: string;
  petId: string;
  voltageValue: number; // millivolts
  timestamp: Date;
  deviceCalibrationVersion: string;
  reagentBatchId?: string; // Optional: Specific reagent batch identifier for calibration
}

export interface GlucoseConversion {
  voltageReading: VoltageReading;
  glucoseValue: number; // mg/dL
  conversionConfidence: number; // 0-1
  calibrationFactors: {
    slope: number;
    intercept: number;
    temperatureCorrection: number;
  };
  validationStatus: 'valid' | 'out_of_range' | 'error';
  error?: any; // HardwareError when conversion fails
}

export interface GlucoseTestResult {
  id: string;
  petId: string;
  userId: string;
  originalVoltage: number; // mV
  glucoseValue: number; // mg/dL
  timestamp: Date;
  status: 'normal' | 'slightly_high' | 'high' | 'low';
  processingStatus: 'pending' | 'processed' | 'failed';
  deviceMetadata: {
    deviceId: string;
    calibrationVersion: string;
    reagentBatchId?: string;
    batteryLevel?: number;
  };
  qualityAssessment?: any; // ConversionQualityAssessment
  deviceValidation?: any; // DeviceMetadataValidation
  error?: any; // HardwareError when processing fails
}

export interface MQTTVoltageMessage {
  messageId: string;
  deviceId: string;
  petId: string;
  userId: string;
  voltageValue: number;
  timestamp: string; // ISO string
  deviceCalibrationVersion: string;
  reagentBatchId?: string; // Optional: Specific reagent batch identifier
  batteryLevel?: number;
  signalQuality?: number;
}

export interface VoltageValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

// Voltage reading validation ranges
export const VOLTAGE_VALIDATION_RANGES = {
  MIN_VOLTAGE: 0.1, // mV
  MAX_VOLTAGE: 5000, // mV
  MIN_CALIBRATION_VERSION: '1.0.0',
  REQUIRED_FIELDS: ['deviceId', 'petId', 'voltageValue', 'timestamp', 'deviceCalibrationVersion']
} as const;

// Device calibration factors by device type
export const DEVICE_CALIBRATION_FACTORS = {
  'pawsoul-v1': {
    slope: 0.05,    // More realistic: 0.05 mg/dL per mV
    intercept: 20,   // Baseline glucose level
    temperatureCorrection: 2.0
  },
  'pawsoul-v2': {
    slope: 0.048,   // Slightly different sensitivity
    intercept: 18,   // Slightly different baseline
    temperatureCorrection: 1.5
  }
} as const;

export type DeviceType = keyof typeof DEVICE_CALIBRATION_FACTORS;

// Reagent batch calibration factors
// Allows per-batch calibration adjustments for manufacturing variations
export interface ReagentBatchCalibration {
  batchId: string;
  deviceType: DeviceType;
  slope: number;
  intercept: number;
  temperatureCorrection: number;
  validFrom: Date;
  validUntil?: Date;
  notes?: string; // Optional notes about batch characteristics
  createdAt: Date;
  updatedAt: Date;
}

// Calibration factors resolution priority:
// 1. Reagent batch specific calibration (if reagentBatchId provided)
// 2. Device type default calibration
export interface CalibrationFactors {
  slope: number;
  intercept: number;
  temperatureCorrection: number;
  source: 'reagent_batch' | 'device_default';
  batchId?: string;
}

// Historical sync types
export interface HistoricalVoltageReading {
  deviceId: string;
  petId: string;
  voltageValue: number; // millivolts
  timestamp: Date; // Original timestamp from device
  deviceCalibrationVersion: string;
  reagentBatchId?: string; // Optional: Specific reagent batch identifier
  sequenceNumber?: number; // Optional sequence number from device
}

export interface BatchSyncRequest {
  userId: string;
  deviceId: string;
  petId: string;
  readings: HistoricalVoltageReading[];
  syncTimestamp: Date; // When sync was initiated
}

export interface ReadingProcessingResult {
  sequenceNumber?: number;
  timestamp: Date;
  voltageValue: number;
  status: 'processed' | 'duplicate' | 'validation_failed' | 'processing_error';
  glucoseValue?: number;
  conversionId?: string;
  errorMessage?: string;
}

export interface BatchSyncResult {
  syncId: string;
  totalReceived: number;
  successfullyProcessed: number;
  duplicatesSkipped: number;
  validationFailures: number;
  processingErrors: number;
  results: ReadingProcessingResult[];
  syncTimestamp: Date;
}

export interface SyncHistory {
  id: string;
  deviceId: string;
  petId: string;
  userId: string;
  syncTimestamp: Date;
  readingsProcessed: number;
  duplicatesSkipped: number;
  errors: number;
}