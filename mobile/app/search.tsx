import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";

import { ToolRoute } from "../constants/tools";
import { useAppTheme } from "../contexts/ThemeContext";
import { getCombos } from "../repositories/comboRepository";
import { Entry, Kind, list } from "../repositories/records";

type Result = {
  key: string;
  group: string;
  title: string;
  subtitle: string;
  route: ToolRoute;
  recordId?: string;
  icon: keyof typeof Ionicons.glyphMap;
  haystack: string;
};

const sources: {
  kind: Kind;
  group: string;
  route: ToolRoute;
  icon: keyof typeof Ionicons.glyphMap;
  title: (entry: Entry) => string;
  subtitle: (entry: Entry) => string;
}[] = [
  { kind: "students", group: "Students", route: "/students", icon: "people-outline", title: (e) => e.fields.name ?? "Student", subtitle: (e) => [e.fields.status, e.fields.group, e.fields.level].filter(Boolean).join(" · ") },
  { kind: "classes", group: "Sessions", route: "/classes", icon: "clipboard-outline", title: (e) => e.fields.name ?? "Class", subtitle: (e) => `Class · ${e.fields.date ?? ""} ${e.fields.startTime ?? ""}`.trim() },
  { kind: "bookings", group: "Sessions", route: "/bookings", icon: "calendar-outline", title: (e) => e.fields.client ?? "PT session", subtitle: (e) => `PT · ${e.fields.date ?? ""} ${e.fields.time ?? ""}`.trim() },
  { kind: "history", group: "Sessions", route: "/history", icon: "time-outline", title: (e) => e.fields.name ?? "Session", subtitle: (e) => `History · ${e.fields.date?.slice(0, 10) ?? ""}` },
  { kind: "drills", group: "Drills", route: "/drills", icon: "library-outline", title: (e) => e.fields.name ?? "Drill", subtitle: (e) => e.fields.category ?? "Drill" },
  { kind: "packages", group: "Students", route: "/packages", icon: "card-outline", title: (e) => e.fields.student ?? "Package", subtitle: (e) => `PT package · ${e.fields.sessions ?? "?"} sessions · ${e.fields.date ?? ""}` },
  { kind: "plans", group: "Sessions", route: "/plans", icon: "map-outline", title: (e) => e.fields.name ?? "Plan", subtitle: (e) => `Plan · ${e.fields.student ?? "No student"}` },
];

export default function SearchScreen() {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([
        getCombos(),
        ...sources.map((source) => list(source.kind)),
      ])
        .then(([combos, ...lists]) => {
          if (!active) return;
          const items: Result[] = combos.map((combo) => ({
            key: `combo-${combo.id}`,
            group: "Combinations",
            title: combo.name,
            subtitle: combo.techniques.join(" – "),
            route: "/combos",
            icon: "flash-outline",
            haystack: `${combo.name} ${combo.techniques.join(" ")} ${combo.notes} ${combo.style}`.toLowerCase(),
          }));
          sources.forEach((source, index) =>
            (lists[index] as Entry[]).forEach((entry) =>
              items.push({
                key: `${source.kind}-${entry.id}`,
                group: source.group,
                title: source.title(entry),
                subtitle: source.subtitle(entry),
                route: source.route,
                recordId: entry.id,
                icon: source.icon,
                haystack: Object.values(entry.fields).join(" ").toLowerCase(),
              })
            )
          );
          setResults(items);
          setError("");
        })
        .catch((cause) => active && setError(String(cause)));
      return () => {
        active = false;
      };
    }, [])
  );

  const term = query.trim().toLowerCase();
  const matches = useMemo(
    () => term
      ? results
          .filter((item) => filter === "All" || item.group === filter)
          .filter((item) => item.haystack.includes(term))
          .slice(0, 60)
      : [],
    [filter, results, term]
  );
  const groups = Array.from(new Set(matches.map((item) => item.group)));

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.inputRow, { backgroundColor: colors.input, borderColor: colors.border }]}>
        <Ionicons name="search" size={20} color={colors.secondaryText} />
        <TextInput
          autoFocus
          accessibilityLabel="Search students, combinations, drills and sessions"
          placeholder="Search students, combos, drills, sessions"
          placeholderTextColor={colors.secondaryText}
          value={query}
          onChangeText={setQuery}
          style={[styles.input, { color: colors.text }]}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {["All", "Students", "Sessions", "Drills", "Combinations"].map(group => (
          <TouchableOpacity
            key={group}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === group }}
            onPress={() => setFilter(group)}
            style={[
              styles.filter,
              { backgroundColor: filter === group ? colors.primary : colors.secondaryButton },
            ]}
          >
            <Text style={{ color: filter === group ? "#FFFFFF" : colors.text, fontWeight: "700" }}>
              {group}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {error !== "" && <Text style={{ color: colors.accentText }}>{error}</Text>}
      {term !== "" && matches.length === 0 && error === "" && (
        <Text style={{ color: colors.secondaryText }}>No results for “{query.trim()}”.</Text>
      )}
      {term === "" && (
        <Text style={{ color: colors.secondaryText }}>
          Type to search across everything saved on this device.
        </Text>
      )}

      {groups.map((group) => (
        <View key={group} style={styles.group}>
          <Text style={[styles.groupLabel, { color: colors.secondaryText }]}>{group.toUpperCase()}</Text>
          {matches
            .filter((item) => item.group === group)
            .map((item) => (
              <TouchableOpacity
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${item.subtitle}`}
                activeOpacity={0.75}
                onPress={() =>
                  router.push({ pathname: item.route, params: item.recordId ? { id: item.recordId } : {} })
                }
                style={[styles.result, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Ionicons name={item.icon} size={22} color={colors.accentText} />
                <View style={styles.resultText}>
                  <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  {item.subtitle !== "" && (
                    <Text style={[styles.resultSub, { color: colors.secondaryText }]} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.accentText} />
              </TouchableOpacity>
            ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14 },
  input: { flex: 1, minHeight: 48, fontSize: 16 },
  filters: { gap: 8 },
  filter: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center" },
  group: { gap: 8 },
  groupLabel: { fontSize: 11, fontWeight: "bold", letterSpacing: 1.3 },
  result: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1, padding: 12, minHeight: 56 },
  resultText: { flex: 1 },
  resultTitle: { fontSize: 15, fontWeight: "700" },
  resultSub: { fontSize: 12, marginTop: 2 },
});
