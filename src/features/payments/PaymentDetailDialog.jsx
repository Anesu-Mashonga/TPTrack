import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { paymentsApi } from '@/api';
import FormDialog from '@/components/common/FormDialog';
import DetailList from '@/components/common/DetailList';
import StatusChip from '@/components/common/StatusChip';
import Money from '@/components/common/Money';
import AuditTimeline from '@/components/common/AuditTimeline';
import ErrorState from '@/components/common/ErrorState';
import LoadingScreen from '@/components/common/LoadingScreen';
import { useApi, useMutation } from '@/hooks/useApi';
import { useSettings } from '@/context/SettingsContext';
import { useNotify } from '@/context/NotifyContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useAuth } from '@/context/AuthContext';
import { labelOf, PAYMENT_METHODS } from '@/domain/constants';
import { minorToInput, toMinor } from '@/domain/money';
import './PaymentDetailDialog.scss';

/** Manual re-allocation editor: distribute the payment across unpaid work records. */
function AllocationEditor({ payment, allocations, onDone, onCancel }) {
  const { formatDate, formatMoney } = useSettings();
  const notify = useNotify();
  const balance = useApi(() => paymentsApi.getEmployeeBalance(payment.employeeId), [payment.employeeId]);
  const current = useMemo(() => new Map(allocations.filter((a) => a.status === 'active').map((a) => [a.workRecordId, a])), [allocations]);
  const [amounts, setAmounts] = useState({});
  const [errors, setErrors] = useState({});

  // Candidate rows: records this payment already covers + every other unpaid record.
  const rows = useMemo(() => {
    if (!balance.data) return [];
    const map = new Map();
    for (const r of balance.data.unpaid) map.set(r.id, { id: r.id, date: r.date, description: r.description, place: r.projectName || r.location, available: r.outstandingMinor });
    for (const [rid, a] of current) {
      const row = map.get(rid) ?? { id: rid, date: a.workDate, description: a.description, place: a.projectName || a.location, available: 0 };
      row.available += a.amountMinor;
      map.set(rid, row);
    }
    return [...map.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [balance.data, current]);

  useEffect(() => {
    const init = {};
    for (const [rid, a] of current) init[rid] = minorToInput(a.amountMinor, payment.currency);
    setAmounts(init);
  }, [current, payment.currency]);

  const total = rows.reduce((t, r) => t + (toMinor(amounts[r.id] || '0', payment.currency) || 0), 0);
  const remaining = payment.amountMinor - total;

  const [save, saving] = useMutation(async () => {
    const lines = [];
    const errs = {};
    for (const r of rows) {
      const raw = amounts[r.id];
      if (!raw) continue;
      const minor = toMinor(raw, payment.currency);
      if (Number.isNaN(minor)) errs[r.id] = 'Invalid';
      else if (minor > r.available) errs[r.id] = `Max ${minorToInput(r.available, payment.currency)}`;
      else if (minor > 0) lines.push({ workRecordId: r.id, amountMinor: minor });
    }
    if (remaining < 0) errs._total = 'Allocations exceed the payment amount';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      await paymentsApi.reallocatePayment(payment.id, lines);
      notify.success('Allocation updated');
      onDone();
    } catch (err) {
      if (err.fieldErrors) setErrors(err.fieldErrors);
      notify.error(err);
    }
  });

  if (balance.loading && !balance.data) return <LoadingScreen />;
  return (
    <div className="alloc-editor">
      <Typography variant="body2" className="text-muted">
        Choose which work records this payment covers. Amounts left unallocated are held as credit for the employee and applied automatically to future approved work.
      </Typography>
      <div className="alloc-editor__table">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Work date</TableCell>
              <TableCell>Work</TableCell>
              <TableCell align="right">Can take</TableCell>
              <TableCell align="right" width={140}>Allocate</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{formatDate(r.date)}</TableCell>
                <TableCell><div className="alloc-editor__desc">{r.place} — {r.description}</div><span className="mono text-muted">{r.id}</span></TableCell>
                <TableCell align="right"><Money minor={r.available} currency={payment.currency} /></TableCell>
                <TableCell align="right">
                  <TextField
                    size="small"
                    value={amounts[r.id] ?? ''}
                    onChange={(e) => setAmounts((a) => ({ ...a, [r.id]: e.target.value }))}
                    error={Boolean(errors[r.id])}
                    helperText={errors[r.id]}
                    placeholder="0.00"
                    slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': `Allocate to ${r.id}`, style: { textAlign: 'right' } } }}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className={`alloc-editor__total ${remaining < 0 ? 'is-error' : ''}`}>
        <span>Allocated <Money minor={total} currency={payment.currency} /> of <Money minor={payment.amountMinor} currency={payment.currency} /></span>
        <span>{remaining >= 0 ? `${formatMoney(remaining, payment.currency)} left as credit` : 'Over-allocated'}</span>
      </div>
      {errors._total && <Alert severity="error">{errors._total}</Alert>}
      <div className="alloc-editor__actions">
        <Button onClick={onCancel} color="inherit" disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || remaining < 0}>Save allocation</Button>
      </div>
    </div>
  );
}

