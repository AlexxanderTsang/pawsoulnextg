/**
 * Performance Monitoring Service
 * Tracks response times, latency, and system health metrics
 */

export interface PerformanceMetric {
  operation: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  success: boolean;
  metadata?: Record<string, any>;
}

export interface SystemHealthMetrics {
  apiResponseTime: {
    average: number;
    p50: number;
    p95: number;
    p99: number;
  };
  errorRate: number;
  hardwareConnectivityRate: number;
  glucoseConversionSuccessRate: number;
  activeOperations: number;
  totalOperations: number;
  timestamp: Date;
}

export interface OperationMetrics {
  voltageConversion: {
    count: number;
    successCount: number;
    failureCount: number;
    averageLatency: number;
    p95Latency: number;
  };
  glucoseAnalysis: {
    count: number;
    successCount: number;
    failureCount: number;
    averageLatency: number;
    p95Latency: number;
  };
  wellnessScore: {
    count: number;
    successCount: number;
    failureCount: number;
    averageLatency: number;
    p95Latency: number;
  };
  hardwareCommunication: {
    count: number;
    successCount: number;
    failureCount: number;
    averageLatency: number;
    p95Latency: number;
  };
}

class PerformanceMonitor {
  private metrics: PerformanceMetric[] = [];
  private maxMetricsInMemory = 10000;
  private activeOperations = new Map<string, PerformanceMetric>();

  /**
   * Start tracking an operation
   */
  startOperation(operationId: string, operation: string, metadata?: Record<string, any>): void {
    const metric: PerformanceMetric = {
      operation,
      startTime: Date.now(),
      success: false,
      metadata
    };
    
    this.activeOperations.set(operationId, metric);
  }

  /**
   * End tracking an operation
   */
  endOperation(operationId: string, success: boolean, metadata?: Record<string, any>): void {
    const metric = this.activeOperations.get(operationId);
    
    if (!metric) {
      console.warn(`Performance metric not found for operation: ${operationId}`);
      return;
    }
    
    metric.endTime = Date.now();
    metric.duration = metric.endTime - metric.startTime;
    metric.success = success;
    
    if (metadata) {
      metric.metadata = { ...metric.metadata, ...metadata };
    }
    
    // Move to completed metrics
    this.metrics.push(metric);
    this.activeOperations.delete(operationId);
    
    // Manage memory
    if (this.metrics.length > this.maxMetricsInMemory) {
      this.metrics.shift();
    }
  }

  /**
   * Track a complete operation (start and end in one call)
   */
  trackOperation(operation: string, duration: number, success: boolean, metadata?: Record<string, any>): void {
    const metric: PerformanceMetric = {
      operation,
      startTime: Date.now() - duration,
      endTime: Date.now(),
      duration,
      success,
      metadata
    };
    
    this.metrics.push(metric);
    
    // Manage memory
    if (this.metrics.length > this.maxMetricsInMemory) {
      this.metrics.shift();
    }
  }

  /**
   * Get system health metrics
   */
  getSystemHealthMetrics(): SystemHealthMetrics {
    const recentMetrics = this.getRecentMetrics(5 * 60 * 1000); // Last 5 minutes
    
    if (recentMetrics.length === 0) {
      return {
        apiResponseTime: { average: 0, p50: 0, p95: 0, p99: 0 },
        errorRate: 0,
        hardwareConnectivityRate: 0,
        glucoseConversionSuccessRate: 0,
        activeOperations: this.activeOperations.size,
        totalOperations: 0,
        timestamp: new Date()
      };
    }
    
    // Calculate response times
    const durations = recentMetrics
      .filter(m => m.duration !== undefined)
      .map(m => m.duration!)
      .sort((a, b) => a - b);
    
    const average = durations.reduce((sum, d) => sum + d, 0) / durations.length;
    const p50 = this.calculatePercentile(durations, 50);
    const p95 = this.calculatePercentile(durations, 95);
    const p99 = this.calculatePercentile(durations, 99);
    
    // Calculate error rate
    const totalOps = recentMetrics.length;
    const failedOps = recentMetrics.filter(m => !m.success).length;
    const errorRate = totalOps > 0 ? (failedOps / totalOps) * 100 : 0;
    
    // Calculate hardware connectivity rate
    const hardwareOps = recentMetrics.filter(m => m.operation === 'hardware_communication');
    const successfulHardwareOps = hardwareOps.filter(m => m.success).length;
    const hardwareConnectivityRate = hardwareOps.length > 0 
      ? (successfulHardwareOps / hardwareOps.length) * 100 
      : 100;
    
    // Calculate glucose conversion success rate
    const conversionOps = recentMetrics.filter(m => m.operation === 'voltage_conversion');
    const successfulConversions = conversionOps.filter(m => m.success).length;
    const glucoseConversionSuccessRate = conversionOps.length > 0
      ? (successfulConversions / conversionOps.length) * 100
      : 100;
    
    return {
      apiResponseTime: {
        average: Math.round(average),
        p50: Math.round(p50),
        p95: Math.round(p95),
        p99: Math.round(p99)
      },
      errorRate: Math.round(errorRate * 100) / 100,
      hardwareConnectivityRate: Math.round(hardwareConnectivityRate * 100) / 100,
      glucoseConversionSuccessRate: Math.round(glucoseConversionSuccessRate * 100) / 100,
      activeOperations: this.activeOperations.size,
      totalOperations: totalOps,
      timestamp: new Date()
    };
  }

