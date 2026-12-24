import { ComponentRef, ReactNode, Ref, useState } from "react";
import {
  ScrollView,
  Text,
  TextInput,
  RefreshControl,
  TouchableOpacity,
  View,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useAppTheme } from "../contexts/ThemeContext";
import { hapticSelection } from "../utils/haptics";

export function Page({
  children,
  scrollRef,
  fullScreen = false,
  footer,
  refreshing = false,
  onRefresh,
}: {
  children: ReactNode;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  fullScreen?: boolean;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { colors } = useAppTheme();
  const content = (
    <ScrollView
      ref={scrollRef}
      refreshControl={onRefresh ? (
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      ) : undefined}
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

export type StatusTone = "success" | "warning" | "upcoming" | "muted";

export function StatusBadge({
  children,
  tone,
}: {
  children: ReactNode;
  tone: StatusTone;
}) {
  const { colors } = useAppTheme();
  const color =
    tone === "success"
      ? colors.success
      : tone === "warning"
        ? colors.warning
        : tone === "upcoming"
          ? colors.accentText
          : colors.secondaryText;
  return (
    <Text
      accessibilityRole="text"
      style={[
        s.statusBadge,
        { color, backgroundColor: `${color}20`, borderColor: `${color}35` },
      ]}
    >
      {children}
    </Text>
  );
}

export function Card({ children, flat = false }: { children: ReactNode; flat?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        s.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        flat && s.flatCard,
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
  compact = false,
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
  compact?: boolean;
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
        compact && s.compactButton,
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
  required = false,
  helper,
  error,
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  numeric?: boolean;
  decimal?: boolean;
  required?: boolean;
  helper?: string;
  error?: string;
  secureTextEntry?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View>
      <View style={s.labelRow}>
        <Label>{label}</Label>
        {required && <Text style={[s.required, { color: colors.accentText }]}>Required</Text>}
      </View>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={[helper, error].filter(Boolean).join(" ") || undefined}
        accessibilityState={{ disabled: false }}
        maxFontSizeMultiplier={1.4}
        value={value}
        secureTextEntry={secureTextEntry}
        autoCapitalize={secureTextEntry ? "none" : "sentences"}
        autoCorrect={!secureTextEntry}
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
          error && { borderColor: colors.accentText },
        ]}
        placeholderTextColor={colors.secondaryText}
      />
      {error ? (
        <Text accessibilityRole="alert" style={[s.fieldMessage, { color: colors.accentText }]}>
          {error}
        </Text>
      ) : helper ? (
        <Text style={[s.fieldMessage, { color: colors.secondaryText }]}>{helper}</Text>
      ) : null}
    </View>
  );
}

export function FormSection({
  title,
  description,
  children,
  collapsedSummary,
  defaultOpen = true,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  collapsedSummary?: string;
  defaultOpen?: boolean;
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(defaultOpen);
  const collapsible = collapsedSummary !== undefined;
  const content = (
    <>
      {description && <Text style={[s.sectionDescription, { color: colors.secondaryText }]}>{description}</Text>}
      <View style={s.sectionContent}>{children}</View>
    </>
  );
  return (
    <View style={[s.formSection, { borderColor: colors.border }]}>
      {collapsible ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${open ? "Collapse" : "Expand"} ${title}`}
          onPress={() => setOpen(current => !current)}
          style={s.sectionToggle}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.sectionTitle, { color: colors.text }]}>{title}</Text>
            {!open && collapsedSummary && (
              <Text numberOfLines={1} style={[s.sectionSummary, { color: colors.secondaryText }]}>
                {collapsedSummary}
              </Text>
            )}
          </View>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={colors.secondaryText} />
        </TouchableOpacity>
      ) : (
        <View style={s.sectionHeading}>
          <Text style={[s.sectionTitle, { color: colors.text }]}>{title}</Text>
        </View>
      )}
      {(!collapsible || open) && content}
    </View>
  );
}

export function ChoiceChip({
  title,
  selected,
  onPress,
  disabled = false,
}: {
  title: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.choiceChip,
        {
          backgroundColor: selected ? colors.primary : colors.secondaryButton,
          borderColor: selected ? colors.primary : colors.border,
        },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text style={[s.choiceChipText, { color: selected ? "#FFFFFF" : colors.text }]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export function FormSummary({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={[s.formSummary, { backgroundColor: colors.input, borderColor: colors.border }]}>
      <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
      <Text style={[s.formSummaryText, { color: colors.secondaryText }]}>{children}</Text>
    </View>
  );
}

export function FieldError({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.fieldError, { color: colors.accentText }]}>
      {children}
    </Text>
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
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
    fontSize: 12,
    fontWeight: "800",
  },
  flatCard: {
    backgroundColor: "transparent",
    borderWidth: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: 0,
    paddingHorizontal: 0,
  },
  button: {
    minHeight: 48,
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontWeight: "bold", fontSize: 15 },
  compactButton: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 11 },
  input: {
    minHeight: 48,
    borderRadius: 8,
    padding: 12,
    marginTop: 4,
    borderWidth: 1,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  required: { fontSize: 11, fontWeight: "700" },
  fieldMessage: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  formSection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, gap: 8 },
  sectionHeading: { paddingBottom: 2 },
  sectionToggle: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: "900", textTransform: "uppercase", letterSpacing: 0.8 },
  sectionSummary: { fontSize: 12 },
  sectionDescription: { fontSize: 13, lineHeight: 18 },
  sectionContent: { gap: 14 },
  choiceChip: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 19,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceChipText: { fontSize: 13, fontWeight: "700" },
  formSummary: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  formSummaryText: { flex: 1, fontSize: 12, lineHeight: 17 },
  fieldError: { fontSize: 14, lineHeight: 20 },
});
