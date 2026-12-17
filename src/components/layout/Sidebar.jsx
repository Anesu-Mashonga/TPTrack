import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Button, ButtonBase, Divider, ListItemIcon, Menu, MenuItem, Tooltip, Typography } from '@mui/material';
import { motion } from 'motion/react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import UnfoldMoreRoundedIcon from '@mui/icons-material/UnfoldMoreRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import { NAV_ITEMS, isActive } from '@/app/navigation';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useNotify } from '@/context/NotifyContext';
import PersonAvatar from '@/components/common/PersonAvatar';
import BrandMark from './BrandMark';
import ThemeToggle from './ThemeToggle';
import './Sidebar.scss';

/** Desktop navigation rail: brand, the two daily actions, sections, and the account card. */
export default function Sidebar() {
  const { user, can, logout } = useAuth();
  const { settings } = useSettings();
  const quick = useQuickActions();
  const notify = useNotify();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuEl, setMenuEl] = useState(null);

  const items = NAV_ITEMS.filter((i) => can(i.permission));
  const main = items.filter((i) => !i.section);
  const admin = items.filter((i) => i.section === 'admin');

  const handleLogout = async () => {
    setMenuEl(null);
    await logout();
    notify.info('You have been signed out');
    navigate('/login');
  };

  const renderItem = (item) => {
    const Icon = item.icon;
    const active = isActive(item, pathname);
    return (
      <li key={item.to}>
        <NavLink to={item.to} end={item.end} className={`sidebar__link${active ? ' is-active' : ''}`}>
          {active && <motion.span layoutId="sidebar-pill" className="sidebar__pill" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
          <Icon className="sidebar__icon" fontSize="small" />
          <span className="sidebar__label">{item.label}</span>
        </NavLink>
      </li>
    );
  };

  return (
    <nav className="sidebar" aria-label="Main navigation">
      <div className="sidebar__brand">
        <BrandMark size={32} />
        <div className="sidebar__brand-text">
          <span className="sidebar__app">TPTrack</span>
          <span className="sidebar__business" title={settings.businessName}>{settings.businessName}</span>
        </div>
      </div>

      {(can('work:write') || can('payments:write')) && (
        <div className="sidebar__actions">
          {can('work:write') && (
            <Tooltip title={<>Shortcut <kbd>W</kbd></>} placement="right">
              <Button variant="contained" fullWidth startIcon={<AddRoundedIcon />} onClick={() => quick.recordWork()}>Record work</Button>
            </Tooltip>
          )}
          {can('payments:write') && (
            <Tooltip title={<>Shortcut <kbd>P</kbd></>} placement="right">
              <Button variant="outlined" fullWidth startIcon={<PaymentsOutlinedIcon />} onClick={() => quick.recordPayment()}>Record payment</Button>
            </Tooltip>
          )}
        </div>
      )}

      <ul className="sidebar__list">{main.map(renderItem)}</ul>
      {admin.length > 0 && (
        <>
          <div className="sidebar__section">Admin</div>
          <ul className="sidebar__list">{admin.map(renderItem)}</ul>
        </>
      )}

      <div className="sidebar__footer">
        <ButtonBase className="sidebar__account" onClick={(e) => setMenuEl(e.currentTarget)} aria-haspopup="menu" aria-label="Account menu">
          <PersonAvatar name={user?.name} id={user?.id} size={34} />
          <span className="sidebar__account-text">
            <span className="sidebar__account-name">{user?.name}</span>
            <span className="sidebar__account-role">{user?.role === 'admin' ? 'Administrator' : 'Read-only'}</span>
          </span>
          <UnfoldMoreRoundedIcon fontSize="small" className="sidebar__account-chevron" />
        </ButtonBase>
        <ThemeToggle />
      </div>

      <Menu
        anchorEl={menuEl}
        open={Boolean(menuEl)}
        onClose={() => setMenuEl(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <div className="sidebar__menu-user">
          <Typography variant="subtitle2">{user?.name}</Typography>
          <Typography variant="caption" className="text-muted">{user?.email}</Typography>
        </div>
        <Divider sx={{ my: 0.5 }} />
        <MenuItem onClick={() => { setMenuEl(null); navigate('/settings?tab=account'); }}>
          <ListItemIcon><KeyRoundedIcon fontSize="small" /></ListItemIcon>Change password
        </MenuItem>
        <MenuItem onClick={handleLogout}>
          <ListItemIcon><LogoutRoundedIcon fontSize="small" /></ListItemIcon>Sign out
        </MenuItem>
      </Menu>
    </nav>
  );
}
