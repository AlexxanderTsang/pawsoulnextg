/**
 * Clinical Data Formatting Service
 * Formats pet health data for veterinary professionals while maintaining safety constraints
 */

import { DatabaseService } from './database';
import { VeterinarianAccessService } from './veterinarian-access';

export interface ClinicalGlucoseData {
  testId: string;
  timestamp: Date;
  glucoseValue: number; // mg/dL
  status: 'normal' | 'slightly_high' | 'high' | 'low';
  originalVoltage: number;
  deviceId: string;
  calibrationVersion: string;
  interpretation?: string;
  baselineComparison?: string;
}

export interface ClinicalWellnessData {
  timestamp: Date;
  overallScore: number; // 0-100
  glucoseStability: number;
  activityLevel: string;
  moodIndicator: string;
  goalProgress: number;
  trendDirection: 'improving' | 'stable' | 'declining';
}

export interface ClinicalTimeline {
  petId: string;
  petName: string;
  petBreed: string;
  petAge: number;
  glucoseTests: ClinicalGlucoseData[];
  wellnessScores: ClinicalWellnessData[];
  goals: ClinicalGoalData[];
  dateRange: {
    start: Date;
    end: Date;
  };
  summary: {
    totalGlucoseTests: number;
    averageGlucose: number;
    glucoseTrend: 'stable' | 'improving' | 'concerning';
    averageWellnessScore: number;
    wellnessTrend: 'improving' | 'stable' | 'declining';
  };
}

export interface ClinicalGoalData {
  goalId: string;
  title: string;
  description: string;
  goalType: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  achievementPercentage: number;
  status: 'active' | 'achieved' | 'missed' | 'paused';
  timeline: Date;
}

export interface VeterinaryReport {
  reportId: string;
  petId: string;
  petName: string;
  generatedAt: Date;
  generatedBy: string; // Veterinarian ID
  dateRange: {
    start: Date;
    end: Date;
  };
  clinicalTimeline: ClinicalTimeline;
  veterinarianNotes?: string;
  recommendations?: string[];
  format: 'json' | 'pdf' | 'csv';
}

export interface VeterinarianNote {
  id: string;
  petId: string;
  vetId: string;
  noteType: 'observation' | 'recommendation' | 'diagnosis' | 'treatment_plan';
  content: string;
  timestamp: Date;
  relatedDataIds?: string[]; // IDs of glucose tests, wellness scores, etc.
}

export class ClinicalDataService {
  private db: DatabaseService;
  private veterinarianAccessService: VeterinarianAccessService;

  constructor(db: DatabaseService, veterinarianAccessService: VeterinarianAccessService) {
    this.db = db;
    this.veterinarianAccessService = veterinarianAccessService;
  }

