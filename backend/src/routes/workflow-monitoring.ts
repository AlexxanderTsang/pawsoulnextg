/**
 * Workflow Monitoring API Routes
 * Provides endpoints for monitoring the end-to-end workflow execution
 */

import { Router, Request, Response } from 'express';
import { WorkflowOrchestrationService } from '@/services/workflow-orchestration';
import { WorkflowSchedulerService } from '@/services/workflow-scheduler';
import { authMiddleware } from '@/middleware/auth';

export function createWorkflowMonitoringRoutes(
  workflowService: WorkflowOrchestrationService,
  schedulerService: WorkflowSchedulerService
): Router {
  const router = Router();

  // GET /api/workflow/statistics - Get workflow execution statistics
  router.get('/workflow/statistics', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { hours = '24' } = req.query;
      const hoursNum = parseInt(hours as string);

      if (isNaN(hoursNum) || hoursNum < 1 || hoursNum > 168) {
        return res.status(400).json({
          success: false,
          error: 'Invalid hours parameter (must be between 1 and 168)'
        });
      }

      const statistics = await workflowService.getWorkflowStatistics(hoursNum);

      res.json({
        success: true,
        data: {
          period: `Last ${hoursNum} hours`,
          statistics
        }
      });

    } catch (error) {
      console.error('Error retrieving workflow statistics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve workflow statistics',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/workflow/history - Get workflow execution history
  router.get('/workflow/history', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { limit = '50' } = req.query;
      const limitNum = parseInt(limit as string);

      if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
        return res.status(400).json({
          success: false,
          error: 'Invalid limit parameter (must be between 1 and 100)'
        });
      }

      const history = await workflowService.getWorkflowHistory(limitNum);

      res.json({
        success: true,
        data: {
          workflows: history,
          count: history.length
        }
      });

    } catch (error) {
      console.error('Error retrieving workflow history:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve workflow history',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/workflow/scheduler/status - Get scheduler status
  router.get('/workflow/scheduler/status', authMiddleware, async (req: Request, res: Response) => {
    try {
      const status = schedulerService.getSchedulerStatus();

      res.json({
        success: true,
        data: {
          tasks: status
        }
      });

    } catch (error) {
      console.error('Error retrieving scheduler status:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve scheduler status',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/workflow/trigger/goal-evaluation/:petId - Manually trigger goal evaluation
  router.post('/workflow/trigger/goal-evaluation/:petId', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { petId } = req.params;

      await schedulerService.triggerGoalEvaluation(petId);

      res.json({
        success: true,
        message: 'Goal evaluation triggered successfully',
        data: {
          petId
        }
      });

    } catch (error) {
      console.error('Error triggering goal evaluation:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to trigger goal evaluation',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/workflow/trigger/weekly-report/:petId - Manually trigger weekly report
  router.post('/workflow/trigger/weekly-report/:petId', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { petId } = req.params;
      const userId = (req as any).user.userId;

      await schedulerService.triggerWeeklyReport(petId, userId);

      res.json({
        success: true,
        message: 'Weekly report generation triggered successfully',
        data: {
          petId
        }
      });

    } catch (error) {
      console.error('Error triggering weekly report:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to trigger weekly report',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  return router;
}
