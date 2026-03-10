/**
 * Comprehensive logging service for hardware and glucose processing
 * Provides structured logging with decision inputs and reasoning chains
 */

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR'
}

export enum LogCategory {
  VOLTAGE_CONVERSION = 'VOLTAGE_CONVERSION',
  GLUCOSE_ANALYSIS = 'GLUCOSE_ANALYSIS',
  WELLNESS_SCORE = 'WELLNESS_SCORE',
  HARDWARE_COMMUNICATION = 'HARDWARE_COMMUNICATION',
  GOAL_TRACKING = 'GOAL_TRACKING',
  BEHAVIORAL_CONTEXT = 'BEHAVIORAL_CONTEXT',
  SYSTEM = 'SYSTEM'
}

export interface LogEntry {
  timestamp: Date;
  level: LogLevel;
  category: LogCategory;
  message: string;
  metadata?: Record<string, any>;
  decisionInputs?: Record<string, any>;
  reasoningChain?: string[];
  errorDetails?: {
    code?: string;
    stack?: string;
  };
}

export interface VoltageConversionLogData {
  deviceId: string;
  petId: string;
  voltageValue: number;
  calibrationSource: 'reagent_batch' | 'device_default';
  calibrationFactors: {
    slope: number;
    intercept: number;
    temperatureCorrection: number;
  };
  glucoseValue?: number;
  conversionConfidence?: number;
  validationStatus?: string;
  processingTimeMs?: number;
}

export interface WellnessScoreLogData {
  petId: string;
  overallScore: number;
  components: {
    glucoseStability: number;
    activityLevel: string;
    moodIndicator: string;
    goalProgress: number;
  };
  decisionInputs: {
    recentGlucoseReadings: number[];
    behavioralIndicators: any[];
    goalAchievements: any[];
  };
  reasoningChain: string[];
  calculationTimeMs?: number;
}

export interface HardwareCommunicationLogData {
  deviceId: string;
  topic: string;
  messageType: 'voltage_reading' | 'device_status' | 'glucose_result';
  success: boolean;
  latencyMs?: number;
  errorCode?: string;
  errorMessage?: string;
}

class Logger {
  private logs: LogEntry[] = [];
  private maxLogsInMemory = 1000;

  /**
   * Log voltage conversion operation with detailed metadata
   */
  logVoltageConversion(
    level: LogLevel,
    message: string,
    data: VoltageConversionLogData
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.VOLTAGE_CONVERSION,
      message,
      metadata: {
        deviceId: data.deviceId,
        petId: data.petId,
        voltageValue: data.voltageValue,
        glucoseValue: data.glucoseValue,
        processingTimeMs: data.processingTimeMs
      },
      decisionInputs: {
        calibrationSource: data.calibrationSource,
        calibrationFactors: data.calibrationFactors,
        validationStatus: data.validationStatus
      }
    };

