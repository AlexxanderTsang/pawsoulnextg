/**
 * Goal Achievement API Routes
 * Implements endpoints for goal management and progress tracking
 * Requirements 4.4, 4.5
 */

import express, { NextFunction, Request, Response } from 'express';
import { GoalService } from '../services/goal.js';
import { GoalEvaluationService } from '../services/goal-evaluation.js';
import { DatabaseService } from '../services/database.js';
import { authMiddleware } from '../middleware/auth.js';
import { petAuthorizationMiddleware } from '../middleware/pet-authorization.js';

const router = express.Router();

// Initialize services
const db = new DatabaseService();
const goalService = new GoalService(db);
const evaluationService = new GoalEvaluationService(db, goalService);
let initializationPromise: Promise<void> | null = null;

async function ensureInitialized(): Promise<void> {
  if (!initializationPromise) {
    initializationPromise = db.initialize();
  }
  await initializationPromise;
}

router.use(async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await ensureInitialized();
    next();
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/goals
 * Create a new goal for a pet
 * Requirement 4.4: Implement POST /api/goals endpoint for setting new goals
 */
router.post('/goals', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
  try {
    const {
      petId,
      title,
      description,
      goalType,
      targetMetric,
      targetValue,
      unit,
      timeline
    } = req.body;

    // Validate required fields
    if (!petId || !title || !goalType || !targetMetric || !targetValue || !unit || !timeline) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['petId', 'title', 'goalType', 'targetMetric', 'targetValue', 'unit', 'timeline']
      });
    }

    // Validate goal type
    const validGoalTypes = ['glucose_stability', 'activity', 'hydration', 'calorie_intake', 'custom'];
    if (!validGoalTypes.includes(goalType)) {
      return res.status(400).json({
        error: 'Invalid goal type',
        validTypes: validGoalTypes
      });
    }

    // Get userId from authenticated token
    const userId = (req as any).user.userId;

    // Create goal
    const goal = await goalService.createGoal(
      petId,
      userId,
      title,
      description || '',
      goalType,
      targetMetric,
      targetValue,
      unit,
      new Date(timeline)
    );

    res.status(201).json({
      success: true,
      goal
    });
  } catch (error) {
    console.error('Error creating goal:', error);
    res.status(500).json({
      error: 'Failed to create goal',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/goals/:petId/progress
 * Get progress tracking for all goals of a pet
 * Requirement 4.4: Create GET /api/goals/{petId}/progress endpoint for progress tracking
 */
router.get('/goals/:petId/progress', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { petId } = req.params;

    // Get all goals for the pet
    const goals = await goalService.getGoalsByPetId(petId);

    // Calculate achievement for each goal
    const goalsWithProgress = await Promise.all(
      goals.map(async (goal) => {
        const achievement = await goalService.calculateGoalAchievement(goal.id);
        const progressHistory = await goalService.getGoalProgressHistory(goal.id);
        
        return {
          ...goal,
          achievement,
          progressHistory: progressHistory.slice(0, 10) // Last 10 progress updates
        };
      })
    );

    res.json({
      success: true,
      petId,
      goals: goalsWithProgress,
      totalGoals: goals.length,
      activeGoals: goals.filter(g => g.status === 'active').length,
      achievedGoals: goals.filter(g => g.status === 'achieved').length
    });
  } catch (error) {
    console.error('Error fetching goal progress:', error);
    res.status(500).json({
      error: 'Failed to fetch goal progress',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/goals/:goalId
 * Get details of a specific goal
 */
router.get('/goals/:goalId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { goalId } = req.params;

    const goal = await goalService.getGoalById(goalId);
    
    if (!goal) {
      return res.status(404).json({
        error: 'Goal not found'
      });
    }

    const achievement = await goalService.calculateGoalAchievement(goalId);
    const progressHistory = await goalService.getGoalProgressHistory(goalId);

    res.json({
      success: true,
      goal,
      achievement,
      progressHistory
    });
  } catch (error) {
    console.error('Error fetching goal:', error);
    res.status(500).json({
      error: 'Failed to fetch goal',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * PUT /api/goals/:goalId/status
 * Update goal status (active, achieved, missed, paused)
 */
router.put('/goals/:goalId/status', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { goalId } = req.params;
    const { status } = req.body;

    const validStatuses = ['active', 'achieved', 'missed', 'paused'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        error: 'Invalid status',
        validStatuses
      });
    }

    await goalService.updateGoalStatus(goalId, status);

    res.json({
      success: true,
      message: `Goal status updated to ${status}`
    });
  } catch (error) {
    console.error('Error updating goal status:', error);
    res.status(500).json({
      error: 'Failed to update goal status',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/goals/:goalId/evaluate
 * Manually trigger goal evaluation
 */
router.post('/goals/:goalId/evaluate', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { goalId } = req.params;
    const { recentGlucoseReadings, recentActivityData, recentHydrationData, recentCalorieData } = req.body;

    const goal = await goalService.getGoalById(goalId);
    
    if (!goal) {
      return res.status(404).json({
        error: 'Goal not found'
      });
    }

    // Evaluate goal with provided data
    await evaluationService.evaluateGoalProgress({
      goal,
      recentGlucoseReadings,
      recentActivityData,
      recentHydrationData,
      recentCalorieData
    });

    // Get updated goal and achievement
    const updatedGoal = await goalService.getGoalById(goalId);
    const achievement = await goalService.calculateGoalAchievement(goalId);

    res.json({
      success: true,
      goal: updatedGoal,
      achievement,
      message: 'Goal evaluation completed'
    });
  } catch (error) {
    console.error('Error evaluating goal:', error);
    res.status(500).json({
      error: 'Failed to evaluate goal',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/goals/:goalId/notifications
 * Create a goal achievement notification
 * Requirement 4.5: Add goal achievement notification system
 */
router.post('/goals/:goalId/notifications', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { goalId } = req.params;
    const { notificationType, message, context } = req.body;

    const goal = await goalService.getGoalById(goalId);
    
    if (!goal) {
      return res.status(404).json({
        error: 'Goal not found'
      });
    }

    const validTypes = ['milestone', 'achieved', 'missed', 'reminder'];
    if (!validTypes.includes(notificationType)) {
      return res.status(400).json({
        error: 'Invalid notification type',
        validTypes
      });
    }

    const notification = await goalService.createGoalNotification(
      goalId,
      goal.petId,
      goal.userId,
      notificationType,
      message,
      context || ''
    );

    res.status(201).json({
      success: true,
      notification
    });
  } catch (error) {
    console.error('Error creating notification:', error);
    res.status(500).json({
      error: 'Failed to create notification',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/goals/pet/:petId/active
 * Get all active goals for a pet
 */
router.get('/goals/pet/:petId/active', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { petId } = req.params;

    const activeGoals = await goalService.getActiveGoalsByPetId(petId);

    // Calculate achievement for each active goal
    const goalsWithAchievement = await Promise.all(
      activeGoals.map(async (goal) => {
        const achievement = await goalService.calculateGoalAchievement(goal.id);
        return {
          ...goal,
          achievement
        };
      })
    );

    res.json({
      success: true,
      petId,
      activeGoals: goalsWithAchievement,
      count: activeGoals.length
    });
  } catch (error) {
    console.error('Error fetching active goals:', error);
    res.status(500).json({
      error: 'Failed to fetch active goals',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /api/goals/pet/:petId/evaluate-all
 * Evaluate all active goals for a pet
 */
router.post('/goals/pet/:petId/evaluate-all', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { petId } = req.params;

    await evaluationService.evaluateAllGoalsForPet(petId);

    const activeGoals = await goalService.getActiveGoalsByPetId(petId);
    const goalsWithAchievement = await Promise.all(
      activeGoals.map(async (goal) => {
        const achievement = await goalService.calculateGoalAchievement(goal.id);
        return {
          ...goal,
          achievement
        };
      })
    );

    res.json({
      success: true,
      message: 'All goals evaluated',
      goals: goalsWithAchievement
    });
  } catch (error) {
    console.error('Error evaluating all goals:', error);
    res.status(500).json({
      error: 'Failed to evaluate all goals',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
