/**
 * Voltage Reading Validation Utilities
 */

import { VoltageReading, VoltageValidationResult, VOLTAGE_VALIDATION_RANGES } from '@/types/voltage';

export function validateVoltageReading(reading: VoltageReading): VoltageValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check required fields
  VOLTAGE_VALIDATION_RANGES.REQUIRED_FIELDS.forEach(field => {
    if (!reading[field as keyof VoltageReading]) {
      errors.push(`Missing required field: ${field}`);
    }
  });

  // Validate voltage value range
  if (typeof reading.voltageValue !== 'number') {
    errors.push('Voltage value must be a number');
  } else {
    if (reading.voltageValue < VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE) {
      errors.push(`Voltage value ${reading.voltageValue}mV is below minimum ${VOLTAGE_VALIDATION_RANGES.MIN_VOLTAGE}mV`);
    }
    if (reading.voltageValue > VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE) {
      errors.push(`Voltage value ${reading.voltageValue}mV exceeds maximum ${VOLTAGE_VALIDATION_RANGES.MAX_VOLTAGE}mV`);
    }
  }

  // Validate device ID format
  if (reading.deviceId && !isValidDeviceId(reading.deviceId)) {
    errors.push('Invalid device ID format');
  }

  // Validate pet ID format
  if (reading.petId && !isValidPetId(reading.petId)) {
    errors.push('Invalid pet ID format');
  }

  // Validate timestamp
  if (reading.timestamp) {
    const now = new Date();
    const readingTime = new Date(reading.timestamp);
    
    if (isNaN(readingTime.getTime())) {
      errors.push('Invalid timestamp format');
    } else {
      // Check if timestamp is too far in the future (more than 1 hour)
      if (readingTime.getTime() > now.getTime() + (60 * 60 * 1000)) {
        warnings.push('Timestamp is in the future');
      }
      
      // Check if timestamp is too old (more than 24 hours)
      if (readingTime.getTime() < now.getTime() - (24 * 60 * 60 * 1000)) {
        warnings.push('Timestamp is more than 24 hours old');
      }
    }
  }

  // Validate calibration version
  if (reading.deviceCalibrationVersion && !isValidCalibrationVersion(reading.deviceCalibrationVersion)) {
    warnings.push('Unrecognized calibration version');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

function isValidDeviceId(deviceId: string): boolean {
  // Device ID should be alphanumeric with hyphens, 8-32 characters
  const deviceIdRegex = /^[a-zA-Z0-9-]{8,32}$/;
  return deviceIdRegex.test(deviceId);
}

function isValidPetId(petId: string): boolean {
  // Pet ID should be UUID format or alphanumeric, 8-36 characters
  const petIdRegex = /^[a-zA-Z0-9-]{8,36}$/;
  return petIdRegex.test(petId);
}

function isValidCalibrationVersion(version: string): boolean {
  // Semantic version format: x.y.z
  const versionRegex = /^\d+\.\d+\.\d+$/;
  return versionRegex.test(version);
}

export function validateVoltageRange(voltage: number): { isPhysiological: boolean; reason?: string } {
  // Physiological glucose ranges typically correspond to voltage ranges
  // These are approximate ranges based on typical glucose sensor characteristics
  
  if (voltage < 50) {
    return { isPhysiological: false, reason: 'Voltage too low - may indicate sensor error' };
  }
  
  if (voltage > 4000) {
    return { isPhysiological: false, reason: 'Voltage too high - may indicate sensor saturation' };
  }
  
  return { isPhysiological: true };
}