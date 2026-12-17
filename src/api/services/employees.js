import { read, transaction, nextId } from '../db.js';
import { invalid, notFound, conflict } from '../errors.js';
import { endpoint, authorize, audit, diff, matchesSearch, fullName } from '../server.js';
import { validateEmployee } from '@/domain/validation.js';
import { presentOn } from '@/domain/attendance.js';
import { periodFinancials, unpaidRecords } from '@/domain/finance.js';
import { nowISO, todayISO, presetRange } from '@/domain/dates.js';
import { financialsFor, lastWorkedOn, totalWorkdays } from './ledger.js';

const FIELDS = ['firstName', 'lastName', 'nationalId', 'dateOfBirth', 'gender', 'phone', 'altPhone', 'address',
  'emergencyName', 'emergencyPhone', 'dateJoined', 'employmentType', 'occupation', 'status', 'notes'];

function enrich(s, e) {
  const currency = s.settings.currency;
  const fin = financialsFor(s, e.id, currency);
  return {
    ...e,
    fullName: fullName(e),
    outstandingMinor: fin.outstandingMinor,
    earnedMinor: fin.earnedMinor,
    paidMinor: fin.paidMinor,
    lastWorkedOn: lastWorkedOn(s, e.id),
    daysThisMonth: totalWorkdays(s, e.id, presetRange('this_month')),
    currency,
  };
}

function uniqueChecks(s, value, ignoreId) {
  const errors = {};
  if (value.nationalId && s.employees.some((e) => e.id !== ignoreId && e.nationalId === value.nationalId)) {
    errors.nationalId = 'Another employee already has this national ID';
  }
  return errors;
}

export const listEmployees = endpoint(async ({ search = '', status = 'all', employmentType = 'all' } = {}) => {
  authorize('employees:read');
  return read((s) => s.employees
    .filter((e) => (status === 'all' || e.status === status)
      && (employmentType === 'all' || e.employmentType === employmentType)
      && matchesSearch(search, e.id, fullName(e), e.phone, e.occupation, e.nationalId))
    .map((e) => enrich(s, e)));
});

