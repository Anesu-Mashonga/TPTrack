// Small, future-proof role model. Today there is effectively one administrator;
// the read-only role exists so access checks are already in place everywhere.

export const ROLES = [
  { value: 'admin', label: 'Administrator', description: 'Full access to records, payments and settings.' },
  { value: 'viewer', label: 'Read-only', description: 'Can view records and reports but cannot change anything.' },
];

const GRANTS = {
  admin: ['*'],
  viewer: ['read'],
};

/**
 * can(user, 'payments:write') / can(user, 'reports:read').
 * Any ":read" permission is satisfied by the generic "read" grant.
 */
export function can(user, permission) {
  if (!user || user.status !== 'active') return false;
  const grants = GRANTS[user.role] || [];
  if (grants.includes('*') || grants.includes(permission)) return true;
  return permission.endsWith(':read') && grants.includes('read');
}
