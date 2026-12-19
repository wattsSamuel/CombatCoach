import { toDateKey } from './dates';

export const AUTO_BACKUP_PREFIX = 'auto-';
export const AUTO_BACKUP_KEEP = 5;

export function autoBackupName(date: Date) {
  return `${AUTO_BACKUP_PREFIX}${toDateKey(date)}.json`;
}

const isAutoBackup = (name: string) => /^auto-\d{4}-\d{2}-\d{2}\.(?:json|ccbackup)$/.test(name);

// Names to delete so only the newest `keep` automatic backups remain.
export function backupsToPrune(names: string[], keep = AUTO_BACKUP_KEEP) {
  return names
    .filter(isAutoBackup)
    .sort()
    .reverse()
    .slice(keep);
}

export function latestBackupName(names: string[]) {
  return names.filter(isAutoBackup).sort().reverse()[0];
}
