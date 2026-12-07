import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StatusBar, Text, View, Vibration, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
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
import { DurationPicker } from '../components/TimePickers';

import { Entry, list, remove, save, settings } from '../repositories/records';
import { createSchedule, locate, Phase, shouldPlayCountdownCue } from '../utils/timer';

const digitSegments = [
  ['a', 'b', 'c', 'd', 'e', 'f'],
  ['b', 'c'],
  ['a', 'b', 'g', 'e', 'd'],
  ['a', 'b', 'g', 'c', 'd'],
  ['f', 'g', 'b', 'c'],
  ['a', 'f', 'g', 'c', 'd'],
  ['a', 'f', 'g', 'e', 'c', 'd'],
  ['a', 'b', 'c'],
  ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  ['a', 'b', 'c', 'd', 'f', 'g'],
];

function DigitalDigit({ digit, size }: { digit: number; size: number }) {
  const thickness = size * 0.085;
  const width = size * 0.58;
  const verticalHeight = (size - thickness * 3) / 2;
  const horizontalWidth = width - thickness * 2;
  const segments = [
    { key: 'a', top: 0, left: thickness, width: horizontalWidth, height: thickness },
    { key: 'g', top: (size - thickness) / 2, left: thickness, width: horizontalWidth, height: thickness },
    { key: 'd', top: size - thickness, left: thickness, width: horizontalWidth, height: thickness },
    { key: 'f', top: thickness, left: 0, width: thickness, height: verticalHeight },
    { key: 'b', top: thickness, left: width - thickness, width: thickness, height: verticalHeight },
    { key: 'e', top: (size + thickness) / 2, left: 0, width: thickness, height: verticalHeight },
    { key: 'c', top: (size + thickness) / 2, left: width - thickness, width: thickness, height: verticalHeight },
  ];
  const activeSegments = digitSegments[digit] ?? [];

  return (
    <View style={{ width, height: size }}>
      {segments.map((segment) => {
        const active = activeSegments.includes(segment.key);
        return (
          <View
            key={segment.key}
            style={{
              position: 'absolute',
              top: segment.top,
              left: segment.left,
              width: segment.width,
              height: segment.height,
              borderRadius: thickness,
              backgroundColor: active ? '#F8FAFC' : '#263238',
              shadowColor: '#F8FAFC',
              shadowOpacity: active ? 0.8 : 0,
              shadowRadius: active ? thickness * 1.5 : 0,
              elevation: active ? 6 : 0,
            }}
          />
        );
      })}
    </View>
  );
}

function DigitalClock({ seconds, size }: { seconds: number; size: number }) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainingSeconds = String(seconds % 60).padStart(2, '0');
  const digits = `${minutes}${remainingSeconds}`.split('').map(Number);
  const dotSize = size * 0.09;

  return (
    <View
      accessible
      accessibilityLabel={`${minutes} minutes ${remainingSeconds} seconds`}
      style={{
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: size * 0.07,
        backgroundColor: '#080808',
        borderRadius: 12,
        paddingHorizontal: size * 0.12,
        paddingVertical: size * 0.1,
        marginBottom: size * 0.14,
      }}
    >
      {digits.slice(0, 2).map((digit, index) => (
        <DigitalDigit key={`minute-${index}`} digit={digit} size={size} />
      ))}
      <View
        style={{
          height: size,
          justifyContent: 'center',
          gap: size * 0.16,
          paddingHorizontal: size * 0.02,
        }}
      >
        <View style={{ width: dotSize, height: dotSize, borderRadius: dotSize / 2, backgroundColor: '#F8FAFC' }} />
        <View style={{ width: dotSize, height: dotSize, borderRadius: dotSize / 2, backgroundColor: '#F8FAFC' }} />
      </View>
      {digits.slice(2).map((digit, index) => (
        <DigitalDigit key={`second-${index}`} digit={digit} size={size} />
      ))}
    </View>
  );
}

