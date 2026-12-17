import { read, transaction, nextId } from '../db.js';
import { ApiError, invalid, notFound, conflict } from '../errors.js';
import { hashPassword, verifyPassword, randomToken } from '../crypto.js';
import {
  endpoint, authorize, audit, currentUser, publicUser, storeSessionToken, clearSessionToken, getSessionToken,
} from '../server.js';
import { validatePassword, validateSignup } from '@/domain/validation.js';
import { ROLES } from '@/domain/permissions.js';
import { nowISO } from '@/domain/dates.js';

const SESSION_HOURS = 12;
const REMEMBER_DAYS = 30;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 5;

function createSession(draft, userId, remember) {
  const token = randomToken(32);
  const ms = remember ? REMEMBER_DAYS * 864e5 : SESSION_HOURS * 36e5;
  // drop expired sessions while we are here
  draft.sessions = draft.sessions.filter((s) => s.expiresAt > nowISO());
  draft.sessions.push({ token, userId, createdAt: nowISO(), expiresAt: new Date(Date.now() + ms).toISOString(), remember });
  return token;
}

export const login = endpoint(async ({ email, password, remember = false }) => {
  const key = String(email ?? '').trim().toLowerCase();
  if (!key || !password) throw invalid({ email: !key ? 'Email is required' : undefined, password: !password ? 'Password is required' : undefined });

  const { user, attempt } = read((s) => ({
    user: s.users.find((u) => u.email === key) ?? null,
    attempt: s.loginAttempts[key] ?? null,
  }));
  if (attempt?.lockedUntil && attempt.lockedUntil > nowISO()) {
    const mins = Math.ceil((new Date(attempt.lockedUntil) - Date.now()) / 60000);
    throw new ApiError(`Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, { status: 429, code: 'LOCKED' });
  }

  const ok = user && user.status === 'active' && (await verifyPassword(password, user.password));
  if (!ok) {
    transaction((d) => {
      const a = d.loginAttempts[key] ?? { count: 0 };
      a.count += 1;
      if (a.count >= MAX_ATTEMPTS) {
        a.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000).toISOString();
        a.count = 0;
      }
      d.loginAttempts[key] = a;
    });
    // Same message for unknown email and wrong password (no account enumeration).
    throw new ApiError('Incorrect email or password.', { status: 401, code: 'BAD_CREDENTIALS' });
  }

  const token = transaction((d) => {
    delete d.loginAttempts[key];
    const u = d.users.find((x) => x.id === user.id);
    u.lastLoginAt = nowISO();
    audit(d, { user: u, action: 'auth.login', entityType: 'user', entityId: u.id, summary: 'Signed in' });
    return createSession(d, u.id, remember);
  });
  storeSessionToken(token, remember);
  return publicUser({ ...user, lastLoginAt: nowISO() });
}, { minDelay: 350 });

export const signup = endpoint(async (input) => {
  const { ok, errors, value } = validateSignup(input);
  if (!ok) throw invalid(errors);
  if (read((s) => s.users.some((u) => u.email === value.email))) {
    throw invalid({ email: 'An account with this email already exists' });
  }
  const password = await hashPassword(value.password);
  const result = transaction((d) => {
    // First account on an empty system becomes the administrator; later sign-ups are read-only
    // until an administrator promotes them.
    const hasAdmin = d.users.some((u) => u.role === 'admin' && u.status === 'active');
    const user = {
      id: nextId(d, 'user', 'USR', 4),
      name: value.name,
      email: value.email,
      role: hasAdmin ? 'viewer' : 'admin',
      status: 'active',
      password,
      createdAt: nowISO(),
      lastLoginAt: nowISO(),
    };
    d.users.push(user);
    audit(d, { user, action: 'user.signup', entityType: 'user', entityId: user.id, summary: `Account created (${user.role})`, after: { email: user.email, role: user.role } });
    return { user: publicUser(user), token: createSession(d, user.id, false) };
  });
  storeSessionToken(result.token, false);
  return result.user;
}, { minDelay: 400 });

export const logout = endpoint(async () => {
  const token = getSessionToken();
  const user = currentUser();
  if (token) {
    transaction((d) => {
      d.sessions = d.sessions.filter((s) => s.token !== token);
      if (user) audit(d, { user, action: 'auth.logout', entityType: 'user', entityId: user.id, summary: 'Signed out' });
    });
  }
  clearSessionToken();
  return true;
}, { minDelay: 80, jitter: 60 });

/** Returns the signed-in user or null (never throws for a missing session). */
export const getCurrentUser = endpoint(async () => currentUser(), { minDelay: 40, jitter: 40 });

export const changePassword = endpoint(async ({ currentPassword, newPassword, confirmPassword }) => {
  const user = authorize();
  const errors = {};
  if (!currentPassword) errors.currentPassword = 'Enter your current password';
  Object.assign(errors, validatePassword(newPassword, 'newPassword').errors);
  if (newPassword !== confirmPassword) errors.confirmPassword = 'Passwords do not match';
  if (Object.keys(errors).length) throw invalid(errors);

  const stored = read((s) => s.users.find((u) => u.id === user.id).password);
  if (!(await verifyPassword(currentPassword, stored))) throw invalid({ currentPassword: 'Current password is incorrect' });
  if (await verifyPassword(newPassword, stored)) throw invalid({ newPassword: 'Choose a different password from your current one' });

  const hashed = await hashPassword(newPassword);
  const token = getSessionToken();
  transaction((d) => {
    const u = d.users.find((x) => x.id === user.id);
    u.password = hashed;
    u.passwordChangedAt = nowISO();
    // Sign out every other device.
    d.sessions = d.sessions.filter((s) => s.userId !== user.id || s.token === token);
    audit(d, { user, action: 'user.password_change', entityType: 'user', entityId: user.id, summary: 'Password changed; other sessions signed out' });
  });
  return true;
}, { minDelay: 400 });

export const listUsers = endpoint(async () => {
  authorize('users:read');
  return read((s) => s.users.map(publicUser));
});

export const updateUserAccess = endpoint(async (userId, { role, status }) => {
  const actor = authorize('users:manage');
  if (role && !ROLES.some((r) => r.value === role)) throw invalid({ role: 'Unknown role' });
  if (status && !['active', 'inactive'].includes(status)) throw invalid({ status: 'Unknown status' });
  return transaction((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) throw notFound('User');
    if (u.id === actor.id) throw conflict('You cannot change your own role or status.');
    const before = { role: u.role, status: u.status };
    if (role) u.role = role;
    if (status) u.status = status;
    const activeAdmins = d.users.filter((x) => x.role === 'admin' && x.status === 'active');
    if (!activeAdmins.length) throw conflict('At least one active administrator is required.');
    if (u.status === 'inactive') d.sessions = d.sessions.filter((s) => s.userId !== u.id);
    audit(d, { user: actor, action: 'user.access_change', entityType: 'user', entityId: u.id, summary: `Access updated for ${u.name}`, before, after: { role: u.role, status: u.status } });
    return publicUser(u);
  });
});
