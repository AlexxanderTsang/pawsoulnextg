/**
 * Property-Based Tests for Data Security
 * **Feature: pawsoul-backend-api, Property 16: Data Security**
 * **Validates: Requirements 8.1**
 * 
 * Property: For any stored glucose or wellness data, the information should be encrypted using approved encryption standards
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { EncryptionService } from '@/services/encryption';

describe('Property 16: Data Security', () => {
  let encryptionService: EncryptionService;

  beforeEach(() => {
    encryptionService = new EncryptionService();
  });

  /**
   * Property: Encryption round-trip preserves data
   * For any string data, encrypting then decrypting should return the original value
   */
  it('should preserve data through encryption round-trip', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 1000 }),
        (originalData) => {
          // Encrypt the data
          const encrypted = encryptionService.encrypt(originalData);
          
          // Verify encrypted data is different from original
          expect(encrypted).not.toBe(originalData);
          
          // Decrypt the data
          const decrypted = encryptionService.decrypt(encrypted);
          
          // Verify decrypted data matches original
          expect(decrypted).toBe(originalData);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Numeric encryption round-trip preserves values
   * For any numeric value (voltage/glucose readings), encrypting then decrypting should return the original value
   */
  it('should preserve numeric values through encryption round-trip', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1000, noNaN: true }),
        (originalValue) => {
          // Encrypt the numeric value
          const encrypted = encryptionService.encryptNumber(originalValue);
          
          // Verify encrypted value is a string
          expect(typeof encrypted).toBe('string');
          
          // Decrypt the value
          const decrypted = encryptionService.decryptNumber(encrypted);
          
          // Verify decrypted value matches original (with floating point tolerance)
          expect(Math.abs(decrypted - originalValue)).toBeLessThan(0.0001);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Encrypted data is not readable
   * For any data, the encrypted form should not contain the original plaintext
   */
  it('should not expose plaintext in encrypted data', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 5, maxLength: 100 }),
        (originalData) => {
          // Encrypt the data
          const encrypted = encryptionService.encrypt(originalData);
          
          // Verify encrypted data doesn't contain original plaintext
          // (This is a basic check - encrypted data should be base64/hex encoded)
          expect(encrypted).not.toContain(originalData);
          
          // Verify encrypted data is longer than original (due to IV, auth tag, etc.)
          expect(encrypted.length).toBeGreaterThan(originalData.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Same data encrypted twice produces different ciphertexts
   * For any data, encrypting it twice should produce different encrypted values (due to random IV)
   */
  it('should produce different ciphertexts for same plaintext', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        (originalData) => {
          // Encrypt the same data twice
          const encrypted1 = encryptionService.encrypt(originalData);
          const encrypted2 = encryptionService.encrypt(originalData);
          
          // Verify encrypted values are different (due to random IV)
          expect(encrypted1).not.toBe(encrypted2);
          
          // But both should decrypt to the same original value
          const decrypted1 = encryptionService.decrypt(encrypted1);
          const decrypted2 = encryptionService.decrypt(encrypted2);
          
          expect(decrypted1).toBe(originalData);
          expect(decrypted2).toBe(originalData);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Encrypted data structure is valid JSON
   * For any data, the encrypted form should be valid JSON containing required fields
   */
  it('should produce valid JSON structure with required fields', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        (originalData) => {
          // Encrypt the data
          const encrypted = encryptionService.encrypt(originalData);
          
          // Parse encrypted data as JSON
          const parsed = JSON.parse(encrypted);
          
          // Verify required fields exist
          expect(parsed).toHaveProperty('iv');
          expect(parsed).toHaveProperty('authTag');
          expect(parsed).toHaveProperty('encrypted');
          
          // Verify fields are non-empty strings
          expect(typeof parsed.iv).toBe('string');
          expect(typeof parsed.authTag).toBe('string');
          expect(typeof parsed.encrypted).toBe('string');
          expect(parsed.iv.length).toBeGreaterThan(0);
          expect(parsed.authTag.length).toBeGreaterThan(0);
          expect(parsed.encrypted.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Hash function is deterministic
   * For any data, hashing it multiple times should produce the same hash
   */
  it('should produce consistent hashes for same input', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        (originalData) => {
          // Hash the data multiple times
          const hash1 = encryptionService.hash(originalData);
          const hash2 = encryptionService.hash(originalData);
          const hash3 = encryptionService.hash(originalData);
          
          // Verify all hashes are identical
          expect(hash1).toBe(hash2);
          expect(hash2).toBe(hash3);
          
          // Verify hash is a hex string of expected length (SHA-256 = 64 hex chars)
          expect(hash1).toMatch(/^[a-f0-9]{64}$/);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Different data produces different hashes
   * For any two different inputs, the hashes should be different
   */
  it('should produce different hashes for different inputs', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        fc.string({ minLength: 1, maxLength: 100 }),
        (data1, data2) => {
          // Skip if data is the same
          fc.pre(data1 !== data2);
          
          // Hash both data values
          const hash1 = encryptionService.hash(data1);
          const hash2 = encryptionService.hash(data2);
          
          // Verify hashes are different
          expect(hash1).not.toBe(hash2);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Token generation produces unique tokens
   * For any token length, generated tokens should be unique
   */
  it('should generate unique random tokens', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 16, max: 64 }),
        (tokenLength) => {
          // Generate multiple tokens
          const tokens = new Set<string>();
          for (let i = 0; i < 10; i++) {
            const token = encryptionService.generateToken(tokenLength);
            
            // Verify token is a hex string of expected length
            expect(token).toMatch(/^[a-f0-9]+$/);
            expect(token.length).toBe(tokenLength * 2); // Hex encoding doubles length
            
            tokens.add(token);
          }
          
          // Verify all tokens are unique
          expect(tokens.size).toBe(10);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Encryption handles edge cases
   * For any edge case data (empty, very long, special characters), encryption should work
   */
  it('should handle edge case data correctly', () => {
    const edgeCases = [
      'a', // Single character
      '0', // Single digit
      ' ', // Single space
      '!@#$%^&*()_+-=[]{}|;:,.<>?', // Special characters
      '🎉🎊🎈', // Emojis
      '\n\r\t', // Whitespace characters
      'A'.repeat(1000), // Long string
    ];

    edgeCases.forEach(testCase => {
      const encrypted = encryptionService.encrypt(testCase);
      const decrypted = encryptionService.decrypt(encrypted);
      expect(decrypted).toBe(testCase);
    });
  });

  /**
   * Property: Numeric encryption handles edge cases
   * For any edge case numeric value, encryption should work
   */
  it('should handle edge case numeric values correctly', () => {
    const edgeCases = [
      0,
      0.1,
      1,
      -1,
      100.5,
      999.999,
      0.0001,
      123.456789,
    ];

    edgeCases.forEach(testCase => {
      const encrypted = encryptionService.encryptNumber(testCase);
      const decrypted = encryptionService.decryptNumber(encrypted);
      expect(Math.abs(decrypted - testCase)).toBeLessThan(0.0001);
    });
  });

  /**
   * Property: Tampered encrypted data fails to decrypt
   * For any encrypted data, tampering with it should cause decryption to fail
   */
  it('should detect tampering with encrypted data', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 10, maxLength: 100 }),
        (originalData) => {
          // Encrypt the data
          const encrypted = encryptionService.encrypt(originalData);
          const parsed = JSON.parse(encrypted);
          
          // Tamper with the encrypted data
          parsed.encrypted = parsed.encrypted.substring(0, parsed.encrypted.length - 2) + 'XX';
          const tampered = JSON.stringify(parsed);
          
          // Attempt to decrypt tampered data should throw
          expect(() => {
            encryptionService.decrypt(tampered);
          }).toThrow();
        }
      ),
      { numRuns: 100 }
    );
  });
});
