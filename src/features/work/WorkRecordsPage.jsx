import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Tab, Tabs, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import { workApi, reportsApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import FilterBar from '@/components/common/FilterBar';
import PeriodSelect from '@/components/common/PeriodSelect';
import SelectField from '@/components/common/SelectField';
import EntityAutocomplete from '@/components/common/EntityAutocomplete';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import Money from '@/components/common/Money';
import ErrorState from '@/components/common/ErrorState';
import { useApi, useMutation } from '@/hooks/useApi';
import { useDebounced } from '@/hooks/useDebounced';
import { usePeriod } from '@/hooks/usePeriod';
import { useEmployeeOptions, useProjectOptions, useWorkSuggestions } from '@/hooks/useLookups';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useAuth } from '@/context/AuthContext';
import { WORK_STATUSES } from '@/domain/constants';
import { makePeriod } from '@/domain/dates';
import { countWorkdays } from '@/domain/attendance';
import './WorkRecordsPage.scss';

function AttendanceSummary({ filters }) {
  const [granularity, setGranularity] = useState('day');
  const { formatMoney } = useSettings();
  const q = useApi(() => reportsApi.runReport('attendance-periodic', { ...filters, granularity }), [JSON.stringify(filters), granularity]);
  const columns = useMemo(() => (q.data?.columns ?? []).map((c) => ({
    id: c.id,
    label: c.label,
    align: c.type === 'money' || c.type === 'number' ? 'right' : undefined,
    render: c.type === 'money' ? (r) => formatMoney(r[c.id]) : undefined,
    mobile: c.id === 'period' ? 'title' : c.id === 'employees' ? 'end' : c.id === 'workdays' || c.id === 'earnings' ? 'meta' : 'hidden',
  })).map((c) => (c.id === 'employees' ? { ...c, render: (r) => <span className="num">{r.employees} present</span> } : c.id === 'workdays' ? { ...c, render: (r) => <span className="num">{r.workdays} workdays</span> } : c)), [q.data, formatMoney]);

  return (
    <>
      <div className="work-page__summary-bar">
        <ToggleButtonGroup size="small" exclusive value={granularity} onChange={(_, v) => v && setGranularity(v)} aria-label="Group by">
          <ToggleButton value="day">Daily</ToggleButton>
          <ToggleButton value="week">Weekly</ToggleButton>
          <ToggleButton value="month">Monthly</ToggleButton>
        </ToggleButtonGroup>
        {q.data && (
          <Typography variant="body2" className="text-muted">
            {q.data.summary.map((s) => `${s.label}: ${s.type === 'money' ? formatMoney(s.value) : s.value}`).join(' · ')}
          </Typography>
        )}
      </div>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
        <DataTable
          columns={columns}
          rows={q.data?.rows}
          loading={q.loading}
          emptyTitle="No approved work in this period"
          emptyMessage="Attendance counts approved records only; several records on one date count as one day."
          ariaLabel="Attendance summary"
        />
      )}
      <Typography variant="caption" className="text-muted" component="p" sx={{ mt: 1 }}>
        Only approved records count. An employee with several records on the same date counts as one workday.
      </Typography>
    </>
  );
}

