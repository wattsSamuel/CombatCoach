import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../contexts/ThemeContext";
import { useKeyboardVisible } from "../hooks/use-keyboard-visible";
import { hapticSelection } from "../utils/haptics";

type Tab = {
  label: string;
  route: "/" | "/bookings" | "/students" | "/training" | "/settings";
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  // Routes that belong to this section keep its tab highlighted.
  matches: string[];
};

const tabs: Tab[] = [
  { label: "Home", route: "/", icon: "home-outline", activeIcon: "home", matches: ["/"] },
  { label: "Schedule", route: "/bookings", icon: "calendar-outline", activeIcon: "calendar", matches: ["/bookings"] },
  { label: "Students", route: "/students", icon: "people-outline", activeIcon: "people", matches: ["/students"] },
  {
    label: "Training",
    route: "/training",
    icon: "barbell-outline",
    activeIcon: "barbell",
    matches: ["/training", "/combos", "/timer", "/classes", "/journal", "/history", "/drills", "/padwork", "/progress", "/analytics"],
  },
  { label: "Profile", route: "/settings", icon: "person-outline", activeIcon: "person", matches: ["/settings", "/coaches"] },
];

export default function BottomNav() {
  const { colors } = useAppTheme();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();

  if (keyboardVisible) return null;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {tabs.map((tab) => {
        const active = tab.matches.includes(pathname);
        const tint = active ? colors.accentText : colors.secondaryText;
        return (
          <TouchableOpacity
            key={tab.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            activeOpacity={0.7}
            onPress={() => {
              if (!active) {
                hapticSelection();
                router.navigate(tab.route);
              }
            }}
            style={styles.tab}
          >
            <Ionicons name={active ? tab.activeIcon : tab.icon} size={22} color={tint} />
            <Text style={[styles.label, { color: tint }, active && styles.labelActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    elevation: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingVertical: 2,
    minHeight: 44,
  },
  label: { fontSize: 11, fontWeight: "600" },
  labelActive: { fontWeight: "800" },
});
