# PawSoul Backend API

Backend API for the PawSoul NextG pet health management system, providing glucose monitoring and AI-powered health insights.

## Features Implemented

### Task 1: Project Structure and Hardware Communication Infrastructure ✅

- **Node.js/TypeScript Project** with Express.js API framework
- **MQTT Broker Integration** for mobile app communication
- **SQLite Database** with schema for voltage readings, glucose conversions, and wellness scores
- **Authentication & Authorization** with JWT tokens
- **Bluetooth/MQTT Message Handling** infrastructure
- **Voltage Reading Data Models** and validation
- **Voltage to Glucose Conversion System** with device-specific calibration
- **Hardware Communication API Endpoints**

## Project Structure

```
backend/
├── src/
│   ├── app.ts                 # Express application setup
│   ├── index.ts               # Entry point
│   ├── middleware/
│   │   └── auth.ts            # Authentication middleware
│   ├── routes/
│   │   ├── auth.ts            # Authentication routes
│   │   └── voltage.ts         # Voltage/glucose conversion routes
│   ├── services/
│   │   ├── auth.ts            # Authentication service
│   │   ├── database.ts        # Database service
│   │   ├── mqtt.ts            # MQTT communication service
│   │   └── voltage.ts         # Voltage processing service
│   ├── types/
│   │   ├── auth.ts            # Authentication types
│   │   ├── voltage.ts         # Voltage/glucose types
│   │   └── conversion-metadata.ts  # Conversion metadata types
│   ├── utils/
│   │   └── voltage-validation.ts   # Voltage validation utilities
│   └── tests/
│       ├── voltage-reception.test.ts    # Property test for voltage reception
│       ├── voltage-conversion.test.ts   # Property test for glucose conversion
│       └── api-endpoints.test.ts        # API integration tests
├── data/                      # SQLite database storage
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/verify` - Verify JWT token

### Voltage & Glucose
- `POST /api/voltage-readings` - Submit voltage reading from device
- `GET /api/glucose-conversion/:conversionId` - Retrieve conversion result
- `GET /api/voltage-readings/:petId` - Get voltage reading history
- `POST /api/hardware/status` - Update device status
- `GET /api/hardware/devices/:userId` - Get user's devices
- `POST /api/hardware/calibrate` - Initiate device calibration

### Health Check
- `GET /health` - System health status

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file (copy from `.env.example`):
```bash
cp .env.example .env
```

3. Configure environment variables:
```
PORT=3001
DATABASE_URL=./data/pawsoul.db
MQTT_BROKER_URL=mqtt://localhost:1883
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=7d
```

## Development

Start development server:
```bash
npm run dev
```

Build for production:
```bash
npm run build
```

Run tests:
```bash
npm test
```

## Testing

The project includes comprehensive property-based tests using fast-check:

- **Property 1: Hardware Communication** - Validates voltage reading reception and validation
- **Property 2: Voltage to Glucose Conversion** - Validates accurate glucose conversion with device-specific calibration

Run tests with:
```bash
npm test
```

## Database Schema

### Tables
- `users` - User accounts
- `pets` - Pet profiles
- `voltage_readings` - Raw voltage data from devices
- `glucose_test_results` - Converted glucose values
- `conversion_metadata` - Conversion tracking and quality metrics
- `conversion_errors` - Error logging for failed conversions
- `wellness_scores` - Overall pet wellness metrics
- `journal_entries` - Health journal entries

## Voltage to Glucose Conversion

The system uses device-specific calibration factors:

**PawSoul V1:**
- Slope: 0.05 mg/dL per mV
- Intercept: 20 mg/dL
- Temperature Correction: 2.0 mg/dL

**PawSoul V2:**
- Slope: 0.048 mg/dL per mV
- Intercept: 18 mg/dL
- Temperature Correction: 1.5 mg/dL

Formula: `Glucose (mg/dL) = (voltage * slope) + intercept + temperature_correction`

## MQTT Topics

- `pawsoul/voltage/{deviceId}/{petId}` - Voltage readings from devices
- `pawsoul/device/{deviceId}/status` - Device status updates
- `pawsoul/glucose/{deviceId}/{petId}` - Glucose results to mobile app
- `pawsoul/error/{deviceId}/{petId}` - Error messages

## Requirements Validated

✅ **Requirement 1.1** - MQTT voltage reading reception  
✅ **Requirement 1.2** - Voltage to glucose conversion with calibration  
✅ **Requirement 1.3** - API endpoints for hardware communication  
✅ **Requirement 2.1** - Complete hardware-to-cloud-to-app workflow  
✅ **Requirement 2.2** - Device-specific calibration factors  

## Next Steps

Continue with Task 2: Implement glucose analysis and AI interpretation system
