import { ScrollView, StyleSheet, Text, View } from "react-native";

import ToolGrid from "../components/ToolGrid";
import { Tool, primaryTools, secondaryTools } from "../constants/tools";
import { useAppTheme } from "../contexts/ThemeContext";

const trainingRoutes: readonly Tool["route"][] = [
  "/combos",
  "/timer",
  "/classes",
  "/drills",
  "/padwork",
  "/history",
  "/progress",
  "/journal",
];

const trainingTools: readonly Tool[] = [...primaryTools, ...secondaryTools].filter(
  (tool) => trainingRoutes.includes(tool.route)
);

export default function TrainingScreen() {
  const { colors } = useAppTheme();

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View>
        <Text style={[styles.eyebrow, { color: colors.accentText }]}>TRAINING HUB</Text>
        <Text style={[styles.title, { color: colors.text }]}>Build, plan and run sessions</Text>
      </View>
      <ToolGrid tools={trainingTools} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 18 },
  eyebrow: { fontSize: 11, fontWeight: "bold", letterSpacing: 1.4 },
  title: { fontSize: 24, fontWeight: "900", marginTop: 2 },
});
