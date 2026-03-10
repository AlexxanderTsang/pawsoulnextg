/**
 * Encryption Service
 * Handles data encryption at rest for sensitive health data
 */

import crypto from 'crypto';

export class EncryptionService {
  private algorithm: crypto.CipherGCMTypes = 'aes-256-gcm';
  private encryptionKey: Buffer;
  private readonly keyLength = 32; // 256 bits

  constructor() {
    // Get encryption key from environment or generate one
    const keyString = process.env.ENCRYPTION_KEY;
    const runtimeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
    const requiresStrictSecrets = runtimeEnv === 'production' || runtimeEnv === 'uat';
    
    if (!keyString) {
      if (requiresStrictSecrets) {
        throw new Error('ENCRYPTION_KEY must be set in production/uat environments');
      }
      console.warn('WARNING: ENCRYPTION_KEY not set in environment. Using default key. DO NOT USE IN PRODUCTION!');
      // Generate a default key for development (NOT FOR PRODUCTION)
      this.encryptionKey = crypto.scryptSync('default-encryption-key-change-in-production', 'salt', this.keyLength);
    } else {
      if (requiresStrictSecrets && keyString.length < 32) {
        throw new Error('ENCRYPTION_KEY must be at least 32 characters in production/uat environments');
      }
      // Derive key from environment variable
      this.encryptionKey = crypto.scryptSync(keyString, 'salt', this.keyLength);
    }
  }

  /**
   * Encrypt sensitive data
   * @param plaintext - Data to encrypt
   * @returns Encrypted data with IV and auth tag
   */
  encrypt(plaintext: string): string {
    try {
      // Generate random initialization vector
      const iv = crypto.randomBytes(16);
      
      // Create cipher
      const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv);
      
      // Encrypt data
      let encrypted = cipher.update(plaintext, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      // Get authentication tag
      const authTag = cipher.getAuthTag();
      
      // Combine IV, auth tag, and encrypted data
      const result = {
        iv: iv.toString('hex'),
        authTag: authTag.toString('hex'),
        encrypted: encrypted
      };
      
      return JSON.stringify(result);
    } catch (error) {
      console.error('Encryption error:', error);
      throw new Error('Failed to encrypt data');
    }
  }

  /**
   * Decrypt encrypted data
   * @param encryptedData - Encrypted data with IV and auth tag
   * @returns Decrypted plaintext
   */
  decrypt(encryptedData: string): string {
    try {
      // Parse encrypted data
      const data = JSON.parse(encryptedData);
      const iv = Buffer.from(data.iv, 'hex');
      const authTag = Buffer.from(data.authTag, 'hex');
      const encrypted = data.encrypted;
      
      // Create decipher
      const decipher = crypto.createDecipheriv(this.algorithm, this.encryptionKey, iv);
      decipher.setAuthTag(authTag);
      
      // Decrypt data
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch (error) {
      console.error('Decryption error:', error);
      throw new Error('Failed to decrypt data');
    }
  }

  /**
   * Encrypt numeric value (for voltage and glucose readings)
   * @param value - Numeric value to encrypt
   * @returns Encrypted value as string
   */
  encryptNumber(value: number): string {
    return this.encrypt(value.toString());
  }

  /**
   * Decrypt numeric value
   * @param encryptedValue - Encrypted numeric value
   * @returns Decrypted number
   */
  decryptNumber(encryptedValue: string): number {
    const decrypted = this.decrypt(encryptedValue);
    return parseFloat(decrypted);
  }

  /**
   * Hash sensitive data (one-way, for comparison purposes)
   * @param data - Data to hash
   * @returns Hashed data
   */
  hash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Generate secure random token
   * @param length - Token length in bytes
   * @returns Random token as hex string
   */
  generateToken(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }
}
