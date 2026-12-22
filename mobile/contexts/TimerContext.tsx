import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Vibration } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { hapticHeavy } from '../utils/haptics';

import { createSchedule, locate, Phase, shouldPlayCountdownCue } from '../utils/timer';
import {
  getLockScreenTimerState,
  startLockScreenTimer,
  stopLockScreenTimer,
  updateTimerWidget,
} from '../utils/lockScreenTimer';
import { countdownSound, phaseSound, readTimerSoundSettings, TimerSound, TimerSoundSettings } from '../utils/timerSounds';
import { useTimerAudio } from '../hooks/use-timer-audio';
import {
  clearTimerSession,
  loadTimerSession,
  PersistedTimerSession,
  saveTimerSession,
} from '../utils/timerPersistence';

function useTimerState() {
  const [rounds, setRounds] = useState('5');
  const [work, setWork] = useState('3');
  const [rest, setRest] = useState('1');
  const [sound, setSound] = useState(true);
  const [soundSettings, setSoundSettings] = useState<TimerSoundSettings>(() => readTimerSoundSettings({}));
  const [vibrate, setVibrate] = useState(true);
  const [schedule, setSchedule] = useState<Phase[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [logged, setLogged] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const startAt = useRef(0);
  const base = useRef(0);
  const last = useRef(-1);
  const lastCountdownCue = useRef('');
  const active = useRef(false);
  const notificationQueue = useRef<Promise<void>>(Promise.resolve());
  const keepAwakeQueue = useRef<Promise<void>>(Promise.resolve());
  const keepAwakeActive = useRef(false);
  const playSound = useTimerAudio();
  const position = locate(schedule, elapsed);
  const done = schedule.length > 0 && !position.phase;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let current = true;
    keepAwakeQueue.current = keepAwakeQueue.current
      .then(async () => {
        if (running) {
          if (keepAwakeActive.current) return;
          await activateKeepAwakeAsync('active-round-timer');
          keepAwakeActive.current = true;
        } else if (keepAwakeActive.current) {
          await deactivateKeepAwake('active-round-timer');
          keepAwakeActive.current = false;
        }
      })
      .catch(cause => {
        keepAwakeActive.current = false;
        if (current) setError(`Could not keep the screen awake: ${String(cause)}`);
      });
    return () => {
      current = false;
    };
  }, [running]);

  useEffect(() => () => {
    if (Platform.OS === 'web') return;
    keepAwakeQueue.current = keepAwakeQueue.current
      .then(async () => {
        if (!keepAwakeActive.current) return;
        await deactivateKeepAwake('active-round-timer');
        keepAwakeActive.current = false;
      })
      .catch(() => {
        keepAwakeActive.current = false;
      });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void updateTimerWidget(
      position.phase?.rest ? 'Rest' : position.phase ? `Round ${position.phase.round}` : 'Combat Coach',
      running ? 'Timer running' : done ? 'Session complete' : schedule.length ? 'Timer paused' : 'Open timer',
      position.seconds ?? 0,
      running
    ).catch(cause => setError(`Timer widget unavailable: ${String(cause)}`));
  }, [done, position.phase, position.seconds, running, schedule.length]);

  // Reconcile persisted elapsed time with the native Android timer after process or device restarts.
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const [saved, nativeState] = await Promise.all([
          loadTimerSession(),
          getLockScreenTimerState(),
        ]);
        if (!current || !saved || saved.schedule.length === 0) return;
        const restoredElapsed = nativeState?.active
          ? nativeState.elapsed +
            (nativeState.running
              ? Math.max(0, Date.now() - nativeState.startedAt)
              : 0)
          : saved.elapsed +
            (saved.running ? Math.max(0, Date.now() - saved.startedAt) : 0);
        if (!locate(saved.schedule, restoredElapsed).phase) {
          await clearTimerSession();
          return;
        }
        const restoredRunning = nativeState?.active
          ? nativeState.running
          : saved.running;
        setRounds(saved.rounds);
        setWork(saved.work);
        setRest(saved.rest);
        setSchedule(saved.schedule);
        setSound(saved.sound);
        setSoundSettings(saved.soundSettings);
        setVibrate(saved.vibrate);
        base.current = restoredRunning
          ? restoredElapsed
          : nativeState?.active
            ? nativeState.elapsed
            : saved.elapsed;
        startAt.current = restoredRunning
          ? nativeState?.active
            ? nativeState.startedAt
            : saved.startedAt
          : Date.now();
        if (restoredRunning) {
          base.current = nativeState?.active ? nativeState.elapsed : saved.elapsed;
        }
        setElapsed(restoredElapsed);
        setRunning(restoredRunning);
        active.current = true;
      } catch (cause) {
        if (current) setError(`Could not restore the timer: ${String(cause)}`);
      } finally {
        if (current) setReady(true);
      }
    })();
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let current = true;
    const timerStartedAt = startAt.current;
    const timerElapsed = base.current;
    notificationQueue.current = notificationQueue.current
      .then(async () => {
        if (schedule.length > 0 && !done && current) {
          await startLockScreenTimer(
            schedule,
            timerStartedAt,
            timerElapsed,
            soundSettings,
            sound,
            running
          );
          if (!current) await stopLockScreenTimer();
        } else if (schedule.length === 0 || done) {
          await stopLockScreenTimer();
        }
      })
      .catch((cause) => {
        if (current) setError(`Lock-screen timer unavailable: ${String(cause)}`);
      });
    return () => { current = false; };
  }, [done, ready, running, schedule, sound, soundSettings]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const next = base.current + Math.max(0, Date.now() - startAt.current);
      setElapsed(next);
      if (!locate(schedule, next).phase) {
        base.current = next;
        setRunning(false);
      }
    };
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') tick();
    });
    tick();
    const interval = setInterval(tick, 100);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [running, schedule]);

  useEffect(() => {
    // State persists independently of the 100 ms display tick to keep the storage write volume low.
    if (!ready) return;
    const persist = async () => {
      try {
        if (!schedule.length) {
          await clearTimerSession();
          return;
        }
        const session: PersistedTimerSession = {
          version: 1,
          rounds,
          work,
          rest,
          schedule,
          elapsed: base.current,
          startedAt: startAt.current,
          running,
          sound,
          soundSettings,
          vibrate,
        };
        await saveTimerSession(session);
      } catch (cause) {
        setError(`Could not save timer state: ${String(cause)}`);
      }
    };
    void persist();
  }, [
    ready,
    rest,
    rounds,
    running,
    schedule,
    sound,
    soundSettings,
    vibrate,
    work,
  ]);

  useEffect(() => {
    if (!ready || !schedule.length) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') return;
      void saveTimerSession({
        version: 1,
        rounds,
        work,
        rest,
        schedule,
        elapsed: base.current,
        startedAt: startAt.current,
        running,
        sound,
        soundSettings,
        vibrate,
      }).catch(cause => setError(`Could not preserve timer state: ${String(cause)}`));
    });
    return () => subscription.remove();
  }, [ready, rest, rounds, running, schedule, sound, soundSettings, vibrate, work]);

  useEffect(() => {
    // Android may continue the timer natively in the background, so sync its clock when returning.
    if (!ready || !schedule.length) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      void getLockScreenTimerState()
        .then((nativeState) => {
          if (!nativeState?.active) return;
          const next = nativeState.elapsed +
            (nativeState.running
              ? Math.max(0, Date.now() - nativeState.startedAt)
              : 0);
          base.current = nativeState.elapsed;
          startAt.current = nativeState.startedAt || Date.now();
          setElapsed(next);
          setRunning(nativeState.running && Boolean(locate(schedule, next).phase));
        })
        .catch((cause) => {
          setError(`Could not synchronize the timer: ${String(cause)}`);
        });
    });
    return () => subscription.remove();
  }, [ready, schedule]);

  const playAudioAlert = useCallback((cue: TimerSound) => {
    // Audio failures are surfaced without stopping the timer itself.
    if (!sound) return;
    void playSound(cue, soundSettings.volume).catch(() => {
      setError('Audio alert unavailable.');
    });
  }, [playSound, sound, soundSettings.volume]);

  useEffect(() => {
    if (!schedule.length || position.index === last.current) return;
    last.current = position.index;
    if (Platform.OS !== 'android') playAudioAlert(phaseSound(soundSettings, position.phase));
    if (vibrate) {
      Vibration.vibrate(350);
      hapticHeavy();
    }
  }, [position.index, position.phase, schedule.length, playAudioAlert, soundSettings, vibrate]);

  useEffect(() => {
    if (!schedule.length || !position.phase || !shouldPlayCountdownCue(position.phase, position.seconds)) return;
    if (Platform.OS === 'android') return;
    const cueKey = `${position.index}:${position.seconds}`;
    if (lastCountdownCue.current === cueKey) return;
    lastCountdownCue.current = cueKey;
    playAudioAlert(countdownSound(soundSettings, position.phase));
  }, [position.index, position.phase, position.seconds, schedule.length, playAudioAlert, soundSettings]);

  const start = (preset?: { rounds?: string; work?: string; rest?: string }) => {
    if (active.current) return;
    if (!ready) {
      setError('The timer is still restoring. Try again in a moment.');
      return;
    }
    try {
      const nextRounds = preset?.rounds ?? rounds;
      const nextWork = preset?.work ?? work;
      const nextRest = preset?.rest ?? rest;
      const next = createSchedule(nextRounds, nextWork, nextRest);
      if (preset) {
        setRounds(nextRounds);
        setWork(nextWork);
        setRest(nextRest);
      }
      active.current = true;
      setSchedule(next);
      setElapsed(0);
      base.current = 0;
      startAt.current = Date.now();
      last.current = -1;
      lastCountdownCue.current = '';
      setLogged(false);
      setError('');
      setRunning(true);
    } catch (e) {
      setError(String(e));
    }
  };

  const pause = () => {
    base.current += Math.max(0, Date.now() - startAt.current);
    setElapsed(base.current);
    setRunning(false);
  };

  const resume = () => {
    startAt.current = Date.now();
    setRunning(true);
  };

  const reset = () => {
    active.current = false;
    setRunning(false);
    setSchedule([]);
    setElapsed(0);
    base.current = 0;
    last.current = -1;
    lastCountdownCue.current = '';
    setLogged(false);
    setError('');
    void clearTimerSession().catch((cause) => {
      setError(`Could not clear timer state: ${String(cause)}`);
    });
  };

  return {
    rounds, setRounds, work, setWork, rest, setRest, sound, setSound, soundSettings, setSoundSettings, vibrate, setVibrate,
    schedule, elapsed, running, position, done, logged, setLogged, error, setError,
    start, pause, resume, reset, ready,
  };
}

type TimerState = ReturnType<typeof useTimerState>;
const TimerContext = createContext<TimerState | null>(null);

export function TimerProvider({ children }: { children: ReactNode }) {
  const timer = useTimerState();
  return <TimerContext.Provider value={timer}>{children}</TimerContext.Provider>;
}

export function useTimer() {
  const timer = useContext(TimerContext);
  if (!timer) throw new Error('useTimer must be used within TimerProvider.');
  return timer;
}
