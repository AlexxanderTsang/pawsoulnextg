# Project Structure & Architecture

## App Structure

### Entry Points
- `App.tsx` - Main application component with routing and state management
- `index.tsx` - React application bootstrap and root mounting
- `index.html` - HTML template and Material Symbols font loading

## Navigation Flow Architecture

### Onboarding Flow
- `WelcomeScreen.tsx` - Initial landing and value proposition
- `SignInScreen.tsx` - Existing user authentication
- `LoginScreen.tsx` - New user registration
- `CreateProfileScreen.tsx` - Pet profile creation/editing
- `ConnectDevice.tsx` - Hardware device pairing

### Core Health Experience
- `PetDetailedDashboard.tsx` - Single source of truth for pet health status
- `BiomarkerScan.tsx` - Capture biomarker data from device or manual input
- `ScanResults.tsx` - AI-powered interpretation of biomarker results
- `HealthTrends.tsx` - Longitudinal health signal visualization
- `WeeklyReport.tsx` - Periodic health summaries

### Journaling System
- `JournalEntry.tsx` - AI-generated daily health narratives
- `JournalHistory.tsx` - Historical journal browsing and search

### Management & Settings
- `ManagePetsScreen.tsx` - Multi-pet profile management
- `NotificationsScreen.tsx` - Health alerts and reminders
- `SettingsScreen.tsx` - App configuration and preferences

### Auxiliary Features
- `MapScreen.tsx` - Location-based pet services and activities

## Screen Responsibilities

### BiomarkerScan
**Purpose:** Capture biomarker data from device or manual input
**Outputs:**
- `raw_biomarker_value` - Numerical measurement
- `scan_timestamp` - When measurement was taken
- `confidence_score` - Data quality assessment

### ScanResults
**Purpose:** Interpret biomarker result via AI context
**Inputs:**
- `biomarker_value` - Raw measurement data
- `recent_behavior` - Pet activity patterns
- `historical_trends` - Longitudinal health data
**Outputs:**
- `user_readable_insight` - Plain language health interpretation
- `journal_entry_hook` - Trigger for automated journal creation

### JournalEntry
**Purpose:** AI-generated daily health narrative
**Data Sources:**
- Biomarker results and interpretations
- Vitals summary and trends
- Owner notes and observations

### HealthTrends
**Purpose:** Visualize longitudinal health signals
**Dimensions:**
- Biomarkers over time
- Activity patterns and changes
- Health anomalies and alerts

### PetDetailedDashboard
**Purpose:** Single source of truth for pet health status
**Widgets:**
- `current_status` - Real-time health overview
- `risk_flags` - Potential health concerns
- `recent_events` - Latest scans and activities

## Shared Layers

### Components Layer
**Role:** Reusable UI and visualization components
- Icon system with Material Symbols
- Navigation components (BottomNav)
- Data visualization widgets
- Form controls and inputs

### Domain Models
**types.ts Role:** Canonical domain models
- Pet profiles and health data structures
- Screen navigation enums
- Biomarker and health measurement types
- Mock data for development

### Configuration
**metadata.json Role:** Feature flags and AI capability toggles
- AI model configuration
- Feature availability flags
- Device integration settings

## Architecture Patterns

### Screen-Based Navigation
- Enum-driven navigation with type safety
- Centralized state management in App.tsx
- Props-based data flow between screens

### Data Flow
- Biomarker data → AI processing → Journal generation
- Personal baselines established through historical data
- Explainable AI outputs with reasoning chains