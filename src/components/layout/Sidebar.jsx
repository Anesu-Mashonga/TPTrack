import { NavLink } from 'react-router-dom';
import { List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import { NAV_ITEMS } from '@/app/navigation';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import BrandMark from './BrandMark';
import './Sidebar.scss';

export default function Sidebar({ onNavigate }) {
  const { can } = useAuth();
  const { settings } = useSettings();
  const items = NAV_ITEMS.filter((i) => can(i.permission));
  const main = items.filter((i) => !i.section);
  const admin = items.filter((i) => i.section === 'admin');

  const renderItem = (item) => {
    const Icon = item.icon;
    return (
      <ListItemButton
        key={item.to}
        component={NavLink}
        to={item.to}
        end={item.end}
        onClick={onNavigate}
        className="sidebar__link"
      >
        <ListItemIcon className="sidebar__icon"><Icon fontSize="small" /></ListItemIcon>
        <ListItemText primary={item.label} slotProps={{ primary: { className: 'sidebar__label' } }} />
      </ListItemButton>
    );
  };

  return (
    <nav className="sidebar" aria-label="Main navigation">
      <div className="sidebar__brand">
        <BrandMark size={34} />
        <div className="sidebar__brand-text">
          <span className="sidebar__app">TPTrack</span>
          <Typography variant="caption" className="sidebar__business" title={settings.businessName}>{settings.businessName}</Typography>
        </div>
      </div>
      <List className="sidebar__list" dense>{main.map(renderItem)}</List>
      {admin.length > 0 && (
        <>
          <div className="sidebar__section">Administration</div>
          <List className="sidebar__list" dense>{admin.map(renderItem)}</List>
        </>
      )}
    </nav>
  );
}
