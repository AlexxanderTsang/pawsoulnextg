/**
 * Admin Authentication and Authorization Middleware
 */

import { Request, Response, NextFunction } from 'express';
import { AdminAuthService } from '@/services/admin-auth';
import { AdminAuthToken } from '@/types/auth';

// Extend Request type to include admin
declare global {
  namespace Express {
    interface Request {
      admin?: AdminAuthToken;
    }
  }
}

let adminAuthServiceInstance: AdminAuthService;

export function setAdminAuthService(adminAuthService: AdminAuthService) {
  adminAuthServiceInstance = adminAuthService;
}

/**
 * Middleware to authenticate admin users
 */
export function adminAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    if (!adminAuthServiceInstance) {
      return res.status(500).json({
        success: false,
        error: 'Admin authentication service not initialized'
      });
    }

    const token = adminAuthServiceInstance.extractTokenFromHeader(req.headers.authorization);

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided'
      });
    }

    const decoded = adminAuthServiceInstance.verifyToken(token);
    req.admin = decoded;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token'
    });
  }
}

/**
 * Middleware to check if admin has required permission
 */
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (!adminAuthServiceInstance) {
      return res.status(500).json({
        success: false,
        error: 'Admin authentication service not initialized'
      });
    }

    if (!adminAuthServiceInstance.hasPermission(req.admin, permission)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        required: permission
      });
    }

    next();
  };
}

/**
 * Middleware to check if admin has any of the required permissions
 */
export function requireAnyPermission(permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (!adminAuthServiceInstance) {
      return res.status(500).json({
        success: false,
        error: 'Admin authentication service not initialized'
      });
    }

    if (!adminAuthServiceInstance.hasAnyPermission(req.admin, permissions)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        required: permissions
      });
    }

    next();
  };
}

/**
 * Middleware to check if admin has all of the required permissions
 */
export function requireAllPermissions(permissions: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (!adminAuthServiceInstance) {
      return res.status(500).json({
        success: false,
        error: 'Admin authentication service not initialized'
      });
    }

    if (!adminAuthServiceInstance.hasAllPermissions(req.admin, permissions)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        required: permissions
      });
    }

    next();
  };
}

/**
 * Middleware to check if admin has specific role
 */
export function requireRole(role: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.admin) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (req.admin.role !== role) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient role',
        required: role,
        current: req.admin.role
      });
    }

    next();
  };
}
