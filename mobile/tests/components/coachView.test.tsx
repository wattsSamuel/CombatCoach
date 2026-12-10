import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import SearchScreen from '../../app/search';
import ToolGrid from '../../components/ToolGrid';
import { secondaryTools } from '../../constants/tools';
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

it('hides coach management and gradings from the tool grid', async () => {
  await render(<ToolGrid tools={secondaryTools} />);
  expect(screen.queryByLabelText('Open Coaches')).toBeNull();
  expect(screen.queryByLabelText('Open Gradings')).toBeNull();
  expect(screen.getByLabelText('Open PT Packages')).toBeTruthy();
});

it('includes grading search results', async () => {
  jest.mocked(list).mockImplementation(async (kind) =>
    kind === 'gradings'
      ? [{ id: 'g1', createdAt: '', fields: { student: 'Alex', grade: 'Gold' } }]
      : []
  );
  await render(<SearchScreen />);

  await waitFor(() => expect(list).toHaveBeenCalledWith('gradings'));
  await fireEvent.changeText(screen.getByLabelText('Search students, combinations, drills and sessions'), 'gold');
  expect(await screen.findByText('Grading · Gold')).toBeTruthy();
});
