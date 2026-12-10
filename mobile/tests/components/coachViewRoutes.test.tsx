import { Text } from 'react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';

import RootLayout from '../../app/_layout';

jest.mock('../../contexts/ThemeContext', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('../../components/BottomNav', () => () => null);
jest.mock('../../components/QuickAdd', () => () => null);
jest.mock('../../components/AppLockGate', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('../../components/ErrorBoundary', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('../../contexts/TimerContext', () => ({
  TimerProvider: ({ children }: { children: React.ReactNode }) => children,
  useTimer: () => ({ schedule: [], running: false, position: { seconds: 0 } }),
}));
jest.mock('../../utils/errorLog', () => ({ installGlobalHandlers: jest.fn(), logError: jest.fn() }));
jest.mock('../../utils/autoBackup', () => ({ runAutoBackup: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

const Home = () => <Text>Home screen</Text>;
const Coaches = () => <Text>Coaches screen</Text>;
const Gradings = () => <Text>Gradings screen</Text>;

it('keeps coach routes available without a view switcher', async () => {
  await renderRouter({
    _layout: RootLayout,
    index: Home,
    coaches: Coaches,
    gradings: Gradings,
  });

  router.push('/coaches');
  expect(await screen.findByText('Coaches screen')).toBeTruthy();
  router.push('/gradings');
  expect(await screen.findByText('Gradings screen')).toBeTruthy();
  expect(screen.queryByText('Switch view')).toBeNull();
});
