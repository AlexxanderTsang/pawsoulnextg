/**
 * Actionable Guidance Service
 * Generates specific, immediate action suggestions for glucose results
 * Provides conservative guidance for uncertain interpretations
 */

import { BaselineComparison } from '@/types/glucose-analysis';

export interface GuidanceContext {
  glucoseValue: number;
  status: 'normal' | 'slightly_high' | 'high' | 'low';
  baselineComparison?: BaselineComparison;
  confidence: number;
  behavioralFactors?: string[];
}

export class ActionableGuidanceService {
  
  /**
   * Generate specific, actionable guidance based on glucose reading
   */
  generateGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    // Generate status-specific guidance
    if (context.status === 'normal') {
      guidance.push(...this.generateNormalGuidance(context));
    } else if (context.status === 'slightly_high') {
      guidance.push(...this.generateSlightlyHighGuidance(context));
    } else if (context.status === 'high') {
      guidance.push(...this.generateHighGuidance(context));
    } else if (context.status === 'low') {
      guidance.push(...this.generateLowGuidance(context));
    }
    
    // Add baseline-specific guidance
    if (context.baselineComparison) {
      guidance.push(...this.generateBaselineGuidance(context.baselineComparison));
    }
    
    // Add conservative guidance for low confidence
    if (context.confidence < 0.7) {
      guidance.push(...this.generateConservativeGuidance(context));
    }
    
    // Add behavioral context guidance
    if (context.behavioralFactors && context.behavioralFactors.length > 0) {
      guidance.push(...this.generateBehavioralGuidance(context));
    }
    
