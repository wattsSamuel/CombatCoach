import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SearchScreen from '../../app/search';
import ToolGrid from '../../components/ToolGrid';
import ViewSwitcher from '../../components/ViewSwitcher';
import { secondaryTools } from '../../constants/tools';
import { CoachViewProvider } from '../../contexts/CoachViewContext';
import { list } from '../../repositories/records';

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn() },
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
jest.mock('../../repositories/records', () => ({
  list: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../repositories/comboRepository', () => ({
  getCombos: jest.fn().mockResolvedValue([]),
}));

it('shows the active view and hides coach-only tools when switched', async () => {
  await render(
    <CoachViewProvider>
      <ViewSwitcher />
      <ToolGrid tools={secondaryTools} />
    </CoachViewProvider>
  );

  expect(screen.getByLabelText('Coach View active. Switch to All Data View')).toBeTruthy();
  expect(screen.getByLabelText('Open Coaches')).toBeTruthy();
  expect(screen.getByLabelText('Open Gradings')).toBeTruthy();

  await fireEvent.press(screen.getByText('Switch view'));
  expect(screen.getByLabelText('All Data View active. Switch to Coach View')).toBeTruthy();
  expect(screen.queryByLabelText('Open Coaches')).toBeNull();
  expect(screen.queryByLabelText('Open Gradings')).toBeNull();
  expect(screen.getByLabelText('Open PT Packages')).toBeTruthy();

  await fireEvent.press(screen.getByText('Switch view'));
  expect(screen.getByLabelText('Open Gradings')).toBeTruthy();
});

it('hides grading search results outside Coach View', async () => {
  jest.mocked(list).mockImplementation(async (kind) =>
    kind === 'gradings'
      ? [{ id: 'g1', createdAt: '', fields: { student: 'Alex', grade: 'Gold' } }]
      : []
  );
  await render(
    <CoachViewProvider>
      <ViewSwitcher />
      <SearchScreen />
    </CoachViewProvider>
  );

  await waitFor(() => expect(list).toHaveBeenCalledWith('gradings'));
  await fireEvent.changeText(screen.getByLabelText('Search students, combinations, drills and sessions'), 'gold');
  expect(await screen.findByText('Grading · Gold')).toBeTruthy();
  await fireEvent.press(screen.getByText('Switch view'));
  expect(screen.queryByText('Grading · Gold')).toBeNull();
  expect(screen.getByText('No results for “gold”.')).toBeTruthy();
});
