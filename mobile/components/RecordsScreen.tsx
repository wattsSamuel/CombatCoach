import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, Share, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { router, useFocusEffect, useLocalSearchParams, usePreventRemove } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  Button,
  Card,
  ChoiceChip,
  Field,
  FormSection,
  FormSummary,
  Label,
  Page,
  s,
} from "./CoachUI";
import { useAppTheme } from "../contexts/ThemeContext";
import { ClockTimePicker, DatePicker, OptionPicker } from "./TimePickers";
import * as Crypto from "expo-crypto";
import {
  cancelBookingReminder,
  scheduleClassReminder,
} from "../utils/bookingReminders";
import {
  completeClass,
  Entry,
  Fields,
  Kind,
  list,
  remove,
  save,
  saveMany,
} from "../repositories/records";
import { compareUpcomingDate, parseDateKey as parseDate, normaliseDateKey, startTimestamp, toDateKey as dateKey } from "../utils/dates";
import { packageStudent, parseIds } from "../utils/coaching";
import { ClientBookingHistory, StudentAttendance, StudentPaymentInfo } from "./records/StudentSections";
import { EarningsReport } from "./records/EarningsReport";
import ClassPayFields, { ClassPaySummary } from "./records/ClassPayFields";
import ClassCalendar from "./records/ClassCalendar";
import { addId, isRosterFull, parseCapacity, promoteFromWaitlist, removeId } from "../utils/roster";
import LinkList from "./LinkList";
import MediaAttachments from "./MediaAttachments";
import { parseAttachments } from "../utils/attachments";
import { deleteAttachmentFiles } from "../utils/attachmentFiles";
import { classPay } from "../utils/classPay";
import { markPtPaid, setMissingPtRates, setPtRate } from "../utils/sessionActions";
import { hapticError, hapticSuccess, hapticWarning } from "../utils/haptics";
import { useFeedback } from "../contexts/FeedbackContext";
import type { PaymentChannel } from "../utils/paymentMessaging";
import { getCombos } from "../repositories/comboRepository";
import { refreshDailySummaries } from "../utils/dailySummary";
import {
  applyTemplate,
  deleteTemplate,
  getTemplates,
  ReusableTemplate,
  saveTemplate,
} from "../repositories/templateRepository";
import {
  ClassScheduleRecord,
  findClassBookingConflict,
  findClassConflict,
  weeklyDates,
} from "../utils/bookingSchedule";
import AsyncState from "./AsyncState";
import CalendarColorPicker from "./CalendarColorPicker";
import { calendarColors } from "../constants/calendarColors";
import StudentProgress from "./records/StudentProgress";
import StudentCommunications from "./records/StudentCommunications";
import { removeScheduleCalendarEvent, syncScheduleCalendarEvent } from "../utils/calendarIntegration";

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function historyDateKey(value: string | undefined) {
  if (!value) return undefined;
  const date = parseDate(value.slice(0, 10));
  if (!date) return undefined;
  return value.includes("T") ? dateKey(new Date(value)) : value.slice(0, 10);
}

function reminderIsTooLate(date: string, time: string, minutesBefore: number) {
  const startsAt = startTimestamp(date, time);
  return (
    startsAt !== undefined &&
    startsAt > Date.now() &&
    startsAt - minutesBefore * 60 * 1000 <= Date.now()
  );
}

function defaultRecordFields(kind: Kind, today: string, classDate = today): Fields {
  return kind === "classes"
    ? {
        date: classDate,
        classReminderEnabled: "false",
        classReminderMinutes: "60",
        rosterStudentIds: "[]",
      }
    : kind === "students"
      ? { status: "Active" }
      : kind === "progress" || kind === "journal" || kind === "history" || kind === "packages" || kind === "gradings"
        ? {
            date: today,
            ...(kind === "progress" ? { rating: "3" } : {}),
            ...(kind === "packages" ? { paid: "Paid" } : {}),
          }
        : {};
}

function readRosterIds(value: string | undefined) {
  if (!value) return { ids: [] as string[] };
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      Array.isArray(parsed) &&
      parsed.every((id) => typeof id === "string")
    ) {
      return { ids: parsed };
    }
  } catch {
    return { ids: [] as string[], error: "Saved class roster data is invalid." };
  }
  return { ids: [] as string[], error: "Saved class roster data is invalid." };
}

const classTemplateKeys = [
  "name",
  "coachPayMethod",
  "coachPayRate",
  "duration",
  "capacity",
  "warmup",
  "drills",
  "sparring",
  "notes",
] as const;

export type Spec = {
  key: string;
  label: string;
  required?: boolean;
  multiline?: boolean;
  numeric?: boolean;
  type?: "date" | "time" | "student" | "links" | "media" | "color";
  options?: string[];
};

