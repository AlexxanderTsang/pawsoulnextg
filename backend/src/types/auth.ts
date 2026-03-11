/**
 * Authentication and Authorization Types
 */

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  lastLoginAt: Date;
}

export interface Pet {
  id: string;
  userId: string;
  name: string;
  breed: string;
  birthDate: Date;
  type: 'dog' | 'cat';
  sex: 'male' | 'female';
  profileImage?: string;
  createdAt: Date;
}

export interface AuthToken {
  userId: string;
  email: string;
  iat: number;
  exp: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  confirmPassword: string;
}

export interface AuthResponse {
  token: string;
  user: Omit<User, 'passwordHash'>;
  expiresIn: string;
}

// Admin User Types
export type AdminRole = 'super_admin' | 'admin' | 'veterinarian' | 'support';

export interface AdminUser {
  id: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  permissions: string[];
  lastLoginAt: Date;
  createdAt: Date;
  isActive: boolean;
}

export interface AdminAuthToken extends AuthToken {
  role: AdminRole;
  permissions: string[];
}

export interface AdminLoginRequest {
  email: string;
  password: string;
}

export interface AdminAuthResponse {
  token: string;
  admin: Omit<AdminUser, 'passwordHash'>;
  expiresIn: string;
}

export interface CreateAdminRequest {
  email: string;
  password: string;
  role: AdminRole;
  permissions?: string[];
}

export interface UpdateAdminPermissionsRequest {
  permissions: string[];
}

export interface SuspendAdminRequest {
  reason: string;
}