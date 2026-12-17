import { read } from '../db.js';
import { invalid } from '../errors.js';
import { endpoint, authorize, fullName } from '../server.js';
import { attendanceByEmployee, attendanceByBucket, countWorkdays, approvedInRange } from '@/domain/attendance.js';
import { allocatedByRecord, allocatedByPayment, isActivePayment, unpaidRecords } from '@/domain/finance.js';
import { inRange, bucketKey, bucketLabel, todayISO, dayjs } from '@/domain/dates.js';
import { labelOf, PAYMENT_METHODS, EMPLOYMENT_TYPES } from '@/domain/constants.js';
import { financialsFor } from './ledger.js';

// Report catalogue. Each report declares the filters it supports and returns
// { summary, columns, rows, notes } built purely from stored records.
// Column types: text | id | date | money | number | status | percent

export const REPORT_CATALOGUE = [
  { id: 'employee-summary', group: 'Employees', title: 'Employee summary', description: 'Days worked, earnings, payments and current balance per employee.', filters: ['period', 'employee', 'project', 'location', 'employmentStatus'] },
  { id: 'employee-history', group: 'Employees', title: 'Employee work history', description: 'Every work record for the selected employee(s) with payment status.', filters: ['period', 'employee', 'project', 'location', 'workStatus'] },
  { id: 'attendance-periodic', group: 'Attendance', title: 'Attendance by day, week or month', description: 'Headcount and distinct workdays per period.', filters: ['period', 'granularity', 'employee', 'project', 'location', 'employmentStatus'] },
  { id: 'attendance-register', group: 'Attendance', title: 'Daily attendance register', description: 'Who worked on each date, where, and for how much.', filters: ['period', 'employee', 'project', 'location'] },
  { id: 'attendance-comparison', group: 'Attendance', title: 'Employee attendance comparison', description: 'Distinct days worked per employee against days the business worked.', filters: ['period', 'project', 'location', 'employmentStatus'] },
  { id: 'financial-summary', group: 'Financial', title: 'Earnings vs payments', description: 'Earnings (by work date) and payments (by payment date) per month.', filters: ['period', 'employee'] },
  { id: 'outstanding-balances', group: 'Financial', title: 'Outstanding balances', description: 'What is owed to each employee today, and the combined liability.', filters: ['employee', 'employmentStatus'] },
  { id: 'payment-history', group: 'Financial', title: 'Payment history', description: 'Payments made in the period, by method.', filters: ['period', 'employee', 'paymentMethod', 'paymentStatus'] },
  { id: 'unpaid-work', group: 'Financial', title: 'Unpaid work records', description: 'Approved work that has not been fully paid.', filters: ['period', 'employee', 'project', 'location'] },
  { id: 'project-labour', group: 'Projects', title: 'Project labour cost', description: 'Labour expenditure, workdays and crew size per project.', filters: ['period', 'project', 'location'] },
  { id: 'project-employees', group: 'Projects', title: 'Employees per project', description: 'Which employees worked on each project, days and cost.', filters: ['period', 'project', 'employee'] },
  { id: 'project-history', group: 'Projects', title: 'Project work history', description: 'All work records on projects.', filters: ['period', 'project', 'employee', 'workStatus'] },
];

const col = (id, label, type = 'text', extra = {}) => ({ id, label, type, ...extra });

function ctx(s) {
  return {
    currency: s.settings.currency,
    employees: new Map(s.employees.map((e) => [e.id, e])),
    projects: new Map(s.projects.map((p) => [p.id, p])),
    allocated: allocatedByRecord(s.allocations),
  };
}

/** Apply record-level filters shared by several reports. */
function filterRecords(s, c, p, { requireApproved = false } = {}) {
  return s.workRecords.filter((r) => {
    if (r.currency !== c.currency) return false;
    if (requireApproved && r.status !== 'approved') return false;
    if (!inRange(r.date, p)) return false;
    if (p.employeeId && r.employeeId !== p.employeeId) return false;
    if (p.projectId && (p.projectId === 'none' ? r.projectId : r.projectId !== p.projectId)) return false;
    if (p.location && r.location !== p.location) return false;
    if (p.workStatus && p.workStatus !== 'all' && r.status !== p.workStatus) return false;
    if (p.employmentStatus && p.employmentStatus !== 'all' && c.employees.get(r.employeeId)?.status !== p.employmentStatus) return false;
    return true;
  });
}

