import { fireEvent, render, screen } from '@testing-library/react-native';
import { EarningsReport } from '../../components/records/EarningsReport';
import { StudentPaymentInfo } from '../../components/records/StudentPaymentInfo';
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
  expect(classPay({ coachPayRate: '25', coachPaymentStatus: 'Partial' }))
    .toEqual({ kind: 'valid', amount: 25, status: 'Partial' });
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
  expect(screen.getAllByText('£40.00').length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByText('£30.00')).toHaveLength(2);
  expect(screen.getByText(/Could not calculate coach pay for: Broken/)).toBeTruthy();
  expect(belongsToCoach('Other coach', 'Taylor')).toBe(false);
  expect(belongsToCoach('TAYLOR', 'Taylor')).toBe(true);
  expect(belongsToCoach(undefined, 'Taylor')).toBe(true);
});

it('groups class pay by class month, separating paid and outstanding amounts', async () => {
  await render(
    <EarningsReport
      students={[{ id: 'student', createdAt: '', fields: { name: 'Student', ptPaymentAmount: '100', ptPaid: 'Paid' } }]}
      bookings={[{ id: 'booking', createdAt: '', fields: { client: 'Student', rate: '50', paymentStatus: 'Unpaid' } }]}
      classes={[
        { id: 'a', createdAt: '', fields: { name: 'Boxing', date: '2026-03-01', coachPayRate: '40.10', coachPaymentStatus: 'Paid' } },
        { id: 'b', createdAt: '', fields: { name: 'Pads', date: '2026-03-31', coachPayMethod: 'Hourly', coachPayRate: '20', startTime: '10:00', endTime: '11:30' } },
        { id: 'c', createdAt: '', fields: { name: 'Sparring', date: '2026-02-28', coachPayRate: '15', coachPaymentStatus: 'Paid' } },
        { id: 'd', createdAt: '', fields: { name: 'Undated', date: '2026-02-30', coachPayRate: '5' } },
        { id: 'e', createdAt: '', fields: { name: 'Invalid pay', date: '2026-03-02', coachPayRate: '-1' } },
      ]}
    />
  );

  expect(screen.getByText('2026-03 · 2 classes')).toBeTruthy();
  expect(screen.getByText('Total: £70.10')).toBeTruthy();
  expect(screen.getByText('Paid: £40.10')).toBeTruthy();
  expect(screen.getByText('Outstanding: £30.00')).toBeTruthy();
  expect(screen.getByText('2026-02 · 1 class')).toBeTruthy();
  expect(screen.getByText('Total: £15.00')).toBeTruthy();
  expect(screen.getByText('Date missing or invalid · 1 class')).toBeTruthy();
  expect(screen.getByText('Outstanding: £5.00')).toBeTruthy();
  expect(screen.getByText(/Edit classes with missing or invalid dates/)).toBeTruthy();
  expect(screen.getByText(/Could not calculate coach pay for: Invalid pay/)).toBeTruthy();
  expect(screen.getAllByText('£155.10').length).toBeGreaterThan(0);
  expect(screen.getByText('£85.00')).toBeTruthy();
});

it('includes past paid sessions and identifies rates that need to be restored', async () => {
  await render(
    <EarningsReport students={[]} bookings={[
      { id: 'paid', createdAt: '', fields: { client: 'Alex', date: '2025-01-01', rate: '30', paymentStatus: 'Paid' } },
      { id: 'missing', createdAt: '', fields: { client: 'Sam', date: '2025-01-02', paymentStatus: 'Paid' } },
      { id: 'free', createdAt: '', fields: { client: 'Lee', date: '2025-01-03', rate: '0', paymentStatus: 'Paid' } },
    ]} />
  );
  expect(screen.getByText('3 paid')).toBeTruthy();
  expect(screen.getAllByText('£30.00').length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText('Sam (Session)')).toBeTruthy();
  expect(screen.getByText('Rate needed')).toBeTruthy();
  expect(screen.getByText(/Totals exclude 1 PT session without a valid rate/)).toBeTruthy();
  expect(screen.getByText('Lee (Session)')).toBeTruthy();
});

it('marks future PT sessions upcoming and excludes cancelled sessions from outstanding', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 1);
  const futureDate = future.toISOString().slice(0, 10);

  await render(
    <EarningsReport students={[]} bookings={[
      { id: 'today', createdAt: '', fields: { client: 'Alex', date: today, rate: '30', paymentStatus: 'Unpaid' } },
      { id: 'future', createdAt: '', fields: { client: 'Sam', date: futureDate, rate: '45', paymentStatus: 'Unpaid' } },
      { id: 'cancelled', createdAt: '', fields: { client: 'Lee', date: '2025-01-01', rate: '50', paymentStatus: 'Unpaid', status: 'Cancelled' } },
    ]} />
  );

  expect(screen.getAllByText('Upcoming').length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByText('Cancelled')).toBeNull();
  expect(screen.getByText('0 unpaid')).toBeTruthy();
  expect(screen.getAllByText('£0.00').length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Mark paid' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Status: Active' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelled' }));
  expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(1);
});

