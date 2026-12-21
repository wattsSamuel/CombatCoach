import {
  Alert,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Entry, Fields, completeClass, list, remove, save } from "../repositories/records";
import { cancelBookingReminder } from "../utils/bookingReminders";
import { markPtAttendance, PtAttendance, undoClassCompletion, undoPtCompletion } from "../utils/sessionActions";
import { refreshDailySummaries, syncDailySummaries } from "../utils/dailySummary";
import { addDays, attendanceTotals, coachAttention, packageStudent, ptPackageStatus, toDateKey } from "../utils/coaching";
import { backupIsDue } from "../utils/dates";
import { shareBackup } from "../utils/exportBackup";
import { useAppTheme } from "../contexts/ThemeContext";
import { Palette } from "../constants/colours";
import { primaryTools, secondaryTools } from "../constants/tools";
import ToolGrid from "../components/ToolGrid";
import { OptionPicker } from "../components/TimePickers";
import { hapticSelection, hapticSuccess } from "../utils/haptics";
import { EarningsReport } from "../components/records/EarningsReport";
import { dismissDashboardSetupGuide } from "../utils/onboarding";
import { getRecordsRevision } from "../utils/recordRevision";
import { useCloudSync } from "../contexts/cloudSyncState";
import { addScheduleEntryToCalendar, removeScheduleCalendarEvent } from "../utils/calendarIntegration";
import { paymentDisplayStatus } from "../utils/paymentStatus";

type IconName = keyof typeof Ionicons.glyphMap;

type RecentItem = {
  row: Entry;
  label: string;
  icon: IconName;
  route: "/history" | "/drills" | "/padwork";
};