export default function WorkRecordsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { formatDate, formatTime } = useSettings();
  const quick = useQuickActions();
  const notify = useNotify();
  const confirm = useConfirm();
  const { can } = useAuth();
  const canWrite = can('work:write');

  const [tab, setTab] = useState(params.get('tab') === 'attendance' ? 'attendance' : 'records');
  const [search, setSearch] = useState('');
  const [period, setPeriod] = usePeriod('work', 'last_30');
  const [status, setStatus] = useState(params.get('status') || 'all');
  const [employeeId, setEmployeeId] = useState(params.get('employeeId') || '');
  const [projectId, setProjectId] = useState(params.get('projectId') || '');
  const [location, setLocation] = useState('');
  const [selected, setSelected] = useState([]);
  const debounced = useDebounced(search);

  // Deep links such as /work?period=today from the dashboard.
  const urlPeriod = params.get('period');
  useEffect(() => {
    if (!urlPeriod) return;
    setPeriod(makePeriod(urlPeriod));
    const next = new URLSearchParams(params);
    next.delete('period');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlPeriod]);

  const employees = useEmployeeOptions({ includeInactive: true });
  const projects = useProjectOptions();
  const suggestions = useWorkSuggestions();

  const filters = { search: debounced, employeeId, projectId, location, status, from: period.from, to: period.to };
  const q = useApi(() => workApi.listWorkRecords(filters), [JSON.stringify(filters)]);
  const rows = q.data;

  const activeCount = [status !== 'all', employeeId, projectId, location].filter(Boolean).length;
  const clear = () => {
    setStatus('all');
    setEmployeeId('');
    setProjectId('');
    setLocation('');
    setParams({}, { replace: true });
  };

  const totals = useMemo(() => {
    if (!rows) return null;
    const approved = rows.filter((r) => r.status === 'approved');
    return {
      count: rows.length,
      workdays: countWorkdays(rows, null),
      earned: approved.reduce((t, r) => t + r.amountMinor, 0),
      owed: approved.reduce((t, r) => t + r.outstandingMinor, 0),
      drafts: rows.filter((r) => r.status === 'draft').length,
    };
  }, [rows]);

  const [approve, approving] = useMutation(async (ids) => {
    const ok = await confirm({
      title: `Approve ${ids.length} record${ids.length === 1 ? '' : 's'}?`,
      message: 'Approved work counts towards attendance and earnings, and becomes payable.',
      confirmLabel: 'Approve',
    });
    if (!ok) return;
    try {
      const res = await workApi.approveWorkRecords(ids);
      setSelected([]);
      notify.success(`${res.count} record${res.count === 1 ? '' : 's'} approved`);
    } catch (err) {
      notify.error(err);
    }
  });

  const columns = [
    { id: 'date', label: 'Date', render: (r) => formatDate(r.date), mobile: 'meta', width: 120 },
    {
      id: 'employeeName',
      label: 'Employee',
      mobile: 'title',
      render: (r) => (
        <div className="cell-stack">
          <span className="cell-stack__main">{r.employeeName}</span>
          <span className="cell-stack__sub mono">{r.id}</span>
        </div>
      ),
    },
    {
      id: 'site',
      label: 'Project / site',
      sortValue: (r) => r.projectName || r.location,
      mobile: 'subtitle',
      render: (r) => (
        <div className="cell-stack">
          <span className="cell-stack__main">{r.projectName || <span className="text-muted">No project</span>}</span>
          <span className="cell-stack__sub">{r.location}</span>
        </div>
      ),
    },
    { id: 'description', label: 'Work', hideBelow: 'lg', mobile: 'hidden', render: (r) => <span className="cell-clamp">{r.description}</span> },
    { id: 'hoursWorked', label: 'Hours', align: 'right', hideBelow: 'lg', mobile: 'hidden', render: (r) => (r.hoursWorked ? <span title={`${formatTime(r.startTime)}–${formatTime(r.endTime)}`}>{r.hoursWorked}</span> : '—') },
    { id: 'amountMinor', label: 'Agreed', align: 'right', mobile: 'end', render: (r) => <Money minor={r.amountMinor} currency={r.currency} strike={r.status === 'voided'} /> },
    { id: 'paymentState', label: 'Payment', hideBelow: 'md', mobile: 'hidden', render: (r) => (r.paymentState ? <StatusChip status={r.paymentState} /> : '—') },
    { id: 'status', label: 'Status', mobile: 'end', render: (r) => <StatusChip status={r.status} /> },
  ];

  return (
    <div className="work-page">
      <PageHeader
        title="Daily work"
        subtitle="Attendance, assignments and agreed payments. Only approved records count."
        actions={canWrite && (
          <>
            <Button variant="outlined" startIcon={<GroupsOutlinedIcon />} onClick={() => navigate('/work/crew')}>Crew entry</Button>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => quick.recordWork({ employeeId: employeeId || '', projectId: projectId || '' })}>Record work</Button>
          </>
        )}
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} className="work-page__tabs">
        <Tab value="records" label="Work records" />
        <Tab value="attendance" label="Attendance summary" />
      </Tabs>

      <FilterBar
        search={tab === 'records' ? search : undefined}
        onSearch={tab === 'records' ? setSearch : undefined}
        searchPlaceholder="Search employee, site, work, ID"
        activeCount={activeCount}
        onClear={clear}
      >
        <PeriodSelect value={period} onChange={setPeriod} />
        <EntityAutocomplete label="Employee" options={employees.options} value={employeeId} onChange={setEmployeeId} />
        <EntityAutocomplete
          label="Project"
          options={[{ id: 'none', label: 'No project (one-off work)' }, ...projects.options]}
          value={projectId}
          onChange={setProjectId}
        />
        <SelectField label="Location" options={suggestions.locations.map((l) => ({ value: l, label: l }))} allLabel="All locations" allValue="" value={location} onChange={(e) => setLocation(e.target.value)} />
        {tab === 'records' && <SelectField label="Status" options={WORK_STATUSES} allLabel="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} />}
      </FilterBar>

      {tab === 'attendance' ? (
        <AttendanceSummary filters={{ employeeId: employeeId || undefined, projectId: projectId || undefined, location: location || undefined, from: period.from, to: period.to }} />
      ) : (
        <>
          {totals && (
            <div className="work-page__totals">
              <span><strong className="num">{totals.count}</strong> records</span>
              <span><strong className="num">{totals.workdays}</strong> workdays</span>
              <span>Approved earnings <strong><Money minor={totals.earned} /></strong></span>
              <span>Still owed <strong><Money minor={totals.owed} tone={totals.owed ? 'owed' : undefined} /></strong></span>
              {canWrite && selected.length > 0 && (
                <Button size="small" variant="contained" color="success" startIcon={<DoneAllRoundedIcon />} onClick={() => approve(selected)} disabled={approving} className="work-page__bulk">
                  Approve {selected.length} selected
                </Button>
              )}
              {canWrite && !selected.length && totals.drafts > 0 && (
                <Button size="small" onClick={() => setSelected(rows.filter((r) => r.status === 'draft').map((r) => r.id))} className="work-page__bulk">
                  Select all {totals.drafts} drafts
                </Button>
              )}
            </div>
          )}
          {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
            <DataTable
              columns={columns}
              rows={rows}
              loading={q.loading}
              onRowClick={(r) => quick.editWork(r.id)}
              defaultSort={{ id: 'date', direction: 'desc' }}
              selectable={canWrite}
              selected={selected}
              onSelectedChange={setSelected}
              isRowSelectable={(r) => r.status === 'draft'}
              rowClassName={(r) => (r.status === 'voided' ? 'row--muted' : '')}
              emptyTitle="No work records match"
              emptyMessage={activeCount || debounced ? 'Try widening the period or clearing filters.' : 'Record the first day of work to get started.'}
              emptyAction={canWrite && !activeCount && <Button variant="contained" onClick={() => quick.recordWork()}>Record work</Button>}
              ariaLabel="Work records"
            />
          )}
        </>
      )}
    </div>
  );
}