it('marks future and cancelled class payments consistently', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 1);
  const futureDate = future.toISOString().slice(0, 10);

  await render(
    <EarningsReport
      students={[]}
      classes={[
        { id: 'today-class', createdAt: '', fields: { name: 'Today class', date: today, coachPayRate: '40' } },
        { id: 'future-class', createdAt: '', fields: { name: 'Future class', date: futureDate, coachPayRate: '50' } },
        { id: 'cancelled-class', createdAt: '', fields: { name: 'Cancelled class', date: '2025-01-01', coachPayRate: '60', status: 'Cancelled' } },
      ]}
    />
  );

  expect(screen.getAllByText('Upcoming').length).toBeGreaterThanOrEqual(2);
  expect(screen.queryByText('Cancelled')).toBeNull();
  expect(screen.getByText('0 unpaid')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Mark paid' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Status: Active' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelled' }));
  expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(1);
});

it('filters affected records from the not recorded payment method flag', async () => {
  const onOpenSession = jest.fn();
  await render(
    <EarningsReport
      students={[]}
      bookings={[
        { id: 'missing-method', createdAt: '', fields: { client: 'Alex', date: '2025-01-01', rate: '30', paymentStatus: 'Paid' } },
        { id: 'known-method', createdAt: '', fields: { client: 'Sam', date: '2025-01-02', rate: '40', paymentStatus: 'Paid', paymentMethod: 'Bank transfer' } },
      ]}
      onOpenSession={onOpenSession}
    />
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Show payments with method Not recorded' }));
  expect(screen.getByRole('button', { name: 'Open Alex (Session)' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open Sam (Session)' })).toBeNull();
  expect(screen.getAllByText('Alex (Session)').length).toBeGreaterThan(0);
  expect(screen.queryByText('Sam (Session)')).toBeNull();
  await fireEvent.press(screen.getByRole('link', { name: 'Alex (Session)' }));
  expect(onOpenSession).toHaveBeenCalledWith('missing-method');
  await fireEvent.press(screen.getByText('Clear Not recorded filter'));
  expect(screen.getByText('Sam (Session)')).toBeTruthy();
});

it('makes a payment breakdown scrollable only after five entries', async () => {
  const bookings = Array.from({ length: 6 }, (_, index) => ({
    id: `booking-${index}`,
    createdAt: '',
    fields: {
      client: `Client ${index + 1}`,
      date: `2025-01-0${index + 1}`,
      rate: '10',
      paymentStatus: 'Paid',
    },
  }));

  await render(<EarningsReport students={[]} bookings={bookings} />);

  expect(screen.getByLabelText('Payment breakdown')).toHaveProp('scrollEnabled', true);
});

it('filters earnings and the payment breakdown by session type', async () => {
  await render(
    <EarningsReport
      students={[]}
      bookings={[
        { id: 'pt', createdAt: '', fields: { client: 'Alex', date: '2025-01-01', rate: '30', paymentStatus: 'Paid' } },
      ]}
      classes={[
        { id: 'class', createdAt: '', fields: { name: 'Boxing', date: '2025-01-02', coachPayRate: '40', coachPaymentStatus: 'Paid' } },
      ]}
    />
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Type: All income' }));
  await fireEvent.press(screen.getByRole('button', { name: 'PT bookings' }));
  expect(screen.getByText('Alex (Session)')).toBeTruthy();
  expect(screen.queryByText('Boxing')).toBeNull();
  expect(screen.getAllByText('£30.00').length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByRole('button', { name: 'Type: PT bookings' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Classes' }));
  expect(screen.queryByText('Alex (Session)')).toBeNull();
  expect(screen.getByText('Boxing')).toBeTruthy();
  expect(screen.getAllByText('£40.00').length).toBeGreaterThan(0);
});

it('filters earnings by UK tax year using compact date options', async () => {
  await render(
    <EarningsReport
      students={[]}
      bookings={[
        { id: 'old-tax-year', createdAt: '', fields: { client: 'Alex', date: '2025-04-05', rate: '30', paymentStatus: 'Paid' } },
        { id: 'new-tax-year', createdAt: '', fields: { client: 'Sam', date: '2025-04-06', rate: '40', paymentStatus: 'Paid' } },
      ]}
    />
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Period: All time' }));
  await fireEvent.press(screen.getByRole('button', { name: '2025/26 · previous tax year' }));
  expect(screen.getByText('Sam (Session)')).toBeTruthy();
  expect(screen.queryByText('Alex (Session)')).toBeNull();
  expect(screen.getAllByText('£40.00').length).toBeGreaterThan(0);
});

it('filters earnings by client and package type from the compact filter bar', async () => {
  await render(
    <EarningsReport
      students={[]}
      bookings={[
        { id: 'alex-session', createdAt: '', fields: { client: 'Alex', date: '2025-01-01', rate: '30', paymentStatus: 'Paid' } },
        { id: 'sam-session', createdAt: '', fields: { client: 'Sam', date: '2025-01-02', rate: '40', paymentStatus: 'Paid' } },
      ]}
      purchases={[
        { id: 'alex-package', createdAt: '', fields: { student: 'Alex', amount: '100', paid: 'Paid', date: '2025-01-03' } },
      ]}
    />
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Client: All clients' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Alex' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Type: All income' }));
  await fireEvent.press(screen.getByRole('button', { name: 'PT packages' }));

  expect(screen.getByText('Alex (PT package)')).toBeTruthy();
  expect(screen.queryByText('Alex (Session)')).toBeNull();
  expect(screen.queryByText('Sam (Session)')).toBeNull();
  expect(screen.getByRole('button', { name: 'Clear PT packages filter' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
  expect(screen.getByRole('button', { name: 'Type: All income' })).toBeTruthy();
});

it('includes historic PT package purchases in earnings', async () => {
  await render(
    <EarningsReport
      students={[{ id: 'student-1', createdAt: '', fields: { name: 'Alex' } }]}
      purchases={[
        {
          id: 'package-1',
          createdAt: '',
          fields: { student: 'Alex', amount: '100', paid: 'Paid', date: '2025-01-01' },
        },
        {
          id: 'package-2',
          createdAt: '',
          fields: { studentId: 'student-1', student: 'Alex', amount: '50', paid: 'Unpaid', date: '2025-02-01' },
        },
      ]}
    />
  );

  expect(screen.getAllByText('Alex (PT package)')).toHaveLength(2);
  expect(screen.getAllByText('£100.00').length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByText('£50.00')).toHaveLength(2);
});

it('summarises paid earnings by payment method', async () => {
  await render(
    <EarningsReport
      students={[]}
      bookings={[
        {
          id: 'card-payment',
          createdAt: '',
          fields: {
            client: 'Alex',
            date: '2025-01-01',
            rate: '30',
            paymentStatus: 'Paid',
            paymentMethod: 'Card',
          },
        },
      ]}
    />
  );

  expect(screen.getByText('Paid by method')).toBeTruthy();
  expect(screen.getByText('Card')).toBeTruthy();
});

it('summarises all historic package payments on a student profile', async () => {
  const markPackagePaid = jest.fn().mockResolvedValue(undefined);
  await render(
    <StudentPaymentInfo
      student={{
        id: 'student-1',
        createdAt: '',
        fields: { name: 'Alex', ptCredits: '2', ptPaymentAmount: '40', ptPaid: 'Paid' },
      }}
      purchases={[
        {
          id: 'package-1',
          createdAt: '',
          fields: {
            studentId: 'student-1',
            amount: '80',
            sessions: '4',
            paid: 'Unpaid',
            date: '2025-03-01',
          },
        },
      ]}
      bookings={[
        {
          id: 'paid-session',
          createdAt: '',
          fields: {
            clientId: 'student-1',
            date: '2025-04-01',
            rate: '30',
            paymentStatus: 'Paid',
          },
        },
        {
          id: 'unpaid-session',
          createdAt: '',
          fields: {
            client: 'Alex',
            date: '2025-04-02',
            rate: '30',
            paymentStatus: 'Unpaid',
          },
        },
      ]}
      onMarkPackagePaid={markPackagePaid}
    />
  );

  expect(screen.getByText('£120.00')).toBeTruthy();
  expect(screen.getByText('6 sessions across 2 package purchases')).toBeTruthy();
  expect(screen.getAllByText('£30.00').length).toBeGreaterThan(0);
  expect(screen.getByText('1 paid session')).toBeTruthy();
  expect(screen.getByText('£30.00 outstanding across 1')).toBeTruthy();
  expect(screen.getByText('Unpaid')).toBeTruthy();
  expect(screen.getByText('2025-04-01')).toBeTruthy();
  await fireEvent.press(screen.getByText('Mark package paid'));
  expect(markPackagePaid).toHaveBeenCalledWith('package-1');
});
