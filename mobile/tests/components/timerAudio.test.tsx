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

it('plays the selected sound and releases players on unmount', async () => {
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
  expect(players[1].volume).toBe(0.5);
  expect(mockSetAudioModeAsync).toHaveBeenCalledTimes(2);
  expect(mockSetAudioModeAsync).toHaveBeenNthCalledWith(1, {
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'duckOthers',
  });
  expect(mockSetAudioModeAsync).toHaveBeenNthCalledWith(2, { interruptionMode: 'mixWithOthers' });
  expect(mockSetAudioModeAsync.mock.invocationCallOrder[1]).toBeLessThan(players[1].play.mock.invocationCallOrder[0]);
  expect(players[1].seekTo).toHaveBeenCalledWith(0);
  expect(players[1].play).toHaveBeenCalledTimes(1);
  expect(players[0].play).not.toHaveBeenCalled();
  expect(players[2].play).not.toHaveBeenCalled();
  await screen.unmount();
  players.forEach(player => expect(player.release).toHaveBeenCalledTimes(1));
});

it('reports audio mode failures without playing a sound', async () => {
  const players = Array.from({ length: 8 }, () => ({
    volume: 1,
    seekTo: jest.fn().mockResolvedValue(undefined),
    play: jest.fn(),
    release: jest.fn(),
  }));
  players.forEach(player => mockCreateAudioPlayer.mockReturnValueOnce(player as never));
  mockSetAudioModeAsync.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Audio mode unavailable'));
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

it('reports initialization failures and releases players created before the failure', async () => {
  const player = { release: jest.fn() };
  const error = new Error('Audio unavailable');
  mockCreateAudioPlayer.mockReturnValueOnce(player as never).mockImplementationOnce(() => { throw error; });
  let playSound: ReturnType<typeof useTimerAudio>;

  function AudioUser() {
    playSound = useTimerAudio();
    return null;
  }

  const screen = await render(<AudioUser />);
  await expect(playSound!('bell', 1)).rejects.toThrow('Audio unavailable');
  await screen.unmount();
  expect(player.release).toHaveBeenCalledTimes(1);
});