function formatMinutesAsClock(minutes: string) {
  const totalSeconds = Math.round(Number(minutes) * 60);
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

export default function Timer() {
  useKeepAwake();

  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const roundPlayer = useAudioPlayer(
    require('../assets/audio/bell.wav')
  );
  const restPlayer = useAudioPlayer(
    require('../assets/audio/rest.wav')
  );
  const countdownPlayer = useAudioPlayer(
    require('../assets/audio/countdown.wav')
  );

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  const [rounds, setRounds] = useState('5');
  const [work, setWork] = useState('3');
  const [rest, setRest] = useState('1');
  const [presets, setPresets] = useState<Entry[]>([]);
  const [presetName, setPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string>();
  const [presetSaving, setPresetSaving] = useState(false);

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
  const lastCountdownCue = useRef('');

  // --------------------------------------------------
  // Load saved settings
  // --------------------------------------------------

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void list('timer-presets')
        .then(rows => {
          if (active) setPresets(rows);
        })
        .catch(e => {
          if (active) setError(String(e));
        });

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

  const playAudioAlert = useCallback((audioPlayer: typeof roundPlayer) => {
    if (!sound) return;
    void audioPlayer
      .seekTo(0)
      .then(() => audioPlayer.play())
      .catch(() => {
        setError('Audio alert unavailable.');
      });
  }, [sound]);

  // --------------------------------------------------
  // Sound and vibration alerts
  // --------------------------------------------------

  useEffect(() => {
    if (!schedule.length) return;

    if (position.index === last.current) return;

    last.current = position.index;

    playAudioAlert(position.phase?.rest ? restPlayer : roundPlayer);

    if (vibrate) {
      Vibration.vibrate(350);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    }
  }, [
    position.index,
    position.phase,
    schedule.length,
    playAudioAlert,
    restPlayer,
    roundPlayer,
    vibrate,
  ]);

  useEffect(() => {
    if (!schedule.length || !shouldPlayCountdownCue(position.phase, position.seconds)) {
      return;
    }

    const cueKey = `${position.index}:${position.seconds}`;
    if (lastCountdownCue.current === cueKey) return;

    lastCountdownCue.current = cueKey;
    playAudioAlert(countdownPlayer);
  }, [
    position.index,
    position.phase,
    position.seconds,
    schedule.length,
    playAudioAlert,
    countdownPlayer,
  ]);

  // --------------------------------------------------
  // Start training
  // --------------------------------------------------

  const start = () => {
    try {
      const next = createSchedule(rounds, work, rest);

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

  const savePreset = async () => {
    const name = presetName.trim();
    if (!name) {
      setError('Enter a name for this preset.');
      return;
    }

    setPresetSaving(true);
    try {
      createSchedule(rounds, work, rest);
      const existing = presets.find(
        preset => preset.fields.name?.trim().toLowerCase() === name.toLowerCase()
      );
      if (editingPresetId && existing && existing.id !== editingPresetId) {
        throw new Error('A preset with that name already exists.');
      }
      const id = await save(
        'timer-presets',
        { name, rounds, work, rest },
        editingPresetId ?? existing?.id
      );
      setPresets(await list('timer-presets'));
      setPresetName(name);
      setEditingPresetId(id);
      setError('');
    } catch (e) {
      setError(String(e));
    } finally {
      setPresetSaving(false);
    }
  };

  const selectPreset = (preset: Entry) => {
    setRounds(preset.fields.rounds);
    setWork(preset.fields.work);
    setRest(preset.fields.rest);
    setPresetName(preset.fields.name);
    setEditingPresetId(preset.id);
    setError('');
  };

  const deletePreset = (preset: Entry) => {
    Alert.alert('Delete timer preset?', `Delete "${preset.fields.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setPresetSaving(true);
          void remove('timer-presets', preset.id)
            .then(async () => {
              setPresets(await list('timer-presets'));
              if (editingPresetId === preset.id) {
                setEditingPresetId(undefined);
                setPresetName('');
              }
            })
            .catch(e => setError(String(e)))
            .finally(() => setPresetSaving(false));
        },
      },
    ]);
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
    lastCountdownCue.current = '';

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
        notes: `${rounds} rounds of ${formatMinutesAsClock(work)}; ${formatMinutesAsClock(rest)} rest`,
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

          <DurationPicker
            label="Round duration"
            minSeconds={1}
            valueSeconds={Math.round(Number(work) * 60)}
            onChange={seconds => setWork(String(seconds / 60))}
          />

          <DurationPicker
            label="Rest duration"
            valueSeconds={Math.round(Number(rest) * 60)}
            onChange={seconds => setRest(String(seconds / 60))}
          />

          <Field
            label="Preset name"
            value={presetName}
            onChange={setPresetName}
          />

          <Button
            title={presetSaving ? 'Saving preset…' : 'Save timer preset'}
            secondary
            disabled={presetSaving}
            onPress={() => void savePreset()}
          />

          {presets.length > 0 && (
            <View>
              <Label>Saved presets</Label>
              <Label>Select a preset to load it. Change its name and save to rename it.</Label>
              {presets.map(preset => (
                <View key={preset.id} style={{ gap: 8 }}>
                  <Button
                    title={`${preset.fields.name} · ${preset.fields.rounds} rounds · ${formatMinutesAsClock(preset.fields.work)} work / ${formatMinutesAsClock(preset.fields.rest)} rest`}
                    secondary={preset.fields.name !== presetName}
                    disabled={presetSaving}
                    onPress={() => selectPreset(preset)}
                  />
                  <Button
                    title={`Delete ${preset.fields.name}`}
                    secondary
                    disabled={presetSaving}
                    onPress={() => deletePreset(preset)}
                  />
                </View>
              ))}
            </View>
          )}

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

          <DigitalClock
            seconds={seconds}
            size={immersiveLandscape
              ? Math.min(height * 0.32, 132)
              : Math.min(width * 0.2, 82)}
          />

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
