import { useState } from 'react';
import { Modal, Platform, Text, View } from 'react-native';
import { Picker } from '@expo/ui/community/picker';

import { Button, Label, s } from './CoachUI';

const minuteValues = Array.from({ length: 61 }, (_, index) => index);
const secondValues = Array.from({ length: 60 }, (_, index) => index);
const hourValues = Array.from({ length: 24 }, (_, index) => index);

function twoDigits(value: number) {
  return String(value).padStart(2, '0');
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
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.modal}>
          <Text style={styles.modalTitle}>{title}</Text>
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
          <View style={styles.pickerColumn}>
            <Label>Minutes</Label>
            <Picker
              selectedValue={draftMinutes}
              onValueChange={value => chooseMinutes(Number(value))}
              style={webPickerStyle}
            >
              {minuteValues.slice(0, maxMinutes + 1).map(value => (
                <Picker.Item key={value} label={twoDigits(value)} value={value} />
              ))}
            </Picker>
          </View>
          <View style={styles.pickerColumn}>
            <Label>Seconds</Label>
            <Picker
              selectedValue={draftSeconds}
              onValueChange={value => setDraftSeconds(Number(value))}
              style={webPickerStyle}
            >
              {secondValues.slice(firstSecond, lastSecond + 1).map(value => (
                <Picker.Item key={value} label={twoDigits(value)} value={value} />
              ))}
            </Picker>
          </View>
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
          <View style={styles.pickerColumn}>
            <Label>Hour</Label>
            <Picker
              selectedValue={draftHour}
              onValueChange={value => setDraftHour(Number(value))}
              style={webPickerStyle}
            >
              {hourValues.map(value => (
                <Picker.Item key={value} label={twoDigits(value)} value={value} />
              ))}
            </Picker>
          </View>
          <View style={styles.pickerColumn}>
            <Label>Minute</Label>
            <Picker
              selectedValue={draftMinute}
              onValueChange={value => setDraftMinute(Number(value))}
              style={webPickerStyle}
            >
              {secondValues.map(value => (
                <Picker.Item key={value} label={twoDigits(value)} value={value} />
              ))}
            </Picker>
          </View>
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
    backgroundColor: '#171717',
    gap: 12,
  },
  modalTitle: {
    color: '#FFFFFF',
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
    alignItems: 'center' as const,
    gap: 4,
  },
  webPicker: {
    minHeight: 44,
    width: '100%' as const,
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
  },
};

const webPickerStyle = Platform.OS === 'web' ? styles.webPicker : undefined;
