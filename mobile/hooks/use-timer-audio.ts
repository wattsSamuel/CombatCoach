import { useCallback, useEffect, useRef } from 'react';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { TimerSound } from '../utils/timerSounds';

export function useTimerAudio() {
  const players = useRef<Partial<Record<Exclude<TimerSound, 'none'>, AudioPlayer>>>({});
  const initializationError = useRef<{ cause: unknown } | null>(null);

  useEffect(() => {
    try {
      void setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'duckOthers',
      }).catch((error) => {
        initializationError.current = { cause: error };
      });
      players.current.bell = createAudioPlayer(require('../assets/audio/bell.wav'));
      players.current.rest = createAudioPlayer(require('../assets/audio/rest.wav'));
      players.current.countdown = createAudioPlayer(require('../assets/audio/countdown.wav'));
      players.current.doubleBeep = createAudioPlayer(require('../assets/audio/double-beep.wav'));
      players.current.whistle = createAudioPlayer(require('../assets/audio/whistle.wav'));
      players.current.chime = createAudioPlayer(require('../assets/audio/chime.wav'));
      players.current.gong = createAudioPlayer(require('../assets/audio/gong.wav'));
      players.current.victory = createAudioPlayer(require('../assets/audio/victory.wav'));
      initializationError.current = null;
    } catch (error) {
      initializationError.current = { cause: error };
    }

    return () => {
      Object.values(players.current).forEach(player => player.release());
      players.current = {};
    };
  }, []);

  return useCallback(async (sound: TimerSound, volume: number) => {
    if (sound === 'none') return;
    if (initializationError.current) throw initializationError.current.cause;
    const player = players.current[sound];
    if (!player) throw new Error('Audio player is not initialized.');
    await setAudioModeAsync({ interruptionMode: 'mixWithOthers' });
    player.volume = volume;
    await player.seekTo(0);
    player.play();
  }, []);
}
