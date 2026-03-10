/**
 * Secure MQTT Service
 * Enhanced MQTT service with TLS/SSL encryption and authentication
 */

import mqtt, { MqttClient, IClientOptions } from 'mqtt';
import { readFileSync } from 'fs';
import { MQTTVoltageMessage, VoltageReading } from '@/types/voltage';
import { validateVoltageReading } from '@/utils/voltage-validation';
import { VoltageService } from './voltage';
import { logger, LogLevel } from './logger';
import { performanceMonitor } from './performance-monitor';

export class SecureMQTTService {
  private client: MqttClient | null = null;
  private voltageService: VoltageService;
  private readonly brokerUrl: string;
  private readonly username?: string;
  private readonly password?: string;
  private readonly useTLS: boolean;
  private readonly caPath?: string;
  private readonly certPath?: string;
  private readonly keyPath?: string;

  constructor(voltageService: VoltageService) {
    this.voltageService = voltageService;
    this.brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';
    this.username = process.env.MQTT_USERNAME;
    this.password = process.env.MQTT_PASSWORD;
    this.useTLS = process.env.MQTT_USE_TLS === 'true';
    this.caPath = process.env.MQTT_CA_PATH;
    this.certPath = process.env.MQTT_CERT_PATH;
    this.keyPath = process.env.MQTT_KEY_PATH;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const options: IClientOptions = {
        username: this.username,
        password: this.password,
        reconnectPeriod: 5000,
        connectTimeout: 30000,
        clean: true,
        clientId: `pawsoul-backend-${Math.random().toString(16).substr(2, 8)}`,
      };

      // Add TLS/SSL configuration if enabled
      if (this.useTLS) {
        options.protocol = 'mqtts';
        
        // Load certificates if provided
        if (this.caPath) {
          try {
            options.ca = readFileSync(this.caPath);
          } catch (error) {
            console.error('Failed to load CA certificate:', error);
            reject(new Error('Failed to load CA certificate'));
            return;
          }
        }

        if (this.certPath && this.keyPath) {
          try {
            options.cert = readFileSync(this.certPath);
            options.key = readFileSync(this.keyPath);
          } catch (error) {
            console.error('Failed to load client certificates:', error);
            reject(new Error('Failed to load client certificates'));
            return;
          }
        }

        // Reject unauthorized certificates in production
        options.rejectUnauthorized = process.env.NODE_ENV === 'production';
      }

      this.client = mqtt.connect(this.brokerUrl, options);

      this.client.on('connect', () => {
        console.log('Connected to secure MQTT broker');
        logger.logHardwareCommunication(LogLevel.INFO, 'Secure MQTT connection established', {
          deviceId: 'broker',
          topic: 'connection',
          messageType: 'device_status',
          success: true
        });
        this.subscribeToTopics();
        resolve();
      });

      this.client.on('error', (error) => {
        console.error('MQTT connection error:', error);
        logger.logHardwareCommunication(LogLevel.ERROR, 'MQTT connection failed', {
          deviceId: 'broker',
          topic: 'connection',
          messageType: 'device_status',
          success: false,
          errorCode: 'MQTT_CONNECTION_ERROR',
          errorMessage: error.message
        });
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
      this.client!.subscribe(topic, { qos: 1 }, (error) => {
        if (error) {
          console.error(`Failed to subscribe to ${topic}:`, error);
          logger.logHardwareCommunication(LogLevel.ERROR, 'Failed to subscribe to topic', {
            deviceId: 'broker',
            topic,
            messageType: 'device_status',
            success: false,
            errorCode: 'MQTT_SUBSCRIBE_ERROR',
            errorMessage: error.message
          });
        } else {
          console.log(`Subscribed to ${topic}`);
          logger.logHardwareCommunication(LogLevel.INFO, 'Subscribed to topic', {
            deviceId: 'broker',
            topic,
            messageType: 'device_status',
            success: true
          });
        }
      });
    });
  }

  private async handleMessage(topic: string, message: Buffer): Promise<void> {
    const startTime = Date.now();
    try {
      const messageStr = message.toString();
      console.log(`Received secure MQTT message on ${topic}`);

      if (topic.startsWith('pawsoul/voltage/')) {
        await this.handleVoltageMessage(topic, messageStr);
        
        const latency = Date.now() - startTime;
        
        performanceMonitor.trackOperation('hardware_communication', latency, true, {
          deviceId: topic.split('/')[2] || 'unknown',
          messageType: 'voltage_reading'
        });
        
        logger.logHardwareCommunication(LogLevel.INFO, 'Secure voltage message received and processed', {
          deviceId: topic.split('/')[2] || 'unknown',
          topic,
          messageType: 'voltage_reading',
          success: true,
          latencyMs: latency
        });
      } else if (topic.includes('/status')) {
        await this.handleDeviceStatus(topic, messageStr);
        
        const latency = Date.now() - startTime;
        
        performanceMonitor.trackOperation('hardware_communication', latency, true, {
          deviceId: topic.split('/')[2] || 'unknown',
          messageType: 'device_status'
        });
        
        logger.logHardwareCommunication(LogLevel.INFO, 'Secure device status received', {
          deviceId: topic.split('/')[2] || 'unknown',
          topic,
          messageType: 'device_status',
          success: true,
          latencyMs: latency
        });
      }
    } catch (error) {
      console.error('Error handling secure MQTT message:', error);
      
      const latency = Date.now() - startTime;
      
      performanceMonitor.trackOperation('hardware_communication', latency, false, {
        deviceId: 'unknown',
        messageType: 'voltage_reading',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      logger.logHardwareCommunication(LogLevel.ERROR, 'Failed to handle secure MQTT message', {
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
      
      const voltageReading: VoltageReading = {
        deviceId: mqttMessage.deviceId,
        petId: mqttMessage.petId,
        voltageValue: mqttMessage.voltageValue,
        timestamp: new Date(mqttMessage.timestamp),
        deviceCalibrationVersion: mqttMessage.deviceCalibrationVersion,
      };

      const validation = validateVoltageReading(voltageReading);
      if (!validation.isValid) {
        console.error('Invalid voltage reading:', validation.errors);
        await this.sendErrorResponse(mqttMessage, validation.errors);
        return;
      }

      await this.voltageService.processVoltageReading(voltageReading, mqttMessage);
      
    } catch (error) {
      console.error('Error processing voltage message:', error);
    }
  }

  private async handleDeviceStatus(topic: string, messageStr: string): Promise<void> {
    try {
      const statusMessage = JSON.parse(messageStr);
      console.log('Device status update:', statusMessage);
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
      this.client!.publish(topic, message, { qos: 1 }, (error) => {
        if (error) {
          console.error('Failed to send glucose result:', error);
          reject(error);
        } else {
          console.log(`Sent glucose result to ${topic} via secure connection`);
          resolve();
        }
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
    
    this.client.publish(topic, JSON.stringify(errorResponse), { qos: 1 }, (error) => {
      if (error) {
        console.error('Failed to send error response:', error);
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      return new Promise((resolve) => {
        this.client!.end(false, {}, () => {
          console.log('Disconnected from secure MQTT broker');
          logger.logHardwareCommunication(LogLevel.INFO, 'Secure MQTT disconnected', {
            deviceId: 'broker',
            topic: 'connection',
            messageType: 'device_status',
            success: true
          });
          resolve();
        });
      });
    }
  }

  isConnected(): boolean {
    return this.client?.connected || false;
  }
}
