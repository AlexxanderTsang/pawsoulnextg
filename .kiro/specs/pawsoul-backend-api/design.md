# Design Document

## Overview

The PawSoul NextG Backend API is a cloud-based service that processes voltage readings from saliva-based glucose testing hardware and converts them to meaningful glucose levels with AI-powered contextual analysis. The system handles the complete workflow: mobile app connects to hardware via Bluetooth/MQTT → hardware sends voltage readings → cloud converts voltage to glucose levels → AI generates contextual insights → results sent back to mobile app for display.

The system's key differentiator is the seamless integration of hardware glucose testing with AI-powered contextual analysis that provides specific guidance like "glucose is slightly elevated, likely due to the extra treat recorded in today's journal entry."

Every glucose test follows this workflow: voltage collection → cloud conversion → AI interpretation → journal creation → wellness score update → mobile app display. The architecture maintains strict safety constraints around medical advice while providing immediate, helpful guidance that pet owners can act on confidently.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Mobile App Layer"
        MA[Mobile App]
        BT[Bluetooth Connection]
        MQTT[MQTT Client]
    end
    
    subgraph "Hardware Layer"
        HW[Glucose Testing Device]
        VS[Voltage Sensor]
    end
    
    subgraph "Cloud Backend"
        AG[API Gateway]
        VC[Voltage Conversion Service]
        GA[Glucose Analysis Service]
        WS[Wellness Score Service]
        BA[Behavioral Intelligence Service]
        GAS[Goal Achievement Service]
        RS[Reporting Service]
    end
    
    subgraph "AI Processing Layer"
        CC[Calibration & Conversion]
        AI[AI Interpretation Engine]
        BS[Baseline Comparison]
        CA[Contextual Analysis]
    end
    
    subgraph "Data Layer"
        VD[(Voltage Data)]
        GD[(Glucose Data)]
        WD[(Wellness Data)]
        BD[(Behavioral Data)]
        GLD[(Goal Data)]
    end
    
    HW --> VS
    VS --> BT
    BT --> MQTT
    MQTT --> MA
    MA --> AG
    
    AG --> VC
    VC --> CC
    CC --> GA
    GA --> AI
    GA --> BS
    BA --> CA
    
    VC --> VD
    GA --> GD
    WS --> WD
    BA --> BD
    GAS --> GLD
    
    AI --> MA
    WS --> MA
    RS --> MA
```

### Service Architecture

The system follows a microservices architecture with the following core services:

1. **Voltage Conversion Service**: Receives voltage readings from mobile app and converts to glucose levels
2. **Historical Sync Service**: Handles batch uploads of up to 30 stored voltage readings from hardware devices
3. **Glucose Analysis Service**: Processes converted glucose levels and generates immediate interpretations
4. **Wellness Score Service**: Calculates overall wellness scores from multiple health factors
5. **Behavioral Intelligence Service**: Analyzes behavioral context to enhance glucose interpretations
6. **Goal Achievement Service**: Tracks progress toward glucose and health goals, calculates weekly achievement scores
7. **Reporting Service**: Generates weekly reports with wellness scores and trend analysis
8. **Admin Management Service**: Provides backstage management system for data maintenance and user monitoring
9. **Analytics Service**: Tracks user engagement metrics and system performance analytics
10. **Authority Control Service**: Manages role-based access control for administrators, veterinarians, and users

## Components and Interfaces

### Voltage Conversion Service

**Responsibilities:**
- Receive voltage readings (mV) from mobile app via MQTT/Bluetooth communication
- Apply device-specific calibration factors for accurate glucose conversion
- Convert raw voltage to glucose levels (mg/dL) using validated algorithms
- Validate conversion results against physiological ranges
- Handle conversion errors and provide recovery instructions

### Historical Sync Service

**Responsibilities:**
- Accept batch uploads of up to 30 historical voltage readings from hardware devices
- Process readings with original timestamps in chronological order
- Detect and skip duplicate readings based on device ID, timestamp, and voltage value
- Validate each reading independently and track individual processing status
- Generate comprehensive sync summaries with success/failure counts
- Maintain sync history to prevent reprocessing of already-synced data

**Key Interfaces:**
```typescript
interface HistoricalVoltageReading {
  deviceId: string;
  petId: string;
  voltageValue: number; // millivolts
  timestamp: Date; // Original timestamp from device
  deviceCalibrationVersion: string;
  sequenceNumber?: number; // Optional sequence number from device
}

