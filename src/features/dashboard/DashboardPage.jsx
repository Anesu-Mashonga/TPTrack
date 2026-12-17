import { useNavigate } from 'react-router-dom';
import { Alert, Button, IconButton, Skeleton, Tooltip, Typography } from '@mui/material';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import AddLocationAltOutlinedIcon from '@mui/icons-material/AddLocationAltOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import { dashboardApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import StatCard, { StatGrid } from '@/components/common/StatCard';
import SectionCard from '@/components/common/SectionCard';
import PeriodSelect from '@/components/common/PeriodSelect';
import StatusChip from '@/components/common/StatusChip';
import Money from '@/components/common/Money';
import EmptyState from '@/components/common/EmptyState';
import ErrorState from '@/components/common/ErrorState';
import { useApi } from '@/hooks/useApi';
import { usePeriod } from '@/hooks/usePeriod';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { PERIOD_PRESETS, dayjs } from '@/domain/dates';
import ActivityChart from './ActivityChart';
import './DashboardPage.scss';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const { formatDate, settings } = useSettings();
  const quick = useQuickActions();
  const [period, setPeriod] = usePeriod('dashboard', 'this_month');
  const { data, error, loading, reload } = useApi(() => dashboardApi.getDashboard({ range: period }), [period.from, period.to]);

  const s = data?.stats;
  const periodLabel = PERIOD_PRESETS.find((p) => p.value === period.preset)?.label.toLowerCase() ?? 'period';
  const canWork = can('work:write');
  const canPay = can('payments:write');
  const notRecorded = data?.todayRoster.filter((r) => r.state === 'none') ?? [];
  const draftsToday = data?.todayRoster.filter((r) => r.state === 'draft').length ?? 0;

  return (
    <div className="dashboard">
      <PageHeader
        title={`${greeting()}, ${user?.name?.split(' ')[0] ?? ''}`}
        subtitle={`${settings.businessName} · ${dayjs().format('dddd')}, ${formatDate(dayjs().format('YYYY-MM-DD'))}`}
        actions={<PeriodSelect value={period} onChange={setPeriod} label="Reporting period" exclude={['all']} />}
      />

      {error && <ErrorState error={error} onRetry={reload} />}

      {s?.draftCount > 0 && (
        <Alert
          severity="warning"
          className="dashboard__alert"
          action={<Button color="inherit" size="small" onClick={() => navigate('/work?status=draft')}>Review drafts</Button>}
        >
          {s.draftCount} draft work record{s.draftCount === 1 ? ' is' : 's are'} waiting for approval and not yet counted in attendance or earnings.
        </Alert>
      )}

      <StatGrid columns={4}>
        <StatCard label="Active employees" value={s?.activeEmployees} icon={GroupsOutlinedIcon} loading={loading && !s} onClick={() => navigate('/employees')} />
        <StatCard label="Worked today" value={s && `${s.workedToday} of ${s.activeEmployees}`} hint={data && [notRecorded.length && `${notRecorded.length} not recorded`, draftsToday && `${draftsToday} draft${draftsToday === 1 ? '' : 's'} to approve`].filter(Boolean).join(' · ') || (data && 'Everyone recorded')} icon={HowToRegOutlinedIcon} loading={loading && !s} onClick={() => navigate('/work?period=today')} tone="primary" />
        <StatCard label={`Workdays, ${periodLabel}`} value={s?.workdays} hint="Distinct employee-days, approved only" icon={CalendarMonthOutlinedIcon} loading={loading && !s} onClick={() => navigate('/reports?report=attendance-periodic')} />
        <StatCard label="Active projects" value={s?.activeProjects} icon={MapOutlinedIcon} loading={loading && !s} onClick={() => navigate('/projects')} />
      </StatGrid>
      <div className="dashboard__gap" />
      <StatGrid columns={3}>
        <StatCard label={`Earnings, ${periodLabel}`} value={s && <Money minor={s.earningsMinor} />} hint="Approved work dated in the period" icon={TrendingUpRoundedIcon} loading={loading && !s} onClick={() => navigate('/reports?report=financial-summary')} />
        <StatCard label={`Payments, ${periodLabel}`} value={s && <Money minor={s.paymentsMinor} />} hint="Money paid out in the period" icon={PaymentsOutlinedIcon} loading={loading && !s} onClick={() => navigate('/payments')} />
        <StatCard label="Outstanding balances" value={s && <Money minor={s.outstandingMinor} />} hint={data && `${data.balances.length} employee${data.balances.length === 1 ? '' : 's'} owed · all time`} icon={AccountBalanceWalletOutlinedIcon} tone="warning" loading={loading && !s} onClick={() => navigate('/reports?report=outstanding-balances')} />
      </StatGrid>

      <div className="dashboard__grid">
        <SectionCard
          title="Today's crew"
          subtitle={data ? `${s.workedToday} approved · ${draftsToday} draft · ${notRecorded.length} not recorded` : undefined}
          action={canWork && <Button size="small" onClick={() => navigate('/work/crew')} startIcon={<GroupsOutlinedIcon />}>Crew entry</Button>}
          className="dashboard__roster"
          flush
        >
          {!data ? <div className="dashboard__pad"><Skeleton height={160} /></div> : data.todayRoster.length === 0 ? (
            <EmptyState compact title="No active employees" message="Add employees to start recording work." />
          ) : (
            <ul className="roster">
              {data.todayRoster.map((r) => (
                <li key={r.id} className={`roster__item roster__item--${r.state}`}>
                  <span className="roster__state" aria-hidden>
                    {r.state === 'present' ? <CheckCircleRoundedIcon fontSize="small" /> : r.state === 'draft' ? <EditNoteRoundedIcon fontSize="small" /> : <span className="roster__empty" />}
                  </span>
                  <button type="button" className="roster__name" onClick={() => navigate(`/employees/${r.id}`)}>
                    <span>{r.fullName}</span>
                    <small>{r.occupation}</small>
                  </button>
                  <span className="roster__status">{r.state === 'present' ? 'Recorded' : r.state === 'draft' ? 'Draft' : 'Not recorded'}</span>
                  {canWork && (
                    <Tooltip title={`Record work for ${r.fullName}`}>
                      <IconButton size="small" aria-label={`Record work for ${r.fullName}`} onClick={() => quick.recordWork({ employeeId: r.id })}>
                        <AddRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Workforce activity" className="dashboard__activity">
          {!data ? <Skeleton height={200} /> : <ActivityChart data={data.activity} max={s.activeEmployees} />}
        </SectionCard>

        <SectionCard
          title="Outstanding balances"
          subtitle="Oldest unpaid work is paid first"
          action={<Button size="small" endIcon={<ChevronRightRoundedIcon />} onClick={() => navigate('/reports?report=outstanding-balances')}>Report</Button>}
          className="dashboard__balances"
          flush
        >
          {!data ? <div className="dashboard__pad"><Skeleton height={160} /></div> : data.balances.length === 0 ? (
            <EmptyState compact title="Everyone is paid up" message="No employee has an outstanding balance." />
          ) : (
            <ul className="list-rows">
              {data.balances.slice(0, 6).map((b) => (
                <li key={b.id} className="list-rows__item">
                  <button type="button" className="list-rows__main" onClick={() => navigate(`/employees/${b.id}`)}>
                    <span className="list-rows__title">{b.fullName}</span>
                    <span className="list-rows__sub">{b.unpaidCount} unpaid record{b.unpaidCount === 1 ? '' : 's'} · since {formatDate(b.oldestUnpaid)}</span>
                  </button>
                  <Money minor={b.outstandingMinor} tone="owed" />
                  {canPay && <Button size="small" variant="outlined" onClick={() => quick.recordPayment({ employeeId: b.id })}>Pay</Button>}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Recent work records"
          action={<Button size="small" endIcon={<ChevronRightRoundedIcon />} onClick={() => navigate('/work')}>All work</Button>}
          className="dashboard__recent-work"
          flush
        >
          {!data ? <div className="dashboard__pad"><Skeleton height={160} /></div> : data.recentWork.length === 0 ? (
            <EmptyState compact title="No work recorded yet" action={canWork && <Button variant="contained" onClick={() => quick.recordWork()}>Record work</Button>} />
          ) : (
            <ul className="list-rows">
              {data.recentWork.map((r) => (
                <li key={r.id} className="list-rows__item">
                  <button type="button" className="list-rows__main" onClick={() => quick.editWork(r.id)}>
                    <span className="list-rows__title">{r.employeeName}</span>
                    <span className="list-rows__sub">{formatDate(r.date)} · {r.projectName || r.location}</span>
                  </button>
                  <StatusChip status={r.status} />
                  <Money minor={r.amountMinor} currency={r.currency} strike={r.status === 'voided'} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Recent payments"
          action={<Button size="small" endIcon={<ChevronRightRoundedIcon />} onClick={() => navigate('/payments')}>All payments</Button>}
          className="dashboard__recent-pay"
          flush
        >
          {!data ? <div className="dashboard__pad"><Skeleton height={160} /></div> : data.recentPayments.length === 0 ? (
            <EmptyState compact title="No payments recorded yet" />
          ) : (
            <ul className="list-rows">
              {data.recentPayments.map((p) => (
                <li key={p.id} className="list-rows__item">
                  <button type="button" className="list-rows__main" onClick={() => quick.viewPayment(p.id)}>
                    <span className="list-rows__title">{p.employeeName}</span>
                    <span className="list-rows__sub">{formatDate(p.date)} · <span className="mono">{p.id}</span></span>
                  </button>
                  {p.status === 'voided' && <StatusChip status="voided" />}
                  <Money minor={p.amountMinor} currency={p.currency} strike={p.status === 'voided'} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Quick actions" className="dashboard__quick">
          <div className="quick-actions">
            {can('employees:write') && <Button variant="outlined" startIcon={<PersonAddAltOutlinedIcon />} onClick={() => quick.addEmployee()}>Add employee</Button>}
            {canWork && <Button variant="outlined" startIcon={<EventNoteOutlinedIcon />} onClick={() => quick.recordWork()}>Record daily work</Button>}
            {canWork && <Button variant="outlined" startIcon={<GroupsOutlinedIcon />} onClick={() => navigate('/work/crew')}>Crew entry</Button>}
            {canPay && <Button variant="outlined" startIcon={<PaymentsOutlinedIcon />} onClick={() => quick.recordPayment()}>Record payment</Button>}
            {can('projects:write') && <Button variant="outlined" startIcon={<AddLocationAltOutlinedIcon />} onClick={() => quick.addProject()}>New project</Button>}
            <Button variant="outlined" startIcon={<AssessmentOutlinedIcon />} onClick={() => navigate('/reports')}>View reports</Button>
          </div>
          {(canWork || canPay) && (
            <Typography variant="caption" className="text-muted" component="p" sx={{ mt: 1.5 }}>
              Shortcuts: press <kbd>W</kbd> to record work, <kbd>P</kbd> to record a payment.
            </Typography>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