    this.addLog(entry);
  }

  /**
   * Log wellness score calculation with reasoning chain
   */
  logWellnessScore(
    level: LogLevel,
    message: string,
    data: WellnessScoreLogData
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.WELLNESS_SCORE,
      message,
      metadata: {
        petId: data.petId,
        overallScore: data.overallScore,
        components: data.components,
        calculationTimeMs: data.calculationTimeMs
      },
      decisionInputs: data.decisionInputs,
      reasoningChain: data.reasoningChain
    };

    this.addLog(entry);
  }

  /**
   * Log hardware communication events with latency tracking
   */
  logHardwareCommunication(
    level: LogLevel,
    message: string,
    data: HardwareCommunicationLogData
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.HARDWARE_COMMUNICATION,
      message,
      metadata: {
        deviceId: data.deviceId,
        topic: data.topic,
        messageType: data.messageType,
        success: data.success,
        latencyMs: data.latencyMs
      },
      errorDetails: data.errorCode ? {
        code: data.errorCode,
        stack: data.errorMessage
      } : undefined
    };

    this.addLog(entry);
  }

  /**
   * Log glucose analysis with AI interpretation details
   */
  logGlucoseAnalysis(
    level: LogLevel,
    message: string,
    metadata: Record<string, any>,
    decisionInputs?: Record<string, any>,
    reasoningChain?: string[]
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.GLUCOSE_ANALYSIS,
      message,
      metadata,
      decisionInputs,
      reasoningChain
    };

    this.addLog(entry);
  }

  /**
   * Log goal tracking operations
   */
  logGoalTracking(
    level: LogLevel,
    message: string,
    metadata: Record<string, any>,
    decisionInputs?: Record<string, any>
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.GOAL_TRACKING,
      message,
      metadata,
      decisionInputs
    };

    this.addLog(entry);
  }

  /**
   * Log behavioral context processing
   */
  logBehavioralContext(
    level: LogLevel,
    message: string,
    metadata: Record<string, any>,
    reasoningChain?: string[]
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.BEHAVIORAL_CONTEXT,
      message,
      metadata,
      reasoningChain
    };

    this.addLog(entry);
  }

  /**
   * Log system-level events
   */
  logSystem(
    level: LogLevel,
    message: string,
    metadata?: Record<string, any>
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      category: LogCategory.SYSTEM,
      message,
      metadata
    };

    this.addLog(entry);
  }

  /**
   * Log error with full details
   */
  logError(
    category: LogCategory,
    message: string,
    error: Error,
    metadata?: Record<string, any>
  ): void {
    const entry: LogEntry = {
      timestamp: new Date(),
      level: LogLevel.ERROR,
      category,
      message,
      metadata,
      errorDetails: {
        code: error.name,
        stack: error.stack
      }
    };

    this.addLog(entry);
  }

  /**
   * Get logs by category
   */
  getLogsByCategory(category: LogCategory, limit?: number): LogEntry[] {
    const filtered = this.logs.filter(log => log.category === category);
    return limit ? filtered.slice(-limit) : filtered;
  }

  /**
   * Get logs by level
   */
  getLogsByLevel(level: LogLevel, limit?: number): LogEntry[] {
    const filtered = this.logs.filter(log => log.level === level);
    return limit ? filtered.slice(-limit) : filtered;
  }

  /**
   * Get logs by time range
   */
  getLogsByTimeRange(startTime: Date, endTime: Date): LogEntry[] {
    return this.logs.filter(
      log => log.timestamp >= startTime && log.timestamp <= endTime
    );
  }

  /**
   * Get all logs
   */
  getAllLogs(limit?: number): LogEntry[] {
    return limit ? this.logs.slice(-limit) : [...this.logs];
  }

  /**
   * Clear all logs
   */
  clearLogs(): void {
    this.logs = [];
  }

  /**
   * Add log entry and manage memory
   */
  private addLog(entry: LogEntry): void {
    // Console output for development
    this.outputToConsole(entry);

    // Add to in-memory storage
    this.logs.push(entry);

    // Manage memory by removing oldest logs
    if (this.logs.length > this.maxLogsInMemory) {
      this.logs.shift();
    }
  }

  /**
   * Output log to console with formatting
   */
  private outputToConsole(entry: LogEntry): void {
    const timestamp = entry.timestamp.toISOString();
    const prefix = `[${timestamp}] [${entry.level}] [${entry.category}]`;
    
    switch (entry.level) {
      case LogLevel.ERROR:
        console.error(prefix, entry.message, entry.metadata || '', entry.errorDetails || '');
        break;
      case LogLevel.WARN:
        console.warn(prefix, entry.message, entry.metadata || '');
        break;
      case LogLevel.DEBUG:
        console.debug(prefix, entry.message, entry.metadata || '');
        break;
      default:
        console.log(prefix, entry.message, entry.metadata || '');
    }

    // Log decision inputs if present
    if (entry.decisionInputs) {
      console.log(`  Decision Inputs:`, entry.decisionInputs);
    }

    // Log reasoning chain if present
    if (entry.reasoningChain && entry.reasoningChain.length > 0) {
      console.log(`  Reasoning Chain:`);
      entry.reasoningChain.forEach((step, index) => {
        console.log(`    ${index + 1}. ${step}`);
      });
    }
  }
}

// Singleton instance
export const logger = new Logger();
