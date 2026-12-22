import { fireEvent, render, screen } from '@testing-library/react-native';

import ComboBuilder from '../../app/combos';
import { router } from 'expo-router';
import { getCombos, markComboUsed, saveCustomTechnique } from '../../repositories/comboRepository';
import { coachAssistant } from '../../services/coachAssistant';
import * as Speech from 'expo-speech';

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
jest.mock('../../repositories/comboRepository', () => ({
  deleteCombo: jest.fn(),
  getComboBuilderDraft: jest.fn().mockResolvedValue(undefined),
  getCombos: jest.fn().mockResolvedValue([]),
  getCustomTechniques: jest.fn().mockResolvedValue([]),
  saveComboBuilderDraft: jest.fn().mockResolvedValue(undefined),
  saveCombo: jest.fn(),
  saveCustomTechnique: jest.fn().mockResolvedValue('custom-1'),
  updateCombo: jest.fn(),
  markComboUsed: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../services/coachAssistant', () => ({
  coachAssistant: jest.fn(),
}));
jest.mock('expo-speech', () => ({
  speak: jest.fn((_text, options) => options?.onDone?.()),
  stop: jest.fn().mockResolvedValue(undefined),
}));

it('supports quick sequence building while keeping the current steps visible', async () => {
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByLabelText('Add Jab to combination'));
  expect(screen.getByText('1 step · Jab')).toBeTruthy();
  expect(screen.getAllByLabelText('Undo last step').length).toBeGreaterThan(0);
});

it('opens a saved combination in the build tab', async () => {
  jest.mocked(getCombos).mockResolvedValue([
    {
      id: 'combo-1',
      name: 'Simple two',
      techniques: ['Jab', 'Cross'],
      notes: '',
      difficulty: 'Beginner',
      style: 'Boxing',
      favourite: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ]);
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('tab', { name: 'Saved (1)' }));
  await fireEvent.press(screen.getByLabelText('Reuse Simple two'));

  expect(screen.getByRole('tab', { name: 'Build' })).toHaveProp('accessibilityState', { selected: true });
  expect(screen.getByLabelText('Name')).toHaveProp('value', 'Simple two');
  expect(screen.getByText('2 steps · Jab → Cross')).toBeTruthy();
});

it('expands and collapses long saved combo notes', async () => {
  jest.mocked(getCombos).mockResolvedValue([{
    id: 'combo-notes',
    name: 'Detailed flow',
    techniques: ['Jab', 'Cross'],
    notes: 'Keep your stance balanced while moving forward. '.repeat(4),
    difficulty: 'Beginner',
    style: 'Boxing',
    favourite: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  }]);
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('tab', { name: 'Saved (1)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Read more notes for Detailed flow' }));
  expect(screen.getByRole('button', { name: 'Show less notes for Detailed flow' })).toHaveProp(
    'accessibilityState',
    { expanded: true }
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Show less notes for Detailed flow' }));
  expect(screen.getByRole('button', { name: 'Read more notes for Detailed flow' })).toHaveProp(
    'accessibilityState',
    { expanded: false }
  );
});

it('speaks saved combinations with the saved tempo', async () => {
  jest.mocked(getCombos).mockResolvedValue([{
    id: 'combo-speak',
    name: 'Fast two',
    techniques: ['Jab', 'Cross'],
    notes: '',
    difficulty: 'Beginner',
    style: 'Boxing',
    favourite: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    tempo: 'Fast',
  }]);
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('tab', { name: 'Saved (1)' }));
  await fireEvent.press(screen.getByLabelText('Speak Fast two'));

  expect(Speech.speak).toHaveBeenNthCalledWith(1, 'Step 1. Jab', expect.objectContaining({ rate: 1.25 }));
  expect(Speech.speak).toHaveBeenNthCalledWith(2, 'Step 2. Cross', expect.objectContaining({ rate: 1.25 }));
  expect(markComboUsed).toHaveBeenCalledWith('combo-speak');
});

