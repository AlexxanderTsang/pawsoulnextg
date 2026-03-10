/**
 * Analytics API Routes
 */

import { Router, Request, Response } from 'express';
import { AnalyticsService } from '../services/analytics.js';
import { AnalyticsReportingService } from '../services/analytics-reporting.js';
import { adminAuthMiddleware } from '../middleware/admin-auth.js';

export function createAnalyticsRoutes(
  analyticsService: AnalyticsService,
  reportingService: AnalyticsReportingService
): Router {
  const router = Router();

  // All analytics routes require admin authentication
  router.use(adminAuthMiddleware);

  /**
   * GET /api/analytics/engagement/:userId - Get user engagement metrics
   */
  router.get('/engagement/:userId', async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;

      const metrics = await analyticsService.getUserEngagementMetrics(userId);

      if (!metrics) {
        return res.status(404).json({
          success: false,
          error: 'User engagement metrics not found'
        });
      }

      res.json({
        success: true,
        data: metrics
      });
    } catch (error) {
      console.error('Error retrieving user engagement metrics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve user engagement metrics',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  /**
   * GET /api/analytics/daily-active-users - Get daily active users
   */
  router.get('/daily-active-users', async (req: Request, res: Response) => {
    try {
      const { startDate, endDate } = req.query;

      if (!startDate || !endDate) {
        return res.status(400).json({
          success: false,
          error: 'startDate and endDate query parameters are required'
        });
      }

      const metrics = await analyticsService.getDailyActiveUsers(
        startDate as string,
        endDate as string
      );

      res.json({
        success: true,
        data: metrics
      });
    } catch (error) {
      console.error('Error retrieving daily active users:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve daily active users',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  /**
   * GET /api/analytics/aggregated - Get aggregated engagement metrics
   */
  router.get('/aggregated', async (req: Request, res: Response) => {
    try {
      const metrics = await analyticsService.getAggregatedEngagementMetrics();

      res.json({
        success: true,
        data: metrics
      });
    } catch (error) {
      console.error('Error retrieving aggregated metrics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve aggregated metrics',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  /**
   * POST /api/analytics/reports/generate - Generate analytics report
   */
  router.post('/reports/generate', async (req: Request, res: Response) => {
    try {
      const { startDate, endDate } = req.body;

      if (!startDate || !endDate) {
        return res.status(400).json({
          success: false,
          error: 'startDate and endDate are required'
        });
      }

      const report = await reportingService.generateReport(startDate, endDate);

      res.json({
        success: true,
        data: report
      });
    } catch (error) {
      console.error('Error generating analytics report:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate analytics report',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  /**
   * POST /api/analytics/reports/export - Export analytics report
   */
  router.post('/reports/export', async (req: Request, res: Response) => {
    try {
      const { startDate, endDate, format = 'json', includePersonalData = false, anonymize = true } = req.body;

      if (!startDate || !endDate) {
        return res.status(400).json({
          success: false,
          error: 'startDate and endDate are required'
        });
      }

      if (!['json', 'csv', 'pdf'].includes(format)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid format. Must be json, csv, or pdf'
        });
      }

      // Generate report
      const report = await reportingService.generateReport(startDate, endDate);

      // Export in requested format
      const exportedData = await reportingService.exportReport(report, {
        format,
        includePersonalData,
        anonymize
      });

      // Set appropriate content type
      let contentType = 'application/json';
      let filename = `analytics-report-${Date.now()}.json`;
      
      if (format === 'csv') {
        contentType = 'text/csv';
        filename = `analytics-report-${Date.now()}.csv`;
      } else if (format === 'pdf') {
        contentType = 'application/pdf';
        filename = `analytics-report-${Date.now()}.pdf`;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(exportedData);
    } catch (error) {
      console.error('Error exporting analytics report:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to export analytics report',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  return router;
}
