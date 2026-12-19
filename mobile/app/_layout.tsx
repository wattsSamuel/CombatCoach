import { router, Stack, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, PanResponder, Platform, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import BottomNav from "../components/BottomNav";
import QuickAdd from "../components/QuickAdd";
import * as Notifications from "expo-notifications";
import { ThemeProvider, useAppTheme } from "../contexts/ThemeContext";
import ErrorBoundary from "../components/ErrorBoundary";
import AppLockGate from "../components/AppLockGate";
import { installGlobalHandlers, logError } from "../utils/errorLog";
import { runAutoBackup } from "../utils/autoBackup";
import { TimerProvider, useTimer } from "../contexts/TimerContext";
import { FeedbackProvider } from "../contexts/FeedbackContext";
import WelcomeTutorial from "../components/WelcomeTutorial";
import { notificationRoute } from "../utils/navigation";
import { CloudSyncProvider } from "../contexts/CloudSyncContext";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const timerCue = notification.request.content.data?.timerId === "active-round-timer";
      return {
        shouldShowBanner: !timerCue,
        shouldShowList: !timerCue,
        shouldPlaySound: !timerCue,
        shouldSetBadge: false,
      };
    },
  });
}

function DraggableTimerOverlay({
  width,
  height,
  round,
  rest,
  seconds,
}: {
  width: number;
  height: number;
  round: number;
  rest: boolean;
  seconds: number;
}) {
  const [drag] = useState(() => {
    const size = { width: Math.min(190, width - 24), height: 52 };
    let point = { x: 20, y: Math.max(12, height - 210) };
    let dragOrigin = point;
    const position = new Animated.ValueXY(point);
    const clamp = (x: number, y: number) => ({
      x: Math.max(12, Math.min(x, width - size.width - 12)),
      y: Math.max(12, Math.min(y, height - size.height - 12)),
    });
    const panResponder = PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        dragOrigin = point;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gesture) => {
        point = clamp(dragOrigin.x + gesture.dx, dragOrigin.y + gesture.dy);
        position.setValue(point);
      },
      onPanResponderRelease: () => {
        position.setValue(point);
      },
      onPanResponderTerminate: () => {
        position.setValue(point);
      },
    });
    return { size, position, panResponder };
  });

  return (
    <Animated.View
      {...drag.panResponder.panHandlers}
      style={{
        position: "absolute",
        width: drag.size.width,
        height: drag.size.height,
        elevation: 8,
        zIndex: 1000,
        transform: drag.position.getTranslateTransform(),
      }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Open active timer"
        accessibilityHint="Tap to open, or drag to move."
        onPress={() => router.navigate("/timer")}
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: rest ? "#991B1B" : "#166534",
          borderRadius: 12,
        }}
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "bold" }}>
          {rest ? "REST" : `ROUND ${round}`}{"  "}
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

function RootStack() {
  const { colors } = useAppTheme();
  const { schedule, running, position } = useTimer();
  const pathname = usePathname();
  const publicBookingPage = Platform.OS === "web" && pathname === "/booking-request";
  const { width, height } = useWindowDimensions();
  const immersiveTimer = pathname === "/timer" && width > height && schedule.length > 0;
  const seconds = position.seconds;

  useEffect(() => {
    if (Platform.OS === "web") return;
    const handled = new Set<string>();
    const openResponse = (response: Notifications.NotificationResponse) => {
      const identifier = response.notification.request.identifier;
      if (handled.has(identifier)) return;
      handled.add(identifier);
      router.push(notificationRoute(response.notification.request.content.data ?? {}));
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(openResponse);
    if (typeof Notifications.getLastNotificationResponseAsync === "function") {
      void Notifications.getLastNotificationResponseAsync()
        .then(response => {
          if (response) openResponse(response);
        });
    }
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
        name="booking-request"
        options={{ title: "Book a Coaching Session", headerShown: !publicBookingPage }}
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
      <Stack.Screen name="auth/callback" options={{headerShown:false}} />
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
    {!immersiveTimer && !publicBookingPage && <BottomNav />}
    {!immersiveTimer && !publicBookingPage && <QuickAdd />}
    {pathname === "/" && running && position.phase && (
      <DraggableTimerOverlay
        key={`${width}x${height}`}
        width={width}
        height={height}
        round={position.phase.round}
        rest={position.phase.rest}
        seconds={seconds}
      />
    )}
    {!publicBookingPage && <WelcomeTutorial />}
    </View>
  );
}

export default function RootLayout() {
  const pathname = usePathname();
  useEffect(() => {
    installGlobalHandlers();
    if (Platform.OS === "web" && pathname === "/booking-request") return;
    runAutoBackup().catch((e) => logError(e, "auto-backup"));
  }, [pathname]);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <FeedbackProvider>
          <TimerProvider>
            <AppLockGate>
              <CloudSyncProvider>
                <RootStack />
              </CloudSyncProvider>
            </AppLockGate>
          </TimerProvider>
        </FeedbackProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}