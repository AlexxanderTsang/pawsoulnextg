/**
 * Hardware Communication Error Types and Codes
 * Provides specific error codes and recovery instructions for hardware failures
 */

export enum HardwareErrorCode {
  // Voltage Reading Errors (1xxx)
  VOLTAGE_OUT_OF_RANGE = 'HW1001',
  VOLTAGE_TOO_LOW = 'HW1002',
  VOLTAGE_TOO_HIGH = 'HW1003',
  VOLTAGE_UNSTABLE = 'HW1004',
  
  // Conversion Errors (2xxx)
  CONVERSION_FAILED = 'HW2001',
  CALIBRATION_MISSING = 'HW2002',
  CALIBRATION_EXPIRED = 'HW2003',
  CALIBRATION_INVALID = 'HW2004',
  GLUCOSE_OUT_OF_RANGE = 'HW2005',
  LOW_CONVERSION_CONFIDENCE = 'HW2006',
  
  // Device Errors (3xxx)
  DEVICE_NOT_FOUND = 'HW3001',
  DEVICE_DISCONNECTED = 'HW3002',
  DEVICE_LOW_BATTERY = 'HW3003',
  DEVICE_CALIBRATION_REQUIRED = 'HW3004',
  DEVICE_FIRMWARE_OUTDATED = 'HW3005',
  
  // Communication Errors (4xxx)
  MQTT_CONNECTION_FAILED = 'HW4001',
  MQTT_TIMEOUT = 'HW4002',
  MESSAGE_VALIDATION_FAILED = 'HW4003',
  DUPLICATE_MESSAGE = 'HW4004',
  
  // Data Quality Errors (5xxx)
  INSUFFICIENT_SAMPLE = 'HW5001',
  CONTAMINATED_SAMPLE = 'HW5002',
  EXPIRED_REAGENT = 'HW5003',
  TEMPERATURE_OUT_OF_RANGE = 'HW5004',
}

export interface HardwareError {
  code: HardwareErrorCode;
  message: string;
  severity: 'critical' | 'error' | 'warning';
  recoverable: boolean;
  recoveryInstructions: RecoveryInstructions;
  technicalDetails?: string;
  timestamp: Date;
}

export interface RecoveryInstructions {
  userMessage: string; // Pet-friendly message for the user
  actionSteps: string[]; // Specific steps to resolve the issue
  retryable: boolean; // Whether the operation can be retried
  estimatedRecoveryTime?: string; // How long recovery might take
  supportContact?: boolean; // Whether user should contact support
}

export interface DeviceMetadataValidation {
  isValid: boolean;
  errors: HardwareError[];
  warnings: HardwareError[];
  deviceHealth: {
    batteryLevel?: number;
    batteryStatus: 'good' | 'low' | 'critical' | 'unknown';
    calibrationStatus: 'valid' | 'expired' | 'missing' | 'unknown';
    lastCalibrationDate?: Date;
    firmwareVersion?: string;
    signalQuality?: number;
  };
}

export interface ConversionQualityAssessment {
  confidence: number; // 0-1
  qualityScore: number; // 0-100
  factors: {
    voltageStability: number;
    calibrationAge: number;
    deviceHealth: number;
    sampleQuality: number;
  };
  warnings: HardwareError[];
  recommendations: string[];
}

