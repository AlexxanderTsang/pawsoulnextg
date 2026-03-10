/**
 * Workflow Orchestration Service
 * Coordinates the end-to-end hardware-to-cloud-to-app workflow
 * Requirements: 1.5, 2.1, 5.4
 */

import { DatabaseService } from './database';
import { VoltageService } from './voltage';
import { GlucoseAnalysisService } from './glucose-analysis';
import { WellnessScoreService } from './wellness-score';
import { GoalEvaluationService } from './goal-evaluation';
import { MQTTService } from './mqtt';
import { performanceMonitor } from './performance-monitor';
import { VoltageReading, MQTTVoltageMessage, GlucoseTestResult } from '@/types/voltage';
import { GlucoseAnalysisResult } from '@/types/glucose-analysis';
import { WellnessScore } from '@/types/wellness-score';
import { v4 as uuidv4 } from 'uuid';

export interface WorkflowResult {
  workflowId: string;
  success: boolean;
  stages: {
    voltageReception: { success: boolean; timestamp: Date; data?: any; error?: string };
    glucoseConversion: { success: boolean; timestamp: Date; data?: any; error?: string };
    aiInterpretation: { success: boolean; timestamp: Date; data?: any; error?: string };
    journalCreation: { success: boolean; timestamp: Date; data?: any; error?: string };
    wellnessUpdate: { success: boolean; timestamp: Date; data?: any; error?: string };
    goalEvaluation: { success: boolean; timestamp: Date; data?: any; error?: string };
    mobileAppNotification: { success: boolean; timestamp: Date; data?: any; error?: string };
  };
  totalDuration: number;
  errors: string[];
}

export class WorkflowOrchestrationService {
  private db: DatabaseService;
  private voltageService: VoltageService;
  private glucoseAnalysisService: GlucoseAnalysisService;
  private wellnessScoreService: WellnessScoreService;
  private goalEvaluationService: GoalEvaluationService;
  private mqttService: MQTTService;

  constructor(
    db: DatabaseService,
    voltageService: VoltageService,
    glucoseAnalysisService: GlucoseAnalysisService,
    wellnessScoreService: WellnessScoreService,
    goalEvaluationService: GoalEvaluationService,
    mqttService: MQTTService
  ) {
    this.db = db;
    this.voltageService = voltageService;
    this.glucoseAnalysisService = glucoseAnalysisService;
    this.wellnessScoreService = wellnessScoreService;
    this.goalEvaluationService = goalEvaluationService;
    this.mqttService = mqttService;
  }

