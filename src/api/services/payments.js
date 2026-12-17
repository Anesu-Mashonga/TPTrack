import { read, transaction, nextId } from '../db.js';
import { invalid, notFound, conflict } from '../errors.js';
import { endpoint, authorize, audit, matchesSearch, fullName, idempotent } from '../server.js';
import { validatePayment } from '@/domain/validation.js';
import {
  unpaidRecords, planFifoAllocation, allocatedByPayment, validateManualAllocation,
} from '@/domain/finance.js';
import { inRange, nowISO } from '@/domain/dates.js';
import { formatMoney } from '@/domain/money.js';
import { financialsFor, addAllocation, releaseAllocations } from './ledger.js';

function decorate(s, payments) {
  const employees = new Map(s.employees.map((e) => [e.id, e]));
  const users = new Map(s.users.map((u) => [u.id, u]));
  const allocated = allocatedByPayment(s.allocations);
  return payments.map((p) => {
    const a = p.status === 'completed' ? allocated.get(p.id) || 0 : 0;
    return {
      ...p,
      employeeName: fullName(employees.get(p.employeeId)),
      createdByName: users.get(p.createdBy)?.name ?? '—',
      allocatedMinor: a,
      unallocatedMinor: p.status === 'completed' ? p.amountMinor - a : 0,
    };
  });
}

export const listPayments = endpoint(async (filters = {}) => {
  authorize('payments:read');
  const { search = '', employeeId, method = 'all', status = 'all', from, to } = filters;
  return read((s) => decorate(s, s.payments.filter((p) => (!employeeId || p.employeeId === employeeId)
    && (method === 'all' || p.method === method)
    && (status === 'all' || p.status === status)
    && inRange(p.date, { from, to })))
    .filter((p) => matchesSearch(search, p.id, p.employeeName, p.transactionRef, p.notes))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1)));
});

/** Balance + unpaid work for the payment form (FIFO preview is computed with the same domain fn). */
export const getEmployeeBalance = endpoint(async (employeeId) => {
  authorize('payments:read');
  return read((s) => {
    const e = s.employees.find((x) => x.id === employeeId);
    if (!e) throw notFound('Employee');
    const currency = s.settings.currency;
    const projects = new Map(s.projects.map((p) => [p.id, p.name]));
    return {
      employeeId,
      currency,
      financials: financialsFor(s, employeeId, currency),
      unpaid: unpaidRecords(s.workRecords, s.allocations, { employeeId, currency })
        .map((r) => ({ ...r, projectName: projects.get(r.projectId) ?? null })),
    };
  });
}, { minDelay: 80, jitter: 80 });

export const getPayment = endpoint(async (id) => {
  authorize('payments:read');
  return read((s) => {
    const p = s.payments.find((x) => x.id === id);
    if (!p) throw notFound('Payment');
    const [payment] = decorate(s, [p]);
    const records = new Map(s.workRecords.map((r) => [r.id, r]));
    const projects = new Map(s.projects.map((x) => [x.id, x.name]));
    const allocations = s.allocations
      .filter((a) => a.paymentId === id)
      .map((a) => {
        const r = records.get(a.workRecordId);
        return { ...a, workDate: r?.date, description: r?.description, location: r?.location, projectName: projects.get(r?.projectId) ?? null, recordAmountMinor: r?.amountMinor, recordStatus: r?.status };
      })
      .sort((a, b) => (a.status === b.status ? (a.workDate < b.workDate ? -1 : 1) : a.status === 'active' ? -1 : 1));
    const history = s.auditLogs.filter((l) => l.entityType === 'payment' && l.entityId === id).reverse();
    return { payment, allocations, history };
  });
});

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Record a payment and allocate it FIFO against the oldest unpaid approved work.
 * Guards: amount cannot exceed the outstanding balance (balance never goes negative),
 * idempotency key replays double submits, and a near-identical payment recorded in the
 * last 10 minutes needs explicit confirmation.
 */
