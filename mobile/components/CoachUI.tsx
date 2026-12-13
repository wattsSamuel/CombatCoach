import { ComponentRef, ReactNode, Ref } from "react";
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  StyleSheet,
} from "react-native";

import { useAppTheme } from "../contexts/ThemeContext";
import { hapticSelection } from "../utils/haptics";

export function Page({
  children,
  scrollRef,
  fullScreen = false,
  footer,
}: {
  children: ReactNode;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  fullScreen?: boolean;
  footer?: ReactNode;
}) {
  const { colors } = useAppTheme();
  const content = (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!fullScreen}
      style={{ flex: 1 }}
      contentContainerStyle={[s.page, { backgroundColor: colors.background }, fullScreen && { padding: 0, gap: 0 }]}
    >
      {children}
    </ScrollView>
  );
  if (!footer) return content;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {content}
      <View style={[s.stickyFooter, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {footer}
      </View>
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[s.title, { color: colors.text }]}>
      {children}
    </Text>
  );
}

export function Label({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return <Text maxFontSizeMultiplier={1.4} style={[s.label, { color: colors.text }]}>{children}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        s.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  haptics = true,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: {
    selected?: boolean;
    checked?: boolean | "mixed";
    busy?: boolean;
    expanded?: boolean;
  };
  haptics?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        ...accessibilityState,
        disabled,
      }}
      disabled={disabled}
      onPress={() => {
        if (haptics) hapticSelection();
        onPress();
      }}
      activeOpacity={0.78}
      style={[
        s.button,
        {
          backgroundColor: secondary ? colors.secondaryButton : colors.primary,
        },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text maxFontSizeMultiplier={1.3} style={[s.buttonText, { color: secondary ? colors.text : "#FFFFFF" }]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export function Field({
  label,
  value,
  onChange,
  multiline = false,
  numeric = false,
  decimal = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  numeric?: boolean;
  decimal?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View>
      <Label>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        maxFontSizeMultiplier={1.4}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        keyboardType={decimal ? "decimal-pad" : numeric ? "number-pad" : "default"}
        style={[
          s.input,
          {
            color: colors.text,
            backgroundColor: colors.input,
            borderColor: colors.border,
          },
          multiline && { minHeight: 85, textAlignVertical: "top" },
        ]}
        placeholderTextColor={colors.secondaryText}
      />
    </View>
  );
}

export const s = StyleSheet.create({
  page: { padding: 20, paddingBottom: 50, gap: 12, flexGrow: 1 },
  stickyFooter: { padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 25, fontWeight: "900" },
  label: { fontSize: 16, lineHeight: 23 },
  card: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  button: {
    minHeight: 48,
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontWeight: "bold", fontSize: 15 },
  input: {
    minHeight: 48,
    borderRadius: 8,
    padding: 12,
    marginTop: 5,
    borderWidth: 1,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