function employeesFor(s, p) {
  return s.employees.filter((e) => (!p.employeeId || e.id === p.employeeId)
    && (!p.employmentStatus || p.employmentStatus === 'all' || e.status === p.employmentStatus));
}

function paymentsFor(s, c, p) {
  return s.payments.filter((x) => x.currency === c.currency && inRange(x.date, p)
    && (!p.employeeId || x.employeeId === p.employeeId)
    && (!p.paymentMethod || p.paymentMethod === 'all' || x.method === p.paymentMethod)
    && (!p.paymentStatus || p.paymentStatus === 'all' || x.status === p.paymentStatus));
}

function workRow(c, r) {
  const allocated = r.status === 'approved' ? c.allocated.get(r.id) || 0 : 0;
  return {
    id: r.id,
    date: r.date,
    employee: fullName(c.employees.get(r.employeeId)),
    project: c.projects.get(r.projectId)?.name ?? '—',
    location: r.location,
    description: r.description,
    hours: r.hoursWorked,
    status: r.status,
    amount: r.amountMinor,
    paid: allocated,
    outstanding: r.status === 'approved' ? r.amountMinor - allocated : 0,
  };
}

const sortByDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const sum = (rows, key) => rows.reduce((t, r) => t + (r[key] || 0), 0);

const RUNNERS = {
  'employee-summary'(s, c, p) {
    const records = filterRecords(s, c, p, { requireApproved: true });
    const att = attendanceByEmployee(records, p);
    const scopedByWork = Boolean(p.projectId || p.location);
    const rows = employeesFor(s, p)
      .map((e) => {
        const a = att.get(e.id) || { days: 0, records: 0, earningsMinor: 0 };
        const paid = s.payments
          .filter((x) => x.employeeId === e.id && x.currency === c.currency && isActivePayment(x) && inRange(x.date, p))
          .reduce((t, x) => t + x.amountMinor, 0);
        return {
          id: e.id,
          employee: fullName(e),
          occupation: e.occupation,
          type: labelOf(EMPLOYMENT_TYPES, e.employmentType),
          status: e.status,
          days: a.days,
          records: a.records,
          earnings: a.earningsMinor,
          payments: scopedByWork ? null : paid,
          outstanding: financialsFor(s, e.id, c.currency).outstandingMinor,
        };
      })
      .filter((r) => !scopedByWork || r.records > 0)
      .sort((a, b) => b.earnings - a.earnings);
    return {
      summary: [
        { label: 'Employees', value: rows.length, type: 'number' },
        { label: 'Workdays', value: sum(rows, 'days'), type: 'number' },
        { label: 'Earnings in period', value: sum(rows, 'earnings'), type: 'money' },
        ...(scopedByWork ? [] : [{ label: 'Payments in period', value: sum(rows, 'payments'), type: 'money' }]),
        { label: 'Outstanding today', value: sum(rows, 'outstanding'), type: 'money' },
      ],
      columns: [
        col('id', 'ID', 'id'), col('employee', 'Employee'), col('occupation', 'Occupation'), col('type', 'Type'),
        col('status', 'Status', 'status'), col('days', 'Days worked', 'number'), col('records', 'Records', 'number'),
        col('earnings', 'Earnings', 'money'),
        ...(scopedByWork ? [] : [col('payments', 'Payments', 'money')]),
        col('outstanding', 'Outstanding', 'money'),
      ],
      rows,
      notes: [
        'Earnings count approved work dated in the period; payments count money paid in the period. Outstanding is the all-time balance today.',
        ...(scopedByWork ? ['Payments are not linked to projects or locations, so they are hidden while those filters are active.'] : []),
      ],
    };
  },

  'employee-history'(s, c, p) {
    const rows = filterRecords(s, c, p).map((r) => workRow(c, r)).sort(sortByDateDesc);
    const approved = filterRecords(s, c, p, { requireApproved: true });
    return {
      summary: [
        { label: 'Records', value: rows.length, type: 'number' },
        { label: 'Days worked', value: countWorkdays(approved, p), type: 'number' },
        { label: 'Earnings (approved)', value: approved.reduce((t, r) => t + r.amountMinor, 0), type: 'money' },
        { label: 'Paid against these', value: sum(rows, 'paid'), type: 'money' },
        { label: 'Still owed', value: sum(rows, 'outstanding'), type: 'money' },
      ],
      columns: [
        col('date', 'Date', 'date'), col('id', 'Record', 'id'), col('employee', 'Employee'), col('project', 'Project'),
        col('location', 'Location'), col('description', 'Work'), col('hours', 'Hours', 'number'), col('status', 'Status', 'status'),
        col('amount', 'Agreed', 'money'), col('paid', 'Paid', 'money'), col('outstanding', 'Owed', 'money'),
      ],
      rows,
      notes: ['Draft and voided records are listed for completeness but never count towards days or earnings.'],
    };
  },

  'attendance-periodic'(s, c, p) {
    const granularity = p.granularity || 'day';
    const records = filterRecords(s, c, p, { requireApproved: true });
    const rows = attendanceByBucket(records, p, granularity).map((b) => ({
      id: b.key,
      period: bucketLabel(b.key, granularity, p.dateFormat),
      employees: b.employees,
      workdays: b.workdays,
      activeDates: b.activeDates,
      records: b.records,
      earnings: b.earningsMinor,
    }));
    const totalWorkdays = sum(rows, 'workdays');
    const activeDates = new Set(records.map((r) => r.date)).size;
    return {
      summary: [
        { label: 'Total workdays', value: totalWorkdays, type: 'number' },
        { label: 'Days with work', value: activeDates, type: 'number' },
        { label: 'Avg. crew per working day', value: activeDates ? Math.round((totalWorkdays / activeDates) * 10) / 10 : 0, type: 'number' },
        { label: 'Peak headcount', value: Math.max(0, ...rows.map((r) => r.employees)), type: 'number' },
      ],
      columns: [
        col('period', granularity === 'day' ? 'Date' : granularity === 'week' ? 'Week' : 'Month'),
        col('employees', 'Employees present', 'number', { bar: true }), col('workdays', 'Workdays', 'number'),
        ...(granularity === 'day' ? [] : [col('activeDates', 'Days with work', 'number')]),
        col('records', 'Records', 'number'), col('earnings', 'Earnings', 'money'),
      ],
      rows,
      notes: ['A workday is one employee working on one date; several records on the same date count once.'],
    };
  },

  'attendance-register'(s, c, p) {
    const records = filterRecords(s, c, p, { requireApproved: true });
    const map = new Map();
    for (const r of records) {
      const key = `${r.date}|${r.employeeId}`;
      let row = map.get(key);
      if (!row) {
        row = { id: key, date: r.date, employee: fullName(c.employees.get(r.employeeId)), sites: new Set(), projects: new Set(), records: 0, hours: 0, amount: 0 };
        map.set(key, row);
      }
      row.sites.add(r.location);
      if (r.projectId) row.projects.add(c.projects.get(r.projectId)?.name);
      row.records += 1;
      row.hours += r.hoursWorked || 0;
      row.amount += r.amountMinor;
    }
    const rows = [...map.values()]
      .map((r) => ({ ...r, sites: [...r.sites].join('; '), projects: [...r.projects].join('; ') || '—', hours: r.hours || null }))
      .sort((a, b) => (a.date === b.date ? a.employee.localeCompare(b.employee) : a.date < b.date ? 1 : -1));
    return {
      summary: [
        { label: 'Workdays', value: rows.length, type: 'number' },
        { label: 'Dates covered', value: new Set(rows.map((r) => r.date)).size, type: 'number' },
        { label: 'Employees', value: new Set(rows.map((r) => r.employee)).size, type: 'number' },
        { label: 'Earnings', value: sum(rows, 'amount'), type: 'money' },
      ],
      columns: [
        col('date', 'Date', 'date'), col('employee', 'Employee'), col('projects', 'Project(s)'), col('sites', 'Site(s)'),
        col('records', 'Records', 'number'), col('hours', 'Hours', 'number'), col('amount', 'Earned', 'money'),
      ],
      rows,
      notes: [],
    };
  },

  'attendance-comparison'(s, c, p) {
    const records = filterRecords(s, c, p, { requireApproved: true });
    const att = attendanceByEmployee(records, p);
    const businessDays = new Set(approvedInRange(s.workRecords, p).map((r) => r.date)).size;
    const rows = employeesFor(s, p)
      .map((e) => {
        const a = att.get(e.id) || { days: 0, records: 0, earningsMinor: 0, firstDate: null, lastDate: null };
        return {
          id: e.id,
          employee: fullName(e),
          occupation: e.occupation,
          status: e.status,
          days: a.days,
          share: businessDays ? a.days / businessDays : 0,
          records: a.records,
          first: a.firstDate,
          last: a.lastDate,
          earnings: a.earningsMinor,
        };
      })
      .sort((a, b) => b.days - a.days);
    return {
      summary: [
        { label: 'Days the business worked', value: businessDays, type: 'number' },
        { label: 'Total workdays', value: sum(rows, 'days'), type: 'number' },
        { label: 'Average days per employee', value: rows.length ? Math.round((sum(rows, 'days') / rows.length) * 10) / 10 : 0, type: 'number' },
      ],
      columns: [
        col('employee', 'Employee'), col('occupation', 'Occupation'), col('status', 'Status', 'status'),
        col('days', 'Days worked', 'number', { bar: true }), col('share', 'Attendance rate', 'percent'), col('records', 'Records', 'number'),
        col('first', 'First day', 'date'), col('last', 'Last day', 'date'), col('earnings', 'Earnings', 'money'),
      ],
      rows,
      notes: ['Attendance rate = days the employee worked ÷ days on which anyone in the business worked.'],
    };
  },

  'financial-summary'(s, c, p) {
    const records = filterRecords(s, c, p, { requireApproved: true });
    const payments = paymentsFor(s, c, { ...p, paymentStatus: 'completed' });
    const months = new Map();
    const bucket = (key) => {
      if (!months.has(key)) months.set(key, { id: key, period: bucketLabel(key, 'month'), earnings: 0, payments: 0, workdays: new Set() });
      return months.get(key);
    };
    for (const r of records) {
      const b = bucket(bucketKey(r.date, 'month'));
      b.earnings += r.amountMinor;
      b.workdays.add(`${r.employeeId}|${r.date}`);
    }
    for (const x of payments) bucket(bucketKey(x.date, 'month')).payments += x.amountMinor;
    const rows = [...months.values()].map((m) => ({ ...m, workdays: m.workdays.size })).sort((a, b) => (a.id < b.id ? 1 : -1));
    const liability = employeesFor(s, p).reduce((t, e) => t + financialsFor(s, e.id, c.currency).outstandingMinor, 0);
    return {
      summary: [
        { label: 'Earnings in period', value: sum(rows, 'earnings'), type: 'money' },
        { label: 'Payments in period', value: sum(rows, 'payments'), type: 'money' },
        { label: 'Outstanding liability today', value: liability, type: 'money' },
      ],
      columns: [col('period', 'Month'), col('workdays', 'Workdays', 'number'), col('earnings', 'Earned (by work date)', 'money'), col('payments', 'Paid (by payment date)', 'money')],
      rows,
      notes: [
        "Earnings are dated by when the work happened; payments by when money was handed over. A month's payments may settle earlier months' work, so they are not subtracted month by month.",
        'Outstanding liability is the all-time position as of today.',
      ],
    };
  },

  'outstanding-balances'(s, c, p) {
    const rows = employeesFor(s, p)
      .map((e) => {
        const fin = financialsFor(s, e.id, c.currency);
        const unpaid = unpaidRecords(s.workRecords, s.allocations, { employeeId: e.id, currency: c.currency });
        return {
          id: e.id,
          employee: fullName(e),
          status: e.status,
          earned: fin.earnedMinor,
          paid: fin.paidMinor,
          outstanding: fin.outstandingMinor,
          credit: fin.creditMinor,
          unpaidRecords: unpaid.length,
          oldest: unpaid[0]?.date ?? null,
          ageDays: unpaid[0] ? dayjs(todayISO()).diff(dayjs(unpaid[0].date), 'day') : null,
        };
      })
      .filter((r) => r.outstanding > 0 || r.credit > 0 || p.employeeId)
      .sort((a, b) => b.outstanding - a.outstanding);
    return {
      summary: [
        { label: 'Combined liability', value: sum(rows, 'outstanding'), type: 'money' },
        { label: 'Employees owed', value: rows.filter((r) => r.outstanding > 0).length, type: 'number' },
        { label: 'Unpaid records', value: sum(rows, 'unpaidRecords'), type: 'number' },
      ],
      columns: [
        col('id', 'ID', 'id'), col('employee', 'Employee'), col('status', 'Status', 'status'), col('earned', 'Total earned', 'money'),
        col('paid', 'Total paid', 'money'), col('outstanding', 'Outstanding', 'money', { bar: true }), col('unpaidRecords', 'Unpaid records', 'number'),
        col('oldest', 'Oldest unpaid', 'date'), col('ageDays', 'Age (days)', 'number'),
        ...(rows.some((r) => r.credit > 0) ? [col('credit', 'Unallocated credit', 'money')] : []),
      ],
      rows,
      notes: ['Balances are as of today and are not affected by the reporting period.'],
      asOfToday: true,
    };
  },

  'payment-history'(s, c, p) {
    const allocated = allocatedByPayment(s.allocations);
    const rows = paymentsFor(s, c, p)
      .map((x) => ({
        id: x.id,
        date: x.date,
        employee: fullName(c.employees.get(x.employeeId)),
        method: labelOf(PAYMENT_METHODS, x.method),
        reference: x.transactionRef || '—',
        status: x.status,
        amount: x.amountMinor,
        allocated: x.status === 'completed' ? allocated.get(x.id) || 0 : 0,
        notes: x.status === 'voided' ? `Voided: ${x.voidReason}` : x.notes,
      }))
      .sort(sortByDateDesc);
    const completed = rows.filter((r) => r.status === 'completed');
    const byMethod = PAYMENT_METHODS
      .map((m) => ({ label: m.label, value: sum(completed.filter((r) => r.method === m.label), 'amount'), type: 'money' }))
      .filter((m) => m.value > 0);
    return {
      summary: [
        { label: 'Total paid', value: sum(completed, 'amount'), type: 'money' },
        { label: 'Payments', value: completed.length, type: 'number' },
        ...byMethod,
      ],
      columns: [
        col('date', 'Date', 'date'), col('id', 'Reference', 'id'), col('employee', 'Employee'), col('method', 'Method'),
        col('reference', 'Transaction ref'), col('status', 'Status', 'status'), col('amount', 'Amount', 'money'),
        col('allocated', 'Allocated', 'money'), col('notes', 'Notes'),
      ],
      rows,
      notes: ['Payments are reported by the date they were made. Voided payments are excluded from totals.'],
    };
  },

  'unpaid-work'(s, c, p) {
    const today = dayjs(todayISO());
    const rows = filterRecords(s, c, p, { requireApproved: true })
      .map((r) => workRow(c, r))
      .filter((r) => r.outstanding > 0)
      .map((r) => ({ ...r, age: today.diff(dayjs(r.date), 'day') }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    return {
      summary: [
        { label: 'Unpaid records', value: rows.length, type: 'number' },
        { label: 'Amount owed', value: sum(rows, 'outstanding'), type: 'money' },
        { label: 'Partly paid', value: rows.filter((r) => r.paid > 0).length, type: 'number' },
        { label: 'Oldest (days)', value: rows[0]?.age ?? 0, type: 'number' },
      ],
      columns: [
        col('date', 'Date', 'date'), col('id', 'Record', 'id'), col('employee', 'Employee'), col('project', 'Project'),
        col('location', 'Location'), col('amount', 'Agreed', 'money'), col('paid', 'Paid', 'money'),
        col('outstanding', 'Owed', 'money'), col('age', 'Age (days)', 'number'),
      ],
      rows,
      notes: ['Oldest first — the order in which payments are allocated (FIFO).'],
    };
  },

  'project-labour'(s, c, p) {
    const records = filterRecords(s, c, p, { requireApproved: true });
    const rows = s.projects
      .filter((x) => !p.projectId || x.id === p.projectId)
      .map((x) => {
        const mine = records.filter((r) => r.projectId === x.id);
        return {
          id: x.id,
          project: x.name,
          client: x.clientName || '—',
          status: x.status,
          employees: new Set(mine.map((r) => r.employeeId)).size,
          workdays: countWorkdays(mine, p),
          records: mine.length,
          cost: mine.reduce((t, r) => t + r.amountMinor, 0),
        };
      })
      .filter((r) => r.records > 0 || p.projectId)
      .sort((a, b) => b.cost - a.cost);
    const informal = records.filter((r) => !r.projectId);
    if (!p.projectId && informal.length) {
      rows.push({
        id: '—',
        project: 'No project (one-off work)',
        client: '—',
        status: null,
        employees: new Set(informal.map((r) => r.employeeId)).size,
        workdays: countWorkdays(informal, p),
        records: informal.length,
        cost: informal.reduce((t, r) => t + r.amountMinor, 0),
      });
    }
    return {
      summary: [
        { label: 'Total labour cost', value: sum(rows, 'cost'), type: 'money' },
        { label: 'Workdays', value: sum(rows, 'workdays'), type: 'number' },
        { label: 'Projects with activity', value: rows.filter((r) => r.id !== '—').length, type: 'number' },
      ],
      columns: [
        col('id', 'Reference', 'id'), col('project', 'Project'), col('client', 'Client'), col('status', 'Status', 'status'),
        col('employees', 'Employees', 'number'), col('workdays', 'Workdays', 'number'), col('records', 'Records', 'number'),
        col('cost', 'Labour cost', 'money', { bar: true }),
      ],
      rows,
      notes: ['Labour cost = approved agreed amounts on the project in the period.'],
    };
  },

  'project-employees'(s, c, p) {
    const records = filterRecords(s, c, p, { requireApproved: true }).filter((r) => r.projectId);
    const map = new Map();
    for (const r of records) {
      const key = `${r.projectId}|${r.employeeId}`;
      let row = map.get(key);
      if (!row) {
        const e = c.employees.get(r.employeeId);
        row = { id: key, project: c.projects.get(r.projectId)?.name ?? r.projectId, employee: fullName(e), occupation: e?.occupation, dates: new Set(), records: 0, cost: 0, first: r.date, last: r.date };
        map.set(key, row);
      }
      row.dates.add(r.date);
      row.records += 1;
      row.cost += r.amountMinor;
      if (r.date < row.first) row.first = r.date;
      if (r.date > row.last) row.last = r.date;
    }
    const rows = [...map.values()]
      .map(({ dates, ...r }) => ({ ...r, days: dates.size }))
      .sort((a, b) => (a.project === b.project ? b.days - a.days : a.project.localeCompare(b.project)));
    return {
      summary: [
        { label: 'Projects', value: new Set(rows.map((r) => r.project)).size, type: 'number' },
        { label: 'Employee assignments', value: rows.length, type: 'number' },
        { label: 'Labour cost', value: sum(rows, 'cost'), type: 'money' },
      ],
      columns: [
        col('project', 'Project'), col('employee', 'Employee'), col('occupation', 'Occupation'), col('days', 'Days', 'number'),
        col('records', 'Records', 'number'), col('first', 'First day', 'date'), col('last', 'Last day', 'date'), col('cost', 'Cost', 'money'),
      ],
      rows,
      notes: [],
    };
  },

  'project-history'(s, c, p) {
    const rows = filterRecords(s, c, p).filter((r) => r.projectId).map((r) => workRow(c, r)).sort(sortByDateDesc);
    const approved = filterRecords(s, c, p, { requireApproved: true }).filter((r) => r.projectId);
    return {
      summary: [
        { label: 'Records', value: rows.length, type: 'number' },
        { label: 'Workdays', value: countWorkdays(approved, p), type: 'number' },
        { label: 'Labour cost', value: approved.reduce((t, r) => t + r.amountMinor, 0), type: 'money' },
      ],
      columns: [
        col('date', 'Date', 'date'), col('id', 'Record', 'id'), col('project', 'Project'), col('employee', 'Employee'),
        col('description', 'Work'), col('location', 'Location'), col('status', 'Status', 'status'), col('amount', 'Agreed', 'money'),
      ],
      rows,
      notes: [],
    };
  },
};

export const getReportOptions = endpoint(async () => {
  authorize('reports:read');
  return read((s) => ({
    catalogue: REPORT_CATALOGUE,
    locations: [...new Set(s.workRecords.map((r) => r.location))].sort(),
    business: { name: s.settings.businessName, address: s.settings.address, phone: s.settings.contactPhone, email: s.settings.contactEmail },
    currency: s.settings.currency,
  }));
}, { minDelay: 60, jitter: 60 });

export const runReport = endpoint(async (reportId, params = {}) => {
  authorize('reports:read');
  const def = REPORT_CATALOGUE.find((r) => r.id === reportId);
  const run = RUNNERS[reportId];
  if (!def || !run) throw invalid({ report: 'Unknown report' });
  if (params.from && params.to && params.from > params.to) throw invalid({ to: 'End date must be on or after the start date' }, 'The end date is before the start date');
  return read((s) => {
    const c = ctx(s);
    const result = run(s, c, { ...params, dateFormat: s.settings.dateFormat });
    return { ...def, ...result, currency: c.currency, generatedAt: new Date().toISOString(), params };
  });
}, { minDelay: 150 });
