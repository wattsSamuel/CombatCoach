import { useCallback, useMemo, useState } from "react";
import { Alert, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { useFocusEffect } from "expo-router";

import { Button, Card, Field, Label, Page, Title, s } from "./CoachUI";
import { useAppTheme } from "../contexts/ThemeContext";
import { ClockTimePicker, DatePicker, OptionPicker } from "./TimePickers";
import { Entry, Fields, Kind, list, remove, save } from "../repositories/records";

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    year < 100 ||
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return undefined;
  }

  return date;
}

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function ClientBookingHistory({
  clientId,
  client,
  bookings,
  error,
}: {
  clientId: string;
  client: string;
  bookings: Entry[] | undefined;
  error: string;
}) {
  const matching =
    bookings
      ?.filter(
        (booking) =>
          booking.fields.clientId === clientId ||
          (!booking.fields.clientId &&
            (booking.fields.client ?? "").trim().toLowerCase() ===
              client.trim().toLowerCase())
      )
      .sort((left, right) =>
        `${right.fields.date} ${right.fields.time}`.localeCompare(
          `${left.fields.date} ${left.fields.time}`
        )
      ) ?? [];
  const now = new Date();
  const today = dateKey(now);
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;

  return (
    <View style={{ gap: 4 }}>
      <Label>PT booking history</Label>
      {error !== "" ? (
        <Label>Could not load bookings: {error}</Label>
      ) : bookings === undefined ? (
        <Label>Loading bookings…</Label>
      ) : matching.length === 0 ? (
        <Label>No PT sessions recorded.</Label>
      ) : (
        matching.map((booking) => {
          const date = booking.fields.date ?? "";
          const time = booking.fields.time ?? "";
          const upcoming =
            date > today || (date === today && time >= currentTime);
          return (
            <Label key={booking.id}>
              {date} · {time} · {booking.fields.duration} min ·{" "}
              {upcoming ? "Upcoming" : "Past"}
            </Label>
          );
        })
      )}
    </View>
  );
}

