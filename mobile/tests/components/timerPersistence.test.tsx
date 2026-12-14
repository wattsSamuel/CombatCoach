import { parsePersistedTimerSession } from '../../utils/timerPersistence';

const validSession = {
  version: 1,
  rounds: '1',
  work: '3',
  rest: '0',
  schedule: [{ round: 1, rest: false, seconds: 180 }],
  elapsed: 0,
  startedAt: 1234,
  running: false,
  sound: true,
  soundSettings: {
    roundStartSound: 'bell',
    restStartSound: 'rest',
    workWarningSound: 'countdown',
    restCountdownSound: 'countdown',
    completeSound: 'bell',
    volume: 1,
  },
  vibrate: true,
};

it('restores a valid timer session', () => {
  expect(parsePersistedTimerSession(validSession)).toEqual(validSession);
});

it('rejects malformed timer phases before they reach the timer UI', () => {
  expect(parsePersistedTimerSession({
    ...validSession,
    schedule: [{ round: 1, rest: false, seconds: Number.NaN }],
  })).toBeUndefined();
});

it('rejects missing sound settings instead of crashing during a timer cue', () => {
  expect(parsePersistedTimerSession({
    ...validSession,
    soundSettings: undefined,
  })).toBeUndefined();
});
