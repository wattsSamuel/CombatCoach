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
import { paymentAmounts } from "../../utils/paymentStatus";
import { OptionPicker } from "../TimePickers";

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
  onMarkPaid: (id: string, amount?: number, method?: string) => Promise<void>;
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
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Not recorded");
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

  const markPaid = async (id: string, amount?: number) => {
    setPaying(id);
    setPaymentError("");
    try {
      await onMarkPaid(id, amount, paymentMethod);
      setPaymentAmount("");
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
        ? `CombatCoach receipt\nClient: ${client}\nDate: ${booking.fields.date ?? ""}\nAmount: ${formatted}\nStatus: Paid\nMethod: ${booking.fields.paymentMethod || "Not recorded"}${coachName ? `\nCoach: ${coachName}` : ""}`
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
          const progress = paymentAmounts(
            amount,
            booking.fields.paymentStatus,
            booking.fields.amountPaid
          );
          return (
            <View key={booking.id} style={styles.booking}>
              <Text
                style={[
                  styles.bookingDate,
                  {
                    color: booking.fields.paymentStatus === "Paid"
                      ? colors.success
                      : colors.warning,
                    backgroundColor: booking.fields.paymentStatus === "Paid"
                      ? `${colors.success}20`
                      : `${colors.warning}20`,
                  },
                ]}
              >
                {`${date} · ${time} · ${booking.fields.duration} min · ${upcoming ? "Upcoming" : "Past"} · Payment: ${booking.fields.paymentStatus || "Unpaid"}`}
              </Text>
              <Label>
                Rate: {amount === undefined ? "Not set" : formatCurrency(amount, getCurrencyCode(currency))}
                {progress.paid > 0
                  ? ` · Paid ${formatCurrency(progress.paid, getCurrencyCode(currency))} · Balance ${formatCurrency(progress.balance, getCurrencyCode(currency))}`
                  : ""}
              </Label>
              {booking.fields.paymentStatus === "Paid" && booking.fields.paymentMethod && (
                <Label>
                  Paid by {booking.fields.paymentMethod}
                  {booking.fields.paidAt ? ` on ${booking.fields.paidAt.slice(0, 10)}` : ""}
                </Label>
              )}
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
              {booking.fields.paymentStatus !== "Paid" && booking.fields.paymentSource !== "package" && (
                <>
                  <Field
                    label={`Payment amount for ${date} ${time}`}
                    decimal
                    value={paymentAmount}
                    onChange={setPaymentAmount}
                    helper="Leave blank to mark the full remaining balance paid."
                  />
                  <OptionPicker
                    label="Payment method"
                    title="Select payment method"
                    placeholder="Choose method"
                    value={paymentMethod}
                    options={[
                      { label: "Not recorded", value: "Not recorded" },
                      { label: "Cash", value: "Cash" },
                      { label: "Card", value: "Card" },
                      { label: "Bank transfer", value: "Bank transfer" },
                      { label: "Online", value: "Online" },
                      { label: "Other", value: "Other" },
                    ]}
                    onChange={setPaymentMethod}
                  />
                  <Button
                    title={paymentAmount.trim() ? "Record payment" : "Mark paid"}
                    accessibilityLabel={`Mark PT session paid: ${client}, ${date} ${time}`}
                    secondary
                    disabled={paying !== undefined}
                    onPress={() => {
                      const partial = paymentAmount.trim()
                        ? parsePaymentAmount(paymentAmount)
                        : undefined;
                      if (paymentAmount.trim() && (partial === undefined || partial <= 0)) {
                        setPaymentError("Enter a payment amount greater than zero.");
                        return;
                      }
                      void markPaid(booking.id, partial);
                    }}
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
  bookingDate: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 21,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    overflow: "hidden",
  },
});

export { StudentPaymentInfo } from "./StudentPaymentInfo";
