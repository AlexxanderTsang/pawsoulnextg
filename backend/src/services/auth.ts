/**
 * Authentication Service
 * Handles user authentication and authorization
 */

import bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { User, AuthToken, LoginRequest, RegisterRequest, AuthResponse } from '@/types/auth';
import { DatabaseService } from './database';

export class AuthService {
  private db: DatabaseService;
  private jwtSecret: string;
  private jwtExpiresIn: string;
  private readonly minPasswordLength = 12;
  private readonly maxLoginAttempts = 5;
  private readonly lockoutDuration = 15 * 60 * 1000; // 15 minutes
  private loginAttempts: Map<string, { count: number; lastAttempt: Date }> = new Map();

  constructor(db: DatabaseService) {
    this.db = db;
    this.jwtSecret = process.env.JWT_SECRET || 'default-secret-change-in-production';
    this.jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';

    const runtimeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
    const requiresStrictSecrets = runtimeEnv === 'production' || runtimeEnv === 'uat';

    if (this.jwtSecret === 'default-secret-change-in-production') {
      if (requiresStrictSecrets) {
        throw new Error('JWT_SECRET must be set in production/uat environments');
      }
      console.warn('WARNING: Using default JWT secret. Change JWT_SECRET in production!');
    }

    if (requiresStrictSecrets && this.jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production/uat environments');
    }
  }

  async register(request: RegisterRequest): Promise<AuthResponse> {
    // Validate passwords match
    if (request.password !== request.confirmPassword) {
      throw new Error('Passwords do not match');
    }

    // Validate password strength
    this.validatePasswordStrength(request.password);

    // Check if user already exists
    const existingUser = await this.db.get('SELECT id FROM users WHERE email = ?', [request.email]);
    if (existingUser) {
      throw new Error('User already exists with this email');
    }

    // Hash password with high cost factor for security
    const passwordHash = await bcrypt.hash(request.password, 12);

    // Create user
    const userId = uuidv4();
    const now = new Date().toISOString();

    await this.db.run(`
      INSERT INTO users (id, email, password_hash, created_at, last_login_at)
      VALUES (?, ?, ?, ?, ?)
    `, [userId, request.email, passwordHash, now, now]);

    // Get created user
    const user = await this.getUserById(userId);
    if (!user) {
      throw new Error('Failed to create user');
    }

    // Generate token
    const token = this.generateToken(user);

    return {
      token,
      user: this.sanitizeUser(user),
      expiresIn: this.jwtExpiresIn
    };
  }

  async login(request: LoginRequest): Promise<AuthResponse> {
    // Check for rate limiting
    this.checkRateLimit(request.email);

    // Find user by email
    const user = await this.db.get('SELECT * FROM users WHERE email = ?', [request.email]);
    if (!user) {
      this.recordFailedAttempt(request.email);
      throw new Error('Invalid email or password');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(request.password, user.password_hash);
    if (!isValidPassword) {
      this.recordFailedAttempt(request.email);
      throw new Error('Invalid email or password');
    }

    // Clear failed attempts on successful login
    this.clearFailedAttempts(request.email);

    // Update last login
    await this.db.run('UPDATE users SET last_login_at = ? WHERE id = ?', [
      new Date().toISOString(),
      user.id
    ]);

    // Generate token
    const token = this.generateToken(user);

    return {
      token,
      user: this.sanitizeUser(user),
      expiresIn: this.jwtExpiresIn
    };
  }

  verifyToken(token: string): AuthToken {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as AuthToken;
      return decoded;
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  async getUserById(userId: string): Promise<User | null> {
    const row = await this.db.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!row) return null;

    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      createdAt: new Date(row.created_at),
      lastLoginAt: new Date(row.last_login_at)
    };
  }

  private generateToken(user: any): string {
    const payload = {
      userId: user.id,
      email: user.email
    };

    const options: jwt.SignOptions = {
      expiresIn: this.jwtExpiresIn as any
    };

    return jwt.sign(payload, this.jwtSecret, options);
  }

  private sanitizeUser(user: any): Omit<User, 'passwordHash'> {
    return {
      id: user.id,
      email: user.email,
      createdAt: new Date(user.created_at),
      lastLoginAt: new Date(user.last_login_at)
    };
  }

  // Middleware helper
  extractTokenFromHeader(authHeader?: string): string | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7);
  }

  /**
   * Validate password strength
   * Requirements:
   * - Minimum 12 characters
   * - At least one uppercase letter
   * - At least one lowercase letter
   * - At least one number
   * - At least one special character
   */
  private validatePasswordStrength(password: string): void {
    if (password.length < this.minPasswordLength) {
      throw new Error(`Password must be at least ${this.minPasswordLength} characters long`);
    }

    if (!/[A-Z]/.test(password)) {
      throw new Error('Password must contain at least one uppercase letter');
    }

    if (!/[a-z]/.test(password)) {
      throw new Error('Password must contain at least one lowercase letter');
    }

    if (!/[0-9]/.test(password)) {
      throw new Error('Password must contain at least one number');
    }

    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      throw new Error('Password must contain at least one special character');
    }

    // Check for common weak passwords
    const weakPasswords = ['Password123!', 'Welcome123!', 'Admin123!'];
    if (weakPasswords.includes(password)) {
      throw new Error('Password is too common. Please choose a stronger password');
    }
  }

  /**
   * Check rate limiting for login attempts
   */
  private checkRateLimit(email: string): void {
    const attempts = this.loginAttempts.get(email);
    
    if (!attempts) {
      return;
    }

    const timeSinceLastAttempt = Date.now() - attempts.lastAttempt.getTime();
    
    // Reset if lockout duration has passed
    if (timeSinceLastAttempt > this.lockoutDuration) {
      this.loginAttempts.delete(email);
      return;
    }

    // Check if account is locked
    if (attempts.count >= this.maxLoginAttempts) {
      const remainingTime = Math.ceil((this.lockoutDuration - timeSinceLastAttempt) / 1000 / 60);
      throw new Error(`Account temporarily locked. Please try again in ${remainingTime} minutes`);
    }
  }

  /**
   * Record failed login attempt
   */
  private recordFailedAttempt(email: string): void {
    const attempts = this.loginAttempts.get(email);
    
    if (!attempts) {
      this.loginAttempts.set(email, {
        count: 1,
        lastAttempt: new Date()
      });
    } else {
      attempts.count++;
      attempts.lastAttempt = new Date();
    }
  }

  /**
   * Clear failed login attempts
   */
  private clearFailedAttempts(email: string): void {
    this.loginAttempts.delete(email);
  }
}
