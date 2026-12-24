import { useCallback, useState } from 'react';
import { Alert, Linking, StatusBar, Text, View, useWindowDimensions } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams, usePathname } from 'expo-router';

import {
  Button,
  Card,
  ChoiceChip,
  Field,
  FormSection,
  Label,
  Page,
  s,
} from '../components/CoachUI';
import { DurationPicker } from '../components/TimePickers';

import { Entry, list, remove, save } from '../repositories/records';
import { createSchedule } from '../utils/timer';
import { useTimer } from '../contexts/TimerContext';
import { readTimerSoundSettings } from '../utils/timerSounds';
import { getCombos } from '../repositories/comboRepository';

const quickPresets = [
  { name: '3 × 3', rounds: '3', work: '3', rest: '1' },
  { name: '5 × 3', rounds: '5', work: '3', rest: '1' },
  { name: '10 × 2', rounds: '10', work: '2', rest: '1' },
] as const;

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

type TimerVisualStyle = 'classic' | 'digital' | 'minimal';

function TextClock({
  seconds,
  size,
  minimal,
}: {
  seconds: number;
  size: number;
  minimal: boolean;
}) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainingSeconds = String(seconds % 60).padStart(2, '0');
  return (
    <Text
      accessibilityLabel={`${minutes} minutes ${remainingSeconds} seconds`}
      style={{
        alignSelf: 'center',
        color: '#FFFFFF',
        fontSize: size,
        lineHeight: size * 1.08,
        fontWeight: minimal ? '400' : '900',
        fontVariant: ['tabular-nums'],
        letterSpacing: minimal ? 1 : -2,
        marginBottom: size * 0.15,
        textShadowColor: minimal ? 'transparent' : 'rgba(0,0,0,0.35)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: minimal ? 0 : 8,
      }}
    >
      {minutes}:{remainingSeconds}
    </Text>
  );
}

function TimerStylePreview({
  style,
  selected,
  label,
  onPress,
}: {
  style: TimerVisualStyle;
  selected: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={{ flex: 1, minWidth: 150, gap: 8 }}>
      <View
        style={{
          height: 96,
          borderRadius: 12,
          backgroundColor: selected ? '#166534' : '#202020',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {style === 'classic' ? (
          <DigitalClock seconds={183} size={28} />
        ) : (
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: style === 'digital' ? 38 : 30,
              fontWeight: style === 'digital' ? '900' : '400',
              fontVariant: ['tabular-nums'],
              letterSpacing: style === 'minimal' ? 1 : -1,
            }}
          >
            03:03
          </Text>
        )}
      </View>
      <ChoiceChip title={label} selected={selected} onPress={onPress} />
    </View>
  );
}

