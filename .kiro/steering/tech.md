# Technology Stack

## Frontend Architecture
- **Framework:** React 19.2.3 + TypeScript 5.8.2
- **Bundler:** Vite 6.2.0 for fast development and optimized builds
- **Platform:** Mobile-first design (React Native compatible patterns)
- **Runtime:** Node.js with ESNext modules

## State Management Strategy
- **Screen-local state** for UI interactions and navigation
- **Derived AI outputs** for health insights and recommendations
- Props drilling for data flow between components
- No global state management library (keeping it simple for MVP)

## Data Persistence
- **Local cache** for offline biomarker scans and basic functionality
- **Cloud sync** for AI processing and cross-device data access
- Local storage for user preferences and temporary data

## AI Architecture

### Phase 1: Integrated Biomarker and Behavioral Analysis

#### Data Ingestion Layer
- Saliva-based biomarker test results (glucose, cortisol, other indicators)
- Automatic journal entry generation from biomarker data
- Owner-recorded manual journal entries and behavioral observations
- Natural language processing of unstructured text

#### Intelligence Layer
- **Integrated baseline modeling** - Personal health patterns from biomarker and behavioral history
- **Multi-modal pattern recognition** - Correlation analysis between objective and subjective data
- **Confidence scoring** - Reliability assessment for combined health insights
- **Anomaly detection** - Identification of significant changes in either data type

#### Generation Layer
- Comprehensive health score calculations with explanatory reasoning
- Goal achievement progress tracking using both biomarker and behavioral metrics
- Weekly integrated health reports and trend summaries
- Actionable insights combining objective test results with behavioral observations

### Phase 2: Enhanced Continuous Monitoring (Future)

#### Advanced Ingestion Layer
- Continuous biomarker monitoring beyond saliva testing
- Real-time wearable data integration
- Enhanced device connectivity and automation

#### Predictive Intelligence Layer
- **Predictive health modeling** - Early detection using continuous data streams
- **Advanced correlation analysis** - Complex pattern recognition across multiple data types
- **Risk assessment** - Proactive health risk identification

#### Comprehensive Generation Layer
- Predictive health alerts with multi-factor confidence
- Veterinarian-facing clinical reports and comprehensive timelines
- Advanced goal optimization based on continuous monitoring

## Agent Hooks & Automation

### Phase 1: Integrated Health Analysis Hooks

#### Biomarker Journal Auto-Generation
**Trigger:** Biomarker test completion (glucose, cortisol, etc.)
**Actions:**
- Create journal entry with biomarker type, value, and confidence score
- Flag values outside normal ranges for enhanced analysis
- Mark as auto-generated biomarker entry
- Trigger integrated health analysis workflow

#### Integrated Health Analysis
**Trigger:** Journal entry processing (manual or biomarker)
**Actions:**
- Combine biomarker trends with behavioral observations
- Calculate comprehensive health scores with confidence metrics
- Update personal health baselines using both data types
- Identify correlations between biomarker and behavioral changes
- Generate actionable insights using pet-friendly language

#### Goal Achievement Tracking
**Trigger:** Integrated health analysis completion
**Actions:**
- Evaluate progress using both biomarker and behavioral indicators
- Calculate achievement percentages with comprehensive health metrics
- Generate progress notifications for milestones
- Suggest goal adjustments based on integrated patterns
- Correlate biomarker improvements with behavioral progress

#### Weekly Health Report
**Trigger:** Weekly schedule
**Actions:**
- Summarize biomarker trends and behavioral patterns
- Correlate biomarker changes with behavioral observations
- Recalibrate personal health baselines with integrated data
- Generate comprehensive health insights and recommendations

### Phase 2: Enhanced Continuous Monitoring (Future)

#### Continuous Health Monitoring
**Trigger:** Real-time biomarker or wearable data
**Actions:**
- Process continuous data streams for pattern recognition
- Generate predictive health insights with high confidence thresholds
- Provide proactive health recommendations based on trends

#### Advanced Predictive Analysis
**Trigger:** Pattern deviation detection across multiple data types
**Actions:**
- Assess complex health changes using multi-modal analysis
- Generate early warning insights with statistical confidence
- Recommend preventive actions based on predictive modeling

## Safety Constraints
- **No medical diagnosis language** - Avoid clinical terminology
- **Always show uncertainty** - Display confidence scores prominently
- **Conservative alert thresholds** - Err on side of caution for notifications
- **Explainable outputs** - Provide reasoning for all AI recommendations

## Build System & Configuration
- **Vite** with React plugin and TypeScript support
- **Path aliases** configured with `@/*` pointing to project root
- **Environment variables** via `.env.local` (requires `GEMINI_API_KEY`)
- **Hot module replacement** enabled for development

## Styling & UI Framework
- **Tailwind CSS** utility-first approach
- **Material Symbols** icons via standardized Icon component
- **Mobile-first responsive design** with max-width container
- **Dark mode support** with `dark:` prefixes

## Observability & Logging
- **AI decision inputs** - Track data used for recommendations
- **Output confidence** - Log confidence scores for all AI outputs
- **User interaction with alerts** - Monitor engagement with notifications
- **Error boundaries** for graceful AI failure handling

## Common Commands
```bash
# Install dependencies
npm install

# Start development server (port 3000)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## API Integration
- **Gemini AI API** for health intelligence processing
- **Environment configuration** required for API access
- **Offline-first** approach with cloud sync when available