import { useSettings } from '@/context/SettingsContext';

/** Formatted money with tabular figures. `tone="owed"` highlights amounts still owed. */
export default function Money({ minor, currency, tone, strike, compact }) {
  const { formatMoney } = useSettings();
  const cls = ['num', 'money', tone && `money--${tone}`, strike && 'money--strike'].filter(Boolean).join(' ');
  return <span className={cls}>{formatMoney(minor, currency, { compact })}</span>;
}
