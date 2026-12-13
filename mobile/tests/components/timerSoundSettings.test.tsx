import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Settings from '../../app/settings';
import { readTimerSoundSettings } from '../../utils/timerSounds';

const mockPlaySound = jest.fn().mockResolvedValue(undefined);
const mockSetSoundSettings = jest.fn();
let mockSaved: Record<string, string> = {};

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) };
});
jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({
    colors: jest.requireActual('../../constants/colours').palettes.dark,
    preference: 'system', setThemePreference: jest.fn(), ready: true, error: '',
  }),
}));
jest.mock('../../contexts/TimerContext', () => ({
  useTimer: () => ({ setSound: jest.fn(), setVibrate: jest.fn(), setSoundSettings: mockSetSoundSettings }),
}));
jest.mock('../../hooks/use-timer-audio', () => ({ useTimerAudio: () => mockPlaySound }));
jest.mock('../../components/settings/DataSafetyCards', () => () => null);
jest.mock('../../utils/dailySummary', () => ({ syncDailySummaries: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../repositories/records', () => ({
  list: jest.fn(async () => [{ id: 'timer-defaults', fields: mockSaved }]),
  save: jest.fn(async (_kind: string, fields: Record<string, string>) => { mockSaved = { ...fields }; }),
}));

beforeEach(() => {
  mockSaved = {};
  jest.clearAllMocks();
});

it('saves, previews and reloads separate timer sounds and volume', async () => {
  const rendered = await render(<Settings />);
  await fireEvent.press(await screen.findByLabelText('Expand Timer defaults'));
  await screen.findByLabelText('Round start: Boxing bell');
  await fireEvent.press(screen.getByLabelText('Round start: Boxing bell'));
  await fireEvent.press(screen.getByRole('button', { name: 'Rest tone' }));
  await fireEvent.press(screen.getByLabelText('Rest start: Rest tone'));
  await fireEvent.press(screen.getByRole('button', { name: 'Countdown beep' }));
  await fireEvent.press(screen.getByLabelText('Timer sound volume: 100%'));
  await fireEvent.press(screen.getByText('75%'));
  await fireEvent.press(screen.getByText('Preview Round start'));
  expect(mockPlaySound).toHaveBeenCalledWith('rest', 0.75);
  const buttons = screen.getAllByText('Save preferences');
  await fireEvent.press(buttons[buttons.length - 1]);
  await waitFor(() => expect(mockSaved.roundStartSound).toBe('rest'));
  expect(mockSaved.restStartSound).toBe('countdown');
  expect(mockSaved.timerVolume).toBe('0.75');
  expect(mockSetSoundSettings).toHaveBeenCalledWith(expect.objectContaining({ roundStartSound: 'rest', volume: 0.75 }));

  await rendered.unmount();
  await render(<Settings />);
  await fireEvent.press(await screen.findByLabelText('Expand Timer defaults'));
  expect(await screen.findByLabelText('Round start: Rest tone')).toBeTruthy();
  expect(screen.getByLabelText('Rest start: Countdown beep')).toBeTruthy();
  expect(screen.getByLabelText('Timer sound volume: 75%')).toBeTruthy();
});

it('offers alternate timer sounds for every cue', async () => {
  await render(<Settings />);
  await fireEvent.press(await screen.findByLabelText('Expand Timer defaults'));
  await fireEvent.press(await screen.findByLabelText('Session complete: Boxing bell'));
  expect(screen.getByRole('button', { name: 'Double beep' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Referee whistle' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Soft chime' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Gong' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Victory tone' }));
  expect(screen.getByLabelText('Session complete: Victory tone')).toBeTruthy();
});

it('keeps existing defaults and rejects invalid stored sound settings', () => {
  expect(readTimerSoundSettings({})).toMatchObject({
    roundStartSound: 'bell', restStartSound: 'rest', workWarningSound: 'countdown',
    restCountdownSound: 'countdown', completeSound: 'bell', volume: 1,
  });
  expect(() => readTimerSoundSettings({ completeSound: 'unknown' })).toThrow('Invalid sound');
  expect(() => readTimerSoundSettings({ timerVolume: '2' })).toThrow('Invalid timer sound volume');
});

it('saves customizable payment reminder preferences', async () => {
  await render(<Settings />);
  await fireEvent.press(await screen.findByLabelText('Payment reminder channel: Share sheet'));
  await fireEvent.press(screen.getByRole('button', { name: 'SMS' }));
  await fireEvent.changeText(
    screen.getByLabelText('Payment reminder message'),
    'Hi {{client}}, please pay {{amount}} for {{date}}.'
  );
  const buttons = screen.getAllByText('Save preferences');
  await fireEvent.press(buttons[buttons.length - 1]);
  await waitFor(() => expect(mockSaved.paymentChannel).toBe('sms'));
  expect(mockSaved.paymentReminderTemplate).toContain('{{amount}}');
});
