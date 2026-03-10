/**
 * Admin Authentication Service
 * Handles admin user authentication, authorization, and role-based access control
 */

import bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import {
  AdminUser,
  AdminAuthToken,
  AdminLoginRequest,
  AdminAuthResponse,
  CreateAdminRequest,
  UpdateAdminPermissionsRequest,
  AdminRole
} from '@/types/auth';
import { DatabaseService } from './database';

// Default permissions for each role
const ROLE_PERMISSIONS: Record<AdminRole, string[]> = {
  super_admin: [
    'admin:create',
    'admin:read',
    'admin:update',
    'admin:delete',
    'admin:suspend',
    'user:read',
    'user:update',
    'user:delete',
    'user:suspend',
    'pet:read',
    'pet:update',
    'pet:delete',
    'glucose:read',
    'glucose:delete',
    'analytics:read',
    'analytics:export',
    'system:monitor',
    'audit:read'
  ],
  admin: [
    'user:read',
    'user:update',
    'user:suspend',
    'pet:read',
    'pet:update',
    'pet:delete',
    'glucose:read',
    'analytics:read',
    'system:monitor',
    'audit:read'
  ],
  veterinarian: [
    'pet:read',
    'glucose:read',
    'analytics:read'
  ],
  support: [
    'user:read',
    'pet:read',
    'glucose:read',
    'system:monitor'
  ]
};

export class AdminAuthService {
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

  /**
   * Create a new admin user
   */
  async createAdmin(request: CreateAdminRequest, createdBy: string): Promise<Omit<AdminUser, 'passwordHash'>> {
    // Validate password strength
    this.validatePasswordStrength(request.password);

    // Check if admin already exists
    const existingAdmin = await this.db.get('SELECT id FROM admin_users WHERE email = ?', [request.email]);
    if (existingAdmin) {
      throw new Error('Admin user already exists with this email');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(request.password, 12);

    // Get default permissions for role or use provided permissions
    const permissions = request.permissions || ROLE_PERMISSIONS[request.role];

    // Create admin user
    const adminId = uuidv4();
    const now = new Date().toISOString();

    await this.db.run(`
      INSERT INTO admin_users (id, email, password_hash, role, permissions, is_active, last_login_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [adminId, request.email, passwordHash, request.role, JSON.stringify(permissions), 1, now, now]);

    // Log audit trail
    await this.logAuditAction(createdBy, 'create', 'admin_user', adminId, {
      email: request.email,
      role: request.role
    });

    // Get created admin
    const admin = await this.getAdminById(adminId);
    if (!admin) {
      throw new Error('Failed to create admin user');
    }

    return this.sanitizeAdmin(admin);
  }

  /**
   * Admin login
   */
  async login(request: AdminLoginRequest, ipAddress?: string): Promise<AdminAuthResponse> {
    // Check for rate limiting
    this.checkRateLimit(request.email);

    // Find admin by email
    const admin = await this.db.get('SELECT * FROM admin_users WHERE email = ?', [request.email]);
    if (!admin) {
      this.recordFailedAttempt(request.email);
      throw new Error('Invalid email or password');
    }

    // Check if admin is active
    if (!admin.is_active) {
      throw new Error('Admin account is suspended');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(request.password, admin.password_hash);
    if (!isValidPassword) {
      this.recordFailedAttempt(request.email);
      throw new Error('Invalid email or password');
    }

    // Clear failed attempts on successful login
    this.clearFailedAttempts(request.email);

    // Update last login
    await this.db.run('UPDATE admin_users SET last_login_at = ? WHERE id = ?', [
      new Date().toISOString(),
      admin.id
    ]);

    // Log audit trail
    await this.logAuditAction(admin.id, 'login', 'admin_user', admin.id, { ipAddress });

    // Generate token
    const token = this.generateToken(admin);

    return {
      token,
      admin: this.sanitizeAdmin(admin),
      expiresIn: this.jwtExpiresIn
    };
  }

  /**
   * Verify admin token
   */
  verifyToken(token: string): AdminAuthToken {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as AdminAuthToken;
      return decoded;
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  /**
   * Get admin by ID
   */
  async getAdminById(adminId: string): Promise<AdminUser | null> {
    const row = await this.db.get('SELECT * FROM admin_users WHERE id = ?', [adminId]);
    if (!row) return null;

    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role as AdminRole,
      permissions: JSON.parse(row.permissions),
      lastLoginAt: new Date(row.last_login_at),
      createdAt: new Date(row.created_at),
      isActive: row.is_active === 1
    };
  }

  /**
   * Get all admin users
   */
  async getAllAdmins(): Promise<Omit<AdminUser, 'passwordHash'>[]> {
    const rows = await this.db.all('SELECT * FROM admin_users ORDER BY created_at DESC');
    return rows.map(row => this.sanitizeAdmin({
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role as AdminRole,
      permissions: JSON.parse(row.permissions),
      lastLoginAt: new Date(row.last_login_at),
      createdAt: new Date(row.created_at),
      isActive: row.is_active === 1
    }));
  }

  /**
   * Update admin permissions
   */
  async updatePermissions(
    adminId: string,
    request: UpdateAdminPermissionsRequest,
    updatedBy: string
  ): Promise<Omit<AdminUser, 'passwordHash'>> {
    const admin = await this.getAdminById(adminId);
    if (!admin) {
      throw new Error('Admin user not found');
    }

    await this.db.run(
      'UPDATE admin_users SET permissions = ?, updated_at = ? WHERE id = ?',
      [JSON.stringify(request.permissions), new Date().toISOString(), adminId]
    );

    // Log audit trail
    await this.logAuditAction(updatedBy, 'update_permissions', 'admin_user', adminId, {
      oldPermissions: admin.permissions,
      newPermissions: request.permissions
    });

    const updatedAdmin = await this.getAdminById(adminId);
    if (!updatedAdmin) {
      throw new Error('Failed to update admin permissions');
    }

    return this.sanitizeAdmin(updatedAdmin);
  }

  /**
   * Suspend admin account
   */
  async suspendAdmin(adminId: string, suspendedBy: string, reason: string): Promise<void> {
    const admin = await this.getAdminById(adminId);
    if (!admin) {
      throw new Error('Admin user not found');
    }

    // Prevent suspending super_admin
    if (admin.role === 'super_admin') {
      throw new Error('Cannot suspend super admin account');
    }

    await this.db.run(
      'UPDATE admin_users SET is_active = 0, updated_at = ? WHERE id = ?',
      [new Date().toISOString(), adminId]
    );

    // Log audit trail
    await this.logAuditAction(suspendedBy, 'suspend', 'admin_user', adminId, { reason });
  }

  /**
   * Reactivate admin account
   */
  async reactivateAdmin(adminId: string, reactivatedBy: string): Promise<void> {
    const admin = await this.getAdminById(adminId);
    if (!admin) {
      throw new Error('Admin user not found');
    }

    await this.db.run(
      'UPDATE admin_users SET is_active = 1, updated_at = ? WHERE id = ?',
      [new Date().toISOString(), adminId]
    );

    // Log audit trail
    await this.logAuditAction(reactivatedBy, 'reactivate', 'admin_user', adminId, {});
  }

  /**
   * Check if admin has permission
   */
  hasPermission(admin: AdminUser | AdminAuthToken, permission: string): boolean {
    return admin.permissions.includes(permission);
  }

  /**
   * Check if admin has any of the specified permissions
   */
  hasAnyPermission(admin: AdminUser | AdminAuthToken, permissions: string[]): boolean {
    return permissions.some(permission => admin.permissions.includes(permission));
  }

  /**
   * Check if admin has all of the specified permissions
   */
  hasAllPermissions(admin: AdminUser | AdminAuthToken, permissions: string[]): boolean {
    return permissions.every(permission => admin.permissions.includes(permission));
  }

  /**
   * Log audit action
   */
  async logAuditAction(
    adminId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    details: any,
    ipAddress?: string
  ): Promise<void> {
    const auditId = uuidv4();
    const now = new Date().toISOString();

    await this.db.run(`
      INSERT INTO admin_audit_log (id, admin_id, action, resource_type, resource_id, details, ip_address, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [auditId, adminId, action, resourceType, resourceId, JSON.stringify(details), ipAddress || null, now]);
  }

  /**
   * Get audit log for admin
   */
  async getAuditLog(adminId?: string, limit: number = 100): Promise<any[]> {
    let sql = 'SELECT * FROM admin_audit_log';
    const params: any[] = [];

    if (adminId) {
      sql += ' WHERE admin_id = ?';
      params.push(adminId);
    }

    sql += ' ORDER BY timestamp DESC LIMIT ?';
    params.push(limit);

    return await this.db.all(sql, params);
  }

  /**
   * Extract token from header
   */
  extractTokenFromHeader(authHeader?: string): string | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7);
  }

