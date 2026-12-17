import { useState } from 'react';
import {
  Dialog, DialogContent, DialogTitle, IconButton, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { auditApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import FilterBar from '@/components/common/FilterBar';
import PeriodSelect from '@/components/common/PeriodSelect';
import SelectField from '@/components/common/SelectField';
import DataTable from '@/components/common/DataTable';
import ErrorState from '@/components/common/ErrorState';
import { useApi } from '@/hooks/useApi';
import { useDebounced } from '@/hooks/useDebounced';
import { usePeriod } from '@/hooks/usePeriod';
import { useSettings } from '@/context/SettingsContext';
import { useIsPhone } from '@/hooks/useMediaQuery';
import './AuditLogPage.scss';

const ENTITY_TYPES = [
  { value: 'employee', label: 'Employees' },
  { value: 'work', label: 'Work records' },
  { value: 'payment', label: 'Payments' },
  { value: 'project', label: 'Projects' },
  { value: 'settings', label: 'Settings' },
  { value: 'user', label: 'Users & sign-ins' },
  { value: 'system', label: 'System / data' },
];

const show = (v) => {
  if (v === null || v === undefined || v === '') return '-';
  if (typeof v === 'object') return JSON.stringify(v, null, 1);
  return String(v);
};

function ChangeDialog({ entry, onClose }) {
  const { formatDateTime } = useSettings();
  const phone = useIsPhone();
  const keys = entry ? [...new Set([...Object.keys(entry.before || {}), ...Object.keys(entry.after || {})])] : [];
  return (
    <Dialog open={Boolean(entry)} onClose={onClose} maxWidth="md" fullWidth fullScreen={phone}>
      {entry && (
        <>
          <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
            <span>
              {entry.summary}
              <Typography variant="body2" className="text-muted" component="span" sx={{ display: 'block' }}>
                {entry.userName} · {formatDateTime(entry.at)} · <span className="mono">{entry.action}</span> · <span className="mono">{entry.entityId}</span>
              </Typography>
            </span>
            <IconButton onClick={onClose} aria-label="Close" size="small"><CloseRoundedIcon /></IconButton>
          </DialogTitle>
          <DialogContent dividers>
            {keys.length === 0 ? (
              <Typography variant="body2" className="text-muted">No field-level values were recorded for this action.</Typography>
            ) : (
              <div className="audit-diff">
                <Table size="small">
                  <TableHead>
                    <TableRow><TableCell>Field</TableCell><TableCell>Before</TableCell><TableCell>After</TableCell></TableRow>
                  </TableHead>
                  <TableBody>
                    {keys.map((k) => (
                      <TableRow key={k}>
                        <TableCell className="mono">{k}</TableCell>
                        <TableCell className="audit-diff__before"><pre>{show(entry.before?.[k])}</pre></TableCell>
                        <TableCell className="audit-diff__after"><pre>{show(entry.after?.[k])}</pre></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <Typography variant="caption" className="text-muted" component="p" sx={{ mt: 2 }}>
              Amounts are stored in minor units (e.g. cents), so 2500 means 25.00.
            </Typography>
          </DialogContent>
        </>
      )}
    </Dialog>
  );
}

export default function AuditLogPage() {
  const { formatDateTime } = useSettings();
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [userId, setUserId] = useState('all');
  const [period, setPeriod] = usePeriod('audit', 'last_30');
  const [open, setOpen] = useState(null);
  const debounced = useDebounced(search);
  const users = useApi(() => auditApi.getAuditUsers(), []);
  const q = useApi(
    () => auditApi.listAuditLogs({ search: debounced, entityType, userId, from: period.from, to: period.to }),
    [debounced, entityType, userId, period.from, period.to],
  );

  const columns = [
    { id: 'at', label: 'When', mobile: 'meta', render: (l) => formatDateTime(l.at), width: 170 },
    { id: 'userName', label: 'User', mobile: 'meta', hideBelow: 'md' },
    { id: 'summary', label: 'Action', mobile: 'title', render: (l) => <div className="cell-stack"><span>{l.summary}</span><span className="cell-stack__sub mono">{l.action}</span></div> },
    { id: 'entityId', label: 'Record', mobile: 'end', render: (l) => <span className="mono">{l.entityId}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="A permanent, read-only record of every important change and who made it."
        meta={<span className="audit-note"><LockOutlinedIcon fontSize="inherit" /> Entries cannot be edited or deleted</span>}
      />
      <FilterBar
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search summary, record ID, action"
        activeCount={[entityType !== 'all', userId !== 'all'].filter(Boolean).length}
        onClear={() => { setEntityType('all'); setUserId('all'); }}
      >
        <PeriodSelect value={period} onChange={setPeriod} />
        <SelectField label="Area" options={ENTITY_TYPES} allLabel="All areas" value={entityType} onChange={(e) => setEntityType(e.target.value)} />
        <SelectField label="User" options={(users.data ?? []).map((u) => ({ value: u.id, label: u.name }))} allLabel="All users" value={userId} onChange={(e) => setUserId(e.target.value)} />
      </FilterBar>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
        <DataTable
          columns={columns}
          rows={q.data}
          loading={q.loading}
          onRowClick={setOpen}
          defaultSort={{ id: 'at', direction: 'desc' }}
          pageSize={50}
          dense
          emptyTitle="No audit entries match"
          ariaLabel="Audit log"
        />
      )}
      <ChangeDialog entry={open} onClose={() => setOpen(null)} />
    </div>
  );
}
