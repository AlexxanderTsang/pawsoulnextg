/**
 * Glucose Analysis Service
 * Processes converted glucose readings and generates AI-powered interpretations
 */

import { DatabaseService } from './database';
import { BehavioralContextService } from './behavioral-context';
import { LanguageSafetyService } from './language-safety';
import { ActionableGuidanceService } from './actionable-guidance';
import { GlucoseTestResult } from '@/types/voltage';
import { 
  GlucoseAnalysisResult, 
  GlucoseInterpretation, 
  BaselineComparison,
  JournalEntry,
  PersonalGlucoseBaseline
} from '@/types/glucose-analysis';
import { v4 as uuidv4 } from 'uuid';

export class GlucoseAnalysisService {
  private db: DatabaseService;
  private behavioralContextService: BehavioralContextService;
  private languageSafetyService: LanguageSafetyService;
  private actionableGuidanceService: ActionableGuidanceService;

  constructor(
    db: DatabaseService, 
    behavioralContextService?: BehavioralContextService, 
    languageSafetyService?: LanguageSafetyService,
    actionableGuidanceService?: ActionableGuidanceService
  ) {
    this.db = db;
    this.behavioralContextService = behavioralContextService || new BehavioralContextService(db);
    this.languageSafetyService = languageSafetyService || new LanguageSafetyService();
    this.actionableGuidanceService = actionableGuidanceService || new ActionableGuidanceService();
  }

  /**
   * Process a glucose test result and generate AI interpretation
   */
  async analyzeGlucoseResult(testResult: GlucoseTestResult): Promise<GlucoseAnalysisResult> {
    try {
      // Get personal baseline for comparison
      const baseline = await this.getPersonalBaseline(testResult.petId);
      
      // Get behavioral context
      const behavioralInsight = await this.behavioralContextService.correlateGlucoseWithBehavior(testResult);
      
      // Generate interpretation with baseline comparison and behavioral context
      const interpretation = await this.generateInterpretation(
        testResult.glucoseValue,
        testResult.status,
        baseline,
        behavioralInsight.correlatedBehaviors
      );
      
      // Add contextual factors to interpretation
      interpretation.contextualFactors = behavioralInsight.correlatedBehaviors.map(b => b.description);
      
      // Create journal entry from glucose result
      const journalEntry = await this.createGlucoseJournalEntry(
        testResult,
        interpretation
      );
      
      // Create analysis result
      const analysisResult: GlucoseAnalysisResult = {
        id: uuidv4(),
        glucoseTestId: testResult.id,
        petId: testResult.petId,
        userId: testResult.userId,
        glucoseValue: testResult.glucoseValue,
        timestamp: testResult.timestamp,
        interpretation,
        journalEntryId: journalEntry.id,
        createdAt: new Date()
      };
      
      // Store analysis result
      await this.storeAnalysisResult(analysisResult);
      
      return analysisResult;
      
    } catch (error) {
      console.error('Error analyzing glucose result:', error);
      throw error;
    }
  }

  /**
   * Get personal glucose baseline for a pet
   */
  async getPersonalBaseline(petId: string): Promise<PersonalGlucoseBaseline | null> {
    const row = await this.db.get(`
      SELECT * FROM personal_glucose_baselines WHERE pet_id = ?
    `, [petId]);
    
    if (!row) return null;
    
    return {
      petId: row.pet_id,
      averageGlucose: row.average_glucose,
      standardDeviation: row.standard_deviation,
      sampleSize: row.sample_size,
      lastUpdated: new Date(row.last_updated),
      confidence: row.confidence
    };
  }

