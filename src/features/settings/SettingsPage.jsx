import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Autocomplete, Button, MenuItem, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { useColorScheme } from '@mui/material/styles';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import CleaningServicesOutlinedIcon from '@mui/icons-material/CleaningServicesOutlined';
import { settingsApi, authApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import SectionCard from '@/components/common/SectionCard';
import SelectField from '@/components/common/SelectField';
import DataTable from '@/components/common/DataTable';
import StatusChip from '@/components/common/StatusChip';
import ErrorState from '@/components/common/ErrorState';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useApi, useMutation } from '@/hooks/useApi';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { validateSettings } from '@/domain/validation';
import { DATE_FORMATS, TIME_FORMATS, COMMON_CURRENCIES } from '@/domain/constants';
import { ROLES } from '@/domain/permissions';
import { PERIOD_PRESETS } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import './SettingsPage.scss';

function BusinessSettings() {
  const { settings } = useSettings();
  const { can } = useAuth();
  const notify = useNotify();
  const confirm = useConfirm();
  const { colorScheme, mode, setMode } = useColorScheme();
  const { values, bind, setField, errors, setErrors, reset, isDirty } = useForm(settings);
  const readOnly = !can('settings:write');

  useEffect(() => {
    reset(settings);
  }, [settings, reset]);

  const [save, saving] = useMutation(async () => {
    const check = validateSettings(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    if (check.value.currency !== settings.currency) {
      const ok = await confirm({
        title: `Change operating currency to ${check.value.currency}?`,
        message: `Existing records keep their original currency (${settings.currency}). New work and payments will use ${check.value.currency}, and dashboards and reports show ${check.value.currency} figures only.`,
        confirmLabel: 'Change currency',
      });
      if (!ok) return;
    }
    try {
      await settingsApi.updateSettings(values);
      notify.success('Settings saved');
    } catch (err) {
      if (!applyServerErrors(err, setErrors)) notify.error(err);
    }
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="settings__stack"
    >
      <fieldset disabled={readOnly} className="settings__fieldset">
        <SectionCard title="Business details" subtitle="Shown on exported reports.">
          <div className="form-grid">
            <TextField className="span-2" label="Business name" required {...bind('businessName')} />
            <TextField label="Contact phone" {...bind('contactPhone')} />
            <TextField label="Contact email" type="email" {...bind('contactEmail')} />
            <TextField className="span-2" label="Business address" {...bind('address')} />
          </div>
        </SectionCard>
      </fieldset>

      <fieldset disabled={readOnly} className="settings__fieldset">
        <SectionCard title="Money, dates and reporting">
          <div className="form-grid">
            <Autocomplete
              freeSolo
              options={COMMON_CURRENCIES}
              inputValue={values.currency}
              onInputChange={(_, v) => setField('currency', v.toUpperCase())}
              disabled={readOnly}
              renderInput={(p) => (
                <TextField
                  {...p}
                  label="Operating currency"
                  error={Boolean(errors.currency)}
                  helperText={errors.currency || `ISO code. Example: ${formatMoney(125050, /^[A-Z]{3}$/.test(values.currency) ? values.currency : 'USD')}`}
                />
              )}
            />
            <SelectField label="Default reporting period" options={PERIOD_PRESETS.filter((p) => !['custom'].includes(p.value))} {...bind('defaultReportPeriod')} />
            <SelectField label="Date format" options={DATE_FORMATS} {...bind('dateFormat')} />
            <SelectField label="Time format" options={TIME_FORMATS} {...bind('timeFormat')} />
          </div>
        </SectionCard>
      </fieldset>

      <SectionCard title="Appearance" subtitle="Saved on this device.">
        <ToggleButtonGroup exclusive value={mode ?? colorScheme} onChange={(_, v) => v && setMode(v)} aria-label="Colour mode" className="settings__mode">
          <ToggleButton value="light">Light</ToggleButton>
          <ToggleButton value="dark">Dark</ToggleButton>
          <ToggleButton value="system">Match system</ToggleButton>
        </ToggleButtonGroup>
      </SectionCard>

      {!readOnly && (
        <div className="settings__actions">
          <Button color="inherit" onClick={() => reset(settings)} disabled={!isDirty || saving}>Discard changes</Button>
          <Button type="submit" variant="contained" disabled={!isDirty || saving}>Save settings</Button>
        </div>
      )}
    </form>
  );
}

function AccountSettings() {
  const { user } = useAuth();
  const { formatDateTime } = useSettings();
  const notify = useNotify();
  const blank = { currentPassword: '', newPassword: '', confirmPassword: '' };
  const { values, bind, setErrors, reset } = useForm(blank);
  const [save, saving] = useMutation(async () => {
    try {
      await authApi.changePassword(values);
      reset(blank);
      notify.success('Password changed. Other devices have been signed out.');
    } catch (err) {
      if (!applyServerErrors(err, setErrors)) notify.error(err);
    }
  });

  return (
    <div className="settings__stack">
      <SectionCard title="Your account">
        <dl className="detail-list">
          <dt>Name</dt><dd>{user.name}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd><StatusChip status={user.role} /></dd>
          <dt>Last sign-in</dt><dd>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : '—'}</dd>
        </dl>
      </SectionCard>
      <SectionCard title="Change password" subtitle="At least 8 characters with a letter and a number.">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="settings__password"
        >
          <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
          <TextField type="password" label="Current password" autoComplete="current-password" {...bind('currentPassword')} />
          <TextField type="password" label="New password" autoComplete="new-password" {...bind('newPassword')} />
          <TextField type="password" label="Confirm new password" autoComplete="new-password" {...bind('confirmPassword')} />
          <div><Button type="submit" variant="contained" disabled={saving}>Update password</Button></div>
        </form>
      </SectionCard>
    </div>
  );
}

function UsersSettings() {
  const { user: me, can } = useAuth();
  const { formatDateTime } = useSettings();
  const notify = useNotify();
  const q = useApi(() => authApi.listUsers(), []);
  const manage = can('users:manage');
  const [update] = useMutation(async (id, patch) => {
    try {
      await authApi.updateUserAccess(id, patch);
      notify.success('Access updated');
      q.reload();
    } catch (err) {
      notify.error(err);
    }
  });
  const columns = [
    { id: 'name', label: 'Name', mobile: 'title', render: (u) => <div className="cell-stack"><span className="cell-stack__main">{u.name}{u.id === me.id ? ' (you)' : ''}</span><span className="cell-stack__sub">{u.email}</span></div> },
    {
      id: 'role',
      label: 'Role',
      mobile: 'end',
      render: (u) => (manage && u.id !== me.id ? (
        <TextField select size="small" value={u.role} onChange={(e) => update(u.id, { role: e.target.value })} sx={{ minWidth: 150 }} slotProps={{ htmlInput: { 'aria-label': `Role for ${u.name}` } }}>
          {ROLES.map((r) => <MenuItem key={r.value} value={r.value}>{r.label}</MenuItem>)}
        </TextField>
      ) : <StatusChip status={u.role} />),
    },
    { id: 'lastLoginAt', label: 'Last sign-in', mobile: 'meta', hideBelow: 'md', render: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never') },
    {
      id: 'status',
      label: 'Status',
      mobile: 'end',
      render: (u) => (manage && u.id !== me.id ? (
        <Button size="small" color={u.status === 'active' ? 'error' : 'primary'} onClick={() => update(u.id, { status: u.status === 'active' ? 'inactive' : 'active' })}>
          {u.status === 'active' ? 'Disable' : 'Enable'}
        </Button>
      ) : <StatusChip status={u.status} />),
    },
  ];
  return (
    <div className="settings__stack">
      <Alert severity="info">
        New sign-ups get <strong>Read-only</strong> access: they can view records and reports but cannot change anything. An administrator can promote them here.
      </Alert>
      {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : <DataTable columns={columns} rows={q.data} loading={q.loading} ariaLabel="Users" />}
      <SectionCard title="What each role can do">
        <dl className="detail-list">
          {ROLES.map((r) => (
            <div key={r.value} style={{ display: 'contents' }}>
              <dt>{r.label}</dt>
              <dd>{r.description}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    </div>
  );
}

function DataSettings() {
  const notify = useNotify();
  const confirm = useConfirm();
  const { formatDateTime } = useSettings();
  const fileRef = useRef(null);
  const stats = useApi(() => settingsApi.getDataStats(), []);
  const s = stats.data;

  const [backup, backingUp] = useMutation(async () => {
    try {
      const data = await settingsApi.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tptrack-backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify.success('Backup downloaded');
    } catch (err) {
      notify.error(err);
    }
  });

  const [restore, restoring] = useMutation(async (file) => {
    try {
      const data = JSON.parse(await file.text());
      const ok = await confirm({
        title: 'Restore this backup?',
        message: `All current employees, projects, work records and payments will be replaced by the backup from ${data.exportedAt ? formatDateTime(data.exportedAt) : 'an unknown date'}. User accounts are kept.`,
        confirmLabel: 'Restore backup',
        tone: 'danger',
        typeToConfirm: 'RESTORE',
      });
      if (!ok) return;
      await settingsApi.restoreBackup(data);
      notify.success('Backup restored');
    } catch (err) {
      notify.error(err instanceof SyntaxError ? 'That file is not valid JSON.' : err);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  });

  const [run, running] = useMutation(async (action) => {
    const opts = action === 'seed'
      ? { title: 'Remove demonstration data?', message: 'All records marked as demo data are deleted. Records you created yourself are kept. Make a backup first if unsure.', confirmLabel: 'Remove demo data', tone: 'danger', typeToConfirm: 'REMOVE' }
      : { title: 'Reload demonstration data?', message: 'Every employee, project, work record and payment is replaced with the demo set. Your own records will be lost unless you have a backup.', confirmLabel: 'Reload demo data', tone: 'danger', typeToConfirm: 'RESET' };
    const ok = await confirm(opts);
    if (!ok) return;
    try {
      if (action === 'seed') await settingsApi.removeSeedData();
      else await settingsApi.resetDemoData();
      notify.success(action === 'seed' ? 'Demo data removed' : 'Demo data reloaded');
      stats.reload();
    } catch (err) {
      notify.error(err);
    }
  });

  const busy = backingUp || restoring || running;
  return (
    <div className="settings__stack">
      <Alert severity="warning">
        This front-end preview stores data in this browser only. Download backups regularly; clearing browser data deletes everything.
      </Alert>
      <SectionCard title="Stored records">
        {s && (
          <dl className="detail-list">
            <dt>Employees</dt><dd className="num">{s.counts.employees}</dd>
            <dt>Projects</dt><dd className="num">{s.counts.projects}</dd>
            <dt>Work records</dt><dd className="num">{s.counts.workRecords}</dd>
            <dt>Payments</dt><dd className="num">{s.counts.payments}</dd>
            <dt>Payment allocations</dt><dd className="num">{s.counts.allocations}</dd>
            <dt>Audit entries</dt><dd className="num">{s.auditEntries}</dd>
            <dt>Demonstration records</dt><dd className="num">{s.seedRecords}</dd>
            <dt>Storage used</dt><dd className="num">{(s.bytes / 1024).toFixed(0)} KB</dd>
            <dt>Last change</dt><dd>{formatDateTime(s.updatedAt)}</dd>
          </dl>
        )}
      </SectionCard>
      <SectionCard title="Backup and restore" subtitle="Backups contain all business records, settings and the audit log (no passwords).">
        <div className="settings__buttons">
          <Button variant="contained" startIcon={<DownloadOutlinedIcon />} onClick={backup} disabled={busy}>Download backup</Button>
          <Button variant="outlined" startIcon={<UploadFileOutlinedIcon />} onClick={() => fileRef.current?.click()} disabled={busy}>Restore from file</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        </div>
      </SectionCard>
      <SectionCard title="Demonstration data" subtitle="Seed records are flagged so they can be separated from real business records.">
        <div className="settings__buttons">
          <Button variant="outlined" color="error" startIcon={<CleaningServicesOutlinedIcon />} onClick={() => run('seed')} disabled={busy || !s?.seedRecords}>Remove demo data</Button>
          <Button variant="outlined" startIcon={<RestartAltRoundedIcon />} onClick={() => run('reset')} disabled={busy}>Reload demo data</Button>
        </div>
      </SectionCard>
    </div>
  );
}

const TABS = [
  { value: 'business', label: 'Business' },
  { value: 'account', label: 'Account' },
  { value: 'users', label: 'Users & access', permission: 'users:read' },
  { value: 'data', label: 'Data & backup', permission: 'settings:write' },
];

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const { can } = useAuth();
  const tabs = TABS.filter((t) => !t.permission || can(t.permission));
  const tab = tabs.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'business';
  return (
    <div className="settings">
      <PageHeader title="Settings" subtitle="Business details, preferences, your account and data." />
      <Tabs value={tab} onChange={(_, v) => setParams({ tab: v }, { replace: true })} variant="scrollable" allowScrollButtonsMobile className="settings__tabs">
        {tabs.map((t) => <Tab key={t.value} value={t.value} label={t.label} />)}
      </Tabs>
      {!can('settings:write') && tab === 'business' && (
        <Typography variant="body2" className="text-muted" sx={{ mb: 2 }}>You have read-only access. Ask an administrator to change these settings.</Typography>
      )}
      <div className="settings__body">
        {tab === 'business' && <BusinessSettings />}
        {tab === 'account' && <AccountSettings />}
        {tab === 'users' && <UsersSettings />}
        {tab === 'data' && <DataSettings />}
      </div>
    </div>
  );
}
