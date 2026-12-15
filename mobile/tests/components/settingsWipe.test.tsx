import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import DataSafetyCards from '../../components/settings/DataSafetyCards';

const mockClear = jest.fn().mockResolvedValue(undefined);
const mockCancel = jest.fn().mockResolvedValue(undefined);
const mockDeleteBackups = jest.fn().mockResolvedValue(undefined);
const mockDeleteMedia = jest.fn().mockResolvedValue(undefined);

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) };
});
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn() }));
jest.mock('expo-notifications', () => ({
  cancelAllScheduledNotificationsAsync: () => mockCancel(),
}));
jest.mock('../../repositories/backupRepository', () => ({ clearAllData: () => mockClear() }));
jest.mock('../../utils/autoBackup', () => ({
  deleteAutoBackups: () => mockDeleteBackups(),
  readLatestAutoBackup: jest.fn(),
}));
jest.mock('../../utils/attachmentFiles', () => ({ deleteAllAttachments: () => mockDeleteMedia() }));
jest.mock('../../utils/backupRestore', () => ({ previewBackupRestore: jest.fn(), restoreBackup: jest.fn() }));
jest.mock('../../utils/errorLog', () => ({
  readErrorLog: jest.fn().mockResolvedValue([]),
  clearErrorLog: jest.fn(),
  formatErrorLog: jest.fn(),
}));
jest.mock('../../utils/exportBackup', () => ({ shareBackup: jest.fn() }));

describe('Delete all data', () => {
  beforeEach(() => jest.clearAllMocks());

  it('asks for confirmation and then wipes data, reminders and backups', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onWiped = jest.fn();
    await render(<DataSafetyCards onBackedUp={jest.fn()} onMessage={jest.fn()} onWiped={onWiped} />);

    await fireEvent.press(screen.getByText('Delete all data'));
    expect(mockClear).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2] ?? [];
    await buttons.find((button) => button.text === 'Delete everything')?.onPress?.();

    await waitFor(() => expect(onWiped).toHaveBeenCalled());
    expect(mockClear).toHaveBeenCalled();
    expect(mockCancel).toHaveBeenCalled();
    expect(mockDeleteBackups).toHaveBeenCalled();
    expect(mockDeleteMedia).toHaveBeenCalled();
  });

  it('pauses syncing before wiping and finishes the wipe afterwards', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const prepare = jest.fn().mockResolvedValue(undefined);
    const finish = jest.fn().mockResolvedValue(undefined);
    await render(
      <DataSafetyCards onBackedUp={jest.fn()} onMessage={jest.fn()} onWiped={jest.fn()}
        prepareForWipe={prepare} finishWipe={finish} />
    );
    await fireEvent.press(screen.getByText('Delete all data'));
    await (alert.mock.calls[0][2] ?? []).find(button => button.text === 'Delete everything')?.onPress?.();
    await waitFor(() => expect(finish).toHaveBeenCalled());
    expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(mockClear.mock.invocationCallOrder[0]);
    expect(mockClear.mock.invocationCallOrder[0]).toBeLessThan(finish.mock.invocationCallOrder[0]);
    alert.mockRestore();
  });
});
