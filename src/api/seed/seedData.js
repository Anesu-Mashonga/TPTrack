// DEVELOPMENT SEED DATA — demonstration records only.
// Every seeded business record carries `isSeed: true` so it can be told apart from
// real records, and Settings › Data lets the owner remove all of it in one step.

import { hashPassword } from '../crypto.js';
import { dayjs, ISO_DATE, hoursBetween } from '@/domain/dates.js';
import { planFifoAllocation, unpaidRecords } from '@/domain/finance.js';

export const SCHEMA_VERSION = 1;

export const DEMO_ACCOUNTS = [
  { name: 'Site Administrator', email: 'admin@tptrack.app', password: 'Survey2026', role: 'admin' },
  { name: 'Office Viewer', email: 'viewer@tptrack.app', password: 'Viewer2026', role: 'viewer' },
];

export const DEFAULT_SETTINGS = {
  businessName: 'Trigpoint Land Surveys',
  contactPhone: '+263 77 412 0098',
  contactEmail: 'office@trigpoint.example',
  address: '14 Baines Avenue, Harare',
  currency: 'USD',
  dateFormat: 'DD MMM YYYY',
  timeFormat: '24h',
  defaultReportPeriod: 'this_month',
  weekStartsOn: 'monday',
};

// Deterministic PRNG so the demo looks the same on every reset.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EMPLOYEES = [
  ['Tendai', 'Moyo', 'Total station operator', 'contract', 3500, 0.92, 'male', '1991-04-12'],
  ['Farai', 'Ncube', 'Survey assistant', 'casual', 2500, 0.85, 'male', '1997-09-03'],
  ['Rumbidzai', 'Dube', 'GNSS field technician', 'contract', 3000, 0.88, 'female', '1994-01-27'],
  ['Kudakwashe', 'Sibanda', 'Chainman', 'casual', 2000, 0.78, 'male', '1999-06-18'],
  ['Nyasha', 'Mlambo', 'Beacon builder', 'casual', 2200, 0.7, 'female', '1996-11-09'],
  ['Takudzwa', 'Banda', 'Driver / field assistant', 'permanent', 2800, 0.9, 'male', '1988-02-21'],
  ['Blessing', 'Mutasa', 'Staff holder', 'casual', 1800, 0.65, 'male', '2001-08-30'],
  ['Chipo', 'Mhlanga', 'Survey assistant', 'casual', 2500, 0.8, 'female', '1995-05-14'],
];

const PROJECTS = [
  ['Borrowdale Brooke stand pegging', 'Brookside Developers', 'Borrowdale Brooke, Harare', 'active', -70, 20],
  ['Ruwa residential subdivision', 'Ruwa Local Board', 'Ruwa Extension, Ruwa', 'active', -55, 45],
  ['Norton farm boundary resurvey', 'M. Chidziva (private)', 'Plot 18, Norton', 'active', -25, 15],
  ['Mt Hampden topographic survey', 'Hampden Logistics Park', 'Mount Hampden', 'completed', -80, -30],
  ['Chitungwiza road reserve setting-out', 'Chitungwiza Municipality', 'Unit L, Chitungwiza', 'archived', -200, -150],
];

const TASKS = {
  0: ['Pegging residential stands', 'Beacon placement and verification', 'Stand corner setting-out'],
  1: ['Subdivision traverse', 'Pegging road centrelines', 'Control point observation'],
  2: ['Boundary beacon search', 'Boundary traverse', 'Re-establishing missing beacons'],
  3: ['Topographic detail pickup', 'Spot heights and contours'],
};

const ONE_OFF = [
  ['Beacon pointing for property sale', 'Mabelreign, Harare', 'Private client'],
  ['Site visit and reconnaissance', 'Mazowe', ''],
  ['Equipment cleaning and calibration', 'Office yard, Harare', ''],
];

const METHODS = ['cash', 'cash', 'mobile_money', 'bank_transfer', 'mobile_money'];

