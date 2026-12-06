import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from "react-native";

import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useCallback, useMemo, useState } from "react";
import { Entry, list } from "../repositories/records";
import { nextUpcomingBooking } from "../utils/bookingSchedule";

const features = [
  {
    title: "Combo Builder",
    description: "Create and save combinations",
    icon: "🥊",
    route: "/combos",
  },
  {
    title: "Round Timer",
    description: "Rounds, rest and intervals",
    icon: "⏱",
    route: "/timer",
  },
  {
    title: "Students",
    description: "Manage training groups",
    icon: "👥",
    route: "/students",
  },
  {
    title: "Class Planner",
    description: "Organise sessions and drills",
    icon: "📋",
    route: "/classes",
  },
  {
    title: "PT Bookings",
    description: "Book clients and view your calendar",
    icon: "📅",
    route: "/bookings",
  },
  {
    title: "Training Journal",
    description: "Record training notes",
    icon: "📓",
    route: "/journal",
  },
  {
    title: "Session History",
    description: "Review previous sessions",
    icon: "📊",
    route: "/history",
  },
  { title: "Coaches", description: "Manage coaching team", icon: "🥋", route: "/coaches" },
  { title: "Settings", description: "Timer defaults and data export", icon: "⚙", route: "/settings" },
] as const;

export default function HomeScreen() {
  const [bookings, setBookings] = useState<Entry[]>();
  const [bookingError, setBookingError] = useState("");
  const [currentTime, setCurrentTime] = useState(Date.now);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const refreshCurrentTime = () => setCurrentTime(Date.now());
      refreshCurrentTime();
      const refreshInterval = setInterval(refreshCurrentTime, 60_000);

      void list("bookings")
        .then((rows) => {
          if (active) {
            setBookings(rows);
            setBookingError("");
          }
        })
        .catch((error) => {
          if (active) {
            setBookings(undefined);
            setBookingError(String(error));
          }
        });

      return () => {
        active = false;
        clearInterval(refreshInterval);
      };
    }, [])
  );

  const todayBookings = useMemo(() => {
    const now = new Date(currentTime);
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    return (bookings ?? [])
      .filter((booking) => booking.fields.date === today)
      .sort((left, right) =>
        (left.fields.time ?? "").localeCompare(right.fields.time ?? "")
      );
  }, [bookings, currentTime]);

  const nextBooking = useMemo(
    () => nextUpcomingBooking(bookings ?? [], currentTime),
    [bookings, currentTime]
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>COMBAT COACH</Text>

        <Text style={styles.title}>COACH TRACKER</Text>

        <Text style={styles.tagline}>
          TRAIN · COACH · IMPROVE
        </Text>

        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => router.push("/bookings")}
          style={styles.notification}
        >
          <Text style={styles.notificationTitle}>
            {bookingError
              ? "Unable to load today's PT sessions"
              : bookings === undefined
                ? "Checking today's PT sessions…"
                : todayBookings.length === 0
                  ? "No PT sessions today"
                  : `PT sessions today (${todayBookings.length})`}
          </Text>
          {bookingError ? (
            <Text style={styles.notificationDescription}>{bookingError}</Text>
          ) : todayBookings.length > 0 ? (
            todayBookings.map((booking) => (
              <Text key={booking.id} style={styles.notificationDescription}>
                {booking.fields.time} · {booking.fields.client}
              </Text>
            ))
          ) : bookings !== undefined ? (
            <Text style={styles.notificationDescription}>
              {nextBooking
                ? `Next PT session: ${nextBooking.fields.date} · ${nextBooking.fields.time} · ${nextBooking.fields.client}`
                : "No upcoming PT sessions"}
            </Text>
          ) : null}
        </TouchableOpacity>

        {Array.from({ length: Math.ceil(features.length / 2) }, (_, row) => (
          <View key={row} style={styles.cardRow}>
            {features.slice(row * 2, row * 2 + 2).map((feature) => (
              <TouchableOpacity
                key={feature.title}
                style={styles.card}
                onPress={() => router.push(feature.route)}
              >
                <View style={styles.cardTop}>
                  <Text style={styles.icon}>{feature.icon}</Text>
                  <Text style={styles.arrow}>›</Text>
                </View>
                <View style={styles.cardContent}>
                  <Text style={styles.cardTitle}>{feature.title}</Text>
                  <Text style={styles.description} numberOfLines={2}>
                    {feature.description}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
            {features.slice(row * 2, row * 2 + 2).length === 1 && (
              <View style={styles.cardPlaceholder} />
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D0D0D",
  },
  content: {
    padding: 16,
  },
  heading: {
    color: "#DC2626",
    fontSize: 38,
    fontWeight: "900",
    textAlign: "center",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
    textAlign: "center",
  },
  tagline: {
    color: "#A1A1AA",
    letterSpacing: 3,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 20,
  },
  notification: {
    backgroundColor: "#1A1A1A",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: "#DC2626",
  },
  notificationTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  notificationDescription: {
    color: "#A1A1AA",
    marginTop: 6,
  },
  cardRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  card: {
    flex: 1,
    backgroundColor: "#1A1A1A",
    borderRadius: 12,
    padding: 14,
    minHeight: 140,
    borderLeftWidth: 4,
    borderLeftColor: "#DC2626",
  },
  cardPlaceholder: {
    flex: 1,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  icon: {
    fontSize: 22,
  },
  cardContent: {
    flex: 1,
    justifyContent: "center",
  },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  description: {
    color: "#A1A1AA",
    marginTop: 4,
    fontSize: 12,
  },
  arrow: {
    color: "#DC2626",
    fontSize: 24,
  },
});