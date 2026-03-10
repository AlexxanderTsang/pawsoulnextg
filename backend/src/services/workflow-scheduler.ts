/**
 * Workflow Scheduler Service
 * Implements automated triggers for voltage processing, goal evaluation, and weekly reports
 * Requirements: 1.5
 */

import { DatabaseService } from './database';
import { GoalEvaluationService } from './goal-evaluation';
import { WeeklyReportService } from './weekly-report';
import * as cron from 'node-cron';

export class WorkflowSchedulerService {
  private db: DatabaseService;
  private goalEvaluationService: GoalEvaluationService;
  private weeklyReportService: WeeklyReportService;
  private scheduledTasks: Map<string, cron.ScheduledTask> = new Map();

  constructor(
    db: DatabaseService,
    goalEvaluationService: GoalEvaluationService,
    weeklyReportService: WeeklyReportService
  ) {
    this.db = db;
    this.goalEvaluationService = goalEvaluationService;
    this.weeklyReportService = weeklyReportService;
  }

  /**
   * Initialize all automated workflow triggers
   */
  async initialize(): Promise<void> {
    console.log('Initializing workflow scheduler...');

    // Schedule goal evaluation trigger (runs every hour)
    this.scheduleGoalEvaluation();

    // Schedule weekly report generation (runs every Monday at 8 AM)
    this.scheduleWeeklyReports();

    console.log('Workflow scheduler initialized successfully');
  }

  /**
   * Schedule automated goal achievement evaluation
   * Runs every hour to evaluate all active goals for all pets
   */
  private scheduleGoalEvaluation(): void {
    const task = cron.schedule('0 * * * *', async () => {
      console.log('[Scheduler] Running automated goal evaluation...');
      
      try {
        // Get all pets with active goals
        const pets = await this.db.all(`
          SELECT DISTINCT pet_id 
          FROM behavioral_goals 
          WHERE status = 'active'
        `);

        console.log(`[Scheduler] Evaluating goals for ${pets.length} pets`);

        for (const pet of pets) {
          try {
            await this.goalEvaluationService.evaluateAllGoalsForPet(pet.pet_id);
          } catch (error) {
            console.error(`[Scheduler] Error evaluating goals for pet ${pet.pet_id}:`, error);
          }
        }

        console.log('[Scheduler] Goal evaluation completed');
      } catch (error) {
        console.error('[Scheduler] Error in goal evaluation trigger:', error);
      }
    });

    this.scheduledTasks.set('goal_evaluation', task);
    console.log('[Scheduler] Goal evaluation trigger scheduled (hourly)');
  }

  /**
   * Schedule automated weekly report generation
   * Runs every Monday at 8 AM to generate reports for all pets
   */
  private scheduleWeeklyReports(): void {
    // Cron format: minute hour day-of-month month day-of-week
    // '0 8 * * 1' = Every Monday at 8:00 AM
    const task = cron.schedule('0 8 * * 1', async () => {
      console.log('[Scheduler] Running automated weekly report generation...');
      
      try {
        // Get all active pets
        const pets = await this.db.all(`
          SELECT id, user_id 
          FROM pets
        `);

        console.log(`[Scheduler] Generating weekly reports for ${pets.length} pets`);

        for (const pet of pets) {
          try {
            const weekStartDate = new Date();
            weekStartDate.setDate(weekStartDate.getDate() - 7); // Last week
            const weekEndDate = new Date();
            
            await this.weeklyReportService.generateWeeklyReport({
              petId: pet.id,
              userId: pet.user_id,
              weekStartDate,
              weekEndDate
            });
          } catch (error) {
            console.error(`[Scheduler] Error generating weekly report for pet ${pet.id}:`, error);
          }
        }

        console.log('[Scheduler] Weekly report generation completed');
      } catch (error) {
        console.error('[Scheduler] Error in weekly report generation trigger:', error);
      }
    });

    this.scheduledTasks.set('weekly_reports', task);
    console.log('[Scheduler] Weekly report generation scheduled (Mondays at 8 AM)');
  }

  /**
   * Manually trigger goal evaluation for a specific pet
   */
  async triggerGoalEvaluation(petId: string): Promise<void> {
    console.log(`[Scheduler] Manual goal evaluation trigger for pet ${petId}`);
    await this.goalEvaluationService.evaluateAllGoalsForPet(petId);
  }

  /**
   * Manually trigger weekly report generation for a specific pet
   */
  async triggerWeeklyReport(petId: string, userId: string): Promise<void> {
    console.log(`[Scheduler] Manual weekly report trigger for pet ${petId}`);
    
    const weekStartDate = new Date();
    weekStartDate.setDate(weekStartDate.getDate() - 7); // Last week
    const weekEndDate = new Date();
    
    await this.weeklyReportService.generateWeeklyReport({
      petId,
      userId,
      weekStartDate,
      weekEndDate
    });
  }

  /**
   * Stop all scheduled tasks
   */
  async stop(): Promise<void> {
    console.log('Stopping workflow scheduler...');
    
    for (const [name, task] of this.scheduledTasks.entries()) {
      task.stop();
      console.log(`[Scheduler] Stopped task: ${name}`);
    }

    this.scheduledTasks.clear();
    console.log('Workflow scheduler stopped');
  }

  /**
   * Get status of all scheduled tasks
   */
  getSchedulerStatus(): {
    taskName: string;
    isRunning: boolean;
    schedule: string;
  }[] {
    return [
      {
        taskName: 'goal_evaluation',
        isRunning: this.scheduledTasks.has('goal_evaluation'),
        schedule: 'Every hour (0 * * * *)'
      },
      {
        taskName: 'weekly_reports',
        isRunning: this.scheduledTasks.has('weekly_reports'),
        schedule: 'Every Monday at 8 AM (0 8 * * 1)'
      }
    ];
  }
}
