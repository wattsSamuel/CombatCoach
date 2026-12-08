import { Text, View } from "react-native";

import { useAppTheme } from "../contexts/ThemeContext";
import { Entry } from "../repositories/records";
import { OptionPicker } from "./TimePickers";

export default function CoachPicker({
  coaches,
  error,
  value,
  onChange,
}: {
  coaches: Entry[];
  error: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { colors } = useAppTheme();
  const names = Array.from(new Set(coaches.map((coach) => coach.fields.name?.trim()).filter(Boolean)));
  const options = [
    { label: "No coach selected", value: "" },
    ...names.map((name) => ({ label: name, value: name })),
    ...(value && !names.includes(value) ? [{ label: `${value} (no longer available)`, value }] : []),
  ];

  return (
    <View>
      <OptionPicker
        label="Coach (optional)"
        title="Select a coach"
        placeholder="No coach selected"
        value={value}
        options={options}
        onChange={onChange}
      />
      {names.length === 0 && !error && (
        <Text style={{ color: colors.secondaryText }}>Add coaches in Coach View to select one.</Text>
      )}
      {error !== "" && (
        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
          Saved coaches unavailable: {error}
        </Text>
      )}
    </View>
  );
}
