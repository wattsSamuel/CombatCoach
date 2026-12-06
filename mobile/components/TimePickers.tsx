import { useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { Button, Label, s } from './CoachUI';
import { useAppTheme } from '../contexts/ThemeContext';

const minuteValues = Array.from({ length: 61 }, (_, index) => index);
const secondValues = Array.from({ length: 60 }, (_, index) => index);
const hourValues = Array.from({ length: 24 }, (_, index) => index);

function twoDigits(value: number) {
  return String(value).padStart(2, '0');
}

function NumberPicker({
  label,
  values,
  selectedValue,
  onChange,
}: {
  label: string;
  values: number[];
  selectedValue: number;
  onChange: (value: number) => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.pickerColumn}>
      <Label>{label}</Label>
      <ScrollView
        style={[
          styles.optionList,
          { backgroundColor: colors.input, borderColor: colors.border },
        ]}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        {values.map(value => {
          const selected = value === selectedValue;
          return (
            <TouchableOpacity
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(value)}
              style={[
                styles.option,
                { borderBottomColor: colors.border },
                selected && styles.selectedOption,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  { color: colors.text },
                  selected && styles.selectedOptionText,
                ]}
              >
                {twoDigits(value)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

function SelectionModal({
  visible,
  title,
  onClose,
  onConfirm,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useAppTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.modal, { backgroundColor: colors.card }]}>
          <Text style={[styles.modalTitle, { color: colors.text }]}>{title}</Text>
          {children}
          <View style={s.row}>
            <Button title="Cancel" secondary onPress={onClose} />
            <Button title="Set" onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function OptionPicker({
  label,
  title,
  placeholder,
  value,
  options,
  onChange,
}: {
  label: string;
  title: string;
  placeholder: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const { colors } = useAppTheme();
  const selectedLabel = options.find(option => option.value === value)?.label ?? placeholder;

  return (
    <View>
      <Label>{label}</Label>
      <Button title={selectedLabel} secondary onPress={() => setVisible(true)} />
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{title}</Text>
            <ScrollView
              style={[
                styles.studentOptionList,
                { backgroundColor: colors.input, borderColor: colors.border },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              {options.map(option => {
                const selected = option.value === value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(option.value);
                      setVisible(false);
                    }}
                    style={[
                      styles.option,
                      { borderBottomColor: colors.border },
                      selected && styles.selectedOption,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        { color: colors.text },
                        selected && styles.selectedOptionText,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <Button title="Cancel" secondary onPress={() => setVisible(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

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

  const open = () => {
    setDraftHour(hour);
    setDraftMinute(minute);
    setVisible(true);
  };

  return (
    <View>
      <Label>{label}</Label>
      <Button title={`${twoDigits(hour)}:${twoDigits(minute)}`} secondary onPress={open} />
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

const styles = {
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end' as const,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  modal: {
    padding: 20,
    paddingBottom: 32,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold' as const,
  },
  pickers: {
    flexDirection: 'row' as const,
    gap: 12,
  },
  pickerColumn: {
    flex: 1,
    minHeight: 190,
    alignItems: 'stretch' as const,
    gap: 4,
  },
  optionList: {
    maxHeight: 190,
    width: '100%' as const,
    borderRadius: 8,
    borderWidth: 1,
  },
  studentOptionList: {
    maxHeight: 420,
    width: '100%' as const,
    borderRadius: 8,
    borderWidth: 1,
  },
  option: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center' as const,
    borderBottomWidth: 1,
  },
  selectedOption: {
    backgroundColor: '#DC2626',
  },
  optionText: {
    fontSize: 16,
  },
  selectedOptionText: {
    color: '#FFFFFF',
    fontWeight: 'bold' as const,
  },
};