  /**
   * Get clinical timeline for a pet (veterinarian access required)
   */
  async getClinicalTimeline(
    vetId: string,
    petId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ClinicalTimeline> {
    // Verify veterinarian has active access
    const hasAccess = await this.veterinarianAccessService.hasActiveAccess(vetId, petId);
    if (!hasAccess) {
      throw new Error('Veterinarian does not have active access to this pet');
    }

    // Log data access
    await this.veterinarianAccessService.logDataAccess(
      vetId,
      petId,
      'view_clinical_timeline',
      ['glucose_test_results', 'wellness_scores', 'behavioral_goals']
    );

    // Get pet information
    const pet = await this.db.get('SELECT * FROM pets WHERE id = ?', [petId]);
    if (!pet) {
      throw new Error('Pet not found');
    }

    const petAge = this.calculateAge(new Date(pet.birth_date));

    // Get glucose tests
    const glucoseTests = await this.getGlucoseTestsForTimeline(petId, startDate, endDate);

    // Get wellness scores
    const wellnessScores = await this.getWellnessScoresForTimeline(petId, startDate, endDate);

    // Get goals
    const goals = await this.getGoalsForTimeline(petId);

    // Calculate summary statistics
    const summary = this.calculateSummary(glucoseTests, wellnessScores);

    return {
      petId,
      petName: pet.name,
      petBreed: pet.breed,
      petAge,
      glucoseTests,
      wellnessScores,
      goals,
      dateRange: {
        start: startDate,
        end: endDate
      },
      summary
    };
  }

  /**
   * Generate veterinary report
   */
  async generateVeterinaryReport(
    vetId: string,
    petId: string,
    startDate: Date,
    endDate: Date,
    format: 'json' | 'pdf' | 'csv' = 'json',
    notes?: string,
    recommendations?: string[]
  ): Promise<VeterinaryReport> {
    // Verify veterinarian has active access
    const hasAccess = await this.veterinarianAccessService.hasActiveAccess(vetId, petId);
    if (!hasAccess) {
      throw new Error('Veterinarian does not have active access to this pet');
    }

    // Get clinical timeline
    const clinicalTimeline = await this.getClinicalTimeline(vetId, petId, startDate, endDate);

    // Generate report ID
    const reportId = `VET-${Date.now()}-${Math.random().toString(36).substring(7)}`;

    // Log report generation
    await this.veterinarianAccessService.logDataAccess(
      vetId,
      petId,
      'generate_veterinary_report',
      ['clinical_timeline', 'glucose_tests', 'wellness_scores', 'goals']
    );

    const report: VeterinaryReport = {
      reportId,
      petId,
      petName: clinicalTimeline.petName,
      generatedAt: new Date(),
      generatedBy: vetId,
      dateRange: {
        start: startDate,
        end: endDate
      },
      clinicalTimeline,
      veterinarianNotes: notes,
      recommendations,
      format
    };

    // Store report generation in database
    await this.db.run(`
      INSERT INTO veterinary_reports (
        id, pet_id, vet_id, start_date, end_date, format, notes, recommendations, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      reportId,
      petId,
      vetId,
      startDate.toISOString(),
      endDate.toISOString(),
      format,
      notes || null,
      recommendations ? JSON.stringify(recommendations) : null,
      new Date().toISOString()
    ]);

    return report;
  }

  /**
   * Add veterinarian note to pet record
   */
  async addVeterinarianNote(
    vetId: string,
    petId: string,
    noteType: 'observation' | 'recommendation' | 'diagnosis' | 'treatment_plan',
    content: string,
    relatedDataIds?: string[]
  ): Promise<VeterinarianNote> {
    // Verify veterinarian has active access
    const hasAccess = await this.veterinarianAccessService.hasActiveAccess(vetId, petId);
    if (!hasAccess) {
      throw new Error('Veterinarian does not have active access to this pet');
    }

    // Validate content for safety constraints
    this.validateNoteContent(content);

    const noteId = `NOTE-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    const now = new Date().toISOString();

    await this.db.run(`
      INSERT INTO veterinarian_notes (
        id, pet_id, vet_id, note_type, content, related_data_ids, timestamp, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      noteId,
      petId,
      vetId,
      noteType,
      content,
      relatedDataIds ? JSON.stringify(relatedDataIds) : null,
      now,
      now
    ]);

    // Log note addition
    await this.veterinarianAccessService.logDataAccess(
      vetId,
      petId,
      'add_veterinarian_note',
      ['veterinarian_notes']
    );

    return {
      id: noteId,
      petId,
      vetId,
      noteType,
      content,
      timestamp: new Date(now),
      relatedDataIds
    };
  }

  /**
   * Get veterinarian notes for a pet
   */
  async getVeterinarianNotes(
    vetId: string,
    petId: string,
    limit: number = 50
  ): Promise<VeterinarianNote[]> {
    // Verify veterinarian has active access
    const hasAccess = await this.veterinarianAccessService.hasActiveAccess(vetId, petId);
    if (!hasAccess) {
      throw new Error('Veterinarian does not have active access to this pet');
    }

    // Log data access
    await this.veterinarianAccessService.logDataAccess(
      vetId,
      petId,
      'view_veterinarian_notes',
      ['veterinarian_notes']
    );

    const rows = await this.db.all(`
      SELECT * FROM veterinarian_notes 
      WHERE pet_id = ? 
      ORDER BY timestamp DESC 
      LIMIT ?
    `, [petId, limit]);

    return rows.map(row => ({
      id: row.id,
      petId: row.pet_id,
      vetId: row.vet_id,
      noteType: row.note_type,
      content: row.content,
      timestamp: new Date(row.timestamp),
      relatedDataIds: row.related_data_ids ? JSON.parse(row.related_data_ids) : undefined
    }));
  }

  /**
   * Format clinical data for export
   */
  async formatForExport(
    vetId: string,
    petId: string,
    startDate: Date,
    endDate: Date,
    format: 'json' | 'csv'
  ): Promise<string> {
    const timeline = await this.getClinicalTimeline(vetId, petId, startDate, endDate);

    if (format === 'json') {
      return JSON.stringify(timeline, null, 2);
    } else if (format === 'csv') {
      return this.convertToCSV(timeline);
    }

    throw new Error('Unsupported export format');
  }

  private async getGlucoseTestsForTimeline(
    petId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ClinicalGlucoseData[]> {
    const rows = await this.db.all(`
      SELECT 
        gtr.id,
        gtr.timestamp,
        gtr.glucose_value,
        gtr.status,
        gtr.original_voltage,
        gtr.device_id,
        gtr.calibration_version,
        gar.interpretation_message,
        gar.baseline_comparison
      FROM glucose_test_results gtr
      LEFT JOIN glucose_analysis_results gar ON gtr.id = gar.glucose_test_id
      WHERE gtr.pet_id = ? 
        AND gtr.timestamp >= ? 
        AND gtr.timestamp <= ?
        AND gtr.processing_status = 'processed'
      ORDER BY gtr.timestamp DESC
    `, [petId, startDate.toISOString(), endDate.toISOString()]);

    return rows.map(row => ({
      testId: row.id,
      timestamp: new Date(row.timestamp),
      glucoseValue: row.glucose_value,
      status: row.status,
      originalVoltage: row.original_voltage,
      deviceId: row.device_id,
      calibrationVersion: row.calibration_version,
      interpretation: row.interpretation_message,
      baselineComparison: row.baseline_comparison
    }));
  }

  private async getWellnessScoresForTimeline(
    petId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ClinicalWellnessData[]> {
    const rows = await this.db.all(`
      SELECT * FROM wellness_scores 
      WHERE pet_id = ? 
        AND last_updated >= ? 
        AND last_updated <= ?
      ORDER BY last_updated DESC
    `, [petId, startDate.toISOString(), endDate.toISOString()]);

    return rows.map(row => ({
      timestamp: new Date(row.last_updated),
      overallScore: row.overall_score,
      glucoseStability: row.glucose_stability,
      activityLevel: row.activity_level,
      moodIndicator: row.mood_indicator,
      goalProgress: row.goal_progress,
      trendDirection: row.trend_direction
    }));
  }

  private async getGoalsForTimeline(petId: string): Promise<ClinicalGoalData[]> {
    const rows = await this.db.all(`
      SELECT * FROM behavioral_goals 
      WHERE pet_id = ? 
      ORDER BY created_at DESC
    `, [petId]);

    return rows.map(row => ({
      goalId: row.id,
      title: row.title,
      description: row.description,
      goalType: row.goal_type,
      targetValue: row.target_value,
      currentValue: row.current_value,
      unit: row.unit,
      achievementPercentage: (row.current_value / row.target_value) * 100,
      status: row.status,
      timeline: new Date(row.timeline)
    }));
  }

  private calculateSummary(
    glucoseTests: ClinicalGlucoseData[],
    wellnessScores: ClinicalWellnessData[]
  ) {
    const totalGlucoseTests = glucoseTests.length;
    const averageGlucose = totalGlucoseTests > 0
      ? glucoseTests.reduce((sum, test) => sum + test.glucoseValue, 0) / totalGlucoseTests
      : 0;

    // Determine glucose trend
    let glucoseTrend: 'stable' | 'improving' | 'concerning' = 'stable';
    if (glucoseTests.length >= 3) {
      const recent = glucoseTests.slice(0, 3);
      const highCount = recent.filter(t => t.status === 'high' || t.status === 'slightly_high').length;
      const lowCount = recent.filter(t => t.status === 'low').length;
      
      if (highCount >= 2 || lowCount >= 2) {
        glucoseTrend = 'concerning';
      } else if (recent.every(t => t.status === 'normal')) {
        glucoseTrend = 'improving';
      }
    }

    const averageWellnessScore = wellnessScores.length > 0
      ? wellnessScores.reduce((sum, score) => sum + score.overallScore, 0) / wellnessScores.length
      : 0;

    // Determine wellness trend
    let wellnessTrend: 'improving' | 'stable' | 'declining' = 'stable';
    if (wellnessScores.length >= 2) {
      const latest = wellnessScores[0].overallScore;
      const previous = wellnessScores[1].overallScore;
      
      if (latest > previous + 5) {
        wellnessTrend = 'improving';
      } else if (latest < previous - 5) {
        wellnessTrend = 'declining';
      }
    }

    return {
      totalGlucoseTests,
      averageGlucose: Math.round(averageGlucose * 10) / 10,
      glucoseTrend,
      averageWellnessScore: Math.round(averageWellnessScore),
      wellnessTrend
    };
  }

  private calculateAge(birthDate: Date): number {
    const today = new Date();
    const age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      return age - 1;
    }
    
    return age;
  }

  private validateNoteContent(content: string): void {
    // Ensure notes maintain safety constraints
    // Avoid definitive diagnostic language
    const prohibitedTerms = [
      'definitely has',
      'diagnosed with',
      'confirmed diagnosis',
      'medical emergency'
    ];

    const lowerContent = content.toLowerCase();
    for (const term of prohibitedTerms) {
      if (lowerContent.includes(term)) {
        throw new Error(`Note content should avoid definitive diagnostic language: "${term}"`);
      }
    }

    // Ensure content is not empty
    if (!content.trim()) {
      throw new Error('Note content cannot be empty');
    }
  }

  private convertToCSV(timeline: ClinicalTimeline): string {
    const lines: string[] = [];

    // Header
    lines.push('Pet Information');
    lines.push(`Name,${timeline.petName}`);
    lines.push(`Breed,${timeline.petBreed}`);
    lines.push(`Age,${timeline.petAge} years`);
    lines.push('');

    // Glucose Tests
    lines.push('Glucose Tests');
    lines.push('Timestamp,Glucose (mg/dL),Status,Device ID');
    timeline.glucoseTests.forEach(test => {
      lines.push(`${test.timestamp.toISOString()},${test.glucoseValue},${test.status},${test.deviceId}`);
    });
    lines.push('');

    // Wellness Scores
    lines.push('Wellness Scores');
    lines.push('Timestamp,Overall Score,Glucose Stability,Activity Level,Mood,Trend');
    timeline.wellnessScores.forEach(score => {
      lines.push(`${score.timestamp.toISOString()},${score.overallScore},${score.glucoseStability},${score.activityLevel},${score.moodIndicator},${score.trendDirection}`);
    });
    lines.push('');

    // Summary
    lines.push('Summary');
    lines.push(`Total Glucose Tests,${timeline.summary.totalGlucoseTests}`);
    lines.push(`Average Glucose,${timeline.summary.averageGlucose} mg/dL`);
    lines.push(`Glucose Trend,${timeline.summary.glucoseTrend}`);
    lines.push(`Average Wellness Score,${timeline.summary.averageWellnessScore}`);
    lines.push(`Wellness Trend,${timeline.summary.wellnessTrend}`);

    return lines.join('\n');
  }
}
