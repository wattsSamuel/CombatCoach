import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";

import { isCoachOnlyRoute, Tool } from "../constants/tools";
import { useCoachView } from "../contexts/CoachViewContext";
import { useAppTheme } from "../contexts/ThemeContext";

export default function ToolGrid({
  tools,
  compact = false,
}: {
  tools: readonly Tool[];
  compact?: boolean;
}) {
  const { colors } = useAppTheme();
  const { coachViewMode } = useCoachView();
  const visibleTools = tools.filter((tool) => coachViewMode || !isCoachOnlyRoute(tool.route));
  const rows = Array.from({ length: Math.ceil(visibleTools.length / 2) }, (_, row) =>
    visibleTools.slice(row * 2, row * 2 + 2)
  );

  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0].title} style={styles.row}>
          {row.map((tool) => (
            <TouchableOpacity
              key={tool.title}
              accessibilityRole="button"
              accessibilityLabel={`Open ${tool.title}`}
              activeOpacity={0.78}
              onPress={() => router.push(tool.route)}
              style={[
                styles.card,
                compact && styles.cardCompact,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.top}>
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: colors.background },
                  ]}
                >
                  <Ionicons
                    name={tool.icon}
                    size={compact ? 20 : 24}
                    color={colors.accentText}
                  />
                </View>
                <Ionicons
                  name="arrow-forward"
                  size={18}
                  color={colors.accentText}
                />
              </View>
              <Text style={[styles.title, { color: colors.text }]}>
                {tool.title}
              </Text>
              <Text
                style={[styles.description, { color: colors.secondaryText }]}
                numberOfLines={2}
              >
                {tool.description}
              </Text>
            </TouchableOpacity>
          ))}
          {row.length === 1 && <View style={styles.placeholder} />}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 12 },
  row: { flexDirection: "row", gap: 12 },
  card: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    minHeight: 140,
    borderWidth: 1,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  cardCompact: { minHeight: 116 },
  placeholder: { flex: 1 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 15, fontWeight: "800" },
  description: { fontSize: 12, lineHeight: 17, marginTop: 4 },
});
