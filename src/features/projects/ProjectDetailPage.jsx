import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, ListItemIcon, Menu, MenuItem, Tab, Tabs } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { projectsApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import StatCard, { StatGrid } from '@/components/common/StatCard';
import SectionCard from '@/components/common/SectionCard';
import DetailList from '@/components/common/DetailList';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import Money from '@/components/common/Money';
import ErrorState from '@/components/common/ErrorState';
import LoadingScreen from '@/components/common/LoadingScreen';
import { useApi, useMutation } from '@/hooks/useApi';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useAuth } from '@/context/AuthContext';
import { todayISO } from '@/domain/dates';
import './ProjectDetailPage.scss';

export default function ProjectDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { formatDate } = useSettings();
  const quick = useQuickActions();
  const notify = useNotify();
  const confirm = useConfirm();
  const { can } = useAuth();
  const [tab, setTab] = useState('employees');
  const [menuEl, setMenuEl] = useState(null);
  const q = useApi(() => projectsApi.getProject(id), [id]);
  const p = q.data?.project;
  const canEdit = can('projects:write');

  const [changeStatus] = useMutation(async (status) => {
    setMenuEl(null);
    const labels = { completed: 'Mark as completed', archived: 'Archive', active: 'Reopen' };
    const ok = await confirm({
      title: `${labels[status]}: ${p.name}?`,
      message: status === 'archived' ? 'Archived projects are hidden from pickers. Their work history and costs stay in reports.' : undefined,
      confirmLabel: labels[status],
    });
    if (!ok) return;
    try {
      await projectsApi.updateProject(p.id, { ...p, status, actualEndDate: status === 'completed' ? p.actualEndDate || todayISO() : status === 'active' ? '' : p.actualEndDate });
      notify.success('Project updated');
    } catch (err) {
      notify.error(err);
    }
  });

  const [remove] = useMutation(async () => {
    setMenuEl(null);
    const ok = await confirm({ title: `Delete ${p.name}?`, message: 'Only possible when no work has been recorded on it.', confirmLabel: 'Delete', tone: 'danger', typeToConfirm: 'DELETE' });
    if (!ok) return;
    try {
      await projectsApi.deleteProject(p.id);
      notify.success('Project deleted');
      navigate('/projects');
    } catch (err) {
      notify.error(err);
    }
  });

  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (!p) return <LoadingScreen />;
  const { stats, currency } = q.data;

  const employeeColumns = [
    { id: 'employeeName', label: 'Employee', mobile: 'title', render: (r) => <div className="cell-stack"><span className="cell-stack__main">{r.employeeName}</span><span className="cell-stack__sub">{r.occupation}</span></div> },
    { id: 'days', label: 'Days', align: 'right', mobile: 'meta', mobileLabel: 'Days' },
    { id: 'records', label: 'Records', align: 'right', hideBelow: 'md', mobile: 'hidden' },
    { id: 'firstDate', label: 'First day', hideBelow: 'md', mobile: 'hidden', render: (r) => formatDate(r.firstDate) },
    { id: 'lastDate', label: 'Last day', mobile: 'meta', mobileLabel: 'Last', render: (r) => formatDate(r.lastDate) },
    { id: 'earningsMinor', label: 'Labour cost', align: 'right', mobile: 'end', render: (r) => <Money minor={r.earningsMinor} currency={currency} /> },
  ];
  const workColumns = [
    { id: 'date', label: 'Date', mobile: 'meta', render: (r) => formatDate(r.date) },
    { id: 'employeeName', label: 'Employee', mobile: 'title' },
    { id: 'description', label: 'Work', mobile: 'subtitle', render: (r) => <span className="cell-clamp">{r.description}</span> },
    { id: 'location', label: 'Location', hideBelow: 'lg', mobile: 'hidden' },
    { id: 'amountMinor', label: 'Agreed', align: 'right', mobile: 'end', render: (r) => <Money minor={r.amountMinor} currency={r.currency} strike={r.status === 'voided'} /> },
    { id: 'status', label: 'Status', mobile: 'end', render: (r) => <StatusChip status={r.status} /> },
  ];

  return (
    <div className="project-detail">
      <PageHeader
        backTo="/projects"
        eyebrow={p.id}
        title={p.name}
        subtitle={[p.clientName, p.siteLocation].filter(Boolean).join(' · ')}
        meta={<StatusChip status={p.status} tone="project" />}
        actions={(
          <>
            {can('work:write') && p.status !== 'archived' && (
              <>
                <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => quick.recordWork({ projectId: p.id, location: p.siteLocation, clientName: p.clientName })}>Record work</Button>
                <Button variant="outlined" startIcon={<GroupsOutlinedIcon />} onClick={() => navigate('/work/crew')}>Crew entry</Button>
              </>
            )}
            {canEdit && <Button variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => quick.editProject(p)}>Edit</Button>}
            {canEdit && <Button variant="outlined" className="page-header__icon-action" onClick={(e) => setMenuEl(e.currentTarget)} aria-label="More actions" sx={{ minWidth: 0, px: 1 }}><MoreVertRoundedIcon /></Button>}
            <Menu anchorEl={menuEl} open={Boolean(menuEl)} onClose={() => setMenuEl(null)}>
              {p.status === 'active' && <MenuItem onClick={() => changeStatus('completed')}><ListItemIcon><TaskAltRoundedIcon fontSize="small" /></ListItemIcon>Mark as completed</MenuItem>}
              {p.status !== 'archived' && <MenuItem onClick={() => changeStatus('archived')}><ListItemIcon><ArchiveOutlinedIcon fontSize="small" /></ListItemIcon>Archive</MenuItem>}
              {p.status !== 'active' && <MenuItem onClick={() => changeStatus('active')}><ListItemIcon><ReplayRoundedIcon fontSize="small" /></ListItemIcon>Reopen</MenuItem>}
              <MenuItem onClick={remove} sx={{ color: 'error.main' }}><ListItemIcon><DeleteOutlineRoundedIcon fontSize="small" color="error" /></ListItemIcon>Delete</MenuItem>
            </Menu>
          </>
        )}
      />

      <StatGrid columns={4}>
        <StatCard label="Labour cost" value={<Money minor={stats.labourCostMinor} currency={currency} />} hint="Approved work, all time" tone="primary" />
        <StatCard label="Employee workdays" value={stats.workdays} />
        <StatCard label="Employees involved" value={stats.employeeCount} />
        <StatCard label="Last activity" value={stats.lastActivity ? formatDate(stats.lastActivity) : '-'} hint={`${stats.recordCount} approved records`} />
      </StatGrid>

      <div className="project-detail__body">
        <SectionCard title="Details" className="project-detail__info">
          <DetailList items={[
            ['Reference', <span className="mono" key="r">{p.id}</span>],
            ['Client', p.clientName],
            ['Site', p.siteLocation],
            ['Start date', p.startDate ? formatDate(p.startDate) : null],
            ['Expected completion', p.expectedEndDate ? formatDate(p.expectedEndDate) : null],
            ['Actual completion', p.actualEndDate ? formatDate(p.actualEndDate) : null],
            ['Description', p.description],
            ['Notes', p.notes],
          ]}
          />
        </SectionCard>

        <div className="project-detail__main">
          <Tabs value={tab} onChange={(_, v) => setTab(v)} className="project-detail__tabs">
            <Tab value="employees" label={`Employees (${q.data.employees.length})`} />
            <Tab value="work" label={`Work history (${q.data.workRecords.length})`} />
          </Tabs>
          {tab === 'employees' ? (
            <DataTable
              columns={employeeColumns}
              rows={q.data.employees}
              onRowClick={(r) => navigate(`/employees/${r.employeeId}`)}
              defaultSort={{ id: 'days', direction: 'desc' }}
              emptyTitle="No approved work on this project yet"
              ariaLabel="Employees on project"
            />
          ) : (
            <DataTable
              columns={workColumns}
              rows={q.data.workRecords}
              onRowClick={(r) => quick.editWork(r.id)}
              defaultSort={{ id: 'date', direction: 'desc' }}
              rowClassName={(r) => (r.status === 'voided' ? 'row--muted' : '')}
              emptyTitle="No work recorded on this project"
              ariaLabel="Project work history"
            />
          )}
        </div>
      </div>
    </div>
  );
}
