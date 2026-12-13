import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { FeedbackProvider, useFeedback } from '../../contexts/FeedbackContext';

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({
    colors: jest.requireActual('../../constants/colours').palettes.dark,
  }),
}));

jest.mock('../../hooks/use-reduced-motion', () => ({
  useReducedMotion: () => true,
}));

it('shows a global message and runs its undo action', async () => {
  const action = jest.fn();

  function Trigger() {
    const showFeedback = useFeedback();
    return (
      <Text
        accessibilityRole="button"
        onPress={() => showFeedback({
          message: 'Booking deleted.',
          actionLabel: 'Undo',
          onAction: action,
        })}
      >
        Delete
      </Text>
    );
  }

  await render(
    <FeedbackProvider>
      <Trigger />
    </FeedbackProvider>
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  expect(screen.getByText('Booking deleted.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(action).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText('Booking deleted.')).toBeNull());
});
