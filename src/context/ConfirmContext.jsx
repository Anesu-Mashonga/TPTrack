import { createContext, useCallback, useContext, useRef, useState } from 'react';
import {
  Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField,
} from '@mui/material';

const ConfirmContext = createContext(null);

/**
 * const result = await confirm({ title, message, confirmLabel, tone: 'danger', requireReason: true })
 * Resolves to false when cancelled, otherwise { reason }.
 */
export function ConfirmProvider({ children }) {
  const [options, setOptions] = useState(null);
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [touched, setTouched] = useState(false);
  const resolver = useRef(null);

  const confirm = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setReason('');
    setTyped('');
    setTouched(false);
    setOptions(opts);
  }), []);

  const finish = (value) => {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  };

  const reasonInvalid = options?.requireReason && reason.trim().length < 3;
  const typeInvalid = options?.typeToConfirm && typed.trim() !== options.typeToConfirm;

  const submit = (e) => {
    e?.preventDefault();
    setTouched(true);
    if (reasonInvalid || typeInvalid) return;
    finish({ reason: reason.trim() });
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={Boolean(options)} onClose={() => finish(false)} maxWidth="xs" fullWidth>
        {options && (
          <form onSubmit={submit} noValidate>
            <DialogTitle>{options.title}</DialogTitle>
            <DialogContent>
              {options.message && <DialogContentText component="div">{options.message}</DialogContentText>}
              {options.requireReason && (
                <TextField
                  autoFocus
                  label={options.reasonLabel || 'Reason'}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  multiline
                  minRows={2}
                  sx={{ mt: 2 }}
                  error={touched && reasonInvalid}
                  helperText={touched && reasonInvalid ? 'A short reason is required (kept in the audit log)' : 'Kept in the audit log'}
                />
              )}
              {options.typeToConfirm && (
                <TextField
                  autoFocus={!options.requireReason}
                  label={`Type ${options.typeToConfirm} to confirm`}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  sx={{ mt: 2 }}
                  error={touched && typeInvalid}
                />
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => finish(false)} color="inherit">{options.cancelLabel || 'Cancel'}</Button>
              <Button type="submit" variant="contained" color={options.tone === 'danger' ? 'error' : 'primary'} autoFocus={!options.requireReason && !options.typeToConfirm}>
                {options.confirmLabel || 'Confirm'}
              </Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}
