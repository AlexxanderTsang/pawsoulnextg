/**
 * Authentication Middleware
 */

import { Request, Response, NextFunction } from 'express';
import { AuthService } from '@/services/auth';

// Extend Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
      };
    }
  }
}

let authServiceInstance: AuthService;

export function setAuthService(authService: AuthService) {
  authServiceInstance = authService;
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    if (!authServiceInstance) {
      return res.status(500).json({
        success: false,
        error: 'Authentication service not initialized'
      });
    }

    const token = authServiceInstance.extractTokenFromHeader(req.headers.authorization);
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided'
      });
    }

    const decoded = authServiceInstance.verifyToken(token);
    req.user = {
      userId: decoded.userId,
      email: decoded.email
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token'
    });
  }
}