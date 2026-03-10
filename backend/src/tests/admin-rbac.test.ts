/**
 * Property-Based Test for Admin Role-Based Access Control
 * **Feature: pawsoul-backend-api, Property 18: Admin Role-Based Access Control**
 * **Validates: Requirements 8.1**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { AdminAuthService } from '@/services/admin-auth';
import { DatabaseService } from '@/services/database';
import { AdminRole, CreateAdminRequest } from '@/types/auth';

describe('Property 18: Admin Role-Based Access Control', () => {
  let db: DatabaseService;
  let adminAuthService: AdminAuthService;
  let superAdminId: string;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    adminAuthService = new AdminAuthService(db);

    // Create a super admin for testing
    const superAdmin = await adminAuthService.createAdmin(
      {
        email: 'superadmin@test.com',
        password: 'SuperAdmin123!@#',
        role: 'super_admin'
      },
      'system'
    );
    superAdminId = superAdmin.id;
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property 18: Admin Role-Based Access Control
   * For any admin user with specific role permissions, the system should only allow access to authorized administrative functions
   */
  it('should enforce role-based permissions for all admin operations', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate admin users with different roles
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('super_admin', 'admin', 'veterinarian', 'support'),
          testPermission: fc.constantFrom(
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
          )
        }),
        async (data) => {
          // Create unique email for each test run
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Create admin user with specified role
          const createRequest: CreateAdminRequest = {
            email,
            password: 'TestPassword123!@#',
            role: data.role
          };

          const admin = await adminAuthService.createAdmin(createRequest, superAdminId);

          // Get the full admin user to check permissions
          const fullAdmin = await adminAuthService.getAdminById(admin.id);
          expect(fullAdmin).toBeDefined();

          // Property: Admin should have permissions based on their role
          expect(fullAdmin!.role).toBe(data.role);
          expect(fullAdmin!.permissions).toBeDefined();
          expect(Array.isArray(fullAdmin!.permissions)).toBe(true);

          // Property: Permission check should be consistent with role
          const hasPermission = adminAuthService.hasPermission(fullAdmin!, data.testPermission);

          // Define expected permissions for each role
          const rolePermissions: Record<AdminRole, string[]> = {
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

          const expectedPermissions = rolePermissions[data.role];
          const shouldHavePermission = expectedPermissions.includes(data.testPermission);

          // Property: hasPermission should return true only if permission is in role's permission set
          expect(hasPermission).toBe(shouldHavePermission);

          // Property: Admin permissions should match expected permissions for their role
          expect(fullAdmin!.permissions.sort()).toEqual(expectedPermissions.sort());

          // Property: Admin should be active by default
          expect(fullAdmin!.isActive).toBe(true);
        }
      ),
      { numRuns: 20 } // Run 20 iterations for faster testing
    );
  }, 30000); // 30 second timeout

  it('should prevent unauthorized actions based on role permissions', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate different role combinations
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('admin', 'veterinarian', 'support'), // Exclude super_admin
          unauthorizedAction: fc.constantFrom(
            'admin:create',
            'admin:delete',
            'user:delete',
            'glucose:delete',
            'analytics:export'
          )
        }),
        async (data) => {
          // Create unique email for each test run
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Create admin user with limited role
          const createRequest: CreateAdminRequest = {
            email,
            password: 'TestPassword123!@#',
            role: data.role
          };

          const admin = await adminAuthService.createAdmin(createRequest, superAdminId);
          const fullAdmin = await adminAuthService.getAdminById(admin.id);
          expect(fullAdmin).toBeDefined();

          // Property: Non-super_admin roles should not have certain high-privilege permissions
          const hasUnauthorizedPermission = adminAuthService.hasPermission(fullAdmin!, data.unauthorizedAction);

          // Define which actions each role should NOT have
          const unauthorizedForRole: Record<string, string[]> = {
            admin: ['admin:create', 'admin:delete', 'user:delete', 'glucose:delete', 'analytics:export'],
            veterinarian: ['admin:create', 'admin:delete', 'user:delete', 'glucose:delete', 'analytics:export', 'user:update', 'pet:update', 'pet:delete'],
            support: ['admin:create', 'admin:delete', 'user:delete', 'glucose:delete', 'analytics:export', 'user:update', 'pet:update', 'pet:delete']
          };

          const shouldNotHave = unauthorizedForRole[data.role]?.includes(data.unauthorizedAction) ?? false;

          if (shouldNotHave) {
            // Property: Admin should not have unauthorized permissions
            expect(hasUnauthorizedPermission).toBe(false);
          }
        }
      ),
      { numRuns: 20 }
    );
  }, 30000);

  it('should maintain permission consistency across multiple checks', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('super_admin', 'admin', 'veterinarian', 'support'),
          permissions: fc.array(
            fc.constantFrom(
              'user:read',
              'pet:read',
              'glucose:read',
              'analytics:read'
            ),
            { minLength: 1, maxLength: 4 }
          )
        }),
        async (data) => {
          // Create unique email for each test run
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Create admin user
          const createRequest: CreateAdminRequest = {
            email,
            password: 'TestPassword123!@#',
            role: data.role
          };

          const admin = await adminAuthService.createAdmin(createRequest, superAdminId);
          const fullAdmin = await adminAuthService.getAdminById(admin.id);
          expect(fullAdmin).toBeDefined();

          // Check multiple permissions
          const hasAny = adminAuthService.hasAnyPermission(fullAdmin!, data.permissions);
          const hasAll = adminAuthService.hasAllPermissions(fullAdmin!, data.permissions);

          // Property: hasAnyPermission should be true if at least one permission matches
          const actualHasAny = data.permissions.some(p => fullAdmin!.permissions.includes(p));
          expect(hasAny).toBe(actualHasAny);

          // Property: hasAllPermissions should be true only if all permissions match
          const actualHasAll = data.permissions.every(p => fullAdmin!.permissions.includes(p));
          expect(hasAll).toBe(actualHasAll);

          // Property: If hasAll is true, hasAny must also be true
          if (hasAll) {
            expect(hasAny).toBe(true);
          }
        }
      ),
      { numRuns: 20 }
    );
  }, 30000);

  it('should properly handle admin suspension and reactivation', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('admin', 'veterinarian', 'support'), // Can't suspend super_admin
          suspensionReason: fc.string({ minLength: 10, maxLength: 100 })
        }),
        async (data) => {
          // Create unique email for each test run
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Create admin user
          const createRequest: CreateAdminRequest = {
            email,
            password: 'TestPassword123!@#',
            role: data.role
          };

          const admin = await adminAuthService.createAdmin(createRequest, superAdminId);

          // Property: Newly created admin should be active
          let fullAdmin = await adminAuthService.getAdminById(admin.id);
          expect(fullAdmin!.isActive).toBe(true);

          // Suspend the admin
          await adminAuthService.suspendAdmin(admin.id, superAdminId, data.suspensionReason);

          // Property: Suspended admin should be inactive
          fullAdmin = await adminAuthService.getAdminById(admin.id);
          expect(fullAdmin!.isActive).toBe(false);

          // Property: Suspended admin should not be able to login
          await expect(
            adminAuthService.login({ email, password: 'TestPassword123!@#' })
          ).rejects.toThrow('Admin account is suspended');

          // Reactivate the admin
          await adminAuthService.reactivateAdmin(admin.id, superAdminId);

          // Property: Reactivated admin should be active again
          fullAdmin = await adminAuthService.getAdminById(admin.id);
          expect(fullAdmin!.isActive).toBe(true);

          // Property: Reactivated admin should be able to login
          const loginResult = await adminAuthService.login({
            email,
            password: 'TestPassword123!@#'
          });
          expect(loginResult.token).toBeDefined();
          expect(loginResult.admin.id).toBe(admin.id);
        }
      ),
      { numRuns: 20 }
    );
  }, 30000);

  it('should log all administrative actions in audit trail', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('super_admin', 'admin', 'veterinarian', 'support')
        }),
        async (data) => {
          // Create unique email for each test run
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Get initial audit log count
          const initialAuditLog = await adminAuthService.getAuditLog();
          const initialCount = initialAuditLog.length;

          // Create admin user (should create audit log entry)
          const createRequest: CreateAdminRequest = {
            email,
            password: 'TestPassword123!@#',
            role: data.role
          };

          const admin = await adminAuthService.createAdmin(createRequest, superAdminId);

          // Property: Creating an admin should add an audit log entry
          const afterCreateAuditLog = await adminAuthService.getAuditLog();
          expect(afterCreateAuditLog.length).toBeGreaterThan(initialCount);

          // Find the create action in audit log
          const createAction = afterCreateAuditLog.find(
            log => log.action === 'create' && log.resource_id === admin.id
          );
          expect(createAction).toBeDefined();
          expect(createAction!.admin_id).toBe(superAdminId);
          expect(createAction!.resource_type).toBe('admin_user');

          // Login (should create audit log entry)
          await adminAuthService.login({
            email,
            password: 'TestPassword123!@#'
          });

          // Property: Login should add an audit log entry
          const afterLoginAuditLog = await adminAuthService.getAuditLog();
          expect(afterLoginAuditLog.length).toBeGreaterThan(afterCreateAuditLog.length);

          const loginAction = afterLoginAuditLog.find(
            log => log.action === 'login' && log.admin_id === admin.id
          );
          expect(loginAction).toBeDefined();
        }
      ),
      { numRuns: 20 }
    );
  }, 30000);
});
