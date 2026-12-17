import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, ButtonBase, Skeleton } from '@mui/material';
import { motion, useReducedMotion } from 'motion/react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { dashboardApi } from '@/api';
import PeriodChip from '@/components/common/PeriodChip';
import PersonAvatar from '@/components/common/PersonAvatar';
import CountUp from '@/components/common/CountUp';
import Money from '@/components/common/Money';
import EmptyState from '@/components/common/EmptyState';
import ErrorState from '@/components/common/ErrorState';
import { useApi } from '@/hooks/useApi';
import { usePeriod } from '@/hooks/usePeriod';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { dayjs } from '@/domain/dates';
import ActivityChart from './ActivityChart';
import './DashboardPage.scss';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const STATE_LABEL = { present: 'Approved', draft: 'Draft', none: 'Not yet' };
const ease = [0.16, 1, 0.3, 1];

/** Staggered entrance for the dashboard blocks: the eye lands on Today first, then money. */
function Reveal({ i = 0, className, children }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.06 * i, duration: 0.45, ease }}
    >
      {children}
    </motion.section>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, can } = useAuth();
  const { formatDate, formatMoney } = useSettings();
  const quick = useQuickActions();
  const [period, setPeriod] = usePeriod('dashboard', 'this_month');
  const { data, error, reload } = useApi(() => dashboardApi.getDashboard({ range: period }), [period.from, period.to]);

  const s = data?.stats;
  const canWork = can('work:write');
  const canPay = can('payments:write');
  const roster = data?.todayRoster ?? [];
  const counts = useMemo(() => ({
    present: roster.filter((r) => r.state === 'present').length,
    draft: roster.filter((r) => r.state === 'draft').length,
    none: roster.filter((r) => r.state === 'none').length,
  }), [roster]);

  // One feed for "what happened lately": work and payments, newest first.
  const feed = useMemo(() => {
    if (!data) return [];
    const work = data.recentWork.map((r) => ({ kind: 'work', key: r.id, at: r.createdAt, row: r }));
    const pays = data.recentPayments.map((p) => ({ kind: 'pay', key: p.id, at: p.createdAt, row: p }));
    return [...work, ...pays].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 7);
  }, [data]);

  const onCrewTap = (r) => {
    if (r.state === 'none' && canWork) quick.recordWork({ employeeId: r.id });
    else navigate(`/employees/${r.id}`);
  };

  return (
    <div className="dashboard">
      <header className="dashboard__head">
        <p className="dashboard__date">{dayjs().format('dddd, D MMMM')}</p>
        <h1 className="dashboard__title">{greeting()}, {user?.name?.split(' ')[0] ?? ''}</h1>
      </header>

      {error && <ErrorState error={error} onRetry={reload} />}

      <div className="dashboard__grid">
        <div className="dashboard__col dashboard__col--main">
          {/* Today: the daily job, on the ink surface. */}
          <Reveal i={0} className="today">
            <div className="today__top">
              <div>
                <p className="today__label">Today on site</p>
                <p className="today__figure num">
                  {s ? <CountUp value={s.workedToday} /> : '-'}
                  <span className="today__of">/{s?.activeEmployees ?? '-'}</span>
                </p>
              </div>
              {canWork && (
                <Button size="small" className="today__ghost" startIcon={<GroupsOutlinedIcon />} onClick={() => navigate('/work/crew')}>
                  Crew entry
                </Button>
              )}
            </div>

            {data && roster.length > 0 && (
              <>
                <div className="today__meter" role="img" aria-label={`${counts.present} approved, ${counts.draft} draft, ${counts.none} not recorded`}>
                  {roster.map((r) => <span key={r.id} className={`today__seg today__seg--${r.state}`} />)}
                </div>
                <p className="today__legend">
                  <span><i className="today__key today__key--present" />{counts.present} approved</span>
                  <span><i className="today__key today__key--draft" />{counts.draft} draft</span>
                  <span><i className="today__key today__key--none" />{counts.none} not recorded</span>
                </p>
              </>
            )}

            <div className="today__crew" role="list" aria-label="Today's crew">
              {!data && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} variant="circular" width={48} height={48} sx={{ bgcolor: 'rgba(255,255,255,0.08)' }} />)}
              {roster.map((r) => (
                <ButtonBase key={r.id} role="listitem" className="crew-chip" onClick={() => onCrewTap(r)} aria-label={`${r.fullName}: ${STATE_LABEL[r.state]}${r.state === 'none' && canWork ? '. Record work' : ''}`}>
                  <span className="crew-chip__avatar">
                    <PersonAvatar name={r.fullName} id={r.id} size={48} state={r.state} />
                    {r.state === 'present' && <span className="crew-chip__badge crew-chip__badge--ok"><CheckRoundedIcon /></span>}
                    {r.state === 'none' && canWork && <span className="crew-chip__badge crew-chip__badge--add"><AddRoundedIcon /></span>}
                  </span>
                  <span className="crew-chip__name">{r.fullName.split(' ')[0]}</span>
                  <span className={`crew-chip__state crew-chip__state--${r.state}`}>{STATE_LABEL[r.state]}</span>
                </ButtonBase>
              ))}
              {data && roster.length === 0 && <p className="today__empty">Add employees to start recording work.</p>}
            </div>

            {(canWork || (s?.draftCount ?? 0) > 0) && (
              <div className="today__actions">
                {canWork && (
                  <Button variant="contained" className="today__cta" startIcon={<AddRoundedIcon />} onClick={() => quick.recordWork()}>
                    Record work
                  </Button>
                )}
                {s?.draftCount > 0 && (
                  <Button className="today__ghost" startIcon={<DoneAllRoundedIcon />} onClick={() => navigate('/work?status=draft')}>
                    Review {s.draftCount} draft{s.draftCount === 1 ? '' : 's'}
                  </Button>
                )}
              </div>
            )}

            <div className="today__chart">
              <p className="today__chart-title">Crew on site, last 14 days</p>
              {data ? <ActivityChart data={data.activity} max={s.activeEmployees} /> : <Skeleton height={90} sx={{ bgcolor: 'rgba(255,255,255,0.08)' }} />}
            </div>
          </Reveal>

          <Reveal i={2} className="panel feed">
            <div className="section-head">
              <h2>Latest activity</h2>
              <button type="button" className="section-head__link" onClick={() => navigate('/work')}>All work</button>
            </div>
            {!data ? <Skeleton variant="rounded" height={220} /> : feed.length === 0 ? (
              <EmptyState compact title="Nothing recorded yet" message="Recorded work and payments will appear here." />
            ) : (
              <ul className="row-list">
                {feed.map(({ kind, key, row }) => (
                  <li key={key}>
                    <button
                      type="button"
                      className="row-list__item row-list__item--button"
                      onClick={() => (kind === 'work' ? quick.editWork(row.id) : quick.viewPayment(row.id))}
                    >
                      <PersonAvatar name={row.employeeName} id={row.employeeId} size={38} />
                      <span className="row-list__main">
                        <span className="row-list__title">{row.employeeName}</span>
                        <span className="row-list__sub">
                          {kind === 'work' ? (row.projectName || row.location) : 'Payment'} · {formatDate(row.date)}
                        </span>
                      </span>
                      <span className="row-list__end">
                        <span className={kind === 'pay' ? 'feed-amount feed-amount--pay' : 'feed-amount'}>
                          {kind === 'pay' && row.status !== 'voided' ? '−' : ''}
                          <Money minor={row.amountMinor} currency={row.currency} strike={row.status === 'voided'} />
                        </span>
                        <span className={`feed-status feed-status--${row.status}`}>
                          {kind === 'pay' ? (row.status === 'voided' ? 'Voided' : 'Paid') : row.status === 'draft' ? 'Draft' : row.status === 'voided' ? 'Voided' : 'Approved'}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Reveal>
        </div>

        <div className="dashboard__col dashboard__col--side">
          <Reveal i={1} className="panel owed">
            <div className="section-head">
              <h2>Owed to crew</h2>
              <button type="button" className="section-head__link" onClick={() => navigate('/payments?tab=balances')}>See all</button>
            </div>
            <p className="owed__total num">
              {s ? <CountUp value={s.outstandingMinor} format={(v) => formatMoney(Math.round(v))} /> : <Skeleton width={160} />}
            </p>
            <p className="owed__sub">
              {data ? (data.balances.length ? `${data.balances.length} ${data.balances.length === 1 ? 'person' : 'people'} waiting · oldest first when you pay` : 'Everyone is paid up') : ''}
            </p>
            {data && data.balances.length > 0 && (
              <ul className="row-list owed__list">
                {data.balances.slice(0, 4).map((b) => (
                  <li key={b.id} className="row-list__item owed__row">
                    <button type="button" className="owed__person" onClick={() => navigate(`/employees/${b.id}`)}>
                      <PersonAvatar name={b.fullName} id={b.id} size={38} />
                      <span className="row-list__main">
                        <span className="row-list__title">{b.fullName}</span>
                        <span className="row-list__sub owed__meta">{b.unpaidCount} unpaid · since {dayjs(b.oldestUnpaid).format('D MMM')}</span>
                        <span className="row-list__sub owed__meta-phone"><Money minor={b.outstandingMinor} tone="owed" /> · {b.unpaidCount} unpaid</span>
                      </span>
                    </button>
                    <span className="owed__amount"><Money minor={b.outstandingMinor} tone="owed" /></span>
                    {canPay && (
                      <Button size="small" variant="contained" className="owed__pay" onClick={() => quick.recordPayment({ employeeId: b.id })} aria-label={`Pay ${b.fullName}`}>
                        Pay
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Reveal>

          <Reveal i={3} className="panel figures">
            <div className="section-head">
              <h2>Totals</h2>
              <PeriodChip value={period} onChange={setPeriod} exclude={['custom', 'all']} />
            </div>
            <dl className="figures__list">
              <ButtonBase component="div" role="link" tabIndex={0} className="figures__row" onClick={() => navigate('/reports?report=financial-summary')}>
                <dt>Earned</dt>
                <dd className="num">{s ? <CountUp value={s.earningsMinor} format={(v) => formatMoney(Math.round(v))} /> : <Skeleton width={90} />}</dd>
                <ChevronRightRoundedIcon fontSize="small" />
              </ButtonBase>
              <ButtonBase component="div" role="link" tabIndex={0} className="figures__row" onClick={() => navigate('/payments')}>
                <dt>Paid out</dt>
                <dd className="num">{s ? <CountUp value={s.paymentsMinor} format={(v) => formatMoney(Math.round(v))} /> : <Skeleton width={90} />}</dd>
                <ChevronRightRoundedIcon fontSize="small" />
              </ButtonBase>
              <ButtonBase component="div" role="link" tabIndex={0} className="figures__row" onClick={() => navigate('/reports?report=attendance-periodic')}>
                <dt>Workdays</dt>
                <dd className="num">{s ? <CountUp value={s.workdays} /> : <Skeleton width={40} />}</dd>
                <ChevronRightRoundedIcon fontSize="small" />
              </ButtonBase>
              <ButtonBase component="div" role="link" tabIndex={0} className="figures__row" onClick={() => navigate('/projects')}>
                <dt>Active projects</dt>
                <dd className="num">{s ? s.activeProjects : <Skeleton width={30} />}</dd>
                <ChevronRightRoundedIcon fontSize="small" />
              </ButtonBase>
            </dl>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
