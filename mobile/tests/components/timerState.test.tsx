import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { TimerProvider, useTimer } from '../../contexts/TimerContext';
import { startLockScreenTimer, stopLockScreenTimer } from '../../utils/lockScreenTimer';

jest.mock('../../hooks/use-timer-audio', () => ({
  useTimerAudio: () => mockPlaySound,
}));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Heavy: 'heavy' },
  impactAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../utils/lockScreenTimer', () => ({
  startLockScreenTimer: jest.fn().mockResolvedValue(undefined),
  stopLockScreenTimer: jest.fn().mockResolvedValue(undefined),
}));

const mockPlaySound = jest.fn().mockResolvedValue(undefined);

function TimerScreen() {
  const timer = useTimer();
  return (
    <View>
      <Text>{`${timer.schedule.length}:${timer.position.seconds}:${timer.running}`}</Text>
      <TouchableOpacity onPress={() => timer.start()}><Text>Start</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => timer.start({ rounds: '3', work: '3', rest: '1' })}>
        <Text>Quick start</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={timer.pause}><Text>Pause</Text></TouchableOpacity>
      <TouchableOpacity onPress={timer.resume}><Text>Resume</Text></TouchableOpacity>
      <TouchableOpacity onPress={timer.reset}><Text>Reset</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => {
        timer.setRounds('2');
        timer.setWork(String(11 / 60));
        timer.setRest(String(4 / 60));
        timer.setSoundSettings({
          roundStartSound: 'rest',
          restStartSound: 'countdown',
          workWarningSound: 'bell',
          restCountdownSound: 'none',
          completeSound: 'rest',
          volume: 0.75,
        });
      }}><Text>Configure cues</Text></TouchableOpacity>
    </View>
  );
}

function App() {
  const [shown, setShown] = useState(true);
  return (
    <TimerProvider>
      <TouchableOpacity onPress={() => setShown(!shown)}><Text>Navigate</Text></TouchableOpacity>
      {shown && <TimerScreen />}
    </TimerProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
});

it('plays the configured sound for each stage and countdown', async () => {
  await render(<App />);
  await fireEvent.press(screen.getByText('Configure cues'));
  await fireEvent.press(screen.getByText('Start'));
  expect(mockPlaySound).toHaveBeenLastCalledWith('rest', 0.75);
  await act(() => { jest.advanceTimersByTime(1000); });
  expect(mockPlaySound).toHaveBeenLastCalledWith('bell', 0.75);
  await act(() => { jest.advanceTimersByTime(10000); });
  expect(mockPlaySound).toHaveBeenLastCalledWith('countdown', 0.75);
  await act(() => { jest.advanceTimersByTime(1000); });
  expect(mockPlaySound).toHaveBeenLastCalledWith('none', 0.75);
  await act(() => { jest.advanceTimersByTime(3000); });
  expect(mockPlaySound).toHaveBeenLastCalledWith('rest', 0.75);
  await act(() => { jest.advanceTimersByTime(11000); });
  expect(mockPlaySound).toHaveBeenLastCalledWith('rest', 0.75);
  expect(screen.getByText('3:0:false')).toBeTruthy();
});

afterEach(() => jest.useRealTimers());

it('keeps one timer across navigation and preserves pause and resume', async () => {
  await render(<App />);
  await fireEvent.press(screen.getByText('Start'));
  expect(startLockScreenTimer).toHaveBeenCalledTimes(1);
  await act(() => { jest.advanceTimersByTime(2000); });
  expect(screen.getByText('9:178:true')).toBeTruthy();

  await fireEvent.press(screen.getByText('Navigate'));
  await act(() => { jest.advanceTimersByTime(3000); });
  await fireEvent.press(screen.getByText('Navigate'));
  expect(screen.getByText('9:175:true')).toBeTruthy();
  await fireEvent.press(screen.getByText('Start'));
  expect(screen.getByText('9:175:true')).toBeTruthy();
  expect(startLockScreenTimer).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByText('Pause'));
  expect(stopLockScreenTimer).toHaveBeenCalled();
  await act(() => { jest.advanceTimersByTime(4000); });
  expect(screen.getByText('9:175:false')).toBeTruthy();
  await fireEvent.press(screen.getByText('Resume'));
  expect(startLockScreenTimer).toHaveBeenCalledTimes(2);
  await act(() => { jest.advanceTimersByTime(1000); });
  expect(screen.getByText('9:174:true')).toBeTruthy();
  await fireEvent.press(screen.getByText('Reset'));
  expect(screen.getByText('0:0:false')).toBeTruthy();
});

it('starts directly with a quick preset', async () => {
  await render(<App />);
  await fireEvent.press(screen.getByText('Quick start'));
  expect(screen.getByText('5:180:true')).toBeTruthy();
});
