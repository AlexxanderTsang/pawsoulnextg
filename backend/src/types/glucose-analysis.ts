/**
 * Glucose Analysis Data Models
 * Implements interfaces for AI-powered glucose interpretation and journal creation
 */

export interface GlucoseAnalysisResult {
  id: string;
  glucoseTestId: string;
  petId: string;
  userId: string;
  glucoseValue: number;
  timestamp: Date;
  interpretation: GlucoseInterpretation;
  journalEntryId: string;
  createdAt: Date;
}

export interface GlucoseInterpretation {
  status: 'normal' | 'slightly_high' | 'high' | 'low';
  message: string;
  actionableGuidance: string[];
  confidence: number;
  baselineComparison?: BaselineComparison;
  contextualFactors?: string[];
}

export interface BaselineComparison {
  personalBaseline: number;
  deviation: number;
  deviationPercentage: number;
  significance: 'normal' | 'slight' | 'moderate' | 'significant';
  explanation: string;
}

export interface JournalEntry {
  id: string;
  petId: string;
  userId: string;
  content: string;
  entryType: 'manual' | 'glucose_auto' | 'behavioral';
  timestamp: Date;
  processingStatus: 'pending' | 'processed' | 'failed';
  createdAt: Date;
}

export interface PersonalGlucoseBaseline {
  petId: string;
  averageGlucose: number;
  standardDeviation: number;
  sampleSize: number;
  lastUpdated: Date;
  confidence: number;
}
