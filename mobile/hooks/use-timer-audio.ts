import { useCallback, useEffect, useRef } from 'react';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { TimerSound } from '../utils/timerSounds';

const audioSources: Record<Exclude<TimerSound, 'none'>, number> = {
  bell: require('../assets/audio/bell.wav'),
  rest: require('../assets/audio/rest.wav'),
  countdown: require('../assets/audio/countdown.wav'),
  doubleBeep: require('../assets/audio/double-beep.wav'),
  whistle: require('../assets/audio/whistle.wav'),
  chime: require('../assets/audio/chime.wav'),
  gong: require('../assets/audio/gong.wav'),
  victory: require('../assets/audio/victory.wav'),
};

function configurePlayer(player: AudioPlayer, volume: number) {
  player.volume = volume;
}

export function useTimerAudio() {
  const players = useRef<Partial<Record<Exclude<TimerSound, 'none'>, AudioPlayer>>>({});
  const audioMode = useRef<Promise<void> | null>(null);

  useEffect(() => {
    return () => {
      Object.values(players.current).forEach(player => player.release());
      players.current = {};
      audioMode.current = null;
    };
  }, []);

  return useCallback(async (sound: TimerSound, volume: number) => {
    if (sound === 'none') return;
    audioMode.current ??= setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'mixWithOthers',
    });
    await audioMode.current;
    const player = players.current[sound] ?? createAudioPlayer(audioSources[sound]);
    players.current[sound] = player;
    configurePlayer(player, volume);
    await player.seekTo(0);
    player.play();
  }, []);
}
