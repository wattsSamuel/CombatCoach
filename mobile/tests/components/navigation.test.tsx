import { notificationRoute } from '../../utils/navigation';

it('resolves timer, booking, and class notification targets', () => {
  expect(notificationRoute({ timerId: 'active-round-timer' })).toBe('/timer');
  expect(notificationRoute({ bookingId: 'booking-1' })).toEqual({
    pathname: '/bookings',
    params: { id: 'booking-1' },
  });
  expect(notificationRoute({ classId: 'class-1' })).toEqual({
    pathname: '/classes',
    params: { id: 'class-1' },
  });
});

it('falls back safely for malformed notification data', () => {
  expect(notificationRoute({})).toBe('/');
  expect(notificationRoute({ bookingId: '' })).toBe('/');
  expect(notificationRoute({ classId: 12 })).toBe('/');
});