function formatMinutesAsClock(minutes: string) {
  const totalSeconds = Math.round(Number(minutes) * 60);
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

export default function Timer() {
  const { width, height } = useWindowDimensions();
  const pathname = usePathname();
  const { comboId: comboIdParam, rounds: roundsParam, work: workParam, rest: restParam } =
    useLocalSearchParams<{ comboId?: string; rounds?: string; work?: string; rest?: string }>();
  const isLandscape = width > height;
  const [practiceCombo, setPracticeCombo] = useState('');
  const [timerStyle, setTimerStyle] = useState<TimerVisualStyle>('classic');

  const {
    rounds, setRounds, work, setWork, rest, setRest, setSound, setSoundSettings, setVibrate,
    schedule, running, position, done, logged, setLogged, error, setError,
    start, pause, resume, reset,
    ready,
  } = useTimer();
  const [presets, setPresets] = useState<Entry[]>([]);
  const [presetName, setPresetName] = useState('');
  const [editingPresetId, setEditingPresetId] = useState<string>();
  const [presetSaving, setPresetSaving] = useState(false);

  const [saving, setSaving] = useState(false);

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
      if (typeof comboIdParam === 'string') {
        void getCombos()
          .then(rows => {
            const combo = rows.find(row => row.id === comboIdParam);
            if (active && combo) {
              setPracticeCombo(`${combo.name}: ${combo.techniques.join(' · ')}`);
            }
          })
          .catch(e => active && setError(String(e)));
      }

      void list('settings')
        .then(rows => {
          if (!active) return;
          const value = (rows.find(row => row.id === 'timer-defaults') ?? rows[0])?.fields ?? {};
          setSoundSettings(readTimerSoundSettings(value));
          setSound(value.sound !== 'off');
          setVibrate(value.vibration !== 'off');
          if (value.timerVisualStyle === 'digital' || value.timerVisualStyle === 'minimal') {
            setTimerStyle(value.timerVisualStyle);
          } else {
            setTimerStyle('classic');
          }
          if (schedule.length > 0) return;

          setRounds(
            typeof roundsParam === 'string' ? roundsParam : value.rounds || '5'
          );

          // Saved settings are in seconds.
          // Convert to minutes for display.

          setWork(
            String(
              (typeof workParam === 'string' ? Number(workParam) : Number(value.work || 180)) / 60
            )
          );

          setRest(
            String(
              (typeof restParam === 'string' ? Number(restParam) : Number(value.rest || 60)) / 60
            )
          );
        })
        .catch(e => {
          if (active) {
            setError(String(e));
          }
        });

      return () => {
        active = false;
      };
    }, [
      comboIdParam,
      restParam,
      roundsParam,
      schedule.length,
      setError,
      setRest,
      setRounds,
      setSound,
      setSoundSettings,
      setVibrate,
      setWork,
      workParam,
    ])
  );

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
        { name, rounds, work, rest, timerVisualStyle: timerStyle },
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
    if (preset.fields.timerVisualStyle === 'digital' || preset.fields.timerVisualStyle === 'minimal') {
      setTimerStyle(preset.fields.timerVisualStyle);
    } else {
      setTimerStyle('classic');
    }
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

  const seconds = Number.isFinite(position.seconds) ? Math.max(0, position.seconds) : 0;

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

  const immersiveLandscape = pathname === '/timer' && isLandscape && schedule.length > 0;
  const clockSize = timerStyle === 'minimal'
    ? Math.max(40, immersiveLandscape ? Math.min(height * 0.24, 96) : Math.min(width * 0.16, 72))
    : Math.max(56, immersiveLandscape ? Math.min(height * 0.32, 150) : Math.min(width * 0.22, 98));

  const changeTimerStyle = (style: TimerVisualStyle) => {
    setTimerStyle(style);
    void list('settings').then(rows => {
      const current = rows.find(row => row.id === 'timer-defaults') ?? rows[0];
      return save('settings', {
        ...(current?.fields ?? {}),
        timerVisualStyle: style,
      }, current?.id ?? 'timer-defaults');
    }).catch(cause => setError(`Could not save timer style: ${String(cause)}`));
  };

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <Page
      fullScreen={immersiveLandscape}
      footer={schedule.length === 0 ? (
        <Button
          title={ready ? "Start training" : "Restoring timer…"}
          disabled={!ready}
          onPress={start}
        />
      ) : undefined}
    >
      <Stack.Screen options={{ headerShown: !immersiveLandscape }} />
      <StatusBar hidden={immersiveLandscape} />
      {/* Timer configuration */}

      {schedule.length === 0 ? (
        <Card flat>
          {practiceCombo !== '' && (
            <FormSection title="Practice combination">
              <Label>{practiceCombo}</Label>
            </FormSection>
          )}
          <FormSection title="Quick start" description="Start immediately, or customize a timer below.">
          <View style={s.row}>
            {quickPresets.map(preset => (
              <ChoiceChip
                key={preset.name}
                title={preset.name}
                selected={false}
                disabled={!ready}
                onPress={() => start(preset)}
              />
            ))}
          </View>
          </FormSection>
          <FormSection title="Custom timer">
          <Label>Display style</Label>
          <View style={s.row}>
            {([
              ['classic', 'Classic'],
              ['digital', 'Large digital'],
              ['minimal', 'Minimal'],
            ] as const).map(([value, label]) => (
              <TimerStylePreview
                key={value}
                style={value}
                label={label}
                selected={timerStyle === value}
                onPress={() => changeTimerStyle(value)}
              />
            ))}
          </View>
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
          </FormSection>

          <FormSection title="Preset library" collapsedSummary={presetName || `${presets.length} saved presets`} defaultOpen={false}>
          <Field
            label="Preset name"
            value={presetName}
            onChange={setPresetName}
          />

          <Button
            title={presetSaving ? 'Saving preset…' : 'Save timer preset'}
            secondary
            compact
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
                    title={`${preset.fields.name} · ${preset.fields.timerVisualStyle === 'digital' ? 'Large digital' : preset.fields.timerVisualStyle === 'minimal' ? 'Minimal' : 'Classic'} · ${preset.fields.rounds} rounds · ${formatMinutesAsClock(preset.fields.work)} work / ${formatMinutesAsClock(preset.fields.rest)} rest`}
                    secondary={preset.fields.name !== presetName}
                    disabled={presetSaving}
                    onPress={() => selectPreset(preset)}
                  />
                  <Button title="Delete preset" secondary compact disabled={presetSaving} onPress={() => deletePreset(preset)} />
                </View>
              ))}
            </View>
          )}

          </FormSection>
        </Card>
      ) : (
        /* Active timer */

        <View
          style={{
            backgroundColor: timerBackground,
            borderRadius: immersiveLandscape ? 0 : 20,
            padding: immersiveLandscape ? 12 : 24,
            marginVertical: immersiveLandscape ? 0 : 12,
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

          {timerStyle === 'classic' ? (
            <DigitalClock
              seconds={seconds}
              size={immersiveLandscape
                ? Math.min(height * 0.32, 132)
                : Math.min(width * 0.2, 82)}
            />
          ) : (
            <TextClock
              seconds={seconds}
              size={clockSize}
              minimal={timerStyle === 'minimal'}
            />
          )}

          <View style={s.row}>
            {immersiveLandscape && (
              <Button title="Back" secondary onPress={() => router.back()} />
            )}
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
        <View style={{ gap: 8 }}>
          <Label>{error}</Label>
          {error.includes('Timer notifications are disabled') && (
            <Button
              title="Open notification settings"
              secondary
              onPress={() => void Linking.openSettings()}
            />
          )}
        </View>
      )}

      {/* Instructions */}

      {!immersiveLandscape && (
        <Label>
          Alerts use your device volume and vibration settings.
        </Label>
      )}
    </Page>
  );
}
