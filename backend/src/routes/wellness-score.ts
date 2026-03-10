/**
 * Wellness Score API Routes
 */

import { Router, Request, Response } from 'express';
import { WellnessScoreService } from '@/services/wellness-score';
import { authMiddleware } from '@/middleware/auth';
import { petAuthorizationMiddleware } from '@/middleware/pet-authorization';
import { DatabaseService } from '@/services/database';

export function createWellnessScoreRoutes(wellnessScoreService: WellnessScoreService, db: DatabaseService): Router {
  const router = Router();

  // GET /api/wellness-score/:petId - Get current wellness score for a pet
  router.get('/wellness-score/:petId', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      const { petId } = req.params;

      // Get current wellness score
      let wellnessScore = await wellnessScoreService.getCurrentWellnessScore(petId);

      // If no wellness score exists, calculate one
      if (!wellnessScore) {
        wellnessScore = await wellnessScoreService.calculateWellnessScore(petId);
      }

      res.json({
        success: true,
        data: {
          id: wellnessScore.id,
          petId: wellnessScore.petId,
          overallScore: wellnessScore.overallScore,
          components: {
            glucoseStability: wellnessScore.components.glucoseStability,
            activityLevel: wellnessScore.components.activityLevel,
            moodIndicator: wellnessScore.components.moodIndicator,
            goalProgress: wellnessScore.components.goalProgress
          },
          trendDirection: wellnessScore.trendDirection,
          explanation: wellnessScore.explanation,
          lastUpdated: wellnessScore.lastUpdated
        }
      });

    } catch (error) {
      console.error('Error retrieving wellness score:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve wellness score',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/wellness-score/:petId/history - Get wellness score history for a pet
  router.get('/wellness-score/:petId/history', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { petId } = req.params;
      const { days = '30' } = req.query;
      const userId = (req as any).user.userId;

      // Verify user has access to this pet
      const pet = await db.get('SELECT user_id FROM pets WHERE id = ?', [petId]);
      if (!pet) {
        return res.status(404).json({
          success: false,
          error: 'Pet not found'
        });
      }

      if (pet.user_id !== userId) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }

      // Get wellness score history
      const history = await wellnessScoreService.getWellnessScoreHistory(petId, parseInt(days as string));

      res.json({
        success: true,
        data: {
          petId: history.petId,
          scores: history.scores.map(score => ({
            timestamp: score.timestamp,
            overallScore: score.overallScore,
            components: score.components
          })),
          periodDays: parseInt(days as string)
        }
      });

    } catch (error) {
      console.error('Error retrieving wellness score history:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve wellness score history',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/wellness-score/:petId/calculate - Manually trigger wellness score calculation
  router.post('/wellness-score/:petId/calculate', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { petId } = req.params;
      const userId = (req as any).user.userId;

      // Verify user has access to this pet
      const pet = await db.get('SELECT user_id FROM pets WHERE id = ?', [petId]);
      if (!pet) {
        return res.status(404).json({
          success: false,
          error: 'Pet not found'
        });
      }

      if (pet.user_id !== userId) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }

      // Calculate wellness score
      const wellnessScore = await wellnessScoreService.calculateWellnessScore(petId);

      res.json({
        success: true,
        data: {
          id: wellnessScore.id,
          petId: wellnessScore.petId,
          overallScore: wellnessScore.overallScore,
          components: wellnessScore.components,
          trendDirection: wellnessScore.trendDirection,
          explanation: wellnessScore.explanation,
          lastUpdated: wellnessScore.lastUpdated
        },
        message: 'Wellness score calculated successfully'
      });

    } catch (error) {
      console.error('Error calculating wellness score:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to calculate wellness score',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  return router;
}
