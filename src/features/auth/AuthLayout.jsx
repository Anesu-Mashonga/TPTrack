import { Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { settingsApi } from '@/api';
import { useApi } from '@/hooks/useApi';
import BrandMark from '@/components/layout/BrandMark';
import ThemeToggle from '@/components/layout/ThemeToggle';
import './AuthLayout.scss';

const POINTS = [
  'Record a day of field work in under a minute',
  'Know exactly what each worker is owed',
  'Pay against the oldest unpaid work automatically',
  'Reports for attendance, payments and project labour',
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
          <Typography variant="h2" component="p" className="auth__headline">Field crews, attendance and pay — in one place.</Typography>
          <ul className="auth__points">
            {POINTS.map((p) => <li key={p}><CheckRoundedIcon fontSize="small" />{p}</li>)}
          </ul>
        </div>
        <div className="auth__foot">Works offline once installed · Data stays on this device in preview mode</div>
      </aside>
      <main className="auth__main">
        <div className="auth__toggle"><ThemeToggle /></div>
        <div className="auth__card">
          <div className="auth__mobile-brand"><BrandMark size={34} /><span>TPTrack</span></div>
          <Typography variant="h1" component="h1" className="auth__title">{title}</Typography>
          {subtitle && <Typography variant="body2" className="auth__subtitle">{subtitle}</Typography>}
          {children}
        </div>
      </main>
    </div>
  );
}
