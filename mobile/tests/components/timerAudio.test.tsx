import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useTimerAudio } from '../../hooks/use-timer-audio';

const { renderToString }: { renderToString: (node: ReactNode) => string } = require('react-dom/server');

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  useAudioPlayer: () => { throw new ReferenceError('Audio is not defined'); },
}));

const mockCreateAudioPlayer = jest.mocked(createAudioPlayer);
const mockSetAudioModeAsync = jest.mocked(setAudioModeAsync);

beforeEach(() => {
  mockCreateAudioPlayer.mockReset();
  mockSetAudioModeAsync.mockReset().mockResolvedValue(undefined);
});

it('does not create audio players during server rendering', () => {
  function AudioUser() {
    useTimerAudio();
    return null;
  }

  expect(() => renderToString(<AudioUser />)).not.toThrow();
  expect(mockCreateAudioPlayer).not.toHaveBeenCalled();
});

it('defers audio initialization until a sound is played', async () => {
  function AudioUser() {
    useTimerAudio();
    return null;
  }

  await render(<AudioUser />);
  expect(mockCreateAudioPlayer).not.toHaveBeenCalled();
  expect(mockSetAudioModeAsync).not.toHaveBeenCalled();
});

it('plays the selected sound and releases created players on unmount', async () => {
  const players = Array.from({ length: 8 }, () => ({
    volume: 1,
    seekTo: jest.fn().mockResolvedValue(undefined),
    play: jest.fn(),
    release: jest.fn(),
  }));
  players.forEach(player => mockCreateAudioPlayer.mockReturnValueOnce(player as never));
  let playSound: ReturnType<typeof useTimerAudio>;

  function AudioUser() {
    playSound = useTimerAudio();
    return null;
  }

  const screen = await render(<AudioUser />);
  await act(async () => {
    await playSound('rest', 0.5);
    await playSound('none', 1);
  });
  expect(players[0].volume).toBe(0.5);
  expect(mockSetAudioModeAsync).toHaveBeenCalledTimes(1);
  expect(mockSetAudioModeAsync).toHaveBeenCalledWith({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'mixWithOthers',
  });
  expect(mockSetAudioModeAsync.mock.invocationCallOrder[0]).toBeLessThan(players[0].play.mock.invocationCallOrder[0]);
  expect(players[0].seekTo).toHaveBeenCalledWith(0);
  expect(players[0].play).toHaveBeenCalledTimes(1);
  expect(players[1].play).not.toHaveBeenCalled();
  await screen.unmount();
  expect(players[0].release).toHaveBeenCalledTimes(1);
  players.slice(1).forEach(player => expect(player.release).not.toHaveBeenCalled());
});

it('reports audio mode failures without playing a sound', async () => {
  const players = Array.from({ length: 8 }, () => ({
    volume: 1,
    seekTo: jest.fn().mockResolvedValue(undefined),
    play: jest.fn(),
    release: jest.fn(),
  }));
  players.forEach(player => mockCreateAudioPlayer.mockReturnValueOnce(player as never));
  mockSetAudioModeAsync.mockRejectedValueOnce(new Error('Audio mode unavailable'));

  let playSound: ReturnType<typeof useTimerAudio>;

  function AudioUser() {
    playSound = useTimerAudio();
    return null;
  }

  const screen = await render(<AudioUser />);
  await expect(playSound!('bell', 1)).rejects.toThrow('Audio mode unavailable');
  expect(players[0].play).not.toHaveBeenCalled();
  await screen.unmount();
});

it('reports initialization failures', async () => {
  const error = new Error('Audio unavailable');
  mockCreateAudioPlayer.mockImplementationOnce(() => { throw error; });
  let playSound: ReturnType<typeof useTimerAudio>;

  function AudioUser() {
    playSound = useTimerAudio();
    return null;
  }

  const screen = await render(<AudioUser />);
  await expect(playSound!('bell', 1)).rejects.toThrow('Audio unavailable');
  await screen.unmount();
});
