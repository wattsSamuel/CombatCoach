import { render, screen } from '@testing-library/react-native';
import { EarningsReport } from '../../components/records/EarningsReport';
import { classPay } from '../../utils/classPay';
import { belongsToCoach } from '../../utils/coaching';

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));

it('calculates fixed and hourly pay, rounds to pennies, and rejects invalid input', () => {
  expect(classPay({})).toEqual({ kind: 'unset' });
  expect(classPay({ coachPayRate: '25.50' })).toEqual({ kind: 'valid', amount: 25.5, status: 'Unpaid' });
  expect(classPay({ coachPayMethod: 'Hourly', coachPayRate: '25', startTime: '09:00', endTime: '10:30', coachPaymentStatus: 'Paid' }))
    .toEqual({ kind: 'valid', amount: 37.5, status: 'Paid' });
  expect(classPay({ coachPayMethod: 'Hourly', coachPayRate: '0.01', startTime: '09:00', endTime: '09:30' }))
    .toEqual({ kind: 'valid', amount: 0.01, status: 'Unpaid' });
  expect(classPay({ coachPayRate: '-5' }).kind).toBe('invalid');
  expect(classPay({ coachPayRate: '1.234' }).kind).toBe('invalid');
  expect(classPay({ coachPayMethod: 'Hourly', coachPayRate: '10', startTime: '10:00', endTime: '09:00' }).kind).toBe('invalid');
  expect(classPay({ coachPayRate: '10', coachPaymentStatus: 'Unknown' }).kind).toBe('invalid');
});

it('includes paid and unpaid classes in earnings and reports invalid class pay', async () => {
  await render(
    <EarningsReport students={[]} classes={[
      { id: 'a', createdAt: '', fields: { name: 'Boxing', coachPayRate: '40', coachPaymentStatus: 'Paid' } },
      { id: 'b', createdAt: '', fields: { name: 'Pads', coachPayMethod: 'Hourly', coachPayRate: '20', startTime: '10:00', endTime: '11:30' } },
      { id: 'c', createdAt: '', fields: { name: 'Broken', coachPayRate: '-1' } },
    ]} />
  );
  expect(screen.getAllByText('£40.00')).toHaveLength(2);
  expect(screen.getAllByText('£30.00')).toHaveLength(2);
  expect(screen.getByText(/Could not calculate coach pay for: Broken/)).toBeTruthy();
  expect(belongsToCoach('Other coach', 'Taylor')).toBe(false);
  expect(belongsToCoach('TAYLOR', 'Taylor')).toBe(true);
  expect(belongsToCoach(undefined, 'Taylor')).toBe(true);
});