// Error code to recovery instructions mapping
export const ERROR_RECOVERY_MAP: Record<HardwareErrorCode, RecoveryInstructions> = {
  [HardwareErrorCode.VOLTAGE_OUT_OF_RANGE]: {
    userMessage: "The glucose reading couldn't be processed because the sensor reading was outside the normal range.",
    actionSteps: [
      "Clean the sensor tip with the provided cleaning solution",
      "Wait 30 seconds for the sensor to stabilize",
      "Try taking another reading",
      "If the problem persists, the sensor may need replacement"
    ],
    retryable: true,
    estimatedRecoveryTime: "1-2 minutes"
  },
  
  [HardwareErrorCode.VOLTAGE_TOO_LOW]: {
    userMessage: "The sensor reading was too low. This might mean there wasn't enough saliva on the test strip.",
    actionSteps: [
      "Ensure your pet's mouth is moist (not immediately after drinking water)",
      "Collect a fresh saliva sample",
      "Make sure the test strip is fully saturated",
      "Try the test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.VOLTAGE_TOO_HIGH]: {
    userMessage: "The sensor reading was too high. The sensor might be saturated or contaminated.",
    actionSteps: [
      "Use a new test strip",
      "Clean the sensor tip",
      "Ensure the sample is fresh saliva (not food or water)",
      "Try the test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.VOLTAGE_UNSTABLE]: {
    userMessage: "The sensor reading was unstable. This can happen if the device moved during testing.",
    actionSteps: [
      "Place the device on a stable surface",
      "Keep your pet calm and still during the test",
      "Wait for the full test duration (10 minutes)",
      "Try the test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "10-12 minutes"
  },
  
  [HardwareErrorCode.CONVERSION_FAILED]: {
    userMessage: "We couldn't convert the sensor reading to a glucose value. This is a technical issue.",
    actionSteps: [
      "Try the test again",
      "If the problem persists, restart the app",
      "Check for app updates",
      "Contact support if the issue continues"
    ],
    retryable: true,
    supportContact: true
  },
  
  [HardwareErrorCode.CALIBRATION_MISSING]: {
    userMessage: "The device needs to be calibrated before it can take accurate readings.",
    actionSteps: [
      "Go to Settings > Device Calibration",
      "Follow the calibration instructions",
      "This takes about 5 minutes",
      "Then try your test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "5-7 minutes"
  },
  
  [HardwareErrorCode.CALIBRATION_EXPIRED]: {
    userMessage: "The device calibration has expired and needs to be updated for accurate readings.",
    actionSteps: [
      "Go to Settings > Device Calibration",
      "Run a new calibration",
      "Calibration should be done monthly for best accuracy",
      "Then try your test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "5-7 minutes"
  },
  
  [HardwareErrorCode.CALIBRATION_INVALID]: {
    userMessage: "The device calibration data appears to be corrupted.",
    actionSteps: [
      "Go to Settings > Device Calibration",
      "Delete the current calibration",
      "Run a fresh calibration",
      "Contact support if the problem persists"
    ],
    retryable: true,
    supportContact: true
  },
  
  [HardwareErrorCode.GLUCOSE_OUT_OF_RANGE]: {
    userMessage: "The glucose reading is outside the expected range. This might indicate a health concern.",
    actionSteps: [
      "Take another reading to confirm",
      "Note any recent changes in diet or activity",
      "If readings remain unusual, consult your veterinarian",
      "Keep your pet comfortable and monitor their behavior"
    ],
    retryable: true,
    estimatedRecoveryTime: "10-15 minutes"
  },
  
  [HardwareErrorCode.LOW_CONVERSION_CONFIDENCE]: {
    userMessage: "The glucose reading has low confidence. The result might not be accurate.",
    actionSteps: [
      "Check that the device is clean and dry",
      "Use a fresh test strip",
      "Ensure proper saliva sample collection",
      "Try the test again for a more reliable reading"
    ],
    retryable: true,
    estimatedRecoveryTime: "10-12 minutes"
  },
  
  [HardwareErrorCode.DEVICE_NOT_FOUND]: {
    userMessage: "We can't find your glucose testing device.",
    actionSteps: [
      "Make sure the device is powered on",
      "Check that Bluetooth is enabled on your phone",
      "Move closer to the device (within 10 feet)",
      "Try restarting both the device and the app"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.DEVICE_DISCONNECTED]: {
    userMessage: "The device disconnected during the test.",
    actionSteps: [
      "Check the device battery level",
      "Move closer to the device",
      "Ensure no other apps are using Bluetooth",
      "Reconnect the device and try again"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.DEVICE_LOW_BATTERY]: {
    userMessage: "The device battery is low. Charge it before taking more readings.",
    actionSteps: [
      "Connect the device to its charger",
      "Wait at least 30 minutes for sufficient charge",
      "A full charge takes about 2 hours",
      "You can continue testing once the battery is above 20%"
    ],
    retryable: true,
    estimatedRecoveryTime: "30-120 minutes"
  },
  
  [HardwareErrorCode.DEVICE_CALIBRATION_REQUIRED]: {
    userMessage: "Your device needs calibration to ensure accurate readings.",
    actionSteps: [
      "Go to Settings > Device Calibration",
      "Follow the step-by-step calibration process",
      "You'll need the calibration solution that came with your device",
      "Calibration takes about 5 minutes"
    ],
    retryable: true,
    estimatedRecoveryTime: "5-7 minutes"
  },
  
  [HardwareErrorCode.DEVICE_FIRMWARE_OUTDATED]: {
    userMessage: "Your device firmware needs to be updated for optimal performance.",
    actionSteps: [
      "Go to Settings > Device Settings > Firmware Update",
      "Connect the device to power",
      "Follow the update instructions",
      "Do not disconnect during the update (takes 5-10 minutes)"
    ],
    retryable: true,
    estimatedRecoveryTime: "10-15 minutes"
  },
  
  [HardwareErrorCode.MQTT_CONNECTION_FAILED]: {
    userMessage: "We're having trouble connecting to the cloud service.",
    actionSteps: [
      "Check your internet connection",
      "Try switching between WiFi and cellular data",
      "Restart the app",
      "If the problem persists, try again in a few minutes"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-5 minutes"
  },
  
  [HardwareErrorCode.MQTT_TIMEOUT]: {
    userMessage: "The connection timed out while processing your reading.",
    actionSteps: [
      "Check your internet connection strength",
      "Move to an area with better signal",
      "Try the test again",
      "The reading data is saved and will sync when connection improves"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.MESSAGE_VALIDATION_FAILED]: {
    userMessage: "The test data couldn't be validated. This is a technical issue.",
    actionSteps: [
      "Try the test again",
      "Make sure you're using the latest app version",
      "Restart the app if the problem continues",
      "Contact support if the issue persists"
    ],
    retryable: true,
    supportContact: true
  },
  
  [HardwareErrorCode.DUPLICATE_MESSAGE]: {
    userMessage: "This reading has already been processed.",
    actionSteps: [
      "Check your test history to see the previous result",
      "If you want a new reading, wait at least 2 hours between tests",
      "This helps ensure accurate trend tracking"
    ],
    retryable: false
  },
  
  [HardwareErrorCode.INSUFFICIENT_SAMPLE]: {
    userMessage: "There wasn't enough saliva on the test strip for an accurate reading.",
    actionSteps: [
      "Use a new test strip",
      "Collect more saliva (the strip should be visibly moist)",
      "Gently swab inside your pet's cheek for 5-10 seconds",
      "Try the test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.CONTAMINATED_SAMPLE]: {
    userMessage: "The sample might be contaminated with food or water.",
    actionSteps: [
      "Wait at least 30 minutes after your pet eats or drinks",
      "Use a new test strip",
      "Collect a fresh saliva sample",
      "Try the test again"
    ],
    retryable: true,
    estimatedRecoveryTime: "30-35 minutes"
  },
  
  [HardwareErrorCode.EXPIRED_REAGENT]: {
    userMessage: "The test strip or reagent has expired.",
    actionSteps: [
      "Check the expiration date on your test strip package",
      "Use test strips from a new, unexpired package",
      "Store test strips in a cool, dry place",
      "Order new test strips if needed"
    ],
    retryable: true,
    estimatedRecoveryTime: "2-3 minutes"
  },
  
  [HardwareErrorCode.TEMPERATURE_OUT_OF_RANGE]: {
    userMessage: "The device temperature is outside the operating range.",
    actionSteps: [
      "Move the device to room temperature (65-85°F / 18-29°C)",
      "Wait 10-15 minutes for the device to adjust",
      "Don't leave the device in direct sunlight or cold areas",
      "Try the test again once the device has stabilized"
    ],
    retryable: true,
    estimatedRecoveryTime: "15-20 minutes"
  }
};

/**
 * Create a hardware error with recovery instructions
 */
export function createHardwareError(
  code: HardwareErrorCode,
  severity: 'critical' | 'error' | 'warning' = 'error',
  technicalDetails?: string
): HardwareError {
  const recovery = ERROR_RECOVERY_MAP[code];
  
  return {
    code,
    message: recovery.userMessage,
    severity,
    recoverable: recovery.retryable,
    recoveryInstructions: recovery,
    technicalDetails,
    timestamp: new Date()
  };
}
