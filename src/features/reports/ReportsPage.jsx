import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Button, ButtonBase, List, ListItemButton, ListItemText, ListSubheader, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { reportsApi, projectsApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import FilterBar from '@/components/common/FilterBar';
import BottomSheet from '@/components/common/BottomSheet';
import UnfoldMoreRoundedIcon from '@mui/icons-material/UnfoldMoreRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import PeriodSelect from '@/components/common/PeriodSelect';
import SelectField from '@/components/common/SelectField';
import EntityAutocomplete from '@/components/common/EntityAutocomplete';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import StatCard, { StatGrid } from '@/components/common/StatCard';
import ErrorState from '@/components/common/ErrorState';
import LoadingScreen from '@/components/common/LoadingScreen';
import { useApi, useMutation } from '@/hooks/useApi';
import { usePeriod } from '@/hooks/usePeriod';
import { useEmployeeOptions } from '@/hooks/useLookups';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useSettings } from '@/context/SettingsContext';
import { useNotify } from '@/context/NotifyContext';
import { formatCell } from '@/utils/reportFormat';
import { exportCSV, exportPDF } from '@/utils/exporters';
import {
  EMPLOYEE_STATUSES, WORK_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, labelOf,
} from '@/domain/constants';
import { PERIOD_PRESETS } from '@/domain/dates';
import './ReportsPage.scss';

const DEFAULT_FILTERS = {
  employeeId: '', projectId: '', location: '', employmentStatus: 'all', workStatus: 'all', paymentMethod: 'all', paymentStatus: 'completed', granularity: 'day',
};

/** Cheap inline bar for "bar" columns — length encodes value relative to the column max. */
function InlineBar({ value, max, children }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <span className="inline-bar">
      <span className="inline-bar__track"><span className="inline-bar__fill" style={{ width: `${pct}%` }} /></span>
      <span className="inline-bar__value">{children}</span>
    </span>
  );
}

