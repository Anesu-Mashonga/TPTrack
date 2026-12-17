import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Avatar, BottomNavigation, BottomNavigationAction, Button, Divider, Drawer, IconButton, ListItemIcon, Menu, MenuItem,
  SpeedDial, SpeedDialAction, SpeedDialIcon, Tooltip, Typography,
} from '@mui/material';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import { useNavigate } from 'react-router-dom';
import { NAV_ITEMS, BOTTOM_NAV } from '@/app/navigation';
import { useAuth } from '@/context/AuthContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useNotify } from '@/context/NotifyContext';
import LoadingScreen from '@/components/common/LoadingScreen';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import BrandMark from './BrandMark';
import './AppShell.scss';

function initials(name = '') {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

export default function AppShell() {
  const mobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuEl, setMenuEl] = useState(null);
  const [dialOpen, setDialOpen] = useState(false);
  const { user, logout, can } = useAuth();
  const quick = useQuickActions();
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();

  const canWork = can('work:write');
  const canPay = can('payments:write');

  const bottomItems = NAV_ITEMS.filter((i) => BOTTOM_NAV.includes(i.to) && can(i.permission));
  const bottomValue = bottomItems.find((i) => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)))?.to ?? 'more';

  const handleLogout = async () => {
    setMenuEl(null);
    await logout();
    notify.info('You have been signed out');
    navigate('/login');
  };

  return (
    <div className="app-shell">
      {!mobile && (
        <aside className="app-shell__sidebar">
          <Sidebar />
        </aside>
      )}
      {mobile && (
        <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} slotProps={{ paper: { className: 'app-shell__drawer' } }}>
          <Sidebar onNavigate={() => setDrawerOpen(false)} />
        </Drawer>
      )}

      <div className="app-shell__main">
        <header className="topbar">
          {mobile && (
            <>
              <IconButton aria-label="Open navigation" onClick={() => setDrawerOpen(true)} edge="start"><MenuRoundedIcon /></IconButton>
              <div className="topbar__brand"><BrandMark size={26} /><span>TPTrack</span></div>
            </>
          )}
          <div className="topbar__spacer" />
          {!mobile && canPay && (
            <Tooltip title="Record a payment (P)">
              <Button variant="outlined" startIcon={<PaymentsOutlinedIcon />} onClick={() => quick.recordPayment()}>Record payment</Button>
            </Tooltip>
          )}
          {!mobile && canWork && (
            <Tooltip title="Record daily work (W)">
              <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => quick.recordWork()}>Record work</Button>
            </Tooltip>
          )}
          <ThemeToggle />
          <Tooltip title="Account">
            <IconButton onClick={(e) => setMenuEl(e.currentTarget)} aria-label="Account menu" aria-haspopup="menu" size="small">
              <Avatar className="topbar__avatar">{initials(user?.name)}</Avatar>
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={menuEl}
            open={Boolean(menuEl)}
            onClose={() => setMenuEl(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            <div className="topbar__user">
              <Typography variant="subtitle2">{user?.name}</Typography>
              <Typography variant="caption" className="text-muted">{user?.email}</Typography>
            </div>
            <Divider />
            <MenuItem onClick={() => { setMenuEl(null); navigate('/settings?tab=account'); }}>
              <ListItemIcon><KeyRoundedIcon fontSize="small" /></ListItemIcon>Change password
            </MenuItem>
            <MenuItem onClick={handleLogout}>
              <ListItemIcon><LogoutRoundedIcon fontSize="small" /></ListItemIcon>Sign out
            </MenuItem>
          </Menu>
        </header>

        <main className="app-shell__content" id="main">
          <Suspense fallback={<LoadingScreen />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {mobile && (canWork || canPay) && (
        <SpeedDial
          ariaLabel="Quick actions"
          className="app-shell__fab"
          icon={<SpeedDialIcon />}
          open={dialOpen}
          onOpen={() => setDialOpen(true)}
          onClose={() => setDialOpen(false)}
        >
          {canWork && <SpeedDialAction icon={<EventNoteOutlinedIcon />} slotProps={{ tooltip: { title: 'Record work', open: true } }} onClick={() => { setDialOpen(false); quick.recordWork(); }} />}
          {canWork && <SpeedDialAction icon={<GroupsOutlinedIcon />} slotProps={{ tooltip: { title: 'Crew entry', open: true } }} onClick={() => { setDialOpen(false); navigate('/work/crew'); }} />}
          {canPay && <SpeedDialAction icon={<PaymentsOutlinedIcon />} slotProps={{ tooltip: { title: 'Record payment', open: true } }} onClick={() => { setDialOpen(false); quick.recordPayment(); }} />}
          {can('employees:write') && <SpeedDialAction icon={<PersonAddAltOutlinedIcon />} slotProps={{ tooltip: { title: 'Add employee', open: true } }} onClick={() => { setDialOpen(false); quick.addEmployee(); }} />}
        </SpeedDial>
      )}

      {mobile && (
        <BottomNavigation value={bottomValue} className="app-shell__bottomnav" showLabels component="nav" aria-label="Primary">
          {bottomItems.map((i) => {
            const Icon = i.icon;
            return <BottomNavigationAction key={i.to} value={i.to} label={i.short} icon={<Icon />} component={NavLink} to={i.to} end={i.end} />;
          })}
          <BottomNavigationAction value="more" label="More" icon={<MoreHorizRoundedIcon />} onClick={() => setDrawerOpen(true)} />
        </BottomNavigation>
      )}
    </div>
  );
}
