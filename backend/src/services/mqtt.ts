/**
 * MQTT Service for Hardware Communication
 * Handles voltage reading reception from mobile app
 */

import mqtt, { MqttClient } from 'mqtt';
import { MQTTVoltageMessage, VoltageReading } from '@/types/voltage';
import { validateVoltageReading } from '@/utils/voltage-validation';
import { VoltageService } from './voltage';
import { logger, LogLevel } from './logger';
import { performanceMonitor } from './performance-monitor';

export class MQTTService {
  private client: MqttClient | null = null;
  private voltageService: VoltageService;
  private readonly brokerUrl: string;
  private readonly username?: string;
  private readonly password?: string;

  constructor(voltageService: VoltageService) {
    this.voltageService = voltageService;
    this.brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
    this.username = process.env.MQTT_USERNAME;
    this.password = process.env.MQTT_PASSWORD;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const options: mqtt.IClientOptions = {
        username: this.username,
        password: this.password,
        reconnectPeriod: 5000,
        connectTimeout: 30000,
      };

      this.client = mqtt.connect(this.brokerUrl, options);

      this.client.on('connect', () => {
        console.log('Connected to MQTT broker');
        this.subscribeToTopics();
        resolve();
      });

      this.client.on('error', (error) => {
        console.error('MQTT connection error:', error);
        reject(error);
      });

      this.client.on('message', this.handleMessage.bind(this));
    });
  }

  private subscribeToTopics(): void {
    if (!this.client) return;

    // Subscribe to voltage reading topics
    const topics = [
      'pawsoul/voltage/+/+', // pawsoul/voltage/{deviceId}/{petId}
      'pawsoul/device/+/status', // Device status updates
    ];

    topics.forEach(topic => {
      this.client!.subscribe(topic, (error) => {
        if (error) {
          console.error(`Failed to subscribe to ${topic}:`, error);
        } else {
          console.log(`Subscribed to ${topic}`);
        }
      });
    });
  }

  private async handleMessage(topic: string, message: Buffer): Promise<void> {
    const startTime = Date.now();
    try {
      const messageStr = message.toString();
      console.log(`Received MQTT message on ${topic}:`, messageStr);

      if (topic.startsWith('pawsoul/voltage/')) {
        await this.handleVoltageMessage(topic, messageStr);
        
        const latency = Date.now() - startTime;
        
        // Track hardware communication performance
        performanceMonitor.trackOperation('hardware_communication', latency, true, {
          deviceId: topic.split('/')[2] || 'unknown',
          messageType: 'voltage_reading'
        });
        
        // Log successful hardware communication
        logger.logHardwareCommunication(LogLevel.INFO, 'Voltage message received and processed', {
          deviceId: topic.split('/')[2] || 'unknown',
          topic,
          messageType: 'voltage_reading',
          success: true,
          latencyMs: latency
        });
      } else if (topic.includes('/status')) {
        await this.handleDeviceStatus(topic, messageStr);
        
        const latency = Date.now() - startTime;
        
        // Track hardware communication performance
        performanceMonitor.trackOperation('hardware_communication', latency, true, {
          deviceId: topic.split('/')[2] || 'unknown',
          messageType: 'device_status'
        });
        
        // Log device status communication
        logger.logHardwareCommunication(LogLevel.INFO, 'Device status received', {
          deviceId: topic.split('/')[2] || 'unknown',
          topic,
          messageType: 'device_status',
          success: true,
          latencyMs: latency
        });
      }
    } catch (error) {
      console.error('Error handling MQTT message:', error);
      
      const latency = Date.now() - startTime;
      
      // Track failed hardware communication
      performanceMonitor.trackOperation('hardware_communication', latency, false, {
        deviceId: 'unknown',
        messageType: 'voltage_reading',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      // Log hardware communication error
      logger.logHardwareCommunication(LogLevel.ERROR, 'Failed to handle MQTT message', {
        deviceId: 'unknown',
        topic,
        messageType: 'voltage_reading',
        success: false,
        latencyMs: latency,
        errorCode: 'MQTT_PROCESSING_ERROR',
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  private async handleVoltageMessage(topic: string, messageStr: string): Promise<void> {
    try {
      const mqttMessage: MQTTVoltageMessage = JSON.parse(messageStr);
      
      // Convert MQTT message to VoltageReading
      const voltageReading: VoltageReading = {
        deviceId: mqttMessage.deviceId,
        petId: mqttMessage.petId,
        voltageValue: mqttMessage.voltageValue,
        timestamp: new Date(mqttMessage.timestamp),
        deviceCalibrationVersion: mqttMessage.deviceCalibrationVersion,
      };

      // Validate voltage reading
      const validation = validateVoltageReading(voltageReading);
      if (!validation.isValid) {
        console.error('Invalid voltage reading:', validation.errors);
        await this.sendErrorResponse(mqttMessage, validation.errors);
        return;
      }

      // Process voltage reading
      await this.voltageService.processVoltageReading(voltageReading, mqttMessage);
      
    } catch (error) {
      console.error('Error processing voltage message:', error);
    }
  }

  private async handleDeviceStatus(topic: string, messageStr: string): Promise<void> {
    try {
      const statusMessage = JSON.parse(messageStr);
      console.log('Device status update:', statusMessage);
      
      // Handle device status updates (battery level, calibration status, etc.)
      // This can be extended based on specific device status requirements
      
    } catch (error) {
      console.error('Error processing device status:', error);
    }
  }

  async sendGlucoseResult(deviceId: string, petId: string, result: any): Promise<void> {
    if (!this.client) {
      throw new Error('MQTT client not connected');
    }

    const topic = `pawsoul/glucose/${deviceId}/${petId}`;
    const message = JSON.stringify(result);

    return new Promise((resolve, reject) => {
      this.client!.publish(topic, message, (error) => {
        if (error) {
          console.error('Failed to send glucose result:', error);
          reject(error);
        } else {
          console.log(`Sent glucose result to ${topic}`);
          resolve();
        }
      });
    });
  }

  async sendCalibrationCommand(
    deviceId: string,
    petId: string,
    payload: {
      calibrationId: string;
      calibrationType: string;
      userId: string;
      timestamp: string;
    }
  ): Promise<void> {
    if (!this.client) {
      throw new Error('MQTT client not connected');
    }

    const topic = `pawsoul/device/${deviceId}/commands`;
    const message = JSON.stringify({
      command: 'calibrate',
      deviceId,
      petId,
      ...payload
    });

    return new Promise((resolve, reject) => {
      this.client!.publish(topic, message, (error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }

  private async sendErrorResponse(originalMessage: MQTTVoltageMessage, errors: string[]): Promise<void> {
    if (!this.client) return;

    const errorResponse = {
      messageId: originalMessage.messageId,
      status: 'error',
      errors: errors,
      timestamp: new Date().toISOString(),
    };

    const topic = `pawsoul/error/${originalMessage.deviceId}/${originalMessage.petId}`;
    
    this.client.publish(topic, JSON.stringify(errorResponse), (error) => {
      if (error) {
        console.error('Failed to send error response:', error);
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      return new Promise((resolve) => {
        this.client!.end(false, {}, () => {
          console.log('Disconnected from MQTT broker');
          resolve();
        });
      });
    }
  }

  isConnected(): boolean {
    return this.client?.connected || false;
  }
}
