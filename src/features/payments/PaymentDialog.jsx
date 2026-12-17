import { useEffect, useMemo } from 'react';
import {
  Alert, Button, Skeleton, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { paymentsApi } from '@/api';
import FormDialog from '@/components/common/FormDialog';
import EntityAutocomplete from '@/components/common/EntityAutocomplete';
import MoneyField from '@/components/common/MoneyField';
import Money from '@/components/common/Money';
import { useForm, applyServerErrors } from '@/hooks/useForm';
import { useApi, useMutation } from '@/hooks/useApi';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import { useEmployeeOptions } from '@/hooks/useLookups';
import { useSettings } from '@/context/SettingsContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { todayISO } from '@/domain/dates';
import { minorToInput, toMinor } from '@/domain/money';
import { planFifoAllocation } from '@/domain/finance';
import { PAYMENT_METHODS } from '@/domain/constants';
import { validatePayment } from '@/domain/validation';
import './PaymentDialog.scss';

const blank = (preset = {}) => ({ employeeId: '', date: todayISO(), amount: '', method: 'cash', transactionRef: '', notes: '', ...preset });

/**
 * Record a payment. Shows the balance owed and previews exactly which work records the
 * payment will settle (oldest first) before saving.
 */
export default function PaymentDialog({ open, onClose, preset }) {
  const { currency, formatDate, formatMoney } = useSettings();
  const notify = useNotify();
  const confirm = useConfirm();
  const form = useForm(blank(preset));
  const { values, setField, setErrors, bind, reset, errors } = form;
  const [idemKey, renewKey] = useIdempotencyKey();

  const employees = useEmployeeOptions({ includeInactive: true, enabled: open });
  const balance = useApi(() => paymentsApi.getEmployeeBalance(values.employeeId), [values.employeeId], { enabled: open && Boolean(values.employeeId) });

  useEffect(() => {
    if (open) {
      reset(blank(preset));
      renewKey();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const options = useMemo(() => employees.options
    .map((o) => ({ ...o, group: o.outstandingMinor > 0 ? 'Owed money' : 'No balance owed' }))
    .sort((a, b) => (a.group === b.group ? a.label.localeCompare(b.label) : a.group === 'Owed money' ? -1 : 1)), [employees.options]);

  const outstanding = balance.data?.financials.outstandingMinor ?? 0;
  const amountMinor = toMinor(values.amount, currency);
  const preview = useMemo(() => {
    if (!balance.data || !Number.isFinite(amountMinor) || amountMinor <= 0) return null;
    return planFifoAllocation(balance.data.unpaid, amountMinor);
  }, [balance.data, amountMinor]);
  const unpaidById = useMemo(() => new Map((balance.data?.unpaid ?? []).map((r) => [r.id, r])), [balance.data]);
  const over = Number.isFinite(amountMinor) && balance.data && amountMinor > outstanding;

  const submit = async (confirmDuplicate = false) => {
    const check = validatePayment(values, { currency });
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    if (over) {
      setErrors({ amount: `Exceeds the outstanding balance of ${formatMoney(outstanding)}` });
      return;
    }
    try {
      const res = await paymentsApi.createPayment({ ...values, currency }, { idempotencyKey: idemKey.current, confirmDuplicate });
      notify.success(`Payment recorded for ${res.employeeName}`);
      renewKey();
      onClose();
    } catch (err) {
      if (err.code === 'POSSIBLE_DUPLICATE') {
        const ok = await confirm({
          title: 'Possible duplicate payment',
          message: `${err.message} Record this payment anyway?`,
          confirmLabel: 'Record anyway',
        });
        if (ok) await submit(true);
        return;
      }
      if (!applyServerErrors(err, setErrors)) notify.error(err);
    }
  };
  const [run, pending] = useMutation(submit);

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Record payment"
      subtitle="Money actually handed to an employee."
      onSubmit={() => run(false)}
      submitLabel={Number.isFinite(amountMinor) && amountMinor > 0 ? `Record ${formatMoney(amountMinor)}` : 'Record payment'}
      pending={pending}
      submitDisabled={balance.data && outstanding <= 0}
    >
      <div className="form-grid">
        <div className="span-2">
          <EntityAutocomplete
            label="Employee"
            required
            autoFocus
            options={options}
            loading={employees.loading}
            value={values.employeeId}
            onChange={(id) => { setField('employeeId', id); setField('amount', ''); }}
            error={Boolean(errors.employeeId)}
            helperText={errors.employeeId}
          />
        </div>

        {values.employeeId && (
          <div className="span-2 payment-dialog__balance">
            {balance.loading && !balance.data ? <Skeleton height={56} /> : balance.data && (
              <>
                <div>
                  <div className="payment-dialog__balance-label">Outstanding balance</div>
                  <div className="payment-dialog__balance-value"><Money minor={outstanding} tone={outstanding > 0 ? 'owed' : undefined} /></div>
                  <div className="payment-dialog__balance-sub">
                    {balance.data.unpaid.length} unpaid record{balance.data.unpaid.length === 1 ? '' : 's'}
                    {balance.data.unpaid[0] && ` · oldest ${formatDate(balance.data.unpaid[0].date)}`}
                  </div>
                </div>
                {outstanding > 0 && (
                  <Button size="small" variant="outlined" onClick={() => setField('amount', minorToInput(outstanding, currency))}>
                    Pay full balance
                  </Button>
                )}
              </>
            )}
          </div>
        )}
        {balance.data && outstanding <= 0 && (
          <Alert severity="info" className="span-2">This employee has no outstanding balance. Payments can only be recorded against earned, unpaid work.</Alert>
        )}

        <MoneyField label="Amount" required currency={currency} {...bind('amount')} error={Boolean(errors.amount) || over} helperText={errors.amount || (over ? `More than the ${formatMoney(outstanding)} owed` : undefined)} />
        <TextField type="date" label="Payment date" required {...bind('date')} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayISO() } }} />

        <div className="span-2">
          <Typography variant="caption" className="text-muted" component="div" sx={{ mb: 0.5 }}>Payment method</Typography>
          <ToggleButtonGroup
            exclusive
            value={values.method}
            onChange={(_, v) => v && setField('method', v)}
            size="small"
            className="payment-dialog__methods"
            aria-label="Payment method"
          >
            {PAYMENT_METHODS.map((m) => <ToggleButton key={m.value} value={m.value}>{m.label}</ToggleButton>)}
          </ToggleButtonGroup>
          {errors.method && <Typography variant="caption" color="error">{errors.method}</Typography>}
        </div>

        <TextField label={values.method === 'cash' ? 'Receipt / reference (optional)' : 'Transaction reference'} {...bind('transactionRef', { helper: values.method !== 'cash' ? 'Recommended for bank and mobile money' : undefined })} />
        <TextField label="Notes" {...bind('notes')} />
      </div>

      {preview && preview.lines.length > 0 && !over && (
        <div className="payment-dialog__preview" aria-live="polite">
          <Typography variant="subtitle2">This payment will settle (oldest first)</Typography>
          <ul>
            {preview.lines.map((l) => {
              const r = unpaidById.get(l.workRecordId);
              const full = l.amountMinor === r.outstandingMinor;
              return (
                <li key={l.workRecordId}>
                  <span className="payment-dialog__preview-date">{formatDate(r.date)}</span>
                  <span className="payment-dialog__preview-desc">{r.projectName || r.location} — {r.description}</span>
                  <span className="payment-dialog__preview-amt">
                    <Money minor={l.amountMinor} />
                    {!full && <span className="text-muted"> of <Money minor={r.outstandingMinor} /></span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <Typography variant="caption" className="text-muted">
            Remaining balance after this payment: <Money minor={outstanding - amountMinor} />
          </Typography>
        </div>
      )}
    </FormDialog>
  );
}
