import { createContext, useContext, useMemo } from 'react';
import { settingsApi } from '@/api';
import { useApi } from '@/hooks/useApi';
import { formatMoney as fmtMoney } from '@/domain/money';
import { dayjs } from '@/domain/dates';
import { DEFAULT_SETTINGS } from '@/api/seed/seedData';
import { useAuth } from './AuthContext';

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const { status } = useAuth();
  const { data, reload } = useApi(() => settingsApi.getSettings(), [], { enabled: status === 'authenticated' });
  const settings = data ?? DEFAULT_SETTINGS;

  const value = useMemo(() => {
    const timeFmt = settings.timeFormat === '12h' ? 'h:mm A' : 'HH:mm';
    return {
      settings,
      currency: settings.currency,
      reload,
      formatMoney: (minor, currency = settings.currency, opts) => fmtMoney(minor, currency, opts),
      formatDate: (iso) => (iso ? dayjs(iso).format(settings.dateFormat) : '—'),
      formatDateShort: (iso) => (iso ? dayjs(iso).format(settings.dateFormat.replace(/[\s/-]?YYYY|YYYY[\s/-]?/, '')) : '—'),
      formatTime: (hhmm) => (hhmm ? dayjs(`2000-01-01T${hhmm}`).format(timeFmt) : '—'),
      formatDateTime: (iso) => (iso ? dayjs(iso).format(`${settings.dateFormat} ${timeFmt}`) : '—'),
    };
  }, [settings, reload]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
