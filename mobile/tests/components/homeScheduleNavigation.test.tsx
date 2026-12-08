import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import HomeScreen from '../../app/index';
import { toDateKey } from '../../utils/dates';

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
jest.mock('../../contexts/CoachViewContext', () => ({
  useCoachView: () => ({ coachViewMode: true }),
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
