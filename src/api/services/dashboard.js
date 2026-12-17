import { read } from '../db.js';
import { endpoint, authorize, fullName } from '../server.js';
import { countWorkdays, presentOn } from '@/domain/attendance.js';
import { periodFinancials, allocatedByRecord, unpaidRecords } from '@/domain/finance.js';
import { todayISO, addDays, eachDay } from '@/domain/dates.js';
import { financialsFor } from './ledger.js';

/** Every figure here is computed from stored records at request time. */
export const getDashboard = endpoint(async ({ range } = {}) => {
  authorize('dashboard:read');
  return read((s) => {
    const currency = s.settings.currency;
    const today = todayISO();
    const employees = new Map(s.employees.map((e) => [e.id, e]));
    const projects = new Map(s.projects.map((p) => [p.id, p]));
    const active = s.employees.filter((e) => e.status === 'active');
    const presentToday = presentOn(s.workRecords, today);
    const draftToday = new Set(s.workRecords.filter((r) => r.date === today && r.status === 'draft').map((r) => r.employeeId));
    const period = periodFinancials({ records: s.workRecords, payments: s.payments, range, currency });

    const balances = s.employees
      .map((e) => {
        const fin = financialsFor(s, e.id, currency);
        const unpaid = unpaidRecords(s.workRecords, s.allocations, { employeeId: e.id, currency });
        return { id: e.id, fullName: fullName(e), occupation: e.occupation, status: e.status, outstandingMinor: fin.outstandingMinor, oldestUnpaid: unpaid[0]?.date ?? null, unpaidCount: unpaid.length };
      })
      .filter((b) => b.outstandingMinor > 0)
      .sort((a, b) => b.outstandingMinor - a.outstandingMinor);

    const allocated = allocatedByRecord(s.allocations);
    const recentWork = [...s.workRecords]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 8)
      .map((r) => ({
        ...r,
        employeeName: fullName(employees.get(r.employeeId)),
        projectName: projects.get(r.projectId)?.name ?? null,
        outstandingMinor: r.status === 'approved' ? r.amountMinor - (allocated.get(r.id) || 0) : 0,
      }));

    const recentPayments = [...s.payments]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 6)
      .map((p) => ({ ...p, employeeName: fullName(employees.get(p.employeeId)) }));

    const activityDays = eachDay(addDays(today, -13), today);
    const activity = activityDays.map((date) => {
      const approved = s.workRecords.filter((r) => r.status === 'approved' && r.date === date);
      return {
        date,
        present: new Set(approved.map((r) => r.employeeId)).size,
        earningsMinor: approved.reduce((t, r) => t + r.amountMinor, 0),
      };
    });

    return {
      currency,
      today,
      stats: {
        activeEmployees: active.length,
        workedToday: presentToday.size,
        workdays: countWorkdays(s.workRecords, range),
        activeProjects: s.projects.filter((p) => p.status === 'active').length,
        earningsMinor: period.earningsMinor,
        paymentsMinor: period.paymentsMinor,
        outstandingMinor: balances.reduce((t, b) => t + b.outstandingMinor, 0),
        draftCount: s.workRecords.filter((r) => r.status === 'draft').length,
      },
      todayRoster: active
        .map((e) => ({ id: e.id, fullName: fullName(e), occupation: e.occupation, state: presentToday.has(e.id) ? 'present' : draftToday.has(e.id) ? 'draft' : 'none' }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
      balances,
      recentWork,
      recentPayments,
      activity,
    };
  });
});
