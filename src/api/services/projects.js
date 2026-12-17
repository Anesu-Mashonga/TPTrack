import { read, transaction } from '../db.js';
import { invalid, notFound, conflict } from '../errors.js';
import { endpoint, authorize, audit, diff, matchesSearch, fullName } from '../server.js';
import { validateProject } from '@/domain/validation.js';
import { countWorkdays, attendanceByEmployee } from '@/domain/attendance.js';
import { allocatedByRecord } from '@/domain/finance.js';
import { dayjs, nowISO } from '@/domain/dates.js';

const FIELDS = ['name', 'clientName', 'siteLocation', 'description', 'startDate', 'expectedEndDate', 'actualEndDate', 'status', 'notes'];

function stats(s, projectId, range) {
  const records = s.workRecords.filter((r) => r.projectId === projectId);
  const approved = records.filter((r) => r.status === 'approved' && (!range?.from || r.date >= range.from) && (!range?.to || r.date <= range.to));
  return {
    labourCostMinor: approved.reduce((t, r) => t + r.amountMinor, 0),
    workdays: countWorkdays(records, range),
    employeeCount: new Set(approved.map((r) => r.employeeId)).size,
    recordCount: approved.length,
    lastActivity: approved.reduce((m, r) => (!m || r.date > m ? r.date : m), null),
  };
}

export const listProjects = endpoint(async ({ search = '', status = 'all' } = {}) => {
  authorize('projects:read');
  return read((s) => s.projects
    .filter((p) => (status === 'all' || p.status === status)
      && matchesSearch(search, p.id, p.name, p.clientName, p.siteLocation))
    .map((p) => ({ ...p, ...stats(s, p.id), currency: s.settings.currency })));
});

export const listProjectOptions = endpoint(async () => {
  authorize('projects:read');
  return read((s) => s.projects
    .filter((p) => p.status !== 'archived')
    .map((p) => ({ id: p.id, name: p.name, clientName: p.clientName, siteLocation: p.siteLocation, status: p.status }))
    .sort((a, b) => a.name.localeCompare(b.name)));
}, { minDelay: 60, jitter: 80 });

export const getProject = endpoint(async (id) => {
  authorize('projects:read');
  return read((s) => {
    const p = s.projects.find((x) => x.id === id);
    if (!p) throw notFound('Project');
    const employees = new Map(s.employees.map((e) => [e.id, e]));
    const allocated = allocatedByRecord(s.allocations);
    const records = s.workRecords
      .filter((r) => r.projectId === id)
      .map((r) => ({
        ...r,
        employeeName: fullName(employees.get(r.employeeId)),
        outstandingMinor: r.status === 'approved' ? r.amountMinor - (allocated.get(r.id) || 0) : 0,
      }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const perEmployee = [...attendanceByEmployee(records, null).values()].map((row) => {
      const e = employees.get(row.employeeId);
      return { ...row, id: row.employeeId, employeeName: fullName(e), occupation: e?.occupation, status: e?.status };
    });
    return { project: p, stats: stats(s, id), employees: perEmployee, workRecords: records, currency: s.settings.currency };
  });
});

function makeReference(d, startDate) {
  d.meta.counters.project = (d.meta.counters.project || 0) + 1;
  const year = dayjs(startDate || undefined).format('YYYY');
  return `PRJ-${year}-${String(d.meta.counters.project).padStart(3, '0')}`;
}

export const createProject = endpoint(async (input) => {
  const user = authorize('projects:write');
  const { ok, errors, value } = validateProject(input);
  if (!ok) throw invalid(errors);
  return transaction((d) => {
    if (d.projects.some((p) => p.name.toLowerCase() === value.name.toLowerCase() && p.status !== 'archived')) {
      throw invalid({ name: 'An open project with this name already exists' });
    }
    const project = { id: makeReference(d, value.startDate), ...value, createdAt: nowISO(), updatedAt: nowISO() };
    d.projects.push(project);
    audit(d, { user, action: 'project.create', entityType: 'project', entityId: project.id, summary: `Created project ${project.name}`, after: value });
    return project;
  });
});

export const updateProject = endpoint(async (id, input) => {
  const user = authorize('projects:write');
  const { ok, errors, value } = validateProject(input);
  if (!ok) throw invalid(errors);
  return transaction((d) => {
    const p = d.projects.find((x) => x.id === id);
    if (!p) throw notFound('Project');
    const change = diff(p, value, FIELDS);
    if (!change.changed.length) return p;
    Object.assign(p, value, { updatedAt: nowISO() });
    audit(d, {
      user,
      action: change.changed.includes('status') ? 'project.status' : 'project.update',
      entityType: 'project',
      entityId: id,
      summary: `Updated ${p.name} (${change.changed.join(', ')})`,
      before: change.before,
      after: change.after,
    });
    return p;
  });
});

export const deleteProject = endpoint(async (id) => {
  const user = authorize('projects:write');
  return transaction((d) => {
    const p = d.projects.find((x) => x.id === id);
    if (!p) throw notFound('Project');
    if (d.workRecords.some((r) => r.projectId === id)) {
      throw conflict(`${p.name} has work records and cannot be deleted. Archive it instead.`, 'HAS_HISTORY');
    }
    d.projects = d.projects.filter((x) => x.id !== id);
    audit(d, { user, action: 'project.delete', entityType: 'project', entityId: id, summary: `Deleted project ${p.name} (no history)`, before: p });
    return true;
  });
});