  /**
   * Execute the complete hardware-to-cloud-to-app workflow
   * This orchestrates all stages from voltage reception to mobile app notification
   */
  async executeCompleteWorkflow(
    voltageReading: VoltageReading,
    mqttMessage: MQTTVoltageMessage
  ): Promise<WorkflowResult> {
    const workflowId = uuidv4();
    const startTime = Date.now();
    const errors: string[] = [];

    const result: WorkflowResult = {
      workflowId,
      success: false,
      stages: {
        voltageReception: { success: false, timestamp: new Date() },
        glucoseConversion: { success: false, timestamp: new Date() },
        aiInterpretation: { success: false, timestamp: new Date() },
        journalCreation: { success: false, timestamp: new Date() },
        wellnessUpdate: { success: false, timestamp: new Date() },
        goalEvaluation: { success: false, timestamp: new Date() },
        mobileAppNotification: { success: false, timestamp: new Date() }
      },
      totalDuration: 0,
      errors: []
    };

    const operationId = uuidv4();
    performanceMonitor.startOperation(operationId, 'complete_workflow', {
      workflowId,
      deviceId: voltageReading.deviceId,
      petId: voltageReading.petId
    });

    try {
      // Stage 1: Voltage Reception and Validation
      console.log(`[Workflow ${workflowId}] Stage 1: Voltage Reception`, {
        deviceId: voltageReading.deviceId,
        petId: voltageReading.petId,
        voltageValue: voltageReading.voltageValue
      });

      result.stages.voltageReception = {
        success: true,
        timestamp: new Date(),
        data: {
          deviceId: voltageReading.deviceId,
          voltageValue: voltageReading.voltageValue
        }
      };

      // Stage 2: Glucose Conversion
      console.log(`[Workflow ${workflowId}] Stage 2: Glucose Conversion`, {
        voltageValue: voltageReading.voltageValue
      });

      const stageStart = Date.now();
      const testResult = await this.voltageService.processVoltageReading(voltageReading, mqttMessage);
      const conversionDuration = Date.now() - stageStart;

      if (testResult.processingStatus === 'processed') {
        result.stages.glucoseConversion = {
          success: true,
          timestamp: new Date(),
          data: {
            glucoseValue: testResult.glucoseValue,
            status: testResult.status,
            conversionId: testResult.id,
            duration: conversionDuration
          }
        };

        console.log(`[Workflow ${workflowId}] Stage 2 Complete: Glucose=${testResult.glucoseValue} mg/dL`, {
          glucoseValue: testResult.glucoseValue,
          status: testResult.status,
          duration: conversionDuration
        });
      } else {
        result.stages.glucoseConversion = {
          success: false,
          timestamp: new Date(),
          error: 'Glucose conversion failed'
        };
        errors.push('Glucose conversion failed');
        
        console.log(`[Workflow ${workflowId}] Stage 2 Failed: Glucose conversion`, {
          error: testResult.error
        });
      }

      // Stage 3: AI Interpretation (already triggered by processVoltageReading)
      if (testResult.processingStatus === 'processed') {
        console.log(`[Workflow ${workflowId}] Stage 3: AI Interpretation`, {
          glucoseTestId: testResult.id
        });

        try {
          // Get the analysis result that was created during processing
          const analysisResult = await this.getAnalysisForGlucoseTest(testResult.id);
          
          if (analysisResult) {
            result.stages.aiInterpretation = {
              success: true,
              timestamp: new Date(),
              data: {
                interpretation: analysisResult.interpretation.message,
                confidence: analysisResult.interpretation.confidence,
                actionableGuidance: analysisResult.interpretation.actionableGuidance
              }
            };

            console.log(`[Workflow ${workflowId}] Stage 3 Complete: AI Interpretation generated`, {
              confidence: analysisResult.interpretation.confidence,
              guidanceCount: analysisResult.interpretation.actionableGuidance.length
            });

            // Stage 4: Journal Creation (already done by glucose analysis)
            result.stages.journalCreation = {
              success: true,
              timestamp: new Date(),
              data: {
                journalEntryId: analysisResult.journalEntryId
              }
            };

            console.log(`[Workflow ${workflowId}] Stage 4 Complete: Journal entry created`, {
              journalEntryId: analysisResult.journalEntryId
            });
          } else {
            result.stages.aiInterpretation = {
              success: false,
              timestamp: new Date(),
              error: 'Analysis result not found'
            };
            errors.push('AI interpretation not found');
          }
        } catch (error) {
          result.stages.aiInterpretation = {
            success: false,
            timestamp: new Date(),
            error: error instanceof Error ? error.message : 'Unknown error'
          };
          errors.push(`AI interpretation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
          
          console.log(`[Workflow ${workflowId}] Stage 3 Failed: AI Interpretation`, {
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }

        // Stage 5: Wellness Score Update (already triggered by processVoltageReading)
        console.log(`[Workflow ${workflowId}] Stage 5: Wellness Score Update`, {
          petId: testResult.petId
        });

        try {
          const wellnessScore = await this.wellnessScoreService.getCurrentWellnessScore(testResult.petId);
          
          if (wellnessScore) {
            result.stages.wellnessUpdate = {
              success: true,
              timestamp: new Date(),
              data: {
                overallScore: wellnessScore.overallScore,
                trendDirection: wellnessScore.trendDirection,
                components: wellnessScore.components
              }
            };

            console.log(`[Workflow ${workflowId}] Stage 5 Complete: Wellness score updated`, {
              overallScore: wellnessScore.overallScore,
              trendDirection: wellnessScore.trendDirection
            });
          } else {
            result.stages.wellnessUpdate = {
              success: false,
              timestamp: new Date(),
              error: 'Wellness score not found'
            };
            errors.push('Wellness score update failed');
          }
        } catch (error) {
          result.stages.wellnessUpdate = {
            success: false,
            timestamp: new Date(),
            error: error instanceof Error ? error.message : 'Unknown error'
          };
          errors.push(`Wellness score update failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
          
          console.log(`[Workflow ${workflowId}] Stage 5 Failed: Wellness Score Update`, {
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }

        // Stage 6: Goal Evaluation
        console.log(`[Workflow ${workflowId}] Stage 6: Goal Evaluation`, {
          petId: testResult.petId
        });

        try {
          await this.goalEvaluationService.evaluateAllGoalsForPet(testResult.petId);
          
          result.stages.goalEvaluation = {
            success: true,
            timestamp: new Date(),
            data: {
              petId: testResult.petId
            }
          };

          console.log(`[Workflow ${workflowId}] Stage 6 Complete: Goals evaluated`, {
            petId: testResult.petId
          });
        } catch (error) {
          result.stages.goalEvaluation = {
            success: false,
            timestamp: new Date(),
            error: error instanceof Error ? error.message : 'Unknown error'
          };
          errors.push(`Goal evaluation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
          
          console.log(`[Workflow ${workflowId}] Stage 6 Failed: Goal Evaluation`, {
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }

        // Stage 7: Mobile App Notification
        console.log(`[Workflow ${workflowId}] Stage 7: Mobile App Notification`, {
          deviceId: voltageReading.deviceId,
          petId: voltageReading.petId
        });

        try {
          await this.mqttService.sendGlucoseResult(voltageReading.deviceId, voltageReading.petId, {
            glucoseValue: testResult.glucoseValue,
            status: testResult.status,
            timestamp: testResult.timestamp.toISOString(),
            conversionId: testResult.id,
            workflowId
          });

          result.stages.mobileAppNotification = {
            success: true,
            timestamp: new Date(),
            data: {
              deviceId: voltageReading.deviceId,
              glucoseValue: testResult.glucoseValue
            }
          };

          console.log(`[Workflow ${workflowId}] Stage 7 Complete: Mobile app notified`, {
            deviceId: voltageReading.deviceId
          });
        } catch (error) {
          result.stages.mobileAppNotification = {
            success: false,
            timestamp: new Date(),
            error: error instanceof Error ? error.message : 'Unknown error'
          };
          errors.push(`Mobile app notification failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
          
          console.log(`[Workflow ${workflowId}] Stage 7 Failed: Mobile App Notification`, {
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      // Calculate total duration
      result.totalDuration = Date.now() - startTime;
      result.errors = errors;
      result.success = errors.length === 0 && result.stages.glucoseConversion.success;

      // Store workflow execution record
      await this.storeWorkflowExecution(result);

      // Log workflow completion
      console.log(
        `[Workflow ${workflowId}] Complete: ${result.success ? 'SUCCESS' : 'PARTIAL SUCCESS'}`,
        {
          totalDuration: result.totalDuration,
          successfulStages: Object.values(result.stages).filter(s => s.success).length,
          totalStages: Object.keys(result.stages).length,
          errors: errors.length
        }
      );

      performanceMonitor.endOperation(operationId, result.success, {
        totalDuration: result.totalDuration,
        errors: errors.length
      });

      return result;

    } catch (error) {
      result.totalDuration = Date.now() - startTime;
      result.errors.push(error instanceof Error ? error.message : 'Unknown error');
      result.success = false;

      console.log(`[Workflow ${workflowId}] Failed with exception`, {
        error: error instanceof Error ? error.message : 'Unknown error',
        totalDuration: result.totalDuration
      });

      performanceMonitor.endOperation(operationId, false, {
        error: 'exception',
        totalDuration: result.totalDuration
      });

      return result;
    }
  }

  /**
   * Get analysis result for a glucose test
   */
  private async getAnalysisForGlucoseTest(glucoseTestId: string): Promise<GlucoseAnalysisResult | null> {
    const row = await this.db.get(`
      SELECT * FROM glucose_analysis_results WHERE glucose_test_id = ?
    `, [glucoseTestId]);

    if (!row) return null;

    return {
      id: row.id,
      glucoseTestId: row.glucose_test_id,
      petId: row.pet_id,
      userId: row.user_id,
      glucoseValue: row.glucose_value,
      timestamp: new Date(row.timestamp),
      interpretation: {
        status: row.interpretation_status,
        message: row.interpretation_message,
        actionableGuidance: JSON.parse(row.actionable_guidance),
        confidence: row.interpretation_confidence,
        baselineComparison: row.baseline_comparison ? JSON.parse(row.baseline_comparison) : undefined,
        contextualFactors: row.contextual_factors ? JSON.parse(row.contextual_factors) : []
      },
      journalEntryId: row.journal_entry_id,
      createdAt: new Date(row.created_at)
    };
  }

  /**
   * Store workflow execution record for monitoring and debugging
   */
  private async storeWorkflowExecution(result: WorkflowResult): Promise<void> {
    try {
      await this.db.run(`
        INSERT INTO workflow_executions (
          id, success, total_duration, stages, errors, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, [
        result.workflowId,
        result.success ? 1 : 0,
        result.totalDuration,
        JSON.stringify(result.stages),
        JSON.stringify(result.errors),
        new Date().toISOString()
      ]);
    } catch (error) {
      // Don't fail the workflow if we can't store the execution record
      console.error('Failed to store workflow execution:', error);
    }
  }

  /**
   * Get workflow execution history for monitoring
   */
  async getWorkflowHistory(limit: number = 50): Promise<WorkflowResult[]> {
    const rows = await this.db.all(`
      SELECT * FROM workflow_executions
      ORDER BY created_at DESC
      LIMIT ?
    `, [limit]);

    return rows.map(row => ({
      workflowId: row.id,
      success: row.success === 1,
      stages: JSON.parse(row.stages),
      totalDuration: row.total_duration,
      errors: JSON.parse(row.errors)
    }));
  }

  /**
   * Get workflow statistics for monitoring
   */
  async getWorkflowStatistics(hours: number = 24): Promise<{
    totalWorkflows: number;
    successfulWorkflows: number;
    failedWorkflows: number;
    averageDuration: number;
    successRate: number;
  }> {
    const cutoffDate = new Date(Date.now() - hours * 60 * 60 * 1000);

    const stats = await this.db.get(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful,
        AVG(total_duration) as avg_duration
      FROM workflow_executions
      WHERE created_at >= ?
    `, [cutoffDate.toISOString()]);

    const totalWorkflows = stats?.total || 0;
    const successfulWorkflows = stats?.successful || 0;
    const failedWorkflows = totalWorkflows - successfulWorkflows;
    const averageDuration = stats?.avg_duration || 0;
    const successRate = totalWorkflows > 0 ? (successfulWorkflows / totalWorkflows) * 100 : 0;

    return {
      totalWorkflows,
      successfulWorkflows,
      failedWorkflows,
      averageDuration: Math.round(averageDuration),
      successRate: Math.round(successRate * 100) / 100
    };
  }
}
