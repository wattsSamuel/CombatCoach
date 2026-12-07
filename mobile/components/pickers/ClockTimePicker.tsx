import { useState } from 'react';
import { View } from 'react-native';

import { Button, Label } from '../CoachUI';
import { hourValues, NumberPicker, secondValues, SelectionModal, styles, twoDigits } from './shared';

export function ClockTimePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const [draftHour, setDraftHour] = useState(9);
  const [draftMinute, setDraftMinute] = useState(0);
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  const hour = match ? Number(match[1]) : 9;
  const minute = match ? Number(match[2]) : 0;
  const displayValue = match ? `${twoDigits(hour)}:${twoDigits(minute)}` : 'Select time';

  const open = () => {
    setDraftHour(hour);
    setDraftMinute(minute);
    setVisible(true);
  };

  return (
    <View>
      <Label>{label}</Label>
      <Button
        title={displayValue}
        secondary
        accessibilityLabel={`${label}: ${displayValue}`}
        accessibilityHint="Opens the time picker."
        onPress={open}
      />
      <SelectionModal
        visible={visible}
        title={`Select ${label.toLowerCase()}`}
        onClose={() => setVisible(false)}
        onConfirm={() => {
          onChange(`${twoDigits(draftHour)}:${twoDigits(draftMinute)}`);
          setVisible(false);
        }}
      >
        <View style={styles.pickers}>
          <NumberPicker
            label="Hour"
            values={hourValues}
            selectedValue={draftHour}
            onChange={setDraftHour}
          />
          <NumberPicker
            label="Minute"
            values={secondValues}
            selectedValue={draftMinute}
            onChange={setDraftMinute}
          />
        </View>
      </SelectionModal>
    </View>
  );
}
