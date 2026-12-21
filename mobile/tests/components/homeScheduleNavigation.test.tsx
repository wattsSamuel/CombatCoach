import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import HomeScreen from '../../app/index';
import { toDateKey } from '../../utils/dates';
import { completeClass, list, save } from '../../repositories/records';
import { addDays } from '../../utils/coaching';

const mockToday = toDateKey(new Date());

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn() },
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('../../repositories/records', () => ({
  list: jest.fn(async (kind: string) => {
    if (kind === 'bookings') return [{ id: 'pt-1', createdAt: '', fields: { client: 'Alex', date: mockToday, time: '09:00' } }];
    if (kind === 'classes') return [{ id: 'class-1', createdAt: '', fields: { name: 'Boxing', date: mockToday, startTime: '10:00' } }];
    return [];
  }),
  save: jest.fn(),
  completeClass: jest.fn(),
}));
jest.mock('../../utils/bookingReminders', () => ({ cancelBookingReminder: jest.fn() }));
jest.mock('../../utils/dailySummary', () => ({
  refreshDailySummaries: jest.fn(),
  syncDailySummaries: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../utils/exportBackup', () => ({ shareBackup: jest.fn() }));

it('opens the tapped PT or class session in its own editor', async () => {
  await render(<HomeScreen />);

  await fireEvent.press(await screen.findByLabelText('PT: Alex, 09:00'));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/bookings', params: { id: 'pt-1' } });

  await fireEvent.press(await screen.findByLabelText('Class: Boxing, 10:00'));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/classes', params: { id: 'class-1' } });
});

it('shows all class pay now that the current user is the only coach', async () => {
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'settings') return [{ id: 'timer-defaults', createdAt: '', fields: { coachName: 'Taylor' } }];
    if (kind === 'classes') return [
      { id: 'mine', createdAt: '', fields: { name: 'My class', date: mockToday, startTime: '09:00', coach: 'Taylor', coachPayRate: '40' } },
      { id: 'other', createdAt: '', fields: { name: 'Other class', date: mockToday, startTime: '10:00', coach: 'Another coach', coachPayRate: '999' } },
    ];
    return [];
  });

  await render(<HomeScreen />);
  expect((await screen.findAllByText('£40.00')).length).toBeGreaterThan(0);
  expect(screen.getAllByText('£999.00').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Other class').length).toBeGreaterThan(0);
});

it('shows earnings when the only financial records are past PT sessions', async () => {
  jest.mocked(list).mockImplementation(async (kind) =>
    kind === 'bookings'
      ? [{ id: 'old-pt', createdAt: '', fields: { client: 'Alex', date: '2025-01-15', rate: '35', paymentStatus: 'Paid' } }]
      : []
  );
  await render(<HomeScreen />);
  expect(await screen.findByText('Earnings overview')).toBeTruthy();
  expect(screen.getAllByText('£35.00').length).toBeGreaterThanOrEqual(2);
});

it('keeps the earnings overview visible when there are no financial records yet', async () => {
  jest.mocked(list).mockResolvedValue([]);

  await render(<HomeScreen />);

  expect(screen.getByText('Earnings overview')).toBeTruthy();
  expect(await screen.findByText('No payment information recorded yet.')).toBeTruthy();
});

it('shows actionable attendance, plan, payment and template insights', async () => {
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'bookings') return [{
      id: 'unpaid',
      createdAt: '',
      fields: {
        client: 'Alex',
        date: addDays(mockToday, -1),
        rate: '35',
        status: 'Completed',
        attendance: 'Attended',
        paymentStatus: 'Unpaid',
      },
    }];
    if (kind === 'plans') return [{
      id: 'plan-1',
      createdAt: '',
      fields: { name: 'Fundamentals', status: 'Active', steps: '1\n2\n3\n4', doneSteps: '2' },
    }];
    if (kind === 'reusable-templates') return [{
      id: 'template-1',
      createdAt: '',
      fields: { templateName: 'Technique plan', targetKind: 'plans', payload: '{}' },
    }];
    return [];
  });

  await render(<HomeScreen />);

  expect(await screen.findByLabelText('Pending payments: 1')).toBeTruthy();
  expect(screen.getByLabelText('30-day attendance: 100%')).toBeTruthy();
  expect(screen.getByLabelText('1 active plans: 50%')).toBeTruthy();
  expect(screen.getByLabelText('Reusable templates: 1')).toBeTruthy();
});

