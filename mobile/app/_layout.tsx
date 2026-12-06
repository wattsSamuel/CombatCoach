import { Stack } from "expo-router";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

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

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: "#0D0D0D",
        },
        headerTintColor: "#FFFFFF",
        contentStyle: {
          backgroundColor: "#0D0D0D",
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
          title: "PT Bookings",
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
      <Stack.Screen name="coaches" options={{title:"Coaches"}} />
      <Stack.Screen name="settings" options={{title:"Settings"}} />
    </Stack>
  );
}