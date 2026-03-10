/**
 * Language Safety Service
 * Validates and enforces pet-friendly, reassuring language in AI-generated content
 * Filters medical terminology and ensures appropriate tone
 */

export interface LanguageSafetyResult {
  isValid: boolean;
  violations: LanguageViolation[];
  sanitizedText?: string;
}

export interface LanguageViolation {
  type: 'medical_terminology' | 'alarming_tone' | 'diagnostic_language' | 'technical_jargon';
  originalText: string;
  position: number;
  suggestion?: string;
}

export class LanguageSafetyService {
  
  // Medical terminology that should be avoided
  private readonly medicalTerms = [
    'diagnose', 'diagnosis', 'disease', 'syndrome', 'pathology', 'prognosis',
    'treatment', 'medication', 'prescription', 'clinical', 'medical condition',
    'disorder', 'illness', 'infection', 'chronic', 'acute', 'symptom',
    'diabetic ketoacidosis', 'hypoglycemia', 'hyperglycemia', 'insulin resistance',
    'pancreatic', 'endocrine', 'metabolic disorder', 'pathological'
  ];

  // Alarming words that should be replaced with reassuring alternatives
  private readonly alarmingWords = [
    { word: 'dangerous', replacement: 'worth monitoring' },
    { word: 'critical', replacement: 'important to address' },
    { word: 'severe', replacement: 'notable' },
    { word: 'emergency', replacement: 'needs attention' },
    { word: 'urgent', replacement: 'should be checked soon' },
    { word: 'abnormal', replacement: 'different from usual' },
    { word: 'warning', replacement: 'note' },
    { word: 'risk', replacement: 'consideration' },
    { word: 'failure', replacement: 'challenge' },
    { word: 'problem', replacement: 'area to watch' }
  ];

  // Pet-friendly alternatives for technical terms
  private readonly petFriendlyAlternatives: Record<string, string> = {
    'glucose level': 'energy level',
    'blood sugar': 'energy reading',
    'elevated': 'a bit higher',
    'decreased': 'a bit lower',
    'fluctuation': 'change',
    'deviation': 'difference',
    'baseline': 'usual pattern',
    'monitoring': 'keeping an eye on',
    'assessment': 'check-in'
  };

  /**
   * Validate text for language safety constraints
   */
  validateText(text: string): LanguageSafetyResult {
    const violations: LanguageViolation[] = [];
    
    // Check for medical terminology
    const medicalViolations = this.detectMedicalTerminology(text);
    violations.push(...medicalViolations);
    
    // Check for alarming tone
    const alarmingViolations = this.detectAlarmingTone(text);
    violations.push(...alarmingViolations);
    
    // Check for diagnostic language
    const diagnosticViolations = this.detectDiagnosticLanguage(text);
    violations.push(...diagnosticViolations);
    
    const isValid = violations.length === 0;
    
    return {
      isValid,
      violations,
      sanitizedText: isValid ? text : this.sanitizeText(text)
    };
  }

  /**
   * Detect medical terminology in text
   */
  private detectMedicalTerminology(text: string): LanguageViolation[] {
    const violations: LanguageViolation[] = [];
    const lowerText = text.toLowerCase();
    
    for (const term of this.medicalTerms) {
      const index = lowerText.indexOf(term.toLowerCase());
      if (index !== -1) {
        violations.push({
          type: 'medical_terminology',
          originalText: term,
          position: index,
          suggestion: this.getSuggestionForMedicalTerm(term)
        });
      }
    }
    
    return violations;
  }

  /**
   * Detect alarming tone in text
   */
  private detectAlarmingTone(text: string): LanguageViolation[] {
    const violations: LanguageViolation[] = [];
    const lowerText = text.toLowerCase();
    
    for (const { word, replacement } of this.alarmingWords) {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = text.matchAll(regex);
      
      for (const match of matches) {
        if (match.index !== undefined) {
          violations.push({
            type: 'alarming_tone',
            originalText: word,
            position: match.index,
            suggestion: replacement
          });
        }
      }
    }
    
    return violations;
  }

  /**
   * Detect diagnostic language patterns
   */
  private detectDiagnosticLanguage(text: string): LanguageViolation[] {
    const violations: LanguageViolation[] = [];
    
    // Patterns that suggest diagnostic language
    const diagnosticPatterns = [
      /your pet (has|is suffering from|shows signs of)/i,
      /this (indicates|suggests|means) (a|an|the) (condition|disease|disorder)/i,
      /diagnosed with/i,
      /medical (attention|intervention|treatment) (is )?required/i,
      /consult (a|your) (doctor|physician|specialist)/i
    ];
    
    for (const pattern of diagnosticPatterns) {
      const match = text.match(pattern);
      if (match && match.index !== undefined) {
        violations.push({
          type: 'diagnostic_language',
          originalText: match[0],
          position: match.index,
          suggestion: 'Consider rephrasing to avoid diagnostic language'
        });
      }
    }
    
    return violations;
  }

