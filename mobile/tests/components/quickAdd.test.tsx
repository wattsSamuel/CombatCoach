import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import QuickAdd from '../../components/QuickAdd';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: () => '/',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('../../hooks/use-keyboard-visible', () => ({
  useKeyboardVisible: () => false,
}));
jest.mock('../../hooks/use-reduced-motion', () => ({
  useReducedMotion: () => true,
}));
jest.mock('../../utils/haptics', () => ({
  hapticLight: jest.fn(),
  hapticSelection: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());

it('opens record creation screens directly from Quick Add', async () => {
  await render(<QuickAdd />);
  await fireEvent.press(screen.getByLabelText('Quick add'));
  await fireEvent.press(screen.getByLabelText('New student'));

  expect(router.push).toHaveBeenCalledWith({
    pathname: '/students',
    params: { create: 'true' },
  });
});

it('opens the booking form directly while retaining ordinary tools', async () => {
  await render(<QuickAdd />);
  await fireEvent.press(screen.getByLabelText('Quick add'));
  await fireEvent.press(screen.getByLabelText('New PT booking'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/bookings',
    params: { create: 'true' },
  });

  await fireEvent.press(screen.getByLabelText('Quick add'));
  await fireEvent.press(screen.getByLabelText('Start a timer'));
  expect(router.push).toHaveBeenLastCalledWith('/timer');
});
