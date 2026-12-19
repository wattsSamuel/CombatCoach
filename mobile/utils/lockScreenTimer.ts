import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import {
  AndroidImportance,
  AndroidNotificationVisibility,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { Phase } from './timer';
import { countdownSound, phaseSound, TimerSound, TimerSoundSettings } from './timerSounds';

type NativeTimer = {
  start(
    schedule: string,
    startedAt: number,
    elapsed: number,
    soundSettings: string,
    soundEnabled: boolean,
    running: boolean
  ): Promise<void>;
  stop(): Promise<void>;
  getState(): Promise<NativeTimerState | null>;
  updateWidget(title: string, status: string, seconds: number, running: boolean): Promise<void>;
};

export type NativeTimerState = {
  active: boolean;
  running: boolean;
  elapsed: number;
  startedAt: number;
};

type ScheduledCue = {
  at: number;
  title: string;
  sound: TimerSound;
};

const nativeTimer = Platform.OS === 'android'
  ? requireOptionalNativeModule<NativeTimer>('RoundTimer')
  : null;
const iosNotificationIds = new Set<string>();

async function ensureNotificationPermission(): Promise<void> {
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      'Timer notifications are disabled. Enable notifications in device settings to keep timer cues active while the screen is locked.'
    );
  }
}

function upcomingCues(
  schedule: Phase[],
  startedAt: number,
  elapsed: number,
  soundSettings: TimerSoundSettings
): ScheduledCue[] {
  const cues: ScheduledCue[] = [];
  let offset = 0;
  const startTime = startedAt - elapsed;
  for (let index = 0; index < schedule.length; index += 1) {
    const phase = schedule[index];
    const phaseStart = offset;
    const duration = phase.seconds * 1000;
    const title = phase.rest ? 'Rest' : `Round ${phase.round}`;
    if (index > 0) {
      cues.push({
        at: startTime + phaseStart,
        title,
        sound: phaseSound(soundSettings, phase),
      });
    }
    if (phase.rest) {
      for (let second = 1; second <= 3 && second < phase.seconds; second += 1) {
        cues.push({
          at: startTime + offset + duration - second * 1000,
          title: `${second} second${second === 1 ? '' : 's'} remaining`,
          sound: countdownSound(soundSettings, phase),
        });
      }
    } else if (phase.seconds > 10) {
      cues.push({
        at: startTime + offset + duration - 10_000,
        title: '10 seconds remaining',
        sound: countdownSound(soundSettings, phase),
      });
    }
    offset += duration;
  }
  cues.push({
    at: startTime + offset,
    title: 'Session complete',
    sound: phaseSound(soundSettings, undefined),
  });
  return cues
    .filter(cue => cue.at > Date.now() && cue.sound !== 'none')
    .sort((left, right) => left.at - right.at)
    .slice(0, 60);
}

async function cancelIosNotifications(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const identifiers = new Set([
    ...iosNotificationIds,
    ...scheduled
      .filter(item => item.content.data?.timerId === 'active-round-timer')
      .map(item => item.identifier),
  ]);
  await Promise.all(
    [...identifiers].map(identifier =>
      Notifications.cancelScheduledNotificationAsync(identifier)
    )
  );
  iosNotificationIds.clear();
}

async function scheduleIosCues(
  schedule: Phase[],
  startedAt: number,
  elapsed: number,
  soundSettings: TimerSoundSettings
): Promise<void> {
  await cancelIosNotifications();
  for (const cue of upcomingCues(schedule, startedAt, elapsed, soundSettings)) {
    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: cue.title,
        body: 'Tap to return to your timer.',
        sound: `${cue.sound}.wav`,
        data: { timerId: 'active-round-timer' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: cue.at,
      },
    });
    iosNotificationIds.add(identifier);
  }
}

export async function startLockScreenTimer(
  schedule: Phase[],
  startedAt: number,
  elapsed: number,
  soundSettings: TimerSoundSettings,
  soundEnabled: boolean,
  running = true
) {
  if (Platform.OS === 'web') return;
  await ensureNotificationPermission();
  if (Platform.OS === 'ios') {
    if (running && soundEnabled) {
      await scheduleIosCues(schedule, startedAt, elapsed, soundSettings);
    } else {
      await cancelIosNotifications();
    }
    return;
  }
  if (!nativeTimer) throw new Error('Lock-screen timer requires an updated Android development build.');
  await Notifications.setNotificationChannelAsync('active-round-timer', {
    name: 'Active timer',
    importance: AndroidImportance.LOW,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await nativeTimer.start(
    JSON.stringify(schedule),
    startedAt,
    elapsed,
    JSON.stringify(soundSettings),
    soundEnabled,
    running
  );
}

export async function stopLockScreenTimer() {
  if (Platform.OS === 'ios') {
    await cancelIosNotifications();
  }
  if (nativeTimer) await nativeTimer.stop();
}

export async function getLockScreenTimerState(): Promise<NativeTimerState | null> {
  return nativeTimer ? nativeTimer.getState() : null;
}

export async function updateTimerWidget(
  title: string,
  status: string,
  seconds: number,
  running: boolean
) {
  if (nativeTimer) await nativeTimer.updateWidget(title, status, seconds, running);
}
