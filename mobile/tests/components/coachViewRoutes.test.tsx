import { Text } from 'react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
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
jest.mock('../../utils/errorLog', () => ({ installGlobalHandlers: jest.fn(), logError: jest.fn() }));
jest.mock('../../utils/autoBackup', () => ({ runAutoBackup: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

const Home = () => <Text>Home screen</Text>;
const Coaches = () => <Text>Coaches screen</Text>;
const Gradings = () => <Text>Gradings screen</Text>;

it('blocks coach-only routes and leaves them when switching to All Data View', async () => {
  await renderRouter({
    _layout: RootLayout,
    index: Home,
    coaches: Coaches,
    gradings: Gradings,
  });

  router.push('/coaches');
  expect(await screen.findByText('Coaches screen')).toBeTruthy();
  await fireEvent.press(screen.getByText('Switch view'));
  await waitFor(() => expect(screen.queryByText('Coaches screen')).toBeNull());
  expect(await screen.findByText('Home screen')).toBeTruthy();

  router.push('/gradings');
  await waitFor(() => expect(screen.queryByText('Gradings screen')).toBeNull());
  expect(screen.getByText('Home screen')).toBeTruthy();

  await fireEvent.press(screen.getByText('Switch view'));
  router.push('/gradings');
  expect(await screen.findByText('Gradings screen')).toBeTruthy();
});
