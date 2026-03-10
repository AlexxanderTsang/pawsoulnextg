/**
 * Personal Glucose Baseline Service
 * Establishes and maintains individual pet glucose patterns over time
 */

import { DatabaseService } from './database';
import { PersonalGlucoseBaseline } from '@/types/glucose-analysis';

export class GlucoseBaselineService {
  private db: DatabaseService;
  private readonly MIN_SAMPLES_FOR_BASELINE = 5;
  private readonly RECENT_WEIGHT_FACTOR = 0.7; // Weight recent readings more heavily
  private readonly lookbackDays: number;

  constructor(db: DatabaseService, lookbackDays: number = 30) {
    this.db = db;
    this.lookbackDays = lookbackDays;
  }

  /**
   * Calculate and update personal glucose baseline for a pet
   */
  async updatePersonalBaseline(petId: string): Promise<PersonalGlucoseBaseline> {
    // Get recent glucose readings (configurable lookback period, successful readings only)
    const lookbackDate = new Date(Date.now() - this.lookbackDays * 24 * 60 * 60 * 1000);
    
    const readings = await this.db.all(`
      SELECT glucose_value, timestamp 
      FROM glucose_test_results 
      WHERE pet_id = ? 
        AND processing_status = 'processed'
        AND timestamp >= ?
      ORDER BY timestamp DESC
    `, [petId, lookbackDate.toISOString()]);

    if (readings.length < this.MIN_SAMPLES_FOR_BASELINE) {
      throw new Error(`Insufficient data: need at least ${this.MIN_SAMPLES_FOR_BASELINE} readings to establish baseline`);
    }

    // Calculate weighted average (more recent readings weighted higher)
    const weightedAverage = this.calculateWeightedAverage(readings);
    
    // Calculate standard deviation
    const standardDeviation = this.calculateStandardDeviation(
      readings.map(r => r.glucose_value),
      weightedAverage
    );
    
    // Calculate confidence based on sample size and consistency
    const confidence = this.calculateBaselineConfidence(readings.length, standardDeviation);
    
    const baseline: PersonalGlucoseBaseline = {
      petId,
      averageGlucose: Math.round(weightedAverage * 10) / 10,
      standardDeviation: Math.round(standardDeviation * 10) / 10,
      sampleSize: readings.length,
      lastUpdated: new Date(),
      confidence
    };

    // Store or update baseline
    await this.storeBaseline(baseline);
    
    return baseline;
  }

  /**
   * Calculate weighted average with recent readings prioritized
   */
  private calculateWeightedAverage(readings: any[]): number {
    if (readings.length === 0) return 0;

    let totalWeight = 0;
    let weightedSum = 0;

    readings.forEach((reading, index) => {
      // More recent readings (lower index) get higher weight
      const recencyFactor = Math.exp(-index * 0.05); // Exponential decay
      const weight = this.RECENT_WEIGHT_FACTOR * recencyFactor + (1 - this.RECENT_WEIGHT_FACTOR);
      
      weightedSum += reading.glucose_value * weight;
      totalWeight += weight;
    });

    return weightedSum / totalWeight;
  }

  /**
   * Calculate standard deviation
   */
  private calculateStandardDeviation(values: number[], mean: number): number {
    if (values.length === 0) return 0;

    const squaredDiffs = values.map(value => Math.pow(value - mean, 2));
    const avgSquaredDiff = squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;
    
    return Math.sqrt(avgSquaredDiff);
  }

  /**
   * Calculate confidence in baseline based on sample size and consistency
   */
  private calculateBaselineConfidence(sampleSize: number, standardDeviation: number): number {
    // Base confidence on sample size
    let confidence = 0.5;
    
    if (sampleSize >= 30) {
      confidence = 0.95;
    } else if (sampleSize >= 20) {
      confidence = 0.9;
    } else if (sampleSize >= 10) {
      confidence = 0.8;
    } else if (sampleSize >= 5) {
      confidence = 0.7;
    }
    
    // Adjust confidence based on consistency (lower std dev = higher confidence)
    // Standard deviation > 30 indicates high variability
    if (standardDeviation > 30) {
      confidence *= 0.7;
    } else if (standardDeviation > 20) {
      confidence *= 0.85;
    } else if (standardDeviation < 10) {
      confidence *= 1.1; // Boost confidence for very consistent readings
    }
    
    return Math.min(1.0, Math.max(0.3, confidence));
  }