interface BatchSyncRequest {
  userId: string;
  deviceId: string;
  petId: string;
  readings: HistoricalVoltageReading[];
  syncTimestamp: Date; // When sync was initiated
}

interface BatchSyncResult {
  syncId: string;
  totalReceived: number;
  successfullyProcessed: number;
  duplicatesSkipped: number;
  validationFailures: number;
  processingErrors: number;
  results: ReadingProcessingResult[];
  syncTimestamp: Date;
}

interface ReadingProcessingResult {
  sequenceNumber?: number;
  timestamp: Date;
  voltageValue: number;
  status: 'processed' | 'duplicate' | 'validation_failed' | 'processing_error';
  glucoseValue?: number;
  conversionId?: string;
  errorMessage?: string;
}

interface SyncHistory {
  id: string;
  deviceId: string;
  petId: string;
  userId: string;
  syncTimestamp: Date;
  readingsProcessed: number;
  duplicatesSkipped: number;
  errors: number;
}
```

### Key Interfaces
```typescript
interface VoltageReading {
  deviceId: string;
  petId: string;
  voltageValue: number; // millivolts
  timestamp: Date;
  deviceCalibrationVersion: string;
}

interface GlucoseConversion {
  voltageReading: VoltageReading;
  glucoseValue: number; // mg/dL
  conversionConfidence: number; // 0-1
  calibrationFactors: {
    slope: number;
    intercept: number;
    temperatureCorrection: number;
  };
  validationStatus: 'valid' | 'out_of_range' | 'error';
}

interface GlucoseTestResult {
  id: string;
  petId: string;
  userId: string;
  originalVoltage: number; // mV
  glucoseValue: number; // mg/dL
  timestamp: Date;
  status: 'normal' | 'slightly_high' | 'high' | 'low';
  processingStatus: 'pending' | 'processed' | 'failed';
  deviceMetadata: {
    deviceId: string;
    calibrationVersion: string;
    batteryLevel?: number;
  };
}

### Glucose Analysis Service

**Responsibilities:**
- Process converted glucose levels and generate immediate AI interpretations
- Compare readings against personal glucose baselines
- Trigger wellness score updates and downstream workflows
- Create journal entries from successful glucose conversions

### Wellness Score Service

**Responsibilities:**
- Calculate overall wellness scores (0-100) from multiple health factors
- Weight glucose stability, behavioral patterns, and goal progress
- Generate wellness score explanations and trend analysis
- Update wellness scores in real-time as new data arrives

### Goal Achievement Service

**Responsibilities:**
- Track progress toward glucose stability goals, activity goals, and behavioral objectives
- Calculate weekly goal achievement scores (0-100%) based on target vs. actual performance
- Generate goal progress notifications and milestone celebrations
- Provide specific recommendations for improving goal achievement

### Admin Management Service

**Responsibilities:**
- Provide secure admin dashboard with role-based access control
- Enable data maintenance operations (view, edit, delete pet profiles)
- Monitor system health and performance metrics in real-time
- Manage user accounts and permissions with audit trail logging

### Analytics Service

**Responsibilities:**
- Track user engagement metrics (daily active users, glucose test frequency, feature usage)
- Aggregate anonymized glucose patterns for system optimization
- Monitor hardware performance and connectivity rates
- Generate comprehensive reports in multiple formats (CSV, JSON, PDF)

### Authority Control Service

**Responsibilities:**
- Implement role-based authentication for administrators, veterinarians, and users
- Manage permission levels and access controls for different user types
- Maintain audit trails for all administrative actions and data access
- Handle veterinarian access requests with owner consent management