    return guidance;
  }

  /**
   * Generate guidance for normal glucose readings
   */
  private generateNormalGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    guidance.push('Continue with your current feeding and activity routine.');
    guidance.push('Keep monitoring regularly to maintain this healthy pattern.');
    
    // Add specific timing suggestion
    if (context.glucoseValue >= 70 && context.glucoseValue <= 120) {
      guidance.push('This is an ideal range - great job maintaining your pet\'s health!');
    }
    
    return guidance;
  }

  /**
   * Generate guidance for slightly high glucose readings
   */
  private generateSlightlyHighGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    // Immediate actions
    guidance.push('Consider if your pet had any extra treats or meals in the past 2-3 hours.');
    guidance.push('Ensure your pet has access to fresh water.');
    
    // Activity suggestions
    guidance.push('A short walk or play session can help bring levels down naturally.');
    
    // Monitoring guidance
    guidance.push('Test again in 2-3 hours to see if levels normalize.');
    
    // When to escalate
    if (context.glucoseValue > 150) {
      guidance.push('If levels remain elevated after 4 hours, consider contacting your veterinarian.');
    }
    
    return guidance;
  }

  /**
   * Generate guidance for high glucose readings
   */
  private generateHighGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    // Immediate actions
    guidance.push('Review all food intake and treats given in the past 4 hours.');
    guidance.push('Ensure your pet gets adequate exercise and has access to plenty of water.');
    
    // Specific dietary guidance
    guidance.push('Avoid giving any additional treats or high-carbohydrate foods today.');
    
    // Monitoring guidance
    guidance.push('Test again in 1-2 hours to track the trend.');
    
    // When to escalate
    if (context.glucoseValue > 200) {
      guidance.push('Contact your veterinarian if levels remain above 200 mg/dL or if your pet shows signs of lethargy.');
    } else {
      guidance.push('If levels remain high for more than 4 hours, consult with your veterinarian.');
    }
    
    // Behavioral monitoring
    guidance.push('Watch for increased thirst, frequent urination, or changes in appetite.');
    
    return guidance;
  }

  /**
   * Generate guidance for low glucose readings
   */
  private generateLowGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    // Immediate actions
    guidance.push('Offer a small, healthy snack immediately (about 1/4 of regular meal size).');
    
    // Specific food suggestions
    if (context.glucoseValue < 60) {
      guidance.push('Consider a small amount of honey or corn syrup (1/4 teaspoon) if your pet will take it.');
    }
    
    // Monitoring guidance
    guidance.push('Monitor your pet closely for signs of weakness, trembling, or confusion.');
    guidance.push('Test again in 15-30 minutes to ensure levels are rising.');
    
    // Activity restrictions
    guidance.push('Limit physical activity until glucose levels normalize.');
    
    // When to escalate
    if (context.glucoseValue < 50) {
      guidance.push('Contact your veterinarian immediately if levels are below 50 mg/dL or if your pet shows any concerning symptoms.');
    } else {
      guidance.push('If levels don\'t improve within 30 minutes, contact your veterinarian.');
    }
    
    return guidance;
  }

  /**
   * Generate baseline-specific guidance
   */
  private generateBaselineGuidance(baseline: BaselineComparison): string[] {
    const guidance: string[] = [];
    
    if (baseline.significance === 'normal') {
      guidance.push('This reading is consistent with your pet\'s usual pattern - no changes needed.');
    } else if (baseline.significance === 'slight') {
      if (baseline.deviation > 0) {
        guidance.push('This is slightly higher than your pet\'s usual pattern - review recent dietary changes.');
      } else {
        guidance.push('This is slightly lower than your pet\'s usual pattern - ensure adequate food intake.');
      }
    } else if (baseline.significance === 'moderate') {
      if (baseline.deviation > 0) {
        guidance.push('This is moderately higher than typical - check for recent dietary changes or reduced activity.');
        guidance.push('Consider adjusting treat portions or meal timing.');
      } else {
        guidance.push('This is moderately lower than typical - ensure your pet is eating regular meals.');
        guidance.push('Check if your pet has been more active than usual.');
      }
    } else if (baseline.significance === 'significant') {
      if (baseline.deviation > 0) {
        guidance.push('This is significantly higher than your pet\'s normal pattern - review all recent changes in diet, activity, or routine.');
        guidance.push('Consider scheduling a check-in with your veterinarian to discuss this pattern.');
      } else {
        guidance.push('This is significantly lower than your pet\'s normal pattern - ensure your pet is eating well and not over-exercising.');
        guidance.push('Monitor closely and contact your veterinarian if this pattern continues.');
      }
    }
    
    return guidance;
  }

  /**
   * Generate conservative guidance for uncertain interpretations
   */
  private generateConservativeGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    guidance.push('Since we have limited historical data for your pet, these recommendations are general guidelines.');
    guidance.push('Continue building your pet\'s health profile by testing regularly.');
    
    // Add extra caution for extreme values with low confidence
    if (context.glucoseValue > 180 || context.glucoseValue < 70) {
      guidance.push('Given the reading and limited baseline data, consider consulting your veterinarian for personalized guidance.');
    }
    
    return guidance;
  }

  /**
   * Generate behavioral context guidance
   */
  private generateBehavioralGuidance(context: GuidanceContext): string[] {
    const guidance: string[] = [];
    
    if (!context.behavioralFactors || context.behavioralFactors.length === 0) {
      return guidance;
    }
    
    // Check for treat-related factors
    const hasTreatFactors = context.behavioralFactors.some(f => 
      f.toLowerCase().includes('treat') || f.toLowerCase().includes('snack')
    );
    
    if (hasTreatFactors && (context.status === 'high' || context.status === 'slightly_high')) {
      guidance.push('The extra treats noted in your journal may explain this reading - consider reducing treat frequency.');
    }
    
    // Check for activity-related factors
    const hasActivityFactors = context.behavioralFactors.some(f => 
      f.toLowerCase().includes('activity') || f.toLowerCase().includes('exercise') || f.toLowerCase().includes('walk')
    );
    
    if (hasActivityFactors && context.status === 'low') {
      guidance.push('The increased activity you recorded may have contributed to this lower reading - ensure adequate food intake before exercise.');
    }
    
    // Check for meal-related factors
    const hasMealFactors = context.behavioralFactors.some(f => 
      f.toLowerCase().includes('meal') || f.toLowerCase().includes('food') || f.toLowerCase().includes('ate')
    );
    
    if (hasMealFactors) {
      guidance.push('Recent meal timing noted in your journal is helpful context - continue tracking meal times with glucose tests.');
    }
    
    return guidance;
  }

  /**
   * Generate immediate action summary
   */
  generateImmediateAction(context: GuidanceContext): string {
    if (context.status === 'low' && context.glucoseValue < 70) {
      return 'Immediate action: Offer a small snack and monitor closely.';
    } else if (context.status === 'high' && context.glucoseValue > 200) {
      return 'Immediate action: Ensure water access, limit treats, and test again in 1-2 hours.';
    } else if (context.status === 'slightly_high') {
      return 'Immediate action: Review recent treats and consider a short walk.';
    } else if (context.status === 'low') {
      return 'Immediate action: Offer a small snack and retest in 30 minutes.';
    } else {
      return 'Immediate action: Continue current routine and monitor regularly.';
    }
  }

  /**
   * Determine if veterinary consultation is recommended
   */
  shouldRecommendVetConsultation(context: GuidanceContext): boolean {
    // Very high readings
    if (context.glucoseValue > 250) {
      return true;
    }
    
    // Very low readings
    if (context.glucoseValue < 50) {
      return true;
    }
    
    // Significant deviation from baseline
    if (context.baselineComparison && context.baselineComparison.significance === 'significant') {
      return true;
    }
    
    return false;
  }

  /**
   * Generate veterinary consultation guidance
   */
  generateVetConsultationGuidance(context: GuidanceContext): string {
    if (context.glucoseValue > 250) {
      return 'Consider contacting your veterinarian to discuss this elevated reading and your pet\'s overall health pattern.';
    } else if (context.glucoseValue < 50) {
      return 'Contact your veterinarian immediately to discuss this low reading and ensure your pet\'s safety.';
    } else if (context.baselineComparison && context.baselineComparison.significance === 'significant') {
      return 'This reading is significantly different from your pet\'s usual pattern - consider scheduling a check-in with your veterinarian.';
    } else {
      return 'If you have concerns about this reading, don\'t hesitate to reach out to your veterinarian for guidance.';
    }
  }
}