export default function PaymentDetailDialog({ open, onClose, paymentId }) {
  const { formatDate, formatDateTime } = useSettings();
  const { can } = useAuth();
  const notify = useNotify();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const q = useApi(() => paymentsApi.getPayment(paymentId), [paymentId], { enabled: open && Boolean(paymentId) });
  const p = q.data?.payment;

  useEffect(() => {
    if (open) setEditing(false);
  }, [open, paymentId]);

  const [doVoid, voiding] = useMutation(async () => {
    const answer = await confirm({
      title: `Void payment ${p.id}?`,
      message: 'The payment stays in the history marked as voided, its allocations are released and the employee\'s outstanding balance is restored.',
      confirmLabel: 'Void payment',
      tone: 'danger',
      requireReason: true,
    });
    if (!answer) return;
    try {
      await paymentsApi.voidPayment(p.id, answer.reason);
      notify.success('Payment voided and balance restored');
    } catch (err) {
      notify.error(err);
    }
  });

  const active = q.data?.allocations.filter((a) => a.status === 'active') ?? [];
  const released = q.data?.allocations.filter((a) => a.status !== 'active') ?? [];

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={p ? `Payment ${p.id}` : 'Payment'}
      subtitle={p ? `Recorded ${formatDateTime(p.createdAt)} by ${p.createdByName}` : undefined}
      maxWidth="md"
      pending={voiding}
      extraActions={p && can('payments:write') && p.status === 'completed' && !editing && (
        <>
          <Button onClick={() => setEditing(true)}>Change allocation</Button>
          <Button color="error" onClick={doVoid} disabled={voiding}>Void payment</Button>
        </>
      )}
    >
      {q.error && <ErrorState error={q.error} onRetry={q.reload} />}
      {!p && !q.error && <LoadingScreen />}
      {p && (
        <>
          {p.status === 'voided' && <Alert severity="warning">Voided {formatDateTime(p.voidedAt)}: {p.voidReason}. It no longer counts as paid.</Alert>}
          <div className="payment-detail__summary">
            <div>
              <div className="payment-detail__amount"><Money minor={p.amountMinor} currency={p.currency} strike={p.status === 'voided'} /></div>
              <StatusChip status={p.status} />
            </div>
            <DetailList items={[
              ['Employee', p.employeeName],
              ['Payment date', formatDate(p.date)],
              ['Method', labelOf(PAYMENT_METHODS, p.method)],
              ['Transaction ref', p.transactionRef],
              ['Notes', p.notes],
              p.status === 'completed' && ['Allocated', <Money key="a" minor={p.allocatedMinor} currency={p.currency} />],
              p.status === 'completed' && p.unallocatedMinor > 0 && ['Unallocated credit', <Money key="c" minor={p.unallocatedMinor} currency={p.currency} />],
            ]}
            />
          </div>

          {editing ? (
            <AllocationEditor payment={p} allocations={q.data.allocations} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
          ) : (
            <div>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Work records settled by this payment</Typography>
              {active.length === 0 ? (
                <Typography variant="body2" className="text-muted">No active allocations.</Typography>
              ) : (
                <div className="payment-detail__table">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Work date</TableCell>
                        <TableCell>Record</TableCell>
                        <TableCell>Work</TableCell>
                        <TableCell align="right">Allocated</TableCell>
                        <TableCell align="right">Record amount</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {active.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>{formatDate(a.workDate)}</TableCell>
                          <TableCell className="mono">{a.workRecordId}</TableCell>
                          <TableCell>{a.projectName || a.location} — {a.description}</TableCell>
                          <TableCell align="right"><Money minor={a.amountMinor} currency={p.currency} /></TableCell>
                          <TableCell align="right"><Money minor={a.recordAmountMinor} currency={p.currency} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {released.length > 0 && (
                <Typography variant="caption" className="text-muted" component="p" sx={{ mt: 1 }}>
                  {released.length} earlier allocation{released.length === 1 ? ' was' : 's were'} released ({[...new Set(released.map((r) => r.releaseReason))].join('; ')}).
                </Typography>
              )}
            </div>
          )}

          <div>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>History</Typography>
            <AuditTimeline entries={q.data.history} />
          </div>
        </>
      )}
    </FormDialog>
  );
}