### Reagent Calibration Service

**Responsibilities:**
- Manage per-batch calibration parameters for glucose test reagents
- Store and retrieve reagent batch specific slope, intercept, and temperature correction values
- Apply calibration priority logic (reagent batch specific > device type default)
- Validate calibration validity periods based on reading timestamps
- Track calibration source in conversion metadata for traceability

**Key Interfaces:**
```typescript
interface ReagentBatchCalibration {
  batchId: string;
  deviceType: 'pawsoul-v1' | 'pawsoul-v2';
  slope: number;
  intercept: number;
  temperatureCorrection: number;
  validFrom: Date;
  validUntil?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface CalibrationFactors {
  slope: number;
  intercept: number;
  temperatureCorrection: number;
  source: 'reagent_batch' | 'device_default';
  batchId?: string;
}
```

**Calibration Resolution Logic:**
1. If `reagentBatchId` is provided in voltage reading:
   - Query `reagent_batch_calibrations` table for matching batch
   - Verify reading timestamp falls within `validFrom` and `validUntil` range
   - If found and valid, use batch-specific calibration
2. Otherwise, fall back to device type default calibration
3. Record calibration source in conversion metadata

### Key Admin Interfaces
```typescript
interface AdminUser {
  id: string;
  email: string;
  role: 'super_admin' | 'admin' | 'veterinarian' | 'support';
  permissions: string[];
  lastLoginAt: Date;
  createdAt: Date;
}

interface UserEngagementMetrics {
  userId: string;
  dailyActiveUsers: number;
  glucoseTestsPerWeek: number;
  appSessionDuration: number;
  featureUsage: {
    glucoseTests: number;
    journalEntries: number;
    wellnessScoreViews: number;
    weeklyReportViews: number;
  };
  lastActiveAt: Date;
}

interface SystemHealthMetrics {
  apiResponseTime: number;
  errorRate: number;
  hardwareConnectivityRate: number;
  glucoseConversionSuccessRate: number;
  activeUsers: number;
  totalGlucoseTests: number;
  timestamp: Date;
}

interface VeterinarianAccess {
  vetId: string;
  petId: string;
  ownerId: string;
  accessGrantedAt: Date;
  accessExpiresAt: Date;
  consentStatus: 'pending' | 'granted' | 'denied' | 'expired';
  accessLog: {
    timestamp: Date;
    action: string;
    dataAccessed: string[];
  }[];
}
```

### Key Interfaces
```typescript
interface GlucoseTestResult {
  id: string;
  petId: string;
  userId: string;
  glucoseValue: number; // mg/dL
  timestamp: Date;
  status: 'normal' | 'slightly_high' | 'high' | 'low';
  processingStatus: 'pending' | 'processed' | 'failed';
}

interface WellnessScore {
  petId: string;
  overallScore: number; // 0-100
  components: {
    glucoseStability: number;
    activityLevel: string; // 'High', 'Moderate', 'Low'
    moodIndicator: string; // 'Playful', 'Calm', 'Energetic'
    goalProgress: number;
  };
  lastUpdated: Date;
  trendDirection: 'improving' | 'stable' | 'declining';
}

interface WeeklyReport {
  id: string;
  petId: string;
  weekStartDate: Date;
  goalAchievementScore: number; // 0-100% overall goal progress
  wellnessScore: number; // 0-100 current health status
  goalProgress: {
    dailySteps: { target: number; achieved: number; percentage: number };
    calorieIntake: { target: number; achieved: number; percentage: number };
    hydration: { target: number; achieved: number; percentage: number };
    glucoseStability: { target: string; achieved: string; percentage: number };
  };
  glucoseSummary: {
    averageGlucose: number;
    trend: 'stable' | 'improving' | 'concerning';
    testCount: number;
  };
  insights: string[];
  recommendations: string[];
}
```

### Behavioral Intelligence Service

**Responsibilities:**
- Generate behavior insights from extracted indicators
- Maintain personal behavioral baselines
- Detect behavioral anomalies and assess significance
- Apply safety constraints and confidence filtering