export type Spec = {
  key: string;
  label: string;
  required?: boolean;
  multiline?: boolean;
  type?: "date" | "time";
};

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
  const today = dateKey(new Date());
  const initialFields: Fields = kind === "classes" ? { date: today } : {};
  const [rows, setRows] = useState<Entry[]>([]);
  const [fields, setFields] = useState<Fields>(initialFields);
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [bookingRows, setBookingRows] = useState<Entry[]>();
  const [bookingError, setBookingError] = useState("");
  const [coachRows, setCoachRows] = useState<Entry[]>([]);
  const [coachError, setCoachError] = useState("");
  const [selectedClassDate, setSelectedClassDate] = useState(today);
  const [classMonth, setClassMonth] = useState(() => monthStart(new Date()));

  const refresh = useCallback(async () => {
    try {
      setRows(await list(kind));
      setError("");

      if (kind === "students") {
        try {
          setBookingRows(await list("bookings"));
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
          setCoachRows(await list("coaches"));
          setCoachError("");
        } catch (cause) {
          setCoachRows([]);
          setCoachError(String(cause));
        }
      } else {
        setCoachRows([]);
        setCoachError("");
      }
    } catch (cause) {
      setError(String(cause));
    }
  }, [kind]);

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

  const savedCoaches = Array.from(
    new Set(
      coachRows
        .map((row) => row.fields.name?.trim())
        .filter((name): name is string => Boolean(name))
    )
  );
  const coachOptions = [
    { label: "No saved coach selected", value: "" },
    ...savedCoaches.map((name) => ({ label: name, value: name })),
  ];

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
      ? selectedRows.filter(
          (row) => row.fields.date === selectedClassDate
        )
      : selectedRows;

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

  const reset = () => {
    setFields(kind === "classes" ? { date: selectedClassDate } : {});
    setEditing(undefined);
  };

  const perform = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await refresh();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (specs.some((field) => field.required && !fields[field.key]?.trim())) {
      setError("Please complete required fields.");
      return;
    }
    if (
      kind === "classes" &&
      fields.startTime >= fields.endTime
    ) {
      setError("End time must be later than start time.");
      return;
    }

    void perform(async () => {
      const savedFields = { ...fields };
      if (kind === "classes") delete savedFields.time;
      await save(kind, savedFields, editing);
      reset();
    });
  };

  const complete = (row: Entry) =>
    void perform(async () => {
      await save(
        "history",
        { ...row.fields, date: new Date().toISOString(), source: "Class" },
        `class-${row.id}`
      );
      await save(
        "classes",
        { ...row.fields, status: "Completed" },
        row.id
      );
    });

  const setField = (key: string, value: string) => {
    setFields((current) => ({ ...current, [key]: value }));
    if (kind === "classes" && key === "date") {
      const date = parseDate(value);
      if (date) {
        setSelectedClassDate(value);
        setClassMonth(monthStart(date));
      }
    }
  };

  const edit = (row: Entry) => {
    const editFields =
      kind === "classes"
        ? {
            ...row.fields,
            startTime: row.fields.startTime ?? row.fields.time ?? "",
            endTime: row.fields.endTime ?? "",
          }
        : row.fields;
    setEditing(row.id);
    setFields(editFields);

    if (kind === "classes") {
      const date = parseDate(editFields.date ?? "");
      if (date) {
        setSelectedClassDate(dateKey(date));
        setClassMonth(monthStart(date));
      }
    }
  };

  const confirmDelete = (row: Entry) => {
    Alert.alert("Delete record?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          void perform(async () => {
            await remove(kind, row.id);
            if (editing === row.id) reset();
          }),
      },
    ]);
  };

  const renderField = (field: Spec) => {
    const label = field.label + (field.required ? " *" : "");
    const value = fields[field.key] ?? "";
    const onChange = (nextValue: string) => setField(field.key, nextValue);

    if (field.type === "date") {
      return <DatePicker label={label} value={value} onChange={onChange} />;
    }
    if (field.type === "time") {
      return <ClockTimePicker label={label} value={value} onChange={onChange} />;
    }
    if (kind === "classes" && field.key === "coach") {
      return (
        <View style={{ gap: 8 }}>
          {savedCoaches.length > 0 && (
            <OptionPicker
              label="Choose a saved coach (optional)"
              title="Select a coach"
              placeholder="Choose a saved coach"
              value={savedCoaches.includes(value) ? value : ""}
              options={coachOptions}
              onChange={onChange}
            />
          )}
          {coachError !== "" && (
            <Text style={{ color: colors.primary }}>
              Saved coaches unavailable: {coachError}
            </Text>
          )}
          <Field
            label={savedCoaches.length > 0 ? "Coach name (optional)" : label}
            value={value}
            onChange={onChange}
          />
        </View>
      );
    }
    return (
      <Field
        label={label}
        multiline={field.multiline}
        value={value}
        onChange={onChange}
      />
    );
  };

  return (
    <Page>
      <Title>{title}</Title>

      {kind === "classes" && (
        <Card>
          <View style={styles.calendarHeader}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => moveClassMonth(-1)}
              style={[
                styles.monthButton,
                { backgroundColor: colors.secondaryButton },
              ]}
            >
              <Text style={[styles.monthButtonText, { color: colors.text }]}>
                ‹
              </Text>
            </TouchableOpacity>
            <Text style={[styles.monthTitle, { color: colors.text }]}>
              {classMonth.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => moveClassMonth(1)}
              style={[
                styles.monthButton,
                { backgroundColor: colors.secondaryButton },
              ]}
            >
              <Text style={[styles.monthButtonText, { color: colors.text }]}>
                ›
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => chooseClassDate(new Date())}
              style={styles.todayButton}
            >
              <Text style={[styles.todayButtonText, { color: colors.text }]}>
                Today
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.calendarRow}>
            {weekdays.map((day) => (
              <Text
                key={day}
                style={[styles.weekday, { color: colors.secondaryText }]}
              >
                {day}
              </Text>
            ))}
          </View>

          {Array.from({ length: 6 }, (_, week) => (
            <View key={week} style={styles.calendarRow}>
              {calendarDays
                .slice(week * 7, week * 7 + 7)
                .map((date, dayIndex) => {
                  if (!date) {
                    return <View key={dayIndex} style={styles.dayCell} />;
                  }

                  const key = dateKey(date);
                  const isSelected = key === selectedClassDate;
                  const count = classesPerDay[key] ?? 0;
                  return (
                    <TouchableOpacity
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={`${key}${
                        count
                          ? `, ${count} ${count === 1 ? "class" : "classes"}`
                          : ""
                      }`}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => chooseClassDate(date)}
                      style={[
                        styles.dayCell,
                        styles.dayButton,
                        { backgroundColor: colors.input },
                        isSelected && { backgroundColor: colors.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          { color: isSelected ? "#FFFFFF" : colors.text },
                          isSelected && styles.selectedDayText,
                        ]}
                      >
                        {date.getDate()}
                      </Text>
                      {count > 0 && (
                        <View
                          style={[
                            styles.classDot,
                            {
                              backgroundColor: isSelected
                                ? "#FFFFFF"
                                : colors.primary,
                            },
                          ]}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
            </View>
          ))}
        </Card>
      )}

      {kind === "classes" && <Title>{selectedClassDate} classes</Title>}
      {kind === "history" && (
        <Card>
          <Label>Sessions: {rows.length}</Label>
          <Label>
            Total recorded minutes:{" "}
            {Math.round(
              rows.reduce(
                (total, row) =>
                  total +
                  (Number.isFinite(Number(row.fields.duration))
                    ? Math.max(0, Number(row.fields.duration))
                    : 0),
                0
              ) * 100
            ) / 100}
          </Label>
        </Card>
      )}

      <Card>
        <Label>{editing ? "Edit record" : "New record"}</Label>
        {specs.map((field) => (
          <View key={field.key}>{renderField(field)}</View>
        ))}
        <Button
          title={editing ? "Update" : "Save"}
          onPress={submit}
          disabled={busy}
        />
        {editing && (
          <Button title="Cancel" secondary onPress={reset} />
        )}
      </Card>

      {error !== "" && (
        <Text accessibilityRole="alert" style={{ color: colors.primary }}>
          {error}
        </Text>
      )}
      <Field
        label="Search records"
        value={search}
        onChange={setSearch}
      />

      {kind === "classes" && visibleRows.length === 0 && (
        <Label>
          {search
            ? "No classes match this search on the selected date."
            : "No classes planned for this date."}
        </Label>
      )}
      {kind !== "classes" && rows.length === 0 && (
        <Label>No records yet.</Label>
      )}
      {visibleRows.map((row) => (
        <Card key={row.id}>
          {specs.map((field) => {
            const value =
              kind === "classes" && field.key === "startTime"
                ? row.fields.startTime ?? row.fields.time
                : row.fields[field.key];
            return value ? (
              <Label key={field.key}>
                {field.label}: {value}
              </Label>
            ) : null;
          })}
          {kind === "classes" && (
            <Label>Status: {row.fields.status || "Planned"}</Label>
          )}
          {kind === "students" && (
            <ClientBookingHistory
              clientId={row.id}
              client={row.fields.name ?? ""}
              bookings={bookingRows}
              error={bookingError}
            />
          )}
          <View style={s.row}>
            <Button
              title="Edit"
              secondary
              disabled={busy}
              onPress={() => edit(row)}
            />
            <Button
              title="Delete"
              secondary
              disabled={busy}
              onPress={() => confirmDelete(row)}
            />
            {kind === "classes" && row.fields.status !== "Completed" && (
              <Button
                title="Complete class"
                disabled={busy}
                onPress={() => complete(row)}
              />
            )}
          </View>
        </Card>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  monthTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
  },
  monthButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  monthButtonText: {
    fontSize: 28,
    lineHeight: 32,
  },
  todayButton: {
    height: 40,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  todayButtonText: {
    fontWeight: "bold",
  },
  calendarRow: {
    flexDirection: "row",
  },
  weekday: {
    flex: 1,
    paddingVertical: 8,
    textAlign: "center",
    fontWeight: "bold",
  },
  dayCell: {
    flex: 1,
    minHeight: 40,
    margin: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dayButton: {
    borderRadius: 8,
  },
  dayText: {
    fontSize: 15,
  },
  selectedDayText: {
    fontWeight: "bold",
  },
  classDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
  },
});
