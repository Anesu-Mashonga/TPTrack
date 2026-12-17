import { useEffect, useState } from 'react';
import { makePeriod } from '@/domain/dates';
import { useSettings } from '@/context/SettingsContext';

/** Reporting period that defaults to the business preference and is remembered per page. */
export function usePeriod(storageKey, fallbackPreset) {
  const { settings } = useSettings();
  const key = `tptrack.period.${storageKey}`;
  const [period, setPeriod] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved?.preset) return saved.preset === 'custom' ? saved : makePeriod(saved.preset);
    } catch {
      /* ignore */
    }
    return makePeriod(fallbackPreset || settings.defaultReportPeriod || 'this_month');
  });
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify(period));
  }, [key, period]);
  return [period, setPeriod];
}