function StudentProfileHeader({ student }: { student: Entry }) {
  const { colors } = useAppTheme();
  const name = student.fields.name?.trim() || "Unnamed student";
  const status = student.fields.status || "Active";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join("");
  const details = [
    { label: "Experience", value: student.fields.level },
    { label: "Training group", value: student.fields.group },
    { label: "Package started", value: student.fields.ptPackageStart },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value));
  const active = status !== "Inactive";

  return (
    <View style={styles.studentProfile}>
      <View style={styles.studentHeader}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.studentAvatar,
            {
              backgroundColor: student.fields.calendarColor || colors.primary,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={styles.studentInitials}>{initials || "?"}</Text>
        </View>
        <View style={styles.studentIdentity}>
          <Text style={[styles.studentName, { color: colors.text }]}>{name}</Text>
          <Text style={[styles.studentMetaLabel, { color: colors.secondaryText }]}>
            Student profile
          </Text>
        </View>
        <View
          style={[
            styles.studentStatus,
            {
              backgroundColor: active ? `${colors.success}20` : `${colors.accentText}20`,
            },
          ]}
        >
          <View
            style={[
              styles.studentStatusDot,
              { backgroundColor: active ? colors.success : colors.accentText },
            ]}
          />
          <Text
            style={[
              styles.studentStatusText,
              { color: active ? colors.success : colors.accentText },
            ]}
          >
            {status}
          </Text>
        </View>
      </View>
      {details.length > 0 && (
        <View style={[styles.studentDetails, { borderColor: colors.border }]}>
          {details.map(detail => (
            <View key={detail.label} style={styles.studentDetail}>
              <Text style={[styles.studentDetailLabel, { color: colors.secondaryText }]}>
                {detail.label}
              </Text>
              <Text style={[styles.studentDetailValue, { color: colors.text }]}>
                {detail.value}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const classReminderOptions = [
  { label: "15 minutes before", value: "15" },
  { label: "1 hour before", value: "60" },
  { label: "1 day before", value: "1440" },
];

export default function RecordsScreen({
  kind,
  title,
  specs,
}: {
  kind: Kind;
  title: string;
  specs: Spec[];
}) {
  const { colors } = useAppTheme();
  const showFeedback = useFeedback();
  const today = dateKey(new Date());
  const initialFields = defaultRecordFields(kind, today);
  const [rows, setRows] = useState<Entry[]>([]);
  const {
    id: recordIdParam,
    comboId: comboIdParam,
    create: createParam,
    view: viewParam,
  } = useLocalSearchParams<{ id?: string; comboId?: string; create?: string; view?: string }>();
  const recordId = typeof recordIdParam === "string" ? recordIdParam : "";
  const comboId = typeof comboIdParam === "string" ? comboIdParam : "";
  const openCreateForm = createParam === "true";
  const [recordsLoaded, setRecordsLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [fields, setFields] = useState<Fields>(initialFields);
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [studentView, setStudentView] = useState<"students" | "earnings">(
    viewParam === "earnings" ? "earnings" : "students"
  );
  const [selectedStudentId, setSelectedStudentId] = useState("all");
  const [studentFormOpen, setStudentFormOpen] = useState(openCreateForm);
  const [expandedStudentId, setExpandedStudentId] = useState("");
  const [studentProfileTab, setStudentProfileTab] = useState<
    "overview" | "payments" | "progress" | "communications"
  >("overview");
  const [bookingRows, setBookingRows] = useState<Entry[]>();
  const [purchaseRows, setPurchaseRows] = useState<Entry[]>([]);
  const [progressRows, setProgressRows] = useState<Entry[]>([]);
  const [communicationSettings, setCommunicationSettings] = useState<Fields>({});
  const [bookingError, setBookingError] = useState("");
  const [classStudents, setClassStudents] = useState<Entry[]>([]);
  const [attendanceClasses, setAttendanceClasses] = useState<Entry[]>([]);
  const [classStudentsError, setClassStudentsError] = useState("");
  const [classTemplates, setClassTemplates] = useState<Entry[]>([]);
  const [classTemplatesError, setClassTemplatesError] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [applyClassCostToSeries, setApplyClassCostToSeries] = useState(false);
  const [reusableTemplates, setReusableTemplates] = useState<ReusableTemplate[]>([]);
  const [selectedReusableTemplate, setSelectedReusableTemplate] = useState("");
  const [baselineFields, setBaselineFields] = useState<Fields>(initialFields);
  const [planLibrary, setPlanLibrary] = useState<
    { value: string; label: string; line: string }[]
  >([]);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatCount, setRepeatCount] = useState("4");
  const [statusMessage, setStatusMessage] = useState("");
  const [statusWarning, setStatusWarning] = useState(false);
  const [selectedClassDate, setSelectedClassDate] = useState(today);
  const [classMonth, setClassMonth] = useState(() => monthStart(new Date()));
  const [currency, setCurrency] = useState("GBP");
  const [profileCoachName, setProfileCoachName] = useState("");
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>("share");
  const [paymentTemplate, setPaymentTemplate] = useState("");
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [classEarningsError, setClassEarningsError] = useState("");
  const [classEarningsLoading, setClassEarningsLoading] = useState(true);
  const [recentlyDeleted, setRecentlyDeleted] = useState<Entry>();
  const pageRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const formOffset = useRef(0);
  const hasUnsavedChanges =
    JSON.stringify(fields) !== JSON.stringify(baselineFields) ||
    repeatWeekly ||
    applyClassCostToSeries;
  usePreventRemove(hasUnsavedChanges, ({ repeat }) => {
    Alert.alert(
      "Discard record changes?",
      "Your unsaved changes will be lost.",
      [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: repeat },
      ]
    );
  });

  const refresh = useCallback(async () => {
    setRecordsLoaded(false);
    try {
      setRows(await list(kind));
      setError("");
      
      try {
        const settings = await list("settings");
        const profile = settings.find((row) => row.id === "timer-defaults") ?? settings[0];
        setCommunicationSettings(profile?.fields ?? {});
        setCurrency(profile?.fields.currency ?? "GBP");
        setProfileCoachName(profile?.fields.coachName?.trim() ?? "");
        const channel = profile?.fields.paymentChannel;
        setPaymentChannel(channel === "sms" || channel === "email" ? channel : "share");
        setPaymentTemplate(profile?.fields.paymentReminderTemplate ?? "");
        setProfileLoaded(true);
        setProfileError("");
      } catch (cause) {
        setCurrency("GBP");
        setProfileLoaded(false);
        setProfileError(String(cause));
      }
      
      setRecordsLoaded(true);

      if (kind === "students" || kind === "classes") {
        try {
          setBookingRows(await list("bookings"));
          setPurchaseRows(kind === "students" ? await list("packages") : []);
          setBookingError("");
        } catch (cause) {
          setBookingRows(undefined);
          setBookingError(String(cause));
        }
      } else {
        setBookingRows(undefined);
        setBookingError("");
      }

      if (kind === "classes") {
        try {
          setClassStudents(await list("students"));
          setClassStudentsError("");
        } catch (cause) {
          setClassStudents([]);
          setClassStudentsError(String(cause));
        }
        try {
          setClassTemplates(await list("class-templates"));
          setClassTemplatesError("");
        } catch (cause) {
          setClassTemplates([]);
          setClassTemplatesError(String(cause));
        }
        const [savedDrills, savedCombos] = await Promise.all([
          list("drills").catch(() => []),
          getCombos().catch(() => []),
        ]);
        setPlanLibrary([
          ...savedDrills.flatMap((drill) =>
            drill.fields.name
              ? [{
                  value: `drill:${drill.id}`,
                  label: `Drill: ${drill.fields.name}`,
                  line: `${drill.fields.name}${drill.fields.duration ? ` (${drill.fields.duration} min)` : ""}`,
                }]
              : []
          ),
          ...savedCombos.map((combo) => ({
            value: `combo:${combo.id}`,
            label: `Combo: ${combo.name}`,
            line: `${combo.name}: ${combo.techniques.join(" - ")}`,
          })),
        ]);
      } else {
        setPlanLibrary([]);
        setClassStudents([]);
        setClassStudentsError("");
        setClassTemplates([]);
        setClassTemplatesError("");
      }

      if (kind !== "classes") {
        try {
          setReusableTemplates(await getTemplates(kind));
        } catch (cause) {
          setReusableTemplates([]);
          setError(String(cause));
        }
      }

      if (kind === "students") {
        setClassEarningsLoading(true);
        try {
          setAttendanceClasses(await list("classes"));
          setProgressRows(await list("progress"));
          setClassEarningsError("");
        } catch (cause) {
          setAttendanceClasses([]);
          setClassEarningsError(String(cause));
        } finally {
          setClassEarningsLoading(false);
        }
      }
      if (kind !== "classes" && specs.some((field) => field.type === "student")) {
        try {
          setClassStudents(await list("students"));
          setClassStudentsError("");
        } catch (cause) {
          setClassStudents([]);
          setClassStudentsError(String(cause));
        }
      }
    } catch (cause) {
      setError(String(cause));
      setRecordsLoaded(true);
    }
  }, [kind, specs]);

  const pullToRefresh = useCallback(() => {
    setRefreshing(true);
    void refresh().finally(() => setRefreshing(false));
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const calendarDays = useMemo(() => {
    const first = monthStart(classMonth);
    const dayCount = new Date(
      classMonth.getFullYear(),
      classMonth.getMonth() + 1,
      0
    ).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - first.getDay() + 1;
      return day > 0 && day <= dayCount
        ? new Date(classMonth.getFullYear(), classMonth.getMonth(), day)
        : undefined;
    });
  }, [classMonth]);

  const classesPerDay = useMemo(
    () =>
      rows.reduce<Record<string, number>>((counts, row) => {
        const date = row.fields.date;
        if (date) counts[date] = (counts[date] ?? 0) + 1;
        return counts;
      }, {}),
    [rows]
  );

  const templateOptions = [
    { label: "Choose a saved class plan", value: "" },
    ...classTemplates.map((template) => ({
      label: `${template.fields.name ?? "Untitled class"}${template.fields.coach ? ` · ${template.fields.coach}` : ""}`,
      value: template.id,
    })),
  ];
  const rosterState = kind === "classes"
    ? readRosterIds(fields.rosterStudentIds)
    : { ids: [] as string[] };
  const rosterNames = rosterState.ids.map((id) =>
    classStudents.find((student) => student.id === id)?.fields.name ?? id
  );
  const capacity =
    fields.capacity?.trim() ? Number(fields.capacity) : undefined;
  const rosterOverCapacity =
    capacity !== undefined &&
    Number.isInteger(capacity) &&
    capacity > 0 &&
    rosterState.ids.length > capacity;

  const selectedRows = useMemo(
    () =>
      rows.filter((row) =>
        Object.values(row.fields)
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [rows, search]
  );
  const visibleRows =
    kind === "classes"
      ? selectedRows
          .filter((row) => row.fields.date === selectedClassDate)
          .sort((left, right) =>
            compareUpcomingDate(
              left.fields.date,
              left.fields.startTime ?? left.fields.time,
              right.fields.date,
              right.fields.startTime ?? right.fields.time,
              today
            )
          )
      : kind === "students"
        ? selectedRows
            .filter(row => selectedStudentId === "all" || row.id === selectedStudentId)
            .sort((left, right) =>
              (left.fields.name ?? "").localeCompare(right.fields.name ?? "")
            )
        : [...selectedRows].sort((left, right) =>
          compareUpcomingDate(
            left.fields.date,
            left.fields.time,
            right.fields.date,
            right.fields.time,
            today
          )
        );
  const historyMinutes = useMemo(
    () =>
      rows.reduce(
        (total, row) =>
          total +
          (Number.isFinite(Number(row.fields.duration))
            ? Math.max(0, Number(row.fields.duration))
            : 0),
        0
      ),
    [rows]
  );
  const historyTrend = useMemo(() => {
    const todayDate = parseDate(today) ?? new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(
        todayDate.getFullYear(),
        todayDate.getMonth(),
        todayDate.getDate() - 6 + index
      );
      const key = dateKey(date);
      return {
        key,
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        count: rows.filter(
          (row) => historyDateKey(row.fields.date) === key
        ).length,
      };
    });
  }, [rows, today]);
  const historyTrendMax = Math.max(1, ...historyTrend.map((day) => day.count));

  const chooseClassDate = (date: Date) => {
    const key = dateKey(date);
    setSelectedClassDate(key);
    setClassMonth(monthStart(date));
    if (!editing) {
      setFields((current) => ({ ...current, date: key }));
    }
  };

  const moveClassMonth = (amount: number) => {
    chooseClassDate(
      new Date(
        classMonth.getFullYear(),
        classMonth.getMonth() + amount,
        1
      )
    );
  };

  const reset = (classDate = selectedClassDate) => {
    const nextFields = defaultRecordFields(kind, today, classDate);
    setFields(nextFields);
    setBaselineFields(nextFields);
    setEditing(undefined);
    setRepeatWeekly(false);
    setRepeatCount("4");
    setApplyClassCostToSeries(false);
    setSelectedTemplateId("");
    setStatusMessage("");
    setStatusWarning(false);
    if (kind === "students") setStudentFormOpen(false);
  };

  const toggleStudentForm = () => {
    if (!studentFormOpen) {
      reset();
      setStudentFormOpen(true);
      requestAnimationFrame(() =>
        pageRef.current?.scrollTo({ y: formOffset.current, animated: true })
      );
      return;
    }
    if (!hasUnsavedChanges) {
      reset();
      return;
    }
    Alert.alert(
      "Discard changes?",
      "Your unsaved record changes will be lost.",
      [
        { text: "Keep editing", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => reset() },
      ]
    );
  };

  const loadClassTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (!templateId) return;
    const template = classTemplates.find((row) => row.id === templateId);
    if (!template) {
      setError("The selected class template could not be found.");
      return;
    }

    setFields((current) => ({
      ...current,
      ...Object.fromEntries(
        classTemplateKeys.map((key) => [
          key,
          template.fields[key] ?? "",
        ])
      ),
    }));
    setError("");
    setStatusMessage("Class plan loaded. Date, time, roster, and reminder settings were kept.");
  };

  const saveClassTemplate = (updateSelected = false) => {
    if (!fields.name?.trim()) {
      setError("Enter a class name before saving it as a template.");
      return;
    }
    const templateFields: Fields = Object.fromEntries(
      classTemplateKeys.map((key) => [key, fields[key]?.trim() ?? ""])
    );
    void perform(async () => {
      const currentTemplate = updateSelected
        ? classTemplates.find((row) => row.id === selectedTemplateId)
        : undefined;
      if (updateSelected && !currentTemplate) {
        throw new Error("Choose a saved class template to update.");
      }
      const templateId = await save(
        "class-templates",
        templateFields,
        currentTemplate?.id
      );
      setSelectedTemplateId(templateId);
      return `${updateSelected ? "Updated" : "Saved"} "${templateFields.name}" as a class template.`;
    });
  };

  const confirmDeleteTemplate = () => {
    const template = classTemplates.find(
      (row) => row.id === selectedTemplateId
    );
    if (!template) return;
    Alert.alert(
      "Delete class template?",
      `Delete "${template.fields.name ?? "Untitled class"}"? Existing classes will not be affected.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            void perform(async () => {
              await remove("class-templates", template.id);
              setSelectedTemplateId("");
              return "Class template deleted.";
            }),
        },
      ]
    );
  };

  const loadReusableTemplate = (templateId: string) => {
    setSelectedReusableTemplate(templateId);
    const template = reusableTemplates.find(row => row.id === templateId);
    if (!template) return;
    try {
      setFields(current => ({
        ...current,
        ...applyTemplate(template),
      }));
      setEditing(undefined);
      setStatusMessage(`Loaded "${template.fields.templateName}" template.`);
      setError("");
    } catch (cause) {
      setError(String(cause));
    }
  };

  const saveCurrentAsTemplate = () => {
    const templateName =
      fields.name?.trim() ||
      fields.client?.trim() ||
      fields.student?.trim() ||
      `${title} template`;
    void perform(async () => {
      const existing = reusableTemplates.find(
        row => row.fields.templateName.toLowerCase() === templateName.toLowerCase()
      );
      const id = await saveTemplate(kind, templateName, fields, existing?.id);
      setSelectedReusableTemplate(id);
      setReusableTemplates(await getTemplates(kind));
      return `${existing ? "Updated" : "Saved"} "${templateName}" as a template.`;
    });
  };

  const perform = async (
    action: () => Promise<string | void | { message: string; warning?: boolean }>
  ) => {
    if (busy) return;
    setBusy(true);
    let message = "";
    let warning = false;
    let actionError = "";
    setStatusMessage("");
    setStatusWarning(false);
    try {
      const result = await action();
      if (typeof result === "string") {
        message = result;
      } else if (result) {
        message = result.message;
        warning = Boolean(result.warning);
      }
    } catch (cause) {
      actionError = String(cause);
      hapticError();
    }
    await refresh();
    if (actionError) {
      setError(actionError);
    } else if (message) {
      setError("");
      setStatusMessage(message);
      setStatusWarning(warning);
      if (warning) hapticWarning();
      else hapticSuccess();
      showFeedback({ message, tone: warning ? "neutral" : "success" });
    }
    if (actionError) showFeedback({ message: actionError, tone: "error" });
    setBusy(false);
  };

  const submit = () => {
    if (specs.some((field) => field.required && !fields[field.key]?.trim())) {
      setError("Please complete required fields.");
      return;
    }
    const savedFields = { ...fields };
    let classEntries: { id: string; fields: Fields }[] | undefined;

    if (kind === "students" && !editing && !savedFields.calendarColor) {
      const used = new Set(rows.map(row => row.fields.calendarColor).filter(Boolean));
      savedFields.calendarColor =
        calendarColors.find(color => !used.has(color)) ??
        calendarColors[rows.length % calendarColors.length];
    }

    if (kind === "classes") {
      if (profileCoachName) savedFields.coach = profileCoachName;
      const pay = classPay(fields);
      if (pay.kind === "invalid") {
        setError(pay.error);
        return;
      }
      if (applyClassCostToSeries && editing && fields.seriesId && !fields.coachPayRate?.trim()) {
        setError("Enter a coach pay amount before applying it to the weekly block.");
        return;
      }
      if (fields.startTime >= fields.endTime) {
        setError("End time must be later than start time.");
        return;
      }
      if (
        fields.status === "Completed" &&
        fields.classReminderEnabled === "true"
      ) {
        setError("Completed classes cannot have a reminder.");
        return;
      }
      if (
        fields.capacity?.trim() &&
        (!Number.isInteger(Number(fields.capacity)) ||
          Number(fields.capacity) < 1)
      ) {
        setError("Class capacity must be a positive whole number.");
        return;
      }
      if (rosterState.error) {
        setError(rosterState.error);
        return;
      }
      delete savedFields.time;
      if (!recordsLoaded || bookingRows === undefined) {
        setError("Loading schedules. Try saving this class again in a moment.");
        return;
      }
      if (bookingError !== "") {
        setError(`Could not check PT booking conflicts: ${bookingError}`);
        return;
      }

      const occurrenceCount = !editing && repeatWeekly ? Number(repeatCount) : 1;
      if (
        !Number.isInteger(occurrenceCount) ||
        occurrenceCount < 1 ||
        occurrenceCount > 52 ||
        (repeatWeekly && occurrenceCount < 2)
      ) {
        setError("Weekly class count must be between 2 and 52.");
        return;
      }

      let dates: string[];
      try {
        dates = weeklyDates(fields.date, occurrenceCount);
      } catch (cause) {
        setError(String(cause));
        return;
      }

      const seriesId = occurrenceCount > 1 ? Crypto.randomUUID() : undefined;
      classEntries = dates.map((date, index) => {
        const occurrenceFields: Fields = { ...savedFields, date };
        if (seriesId) {
          occurrenceFields.seriesId = seriesId;
          occurrenceFields.seriesIndex = String(index + 1);
          occurrenceFields.seriesCount = String(occurrenceCount);
        }
        return {
          id: index === 0 && editing ? editing : Crypto.randomUUID(),
          fields: occurrenceFields,
        };
      });

      try {
        for (const entry of classEntries) {
          const candidate: ClassScheduleRecord = entry;
          const classConflict = findClassConflict(
            rows,
            candidate,
            editing && classEntries.length === 1 ? editing : undefined
          );
          if (classConflict) {
            setError(
              `This class overlaps ${classConflict.conflict.fields.name ?? "another class"} at ${classConflict.conflict.fields.startTime ?? classConflict.conflict.fields.time ?? "an unknown time"} on ${classConflict.conflict.fields.date ?? "the selected date"}.`
            );
            return;
          }
          const bookingConflict = findClassBookingConflict(
            bookingRows,
            candidate
          );
          if (bookingConflict) {
            setError(
              `This class overlaps a PT booking with ${bookingConflict.conflict.fields.client ?? "another client"} at ${bookingConflict.conflict.fields.time ?? "an unknown time"} on ${bookingConflict.conflict.fields.date ?? "the selected date"}.`
            );
            return;
          }
        }
      } catch (cause) {
        setError(String(cause));
        return;
      }
    }

    void perform(async () => {
      if (kind === "classes") {
        const entries = classEntries ?? [];
        const previousReminderIds = editing
          ? [rows.find((row) => row.id === editing)?.fields.classNotificationId]
              .filter((id): id is string => Boolean(id))
          : [];
        const newReminderIds: string[] = [];
        let reminderWarning = "";

        for (const entry of entries) {
          delete entry.fields.classNotificationId;
        }
        if (savedFields.classReminderEnabled === "true") {
          const reminderMinutes = Number(savedFields.classReminderMinutes ?? "60");
          for (const entry of entries) {
            try {
              const notificationId = await scheduleClassReminder({
                id: entry.id,
                name: entry.fields.name ?? "Class",
                date: entry.fields.date ?? "",
                time: entry.fields.startTime ?? "",
                minutesBefore: reminderMinutes,
              });
              if (notificationId) {
                entry.fields.classNotificationId = notificationId;
                newReminderIds.push(notificationId);
              } else if (
                reminderIsTooLate(
                  entry.fields.date ?? "",
                  entry.fields.startTime ?? "",
                  reminderMinutes
                )
              ) {
                reminderWarning =
                  "Class saved, but its reminder time has passed; no reminder was scheduled.";
              }
            } catch (cause) {
              reminderWarning = `Classes saved without reminders: ${String(cause)}`;
              for (const notificationId of newReminderIds) {
                try {
                  await cancelBookingReminder(notificationId);
                } catch (cancelCause) {
                  reminderWarning += ` Could not cancel a partially scheduled reminder: ${String(cancelCause)}`;
                }
              }
              for (const occurrence of entries) {
                delete occurrence.fields.classNotificationId;
              }
              newReminderIds.length = 0;
              break;
            }
          }
        }
        try {
          if (entries.length > 1) {
            await saveMany("classes", entries);
          } else if (entries[0]) {
            await save("classes", entries[0].fields, entries[0].id);
          }
          for (const entry of entries) {
            await syncScheduleCalendarEvent(entry, "Class", profileCoachName);
          }
          if (applyClassCostToSeries && editing && fields.seriesId && entries[0]) {
            const siblingUpdates = rows
              .filter(row =>
                row.id !== editing &&
                row.fields.seriesId === fields.seriesId
              )
              .map(row => ({
                id: row.id,
                fields: {
                  ...row.fields,
                  coachPayMethod: entries[0].fields.coachPayMethod || "Fixed",
                  coachPayRate: entries[0].fields.coachPayRate,
                },
              }));
            if (siblingUpdates.length > 0) {
              await saveMany("classes", siblingUpdates);
            }
          }
        } catch (cause) {
          for (const notificationId of newReminderIds) {
            try {
              await cancelBookingReminder(notificationId);
            } catch (cancelCause) {
              reminderWarning += ` Could not cancel a new reminder: ${String(cancelCause)}`;
            }
          }
          throw new Error(
            `${String(cause)}${reminderWarning ? ` ${reminderWarning}` : ""}`
          );
        }

        for (const previousReminderId of previousReminderIds) {
          try {
            await cancelBookingReminder(previousReminderId);
          } catch (cause) {
            reminderWarning = `${reminderWarning ? `${reminderWarning} ` : ""}Class saved, but the previous reminder could not be canceled: ${String(cause)}`;
          }
        }
        const firstDate = entries[0]?.fields.date ?? selectedClassDate;
        setSelectedClassDate(firstDate);
        const parsedDate = parseDate(firstDate);
        if (parsedDate) setClassMonth(monthStart(parsedDate));
        reset(firstDate);
        setApplyClassCostToSeries(false);
        const feedback = [
          applyClassCostToSeries && editing
            ? "Coach pay applied to the weekly block."
            : "",
          entries.length > 1
            ? `Saved ${entries.length} weekly class occurrences.`
            : editing ? "Class updated." : "",
          reminderWarning,
        ]
          .filter(Boolean)
          .join(" ");
        return feedback
          ? { message: feedback, warning: Boolean(reminderWarning) }
          : undefined;
      }
      await save(kind, savedFields, editing);
      reset();
    });
  };

  const complete = (row: Entry) =>
    void perform(async () => {
      const historyFields: Fields = {
        ...row.fields,
        date: new Date().toISOString(),
        source: "Class",
      };
      delete historyFields.classReminderEnabled;
      delete historyFields.classReminderMinutes;
      delete historyFields.classNotificationId;
      const completedFields: Fields = {
        ...row.fields,
        status: "Completed",
        classReminderEnabled: "false",
      };
      delete completedFields.classNotificationId;
      await completeClass(
        row.id,
        completedFields,
        `class-${row.id}`,
        historyFields
      );
      await syncScheduleCalendarEvent(
        { id: row.id, fields: completedFields },
        "Class",
        profileCoachName
      );
      try {
        await cancelBookingReminder(row.fields.classNotificationId);
      } catch (cause) {
        return {
          message: `Class completed, but its reminder could not be canceled: ${String(cause)}`,
          warning: true,
        };
      }
    });

  const setField = (key: string, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
    setStatusMessage("");
    if (kind === "classes" && key === "date") {
      const date = parseDate(value);
      if (date) {
        setSelectedClassDate(value);
        setClassMonth(monthStart(date));
      }
    }
  };

  const addToPlan = (value: string) => {
    const item = planLibrary.find((entry) => entry.value === value);
    if (!item) return;
    setFields((current) => ({
      ...current,
      drills: `${current.drills ? `${current.drills}\n` : ""}- ${value.startsWith("combo:") ? "Combo: " : ""}${item.line}`,
    }));
    setStatusMessage("");
  };

  const waitlistIds = parseIds(fields.waitlistStudentIds);
  const addToWaitlist = (studentId: string) =>
    setField("waitlistStudentIds", JSON.stringify(addId(waitlistIds, studentId)));
  const removeFromWaitlist = (studentId: string) =>
    setField("waitlistStudentIds", JSON.stringify(removeId(waitlistIds, studentId)));
  const moveToRoster = (studentId: string) => {
    const roster = readRosterIds(fields.rosterStudentIds);
    if (roster.error) {
      setError(roster.error);
      return;
    }
    setFields((current) => {
      const next = promoteFromWaitlist(roster.ids, parseIds(current.waitlistStudentIds), studentId);
      return {
        ...current,
        rosterStudentIds: JSON.stringify(next.roster),
        waitlistStudentIds: JSON.stringify(next.waitlist),
      };
    });
  };

  const toggleRosterStudent = (studentId: string) => {
    const roster = readRosterIds(fields.rosterStudentIds);
    if (roster.error) {
      setError(roster.error);
      return;
    }
    if (roster.ids.includes(studentId)) {
      setField(
        "rosterStudentIds",
        JSON.stringify(roster.ids.filter((id) => id !== studentId))
      );
      return;
    }
    if (waitlistIds.includes(studentId)) removeFromWaitlist(studentId);

    const maxCapacity = parseCapacity(fields.capacity);
    const addStudent = () =>
      setField(
        "rosterStudentIds",
        JSON.stringify([...roster.ids, studentId])
      );
    if (isRosterFull(roster.ids.length, fields.capacity)) {
      const studentName =
        classStudents.find((student) => student.id === studentId)?.fields.name ??
        "this student";
      Alert.alert(
        "Class capacity reached",
        `Adding ${studentName} will put the roster over its capacity of ${maxCapacity}.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Join waitlist", onPress: () => addToWaitlist(studentId) },
          { text: "Add anyway", onPress: addStudent },
        ]
      );
      return;
    }
    addStudent();
  };

  const edit = (row: Entry) => {
    const editFields =
      kind === "classes"
        ? {
            ...row.fields,
            startTime: row.fields.startTime ?? row.fields.time ?? "",
            endTime: row.fields.endTime ?? "",
          }
        : kind === "journal" || kind === "history"
          ? { ...row.fields, date: normaliseDateKey(row.fields.date) ?? row.fields.date ?? "" }
          : row.fields;
    setFields(editFields);
    setBaselineFields(editFields);
    setEditing(row.id);
    if (kind === "students") {
      setStudentView("students");
      setStudentFormOpen(true);
    }
    setError("");
    setStatusMessage("");
    setRepeatWeekly(false);
    setRepeatCount("4");
    setApplyClassCostToSeries(false);
    setSelectedTemplateId("");

    if (kind === "classes") {
      const date = parseDate(editFields.date ?? "");
      if (date) {
        setSelectedClassDate(dateKey(date));
        setClassMonth(monthStart(date));
      }
    }
    requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
  };

  const cancelClassSeries = () => {
    if (!fields.seriesId) return;
    const series = rows.filter(row => row.fields.seriesId === fields.seriesId);
    if (series.length === 0) return;
    Alert.alert(
      "Cancel weekly class block?",
      `Cancel all ${series.length} classes in this block? Coach pay and plan details will be retained.`,
      [
        { text: "Keep block", style: "cancel" },
        {
          text: "Cancel block",
          style: "destructive",
          onPress: () => void perform(async () => {
            await Promise.all(series.map(row =>
              cancelBookingReminder(row.fields.classNotificationId).catch(() => undefined)
            ));
            for (const row of series) await removeScheduleCalendarEvent(row);
            await saveMany("classes", series.map(row => {
              const next: Fields = { ...row.fields, status: "Cancelled" };
              delete next.classNotificationId;
              delete next.calendarEventId;
              delete next.calendarId;
              return { id: row.id, fields: next };
            }));
            showFeedback({
              message: `${series.length} classes cancelled.`,
              actionLabel: "Undo",
              onAction: async () => {
                await saveMany("classes", series.map(row => ({ id: row.id, fields: row.fields })));
                await refresh();
              },
            });
            return `${series.length} classes cancelled.`;
          }),
        },
      ]
    );
  };

  const duplicateClass = (row: Entry) => {
    const duplicated: Fields = {
      ...row.fields,
      date: selectedClassDate,
      status: "Planned",
      startTime: row.fields.startTime ?? row.fields.time ?? "",
      rosterStudentIds: row.fields.rosterStudentIds ?? "[]",
    };
    delete duplicated.classNotificationId;
    delete duplicated.calendarEventId;
    delete duplicated.calendarId;
    delete duplicated.time;
    setFields(duplicated);
    setEditing(undefined);
    setError("");
    setStatusMessage("Class copied. Adjust the date and time, then save it.");
    requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
  };

  const openedRecordId = useRef("");
  useEffect(() => {
    if (kind === "classes" && recordsLoaded) refreshDailySummaries();
  }, [kind, recordsLoaded, rows]);
  const openedCreateForm = useRef(false);
  useEffect(() => {
    if (!openCreateForm || !recordsLoaded || openedCreateForm.current) return;
    openedCreateForm.current = true;
    requestAnimationFrame(() => {
      if (kind === "students") setStudentFormOpen(true);
      pageRef.current?.scrollTo({ y: formOffset.current, animated: false });
    });
  }, [kind, openCreateForm, recordsLoaded]);
  useEffect(() => {
    if (!recordId || !recordsLoaded || openedRecordId.current === recordId) return;
    const row = rows.find((entry) => entry.id === recordId);
    openedRecordId.current = recordId;
    if (row) setTimeout(() => edit(row), 0);
    else setTimeout(() => setError("The selected record could not be found."), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId, recordsLoaded, rows]);
  const openedComboId = useRef("");
  useEffect(() => {
    if (kind !== "classes" || !comboId || openedComboId.current === comboId) return;
    openedComboId.current = comboId;
    void getCombos().then(combos => {
      const combo = combos.find(row => row.id === comboId);
      if (!combo) {
        setError("The selected combination could not be found.");
        return;
      }
      setFields(current => ({
        ...current,
        drills: `${current.drills ? `${current.drills}\n` : ""}- Combo: ${combo.name}: ${combo.techniques.join(" - ")}`,
      }));
      setStatusMessage(`Added "${combo.name}" to the class plan.`);
      requestAnimationFrame(() => pageRef.current?.scrollTo({ y: formOffset.current, animated: true }));
    }).catch(cause => setError(String(cause)));
  }, [comboId, kind]);

  const confirmDelete = (row: Entry) => {
    Alert.alert("Delete record?", "You can undo this while this screen stays open.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          void perform(async () => {
            if (kind === "classes") await removeScheduleCalendarEvent(row);
            await remove(kind, row.id);
            setRecentlyDeleted(row);
            const mediaKeys = specs.filter((field) => field.type === "media").map((field) => field.key);
            await deleteAttachmentFiles(mediaKeys.flatMap((key) => parseAttachments(row.fields[key])));
            if (kind === "classes") {
              try {
                await cancelBookingReminder(row.fields.classNotificationId);
              } catch (cause) {
                if (editing === row.id) reset();
                return {
                  message: `Class deleted, but its reminder could not be canceled: ${String(cause)}`,
                  warning: true,
                };

              }
            }
            if (editing === row.id) reset();
          }),
      },
    ]);
  };
  const undoDelete = async () => {
    if (!recentlyDeleted) return;
    setBusy(true);
    try {
      const restored = { ...recentlyDeleted.fields };
      delete restored.classNotificationId;
      delete restored.calendarEventId;
      delete restored.calendarId;
      if (
        kind === "classes" &&
        restored.classReminderEnabled === "true" &&
        restored.date &&
        (restored.startTime || restored.time) &&
        restored.status !== "Completed"
      ) {
        const notificationId = await scheduleClassReminder({
          id: recentlyDeleted.id,
          name: restored.name || "Class",
          date: restored.date,
          time: (restored.startTime || restored.time) as string,
          minutesBefore: Number(restored.classReminderMinutes || "60"),
        });
        if (notificationId) restored.classNotificationId = notificationId;
      }
      await save(kind, restored, recentlyDeleted.id);
      setRecentlyDeleted(undefined);
      await refresh();
      setStatusMessage("Record restored.");
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const renderField = (field: Spec) => {
    const label = field.label + (field.required ? " *" : "");
    const value = fields[field.key] ?? "";
    const onChange = (nextValue: string) => setField(field.key, nextValue);

    if (field.type === "color") {
      return (
        <CalendarColorPicker label={label} value={value} onChange={onChange} />
      );
    }
    if (field.type === "media") {
      return <MediaAttachments value={value} onChange={onChange} />;
    }
    if (field.type === "date") {
      return <DatePicker label={label} value={value} onChange={onChange} />;
    }
    if (field.type === "time") {
      return <ClockTimePicker label={label} value={value} onChange={onChange} />;
    }
    if (field.options) {
      return (
        <OptionPicker
          label={label}
          title={`Select ${field.label.toLowerCase()}`}
          placeholder={`Choose ${field.label.toLowerCase()}`}
          value={value}
          options={field.options.map((option) => ({ label: option, value: option }))}
          onChange={onChange}
        />
      );
    }
    if (field.type === "student") {
      const names = Array.from(
        new Set(
          classStudents
            .map((student) => student.fields.name?.trim())
            .filter((name): name is string => Boolean(name))
        )
      );
      return (
        <View>
          <OptionPicker
            label={label}
            title="Select a student"
            placeholder={names.length > 0 ? "Choose a student" : "Add students first"}
            value={value}
            options={[
              ...names.map((name) => ({ label: name, value: name })),
              ...(value && !names.includes(value) ? [{ label: `${value} (no longer available)`, value }] : []),
            ]}
            onChange={onChange}
          />
          {classStudentsError !== "" && (
            <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
              Students unavailable: {classStudentsError}
            </Text>
          )}
        </View>
      );
    }
    return (
      <Field
        label={label}
        required={field.required}
        multiline={field.multiline}
        numeric={field.numeric}
        value={value}
        onChange={onChange}
      />
    );
  };

  return (
    <Page
      scrollRef={pageRef}
      refreshing={refreshing}
      onRefresh={pullToRefresh}
      footer={
        kind === "students" && (studentView === "earnings" || !studentFormOpen)
          ? undefined
          : <Button
              title={busy ? "Saving on this device…" : editing ? (kind === "journal" ? "Update note" : "Update") : (kind === "journal" ? "Save note" : "Save")}
              onPress={submit}
              disabled={busy}
              accessibilityState={{ busy }}
            />
      }
    >
      {kind === "students" && (
        <View accessibilityRole="tablist" style={styles.studentTabs}>
          {([
            { value: "students", label: "Students" },
            { value: "earnings", label: "Earnings" },
          ] as const).map(tab => {
            const selected = studentView === tab.value;
            return (
              <TouchableOpacity
                key={tab.value}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setStudentView(tab.value)}
                style={[
                  styles.studentTab,
                  {
                    backgroundColor: selected ? colors.primary : colors.secondaryButton,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? "#FFFFFF" : colors.text,
                    fontWeight: "800",
                  }}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {kind === "students" && studentView === "students" && (
        <Card>
          <View style={styles.studentBrowserHeading}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>STUDENTS</Text>
              <Text style={[styles.studentBrowserCount, { color: colors.secondaryText }]}>
                {rows.length} student{rows.length === 1 ? "" : "s"}
              </Text>
            </View>
            <Button
              title={studentFormOpen ? "Close student form" : "Add a student"}
              secondary={studentFormOpen}
              compact
              onPress={toggleStudentForm}
            />
          </View>
          <OptionPicker
            label="View a student"
            title="View a student"
            placeholder="All students"
            value={selectedStudentId}
            options={[
              { label: "All students", value: "all" },
              ...[...rows]
                .sort((left, right) =>
                  (left.fields.name ?? "").localeCompare(right.fields.name ?? "")
                )
                .map(student => ({
                  label: student.fields.name?.trim() || "Unnamed student",
                  value: student.id,
                })),
            ]}
            onChange={value => {
              setSelectedStudentId(value);
              setExpandedStudentId("");
            }}
            searchable
            searchLabel="Search students"
          />
          <Field
            label="Search student details"
            value={search}
            onChange={setSearch}
          />
        </Card>
      )}

      {kind === "classes" && (
        <View>
          <ClassCalendar
            month={classMonth}
            days={calendarDays}
            classesPerDay={classesPerDay}
            selectedDate={selectedClassDate}
            onMoveMonth={moveClassMonth}
            onChooseDate={chooseClassDate}
          />
        </View>
      )}

      {kind === "classes" && <Label>{selectedClassDate} classes</Label>}
      {kind === "history" && (
        <Card>
          <Label>Sessions: {rows.length}</Label>
          <Label>
            Total training time: {Math.round((historyMinutes / 60) * 10) / 10} hours
          </Label>
          <Label>
            Completed classes:{" "}
            {rows.filter((row) => row.fields.source === "Class").length}
          </Label>
          <Label>Sessions over the last 7 days</Label>
          <View style={styles.trendRow}>
            {historyTrend.map((day) => (
              <View
                key={day.key}
                accessible
                accessibilityLabel={`${day.label}: ${day.count} sessions`}
                style={styles.trendDay}
              >
                <Text style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {day.count}
                </Text>
                <View
                  style={[
                    styles.trendTrack,
                    { backgroundColor: colors.input },
                  ]}
                >
                  <View
                    style={[
                      styles.trendBar,
                      {
                        height: day.count
                          ? Math.max(5, (day.count / historyTrendMax) * 44)
                          : 0,
                        backgroundColor: colors.primary,
                      },
                    ]}
                  />
                </View>
                <Text style={{ color: colors.secondaryText, fontSize: 11 }}>
                  {day.label}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}

      {(kind !== "students" || (studentView === "students" && studentFormOpen)) && (
      <View onLayout={(event) => { formOffset.current = event.nativeEvent.layout.y; }}>
      <Card flat>
        {kind === "classes" && (
          <FormSection title="Template" collapsedSummary={selectedTemplateId ? "Saved class plan selected" : "Optional"} defaultOpen={false}>
            <OptionPicker
              label="Reuse a saved class plan"
              title="Select a class plan"
              placeholder="Choose a class plan"
              value={selectedTemplateId}
              options={templateOptions}
              onChange={loadClassTemplate}
            />
            {classTemplatesError !== "" && (
              <Text style={{ color: colors.accentText }}>
                Class templates could not load: {classTemplatesError}
              </Text>
            )}
            <View style={s.row}>
              <Button
                title="Save as new template"
                secondary
                compact
                disabled={busy}
                onPress={saveClassTemplate}
              />
              <Button
                title="Update selected template"
                secondary
                compact
                disabled={busy || !selectedTemplateId}
                onPress={() => saveClassTemplate(true)}
              />
              <Button
                title="Delete selected template"
                secondary
                compact
                disabled={busy || !selectedTemplateId}
                onPress={confirmDeleteTemplate}
              />
            </View>
            <Label>The template name uses the class name.</Label>
          </FormSection>
        )}
        {kind !== "classes" && kind !== "journal" && (
          <FormSection
            title="Templates"
            collapsedSummary={
              reusableTemplates.length > 0
                ? `${reusableTemplates.length} saved`
                : "Reuse this form later"
            }
            defaultOpen={false}
          >
            <OptionPicker
              label="Load a template"
              title={`Select a ${title.toLowerCase()} template`}
              placeholder="Choose a saved template"
              value={selectedReusableTemplate}
              options={[
                { label: "Choose a saved template", value: "" },
                ...reusableTemplates.map(template => ({
                  label: template.fields.templateName,
                  value: template.id,
                })),
              ]}
              onChange={loadReusableTemplate}
            />
            <View style={s.row}>
              <Button title="Save current as template" secondary compact onPress={saveCurrentAsTemplate} />
              <Button
                title="Delete selected"
                secondary
                compact
                disabled={!selectedReusableTemplate}
                onPress={() => void perform(async () => {
                  await deleteTemplate(selectedReusableTemplate);
                  setSelectedReusableTemplate("");
                  setReusableTemplates(await getTemplates(kind));
                  return "Template deleted.";
                })}
              />
            </View>
          </FormSection>
        )}
        <FormSection
          title={kind === "journal" ? (editing ? "Edit note" : "New note") : (editing ? "Edit details" : "Basic details")}
          description={kind === "journal" ? "Capture one idea, session reflection, or reminder." : "Complete the essentials first."}
        >
          {specs.filter(field =>
            kind !== "classes" ||
            ["name", "date", "startTime", "endTime", "drills"].includes(field.key)
          ).map((field) => (
            <View key={field.key}>
              {renderField(field)}
              {kind === "classes" && field.key === "drills" && (
                <OptionPicker
                  label="Add a saved drill or combination"
                  title="Add to drills and combinations"
                  placeholder={
                    planLibrary.length > 0 ? "Choose from your library" : "No saved drills or combos yet"
                  }
                  value=""
                  options={planLibrary.map(({ value, label }) => ({
                    label,
                    value,
                    ...(value.startsWith("combo:") ? { badge: "COMBO" } : {}),
                  }))}
                  onChange={addToPlan}
                />
              )}
            </View>
          ))}
        </FormSection>
        {kind === "classes" && (
          <FormSection key={`details-${editing ?? 'new'}`} title="Additional class details" collapsedSummary={`${specs.filter(field => !["name", "date", "startTime", "endTime", "drills"].includes(field.key)).length} optional fields`} defaultOpen={editing !== undefined}>
            {specs.filter(field =>
              !["name", "date", "startTime", "endTime", "drills"].includes(field.key)
            ).map((field) => <View key={field.key}>{renderField(field)}</View>)}
          </FormSection>
        )}
        {kind === "classes" && (
        <FormSection key={`people-${editing ?? 'new'}`} title="People & delivery" collapsedSummary={`${rosterState.ids.length} on roster`} defaultOpen={editing !== undefined}>
          <ClassPayFields fields={fields} currency={currency} setField={setField} />
          {editing && fields.seriesId && (
            <>
              <Button
                title={`Apply this cost to all ${fields.seriesCount ?? ''} classes in the block: ${applyClassCostToSeries ? 'On' : 'Off'}`}
                secondary={!applyClassCostToSeries}
                disabled={!fields.coachPayRate?.trim()}
                onPress={() => setApplyClassCostToSeries(current => !current)}
              />
              <Label>
                {applyClassCostToSeries
                  ? 'The coach pay rate and method will be assigned to every occurrence in this weekly block.'
                  : 'This update otherwise affects only this occurrence.'}
              </Label>
            </>
          )}
          <View style={{ gap: 8 }}>
            <View style={{ gap: 4 }}>
              <Label>
                Class roster · {rosterState.ids.length}
                {capacity ? ` / ${capacity}` : ""}
              </Label>
              <Label>
                {capacity
                  ? "Capacity is a warning; adding over capacity requires confirmation."
                  : "Set a capacity above to track the class limit."}
              </Label>
              {classStudentsError !== "" ? (
                <Text style={{ color: colors.accentText }}>
                  Saved students could not load: {classStudentsError}
                </Text>
              ) : classStudents.length === 0 ? (
                <Label>Add students on the Students page to build a roster.</Label>
              ) : (
                <View style={s.row}>
                  {classStudents.map((student) => {
                    const studentName = student.fields.name?.trim() || "Unnamed student";
                    const selected = rosterState.ids.includes(student.id);
                    return (
                      <ChoiceChip
                        key={student.id}
                        title={studentName}
                        selected={selected}
                        onPress={() => toggleRosterStudent(student.id)}
                      />
                    );
                  })}
                </View>
              )}
              {rosterState.error && (
                <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
                  {rosterState.error}
                </Text>
              )}
              {rosterOverCapacity && (
                <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
                  Roster is over capacity ({rosterState.ids.length} students for {capacity} places).
                </Text>
              )}
              {rosterNames.length > 0 && (
                <Label>Selected: {rosterNames.join(", ")}</Label>
              )}
              {waitlistIds.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Label>Waitlist · {waitlistIds.length}</Label>
                  {waitlistIds.map((id) => {
                    const name = classStudents.find((student) => student.id === id)?.fields.name ?? "Unknown student";
                    return (
                      <View key={id} style={s.row}>
                        <Button
                          title={`Move ${name} to roster`}
                          onPress={() => moveToRoster(id)}
                        />
                        <Button
                          title="Remove"
                          secondary
                          accessibilityLabel={`Remove ${name} from waitlist`}
                          onPress={() => removeFromWaitlist(id)}
                        />
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
            {!editing && (
              <View style={{ gap: 6 }}>
                <Button
                  title={`Repeat weekly: ${repeatWeekly ? "On" : "Off"}`}
                  secondary={!repeatWeekly}
                  compact
                  accessibilityHint="Create a weekly series of classes."
                  onPress={() => setRepeatWeekly((current) => !current)}
                />
                {repeatWeekly && (
                  <Field
                    label="Number of weekly classes (2–52)"
                    numeric
                    value={repeatCount}
                    onChange={setRepeatCount}
                  />
                )}
              </View>
            )}
            {editing && fields.seriesId && (
              <>
                <Label>This updates only this occurrence unless a bulk option is enabled.</Label>
                <Button
                  title="Move this class by one week"
                  secondary
                  onPress={() => setFields(current => ({
                    ...current,
                    date: weeklyDates(current.date, 2)[1],
                  }))}
                />
                <Button
                  title={`Cancel all ${fields.seriesCount ?? "weekly"} classes in this block`}
                  secondary
                  onPress={cancelClassSeries}
                />
              </>
            )}
            <Button
              title={
                fields.classReminderEnabled === "true"
                  ? "Class reminder: On"
                  : "Class reminder: Off"
              }
              secondary={fields.classReminderEnabled !== "true"}
              compact
              onPress={() =>
                setFields((current) => ({
                  ...current,
                  classReminderEnabled:
                    current.classReminderEnabled === "true" ? "false" : "true",
                  classReminderMinutes: current.classReminderMinutes || "60",
                }))
              }
            />
            {fields.classReminderEnabled === "true" && (
              <OptionPicker
                label="Reminder timing"
                title="When should the class reminder arrive?"
                placeholder="Choose reminder timing"
                value={fields.classReminderMinutes ?? "60"}
                options={classReminderOptions}
                onChange={(value) => setField("classReminderMinutes", value)}
              />
            )}
            <Label>Local reminders require notification permission.</Label>
          </View>
        </FormSection>
        )}
        {kind !== "journal" && (
          <FormSummary>
            {specs.filter(field => field.required && fields[field.key]?.trim()).length} of{' '}
            {specs.filter(field => field.required).length} required fields complete
          </FormSummary>
        )}
        {hasUnsavedChanges && (
          <Button
            title="Cancel"
            secondary
            compact
            onPress={() => {
              Alert.alert(
                "Discard changes?",
                "Your unsaved record changes will be lost.",
                [
                  { text: "Keep editing", style: "cancel" },
                  { text: "Discard", style: "destructive", onPress: () => reset() },
                ]
              );
            }}
          />
        )}
      </Card>
      </View>
      )}

      {error !== "" && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: colors.accentText }}>
          {error}
        </Text>
      )}
      {statusMessage !== "" && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: statusWarning ? colors.accentText : colors.success }}
        >
          {statusMessage}
        </Text>
      )}
      {kind !== "students" && (
        <Field
          label={kind === "journal" ? "Search notes" : "Search records"}
          value={search}
          onChange={setSearch}
        />
      )}
      {kind === "students" && studentView === "students" && search.trim() !== "" && (
        <Label>
          {visibleRows.length} matching student{visibleRows.length === 1 ? "" : "s"}
        </Label>
      )}
      {recentlyDeleted && (
        <Card>
          <Label>{`Deleted ${recentlyDeleted.fields.name ?? "record"}.`}</Label>
          <Button title="Undo delete" secondary disabled={busy} onPress={() => void undoDelete()} />
        </Card>
      )}

      {kind === "classes" && visibleRows.length === 0 && (
        <AsyncState
          loading={!recordsLoaded}
          error={error}
          empty
          onRetry={() => void refresh()}
        >
          <Label>
            {search
              ? "No classes match this search on the selected date."
              : "No classes planned for this date."}
          </Label>
        </AsyncState>
      )}
      {kind !== "classes" && rows.length === 0 && (kind !== "students" || studentView === "students") && (
        <AsyncState
          loading={!recordsLoaded}
          error={error}
          empty
          onRetry={() => void refresh()}
          loadingLabel={`Loading ${title.toLowerCase()}…`}
        >
          <Label>
            {kind === "students"
              ? "No students yet. Choose Add a student to create the first profile."
              : kind === "journal"
                ? "No notes yet. Add your first note above."
              : `No ${title.toLowerCase()} records yet. Add the first one above.`}
          </Label>
        </AsyncState>
      )}

      {kind === "students" && studentView === "earnings" && (
        <Card>
          <Text style={[styles.sectionEyebrow, { color: colors.accentText }]}>EARNINGS</Text>
          {bookingError !== "" && <Label>Could not load PT earnings data: {bookingError}</Label>}
          {bookingRows === undefined && bookingError === "" && <Label>Loading PT earnings…</Label>}
          {classEarningsError !== "" && <Label>Could not load class pay: {classEarningsError}</Label>}
          {profileError !== "" && <Label>Could not load coach profile for class earnings: {profileError}</Label>}
          {(classEarningsLoading || (!profileLoaded && !profileError)) && <Label>Loading class earnings…</Label>}
          <EarningsReport
            students={rows}
            bookings={bookingRows ?? []}
            classes={attendanceClasses}
            purchases={purchaseRows}
            currency={currency}
            onOpenSession={id => router.push({ pathname: "/bookings", params: { id } })}
            onOpenClass={id => router.push({ pathname: "/classes", params: { id } })}
            onMarkPaid={async (type, id) => {
              if (type === "class") {
                const row = attendanceClasses.find(entry => entry.id === id);
                if (!row) throw new Error("Class not found.");
                const paidFields = {
                  ...row.fields,
                  coachPaymentStatus: "Paid",
                  coachPaymentMethod: row.fields.coachPaymentMethod || "Not recorded",
                  coachPaidAt: row.fields.coachPaidAt || new Date().toISOString(),
                };
                await save("classes", paidFields, id);
                setAttendanceClasses(current => current.map(entry =>
                  entry.id === id
                    ? { ...entry, fields: paidFields }
                    : entry
                ));
              } else {
                const row = bookingRows?.find(entry => entry.id === id);
                if (!row) throw new Error("Booking not found.");
                const paidFields = {
                  ...row.fields,
                  paymentStatus: "Paid",
                  paymentMethod: row.fields.paymentMethod || "Not recorded",
                  paidAt: row.fields.paidAt || new Date().toISOString(),
                };
                await save("bookings", paidFields, id);
                setBookingRows(current => current?.map(entry =>
                  entry.id === id
                    ? { ...entry, fields: paidFields }
                    : entry
                ));
              }
            }}
          />
        </Card>
      )}

      {(kind !== "students" || studentView === "students") && visibleRows.map((row) => {
        const autoExpandStudents = kind === "students" && visibleRows.length <= 2;
        const studentExpanded =
          kind !== "students" ||
          expandedStudentId === row.id ||
          (autoExpandStudents && expandedStudentId === "");
        const rowRoster =
          kind === "classes" ? readRosterIds(row.fields.rosterStudentIds) : undefined;
        const rowRosterNames = rowRoster?.ids.map(
          (id) =>
            classStudents.find((student) => student.id === id)?.fields.name ?? id
        );
        return (
          <Card key={row.id}>
            {kind === "students" && (
              <>
                <StudentProfileHeader student={row} />
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`${studentExpanded ? "Hide" : "Show"} details for ${row.fields.name ?? "student"}`}
                  accessibilityState={{ expanded: studentExpanded }}
                  activeOpacity={0.75}
                  onPress={() => setExpandedStudentId(current => {
                    if (current === row.id) return autoExpandStudents ? "none" : "";
                    if (autoExpandStudents && current === "") return "none";
                    return row.id;
                  })}
                  style={[styles.studentToggle, { backgroundColor: colors.secondaryButton }]}
                >
                  <Text style={{ color: colors.text, fontWeight: "800" }}>
                    {studentExpanded ? "Hide details" : "View attendance, payments and booking history"}
                  </Text>
                  <Ionicons
                    name={studentExpanded ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={colors.text}
                  />
                </TouchableOpacity>
              </>
            )}
            {studentExpanded && (
              <>
            {kind === "students" && (
              <View style={styles.profileTabs} accessibilityRole="tablist">
                {([
                  ["overview", "Overview"],
                  ["payments", "Payments"],
                  ["progress", "Progress"],
                  ["communications", "Messages"],
                ] as const).map(([value, label]) => (
                  <TouchableOpacity
                    key={value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: studentProfileTab === value }}
                    onPress={() => setStudentProfileTab(value)}
                    style={[
                      styles.profileTab,
                      {
                        backgroundColor:
                          studentProfileTab === value
                            ? colors.primary
                            : colors.secondaryButton,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: studentProfileTab === value ? "#FFFFFF" : colors.text,
                        fontWeight: "800",
                      }}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {kind === "journal" ? (
              <View style={styles.journalNote}>
                <View style={styles.journalNoteHeader}>
                  <Text style={[styles.journalNoteTitle, { color: colors.text }]}>
                    {row.fields.name?.trim() || "Untitled note"}
                  </Text>
                  {row.fields.date && (
                    <Text style={[styles.journalNoteDate, { color: colors.secondaryText }]}>
                      {row.fields.date}
                    </Text>
                  )}
                </View>
                <Text style={[styles.journalNoteBody, { color: colors.text }]}>
                  {row.fields.notes}
                </Text>
                {row.fields.student && (
                  <Text style={[styles.journalNoteMeta, { color: colors.secondaryText }]}>
                    {row.fields.student}
                  </Text>
                )}
                {row.fields.mediaLinks && <LinkList value={row.fields.mediaLinks} />}
              </View>
            ) : specs
              .filter(field =>
                kind !== "students" ||
                (studentProfileTab === "overview" &&
                  ["attendance", "progress", "mediaLinks", "attachments"].includes(field.key))
              )
              .map((field) => {
              const value =
                kind === "classes" && field.key === "startTime"
                  ? row.fields.startTime ?? row.fields.time
                  : row.fields[field.key];
              return value ? (
                field.type === "media" ? (
                  <View key={field.key}>
                    <Label>{field.label}:</Label>
                    <MediaAttachments value={value} />
                  </View>
                ) : field.type === "links" ? (
                  <View key={field.key}>
                    <Label>{field.label}:</Label>
                    <LinkList value={value} />
                  </View>
                ) : kind === "classes" && field.key === "drills" ? (
                  <View key={field.key}>
                    <Label>{field.label}:</Label>
                    {value.split("\n").map((line, index) => {
                      const text = line.trim();
                      const isCombo = text.startsWith("- Combo: ") || planLibrary.some(
                        (item) => item.value.startsWith("combo:") && text === `- ${item.line}`
                      );
                      return (
                        <Text
                          key={index}
                          maxFontSizeMultiplier={1.4}
                          style={{
                            color: isCombo ? colors.gold : colors.text,
                            fontSize: 16,
                            lineHeight: 23,
                            ...(isCombo ? { fontWeight: "700" } : {}),
                          }}
                        >
                          {line || " "}
                        </Text>
                      );
                    })}
                  </View>
                ) : kind === "students" && (field.key === "attendance" || field.key === "progress") ? (
                  <View key={field.key} style={[styles.studentNote, { backgroundColor: colors.input, borderColor: colors.border }]}>
                    <Text style={[styles.studentDetailLabel, { color: colors.secondaryText }]}>
                      {field.label}
                    </Text>
                    <Text style={[styles.studentNoteText, { color: colors.text }]}>{value}</Text>
                  </View>
                ) : (
                  <Label key={field.key}>
                    {field.label}: {value}
                  </Label>
                )
              ) : null;
            })}
            {kind === "classes" && (
              <>
                <View style={s.row}>
                  <Text style={[styles.classStatusLabel, { color: colors.secondaryText }]}>Status</Text>
                  <Text
                    style={[
                      styles.statusPill,
                      {
                        color: row.fields.status === "Completed"
                          ? colors.success
                          : row.fields.status === "Cancelled"
                            ? colors.accentText
                            : colors.warning,
                        backgroundColor: row.fields.status === "Completed"
                          ? `${colors.success}20`
                          : row.fields.status === "Cancelled"
                            ? `${colors.accentText}20`
                            : `${colors.warning}20`,
                      },
                    ]}
                  >
                    {row.fields.status || "Planned"}
                  </Text>
                </View>
                <ClassPaySummary fields={row.fields} currency={currency} />
                <Label>
                  Roster:{" "}
                  {rowRoster?.error
                    ? "Could not read saved roster."
                    : rowRosterNames?.join(", ") || "No students selected"}
                </Label>
                {row.fields.capacity && (
                  <Label>
                    Capacity: {row.fields.capacity} ·{" "}
                    {rowRoster?.ids.length ?? 0} on roster
                  </Label>
                )}
                {(rowRoster?.ids.length ?? 0) > 0 && (
                  <Button
                    title="Share roster announcement"
                    secondary
                    disabled={busy}
                    onPress={() => void (async () => {
                      const template = communicationSettings.classAnnouncementTemplate
                        ?? "Hi {{client}}, an update for {{class}}. {{coach}}";
                      const message = template
                        .replaceAll("{{client}}", "everyone")
                        .replaceAll("{{class}}", row.fields.name ?? "class")
                        .replaceAll("{{coach}}", profileCoachName);
                      const result = await Share.share({ title: row.fields.name ?? "Class update", message });
                      if (result.action === Share.dismissedAction) return;
                      await saveMany("communications", rowRoster!.ids.map(studentId => ({
                        id: Crypto.randomUUID(),
                        fields: {
                          studentId,
                          studentName: classStudents.find(student => student.id === studentId)?.fields.name ?? "",
                          subject: row.fields.name ?? "Class update",
                          message,
                          channel: "share",
                          purpose: "announcement",
                          sentAt: new Date().toISOString(),
                          status: "Opened",
                        },
                      })));
                    })().catch(cause => setError(String(cause)))}
                  />
                )}
                {row.fields.seriesId && (
                  <Label>
                    Weekly series: {row.fields.seriesIndex} of {row.fields.seriesCount}
                  </Label>
                )}
              </>
            )}
            {kind === "students" && (
              <>
                {studentProfileTab === "overview" && (
                <View style={[styles.studentSection, { borderTopColor: colors.border }]}>
                  <Text style={[styles.studentSectionTitle, { color: colors.accentText }]}>
                    ATTENDANCE
                  </Text>
                <StudentAttendance
                  studentId={row.id}
                  name={row.fields.name}
                  classes={attendanceClasses}
                  bookings={bookingRows ?? []}
                  student={packageStudent(row, purchaseRows)}
                />
                {row.fields.goal && <Label>Goal: {row.fields.goal}{row.fields.goalTarget ? ` by ${row.fields.goalTarget}` : ""}</Label>}
                {row.fields.nextMilestone && <Label>Next milestone: {row.fields.nextMilestone}</Label>}
                </View>
                )}
                {studentProfileTab === "progress" && (
                  <StudentProgress
                    studentId={row.id}
                    studentName={row.fields.name}
                    records={progressRows}
                    goal={row.fields.goal}
                  />
                )}
                {studentProfileTab === "payments" && (
                  <>
                <StudentPaymentInfo
                  student={row}
                  purchases={purchaseRows}
                  bookings={bookingRows ?? []}
                  currency={currency}
                  onMarkPackagePaid={async id => {
                    const purchase = purchaseRows.find(entry => entry.id === id);
                    if (!purchase) throw new Error("PT package purchase not found.");
                    await save("packages", { ...purchase.fields, paid: "Paid" }, id);
                    setPurchaseRows(current => current.map(entry =>
                      entry.id === id
                        ? { ...entry, fields: { ...entry.fields, paid: "Paid" } }
                        : entry
                    ));
                  }}
                />
                <ClientBookingHistory
                  clientId={row.id}
                  client={row.fields.name ?? ""}
                  bookings={bookingRows}
                  error={bookingError}
                  currency={currency}
                  coachName={profileCoachName}
                  paymentChannel={paymentChannel}
                  paymentTemplate={paymentTemplate}
                  onMarkPaid={async (id, amount, method) => {
                    const updated = await markPtPaid(id, method, amount);
                    setBookingRows(current => current?.map(booking => booking.id === id ? updated : booking));
                  }}
                  onSaveRate={async (id, rate) => {
                    const updated = await setPtRate(id, rate);
                    setBookingRows(current => current?.map(booking => booking.id === id ? updated : booking));
                  }}
                  onSaveMissingRates={async (ids, rate) => {
                    const updated = await setMissingPtRates(ids, rate);
                    const byId = new Map(updated.map(booking => [booking.id, booking]));
                    setBookingRows(current => current?.map(booking => byId.get(booking.id) ?? booking));
                  }}
                />
                  </>
                )}
                {studentProfileTab === "communications" && (
                <StudentCommunications
                  student={row}
                  coachName={profileCoachName}
                  settings={communicationSettings}
                />
                )}
              </>
            )}
            <View style={s.row}>
              <Button
                title={kind === "journal" ? "Edit note" : "Edit"}
                secondary
                disabled={busy}
                onPress={() => edit(row)}
              />
              {kind === "classes" && !["Completed", "Cancelled"].includes(row.fields.status ?? "") && (
                <Button
                  title="Complete class"
                  disabled={busy}
                  onPress={() => complete(row)}
                />
              )}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`More actions for ${row.fields.name ?? "record"}`}
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    row.fields.name ?? "Record actions",
                    undefined,
                    [
                      ...(kind === "classes"
                        ? [{ text: "Duplicate", onPress: () => duplicateClass(row) }]
                        : []),
                      { text: "Delete", style: "destructive", onPress: () => confirmDelete(row) },
                      { text: "Cancel", style: "cancel" },
                    ]
                  )
                }
                style={[styles.overflowAction, { backgroundColor: colors.secondaryButton }]}
              >
                <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
              </>
            )}
          </Card>
        );
      })}
    </Page>
  );
}

const styles = StyleSheet.create({
  journalNote: {
    gap: 8,
  },
  journalNoteHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  journalNoteTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "800",
  },
  journalNoteDate: {
    fontSize: 12,
    fontWeight: "600",
  },
  journalNoteBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  journalNoteMeta: {
    fontSize: 12,
  },
  profileTabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  profileTab: {
    minHeight: 44,
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    borderRadius: 22,
  },
  trendRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  trendDay: {
    alignItems: "center",
    gap: 3,
    flex: 1,
  },
  trendTrack: {
    width: "100%",
    height: 48,
    justifyContent: "flex-end",
    borderRadius: 4,
    overflow: "hidden",
  },
  trendBar: {
    width: "100%",
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1.4,
  },
  studentProfile: {
    gap: 14,
  },
  studentBrowserHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  studentBrowserCount: {
    marginTop: 3,
    fontSize: 13,
    fontWeight: "700",
  },
  studentTabs: {
    flexDirection: "row",
    gap: 8,
  },
  studentTab: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  studentToggle: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  studentHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  studentAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  studentInitials: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "900",
  },
  studentIdentity: {
    flex: 1,
    gap: 2,
  },
  studentName: {
    fontSize: 21,
    fontWeight: "900",
    lineHeight: 27,
  },
  studentMetaLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  studentStatus: {
    minHeight: 30,
    borderRadius: 15,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  studentStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  studentStatusText: {
    fontSize: 12,
    fontWeight: "800",
  },
  studentDetails: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  studentDetail: {
    minWidth: 90,
    flex: 1,
    gap: 3,
  },
  studentDetailLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  studentDetailValue: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 19,
  },
  studentNote: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    gap: 6,
  },
  studentNoteText: {
    fontSize: 15,
    lineHeight: 21,
  },
  studentSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    marginTop: 2,
    gap: 4,
  },
  studentSectionTitle: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  classStatusLabel: {
    fontSize: 16,
    fontWeight: "600",
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: "hidden",
    fontSize: 13,
    fontWeight: "800",
  },
  overflowAction: {
    width: 48,
    minHeight: 48,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
