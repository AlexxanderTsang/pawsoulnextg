/**
 * Veterinarian Access Routes
 * API endpoints for veterinarian access management and consent workflow
 */

import { Router, Request, Response } from 'express';
import { VeterinarianAccessService } from '@/services/veterinarian-access';
import { ClinicalDataService } from '@/services/clinical-data';
import { adminAuthMiddleware, requireRole } from '@/middleware/admin-auth';
import { authMiddleware } from '@/middleware/auth';

let veterinarianAccessService: VeterinarianAccessService;
let clinicalDataService: ClinicalDataService;

export function setVeterinarianAccessService(service: VeterinarianAccessService) {
  veterinarianAccessService = service;
}

export function setClinicalDataService(service: ClinicalDataService) {
  clinicalDataService = service;
}

const router = Router();

/**
 * POST /api/veterinarian/access/request
 * Veterinarian requests access to pet health data
 */
router.post('/access/request', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const { petId, ownerId, requestMessage, accessDurationDays } = req.body;

    if (!petId || !ownerId) {
      return res.status(400).json({
        success: false,
        error: 'Pet ID and owner ID are required'
      });
    }

    const access = await veterinarianAccessService.requestAccess({
      vetId: req.admin!.userId,
      petId,
      ownerId,
      requestMessage,
      accessDurationDays
    });

    res.json({
      success: true,
      data: access
    });
  } catch (error: any) {
    console.error('Error requesting veterinarian access:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to request access'
    });
  }
});

/**
 * POST /api/veterinarian/access/:accessId/respond
 * Owner responds to access request (grant or deny)
 */
router.post('/access/:accessId/respond', authMiddleware, async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const { accessId } = req.params;
    const { approved, reason } = req.body;

    if (typeof approved !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'Approved status is required'
      });
    }

    const access = await veterinarianAccessService.respondToAccessRequest(
      accessId,
      req.user!.userId,
      { accessId, approved, reason }
    );

    res.json({
      success: true,
      data: access
    });
  } catch (error: any) {
    console.error('Error responding to access request:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to respond to access request'
    });
  }
});

/**
 * POST /api/veterinarian/access/:accessId/revoke
 * Owner revokes veterinarian access
 */
router.post('/access/:accessId/revoke', authMiddleware, async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const { accessId } = req.params;
    const { reason } = req.body;

    await veterinarianAccessService.revokeAccess(accessId, req.user!.userId, reason);

    res.json({
      success: true,
      message: 'Access revoked successfully'
    });
  } catch (error: any) {
    console.error('Error revoking access:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to revoke access'
    });
  }
});

/**
 * GET /api/veterinarian/access/requests
 * Get all access requests for the authenticated owner
 */
router.get('/access/requests', authMiddleware, async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const requests = await veterinarianAccessService.getAccessRequestsForOwner(req.user!.userId);

    res.json({
      success: true,
      data: requests
    });
  } catch (error: any) {
    console.error('Error getting access requests:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get access requests'
    });
  }
});

/**
 * GET /api/veterinarian/pets
 * Get all pets the authenticated veterinarian has access to
 */
router.get('/pets', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const petIds = await veterinarianAccessService.getPetsForVeterinarian(req.admin!.userId);

    res.json({
      success: true,
      data: petIds
    });
  } catch (error: any) {
    console.error('Error getting veterinarian pets:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get pets'
    });
  }
});

/**
 * GET /api/veterinarian/access/:accessId
 * Get access details by ID
 */
router.get('/access/:accessId', authMiddleware, async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const { accessId } = req.params;
    const access = await veterinarianAccessService.getAccessById(accessId);

    // Verify user is either the owner or the veterinarian
    if (access.ownerId !== req.user!.userId && access.vetId !== req.user!.userId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: access
    });
  } catch (error: any) {
    console.error('Error getting access details:', error);
    res.status(404).json({
      success: false,
      error: error.message || 'Access not found'
    });
  }
});

/**
 * GET /api/veterinarian/access/pet/:petId/logs
 * Get access logs for a pet (owner only)
 */
router.get('/access/pet/:petId/logs', authMiddleware, async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const { petId } = req.params;
    const limit = parseInt(req.query.limit as string) || 100;

    const logs = await veterinarianAccessService.getAccessLogsForPet(
      petId,
      req.user!.userId,
      limit
    );

    res.json({
      success: true,
      data: logs
    });
  } catch (error: any) {
    console.error('Error getting access logs:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to get access logs'
    });
  }
});

