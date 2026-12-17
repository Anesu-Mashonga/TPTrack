import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Button, IconButton, Snackbar } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import './NotifyContext.scss';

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
        sx={{ bottom: { xs: 'calc(84px + env(safe-area-inset-bottom))', md: 24 } }}
      >
        {current ? (
          <div className={`toast toast--${current.severity}`} role={current.severity === 'error' ? 'alert' : 'status'}>
            <span className="toast__icon" aria-hidden>
              {current.severity === 'success' ? (
                <CheckRoundedIcon fontSize="small" className="toast__tick" />
              ) : current.severity === 'error' ? <ErrorOutlineRoundedIcon fontSize="small" /> : <InfoOutlinedIcon fontSize="small" />}
            </span>
            <span className="toast__message">{current.message}</span>
            {current.actionLabel && (
              <Button size="small" className="toast__action" onClick={() => { current.onAction?.(); close(); }}>
                {current.actionLabel}
              </Button>
            )}
            <IconButton size="small" aria-label="Dismiss" className="toast__close" onClick={close}><CloseRoundedIcon fontSize="small" /></IconButton>
          </div>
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
