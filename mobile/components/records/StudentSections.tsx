import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Entry } from "../../repositories/records";
import {
  PackageStudent,
  ptPackageStatus,
  studentAttendanceTrend,
  studentClassAttendance,
  studentPtAttendance,
} from "../../utils/coaching";
import { compareUpcomingDate, toDateKey } from "../../utils/dates";
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from "../../utils/currency";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Button, Field, Label } from "../CoachUI";
import { hapticError, hapticSuccess } from "../../utils/haptics";
import { PaymentChannel, sendPaymentMessage } from "../../utils/paymentMessaging";
import { paymentMessage } from "../../utils/paymentTemplate";

export function StudentAttendance({
  studentId,
  name,
  classes,
  bookings,
  student,
}: {
  studentId: string;
  name?: string;
  classes: Entry[];
  bookings: Entry[];
  student: PackageStudent;
}) {
  const { attended, completed } = studentClassAttendance(classes, studentId);
  const pt = studentPtAttendance(bookings, { id: studentId, name });
  const pkg = ptPackageStatus(bookings, student);
  const trend = studentAttendanceTrend(classes, studentId, toDateKey(new Date()));
  const rate = completed
    ? ` (${Math.round((attended / completed) * 100)}%)`
    : "";
  const trendText =
    trend.direction === undefined
      ? ""
      : ` · ${trend.direction === "up" ? "improving" : trend.direction === "down" ? "slipping" : "steady"} (${trend.recent}% vs ${trend.previous}% previously)`;

  return (
    <>
      <Label>
        Class attendance: {attended} of {completed} completed classes{rate}
        {trendText}
      </Label>
      <Label>
        PT sessions: {pt.attended} attended, {pt.noShow} no-show
      </Label>
      {pkg && (
        <Label>
          PT package: {pkg.remaining} of {pkg.credits} sessions left
          {student.unpaid ? " · Unpaid" : ""}
          {pkg.remaining <= 2 ? " · Running low" : ""}
        </Label>
      )}
      {pt.noShowStreak >= 2 && (
        <Label>
          Follow up: {pt.noShowStreak} PT no-shows in a row.
        </Label>
      )}
    </>
  );
}

