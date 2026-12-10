import { useCallback } from 'react';
import { useAudioPlayer } from 'expo-audio';
import { TimerSound } from '../utils/timerSounds';

export function useTimerAudio() {
  const bell = useAudioPlayer(require('../assets/audio/bell.wav'));
  const rest = useAudioPlayer(require('../assets/audio/rest.wav'));
  const countdown = useAudioPlayer(require('../assets/audio/countdown.wav'));

  return useCallback(async (sound: TimerSound, volume: number) => {
    if (sound === 'none') return;
    const player = sound === 'bell' ? bell : sound === 'rest' ? rest : countdown;
    player.volume = volume;
    await player.seekTo(0);
    player.play();
  }, [bell, rest, countdown]);
}
