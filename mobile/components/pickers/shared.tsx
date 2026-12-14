import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { Button, Label, s } from '../CoachUI';
import { useAppTheme } from '../../contexts/ThemeContext';
import { hapticSelection } from '../../utils/haptics';

export const minuteValues = Array.from({ length: 61 }, (_, index) => index);
export const secondValues = Array.from({ length: 60 }, (_, index) => index);
export const hourValues = Array.from({ length: 24 }, (_, index) => index);
export const monthValues = Array.from({ length: 12 }, (_, index) => index + 1);

export function twoDigits(value: number) {
  return String(value).padStart(2, '0');
}

export function NumberPicker({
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
              accessibilityLabel={`${label} ${twoDigits(value)}`}
              accessibilityState={{ selected }}
              onPress={() => {
                hapticSelection();
                onChange(value);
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
                {twoDigits(value)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function SelectionModal({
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
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={[styles.modal, { backgroundColor: colors.card }]}>
          <Text accessibilityRole="header" style={[styles.modalTitle, { color: colors.text }]}>{title}</Text>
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

export const styles = {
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
    minHeight: 44,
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
