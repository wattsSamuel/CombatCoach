import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Phase } from './timer';
import { TimerSoundSettings } from './timerSounds';

type NativeTimer = {
  start(
    schedule: string,
    startedAt: number,
    elapsed: number,
    soundSettings: string,
    soundEnabled: boolean
  ): Promise<void>;
  stop(): Promise<void>;
};

const nativeTimer = Platform.OS === 'android'
  ? requireOptionalNativeModule<NativeTimer>('RoundTimer')
  : null;

export async function startLockScreenTimer(
  schedule: Phase[],
  startedAt: number,
  elapsed: number,
  soundSettings: TimerSoundSettings,
  soundEnabled: boolean
) {
  if (Platform.OS !== 'android') return;
  if (!nativeTimer) throw new Error('Lock-screen timer requires an updated Android development build.');
  await Notifications.setNotificationChannelAsync('active-round-timer', {
    name: 'Active timer',
    importance: Notifications.AndroidImportance.LOW,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Allow notifications to show the timer on the lock screen.');
  await nativeTimer.start(
    JSON.stringify(schedule),
    startedAt,
    elapsed,
    JSON.stringify(soundSettings),
    soundEnabled
  );
}

export async function stopLockScreenTimer() {
  if (nativeTimer) await nativeTimer.stop();
}
