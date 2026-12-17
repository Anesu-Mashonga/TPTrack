// Shared financial helpers used by several services. They operate on a state snapshot
// (inside read()) or a transaction draft (inside transaction()).

import { nextId } from '../db.js';
import { audit } from '../server.js';
import {
  employeeFinancials, unpaidRecords, planFifoAllocation, allocatedByPayment, isActivePayment,
} from '@/domain/finance.js';
import { employeeWorkdays } from '@/domain/attendance.js';
import { nowISO } from '@/domain/dates.js';

export function financialsFor(s, employeeId, currency) {
  return employeeFinancials({
    employeeId,
    records: s.workRecords,
    payments: s.payments,
    allocations: s.allocations,
    currency,
  });
}

export function lastWorkedOn(s, employeeId) {
  let last = null;
  for (const r of s.workRecords) {
    if (r.employeeId === employeeId && r.status === 'approved' && (!last || r.date > last)) last = r.date;
  }
  return last;
}

export function totalWorkdays(s, employeeId, range) {
  return employeeWorkdays(s.workRecords, employeeId, range);
}

export function addAllocation(draft, { paymentId, workRecordId, employeeId, amountMinor, method }) {
  const a = {
    id: nextId(draft, 'allocation', 'ALC', 7),
    paymentId,
    workRecordId,
    employeeId,
    amountMinor,
    status: 'active',
    method,
    createdAt: nowISO(),
  };
  draft.allocations.push(a);
  return a;
}

/** Mark matching active allocations as released (never deleted, so history is kept). */
export function releaseAllocations(draft, predicate, reason) {
  const released = [];
  for (const a of draft.allocations) {
    if (a.status === 'active' && predicate(a)) {
      a.status = 'released';
      a.releasedAt = nowISO();
      a.releaseReason = reason;
      released.push(a);
    }
  }
  return released;
}

/**
 * Apply unallocated payment money (credit) to the employee's oldest unpaid approved work.
 * Happens after a voided work record frees money or when new work is approved.
 */
export function applyCredit(draft, employeeId, currency, user) {
  const byPayment = allocatedByPayment(draft.allocations);
  const withCredit = draft.payments
    .filter((p) => p.employeeId === employeeId && p.currency === currency && isActivePayment(p))
    .map((p) => ({ p, free: p.amountMinor - (byPayment.get(p.id) || 0) }))
    .filter((x) => x.free > 0)
    .sort((a, b) => (a.p.date < b.p.date ? -1 : a.p.date > b.p.date ? 1 : a.p.createdAt < b.p.createdAt ? -1 : 1));

  let applied = 0;
  for (const { p, free } of withCredit) {
    const unpaid = unpaidRecords(draft.workRecords, draft.allocations, { employeeId, currency });
    if (!unpaid.length) break;
    const plan = planFifoAllocation(unpaid, free);
    for (const line of plan.lines) {
      addAllocation(draft, { paymentId: p.id, workRecordId: line.workRecordId, employeeId, amountMinor: line.amountMinor, method: 'credit' });
      applied += line.amountMinor;
    }
    if (plan.lines.length) {
      audit(draft, {
        user,
        action: 'payment.allocate',
        entityType: 'payment',
        entityId: p.id,
        summary: `Unallocated credit applied to ${plan.lines.length} work record(s)`,
        after: { lines: plan.lines },
      });
    }
  }
  return applied;
}