export function ClientBookingHistory({
  clientId,
  client,
  bookings,
  error,
  currency,
  onMarkPaid,
  onSaveRate,
  onSaveMissingRates,
  coachName,
  paymentChannel = "share",
  paymentTemplate,
}: {
  clientId: string;
  client: string;
  bookings: Entry[] | undefined;
  error: string;
  currency: string;
  onMarkPaid: (id: string) => Promise<void>;
  onSaveRate: (id: string, rate: string) => Promise<void>;
  onSaveMissingRates: (ids: string[], rate: string) => Promise<void>;
  coachName?: string;
  paymentChannel?: PaymentChannel;
  paymentTemplate?: string;
}) {
  const { colors } = useAppTheme();
  const [paying, setPaying] = useState<string>();
  const [paymentError, setPaymentError] = useState("");
  const [editingRate, setEditingRate] = useState<string>();
  const [rate, setRate] = useState("");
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
        compareUpcomingDate(
          left.fields.date,
          left.fields.time,
          right.fields.date,
          right.fields.time
        )
      ) ?? [];
  const now = new Date();
  const today = toDateKey(now);
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;

  const markPaid = async (id: string) => {
    setPaying(id);
    setPaymentError("");
    try {
      await onMarkPaid(id);
      hapticSuccess();
    } catch (cause) {
      hapticError();
      setPaymentError(`Could not update payment: ${String(cause)}`);
    } finally {
      setPaying(undefined);
    }
  };

  const saveRate = async (id: string) => {
    setPaying(id);
    setPaymentError("");
    try {
      await onSaveRate(id, rate);
      setEditingRate(undefined);
      hapticSuccess();
    } catch (cause) {
      hapticError();
      setPaymentError(`Could not update rate: ${String(cause)}`);
    } finally {
      setPaying(undefined);
    }
  };

  const saveMissingRates = async () => {
    const ids = matching
      .filter(booking => parsePaymentAmount(booking.fields.rate) === undefined)
      .map(booking => booking.id);
    setPaying('bulk-rate');
    setPaymentError("");
    try {
      await onSaveMissingRates(ids, rate);
      setEditingRate(undefined);
      hapticSuccess();
    } catch (cause) {
      hapticError();
      setPaymentError(`Could not update rates: ${String(cause)}`);
    } finally {
      setPaying(undefined);
    }
  };

  const missingRateCount = matching.filter(
    booking => parsePaymentAmount(booking.fields.rate) === undefined
  ).length;

  const sharePaymentMessage = (booking: Entry) => {
    // Paid sessions use a receipt; unpaid sessions use the coach's configurable reminder template.
    const amount = parsePaymentAmount(booking.fields.rate);
    if (amount === undefined) throw new Error("Add a valid rate before sharing a payment message.");
    const formatted = formatCurrency(amount, getCurrencyCode(currency));
    const paid = booking.fields.paymentStatus === "Paid";
    const title = paid ? "PT session receipt" : "PT payment reminder";
    const message = paid
        ? `CombatCoach receipt\nClient: ${client}\nDate: ${booking.fields.date ?? ""}\nAmount: ${formatted}\nStatus: Paid${coachName ? `\nCoach: ${coachName}` : ""}`
        : paymentMessage(paymentTemplate, {
            client,
            date: booking.fields.date ?? "",
            time: booking.fields.time ?? "",
            amount: formatted,
            coach: coachName ?? "",
          });
    return sendPaymentMessage(paymentChannel, title, message);
  };

  return (
    <View style={{ gap: 4 }}>
      <Label>PT booking history</Label>
      {paymentError !== "" && (
        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>{paymentError}</Text>
      )}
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
          const amount = parsePaymentAmount(booking.fields.rate);
          return (
            <View key={booking.id} style={styles.booking}>
              <View style={styles.bookingHeader}>
                <Text style={[styles.bookingDate, { color: colors.text }]}>
                  {date} · {time} · {booking.fields.duration} min
                </Text>
                <Text
                  style={[
                    styles.statusPill,
                    {
                      color: booking.fields.paymentStatus === "Paid" ? colors.success : colors.warning,
                      backgroundColor: booking.fields.paymentStatus === "Paid"
                        ? `${colors.success}20`
                        : `${colors.warning}20`,
                    },
                  ]}
                >
                  {booking.fields.paymentStatus || "Unpaid"}
                </Text>
              </View>
              <Text style={[styles.upcomingLabel, { color: upcoming ? colors.primary : colors.secondaryText }]}>
                {upcoming ? "Upcoming" : "Past session"}
              </Text>
              <Label>Rate: {amount === undefined ? "Not set" : formatCurrency(amount, getCurrencyCode(currency))}</Label>
              {editingRate === booking.id ? (
                <>
                  <Field label={`Session rate for ${date} ${time}`} decimal value={rate} onChange={setRate} />
                  <Button title="Save rate" secondary disabled={paying !== undefined} onPress={() => void saveRate(booking.id)} />
                  {missingRateCount > 1 && (
                    <Button
                      title={`Apply rate to all ${missingRateCount} uncosted PT bookings`}
                      disabled={paying !== undefined}
                      onPress={() => void saveMissingRates()}
                    />
                  )}
                  <Button title="Cancel rate edit" secondary disabled={paying !== undefined} onPress={() => setEditingRate(undefined)} />
                </>
              ) : (
                <Button
                  title={amount === undefined ? "Add rate" : "Edit rate"}
                  accessibilityLabel={`Edit PT session rate: ${client}, ${date} ${time}`}
                  secondary
                  disabled={paying !== undefined}
                  onPress={() => {
                    setPaymentError("");
                    setRate(booking.fields.rate ?? "");
                    setEditingRate(booking.id);
                  }}
                />
              )}
              {(!booking.fields.paymentStatus || booking.fields.paymentStatus === "Unpaid") && (
                <>
                  <Button
                    title="Mark paid"
                    accessibilityLabel={`Mark PT session paid: ${client}, ${date} ${time}`}
                    secondary
                    disabled={paying !== undefined}
                    onPress={() => void markPaid(booking.id)}
                  />
                  {amount !== undefined && (
                    <Button
                      title="Send payment reminder"
                      secondary
                      disabled={paying !== undefined}
                      onPress={() => void sharePaymentMessage(booking).catch(cause =>
                        setPaymentError(`Could not share payment reminder: ${String(cause)}`)
                      )}
                    />
                  )}
                </>
              )}
              {booking.fields.paymentStatus === "Paid" && amount !== undefined && (
                <Button
                  title="Share receipt"
                  secondary
                  disabled={paying !== undefined}
                  onPress={() => void sharePaymentMessage(booking).catch(cause =>
                    setPaymentError(`Could not share receipt: ${String(cause)}`)
                  )}
                />
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  booking: {
    gap: 4,
    paddingVertical: 6,
  },
  bookingHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  bookingDate: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 21,
  },
  statusPill: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: "hidden",
    fontSize: 12,
    fontWeight: "800",
  },
  upcomingLabel: {
    fontSize: 12,
    fontWeight: "700",
  },
});

export { StudentPaymentInfo } from "./StudentPaymentInfo";
