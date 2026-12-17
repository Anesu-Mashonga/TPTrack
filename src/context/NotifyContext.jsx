import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Alert, Button, Snackbar } from '@mui/material';

const NotifyContext = createContext(null);

/** Toast feedback for actions. Errors stay longer and can carry an action button. */
export function NotifyProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const current = queue[0];

  const push = useCallback((message, severity = 'success', options = {}) => {
    setQueue((q) => [...q, { key: crypto.randomUUID(), message, severity, ...options }]);
  }, []);

  const api = useMemo(() => ({
    success: (m, o) => push(m, 'success', o),
    info: (m, o) => push(m, 'info', o),
    warning: (m, o) => push(m, 'warning', o),
    error: (errOrMsg, o) => push(typeof errOrMsg === 'string' ? errOrMsg : errOrMsg?.message || 'Something went wrong', 'error', o),
  }), [push]);

  const close = (_, reason) => {
    if (reason === 'clickaway') return;
    setQueue((q) => q.slice(1));
  };

  return (
    <NotifyContext.Provider value={api}>
      {children}
      <Snackbar
        key={current?.key}
        open={Boolean(current)}
        autoHideDuration={current?.severity === 'error' ? 8000 : 4000}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 80, md: 24 } }}
      >
        {current ? (
          <Alert
            severity={current.severity}
            variant="filled"
            onClose={close}
            sx={{ minWidth: 280, alignItems: 'center' }}
            action={current.actionLabel ? (
              <Button color="inherit" size="small" onClick={() => { current.onAction?.(); close(); }}>
                {current.actionLabel}
              </Button>
            ) : undefined}
          >
            {current.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotifyContext.Provider>
  );
}

export function useNotify() {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error('useNotify must be used inside NotifyProvider');
  return ctx;
}