export default function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const mobile = useIsMobile();
  const fmt = useSettings();
  const notify = useNotify();
  const options = useApi(() => reportsApi.getReportOptions(), []);
  const employees = useEmployeeOptions({ includeInactive: true });
  const projectsQ = useApi(() => projectsApi.listProjects({ status: 'all' }), []);
  const projectOptions = useMemo(() => [
    { id: 'none', label: 'No project (one-off work)' },
    ...(projectsQ.data ?? []).map((p) => ({ id: p.id, label: p.name, secondary: `${p.id} · ${p.status}` })),
  ], [projectsQ.data]);

  const reportId = params.get('report') || 'employee-summary';
  const [pickerOpen, setPickerOpen] = useState(false);
  const [period, setPeriod] = usePeriod('reports');
  const [filters, setFilters] = useState(() => ({
    ...DEFAULT_FILTERS,
    employeeId: params.get('employeeId') || '',
    projectId: params.get('projectId') || '',
  }));
  const setFilter = (k, v) => setFilters((f) => ({ ...f, [k]: v }));

  const catalogue = options.data?.catalogue ?? [];
  const def = catalogue.find((r) => r.id === reportId);
  const has = (f) => def?.filters.includes(f);

  const runParams = useMemo(() => {
    if (!def) return null;
    const p = {};
    if (has('period')) Object.assign(p, { from: period.from, to: period.to });
    for (const key of ['employeeId', 'projectId', 'location']) if (has(key.replace('Id', '')) && filters[key]) p[key] = filters[key];
    if (has('employmentStatus')) p.employmentStatus = filters.employmentStatus;
    if (has('workStatus')) p.workStatus = filters.workStatus;
    if (has('paymentMethod')) p.paymentMethod = filters.paymentMethod;
    if (has('paymentStatus')) p.paymentStatus = filters.paymentStatus;
    if (has('granularity')) p.granularity = filters.granularity;
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def, period, filters]);

  const report = useApi(() => reportsApi.runReport(reportId, runParams), [reportId, JSON.stringify(runParams)], { enabled: Boolean(runParams) });
  const r = report.data;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [reportId]);

  const selectReport = (id) => {
    const next = new URLSearchParams(params);
    next.set('report', id);
    setParams(next, { replace: true });
  };

  const periodLabel = (() => {
    if (!def) return '';
    if (!has('period') || r?.asOfToday) return `As of ${fmt.formatDate(new Date().toISOString())}`;
    if (!period.from && !period.to) return 'All time';
    const preset = PERIOD_PRESETS.find((p) => p.value === period.preset);
    const range = `${period.from ? fmt.formatDate(period.from) : 'start'} to ${period.to ? fmt.formatDate(period.to) : 'today'}`;
    return preset && preset.value !== 'custom' ? `${preset.label} (${range})` : range;
  })();

  const filterLabels = useMemo(() => {
    if (!runParams) return [];
    const out = [];
    if (runParams.employeeId) out.push(`Employee: ${employees.options.find((e) => e.id === runParams.employeeId)?.label ?? runParams.employeeId}`);
    if (runParams.projectId) out.push(`Project: ${projectOptions.find((p) => p.id === runParams.projectId)?.label ?? runParams.projectId}`);
    if (runParams.location) out.push(`Location: ${runParams.location}`);
    if (runParams.employmentStatus && runParams.employmentStatus !== 'all') out.push(`Employees: ${runParams.employmentStatus}`);
    if (runParams.workStatus && runParams.workStatus !== 'all') out.push(`Work status: ${runParams.workStatus}`);
    if (runParams.paymentMethod && runParams.paymentMethod !== 'all') out.push(`Method: ${labelOf(PAYMENT_METHODS, runParams.paymentMethod)}`);
    if (runParams.paymentStatus && runParams.paymentStatus !== 'all') out.push(`Payments: ${runParams.paymentStatus}`);
    if (runParams.granularity) out.push(`Grouped by ${runParams.granularity}`);
    return out;
  }, [runParams, employees.options, projectOptions]);

  const cellFmt = { formatMoney: fmt.formatMoney, formatDate: fmt.formatDate, currency: r?.currency };

  const [doExport, exporting] = useMutation(async (kind) => {
    const meta = { business: options.data.business, periodLabel, generatedLabel: fmt.formatDateTime(new Date().toISOString()), filterLabels };
    try {
      if (kind === 'csv') exportCSV(r, meta, cellFmt);
      else await exportPDF(r, meta, cellFmt);
      notify.success(`${kind.toUpperCase()} downloaded`);
    } catch (err) {
      notify.error(`Export failed: ${err.message}`);
    }
  });

  const columns = useMemo(() => {
    if (!r) return [];
    const maxes = Object.fromEntries(r.columns.filter((c) => c.bar).map((c) => [c.id, Math.max(0, ...r.rows.map((row) => row[c.id] || 0))]));
    const textCols = r.columns.filter((c) => !['money', 'number', 'percent', 'status', 'date'].includes(c.type) && c.type !== 'id');
    const titleId = (textCols.find((c) => ['employee', 'project', 'period'].includes(c.id)) ?? textCols[0] ?? r.columns[0]).id;
    const endId = [...r.columns].reverse().find((c) => c.type === 'money')?.id;
    return r.columns.map((c) => ({
      id: c.id,
      label: c.label,
      align: ['money', 'number', 'percent'].includes(c.type) ? 'right' : undefined,
      mobile: c.id === titleId ? 'title' : c.id === endId || c.type === 'status' ? 'end' : c.type === 'date' || c.type === 'number' ? 'meta' : 'hidden',
      mobileLabel: c.type === 'number' ? c.label : undefined,
      render: (row) => {
        const v = row[c.id];
        if (c.type === 'status') return v ? <StatusChip status={v} tone={reportId.startsWith('project') ? 'project' : undefined} /> : '-';
        if (c.type === 'id') return <span className="mono">{v}</span>;
        const text = formatCell(c.type, v, cellFmt);
        if (c.bar && !mobile) return <InlineBar value={v || 0} max={maxes[c.id]}>{text}</InlineBar>;
        return c.type === 'money' || c.type === 'number' ? <span className="num">{text}</span> : text;
      },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, mobile, fmt]);

  if (options.error) return <ErrorState error={options.error} onRetry={options.reload} />;
  if (!options.data) return <LoadingScreen />;

  const groups = [...new Set(catalogue.map((c) => c.group))];
  const exportButtons = (
    <div className="reports__exports">
      <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} disabled={!r || exporting || !r.rows.length} onClick={() => doExport('csv')}>CSV</Button>
      <Button variant="outlined" startIcon={<PictureAsPdfOutlinedIcon />} disabled={!r || exporting || !r.rows.length} onClick={() => doExport('pdf')}>PDF</Button>
    </div>
  );
  const activeFilters = [
    has('employee') && filters.employeeId, has('project') && filters.projectId, has('location') && filters.location,
    has('employmentStatus') && filters.employmentStatus !== 'all', has('workStatus') && filters.workStatus !== 'all',
    has('paymentMethod') && filters.paymentMethod !== 'all',
  ].filter(Boolean).length;

  return (
    <div className="reports">
      <PageHeader title="Reports" subtitle="Every figure is calculated from your records at the moment you open it." />

      <div className="reports__layout">
        {mobile ? (
          <>
            <ButtonBase className="reports__picker-mobile" onClick={() => setPickerOpen(true)} aria-haspopup="dialog">
              <span className="reports__picker-text">
                <span className="reports__picker-group">{def?.group}</span>
                <span className="reports__picker-title">{def?.title}</span>
              </span>
              <UnfoldMoreRoundedIcon />
            </ButtonBase>
            <BottomSheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="Choose a report">
              {groups.map((g) => (
                <div key={g} className="reports__sheet-group">
                  <p className="reports__sheet-label">{g}</p>
                  {catalogue.filter((c) => c.group === g).map((c) => (
                    <ButtonBase key={c.id} className={`reports__sheet-item${c.id === reportId ? ' is-active' : ''}`} onClick={() => { setPickerOpen(false); selectReport(c.id); }}>
                      <span>{c.title}</span>
                      {c.id === reportId && <CheckRoundedIcon fontSize="small" />}
                    </ButtonBase>
                  ))}
                </div>
              ))}
            </BottomSheet>
          </>
        ) : (
          <nav className="reports__picker" aria-label="Reports">
            {groups.map((g) => (
              <List key={g} dense subheader={<ListSubheader disableSticky className="reports__group">{g}</ListSubheader>}>
                {catalogue.filter((c) => c.group === g).map((c) => (
                  <ListItemButton key={c.id} selected={c.id === reportId} onClick={() => selectReport(c.id)} className="reports__item">
                    <ListItemText primary={c.title} />
                  </ListItemButton>
                ))}
              </List>
            ))}
          </nav>
        )}

        <section className="reports__main" aria-live="polite">
          <div className="reports__head">
            <div>
              {!mobile && <Typography variant="h2" component="h2" className="reports__title">{def?.title}</Typography>}
              <Typography variant="body2" className="text-muted reports__description">{def?.description}</Typography>
            </div>
            {!mobile && exportButtons}
          </div>

          <FilterBar
            activeCount={activeFilters}
            onClear={() => setFilters((f) => ({ ...DEFAULT_FILTERS, granularity: f.granularity }))}
            trailing={mobile && exportButtons}
          >
            {has('period') && <PeriodSelect value={period} onChange={setPeriod} />}
            {has('granularity') && (
              <ToggleButtonGroup size="small" exclusive value={filters.granularity} onChange={(_, v) => v && setFilter('granularity', v)} aria-label="Group by" className="reports__toggle">
                <ToggleButton value="day">Daily</ToggleButton>
                <ToggleButton value="week">Weekly</ToggleButton>
                <ToggleButton value="month">Monthly</ToggleButton>
              </ToggleButtonGroup>
            )}
            {has('employee') && <EntityAutocomplete label="Employee" options={employees.options} value={filters.employeeId} onChange={(v) => setFilter('employeeId', v)} />}
            {has('project') && <EntityAutocomplete label="Project" options={projectOptions} value={filters.projectId} onChange={(v) => setFilter('projectId', v)} />}
            {has('location') && (
              <SelectField label="Location" options={options.data.locations.map((l) => ({ value: l, label: l }))} allLabel="All locations" allValue="" value={filters.location} onChange={(e) => setFilter('location', e.target.value)} />
            )}
            {has('employmentStatus') && <SelectField label="Employment status" options={EMPLOYEE_STATUSES} allLabel="All employees" value={filters.employmentStatus} onChange={(e) => setFilter('employmentStatus', e.target.value)} />}
            {has('workStatus') && <SelectField label="Record status" options={WORK_STATUSES} allLabel="All statuses" value={filters.workStatus} onChange={(e) => setFilter('workStatus', e.target.value)} />}
            {has('paymentMethod') && <SelectField label="Payment method" options={PAYMENT_METHODS} allLabel="All methods" value={filters.paymentMethod} onChange={(e) => setFilter('paymentMethod', e.target.value)} />}
            {has('paymentStatus') && <SelectField label="Payment status" options={PAYMENT_STATUSES} allLabel="All, incl. voided" value={filters.paymentStatus} onChange={(e) => setFilter('paymentStatus', e.target.value)} />}
          </FilterBar>

          <Typography variant="caption" className="text-muted reports__period" component="p">
            {periodLabel} · {r?.currency ?? fmt.currency}{filterLabels.length ? ` · ${filterLabels.join(' · ')}` : ''}
          </Typography>

          {report.error && <ErrorState error={report.error} onRetry={report.reload} title="Could not run this report" />}

          {r && (
            <StatGrid columns={Math.min(5, Math.max(3, r.summary.length))}>
              {r.summary.map((s) => (
                <StatCard key={s.label} label={s.label} value={s.type === 'money' ? fmt.formatMoney(s.value, r.currency) : s.value.toLocaleString()} />
              ))}
            </StatGrid>
          )}

          <div className="reports__table">
            <DataTable
              key={reportId}
              columns={columns}
              rows={r?.rows}
              loading={report.loading}
              defaultSort={null}
              pageSize={50}
              emptyTitle="No records for these filters"
              emptyMessage="Try a longer period or remove some filters."
              ariaLabel={def?.title}
              dense
            />
          </div>

          {r?.notes?.length > 0 && (
            <ul className="reports__notes">
              {r.notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
