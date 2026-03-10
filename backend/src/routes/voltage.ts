/**
 * Voltage and Glucose Conversion API Routes
 */

import { Router, Request, Response } from 'express';
import { VoltageService } from '@/services/voltage';
import { MQTTService } from '@/services/mqtt';
import { authMiddleware } from '@/middleware/auth';
import { petAuthorizationMiddleware } from '@/middleware/pet-authorization';
import { validateVoltageReading } from '@/utils/voltage-validation';
import { VoltageReading } from '@/types/voltage';
import { HardwareError } from '@/types/hardware-errors';

export function createVoltageRoutes(voltageService: VoltageService, mqttService: MQTTService): Router {
  const router = Router();

  // POST /api/voltage-readings/batch - Batch upload historical voltage readings
  router.post('/voltage-readings/batch', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      const { deviceId, petId, readings } = req.body;
      const userId = (req as any).user.userId;

      // Validate request
      if (!deviceId || !petId || !readings || !Array.isArray(readings)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid request format',
          details: 'deviceId, petId, and readings array are required'
        });
      }

      // Validate batch size (max 30 readings)
      if (readings.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'Empty batch',
          details: 'At least one reading is required'
        });
      }

      if (readings.length > 30) {
        return res.status(400).json({
          success: false,
          error: 'Batch size exceeded',
          details: 'Maximum 30 readings allowed per batch'
        });
      }

      // Validate each reading has required fields
      const validationErrors: string[] = [];
      const processedReadings = readings.map((reading: any, index: number) => {
        if (!reading.voltageValue || !reading.timestamp || !reading.deviceCalibrationVersion) {
          validationErrors.push(`Reading ${index}: Missing required fields (voltageValue, timestamp, deviceCalibrationVersion)`);
          return null;
        }

        try {
          return {
            voltageValue: parseFloat(reading.voltageValue),
            timestamp: new Date(reading.timestamp),
            deviceCalibrationVersion: reading.deviceCalibrationVersion,
            sequenceNumber: reading.sequenceNumber
          };
        } catch (error) {
          validationErrors.push(`Reading ${index}: Invalid data format`);
          return null;
        }
      }).filter(Boolean);

      if (validationErrors.length > 0) {
        return res.status(400).json({
          success: false,
          error: 'Invalid reading data',
          details: validationErrors
        });
      }

      // Process batch
      const syncTimestamp = new Date();
      const result = await voltageService.processBatchVoltageReadings(
        userId,
        deviceId,
        petId,
        processedReadings as any[],
        syncTimestamp
      );

      // Determine HTTP status code based on results
      let statusCode = 200;
      if (result.successfullyProcessed === 0) {
        statusCode = 422; // All readings failed
      } else if (result.successfullyProcessed < result.totalReceived) {
        statusCode = 207; // Partial success
      }

      res.status(statusCode).json({
        success: result.successfullyProcessed > 0,
        data: {
          syncId: result.syncId,
          summary: {
            totalReceived: result.totalReceived,
            successfullyProcessed: result.successfullyProcessed,
            duplicatesSkipped: result.duplicatesSkipped,
            validationFailures: result.validationFailures,
            processingErrors: result.processingErrors
          },
          results: result.results,
          syncTimestamp: result.syncTimestamp
        }
      });

    } catch (error) {
      console.error('Error processing batch voltage readings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process batch voltage readings',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/voltage-readings - Receive voltage readings from mobile app
  router.post('/voltage-readings', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      const { deviceId, petId, voltageValue, deviceCalibrationVersion, batteryLevel } = req.body;
      const userId = (req as any).user.userId;

      // Create voltage reading object
      const voltageReading: VoltageReading = {
        deviceId,
        petId,
        voltageValue: parseFloat(voltageValue),
        timestamp: new Date(),
        deviceCalibrationVersion
      };

      // Validate voltage reading
      const validation = validateVoltageReading(voltageReading);
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: 'Invalid voltage reading',
          details: validation.errors,
          warnings: validation.warnings
        });
      }

      // Create MQTT message format
      const mqttMessage = {
        messageId: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        deviceId,
        petId,
        userId,
        voltageValue: voltageReading.voltageValue,
        timestamp: voltageReading.timestamp.toISOString(),
        deviceCalibrationVersion,
        batteryLevel: batteryLevel ? parseInt(batteryLevel) : undefined
      };

      // Process voltage reading
      const testResult = await voltageService.processVoltageReading(voltageReading, mqttMessage);

      // Check if conversion failed and return error with recovery instructions
      if (testResult.processingStatus === 'failed') {
        // Try to get the conversion to extract error details
        try {
          const conversion = await voltageService.convertVoltageToGlucose(voltageReading);
          if (conversion.error) {
            const hwError = conversion.error as HardwareError;
            return res.status(422).json({
              success: false,
              error: {
                code: hwError.code,
                message: hwError.message,
                severity: hwError.severity,
                recoverable: hwError.recoverable,
                recoveryInstructions: hwError.recoveryInstructions,
                technicalDetails: hwError.technicalDetails
              },
              data: {
                conversionId: testResult.id,
                processingStatus: testResult.processingStatus,
                timestamp: testResult.timestamp
              }
            });
          }
        } catch (conversionError) {
          // Fall through to generic error response
        }

        return res.status(422).json({
          success: false,
          error: 'Voltage conversion failed',
          data: {
            conversionId: testResult.id,
            processingStatus: testResult.processingStatus,
            timestamp: testResult.timestamp
          }
        });
      }

      // Send glucose result back via MQTT if successful
      if (testResult.processingStatus === 'processed') {
        await mqttService.sendGlucoseResult(deviceId, petId, {
          glucoseValue: testResult.glucoseValue,
          status: testResult.status,
          timestamp: testResult.timestamp.toISOString(),
          conversionId: testResult.id
        });
      }

      res.json({
        success: true,
        data: {
          conversionId: testResult.id,
          glucoseValue: testResult.glucoseValue,
          status: testResult.status,
          processingStatus: testResult.processingStatus,
          timestamp: testResult.timestamp
        }
      });

    } catch (error) {
      console.error('Error processing voltage reading:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process voltage reading',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/glucose-conversion/:conversionId - Retrieve glucose conversion result
  router.get('/glucose-conversion/:conversionId', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { conversionId } = req.params;
      const userId = (req as any).user.userId;

      const testResult = await voltageService.getGlucoseTestResult(conversionId);
      
      if (!testResult) {
        return res.status(404).json({
          success: false,
          error: 'Glucose conversion result not found'
        });
      }

      // Verify user has access to this pet's data
      if (testResult.userId !== userId) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }

      res.json({
        success: true,
        data: {
          id: testResult.id,
          petId: testResult.petId,
          originalVoltage: testResult.originalVoltage,
          glucoseValue: testResult.glucoseValue,
          status: testResult.status,
          processingStatus: testResult.processingStatus,
          timestamp: testResult.timestamp,
          deviceMetadata: testResult.deviceMetadata
        }
      });

    } catch (error) {
      console.error('Error retrieving glucose conversion:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve glucose conversion result',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/voltage-readings/:petId - Get voltage reading history for a pet
  router.get('/voltage-readings/:petId', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      const { petId } = req.params;
      const { limit = '50', offset = '0' } = req.query;

      const parsedLimit = Number.parseInt(limit as string, 10);
      const parsedOffset = Number.parseInt(offset as string, 10);
      const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 50;
      const safeOffset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;

      const history = await voltageService.getVoltageReadingsByPetId(petId, safeLimit, safeOffset);

      res.json({
        success: true,
        data: {
          readings: history.readings,
          total: history.total,
          limit: safeLimit,
          offset: safeOffset
        }
      });

    } catch (error) {
      console.error('Error retrieving voltage readings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve voltage readings',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/hardware/status - Receive device status updates
  router.post('/hardware/status', authMiddleware, async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const deviceId = typeof req.body.deviceId === 'string' ? req.body.deviceId.trim() : '';
      const petId = typeof req.body.petId === 'string' ? req.body.petId.trim() : undefined;
      const userId = req.user.userId;
      const calibrationStatus = typeof req.body.calibrationStatus === 'string'
        ? req.body.calibrationStatus.trim()
        : undefined;

      if (!deviceId) {
        return res.status(400).json({
          success: false,
          error: 'Device ID is required'
        });
      }

      const batteryLevel = req.body.batteryLevel !== undefined ? Number(req.body.batteryLevel) : undefined;
      if (batteryLevel !== undefined && Number.isNaN(batteryLevel)) {
        return res.status(400).json({
          success: false,
          error: 'batteryLevel must be numeric'
        });
      }

      const signalQuality = req.body.signalQuality !== undefined ? Number(req.body.signalQuality) : undefined;
      if (signalQuality !== undefined && Number.isNaN(signalQuality)) {
        return res.status(400).json({
          success: false,
          error: 'signalQuality must be numeric'
        });
      }

      let parsedLastCalibrationDate: Date | undefined;
      if (req.body.lastCalibrationDate !== undefined) {
        parsedLastCalibrationDate = new Date(req.body.lastCalibrationDate);
        if (Number.isNaN(parsedLastCalibrationDate.getTime())) {
          return res.status(400).json({
            success: false,
            error: 'Invalid lastCalibrationDate format'
          });
        }
      }

      await voltageService.recordDeviceStatus({
        deviceId,
        petId,
        userId,
        batteryLevel,
        signalQuality,
        calibrationStatus,
        lastCalibrationDate: parsedLastCalibrationDate
      });

      res.json({
        success: true,
        message: 'Device status updated successfully',
        data: {
          deviceId,
          petId,
          batteryLevel,
          signalQuality,
          calibrationStatus,
          lastCalibrationDate: parsedLastCalibrationDate?.toISOString() ?? null,
          timestamp: new Date().toISOString()
        }
      });

    } catch (error) {
      console.error('Error updating device status:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update device status',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/hardware/devices/:userId - Get user's registered devices
  router.get('/hardware/devices/:userId', authMiddleware, async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const { userId: requestedUserId } = req.params;
      const authenticatedUserId = req.user.userId;

      // Verify user can only access their own devices
      if (requestedUserId !== authenticatedUserId) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }

      const devices = await voltageService.getDevicesByUserId(authenticatedUserId);

      res.json({
        success: true,
        data: {
          devices,
          total: devices.length
        }
      });

    } catch (error) {
      console.error('Error retrieving user devices:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve devices',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/hardware/calibrate - Initiate device calibration
  router.post('/hardware/calibrate', authMiddleware, async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const deviceId = typeof req.body.deviceId === 'string' ? req.body.deviceId.trim() : '';
      const petId = typeof req.body.petId === 'string' ? req.body.petId.trim() : undefined;
      const calibrationType = typeof req.body.calibrationType === 'string' ? req.body.calibrationType.trim() : '';
      const userId = req.user.userId;

      if (!deviceId || !calibrationType) {
        return res.status(400).json({
          success: false,
          error: 'Device ID and calibration type are required'
        });
      }

      const existingDevice = await voltageService.getDeviceByIdForUser(deviceId, userId);
      const resolvedPetId = petId || existingDevice?.petId;
      const calibrationRequest = await voltageService.createCalibrationRequest({
        deviceId,
        petId: resolvedPetId,
        userId,
        calibrationType,
        metadata: {
          source: 'mobile_api'
        }
      });

      let dispatchStatus: 'queued' | 'sent' = 'queued';
      try {
        await mqttService.sendCalibrationCommand(deviceId, resolvedPetId || 'unknown', {
          calibrationId: calibrationRequest.calibrationId,
          calibrationType,
          userId,
          timestamp: calibrationRequest.requestedAt.toISOString()
        });
        dispatchStatus = 'sent';
        await voltageService.updateCalibrationRequestStatus(calibrationRequest.calibrationId, 'sent');
      } catch (dispatchError) {
        // Keep request queued when broker/device is temporarily unavailable.
        await voltageService.updateCalibrationRequestStatus(calibrationRequest.calibrationId, 'queued');
      }

      res.json({
        success: true,
        message: 'Calibration initiated successfully',
        calibrationId: calibrationRequest.calibrationId,
        estimatedDuration: calibrationType === 'quick' ? '1-2 minutes' : '2-3 minutes',
        dispatchStatus
      });

    } catch (error) {
      console.error('Error initiating calibration:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to initiate calibration',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  return router;
}
