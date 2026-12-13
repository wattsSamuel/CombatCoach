import { useState } from "react";
import { Text, View } from "react-native";

import { Entry } from "../../repositories/records";
import {
  PackageStudent,
  ptPackageStatus,
  studentAttendanceTrend,
  studentClassAttendance,
  studentPtAttendance,
} from "../../utils/coaching";
import { toDateKey } from "../../utils/dates";
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from "../../utils/currency";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Button, Field, Label } from "../CoachUI";
import { hapticError, hapticSuccess } from "../../utils/haptics";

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
}: {
  clientId: string;
  client: string;
  bookings: Entry[] | undefined;
  error: string;
  currency: string;
  onMarkPaid: (id: string) => Promise<void>;
  onSaveRate: (id: string, rate: string) => Promise<void>;
  onSaveMissingRates: (ids: string[], rate: string) => Promise<void>;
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
        `${right.fields.date} ${right.fields.time}`.localeCompare(
          `${left.fields.date} ${left.fields.time}`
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
            <View key={booking.id} style={{ gap: 4 }}>
              <Label>
                {date} · {time} · {booking.fields.duration} min ·{" "}
                {upcoming ? "Upcoming" : "Past"} · Payment: {booking.fields.paymentStatus || "Unpaid"}
              </Label>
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
                <Button
                  title="Mark paid"
                  accessibilityLabel={`Mark PT session paid: ${client}, ${date} ${time}`}
                  secondary
                  disabled={paying !== undefined}
                  onPress={() => void markPaid(booking.id)}
                />
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

export { StudentPaymentInfo } from "./StudentPaymentInfo";
