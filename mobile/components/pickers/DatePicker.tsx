import { useState } from 'react';
import { View } from 'react-native';

import { Button, Label } from '../CoachUI';
import { parseDateKey } from '../../utils/dates';
import { monthValues, NumberPicker, SelectionModal, styles, twoDigits } from './shared';

function dateParts(value: string) {
  const date = parseDateKey(value);
  if (!date) return undefined;
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

export function DatePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (date: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const today = new Date();
  const selectedDate = dateParts(value) ?? {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
    day: today.getDate(),
  };
  const [draftYear, setDraftYear] = useState(selectedDate.year);
  const [draftMonth, setDraftMonth] = useState(selectedDate.month);
  const [draftDay, setDraftDay] = useState(selectedDate.day);
  const yearValues = Array.from(
    { length: 41 },
    (_, index) => today.getFullYear() - 20 + index
  );
  const daysInMonth = new Date(draftYear, draftMonth, 0).getDate();
  const displayValue = dateParts(value)
    ? new Date(
        selectedDate.year,
        selectedDate.month - 1,
        selectedDate.day
      ).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Select date";

  const open = () => {
    setDraftYear(selectedDate.year);
    setDraftMonth(selectedDate.month);
    setDraftDay(selectedDate.day);
    setVisible(true);
  };
  const chooseYear = (year: number) => {
    setDraftYear(year);
    setDraftDay((day) => Math.min(day, new Date(year, draftMonth, 0).getDate()));
  };
  const chooseMonth = (month: number) => {
    setDraftMonth(month);
    setDraftDay((day) => Math.min(day, new Date(draftYear, month, 0).getDate()));
  };

  return (
    <View>
      <Label>{label}</Label>
      <Button
        title={displayValue}
        secondary
        accessibilityLabel={`${label}: ${displayValue}`}
        accessibilityHint="Opens the date picker."
        onPress={open}
      />
      <SelectionModal
        visible={visible}
        title={`Select ${label.toLowerCase()}`}
        onClose={() => setVisible(false)}
        onConfirm={() => {
          onChange(
            `${draftYear}-${twoDigits(draftMonth)}-${twoDigits(draftDay)}`
          );
          setVisible(false);
        }}
      >
        <View style={styles.pickers}>
          <NumberPicker
            label="Month"
            values={monthValues}
            selectedValue={draftMonth}
            onChange={chooseMonth}
          />
          <NumberPicker
            label="Day"
            values={Array.from({ length: daysInMonth }, (_, index) => index + 1)}
            selectedValue={draftDay}
            onChange={setDraftDay}
          />
          <NumberPicker
            label="Year"
            values={yearValues}
            selectedValue={draftYear}
            onChange={chooseYear}
          />
        </View>
      </SelectionModal>
    </View>
  );
}
