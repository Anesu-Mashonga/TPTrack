// Acceptance criteria from the specification, tested against the pure domain layer.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMinor, minorToInput } from '../money.js';
import { countWorkdays, employeeWorkdays, attendanceByBucket } from '../attendance.js';
import {
  employeeFinancials, periodFinancials, unpaidRecords, planFifoAllocation, validateManualAllocation,
} from '../finance.js';
import { hoursBetween } from '../dates.js';
import { validateWorkRecord, validatePayment } from '../validation.js';

const rec = (id, employeeId, date, amountMinor, status = 'approved', extra = {}) => ({
  id, employeeId, date, amountMinor, status, currency: 'USD', createdAt: `${date}T17:00:00.000Z`, ...extra,
});
const pay = (id, employeeId, date, amountMinor, status = 'completed') => ({
  id, employeeId, date, amountMinor, status, currency: 'USD', createdAt: `${date}T10:00:00.000Z`,
});
const alloc = (paymentId, workRecordId, amountMinor, status = 'active') => ({ paymentId, workRecordId, amountMinor, status });

test('money parsing is exact and rejects bad input', () => {
  assert.equal(toMinor('25', 'USD'), 2500);
  assert.equal(toMinor('25.5', 'USD'), 2550);
  assert.equal(toMinor('1,250.05', 'USD'), 125005);
  assert.equal(toMinor('0.1', 'USD') + toMinor('0.2', 'USD'), toMinor('0.3', 'USD'));
  assert.ok(Number.isNaN(toMinor('25.505', 'USD')));
  assert.ok(Number.isNaN(toMinor('-5', 'USD')));
  assert.ok(Number.isNaN(toMinor('abc', 'USD')));
  assert.equal(minorToInput(125005, 'USD'), '1250.05');
});

test('multiple approved records on one date count as one attendance day', () => {
  const records = [
    rec('a', 'E1', '2026-12-01', 1000),
    rec('b', 'E1', '2026-12-01', 1500),
    rec('c', 'E1', '2026-12-02', 2000),
    rec('d', 'E2', '2026-12-01', 2000),
  ];
  assert.equal(employeeWorkdays(records, 'E1', null), 2);
  assert.equal(countWorkdays(records, null), 3);
});

test('draft and voided records do not count toward attendance or earnings', () => {
  const records = [
    rec('a', 'E1', '2026-12-01', 1000),
    rec('b', 'E1', '2026-12-02', 1500, 'draft'),
    rec('c', 'E1', '2026-12-03', 2000, 'voided'),
  ];
  assert.equal(employeeWorkdays(records, 'E1', null), 1);
  const fin = employeeFinancials({ employeeId: 'E1', records, payments: [], allocations: [] });
  assert.equal(fin.earnedMinor, 1000);
});

test('monthly attendance counts distinct dates, not records', () => {
  const records = [
    rec('a', 'E1', '2026-11-30', 1000),
    rec('b', 'E1', '2026-12-01', 1000),
    rec('c', 'E1', '2026-12-01', 1000),
    rec('d', 'E2', '2026-12-01', 1000),
  ];
  const months = attendanceByBucket(records, null, 'month');
  const dec = months.find((m) => m.key === '2026-12');
  assert.equal(dec.records, 3);
  assert.equal(dec.workdays, 2);
  assert.equal(dec.employees, 2);
});

test('FIFO allocation pays oldest work first and supports partial payments', () => {
  const records = [
    rec('r2', 'E1', '2026-12-02', 2000),
    rec('r1', 'E1', '2026-12-01', 2000),
    rec('r3', 'E1', '2026-12-03', 2000),
  ];
  const unpaid = unpaidRecords(records, [], { employeeId: 'E1' });
  assert.deepEqual(unpaid.map((r) => r.id), ['r1', 'r2', 'r3']);
  const plan = planFifoAllocation(unpaid, 3000);
  assert.deepEqual(plan.lines, [
    { workRecordId: 'r1', amountMinor: 2000 },
    { workRecordId: 'r2', amountMinor: 1000 },
  ]);
  assert.equal(plan.remainderMinor, 0);
});

test('partial and multiple payments reduce the outstanding balance correctly', () => {
  const records = [rec('r1', 'E1', '2026-12-01', 2000), rec('r2', 'E1', '2026-12-02', 2000)];
  const payments = [pay('p1', 'E1', '2026-12-03', 1500), pay('p2', 'E1', '2026-12-04', 1000)];
  const allocations = [alloc('p1', 'r1', 1500), alloc('p2', 'r1', 500), alloc('p2', 'r2', 500)];
  const fin = employeeFinancials({ employeeId: 'E1', records, payments, allocations });
  assert.equal(fin.earnedMinor, 4000);
  assert.equal(fin.paidMinor, 2500);
  assert.equal(fin.outstandingMinor, 1500);
  const unpaid = unpaidRecords(records, allocations, { employeeId: 'E1' });
  assert.deepEqual(unpaid.map((r) => [r.id, r.outstandingMinor]), [['r2', 1500]]);
});

test('a voided payment (released allocations) restores the balance', () => {
  const records = [rec('r1', 'E1', '2026-12-01', 2000)];
  const payments = [pay('p1', 'E1', '2026-12-03', 2000, 'voided')];
  const allocations = [alloc('p1', 'r1', 2000, 'released')];
  const fin = employeeFinancials({ employeeId: 'E1', records, payments, allocations });
  assert.equal(fin.outstandingMinor, 2000);
  assert.equal(fin.paidMinor, 0);
});

test('balance never goes negative: allocations cannot exceed what a record still owes', () => {
  const available = new Map([['r1', 1000]]);
  const check = validateManualAllocation([{ workRecordId: 'r1', amountMinor: 1500 }], { paymentAmountMinor: 1500, availableByRecord: available });
  assert.equal(check.ok, false);
  const plan = planFifoAllocation([{ id: 'r1', outstandingMinor: 1000 }], 1500);
  assert.equal(plan.remainderMinor, 500);
});

test('period figures use work date for earnings and payment date for payments', () => {
  const records = [rec('r1', 'E1', '2026-11-28', 2000), rec('r2', 'E1', '2026-12-02', 3000)];
  const payments = [pay('p1', 'E1', '2026-12-01', 2000)];
  const dec = periodFinancials({ records, payments, range: { from: '2026-12-01', to: '2026-12-31' } });
  assert.equal(dec.earningsMinor, 3000);
  assert.equal(dec.paymentsMinor, 2000);
});

test('hours worked are calculated from start and end times', () => {
  assert.equal(hoursBetween('07:00', '16:30'), 9.5);
  assert.equal(hoursBetween('16:00', '07:00'), null);
  assert.equal(hoursBetween(null, '07:00'), null);
});

test('validation rejects future dates, zero amounts and bad times', () => {
  const bad = validateWorkRecord({ employeeId: 'E1', date: '2999-01-01', location: 'Site', description: 'Work', amount: '0', startTime: '10:00', endTime: '09:00' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.date && bad.errors.amount && bad.errors.endTime);
  const badPay = validatePayment({ employeeId: 'E1', date: '2026-01-01', amount: '10.999', method: 'cash' });
  assert.ok(badPay.errors.amount);
});
