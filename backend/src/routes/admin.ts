/**
 * Admin Management Routes
 * Handles admin user management and role-based access control
 */

import { Router, Request, Response } from 'express';
import { AdminAuthService } from '@/services/admin-auth';
import {
  adminAuthMiddleware,
  requirePermission,
  requireRole
} from '@/middleware/admin-auth';
import {
  CreateAdminRequest,
  UpdateAdminPermissionsRequest,
  SuspendAdminRequest
} from '@/types/auth';

export function createAdminRoutes(adminAuthService: AdminAuthService): Router {
  const router = Router();

  /**
   * POST /api/admin/auth/login
   * Admin login
   */
  router.post('/auth/login', async (req: Request, res: Response) => {
    try {
      const ipAddress = req.ip || req.socket.remoteAddress;
      const result = await adminAuthService.login(req.body, ipAddress);

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      res.status(401).json({
        success: false,
        error: error instanceof Error ? error.message : 'Login failed'
      });
    }
  });

  /**
   * POST /api/admin/users
   * Create new admin user (super_admin only)
   */
  router.post(
    '/users',
    adminAuthMiddleware,
    requirePermission('admin:create'),
    async (req: Request, res: Response) => {
      try {
        const request: CreateAdminRequest = req.body;
        const createdBy = req.admin!.userId;

        const admin = await adminAuthService.createAdmin(request, createdBy);

        res.status(201).json({
          success: true,
          data: admin
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to create admin user'
        });
      }
    }
  );

  /**
   * GET /api/admin/users
   * Get all admin users
   */
  router.get(
    '/users',
    adminAuthMiddleware,
    requirePermission('admin:read'),
    async (req: Request, res: Response) => {
      try {
        const admins = await adminAuthService.getAllAdmins();

        res.json({
          success: true,
          data: admins
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch admin users'
        });
      }
    }
  );

  /**
   * GET /api/admin/users/:adminId
   * Get admin user by ID
   */
  router.get(
    '/users/:adminId',
    adminAuthMiddleware,
    requirePermission('admin:read'),
    async (req: Request, res: Response) => {
      try {
        const admin = await adminAuthService.getAdminById(req.params.adminId);

        if (!admin) {
          return res.status(404).json({
            success: false,
            error: 'Admin user not found'
          });
        }

        const { passwordHash, ...sanitized } = admin;

        res.json({
          success: true,
          data: sanitized
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch admin user'
        });
      }
    }
  );

  /**
   * PUT /api/admin/users/:adminId/permissions
   * Update admin permissions
   */
  router.put(
    '/users/:adminId/permissions',
    adminAuthMiddleware,
    requirePermission('admin:update'),
    async (req: Request, res: Response) => {
      try {
        const request: UpdateAdminPermissionsRequest = req.body;
        const updatedBy = req.admin!.userId;

        const admin = await adminAuthService.updatePermissions(
          req.params.adminId,
          request,
          updatedBy
        );

        res.json({
          success: true,
          data: admin
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update permissions'
        });
      }
    }
  );

  /**
   * POST /api/admin/users/:adminId/suspend
   * Suspend admin account
   */
  router.post(
    '/users/:adminId/suspend',
    adminAuthMiddleware,
    requirePermission('admin:suspend'),
    async (req: Request, res: Response) => {
      try {
        const { reason }: SuspendAdminRequest = req.body;
        const suspendedBy = req.admin!.userId;

        await adminAuthService.suspendAdmin(req.params.adminId, suspendedBy, reason);

        res.json({
          success: true,
          message: 'Admin account suspended successfully'
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to suspend admin account'
        });
      }
    }
  );

  /**
   * POST /api/admin/users/:adminId/reactivate
   * Reactivate admin account
   */
  router.post(
    '/users/:adminId/reactivate',
    adminAuthMiddleware,
    requirePermission('admin:suspend'),
    async (req: Request, res: Response) => {
      try {
        const reactivatedBy = req.admin!.userId;

        await adminAuthService.reactivateAdmin(req.params.adminId, reactivatedBy);

        res.json({
          success: true,
          message: 'Admin account reactivated successfully'
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to reactivate admin account'
        });
      }
    }
  );

  /**
   * GET /api/admin/audit-log
   * Get audit log (admin and above)
   */
  router.get(
    '/audit-log',
    adminAuthMiddleware,
    requirePermission('audit:read'),
    async (req: Request, res: Response) => {
      try {
        const adminId = req.query.adminId as string | undefined;
        const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;

        const auditLog = await adminAuthService.getAuditLog(adminId, limit);

        res.json({
          success: true,
          data: auditLog
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch audit log'
        });
      }
    }
  );

  /**
   * GET /api/admin/me
   * Get current admin user info
   */
  router.get(
    '/me',
    adminAuthMiddleware,
    async (req: Request, res: Response) => {
      try {
        const admin = await adminAuthService.getAdminById(req.admin!.userId);

        if (!admin) {
          return res.status(404).json({
            success: false,
            error: 'Admin user not found'
          });
        }

        const { passwordHash, ...sanitized } = admin;

        res.json({
          success: true,
          data: sanitized
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Failed to fetch admin user'
        });
      }
    }
  );

  return router;
}
