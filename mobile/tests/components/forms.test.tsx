import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import BottomNav from '../../components/BottomNav';
import LinkList from '../../components/LinkList';
import { ClockTimePicker, DatePicker } from '../../components/TimePickers';
import JournalScreen from '../../app/journal';
import { save } from '../../repositories/records';
import { toDateKey } from '../../utils/dates';

const mockNavigate = jest.fn();

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { navigate: (route: string) => mockNavigate(route), push: jest.fn() },
    usePathname: () => '/drills',
    useLocalSearchParams: () => ({}),
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../repositories/records', () => ({
  list: jest.fn().mockResolvedValue([]),
  save: jest.fn().mockResolvedValue('id'),
  saveMany: jest.fn(),
  remove: jest.fn(),
  completeClass: jest.fn(),
}));
jest.mock('../../repositories/comboRepository', () => ({ getCombos: jest.fn().mockResolvedValue([]) }));
jest.mock('../../utils/bookingReminders', () => ({
  cancelBookingReminder: jest.fn(),
  scheduleClassReminder: jest.fn(),
}));
jest.mock('../../utils/dailySummary', () => ({ refreshDailySummaries: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));

describe('LinkList', () => {
  it('lists only web links and opens them', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<LinkList value={'https://example.com/clip\nnot a link\nftp://nope'} />);

    expect(screen.queryByText('not a link')).toBeNull();
    expect(screen.queryByText('ftp://nope')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Open https://example.com/clip'));
    expect(open).toHaveBeenCalledWith('https://example.com/clip');
  });

  it('renders nothing without links', async () => {
    await render(<LinkList value="just notes" />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('date and time pickers', () => {
  it('announce their label together with the chosen value', async () => {
    await render(
      <>
        <DatePicker label="Date" value="2025-01-05" onChange={jest.fn()} />
        <ClockTimePicker label="Start time" value="09:30" onChange={jest.fn()} />
      </>
    );

    expect(screen.getByLabelText(/^Date: .*2025/)).toBeTruthy();
    expect(screen.getByLabelText('Start time: 09:30')).toBeTruthy();
  });
});

describe('BottomNav', () => {
  it('highlights the section for the current route and navigates between sections', async () => {
    await render(<BottomNav />);

    expect(screen.getByRole('tab', { name: 'Training' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Home' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('tab', { name: 'Students' }));
    expect(mockNavigate).toHaveBeenCalledWith('/students');
    mockNavigate.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Training' }));
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe('Training journal form', () => {
  it('uses the shared date picker, defaulting to today, and saves the chosen date', async () => {
    await render(<JournalScreen />);

    expect(screen.queryByPlaceholderText(/YYYY/)).toBeNull();
    expect(screen.getByLabelText(/^Date \*: /)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Title *'), 'Pad session');
    await fireEvent.changeText(screen.getByLabelText('Training notes and feedback *'), 'Good teeps');
    await fireEvent.press(screen.getByText('Save'));

    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith(
      'journal',
      expect.objectContaining({ name: 'Pad session', date: toDateKey(new Date()) }),
      undefined
    );
  });
});