type ScheduleItem = {
  id: string;
  entry: { id: string; fields: Fields };
  date: string;
  time?: string;
  endTime?: string;
  type: "PT" | "Class";
  title: string;
  coach?: string;
  studentCount?: number;
  completed: boolean;
  route: "/bookings" | "/classes";
  studentId?: string;
  packageLabel?: string;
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

function greetingFor(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function readIds(value: string | undefined): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

function isValidDate(date: string) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!parts) return false;
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const parsed = new Date(year, month - 1, day);
  return (
    year >= 100 &&
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

function SummaryCard({
  icon,
  value,
  label,
  colors,
  onPress,
  grid = false,
}: {
  icon: IconName;
  value: number | string;
  label: string;
  colors: Palette;
  onPress?: () => void;
  grid?: boolean;
}) {
  const Container = onPress ? TouchableOpacity : View;
  return (
    <Container
      accessible
      accessibilityLabel={`${label}: ${value}`}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={[
        styles.summaryCard,
        grid && styles.summaryGridCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.accentText} />
      <Text style={[styles.summaryValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.summaryLabel, { color: colors.secondaryText }]} numberOfLines={2}>
        {label}
      </Text>
    </Container>
  );
}

function ActionChip({
  icon,
  label,
  onPress,
  colors,
  primary,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  colors: Palette;
  primary?: boolean;
  disabled?: boolean;
}) {
  const tint = primary ? "#FFFFFF" : colors.text;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        styles.chip,
        { backgroundColor: primary ? colors.primary : colors.secondaryButton },
        disabled && styles.disabled,
      ]}
    >
      <Ionicons name={icon} size={15} color={tint} />
      <Text style={[styles.chipText, { color: tint }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function ScheduleCard({
  item,
  today,
  colors,
  busy,
  roster,
  attendanceOpen,
  onToggleAttendance,
  onToggleStudent,
  onComplete,
  onUndo,
  onDelete,
  onAddToCalendar,
}: {
  item: ScheduleItem;
  today: string;
  colors: Palette;
  busy: boolean;
  roster: { id: string; name: string }[];
  attendanceOpen: boolean;
  onToggleAttendance: () => void;
  onToggleStudent: (studentId: string) => void;
  onComplete: (attendance?: string) => void;
  onUndo: () => void;
  onDelete: () => void;
  onAddToCalendar: () => void;
}) {
  const isClass = item.type === "Class";
  const timeLabel = item.time
    ? `${item.time}${item.endTime ? `–${item.endTime}` : ""}`
    : "All day";
  const dateLabel = item.date === today
    ? timeLabel
    : `${formatScheduleDate(item.date)} · ${timeLabel}`;
  const attended = readIds(item.entry.fields.attendedStudentIds);
  const canComplete = item.date <= today && !item.completed;
  const openEditor = () => router.push({ pathname: item.route, params: { id: item.entry.id } });

  return (
    <View
      style={[
        styles.scheduleCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderLeftColor: isClass ? colors.primary : colors.gold,
        },
        item.completed && styles.completedCard,
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${item.type}: ${item.title}, ${dateLabel}`}
        accessibilityHint="Opens the session editor."
        onPress={openEditor}
        activeOpacity={0.75}
        style={styles.scheduleHeader}
      >
        <View style={styles.scheduleText}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.badge,
                isClass
                  ? { backgroundColor: colors.primary }
                  : { borderColor: colors.gold, borderWidth: 1 },
              ]}
            >
              <Ionicons
                name={isClass ? "people" : "person"}
                size={11}
                color={isClass ? "#FFFFFF" : colors.gold}
              />
              <Text style={[styles.badgeText, { color: isClass ? "#FFFFFF" : colors.gold }]}>
                {isClass ? "GROUP CLASS" : "PT SESSION"}
              </Text>
            </View>
            {item.completed && (
              <View style={styles.badgeRow}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={[styles.completedText, { color: colors.success }]}>
                  {!isClass && item.entry.fields.attendance === "No-show"
                    ? "Completed · No-show"
                    : "Completed"}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.eventTitle, { color: colors.text }]} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={14} color={colors.secondaryText} />
            <Text style={[styles.metaText, { color: colors.secondaryText }]}>{dateLabel}</Text>
          </View>
          {item.coach ? (
            <View style={styles.metaRow}>
              <Ionicons name="ribbon-outline" size={14} color={colors.secondaryText} />
              <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                Coach {item.coach}
              </Text>
            </View>
          ) : null}
          {isClass ? (
            <View style={styles.metaRow}>
              <Ionicons name="people-outline" size={14} color={colors.secondaryText} />
              <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                {item.studentCount ?? 0} {item.studentCount === 1 ? "student" : "students"}
                {item.studentCount ? ` · ${attended.length} present` : ""}
              </Text>
            </View>
          ) : null}
          {item.packageLabel ? (
            <View style={styles.metaRow}>
              <Ionicons name="card-outline" size={14} color={colors.secondaryText} />
              <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                {item.packageLabel}
              </Text>
            </View>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.accentText} />
      </TouchableOpacity>

      <View style={styles.chipRow}>
        {canComplete && !isClass && (
          <>
            <ActionChip
              icon="checkmark-done"
              label="Attended"
              primary
              disabled={busy}
              colors={colors}
              onPress={() => onComplete("Attended")}
            />
            <ActionChip
              icon="close-circle-outline"
              label="No-show"
              disabled={busy}
              colors={colors}
              onPress={() => onComplete("No-show")}
            />
          </>
        )}
        {canComplete && isClass && (
          <ActionChip
            icon="checkmark-done"
            label="Mark completed"
            primary
            disabled={busy}
            colors={colors}
            onPress={() => onComplete()}
          />
        )}
        {item.completed && (
          <ActionChip
            icon="arrow-undo-outline"
            label="Undo"
            disabled={busy}
            colors={colors}
            onPress={onUndo}
          />
        )}
        {isClass && roster.length > 0 && !item.completed && (
          <ActionChip
            icon="clipboard-outline"
            label={attendanceOpen ? "Hide attendance" : "Attendance"}
            colors={colors}
            onPress={onToggleAttendance}
          />
        )}
        <ActionChip
          icon="create-outline"
          label="Edit"
          colors={colors}
          onPress={openEditor}
        />
        {!item.completed && (
          <ActionChip
            icon="calendar-outline"
            label="Add to calendar"
            colors={colors}
            disabled={busy}
            onPress={onAddToCalendar}
          />
        )}
        {isClass && (
          <ActionChip
            icon="trash-outline"
            label="Delete class"
            colors={colors}
            onPress={onDelete}
          />
        )}
        <ActionChip
          icon="stopwatch-outline"
          label="Timer"
          colors={colors}
          onPress={() => router.push("/timer")}
        />
        <ActionChip
          icon="document-text-outline"
          label="Notes"
          colors={colors}
          onPress={openEditor}
        />
        <ActionChip
          icon="person-circle-outline"
          label={isClass ? "Students" : "Profile"}
          colors={colors}
          onPress={() => router.push(
            item.studentId
              ? { pathname: "/students", params: { id: item.studentId } }
              : "/students"
          )}
        />
      </View>

      {attendanceOpen && (
        <View style={[styles.attendance, { borderTopColor: colors.border }]}>
          {roster.map((student) => {
            const present = attended.includes(student.id);
            return (
              <TouchableOpacity
                key={student.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: present, disabled: busy }}
                accessibilityLabel={`${student.name} ${present ? "present" : "absent"}`}
                disabled={busy}
                onPress={() => onToggleStudent(student.id)}
                activeOpacity={0.75}
                style={styles.attendanceRow}
              >
                <Ionicons
                  name={present ? "checkmark-circle" : "ellipse-outline"}
                  size={24}
                  color={present ? colors.success : colors.secondaryText}
                />
                <Text style={[styles.attendanceName, { color: colors.text }]}>
                  {student.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const { colors } = useAppTheme();
  const [bookings, setBookings] = useState<Entry[]>();
  const [bookingError, setBookingError] = useState("");
  const [classes, setClasses] = useState<Entry[]>();
  const [classError, setClassError] = useState("");
  const [students, setStudents] = useState<Entry[]>([]);
  const [purchases, setPurchases] = useState<Entry[]>([]);
  const [gradings, setGradings] = useState<Entry[]>([]);
  const [plans, setPlans] = useState<Entry[]>([]);
  const [templateCount, setTemplateCount] = useState(0);
  const [hasPlans, setHasPlans] = useState(false);
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [coachName, setCoachName] = useState("");
  const [coachProfileLoaded, setCoachProfileLoaded] = useState(false);
  const [coachProfileError, setCoachProfileError] = useState("");
  const [setupGuideDismissed, setSetupGuideDismissed] = useState(true);
  const [lastBackupAt, setLastBackupAt] = useState<string>();
  const [currency, setCurrency] = useState("GBP");
  const [backupBusy, setBackupBusy] = useState(false);
  const [currentTime, setCurrentTime] = useState(Date.now);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const [attendanceOpenId, setAttendanceOpenId] = useState("");
  const [scheduleFocus, setScheduleFocus] = useState<"today" | "tomorrow" | "week">("today");
  const [sessionFilter, setSessionFilter] = useState<"all" | "PT" | "Class">("all");
  const [studentFilter, setStudentFilter] = useState("all");
  const [dashboardPreferencesLoaded, setDashboardPreferencesLoaded] = useState(false);
  const loadedRevision = useRef<number | undefined>(undefined);
  const cloud = useCloudSync();
  const cloudRevision = useRef(cloud?.revision ?? 0);
  const currentCloudRevision = cloud?.revision;
  const now = new Date(currentTime);
  const today = toDateKey(currentTime);

  const load = useCallback(async (isActive: () => boolean = () => true) => {
    await Promise.all([
      list("bookings")
        .then((rows) => {
          if (isActive()) {
            setBookings(rows);
            setBookingError("");
          }
        })
        .catch((error) => {
          if (isActive()) {
            setBookings(undefined);
            setBookingError(String(error));
          }
        }),
      list("classes")
        .then((rows) => {
          if (isActive()) {
            setClasses(rows);
            setClassError("");
          }
        })
        .catch((error) => {
          if (isActive()) {
            setClasses(undefined);
            setClassError(String(error));
          }
        }),
      list("students")
        .then((rows) => isActive() && setStudents(rows))
        .catch(() => undefined),
      Promise.all([
        list("packages"),
        list("gradings"),
        list("class-templates"),
        list("plans"),
        list("reusable-templates"),
        list("timer-presets"),
      ])
        .then(([packages, gradingRows, templates, planRows, reusable, timerPresets]) => {
          if (!isActive()) return;
          setPurchases(packages);
          setGradings(gradingRows);
          setHasPlans(templates.length > 0 || planRows.length > 0);
          setPlans(planRows);
          setTemplateCount(templates.length + reusable.length + timerPresets.length);
        })
        .catch(() => undefined),
      Promise.all([list("history"), list("drills"), list("padwork")])
        .then(([history, drills, padwork]) => {
          if (!isActive()) return;
          const items: RecentItem[] = [
            ...history.map((row) => ({ row, label: "Session", icon: "time-outline" as IconName, route: "/history" as const })),
            ...drills.map((row) => ({ row, label: "Drill", icon: "library-outline" as IconName, route: "/drills" as const })),
            ...padwork.map((row) => ({ row, label: "Pad work", icon: "hand-left-outline" as IconName, route: "/padwork" as const })),
          ];
          setRecent(
            items
              .sort((left, right) => right.row.createdAt.localeCompare(left.row.createdAt))
              .slice(0, 4)
          );
        })
        .catch(() => undefined),
      list("settings")
        .then((rows) => {
          if (!isActive()) return;
          const profile =
            rows.find((row) => row.id === "timer-defaults") ?? rows[0];
          setCoachName(profile?.fields.coachName?.trim() ?? "");
          setCoachProfileLoaded(true);
          setCoachProfileError("");
          setSetupGuideDismissed(profile?.fields.dashboardSetupGuideDismissed === "true");
          if (!dashboardPreferencesLoaded) {
            const savedFocus = profile?.fields.dashboardScheduleFocus;
            if (savedFocus === "today" || savedFocus === "tomorrow" || savedFocus === "week") {
              setScheduleFocus(savedFocus);
            }
            const savedType = profile?.fields.dashboardSessionFilter;
            if (savedType === "all" || savedType === "PT" || savedType === "Class") {
              setSessionFilter(savedType);
            }
            const savedStudent = profile?.fields.dashboardStudentFilter;
            if (savedStudent) setStudentFilter(savedStudent);
            setDashboardPreferencesLoaded(true);
          }
          setLastBackupAt(profile?.fields.lastBackupAt);
          setCurrency(profile?.fields.currency ?? "GBP");
        })
        .catch((error) => {
          if (!isActive()) return;
          setCoachProfileLoaded(false);
          setCoachProfileError(String(error));
        }),
    ]);
  }, [dashboardPreferencesLoaded]);

  useEffect(() => {
    if (currentCloudRevision === undefined || currentCloudRevision === cloudRevision.current) return;
    cloudRevision.current = currentCloudRevision;
    let active = true;
    void load(() => active).then(() => {
      if (active) loadedRevision.current = getRecordsRevision();
    });
    return () => { active = false; };
  }, [currentCloudRevision, load]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const refreshCurrentTime = () => setCurrentTime(Date.now());
      refreshCurrentTime();
      const refreshInterval = setInterval(refreshCurrentTime, 60_000);
      const revision = getRecordsRevision();
      if (loadedRevision.current !== revision) {
        void load(() => active)
          .then(() => {
            if (active) loadedRevision.current = getRecordsRevision();
            void syncDailySummaries().catch(() => undefined);
          });
      }

      return () => {
        active = false;
        clearInterval(refreshInterval);
      };
    }, [load])
  );

  const followUps = useMemo(
    () =>
      coachAttention(classes ?? [], bookings ?? [], students, toDateKey(new Date().getTime()), {
        purchases,
        gradings,
      }),
    [classes, bookings, students, purchases, gradings]
  );

  const hasData = (classes?.length ?? 0) + (bookings?.length ?? 0) + students.length > 0;
  const onboardingSteps: {
    label: string;
    description: string;
    icon: IconName;
    route: "/students" | "/classes" | "/settings";
    complete: boolean;
  }[] =
    classes === undefined || bookings === undefined
      ? []
      : [
          {
            label: "Add your first student",
            description: "Build a client profile before recording training or bookings.",
            icon: "person-add-outline",
            route: "/students",
            complete: students.length > 0,
          },
          {
            label: "Set your coach preferences",
            description: "Add your name, reminders, theme, and timer defaults.",
            icon: "settings-outline",
            route: "/settings",
            complete: coachName.length > 0,
          },
          {
            label: "Create your first session",
            description: "Plan a class or add a one-to-one booking to your schedule.",
            icon: "calendar-outline",
            route: "/classes",
            complete: classes.length > 0 || bookings.length > 0 || hasPlans,
          },
        ];
  const completedOnboardingSteps = onboardingSteps.filter(step => step.complete).length;
  const nextOnboardingStep = onboardingSteps.find(step => !step.complete);

  const hideSetupGuide = async () => {
    try {
      await dismissDashboardSetupGuide();
      setSetupGuideDismissed(true);
    } catch (error) {
      setActionError(`Could not hide the setup guide: ${String(error)}`);
    }
  };
  const backupDue = hasData && backupIsDue(lastBackupAt, currentTime);
  const backUpNow = async () => {
    setBackupBusy(true);
    try {
      const saved = await shareBackup();
      if (saved) setLastBackupAt(saved);
    } catch (error) {
      setActionError(String(error));
    } finally {
      setBackupBusy(false);
    }
  };

  const weekEnd = useMemo(() => addDays(today, 7), [today]);

  const relevantClasses = useMemo(() => {
    return (classes ?? [])
      .filter((classEntry) => {
        const date = classEntry.fields.date ?? "";
        if (!isValidDate(date) || date < today) return false;
        if (date > weekEnd) return false;
        if (!["Completed", "Cancelled"].includes(classEntry.fields.status ?? "") && date === today) return true;
        return !["Completed", "Cancelled"].includes(classEntry.fields.status ?? "") && date !== today;
      })
      .sort((left, right) =>
        (left.fields.date ?? "").localeCompare(right.fields.date ?? "")
      );
  }, [classes, today, weekEnd]);

  const scheduleItems = useMemo(() => {
    const items: ScheduleItem[] = [];
    const displayedBookings = (bookings ?? []).filter((booking) => {
      const date = booking.fields.date ?? "";
      return date >= today && date <= weekEnd &&
        !["Completed", "Cancelled"].includes(booking.fields.status ?? "");
    });

    displayedBookings.forEach((booking) => {
      const fields: Fields = booking.fields as Fields;
      const student = students.find(row =>
        row.id === fields.clientId ||
        row.fields.name?.trim().toLowerCase() === fields.client?.trim().toLowerCase()
      );
      const packageStatus = student ? ptPackageStatus(bookings ?? [], packageStudent(student, purchases)) : undefined;
      items.push({
        id: `booking-${booking.id}`,
        entry: { id: booking.id, fields },
        date: fields.date ?? "",
        time: fields.time,
        type: "PT",
        title: fields.client || "PT session",
        completed: fields.status === "Completed",
        route: "/bookings",
        studentId: student?.id,
        packageLabel: packageStatus
          ? packageStatus.remaining <= 0
            ? "PT package used up"
            : `${packageStatus.remaining} PT credit${packageStatus.remaining === 1 ? "" : "s"} remaining`
          : undefined,
      });
    });

    relevantClasses.forEach((classEntry) => {
      items.push({
        id: `class-${classEntry.id}`,
        entry: classEntry,
        date: classEntry.fields.date ?? "",
        time: classEntry.fields.startTime ?? classEntry.fields.time,
        endTime: classEntry.fields.endTime,
        type: "Class",
        title: classEntry.fields.name || "Training class",
        coach: coachName || classEntry.fields.coach || undefined,
        studentCount: readIds(classEntry.fields.rosterStudentIds).length,
        completed: classEntry.fields.status === "Completed",
        route: "/classes",
      });
    });

    return items.sort((left, right) =>
      left.date.localeCompare(right.date) ||
      (left.time ?? "").localeCompare(right.time ?? "")
    );
  }, [bookings, coachName, purchases, relevantClasses, students, today, weekEnd]);

  const todayItems = scheduleItems.filter((item) => item.date === today);
  const tomorrow = addDays(today, 1);
  const tomorrowItems = scheduleItems.filter((item) => item.date === tomorrow);
  const weekItems = scheduleItems.filter((item) => item.date >= today && item.date <= weekEnd);
  const dateFocusedItems = scheduleFocus === "today"
    ? todayItems
    : scheduleFocus === "tomorrow"
      ? tomorrowItems
      : weekItems;
  const focusedItems = dateFocusedItems.filter(item =>
    (sessionFilter === "all" || item.type === sessionFilter) &&
    (studentFilter === "all" ||
      item.studentId === studentFilter ||
      (item.type === "Class" && readIds(item.entry.fields.rosterStudentIds).includes(studentFilter)))
  );
  const nextItem = scheduleItems.find(item => {
    if (item.completed) return false;
    const startsAt = item.date && item.time
      ? new Date(`${item.date}T${item.time}:00`).getTime()
      : Number.POSITIVE_INFINITY;
    return startsAt >= currentTime;
  });
  const todayPtCount = todayItems.filter((item) => item.type === "PT").length;
  const activePlans = plans.filter(plan =>
    (plan.fields.status ?? "Active") === "Active"
  );
  const averagePlanProgress = activePlans.length === 0
    ? 0
    : Math.round(activePlans.reduce((sum, plan) => {
        const steps = Math.max(1, plan.fields.steps?.split("\n").filter(Boolean).length ?? 0);
        const completed = Math.max(0, Number(plan.fields.doneSteps) || 0);
        return sum + Math.min(100, (completed / steps) * 100);
      }, 0) / activePlans.length);
  const unpaidBookings = (bookings ?? []).filter(booking =>
    paymentDisplayStatus(
      booking.fields.paymentStatus,
      booking.fields.status,
      booking.fields.date,
      today
    ) === "Unpaid" &&
    Boolean(booking.fields.rate) &&
    Number(booking.fields.rate) > 0
  );
  const unpaidClasses = (classes ?? []).filter(classEntry =>
    paymentDisplayStatus(
      classEntry.fields.coachPaymentStatus,
      classEntry.fields.status,
      classEntry.fields.date,
      today
    ) === "Unpaid" &&
    Boolean(classEntry.fields.coachPayRate)
  );
  const unpaidPurchases = purchases.filter(purchase =>
    purchase.fields.paid !== "Paid" && Boolean(Number(purchase.fields.amount))
  );
  const pendingPayments = unpaidBookings.length + unpaidClasses.length + unpaidPurchases.length;
  const last30Days = toDateKey(currentTime - 30 * 24 * 60 * 60 * 1000);
  const recentAttendance = attendanceTotals(bookings ?? [], classes ?? [], last30Days, today);
  const attendanceRate = recentAttendance.rate === undefined
    ? "—"
    : `${recentAttendance.rate}%`;
  const scheduleLoading =
    (bookings === undefined && !bookingError) ||
    (classes === undefined && !classError);

  const studentNames = useMemo(
    () =>
      new Map(
        students.map((student) => [student.id, student.fields.name || "Unnamed student"])
      ),
    [students]
  );

  const rosterFor = (item: ScheduleItem) =>
    readIds(item.entry.fields.rosterStudentIds).map((id) => ({
      id,
      name: studentNames.get(id) ?? "Unknown student",
    }));

  const saveDashboardPreferences = async (changes: Fields) => {
    setActionError("");
    try {
      const settingsRows = await list("settings");
      const profile = settingsRows.find(row => row.id === "timer-defaults") ?? settingsRows[0];
      await save(
        "settings",
        { ...(profile?.fields ?? {}), ...changes },
        profile?.id ?? "timer-defaults"
      );
    } catch (error) {
      setActionError(`Could not save dashboard filters: ${String(error)}`);
    }
  };

  const changeScheduleFocus = (value: "today" | "tomorrow" | "week") => {
    setScheduleFocus(value);
    void saveDashboardPreferences({ dashboardScheduleFocus: value });
  };

  const changeSessionFilter = (value: "all" | "PT" | "Class") => {
    setSessionFilter(value);
    void saveDashboardPreferences({ dashboardSessionFilter: value });
  };

  const changeStudentFilter = (value: string) => {
    setStudentFilter(value);
    void saveDashboardPreferences({ dashboardStudentFilter: value });
  };

  const runAction = async (id: string, action: () => Promise<void>) => {
    setBusyId(id);
    setActionError("");
    try {
      await action();
      await load();
      refreshDailySummaries();
    } catch (error) {
      setActionError(String(error));
    } finally {
      setBusyId("");
    }
  };

  const completeItem = (item: ScheduleItem, attendance?: string) =>
    runAction(item.id, async () => {
      const { entry } = item;
      if (item.type === "PT") {
        await markPtAttendance(entry, (attendance as PtAttendance | undefined) ?? "Attended");
      } else {
        const historyFields: Fields = {
          ...entry.fields,
          date: new Date().toISOString(),
          source: "Class",
        };
        delete historyFields.classReminderEnabled;
        delete historyFields.classReminderMinutes;
        delete historyFields.classNotificationId;
        const completedFields: Fields = {
          ...entry.fields,
          status: "Completed",
          classReminderEnabled: "false",
        };
        if (entry.fields.attendedStudentIds === undefined) {
          completedFields.attendedStudentIds = entry.fields.rosterStudentIds ?? "[]";
        }
        delete completedFields.classNotificationId;
        await completeClass(entry.id, completedFields, `class-${entry.id}`, historyFields);
        await cancelBookingReminder(entry.fields.classNotificationId).catch(() => undefined);
        setAttendanceOpenId("");
      }
      hapticSuccess();
    });

  const undoItem = (item: ScheduleItem) =>
    runAction(item.id, async () => {
      if (item.type === "PT") await undoPtCompletion(item.entry);
      else await undoClassCompletion(item.entry);
      hapticSelection();
    });

  const toggleStudent = (item: ScheduleItem, studentId: string) =>
    runAction(item.id, async () => {
      const attended = readIds(item.entry.fields.attendedStudentIds);
      const next = attended.includes(studentId)
        ? attended.filter((id) => id !== studentId)
        : [...attended, studentId];
      await save(
        "classes",
        { ...item.entry.fields, attendedStudentIds: JSON.stringify(next) },
        item.entry.id
      );
      hapticSelection();
    });

  const renderItems = (items: ScheduleItem[]) =>
    items.map((item) => (
      <ScheduleCard
        key={item.id}
        item={item}
        today={today}
        colors={colors}
        busy={busyId !== ""}
        roster={rosterFor(item)}
        attendanceOpen={attendanceOpenId === item.id}
        onToggleAttendance={() =>
          setAttendanceOpenId((current) => (current === item.id ? "" : item.id))
        }
        onToggleStudent={(studentId) => void toggleStudent(item, studentId)}
        onComplete={(attendance) => void completeItem(item, attendance)}
        onUndo={() => void undoItem(item)}
        onDelete={() => {
          Alert.alert(
            "Delete class?",
            `Remove ${item.title} from the schedule?`,
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => void runAction(item.id, async () => {
                  await removeScheduleCalendarEvent(item.entry);
                  await remove("classes", item.entry.id);
                  await cancelBookingReminder(item.entry.fields.classNotificationId);
                }),
              },
            ]
          );
        }}
        onAddToCalendar={() => void runAction(item.id, async () => {
          const result = await addScheduleEntryToCalendar(item.entry, item.type, coachName);
          await save(item.type === "PT" ? "bookings" : "classes", {
            ...item.entry.fields,
            calendarEventId: result.id,
            calendarId: result.calendarId,
          }, item.entry.id);
          hapticSuccess();
        })}
      />
    ));

  const firstName = coachName.split(/\s+/)[0];
  const greeting = `${greetingFor(now.getHours())}${firstName ? `, ${firstName}` : ""}`;
  const dateText = now.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const remainingToday = todayItems.filter((item) => !item.completed).length;
  const overview = todayItems.length === 0
    ? "No sessions scheduled today."
    : remainingToday === 0
      ? "All of today's sessions are complete. Great work."
      : `${remainingToday} ${remainingToday === 1 ? "session" : "sessions"} still to coach today.`;

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <View style={styles.greetingBlock}>
            <Text style={[styles.heading, { color: colors.accentText }]}>
              {dateText.toUpperCase()}
            </Text>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
              {greeting}
            </Text>
          </View>
          <View style={styles.headerButtons}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Search"
              onPress={() => router.push("/search")}
              activeOpacity={0.75}
              style={[
                styles.settingsButton,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search-outline" size={22} color={colors.text} />
            </TouchableOpacity>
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
              <Ionicons name="settings-outline" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <Text style={[styles.tagline, { color: colors.secondaryText }]}>{overview}</Text>

        <View style={styles.quickActions}>
          <ActionChip
            icon="person-add-outline"
            label="New PT session"
            primary
            colors={colors}
            onPress={() => router.push({ pathname: "/bookings", params: { create: "true" } })}
          />
          <ActionChip
            icon="clipboard-outline"
            label="New class"
            colors={colors}
            onPress={() => router.push({ pathname: "/classes", params: { create: "true" } })}
          />
          <ActionChip
            icon="timer-outline"
            label="Start timer"
            colors={colors}
            onPress={() => router.push("/timer")}
          />
          <ActionChip
            icon="sync-outline"
            label={cloud?.syncing ? "Syncing…" : cloud?.connected ? "Sync now" : "Connect cloud"}
            colors={colors}
            disabled={cloud?.syncing}
            onPress={() => {
              if (cloud?.connected) {
                void cloud.syncNow().catch(error =>
                  setActionError(`Could not sync: ${String(error)}`)
                );
              } else {
                router.push("/settings");
              }
            }}
          />
        </View>

        <View style={styles.healthGrid}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              cloud?.error
                ? `Cloud sync error: ${cloud.error}`
                : cloud?.syncing
                  ? "Cloud sync in progress"
                  : cloud?.connected
                    ? "Cloud sync connected"
                    : "Cloud sync not connected"
            }
            onPress={() => {
              if (cloud?.connected) {
                void cloud.syncNow().catch(error =>
                  setActionError(`Could not sync: ${String(error)}`)
                );
              } else {
                router.push("/settings");
              }
            }}
            disabled={cloud?.syncing}
            style={[
              styles.healthCard,
              {
                backgroundColor: colors.card,
                borderColor: cloud?.error ? colors.warning : colors.border,
              },
            ]}
          >
            <Ionicons
              name={cloud?.error ? "warning-outline" : cloud?.connected ? "cloud-done-outline" : "cloud-offline-outline"}
              size={20}
              color={cloud?.error ? colors.warning : cloud?.connected ? colors.success : colors.secondaryText}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.healthTitle, { color: colors.text }]}>
                {cloud?.error ? "Cloud sync needs attention" : cloud?.syncing ? "Syncing cloud data" : cloud?.connected ? "Cloud sync connected" : "Cloud sync not connected"}
              </Text>
              <Text style={[styles.metaText, { color: colors.secondaryText }]} numberOfLines={2}>
                {cloud?.error || (cloud?.connected ? "Tap to sync now." : "Connect in Settings to sync across devices.")}
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={backupDue ? "Backup due" : "Backup up to date"}
            onPress={() => void backUpNow()}
            disabled={backupBusy}
            style={[
              styles.healthCard,
              {
                backgroundColor: colors.card,
                borderColor: backupDue ? colors.warning : colors.border,
              },
            ]}
          >
            <Ionicons
              name={backupDue ? "cloud-upload-outline" : "shield-checkmark-outline"}
              size={20}
              color={backupDue ? colors.warning : colors.success}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.healthTitle, { color: colors.text }]}>
                {backupDue ? "Backup due" : "Backup up to date"}
              </Text>
              <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                {backupBusy
                  ? "Backing up…"
                  : lastBackupAt
                    ? `Last backup ${new Date(lastBackupAt).toLocaleDateString()}`
                    : "Create your first encrypted backup."}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryRow}>
          <SummaryCard
            icon="calendar-outline"
            value={todayItems.length}
            label="Sessions today"
            colors={colors}
            onPress={() => router.push("/bookings")}
          />
          <SummaryCard
            icon="people-outline"
            value={students.filter((student) => student.fields.status !== "Inactive").length}
            label="Active students"
            colors={colors}
            onPress={() => router.push({ pathname: "/students", params: { view: "earnings" } })}
          />
          <SummaryCard
            icon="person-outline"
            value={todayPtCount}
            label="PT bookings today"
            colors={colors}
            onPress={() => router.push("/bookings")}
          />
        </View>

        <View style={styles.insightRow}>
          <SummaryCard
            icon="wallet-outline"
            value={pendingPayments}
            label="Pending payments"
            colors={colors}
            grid
            onPress={() => router.push("/students")}
          />
          <SummaryCard
            icon="trending-up-outline"
            value={attendanceRate}
            label="30-day attendance"
            colors={colors}
            grid
            onPress={() => router.push("/history")}
          />
          <SummaryCard
            icon="map-outline"
            value={activePlans.length ? `${averagePlanProgress}%` : activePlans.length}
            label={activePlans.length ? `${activePlans.length} active plans` : "Active plans"}
            colors={colors}
            grid
            onPress={() => router.push("/plans")}
          />
          <SummaryCard
            icon="copy-outline"
            value={templateCount}
            label="Reusable templates"
            colors={colors}
            grid
            onPress={() => router.push("/classes")}
          />
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>PLAN AHEAD</Text>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Your schedule</Text>
          </View>
          <View style={styles.scheduleTabs}>
            {(["today", "tomorrow", "week"] as const).map(value => (
              <TouchableOpacity
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: scheduleFocus === value }}
                onPress={() => changeScheduleFocus(value)}
                style={[
                  styles.scheduleTab,
                  {
                    backgroundColor: scheduleFocus === value
                      ? colors.primary
                      : colors.secondaryButton,
                  },
                ]}
              >
                <Text style={{
                  color: scheduleFocus === value ? "#FFFFFF" : colors.text,
                  fontWeight: "800",
                }}>
                  {value === "week" ? "7 days" : value[0].toUpperCase() + value.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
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

        {nextItem && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Start next session: ${nextItem.title}, ${nextItem.date} ${nextItem.time ?? ""}`}
            onPress={() => router.push({
              pathname: nextItem.route,
              params: { id: nextItem.entry.id },
            })}
            activeOpacity={0.8}
            style={[styles.nextSession, { backgroundColor: colors.primary }]}
          >
            <View style={[styles.nextIcon, { backgroundColor: "rgba(255,255,255,0.16)" }]}>
              <Ionicons name="play" size={25} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.nextEyebrow}>NEXT SESSION</Text>
              <Text style={styles.nextTitle} numberOfLines={1}>{nextItem.title}</Text>
              <Text style={styles.nextMeta}>
                {formatScheduleDate(nextItem.date)}
                {nextItem.time ? ` · ${nextItem.time}` : ""}
                {nextItem.type === "Class" ? ` · ${nextItem.studentCount ?? 0} students` : ""}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        )}

        <View style={styles.dashboardFilters}>
          <View style={styles.scheduleTabs}>
            {(["all", "PT", "Class"] as const).map(value => (
              <TouchableOpacity
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: sessionFilter === value }}
                onPress={() => changeSessionFilter(value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: sessionFilter === value
                      ? colors.primary
                      : colors.secondaryButton,
                  },
                ]}
              >
                <Text style={{
                  color: sessionFilter === value ? "#FFFFFF" : colors.text,
                  fontWeight: "800",
                }}>
                  {value === "all" ? "All sessions" : value === "PT" ? "PT only" : "Classes only"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {students.length > 0 && (
            <OptionPicker
              label="Student filter"
              title="Filter by student"
              placeholder="All students"
              value={studentFilter}
              options={[
                { label: "All students", value: "all" },
                ...students.map(student => ({
                  label: student.fields.name || "Unnamed student",
                  value: student.id,
                })),
              ]}
              onChange={changeStudentFilter}
            />
          )}
        </View>

        <View style={styles.scheduleList}>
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
          {actionError !== "" && (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.accentText }]}>
              {actionError}
            </Text>
          )}

          {followUps.length > 0 && (
            <View style={[styles.attentionCard, { backgroundColor: colors.card, borderColor: colors.warning }]}>
              <View style={styles.attentionHeader}>
                <Ionicons name="alert-circle-outline" size={22} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.recentTitle, { color: colors.text }]}>Needs your attention</Text>
                  <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                    {followUps.length} follow-up{followUps.length === 1 ? "" : "s"}
                  </Text>
                </View>
              </View>
              {followUps.slice(0, 5).map(item => (
                <TouchableOpacity
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}: ${item.text}`}
                  activeOpacity={0.75}
                  onPress={() => router.push({
                    pathname: "/students",
                    params: { id: item.studentId },
                  })}
                  style={styles.attentionItem}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.attentionName, { color: colors.text }]}>{item.name}</Text>
                    <Text style={[styles.metaText, { color: colors.secondaryText }]}>{item.text}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.accentText} />
                </TouchableOpacity>
              ))}
              {followUps.length > 5 && (
                <TouchableOpacity onPress={() => router.push("/students")}>
                  <Text style={[styles.viewAll, { color: colors.accentText }]}>
                    View all follow-ups ›
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {nextOnboardingStep && !setupGuideDismissed && (
            <View
              accessible
              accessibilityLabel={`Set up your dashboard. ${completedOnboardingSteps} of ${onboardingSteps.length} steps complete. Next: ${nextOnboardingStep.label}`}
              style={[styles.setupGuide, { backgroundColor: colors.card, borderColor: colors.primary }]}
            >
              <View style={styles.setupHeader}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.recentTitle, { color: colors.text }]}>
                    Set up your dashboard
                  </Text>
                  <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                    {completedOnboardingSteps} of {onboardingSteps.length} steps complete
                  </Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss dashboard setup guide"
                  onPress={() => void hideSetupGuide()}
                  style={styles.setupDismiss}
                >
                  <Ionicons name="close" size={20} color={colors.secondaryText} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={nextOnboardingStep.label}
                accessibilityHint={nextOnboardingStep.description}
                onPress={() => router.push(
                  nextOnboardingStep.route === "/settings"
                    ? nextOnboardingStep.route
                    : { pathname: nextOnboardingStep.route, params: { create: "true" } }
                )}
                activeOpacity={0.75}
                style={[styles.setupNext, { backgroundColor: colors.secondaryButton }]}
              >
                <Ionicons name={nextOnboardingStep.icon} size={24} color={colors.primary} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.recentTitle, { color: colors.text }]}>Next: {nextOnboardingStep.label}</Text>
                  <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                    {nextOnboardingStep.description}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.accentText} />
              </TouchableOpacity>

              {onboardingSteps.map((step) => (
                <TouchableOpacity
                  key={step.label}
                  accessibilityRole="button"
                  accessibilityLabel={`${step.label}: ${step.complete ? "complete" : "not complete"}`}
                  activeOpacity={0.75}
                  onPress={() => router.push(
                    step.route === "/settings"
                      ? step.route
                      : { pathname: step.route, params: { create: "true" } }
                  )}
                  style={styles.setupStep}
                >
                  <Ionicons
                    name={step.complete ? "checkmark-circle" : "ellipse-outline"}
                    size={22}
                    color={step.complete ? colors.success : colors.secondaryText}
                  />
                  <Text
                    style={[
                      styles.metaText,
                      {
                        color: step.complete ? colors.secondaryText : colors.text,
                        flex: 1,
                        textDecorationLine: step.complete ? "line-through" : "none",
                      },
                    ]}
                  >
                    {step.label}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.accentText} />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {backupDue && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Back up your data"
              accessibilityState={{ busy: backupBusy, disabled: backupBusy }}
              disabled={backupBusy}
              activeOpacity={0.75}
              onPress={() => void backUpNow()}
              style={[styles.recentRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Ionicons name="cloud-upload-outline" size={22} color={colors.primary} />
              <View style={styles.scheduleText}>
                <Text style={[styles.recentTitle, { color: colors.text }]}>Back up your data</Text>
                <Text style={[styles.metaText, { color: colors.secondaryText }]} numberOfLines={2}>
                  {lastBackupAt ? "It has been over a week since your last backup." : "You have not backed up yet."}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.accentText} />
            </TouchableOpacity>
          )}

          {scheduleLoading && (
            <View
              accessible
              accessibilityLabel="Loading schedule"
              style={[
                styles.skeletonCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.skeletonLine, styles.skeletonLong, { backgroundColor: colors.border }]} />
              <View style={[styles.skeletonLine, styles.skeletonShort, { backgroundColor: colors.border }]} />
            </View>
          )}

          {focusedItems.length > 0 && (
            <View style={styles.scheduleGroup}>
              <Text style={[styles.groupLabel, { color: colors.secondaryText }]}>
                {scheduleFocus === "today" ? "TODAY" : scheduleFocus === "tomorrow" ? "TOMORROW" : "NEXT 7 DAYS"}
              </Text>
              {renderItems(focusedItems)}
            </View>
          )}

          {!scheduleLoading &&
            focusedItems.length === 0 &&
            bookingError === "" &&
            classError === "" && (
              <View
                style={[
                  styles.emptyState,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="calendar-clear-outline" size={32} color={colors.accentText} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  Nothing scheduled yet
                </Text>
                <Text style={[styles.emptyDescription, { color: colors.secondaryText }]}>
                  Book a PT session or plan your next class to get started.
                </Text>
                <View style={styles.emptyActions}>
                  <ActionChip
                    icon="person-add-outline"
                    label="Book PT"
                    primary
                    colors={colors}
                    onPress={() => router.push({ pathname: "/bookings", params: { create: "true" } })}
                  />
                  <ActionChip
                    icon="clipboard-outline"
                    label="Plan class"
                    colors={colors}
                    onPress={() => router.push({ pathname: "/classes", params: { create: "true" } })}
                  />
                </View>
              </View>
            )}
        </View>

        <View style={styles.toolsHeader}>
          <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>FINANCES</Text>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Earnings overview</Text>
        </View>
        <View style={{ paddingHorizontal: 0 }}>
          {bookingError !== "" && <Text style={{ color: colors.accentText }}>Could not load PT earnings: {bookingError}</Text>}
          {!bookings && !bookingError && <Text style={{ color: colors.secondaryText }}>Loading PT earnings…</Text>}
          {coachProfileError !== "" && <Text style={{ color: colors.accentText }}>Could not load coach profile for class earnings: {coachProfileError}</Text>}
          {classError !== "" && <Text style={{ color: colors.accentText }}>Could not load class earnings: {classError}</Text>}
          {((!coachProfileLoaded && !coachProfileError) || (!classes && !classError)) && <Text style={{ color: colors.secondaryText }}>Loading class earnings…</Text>}
          <EarningsReport
            students={students}
            bookings={bookings ?? []}
            classes={classes ?? []}
            purchases={purchases}
            currency={currency}
            onOpenSession={id => router.push({ pathname: "/bookings", params: { id } })}
            onOpenClass={id => router.push({ pathname: "/classes", params: { id } })}
            onMarkPaid={async (type, id) => {
              const row = (type === "class" ? classes : bookings)?.find(entry => entry.id === id);
              if (!row) throw new Error("Payment record not found.");
              if (type === "class") {
                await save("classes", {
                  ...row.fields,
                  coachPaymentStatus: "Paid",
                  coachPaymentMethod: row.fields.coachPaymentMethod || "Not recorded",
                  coachPaidAt: row.fields.coachPaidAt || new Date().toISOString(),
                }, id);
              } else {
                await save("bookings", {
                  ...row.fields,
                  paymentStatus: "Paid",
                  paymentMethod: row.fields.paymentMethod || "Not recorded",
                  paidAt: row.fields.paidAt || new Date().toISOString(),
                }, id);
              }
              await load();
              refreshDailySummaries();
            }}
          />
        </View>

        {recent.length > 0 && (
          <>
            <View style={styles.toolsHeader}>
              <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>PICK UP WHERE YOU LEFT OFF</Text>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent activity</Text>
            </View>
            <View style={styles.recentList}>
              {recent.map((item) => (
                <TouchableOpacity
                  key={item.row.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.label}: ${item.row.fields.name ?? "Untitled"}`}
                  activeOpacity={0.75}
                  onPress={() => router.push(item.route)}
                  style={[styles.recentRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Ionicons name={item.icon} size={20} color={colors.accentText} />
                  <View style={styles.scheduleText}>
                    <Text style={[styles.recentTitle, { color: colors.text }]} numberOfLines={1}>
                      {item.row.fields.name || "Untitled"}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.secondaryText }]}>
                      {item.label} · {new Date(item.row.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.accentText} />
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <View style={styles.toolsHeader}>
          <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>GET TO WORK</Text>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Training tools</Text>
        </View>
        <ToolGrid tools={primaryTools} />

        <View style={styles.toolsHeader}>
          <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>MORE</Text>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Records and bookings</Text>
        </View>
        <ToolGrid tools={secondaryTools} compact />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 32 },
  topBar: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  greetingBlock: { flex: 1 },
  headerButtons: { flexDirection: "row", gap: 8 },
  recentList: { gap: 8 },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    minHeight: 56,
  },
  setupGuide: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  setupHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  setupDismiss: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  setupNext: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    padding: 12,
    minHeight: 64,
  },
  setupStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  recentTitle: { fontSize: 15, fontWeight: "700" },
  heading: { fontSize: 12, fontWeight: "800", letterSpacing: 1.6 },
  title: { fontSize: 28, fontWeight: "900", marginTop: 6 },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  tagline: { fontSize: 14, marginTop: 6, marginBottom: 20 },
  quickActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 },
  healthGrid: { gap: 8, marginBottom: 20 },
  healthCard: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  healthTitle: { fontSize: 14, fontWeight: "800" },
  summaryRow: { flexDirection: "row", gap: 10, marginBottom: 28 },
  insightRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: -18, marginBottom: 28 },
  summaryCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 4,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  summaryValue: { fontSize: 26, fontWeight: "900" },
  summaryGridCard: { flexBasis: "47%", flexGrow: 1 },
  summaryLabel: { fontSize: 12, lineHeight: 16 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionEyebrow: { fontSize: 11, fontWeight: "bold", letterSpacing: 1.4 },
  sectionTitle: { fontSize: 21, fontWeight: "800", marginTop: 2 },
  viewAll: { fontSize: 13, fontWeight: "bold", paddingBottom: 3 },
  scheduleList: { gap: 12, marginBottom: 28 },
  dashboardFilters: { gap: 8, marginBottom: 12 },
  filterChip: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  nextSession: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  nextIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  nextEyebrow: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  nextTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  nextMeta: { color: "#FFFFFF", fontSize: 13, opacity: 0.9 },
  attentionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  attentionHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  attentionItem: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 8,
  },
  attentionName: { fontSize: 14, fontWeight: "800" },
  scheduleGroup: { gap: 10 },
  groupLabel: { fontSize: 11, fontWeight: "bold", letterSpacing: 1.3 },
  scheduleCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: 14,
    gap: 12,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  scheduleTabs: { flexDirection: "row", gap: 8, marginTop: 12, marginBottom: 12 },
  scheduleTab: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  completedCard: { opacity: 0.7 },
  scheduleHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  scheduleText: { flex: 1, gap: 5 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 10, fontWeight: "900", letterSpacing: 0.6 },
  completedText: { fontSize: 12, fontWeight: "bold" },
  eventTitle: { fontSize: 17, fontWeight: "800" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 13 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  chipText: { fontSize: 13, fontWeight: "bold" },
  disabled: { opacity: 0.5 },
  attendance: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  attendanceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
  },
  attendanceName: { fontSize: 15, fontWeight: "600" },
  skeletonCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 9 },
  skeletonLine: { height: 9, borderRadius: 5, opacity: 0.65 },
  skeletonLong: { width: "72%" },
  skeletonShort: { width: "38%" },
  errorText: { fontSize: 13 },
  emptyState: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: "bold" },
  emptyDescription: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  toolsHeader: { marginBottom: 12, marginTop: 12 },
});
