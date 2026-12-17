import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Autocomplete, Button, Checkbox, Chip, FormControlLabel, Switch, TextField,
} from '@mui/material';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import { workApi } from '@/api';
import PageHeader from '@/components/common/PageHeader';
import SectionCard from '@/components/common/SectionCard';
import PersonAvatar from '@/components/common/PersonAvatar';
import EntityAutocomplete from '@/components/common/EntityAutocomplete';
import MoneyField from '@/components/common/MoneyField';
import Money from '@/components/common/Money';
import EmptyState from '@/components/common/EmptyState';
import { useForm } from '@/hooks/useForm';
import { useMutation } from '@/hooks/useApi';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import { useEmployeeOptions, useProjectOptions, useWorkSuggestions } from '@/hooks/useLookups';
import { useSettings } from '@/context/SettingsContext';
import { useNotify } from '@/context/NotifyContext';
import { todayISO, addDays, hoursBetween } from '@/domain/dates';
import { minorToInput, toMinor } from '@/domain/money';
import { validateWorkRecord } from '@/domain/validation';
import './CrewEntryPage.scss';

const SHARED = { date: todayISO(), projectId: '', clientName: '', location: '', description: '', startTime: '', endTime: '', notes: '', approve: true };

/**
 * Record several employees who worked the same assignment on the same day.
 * Each person still gets an individual record with their own agreed amount.
 */
