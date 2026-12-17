import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ButtonBase, IconButton, Tooltip } from '@mui/material';
import { motion, useReducedMotion } from 'motion/react';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import AddLocationAltOutlinedIcon from '@mui/icons-material/AddLocationAltOutlined';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { NAV_ITEMS, BOTTOM_NAV_LEFT, BOTTOM_NAV_RIGHT, isActive } from '@/app/navigation';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { useQuickActions } from '@/context/QuickActionsContext';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useNotify } from '@/context/NotifyContext';
import LoadingScreen from '@/components/common/LoadingScreen';
import BottomSheet from '@/components/common/BottomSheet';
import PersonAvatar from '@/components/common/PersonAvatar';
import Sidebar from './Sidebar';
import ThemeToggle from './ThemeToggle';
import BrandMark from './BrandMark';
import './AppShell.scss';

const spring = { type: 'spring', stiffness: 520, damping: 40 };

function TabLink({ item, pathname }) {
  const Icon = item.icon;
  const active = isActive(item, pathname);
  return (
    <NavLink to={item.to} end={item.end} className={`tabbar__item${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
      <span className="tabbar__icon">
        {active && <motion.span layoutId="tabbar-pill" className="tabbar__pill" transition={spring} />}
        <Icon />
      </span>
      <span className="tabbar__label">{item.short}</span>
    </NavLink>
  );
}

export default function AppShell() {
  const mobile = useIsMobile();
  const reduce = useReducedMotion();
  const [sheet, setSheet] = useState(null); // 'actions' | 'more' | null
  const { user, logout, can } = useAuth();
  const { settings } = useSettings();
  const quick = useQuickActions();
  const notify = useNotify();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const canWork = can('work:write');
  const canPay = can('payments:write');
  const visible = NAV_ITEMS.filter((i) => can(i.permission));
  const left = visible.filter((i) => BOTTOM_NAV_LEFT.includes(i.to));
  const right = visible.filter((i) => BOTTOM_NAV_RIGHT.includes(i.to));
  const moreItems = visible.filter((i) => !BOTTOM_NAV_LEFT.includes(i.to) && !BOTTOM_NAV_RIGHT.includes(i.to));
  const moreActive = moreItems.some((i) => isActive(i, pathname));

  const run = (fn) => () => {
    setSheet(null);
    fn();
  };

  const handleLogout = async () => {
    setSheet(null);
    await logout();
    notify.info('You have been signed out');
    navigate('/login');
  };

  const actions = [
    canWork && { key: 'work', label: 'Record work', hint: 'One person, one day', icon: EventNoteOutlinedIcon, onClick: () => quick.recordWork(), primary: true },
    canWork && { key: 'crew', label: 'Crew entry', hint: 'Whole crew at one site', icon: GroupsOutlinedIcon, onClick: () => navigate('/work/crew') },
    canPay && { key: 'pay', label: 'Record payment', hint: 'Settles oldest work first', icon: PaymentsOutlinedIcon, onClick: () => quick.recordPayment() },
    can('employees:write') && { key: 'emp', label: 'Add employee', icon: PersonAddAltOutlinedIcon, onClick: () => quick.addEmployee() },
    can('projects:write') && { key: 'proj', label: 'New project', icon: AddLocationAltOutlinedIcon, onClick: () => quick.addProject() },
  ].filter(Boolean);

  return (
    <div className="app-shell">
      {!mobile && (
        <aside className="app-shell__sidebar">
          <Sidebar />
        </aside>
      )}

      <div className="app-shell__main">
        {mobile && (
          <header className="topbar">
            <div className="topbar__brand">
              <BrandMark size={28} />
              <span className="topbar__name">{settings.businessName || 'TPTrack'}</span>
            </div>
            <ThemeToggle />
            <Tooltip title="Account and more">
              <IconButton onClick={() => setSheet('more')} aria-label="Account and more" size="small" className="topbar__avatar">
                <PersonAvatar name={user?.name} id={user?.id} size={32} />
              </IconButton>
            </Tooltip>
          </header>
        )}

        <main className="app-shell__content" id="main">
          <Suspense fallback={<LoadingScreen />}>
            {/* Entrance only: an exit animation around <Outlet> would render the next route inside the leaving one. */}
            <motion.div
              key={pathname}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            >
              <Outlet />
            </motion.div>
          </Suspense>
        </main>
      </div>

      {mobile && (
        <nav className="tabbar" aria-label="Primary">
          {left.map((i) => <TabLink key={i.to} item={i} pathname={pathname} />)}
          {actions.length > 0 ? (
            <div className="tabbar__center">
              <ButtonBase className={`tabbar__fab${sheet === 'actions' ? ' is-open' : ''}`} onClick={() => setSheet(sheet === 'actions' ? null : 'actions')} aria-label="Quick actions" aria-haspopup="dialog">
                <AddRoundedIcon />
              </ButtonBase>
            </div>
          ) : null}
          {right.map((i) => <TabLink key={i.to} item={i} pathname={pathname} />)}
          <button type="button" className={`tabbar__item${moreActive ? ' is-active' : ''}`} onClick={() => setSheet('more')} aria-haspopup="dialog">
            <span className="tabbar__icon">
              {moreActive && <motion.span layoutId="tabbar-pill" className="tabbar__pill" transition={spring} />}
              <MoreHorizRoundedIcon />
            </span>
            <span className="tabbar__label">More</span>
          </button>
        </nav>
      )}

      {mobile && (
        <>
          <BottomSheet open={sheet === 'actions'} onClose={() => setSheet(null)} title="What would you like to record?">
            <div className="action-sheet">
              {actions.map((a, i) => {
                const Icon = a.icon;
                return (
                  <motion.div
                    key={a.key}
                    className={a.primary ? 'action-sheet__wide' : undefined}
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 * i, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <ButtonBase className={`action-tile${a.primary ? ' action-tile--primary' : ''}`} onClick={run(a.onClick)}>
                      <span className="action-tile__icon"><Icon /></span>
                      <span className="action-tile__text">
                        <span className="action-tile__label">{a.label}</span>
                        {a.hint && <span className="action-tile__hint">{a.hint}</span>}
                      </span>
                    </ButtonBase>
                  </motion.div>
                );
              })}
            </div>
          </BottomSheet>

          <BottomSheet open={sheet === 'more'} onClose={() => setSheet(null)}>
            <div className="more-sheet__user">
              <PersonAvatar name={user?.name} id={user?.id} size={44} />
              <div>
                <div className="more-sheet__name">{user?.name}</div>
                <div className="more-sheet__email">{user?.email}</div>
              </div>
            </div>
            <ul className="more-sheet__list">
              {moreItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <ButtonBase className={`more-sheet__link${isActive(item, pathname) ? ' is-active' : ''}`} onClick={run(() => navigate(item.to))}>
                      <span className="more-sheet__icon"><Icon fontSize="small" /></span>
                      <span className="more-sheet__label">{item.label}</span>
                      <ChevronRightRoundedIcon fontSize="small" className="more-sheet__chevron" />
                    </ButtonBase>
                  </li>
                );
              })}
              <li>
                <ButtonBase className="more-sheet__link" onClick={handleLogout}>
                  <span className="more-sheet__icon"><LogoutRoundedIcon fontSize="small" /></span>
                  <span className="more-sheet__label">Sign out</span>
                </ButtonBase>
              </li>
            </ul>
          </BottomSheet>
        </>
      )}
    </div>
  );
}
