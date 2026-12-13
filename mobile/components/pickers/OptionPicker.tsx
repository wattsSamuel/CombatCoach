import { useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { Button, Label } from '../CoachUI';
import { useAppTheme } from '../../contexts/ThemeContext';
import { styles } from './shared';
import { hapticSelection } from '../../utils/haptics';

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
  options: { label: string; value: string; badge?: string }[];
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const { colors } = useAppTheme();
  const selectedLabel = options.find(option => option.value === value)?.label ?? placeholder;

  return (
    <View>
      <Label>{label}</Label>
      <Button
        title={selectedLabel}
        secondary
        accessibilityLabel={`${label}: ${selectedLabel}`}
        accessibilityHint="Opens the available options."
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible(true)}
      />
      <Modal
        visible={visible}
        transparent
        animationType="fade"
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
                    accessibilityLabel={option.badge ? option.label : undefined}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      hapticSelection();
                      onChange(option.value);
                      setVisible(false);
                    }}
                    style={[
                      styles.option,
                      { borderBottomColor: colors.border },
                      selected && styles.selectedOption,
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text
                        style={[
                          styles.optionText,
                          { color: option.badge ? colors.gold : colors.text, flexShrink: 1 },
                          selected && styles.selectedOptionText,
                        ]}
                      >
                        {option.label}
                      </Text>
                      {option.badge && (
                        <Text style={{ color: colors.gold, backgroundColor: colors.secondaryButton, fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                          {option.badge}
                        </Text>
                      )}
                    </View>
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