it('generates a usable random combination from active filters', async () => {
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Generate realistic combo' }));

  expect(screen.getByText(/[4-6] steps ·/)).toBeTruthy();
});

it('adds an AI-generated combo using only the active technique library', async () => {
  jest.mocked(coachAssistant).mockResolvedValue({
    name: 'AI boxing flow',
    techniques: ['Jab', 'Cross', 'Jab', 'Slip', 'Cross'],
    notes: 'Coach-reviewed boxing sequence.',
  });
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('button', { name: 'AI testing preview · Generate combo' }));

  expect(coachAssistant).toHaveBeenCalledWith(expect.objectContaining({
    type: 'combo',
    length: 5,
    availableTechniques: expect.arrayContaining(['Jab', 'Cross']),
  }));
  expect(screen.getByText('AI boxing flow')).toBeTruthy();
  expect(screen.getByText('5 steps · Jab → Cross → Jab → Slip → Cross')).toBeTruthy();
});

it('updates the selected discipline and its technique list', async () => {
  await render(<ComboBuilder />);

  const boxing = await screen.findByRole('button', { name: 'Boxing' });
  await fireEvent.press(boxing);

  expect(boxing).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
  expect(screen.queryByLabelText('Add Lead Low Kick to combination')).toBeNull();
  expect(screen.getByLabelText('Add Jab to combination')).toBeTruthy();
});

it('adds a custom technique and includes it in the sequence', async () => {
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Add technique' }));
  await fireEvent.changeText(screen.getByLabelText('Technique name'), 'Spinning backfist');
  await fireEvent.press(screen.getByRole('button', { name: 'Save technique' }));

  expect(saveCustomTechnique).toHaveBeenCalledWith(
    'Spinning backfist',
    'Punches',
    ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA']
  );
  expect(screen.getByText('1 step · Spinning backfist')).toBeTruthy();
});

it('filters saved combinations by favorites, discipline, and search', async () => {
  jest.mocked(getCombos).mockResolvedValue([
    {
      id: 'favorite', name: 'Sharp boxing', techniques: ['Jab', 'Cross'], notes: '',
      difficulty: 'Beginner', style: 'Boxing', favourite: 1, createdAt: '2026-01-02',
    },
    {
      id: 'thai', name: 'Thai finish', techniques: ['Jab', 'Rear Body Kick'], notes: '',
      difficulty: 'Advanced', style: 'Muay Thai', favourite: 0, createdAt: '2026-01-01',
    },
  ]);
  await render(<ComboBuilder />);

  await fireEvent.press(await screen.findByRole('tab', { name: 'Saved (2)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Favorites' }));
  expect(screen.getByText('Sharp boxing')).toBeTruthy();
  expect(screen.queryByText('Thai finish')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'All' }));
  await fireEvent.changeText(screen.getByLabelText('Search saved combinations'), 'Thai');
  expect(screen.getByText('Thai finish')).toBeTruthy();
  expect(screen.queryByText('Sharp boxing')).toBeNull();
});

it('connects a saved combo to class and timer workflows', async () => {
  jest.mocked(getCombos).mockResolvedValue([{
    id: 'combo-1',
    name: 'Sharp boxing',
    techniques: ['Jab', 'Cross'],
    notes: '',
    difficulty: 'Beginner',
    style: 'Boxing',
    favourite: 0,
    tags: ['pads'],
    tempo: 'Flow',
    createdAt: '2026-01-01',
  }]);
  await render(<ComboBuilder />);
  await fireEvent.press(await screen.findByRole('tab', { name: 'Saved (1)' }));

  await fireEvent.press(screen.getByLabelText('Start timer for Sharp boxing'));
  expect(markComboUsed).toHaveBeenCalledWith('combo-1');
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/timer',
    params: {
      comboId: 'combo-1',
      rounds: '3',
      work: '180',
      rest: '60',
    },
  });
});
