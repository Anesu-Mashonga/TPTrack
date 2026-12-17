import { bucketKey, inRange } from './dates.js';

// Attendance rules (spec §3):
// - Only APPROVED work records count.
// - Several approved records for one employee on one date = ONE attendance day.
// - Monthly/period attendance counts distinct dates, never record counts.

export const countsTowardTotals = (record) => record.status === 'approved';

export function approvedInRange(records, range) {
  return records.filter((r) => countsTowardTotals(r) && inRange(r.date, range));
}

/** Total employee-workdays: distinct (employee, date) pairs among approved records. */
export function countWorkdays(records, range) {
  const keys = new Set();
  for (const r of approvedInRange(records, range)) keys.add(`${r.employeeId}|${r.date}`);
  return keys.size;
}

/** Distinct working dates for a single employee. */
export function employeeWorkdays(records, employeeId, range) {
  const dates = new Set();
  for (const r of approvedInRange(records, range)) {
    if (r.employeeId === employeeId) dates.add(r.date);
  }
  return dates.size;
}

/** Set of employee ids present on a given date. */
export function presentOn(records, date) {
  const ids = new Set();
  for (const r of records) if (countsTowardTotals(r) && r.date === date) ids.add(r.employeeId);
  return ids;
}

/** Per-employee attendance: { employeeId -> { days, records, earningsMinor, firstDate, lastDate } } */
export function attendanceByEmployee(records, range) {
  const map = new Map();
  for (const r of approvedInRange(records, range)) {
    let row = map.get(r.employeeId);
    if (!row) {
      row = { employeeId: r.employeeId, dates: new Set(), records: 0, earningsMinor: 0, firstDate: r.date, lastDate: r.date };
      map.set(r.employeeId, row);
    }
    row.dates.add(r.date);
    row.records += 1;
    row.earningsMinor += r.amountMinor;
    if (r.date < row.firstDate) row.firstDate = r.date;
    if (r.date > row.lastDate) row.lastDate = r.date;
  }
  for (const row of map.values()) {
    row.days = row.dates.size;
    delete row.dates;
  }
  return map;
}

/** Daily / weekly / monthly buckets with headcount and workdays. Sorted newest first. */
export function attendanceByBucket(records, range, granularity = 'day') {
  const buckets = new Map();
  for (const r of approvedInRange(records, range)) {
    const key = bucketKey(r.date, granularity);
    let b = buckets.get(key);
    if (!b) {
      b = { key, employees: new Set(), workdays: new Set(), dates: new Set(), records: 0, earningsMinor: 0 };
      buckets.set(key, b);
    }
    b.employees.add(r.employeeId);
    b.workdays.add(`${r.employeeId}|${r.date}`);
    b.dates.add(r.date);
    b.records += 1;
    b.earningsMinor += r.amountMinor;
  }
  return [...buckets.values()]
    .map((b) => ({
      key: b.key,
      employees: b.employees.size,
      workdays: b.workdays.size,
      activeDates: b.dates.size,
      records: b.records,
      earningsMinor: b.earningsMinor,
    }))
    .sort((a, b) => (a.key < b.key ? 1 : -1));
}