export default function CrewEntryPage() {
  const navigate = useNavigate();
  const { currency, formatMoney } = useSettings();
  const notify = useNotify();
  const { values, setField, setValues, errors, setErrors, bind } = useForm(SHARED);
  const [defaultAmount, setDefaultAmount] = useState('');
  const [lines, setLines] = useState({}); // employeeId -> { checked, amount }
  const [lineErrors, setLineErrors] = useState({});
  const [idemKey, renewKey] = useIdempotencyKey();

  const employees = useEmployeeOptions();
  const projects = useProjectOptions();
  const suggestions = useWorkSuggestions();

  // Start every employee unchecked with their last agreed amount.
  useEffect(() => {
    setLines((prev) => {
      const next = { ...prev };
      for (const e of employees.options) {
        if (!next[e.id]) next[e.id] = { checked: false, amount: e.lastAmountMinor ? minorToInput(e.lastAmountMinor, currency) : '' };
      }
      return next;
    });
  }, [employees.options, currency]);

  const chosen = employees.options.filter((e) => lines[e.id]?.checked);
  const total = chosen.reduce((t, e) => t + (toMinor(lines[e.id].amount, currency) || 0), 0);
  const hours = hoursBetween(values.startTime, values.endTime);

  const setLine = (id, patch) => {
    setLines((l) => ({ ...l, [id]: { ...l[id], ...patch } }));
    setLineErrors((e) => ({ ...e, [id]: undefined, _none: undefined }));
  };
  const allChecked = employees.options.length > 0 && chosen.length === employees.options.length;
  const toggleAll = () => setLines((l) => Object.fromEntries(Object.entries(l).map(([id, v]) => [id, { ...v, checked: !allChecked }])));
  const applyDefault = () => {
    if (!defaultAmount) return;
    setLines((l) => Object.fromEntries(Object.entries(l).map(([id, v]) => [id, v.checked ? { ...v, amount: defaultAmount } : v])));
  };

  const onProject = (id) => {
    const p = projects.options.find((o) => o.id === id);
    setValues((v) => ({ ...v, projectId: id, location: p ? p.siteLocation : v.location, clientName: p ? p.clientName || '' : v.clientName }));
  };

  const [submit, saving] = useMutation(async () => {
    const shared = { ...values, status: values.approve ? 'approved' : 'draft' };
    const sharedCheck = validateWorkRecord({ ...shared, employeeId: 'x', amount: '1' }, { currency });
    const lErr = {};
    if (!chosen.length) lErr._none = 'Tick at least one employee';
    for (const e of chosen) {
      const minor = toMinor(lines[e.id].amount, currency);
      if (!lines[e.id].amount) lErr[e.id] = 'Amount required';
      else if (Number.isNaN(minor) || minor <= 0) lErr[e.id] = 'Invalid amount';
    }
    setErrors(sharedCheck.errors);
    setLineErrors(lErr);
    if (!sharedCheck.ok || Object.keys(lErr).length) return;

    try {
      const res = await workApi.createWorkBatch(
        { shared: { ...shared, currency }, entries: chosen.map((e) => ({ employeeId: e.id, amount: lines[e.id].amount })) },
        { idempotencyKey: idemKey.current },
      );
      renewKey();
      notify.success(`${res.count} work records saved (${res.batchId})`, { actionLabel: 'View', onAction: () => navigate('/work') });
      setLines((l) => Object.fromEntries(Object.entries(l).map(([id, v]) => [id, { ...v, checked: false }])));
    } catch (err) {
      if (err.fieldErrors) {
        const { lines: le, ...rest } = err.fieldErrors;
        setErrors(rest);
        setLineErrors(le || {});
      }
      notify.error(err);
    }
  });

  const dateChips = useMemo(() => [{ label: 'Today', value: todayISO() }, { label: 'Yesterday', value: addDays(todayISO(), -1) }], []);

  return (
    <form
      className="crew-page"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <PageHeader
        title="Crew entry"
        subtitle="Record everyone who worked the same assignment in one go. Each person gets their own record and amount."
        backTo="/work"
      />

      <div className="crew-page__layout">
        <SectionCard title="Assignment" subtitle="Shared by everyone in this entry">
          <div className="form-grid">
            <div className="crew-page__date">
              <TextField type="date" label="Work date" required {...bind('date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayISO() } }} />
              <div className="crew-page__chips">
                {dateChips.map((c) => (
                  <Chip key={c.label} label={c.label} size="small" variant={values.date === c.value ? 'filled' : 'outlined'} color={values.date === c.value ? 'primary' : 'default'} onClick={() => setField('date', c.value)} />
                ))}
              </div>
            </div>
            <EntityAutocomplete label="Project (optional)" options={projects.options} value={values.projectId} onChange={onProject} />
            <Autocomplete
              className="span-2"
              freeSolo
              options={suggestions.locations}
              inputValue={values.location}
              onInputChange={(_, v) => setField('location', v)}
              renderInput={(p) => <TextField {...p} label="Location / site" required error={Boolean(errors.location)} helperText={errors.location} />}
            />
            <Autocomplete
              className="span-2"
              freeSolo
              options={suggestions.descriptions}
              inputValue={values.description}
              onInputChange={(_, v) => setField('description', v)}
              renderInput={(p) => <TextField {...p} label="Work performed" required error={Boolean(errors.description)} helperText={errors.description} />}
            />
            <TextField type="time" label="Start time" {...bind('startTime')} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="time" label="End time" {...bind('endTime', { helper: hours ? `${hours} hours` : 'Optional' })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label="Client (optional)" {...bind('clientName')} />
            <TextField label="Notes (optional)" {...bind('notes')} />
            <FormControlLabel
              className="span-2"
              control={<Switch checked={values.approve} onChange={(e) => setField('approve', e.target.checked)} />}
              label={values.approve ? 'Approve now' : 'Save as drafts'}
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Who worked"
          subtitle="Tick each employee and confirm the amount agreed with them"
          action={employees.options.length > 0 && <Button size="small" onClick={toggleAll}>{allChecked ? 'Clear all' : 'Select all'}</Button>}
          flush
        >
          <div className="crew-page__default">
            <MoneyField label="Same amount for everyone ticked" currency={currency} value={defaultAmount} onChange={(e) => setDefaultAmount(e.target.value)} size="small" />
            <Button variant="outlined" onClick={applyDefault} disabled={!defaultAmount || !chosen.length}>Apply</Button>
          </div>
          {lineErrors._none && <Alert severity="error" sx={{ mx: 2, mb: 1 }}>{lineErrors._none}</Alert>}
          {employees.options.length === 0 && !employees.loading ? (
            <EmptyState compact icon={GroupsOutlinedIcon} title="No active employees" />
          ) : (
            <ul className="crew-list">
              {employees.options.map((e) => {
                const line = lines[e.id] ?? { checked: false, amount: '' };
                return (
                  <li key={e.id} className={`crew-list__item${line.checked ? ' is-checked' : ''}`}>
                    <FormControlLabel
                      className="crew-list__who"
                      control={<Checkbox checked={line.checked} onChange={(ev) => setLine(e.id, { checked: ev.target.checked })} />}
                      label={(
                        <span className="crew-list__name">
                          <PersonAvatar name={e.fullName} id={e.id} size={36} />
                          <span className="crew-list__text">
                          <span>{e.fullName}</span>
                          <small>{e.occupation}{e.workedToday && values.date === todayISO() ? ' · already recorded today' : ''}</small>
                          </span>
                        </span>
                      )}
                    />
                    <MoneyField
                      size="small"
                      currency={currency}
                      value={line.amount}
                      onChange={(ev) => setLine(e.id, { amount: ev.target.value, checked: true })}
                      error={Boolean(lineErrors[e.id])}
                      helperText={lineErrors[e.id]}
                      className="crew-list__amount"
                      slotProps={{ htmlInput: { 'aria-label': `Amount for ${e.fullName}` } }}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      </div>

      <div className="crew-page__footer">
        <div className="crew-page__tally">
          <span className="crew-page__tally-total num"><Money minor={total} /></span>
          <span className="crew-page__tally-sub">
            {chosen.length} {chosen.length === 1 ? 'person' : 'people'}{chosen.length > 0 ? ` · avg ${formatMoney(Math.round(total / chosen.length))}` : ''}
          </span>
        </div>
        <div className="crew-page__footer-actions">
          <Button className="crew-page__cancel" onClick={() => navigate('/work')}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || !chosen.length}>
            Save {chosen.length || ''} record{chosen.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>
    </form>
  );
}
