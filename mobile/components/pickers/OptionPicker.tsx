import { useState } from 'react';
import { Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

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
  searchable = false,
  searchLabel = 'Search options',
}: {
  label: string;
  title: string;
  placeholder: string;
  value: string;
  options: {
    label: string;
    value: string;
    badge?: string;
    tone?: "success" | "warning" | "danger";
  }[];
  onChange: (value: string) => void;
  searchable?: boolean;
  searchLabel?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const { colors } = useAppTheme();
  const selectedLabel = options.find(option => option.value === value)?.label ?? placeholder;
  const selectedTone = options.find(option => option.value === value)?.tone;
  const toneColor = (tone?: "success" | "warning" | "danger") =>
    tone === "success"
      ? colors.success
      : tone === "warning"
        ? colors.warning
        : tone === "danger"
          ? colors.accentText
          : colors.text;
  const visibleOptions = searchable
    ? options.filter(option =>
        option.label.toLowerCase().includes(query.trim().toLowerCase())
      )
    : options;

  return (
    <View>
      <Label>{label}</Label>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedLabel}`}
        accessibilityHint="Opens the available options."
        accessibilityState={{ expanded: visible }}
        onPress={() => {
          setQuery('');
          setVisible(true);
        }}
        style={{
          minHeight: 48,
          padding: 14,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: selectedTone ? `${toneColor(selectedTone)}80` : colors.border,
          backgroundColor: selectedTone ? `${toneColor(selectedTone)}20` : colors.secondaryButton,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: toneColor(selectedTone), fontSize: 15, fontWeight: "700" }}>
          {selectedLabel}
        </Text>
      </TouchableOpacity>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{title}</Text>
            {searchable && (
              <TextInput
                accessibilityLabel={searchLabel}
                autoCapitalize="none"
                autoCorrect={false}
                value={query}
                onChangeText={setQuery}
                placeholder={searchLabel}
                placeholderTextColor={colors.secondaryText}
                clearButtonMode="while-editing"
                style={{
                  minHeight: 44,
                  paddingHorizontal: 12,
                  borderWidth: 1,
                  borderRadius: 8,
                  color: colors.text,
                  backgroundColor: colors.input,
                  borderColor: colors.border,
                }}
              />
            )}
            <ScrollView
              style={[
                styles.studentOptionList,
                { backgroundColor: colors.input, borderColor: colors.border },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
            >
              {visibleOptions.map(option => {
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
                      {
                        borderBottomColor: colors.border,
                        backgroundColor: option.tone ? `${toneColor(option.tone)}14` : undefined,
                      },
                      selected && styles.selectedOption,
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text
                        style={[
                          styles.optionText,
                          {
                            color: option.tone
                              ? toneColor(option.tone)
                              : option.badge
                                ? colors.gold
                                : colors.text,
                            flexShrink: 1,
                          },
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
              {visibleOptions.length === 0 && (
                <Text style={{ padding: 16, color: colors.secondaryText, textAlign: 'center' }}>
                  No matching options.
                </Text>
              )}
            </ScrollView>
            <Button title="Cancel" secondary onPress={() => setVisible(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
