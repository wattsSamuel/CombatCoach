import { list, save } from '../repositories/records';

const SETTINGS_ID = 'timer-defaults';

function appSettings(rows: Awaited<ReturnType<typeof list>>) {
  return rows.find(row => row.id === SETTINGS_ID) ?? rows[0];
}

export async function welcomeTutorialCompleted(): Promise<boolean> {
  const settings = appSettings(await list('settings'));
  return settings?.fields.welcomeTutorialComplete === 'true';
}

export async function completeWelcomeTutorial(enableAiAssistant = false): Promise<void> {
  await updateOnboardingSetting('welcomeTutorialComplete', enableAiAssistant);
}

export async function dismissDashboardSetupGuide(): Promise<void> {
  await updateOnboardingSetting('dashboardSetupGuideDismissed');
}

async function updateOnboardingSetting(
  key: 'welcomeTutorialComplete' | 'dashboardSetupGuideDismissed',
  enableAiAssistant = false
): Promise<void> {
  const settings = appSettings(await list('settings'));
  await save(
    'settings',
    {
      ...(settings?.fields ?? {}),
      [key]: 'true',
      ...(enableAiAssistant ? { aiAssistEnabled: 'true' } : {}),
    },
    settings?.id ?? SETTINGS_ID
  );
}