/**
 * POST /api/veterinarian/access/log
 * Log veterinarian data access (called internally when vet accesses data)
 */
router.post('/access/log', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!veterinarianAccessService) {
      return res.status(500).json({
        success: false,
        error: 'Veterinarian access service not initialized'
      });
    }

    const { petId, action, dataAccessed } = req.body;

    if (!petId || !action || !dataAccessed) {
      return res.status(400).json({
        success: false,
        error: 'Pet ID, action, and data accessed are required'
      });
    }

    const ipAddress = req.ip || req.headers['x-forwarded-for'] as string;

    await veterinarianAccessService.logDataAccess(
      req.admin!.userId,
      petId,
      action,
      dataAccessed,
      ipAddress
    );

    res.json({
      success: true,
      message: 'Access logged successfully'
    });
  } catch (error: any) {
    console.error('Error logging data access:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to log access'
    });
  }
});

/**
 * GET /api/veterinarian/clinical/timeline/:petId
 * Get clinical timeline for a pet
 */
router.get('/clinical/timeline/:petId', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!clinicalDataService) {
      return res.status(500).json({
        success: false,
        error: 'Clinical data service not initialized'
      });
    }

    const { petId } = req.params;
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : new Date();

    const timeline = await clinicalDataService.getClinicalTimeline(
      req.admin!.userId,
      petId,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: timeline
    });
  } catch (error: any) {
    console.error('Error getting clinical timeline:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to get clinical timeline'
    });
  }
});

/**
 * POST /api/veterinarian/clinical/report
 * Generate veterinary report
 */
router.post('/clinical/report', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!clinicalDataService) {
      return res.status(500).json({
        success: false,
        error: 'Clinical data service not initialized'
      });
    }

    const { petId, startDate, endDate, format, notes, recommendations } = req.body;

    if (!petId || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'Pet ID, start date, and end date are required'
      });
    }

    const report = await clinicalDataService.generateVeterinaryReport(
      req.admin!.userId,
      petId,
      new Date(startDate),
      new Date(endDate),
      format || 'json',
      notes,
      recommendations
    );

    res.json({
      success: true,
      data: report
    });
  } catch (error: any) {
    console.error('Error generating veterinary report:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to generate report'
    });
  }
});

/**
 * POST /api/veterinarian/clinical/notes
 * Add veterinarian note
 */
router.post('/clinical/notes', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!clinicalDataService) {
      return res.status(500).json({
        success: false,
        error: 'Clinical data service not initialized'
      });
    }

    const { petId, noteType, content, relatedDataIds } = req.body;

    if (!petId || !noteType || !content) {
      return res.status(400).json({
        success: false,
        error: 'Pet ID, note type, and content are required'
      });
    }

    const note = await clinicalDataService.addVeterinarianNote(
      req.admin!.userId,
      petId,
      noteType,
      content,
      relatedDataIds
    );

    res.json({
      success: true,
      data: note
    });
  } catch (error: any) {
    console.error('Error adding veterinarian note:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to add note'
    });
  }
});

/**
 * GET /api/veterinarian/clinical/notes/:petId
 * Get veterinarian notes for a pet
 */
router.get('/clinical/notes/:petId', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!clinicalDataService) {
      return res.status(500).json({
        success: false,
        error: 'Clinical data service not initialized'
      });
    }

    const { petId } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;

    const notes = await clinicalDataService.getVeterinarianNotes(
      req.admin!.userId,
      petId,
      limit
    );

    res.json({
      success: true,
      data: notes
    });
  } catch (error: any) {
    console.error('Error getting veterinarian notes:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to get notes'
    });
  }
});

/**
 * GET /api/veterinarian/clinical/export/:petId
 * Export clinical data
 */
router.get('/clinical/export/:petId', adminAuthMiddleware, requireRole('veterinarian'), async (req: Request, res: Response) => {
  try {
    if (!clinicalDataService) {
      return res.status(500).json({
        success: false,
        error: 'Clinical data service not initialized'
      });
    }

    const { petId } = req.params;
    const format = (req.query.format as 'json' | 'csv') || 'json';
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : new Date();

    const exportData = await clinicalDataService.formatForExport(
      req.admin!.userId,
      petId,
      startDate,
      endDate,
      format
    );

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="clinical-data-${petId}-${Date.now()}.csv"`);
    } else {
      res.setHeader('Content-Type', 'application/json');
    }

    res.send(exportData);
  } catch (error: any) {
    console.error('Error exporting clinical data:', error);
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to export data'
    });
  }
});

export default router;
