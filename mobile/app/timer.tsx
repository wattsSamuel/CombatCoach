import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar, Text, View, Vibration, useWindowDimensions } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { useAudioPlayer } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';

import {
  Button,
  Card,
  Field,
  Label,
  Page,
  Title,
  s,
} from '../components/CoachUI';

import { save, settings } from '../repositories/records';
import { locate, phases, Phase } from '../utils/timer';

export default function Timer() {
  useKeepAwake();

  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const player = useAudioPlayer(
    require('../assets/audio/bell.wav')
  );

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  const [rounds, setRounds] = useState('5');
  const [work, setWork] = useState('3');
  const [rest, setRest] = useState('1');

  const [schedule, setSchedule] = useState<Phase[]>([]);
  const [elapsed, setElapsed] = useState(0);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const [sound, setSound] = useState(true);
  const [vibrate, setVibrate] = useState(true);

  const [logged, setLogged] = useState(false);
  const [saving, setSaving] = useState(false);

  // --------------------------------------------------
  // Timer references
  // --------------------------------------------------

  const startAt = useRef(0);
  const base = useRef(0);
  const last = useRef(-1);

  // --------------------------------------------------
  // Load saved settings
  // --------------------------------------------------

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void settings()
        .then(value => {
          if (!active || schedule.length > 0) return;

          setRounds(value.rounds || '5');

          // Saved settings are in seconds.
          // Convert to minutes for display.

          setWork(
            String(Number(value.work || 180) / 60)
          );

          setRest(
            String(Number(value.rest || 60) / 60)
          );

          setSound(value.sound !== 'off');
          setVibrate(value.vibration !== 'off');
        })
        .catch(e => {
          if (active) {
            setError(String(e));
          }
        });

      return () => {
        active = false;
      };
    }, [schedule.length])
  );

  // --------------------------------------------------
  // Current timer position
  // --------------------------------------------------

  const position = locate(schedule, elapsed);

  const done =
    schedule.length > 0 && !position.phase;

  // --------------------------------------------------
  // Timer interval
  // --------------------------------------------------

  useEffect(() => {
    if (!running) return;

    const tick = () => {
      const nextElapsed =
        base.current +
        Math.max(0, Date.now() - startAt.current);

      setElapsed(nextElapsed);

      if (
        schedule.length > 0 &&
        !locate(schedule, nextElapsed).phase
      ) {
        setRunning(false);
      }
    };

    const interval = setInterval(tick, 100);

    return () => clearInterval(interval);
  }, [running, schedule]);

  // --------------------------------------------------
  // Sound and vibration alerts
  // --------------------------------------------------

  useEffect(() => {
    if (!schedule.length) return;

    if (position.index === last.current) return;

    last.current = position.index;

    if (sound) {
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => {
          setError('Audio alert unavailable.');
        });
    }

    if (vibrate) {
      Vibration.vibrate(350);
    }
  }, [
    position.index,
    position.phase,
    schedule.length,
    player,
    sound,
    vibrate,
  ]);

  // --------------------------------------------------
  // Start training
  // --------------------------------------------------

  const start = () => {
    try {
      const roundCount = Number(rounds);
      const workSeconds = Number(work) * 60;
      const restSeconds = Number(rest) * 60;

      if (
        !Number.isInteger(roundCount) ||
        roundCount < 1 ||
        !Number.isFinite(workSeconds) ||
        !Number.isFinite(restSeconds) ||
        workSeconds <= 0 ||
        restSeconds < 0
      ) {
        throw new Error(
          'Enter valid round, work and rest times.'
        );
      }

      const next = phases({
        rounds: roundCount,
        work: workSeconds,
        rest: restSeconds,
      });

      setSchedule(next);
      setElapsed(0);

      base.current = 0;
      startAt.current = Date.now();
      last.current = -1;

      setLogged(false);
      setError('');
      setRunning(true);
    } catch (e) {
      setError(String(e));
    }
  };

  // --------------------------------------------------
  // Pause training
  // --------------------------------------------------

  const pause = () => {
    base.current += Math.max(
      0,
      Date.now() - startAt.current
    );

    setElapsed(base.current);
    setRunning(false);
  };

  // --------------------------------------------------
  // Resume training
  // --------------------------------------------------

  const resume = () => {
    startAt.current = Date.now();
    setRunning(true);
  };

  // --------------------------------------------------
  // Reset timer
  // --------------------------------------------------

  const reset = () => {
    setRunning(false);
    setSchedule([]);
    setElapsed(0);

    base.current = 0;
    last.current = -1;

    setLogged(false);
    setError('');
  };

  // --------------------------------------------------
  // Save session to history
  // --------------------------------------------------

  const log = async () => {
    setSaving(true);

    try {
      const totalSeconds = schedule.reduce(
        (total, phase) => total + phase.seconds,
        0
      );

      await save('history', {
        name: 'Round timer',
        date: new Date().toISOString(),
        duration: String(
          Math.round((totalSeconds / 60) * 100) / 100
        ),
        notes: `${rounds} rounds of ${work} minutes; ${rest} minutes rest`,
        source: 'Timer',
      });

      setLogged(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // Timer display
  // --------------------------------------------------

  const seconds = position.seconds;

  const timerBackground = done
    ? '#166534'
    : position.phase?.rest
      ? '#991B1B'
      : '#166534';

  const timerLabel = done
    ? 'COMPLETE'
    : position.phase?.rest
      ? 'REST'
      : `ROUND ${position.phase?.round} / ${rounds}`;

  const immersiveLandscape = isLandscape && schedule.length > 0;

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <Page>
      <Stack.Screen options={{ headerShown: !immersiveLandscape }} />
      <StatusBar hidden={immersiveLandscape} />
      {!immersiveLandscape && <Title>Round timer</Title>}

      {/* Timer configuration */}

      {schedule.length === 0 ? (
        <Card>
          <Field
            label="Rounds"
            numeric
            value={rounds}
            onChange={setRounds}
          />

          <Field
            label="Round duration (minutes)"
            numeric
            value={work}
            onChange={setWork}
          />

          <Field
            label="Rest duration (minutes)"
            numeric
            value={rest}
            onChange={setRest}
          />

          <Button
            title="Start training"
            onPress={start}
          />
        </Card>
      ) : (
        /* Active timer */

        <View
          style={{
            backgroundColor: timerBackground,
            borderRadius: 20,
            padding: immersiveLandscape ? 12 : 24,
            marginVertical: 12,
            flex: immersiveLandscape ? 1 : undefined,
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: immersiveLandscape ? 20 : 24,
              textAlign: 'center',
              fontWeight: 'bold',
              marginBottom: immersiveLandscape ? 8 : 20,
            }}
          >
            {timerLabel}
          </Text>

          <Text
            style={{
              color: '#FFFFFF',
              fontSize: immersiveLandscape
                ? Math.min(height * 0.38, 150)
                : 78,
              fontWeight: '900',
              textAlign: 'center',
              fontVariant: ['tabular-nums'],
            }}
          >
            {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, '0')}
          </Text>

          <View style={s.row}>
            {!done && (
              <Button
                title={running ? 'Pause' : 'Resume'}
                onPress={() => {
                  if (running) {
                    pause();
                  } else {
                    resume();
                  }
                }}
              />
            )}

            <Button
              title="Reset"
              secondary
              disabled={saving}
              onPress={reset}
            />
          </View>

          {done && (
            <Button
              title={
                logged
                  ? 'Saved to history'
                  : 'Save session to history'
              }
              disabled={logged || saving}
              onPress={() => void log()}
            />
          )}
        </View>
      )}

      {/* Error messages */}

      {error !== '' && (
        <Label>{error}</Label>
      )}

      {/* Instructions */}

      {!immersiveLandscape && (
        <Label>
          Keep this screen open during training.
          Alerts use your device volume and vibration settings.
        </Label>
      )}
    </Page>
  );
}
