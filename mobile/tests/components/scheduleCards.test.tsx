import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { ClassScheduleCard, PtSessionCard } from '../../components/bookings/ScheduleCards';
import MonthCalendar from '../../components/bookings/MonthCalendar';

jest.mock('../../contexts/ThemeContext', () => ({
  useAppTheme: () => ({ colors: jest.requireActual('../../constants/colours').palettes.dark }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const booking = (fields: Record<string, string>) => ({
  id: 'b1',
  createdAt: '2025-01-01T00:00:00.000Z',
  fields: { client: 'Sam', date: '2025-01-10', time: '09:00', duration: '60', ...fields },
});

const handlers = () => ({
  onEdit: jest.fn(),
  onDelete: jest.fn(),
  onAttendance: jest.fn(),
  onUndo: jest.fn(),
  onMarkPaid: jest.fn(),
  onCancel: jest.fn(),
  onRestore: jest.fn(),
  onShareReceipt: jest.fn(),
  onMoveNextDay: jest.fn(),
  onAddToCalendar: jest.fn(),
});

describe('PtSessionCard', () => {
  it('shows a saved PT session plan on the booking card', async () => {
    await render(
      <PtSessionCard
        booking={booking({
          sessionGoal: 'Improve defence',
          warmup: 'Mobility',
          drills: 'Slip and counter',
          sparring: 'Three light rounds',
        })}
        today="2025-01-10"
        busy={false}
        {...handlers()}
      />
    );

    expect(screen.getByText('Focus: Improve defence')).toBeTruthy();
    expect(screen.getByText('Warm-up: Mobility')).toBeTruthy();
    expect(screen.getByText('Drills: Slip and counter')).toBeTruthy();
    expect(screen.getByText('Finish: Three light rounds')).toBeTruthy();
  });

  it('records attendance for a session that has already happened', async () => {
    const props = handlers();
    await render(<PtSessionCard booking={booking({})} today="2025-01-10" busy={false} {...props} />);

    await fireEvent.press(screen.getByText('Attended'));
    await fireEvent.press(screen.getByText('No-show'));

    expect(props.onAttendance).toHaveBeenNthCalledWith(1, 'Attended');
    expect(props.onAttendance).toHaveBeenNthCalledWith(2, 'No-show');
  });

  it('hides attendance buttons for future sessions', async () => {
    await render(<PtSessionCard booking={booking({})} today="2025-01-09" busy={false} {...handlers()} />);

    expect(screen.queryByText('Attended')).toBeNull();
    expect(screen.queryByText('No-show')).toBeNull();
  });

  it('offers a conflict-checked one-day move action', async () => {
    const props = handlers();
    await render(
      <PtSessionCard
        booking={booking({})}
        today="2025-01-09"
        busy={false}
        {...props}
      />
    );
    await fireEvent.press(screen.getByText('Move 1 day'));
    expect(props.onMoveNextDay).toHaveBeenCalledTimes(1);
  });

  it('adds an active session to the device calendar', async () => {
    const props = handlers();
    await render(<PtSessionCard booking={booking({})} today="2025-01-09" busy={false} {...props} />);

    await fireEvent.press(screen.getByText('Add to calendar'));
    expect(props.onAddToCalendar).toHaveBeenCalledTimes(1);
  });

  it('offers a receipt only for paid sessions and flags overdue payment', async () => {
    const props = handlers();
    await render(
      <PtSessionCard
        booking={booking({ rate: '35', paymentStatus: 'Paid' })}
        today="2025-01-10"
        busy={false}
        {...props}
      />
    );
    await fireEvent.press(screen.getByText('Share receipt'));
    expect(props.onShareReceipt).toHaveBeenCalledTimes(1);

    const overdueProps = handlers();
    await render(
      <PtSessionCard
        booking={booking({ rate: '35', paymentStatus: 'Unpaid' })}
        today="2025-01-11"
        busy={false}
        {...overdueProps}
      />
    );
    expect(screen.getByText('Payment follow-up needed')).toBeTruthy();
  });

  it('shows the recorded outcome and allows undo', async () => {
    const props = handlers();
    await render(
      <PtSessionCard
        booking={booking({ status: 'Completed', attendance: 'No-show' })}
        today="2025-01-10"
        busy={false}
        {...props}
      />
    );

    expect(screen.getByText(/Attendance: No-show/)).toBeTruthy();
    expect(screen.queryByText('Attended')).toBeNull();
    await fireEvent.press(screen.getByText('Undo attendance'));
    expect(props.onUndo).toHaveBeenCalledTimes(1);
  });

  it('supports cancelling and restoring a PT session', async () => {
    const cancelProps = handlers();
    const rendered = await render(
      <PtSessionCard booking={booking({})} today="2025-01-10" busy={false} {...cancelProps} />
    );
    await fireEvent.press(screen.getByText('Cancel session'));
    expect(cancelProps.onCancel).toHaveBeenCalledTimes(1);
    await rendered.unmount();

    const restoreProps = handlers();
    await render(
      <PtSessionCard
        booking={booking({ status: 'Cancelled' })}
        today="2025-01-10"
        busy={false}
        {...restoreProps}
      />
    );
    expect(screen.getByText('Status: Cancelled')).toBeTruthy();
    await fireEvent.press(screen.getByText('Restore session'));
    expect(restoreProps.onRestore).toHaveBeenCalledTimes(1);
  });
});

describe('ClassScheduleCard', () => {
  it('defaults the status to Planned', async () => {
    await render(
      <ClassScheduleCard
        classEntry={{ id: 'c1', createdAt: '', fields: { name: 'Pads', startTime: '18:00', endTime: '19:00' } }}
      />
    );

    expect(screen.getByText(/CLASS · Pads/)).toBeTruthy();
    expect(screen.getByText('Status: Planned')).toBeTruthy();
  });

  it('shows the profile coach name for historical classes', async () => {
    await render(
      <ClassScheduleCard
        coachName="Taylor"
        classEntry={{ id: 'c1', createdAt: '', fields: { name: 'Pads', coach: 'Former coach' } }}
      />
    );
    expect(screen.getByText('Coach: Taylor')).toBeTruthy();
    expect(screen.queryByText('Coach: Former coach')).toBeNull();
  });

  it('opens the selected class in the editor', async () => {
    await render(
      <ClassScheduleCard
        classEntry={{ id: 'class-1', createdAt: '', fields: { name: 'Pads' } }}
      />
    );
    await fireEvent.press(screen.getByText('Edit class'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/classes', params: { id: 'class-1' } });
  });

  it('adds a planned class to the device calendar', async () => {
    const onAddToCalendar = jest.fn();
    await render(
      <ClassScheduleCard
        classEntry={{ id: 'class-1', createdAt: '', fields: { name: 'Pads', date: '2025-01-10' } }}
        onAddToCalendar={onAddToCalendar}
      />
    );

    await fireEvent.press(screen.getByText('Add to calendar'));
    expect(onAddToCalendar).toHaveBeenCalledTimes(1);
  });
});

describe('MonthCalendar', () => {
  const props = () => ({
    month: new Date(2025, 0, 1),
    selectedDate: '2025-01-10',
    bookingsPerDay: { '2025-01-10': 2 },
    classesPerDay: { '2025-01-11': 1 },
    onMoveMonth: jest.fn(),
    onToday: jest.fn(),
    onChooseDate: jest.fn(),
  });

  it('describes days with sessions and reports the chosen date', async () => {
    const calendar = props();
    await render(<MonthCalendar {...calendar} />);

    await fireEvent.press(screen.getByLabelText('2025-01-10, 2 PT sessions'));
    expect(calendar.onChooseDate).toHaveBeenCalledWith(new Date(2025, 0, 10));
    expect(screen.getByLabelText('2025-01-11, 1 class')).toBeTruthy();
  });

  it('shows one PT colour dot for every booking on the day', async () => {
    const calendar = props();
    await render(
      <MonthCalendar
        {...calendar}
        bookingColorsPerDay={{
          '2025-01-10': ['#3B82F6', '#3B82F6', '#22C55E', '#EAB308'],
        }}
        bookingsPerDay={{ '2025-01-10': 4 }}
      />
    );

    expect(screen.getAllByTestId(/^pt-booking-dot-2025-01-10-/)).toHaveLength(4);
  });

  it('marks dates with PT availability', async () => {
    const calendar = props();
    await render(<MonthCalendar {...calendar} availabilityPerDay={{ '2025-01-12': 1 }} />);

    expect(screen.getByTestId('pt-availability-dot-2025-01-12')).toBeTruthy();
    expect(screen.getByLabelText('2025-01-12, 1 PT availability block')).toBeTruthy();
  });

  it('moves between months', async () => {
    const calendar = props();
    await render(<MonthCalendar {...calendar} />);

    await fireEvent.press(screen.getByLabelText('Next month'));
    await fireEvent.press(screen.getByLabelText('Previous month'));
    await fireEvent.press(screen.getByLabelText('Go to today'));

    expect(calendar.onMoveMonth).toHaveBeenNthCalledWith(1, 1);
    expect(calendar.onMoveMonth).toHaveBeenNthCalledWith(2, -1);
    expect(calendar.onToday).toHaveBeenCalledTimes(1);
  });
});
