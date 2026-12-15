import { useEffect, useRef } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCloudSync } from "../../contexts/cloudSyncState";

export default function CloudAuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const cloud = useCloudSync();
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !cloud) return;
    started.current = true;
    if (!code) {
      router.replace("/settings");
      return;
    }
    void cloud.completeLink(code).then(
      () => router.replace("/settings"),
      () => router.replace("/settings"),
    );
  }, [cloud, code]);
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
      <ActivityIndicator />
      <Text>Completing sign-in…</Text>
    </View>
  );
}
