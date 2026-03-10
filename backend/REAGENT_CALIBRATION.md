# Reagent Batch Calibration System

## Overview

The PawSoul backend supports per-reagent-batch calibration parameters to account for manufacturing variations in glucose test reagents. This allows you to adjust the voltage-to-glucose conversion formula for each batch of reagents without code changes.

## How It Works

### Calibration Priority

When processing a voltage reading, the system uses the following priority:

1. **Reagent Batch Specific Calibration** (if `reagentBatchId` is provided)
2. **Device Type Default Calibration** (fallback)

### Conversion Formula

```
Glucose (mg/dL) = (voltage_mV × slope) + intercept + temperature_correction
```

Each reagent batch can have its own values for:
- `slope`: Sensitivity factor (mg/dL per mV)
- `intercept`: Baseline glucose level (mg/dL)
- `temperatureCorrection`: Temperature adjustment (mg/dL)

## API Endpoints

### Create/Update Reagent Batch Calibration

```http
POST /api/admin/reagent-calibrations
Content-Type: application/json

{
  "batchId": "BATCH-2024-001",
  "deviceType": "pawsoul-v1",
  "slope": 0.051,
  "intercept": 19.5,
  "temperatureCorrection": 2.1,
  "validFrom": "2024-01-01T00:00:00Z",
  "validUntil": "2024-12-31T23:59:59Z",
  "notes": "Winter batch with adjusted sensitivity"
}
```

**Response:**
```json
{
  "message": "Reagent batch calibration saved successfully",
  "batchId": "BATCH-2024-001"
}
```

### Get Specific Batch Calibration

```http
GET /api/admin/reagent-calibrations/BATCH-2024-001
```

**Response:**
```json
{
  "batchId": "BATCH-2024-001",
  "deviceType": "pawsoul-v1",
  "slope": 0.051,
  "intercept": 19.5,
  "temperatureCorrection": 2.1,
  "validFrom": "2024-01-01T00:00:00.000Z",
  "validUntil": "2024-12-31T23:59:59.000Z",
  "notes": "Winter batch with adjusted sensitivity",
  "createdAt": "2024-01-01T10:00:00.000Z",
  "updatedAt": "2024-01-01T10:00:00.000Z"
}
```

### List All Calibrations

```http
GET /api/admin/reagent-calibrations
```

**Query Parameters:**
- `deviceType` (optional): Filter by device type (`pawsoul-v1` or `pawsoul-v2`)
- `activeOnly=true` (optional): Only return currently active calibrations

**Response:**
```json
{
  "calibrations": [
    {
      "batchId": "BATCH-2024-001",
      "deviceType": "pawsoul-v1",
      "slope": 0.051,
      "intercept": 19.5,
      "temperatureCorrection": 2.1,
      "validFrom": "2024-01-01T00:00:00.000Z",
      "validUntil": "2024-12-31T23:59:59.000Z",
      "notes": "Winter batch",
      "createdAt": "2024-01-01T10:00:00.000Z",
      "updatedAt": "2024-01-01T10:00:00.000Z"
    }
  ],
  "count": 1
}
```

### Delete Batch Calibration

```http
DELETE /api/admin/reagent-calibrations/BATCH-2024-001
```

**Response:**
```json
{
  "message": "Reagent batch calibration deleted successfully",
  "batchId": "BATCH-2024-001"
}
```

## Using Reagent Batch Calibration

### In MQTT Messages

When sending voltage readings from the mobile app, include the `reagentBatchId`:

```json
{
  "messageId": "msg-12345",
  "deviceId": "device-001",
  "petId": "pet-123",
  "userId": "user-456",
  "voltageValue": 250.5,
  "timestamp": "2024-01-15T10:30:00Z",
  "deviceCalibrationVersion": "1.0.0",
  "reagentBatchId": "BATCH-2024-001",
  "batteryLevel": 85
}
```

### In Historical Sync

Include `reagentBatchId` in batch uploads:

