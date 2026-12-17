import { read, transaction, replaceState } from '../db.js';
import { invalid, ApiError } from '../errors.js';
import { endpoint, authorize, audit, diff } from '../server.js';
import { validateSettings } from '@/domain/validation.js';
import { buildSeedBusinessData, SCHEMA_VERSION } from '../seed/seedData.js';
import { nowISO } from '@/domain/dates.js';

const BUSINESS_COLLECTIONS = ['employees', 'projects', 'workRecords', 'payments', 'allocations'];

/** Unauthenticated: just enough to brand the sign-in screen. */
export const getPublicSettings = endpoint(async () => read((s) => ({ businessName: s.settings.businessName })), { minDelay: 20, jitter: 30 });

export const getSettings = endpoint(async () => {
  authorize('settings:read');
  return read((s) => s.settings);
}, { minDelay: 40, jitter: 40 });

export const updateSettings = endpoint(async (input) => {
  const user = authorize('settings:write');
  const { ok, errors, value } = validateSettings(input);
  if (!ok) throw invalid(errors);
  return transaction((d) => {
    const change = diff(d.settings, value);
    if (!change.changed.length) return d.settings;
    d.settings = { ...d.settings, ...value };
    audit(d, { user, action: 'settings.update', entityType: 'settings', entityId: 'business', summary: `Settings changed (${change.changed.join(', ')})`, before: change.before, after: change.after });
    return d.settings;
  });
});

export const getDataStats = endpoint(async () => {
  authorize('settings:read');
  return read((s) => {
    const counts = Object.fromEntries(BUSINESS_COLLECTIONS.map((c) => [c, s[c].length]));
    const seed = BUSINESS_COLLECTIONS.reduce((t, c) => t + s[c].filter((x) => x.isSeed).length, 0);
    const bytes = new Blob([localStorage.getItem('tptrack.db') || '']).size;
    return { counts, seedRecords: seed, auditEntries: s.auditLogs.length, bytes, updatedAt: s.meta.updatedAt };
  });
});

/** Full JSON backup of business data and settings (credentials and sessions excluded). */
export const exportBackup = endpoint(async () => {
  const user = authorize('settings:write');
  const data = read((s) => ({
    format: 'tptrack-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowISO(),
    exportedBy: user.name,
    settings: s.settings,
    counters: s.meta.counters,
    ...Object.fromEntries(BUSINESS_COLLECTIONS.map((c) => [c, s[c]])),
    auditLogs: s.auditLogs,
  }));
  transaction((d) => audit(d, { user, action: 'data.export', entityType: 'system', entityId: 'backup', summary: 'Backup exported' }));
  return data;
});

export const restoreBackup = endpoint(async (backup) => {
  const user = authorize('settings:write');
  if (backup?.format !== 'tptrack-backup' || backup.schemaVersion !== SCHEMA_VERSION) {
    throw new ApiError('This file is not a compatible TPTrack backup.', { code: 'BAD_BACKUP' });
  }
  for (const c of BUSINESS_COLLECTIONS) {
    if (!Array.isArray(backup[c])) throw new ApiError(`Backup is missing "${c}".`, { code: 'BAD_BACKUP' });
  }
  const current = read((s) => s);
  const next = {
    ...current,
    settings: backup.settings,
    meta: { ...current.meta, counters: { ...current.meta.counters, ...backup.counters }, updatedAt: nowISO() },
    ...Object.fromEntries(BUSINESS_COLLECTIONS.map((c) => [c, backup[c]])),
    auditLogs: Array.isArray(backup.auditLogs) ? backup.auditLogs : current.auditLogs,
    idempotency: {},
  };
  replaceState(next);
  transaction((d) => audit(d, { user, action: 'data.restore', entityType: 'system', entityId: 'backup', summary: `Restored backup exported ${backup.exportedAt}` }));
  return true;
}, { minDelay: 500 });

/** Remove demonstration records only; real records stay. */
export const removeSeedData = endpoint(async () => {
  const user = authorize('settings:write');
  return transaction((d) => {
    const realEmployeeIds = new Set(d.employees.filter((e) => !e.isSeed).map((e) => e.id));
    // keep a seed employee/project if real records depend on it
    const neededEmployees = new Set(d.workRecords.filter((r) => !r.isSeed).map((r) => r.employeeId)
      .concat(d.payments.filter((p) => !p.isSeed).map((p) => p.employeeId)));
    const neededProjects = new Set(d.workRecords.filter((r) => !r.isSeed).map((r) => r.projectId).filter(Boolean));
    const removedRecords = d.workRecords.filter((r) => r.isSeed).length;
    d.workRecords = d.workRecords.filter((r) => !r.isSeed);
    d.payments = d.payments.filter((p) => !p.isSeed);
    const keptRecordIds = new Set(d.workRecords.map((r) => r.id));
    const keptPaymentIds = new Set(d.payments.map((p) => p.id));
    d.allocations = d.allocations.filter((a) => !a.isSeed && keptRecordIds.has(a.workRecordId) && keptPaymentIds.has(a.paymentId));
    d.employees = d.employees.filter((e) => !e.isSeed || realEmployeeIds.has(e.id) || neededEmployees.has(e.id));
    d.projects = d.projects.filter((p) => !p.isSeed || neededProjects.has(p.id));
    audit(d, { user, action: 'data.remove_seed', entityType: 'system', entityId: 'seed', summary: `Removed demonstration data (${removedRecords} work records)` });
    return true;
  });
}, { minDelay: 400 });

/** Reload the demonstration data set (replaces all business records). */
export const resetDemoData = endpoint(async () => {
  const user = authorize('settings:write');
  const seed = buildSeedBusinessData();
  return transaction((d) => {
    for (const c of BUSINESS_COLLECTIONS) d[c] = seed[c];
    d.meta.counters = { ...d.meta.counters, ...seed.counters };
    d.idempotency = {};
    audit(d, { user, action: 'data.reset', entityType: 'system', entityId: 'seed', summary: 'Demonstration data reloaded' });
    return true;
  });
}, { minDelay: 500 });
