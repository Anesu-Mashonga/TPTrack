import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Tab, Tabs } from '@mui/material';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import { paymentsApi, reportsApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import FilterBar from '@/components/common/FilterBar';
import PeriodSelect from '@/components/common/PeriodSelect';
import SelectField from '@/components/common/SelectField';
import EntityAutocomplete from '@/components/common/EntityAutocomplete';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import PersonAvatar from '@/components/common/PersonAvatar';
import Money from '@/components/common/Money';
import ErrorState from '@/components/common/ErrorState';
import SummaryStrip from '@/components/common/SummaryStrip';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { dayjs, todayISO } from '@/domain/dates';
import { useApi } from '@/hooks/useApi';
import { useDebounced } from '@/hooks/useDebounced';
import { usePeriod } from '@/hooks/usePeriod';
import { useEmployeeOptions } from '@/hooks/useLookups';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useAuth } from '@/context/AuthContext';
import { PAYMENT_METHODS, PAYMENT_STATUSES, labelOf } from '@/domain/constants';
import '../work/WorkRecordsPage.scss';

function Balances() {
  const navigate = useNavigate();
  const { formatDate } = useSettings();
  const quick = useQuickActions();
  const { can } = useAuth();
  const q = useApi(() => reportsApi.runReport('outstanding-balances', {}), []);
  const columns = [
    { id: 'employee', label: 'Employee', mobile: 'title', render: (r) => <span className="cell-person"><span className="cell-person__avatar"><PersonAvatar name={r.employee} id={r.id} size={32} /></span>{r.employee}</span> },
    { id: 'unpaidRecords', label: 'Unpaid records', align: 'right', mobile: 'hidden' },
    { id: 'oldest', label: 'Oldest unpaid', mobile: 'hidden', render: (r) => (r.oldest ? formatDate(r.oldest) : '-') },
    { id: 'summaryPhone', label: '', phoneOnly: true, mobile: 'subtitle', render: (r) => `${r.unpaidRecords} unpaid${r.oldest ? ` · since ${dayjs(r.oldest).format('D MMM')}` : ''}` },
    { id: 'outstanding', label: 'Outstanding', align: 'right', mobile: 'end', render: (r) => <Money minor={r.outstanding} tone="owed" /> },
    {
      id: 'actions',
      label: '',
      sortable: false,
      align: 'right',
      mobile: 'action',
      render: (r) => can('payments:write') && r.outstanding > 0 && (
        <Button size="small" variant="contained" sx={{ borderRadius: 999, minWidth: 0, px: 2 }} onClick={(e) => { e.stopPropagation(); quick.recordPayment({ employeeId: r.id }); }} aria-label={`Pay ${r.employee}`}>Pay</Button>
      ),
    },
  ];
  const total = q.data?.summary[0]?.value ?? 0;
  return (
    <>
      <SummaryStrip
        items={[
          { label: 'Owed in total', value: <Money minor={total} />, tone: total ? 'owed' : undefined },
          { label: 'People', value: q.data?.summary[1]?.value ?? 0 },
        ]}
      />
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
        <DataTable
          columns={columns}
          rows={q.data?.rows.filter((r) => r.outstanding > 0)}
          loading={q.loading}
          onRowClick={(r) => navigate(`/employees/${r.id}`)}
          defaultSort={{ id: 'outstanding', direction: 'desc' }}
          avatar={(r) => ({ name: r.employee, id: r.id })}
          emptyTitle="Everyone is paid up"
          emptyMessage="No approved work is waiting for payment."
          ariaLabel="Outstanding balances"
        />
      )}
    </>
  );
}

