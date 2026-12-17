import { inRange } from './dates.js';
import { countsTowardTotals } from './attendance.js';

// Earnings  = sum of APPROVED work record amounts.
// Payments  = money actually handed over (completed, non-voided payments).
// Allocation links a payment to the work records it settles (FIFO by default).
// Outstanding = approved earnings - active allocations. It can never go below zero
// because an allocation can never exceed a record's remaining amount.

export const isActivePayment = (p) => p.status === 'completed';
export const isActiveAllocation = (a) => a.status === 'active';

export function allocatedByRecord(allocations) {
  const map = new Map();
  for (const a of allocations) {
    if (!isActiveAllocation(a)) continue;
    map.set(a.workRecordId, (map.get(a.workRecordId) || 0) + a.amountMinor);
  }
  return map;
}

export function allocatedByPayment(allocations) {
  const map = new Map();
  for (const a of allocations) {
    if (!isActiveAllocation(a)) continue;
    map.set(a.paymentId, (map.get(a.paymentId) || 0) + a.amountMinor);
  }
  return map;
}

export function recordOutstanding(record, allocatedMap) {
  if (!countsTowardTotals(record)) return 0;
  return Math.max(0, record.amountMinor - (allocatedMap.get(record.id) || 0));
}

/** Oldest first: work date, then creation time, then id — the FIFO order. */
export function fifoSort(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

/** Approved records with money still owed, oldest first, annotated with allocated/outstanding. */
export function unpaidRecords(records, allocations, { employeeId, currency } = {}) {
  const allocated = allocatedByRecord(allocations);
  return records
    .filter((r) => countsTowardTotals(r)
      && (!employeeId || r.employeeId === employeeId)
      && (!currency || r.currency === currency))
    .map((r) => {
      const allocatedMinor = allocated.get(r.id) || 0;
      return { ...r, allocatedMinor, outstandingMinor: Math.max(0, r.amountMinor - allocatedMinor) };
    })
    .filter((r) => r.outstandingMinor > 0)
    .sort(fifoSort);
}

/**
 * All-time financial position for one employee, in one currency.
 * creditMinor = payment money not attached to any work (e.g. after a work record was voided).
 */
export function employeeFinancials({ employeeId, records, payments, allocations, currency }) {
  const mine = (x) => x.employeeId === employeeId && (!currency || x.currency === currency);
  const approved = records.filter((r) => mine(r) && countsTowardTotals(r));
  const paid = payments.filter((p) => mine(p) && isActivePayment(p));
  const activePaymentIds = new Set(paid.map((p) => p.id));
  const allocs = allocations.filter((a) => isActiveAllocation(a) && activePaymentIds.has(a.paymentId));

  const earnedMinor = approved.reduce((s, r) => s + r.amountMinor, 0);
  const paidMinor = paid.reduce((s, p) => s + p.amountMinor, 0);
  const allocatedMinor = allocs.reduce((s, a) => s + a.amountMinor, 0);
  return {
    earnedMinor,
    paidMinor,
    allocatedMinor,
    outstandingMinor: Math.max(0, earnedMinor - allocatedMinor),
    creditMinor: Math.max(0, paidMinor - allocatedMinor),
  };
}

/**
 * Period figures. Earnings are dated by WORK date, payments by PAYMENT date.
 * These are deliberately independent: a period's payments are never subtracted from
 * that period's earnings to produce a fake "period balance".
 */
export function periodFinancials({ records, payments, range, employeeId, currency }) {
  const match = (x) => (!employeeId || x.employeeId === employeeId) && (!currency || x.currency === currency);
  const earningsMinor = records
    .filter((r) => match(r) && countsTowardTotals(r) && inRange(r.date, range))
    .reduce((s, r) => s + r.amountMinor, 0);
  const paymentsMinor = payments
    .filter((p) => match(p) && isActivePayment(p) && inRange(p.date, range))
    .reduce((s, p) => s + p.amountMinor, 0);
  return { earningsMinor, paymentsMinor };
}

/**
 * Plan a FIFO allocation of `amountMinor` across unpaid records (already sorted oldest first).
 * Returns the lines and any remainder that could not be placed.
 */
export function planFifoAllocation(unpaid, amountMinor) {
  let remaining = amountMinor;
  const lines = [];
  for (const r of unpaid) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, r.outstandingMinor);
    if (take > 0) {
      lines.push({ workRecordId: r.id, amountMinor: take });
      remaining -= take;
    }
  }
  return { lines, remainderMinor: remaining };
}

/**
 * Validate manual allocation lines for a payment.
 * `availableByRecord` = record outstanding + whatever THIS payment currently holds on it.
 */
export function validateManualAllocation(lines, { paymentAmountMinor, availableByRecord }) {
  const errors = {};
  let total = 0;
  for (const line of lines) {
    if (!Number.isSafeInteger(line.amountMinor) || line.amountMinor < 0) {
      errors[line.workRecordId] = 'Enter a valid amount';
      continue;
    }
    const available = availableByRecord.get(line.workRecordId);
    if (available === undefined) errors[line.workRecordId] = 'This work record cannot receive allocations';
    else if (line.amountMinor > available) errors[line.workRecordId] = 'More than the amount still owed on this record';
    total += line.amountMinor;
  }
  if (total > paymentAmountMinor) errors._total = 'Allocations exceed the payment amount';
  return { ok: Object.keys(errors).length === 0, errors, totalMinor: total };
}
