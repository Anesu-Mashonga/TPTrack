import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import LoadingScreen from '@/components/common/LoadingScreen';
import EmptyState from '@/components/common/EmptyState';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';

/** Gate: signed in, and optionally holding a permission. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <LoadingScreen />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function RequirePermission({ permission, children }) {
  const { can } = useAuth();
  if (!can(permission)) {
    return <EmptyState icon={LockOutlinedIcon} title="You don't have access to this page" message="Ask an administrator if you need it." />;
  }
  return children;
}
