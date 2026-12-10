import { router, Stack, usePathname } from "expo-router";
import { useEffect } from "react";
import { Platform, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import BottomNav from "../components/BottomNav";
import QuickAdd from "../components/QuickAdd";
import * as Notifications from "expo-notifications";
import { ThemeProvider, useAppTheme } from "../contexts/ThemeContext";
import ErrorBoundary from "../components/ErrorBoundary";
import AppLockGate from "../components/AppLockGate";
import { installGlobalHandlers, logError } from "../utils/errorLog";
import { runAutoBackup } from "../utils/autoBackup";
import { TimerProvider, useTimer } from "../contexts/TimerContext";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function RootStack() {
  const { colors } = useAppTheme();
  const { schedule, running, position } = useTimer();
  const pathname = usePathname();
  const { width, height } = useWindowDimensions();
  const immersiveTimer = pathname === "/timer" && width > height && schedule.length > 0;
  const seconds = position.seconds;

  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (typeof data?.bookingId === "string") router.push({ pathname: "/bookings", params: { id: data.bookingId } });
      else if (typeof data?.classId === "string") router.push({ pathname: "/classes", params: { id: data.classId } });
      else router.push("/");
    });
    return () => subscription.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.text,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerShown: false,
        }}
      />

      <Stack.Screen
        name="combos"
        options={{
          title: "Combo Builder",
        }}
      />

      <Stack.Screen
        name="timer"
        options={{
          title: "Round Timer",
        }}
      />

      <Stack.Screen
        name="bookings"
        options={{
          title: "Training Schedule",
        }}
      />

      <Stack.Screen
        name="students"
        options={{
          title: "Students",
        }}
      />

      <Stack.Screen
        name="classes"
        options={{
          title: "Class Planner",
        }}
      />
      <Stack.Screen name="journal" options={{title:"Training Journal"}} />
      <Stack.Screen name="history" options={{title:"Session History"}} />
      <Stack.Screen name="settings" options={{title:"Settings"}} />
      <Stack.Screen name="training" options={{title:"Training"}} />
      <Stack.Screen name="drills" options={{title:"Drill Library"}} />
      <Stack.Screen name="padwork" options={{title:"Pad Work"}} />
      <Stack.Screen name="progress" options={{title:"Progress Tracker"}} />
      <Stack.Screen name="analytics" options={{title:"Analytics"}} />
      <Stack.Screen name="search" options={{title:"Search"}} />
      <Stack.Screen name="packages" options={{title:"PT Packages"}} />
      <Stack.Screen name="plans" options={{title:"Training Plans"}} />
      <Stack.Screen name="coaches" options={{title:"Coaches"}} />
      <Stack.Screen name="gradings" options={{title:"Gradings"}} />
    </Stack>
    {!immersiveTimer && <BottomNav />}
    {!immersiveTimer && <QuickAdd />}
    {pathname === "/" && running && position.phase && (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Open active timer"
        onPress={() => router.navigate("/timer")}
        style={{ position: "absolute", bottom: 155, left: 20, backgroundColor: position.phase.rest ? "#991B1B" : "#166534", borderRadius: 12, padding: 14, elevation: 8 }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "bold" }}>
          {position.phase.rest ? "REST" : `ROUND ${position.phase.round}`}{"  "}
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
        </Text>
      </TouchableOpacity>
    )}
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    installGlobalHandlers();
    runAutoBackup().catch((e) => logError(e, "auto-backup"));
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <TimerProvider>
          <AppLockGate>
            <RootStack />
          </AppLockGate>
        </TimerProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}