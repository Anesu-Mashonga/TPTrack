// Single entry point for the UI. Swapping the mock for a real HTTP backend later only
// means re-implementing these functions with fetch() — the pages do not change.
export { initDb, subscribe } from './db.js';
export { ApiError } from './errors.js';
export * as authApi from './services/auth.js';
export * as employeesApi from './services/employees.js';
export * as projectsApi from './services/projects.js';
export * as workApi from './services/workRecords.js';
export * as paymentsApi from './services/payments.js';
export * as dashboardApi from './services/dashboard.js';
export * as reportsApi from './services/reports.js';
export * as auditApi from './services/audit.js';
export * as settingsApi from './services/settings.js';
export { DEMO_ACCOUNTS } from './seed/seedData.js';