/** Lightweight list for pickers: includes balance and the last agreed amount for quick entry. */
export const listEmployeeOptions = endpoint(async ({ includeInactive = false } = {}) => {
  authorize('employees:read');
  return read((s) => {
    const today = todayISO();
    const present = presentOn(s.workRecords, today);
    return s.employees
      .filter((e) => includeInactive || e.status === 'active')
      .map((e) => {
        const last = s.workRecords
          .filter((r) => r.employeeId === e.id && r.status !== 'voided')
          .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1))[0];
        return {
          id: e.id,
          fullName: fullName(e),
          occupation: e.occupation,
          status: e.status,
          lastAmountMinor: last?.amountMinor ?? null,
          outstandingMinor: financialsFor(s, e.id, s.settings.currency).outstandingMinor,
          workedToday: present.has(e.id),
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  });
}, { minDelay: 60, jitter: 80 });

export const getEmployee = endpoint(async (id, { range } = {}) => {
  authorize('employees:read');
  return read((s) => {
    const e = s.employees.find((x) => x.id === id);
    if (!e) throw notFound('Employee');
    const currency = s.settings.currency;
    const projects = new Map(s.projects.map((p) => [p.id, p]));
    const payments = new Map(s.payments.map((p) => [p.id, p]));
    const allocByRecord = new Map();
    for (const a of s.allocations) {
      if (a.status !== 'active') continue;
      allocByRecord.set(a.workRecordId, (allocByRecord.get(a.workRecordId) || 0) + a.amountMinor);
    }
    const work = s.workRecords
      .filter((r) => r.employeeId === id)
      .map((r) => {
        const allocatedMinor = r.status === 'approved' ? allocByRecord.get(r.id) || 0 : 0;
        return { ...r, projectName: projects.get(r.projectId)?.name ?? null, allocatedMinor, outstandingMinor: r.status === 'approved' ? r.amountMinor - allocatedMinor : 0 };
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1));
    const pays = s.payments
      .filter((p) => p.employeeId === id)
      .map((p) => ({
        ...p,
        allocatedMinor: s.allocations.filter((a) => a.paymentId === p.id && a.status === 'active').reduce((t, a) => t + a.amountMinor, 0),
      }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1));
    const unpaid = unpaidRecords(s.workRecords, s.allocations, { employeeId: id, currency }).map((r) => ({
      ...r,
      projectName: projects.get(r.projectId)?.name ?? null,
      partial: r.allocatedMinor > 0,
    }));
    return {
      employee: { ...e, fullName: fullName(e) },
      currency,
      financials: financialsFor(s, id, currency),
      period: {
        ...periodFinancials({ records: s.workRecords, payments: s.payments, range, employeeId: id, currency }),
        workdays: totalWorkdays(s, id, range),
      },
      totals: { workdays: totalWorkdays(s, id, null), lastWorkedOn: lastWorkedOn(s, id) },
      workRecords: work,
      payments: pays,
      unpaidRecords: unpaid,
      paymentRefs: Object.fromEntries([...payments.values()].filter((p) => p.employeeId === id).map((p) => [p.id, p.date])),
    };
  });
});

export const createEmployee = endpoint(async (input) => {
  const user = authorize('employees:write');
  const { ok, errors, value } = validateEmployee(input);
  if (!ok) throw invalid(errors);
  return transaction((d) => {
    const dup = uniqueChecks(d, value);
    if (Object.keys(dup).length) throw invalid(dup);
    const employee = { id: nextId(d, 'employee', 'EMP', 4), ...value, createdAt: nowISO(), updatedAt: nowISO() };
    d.employees.push(employee);
    audit(d, { user, action: 'employee.create', entityType: 'employee', entityId: employee.id, summary: `Added ${fullName(employee)}`, after: value });
    return { ...employee, fullName: fullName(employee) };
  });
});

export const updateEmployee = endpoint(async (id, input) => {
  const user = authorize('employees:write');
  const { ok, errors, value } = validateEmployee(input);
  if (!ok) throw invalid(errors);
  return transaction((d) => {
    const e = d.employees.find((x) => x.id === id);
    if (!e) throw notFound('Employee');
    const dup = uniqueChecks(d, value, id);
    if (Object.keys(dup).length) throw invalid(dup);
    const change = diff(e, value, FIELDS);
    if (!change.changed.length) return { ...e, fullName: fullName(e) };
    Object.assign(e, value, { updatedAt: nowISO() });
    const statusChanged = change.changed.includes('status');
    audit(d, {
      user,
      action: statusChanged ? (e.status === 'active' ? 'employee.activate' : 'employee.deactivate') : 'employee.update',
      entityType: 'employee',
      entityId: id,
      summary: `Updated ${fullName(e)} (${change.changed.join(', ')})`,
      before: change.before,
      after: change.after,
    });
    return { ...e, fullName: fullName(e) };
  });
});

export const setEmployeeStatus = endpoint(async (id, status) => {
  const user = authorize('employees:write');
  if (!['active', 'inactive'].includes(status)) throw invalid({ status: 'Unknown status' });
  return transaction((d) => {
    const e = d.employees.find((x) => x.id === id);
    if (!e) throw notFound('Employee');
    if (e.status === status) return e;
    const before = { status: e.status };
    e.status = status;
    e.updatedAt = nowISO();
    audit(d, {
      user,
      action: status === 'active' ? 'employee.activate' : 'employee.deactivate',
      entityType: 'employee',
      entityId: id,
      summary: `${status === 'active' ? 'Reactivated' : 'Deactivated'} ${fullName(e)}`,
      before,
      after: { status },
    });
    return e;
  });
});

/** Permanent delete is only allowed for employees with no work or payment history. */
export const deleteEmployee = endpoint(async (id) => {
  const user = authorize('employees:write');
  return transaction((d) => {
    const e = d.employees.find((x) => x.id === id);
    if (!e) throw notFound('Employee');
    const hasHistory = d.workRecords.some((r) => r.employeeId === id) || d.payments.some((p) => p.employeeId === id);
    if (hasHistory) {
      throw conflict(`${fullName(e)} has work or payment history and cannot be deleted. Deactivate them instead.`, 'HAS_HISTORY');
    }
    d.employees = d.employees.filter((x) => x.id !== id);
    audit(d, { user, action: 'employee.delete', entityType: 'employee', entityId: id, summary: `Deleted ${fullName(e)} (no history)`, before: e });
    return true;
  });
});
