/**
 * Express Application Setup
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { DatabaseService } from '@/services/database';
import { AuthService } from '@/services/auth';
import { AdminAuthService } from '@/services/admin-auth';
import { AdminDashboardService } from '@/services/admin-dashboard';
import { VoltageService } from '@/services/voltage';
import { MQTTService } from '@/services/mqtt';
import { GlucoseAnalysisService } from '@/services/glucose-analysis';
import { WellnessScoreService } from '@/services/wellness-score';
import { GoalService } from '@/services/goal';
import { GoalEvaluationService } from '@/services/goal-evaluation';
import { WorkflowOrchestrationService } from '@/services/workflow-orchestration';
import { WorkflowSchedulerService } from '@/services/workflow-scheduler';
import { WeeklyReportService } from '@/services/weekly-report';
import { AnalyticsService } from '@/services/analytics';
import { AnalyticsReportingService } from '@/services/analytics-reporting';
import { VeterinarianAccessService } from '@/services/veterinarian-access';
import { ClinicalDataService } from '@/services/clinical-data';
import { ReagentCalibrationService } from '@/services/reagent-calibration';
import { setAuthService } from '@/middleware/auth';
import { setAdminAuthService } from '@/middleware/admin-auth';
import { setPetAuthorizationDatabase } from '@/middleware/pet-authorization';
import { rateLimiters } from '@/middleware/rate-limit';
import { createAuthRoutes } from '@/routes/auth';
import { createAdminRoutes } from '@/routes/admin';
import { createAdminDashboardRoutes } from '@/routes/admin-dashboard';
import { createVoltageRoutes } from '@/routes/voltage';
import { createWellnessScoreRoutes } from '@/routes/wellness-score';
import { createWorkflowMonitoringRoutes } from '@/routes/workflow-monitoring';
import { createPetRoutes } from '@/routes/pets';
import goalsRouter from '@/routes/goals';
import weeklyReportsRouter from '@/routes/weekly-reports';
import monitoringRouter from '@/routes/monitoring';
import { createAnalyticsRoutes } from '@/routes/analytics';
import veterinarianRouter, { setVeterinarianAccessService, setClinicalDataService } from '@/routes/veterinarian';
import { createReagentCalibrationRoutes } from '@/routes/reagent-calibration';

export class App {
  public express: express.Application;
  private db!: DatabaseService;
  private authService!: AuthService;
  private adminAuthService!: AdminAuthService;
  private adminDashboardService!: AdminDashboardService;
  private glucoseAnalysisService!: GlucoseAnalysisService;
  private wellnessScoreService!: WellnessScoreService;
  private goalService!: GoalService;
  private goalEvaluationService!: GoalEvaluationService;
  private voltageService!: VoltageService;
  private mqttService!: MQTTService;
  private workflowOrchestrationService!: WorkflowOrchestrationService;
  private workflowSchedulerService!: WorkflowSchedulerService;
  private weeklyReportService!: WeeklyReportService;
  private analyticsService!: AnalyticsService;
  private analyticsReportingService!: AnalyticsReportingService;
  private veterinarianAccessService!: VeterinarianAccessService;
  private clinicalDataService!: ClinicalDataService;
  private reagentCalibrationService!: ReagentCalibrationService;

  constructor() {
    this.express = express();
  }

  async initialize(): Promise<void> {
    await this.initializeServices();
    this.initializeMiddleware();
    this.initializeRoutes();
    this.initializeErrorHandling();
  }

  private async initializeServices(): Promise<void> {
    // Initialize database
    this.db = new DatabaseService();
    await this.db.initialize();
    
    // Initialize analytics service and tables
    this.analyticsService = new AnalyticsService(this.db);
    await this.analyticsService.initializeTables();
    this.analyticsReportingService = new AnalyticsReportingService(this.db);
    
    // Initialize services
    this.authService = new AuthService(this.db);
    this.adminAuthService = new AdminAuthService(this.db);
    this.adminDashboardService = new AdminDashboardService(this.db, this.adminAuthService);
    this.glucoseAnalysisService = new GlucoseAnalysisService(this.db);
    this.wellnessScoreService = new WellnessScoreService(this.db);
    this.goalService = new GoalService(this.db);
    this.goalEvaluationService = new GoalEvaluationService(this.db, this.goalService);
    this.weeklyReportService = new WeeklyReportService(this.db, this.goalService, this.wellnessScoreService);
    this.voltageService = new VoltageService(this.db, this.glucoseAnalysisService);
    this.mqttService = new MQTTService(this.voltageService);
    this.workflowOrchestrationService = new WorkflowOrchestrationService(
      this.db,
      this.voltageService,
      this.glucoseAnalysisService,
      this.wellnessScoreService,
      this.goalEvaluationService,
      this.mqttService
    );
    this.workflowSchedulerService = new WorkflowSchedulerService(
      this.db,
      this.goalEvaluationService,
      this.weeklyReportService
    );
    this.veterinarianAccessService = new VeterinarianAccessService(this.db, this.adminAuthService);
    this.clinicalDataService = new ClinicalDataService(this.db, this.veterinarianAccessService);
    this.reagentCalibrationService = new ReagentCalibrationService(this.db);
    
    // Set auth service for middleware
    setAuthService(this.authService);
    setAdminAuthService(this.adminAuthService);
    setVeterinarianAccessService(this.veterinarianAccessService);
    setClinicalDataService(this.clinicalDataService);
    
    // Set database for pet authorization middleware
    setPetAuthorizationDatabase(this.db);
  }

  private initializeMiddleware(): void {
    // Trust one reverse proxy (nginx) so req.ip resolves to the client IP.
    this.express.set('trust proxy', 1);

    // Security middleware
    this.express.use(helmet());
    
    // CORS configuration
    const configuredOrigins = process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(',').map(origin => origin.trim()).filter(Boolean)
      : ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:8080'];

    this.express.use(cors({
      origin: (origin, callback) => {
        // Allow non-browser clients and same-origin server-side requests.
        if (!origin || configuredOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true
    }));
    
    // Body parsing middleware
    this.express.use(express.json({ limit: '10mb' }));
    this.express.use(express.urlencoded({ extended: true }));
    
    // Request logging
    this.express.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
      next();
    });
  }

  private initializeRoutes(): void {
    // Health check endpoint
    this.express.get('/health', async (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        database: await this.db.isHealthy(),
        mqtt: this.mqttService.isConnected()
      });
    });

    // API routes
    this.express.use('/api/auth', createAuthRoutes(this.authService));
    this.express.use('/api/admin', rateLimiters.auth, createAdminRoutes(this.adminAuthService));
    this.express.use('/api/admin', rateLimiters.read, createAdminDashboardRoutes(this.adminDashboardService));
    this.express.use('/api', rateLimiters.api, createPetRoutes(this.db));
    this.express.use('/api', rateLimiters.api, createVoltageRoutes(this.voltageService, this.mqttService));
    this.express.use('/api', rateLimiters.read, createWellnessScoreRoutes(this.wellnessScoreService, this.db));
    this.express.use('/api', rateLimiters.read, createWorkflowMonitoringRoutes(this.workflowOrchestrationService, this.workflowSchedulerService));
    this.express.use('/api', rateLimiters.api, goalsRouter);
    this.express.use('/api/weekly-reports', rateLimiters.read, weeklyReportsRouter);
    this.express.use('/api/monitoring', rateLimiters.read, monitoringRouter);
    this.express.use('/api/analytics', rateLimiters.read, createAnalyticsRoutes(this.analyticsService, this.analyticsReportingService));
    this.express.use('/api/veterinarian', rateLimiters.api, veterinarianRouter);
    this.express.use(
      '/api/admin',
      rateLimiters.api,
      createReagentCalibrationRoutes(this.reagentCalibrationService)
    );

    // 404 handler
    this.express.use('*', (req, res) => {
      res.status(404).json({
        success: false,
        error: 'Endpoint not found'
      });
    });
  }

  private initializeErrorHandling(): void {
    // Global error handler
    this.express.use((error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      console.error('Unhandled error:', error);
      
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
      });
    });
  }

  private canStartWithoutMqtt(): boolean {
    const runtimeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
    const explicitlyAllowed = process.env.ALLOW_START_WITHOUT_MQTT === 'true';
    return runtimeEnv === 'development' || runtimeEnv === 'test' || explicitlyAllowed;
  }

  public async start(port: number): Promise<void> {
    try {
      const skipMqtt = process.env.SKIP_MQTT === 'true';

      if (skipMqtt) {
        console.warn('SKIP_MQTT=true detected; starting without MQTT connection');
      } else {
        // Connect to MQTT broker. For local development, allow app startup even when broker is unavailable.
        try {
          await this.mqttService.connect();
          console.log('MQTT service connected');
        } catch (mqttError) {
          if (!this.canStartWithoutMqtt()) {
            throw mqttError;
          }
          console.warn('MQTT connection failed; continuing startup without MQTT in local mode');
        }
      }
      
      // Initialize workflow scheduler
      await this.workflowSchedulerService.initialize();
      console.log('Workflow scheduler initialized');
      
      // Start Express server
      this.express.listen(port, () => {
        console.log(`PawSoul Backend API server running on port ${port}`);
        console.log(`Health check: http://localhost:${port}/health`);
      });
      
    } catch (error) {
      console.error('Failed to start application:', error);
      process.exit(1);
    }
  }

  public async stop(): Promise<void> {
    try {
      await this.workflowSchedulerService.stop();
      await this.mqttService.disconnect();
      await this.db.close();
      console.log('Application stopped gracefully');
    } catch (error) {
      console.error('Error stopping application:', error);
    }
  }

  // Getters for testing
  public getDatabase(): DatabaseService {
    return this.db;
  }

  public getAuthService(): AuthService {
    return this.authService;
  }

  public getAdminAuthService(): AdminAuthService {
    return this.adminAuthService;
  }

  public getVoltageService(): VoltageService {
    return this.voltageService;
  }

  public getGlucoseAnalysisService(): GlucoseAnalysisService {
    return this.glucoseAnalysisService;
  }

  public getWellnessScoreService(): WellnessScoreService {
    return this.wellnessScoreService;
  }

  public getGoalService(): GoalService {
    return this.goalService;
  }

  public getGoalEvaluationService(): GoalEvaluationService {
    return this.goalEvaluationService;
  }

  public getMQTTService(): MQTTService {
    return this.mqttService;
  }

  public getWorkflowOrchestrationService(): WorkflowOrchestrationService {
    return this.workflowOrchestrationService;
  }

  public getWorkflowSchedulerService(): WorkflowSchedulerService {
    return this.workflowSchedulerService;
  }

  public getAnalyticsService(): AnalyticsService {
    return this.analyticsService;
  }
}
