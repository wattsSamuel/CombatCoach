import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import BottomNav from '../../components/BottomNav';
import LinkList from '../../components/LinkList';
import { ClockTimePicker, DatePicker } from '../../components/TimePickers';
import JournalScreen from '../../app/journal';
import PackagesScreen from '../../app/packages';
import ClassesScreen from '../../app/classes';
import BookingsScreen from '../../app/bookings';
import { list, save, saveMany } from '../../repositories/records';
import { cancelBookingReminder, scheduleClassReminder } from '../../utils/bookingReminders';
import { toDateKey } from '../../utils/dates';

const mockNavigate = jest.fn();
let mockSearchParams: { id?: string } = {};

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { navigate: (route: string) => mockNavigate(route), push: jest.fn() },
    usePathname: () => '/drills',
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});

describe('appointment updates', () => {
  const today = toDateKey(new Date());
  const nextDayOfMonth = new Date().getDate() === 1 ? 2 : 1;
  const updatedDate = toDateKey(new Date(new Date().getFullYear(), new Date().getMonth(), nextDayOfMonth));
  const classEntry = {
    id: 'class-1', createdAt: '', fields: {
      name: 'Boxing', date: today, startTime: '09:00', endTime: '10:00',
      rosterStudentIds: '["student-1"]', seriesId: 'series-1', seriesIndex: '1', seriesCount: '4',
    },
  };
  const booking = {
    id: 'booking-1', createdAt: '', fields: {
      client: 'Alex', coach: 'Taylor', date: today, time: '11:00', duration: '60',
      seriesId: 'series-2', seriesIndex: '2', seriesCount: '4', customDetail: 'keep',
    },
  };

  beforeEach(() => {
    mockSearchParams = {};
    jest.mocked(save).mockClear();
    jest.mocked(saveMany).mockClear();
    jest.mocked(cancelBookingReminder).mockClear();
    jest.mocked(scheduleClassReminder).mockReset();
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'classes' ? [classEntry] : kind === 'bookings' ? [booking] : []
    );
  });
  afterEach(() => {
    mockSearchParams = {};
    jest.mocked(list).mockResolvedValue([]);
  });

  it('updates the selected class in place and preserves its roster and series', async () => {
    await render(<ClassesScreen />);
    await fireEvent.press(await screen.findByText('Edit'));
    expect(screen.getByText('Edit record')).toBeTruthy();
    expect(screen.getByText('This updates only this occurrence in the weekly series.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Class name *'), 'Updated boxing');
    await fireEvent.press(screen.getByLabelText(/^Planned date \*: /));
    await fireEvent.press(screen.getByLabelText(`Day ${String(nextDayOfMonth).padStart(2, '0')}`));
    await fireEvent.press(screen.getByText('Set'));
    await fireEvent.press(screen.getByText('Update'));
    await waitFor(() => expect(save).toHaveBeenCalledWith(
      'classes',
      expect.objectContaining({
        name: 'Updated boxing', date: updatedDate, rosterStudentIds: '["student-1"]',
        seriesId: 'series-1', seriesIndex: '1', seriesCount: '4',
      }),
      'class-1'
    ));
    expect(saveMany).not.toHaveBeenCalled();
    expect(await screen.findByText('Class updated.')).toBeTruthy();
  });

  it('opens the requested class directly for editing', async () => {
    mockSearchParams = { id: 'class-1' };
    await render(<ClassesScreen />);
    expect(await screen.findByText('Edit record')).toBeTruthy();
    expect(screen.getByDisplayValue('Boxing')).toBeTruthy();
    expect(screen.getByText('Update')).toBeTruthy();
  });

  it('opens the requested PT booking directly for editing', async () => {
    mockSearchParams = { id: 'booking-1' };
    await render(<BookingsScreen />);
    expect(await screen.findByText('Edit PT booking')).toBeTruthy();
    expect(screen.getByDisplayValue('Alex')).toBeTruthy();
    expect(screen.getByText('Update booking')).toBeTruthy();
  });

  it('rejects class edits that overlap another appointment', async () => {
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'classes'
        ? [classEntry, { ...classEntry, id: 'class-2', fields: { ...classEntry.fields, name: 'Other class' } }]
        : kind === 'bookings' ? [booking] : []
    );
    await render(<ClassesScreen />);
    await fireEvent.press((await screen.findAllByText('Edit'))[0]);
    await fireEvent.press(screen.getByText('Update'));
    expect(screen.getByText(/This class overlaps Other class/)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('removes the old class reminder ID when a replacement is not scheduled', async () => {
    const withReminder = {
      ...classEntry,
      fields: { ...classEntry.fields, classReminderEnabled: 'true', classReminderMinutes: '60', classNotificationId: 'old-reminder' },
    };
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'classes' ? [withReminder] : kind === 'bookings' ? [booking] : []
    );
    jest.mocked(scheduleClassReminder).mockResolvedValue(undefined);
    await render(<ClassesScreen />);
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.press(screen.getByText('Update'));
    await waitFor(() => expect(save).toHaveBeenCalledWith(
      'classes', expect.not.objectContaining({ classNotificationId: expect.anything() }), 'class-1'
    ));
    await waitFor(() => expect(cancelBookingReminder).toHaveBeenCalledWith('old-reminder'));
  });

  it('reschedules a PT booking without creating a duplicate', async () => {
    await render(<BookingsScreen />);
    await fireEvent.press(await screen.findByText('Edit'));
    await fireEvent.press(screen.getByLabelText(/^Session date: /));
    await fireEvent.press(screen.getByLabelText(`Day ${String(nextDayOfMonth).padStart(2, '0')}`));
    await fireEvent.press(screen.getByText('Set'));
    await fireEvent.changeText(screen.getByLabelText('Duration (minutes)'), '75');
    await fireEvent.press(screen.getByText('Update booking'));
    await waitFor(() => expect(save).toHaveBeenCalledWith(
      'bookings',
      expect.objectContaining({ date: updatedDate, duration: '75', coach: 'Taylor', seriesId: 'series-2', customDetail: 'keep' }),
      'booking-1'
    ));
    expect(saveMany).not.toHaveBeenCalled();
    expect(await screen.findByText('PT booking updated.')).toBeTruthy();
  });
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../repositories/records', () => ({
  list: jest.fn().mockResolvedValue([]),
  save: jest.fn().mockResolvedValue('id'),
  saveMany: jest.fn().mockResolvedValue(undefined),
  remove: jest.fn(),
  completeClass: jest.fn(),
}));
jest.mock('../../repositories/comboRepository', () => ({ getCombos: jest.fn().mockResolvedValue([]) }));
jest.mock('../../utils/bookingReminders', () => ({
  cancelBookingReminder: jest.fn(),
  scheduleClassReminder: jest.fn(),
  scheduleOneHourReminder: jest.fn().mockResolvedValue(undefined),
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

  describe('student and coach selection', () => {
    const student = { id: 's1', createdAt: '', fields: { name: 'Alex' } };
    const coach = { id: 'c1', createdAt: '', fields: { name: 'Taylor' } };

    beforeEach(() => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'students' ? [student] : kind === 'coaches' ? [coach] : []
      );
      jest.mocked(save).mockClear();
      jest.mocked(saveMany).mockClear();
    });

    afterEach(() => jest.mocked(list).mockResolvedValue([]));

    it('loads and saves a selected student in a PT package', async () => {
      await render(<PackagesScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('students'));
      await fireEvent.press(await screen.findByLabelText('Student *: Choose a student'));
      await fireEvent.press(screen.getByText('Alex'));
      await fireEvent.changeText(screen.getByLabelText('Sessions purchased *'), '5');
      await fireEvent.press(screen.getByText('Save'));
      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'packages', expect.objectContaining({ student: 'Alex', sessions: '5' }), undefined
      ));
    });

    it('reports an error when students cannot be loaded', async () => {
      jest.mocked(list).mockImplementation(async (kind) => {
        if (kind === 'students') throw new Error('database unavailable');
        return [];
      });
      await render(<PackagesScreen />);
      expect(await screen.findByText(/Students unavailable:.*database unavailable/)).toBeTruthy();
    });

    it('shows saved coaches in the class planner dropdown', async () => {
      await render(<ClassesScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('coaches'));
      await fireEvent.press(await screen.findByLabelText('Coach (optional): No coach selected'));
      await fireEvent.press(screen.getByText('Taylor'));
      expect(screen.getByLabelText('Coach (optional): Taylor')).toBeTruthy();
    });

    it('saves a selected coach on a PT booking', async () => {
      await render(<BookingsScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('coaches'));
      await fireEvent.press(await screen.findByLabelText('Coach (optional): No coach selected'));
      await fireEvent.press(screen.getByText('Taylor'));
      await fireEvent.changeText(screen.getByLabelText('Client name (or enter a new client)'), 'Alex');
      await fireEvent.press(screen.getByText('Book session'));
      await waitFor(() => expect(saveMany).toHaveBeenCalledWith(
        'bookings', [expect.objectContaining({ fields: expect.objectContaining({ client: 'Alex', coach: 'Taylor' }) })]
      ));
    });

    it('preserves a previously assigned coach when editing a booking', async () => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'bookings'
          ? [{ id: 'b1', createdAt: '', fields: { client: 'Alex', coach: 'Former coach', date: toDateKey(new Date()), time: '09:00', duration: '60' } }]
          : kind === 'students' ? [student] : kind === 'coaches' ? [coach] : []
      );
      await render(<BookingsScreen />);
      await fireEvent.press(await screen.findByText('Edit'));
      expect(await screen.findByLabelText('Coach (optional): Former coach (no longer available)')).toBeTruthy();
      await fireEvent.press(screen.getByText('Update booking'));
      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'bookings', expect.objectContaining({ coach: 'Former coach' }), 'b1'
      ));
    });
  });
});