**Key Interfaces:**
```typescript
interface BehaviorInsight {
  id: string;
  petId: string;
  type: 'trend' | 'anomaly' | 'achievement' | 'recommendation';
  message: string;
  confidence: number;
  supportingData: BehavioralIndicator[];
  timestamp: Date;
}

interface PersonalBaseline {
  petId: string;
  behaviorType: string;
  normalRange: { min: number; max: number };
  confidence: number;
  lastUpdated: Date;
  sampleSize: number;
}
```

### Goal Achievement Service

**Responsibilities:**
- Store and manage behavioral goals
- Evaluate progress based on journal analysis
- Generate achievement notifications
- Track long-term goal trends

**Key Interfaces:**
```typescript
interface BehavioralGoal {
  id: string;
  petId: string;
  title: string;
  description: string;
  targetMetric: string;
  targetValue: number;
  timeline: Date;
  currentProgress: number;
  confidence: number;
  status: 'active' | 'achieved' | 'missed' | 'paused';
}

interface GoalProgress {
  goalId: string;
  timestamp: Date;
  progressValue: number;
  confidence: number;
  contributingFactors: string[];
}
```

## Data Models

### Core Data Entities

```typescript
// User and Pet Management
interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  lastLoginAt: Date;
}

interface Pet {
  id: string;
  userId: string;
  name: string;
  breed: string;
  birthDate: Date;
  type: 'dog' | 'cat';
  profileImage?: string;
  createdAt: Date;
}

// Journal and Behavioral Data
interface JournalEntry {
  id: string;
  petId: string;
  userId: string;
  content: string;
  timestamp: Date;
  behavioralIndicators: BehavioralIndicator[];
  processingStatus: 'pending' | 'processed' | 'failed';
  processingErrors?: string[];
}

interface BehavioralIndicator {
  type: 'activity' | 'mood' | 'social' | 'eating' | 'sleeping';
  value: number; // normalized 0-1
  confidence: number; // 0-1
  extractedText: string;
  processingMethod: string;
}

// Intelligence and Insights
interface BehaviorInsight {
  id: string;
  petId: string;
  type: 'trend' | 'anomaly' | 'achievement' | 'recommendation';
  message: string;
  confidence: number;
  supportingData: BehavioralIndicator[];
  timestamp: Date;
  userFeedback?: 'helpful' | 'not_helpful';
}

interface PersonalBaseline {
  petId: string;
  behaviorType: string;
  normalRange: { min: number; max: number };
  confidence: number;
  lastUpdated: Date;
  sampleSize: number;
  calculationMethod: string;
}

// Goals and Achievement
interface BehavioralGoal {
  id: string;
  petId: string;
  title: string;
  description: string;
  targetMetric: string;
  targetValue: number;
  timeline: Date;
  currentProgress: number;
  confidence: number;
  status: 'active' | 'achieved' | 'missed' | 'paused';
  createdAt: Date;
}

// Reporting and Analytics
interface WeeklyReport {
  id: string;
  petId: string;
  weekStartDate: Date;
  behaviorSummary: {
    [behaviorType: string]: {
      average: number;
      trend: 'improving' | 'stable' | 'declining';
      confidence: number;
    };
  };
  goalProgress: GoalProgress[];
  insights: BehaviorInsight[];
  generatedAt: Date;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property Reflection

After reviewing all identified properties, I've consolidated redundant ones and focused on unique validation value:

- Combined multiple logging properties into comprehensive logging verification
- Merged similar baseline and scoring properties to avoid duplication
- Focused on core behavioral analysis properties that provide unique validation

### Core Behavioral Analysis Properties

**Property 1: Glucose Test Processing**
*For any* valid glucose test result, the system should create a journal entry with glucose value and timestamp without requiring confidence scores
**Validates: Requirements 1.1**

**Property 2: AI Interpretation Generation**
*For any* glucose test result, the system should generate contextual AI interpretation with actionable guidance
**Validates: Requirements 1.2**

**Property 3: Personal Baseline Comparison**
*For any* glucose reading and established personal baseline, the system should provide specific contextual explanations for deviations
**Validates: Requirements 1.3**

**Property 4: Wellness Score Calculation**
*For any* pet with sufficient health data, the system should calculate an overall wellness score (0-100) combining glucose stability and behavioral factors
**Validates: Requirements 5.1**

**Property 5: Wellness Score Components**
*For any* wellness score calculation, the system should include glucose stability, activity level, mood indicators, and goal progress as weighted components
**Validates: Requirements 5.2**

**Property 6: Weekly Goal Achievement Score**
*For any* weekly report generation, the system should calculate a goal achievement percentage (0-100%) based on progress toward established objectives
**Validates: Requirements 6.1**

**Property 7: Individual Goal Progress Tracking**
*For any* established goal with target metrics, the system should calculate specific achievement percentages comparing target vs. actual performance
**Validates: Requirements 6.2**

**Property 8: Glucose Goal Tracking**
*For any* glucose-related health goal, the system should evaluate progress using actual glucose readings and update achievement metrics
**Validates: Requirements 4.2**

**Property 9: Personal Glucose Baseline Establishment**
*For any* pet with sufficient glucose test history, the system should establish personal glucose baselines rather than using generic population ranges
**Validates: Requirements 7.1**

**Property 10: Behavioral Context Integration**
*For any* glucose reading with recent behavioral observations, the system should correlate the data to provide enhanced contextual interpretations
**Validates: Requirements 2.3**

**Property 11: Language Safety Constraints**
*For any* generated glucose insight or wellness explanation, the text should use reassuring, pet-friendly language avoiding medical diagnostic terminology
**Validates: Requirements 3.3**

**Property 12: Real-time Wellness Updates**
*For any* new glucose test or behavioral entry, the system should update the overall wellness score in real-time
**Validates: Requirements 5.4**

**Property 13: Goal Achievement Report Comprehensiveness**
*For any* weekly goal achievement report, the system should include specific progress metrics for each established goal with actionable recommendations
**Validates: Requirements 6.3**

**Property 14: Comprehensive Logging**
*For any* glucose processing or wellness calculation operation, the system should log decision inputs and reasoning chains
**Validates: Requirements 8.1, 8.2**

**Property 15: Data Security**
*For any* stored glucose or wellness data, the information should be encrypted using approved encryption standards
**Validates: Requirements 8.1**

**Property 16: Immediate Actionable Guidance**
*For any* glucose test result, the system should provide specific, helpful recommendations that pet owners can immediately act on
**Validates: Requirements 3.1**

## Error Handling

### Error Categories and Responses

1. **NLP Processing Errors**
   - Graceful degradation when behavioral indicators cannot be extracted
   - Store journal entry with processing status 'failed'
   - Log detailed error context for debugging
   - Continue operation without blocking other features

2. **Confidence Threshold Violations**
   - Suppress low-confidence insights from user-facing results
   - Log suppressed insights for system monitoring
   - Provide uncertainty indicators when confidence is marginal

3. **Data Validation Errors**
   - Return structured validation errors for invalid inputs
   - Maintain data integrity by rejecting malformed requests
   - Provide clear error messages for client applications

4. **Authentication and Authorization Failures**
   - Return appropriate HTTP status codes (401, 403)
   - Log security-related access attempts
   - Implement rate limiting for failed authentication attempts

5. **External Service Failures**
   - Implement circuit breaker patterns for AI/ML API calls
   - Provide fallback responses when external services are unavailable
   - Queue processing for retry when services recover

## Testing Strategy

### Dual Testing Approach

The system requires both unit testing and property-based testing to ensure comprehensive coverage:

**Unit Tests:**
- Specific examples of journal processing workflows
- Edge cases like empty or malformed journal entries
- Integration points between services
- Authentication and authorization scenarios

**Property-Based Tests:**
- Universal properties that should hold across all behavioral data
- Confidence score validation across different input types
- Baseline calculation consistency with various data sets
- Goal achievement calculations with diverse progress patterns

**Property-Based Testing Framework:**
- **Library:** QuickCheck for property-based testing
- **Minimum iterations:** 100 iterations per property test
- **Test tagging:** Each property test must reference the corresponding design property using the format: `**Feature: pawsoul-backend-api, Property {number}: {property_text}**`

**Testing Requirements:**
- Each correctness property must be implemented by a single property-based test
- Property tests should run with at least 100 iterations to ensure statistical confidence
- Unit tests complement property tests by covering specific examples and integration scenarios
- All tests must maintain the safety constraints around medical language and confidence thresholds
## 
Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Core System Properties

**Property 1: Hardware Communication**
*For any* voltage reading from glucose testing hardware, the system should receive and validate the data via MQTT/Bluetooth communication
**Validates: Requirements 1.1**

**Property 2: Voltage to Glucose Conversion**
*For any* valid voltage reading, the system should convert it to accurate glucose levels using device-specific calibration factors
**Validates: Requirements 1.2**

**Property 3: Glucose Analysis from Conversion**
*For any* converted glucose level, the system should generate contextual AI interpretation with actionable guidance
**Validates: Requirements 3.1**

**Property 4: Behavioral Context Integration**
*For any* glucose reading with recent behavioral observations, the system should correlate the data to provide enhanced contextual interpretations
**Validates: Requirements 3.3**

**Property 5: Personal Glucose Baseline Establishment**
*For any* pet with sufficient glucose test history, the system should establish personal glucose baselines rather than using generic population ranges
**Validates: Requirements 7.1**

**Property 6: Wellness Score Calculation**
*For any* pet with sufficient health data, the system should calculate an overall wellness score (0-100) combining glucose stability and behavioral factors
**Validates: Requirements 5.1**

**Property 7: Wellness Score Components**
*For any* wellness score calculation, the system should include glucose stability, activity level, mood indicators, and goal progress as weighted components
**Validates: Requirements 5.2**

**Property 8: Glucose Goal Tracking**
*For any* glucose-related health goal, the system should evaluate progress using actual glucose readings and update achievement metrics
**Validates: Requirements 4.2**

**Property 9: Individual Goal Progress Tracking**
*For any* established goal with target metrics, the system should calculate specific achievement percentages comparing target vs. actual performance
**Validates: Requirements 6.2**

**Property 10: Weekly Goal Achievement Score**
*For any* weekly report generation, the system should calculate a goal achievement percentage (0-100%) based on progress toward established objectives
**Validates: Requirements 6.1**

**Property 11: Goal Achievement Report Comprehensiveness**
*For any* weekly goal achievement report, the system should include specific progress metrics for each established goal with actionable recommendations
**Validates: Requirements 6.3**

**Property 12: Hardware Error Recovery**
*For any* hardware communication failure or invalid voltage reading, the system should provide specific error codes and recovery instructions
**Validates: Requirements 1.4, 2.4**

**Property 13: Language Safety Constraints**
*For any* generated glucose insight or wellness explanation, the text should use reassuring, pet-friendly language avoiding medical diagnostic terminology
**Validates: Requirements 3.3**

**Property 14: Immediate Actionable Guidance**
*For any* glucose test result, the system should provide specific, helpful recommendations that pet owners can immediately act on
**Validates: Requirements 3.1**

**Property 15: Comprehensive Logging**
*For any* glucose processing or wellness calculation operation, the system should log decision inputs and reasoning chains
**Validates: Requirements 8.1, 8.2**

**Property 16: Data Security**
*For any* stored glucose or wellness data, the information should be encrypted using approved encryption standards
**Validates: Requirements 8.1**

**Property 17: Hardware-to-App Workflow**
*For any* complete hardware workflow from voltage collection to app display, the system should maintain data integrity and provide real-time results
**Validates: Requirements 2.1**

### Admin System Properties

**Property 18: Admin Role-Based Access Control**
*For any* admin user with specific role permissions, the system should only allow access to authorized administrative functions
**Validates: Requirements 8.1**

**Property 19: User Engagement Metrics Tracking**
*For any* user interaction with the system, engagement metrics should be accurately recorded and aggregated for analytics
**Validates: Requirements 9.1**

**Property 20: Audit Trail Logging**
*For any* administrative action or data access, the system should create detailed audit logs with timestamps and user identification
**Validates: Requirements 8.3**

**Property 21: Veterinarian Consent Management**
*For any* veterinarian access request, the system should require explicit owner consent and maintain detailed access logs
**Validates: Requirements 10.3**

**Property 22: Data Privacy Controls**
*For any* data export or report generation, the system should apply appropriate privacy controls and anonymization where required
**Validates: Requirements 9.5**

### Historical Sync Properties

**Property 23: Batch Historical Sync Processing**
*For any* batch upload of historical voltage readings, the system should process each reading with its original timestamp and maintain chronological order
**Validates: Requirements 11.1, 11.2**

**Property 24: Duplicate Detection**
*For any* historical reading that matches an existing reading by device ID, timestamp, and voltage value, the system should identify it as a duplicate and skip reprocessing
**Validates: Requirements 11.3**

**Property 25: Independent Validation**
*For any* batch of historical readings, each reading should be validated independently with individual success or failure status reported
**Validates: Requirements 11.4**

**Property 26: Sync Summary Completeness**
*For any* completed historical sync operation, the system should return a comprehensive summary including total received, processed, duplicates skipped, and errors
**Validates: Requirements 11.5**

## Error Handling

### Error Categories and Responses

1. **Hardware Communication Errors**
   - Graceful handling of Bluetooth/MQTT connection failures
   - Specific error codes for voltage reading validation failures
   - Recovery instructions for mobile app when hardware communication fails
   - Device calibration validation and update mechanisms

2. **Voltage Conversion Errors**
   - Validation against physiological ranges for converted glucose levels
   - Conversion confidence assessment based on voltage quality
   - Device metadata validation (battery level, calibration status)
   - Fallback mechanisms for conversion algorithm failures

3. **Admin System Errors**
   - Role-based access control violations with detailed logging
   - Data export failures with privacy control validation
   - User engagement metrics collection failures with graceful degradation
   - Audit trail logging failures with backup mechanisms

4. **Authentication and Authorization Failures**
   - Return appropriate HTTP status codes (401, 403) for admin access
   - Log security-related access attempts with detailed context
   - Implement rate limiting for failed authentication attempts
   - Handle veterinarian consent management failures

5. **Historical Sync Errors**
   - Graceful handling of partial batch failures with detailed per-reading status
   - Duplicate detection to prevent reprocessing of already-synced readings
   - Validation failures for individual readings without blocking entire batch
   - Sync history tracking to maintain data integrity across multiple sync attempts
   - Chronological ordering preservation even when some readings fail

## Testing Strategy

### Dual Testing Approach

The system requires both unit testing and property-based testing to ensure comprehensive coverage:

**Unit Tests:**
- Specific examples of voltage conversion workflows
- Edge cases like invalid voltage readings or hardware communication failures
- Integration points between admin services and core glucose processing
- Authentication and authorization scenarios for different user roles

**Property-Based Tests:**
- Universal properties that should hold across all voltage and glucose data
- Admin role-based access control validation across different permission combinations
- User engagement metrics accuracy with various interaction patterns
- Audit trail completeness with diverse administrative actions

**Property-Based Testing Framework:**
- **Library:** QuickCheck for property-based testing
- **Minimum iterations:** 100 iterations per property test
- **Test tagging:** Each property test must reference the corresponding design property using the format: `**Feature: pawsoul-backend-api, Property {number}: {property_text}**`

**Testing Requirements:**
- Each correctness property must be implemented by a single property-based test
- Property tests should run with at least 100 iterations to ensure statistical confidence
- Unit tests complement property tests by covering specific examples and integration scenarios
- All tests must maintain the safety constraints around medical language and confidence thresholds
- Admin system tests must validate role-based access control and audit trail completeness