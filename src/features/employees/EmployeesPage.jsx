import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import { employeesApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import FilterBar from '@/components/common/FilterBar';
import SelectField from '@/components/common/SelectField';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import PersonAvatar from '@/components/common/PersonAvatar';
import Money from '@/components/common/Money';
import ErrorState from '@/components/common/ErrorState';
import { useApi } from '@/hooks/useApi';
import { useDebounced } from '@/hooks/useDebounced';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useAuth } from '@/context/AuthContext';
import { EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, labelOf } from '@/domain/constants';

export default function EmployeesPage() {
  const navigate = useNavigate();
  const { formatDate } = useSettings();
  const quick = useQuickActions();
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [employmentType, setEmploymentType] = useState('all');
  const debounced = useDebounced(search);
  const q = useApi(() => employeesApi.listEmployees({ search: debounced, status, employmentType }), [debounced, status, employmentType]);

  const columns = [
    {
      id: 'fullName',
      label: 'Employee',
      mobile: 'title',
      render: (e) => (
        <span className="cell-person">
          <span className="cell-person__avatar"><PersonAvatar name={e.fullName} id={e.id} size={36} /></span>
          <span className="cell-stack">
            <span className="cell-stack__main">{e.fullName}</span>
            <span className="cell-stack__sub mono">{e.id}</span>
          </span>
        </span>
      ),
    },
    { id: 'occupation', label: 'Occupation', mobile: 'subtitle' },
    { id: 'employmentType', label: 'Type', hideBelow: 'lg', mobile: 'hidden', render: (e) => labelOf(EMPLOYMENT_TYPES, e.employmentType) },
    { id: 'phone', label: 'Phone', hideBelow: 'lg', mobile: 'hidden', render: (e) => <a href={`tel:${e.phone.replace(/\s/g, '')}`} onClick={(ev) => ev.stopPropagation()}>{e.phone}</a> },
    { id: 'daysThisMonth', label: 'Days this month', align: 'right', mobile: 'meta', mobileLabel: 'This month', render: (e) => <span className="num">{e.daysThisMonth}</span> },
    { id: 'lastWorkedOn', label: 'Last worked', hideBelow: 'md', mobile: 'meta', mobileLabel: 'Last worked', render: (e) => (e.lastWorkedOn ? formatDate(e.lastWorkedOn) : 'Never') },
    { id: 'outstandingMinor', label: 'Owed', align: 'right', mobile: 'end', render: (e) => <Money minor={e.outstandingMinor} tone={e.outstandingMinor > 0 ? 'owed' : 'muted'} /> },
    { id: 'status', label: 'Status', mobile: 'hidden', render: (e) => <StatusChip status={e.status} /> },
    { id: 'statusPhone', label: '', phoneOnly: true, mobile: 'end', render: (e) => e.status !== 'active' && <StatusChip status={e.status} /> },
  ];

  const activeCount = [status !== 'active', employmentType !== 'all'].filter(Boolean).length;

  return (
    <div>
      <PageHeader
        title="Employees"
        subtitle="Personal details, employment information and financial position for each worker."
        actions={can('employees:write') && (
          <Button variant="contained" startIcon={<PersonAddAltOutlinedIcon />} onClick={() => quick.addEmployee((saved) => navigate(`/employees/${saved.id}`))}>
            Add employee
          </Button>
        )}
      />
      <FilterBar
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search name, ID, phone, occupation"
        activeCount={activeCount}
        onClear={() => { setStatus('active'); setEmploymentType('all'); }}
      >
        <SelectField label="Status" options={EMPLOYEE_STATUSES} allLabel="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} />
        <SelectField label="Employment type" options={EMPLOYMENT_TYPES} allLabel="All types" value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} />
      </FilterBar>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : (
        <DataTable
          columns={columns}
          rows={q.data}
          loading={q.loading}
          onRowClick={(e) => navigate(`/employees/${e.id}`)}
          defaultSort={{ id: 'fullName', direction: 'asc' }}
          avatar={(e) => ({ name: e.fullName, id: e.id })}
          emptyTitle={debounced || activeCount ? 'No employees match' : 'No employees yet'}
          emptyMessage={debounced || activeCount ? 'Try a different search or clear the filters.' : 'Add your first field worker to start recording work.'}
          emptyAction={can('employees:write') && !debounced && !activeCount && <Button variant="contained" onClick={() => quick.addEmployee()}>Add employee</Button>}
          ariaLabel="Employees"
        />
      )}
    </div>
  );
}
