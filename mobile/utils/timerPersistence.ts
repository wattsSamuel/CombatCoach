import { list, remove, save } from '../repositories/records';
import { Phase } from './timer';
import { TimerSoundSettings } from './timerSounds';

const TIMER_SESSION_ID = 'active-timer';

export type PersistedTimerSession = {
  version: 1;
  rounds: string;
  work: string;
  rest: string;
  schedule: Phase[];
  elapsed: number;
  startedAt: number;
  running: boolean;
  sound: boolean;
  soundSettings: TimerSoundSettings;
  vibrate: boolean;
};

export async function loadTimerSession(): Promise<PersistedTimerSession | undefined> {
  const row = (await list('timer-session')).find(item => item.id === TIMER_SESSION_ID);
  if (!row?.fields.session) return undefined;
  const session = JSON.parse(row.fields.session) as PersistedTimerSession;
  return session.version === 1 && Array.isArray(session.schedule)
    ? session
    : undefined;
}

export async function saveTimerSession(session: PersistedTimerSession): Promise<void> {
  await save('timer-session', { session: JSON.stringify(session) }, TIMER_SESSION_ID);
}

export async function clearTimerSession(): Promise<void> {
  await remove('timer-session', TIMER_SESSION_ID);
}
