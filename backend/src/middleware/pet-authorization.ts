/**
 * Pet Data Authorization Middleware
 * Ensures users can only access their own pets' data
 */

import { Request, Response, NextFunction } from 'express';
import { DatabaseService } from '@/services/database';

let dbInstance: DatabaseService;

export function setPetAuthorizationDatabase(db: DatabaseService) {
  dbInstance = db;
}

/**
 * Middleware to verify user owns the pet
 * Expects petId in request params or body
 */
export async function petAuthorizationMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!dbInstance) {
      return res.status(500).json({
        success: false,
        error: 'Database service not initialized'
      });
    }

    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    // Get petId from params or body
    const petId = req.params.petId || req.body.petId;

    if (!petId) {
      return res.status(400).json({
        success: false,
        error: 'Pet ID is required'
      });
    }

    // Verify pet belongs to user
    const pet = await dbInstance.get(
      'SELECT id, user_id FROM pets WHERE id = ?',
      [petId]
    );

    if (!pet) {
      return res.status(404).json({
        success: false,
        error: 'Pet not found'
      });
    }

    if (pet.user_id !== req.user.userId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied. You do not have permission to access this pet\'s data'
      });
    }

    // Add pet to request for downstream use
    req.pet = {
      id: pet.id,
      userId: pet.user_id
    };

    next();
  } catch (error) {
    console.error('Pet authorization error:', error);
    return res.status(500).json({
      success: false,
      error: 'Authorization check failed'
    });
  }
}

// Extend Request type to include pet
declare global {
  namespace Express {
    interface Request {
      pet?: {
        id: string;
        userId: string;
      };
    }
  }
}
