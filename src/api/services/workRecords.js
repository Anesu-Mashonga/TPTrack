import { read, transaction, nextId } from '../db.js';
import { invalid, notFound, conflict, ApiError } from '../errors.js';
import { endpoint, authorize, audit, diff, matchesSearch, fullName, idempotent } from '../server.js';
import { validateWorkRecord } from '@/domain/validation.js';
import { allocatedByRecord } from '@/domain/finance.js';
import { inRange, nowISO } from '@/domain/dates.js';
import { minorToInput } from '@/domain/money.js';
import { applyCredit, releaseAllocations } from './ledger.js';

const EDITABLE = ['employeeId', 'date', 'projectId', 'clientName', 'location', 'description', 'amountMinor', 'currency',
  'startTime', 'endTime', 'hoursWorked', 'notes'];

function paymentState(r, allocated) {
  if (r.status !== 'approved') return null;
  if (allocated <= 0) return 'unpaid';
  return allocated >= r.amountMinor ? 'paid' : 'partial';
}

function decorate(s, records) {
  const employees = new Map(s.employees.map((e) => [e.id, e]));
  const projects = new Map(s.projects.map((p) => [p.id, p]));
  const allocated = allocatedByRecord(s.allocations);
  return records.map((r) => {
    const a = r.status === 'approved' ? allocated.get(r.id) || 0 : 0;
    return {
      ...r,
      employeeName: fullName(employees.get(r.employeeId)),
      projectName: projects.get(r.projectId)?.name ?? null,
      allocatedMinor: a,
      outstandingMinor: r.status === 'approved' ? r.amountMinor - a : 0,
      paymentState: paymentState(r, a),
    };
  });
}

/** Check references inside a transaction: employee must be active, project must be open. */
function checkRefs(d, value, { allowInactiveId } = {}) {
  const errors = {};
  const emp = d.employees.find((e) => e.id === value.employeeId);
  if (!emp) errors.employeeId = 'Employee not found';
  else if (emp.status !== 'active' && emp.id !== allowInactiveId) errors.employeeId = `${fullName(emp)} is inactive. Reactivate them to record new work.`;
  let project = null;
  if (value.projectId) {
    project = d.projects.find((p) => p.id === value.projectId);
    if (!project) errors.projectId = 'Project not found';
    else if (project.status === 'archived') errors.projectId = 'This project is archived';
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return { emp, project };
}

export const listWorkRecords = endpoint(async (filters = {}) => {
  authorize('work:read');
  const { search = '', employeeId, projectId, location, status = 'all', from, to } = filters;
  return read((s) => decorate(s, s.workRecords.filter((r) => (!employeeId || r.employeeId === employeeId)
    && (!projectId || (projectId === 'none' ? !r.projectId : r.projectId === projectId))
    && (!location || r.location === location)
    && (status === 'all' || r.status === status)
    && inRange(r.date, { from, to })))
    .filter((r) => matchesSearch(search, r.id, r.employeeName, r.projectName, r.location, r.description, r.clientName))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1)));
});