  /**
   * Generate AI-powered interpretation of glucose reading
   */
  private async generateInterpretation(
    glucoseValue: number,
    status: string,
    baseline: PersonalGlucoseBaseline | null,
    behavioralFactors: any[] = []
  ): Promise<GlucoseInterpretation> {
    
    // Calculate baseline comparison if available
    let baselineComparison: BaselineComparison | undefined;
    if (baseline && baseline.sampleSize >= 5) {
      const deviation = glucoseValue - baseline.averageGlucose;
      const deviationPercentage = (deviation / baseline.averageGlucose) * 100;
      
      // Determine significance based on standard deviations
      let significance: 'normal' | 'slight' | 'moderate' | 'significant';
      const stdDevs = Math.abs(deviation) / baseline.standardDeviation;
      
      if (stdDevs < 1) {
        significance = 'normal';
      } else if (stdDevs < 1.5) {
        significance = 'slight';
      } else if (stdDevs < 2) {
        significance = 'moderate';
      } else {
        significance = 'significant';
      }
      
      baselineComparison = {
        personalBaseline: baseline.averageGlucose,
        deviation,
        deviationPercentage,
        significance,
        explanation: this.generateBaselineExplanation(deviation, deviationPercentage, significance)
      };
    }
    
    // Generate main interpretation message with behavioral context
    const rawMessage = this.generateInterpretationMessage(glucoseValue, status, baselineComparison, behavioralFactors);
    
    // Apply language safety validation
    const message = this.languageSafetyService.validateGlucoseInterpretation(rawMessage);
    
    // Calculate confidence based on baseline availability and reading quality
    const confidence = this.calculateInterpretationConfidence(baseline, glucoseValue);
    
    // Generate actionable guidance using the new service
    const behavioralFactorDescriptions = behavioralFactors.map(f => f.description || '');
    const rawGuidance = this.actionableGuidanceService.generateGuidance({
      glucoseValue,
      status: status as 'normal' | 'slightly_high' | 'high' | 'low',
      baselineComparison,
      confidence,
      behavioralFactors: behavioralFactorDescriptions
    });
    
    // Apply language safety validation to guidance
    const actionableGuidance = this.languageSafetyService.validateActionableGuidance(rawGuidance);
    
    return {
      status: status as 'normal' | 'slightly_high' | 'high' | 'low',
      message,
      actionableGuidance,
      confidence,
      baselineComparison,
      contextualFactors: []
    };
  }

  /**
   * Generate baseline comparison explanation
   */
  private generateBaselineExplanation(
    deviation: number,
    deviationPercentage: number,
    significance: string
  ): string {
    const direction = deviation > 0 ? 'higher' : 'lower';
    const absDeviation = Math.abs(deviation).toFixed(1);
    const absPercentage = Math.abs(deviationPercentage).toFixed(1);
    
    if (significance === 'normal') {
      return `This reading is within your pet's normal range (${absDeviation} mg/dL ${direction} than usual).`;
    } else if (significance === 'slight') {
      return `This reading is slightly ${direction} than your pet's typical levels (${absPercentage}% ${direction}).`;
    } else if (significance === 'moderate') {
      return `This reading is moderately ${direction} than your pet's usual pattern (${absPercentage}% ${direction}).`;
    } else {
      return `This reading is significantly ${direction} than your pet's normal levels (${absPercentage}% ${direction}).`;
    }
  }

  /**
   * Generate interpretation message
   */
  private generateInterpretationMessage(
    glucoseValue: number,
    status: string,
    baselineComparison?: BaselineComparison,
    behavioralFactors: any[] = []
  ): string {
    let message = '';
    
    if (status === 'normal') {
      message = `Your pet's glucose level is ${glucoseValue} mg/dL, which is in the healthy range.`;
    } else if (status === 'slightly_high') {
      message = `Your pet's glucose level is ${glucoseValue} mg/dL, which is slightly elevated.`;
    } else if (status === 'high') {
      message = `Your pet's glucose level is ${glucoseValue} mg/dL, which is higher than normal.`;
    } else if (status === 'low') {
      message = `Your pet's glucose level is ${glucoseValue} mg/dL, which is lower than normal.`;
    }
    
    // Add baseline context if available
    if (baselineComparison) {
      message += ` ${baselineComparison.explanation}`;
    }
    
    // Add behavioral context if available
    if (behavioralFactors.length > 0) {
      const contextualExplanations: string[] = [];
      
      const treatFactors = behavioralFactors.filter(f => f.type === 'treat');
      const activityFactors = behavioralFactors.filter(f => f.type === 'activity');
      const mealFactors = behavioralFactors.filter(f => f.type === 'meal');
      
      if (treatFactors.length > 0 && (status === 'high' || status === 'slightly_high')) {
        contextualExplanations.push('This may be related to extra treats given recently');
      }
      
      if (activityFactors.length > 0 && status === 'low') {
        contextualExplanations.push('Increased activity may have contributed to this reading');
      }
      
      if (mealFactors.length > 0) {
        contextualExplanations.push('Recent meal timing may be a factor');
      }
      
      if (contextualExplanations.length > 0) {
        message += ` ${contextualExplanations.join('. ')}.`;
      }
    }
    
    return message;
  }

