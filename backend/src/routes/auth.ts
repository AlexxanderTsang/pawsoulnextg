/**
 * Authentication API Routes
 */

import { Router, Request, Response } from 'express';
import { AuthService } from '@/services/auth';
import { LoginRequest, RegisterRequest } from '@/types/auth';
import { rateLimiters } from '@/middleware/rate-limit';

export function createAuthRoutes(authService: AuthService): Router {
  const router = Router();

  // POST /api/auth/register
  router.post('/register', rateLimiters.auth, async (req: Request, res: Response) => {
    try {
      const registerRequest: RegisterRequest = req.body;
      
      // Basic validation
      if (!registerRequest.email || !registerRequest.password || !registerRequest.confirmPassword) {
        return res.status(400).json({
          success: false,
          error: 'Email, password, and confirmPassword are required'
        });
      }

      // Password requirements are now enforced in AuthService
      const result = await authService.register(registerRequest);
      
      res.status(201).json({
        success: true,
        data: result
      });

    } catch (error) {
      console.error('Registration error:', error);
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Registration failed'
      });
    }
  });

  // POST /api/auth/login
  router.post('/login', rateLimiters.auth, async (req: Request, res: Response) => {
    try {
      const loginRequest: LoginRequest = req.body;
      
      // Basic validation
      if (!loginRequest.email || !loginRequest.password) {
        return res.status(400).json({
          success: false,
          error: 'Email and password are required'
        });
      }

      const result = await authService.login(loginRequest);
      
      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      console.error('Login error:', error);
      res.status(401).json({
        success: false,
        error: error instanceof Error ? error.message : 'Login failed'
      });
    }
  });

  // POST /api/auth/verify - Verify token validity
  router.post('/verify', async (req: Request, res: Response) => {
    try {
      const { token } = req.body;
      
      if (!token) {
        return res.status(400).json({
          success: false,
          error: 'Token is required'
        });
      }

      const decoded = authService.verifyToken(token);
      const user = await authService.getUserById(decoded.userId);
      
      if (!user) {
        return res.status(401).json({
          success: false,
          error: 'User not found'
        });
      }

      res.json({
        success: true,
        data: {
          valid: true,
          user: {
            id: user.id,
            email: user.email,
            createdAt: user.createdAt,
            lastLoginAt: user.lastLoginAt
          }
        }
      });

    } catch (error) {
      res.status(401).json({
        success: false,
        error: 'Invalid token'
      });
    }
  });

  return router;
}