  /**
   * Store or update baseline in database
   */
  private async storeBaseline(baseline: PersonalGlucoseBaseline): Promise<void> {
    // Check if baseline exists
    const existing = await this.db.get(
      'SELECT pet_id FROM personal_glucose_baselines WHERE pet_id = ?',
      [baseline.petId]
    );

    if (existing) {
      // Update existing baseline
      await this.db.run(`
        UPDATE personal_glucose_baselines 
        SET average_glucose = ?,
            standard_deviation = ?,
            sample_size = ?,
            last_updated = ?,
            confidence = ?
        WHERE pet_id = ?
      `, [
        baseline.averageGlucose,
        baseline.standardDeviation,
        baseline.sampleSize,
        baseline.lastUpdated.toISOString(),
        baseline.confidence,
        baseline.petId
      ]);
    } else {
      // Insert new baseline
      await this.db.run(`
        INSERT INTO personal_glucose_baselines (
          pet_id, average_glucose, standard_deviation, sample_size, last_updated, confidence
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, [
        baseline.petId,
        baseline.averageGlucose,
        baseline.standardDeviation,
        baseline.sampleSize,
        baseline.lastUpdated.toISOString(),
        baseline.confidence
      ]);
    }
  }

  /**
   * Get personal baseline for a pet
   */
  async getBaseline(petId: string): Promise<PersonalGlucoseBaseline | null> {
    const row = await this.db.get(
      'SELECT * FROM personal_glucose_baselines WHERE pet_id = ?',
      [petId]
    );

    if (!row) return null;

    return {
      petId: row.pet_id,
      averageGlucose: row.average_glucose,
      standardDeviation: row.standard_deviation,
      sampleSize: row.sample_size,
      lastUpdated: new Date(row.last_updated),
      confidence: row.confidence
    };
  }

  /**
   * Check if baseline needs updating (older than 7 days or new readings available)
   */
  async shouldUpdateBaseline(petId: string): Promise<boolean> {
    const baseline = await this.getBaseline(petId);
    
    if (!baseline) {
      // No baseline exists, check if we have enough readings
      const readingCount = await this.db.get(
        'SELECT COUNT(*) as count FROM glucose_test_results WHERE pet_id = ? AND processing_status = "processed"',
        [petId]
      );
      return readingCount.count >= this.MIN_SAMPLES_FOR_BASELINE;
    }

    // Check if baseline is older than 7 days
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    if (baseline.lastUpdated < sevenDaysAgo) {
      return true;
    }

    // Check if there are new readings since last update
    const newReadings = await this.db.get(
      'SELECT COUNT(*) as count FROM glucose_test_results WHERE pet_id = ? AND timestamp > ? AND processing_status = "processed"',
      [petId, baseline.lastUpdated.toISOString()]
    );
    
    return newReadings.count >= 3; // Update if 3+ new readings
  }

  /**
   * Compare glucose reading against personal baseline
   */
  async compareToBaseline(petId: string, glucoseValue: number): Promise<{
    deviation: number;
    deviationPercentage: number;
    significance: 'normal' | 'slight' | 'moderate' | 'significant';
    explanation: string;
  } | null> {
    const baseline = await this.getBaseline(petId);
    
    if (!baseline || baseline.sampleSize < this.MIN_SAMPLES_FOR_BASELINE) {
      return null;
    }

    const deviation = glucoseValue - baseline.averageGlucose;
    const deviationPercentage = (deviation / baseline.averageGlucose) * 100;
    
    // Determine significance based on standard deviations
    const stdDevs = Math.abs(deviation) / baseline.standardDeviation;
    
    let significance: 'normal' | 'slight' | 'moderate' | 'significant';
    if (stdDevs < 1) {
      significance = 'normal';
    } else if (stdDevs < 1.5) {
      significance = 'slight';
    } else if (stdDevs < 2) {
      significance = 'moderate';
    } else {
      significance = 'significant';
    }

    const direction = deviation > 0 ? 'higher' : 'lower';
    const absDeviation = Math.abs(deviation).toFixed(1);
    const absPercentage = Math.abs(deviationPercentage).toFixed(1);
    
    let explanation = '';
    if (significance === 'normal') {
      explanation = `This reading is within your pet's normal range (${absDeviation} mg/dL ${direction} than usual).`;
    } else if (significance === 'slight') {
      explanation = `This reading is slightly ${direction} than your pet's typical levels (${absPercentage}% ${direction}).`;
    } else if (significance === 'moderate') {
      explanation = `This reading is moderately ${direction} than your pet's usual pattern (${absPercentage}% ${direction}).`;
    } else {
      explanation = `This reading is significantly ${direction} than your pet's normal levels (${absPercentage}% ${direction}).`;
    }

    return {
      deviation,
      deviationPercentage,
      significance,
      explanation
    };
  }

  /**
   * Get baseline statistics for a pet
   */
  async getBaselineStatistics(petId: string): Promise<{
    baseline: PersonalGlucoseBaseline | null;
    recentReadings: number;
    trend: 'stable' | 'increasing' | 'decreasing';
  }> {
    const baseline = await this.getBaseline(petId);
    
    // Get recent readings count (last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentCount = await this.db.get(
      'SELECT COUNT(*) as count FROM glucose_test_results WHERE pet_id = ? AND timestamp >= ? AND processing_status = "processed"',
      [petId, sevenDaysAgo.toISOString()]
    );

    // Calculate trend from recent readings
    const recentReadings = await this.db.all(`
      SELECT glucose_value, timestamp 
      FROM glucose_test_results 
      WHERE pet_id = ? AND timestamp >= ? AND processing_status = 'processed'
      ORDER BY timestamp ASC
    `, [petId, sevenDaysAgo.toISOString()]);

    let trend: 'stable' | 'increasing' | 'decreasing' = 'stable';
    if (recentReadings.length >= 3) {
      const firstHalf = recentReadings.slice(0, Math.floor(recentReadings.length / 2));
      const secondHalf = recentReadings.slice(Math.floor(recentReadings.length / 2));
      
      const firstAvg = firstHalf.reduce((sum, r) => sum + r.glucose_value, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((sum, r) => sum + r.glucose_value, 0) / secondHalf.length;
      
      const change = ((secondAvg - firstAvg) / firstAvg) * 100;
      
      if (change > 10) {
        trend = 'increasing';
      } else if (change < -10) {
        trend = 'decreasing';
      }
    }

    return {
      baseline,
      recentReadings: recentCount.count,
      trend
    };
  }
}
