/**
 * Monitoring and Performance API Routes
 * Provides system health metrics and performance monitoring
 */

import { Router, Request, Response } from 'express';
import { performanceMonitor } from '../services/performance-monitor';
import { logger } from '../services/logger';

const router = Router();

/**
 * GET /api/monitoring/health
 * Get system health metrics
 */
router.get('/health', async (req: Request, res: Response) => {
  try {
    const healthMetrics = performanceMonitor.getSystemHealthMetrics();
    
    res.json({
      status: 'healthy',
      metrics: healthMetrics
    });
  } catch (error) {
    console.error('Error getting health metrics:', error);
    res.status(500).json({
      error: 'Failed to retrieve health metrics',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/monitoring/performance
 * Get detailed performance metrics by operation type
 */
router.get('/performance', async (req: Request, res: Response) => {
  try {
    const operationMetrics = performanceMonitor.getOperationMetrics();
    
    res.json({
      metrics: operationMetrics,
      timestamp: new Date()
    });
  } catch (error) {
    console.error('Error getting performance metrics:', error);
    res.status(500).json({
      error: 'Failed to retrieve performance metrics',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/monitoring/summary
 * Get performance summary as text
 */
router.get('/summary', async (req: Request, res: Response) => {
  try {
    const summary = performanceMonitor.getPerformanceSummary();
    
    res.type('text/plain').send(summary);
  } catch (error) {
    console.error('Error getting performance summary:', error);
    res.status(500).json({
      error: 'Failed to retrieve performance summary',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /api/monitoring/logs
 * Get recent logs with optional filtering
 */
router.get('/logs', async (req: Request, res: Response) => {
  try {
    const { category, level, limit } = req.query;
    
    let logs;
    if (category) {
      logs = logger.getLogsByCategory(category as any, limit ? parseInt(limit as string) : undefined);
    } else if (level) {
      logs = logger.getLogsByLevel(level as any, limit ? parseInt(limit as string) : undefined);
    } else {
      logs = logger.getAllLogs(limit ? parseInt(limit as string) : 100);
    }
    
    res.json({
      logs,
      count: logs.length,
      timestamp: new Date()
    });
  } catch (error) {
    console.error('Error getting logs:', error);
    res.status(500).json({
      error: 'Failed to retrieve logs',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
