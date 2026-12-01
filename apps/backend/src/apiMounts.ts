/**
 * Single source of truth for which /api mounts require login.
 * Auth routes stay separate (login public; /me uses requireAuth on the route).
 */
export const PROTECTED_API_MOUNTS = [
  '/api/users',
  '/api/leads/:leadId/consultations',
  '/api/leads',
  '/api/follow-ups',
  '/api/jobs',
  '/api/notifications',
  '/api/settings',
  '/api/notes',
  '/api/activity-logs',
  '/api/email-outbox',
  '/api/import-history',
  '/api/services',
  '/api/targets',
  '/api/dashboard',
] as const;

export type ProtectedApiMount = (typeof PROTECTED_API_MOUNTS)[number];
