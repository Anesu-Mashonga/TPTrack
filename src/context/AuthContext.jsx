import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '@/api';
import { can as canDo } from '@/domain/permissions';
import { UNAUTHORIZED_EVENT } from '@/hooks/useApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous
  const [sessionExpired, setSessionExpired] = useState(false);

  const refresh = useCallback(async () => {
    const u = await authApi.getCurrentUser();
    setUser(u);
    setStatus(u ? 'authenticated' : 'anonymous');
    return u;
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Any API call that comes back 401 ends the session in the UI.
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setStatus('anonymous');
      setSessionExpired(true);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    const u = await authApi.login(credentials);
    setUser(u);
    setStatus('authenticated');
    setSessionExpired(false);
    return u;
  }, []);

  const signup = useCallback(async (input) => {
    const u = await authApi.signup(input);
    setUser(u);
    setStatus('authenticated');
    return u;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo(() => ({
    user,
    status,
    sessionExpired,
    login,
    signup,
    logout,
    refresh,
    can: (permission) => canDo(user, permission),
  }), [user, status, sessionExpired, login, signup, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