```json
{
  "userId": "user-456",
  "deviceId": "device-001",
  "petId": "pet-123",
  "readings": [
    {
      "voltageValue": 250.5,
      "timestamp": "2024-01-15T10:30:00Z",
      "deviceCalibrationVersion": "1.0.0",
      "reagentBatchId": "BATCH-2024-001",
      "sequenceNumber": 1
    }
  ],
  "syncTimestamp": "2024-01-15T11:00:00Z"
}
```

## Calibration Management Workflow

### 1. Receive New Reagent Batch

When you receive a new batch of reagents from the manufacturer:

1. Note the batch ID from the packaging
2. Check if the manufacturer provided calibration parameters
3. If provided, use those values; otherwise, use default values

### 2. Create Calibration Entry

```bash
curl -X POST http://localhost:3000/api/admin/reagent-calibrations \
  -H "Content-Type: application/json" \
  -d '{
    "batchId": "BATCH-2024-002",
    "deviceType": "pawsoul-v1",
    "slope": 0.0495,
    "intercept": 20.2,
    "temperatureCorrection": 1.9,
    "validFrom": "2024-02-01T00:00:00Z",
    "validUntil": "2024-08-31T23:59:59Z",
    "notes": "Spring batch - slightly lower sensitivity"
  }'
```

### 3. Update Mobile App

Ensure the mobile app sends the correct `reagentBatchId` with each test. This can be:
- Manually entered by the user
- Scanned from a QR code on the reagent packaging
- Stored in the app after initial setup

### 4. Monitor Conversion Metadata

Check the `conversion_metadata` table to verify which calibration source is being used:

```sql
SELECT 
  device_id,
  reagent_batch_id,
  calibration_source,
  calibration_slope,
  calibration_intercept,
  COUNT(*) as conversion_count
FROM conversion_metadata
WHERE created_at >= date('now', '-7 days')
GROUP BY device_id, reagent_batch_id, calibration_source;
```

## Default Calibration Values

If no reagent batch calibration is found, the system falls back to device type defaults:

### PawSoul V1
- Slope: 0.05 mg/dL per mV
- Intercept: 20 mg/dL
- Temperature Correction: 2.0 mg/dL

### PawSoul V2
- Slope: 0.048 mg/dL per mV
- Intercept: 18 mg/dL
- Temperature Correction: 1.5 mg/dL

## Best Practices

1. **Always set validity periods**: Use `validFrom` and `validUntil` to ensure old batches don't accidentally get used
2. **Document batch characteristics**: Use the `notes` field to record any special characteristics or issues
3. **Test new calibrations**: When adding a new batch calibration, test with known glucose samples to verify accuracy
4. **Archive old batches**: Keep historical calibration data for traceability, but set `validUntil` to prevent future use
5. **Monitor conversion confidence**: Check `conversion_metadata.confidence` scores to identify potential calibration issues

## Troubleshooting

### Readings Not Using Batch Calibration

**Symptoms:** Conversion metadata shows `calibration_source: 'device_default'` even though batch ID is provided

**Possible Causes:**
1. Batch ID doesn't exist in database
2. Current timestamp is outside `validFrom`/`validUntil` range
3. Device type mismatch

**Solution:**
```bash
# Check if batch exists and is valid
curl http://localhost:3000/api/admin/reagent-calibrations/BATCH-2024-001

# Verify validity dates
# Ensure validFrom <= current_time <= validUntil (or validUntil is NULL)
```

### Unexpected Glucose Values

**Symptoms:** Glucose readings are consistently too high or too low

**Possible Causes:**
1. Incorrect calibration parameters
2. Wrong device type specified
3. Reagent batch degradation

**Solution:**
1. Verify calibration parameters against manufacturer specifications
2. Test with known glucose standards
3. Check reagent expiration dates
4. Consider updating calibration parameters if batch characteristics have changed

## Database Schema

```sql
CREATE TABLE reagent_batch_calibrations (
  batch_id TEXT PRIMARY KEY,
  device_type TEXT NOT NULL,
  slope REAL NOT NULL,
  intercept REAL NOT NULL,
  temperature_correction REAL NOT NULL,
  valid_from TEXT NOT NULL,
  valid_until TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_reagent_batch_device_valid 
ON reagent_batch_calibrations (device_type, valid_from, valid_until);
```
