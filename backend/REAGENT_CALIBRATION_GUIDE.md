# Reagent Batch Calibration System Guide

## Overview

The Reagent Batch Calibration System allows administrators to manage per-batch calibration parameters for glucose test reagents. This system accounts for manufacturing variations in reagent batches without requiring code changes, ensuring accurate glucose conversions across different reagent lots.

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Calibration Priority Logic](#calibration-priority-logic)
3. [API Endpoints](#api-endpoints)
4. [Workflow for Managing New Reagent Batches](#workflow-for-managing-new-reagent-batches)
5. [Troubleshooting Guide](#troubleshooting-guide)
6. [Best Practices](#best-practices)

## System Architecture

### Components

1. **ReagentCalibrationService**: Manages CRUD operations for reagent batch calibrations
2. **VoltageService**: Applies calibration factors during voltage-to-glucose conversion
3. **Database Schema**: Stores calibration parameters with validity periods
4. **Admin API**: Provides endpoints for calibration management

### Data Model

```typescript
interface ReagentBatchCalibration {
  batchId: string;                    // Unique batch identifier (e.g., "BATCH-2024-001")
  deviceType: 'pawsoul-v1' | 'pawsoul-v2';  // Compatible device type
  slope: number;                      // Calibration slope factor
  intercept: number;                  // Calibration intercept value
  temperatureCorrection: number;      // Temperature correction factor
  validFrom: Date;                    // Start of validity period
  validUntil?: Date;                  // End of validity period (optional)
  notes?: string;                     // Optional notes about batch
  createdAt: Date;                    // Creation timestamp
  updatedAt: Date;                    // Last update timestamp
}
```

### Database Schema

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

## Calibration Priority Logic

The system uses a priority-based approach to determine which calibration factors to apply:

### Priority Order

1. **Reagent Batch Specific Calibration** (Highest Priority)
   - Used when `reagentBatchId` is provided in the voltage reading
   - Must match device type
   - Must be within validity period
   
2. **Device Type Default Calibration** (Fallback)
   - Used when no reagent batch calibration is found
   - Used when reagent batch calibration is expired
   - Hardcoded in application configuration

### Resolution Algorithm

```typescript
async function getCalibrationFactors(
  deviceType: DeviceType,
  reagentBatchId?: string,
  timestamp?: Date
): Promise<CalibrationFactors> {
  // Step 1: Try reagent batch specific calibration
  if (reagentBatchId) {
    const batchCalibration = await db.get(`
      SELECT * FROM reagent_batch_calibrations 
      WHERE batch_id = ? 
      AND device_type = ?
      AND valid_from <= ?
      AND (valid_until IS NULL OR valid_until >= ?)
    `, [reagentBatchId, deviceType, timestamp, timestamp]);

    if (batchCalibration) {
      return {
        slope: batchCalibration.slope,
        intercept: batchCalibration.intercept,
        temperatureCorrection: batchCalibration.temperature_correction,
        source: 'reagent_batch',
        batchId: reagentBatchId
      };
    }
  }

  // Step 2: Fall back to device type default
  const defaultCalibration = DEVICE_CALIBRATION_FACTORS[deviceType];
  return {
    slope: defaultCalibration.slope,
    intercept: defaultCalibration.intercept,
    temperatureCorrection: defaultCalibration.temperatureCorrection,
    source: 'device_default'
  };
}
```

### Validity Period Enforcement

- Calibrations are only applied if the reading timestamp falls between `validFrom` and `validUntil`
- If `validUntil` is NULL, the calibration is valid indefinitely
- Expired calibrations automatically fall back to device defaults

## API Endpoints

### Base URL

All endpoints are prefixed with `/api/admin/reagent-calibrations`

### Authentication

All endpoints require admin authentication with appropriate permissions.

### 1. Create or Update Reagent Batch Calibration

**Endpoint:** `POST /api/admin/reagent-calibrations`

**Description:** Creates a new reagent batch calibration or updates an existing one.

**Request Body:**

```json
{
  "batchId": "BATCH-2024-001",
  "deviceType": "pawsoul-v1",
  "slope": 0.052,
  "intercept": 21.5,
  "temperatureCorrection": 2.3,
  "validFrom": "2024-01-01T00:00:00Z",
  "validUntil": "2025-12-31T23:59:59Z",
  "notes": "Winter batch with adjusted sensitivity"
}
```

**Response (200 OK):**

```json
{
  "message": "Reagent batch calibration saved successfully",
  "batchId": "BATCH-2024-001"
}
```

**Error Responses:**

- `400 Bad Request`: Missing required fields or invalid device type
- `500 Internal Server Error`: Database error

**Example using cURL:**

```bash
curl -X POST http://localhost:4000/api/admin/reagent-calibrations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -d '{
    "batchId": "BATCH-2024-001",
    "deviceType": "pawsoul-v1",
    "slope": 0.052,
    "intercept": 21.5,
    "temperatureCorrection": 2.3,
    "validFrom": "2024-01-01T00:00:00Z",
    "validUntil": "2025-12-31T23:59:59Z",
    "notes": "Winter batch with adjusted sensitivity"
  }'
```

### 2. Get Specific Reagent Batch Calibration

**Endpoint:** `GET /api/admin/reagent-calibrations/:batchId`

**Description:** Retrieves calibration details for a specific batch.

**Path Parameters:**
- `batchId`: The unique batch identifier

**Response (200 OK):**

```json
{
  "batchId": "BATCH-2024-001",
  "deviceType": "pawsoul-v1",
  "slope": 0.052,
  "intercept": 21.5,
  "temperatureCorrection": 2.3,
  "validFrom": "2024-01-01T00:00:00.000Z",
  "validUntil": "2025-12-31T23:59:59.000Z",
  "notes": "Winter batch with adjusted sensitivity",
  "createdAt": "2024-01-01T10:00:00.000Z",
  "updatedAt": "2024-01-01T10:00:00.000Z"
}
```

**Error Responses:**

- `404 Not Found`: Batch ID not found
- `500 Internal Server Error`: Database error

**Example using cURL:**

```bash
curl -X GET http://localhost:4000/api/admin/reagent-calibrations/BATCH-2024-001 \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

### 3. List Reagent Batch Calibrations

**Endpoint:** `GET /api/admin/reagent-calibrations`

**Description:** Lists all reagent batch calibrations with optional filtering.

**Query Parameters:**
- `deviceType` (optional): Filter by device type (`pawsoul-v1` or `pawsoul-v2`)
- `activeOnly` (optional): If `true`, only return currently active calibrations

**Response (200 OK):**

```json
{
  "calibrations": [
    {
      "batchId": "BATCH-2024-001",
      "deviceType": "pawsoul-v1",
      "slope": 0.052,
      "intercept": 21.5,
      "temperatureCorrection": 2.3,
      "validFrom": "2024-01-01T00:00:00.000Z",
      "validUntil": "2025-12-31T23:59:59.000Z",
      "notes": "Winter batch",
      "createdAt": "2024-01-01T10:00:00.000Z",
      "updatedAt": "2024-01-01T10:00:00.000Z"
    },
    {
      "batchId": "BATCH-2024-002",
      "deviceType": "pawsoul-v2",
      "slope": 0.049,
      "intercept": 18.2,
      "temperatureCorrection": 1.8,
      "validFrom": "2024-02-01T00:00:00.000Z",
      "validUntil": null,
      "notes": "Standard batch",
      "createdAt": "2024-02-01T10:00:00.000Z",
      "updatedAt": "2024-02-01T10:00:00.000Z"
    }
  ],
  "count": 2
}
```

**Example using cURL:**

```bash
# Get all calibrations
curl -X GET http://localhost:4000/api/admin/reagent-calibrations \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"

# Get active calibrations for pawsoul-v1
curl -X GET "http://localhost:4000/api/admin/reagent-calibrations?deviceType=pawsoul-v1&activeOnly=true" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

### 4. Delete Reagent Batch Calibration

**Endpoint:** `DELETE /api/admin/reagent-calibrations/:batchId`

**Description:** Deletes a reagent batch calibration.

**Path Parameters:**
- `batchId`: The unique batch identifier

**Response (200 OK):**

```json
{
  "message": "Reagent batch calibration deleted successfully",
  "batchId": "BATCH-2024-001"
}
```

**Error Responses:**

- `404 Not Found`: Batch ID not found
- `500 Internal Server Error`: Database error

**Example using cURL:**

```bash
curl -X DELETE http://localhost:4000/api/admin/reagent-calibrations/BATCH-2024-001 \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

## Workflow for Managing New Reagent Batches

### Step 1: Receive New Reagent Batch

When a new reagent batch arrives:

1. Note the batch ID from the packaging (e.g., "BATCH-2024-Q1-001")
2. Identify the compatible device type (pawsoul-v1 or pawsoul-v2)
3. Obtain calibration parameters from the manufacturer's certificate of analysis:
   - Slope
   - Intercept
   - Temperature correction factor
4. Note the validity period (manufacturing date to expiration date)

### Step 2: Create Calibration Entry

Use the API to create a new calibration entry:

```bash
curl -X POST http://localhost:4000/api/admin/reagent-calibrations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -d '{
    "batchId": "BATCH-2024-Q1-001",
    "deviceType": "pawsoul-v1",
    "slope": 0.0518,
    "intercept": 20.8,
    "temperatureCorrection": 2.1,
    "validFrom": "2024-01-15T00:00:00Z",
    "validUntil": "2025-01-14T23:59:59Z",
    "notes": "Q1 2024 batch - Lot #12345"
  }'
```

### Step 3: Verify Calibration

After creating the calibration:

1. Retrieve the calibration to verify it was saved correctly:

```bash
curl -X GET http://localhost:4000/api/admin/reagent-calibrations/BATCH-2024-Q1-001 \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

2. Perform a test glucose reading with the new batch
3. Verify the conversion metadata shows the correct batch ID and calibration source

### Step 4: Update Mobile App Configuration

Ensure the mobile app is configured to send the reagent batch ID with voltage readings:

```typescript
const voltageMessage = {
  messageId: uuidv4(),
  deviceId: 'device-001',
  petId: 'pet-123',
  userId: 'user-456',
  voltageValue: 1200,
  timestamp: new Date().toISOString(),
  deviceCalibrationVersion: '1.0.0',
  reagentBatchId: 'BATCH-2024-Q1-001',  // Include batch ID
  batteryLevel: 85
};
```

### Step 5: Monitor Usage

Monitor conversion metadata to ensure the batch calibration is being applied:

```sql
SELECT 
  calibration_source,
  reagent_batch_id,
  COUNT(*) as conversion_count
FROM conversion_metadata
WHERE reagent_batch_id = 'BATCH-2024-Q1-001'
GROUP BY calibration_source, reagent_batch_id;
```

### Step 6: Handle Batch Expiration

When a batch approaches expiration:

1. Update the `validUntil` date if needed
2. Create a new calibration entry for the replacement batch
3. Communicate the batch change to users
4. After expiration, the system will automatically fall back to device defaults

## Troubleshooting Guide

### Issue: Calibration Not Being Applied

**Symptoms:**
- Conversion metadata shows `calibration_source: 'device_default'` instead of `'reagent_batch'`
- Glucose values don't match expected results

**Possible Causes and Solutions:**

1. **Batch ID Mismatch**
   - Check that the `reagentBatchId` in the voltage reading matches the `batchId` in the database
   - Verify case sensitivity (batch IDs are case-sensitive)
   
   ```sql
   SELECT batch_id FROM reagent_batch_calibrations WHERE batch_id = 'BATCH-2024-001';
   ```

2. **Device Type Mismatch**
   - Ensure the calibration's `deviceType` matches the device sending readings
   - Check device ID format to determine device type
   
   ```sql
   SELECT batch_id, device_type FROM reagent_batch_calibrations WHERE batch_id = 'BATCH-2024-001';
   ```

3. **Validity Period Issue**
   - Verify the reading timestamp falls within the validity period
   - Check if `validUntil` has passed
   
   ```sql
   SELECT 
     batch_id,
     valid_from,
     valid_until,
     datetime('now') as current_time
   FROM reagent_batch_calibrations 
   WHERE batch_id = 'BATCH-2024-001';
   ```

4. **Missing Batch ID in Request**
   - Ensure the mobile app is sending `reagentBatchId` in the MQTT message
   - Check voltage reading logs for the presence of `reagentBatchId`

### Issue: Incorrect Glucose Values

**Symptoms:**
- Glucose values are consistently too high or too low
- Values don't match control solution results

**Possible Causes and Solutions:**

1. **Incorrect Calibration Parameters**
   - Verify calibration parameters against manufacturer's certificate
   - Check for typos in slope, intercept, or temperature correction
   
   ```bash
   curl -X GET http://localhost:4000/api/admin/reagent-calibrations/BATCH-2024-001 \
     -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
   ```

2. **Wrong Device Type**
   - Ensure calibration is created for the correct device type
   - pawsoul-v1 and pawsoul-v2 have different default calibrations

3. **Temperature Correction Issues**
   - Verify temperature correction factor is appropriate for the environment
   - Consider creating separate calibrations for different temperature ranges

### Issue: Batch Calibration Not Found

**Symptoms:**
- 404 error when retrieving calibration
- Calibration doesn't appear in list

**Possible Causes and Solutions:**

1. **Batch Not Created**
   - Verify the batch was successfully created
   - Check for error messages during creation
   
   ```bash
   curl -X GET http://localhost:4000/api/admin/reagent-calibrations \
     -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
   ```

2. **Database Connection Issues**
   - Check database health
   - Verify database tables are initialized
   
   ```bash
   curl -X GET http://localhost:4000/health
   ```

### Issue: Multiple Calibrations for Same Batch

**Symptoms:**
- Unexpected calibration values
- Inconsistent glucose readings

**Solution:**
- The system uses the most recent calibration for a given batch ID
- Delete old calibrations if they're no longer needed
- Use unique batch IDs for different calibration sets

```bash
curl -X DELETE http://localhost:4000/api/admin/reagent-calibrations/OLD-BATCH-ID \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN"
```

## Best Practices

### 1. Batch ID Naming Convention

Use a consistent naming convention for batch IDs:

```
BATCH-[YEAR]-[QUARTER/MONTH]-[SEQUENCE]
Examples:
- BATCH-2024-Q1-001
- BATCH-2024-01-001
- BATCH-2024-JAN-001
```

### 2. Validity Period Management

- Set `validFrom` to the manufacturing date or first use date
- Set `validUntil` to the expiration date from the manufacturer
- Leave `validUntil` as NULL only for test/development batches
- Add a buffer period before expiration to allow for batch transition

### 3. Documentation in Notes Field

Include relevant information in the `notes` field:

```json
{
  "notes": "Q1 2024 batch - Lot #12345 - Manufacturer: XYZ Corp - Received: 2024-01-15 - Storage: 2-8°C"
}
```

### 4. Calibration Verification

After creating a new calibration:

1. Run control solution tests with known glucose values
2. Compare results against expected values
3. Adjust calibration parameters if needed
4. Document verification results in the notes field

### 5. Batch Transition

When transitioning to a new batch:

1. Create the new batch calibration before the old batch expires
2. Overlap validity periods by a few days to allow for testing
3. Monitor conversion metadata to ensure smooth transition
4. Keep old batch calibrations in the database for historical reference

### 6. Monitoring and Auditing

Regularly monitor calibration usage:

```sql
-- Check calibration usage in last 7 days
SELECT 
  calibration_source,
  reagent_batch_id,
  COUNT(*) as usage_count,
  AVG(confidence) as avg_confidence
FROM conversion_metadata
WHERE created_at >= datetime('now', '-7 days')
GROUP BY calibration_source, reagent_batch_id
ORDER BY usage_count DESC;
```

### 7. Backup and Recovery

- Regularly backup the `reagent_batch_calibrations` table
- Export calibrations before major system updates
- Keep manufacturer certificates for reference

```bash
# Export all calibrations
curl -X GET http://localhost:4000/api/admin/reagent-calibrations \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  > calibrations_backup_$(date +%Y%m%d).json
```

### 8. Testing New Calibrations

Before deploying a new calibration to production:

1. Test in a development environment
2. Verify with control solutions
3. Compare results with device default calibration
4. Document any significant differences
5. Gradually roll out to production

## Additional Resources

- [Voltage Service Documentation](./src/services/voltage.ts)
- [Reagent Calibration Service Documentation](./src/services/reagent-calibration.ts)
- [Integration Tests](./src/tests/reagent-calibration.test.ts)
- [API Routes](./src/routes/reagent-calibration.ts)

## Support

For issues or questions about the reagent calibration system:

1. Check this documentation first
2. Review the troubleshooting guide
3. Check the integration tests for examples
4. Contact the development team with:
   - Batch ID
   - Device type
   - Error messages
   - Conversion metadata logs
