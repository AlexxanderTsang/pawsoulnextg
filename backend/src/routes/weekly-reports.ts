/**
 * Weekly Reports API Routes
 * Implements endpoints for weekly goal achievement reporting
 * Requirements 6.5
 */

import { Router, Request, Response, NextFunction } from 'express';
import { WeeklyReportService } from '../services/weekly-report.js';
import { GoalService } from '../services/goal.js';
import { WellnessScoreService } from '../services/wellness-score.js';
import { DatabaseService } from '../services/database.js';
import { authMiddleware } from '../middleware/auth.js';
import { petAuthorizationMiddleware } from '../middleware/pet-authorization.js';

const router = Router();

// Initialize services
const db = new DatabaseService();
const goalService = new GoalService(db);
const wellnessScoreService = new WellnessScoreService(db);
const weeklyReportService = new WeeklyReportService(db, goalService, wellnessScoreService);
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
 * GET /api/weekly-reports/:petId
 * Get weekly reports for a pet
 * Requirement 6.5: Implement GET /api/weekly-reports/{petId} endpoint
 */
router.get('/:petId', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
  try {
    const { petId } = req.params;
    const limit = parseInt(req.query.limit as string) || 10;

    // Get weekly reports for the pet
    const reports = await weeklyReportService.getWeeklyReportsByPetId(petId, limit);

    res.json({
      success: true,
      data: reports,
      count: reports.length
    });
  } catch (error) {
    console.error('Error fetching weekly reports:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch weekly reports'
    });
  }
});

/**
 * GET /api/weekly-reports/:petId/latest
 * Get the most recent weekly report for a pet
 */
router.get('/:petId/latest', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { petId } = req.params;

    // Get most recent weekly report
    const report = await weeklyReportService.getMostRecentWeeklyReport(petId);

    if (!report) {
      return res.status(404).json({
        success: false,
        error: 'No weekly reports found for this pet'
      });
    }

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    console.error('Error fetching latest weekly report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch latest weekly report'
    });
  }
});

/**
 * POST /api/weekly-reports/:petId/generate
 * Generate a new weekly report for a pet
 * Requirement 6.5: Add automated weekly report generation scheduling
 */
router.post('/:petId/generate', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { petId } = req.params;
    const userId = (req as any).user.userId;

    // Get week dates from request or use default (last 7 days)
    const weekEndDate = req.body.weekEndDate 
      ? new Date(req.body.weekEndDate) 
      : new Date();
    
    const weekStartDate = req.body.weekStartDate 
      ? new Date(req.body.weekStartDate) 
      : new Date(weekEndDate.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Generate weekly report
    const report = await weeklyReportService.generateWeeklyReport({
      petId,
      userId,
      weekStartDate,
      weekEndDate
    });

    res.status(201).json({
      success: true,
      data: report,
      message: 'Weekly report generated successfully'
    });
  } catch (error) {
    console.error('Error generating weekly report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate weekly report'
    });
  }
});

/**
 * GET /api/weekly-reports/report/:reportId
 * Get a specific weekly report by ID
 */
router.get('/report/:reportId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;

    // Get weekly report by ID
    const report = await weeklyReportService.getWeeklyReportById(reportId);

    if (!report) {
      return res.status(404).json({
        success: false,
        error: 'Weekly report not found'
      });
    }

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    console.error('Error fetching weekly report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch weekly report'
    });
  }
});

export default router;
