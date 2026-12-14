import { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "../contexts/ThemeContext";
import { Button } from "./CoachUI";

export default function AsyncState({
  loading,
  error,
  empty,
  children,
  onRetry,
  loadingLabel = "Loading…",
}: {
  loading: boolean;
  error?: string;
  empty?: boolean;
  children: ReactNode;
  onRetry?: () => void;
  loadingLabel?: string;
}) {
  const { colors } = useAppTheme();

  if (loading) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.state}>
        <ActivityIndicator color={colors.primary} />
        <Text style={{ color: colors.secondaryText }}>{loadingLabel}</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View accessibilityRole="alert" style={[styles.state, styles.message]}>
        <Text style={[styles.error, { color: colors.accentText }]}>{error}</Text>
        {onRetry && <Button title="Try again" secondary compact onPress={onRetry} />}
      </View>
    );
  }

  return empty ? (
    <View style={styles.state}>
      {children}
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  state: {
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  message: { paddingVertical: 12 },
  error: { textAlign: "center", lineHeight: 20 },
});