/** Builds employees, projects, work, payments and allocations relative to `today`. */
export function buildSeedBusinessData(today = dayjs()) {
  const rand = mulberry32(20261217);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const fmt = (d) => d.format(ISO_DATE);
  const counters = { employee: 0, project: 0, work: 0, payment: 0, allocation: 0, batch: 0 };
  const id = (counter, prefix, pad) => `${prefix}-${String(++counters[counter]).padStart(pad, '0')}`;
  const stamp = (dateStr, h = 17, m = 0) => dayjs(`${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).toISOString();
  const ADMIN = 'USR-0001';
  const currency = DEFAULT_SETTINGS.currency;

  const employees = EMPLOYEES.map(([firstName, lastName, occupation, employmentType, rate, reliability, gender, dob], i) => {
    const joined = today.subtract(120 + i * 47, 'day');
    const inactive = i === 6;
    return {
      id: id('employee', 'EMP', 4),
      firstName,
      lastName,
      nationalId: `${63 + i}-${String(1000000 + Math.floor(rand() * 8999999))}-${'ABCDEFGHJK'[i]}-${String(10 + i)}`,
      dateOfBirth: dob,
      gender,
      phone: `+263 77 ${String(100 + Math.floor(rand() * 899))} ${String(1000 + Math.floor(rand() * 8999))}`,
      altPhone: i % 3 === 0 ? `+263 71 ${String(100 + Math.floor(rand() * 899))} ${String(1000 + Math.floor(rand() * 8999))}` : '',
      address: pick(['Glen View 3, Harare', 'Budiriro 5, Harare', 'Epworth, Harare', 'Ruwa Zimre Park', 'Kuwadzana 4, Harare', 'Norton Katanga']),
      emergencyName: i % 2 === 0 ? pick(['Grace Moyo', 'Peter Ncube', 'Martha Dube', 'Joseph Banda']) : '',
      emergencyPhone: i % 2 === 0 ? `+263 78 ${String(100 + Math.floor(rand() * 899))} ${String(1000 + Math.floor(rand() * 8999))}` : '',
      dateJoined: fmt(joined),
      employmentType,
      occupation,
      status: inactive ? 'inactive' : 'active',
      notes: inactive ? 'Moved to Bulawayo. Final balance settled.' : '',
      createdAt: stamp(fmt(joined), 9),
      updatedAt: stamp(fmt(joined), 9),
      isSeed: true,
      _rate: rate,
      _reliability: reliability,
      _leftOn: inactive ? fmt(today.subtract(30, 'day')) : null,
    };
  });

  const projects = PROJECTS.map(([name, clientName, siteLocation, status, startOffset, endOffset]) => {
    const start = today.add(startOffset, 'day');
    const end = today.add(endOffset, 'day');
    return {
      id: `PRJ-${start.format('YYYY')}-${String(++counters.project).padStart(3, '0')}`,
      name,
      clientName,
      siteLocation,
      description: `${name} for ${clientName}.`,
      startDate: fmt(start),
      expectedEndDate: fmt(end),
      actualEndDate: status === 'active' ? null : fmt(end),
      status,
      notes: '',
      createdAt: stamp(fmt(start), 8),
      updatedAt: stamp(fmt(start), 8),
      isSeed: true,
    };
  });

  const workRecords = [];
  const payments = [];
  const allocations = [];

  const firstDay = today.subtract(75, 'day');
  for (let d = firstDay; !d.isAfter(today, 'day'); d = d.add(1, 'day')) {
    const date = fmt(d);
    const dow = d.day(); // 0 Sunday
    const ageDays = today.diff(d, 'day');

    // Payday: Saturday mornings, for work up to the previous day. Skip the most recent fortnight
    // partially so that realistic outstanding balances exist.
    if (dow === 6 && ageDays > 0) {
      for (const emp of employees) {
        const unpaid = unpaidRecords(workRecords, allocations, { employeeId: emp.id })
          .filter((r) => r.date < date);
        const owed = unpaid.reduce((s, r) => s + r.outstandingMinor, 0);
        if (owed <= 0) continue;
        const roll = rand();
        if (ageDays < 12 && roll < 0.6) continue;
        let amount = owed;
        if (roll > 0.72) amount = Math.max(1000, Math.floor((owed * 0.6) / 1000) * 1000);
        if (amount > owed) amount = owed;
        const payment = {
          id: id('payment', 'PAY', 6),
          employeeId: emp.id,
          date,
          amountMinor: amount,
          currency,
          method: pick(METHODS),
          transactionRef: '',
          notes: amount < owed ? 'Part payment — balance carried forward' : 'Weekly settlement',
          status: 'completed',
          createdBy: ADMIN,
          createdAt: stamp(date, 10, Math.floor(rand() * 59)),
          isSeed: true,
        };
        if (payment.method !== 'cash') payment.transactionRef = `TX${Math.floor(10000000 + rand() * 89999999)}`;
        payments.push(payment);
        const plan = planFifoAllocation(unpaid, amount);
        for (const line of plan.lines) {
          allocations.push({
            id: id('allocation', 'ALC', 7),
            paymentId: payment.id,
            workRecordId: line.workRecordId,
            employeeId: emp.id,
            amountMinor: line.amountMinor,
            status: 'active',
            method: 'fifo',
            createdAt: payment.createdAt,
            isSeed: true,
          });
        }
      }
    }

    if (dow === 0) continue; // no Sunday work
    if (dow === 6 && rand() < 0.6) continue; // occasional Saturday work

    const activeProjects = projects.filter((p) => p.startDate <= date && (p.actualEndDate || p.expectedEndDate) >= date);
    const dayProjects = activeProjects.length ? [pick(activeProjects), pick(activeProjects)] : [];
    const batch = `BAT-${String(++counters.batch).padStart(5, '0')}`;

    employees.forEach((emp, idx) => {
      if (emp.dateJoined > date) return;
      if (emp._leftOn && date > emp._leftOn) return;
      if (rand() > emp._reliability) return;

      const oneOff = !dayProjects.length || rand() < 0.07;
      const project = oneOff ? null : dayProjects[idx % 2];
      const split = !oneOff && rand() < 0.05; // two assignments in one day
      const pieces = split ? 2 : 1;

      for (let k = 0; k < pieces; k += 1) {
        const projIndex = project ? projects.indexOf(project) : -1;
        const [desc, loc, client] = oneOff
          ? pick(ONE_OFF)
          : [pick(TASKS[projIndex] || TASKS[0]), project.siteLocation, project.clientName];
        const amount = split ? Math.round(emp._rate / 2 / 100) * 100 : emp._rate + (rand() < 0.1 ? 500 : 0);
        const start = split ? (k === 0 ? '07:00' : '12:30') : rand() < 0.7 ? '07:00' : null;
        const end = split ? (k === 0 ? '12:00' : '16:30') : start ? pick(['16:00', '16:30', '17:00']) : null;

        let status = 'approved';
        let voidReason = null;
        if (ageDays <= 1 && rand() < 0.5) status = 'draft';
        if (ageDays > 3 && rand() < 0.012) {
          status = 'voided';
          voidReason = 'Captured against the wrong employee';
        }
        workRecords.push({
          id: id('work', 'WR', 6),
          employeeId: emp.id,
          date,
          projectId: project?.id ?? null,
          clientName: client,
          location: loc,
          description: desc,
          amountMinor: amount,
          currency,
          startTime: start,
          endTime: end,
          hoursWorked: hoursBetween(start, end),
          notes: '',
          status,
          voidReason,
          batchId: project ? batch : null,
          createdBy: ADMIN,
          createdAt: stamp(date, 17, 5 + idx * 2 + k),
          updatedAt: stamp(date, 17, 5 + idx * 2 + k),
          isSeed: true,
        });
      }
    });
  }

  // One voided payment so the reversal workflow is visible in the demo.
  const voidable = payments.find((p) => p.method === 'mobile_money' && today.diff(dayjs(p.date), 'day') > 30);
  if (voidable) {
    voidable.status = 'voided';
    voidable.voidReason = 'Mobile money transfer reversed by provider';
    voidable.voidedAt = dayjs(voidable.createdAt).add(1, 'hour').toISOString();
    voidable.voidedBy = ADMIN;
    for (const a of allocations) {
      if (a.paymentId === voidable.id) {
        a.status = 'released';
        a.releasedAt = voidable.voidedAt;
        a.releaseReason = 'Payment voided';
      }
    }
  }

  for (const e of employees) {
    delete e._rate;
    delete e._reliability;
    delete e._leftOn;
  }

  return { employees, projects, workRecords, payments, allocations, counters };
}

/** Full initial database: accounts, settings and seed business data. */
export async function buildInitialState() {
  const now = new Date().toISOString();
  const users = [];
  for (const [i, acc] of DEMO_ACCOUNTS.entries()) {
    users.push({
      id: `USR-${String(i + 1).padStart(4, '0')}`,
      name: acc.name,
      email: acc.email,
      role: acc.role,
      status: 'active',
      password: await hashPassword(acc.password),
      createdAt: now,
      lastLoginAt: null,
    });
  }
  const business = buildSeedBusinessData();
  return {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
      seededAt: now,
      counters: { ...business.counters, user: users.length, audit: 1 },
    },
    settings: { ...DEFAULT_SETTINGS },
    users,
    sessions: [],
    loginAttempts: {},
    idempotency: {},
    employees: business.employees,
    projects: business.projects,
    workRecords: business.workRecords,
    payments: business.payments,
    allocations: business.allocations,
    auditLogs: [
      {
        id: 'AUD-0000001',
        at: now,
        userId: null,
        userName: 'System',
        action: 'data.seed',
        entityType: 'system',
        entityId: '-',
        summary: 'Demonstration data loaded',
        before: null,
        after: null,
      },
    ],
  };
}
