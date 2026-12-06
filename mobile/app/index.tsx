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
import { useAppTheme } from "../contexts/ThemeContext";
import { Palette } from "../constants/colours";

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
] as const;

type ScheduleItem = {
  id: string;
  date: string;
  time?: string;
  endTime?: string;
  type: "PT" | "Class";
  title: string;
  detail?: string;
  route: "/bookings" | "/classes";
};

function formatScheduleDate(date: string) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!parts) return date;

  return new Date(
    Number(parts[1]),
    Number(parts[2]) - 1,
    Number(parts[3])
  ).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function ScheduleRow({
  item,
  today,
  colors,
  showConnector,
}: {
  item: ScheduleItem;
  today: string;
  colors: Palette;
  showConnector: boolean;
}) {
  const timeLabel = item.time
    ? `${item.time}${item.endTime ? `–${item.endTime}` : ""}`
    : "All day";
  const dateLabel = item.date === today
    ? timeLabel
    : `${formatScheduleDate(item.date)} · ${timeLabel}`;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${item.type}: ${item.title}, ${dateLabel}`}
      onPress={() => router.push(item.route)}
      activeOpacity={0.75}
      style={styles.timelineRow}
    >
      <View style={styles.timelineMarkerColumn}>
        <View style={[styles.timelineMarker, { backgroundColor: colors.primary }]} />
        {showConnector && (
          <View style={[styles.timelineConnector, { backgroundColor: colors.border }]} />
        )}
      </View>
      <View
        style={[
          styles.timelineContent,
          {
            borderBottomColor: colors.border,
            borderBottomWidth: showConnector ? StyleSheet.hairlineWidth : 0,
          },
        ]}
      >
        <View style={styles.timelineText}>
          <View style={styles.eventHeading}>
            <Text style={[styles.eventType, { color: colors.accentText }]}>
              {item.type}
            </Text>
            <Text style={[styles.eventTitle, { color: colors.text }]} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <Text style={[styles.eventDate, { color: colors.secondaryText }]}>
            {dateLabel}
          </Text>
          {item.detail ? (
            <Text style={[styles.eventDetail, { color: colors.secondaryText }]}>
              {item.detail}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.arrow, { color: colors.accentText }]}>›</Text>
      </View>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const { colors } = useAppTheme();
  const [bookings, setBookings] = useState<Entry[]>();
  const [bookingError, setBookingError] = useState("");
  const [classes, setClasses] = useState<Entry[]>();
  const [classError, setClassError] = useState("");
  const [currentTime, setCurrentTime] = useState(Date.now);
  const now = new Date(currentTime);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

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

      void list("classes")
        .then((rows) => {
          if (active) {
            setClasses(rows);
            setClassError("");
          }
        })
        .catch((error) => {
          if (active) {
            setClasses(undefined);
            setClassError(String(error));
          }
        });

      return () => {
        active = false;
        clearInterval(refreshInterval);
      };
    }, [])
  );

  const todayBookings = useMemo(() => {
    return (bookings ?? [])
      .filter((booking) => booking.fields.date === today)
      .sort((left, right) =>
        (left.fields.time ?? "").localeCompare(right.fields.time ?? "")
      );
  }, [bookings, today]);

  const nextBooking = useMemo(
    () => nextUpcomingBooking(bookings ?? [], currentTime),
    [bookings, currentTime]
  );

  const upcomingClasses = useMemo(() => {
    return (classes ?? [])
      .filter((classEntry) => {
        const date = classEntry.fields.date ?? "";
        const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
        if (!parts) return false;

        const year = Number(parts[1]);
        const month = Number(parts[2]);
        const day = Number(parts[3]);
        const parsedDate = new Date(year, month - 1, day);
        return (
          classEntry.fields.status !== "Completed" &&
          year >= 100 &&
          parsedDate.getFullYear() === year &&
          parsedDate.getMonth() === month - 1 &&
          parsedDate.getDate() === day &&
          date >= today
        );
      })
      .sort((left, right) =>
        (left.fields.date ?? "").localeCompare(right.fields.date ?? "")
      );
  }, [classes, today]);

  const scheduleItems = useMemo(() => {
    const items: ScheduleItem[] = [];
    const displayedBookings = todayBookings.length > 0
      ? todayBookings
      : nextBooking
        ? [nextBooking]
        : [];

    displayedBookings.forEach((booking) => {
      items.push({
        id: `booking-${booking.id}`,
        date: booking.fields.date ?? "",
        time: booking.fields.time,
        type: "PT",
        title: booking.fields.client || "PT session",
        route: "/bookings",
      });
    });

    upcomingClasses.forEach((classEntry) => {
      items.push({
        id: `class-${classEntry.id}`,
        date: classEntry.fields.date ?? "",
        time: classEntry.fields.startTime ?? classEntry.fields.time,
        endTime: classEntry.fields.endTime,
        type: "Class",
        title: classEntry.fields.name || "Training class",
        detail: classEntry.fields.coach ? `Coach: ${classEntry.fields.coach}` : undefined,
        route: "/classes",
      });
    });

    return items.sort((left, right) =>
      left.date.localeCompare(right.date) ||
      (left.time ?? "").localeCompare(right.time ?? "")
    );
  }, [todayBookings, nextBooking, upcomingClasses]);

  const todayItems = scheduleItems.filter((item) => item.date === today);
  const upcomingItems = scheduleItems.filter((item) => item.date !== today);
  const scheduleLoading =
    (bookings === undefined && !bookingError) ||
    (classes === undefined && !classError);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <View>
            <Text style={[styles.heading, { color: colors.accentText }]}>COMBAT COACH</Text>
            <Text style={[styles.title, { color: colors.text }]}>COACH TRACKER</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push("/settings")}
            activeOpacity={0.75}
            style={[
              styles.settingsButton,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.settingsIcon, { color: colors.text }]}>⚙</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.tagline, { color: colors.secondaryText }]}>
          Your training and coaching at a glance
        </Text>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>PLAN AHEAD</Text>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Your schedule</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="View full training schedule"
            onPress={() => router.push("/bookings")}
            activeOpacity={0.75}
          >
            <Text style={[styles.viewAll, { color: colors.accentText }]}>View full schedule ›</Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.scheduleCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {bookingError !== "" && (
            <Text style={[styles.errorText, { color: colors.accentText }]}>
              PT sessions could not load: {bookingError}
            </Text>
          )}
          {classError !== "" && (
            <Text style={[styles.errorText, { color: colors.accentText }]}>
              Classes could not load: {classError}
            </Text>
          )}

          {bookings === undefined && !bookingError && (
            <View accessible accessibilityLabel="Loading PT sessions" style={styles.skeletonGroup}>
              <View style={[styles.skeletonLine, styles.skeletonLong, { backgroundColor: colors.border }]} />
              <View style={[styles.skeletonLine, styles.skeletonShort, { backgroundColor: colors.border }]} />
            </View>
          )}
          {classes === undefined && !classError && (
            <View accessible accessibilityLabel="Loading classes" style={styles.skeletonGroup}>
              <View style={[styles.skeletonLine, styles.skeletonLong, { backgroundColor: colors.border }]} />
              <View style={[styles.skeletonLine, styles.skeletonMedium, { backgroundColor: colors.border }]} />
            </View>
          )}

          {todayItems.length > 0 && (
            <View style={styles.scheduleGroup}>
              <Text style={[styles.groupLabel, { color: colors.secondaryText }]}>TODAY</Text>
              {todayItems.map((item, index) => (
                <ScheduleRow
                  key={item.id}
                  item={item}
                  today={today}
                  colors={colors}
                  showConnector={index < todayItems.length - 1}
                />
              ))}
            </View>
          )}

          {upcomingItems.length > 0 && (
            <View style={styles.scheduleGroup}>
              <Text style={[styles.groupLabel, { color: colors.secondaryText }]}>UPCOMING</Text>
              {upcomingItems.map((item, index) => (
                <ScheduleRow
                  key={item.id}
                  item={item}
                  today={today}
                  colors={colors}
                  showConnector={index < upcomingItems.length - 1}
                />
              ))}
            </View>
          )}

          {!scheduleLoading &&
            scheduleItems.length === 0 &&
            bookingError === "" &&
            classError === "" && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>🥊</Text>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  Nothing scheduled yet
                </Text>
                <Text style={[styles.emptyDescription, { color: colors.secondaryText }]}>
                  Book a PT session or plan your next class to get started.
                </Text>
                <View style={styles.emptyActions}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Book a PT session"
                    onPress={() => router.push("/bookings")}
                    activeOpacity={0.8}
                    style={[styles.emptyAction, { backgroundColor: colors.primary }]}
                  >
                    <Text style={styles.emptyActionText}>Book PT</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Plan a class"
                    onPress={() => router.push("/classes")}
                    activeOpacity={0.8}
                    style={[styles.emptyAction, { backgroundColor: colors.secondaryButton }]}
                  >
                    <Text style={[styles.emptyActionText, { color: colors.text }]}>
                      Plan class
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
        </View>

        <View style={styles.toolsHeader}>
          <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>GET TO WORK</Text>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Training tools</Text>
        </View>
        {Array.from({ length: Math.ceil(features.length / 2) }, (_, row) => (
          <View key={row} style={styles.cardRow}>
            {features.slice(row * 2, row * 2 + 2).map((feature) => (
              <TouchableOpacity
                key={feature.title}
                accessibilityRole="button"
                accessibilityLabel={`Open ${feature.title}`}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    shadowColor: "#000000",
                  },
                ]}
                activeOpacity={0.78}
                onPress={() => router.push(feature.route)}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.iconTile, { backgroundColor: colors.background }]}>
                    <Text style={styles.icon}>{feature.icon}</Text>
                  </View>
                  <Text style={[styles.arrow, { color: colors.accentText }]}>→</Text>
                </View>
                <View style={styles.cardContent}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{feature.title}</Text>
                  <Text style={[styles.description, { color: colors.secondaryText }]} numberOfLines={2}>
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
  },
  content: {
    padding: 20,
    paddingBottom: 32,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 2,
  },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  settingsIcon: {
    fontSize: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: "900",
    marginTop: 10,
  },
  tagline: {
    fontSize: 14,
    marginTop: 4,
    marginBottom: 26,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1.4,
  },
  sectionTitle: {
    fontSize: 21,
    fontWeight: "800",
    marginTop: 2,
  },
  viewAll: {
    fontSize: 13,
    fontWeight: "bold",
    paddingBottom: 3,
  },
  scheduleCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 22,
    gap: 12,
  },
  scheduleGroup: {
    gap: 2,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1.3,
    marginBottom: 4,
  },
  timelineRow: {
    flexDirection: "row",
    minHeight: 58,
  },
  timelineMarkerColumn: {
    width: 14,
    alignItems: "center",
    paddingTop: 5,
  },
  timelineMarker: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timelineConnector: {
    flex: 1,
    width: 1,
    marginTop: 4,
  },
  timelineContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 9,
    marginLeft: 10,
  },
  timelineText: {
    flex: 1,
    gap: 3,
  },
  eventHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  eventType: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  eventTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "bold",
  },
  eventDate: {
    fontSize: 13,
  },
  eventDetail: {
    fontSize: 12,
  },
  skeletonGroup: {
    gap: 9,
    paddingVertical: 8,
  },
  skeletonLine: {
    height: 9,
    borderRadius: 5,
    opacity: 0.65,
  },
  skeletonLong: {
    width: "72%",
  },
  skeletonMedium: {
    width: "52%",
  },
  skeletonShort: {
    width: "38%",
  },
  errorText: {
    fontSize: 13,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 8,
    gap: 8,
  },
  emptyIcon: {
    fontSize: 30,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "bold",
  },
  emptyDescription: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyAction: {
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 4,
  },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  emptyActionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "bold",
  },
  toolsHeader: {
    marginBottom: 12,
  },
  cardRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  card: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    minHeight: 132,
    borderWidth: 1,
    elevation: 2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  cardPlaceholder: {
    flex: 1,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    fontSize: 21,
  },
  cardContent: {
    flex: 1,
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "bold",
  },
  description: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
  },
  arrow: {
    fontSize: 21,
  },
});