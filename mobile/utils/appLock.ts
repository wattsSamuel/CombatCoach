export const LOCK_GRACE_MS = 30_000;

export function isLockOn(settings: Record<string, string> | undefined) {
  return settings?.appLock === "on";
}

export function shouldRelock(backgroundedAt: number | undefined, now: number) {
  return backgroundedAt !== undefined && now - backgroundedAt >= LOCK_GRACE_MS;
}
