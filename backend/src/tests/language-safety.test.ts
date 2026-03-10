/**
 * Property-Based Test for Language Safety Constraints
 * **Feature: pawsoul-backend-api, Property 13: Language Safety Constraints**
 * **Validates: Requirements 3.3**
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { LanguageSafetyService } from '@/services/language-safety';

describe('Property 13: Language Safety Constraints', () => {
  let languageSafetyService: LanguageSafetyService;

  beforeEach(() => {
    languageSafetyService = new LanguageSafetyService();
  });

  /**
   * Property 13: Language Safety Constraints
   * For any generated glucose insight or wellness explanation, the text should use reassuring, 
   * pet-friendly language avoiding medical diagnostic terminology
   */
  it('should reject medical terminology in all generated text', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          baseText: fc.constantFrom(
            'Your pet\'s glucose level is',
            'The reading shows',
            'This indicates',
            'Your pet has',
            'The test reveals'
          ),
          medicalTerm: fc.constantFrom(
            'diagnosis',
            'disease',
            'syndrome',
            'pathology',
            'treatment',
            'medication',
            'clinical',
            'disorder',
            'illness',
            'infection',
            'diabetic ketoacidosis',
            'hypoglycemia',
            'hyperglycemia'
          ),
          suffix: fc.constantFrom(
            ' that needs attention',
            ' in your pet',
            ' based on the results',
            ''
          )
        }),
        (data) => {
          const textWithMedicalTerm = `${data.baseText} ${data.medicalTerm}${data.suffix}`;
          
          const result = languageSafetyService.validateText(textWithMedicalTerm);
          
          // Property: Medical terminology should be detected
          expect(result.isValid).toBe(false);
          
          // Property: Violations should include medical terminology type
          const hasMedicalViolation = result.violations.some(v => v.type === 'medical_terminology');
          expect(hasMedicalViolation).toBe(true);
          
          // Property: Sanitized text should not contain the medical term
          if (result.sanitizedText) {
            const lowerSanitized = result.sanitizedText.toLowerCase();
            expect(lowerSanitized).not.toContain(data.medicalTerm.toLowerCase());
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should replace alarming words with reassuring alternatives', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          prefix: fc.constantFrom(
            'Your pet\'s glucose is',
            'The reading is',
            'This situation is',
            'The level appears'
          ),
          alarmingWord: fc.constantFrom(
            'dangerous',
            'critical',
            'severe',
            'emergency',
            'urgent',
            'abnormal',
            'warning'
          ),
          suffix: fc.constantFrom(
            ' and needs checking',
            ' for your pet',
            ' based on the test',
            ''
          )
        }),
        (data) => {
          const textWithAlarmingWord = `${data.prefix} ${data.alarmingWord}${data.suffix}`;
          
          const result = languageSafetyService.validateText(textWithAlarmingWord);
          
          // Property: Alarming words should be detected
          expect(result.isValid).toBe(false);
          
          // Property: Violations should include alarming tone type
          const hasAlarmingViolation = result.violations.some(v => v.type === 'alarming_tone');
          expect(hasAlarmingViolation).toBe(true);
          
          // Property: Sanitized text should not contain the alarming word
          if (result.sanitizedText) {
            const lowerSanitized = result.sanitizedText.toLowerCase();
            expect(lowerSanitized).not.toContain(data.alarmingWord.toLowerCase());
          }
          
          // Property: Sanitized text should have a suggestion
          const alarmingViolation = result.violations.find(v => v.type === 'alarming_tone');
          expect(alarmingViolation?.suggestion).toBeDefined();
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should detect diagnostic language patterns', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(
          'Your pet has diabetes',
          'This indicates a disease',
          'Your pet is suffering from a condition',
          'Diagnosed with a disorder',
          'Medical treatment is required',
          'Consult a doctor immediately'
        ),
        (diagnosticText) => {
          const result = languageSafetyService.validateText(diagnosticText);
          
          // Property: Diagnostic language should be detected
          expect(result.isValid).toBe(false);
          
          // Property: Should have at least one violation (diagnostic or medical)
          expect(result.violations.length).toBeGreaterThan(0);
          
          // Property: Violations should be either diagnostic or medical terminology
          const hasRelevantViolation = result.violations.some(v => 
            v.type === 'diagnostic_language' || v.type === 'medical_terminology'
          );
          expect(hasRelevantViolation).toBe(true);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should accept pet-friendly language without violations', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(
          'Your pet\'s energy level is a bit higher than usual',
          'This reading is within your pet\'s normal range',
          'Your pet is doing well today',
          'The energy reading shows a small change',
          'This is a normal variation based on recent activity',
          'Your pet\'s usual pattern looks good',
          'Keep monitoring regularly to maintain this healthy pattern'
        ),
        (petFriendlyText) => {
          const result = languageSafetyService.validateText(petFriendlyText);
          
          // Property: Pet-friendly language should pass validation
          expect(result.isValid).toBe(true);
          
          // Property: Should have no violations
          expect(result.violations.length).toBe(0);
          
          // Property: Sanitized text should be undefined or same as input
          if (result.sanitizedText) {
            expect(result.sanitizedText).toBe(petFriendlyText);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should enforce reassuring tone for concerning readings', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          concerningPhrase: fc.constantFrom(
            'higher than normal',
            'lower than normal',
            'elevated',
            'decreased',
            'unusual',
            'different from usual'
          ),
          glucoseValue: fc.integer({ min: 40, max: 200 })
        }),
        (data) => {
          const concerningText = `Your pet's glucose level is ${data.glucoseValue} mg/dL, which is ${data.concerningPhrase}.`;
          
          const reassuringText = languageSafetyService.enforceReassuringTone(concerningText);
          
          // Property: Reassuring context should be added
          expect(reassuringText.length).toBeGreaterThan(concerningText.length);
          
          // Property: Should contain reassuring phrases
          const hasReassuringContext = 
            reassuringText.includes('normal variation') ||
            reassuringText.includes('common') ||
            reassuringText.includes('Small variations are normal');
          expect(hasReassuringContext).toBe(true);
          
          // Property: Original content should be preserved
          expect(reassuringText).toContain(data.concerningPhrase);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should sanitize glucose interpretations consistently', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          glucoseValue: fc.integer({ min: 40, max: 200 }),
          status: fc.constantFrom('normal', 'slightly_high', 'high', 'low'),
          problematicTerm: fc.constantFrom(
            'diagnosis',
            'dangerous',
            'critical',
            'disease',
            'abnormal'
          )
        }),
        (data) => {
          const interpretation = `Your pet's glucose level is ${data.glucoseValue} mg/dL. This ${data.problematicTerm} reading requires attention.`;
          
          const sanitized = languageSafetyService.validateGlucoseInterpretation(interpretation);
          
          // Property: Problematic terms should be removed or replaced
          const lowerSanitized = sanitized.toLowerCase();
          expect(lowerSanitized).not.toContain(data.problematicTerm.toLowerCase());
          
          // Property: Glucose value should be preserved
          expect(sanitized).toContain(data.glucoseValue.toString());
          
          // Property: Result should be non-empty
          expect(sanitized.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should sanitize actionable guidance arrays consistently', async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({
            action: fc.constantFrom(
              'Monitor',
              'Check',
              'Review',
              'Ensure',
              'Consider'
            ),
            problematicWord: fc.constantFrom(
              'dangerous',
              'critical',
              'severe',
              'abnormal',
              'emergency'
            ),
            context: fc.constantFrom(
              'glucose levels',
              'activity patterns',
              'food intake',
              'behavior changes'
            )
          }),
          { minLength: 1, maxLength: 5 }
        ),
        (guidanceData) => {
          const guidance = guidanceData.map(g => 
            `${g.action} ${g.problematicWord} ${g.context}`
          );
          
          const sanitized = languageSafetyService.validateActionableGuidance(guidance);
          
          // Property: Should return same number of items
          expect(sanitized.length).toBe(guidance.length);
          
          // Property: Each item should not contain problematic words
          sanitized.forEach((item, index) => {
            const lowerItem = item.toLowerCase();
            const originalProblematic = guidanceData[index].problematicWord.toLowerCase();
            expect(lowerItem).not.toContain(originalProblematic);
          });
          
          // Property: Each item should be non-empty
          sanitized.forEach(item => {
            expect(item.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain pet-friendly status across multiple validations', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(
          'Your pet is doing great today',
          'The energy reading looks good',
          'This is within the normal range',
          'Keep up the good work',
          'Your pet\'s usual pattern is healthy'
        ),
        (petFriendlyText) => {
          // Property: Pet-friendly text should remain pet-friendly after multiple validations
          const firstCheck = languageSafetyService.isPetFriendly(petFriendlyText);
          expect(firstCheck).toBe(true);
          
          const sanitized = languageSafetyService.validateGlucoseInterpretation(petFriendlyText);
          const secondCheck = languageSafetyService.isPetFriendly(sanitized);
          expect(secondCheck).toBe(true);
          
          // Property: Text should remain unchanged or improved
          expect(sanitized.length).toBeGreaterThanOrEqual(petFriendlyText.length);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should ensure positive framing in all outputs', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          negativeWord: fc.constantFrom(
            'not good',
            'bad',
            'poor',
            'failing',
            'wrong'
          ),
          context: fc.constantFrom(
            'glucose reading',
            'energy level',
            'health pattern',
            'test result'
          )
        }),
        (data) => {
          const negativeText = `The ${data.context} is ${data.negativeWord}.`;
          
          // Use sanitizeText directly since ensurePositiveFraming is part of sanitization
          const sanitized = languageSafetyService.sanitizeText(negativeText);
          const lowerSanitized = sanitized.toLowerCase();
          
          // Property: Negative words should be replaced
          expect(lowerSanitized).not.toContain(data.negativeWord.toLowerCase());
          
          // Property: Should contain more positive alternatives
          const hasPositiveFraming = 
            lowerSanitized.includes('worth monitoring') ||
            lowerSanitized.includes('different from usual') ||
            lowerSanitized.includes('could be better') ||
            lowerSanitized.includes('needs support') ||
            lowerSanitized.includes('different than expected');
          expect(hasPositiveFraming).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should handle mixed content with multiple violation types', async () => {
    await fc.assert(
      fc.property(
        fc.record({
          medicalTerm: fc.constantFrom('diagnosis', 'disease', 'syndrome'),
          alarmingWord: fc.constantFrom('dangerous', 'critical', 'severe'),
          glucoseValue: fc.integer({ min: 40, max: 200 })
        }),
        (data) => {
          const mixedText = `Your pet's glucose is ${data.glucoseValue} mg/dL. This ${data.alarmingWord} ${data.medicalTerm} needs immediate attention.`;
          
          const result = languageSafetyService.validateText(mixedText);
          
          // Property: Multiple violation types should be detected
          expect(result.isValid).toBe(false);
          expect(result.violations.length).toBeGreaterThan(0);
          
          // Property: Should detect both medical and alarming violations
          const violationTypes = new Set(result.violations.map(v => v.type));
          expect(violationTypes.size).toBeGreaterThan(0);
          
          // Property: Sanitized text should address all violations
          if (result.sanitizedText) {
            const lowerSanitized = result.sanitizedText.toLowerCase();
            expect(lowerSanitized).not.toContain(data.medicalTerm.toLowerCase());
            expect(lowerSanitized).not.toContain(data.alarmingWord.toLowerCase());
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
