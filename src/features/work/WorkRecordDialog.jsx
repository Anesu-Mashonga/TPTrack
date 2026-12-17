import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Autocomplete, Button, Chip, Collapse, FormControlLabel, Switch, TextField, Typography,
} from '@mui/material';
import { workApi } from '@/api';
import FormDialog from '@/components/common/FormDialog';
import EntityAutocomplete from '@/components/common/EntityAutocomplete';
import MoneyField from '@/components/common/MoneyField';
import StatusChip from '@/components/common/StatusChip';
import AuditTimeline from '@/components/common/AuditTimeline';
import Money from '@/components/common/Money';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useApi, useMutation } from '@/hooks/useApi';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import { useEmployeeOptions, useProjectOptions, useWorkSuggestions } from '@/hooks/useLookups';
import { useSettings } from '@/context/SettingsContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useAuth } from '@/context/AuthContext';
import { todayISO, addDays, hoursBetween } from '@/domain/dates';
import { minorToInput } from '@/domain/money';
import { validateWorkRecord } from '@/domain/validation';
import './WorkRecordDialog.scss';

const blank = (preset = {}) => ({
  employeeId: '',
  date: todayISO(),
  projectId: '',
  clientName: '',
  location: '',
  description: '',
  amount: '',
  startTime: '',
  endTime: '',
  notes: '',
  approve: true,
  ...preset,
});

function FreeSoloField({ options, value, onChange, label, error, helperText, required, multiline }) {
  return (
    <Autocomplete
      freeSolo
      options={options}
      inputValue={value}
      onInputChange={(_, v) => onChange(v)}
      renderInput={(params) => (
        <TextField {...params} label={label} required={required} error={error} helperText={helperText} multiline={multiline} />
      )}
    />
  );
}

/**
 * Create or edit a single work record. Built for speed: remembers the employee's last
 * agreed amount, fills site details from the project, and "Save & add another" keeps the
 * shared details so a crew can be entered one after another.
 */
