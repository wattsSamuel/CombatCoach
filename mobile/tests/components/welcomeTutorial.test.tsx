import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import WelcomeTutorial from '../../components/WelcomeTutorial';
import { completeWelcomeTutorial, welcomeTutorialCompleted } from '../../utils/onboarding';
import { saveUserAiApiKey } from '../../services/aiCredentials';

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('../../hooks/use-reduced-motion', () => ({
  useReducedMotion: () => true,
}));
jest.mock('../../utils/onboarding', () => ({
  welcomeTutorialCompleted: jest.fn(),
  completeWelcomeTutorial: jest.fn(),
}));
jest.mock('../../utils/errorLog', () => ({
  logError: jest.fn(),
}));
jest.mock('../../services/aiCredentials', () => ({
  saveUserAiApiKey: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const mockCompleted = jest.mocked(welcomeTutorialCompleted);
const mockComplete = jest.mocked(completeWelcomeTutorial);
const mockSaveAiKey = jest.mocked(saveUserAiApiKey);

beforeEach(() => {
  jest.clearAllMocks();
  mockCompleted.mockResolvedValue(false);
  mockComplete.mockResolvedValue(undefined);
  mockSaveAiKey.mockResolvedValue(undefined);
});

it('shows the welcome tutorial once and completes it on the last step', async () => {
  await render(<WelcomeTutorial />);

  expect(await screen.findByText('Welcome to Combat Coach')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Run your day')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Train and track')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Stay connected')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Cloud sync and safety')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Optional AI coaching')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your OpenAI API key (optional)'), 'sk-onboarding-key');
  await fireEvent.press(screen.getByText('Get started'));

  await waitFor(() => expect(mockComplete).toHaveBeenCalledWith(true));
  expect(mockSaveAiKey).toHaveBeenCalledWith('sk-onboarding-key');
});

it('stays hidden after the welcome tutorial has been completed', async () => {
  mockCompleted.mockResolvedValue(true);

  await render(<WelcomeTutorial />);

  await waitFor(() => expect(screen.queryByText('Welcome to Combat Coach')).toBeNull());
});

it('can be skipped without navigating through every step', async () => {
  await render(<WelcomeTutorial />);

  await fireEvent.press(await screen.findByLabelText('Skip welcome tutorial'));

  await waitFor(() => expect(mockComplete).toHaveBeenCalledTimes(1));
});
