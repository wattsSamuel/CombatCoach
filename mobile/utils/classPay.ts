import { isValidTime } from './dates';

type ClassPayFields = Record<string, string | undefined>;
type ClassPayResult =
  | { kind: 'unset' }
  | { kind: 'invalid'; error: string }
  | { kind: 'valid'; amount: number; status: 'Paid' | 'Partial' | 'Unpaid' };

export function classPay(fields: ClassPayFields): ClassPayResult {
  const rate = fields.coachPayRate?.trim() ?? '';
  if (!rate) return { kind: 'unset' };
  if (!/^\d+(?:\.\d{1,2})?$/.test(rate)) {
    return { kind: 'invalid', error: 'Enter a non-negative coach pay amount with at most two decimal places.' };
  }
  const [whole, fraction = ''] = rate.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) {
    return { kind: 'invalid', error: 'Coach pay amount is too large.' };
  }
  const method = fields.coachPayMethod || 'Fixed';
  if (method !== 'Fixed' && method !== 'Hourly') {
    return { kind: 'invalid', error: 'Select a valid coach pay method.' };
  }
  const status = fields.coachPaymentStatus || 'Unpaid';
  if (status !== 'Paid' && status !== 'Partial' && status !== 'Unpaid') {
    return { kind: 'invalid', error: 'Select a valid coach payment status.' };
  }
  let amountCents = cents;
  if (method === 'Hourly') {
    const start = fields.startTime ?? fields.time ?? '';
    const end = fields.endTime ?? '';
    if (!isValidTime(start) || !isValidTime(end)) {
      return { kind: 'invalid', error: 'Enter valid class start and end times to calculate hourly coach pay.' };
    }
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    const duration = minutes(end) - minutes(start);
    if (duration <= 0) {
      return { kind: 'invalid', error: 'End time must be later than start time.' };
    }
    if (!Number.isSafeInteger(cents * duration)) {
      return { kind: 'invalid', error: 'Coach pay amount is too large.' };
    }
    amountCents = Math.round(cents * duration / 60);
  }
  return { kind: 'valid', amount: amountCents / 100, status };
}
