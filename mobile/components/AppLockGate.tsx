import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { usePathname } from "expo-router";

import { Button } from "./CoachUI";
import { useAppTheme } from "../contexts/ThemeContext";
import { list } from "../repositories/records";
import { isLockOn, shouldRelock } from "../utils/appLock";
import { logError } from "../utils/errorLog";

async function isAppLockEnabled() {
  const rows = await list("settings");
  return isLockOn((rows.find((row) => row.id === "timer-defaults") ?? rows[0])?.fields);
}

export default function AppLockGate({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  const [state, setState] = useState<"loading" | "locked" | "open">(Platform.OS === "web" ? "open" : "loading");
  const [failed, setFailed] = useState(false);
  const backgroundedAt = useRef<number>(undefined);

  const unlock = useCallback(async () => {
    setFailed(false);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Coach Tracker",
        fallbackLabel: "Use passcode",
      });
      if (result.success) setState("open");
      else setFailed(true);
    } catch (cause) {
      logError(cause, "app-lock");
      setState("open");
    }
  }, []);

  const check = useCallback(async () => {
    try {
      if (await isAppLockEnabled()) {
        setState("locked");
        await unlock();
        return;
      }
    } catch (cause) {
      logError(cause, "app-lock");
    }
    setState("open");
  }, [unlock]);

  const pathname = usePathname();
  const onTimerScreen = useRef(false);
  useEffect(() => {
    onTimerScreen.current = pathname === "/timer";
  }, [pathname]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    void Promise.resolve().then(check);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") {
        backgroundedAt.current = Date.now();
      } else if (next === "active") {
        const since = backgroundedAt.current;
        backgroundedAt.current = undefined;
        if (!onTimerScreen.current && shouldRelock(since, Date.now())) void check();
      }
    });
    return () => subscription.remove();
  }, [check]);

  if (state === "loading") {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  // The app stays mounted under the lock screen so a running timer keeps its state.
  return (
    <View style={{ flex: 1 }}>
      {children}
      {state === "locked" && (
        <View
          accessibilityViewIsModal
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.background,
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            gap: 16,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 24, fontWeight: "bold" }}>Coach Tracker is locked</Text>
          {failed && (
            <Text style={{ color: colors.secondaryText, textAlign: "center" }}>
              Authentication did not complete. Try again.
            </Text>
          )}
          <Button title="Unlock" onPress={() => void unlock()} />
        </View>
      )}
    </View>
  );
}
