/**
 * Admin Dashboard Routes
 * Provides endpoints for system health metrics, user management, and data management
 */

import { Router, Request, Response } from 'express';
import { AdminDashboardService } from '@/services/admin-dashboard';
import {
  adminAuthMiddleware,
  requirePermission
} from '@/middleware/admin-auth';

export function createAdminDashboardRoutes(adminDashboardService: AdminDashboardService): Router {
  const router = Router();

  /**
   * GET /api/admin/dashboard
   * Get dashboard overview with system health and user metrics
   */
  router.get(
    '/dashboard',
    adminAuthMiddleware,
    requirePermission('system:monitor'),
    async (req: Request, res: Response) => {
      try {
        const [systemHealth, userOverview] = await Promise.all([
          adminDashboardService.getSystemHealthMetrics(),
          adminDashboardService.getUserOverview()
        ]);

        res.json({
          success: true,
          data: {
            systemHealth,
            userOverview
          }
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch dashboard data'
        });
      }
    }
  );

  /**
   * GET /api/admin/users
   * Get all users with pagination
   */
  router.get(
    '/users',
    adminAuthMiddleware,
    requirePermission('user:read'),
    async (req: Request, res: Response) => {
      try {
        const limit = parseInt(req.query.limit as string) || 100;
        const offset = parseInt(req.query.offset as string) || 0;

        const users = await adminDashboardService.getAllUsers(limit, offset);

        res.json({
          success: true,
          data: users,
          pagination: {
            limit,
            offset
          }
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch users'
        });
      }
    }
  );

  /**
   * POST /api/admin/users/:userId/suspend
   * Suspend user account
   */
  router.post(
    '/users/:userId/suspend',
    adminAuthMiddleware,
    requirePermission('user:suspend'),
    async (req: Request, res: Response) => {
      try {
        await adminDashboardService.suspendUser(req.params.userId);

        res.json({
          success: true,
          message: 'User suspended successfully'
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to suspend user'
        });
      }
    }
  );

  /**
   * GET /api/admin/analytics
   * Get user engagement metrics
   */
  router.get(
    '/analytics',
    adminAuthMiddleware,
    requirePermission('analytics:read'),
    async (req: Request, res: Response) => {
      try {
        const limit = parseInt(req.query.limit as string) || 100;
        const metrics = await adminDashboardService.getUserEngagementMetrics(limit);

        res.json({
          success: true,
          data: metrics
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch analytics'
        });
      }
    }
  );

  /**
   * GET /api/admin/pets
   * Get all pets with pagination
   */
  router.get(
    '/pets',
    adminAuthMiddleware,
    requirePermission('pet:read'),
    async (req: Request, res: Response) => {
      try {
        const limit = parseInt(req.query.limit as string) || 100;
        const offset = parseInt(req.query.offset as string) || 0;

        const pets = await adminDashboardService.getAllPets(limit, offset);

        res.json({
          success: true,
          data: pets,
          pagination: {
            limit,
            offset
          }
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch pets'
        });
      }
    }
  );

  /**
   * GET /api/admin/pets/:petId
   * Get pet by ID with detailed information
   */
  router.get(
    '/pets/:petId',
    adminAuthMiddleware,
    requirePermission('pet:read'),
    async (req: Request, res: Response) => {
      try {
        const pet = await adminDashboardService.getPetById(req.params.petId);

        if (!pet) {
          return res.status(404).json({
            success: false,
            error: 'Pet not found'
          });
        }

        res.json({
          success: true,
          data: pet
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch pet'
        });
      }
    }
  );

  /**
   * PUT /api/admin/pets/:petId
   * Update pet profile
   */
  router.put(
    '/pets/:petId',
    adminAuthMiddleware,
    requirePermission('pet:update'),
    async (req: Request, res: Response) => {
      try {
        const updates = {
          name: req.body.name,
          breed: req.body.breed,
          birthDate: req.body.birthDate ? new Date(req.body.birthDate) : undefined,
          gender: req.body.gender,
          type: req.body.type,
          profileImage: req.body.profileImage
        };

        const adminId = req.admin?.userId;
        await adminDashboardService.updatePet(req.params.petId, updates, adminId);

        res.json({
          success: true,
          message: 'Pet updated successfully'
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update pet'
        });
      }
    }
  );

  /**
   * DELETE /api/admin/pets/:petId
   * Delete pet and all associated data
   */
  router.delete(
    '/pets/:petId',
    adminAuthMiddleware,
    requirePermission('pet:delete'),
    async (req: Request, res: Response) => {
      try {
        const adminId = req.admin?.userId;
        await adminDashboardService.deletePet(req.params.petId, adminId);

        res.json({
          success: true,
          message: 'Pet deleted successfully'
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to delete pet'
        });
      }
    }
  );

  /**
   * GET /api/admin/glucose-data/:petId
   * Get glucose data for a pet
   */
  router.get(
    '/glucose-data/:petId',
    adminAuthMiddleware,
    requirePermission('glucose:read'),
    async (req: Request, res: Response) => {
      try {
        const limit = parseInt(req.query.limit as string) || 100;
        const data = await adminDashboardService.getGlucoseData(req.params.petId, limit);

        res.json({
          success: true,
          data
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch glucose data'
        });
      }
    }
  );

  /**
   * GET /api/admin/hardware-status
   * Get hardware device status
   */
  router.get(
    '/hardware-status',
    adminAuthMiddleware,
    requirePermission('system:monitor'),
    async (req: Request, res: Response) => {
      try {
        const status = await adminDashboardService.getHardwareStatus();

        res.json({
          success: true,
          data: status
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch hardware status'
        });
      }
    }
  );

  /**
   * GET /api/admin/reports/engagement
   * Get user engagement analytics report
   */
  router.get(
    '/reports/engagement',
    adminAuthMiddleware,
    requirePermission('analytics:read'),
    async (req: Request, res: Response) => {
      try {
        const limit = parseInt(req.query.limit as string) || 100;
        const metrics = await adminDashboardService.getUserEngagementMetrics(limit);

        res.json({
          success: true,
          data: {
            totalUsers: metrics.length,
            metrics
          }
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch engagement report'
        });
      }
    }
  );

  /**
   * GET /api/admin/reports/system-health
   * Get system health performance metrics
   */
  router.get(
    '/reports/system-health',
    adminAuthMiddleware,
    requirePermission('system:monitor'),
    async (req: Request, res: Response) => {
      try {
        const systemHealth = await adminDashboardService.getSystemHealthMetrics();

        res.json({
          success: true,
          data: systemHealth
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch system health report'
        });
      }
    }
  );

  /**
   * POST /api/admin/reports/export
   * Export data with privacy controls
   */
  router.post(
    '/reports/export',
    adminAuthMiddleware,
    requirePermission('analytics:export'),
    async (req: Request, res: Response) => {
      try {
        const { 
          reportType = 'engagement',
          format = 'json',
          includePersonalData = false,
          anonymize = true,
          startDate,
          endDate
        } = req.body;

        if (!['json', 'csv', 'pdf'].includes(format)) {
          return res.status(400).json({
            success: false,
            error: 'Invalid format. Must be json, csv, or pdf'
          });
        }

        let data: any;
        let filename: string;

        // Get data based on report type
        if (reportType === 'engagement') {
          const metrics = await adminDashboardService.getUserEngagementMetrics(1000);
          data = {
            reportType: 'User Engagement',
            generatedAt: new Date().toISOString(),
            totalUsers: metrics.length,
            metrics: anonymize ? metrics.map(m => ({
              ...m,
              userId: 'REDACTED',
              email: 'REDACTED'
            })) : metrics
          };
          filename = `engagement-report-${Date.now()}`;
        } else if (reportType === 'system-health') {
          data = await adminDashboardService.getSystemHealthMetrics();
          filename = `system-health-report-${Date.now()}`;
        } else {
          return res.status(400).json({
            success: false,
            error: 'Invalid report type. Must be engagement or system-health'
          });
        }

        // Format data based on requested format
        let exportedData: string | Buffer;
        let contentType: string;

        if (format === 'json') {
          exportedData = JSON.stringify(data, null, 2);
          contentType = 'application/json';
          filename += '.json';
        } else if (format === 'csv') {
          // Simple CSV conversion for engagement metrics
          if (reportType === 'engagement' && Array.isArray(data.metrics)) {
            const headers = ['User ID', 'Email', 'Glucose Tests/Week', 'Last Active'];
            const rows = data.metrics.map((m: any) => [
              m.userId,
              m.email,
              m.glucoseTestsPerWeek,
              m.lastActiveAt
            ]);
            exportedData = [headers.join(','), ...rows.map((r: any[]) => r.join(','))].join('\n');
          } else {
            exportedData = JSON.stringify(data);
          }
          contentType = 'text/csv';
          filename += '.csv';
        } else {
          // PDF format - simplified as JSON for now
          exportedData = JSON.stringify(data, null, 2);
          contentType = 'application/pdf';
          filename += '.pdf';
        }

        // Log audit trail
        const adminId = req.admin?.userId;
        if (adminId) {
          await adminDashboardService.logDataExport(adminId, reportType, format, anonymize);
        }

        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(exportedData);
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to export report'
        });
      }
    }
  );

  return router;
}