  /**
   * Get detailed operation metrics
   */
  getOperationMetrics(): OperationMetrics {
    const recentMetrics = this.getRecentMetrics(5 * 60 * 1000); // Last 5 minutes
    
    return {
      voltageConversion: this.calculateOperationStats(
        recentMetrics.filter(m => m.operation === 'voltage_conversion')
      ),
      glucoseAnalysis: this.calculateOperationStats(
        recentMetrics.filter(m => m.operation === 'glucose_analysis')
      ),
      wellnessScore: this.calculateOperationStats(
        recentMetrics.filter(m => m.operation === 'wellness_score')
      ),
      hardwareCommunication: this.calculateOperationStats(
        recentMetrics.filter(m => m.operation === 'hardware_communication')
      )
    };
  }

  /**
   * Get metrics for a specific operation type
   */
  getMetricsByOperation(operation: string, limit?: number): PerformanceMetric[] {
    const filtered = this.metrics.filter(m => m.operation === operation);
    return limit ? filtered.slice(-limit) : filtered;
  }

  /**
   * Get metrics within a time range
   */
  getMetricsByTimeRange(startTime: Date, endTime: Date): PerformanceMetric[] {
    return this.metrics.filter(
      m => m.startTime >= startTime.getTime() && m.startTime <= endTime.getTime()
    );
  }

  /**
   * Get recent metrics (last N milliseconds)
   */
  getRecentMetrics(milliseconds: number): PerformanceMetric[] {
    const cutoff = Date.now() - milliseconds;
    return this.metrics.filter(m => m.startTime >= cutoff);
  }

  /**
   * Get all metrics
   */
  getAllMetrics(limit?: number): PerformanceMetric[] {
    return limit ? this.metrics.slice(-limit) : [...this.metrics];
  }

  /**
   * Clear all metrics
   */
  clearMetrics(): void {
    this.metrics = [];
    this.activeOperations.clear();
  }

  /**
   * Calculate percentile from sorted array
   */
  private calculatePercentile(sortedValues: number[], percentile: number): number {
    if (sortedValues.length === 0) return 0;
    
    const index = Math.ceil((percentile / 100) * sortedValues.length) - 1;
    return sortedValues[Math.max(0, index)];
  }

  /**
   * Calculate statistics for a set of operations
   */
  private calculateOperationStats(operations: PerformanceMetric[]): {
    count: number;
    successCount: number;
    failureCount: number;
    averageLatency: number;
    p95Latency: number;
  } {
    if (operations.length === 0) {
      return {
        count: 0,
        successCount: 0,
        failureCount: 0,
        averageLatency: 0,
        p95Latency: 0
      };
    }
    
    const successCount = operations.filter(o => o.success).length;
    const failureCount = operations.length - successCount;
    
    const durations = operations
      .filter(o => o.duration !== undefined)
      .map(o => o.duration!)
      .sort((a, b) => a - b);
    
    const averageLatency = durations.length > 0
      ? durations.reduce((sum, d) => sum + d, 0) / durations.length
      : 0;
    
    const p95Latency = this.calculatePercentile(durations, 95);
    
    return {
      count: operations.length,
      successCount,
      failureCount,
      averageLatency: Math.round(averageLatency),
      p95Latency: Math.round(p95Latency)
    };
  }

  /**
   * Get performance summary for logging
   */
  getPerformanceSummary(): string {
    const health = this.getSystemHealthMetrics();
    const ops = this.getOperationMetrics();
    
    return `
Performance Summary:
- API Response Time: avg=${health.apiResponseTime.average}ms, p95=${health.apiResponseTime.p95}ms
- Error Rate: ${health.errorRate}%
- Hardware Connectivity: ${health.hardwareConnectivityRate}%
- Glucose Conversion Success: ${health.glucoseConversionSuccessRate}%
- Active Operations: ${health.activeOperations}
- Total Operations (5min): ${health.totalOperations}

Operation Metrics:
- Voltage Conversion: ${ops.voltageConversion.count} ops, ${ops.voltageConversion.averageLatency}ms avg
- Glucose Analysis: ${ops.glucoseAnalysis.count} ops, ${ops.glucoseAnalysis.averageLatency}ms avg
- Wellness Score: ${ops.wellnessScore.count} ops, ${ops.wellnessScore.averageLatency}ms avg
- Hardware Comm: ${ops.hardwareCommunication.count} ops, ${ops.hardwareCommunication.averageLatency}ms avg
    `.trim();
  }
}

// Singleton instance
export const performanceMonitor = new PerformanceMonitor();
