import { router, Stack } from "expo-router";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import BottomNav from "../components/BottomNav";
import QuickAdd from "../components/QuickAdd";
import * as Notifications from "expo-notifications";
import { ThemeProvider, useAppTheme } from "../contexts/ThemeContext";
import { CoachViewProvider, useCoachView } from "../contexts/CoachViewContext";
import ViewSwitcher from "../components/ViewSwitcher";
import ErrorBoundary from "../components/ErrorBoundary";
import AppLockGate from "../components/AppLockGate";
import { installGlobalHandlers, logError } from "../utils/errorLog";
import { runAutoBackup } from "../utils/autoBackup";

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
  const { coachViewMode } = useCoachView();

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
      <Stack.Protected guard={coachViewMode}>
        <Stack.Screen name="coaches" options={{title:"Coaches"}} />
        <Stack.Screen name="gradings" options={{title:"Gradings"}} />
      </Stack.Protected>
    </Stack>
    <ViewSwitcher />
    <BottomNav />
    <QuickAdd />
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
        <CoachViewProvider>
          <AppLockGate>
            <RootStack />
          </AppLockGate>
        </CoachViewProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}