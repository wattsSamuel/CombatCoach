import { list, save } from '../../repositories/records';
import {
  completeWelcomeTutorial,
  dismissDashboardSetupGuide,
  welcomeTutorialCompleted,
} from '../../utils/onboarding';

jest.mock('../../repositories/records', () => ({
  list: jest.fn(),
  save: jest.fn(),
}));

const mockList = jest.mocked(list);
const mockSave = jest.mocked(save);

beforeEach(() => {
  jest.clearAllMocks();
});

it('preserves existing settings when completing the welcome tutorial', async () => {
  mockList.mockResolvedValue([{
    id: 'timer-defaults',
    createdAt: '',
    fields: { coachName: 'Taylor', colorScheme: 'dark' },
  }]);

  await completeWelcomeTutorial(true);

  expect(mockSave).toHaveBeenCalledWith(
    'settings',
    {
      coachName: 'Taylor',
      colorScheme: 'dark',
      welcomeTutorialComplete: 'true',
      aiAssistEnabled: 'true',
    },
    'timer-defaults'
  );
});

it('reads completion from saved settings', async () => {
  mockList.mockResolvedValue([{
    id: 'timer-defaults',
    createdAt: '',
    fields: { welcomeTutorialComplete: 'true' },
  }]);

  await expect(welcomeTutorialCompleted()).resolves.toBe(true);
});

it('preserves settings when dismissing the dashboard setup guide', async () => {
  mockList.mockResolvedValue([{
    id: 'profile',
    createdAt: '',
    fields: { coachName: 'Taylor' },
  }]);

  await dismissDashboardSetupGuide();

  expect(mockSave).toHaveBeenCalledWith(
    'settings',
    { coachName: 'Taylor', dashboardSetupGuideDismissed: 'true' },
    'profile'
  );
});
