import type { Kind } from '../repositories/records';

// Record types included in backups, exports and restore previews. Diagnostics are deliberately excluded.
export const backupKinds: Kind[] = [
  'students',
  'coaches',
  'classes',
  'class-templates',
  'journal',
  'history',
  'settings',
  'bookings',
  'booking-requests',
  'pt-availability',
  'communications',
  'timer-presets',
  'reusable-templates',
  'drills',
  'progress',
  'padwork',
  'packages',
  'gradings',
  'plans',
];