it('offers primary quick actions from Home', async () => {
  jest.mocked(list).mockResolvedValue([]);

  await render(<HomeScreen />);

  expect(screen.getByRole('button', { name: 'New PT session' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'New class' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Start timer' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Connect cloud' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cloud sync not connected' })).toBeTruthy();
});

it('counts the roster as attended when a class is completed without attendance edits', async () => {
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'classes') return [{
      id: 'class-1',
      createdAt: '',
      fields: {
        name: 'Boxing',
        date: mockToday,
        startTime: '10:00',
        rosterStudentIds: '["s1","s2"]',
      },
    }];
    return [];
  });
  jest.mocked(completeClass).mockClear();

  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByText('Mark completed'));

  expect(completeClass).toHaveBeenCalledWith(
    'class-1',
    expect.objectContaining({
      status: 'Completed',
      attendedStudentIds: '["s1","s2"]',
    }),
    'class-class-1',
    expect.any(Object)
  );
});

it('guides first-use setup from the dashboard and allows dismissal', async () => {
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'settings') return [{
      id: 'timer-defaults',
      createdAt: '',
      fields: {},
    }];
    if (kind === 'bookings') return [{
      id: 'pt-1',
      createdAt: '',
      fields: { client: 'Alex', date: mockToday, time: '09:00' },
    }];
    return [];
  });
  jest.mocked(save).mockResolvedValue('timer-defaults');

  await render(<HomeScreen />);

  expect(await screen.findByLabelText(
    'Set up your dashboard. 1 of 3 steps complete. Next: Add your first student'
  )).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Add your first student'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/students',
    params: { create: 'true' },
  });

  await fireEvent.press(screen.getByLabelText('Dismiss dashboard setup guide'));
  expect(save).toHaveBeenCalledWith(
    'settings',
    { dashboardSetupGuideDismissed: 'true' },
    'timer-defaults'
  );
});

it('remembers dashboard filters and restores them on launch', async () => {
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'settings') return [{
      id: 'timer-defaults',
      createdAt: '',
      fields: {
        dashboardScheduleFocus: 'week',
        dashboardSessionFilter: 'PT',
        dashboardStudentFilter: 'student-1',
      },
    }];
    if (kind === 'students') return [{
      id: 'student-1',
      createdAt: '',
      fields: { name: 'Alex' },
    }];
    if (kind === 'bookings') return [{
      id: 'pt-1',
      createdAt: '',
      fields: { client: 'Alex', clientId: 'student-1', date: mockToday, time: '09:00' },
    }];
    if (kind === 'classes') return [{
      id: 'class-1',
      createdAt: '',
      fields: {
        name: 'Boxing',
        date: mockToday,
        startTime: '10:00',
        rosterStudentIds: '["student-1"]',
      },
    }];
    return [];
  });
  jest.mocked(save).mockResolvedValue('timer-defaults');

  await render(<HomeScreen />);

  expect(await screen.findByLabelText('PT: Alex, 09:00')).toBeTruthy();
  expect(screen.queryByLabelText('Class: Boxing, 10:00')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Classes only' }));
  expect(save).toHaveBeenCalledWith(
    'settings',
    expect.objectContaining({ dashboardSessionFilter: 'Class' }),
    'timer-defaults'
  );
});

it('uses a compact student selector instead of a long row of filter buttons', async () => {
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'students') return [
      { id: 'student-1', createdAt: '', fields: { name: 'Alex' } },
      { id: 'student-2', createdAt: '', fields: { name: 'Blair' } },
      { id: 'student-3', createdAt: '', fields: { name: 'Casey' } },
    ];
    return [];
  });

  await render(<HomeScreen />);

  const selector = await screen.findByLabelText('Student filter: All students');
  expect(selector).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Alex' })).toBeNull();

  await fireEvent.press(selector);
  expect(await screen.findByRole('button', { name: 'Alex' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Blair' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Casey' })).toBeTruthy();
});

it('shows the next session with package context and actionable follow-ups', async () => {
  const tomorrow = addDays(mockToday, 1);
  jest.mocked(list).mockImplementation(async (kind) => {
    if (kind === 'students') return [{
      id: 'student-1',
      createdAt: '',
      fields: { name: 'Alex', ptCredits: '3', ptPackageStart: mockToday },
    }];
    if (kind === 'bookings') return [
      {
        id: 'next',
        createdAt: '',
        fields: {
          client: 'Alex',
          clientId: 'student-1',
          date: tomorrow,
          time: '09:00',
        },
      },
      ...Array.from({ length: 3 }, (_, index) => ({
        id: `used-${index}`,
        createdAt: '',
        fields: {
          client: 'Alex',
          clientId: 'student-1',
          date: mockToday,
          time: `0${index + 6}:00`,
          status: 'Completed',
          attendance: index === 0 ? 'No-show' : 'Attended',
        },
      })),
    ];
    if (kind === 'settings') return [];
    return [];
  });

  await render(<HomeScreen />);

  expect(await screen.findByLabelText(/Start next session: Alex/)).toBeTruthy();
  expect(await screen.findByText('PT package used up')).toBeTruthy();
  expect(screen.getByLabelText('Alex: PT package used up')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(/Start next session: Alex/));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/bookings',
    params: { id: 'next' },
  });
});
