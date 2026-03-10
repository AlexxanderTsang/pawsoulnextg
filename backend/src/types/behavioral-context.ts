/**
 * Behavioral Context Data Models
 * Implements interfaces for behavioral context extraction and correlation
 */

export interface BehavioralContext {
  journalEntryId: string;
  petId: string;
  timestamp: Date;
  extractedFactors: BehavioralFactor[];
  relevanceScore: number;
}

export interface BehavioralFactor {
  type: 'treat' | 'activity' | 'meal' | 'stress' | 'medication' | 'other';
  description: string;
  confidence: number;
  timestamp: Date;
}

export interface ContextualGlucoseInsight {
  glucoseValue: number;
  status: string;
  correlatedBehaviors: BehavioralFactor[];
  contextualExplanation: string;
  confidence: number;
}
