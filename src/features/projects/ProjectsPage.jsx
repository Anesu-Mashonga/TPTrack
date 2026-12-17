import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import AddLocationAltOutlinedIcon from '@mui/icons-material/AddLocationAltOutlined';
import { projectsApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import FilterBar from '@/components/common/FilterBar';
import SelectField from '@/components/common/SelectField';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import Money from '@/components/common/Money';
import ErrorState from '@/components/common/ErrorState';
import { useApi } from '@/hooks/useApi';
import { useDebounced } from '@/hooks/useDebounced';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useAuth } from '@/context/AuthContext';
import { PROJECT_STATUSES } from '@/domain/constants';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { formatDate } = useSettings();
  const quick = useQuickActions();
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const debounced = useDebounced(search);
  const q = useApi(() => projectsApi.listProjects({ search: debounced, status }), [debounced, status]);

  const columns = [
    {
      id: 'name',
      label: 'Project',
      mobile: 'title',
      render: (p) => (
        <div className="cell-stack">
          <span className="cell-stack__main">{p.name}</span>
          <span className="cell-stack__sub"><span className="mono">{p.id}</span>{p.clientName ? ` · ${p.clientName}` : ''}</span>
        </div>
      ),
    },
    { id: 'siteLocation', label: 'Site', hideBelow: 'md', mobile: 'subtitle' },
    { id: 'employeeCount', label: 'Employees', align: 'right', hideBelow: 'lg', mobile: 'meta', mobileLabel: 'Employees' },
    { id: 'workdays', label: 'Workdays', align: 'right', mobile: 'meta', mobileLabel: 'Workdays' },
    { id: 'labourCostMinor', label: 'Labour cost', align: 'right', mobile: 'end', render: (p) => <Money minor={p.labourCostMinor} currency={p.currency} /> },
    { id: 'lastActivity', label: 'Last activity', hideBelow: 'lg', mobile: 'hidden', render: (p) => (p.lastActivity ? formatDate(p.lastActivity) : '—') },
    { id: 'status', label: 'Status', mobile: 'end', render: (p) => <StatusChip status={p.status} tone="project" /> },
  ];

  return (
    <div>
      <PageHeader
        title="Projects"
        subtitle="Survey jobs and sites. Work can be recorded with or without a project."
        actions={can('projects:write') && (
          <Button variant="contained" startIcon={<AddLocationAltOutlinedIcon />} onClick={() => quick.addProject((saved) => navigate(`/projects/${saved.id}`))}>New project</Button>
        )}
      />
      <FilterBar search={search} onSearch={setSearch} searchPlaceholder="Search name, client, site, reference" activeCount={status !== 'active' ? 1 : 0} onClear={() => setStatus('active')}>
        <SelectField label="Status" options={PROJECT_STATUSES} allLabel="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} />
      </FilterBar>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
        <DataTable
          columns={columns}
          rows={q.data}
          loading={q.loading}
          onRowClick={(p) => navigate(`/projects/${p.id}`)}
          defaultSort={{ id: 'name', direction: 'asc' }}
          emptyTitle={debounced || status !== 'active' ? 'No projects match' : 'No active projects'}
          emptyMessage="Projects help you see labour cost and crew per job."
          emptyAction={can('projects:write') && <Button variant="contained" onClick={() => quick.addProject()}>New project</Button>}
          ariaLabel="Projects"
        />
      )}
    </div>
  );
}
