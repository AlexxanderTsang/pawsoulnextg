/**
 * Reagent Batch Calibration Service
 * Manages calibration parameters for different reagent batches
 */

import { DatabaseService } from './database';
import { ReagentBatchCalibration, DeviceType } from '@/types/voltage';

export class ReagentCalibrationService {
  constructor(private db: DatabaseService) {}

  /**
   * Create or update a reagent batch calibration
   */
  async upsertReagentBatchCalibration(calibration: Omit<ReagentBatchCalibration, 'createdAt' | 'updatedAt'>): Promise<void> {
    const now = new Date().toISOString();
    
    // Check if batch already exists
    const existing = await this.db.get(
      'SELECT batch_id FROM reagent_batch_calibrations WHERE batch_id = ?',
      [calibration.batchId]
    );

    if (existing) {
      // Update existing calibration
      await this.db.run(`
        UPDATE reagent_batch_calibrations 
        SET device_type = ?,
            slope = ?,
            intercept = ?,
            temperature_correction = ?,
            valid_from = ?,
            valid_until = ?,
            notes = ?,
            updated_at = ?
        WHERE batch_id = ?
      `, [
        calibration.deviceType,
        calibration.slope,
        calibration.intercept,
        calibration.temperatureCorrection,
        calibration.validFrom.toISOString(),
        calibration.validUntil?.toISOString() || null,
        calibration.notes || null,
        now,
        calibration.batchId
      ]);
    } else {
      // Insert new calibration
      await this.db.run(`
        INSERT INTO reagent_batch_calibrations (
          batch_id, device_type, slope, intercept, temperature_correction,
          valid_from, valid_until, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        calibration.batchId,
        calibration.deviceType,
        calibration.slope,
        calibration.intercept,
        calibration.temperatureCorrection,
        calibration.validFrom.toISOString(),
        calibration.validUntil?.toISOString() || null,
        calibration.notes || null,
        now,
        now
      ]);
    }
  }

  /**
   * Get a specific reagent batch calibration
   */
  async getReagentBatchCalibration(batchId: string): Promise<ReagentBatchCalibration | null> {
    const row = await this.db.get(
      'SELECT * FROM reagent_batch_calibrations WHERE batch_id = ?',
      [batchId]
    );

    if (!row) return null;

    return {
      batchId: row.batch_id,
      deviceType: row.device_type as DeviceType,
      slope: row.slope,
      intercept: row.intercept,
      temperatureCorrection: row.temperature_correction,
      validFrom: new Date(row.valid_from),
      validUntil: row.valid_until ? new Date(row.valid_until) : undefined,
      notes: row.notes,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }

  /**
   * Get all active reagent batch calibrations for a device type
   */
  async getActiveCalibrations(deviceType: DeviceType, timestamp?: Date): Promise<ReagentBatchCalibration[]> {
    const checkTime = timestamp?.toISOString() || new Date().toISOString();
    
    const rows = await this.db.all(`
      SELECT * FROM reagent_batch_calibrations 
      WHERE device_type = ?
      AND valid_from <= ?
      AND (valid_until IS NULL OR valid_until >= ?)
      ORDER BY valid_from DESC
    `, [deviceType, checkTime, checkTime]);

    return rows.map(row => ({
      batchId: row.batch_id,
      deviceType: row.device_type as DeviceType,
      slope: row.slope,
      intercept: row.intercept,
      temperatureCorrection: row.temperature_correction,
      validFrom: new Date(row.valid_from),
      validUntil: row.valid_until ? new Date(row.valid_until) : undefined,
      notes: row.notes,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    }));
  }

  /**
   * Delete a reagent batch calibration
   */
  async deleteReagentBatchCalibration(batchId: string): Promise<void> {
    await this.db.run(
      'DELETE FROM reagent_batch_calibrations WHERE batch_id = ?',
      [batchId]
    );
  }

  /**
   * Get all reagent batch calibrations
   */
  async getAllCalibrations(): Promise<ReagentBatchCalibration[]> {
    const rows = await this.db.all(`
      SELECT * FROM reagent_batch_calibrations 
      ORDER BY device_type, valid_from DESC
    `);

    return rows.map(row => ({
      batchId: row.batch_id,
      deviceType: row.device_type as DeviceType,
      slope: row.slope,
      intercept: row.intercept,
      temperatureCorrection: row.temperature_correction,
      validFrom: new Date(row.valid_from),
      validUntil: row.valid_until ? new Date(row.valid_until) : undefined,
      notes: row.notes,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    }));
  }
}
