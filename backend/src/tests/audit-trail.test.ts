/**
 * Property-Based Test for Audit Trail Logging
 * **Feature: pawsoul-backend-api, Property 20: Audit Trail Logging**
 * **Validates: Requirements 8.3**
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { AdminAuthService } from '@/services/admin-auth';
import { AdminDashboardService } from '@/services/admin-dashboard';
import { DatabaseService } from '@/services/database';
import { AdminRole, CreateAdminRequest } from '@/types/auth';

describe('Property 20: Audit Trail Logging', () => {
  let db: DatabaseService;
  let adminAuthService: AdminAuthService;
  let adminDashboardService: AdminDashboardService;
  let superAdminId: string;

  beforeEach(async () => {
    // Use in-memory database for testing
    db = new DatabaseService(':memory:');
    await db.initialize();
    adminAuthService = new AdminAuthService(db);
    adminDashboardService = new AdminDashboardService(db);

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
   * Property 20: Audit Trail Logging
   * For any administrative action or data access, the system should create detailed audit logs with timestamps and user identification
   */
  it('should log all administrative actions with complete details', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('super_admin', 'admin', 'veterinarian', 'support'),
          action: fc.constantFrom('create', 'update', 'delete', 'suspend', 'reactivate')
        }),
        async (data) => {
          // Create unique email for each test run
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Get initial audit log count
          const initialAuditLog = await adminAuthService.getAuditLog();
          const initialCount = initialAuditLog.length;

          // Perform administrative action (create admin)
          const createRequest: CreateAdminRequest = {
            email,
            password: 'TestPassword123!@#',
            role: data.role
          };

          const admin = await adminAuthService.createAdmin(createRequest, superAdminId);

          // Property: Every administrative action should create an audit log entry
          const afterActionAuditLog = await adminAuthService.getAuditLog();
          expect(afterActionAuditLog.length).toBeGreaterThan(initialCount);

          // Find the audit log entry for this action
          const auditEntry = afterActionAuditLog.find(
            log => log.action === 'create' && log.resource_id === admin.id
          );

          // Property: Audit log entry must exist
          expect(auditEntry).toBeDefined();

          // Property: Audit log must contain admin ID who performed the action
          expect(auditEntry!.admin_id).toBe(superAdminId);

          // Property: Audit log must contain action type
          expect(auditEntry!.action).toBe('create');

          // Property: Audit log must contain resource type
          expect(auditEntry!.resource_type).toBe('admin_user');

          // Property: Audit log must contain resource ID
          expect(auditEntry!.resource_id).toBe(admin.id);

          // Property: Audit log must contain timestamp
          expect(auditEntry!.timestamp).toBeDefined();
          expect(new Date(auditEntry!.timestamp)).toBeInstanceOf(Date);

          // Property: Audit log must contain details
          expect(auditEntry!.details).toBeDefined();
          const details = JSON.parse(auditEntry!.details);
          expect(details.email).toBe(email);
          expect(details.role).toBe(data.role);
        }
      ),
      { numRuns: 10 }
    );
  }, 30000);

  it('should maintain chronological order in audit logs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
            role: fc.constantFrom<AdminRole>('admin', 'veterinarian', 'support')
          }),
          { minLength: 2, maxLength: 5 }
        ),
        async (admins) => {
          const createdAdmins: string[] = [];

          // Create multiple admins in sequence
          for (const adminData of admins) {
            const email = `${adminData.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;
            const admin = await adminAuthService.createAdmin(
              {
                email,
                password: 'TestPassword123!@#',
                role: adminData.role
              },
              superAdminId
            );
            createdAdmins.push(admin.id);
            // Small delay to ensure different timestamps
            await new Promise(resolve => setTimeout(resolve, 10));
          }

          // Get audit log
          const auditLog = await adminAuthService.getAuditLog();

          // Find all create actions for our admins
          const createActions = auditLog.filter(
            log => log.action === 'create' && createdAdmins.includes(log.resource_id)
          );

          // Property: Audit log should contain entries for all created admins
          expect(createActions.length).toBe(createdAdmins.length);

          // Property: Audit log entries should be in chronological order (newest first)
          for (let i = 0; i < createActions.length - 1; i++) {
            const currentTimestamp = new Date(createActions[i].timestamp).getTime();
            const nextTimestamp = new Date(createActions[i + 1].timestamp).getTime();
            expect(currentTimestamp).toBeGreaterThanOrEqual(nextTimestamp);
          }
        }
      ),
      { numRuns: 10 }
    );
  }, 30000);

  it('should log different types of administrative actions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('admin', 'veterinarian', 'support'),
          suspensionReason: fc.string({ minLength: 10, maxLength: 100 })
        }),
        async (data) => {
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Create admin
          const admin = await adminAuthService.createAdmin(
            {
              email,
              password: 'TestPassword123!@#',
              role: data.role
            },
            superAdminId
          );

          // Login
          await adminAuthService.login({
            email,
            password: 'TestPassword123!@#'
          });

          // Update permissions
          await adminAuthService.updatePermissions(
            admin.id,
            { permissions: ['user:read', 'pet:read'] },
            superAdminId
          );

          // Suspend
          await adminAuthService.suspendAdmin(admin.id, superAdminId, data.suspensionReason);

          // Reactivate
          await adminAuthService.reactivateAdmin(admin.id, superAdminId);

          // Get audit log for this admin
          const auditLog = await adminAuthService.getAuditLog();
          const adminActions = auditLog.filter(
            log => log.resource_id === admin.id || log.admin_id === admin.id
          );

          // Property: All action types should be logged
          const actionTypes = new Set(adminActions.map(log => log.action));
          expect(actionTypes.has('create')).toBe(true);
          expect(actionTypes.has('login')).toBe(true);
          expect(actionTypes.has('update_permissions')).toBe(true);
          expect(actionTypes.has('suspend')).toBe(true);
          expect(actionTypes.has('reactivate')).toBe(true);

          // Property: Each action should have appropriate details
          const createAction = adminActions.find(log => log.action === 'create');
          expect(createAction).toBeDefined();
          expect(JSON.parse(createAction!.details).email).toBe(email);

          const suspendAction = adminActions.find(log => log.action === 'suspend');
          expect(suspendAction).toBeDefined();
          expect(JSON.parse(suspendAction!.details).reason).toBe(data.suspensionReason);
        }
      ),
      { numRuns: 10 }
    );
  }, 30000);

  it('should allow filtering audit logs by admin ID', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
            role: fc.constantFrom<AdminRole>('admin', 'veterinarian', 'support')
          }),
          { minLength: 2, maxLength: 3 }
        ),
        async (admins) => {
          const createdAdmins: { id: string; email: string }[] = [];

          // Create multiple admins
          for (const adminData of admins) {
            const email = `${adminData.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;
            const admin = await adminAuthService.createAdmin(
              {
                email,
                password: 'TestPassword123!@#',
                role: adminData.role
              },
              superAdminId
            );
            createdAdmins.push({ id: admin.id, email });
          }

          // Get audit log filtered by super admin
          const superAdminAuditLog = await adminAuthService.getAuditLog(superAdminId);

          // Property: Filtered audit log should only contain actions by the specified admin
          for (const entry of superAdminAuditLog) {
            expect(entry.admin_id).toBe(superAdminId);
          }

          // Property: Filtered audit log should contain all actions by the specified admin
          const createActions = superAdminAuditLog.filter(log => log.action === 'create');
          expect(createActions.length).toBeGreaterThanOrEqual(createdAdmins.length);
        }
      ),
      { numRuns: 10 }
    );
  }, 30000);

  it('should preserve audit log integrity across multiple operations', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          emailPrefix: fc.string({ minLength: 5, maxLength: 15 }).filter(s => /^[a-zA-Z0-9]+$/.test(s)),
          role: fc.constantFrom<AdminRole>('admin', 'veterinarian', 'support')
        }),
        async (data) => {
          const email = `${data.emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`;

          // Get initial audit log
          const initialAuditLog = await adminAuthService.getAuditLog();
          const initialCount = initialAuditLog.length;

          // Perform action
          const admin = await adminAuthService.createAdmin(
            {
              email,
              password: 'TestPassword123!@#',
              role: data.role
            },
            superAdminId
          );

          // Get audit log after action
          const afterActionAuditLog = await adminAuthService.getAuditLog();

          // Property: Audit log should grow monotonically (never decrease)
          expect(afterActionAuditLog.length).toBeGreaterThan(initialCount);

          // Property: Previous audit entries should remain unchanged
          for (let i = 0; i < initialCount; i++) {
            const initialEntry = initialAuditLog[i];
            const currentEntry = afterActionAuditLog.find(log => log.id === initialEntry.id);
            expect(currentEntry).toBeDefined();
            expect(currentEntry!.admin_id).toBe(initialEntry.admin_id);
            expect(currentEntry!.action).toBe(initialEntry.action);
            expect(currentEntry!.resource_type).toBe(initialEntry.resource_type);
            expect(currentEntry!.resource_id).toBe(initialEntry.resource_id);
          }
        }
      ),
      { numRuns: 10 }
    );
  }, 30000);
});
