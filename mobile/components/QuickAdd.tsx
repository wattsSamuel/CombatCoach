import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ToolRoute } from "../constants/tools";
import { useAppTheme } from "../contexts/ThemeContext";
import { useKeyboardVisible } from "../hooks/use-keyboard-visible";
import { hapticLight, hapticSelection } from "../utils/haptics";
import { useReducedMotion } from "../hooks/use-reduced-motion";

const actions: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: ToolRoute;
  create?: boolean;
}[] = [
  { label: "New PT booking", icon: "calendar-outline", route: "/bookings", create: true },
  { label: "New student", icon: "person-add-outline", route: "/students", create: true },
  { label: "New drill", icon: "library-outline", route: "/drills", create: true },
  { label: "Build a combination", icon: "flash-outline", route: "/combos" },
  { label: "Start a timer", icon: "stopwatch-outline", route: "/timer" },
  { label: "Plan a class", icon: "clipboard-outline", route: "/classes", create: true },
  { label: "Add a PT package", icon: "card-outline", route: "/packages", create: true },
];

export default function QuickAdd() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const keyboardVisible = useKeyboardVisible();
  const reducedMotion = useReducedMotion();

  if (pathname === "/timer" || keyboardVisible) return null;

  const choose = (action: typeof actions[number]) => {
    hapticLight();
    setOpen(false);
    router.push(
      action.create
        ? { pathname: action.route, params: { create: "true" } }
        : action.route
    );
  };

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Quick add"
        activeOpacity={0.85}
        onPress={() => {
          hapticSelection();
          setOpen(true);
        }}
        style={[styles.fab, { backgroundColor: colors.primary, bottom: 116 + Math.max(insets.bottom, 8) }]}
      >
        <Ionicons name="add" size={30} color="#FFFFFF" />
      </TouchableOpacity>

      <Modal transparent animationType={reducedMotion ? "none" : "fade"} visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityLabel="Close quick add"
          style={styles.backdrop}
          onPress={() => {
            hapticSelection();
            setOpen(false);
          }}
        >
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
              },
            ]}
          >
            <Text style={[styles.heading, { color: colors.text }]}>Quick add</Text>
            {actions.map((action) => (
              <TouchableOpacity
                key={action.label}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                activeOpacity={0.75}
                onPress={() => choose(action)}
                style={[styles.action, { backgroundColor: colors.background }]}
              >
                <Ionicons name={action.icon} size={22} color={colors.accentText} />
                <Text style={[styles.actionText, { color: colors.text }]}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 10 },
  heading: { fontSize: 18, fontWeight: "900", marginBottom: 4 },
  action: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 14, padding: 14, minHeight: 56 },
  actionText: { fontSize: 16, fontWeight: "700" },
});