export default function WorkRecordDialog({ open, onClose, recordId, preset }) {
  const editing = Boolean(recordId);
  const { currency, formatDateTime } = useSettings();
  const { can } = useAuth();
  const notify = useNotify();
  const confirm = useConfirm();
  const form = useForm(blank(preset));
  const { values, setField, setValues, setErrors, bind, reset } = form;
  const [idemKey, renewKey] = useIdempotencyKey();
  const [showHistory, setShowHistory] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const employeeRef = useRef(null);

  const employees = useEmployeeOptions({ includeInactive: editing, enabled: open });
  const projects = useProjectOptions({ enabled: open });
  const suggestions = useWorkSuggestions({ enabled: open });
  const existing = useApi(() => workApi.getWorkRecord(recordId), [recordId], { enabled: open && editing });
  const record = existing.data?.record;
  const readOnly = editing && (record?.status === 'voided' || !can('work:write'));

  // Initialise when opened.
  useEffect(() => {
    if (!open) return;
    renewKey();
    setSavedCount(0);
    setShowHistory(false);
    if (!editing) reset(blank(preset));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, recordId]);

  useEffect(() => {
    if (open && editing && record) {
      reset({
        employeeId: record.employeeId,
        date: record.date,
        projectId: record.projectId || '',
        clientName: record.clientName || '',
        location: record.location,
        description: record.description,
        amount: minorToInput(record.amountMinor, record.currency),
        startTime: record.startTime || '',
        endTime: record.endTime || '',
        notes: record.notes || '',
        approve: record.status === 'approved',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, record?.id, record?.updatedAt]);

  const onEmployee = (id) => {
    setField('employeeId', id);
    const opt = employees.options.find((o) => o.id === id);
    if (!editing && opt?.lastAmountMinor && !values.amount) setField('amount', minorToInput(opt.lastAmountMinor, currency));
  };

  const onProject = (id) => {
    const p = projects.options.find((o) => o.id === id);
    const prev = projects.options.find((o) => o.id === values.projectId);
    setValues((v) => ({
      ...v,
      projectId: id,
      location: p && (!v.location || v.location === prev?.siteLocation) ? p.siteLocation : v.location,
      clientName: p && (!v.clientName || v.clientName === prev?.clientName) ? p.clientName || '' : v.clientName,
    }));
  };

  const hours = hoursBetween(values.startTime, values.endTime);
  const selectedEmp = employees.options.find((o) => o.id === values.employeeId);

  const [save, saving] = useMutation(async (addAnother) => {
    const payload = { ...values, status: values.approve ? 'approved' : 'draft', currency };
    const check = validateWorkRecord(payload, { currency });
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    try {
      if (editing) {
        await workApi.updateWorkRecord(recordId, payload);
        notify.success('Work record updated');
        onClose();
        return;
      }
      const res = await workApi.createWorkRecord(payload, { idempotencyKey: idemKey.current });
      renewKey();
      notify.success(`Saved work for ${res.employeeName}${payload.status === 'draft' ? ' as draft' : ''}`);
      if (addAnother) {
        setSavedCount((c) => c + 1);
        setValues((v) => ({ ...v, employeeId: '', amount: '', notes: '' }));
        setErrors({});
        setTimeout(() => employeeRef.current?.focus(), 50);
      } else {
        onClose();
      }
    } catch (err) {
      if (!applyServerErrors(err, setErrors)) notify.error(err);
    }
  });

  const [runAction, acting] = useMutation(async (action) => {
    try {
      if (action === 'approve') {
        await workApi.approveWorkRecords([recordId]);
        notify.success('Work record approved');
      } else if (action === 'void') {
        const answer = await confirm({
          title: 'Void this work record?',
          message: record?.allocatedMinor > 0
            ? 'Payments already allocated to this record will be released and re-applied to the employee\'s other unpaid work. The record stays visible in history.'
            : 'It will no longer count towards attendance or earnings. The record stays visible in history.',
          confirmLabel: 'Void record',
          tone: 'danger',
          requireReason: true,
        });
        if (!answer) return;
        const res = await workApi.voidWorkRecord(recordId, answer.reason);
        notify.success(res.creditMinor > 0 ? 'Record voided. Released payment is held as credit for this employee.' : 'Work record voided');
        onClose();
      }
    } catch (err) {
      notify.error(err);
    }
  });

  const dateChips = useMemo(() => [
    { label: 'Today', value: todayISO() },
    { label: 'Yesterday', value: addDays(todayISO(), -1) },
  ], []);

  const pending = saving || acting;

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={editing ? (readOnly ? 'Work record' : 'Edit work record') : 'Record daily work'}
      subtitle={editing && record ? `${record.id} · created ${formatDateTime(record.createdAt)}${record.createdByName ? ` by ${record.createdByName}` : ''}` : savedCount ? `${savedCount} saved in this session` : 'Who worked, where, and what was agreed.'}
      onSubmit={readOnly ? undefined : () => save(false)}
      submitLabel={editing ? 'Save changes' : 'Save'}
      pending={pending}
      maxWidth="sm"
      secondaryAction={!editing && (
        <Button variant="outlined" onClick={() => save(true)} disabled={pending}>Save & add another</Button>
      )}
      extraActions={editing && record && can('work:write') && (
        <>
          {record.status === 'draft' && <Button color="success" onClick={() => runAction('approve')} disabled={pending}>Approve</Button>}
          {record.status !== 'voided' && <Button color="error" onClick={() => runAction('void')} disabled={pending}>Void</Button>}
        </>
      )}
    >
      {editing && record && (
        <div className="work-dialog__status">
          <StatusChip status={record.status} />
          {record.paymentState && <StatusChip status={record.paymentState} />}
          {record.status === 'approved' && record.allocatedMinor > 0 && (
            <Typography variant="body2" className="text-muted">
              <Money minor={record.allocatedMinor} currency={record.currency} /> paid of <Money minor={record.amountMinor} currency={record.currency} />
            </Typography>
          )}
        </div>
      )}
      {record?.status === 'voided' && (
        <Alert severity="info">Voided{record.voidReason ? `: ${record.voidReason}` : ''}. Voided records cannot be edited and do not count towards attendance or earnings.</Alert>
      )}

      <fieldset className="work-dialog__fieldset" disabled={readOnly}>
        <div className="form-grid">
          <div className="span-2">
            <EntityAutocomplete
              label="Employee"
              required
              autoFocus={!editing}
              inputRef={employeeRef}
              options={employees.options}
              loading={employees.loading}
              value={values.employeeId}
              onChange={onEmployee}
              disabled={readOnly}
              error={Boolean(form.errors.employeeId)}
              helperText={form.errors.employeeId || (selectedEmp?.workedToday && values.date === todayISO() && !editing ? 'Already has approved work today — adding another record is fine; it still counts as one day.' : undefined)}
            />
          </div>

          <div className="work-dialog__date">
            <TextField
              type="date"
              label="Work date"
              required
              {...bind('date')}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayISO() } }}
            />
            {!readOnly && (
              <div className="work-dialog__chips">
                {dateChips.map((c) => (
                  <Chip key={c.label} label={c.label} size="small" variant={values.date === c.value ? 'filled' : 'outlined'} color={values.date === c.value ? 'primary' : 'default'} onClick={() => setField('date', c.value)} />
                ))}
              </div>
            )}
          </div>

          <MoneyField
            label="Agreed amount"
            required
            currency={record?.currency || currency}
            {...bind('amount', { helper: selectedEmp?.lastAmountMinor && !editing ? `Last agreed: ${minorToInput(selectedEmp.lastAmountMinor, currency)}` : undefined })}
          />

          <div className="span-2">
            <EntityAutocomplete
              label="Project (optional)"
              options={projects.options}
              loading={projects.loading}
              value={values.projectId}
              onChange={onProject}
              disabled={readOnly}
              error={Boolean(form.errors.projectId)}
              helperText={form.errors.projectId || 'Leave empty for one-off or informal work'}
            />
          </div>

          <div className="span-2">
            <FreeSoloField
              label="Location / site"
              required
              options={suggestions.locations}
              value={values.location}
              onChange={(v) => setField('location', v)}
              error={Boolean(form.errors.location)}
              helperText={form.errors.location}
            />
          </div>

          <div className="span-2">
            <FreeSoloField
              label="Work performed"
              required
              options={suggestions.descriptions}
              value={values.description}
              onChange={(v) => setField('description', v)}
              error={Boolean(form.errors.description)}
              helperText={form.errors.description}
            />
          </div>

          <TextField type="time" label="Start time" {...bind('startTime')} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField
            type="time"
            label="End time"
            {...bind('endTime', { helper: hours ? `${hours} hours` : 'Optional' })}
            slotProps={{ inputLabel: { shrink: true } }}
          />

          <div className="span-2">
            <FreeSoloField
              label="Client (optional)"
              options={suggestions.clients}
              value={values.clientName}
              onChange={(v) => setField('clientName', v)}
              error={Boolean(form.errors.clientName)}
              helperText={form.errors.clientName}
            />
          </div>

          <TextField className="span-2" label="Notes" multiline minRows={2} {...bind('notes')} />

          {!editing && (
            <FormControlLabel
              className="span-2"
              control={<Switch checked={values.approve} onChange={(e) => setField('approve', e.target.checked)} />}
              label={values.approve ? 'Approve now — counts towards attendance and earnings' : 'Save as draft — does not count until approved'}
            />
          )}
        </div>
      </fieldset>

      {editing && existing.data && (
        <div className="work-dialog__history">
          <Button size="small" onClick={() => setShowHistory((s) => !s)}>
            {showHistory ? 'Hide' : 'Show'} change history ({existing.data.history.length})
          </Button>
          <Collapse in={showHistory}>
            <div className="work-dialog__history-body">
              {existing.data.allocations.length > 0 && (
                <div className="work-dialog__allocs">
                  <Typography variant="subtitle2">Payments allocated</Typography>
                  {existing.data.allocations.map((a) => (
                    <div key={a.id} className={`work-dialog__alloc ${a.status !== 'active' ? 'is-released' : ''}`}>
                      <span className="mono">{a.paymentId}</span>
                      <Money minor={a.amountMinor} currency={record.currency} strike={a.status !== 'active'} />
                      {a.status !== 'active' && <span className="text-muted">{a.releaseReason}</span>}
                    </div>
                  ))}
                </div>
              )}
              <AuditTimeline entries={existing.data.history} />
            </div>
          </Collapse>
        </div>
      )}
    </FormDialog>
  );
}