  /**
   * Generate actionable guidance based on glucose reading
   */
  private generateActionableGuidance(
    glucoseValue: number,
    status: string,
    baselineComparison?: BaselineComparison
  ): string[] {
    const guidance: string[] = [];
    
    if (status === 'normal') {
      guidance.push('Continue with your current feeding and activity routine.');
      guidance.push('Keep monitoring regularly to maintain this healthy pattern.');
    } else if (status === 'slightly_high') {
      guidance.push('Consider if your pet had any extra treats or meals recently.');
      guidance.push('Monitor activity levels and ensure regular exercise.');
      guidance.push('Test again in a few hours to see if levels normalize.');
    } else if (status === 'high') {
      guidance.push('Review recent food intake and treats given today.');
      guidance.push('Ensure your pet gets adequate exercise and water.');
      guidance.push('If levels remain high, consult with your veterinarian.');
    } else if (status === 'low') {
      guidance.push('Offer a small, healthy snack to help raise glucose levels.');
      guidance.push('Monitor your pet for signs of lethargy or weakness.');
      guidance.push('Test again in 30 minutes to ensure levels are improving.');
    }
    
    // Add baseline-specific guidance
    if (baselineComparison && baselineComparison.significance !== 'normal') {
      if (baselineComparison.deviation > 0) {
        guidance.push('This is higher than your pet\'s usual pattern - check for recent dietary changes.');
      } else {
        guidance.push('This is lower than your pet\'s usual pattern - ensure adequate food intake.');
      }
    }
    
    return guidance;
  }

  /**
   * Calculate interpretation confidence
   */
  private calculateInterpretationConfidence(
    baseline: PersonalGlucoseBaseline | null,
    glucoseValue: number
  ): number {
    let confidence = 0.7; // Base confidence
    
    // Increase confidence if we have a good baseline
    if (baseline && baseline.sampleSize >= 10) {
      confidence += 0.2;
    } else if (baseline && baseline.sampleSize >= 5) {
      confidence += 0.1;
    }
    
    // Adjust confidence based on glucose value reasonableness
    if (glucoseValue >= 40 && glucoseValue <= 200) {
      confidence += 0.1;
    }
    
    return Math.min(1.0, confidence);
  }

  /**
   * Create journal entry from glucose test result
   */
  private async createGlucoseJournalEntry(
    testResult: GlucoseTestResult,
    interpretation: GlucoseInterpretation
  ): Promise<JournalEntry> {
    
    // Generate journal content
    const content = this.generateJournalContent(testResult, interpretation);
    
    const journalEntry: JournalEntry = {
      id: uuidv4(),
      petId: testResult.petId,
      userId: testResult.userId,
      content,
      entryType: 'glucose_auto',
      timestamp: testResult.timestamp,
      processingStatus: 'processed',
      createdAt: new Date()
    };
    
    // Store journal entry
    await this.db.run(`
      INSERT INTO journal_entries (
        id, pet_id, user_id, content, entry_type, timestamp, processing_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      journalEntry.id,
      journalEntry.petId,
      journalEntry.userId,
      journalEntry.content,
      journalEntry.entryType,
      journalEntry.timestamp.toISOString(),
      journalEntry.processingStatus,
      journalEntry.createdAt.toISOString()
    ]);
    
    return journalEntry;
  }

  /**
   * Generate journal content from test result and interpretation
   */
  private generateJournalContent(
    testResult: GlucoseTestResult,
    interpretation: GlucoseInterpretation
  ): string {
    const timestamp = testResult.timestamp.toLocaleString();
    let content = `🩺 Glucose Test - ${timestamp}\n\n`;
    content += `Reading: ${testResult.glucoseValue} mg/dL (${testResult.status})\n\n`;
    content += `${interpretation.message}\n\n`;
    
    if (interpretation.actionableGuidance.length > 0) {
      content += `Recommendations:\n`;
      interpretation.actionableGuidance.forEach((guidance, index) => {
        content += `${index + 1}. ${guidance}\n`;
      });
    }
    
    return content;
  }

  /**
   * Store analysis result in database
   */
  private async storeAnalysisResult(result: GlucoseAnalysisResult): Promise<void> {
    await this.db.run(`
      INSERT INTO glucose_analysis_results (
        id, glucose_test_id, pet_id, user_id, glucose_value, timestamp,
        interpretation_status, interpretation_message, interpretation_confidence,
        baseline_comparison, actionable_guidance, contextual_factors, journal_entry_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      result.id,
      result.glucoseTestId,
      result.petId,
      result.userId,
      result.glucoseValue,
      result.timestamp.toISOString(),
      result.interpretation.status,
      result.interpretation.message,
      result.interpretation.confidence,
      JSON.stringify(result.interpretation.baselineComparison),
      JSON.stringify(result.interpretation.actionableGuidance),
      JSON.stringify(result.interpretation.contextualFactors || []),
      result.journalEntryId,
      result.createdAt.toISOString()
    ]);
  }

  /**
   * Get analysis result by ID
   */
  async getAnalysisResult(analysisId: string): Promise<GlucoseAnalysisResult | null> {
    const row = await this.db.get(`
      SELECT * FROM glucose_analysis_results WHERE id = ?
    `, [analysisId]);
    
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
}
