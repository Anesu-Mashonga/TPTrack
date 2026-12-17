import { buildInitialState, SCHEMA_VERSION } from './seed/seedData.js';

// A tiny persisted "database" that stands in for the real backend.
// - Collections live in one state object persisted to localStorage.
// - transaction() works on a deep copy and only commits if the callback succeeds,
//   so multi-step financial operations are all-or-nothing.
// - Every commit notifies subscribers (the UI refreshes) and other open tabs.

const STORAGE_KEY = 'tptrack.db';
let state = null;
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Could not persist data', err);
    throw new Error('Local storage is full or unavailable. Export a backup and clear old data.');
  }
}

function emit() {
  for (const fn of listeners) fn();
}

function migrate(loaded) {
  if (!loaded || typeof loaded !== 'object') return null;
  if (loaded.meta?.schemaVersion !== SCHEMA_VERSION) return null; // future: step-wise migrations
  return loaded;
}

let initPromise = null;
export function initDb() {
  if (!initPromise) {
    initPromise = (async () => {
      let loaded = null;
      try {
        loaded = migrate(JSON.parse(localStorage.getItem(STORAGE_KEY)));
      } catch {
        loaded = null;
      }
      state = loaded || (await buildInitialState());
      persist();
    })();
  }
  return initPromise;
}

// Keep tabs in sync: another tab committed a change.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      state = JSON.parse(e.newValue);
      emit();
    } catch {
      /* ignore */
    }
  });
}

/** Read-only access. The result is cloned so callers can never mutate stored data. */
export function read(fn) {
  if (!state) throw new Error('Database not initialised');
  return structuredClone(fn(state));
}

/** Atomic write. Throwing inside fn discards every change made in it. */
export function transaction(fn) {
  if (!state) throw new Error('Database not initialised');
  const draft = structuredClone(state);
  const out = fn(draft);
  draft.meta.updatedAt = new Date().toISOString();
  state = draft;
  persist();
  emit();
  return out === undefined ? undefined : structuredClone(out);
}

/** Replace the whole state (restore / reset). */
export function replaceState(next) {
  state = next;
  persist();
  emit();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Sequential, human-readable identifiers: EMP-0007, WR-000123, PAY-000045 ... */
export function nextId(draft, counter, prefix, pad) {
  draft.meta.counters[counter] = (draft.meta.counters[counter] || 0) + 1;
  return `${prefix}-${String(draft.meta.counters[counter]).padStart(pad, '0')}`;
}
