import { Phase } from './timer';

export const timerSoundOptions = [
  { label: 'Boxing bell', value: 'bell' },
  { label: 'Rest tone', value: 'rest' },
  { label: 'Countdown beep', value: 'countdown' },
  { label: 'Double beep', value: 'doubleBeep' },
  { label: 'Referee whistle', value: 'whistle' },
  { label: 'Soft chime', value: 'chime' },
  { label: 'Gong', value: 'gong' },
  { label: 'Victory tone', value: 'victory' },
  { label: 'No sound', value: 'none' },
] as const;

export type TimerSound = typeof timerSoundOptions[number]['value'];
export type TimerSoundSection = 'roundStartSound' | 'restStartSound' | 'workWarningSound' | 'restCountdownSound' | 'completeSound';
export type TimerSoundSettings = Record<TimerSoundSection, TimerSound> & { volume: number };

export function isTimerSound(value: unknown): value is TimerSound {
  return timerSoundOptions.some(option => option.value === value);
}

export const timerSoundSections: { key: TimerSoundSection; label: string; defaultSound: TimerSound }[] = [
  { key: 'roundStartSound', label: 'Round start', defaultSound: 'bell' },
  { key: 'restStartSound', label: 'Rest start', defaultSound: 'rest' },
  { key: 'workWarningSound', label: 'Round: 10 seconds remaining', defaultSound: 'countdown' },
  { key: 'restCountdownSound', label: 'Rest: final 3 seconds', defaultSound: 'countdown' },
  { key: 'completeSound', label: 'Session complete', defaultSound: 'bell' },
];

export function readTimerSoundSettings(fields: Record<string, unknown>): TimerSoundSettings {
  const result: TimerSoundSettings = {
    roundStartSound: 'bell',
    restStartSound: 'rest',
    workWarningSound: 'countdown',
    restCountdownSound: 'countdown',
    completeSound: 'bell',
    volume: 1,
  };
  for (const section of timerSoundSections) {
    const value = fields[section.key];
    if (value === undefined) continue;
    const option = timerSoundOptions.find(item => item.value === value);
    if (!option) throw new Error(`Invalid sound for ${section.label}.`);
    result[section.key] = option.value;
  }
  if (fields.timerVolume !== undefined) {
    const rawVolume = fields.timerVolume;
    const volume = Number(rawVolume);
    if (
      typeof rawVolume !== 'string' ||
      !Number.isFinite(volume) ||
      volume < 0 ||
      volume > 1 ||
      rawVolume.trim() === ''
    ) {
      throw new Error('Invalid timer sound volume.');
    }
    result.volume = volume;
  }
  return result;
}

export function phaseSound(settings: TimerSoundSettings, phase: Phase | undefined): TimerSound {
  return !phase ? settings.completeSound : phase.rest ? settings.restStartSound : settings.roundStartSound;
}

export function countdownSound(settings: TimerSoundSettings, phase: Phase): TimerSound {
  return phase.rest ? settings.restCountdownSound : settings.workWarningSound;
}
