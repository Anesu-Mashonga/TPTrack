import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: SpaceDashboardOutlinedIcon, permission: 'dashboard:read', end: true },
  { to: '/work', label: 'Daily work', short: 'Work', icon: EventNoteOutlinedIcon, permission: 'work:read' },
  { to: '/payments', label: 'Payments', short: 'Pay', icon: PaymentsOutlinedIcon, permission: 'payments:read' },
  { to: '/employees', label: 'Employees', short: 'People', icon: BadgeOutlinedIcon, permission: 'employees:read' },
  { to: '/projects', label: 'Projects', short: 'Projects', icon: MapOutlinedIcon, permission: 'projects:read' },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: AssessmentOutlinedIcon, permission: 'reports:read' },
  { to: '/audit', label: 'Audit log', short: 'Audit', icon: HistoryOutlinedIcon, permission: 'audit:read', section: 'admin' },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: SettingsOutlinedIcon, permission: 'settings:read', section: 'admin' },
];

/** Phone tab bar: two tabs either side of the central "+" action. Everything else lives under More. */
export const BOTTOM_NAV_LEFT = ['/', '/work'];
export const BOTTOM_NAV_RIGHT = ['/payments'];

export function isActive(item, pathname) {
  return item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
}
