import { useState } from 'react';
import { View } from 'react-native';

import { Button, Label } from '../CoachUI';
import { minuteValues, NumberPicker, secondValues, SelectionModal, styles, twoDigits } from './shared';

export function DurationPicker({
  label,
  valueSeconds,
  onChange,
  minSeconds = 0,
  maxSeconds = 3600,
}: {
  label: string;
  valueSeconds: number;
  onChange: (seconds: number) => void;
  minSeconds?: number;
  maxSeconds?: number;
}) {
  const [visible, setVisible] = useState(false);
  const safeValue = Math.max(minSeconds, Math.min(maxSeconds, Math.round(valueSeconds) || 0));
  const [draftMinutes, setDraftMinutes] = useState(Math.floor(safeValue / 60));
  const [draftSeconds, setDraftSeconds] = useState(safeValue % 60);
  const displayedMinutes = Math.floor(safeValue / 60);
  const displayedSeconds = safeValue % 60;
  const maxMinutes = Math.floor(maxSeconds / 60);

  const open = () => {
    setDraftMinutes(displayedMinutes);
    setDraftSeconds(displayedSeconds);
    setVisible(true);
  };
  const chooseMinutes = (minutes: number) => {
    setDraftMinutes(minutes);
    setDraftSeconds(seconds => Math.min(seconds, maxSeconds - minutes * 60));
    if (minutes * 60 + draftSeconds < minSeconds) {
      setDraftSeconds(minSeconds - minutes * 60);
    }
  };
  const firstSecond = draftMinutes === Math.floor(minSeconds / 60)
    ? minSeconds % 60
    : 0;
  const lastSecond = maxSeconds - draftMinutes * 60;

  return (
    <View>
      <Label>{label}</Label>
      <Button
        title={`${twoDigits(displayedMinutes)}:${twoDigits(displayedSeconds)}`}
        secondary
        accessibilityLabel={`${label}: ${twoDigits(displayedMinutes)} minutes ${twoDigits(displayedSeconds)} seconds`}
        accessibilityHint="Opens the duration picker."
        onPress={open}
      />
      <SelectionModal
        visible={visible}
        title={`Select ${label.toLowerCase()}`}
        onClose={() => setVisible(false)}
        onConfirm={() => {
          onChange(draftMinutes * 60 + draftSeconds);
          setVisible(false);
        }}
      >
        <View style={styles.pickers}>
          <NumberPicker
            label="Minutes"
            values={minuteValues.slice(0, maxMinutes + 1)}
            selectedValue={draftMinutes}
            onChange={chooseMinutes}
          />
          <NumberPicker
            label="Seconds"
            values={secondValues.slice(firstSecond, lastSecond + 1)}
            selectedValue={draftSeconds}
            onChange={setDraftSeconds}
          />
        </View>
      </SelectionModal>
    </View>
  );
}
