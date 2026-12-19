import { list, remove, save } from '../repositories/records';
import { Phase } from './timer';
import { isTimerSound, readTimerSoundSettings, TimerSoundSettings } from './timerSounds';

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseSoundSettings(value: unknown): TimerSoundSettings | undefined {
  if (!isRecord(value)) return undefined;
  const defaults = readTimerSoundSettings({});
  const settings: Record<string, unknown> = Object.fromEntries(
    Object.keys(defaults)
      .filter(key => key !== 'volume')
      .map(key => [key, isTimerSound(value[key]) ? value[key] : defaults[key as keyof TimerSoundSettings]])
  );
  const volume = value.volume;
  if (typeof volume === 'number' && Number.isFinite(volume) && volume >= 0 && volume <= 1) {
    settings.timerVolume = String(volume);
  } else {
    settings.timerVolume = String(defaults.volume);
  }
  return readTimerSoundSettings(settings);
}

export function parsePersistedTimerSession(value: unknown): PersistedTimerSession | undefined {
  if (!isRecord(value) || value.version !== 1) return undefined;
  if (
    typeof value.rounds !== 'string' ||
    typeof value.work !== 'string' ||
    typeof value.rest !== 'string' ||
    typeof value.elapsed !== 'number' ||
    !Number.isFinite(value.elapsed) ||
    value.elapsed < 0 ||
    typeof value.startedAt !== 'number' ||
    !Number.isFinite(value.startedAt) ||
    value.startedAt < 0 ||
    typeof value.running !== 'boolean' ||
    typeof value.sound !== 'boolean' ||
    typeof value.vibrate !== 'boolean' ||
    !Array.isArray(value.schedule) ||
    value.schedule.length === 0
  ) {
    return undefined;
  }
  const schedule = value.schedule;
  if (!schedule.every((phase): phase is Phase =>
    isRecord(phase) &&
    typeof phase.round === 'number' &&
    Number.isInteger(phase.round) &&
    phase.round > 0 &&
    typeof phase.rest === 'boolean' &&
    typeof phase.seconds === 'number' &&
    Number.isInteger(phase.seconds) &&
    phase.seconds > 0
  )) {
    return undefined;
  }
  const soundSettings = parseSoundSettings(value.soundSettings);
  if (!soundSettings) return undefined;
  return {
    version: 1,
    rounds: value.rounds,
    work: value.work,
    rest: value.rest,
    schedule,
    elapsed: value.elapsed,
    startedAt: value.startedAt,
    running: value.running,
    sound: value.sound,
    soundSettings,
    vibrate: value.vibrate,
  };
}

export async function loadTimerSession(): Promise<PersistedTimerSession | undefined> {
  const row = (await list('timer-session')).find(item => item.id === TIMER_SESSION_ID);
  if (!row?.fields.session) return undefined;
  try {
    return parsePersistedTimerSession(JSON.parse(row.fields.session));
  } catch {
    await remove('timer-session', TIMER_SESSION_ID);
    return undefined;
  }
}

export async function saveTimerSession(session: PersistedTimerSession): Promise<void> {
  await save('timer-session', { session: JSON.stringify(session) }, TIMER_SESSION_ID);
}

export async function clearTimerSession(): Promise<void> {
  await remove('timer-session', TIMER_SESSION_ID);
}
