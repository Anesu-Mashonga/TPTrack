import { read, nextId } from './db.js';
import { ApiError } from './errors.js';
import { can } from '@/domain/permissions.js';
import { nowISO } from '@/domain/dates.js';

// Helpers shared by the mock "endpoints" in ./services. They emulate what a real
// backend would do on every request: latency, session check, authorisation, audit.

export const SESSION_KEY = 'tptrack.session';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Wrap a service function: simulated network latency + uniform error shape. */
export function endpoint(handler, { minDelay = 120, jitter = 220 } = {}) {
  return async (...args) => {
    await wait(minDelay + Math.random() * jitter);
    try {
      return await handler(...args);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      console.error(err);
      throw new ApiError(err?.message || 'Something went wrong. Please try again.', { status: 500, code: 'SERVER' });
    }
  };
}

export function getSessionToken() {
  return sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
}

export function storeSessionToken(token, remember) {
  clearSessionToken();
  (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, token);
}

export function clearSessionToken() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}

export function publicUser(u) {
  if (!u) return null;
  const { password, ...rest } = u;
  return rest;
}

/** Resolve the signed-in user from the session token, or null. */
export function currentUser() {
  const token = getSessionToken();
  if (!token) return null;
  return read((s) => {
    const session = s.sessions.find((x) => x.token === token);
    if (!session || session.expiresAt < nowISO()) return null;
    const user = s.users.find((u) => u.id === session.userId);
    return user && user.status === 'active' ? publicUser(user) : null;
  });
}

/** Throw 401/403 unless the signed-in user holds `permission`. Returns the user. */
export function authorize(permission) {
  const user = currentUser();
  if (!user) throw new ApiError('Your session has ended. Please sign in again.', { status: 401, code: 'UNAUTHENTICATED' });
  if (permission && !can(user, permission)) {
    throw new ApiError('You do not have permission to do that.', { status: 403, code: 'FORBIDDEN' });
  }
  return user;
}

/** Only fields whose values differ, as { before, after } snapshots. */
export function diff(before, after, fields) {
  const b = {};
  const a = {};
  for (const f of fields ?? Object.keys({ ...before, ...after })) {
    if (JSON.stringify(before?.[f]) !== JSON.stringify(after?.[f])) {
      b[f] = before?.[f] ?? null;
      a[f] = after?.[f] ?? null;
    }
  }
  return { before: b, after: a, changed: Object.keys(a) };
}

/**
 * Append-only audit entry, written inside the same transaction as the change.
 * There is intentionally no update/delete API for audit entries.
 */
export function audit(draft, { user, action, entityType, entityId, summary, before = null, after = null }) {
  const entry = {
    id: nextId(draft, 'audit', 'AUD', 7),
    at: nowISO(),
    userId: user?.id ?? null,
    userName: user?.name ?? 'System',
    action,
    entityType,
    entityId,
    summary,
    before,
    after,
  };
  draft.auditLogs.push(entry);
  return entry;
}

/**
 * Idempotency: a retried/double-clicked submission with the same key returns the
 * original result instead of creating a second record.
 */
export function idempotent(draft, key, create) {
  if (!key) return create();
  const prior = draft.idempotency[key];
  if (prior) return { ...prior.result, replayed: true };
  const result = create();
  draft.idempotency[key] = { at: nowISO(), result };
  // keep the table small
  const keys = Object.keys(draft.idempotency);
  if (keys.length > 500) {
    keys.sort((x, y) => (draft.idempotency[x].at < draft.idempotency[y].at ? -1 : 1));
    for (const k of keys.slice(0, keys.length - 500)) delete draft.idempotency[k];
  }
  return result;
}

export function matchesSearch(search, ...fields) {
  if (!search) return true;
  const q = search.trim().toLowerCase();
  return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
}

export const fullName = (e) => (e ? `${e.firstName} ${e.lastName}` : 'Unknown');
