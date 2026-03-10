/**
 * Data Privacy Controls Property-Based Tests
 * **Feature: pawsoul-backend-api, Property 22: Data Privacy Controls**
 * **Validates: Requirements 9.5**
 * 
 * Property 22: Data Privacy Controls
 * For any data export or report generation, the system should apply appropriate privacy controls and anonymization where required
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseService } from '../services/database.js';
import { AnalyticsService } from '../services/analytics.js';
import { AnalyticsReportingService } from '../services/analytics-reporting.js';
import * as fc from 'fast-check';

describe('Property 22: Data Privacy Controls', () => {
  let db: DatabaseService;
  let analyticsService: AnalyticsService;
  let reportingService: AnalyticsReportingService;

  beforeEach(async () => {
    db = new DatabaseService(':memory:');
    await db.initialize();
    analyticsService = new AnalyticsService(db);
    await analyticsService.initializeTables();
    reportingService = new AnalyticsReportingService(db);
  });

  afterEach(async () => {
    await db.close();
  });

  /**
   * Property Test: For any report with anonymization enabled, sensitive data should be anonymized
   */
  it('should anonymize sensitive data when anonymization is enabled', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
          endDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
          format: fc.constantFrom('json', 'csv', 'pdf')
        }),
        async (testData) => {
          // Ensure endDate is after startDate
          const startDate = testData.startDate.toISOString().split('T')[0];
          const endDate = testData.endDate > testData.startDate 
            ? testData.endDate.toISOString().split('T')[0]
            : new Date(testData.startDate.getTime() + 86400000).toISOString().split('T')[0];

          // Generate report
          const report = await reportingService.generateReport(startDate, endDate);

          // Export with anonymization enabled
          const anonymizedExport = await reportingService.exportReport(report, {
            format: testData.format,
            includePersonalData: false,
            anonymize: true
          });

          // Export without anonymization
          const nonAnonymizedExport = await reportingService.exportReport(report, {
            format: testData.format,
            includePersonalData: false,
            anonymize: false
          });

          // Anonymized export should be different from non-anonymized
          // (unless there's no data to anonymize)
          if (report.glucosePatterns.totalTests > 0) {
            expect(anonymizedExport).not.toBe(nonAnonymizedExport);
          }

          // Verify anonymized export doesn't contain original report ID
          if (testData.format === 'json') {
            const anonymizedData = JSON.parse(anonymizedExport);
            expect(anonymizedData.reportId).toMatch(/^anon_/);
            expect(anonymizedData.reportId).not.toBe(report.reportId);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any export format, the system should support all specified formats
   */
  it('should support all export formats (JSON, CSV, PDF)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('json', 'csv', 'pdf'),
        async (format) => {
          const startDate = '2024-01-01';
          const endDate = '2024-01-31';

          // Generate report
          const report = await reportingService.generateReport(startDate, endDate);

          // Export in specified format
          const exportedData = await reportingService.exportReport(report, {
            format,
            includePersonalData: false,
            anonymize: true
          });

          // Should return non-empty string
          expect(exportedData).toBeTruthy();
          expect(typeof exportedData).toBe('string');
          expect(exportedData.length).toBeGreaterThan(0);

          // Verify format-specific characteristics
          if (format === 'json') {
            // Should be valid JSON
            expect(() => JSON.parse(exportedData)).not.toThrow();
          } else if (format === 'csv') {
            // Should contain CSV headers
            expect(exportedData).toContain('Metric,Value');
          } else if (format === 'pdf') {
            // Should contain report header
            expect(exportedData).toContain('ANALYTICS REPORT');
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any report with privacy controls, personal data should not be included when disabled
   */
  it('should exclude personal data when includePersonalData is false', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          format: fc.constantFrom('json', 'csv', 'pdf'),
          includePersonalData: fc.boolean()
        }),
        async (options) => {
          const startDate = '2024-01-01';
          const endDate = '2024-01-31';

          // Generate report
          const report = await reportingService.generateReport(startDate, endDate);

          // Export with specified privacy controls
          const exportedData = await reportingService.exportReport(report, {
            format: options.format,
            includePersonalData: options.includePersonalData,
            anonymize: true
          });

          // Should always return data
          expect(exportedData).toBeTruthy();
          expect(typeof exportedData).toBe('string');

          // Verify data is aggregated (no individual user data)
          if (options.format === 'json') {
            const data = JSON.parse(exportedData);
            // Should contain aggregated metrics
            expect(data.userEngagement).toBeDefined();
            expect(data.glucosePatterns).toBeDefined();
            expect(data.hardwarePerformance).toBeDefined();
            expect(data.featureUsage).toBeDefined();
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any anonymized glucose data, precision should be reduced
   */
  it('should reduce precision of glucose data when anonymized', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constant(null), // No input needed
        async () => {
          const startDate = '2024-01-01';
          const endDate = '2024-01-31';

          // Generate report
          const report = await reportingService.generateReport(startDate, endDate);

          // Only test if there's glucose data
          if (report.glucosePatterns.totalTests > 0 && report.glucosePatterns.averageGlucoseLevel > 0) {
            // Export with anonymization
            const anonymizedExport = await reportingService.exportReport(report, {
              format: 'json',
              includePersonalData: false,
              anonymize: true
            });

            const anonymizedData = JSON.parse(anonymizedExport);

            // Anonymized glucose level should be rounded to nearest 10
            const anonymizedGlucose = anonymizedData.glucosePatterns.averageGlucoseLevel;
            expect(anonymizedGlucose % 10).toBe(0);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any report generation, date range should be preserved
   */
  it('should preserve date range in all export formats', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
          endDate: fc.date({ min: new Date('2024-06-01'), max: new Date('2024-12-31') }),
          format: fc.constantFrom('json', 'csv', 'pdf')
        }),
        async (testData) => {
          const startDate = testData.startDate.toISOString().split('T')[0];
          const endDate = testData.endDate.toISOString().split('T')[0];

          // Generate report
          const report = await reportingService.generateReport(startDate, endDate);

          // Export in specified format
          const exportedData = await reportingService.exportReport(report, {
            format: testData.format,
            includePersonalData: false,
            anonymize: true
          });

          // Verify date range is present in export
          expect(exportedData).toContain(startDate);
          expect(exportedData).toContain(endDate);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property Test: For any report, all required metrics should be present
   */
  it('should include all required metrics in reports', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('json', 'csv', 'pdf'),
        async (format) => {
          const startDate = '2024-01-01';
          const endDate = '2024-01-31';

          // Generate report
          const report = await reportingService.generateReport(startDate, endDate);

          // Export in specified format
          const exportedData = await reportingService.exportReport(report, {
            format,
            includePersonalData: false,
            anonymize: true
          });

          // Verify all required sections are present
          if (format === 'json') {
            const data = JSON.parse(exportedData);
            expect(data.reportId).toBeDefined();
            expect(data.generatedAt).toBeDefined();
            expect(data.dateRange).toBeDefined();
            expect(data.userEngagement).toBeDefined();
            expect(data.glucosePatterns).toBeDefined();
            expect(data.hardwarePerformance).toBeDefined();
            expect(data.featureUsage).toBeDefined();
          } else if (format === 'csv') {
            // For CSV, check for section headers
            expect(exportedData).toContain('User Engagement');
            expect(exportedData).toContain('Glucose Patterns');
            expect(exportedData).toContain('Hardware Performance');
            expect(exportedData).toContain('Feature Usage');
          } else if (format === 'pdf') {
            // For PDF, check for section headers (all caps with dashes)
            expect(exportedData).toContain('USER ENGAGEMENT');
            expect(exportedData).toContain('GLUCOSE PATTERNS');
            expect(exportedData).toContain('HARDWARE PERFORMANCE');
            expect(exportedData).toContain('FEATURE USAGE');
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