/** Distinct values to power autocomplete for locations, descriptions and clients. */
export const getWorkSuggestions = endpoint(async () => {
  authorize('work:read');
  return read((s) => {
    const count = (key) => {
      const m = new Map();
      for (const r of s.workRecords) if (r[key]) m.set(r[key], (m.get(r[key]) || 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v).slice(0, 50);
    };
    return { locations: count('location'), descriptions: count('description'), clients: count('clientName') };
  });
}, { minDelay: 40, jitter: 60 });

export const getWorkRecord = endpoint(async (id) => {
  authorize('work:read');
  return read((s) => {
    const r = s.workRecords.find((x) => x.id === id);
    if (!r) throw notFound('Work record');
    const [record] = decorate(s, [r]);
    const payments = new Map(s.payments.map((p) => [p.id, p]));
    const allocations = s.allocations
      .filter((a) => a.workRecordId === id)
      .map((a) => ({ ...a, paymentDate: payments.get(a.paymentId)?.date, paymentStatus: payments.get(a.paymentId)?.status }));
    const history = s.auditLogs.filter((l) => l.entityType === 'work' && l.entityId === id).reverse();
    return { record, allocations, history };
  });
});

function buildRecord(d, value, user, extra = {}) {
  return {
    id: nextId(d, 'work', 'WR', 6),
    ...value,
    voidReason: null,
    createdBy: user.id,
    createdByName: user.name,
    createdAt: nowISO(),
    updatedAt: nowISO(),
    approvedAt: value.status === 'approved' ? nowISO() : null,
    approvedBy: value.status === 'approved' ? user.id : null,
    ...extra,
  };
}

export const createWorkRecord = endpoint(async (input, { idempotencyKey } = {}) => {
  const user = authorize('work:write');
  const currency = read((s) => s.settings.currency);
  const { ok, errors, value } = validateWorkRecord(input, { currency });
  if (!ok) throw invalid(errors);
  return transaction((d) => idempotent(d, idempotencyKey, () => {
    const { emp, project } = checkRefs(d, value);
    if (project && !value.clientName) value.clientName = project.clientName;
    const record = buildRecord(d, value, user);
    d.workRecords.push(record);
    audit(d, { user, action: 'work.create', entityType: 'work', entityId: record.id, summary: `Recorded work for ${fullName(emp)} on ${record.date} (${record.status})`, after: value });
    if (record.status === 'approved') applyCredit(d, record.employeeId, record.currency, user);
    return { id: record.id, employeeName: fullName(emp) };
  }));
}, { minDelay: 200 });

/**
 * Crew entry: one shared assignment, one individual record (and amount) per employee.
 * All-or-nothing: if any line is invalid nothing is saved.
 */
export const createWorkBatch = endpoint(async ({ shared, entries }, { idempotencyKey } = {}) => {
  const user = authorize('work:write');
  const currency = read((s) => s.settings.currency);
  if (!Array.isArray(entries) || !entries.length) throw invalid({ entries: 'Select at least one employee' });
  const ids = entries.map((e) => e.employeeId);
  if (new Set(ids).size !== ids.length) throw invalid({ entries: 'An employee appears twice in this batch' });

  const lineErrors = {};
  const values = entries.map((entry) => {
    const res = validateWorkRecord({ ...shared, employeeId: entry.employeeId, amount: entry.amount, notes: entry.notes ?? shared.notes }, { currency });
    if (!res.ok) {
      const { employeeId, amount, ...sharedErrors } = res.errors;
      if (Object.keys(sharedErrors).length) Object.assign(lineErrors, { _shared: sharedErrors });
      if (amount || employeeId) lineErrors[entry.employeeId] = amount || employeeId;
    }
    return res.value;
  });
  if (Object.keys(lineErrors).length) {
    const { _shared, ...rest } = lineErrors;
    throw new ApiError('Please correct the highlighted fields', { status: 422, code: 'VALIDATION', fieldErrors: { ...(_shared || {}), lines: rest } });
  }

  return transaction((d) => idempotent(d, idempotencyKey, () => {
    const batchId = nextId(d, 'batch', 'BAT', 5);
    const created = [];
    for (const value of values) {
      const { emp, project } = checkRefs(d, value);
      if (project && !value.clientName) value.clientName = project.clientName;
      const record = buildRecord(d, value, user, { batchId });
      d.workRecords.push(record);
      audit(d, { user, action: 'work.create', entityType: 'work', entityId: record.id, summary: `Recorded work for ${fullName(emp)} on ${record.date} (crew entry ${batchId})`, after: value });
      created.push(record);
    }
    for (const r of created) if (r.status === 'approved') applyCredit(d, r.employeeId, r.currency, user);
    return { batchId, count: created.length, ids: created.map((r) => r.id) };
  }));
}, { minDelay: 300 });

export const updateWorkRecord = endpoint(async (id, input) => {
  const user = authorize('work:write');
  const currency = read((s) => s.settings.currency);
  const { ok, errors, value } = validateWorkRecord({ ...input, status: 'draft' }, { currency });
  if (!ok) throw invalid(errors);
  delete value.status;
  return transaction((d) => {
    const r = d.workRecords.find((x) => x.id === id);
    if (!r) throw notFound('Work record');
    if (r.status === 'voided') throw conflict('Voided records cannot be edited.');
    checkRefs(d, value, { allowInactiveId: r.employeeId });
    value.currency = r.currency; // currency of an existing record never changes

    const allocated = d.allocations.filter((a) => a.workRecordId === id && a.status === 'active').reduce((t, a) => t + a.amountMinor, 0);
    if (allocated > 0) {
      if (value.employeeId !== r.employeeId) throw invalid({ employeeId: 'This record has payments allocated to it, so the employee cannot be changed. Void it and record it again instead.' });
      if (value.amountMinor < allocated) throw invalid({ amount: `Cannot be less than the ${r.currency} ${minorToInput(allocated, r.currency)} already paid against this record.` });
    }
    const change = diff(r, value, EDITABLE);
    if (!change.changed.length) return r;
    Object.assign(r, value, { updatedAt: nowISO(), updatedBy: user.id });
    audit(d, { user, action: 'work.update', entityType: 'work', entityId: id, summary: `Edited work record (${change.changed.join(', ')})`, before: change.before, after: change.after });
    if (r.status === 'approved') applyCredit(d, r.employeeId, r.currency, user);
    return r;
  });
});

export const approveWorkRecords = endpoint(async (ids) => {
  const user = authorize('work:write');
  return transaction((d) => {
    const touched = new Set();
    let count = 0;
    for (const id of ids) {
      const r = d.workRecords.find((x) => x.id === id);
      if (!r) throw notFound(`Work record ${id}`);
      if (r.status !== 'draft') continue;
      const emp = d.employees.find((e) => e.id === r.employeeId);
      r.status = 'approved';
      r.approvedAt = nowISO();
      r.approvedBy = user.id;
      r.updatedAt = nowISO();
      audit(d, { user, action: 'work.approve', entityType: 'work', entityId: id, summary: `Approved work for ${fullName(emp)} on ${r.date}`, before: { status: 'draft' }, after: { status: 'approved' } });
      touched.add(`${r.employeeId}|${r.currency}`);
      count += 1;
    }
    for (const key of touched) {
      const [employeeId, currency] = key.split('|');
      applyCredit(d, employeeId, currency, user);
    }
    return { count };
  });
});

/**
 * Void a record. Any payment money attached to it is released (kept in history) and
 * re-applied to the employee's other unpaid work; anything left becomes credit.
 */
export const voidWorkRecord = endpoint(async (id, reason) => {
  const user = authorize('work:write');
  if (!reason || reason.trim().length < 3) throw invalid({ reason: 'Give a short reason for voiding' });
  return transaction((d) => {
    const r = d.workRecords.find((x) => x.id === id);
    if (!r) throw notFound('Work record');
    if (r.status === 'voided') throw conflict('This record is already voided.');
    const before = { status: r.status };
    r.status = 'voided';
    r.voidReason = reason.trim();
    r.voidedAt = nowISO();
    r.voidedBy = user.id;
    r.updatedAt = nowISO();
    const released = releaseAllocations(d, (a) => a.workRecordId === id, `Work record ${id} voided`);
    const emp = d.employees.find((e) => e.id === r.employeeId);
    audit(d, {
      user,
      action: 'work.void',
      entityType: 'work',
      entityId: id,
      summary: `Voided work for ${fullName(emp)} on ${r.date}: ${r.voidReason}`,
      before,
      after: { status: 'voided', voidReason: r.voidReason, releasedAllocations: released.map((a) => ({ paymentId: a.paymentId, amountMinor: a.amountMinor })) },
    });
    const reapplied = released.length ? applyCredit(d, r.employeeId, r.currency, user) : 0;
    const releasedMinor = released.reduce((t, a) => t + a.amountMinor, 0);
    return { releasedMinor, reappliedMinor: reapplied, creditMinor: releasedMinor - reapplied };
  });
});
