import { read } from '../db.js';
import { endpoint, authorize, matchesSearch } from '../server.js';
import { inRange } from '@/domain/dates.js';

// Read-only by design: there is no endpoint to edit or delete audit entries.

export const listAuditLogs = endpoint(async ({ search = '', entityType = 'all', userId = 'all', from, to } = {}) => {
  authorize('audit:read');
  return read((s) => s.auditLogs
    .filter((l) => (entityType === 'all' || l.entityType === entityType)
      && (userId === 'all' || l.userId === userId)
      && inRange(l.at.slice(0, 10), { from, to })
      && matchesSearch(search, l.summary, l.entityId, l.action, l.userName))
    .reverse());
});

export const getAuditUsers = endpoint(async () => {
  authorize('audit:read');
  return read((s) => s.users.map((u) => ({ id: u.id, name: u.name })));
}, { minDelay: 40, jitter: 40 });
