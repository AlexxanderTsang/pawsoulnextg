/**
 * API Endpoints Integration Tests
 * Tests the hardware communication API endpoints
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { App } from '@/app';
import request from 'supertest';

describe('Hardware Communication API Endpoints', () => {
  let app: App;
  let authToken: string;
  let petId: string;

  beforeEach(async () => {
    app = new App();
    await app.initialize();
    
    // Create a test user with unique email for each test
    // Password must meet security requirements: 12+ chars, uppercase, lowercase, number, special char
    const uniqueEmail = `test-${Date.now()}@example.com`;
    const registerResponse = await request(app.express)
      .post('/api/auth/register')
      .send({
        email: uniqueEmail,
        password: 'TestPassword123!',
        confirmPassword: 'TestPassword123!'
      });
    
    authToken = registerResponse.body.data.token;

    const createPetResponse = await request(app.express)
      .post('/api/pets')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'Test Pet',
        type: 'dog',
        sex: 'male',
        breed: 'Mixed'
      });

    petId = createPetResponse.body.data.id;
  });

  afterEach(async () => {
    await app.stop();
  });

  it('should accept valid voltage readings', async () => {
    const voltageData = {
      deviceId: 'pawsoul-v1-test-123',
      petId,
      voltageValue: 1500,
      deviceCalibrationVersion: '1.0.0',
      batteryLevel: 85
    };

    const response = await request(app.express)
      .post('/api/voltage-readings')
      .set('Authorization', `Bearer ${authToken}`)
      .send(voltageData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveProperty('conversionId');
    expect(response.body.data).toHaveProperty('glucoseValue');
    expect(response.body.data.glucoseValue).toBeGreaterThan(0);
  });

  it('should reject invalid voltage readings', async () => {
    const invalidVoltageData = {
      deviceId: '', // Invalid: empty device ID
      petId,
      voltageValue: -100, // Invalid: negative voltage
      deviceCalibrationVersion: '1.0.0'
    };

    const response = await request(app.express)
      .post('/api/voltage-readings')
      .set('Authorization', `Bearer ${authToken}`)
      .send(invalidVoltageData);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toBe('Invalid voltage reading');
    expect(response.body.details).toBeInstanceOf(Array);
  });

  it('should require authentication for voltage readings', async () => {
    const voltageData = {
      deviceId: 'pawsoul-v1-test-123',
      petId,
      voltageValue: 1500,
      deviceCalibrationVersion: '1.0.0'
    };

    const response = await request(app.express)
      .post('/api/voltage-readings')
      .send(voltageData);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toBe('No token provided');
  });

  it('should retrieve glucose conversion results', async () => {
    // First, create a voltage reading
    const voltageData = {
      deviceId: 'pawsoul-v1-test-123',
      petId,
      voltageValue: 1500,
      deviceCalibrationVersion: '1.0.0'
    };

    const createResponse = await request(app.express)
      .post('/api/voltage-readings')
      .set('Authorization', `Bearer ${authToken}`)
      .send(voltageData);

    const conversionId = createResponse.body.data.conversionId;

    // Then, retrieve the conversion result
    const getResponse = await request(app.express)
      .get(`/api/glucose-conversion/${conversionId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(getResponse.status).toBe(200);
    expect(getResponse.body.success).toBe(true);
    expect(getResponse.body.data).toHaveProperty('id', conversionId);
    expect(getResponse.body.data).toHaveProperty('glucoseValue');
    expect(getResponse.body.data).toHaveProperty('originalVoltage', 1500);
  });

  it('should handle device status updates', async () => {
    const statusData = {
      deviceId: 'pawsoul-v1-test-123',
      petId,
      batteryLevel: 75,
      signalQuality: 95,
      calibrationStatus: 'valid',
      lastCalibrationDate: new Date().toISOString()
    };

    const response = await request(app.express)
      .post('/api/hardware/status')
      .set('Authorization', `Bearer ${authToken}`)
      .send(statusData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Device status updated successfully');
  });

  it('should handle calibration requests', async () => {
    const calibrationData = {
      deviceId: 'pawsoul-v1-test-123',
      petId,
      calibrationType: 'full'
    };

    const response = await request(app.express)
      .post('/api/hardware/calibrate')
      .set('Authorization', `Bearer ${authToken}`)
      .send(calibrationData);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Calibration initiated successfully');
    expect(response.body).toHaveProperty('calibrationId');
    expect(response.body).toHaveProperty('estimatedDuration');
  });
});
