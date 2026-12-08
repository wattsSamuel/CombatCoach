import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useCoachView } from "../contexts/CoachViewContext";
import { useAppTheme } from "../contexts/ThemeContext";

export default function ViewSwitcher() {
  const { colors } = useAppTheme();
  const { coachViewMode, toggleCoachView } = useCoachView();
  const current = coachViewMode ? "Coach View" : "All Data View";
  const next = coachViewMode ? "All Data View" : "Coach View";

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${current} active. Switch to ${next}`}
      onPress={toggleCoachView}
      activeOpacity={0.75}
      style={[styles.bar, { backgroundColor: colors.card, borderTopColor: colors.border }]}
    >
      <Ionicons name={coachViewMode ? "person-outline" : "people-outline"} size={18} color={colors.accentText} />
      <View style={styles.label}>
        <Text style={[styles.current, { color: colors.text }]}>{current}</Text>
      </View>
      <Text style={[styles.action, { color: colors.accentText }]}>Switch view</Text>
      <Ionicons name="swap-horizontal-outline" size={18} color={colors.accentText} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  label: { flex: 1 },
  current: { fontSize: 14, fontWeight: "800" },
  action: { fontSize: 13, fontWeight: "700" },
});
