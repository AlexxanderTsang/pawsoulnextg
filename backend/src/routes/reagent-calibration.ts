/**
 * Reagent Batch Calibration API Routes
 * Admin endpoints for managing reagent batch calibration parameters
 */

import { Router, Request, Response } from 'express';
import { ReagentCalibrationService } from '@/services/reagent-calibration';
import { adminAuthMiddleware, requirePermission } from '@/middleware/admin-auth';

export function createReagentCalibrationRoutes(
  reagentCalibrationService: ReagentCalibrationService
): Router {
  const router = Router();

  /**
   * POST /api/admin/reagent-calibrations
   * Create or update a reagent batch calibration
   */
  router.post(
    '/reagent-calibrations',
    adminAuthMiddleware,
    requirePermission('admin:update'),
    async (req: Request, res: Response) => {
      try {
        const { batchId, deviceType, slope, intercept, temperatureCorrection, validFrom, validUntil, notes } = req.body;

        if (!batchId || !deviceType || slope === undefined || intercept === undefined || temperatureCorrection === undefined || !validFrom) {
          return res.status(400).json({
            success: false,
            error: 'Missing required fields',
            required: ['batchId', 'deviceType', 'slope', 'intercept', 'temperatureCorrection', 'validFrom']
          });
        }

        if (!['pawsoul-v1', 'pawsoul-v2'].includes(deviceType)) {
          return res.status(400).json({
            success: false,
            error: 'Invalid device type',
            validTypes: ['pawsoul-v1', 'pawsoul-v2']
          });
        }

        const parsedSlope = Number(slope);
        const parsedIntercept = Number(intercept);
        const parsedTempCorrection = Number(temperatureCorrection);

        if ([parsedSlope, parsedIntercept, parsedTempCorrection].some(Number.isNaN)) {
          return res.status(400).json({
            success: false,
            error: 'Calibration values must be numeric'
          });
        }

        await reagentCalibrationService.upsertReagentBatchCalibration({
          batchId,
          deviceType,
          slope: parsedSlope,
          intercept: parsedIntercept,
          temperatureCorrection: parsedTempCorrection,
          validFrom: new Date(validFrom),
          validUntil: validUntil ? new Date(validUntil) : undefined,
          notes
        });

        res.status(200).json({
          success: true,
          message: 'Reagent batch calibration saved successfully',
          batchId
        });
      } catch (error) {
        console.error('Error saving reagent batch calibration:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to save reagent batch calibration',
          details: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  );

  /**
   * GET /api/admin/reagent-calibrations/:batchId
   * Get a specific reagent batch calibration
   */
  router.get(
    '/reagent-calibrations/:batchId',
    adminAuthMiddleware,
    requirePermission('admin:read'),
    async (req: Request, res: Response) => {
      try {
        const { batchId } = req.params;
        const calibration = await reagentCalibrationService.getReagentBatchCalibration(batchId);

        if (!calibration) {
          return res.status(404).json({
            success: false,
            error: 'Reagent batch calibration not found',
            batchId
          });
        }

        res.status(200).json({
          success: true,
          data: calibration
        });
      } catch (error) {
        console.error('Error fetching reagent batch calibration:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to fetch reagent batch calibration',
          details: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  );

  /**
   * GET /api/admin/reagent-calibrations
   * Get all reagent batch calibrations
   */
  router.get(
    '/reagent-calibrations',
    adminAuthMiddleware,
    requirePermission('admin:read'),
    async (req: Request, res: Response) => {
      try {
        const { deviceType, activeOnly } = req.query;
        let calibrations;

        if (deviceType && activeOnly === 'true') {
          calibrations = await reagentCalibrationService.getActiveCalibrations(deviceType as any);
        } else {
          calibrations = await reagentCalibrationService.getAllCalibrations();
          if (deviceType) {
            calibrations = calibrations.filter(c => c.deviceType === deviceType);
          }
        }

        res.status(200).json({
          success: true,
          data: {
            calibrations,
            count: calibrations.length
          }
        });
      } catch (error) {
        console.error('Error fetching reagent batch calibrations:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to fetch reagent batch calibrations',
          details: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  );

  /**
   * DELETE /api/admin/reagent-calibrations/:batchId
   * Delete a reagent batch calibration
   */
  router.delete(
    '/reagent-calibrations/:batchId',
    adminAuthMiddleware,
    requirePermission('admin:update'),
    async (req: Request, res: Response) => {
      try {
        const { batchId } = req.params;
        const existing = await reagentCalibrationService.getReagentBatchCalibration(batchId);

        if (!existing) {
          return res.status(404).json({
            success: false,
            error: 'Reagent batch calibration not found',
            batchId
          });
        }

        await reagentCalibrationService.deleteReagentBatchCalibration(batchId);

        res.status(200).json({
          success: true,
          message: 'Reagent batch calibration deleted successfully',
          batchId
        });
      } catch (error) {
        console.error('Error deleting reagent batch calibration:', error);
        res.status(500).json({
          success: false,
          error: 'Failed to delete reagent batch calibration',
          details: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
  );

  return router;
}