  /**
   * Sanitize text by replacing problematic language
   */
  sanitizeText(text: string): string {
    let sanitized = text;
    
    // Replace alarming words with reassuring alternatives
    for (const { word, replacement } of this.alarmingWords) {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      sanitized = sanitized.replace(regex, replacement);
    }
    
    // Replace technical terms with pet-friendly alternatives
    for (const [technical, friendly] of Object.entries(this.petFriendlyAlternatives)) {
      const regex = new RegExp(`\\b${technical}\\b`, 'gi');
      sanitized = sanitized.replace(regex, friendly);
    }
    
    // Remove or replace medical terminology
    for (const term of this.medicalTerms) {
      const suggestion = this.getSuggestionForMedicalTerm(term);
      if (suggestion) {
        const regex = new RegExp(`\\b${term}\\b`, 'gi');
        sanitized = sanitized.replace(regex, suggestion);
      }
    }
    
    // Ensure positive framing
    sanitized = this.ensurePositiveFraming(sanitized);
    
    return sanitized;
  }

  /**
   * Get pet-friendly suggestion for medical term
   */
  private getSuggestionForMedicalTerm(term: string): string {
    const suggestions: Record<string, string> = {
      'diagnose': 'check',
      'diagnosis': 'assessment',
      'disease': 'health concern',
      'syndrome': 'pattern',
      'pathology': 'condition',
      'prognosis': 'outlook',
      'treatment': 'care approach',
      'medication': 'support',
      'prescription': 'recommendation',
      'clinical': 'health-related',
      'medical condition': 'health situation',
      'disorder': 'pattern',
      'illness': 'not feeling well',
      'infection': 'issue',
      'chronic': 'ongoing',
      'acute': 'sudden',
      'symptom': 'sign',
      'diabetic ketoacidosis': 'serious glucose concern',
      'hypoglycemia': 'low energy levels',
      'hyperglycemia': 'high energy levels',
      'insulin resistance': 'energy processing challenge',
      'pancreatic': 'digestive system',
      'endocrine': 'body system',
      'metabolic disorder': 'energy processing pattern',
      'pathological': 'unusual'
    };
    
    return suggestions[term.toLowerCase()] || 'health-related matter';
  }

  /**
   * Enforce reassuring tone in text
   */
  enforceReassuringTone(text: string): string {
    let reassuring = text;
    
    // Add reassuring context if text seems concerning
    if (this.seemsConcerning(text)) {
      reassuring = this.addReassuringContext(text);
    }
    
    // Ensure positive framing
    reassuring = this.ensurePositiveFraming(reassuring);
    
    return reassuring;
  }

  /**
   * Check if text seems concerning
   */
  private seemsConcerning(text: string): boolean {
    const concerningIndicators = [
      'higher than normal',
      'lower than normal',
      'elevated',
      'decreased',
      'unusual',
      'different from',
      'outside'
    ];
    
    const lowerText = text.toLowerCase();
    return concerningIndicators.some(indicator => lowerText.includes(indicator));
  }

  /**
   * Add reassuring context to text
   */
  private addReassuringContext(text: string): string {
    // If text mentions something concerning, add reassuring context
    if (text.includes('higher than') || text.includes('elevated')) {
      if (!text.includes('This is common') && !text.includes('normal variation')) {
        return text + ' This can be a normal variation based on recent activity or meals.';
      }
    }
    
    if (text.includes('lower than') || text.includes('decreased')) {
      if (!text.includes('This is common') && !text.includes('normal variation')) {
        return text + ' Small variations are normal and often related to activity levels.';
      }
    }
    
    if (text.includes('different from') || text.includes('unusual')) {
      if (!text.includes('This is common') && !text.includes('normal variation')) {
        return text + ' This can be a normal variation based on recent activity or meals.';
      }
    }
    
    return text;
  }

  /**
   * Ensure positive framing in text
   */
  private ensurePositiveFraming(text: string): string {
    let positive = text;
    
    // Replace negative framing with positive alternatives
    // Handle multi-word phrases first (before single words)
    const negativeToPositive: Array<[string, string]> = [
      ['not good', 'worth monitoring'],
      ['bad', 'different from usual'],
      ['poor', 'could be better'],
      ['failing', 'needs support'],
      ['wrong', 'different than expected']
    ];
    
    for (const [negative, positiveAlt] of negativeToPositive) {
      // For multi-word phrases, use a simpler regex without word boundaries
      if (negative.includes(' ')) {
        const regex = new RegExp(negative, 'gi');
        positive = positive.replace(regex, positiveAlt);
      } else {
        const regex = new RegExp(`\\b${negative}\\b`, 'gi');
        positive = positive.replace(regex, positiveAlt);
      }
    }
    
    return positive;
  }

  /**
   * Validate and sanitize glucose interpretation
   */
  validateGlucoseInterpretation(interpretation: string): string {
    const result = this.validateText(interpretation);
    
    if (!result.isValid && result.sanitizedText) {
      return this.enforceReassuringTone(result.sanitizedText);
    }
    
    return this.enforceReassuringTone(interpretation);
  }

  /**
   * Validate and sanitize actionable guidance
   */
  validateActionableGuidance(guidance: string[]): string[] {
    return guidance.map(item => {
      const result = this.validateText(item);
      if (!result.isValid && result.sanitizedText) {
        return this.enforceReassuringTone(result.sanitizedText);
      }
      return this.enforceReassuringTone(item);
    });
  }

  /**
   * Check if text uses pet-friendly language
   */
  isPetFriendly(text: string): boolean {
    const result = this.validateText(text);
    return result.isValid;
  }
}