export const createPayment = endpoint(async (input, { idempotencyKey, confirmDuplicate = false } = {}) => {
  const user = authorize('payments:write');
  const currency = read((s) => s.settings.currency);
  const { ok, errors, value } = validatePayment(input, { currency });
  if (!ok) throw invalid(errors);

  return transaction((d) => idempotent(d, idempotencyKey, () => {
    const emp = d.employees.find((e) => e.id === value.employeeId);
    if (!emp) throw invalid({ employeeId: 'Employee not found' });

    const fin = financialsFor(d, emp.id, value.currency);
    if (fin.outstandingMinor <= 0) throw invalid({ amount: `${fullName(emp)} has no outstanding balance.` });
    if (value.amountMinor > fin.outstandingMinor) {
      throw invalid({ amount: `Exceeds the outstanding balance of ${formatMoney(fin.outstandingMinor, value.currency)}.` });
    }

    if (!confirmDuplicate) {
      const recent = d.payments.find((p) => p.employeeId === emp.id && p.status === 'completed'
        && p.amountMinor === value.amountMinor && p.date === value.date
        && Date.now() - new Date(p.createdAt).getTime() < DUPLICATE_WINDOW_MS);
      if (recent) {
        throw conflict(`A payment of the same amount for ${fullName(emp)} was recorded a few minutes ago (${recent.id}).`, 'POSSIBLE_DUPLICATE', { paymentId: recent.id });
      }
    }

    const payment = {
      id: nextId(d, 'payment', 'PAY', 6),
      ...value,
      status: 'completed',
      createdBy: user.id,
      createdAt: nowISO(),
    };
    d.payments.push(payment);

    const unpaid = unpaidRecords(d.workRecords, d.allocations, { employeeId: emp.id, currency: value.currency });
    const plan = planFifoAllocation(unpaid, value.amountMinor);
    for (const line of plan.lines) {
      addAllocation(d, { paymentId: payment.id, workRecordId: line.workRecordId, employeeId: emp.id, amountMinor: line.amountMinor, method: 'fifo' });
    }
    audit(d, {
      user,
      action: 'payment.create',
      entityType: 'payment',
      entityId: payment.id,
      summary: `Paid ${fullName(emp)} ${formatMoney(payment.amountMinor, payment.currency)} (${payment.method.replace('_', ' ')})`,
      after: { ...value, allocations: plan.lines },
    });
    return { id: payment.id, employeeName: fullName(emp), allocatedLines: plan.lines.length };
  }));
}, { minDelay: 300 });

/** Void (reverse) a payment: it stays in history, its allocations are released, balance is restored. */
export const voidPayment = endpoint(async (id, reason) => {
  const user = authorize('payments:write');
  if (!reason || reason.trim().length < 3) throw invalid({ reason: 'Give a short reason for voiding' });
  return transaction((d) => {
    const p = d.payments.find((x) => x.id === id);
    if (!p) throw notFound('Payment');
    if (p.status === 'voided') throw conflict('This payment is already voided.');
    p.status = 'voided';
    p.voidReason = reason.trim();
    p.voidedAt = nowISO();
    p.voidedBy = user.id;
    const released = releaseAllocations(d, (a) => a.paymentId === id, `Payment ${id} voided`);
    const emp = d.employees.find((e) => e.id === p.employeeId);
    audit(d, {
      user,
      action: 'payment.void',
      entityType: 'payment',
      entityId: id,
      summary: `Voided payment of ${formatMoney(p.amountMinor, p.currency)} to ${fullName(emp)}: ${p.voidReason}`,
      before: { status: 'completed' },
      after: { status: 'voided', voidReason: p.voidReason, releasedAllocations: released.length },
    });
    return { restoredMinor: released.reduce((t, a) => t + a.amountMinor, 0) };
  });
});

/** Manually re-allocate a payment across the employee's unpaid work records. */
export const reallocatePayment = endpoint(async (id, lines) => {
  const user = authorize('payments:write');
  return transaction((d) => {
    const p = d.payments.find((x) => x.id === id);
    if (!p) throw notFound('Payment');
    if (p.status !== 'completed') throw conflict('Only completed payments can be re-allocated.');

    const current = d.allocations.filter((a) => a.paymentId === id && a.status === 'active');
    const currentByRecord = new Map(current.map((a) => [a.workRecordId, a.amountMinor]));
    // What each record could take if this payment's own allocations were removed first.
    const unpaid = unpaidRecords(d.workRecords, d.allocations, { employeeId: p.employeeId, currency: p.currency });
    const available = new Map(unpaid.map((r) => [r.id, r.outstandingMinor]));
    for (const [rid, amt] of currentByRecord) available.set(rid, (available.get(rid) || 0) + amt);

    const cleaned = lines.filter((l) => l.amountMinor > 0);
    const check = validateManualAllocation(cleaned, { paymentAmountMinor: p.amountMinor, availableByRecord: available });
    if (!check.ok) throw invalid(check.errors, check.errors._total || 'Some allocation amounts are not valid');

    releaseAllocations(d, (a) => a.paymentId === id, 'Manual re-allocation');
    for (const line of cleaned) {
      addAllocation(d, { paymentId: id, workRecordId: line.workRecordId, employeeId: p.employeeId, amountMinor: line.amountMinor, method: 'manual' });
    }
    audit(d, {
      user,
      action: 'payment.reallocate',
      entityType: 'payment',
      entityId: id,
      summary: `Manually re-allocated ${p.id} across ${cleaned.length} work record(s)`,
      before: { lines: current.map((a) => ({ workRecordId: a.workRecordId, amountMinor: a.amountMinor })) },
      after: { lines: cleaned },
    });
    return { unallocatedMinor: p.amountMinor - check.totalMinor };
  });
});