  private generateToken(admin: any): string {
    const payload: Omit<AdminAuthToken, 'exp'> = {
      userId: admin.id,
      email: admin.email,
      role: admin.role,
      permissions: JSON.parse(admin.permissions),
      iat: Math.floor(Date.now() / 1000)
    };

    const options: jwt.SignOptions = {
      expiresIn: this.jwtExpiresIn as any
    };

    return jwt.sign(payload, this.jwtSecret, options);
  }

  private sanitizeAdmin(admin: AdminUser): Omit<AdminUser, 'passwordHash'> {
    const { passwordHash, ...sanitized } = admin;
    return sanitized;
  }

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

    const weakPasswords = ['Password123!', 'Welcome123!', 'Admin123!'];
    if (weakPasswords.includes(password)) {
      throw new Error('Password is too common. Please choose a stronger password');
    }
  }

  private checkRateLimit(email: string): void {
    const attempts = this.loginAttempts.get(email);

    if (!attempts) {
      return;
    }

    const timeSinceLastAttempt = Date.now() - attempts.lastAttempt.getTime();

    if (timeSinceLastAttempt > this.lockoutDuration) {
      this.loginAttempts.delete(email);
      return;
    }

    if (attempts.count >= this.maxLoginAttempts) {
      const remainingTime = Math.ceil((this.lockoutDuration - timeSinceLastAttempt) / 1000 / 60);
      throw new Error(`Account temporarily locked. Please try again in ${remainingTime} minutes`);
    }
  }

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

  private clearFailedAttempts(email: string): void {
    this.loginAttempts.delete(email);
  }
}
