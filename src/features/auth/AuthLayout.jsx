import { Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { settingsApi } from '@/api';
import { useApi } from '@/hooks/useApi';
import BrandMark from '@/components/layout/BrandMark';
import ThemeToggle from '@/components/layout/ThemeToggle';
import './AuthLayout.scss';

const POINTS = [
  'Record a day of field work in under a minute',
  'See exactly what each worker is owed',
  'Payments settle the oldest unpaid work first',
  'Attendance, payment and project labour reports',
];

export default function AuthLayout({ title, subtitle, children }) {
  const info = useApi(() => settingsApi.getPublicSettings(), []);
  return (
    <div className="auth">
      <aside className="auth__panel">
        <div className="auth__brand">
          <BrandMark size={40} />
          <div>
            <div className="auth__app">TPTrack</div>
            <div className="auth__business">{info.data?.businessName ?? 'Workforce manager'}</div>
          </div>
        </div>
        <div className="auth__pitch">
          <Typography variant="h2" component="p" className="auth__headline">Every shift recorded. Every payment accounted for.</Typography>
          <ul className="auth__points">
            {POINTS.map((p) => <li key={p}><CheckRoundedIcon fontSize="small" />{p}</li>)}
          </ul>
        </div>
        <div className="auth__foot">Works offline once installed. In preview mode, data stays on this device.</div>
      </aside>
      <main className="auth__main">
        <div className="auth__toggle"><ThemeToggle /></div>
        <div className="auth__card">
          <Typography variant="h1" component="h1" className="auth__title">{title}</Typography>
          {subtitle && <Typography variant="body2" className="auth__subtitle">{subtitle}</Typography>}
          {children}
        </div>
      </main>
    </div>
  );
}
