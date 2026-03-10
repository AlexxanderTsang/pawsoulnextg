/**
 * Conversion Metadata Types
 * Tracks detailed information about glucose conversions
 */

export interface ConversionMetadata {
  conversionId: string;
  voltageReadingId: string;
  deviceInfo: {
    deviceId: string;
    deviceType: string;
    calibrationVersion: string;
    batteryLevel?: number;
    signalQuality?: number;
  };
  calibrationData: {
    slope: number;
    intercept: number;
    temperatureCorrection: number;
    calibrationDate?: Date;
    calibrationSource: string;
  };
  conversionProcess: {
    algorithm: string;
    processingTime: number; // milliseconds
    confidence: number;
    validationChecks: string[];
    warnings: string[];
  };
  qualityMetrics: {
    voltageStability: number;
    noiseLevel?: number;
    temperatureCompensation: boolean;
  };
  timestamp: Date;
}

export interface ConversionAuditLog {
  id: string;
  conversionId: string;
  step: string;
  input: any;
  output: any;
  duration: number;
  success: boolean;
  errorMessage?: string;
  timestamp: Date;
}