export default function PaymentsPage() {
  const { formatDate } = useSettings();
  const quick = useQuickActions();
  const { can } = useAuth();
  const mobile = useIsMobile();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'balances' ? 'balances' : 'payments';
  const setTab = (v) => setParams(v === 'balances' ? { tab: 'balances' } : {}, { replace: true });
  const [search, setSearch] = useState('');
  const [period, setPeriod] = usePeriod('payments', 'this_month');
  const [employeeId, setEmployeeId] = useState('');
  const [method, setMethod] = useState('all');
  const [status, setStatus] = useState('all');
  const debounced = useDebounced(search);
  const employees = useEmployeeOptions({ includeInactive: true });

  const filters = { search: debounced, employeeId, method, status, from: period.from, to: period.to };
  const q = useApi(() => paymentsApi.listPayments(filters), [JSON.stringify(filters)]);

  const totals = useMemo(() => {
    const done = (q.data ?? []).filter((p) => p.status === 'completed');
    return { count: done.length, amount: done.reduce((t, p) => t + p.amountMinor, 0), voided: (q.data ?? []).length - done.length };
  }, [q.data]);

  const columns = [
    { id: 'date', label: 'Date', mobile: 'hidden', render: (p) => formatDate(p.date) },
    { id: 'id', label: 'Reference', hideBelow: 'md', mobile: 'hidden', render: (p) => <span className="mono">{p.id}</span> },
    { id: 'employeeName', label: 'Employee', mobile: 'title', render: (p) => <span className="cell-person"><span className="cell-person__avatar"><PersonAvatar name={p.employeeName} id={p.employeeId} size={32} /></span>{p.employeeName}</span> },
    { id: 'method', label: 'Method', mobile: 'subtitle', render: (p) => `${labelOf(PAYMENT_METHODS, p.method)}${p.transactionRef ? ` · ${p.transactionRef}` : ''}` },
    { id: 'amountMinor', label: 'Amount', align: 'right', mobile: 'end', render: (p) => <Money minor={p.amountMinor} currency={p.currency} strike={p.status === 'voided'} /> },
    { id: 'createdByName', label: 'Recorded by', hideBelow: 'lg', mobile: 'hidden' },
    { id: 'status', label: 'Status', mobile: 'hidden', render: (p) => (p.status === 'voided' ? <StatusChip status="voided" /> : <span className="text-muted">Paid</span>) },
    { id: 'statusPhone', label: '', phoneOnly: true, mobile: 'end', render: (p) => p.status === 'voided' && <StatusChip status="voided" /> },
  ];

  const activeCount = [employeeId, method !== 'all', status !== 'all'].filter(Boolean).length;

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle="Money paid to employees. Each payment settles the oldest unpaid work first."
        actions={can('payments:write') && !mobile && (
          <Button variant="contained" startIcon={<PaymentsOutlinedIcon />} onClick={() => quick.recordPayment({ employeeId })}>Record payment</Button>
        )}
      />
      <Tabs value={tab} onChange={(_, v) => setTab(v)} className="work-page__tabs">
        <Tab value="payments" label="History" />
        <Tab value="balances" label="Owed" />
      </Tabs>

      {tab === 'balances' ? <Balances /> : (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            searchPlaceholder="Search employee, reference, notes"
            activeCount={activeCount}
            onClear={() => { setEmployeeId(''); setMethod('all'); setStatus('all'); }}
          >
            <PeriodSelect value={period} onChange={setPeriod} />
            <EntityAutocomplete label="Employee" options={employees.options} value={employeeId} onChange={setEmployeeId} />
            <SelectField label="Method" options={PAYMENT_METHODS} allLabel="All methods" value={method} onChange={(e) => setMethod(e.target.value)} />
            <SelectField label="Status" options={PAYMENT_STATUSES} allLabel="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} />
          </FilterBar>
          <SummaryStrip
            items={[
              { label: 'Payments', value: totals.count },
              { label: 'Total paid', value: <Money minor={totals.amount} /> },
              totals.voided > 0 && { label: 'Voided, excluded', value: totals.voided },
            ]}
          />
          {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
            <DataTable
              columns={columns}
              rows={q.data}
              loading={q.loading}
              onRowClick={(p) => quick.viewPayment(p.id)}
              defaultSort={{ id: 'date', direction: 'desc' }}
              avatar={(p) => ({ name: p.employeeName, id: p.employeeId })}
              group={{ sortId: 'date', key: (p) => p.date, label: (d) => (d === todayISO() ? 'Today' : dayjs(d).format('dddd D MMM')) }}
              rowClassName={(p) => (p.status === 'voided' ? 'row--muted' : '')}
              emptyTitle="No payments in this period"
              emptyMessage="Payments are listed by the date the money was handed over."
              ariaLabel="Payments"
            />
          )}
        </>
      )}
    </div>
  );
}
