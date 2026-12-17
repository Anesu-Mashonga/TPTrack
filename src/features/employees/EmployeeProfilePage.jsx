import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, IconButton, Menu, MenuItem, ListItemIcon, Tab, Tabs, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import { employeesApi, reportsApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import PersonAvatar from '@/components/common/PersonAvatar';
import CountUp from '@/components/common/CountUp';
import SummaryStrip from '@/components/common/SummaryStrip';
import PeriodChip from '@/components/common/PeriodChip';
import SectionCard from '@/components/common/SectionCard';
import DetailList from '@/components/common/DetailList';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import Money from '@/components/common/Money';
import ErrorState from '@/components/common/ErrorState';
import LoadingScreen from '@/components/common/LoadingScreen';
import { useApi, useMutation } from '@/hooks/useApi';
import { usePeriod } from '@/hooks/usePeriod';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useAuth } from '@/context/AuthContext';
import { EMPLOYMENT_TYPES, GENDERS, PAYMENT_METHODS, labelOf } from '@/domain/constants';
import { dayjs, todayISO } from '@/domain/dates';
import './EmployeeProfilePage.scss';

function MonthlyAttendance({ employeeId }) {
  const { formatMoney } = useSettings();
  const q = useApi(() => reportsApi.runReport('attendance-periodic', { employeeId, granularity: 'month' }), [employeeId]);
  const columns = [
    { id: 'period', label: 'Month', mobile: 'title' },
    { id: 'workdays', label: 'Days worked', align: 'right', mobile: 'end', render: (r) => <span className="num">{r.workdays} days</span> },
    { id: 'records', label: 'Records', align: 'right', mobile: 'meta', mobileLabel: 'Records' },
    { id: 'earnings', label: 'Earned', align: 'right', mobile: 'meta', render: (r) => formatMoney(r.earnings) },
  ];
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  return (
    <DataTable
      columns={columns}
      rows={q.data?.rows}
      loading={q.loading}
      emptyTitle="No approved work yet"
      emptyMessage="Monthly attendance counts distinct working dates from approved records."
      pageSize={12}
      ariaLabel="Monthly attendance"
    />
  );
}

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { formatDate, formatDateTime, formatMoney } = useSettings();
  const quick = useQuickActions();
  const notify = useNotify();
  const confirm = useConfirm();
  const { can } = useAuth();
  const [tab, setTab] = useState('overview');
  const [menuEl, setMenuEl] = useState(null);
  const [period, setPeriod] = usePeriod('employee', 'this_month');
  const q = useApi(() => employeesApi.getEmployee(id, { range: period }), [id, period.from, period.to]);

  const d = q.data;
  const e = d?.employee;
  const canEdit = can('employees:write');

  const [setStatus, statusPending] = useMutation(async (status) => {
    setMenuEl(null);
    const ok = await confirm(status === 'inactive' ? {
      title: `Deactivate ${e.fullName}?`,
      message: 'They will no longer appear when recording work. All history stays available and outstanding balances can still be paid.',
      confirmLabel: 'Deactivate',
      tone: 'danger',
    } : { title: `Reactivate ${e.fullName}?`, confirmLabel: 'Reactivate' });
    if (!ok) return;
    try {
      await employeesApi.setEmployeeStatus(e.id, status);
      notify.success(status === 'active' ? 'Employee reactivated' : 'Employee deactivated');
    } catch (err) {
      notify.error(err);
    }
  });

  const [remove] = useMutation(async () => {
    setMenuEl(null);
    const ok = await confirm({
      title: `Delete ${e.fullName}?`,
      message: 'This permanently removes the employee. It is only possible when they have no work or payment history.',
      confirmLabel: 'Delete permanently',
      tone: 'danger',
      typeToConfirm: 'DELETE',
    });
    if (!ok) return;
    try {
      await employeesApi.deleteEmployee(e.id);
      notify.success('Employee deleted');
      navigate('/employees');
    } catch (err) {
      notify.error(err);
    }
  });

  const workColumns = useMemo(() => [
    { id: 'date', label: 'Date', render: (r) => formatDate(r.date), mobile: 'title' },
    { id: 'site', label: 'Project / site', sortValue: (r) => r.projectName || r.location, mobile: 'subtitle', render: (r) => (
      <div className="cell-stack"><span className="cell-stack__main">{r.projectName || 'No project'}</span><span className="cell-stack__sub">{r.location}</span></div>
    ) },
    { id: 'description', label: 'Work', hideBelow: 'lg', mobile: 'hidden', render: (r) => <span className="cell-clamp">{r.description}</span> },
    { id: 'hoursWorked', label: 'Hours', align: 'right', hideBelow: 'md', mobile: 'hidden', render: (r) => r.hoursWorked ?? '-' },
    { id: 'amountMinor', label: 'Agreed', align: 'right', mobile: 'end', render: (r) => <Money minor={r.amountMinor} currency={r.currency} strike={r.status === 'voided'} /> },
    { id: 'outstandingMinor', label: 'Owed', align: 'right', hideBelow: 'md', mobile: 'hidden', render: (r) => (r.status === 'approved' ? <Money minor={r.outstandingMinor} currency={r.currency} tone={r.outstandingMinor > 0 ? 'owed' : 'muted'} /> : '-') },
    { id: 'status', label: 'Status', mobile: 'end', render: (r) => <StatusChip status={r.status} /> },
  ], [formatDate]);

  const unpaidColumns = useMemo(() => [
    { id: 'date', label: 'Date', render: (r) => formatDate(r.date), mobile: 'title' },
    { id: 'site', label: 'Project / site', sortable: false, mobile: 'subtitle', render: (r) => r.projectName || r.location },
    { id: 'description', label: 'Work', hideBelow: 'md', mobile: 'hidden' },
    { id: 'amountMinor', label: 'Agreed', align: 'right', hideBelow: 'md', mobile: 'hidden', render: (r) => <Money minor={r.amountMinor} currency={r.currency} /> },
    { id: 'allocatedMinor', label: 'Paid', align: 'right', mobile: 'meta', mobileLabel: 'Paid', render: (r) => <Money minor={r.allocatedMinor} currency={r.currency} /> },
    { id: 'outstandingMinor', label: 'Owed', align: 'right', mobile: 'end', render: (r) => <Money minor={r.outstandingMinor} currency={r.currency} tone="owed" /> },
    { id: 'age', label: 'Age', align: 'right', sortValue: (r) => r.date, hideBelow: 'md', mobile: 'hidden', render: (r) => `${dayjs(todayISO()).diff(dayjs(r.date), 'day')} days` },
  ], [formatDate]);

  const paymentColumns = useMemo(() => [
    { id: 'date', label: 'Date', render: (r) => formatDate(r.date), mobile: 'title' },
    { id: 'id', label: 'Reference', mobile: 'subtitle', render: (r) => <span className="mono">{r.id}</span> },
    { id: 'method', label: 'Method', mobile: 'meta', render: (r) => labelOf(PAYMENT_METHODS, r.method) },
    { id: 'transactionRef', label: 'Transaction ref', hideBelow: 'lg', mobile: 'hidden', render: (r) => r.transactionRef || '-' },
    { id: 'amountMinor', label: 'Amount', align: 'right', mobile: 'end', render: (r) => <Money minor={r.amountMinor} currency={r.currency} strike={r.status === 'voided'} /> },
    { id: 'status', label: 'Status', mobile: 'end', render: (r) => <StatusChip status={r.status} /> },
  ], [formatDate]);

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!d) return <LoadingScreen />;

  const f = d.financials;

  return (
    <div className="employee-profile">
      <PageHeader
        backTo="/employees"
        leading={<PersonAvatar name={e.fullName} id={e.id} size={56} className="employee-profile__avatar" />}
        title={e.fullName}
        keepSubtitle
        subtitle={`${e.occupation} · ${labelOf(EMPLOYMENT_TYPES, e.employmentType)}`}
        meta={(
          <>
            <StatusChip status={e.status} />
            <span className="mono text-muted">{e.id}</span>
            {d.totals.lastWorkedOn && <span className="text-muted employee-profile__meta">Last worked {formatDate(d.totals.lastWorkedOn)}</span>}
          </>
        )}
        actions={(
          <div className="employee-profile__actions">
            {can('work:write') && e.status === 'active' && (
              <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => quick.recordWork({ employeeId: e.id })}>Record work</Button>
            )}
            {canEdit && <Button variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => quick.editEmployee(e)}>Edit</Button>}
            <IconButton onClick={(ev) => setMenuEl(ev.currentTarget)} aria-label="More actions" className="employee-profile__more"><MoreVertRoundedIcon /></IconButton>
            <Menu anchorEl={menuEl} open={Boolean(menuEl)} onClose={() => setMenuEl(null)}>
              <MenuItem onClick={() => navigate(`/reports?report=employee-history&employeeId=${e.id}`)}>
                <ListItemIcon><AssessmentOutlinedIcon fontSize="small" /></ListItemIcon>Work history report
              </MenuItem>
              {canEdit && (e.status === 'active' ? (
                <MenuItem onClick={() => setStatus('inactive')} disabled={statusPending}>
                  <ListItemIcon><PersonOffOutlinedIcon fontSize="small" /></ListItemIcon>Deactivate
                </MenuItem>
              ) : (
                <MenuItem onClick={() => setStatus('active')} disabled={statusPending}>
                  <ListItemIcon><HowToRegOutlinedIcon fontSize="small" /></ListItemIcon>Reactivate
                </MenuItem>
              ))}
              {canEdit && (
                <MenuItem onClick={remove} sx={{ color: 'error.main' }}>
                  <ListItemIcon><DeleteOutlineRoundedIcon fontSize="small" color="error" /></ListItemIcon>Delete
                </MenuItem>
              )}
            </Menu>
          </div>
        )}
      />

      {e.status === 'inactive' && (
        <Alert severity="info" sx={{ mb: 2 }}>This employee is inactive. Their history is kept and any outstanding balance can still be paid.</Alert>
      )}

      <section className="balance-card" aria-label="Balance">
        <div className="balance-card__main">
          <p className="balance-card__label">{f.outstandingMinor > 0 ? 'Owed now' : 'Balance'}</p>
          <p className="balance-card__value num"><CountUp value={f.outstandingMinor} format={(v) => formatMoney(Math.round(v), d.currency)} /></p>
          <p className="balance-card__hint">
            {d.unpaidRecords.length ? (
              <button type="button" onClick={() => setTab('unpaid')}>{d.unpaidRecords.length} unpaid record{d.unpaidRecords.length === 1 ? '' : 's'}, oldest paid first</button>
            ) : 'All approved work is paid'}
          </p>
          {can('payments:write') && f.outstandingMinor > 0 && (
            <Button variant="contained" className="balance-card__pay" startIcon={<PaymentsOutlinedIcon />} onClick={() => quick.recordPayment({ employeeId: e.id })}>Pay</Button>
          )}
        </div>
        <dl className="balance-card__figures">
          <div><dt>Earned</dt><dd className="num"><Money minor={f.earnedMinor} currency={d.currency} /></dd></div>
          <div><dt>Paid</dt><dd className="num"><Money minor={f.paidMinor} currency={d.currency} /></dd></div>
          <div><dt>Days worked</dt><dd className="num">{d.totals.workdays}</dd></div>
        </dl>
      </section>
      {f.creditMinor > 0 && (
        <Alert severity="info" sx={{ mt: 2 }}>
          <Money minor={f.creditMinor} currency={d.currency} /> of past payments is not attached to any work (for example after a record was voided). It will be applied automatically to this employee&apos;s next approved work.
        </Alert>
      )}

      <div className="employee-profile__period">
        <div className="section-head">
          <h2>In this period</h2>
          <PeriodChip value={period} onChange={setPeriod} exclude={['custom']} />
        </div>
        <SummaryStrip
          items={[
            { label: 'Earned', value: <Money minor={d.period.earningsMinor} currency={d.currency} /> },
            { label: 'Paid', value: <Money minor={d.period.paymentsMinor} currency={d.currency} /> },
            { label: 'Days', value: d.period.workdays },
          ]}
        />
      </div>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons={false} className="employee-profile__tabs">
        <Tab value="overview" label="Details" />
        <Tab value="work" label={`Work ${d.workRecords.length}`} />
        <Tab value="unpaid" label={`Unpaid ${d.unpaidRecords.length}`} />
        <Tab value="payments" label={`Payments ${d.payments.length}`} />
        <Tab value="attendance" label="Attendance" />
      </Tabs>

      {tab === 'overview' && (
        <div className="employee-profile__details">
          <SectionCard title="Personal">
            <DetailList items={[
              ['Employee ID', <span className="mono" key="id">{e.id}</span>],
              ['National ID', e.nationalId],
              ['Date of birth', e.dateOfBirth ? `${formatDate(e.dateOfBirth)} (age ${dayjs().diff(dayjs(e.dateOfBirth), 'year')})` : null],
              ['Gender', e.gender ? labelOf(GENDERS, e.gender) : null],
            ]}
            />
          </SectionCard>
          <SectionCard title="Contact">
            <DetailList items={[
              ['Phone', <a key="p" href={`tel:${e.phone.replace(/\s/g, '')}`}>{e.phone}</a>],
              ['Alternative phone', e.altPhone],
              ['Address', e.address],
              ['Emergency contact', e.emergencyName ? `${e.emergencyName}${e.emergencyPhone ? ` · ${e.emergencyPhone}` : ''}` : null],
            ]}
            />
          </SectionCard>
          <SectionCard title="Employment">
            <DetailList items={[
              ['Date joined', formatDate(e.dateJoined)],
              ['Employment type', labelOf(EMPLOYMENT_TYPES, e.employmentType)],
              ['Occupation', e.occupation],
              ['Status', <StatusChip key="s" status={e.status} />],
              ['Notes', e.notes],
              ['Record updated', formatDateTime(e.updatedAt)],
            ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'work' && (
        <DataTable
          columns={workColumns}
          rows={d.workRecords}
          onRowClick={(r) => quick.editWork(r.id)}
          defaultSort={{ id: 'date', direction: 'desc' }}
          rowClassName={(r) => (r.status === 'voided' ? 'row--muted' : '')}
          emptyTitle="No work recorded"
          ariaLabel="Work history"
        />
      )}

      {tab === 'unpaid' && (
        <>
          <Typography variant="body2" className="text-muted" sx={{ mb: 1.5 }}>
            Oldest first. New payments are allocated to these records in this order.
          </Typography>
          <DataTable
            columns={unpaidColumns}
            rows={d.unpaidRecords}
            onRowClick={(r) => quick.editWork(r.id)}
            defaultSort={{ id: 'date', direction: 'asc' }}
            emptyTitle="Nothing owed"
            emptyMessage="All approved work for this employee has been paid."
            ariaLabel="Unpaid work"
          />
        </>
      )}

      {tab === 'payments' && (
        <DataTable
          columns={paymentColumns}
          rows={d.payments}
          onRowClick={(r) => quick.viewPayment(r.id)}
          defaultSort={{ id: 'date', direction: 'desc' }}
          rowClassName={(r) => (r.status === 'voided' ? 'row--muted' : '')}
          emptyTitle="No payments yet"
          emptyAction={can('payments:write') && f.outstandingMinor > 0 && <Button variant="contained" onClick={() => quick.recordPayment({ employeeId: e.id })}>Record payment</Button>}
          ariaLabel="Payment history"
        />
      )}

      {tab === 'attendance' && <MonthlyAttendance employeeId={e.id} />}
    </div>
  );
}
