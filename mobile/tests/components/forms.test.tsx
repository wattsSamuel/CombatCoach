import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import BottomNav from '../../components/BottomNav';
import LinkList from '../../components/LinkList';
import { ClockTimePicker, DatePicker } from '../../components/TimePickers';
import JournalScreen from '../../app/journal';
import PackagesScreen from '../../app/packages';
import ClassesScreen from '../../app/classes';
import BookingsScreen from '../../app/bookings';
import StudentsScreen from '../../app/students';
import PlansScreen from '../../app/plans';
import { list, save, saveMany } from '../../repositories/records';
import { getCombos } from '../../repositories/comboRepository';
import { toDateKey } from '../../utils/dates';
import { scheduleOneHourReminder } from '../../utils/bookingReminders';
import CalendarColorPicker from '../../components/CalendarColorPicker';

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
    usePreventRemove: jest.fn(),
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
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

describe('CalendarColorPicker', () => {
  it('offers a visual colour wheel and shade choices', async () => {
    const onChange = jest.fn();
    await render(
      <CalendarColorPicker label="Calendar colour" value="#3B82F6" onChange={onChange} />
    );

    await fireEvent.press(screen.getByLabelText('More calendar colours: #3B82F6'));
    await fireEvent.press(screen.getByLabelText('Choose pink'));
    await fireEvent.press(screen.getAllByLabelText('Lighter shade')[0]);
    await fireEvent.press(screen.getByText('Use this colour'));

    expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^#[0-9A-F]{6}$/));
    expect(screen.queryByLabelText('Custom calendar colour hex code')).toBeNull();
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

describe('class plan combinations', () => {
  const combo = {
    id: 'combo-1', name: 'One two', techniques: ['Jab', 'Cross'], notes: '',
    difficulty: '', style: '', favourite: 0, createdAt: '',
  };
  const classRow = {
    id: 'class-1', createdAt: '', fields: {
      name: 'Boxing', date: toDateKey(new Date()), startTime: '09:00', endTime: '10:00',
      drills: '- Footwork\n- One two: Jab - Cross\n- Combo: Other: Hook - Kick',
    },
  };

  beforeEach(() => {
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'classes' ? [classRow] : kind === 'drills'
        ? [{ id: 'drill-1', createdAt: '', fields: { name: 'Footwork' } }]
        : []
    );
    jest.mocked(getCombos).mockResolvedValue([combo]);
    jest.mocked(save).mockClear();
  });

  describe('reusable form templates', () => {
    it('saves the current plan as a reusable template', async () => {
      jest.mocked(list).mockResolvedValue([]);
      jest.mocked(save).mockResolvedValue('template-1');
      await render(<PlansScreen />);

      await fireEvent.changeText(screen.getByLabelText('Plan name *'), 'Eight week fundamentals');
      await fireEvent.press(await screen.findByLabelText('Expand Templates'));
      await fireEvent.press(screen.getByText('Save current as template'));

      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'reusable-templates',
        expect.objectContaining({
          templateName: 'Eight week fundamentals',
          targetKind: 'plans',
          payload: expect.stringContaining('Eight week fundamentals'),
        }),
        undefined
      ));
      const savedPayload = JSON.parse(
        (jest.mocked(save).mock.calls.find(call => call[0] === 'reusable-templates')?.[1].payload) ?? '{}'
      );
      expect(savedPayload.status).toBeUndefined();
      expect(savedPayload.startDate).toBeUndefined();
    });
  });
  afterEach(() => {
    jest.mocked(list).mockResolvedValue([]);
    jest.mocked(getCombos).mockResolvedValue([]);
  });

  it('distinguishes combos in the picker and saves a recognizable line', async () => {
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'drills' ? [{ id: 'drill-1', createdAt: '', fields: { name: 'Footwork' } }] : []
    );
    await render(<ClassesScreen />);
    await fireEvent.press(await screen.findByLabelText('Add a saved drill or combination: Choose from your library'));
    expect(screen.getByText('COMBO')).toBeTruthy();
    expect(screen.getByText('Drill: Footwork')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Combo: One two'));
    expect(screen.getByDisplayValue('- Combo: One two: Jab - Cross')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Class name *'), 'New class');
    await fireEvent.press(screen.getByLabelText('Start time *: Select time'));
    await fireEvent.press(screen.getByText('Set'));
    await fireEvent.press(screen.getByLabelText('End time *: Select time'));
    await fireEvent.press(screen.getByLabelText('Hour 10'));
    await fireEvent.press(screen.getByText('Set'));
    await fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(save).toHaveBeenCalledWith(
      'classes', expect.objectContaining({ drills: '- Combo: One two: Jab - Cross' }), 'uuid'
    ));
  });

  it('highlights tagged combinations and recognizable older combinations without changing drills', async () => {
    const { palettes } = jest.requireActual<typeof import('../../constants/colours')>('../../constants/colours');
    await render(<ClassesScreen />);
    expect(await screen.findByText('- Combo: Other: Hook - Kick')).toHaveStyle({ color: palettes.dark.gold, fontWeight: '700' });
    await waitFor(() => expect(screen.getByText('- One two: Jab - Cross')).toHaveStyle({ color: palettes.dark.gold, fontWeight: '700' }));
    expect(screen.getByText('- Footwork')).toHaveStyle({ color: palettes.dark.text });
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

  it('marks a past completed PT session paid without changing its other details', async () => {
    const now = new Date();
    const date = toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 15));
    let booking = {
      id: 'past-pt',
      createdAt: '',
      fields: {
        client: 'Former student', date, time: '09:00', duration: '60', rate: '35',
        status: 'Completed', attendance: 'Attended', paymentStatus: 'Unpaid',
        notes: 'Keep this note', notificationId: 'old-reminder',
      },
    };
    jest.mocked(list).mockImplementation(async (kind) => {
      if (kind === 'bookings') return [booking];
      if (kind === 'classes') return [
        { id: 'overlap', createdAt: '', fields: { name: 'Class', date, startTime: '09:00', endTime: '10:00' } },
      ];
      return [];
    });

    jest.mocked(save).mockClear().mockRejectedValueOnce(new Error('database unavailable')).mockImplementation(async (_kind, fields) => {
      booking = { ...booking, fields: { ...booking.fields, ...fields } };
      return booking.id;
    });
    jest.mocked(scheduleOneHourReminder).mockClear();

    try {
      await render(<BookingsScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('bookings'));
      await fireEvent.press(screen.getByLabelText('Previous month'));
      await fireEvent.press(await screen.findByLabelText(`${date}, 1 PT session, 1 class`));
      await fireEvent.press(await screen.findByText('Edit'));
      expect(screen.getByLabelText('Payment status: Unpaid')).toBeTruthy();

      await fireEvent.press(screen.getByText('Mark paid'));
      expect(await screen.findByText(/database unavailable/)).toBeTruthy();
      expect(screen.getByText('Payment: Unpaid')).toBeTruthy();

      await fireEvent.press(screen.getByText('Mark paid'));
      await waitFor(() => expect(screen.getByText('Payment: Paid')).toBeTruthy());
      expect(screen.getByLabelText('Payment status: Paid')).toBeTruthy();
      expect(screen.queryByText('Mark paid')).toBeNull();
      expect(save).toHaveBeenLastCalledWith('bookings', expect.objectContaining({
        client: 'Former student', date, time: '09:00', duration: '60', rate: '35',
        status: 'Completed', attendance: 'Attended', paymentStatus: 'Paid',
        paymentMethod: 'Not recorded', paidAt: expect.any(String),
        notes: 'Keep this note', notificationId: 'old-reminder',
      }), 'past-pt');
      expect(scheduleOneHourReminder).not.toHaveBeenCalled();
    } finally {
      jest.mocked(list).mockResolvedValue([]);
      jest.mocked(save).mockReset().mockResolvedValue('id');
    }
  });

  it('marks a PT session paid from student history and updates the earnings report', async () => {
    const student = { id: 'student-1', createdAt: '', fields: { name: 'Alex' } };
    const booking = {
      id: 'past-pt',
      createdAt: '',
      fields: {
        client: 'Alex', clientId: 'student-1', date: '2025-01-15', time: '09:00',
        duration: '60', rate: '35', status: 'Completed', attendance: 'Attended',
        paymentStatus: 'Unpaid', notes: 'Keep this note',
      },
    };
    const alreadyPaid = {
      id: 'paid-pt',
      createdAt: '',
      fields: {
        client: 'Alex', date: '2025-01-10', time: '10:00', duration: '60',
        rate: '15', paymentStatus: 'Paid',
      },
    };
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'students' ? [student] : kind === 'bookings' ? [booking, alreadyPaid] : []
    );
    jest.mocked(save).mockClear()
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValueOnce('past-pt');
    jest.mocked(scheduleOneHourReminder).mockClear();

    try {
      await render(<StudentsScreen />);
      await fireEvent.press(await screen.findByRole('tab', { name: 'Payments' }));
      const markPaid = await screen.findByRole('button', { name: 'Mark PT session paid: Alex, 2025-01-15 09:00' });
      expect(screen.getByText(/2025-01-10 · 10:00 · 60 min · Past/)).toBeTruthy();
      expect(screen.getAllByText(/Payment: Paid/)).toHaveLength(1);
      expect(screen.getAllByText('£35.00').length).toBeGreaterThanOrEqual(1);
      await fireEvent.press(markPaid);
      expect(await screen.findByText(/Could not update payment:.*database unavailable/)).toBeTruthy();
      expect(screen.getByText(/2025-01-15 · 09:00 · 60 min · Past/)).toBeTruthy();
      expect(screen.getAllByText(/Payment: Unpaid/)).toHaveLength(1);

      await fireEvent.press(markPaid);
      expect(await screen.findByText(/2025-01-15 · 09:00 · 60 min · Past/)).toBeTruthy();
      expect(screen.getAllByText(/Payment: Paid/)).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Mark PT session paid: Alex, 2025-01-15 09:00' })).toBeNull();
      await fireEvent.press(screen.getByRole('tab', { name: 'Earnings' }));
      expect(screen.getAllByText('£50.00').length).toBeGreaterThan(0);
      expect(screen.getAllByText('£0.00').length).toBeGreaterThan(0);
      expect(save).toHaveBeenLastCalledWith('bookings', expect.objectContaining({
        ...booking.fields,
        paymentStatus: 'Paid',
        paymentMethod: 'Not recorded',
        paidAt: expect.any(String),
      }), 'past-pt');
      expect(scheduleOneHourReminder).not.toHaveBeenCalled();
    } finally {
      jest.mocked(list).mockResolvedValue([]);
      jest.mocked(save).mockReset().mockResolvedValue('id');
    }
  });

  it('restores a missing rate for a previously paid session in student history', async () => {
    const booking = {
      id: 'old-pt', createdAt: '', fields: {
        client: 'Alex', clientId: 'student-1', date: '2025-01-15', time: '09:00',
        duration: '60', status: 'Completed', attendance: 'Attended', paymentStatus: 'Paid',
      },
    };
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'students'
        ? [{ id: 'student-1', createdAt: '', fields: { name: 'Alex' } }]
        : kind === 'bookings' ? [booking] : []
    );
    jest.mocked(save).mockClear().mockResolvedValue('old-pt');

    try {
      await render(<StudentsScreen />);
      await fireEvent.press(await screen.findByRole('tab', { name: 'Payments' }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Edit PT session rate: Alex, 2025-01-15 09:00' }));
      await fireEvent.changeText(screen.getByLabelText('Session rate for 2025-01-15 09:00'), '-5');
      await fireEvent.press(screen.getByText('Save rate'));
      expect(await screen.findByText(/Enter a non-negative session rate/)).toBeTruthy();
      expect(save).not.toHaveBeenCalled();
      await fireEvent.changeText(screen.getByLabelText('Session rate for 2025-01-15 09:00'), '35.50');
      await fireEvent.press(screen.getByText('Save rate'));
      await waitFor(() => expect(screen.getAllByText(/£35\.50/).length).toBeGreaterThanOrEqual(1));
      expect(screen.queryByText('Rate needed')).toBeNull();
      expect(save).toHaveBeenCalledWith('bookings', { ...booking.fields, rate: '35.50' }, 'old-pt');
    } finally {
      jest.mocked(list).mockResolvedValue([]);
      jest.mocked(save).mockReset().mockResolvedValue('id');
    }
  });

  it('records a partial PT payment and keeps the remaining balance', async () => {
    const booking = {
      id: 'partial-pt',
      createdAt: '',
      fields: {
        client: 'Alex', clientId: 'student-1', date: '2025-01-15', time: '09:00',
        duration: '60', rate: '35', paymentStatus: 'Unpaid',
      },
    };
    jest.mocked(list).mockImplementation(async kind =>
      kind === 'students'
        ? [{ id: 'student-1', createdAt: '', fields: { name: 'Alex' } }]
        : kind === 'bookings' ? [booking] : []
    );
    jest.mocked(save).mockClear().mockResolvedValue('partial-pt');

    try {
      await render(<StudentsScreen />);
      await fireEvent.press(await screen.findByRole('tab', { name: 'Payments' }));
      await fireEvent.changeText(
        await screen.findByLabelText('Payment amount for 2025-01-15 09:00'),
        '10'
      );
      await fireEvent.press(screen.getByText('Record payment'));

      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'bookings',
        expect.objectContaining({
          paymentStatus: 'Partial',
          amountPaid: '10.00',
          paymentMethod: 'Not recorded',
          paidAt: expect.any(String),
        }),
        'partial-pt'
      ));
    } finally {
      jest.mocked(list).mockResolvedValue([]);
      jest.mocked(save).mockReset().mockResolvedValue('id');
    }
  });

  it('bulk assigns a rate only to uncosted PT bookings for a student', async () => {
    const bookings = [
      { id: 'uncosted-1', createdAt: '', fields: { client: 'Alex', clientId: 's1', date: '2025-01-15', time: '09:00', duration: '60', rate: '' } },
      { id: 'uncosted-2', createdAt: '', fields: { client: 'Alex', clientId: 's1', date: '2025-01-22', time: '09:00', duration: '60', rate: '' } },
      { id: 'costed', createdAt: '', fields: { client: 'Alex', clientId: 's1', date: '2025-01-29', time: '09:00', duration: '60', rate: '45' } },
      { id: 'other-client', createdAt: '', fields: { client: 'Sam', clientId: 's2', date: '2025-01-22', time: '10:00', duration: '60', rate: '' } },
    ];
    jest.mocked(list).mockImplementation(async (kind) =>
      kind === 'students'
        ? [{ id: 's1', createdAt: '', fields: { name: 'Alex' } }]
        : kind === 'bookings' ? bookings : []
    );
    jest.mocked(saveMany).mockClear();

    try {
      await render(<StudentsScreen />);
      await fireEvent.press(await screen.findByRole('tab', { name: 'Payments' }));
      const editButtons = await screen.findAllByRole('button', {
        name: 'Edit PT session rate: Alex, 2025-01-15 09:00',
      });
      await fireEvent.press(editButtons[0]);
      await fireEvent.changeText(screen.getByLabelText('Session rate for 2025-01-15 09:00'), '35');
      await fireEvent.press(screen.getByText('Apply rate to all 2 uncosted PT bookings'));

      await waitFor(() => expect(saveMany).toHaveBeenCalledWith('bookings', [
        expect.objectContaining({ id: 'uncosted-1', fields: expect.objectContaining({ rate: '35' }) }),
        expect.objectContaining({ id: 'uncosted-2', fields: expect.objectContaining({ rate: '35' }) }),
      ]));
      const bulkEntries = jest.mocked(saveMany).mock.calls.at(-1)?.[1] ?? [];
      expect(bulkEntries.map(entry => entry.id)).not.toContain('costed');
      expect(bulkEntries.map(entry => entry.id)).not.toContain('other-client');
    } finally {
      jest.mocked(list).mockResolvedValue([]);
    }
  });

  describe('student and coach selection', () => {
    const student = { id: 's1', createdAt: '', fields: { name: 'Alex' } };
    const coach = { id: 'c1', createdAt: '', fields: { name: 'Taylor' } };

    beforeEach(() => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'students' ? [student]
          : kind === 'coaches' ? [coach]
          : kind === 'settings' ? [{ id: 'timer-defaults', createdAt: '', fields: { coachName: 'Taylor' } }]
          : []
      );
      jest.mocked(save).mockClear();
      jest.mocked(saveMany).mockClear();
    });

    afterEach(() => jest.mocked(list).mockResolvedValue([]));

    it('keeps student creation collapsed and provides a searchable student picker', async () => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'students'
          ? [
              student,
              { id: 's2', createdAt: '', fields: { name: 'Bo' } },
            ]
          : []
      );

      await render(<StudentsScreen />);

      expect(screen.getByRole('tab', { name: 'Students' })).toBeSelected();
      expect(screen.getByRole('tab', { name: 'Earnings' })).not.toBeSelected();
      expect(screen.queryByText('EARNINGS')).toBeNull();
      const studentPicker = await screen.findByLabelText('View a student: All students');
      expect(screen.queryByLabelText('Name *')).toBeNull();
      await fireEvent.press(studentPicker);
      await fireEvent.changeText(screen.getByLabelText('Search students'), 'Bo');
      await fireEvent.press(screen.getByRole('button', { name: 'Bo' }));

      expect(screen.getByLabelText('View a student: Bo')).toBeTruthy();
      expect(screen.queryByText('Alex')).toBeNull();
      expect(screen.getByLabelText('Hide details for Bo')).toBeTruthy();

      await fireEvent.press(screen.getByText('Add a student'));
      expect(screen.getByLabelText('Name *')).toBeTruthy();
      expect(screen.getByText('Save')).toBeTruthy();

      await fireEvent.press(screen.getByRole('tab', { name: 'Earnings' }));
      expect(screen.getByRole('tab', { name: 'Earnings' })).toBeSelected();
      expect(screen.getByText('EARNINGS')).toBeTruthy();
      expect(screen.queryByLabelText('Name *')).toBeNull();
      expect(screen.queryByText('Save')).toBeNull();
    });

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

    it('hides coach selection and assigns new classes to the current coach', async () => {
      await render(<ClassesScreen />);
      expect(screen.queryByLabelText(/Coach \(optional\)/)).toBeNull();
      await waitFor(() => expect(list).toHaveBeenCalledWith('settings'));
      await fireEvent.changeText(screen.getByLabelText('Class name *'), 'Boxing');
      await fireEvent.press(screen.getByLabelText('Start time *: Select time'));
      await fireEvent.press(screen.getByText('Set'));
      await fireEvent.press(screen.getByLabelText('End time *: Select time'));
      await fireEvent.press(screen.getByLabelText('Hour 10'));
      await fireEvent.press(screen.getByText('Set'));
      await fireEvent.press(screen.getByText('Save'));
      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'classes', expect.objectContaining({ name: 'Boxing', coach: 'Taylor' }), expect.any(String)
      ));
    });

    it('saves hourly coach pay and payment status for a weekly class series', async () => {
      await render(<ClassesScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('classes'));
      await fireEvent.press(screen.getByLabelText('Expand Additional class details'));
      await fireEvent.press(screen.getByLabelText('Expand People & delivery'));
      await fireEvent.changeText(screen.getByLabelText('Class name *'), 'Pads');
      await fireEvent.press(screen.getByLabelText('Start time *: Select time'));
      await fireEvent.press(screen.getByText('Set'));
      await fireEvent.press(screen.getByLabelText('End time *: Select time'));
      await fireEvent.press(screen.getByLabelText('Hour 10'));
      await fireEvent.press(screen.getByText('Set'));
      await fireEvent.press(screen.getByLabelText('Coach pay method: Fixed per class'));
      await fireEvent.press(screen.getByRole('button', { name: 'Hourly rate' }));
      await fireEvent.changeText(screen.getByLabelText('Coach hourly rate (GBP)'), '30');
      expect(screen.getByText('Coach pay for this class: £30.00')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Coach payment status: Unpaid'));
      await fireEvent.press(screen.getByRole('button', { name: 'Paid' }));
      await fireEvent.press(screen.getByText('Repeat weekly: Off'));
      await fireEvent.changeText(screen.getByLabelText('Number of weekly classes (2–52)'), '2');
      await fireEvent.press(screen.getByText('Save'));
      await waitFor(() => expect(saveMany).toHaveBeenCalledWith('classes', [
        expect.objectContaining({ fields: expect.objectContaining({ coachPayMethod: 'Hourly', coachPayRate: '30', coachPaymentStatus: 'Paid' }) }),
        expect.objectContaining({ fields: expect.objectContaining({ coachPayMethod: 'Hourly', coachPayRate: '30', coachPaymentStatus: 'Paid' }) }),
      ]));
    });

    it('validates and updates an existing class payment', async () => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'classes'
          ? [{ id: 'class-pay', createdAt: '', fields: { name: 'Boxing', date: toDateKey(new Date()), startTime: '09:00', endTime: '10:00', coachPayRate: '40' } }]
          : []
      );
      await render(<ClassesScreen />);
      await fireEvent.press(await screen.findByText('Edit'));
      await fireEvent.changeText(screen.getByLabelText('Coach pay per class (GBP)'), '-10');
      await fireEvent.press(screen.getByText('Update'));
      expect(await screen.findByText(/Enter a non-negative coach pay amount/)).toBeTruthy();
      expect(save).not.toHaveBeenCalled();
      await fireEvent.changeText(screen.getByLabelText('Coach pay per class (GBP)'), '45.50');
      await fireEvent.press(screen.getByLabelText('Coach payment status: Unpaid'));
      await fireEvent.press(screen.getByRole('button', { name: 'Paid' }));
      await fireEvent.press(screen.getByText('Update'));
      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'classes', expect.objectContaining({ coachPayRate: '45.50', coachPaymentStatus: 'Paid' }), 'class-pay'
      ));
    });

    it('retroactively applies an edited coach rate to a weekly class block', async () => {
      const today = toDateKey(new Date());
      const nextWeek = toDateKey(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'classes'
          ? [
              {
                id: 'class-1',
                createdAt: '',
                fields: {
                  name: 'Boxing', date: today, startTime: '09:00', endTime: '10:00',
                  seriesId: 'class-series', seriesIndex: '1', seriesCount: '2',
                  coachPaymentStatus: 'Paid', notes: '',
                },
              },
              {
                id: 'class-2',
                createdAt: '',
                fields: {
                  name: 'Boxing', date: nextWeek, startTime: '09:00', endTime: '10:00',
                  seriesId: 'class-series', seriesIndex: '2', seriesCount: '2',
                  coachPaymentStatus: 'Unpaid', notes: 'Keep this note',
                },
              },
            ]
          : []
      );

      await render(<ClassesScreen />);
      await fireEvent.press(await screen.findByText('Edit'));
      await fireEvent.changeText(screen.getByLabelText('Coach pay per class (GBP)'), '45');
      await fireEvent.press(screen.getByText(/Apply this cost to all 2 classes in the block: Off/));
      await fireEvent.press(screen.getByText('Update'));

      await waitFor(() => expect(saveMany).toHaveBeenCalledWith('classes', [
        expect.objectContaining({
          id: 'class-2',
          fields: expect.objectContaining({
            coachPayMethod: 'Fixed',
            coachPayRate: '45',
            coachPaymentStatus: 'Unpaid',
            notes: 'Keep this note',
          }),
        }),
      ]));
    });

    it('assigns PT bookings to the current coach without a coach picker', async () => {
      await render(<BookingsScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('settings'));
      expect(screen.queryByLabelText(/Coach \(optional\)/)).toBeNull();
      await fireEvent.press(screen.getByLabelText('Expand Payment, notes & repeat'));
      await fireEvent.changeText(screen.getByLabelText('Client name (or enter a new client)'), 'Alex');
      await fireEvent.changeText(screen.getByLabelText('Session rate (£)'), '35.50');
      await fireEvent.press(screen.getByLabelText('Payment status: Unpaid'));
      await fireEvent.press(screen.getByRole('button', { name: 'Paid' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Card' }));
      await fireEvent.press(screen.getByText('Book session'));
      await waitFor(() => expect(saveMany).toHaveBeenCalledWith(
        'bookings', [expect.objectContaining({ fields: expect.objectContaining({ client: 'Alex', coach: 'Taylor', rate: '35.50', paymentStatus: 'Paid', paymentMethod: 'Card' }) })]
      ));
    });

    it('saves a structured PT session plan with the booking', async () => {
      await render(<BookingsScreen />);
      await waitFor(() => expect(list).toHaveBeenCalledWith('settings'));

      await fireEvent.changeText(screen.getByLabelText('Client name (or enter a new client)'), 'Alex');
      await fireEvent.press(screen.getByLabelText('Expand PT session plan'));
      await fireEvent.changeText(screen.getByLabelText('Session goal'), 'Improve jab accuracy');
      await fireEvent.changeText(screen.getByLabelText('Warm-up'), 'Jump rope and mobility');
      await fireEvent.changeText(screen.getByLabelText('Drills and combinations'), 'Jab-cross ladder');
      await fireEvent.changeText(
        screen.getByLabelText('Conditioning, sparring and cool-down'),
        'Three light rounds, then stretch'
      );
      await fireEvent.press(screen.getByText('Book session'));

      await waitFor(() => expect(saveMany).toHaveBeenCalledWith(
        'bookings',
        [expect.objectContaining({
          fields: expect.objectContaining({
            client: 'Alex',
            sessionGoal: 'Improve jab accuracy',
            warmup: 'Jump rope and mobility',
            drills: 'Jab-cross ladder',
            sparring: 'Three light rounds, then stretch',
          }),
        })]
      ));
    });

    it('shows remaining package coverage while booking for a student', async () => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'students' ? [student]
          : kind === 'packages' ? [{
              id: 'package-1',
              createdAt: '',
              fields: { student: 'Alex', sessions: '5', date: '2025-01-01', paid: 'Paid' },
            }]
          : kind === 'bookings' ? [{
              id: 'used-1',
              createdAt: '',
              fields: {
                client: 'Alex', clientId: 's1', date: '2025-01-10',
                time: '09:00', duration: '60', status: 'Completed', attendance: 'Attended',
              },
            }]
          : kind === 'settings' ? [{ id: 'timer-defaults', createdAt: '', fields: { coachName: 'Taylor' } }]
          : []
      );

      await render(<BookingsScreen />);
      await fireEvent.press(await screen.findByLabelText('Choose a current student (optional): Select a student'));
      await fireEvent.press(screen.getByRole('button', { name: 'Alex' }));
      expect(await screen.findByText(/PT package: 4 of 5 sessions remaining/)).toBeTruthy();
      await fireEvent.press(screen.getByText('Use package credit'));
      await fireEvent.press(screen.getByText('Book session'));
      await waitFor(() => expect(saveMany).toHaveBeenCalledWith(
        'bookings',
        [expect.objectContaining({
          fields: expect.objectContaining({
            client: 'Alex',
            paymentSource: 'package',
            paymentStatus: 'Paid',
          }),
        })]
      ));
    });

    it('retroactively applies an edited rate to a weekly PT block', async () => {
      const today = toDateKey(new Date());
      const nextWeek = toDateKey(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'students' ? [student]
          : kind === 'settings' ? [{ id: 'timer-defaults', createdAt: '', fields: { coachName: 'Taylor' } }]
          : kind === 'bookings' ? [
              {
                id: 'booking-1',
                createdAt: '',
                fields: {
                  client: 'Alex', clientId: 's1', date: today, time: '09:00', duration: '60',
                  seriesId: 'pt-series', seriesIndex: '1', seriesCount: '2',
                  notes: '', paymentStatus: 'Paid',
                },
              },
              {
                id: 'booking-2',
                createdAt: '',
                fields: {
                  client: 'Alex', clientId: 's1', date: nextWeek, time: '09:00', duration: '60',
                  seriesId: 'pt-series', seriesIndex: '2', seriesCount: '2',
                  notes: 'Keep this note', paymentStatus: 'Unpaid',
                },
              },
            ]
          : []
      );

      await render(<BookingsScreen />);
      await fireEvent.press(await screen.findByText('Edit'));
      await fireEvent.changeText(screen.getByLabelText('Session rate (£)'), '55');
      await fireEvent.press(screen.getByText(/Apply this cost to all 2 sessions in the block: Off/));
      await fireEvent.press(screen.getByText('Update booking'));

      await waitFor(() => expect(saveMany).toHaveBeenCalledWith('bookings', [
        expect.objectContaining({ id: 'booking-1', fields: expect.objectContaining({ rate: '55' }) }),
        expect.objectContaining({
          id: 'booking-2',
          fields: expect.objectContaining({
            rate: '55',
            notes: 'Keep this note',
            paymentStatus: 'Unpaid',
          }),
        }),
      ]));
    });

    it('books a class from the training schedule', async () => {
      await render(<BookingsScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Book class' }));
      await fireEvent.changeText(screen.getByLabelText('Class name'), 'Boxing Fundamentals');
      const bookClassButtons = screen.getAllByRole('button', { name: 'Book class' });
      await fireEvent.press(bookClassButtons[bookClassButtons.length - 1]);
      await waitFor(() => expect(saveMany).toHaveBeenCalledWith(
        'classes',
        [expect.objectContaining({
          fields: expect.objectContaining({
            name: 'Boxing Fundamentals',
            coach: 'Taylor',
            startTime: '09:00',
            endTime: '10:00',
          }),
        })],
      ));
    });

    it('assigns an edited booking to the current coach', async () => {
      jest.mocked(list).mockImplementation(async (kind) =>
        kind === 'bookings'
          ? [{ id: 'b1', createdAt: '', fields: { client: 'Alex', coach: 'Former coach', date: toDateKey(new Date()), time: '09:00', duration: '60' } }]
          : kind === 'students' ? [student]
          : kind === 'settings' ? [{ id: 'timer-defaults', createdAt: '', fields: { coachName: 'Taylor' } }]
          : []
      );
      await render(<BookingsScreen />);
      await fireEvent.press(await screen.findByText('Edit'));
      expect(screen.queryByLabelText(/Coach \(optional\)/)).toBeNull();
      await fireEvent.press(screen.getByText('Update booking'));
      await waitFor(() => expect(save).toHaveBeenCalledWith(
        'bookings', expect.objectContaining({ coach: 'Taylor' }), 'b1'
      ));
    });
  });
});
