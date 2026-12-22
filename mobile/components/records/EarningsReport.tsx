import { ScrollView, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useState } from "react";
import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Label, Card, StatusBadge, StatusTone } from "../CoachUI";
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from "../../utils/currency";
import { classPay } from "../../utils/classPay";
import { compareUpcomingDate, isValidDateKey } from "../../utils/dates";
import { paymentAmounts, paymentDisplayStatus, PaymentDisplayStatus } from "../../utils/paymentStatus";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

function paymentDateLabel(date: string, today: string) {
  if (date === today) return "Today";
  const yesterday = new Date(`${today}T12:00:00`);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date === yesterday.toISOString().slice(0, 10)) return "Yesterday";
  const tomorrow = new Date(`${today}T12:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (date === tomorrow.toISOString().slice(0, 10)) return "Tomorrow";
  return date;
}

export function EarningsReport({
  students,
  bookings = [],
  classes = [],
  purchases = [],
  currency = "GBP",
  onMarkPaid,
  onOpenClass,
  onOpenSession,
}: {
  students: Entry[];
  bookings?: Entry[];
  classes?: Entry[];
  purchases?: Entry[];
  currency?: string;
  onMarkPaid?: (type: "session" | "class", id: string) => Promise<void>;
  onOpenClass?: (id: string) => void;
  onOpenSession?: (id: string) => void;
}) {
  const { colors } = useAppTheme();
  const currencyCode = getCurrencyCode(currency);
  const [sessionType, setSessionType] = useState<"all" | "session" | "class">("all");
  const [filter, setFilter] = useState<"all" | "outstanding" | "upcoming" | "cancelled" | "month">("all");
  const [period, setPeriod] = useState<"all" | "30" | "90">("all");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>();
  const [busyId, setBusyId] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const monthKey = today.slice(0, 7);
  const statusColor = (status: string) =>
    status === "Paid"
      ? colors.success
      : status === "Unpaid"
        ? colors.warning
        : status === "Upcoming"
          ? colors.accentText
          : colors.secondaryText;
  const statusTone = (status: string): StatusTone =>
    status === "Paid"
      ? "success"
      : status === "Unpaid"
        ? "warning"
        : status === "Upcoming"
          ? "upcoming"
          : "muted";

  const calculateEarnings = () => {
    let totalEarnings = 0;
    let totalUnpaid = 0;
    let totalOutstanding = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let outstandingSessionCount = 0;
    let missingSessionRates = 0;
    const invalidClasses: string[] = [];
    const classesWithoutPay: string[] = [];
    const classMonths = new Map<string, { paidCents: number; upcomingCents: number; unpaidCents: number; count: number }>();
    const breakdown: { 
      name: string; 
      amount: number | undefined;
      status: PaymentDisplayStatus | string;
      date?: string;
      paidAmount?: number;
      type: "student" | "session" | "class" | "package";
      id: string;
    }[] = [];

    const studentById = new Map(students.map(student => [student.id, student]));
    // Legacy student-level package payment records
    students.forEach((student) => {
      const amount = student.fields.ptPaymentAmount
        ? Number(student.fields.ptPaymentAmount)
        : 0;
      const status = student.fields.ptPaid || "Unpaid";
      const name = student.fields.name || "Unknown";
      const date = student.fields.ptPaymentDate;

      if (amount > 0) {
        breakdown.push({ id: student.id, name, amount, status, date, type: "student", paidAmount: status === "Paid" ? amount : 0 });
        if (status === "Paid") {
          totalEarnings += amount;
          paidCount++;
        } else {
          totalUnpaid += amount;
          unpaidCount++;
        }
      }
    });

    purchases.forEach(purchase => {
      const amount = parsePaymentAmount(purchase.fields.amount);
      if (amount === undefined || amount <= 0) return;
      const studentId = purchase.fields.studentId;
      const student = studentById.get(studentId ?? "") ??
        students.find(row =>
          row.fields.name?.trim().toLowerCase() === purchase.fields.student?.trim().toLowerCase()
        );
      const name = student?.fields.name || purchase.fields.student || "Unknown";
      const status = purchase.fields.paid || "Unpaid";
      breakdown.push({
        id: purchase.id,
        name: `${name} (PT package)`,
        amount,
        status,
        date: purchase.fields.date,
        type: "package",
        paidAmount: status === "Paid" ? amount : 0,
      });
      if (status === "Paid") {
        totalEarnings += amount;
        paidCount++;
      } else {
        totalUnpaid += amount;
        unpaidCount++;
      }
    });

    // Process PT session bookings
    bookings.forEach((booking) => {
      if (booking.fields.paymentSource === 'package') return;
      const rate = parsePaymentAmount(booking.fields.rate);
      const clientName = booking.fields.client || "Unknown";
      const date = booking.fields.date;
      const paymentStatus = paymentDisplayStatus(
        booking.fields.paymentStatus,
        booking.fields.status,
        date,
        today
      );
      const payments = paymentAmounts(rate, booking.fields.paymentStatus, booking.fields.amountPaid);

      breakdown.push({
        id: booking.id,
        name: `${clientName} (Session)`,
        amount: paymentStatus === "Partial" ? payments.balance : rate,
        status: paymentStatus,
        date,
        type: "session",
        paidAmount: payments.paid,
      });
      if (rate === undefined) missingSessionRates++;
      if (paymentStatus === "Paid") {
        if (rate !== undefined) totalEarnings += rate;
        paidCount++;
      } else if (paymentStatus === "Partial") {
        totalEarnings += payments.paid;
        if (date && date < today) {
          totalOutstanding += payments.balance;
          outstandingSessionCount++;
        }
      } else if (paymentStatus === "Unpaid") {
        if (rate !== undefined) totalOutstanding += rate;
        outstandingSessionCount++;
      }
    });

    classes.forEach((entry) => {
      const pay = classPay(entry.fields);
      if (pay.kind === "unset") {
        classesWithoutPay.push(entry.fields.name || "Unnamed class");
        return;
      }
      if (pay.kind === "invalid") {
        invalidClasses.push(entry.fields.name || "Unnamed class");
        return;
      }
      const status = paymentDisplayStatus(pay.status, entry.fields.status, entry.fields.date, today);
      const payments = paymentAmounts(pay.amount, pay.status, entry.fields.coachPaymentAmountPaid);
      breakdown.push({
        id: entry.id,
        name: entry.fields.name || "Class",
        amount: status === "Partial" ? payments.balance : pay.amount,
        status,
        date: entry.fields.date,
        type: "class",
        paidAmount: payments.paid,
      });
      const date = entry.fields.date || "";
      const month = isValidDateKey(date) ? date.slice(0, 7) : "";
      const monthlyPay = classMonths.get(month) ?? { paidCents: 0, upcomingCents: 0, unpaidCents: 0, count: 0 };
      if (status === "Paid") {
        monthlyPay.paidCents += Math.round(pay.amount * 100);
      } else if (status === "Partial") {
        monthlyPay.paidCents += Math.round(payments.paid * 100);
        if (date >= today) {
          monthlyPay.upcomingCents += Math.round(payments.balance * 100);
        } else {
          monthlyPay.unpaidCents += Math.round(payments.balance * 100);
        }
      } else if (status === "Upcoming") {
        monthlyPay.upcomingCents += Math.round(pay.amount * 100);
      } else if (status === "Cancelled") {
        monthlyPay.count++;
        classMonths.set(month, monthlyPay);
        return;
      } else {
        monthlyPay.unpaidCents += Math.round(pay.amount * 100);
      }
      monthlyPay.count++;
      classMonths.set(month, monthlyPay);
      if (status === "Paid") {
        totalEarnings += pay.amount;
        paidCount++;
      } else if (status === "Partial") {
        totalEarnings += payments.paid;
        if (entry.fields.date && entry.fields.date < today) {
          totalOutstanding += payments.balance;
          outstandingSessionCount++;
        }
      } else if (status === "Unpaid") {
        totalOutstanding += pay.amount;
        outstandingSessionCount++;
      }
    });

    totalUnpaid += totalOutstanding;
    unpaidCount += outstandingSessionCount;

    return {
      totalEarnings,
      totalUnpaid,
      totalOutstanding,
      paidCount,
      unpaidCount,
      outstandingSessionCount,
      breakdown: breakdown.sort((a, b) =>
        compareUpcomingDate(a.date, undefined, b.date, undefined)
      ),
      invalidClasses,
      classesWithoutPay,
      missingSessionRates,
      classMonths: [...classMonths.entries()].sort(([a], [b]) => {
        if (!a || !b) return Number(!a) - Number(!b);
        const aUpcoming = a >= monthKey;
        const bUpcoming = b >= monthKey;
        if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
        return aUpcoming ? a.localeCompare(b) : b.localeCompare(a);
      }),
    };
  };

  const earnings = calculateEarnings();
  const paymentMethodFor = (item: (typeof earnings.breakdown)[number]) =>
    item.type === "class"
      ? classes.find(entry => entry.id === item.id)?.fields.coachPaymentMethod || "Not recorded"
      : item.type === "session"
        ? bookings.find(entry => entry.id === item.id)?.fields.paymentMethod || "Not recorded"
        : "Not recorded";
  const visibleBreakdown = earnings.breakdown.filter((item) => {
      if (sessionType !== "all" && item.type !== sessionType) return false;
      if (paymentMethodFilter && paymentMethodFor(item) !== paymentMethodFilter) return false;
      if (period !== "all" && item.date) {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - Number(period));
        if (new Date(`${item.date.slice(0, 10)}T12:00:00`) < cutoff) return false;
      }
      if (filter === "outstanding") return item.status === "Unpaid" || (item.status === "Partial" && Boolean(item.date && item.date < today));
      if (filter === "upcoming") return item.status === "Upcoming";
      if (filter === "cancelled") return item.status === "Cancelled";
      if (filter === "month") return item.date?.startsWith(monthKey);
      return item.status !== "Cancelled";
    });
  const filteredPaid = visibleBreakdown
    .reduce((sum, item) => sum + (item.paidAmount ?? 0), 0);
  const filteredOutstanding = visibleBreakdown
    .filter(item => item.status === "Unpaid" || (item.status === "Partial" && Boolean(item.date && item.date < today)))
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const upcomingProjected = bookings
    .filter(row => {
      const date = row.fields.date ?? "";
      return sessionType !== "class" &&
        date >= today &&
        row.fields.paymentStatus !== "Paid" &&
        row.fields.status !== "Cancelled";
    })
    .reduce((sum, row) => sum + paymentAmounts(
      parsePaymentAmount(row.fields.rate),
      row.fields.paymentStatus,
      row.fields.amountPaid
    ).balance, 0);
  const methodRecords = paymentMethodFilter
    ? earnings.breakdown.filter(item =>
        (sessionType === "all" || item.type === sessionType) &&
        item.paidAmount &&
        paymentMethodFor(item) === paymentMethodFilter
      )
    : [];
  const paymentMethods = earnings.breakdown.reduce((totals, item) => {
    if (sessionType !== "all" && item.type !== sessionType) return totals;
    if (!item.paidAmount) return totals;
    const key = paymentMethodFor(item);
    totals.set(key, (totals.get(key) ?? 0) + item.paidAmount);
    return totals;
  }, new Map<string, number>());
  const filteredUpcoming = visibleBreakdown
    .filter(item => item.status === "Upcoming")
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const exportCsv = async () => {
    const quote = (value: string | number | undefined) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [
      "Name,Type,Date,Amount,Currency,Status",
      ...visibleBreakdown.map(item => [
        quote(item.name),
        quote(item.type),
        quote(item.date),
        quote(item.amount?.toFixed(2)),
        quote(currencyCode),
        quote(item.status),
      ].join(",")),
    ].join("\n");
    const uri = `${FileSystem.cacheDirectory}combat-coach-earnings.csv`;
    await FileSystem.writeAsStringAsync(uri, csv);
    await Sharing.shareAsync(uri, { mimeType: "text/csv", UTI: "public.comma-separated-values-text" });
  };
  const markPaid = async (item: (typeof earnings.breakdown)[number]) => {
    if (!onMarkPaid || item.type === "student" || item.type === "package") return;
    setBusyId(item.id);
    try {
      await onMarkPaid(item.type, item.id);
    } finally {
      setBusyId("");
    }
  };

  return (
    <View style={styles.container}>
      <Label>Earnings Report</Label>
      {classes.some(entry => entry.fields.coachPayRate?.trim()) && (
        <Label>Upcoming classes are forecast income and do not count as outstanding.</Label>
      )}
      {earnings.invalidClasses.length > 0 && (
        <Label>Could not calculate coach pay for: {earnings.invalidClasses.join(", ")}. Edit those classes to correct their pay details.</Label>
      )}
      {earnings.classesWithoutPay.length > 0 && (
        <Label>
          {earnings.classesWithoutPay.length} {earnings.classesWithoutPay.length === 1 ? "class has" : "classes have"} no coach pay amount, so {earnings.classesWithoutPay.length === 1 ? "it is" : "they are"} excluded from totals. Edit the class and enter its pay amount.
        </Label>
      )}
      {earnings.missingSessionRates > 0 && (
        <Label>Totals exclude {earnings.missingSessionRates} PT {earnings.missingSessionRates === 1 ? "session" : "sessions"} without a valid rate. Add the rate in the student&apos;s PT booking history or PT bookings.</Label>
      )}
      <Card>
        <Text style={[styles.breakdownTitle, { color: colors.text }]}>Session type</Text>
        <View style={styles.filterRow}>
          {([
            { value: "all", label: "All" },
            { value: "session", label: "PT bookings" },
            { value: "class", label: "Classes" },
          ] as const).map(option => (
            <Text
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: sessionType === option.value }}
              onPress={() => setSessionType(option.value)}
              style={[
                styles.filter,
                {
                  color: sessionType === option.value ? "#FFFFFF" : colors.text,
                  backgroundColor: sessionType === option.value ? colors.primary : colors.secondaryButton,
                },
              ]}
            >
              {option.label}
            </Text>
          ))}
        </View>
      </Card>

      <Card>
        <View style={styles.summaryGrid}>
          <View style={[styles.summaryItem, { borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.secondaryText }]}>
              Total Earnings
            </Text>
            <Text style={[styles.summaryValue, { color: colors.success }]}>
              {formatCurrency(filteredPaid, currencyCode)}
            </Text>
            <Text style={[styles.summaryCount, { color: colors.secondaryText }]}>
              {visibleBreakdown.filter(item => item.status === "Paid").length} paid
            </Text>
          </View>

          <View style={[styles.summaryItem, { borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.secondaryText }]}>
              Outstanding
            </Text>
            <Text style={[styles.summaryValue, { color: colors.warning }]}>
              {formatCurrency(filteredOutstanding, currencyCode)}
            </Text>
            <Text style={[styles.summaryCount, { color: colors.secondaryText }]}>
              {visibleBreakdown.filter(item => item.status === "Unpaid" || (item.status === "Partial" && Boolean(item.date && item.date < today))).length} unpaid
            </Text>
          </View>

          <View style={[styles.summaryItem, { borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.secondaryText }]}>
              Upcoming
            </Text>
            <Text style={[styles.summaryValue, { color: colors.accentText }]}>
              {formatCurrency(filteredUpcoming, currencyCode)}
            </Text>
            <Text style={[styles.summaryCount, { color: colors.secondaryText }]}>
              {visibleBreakdown.filter(item => item.status === "Upcoming").length} scheduled
            </Text>
          </View>
        </View>
      </Card>
      <Card>
        <Text style={[styles.summaryLabel, { color: colors.secondaryText }]}>
          Projected from upcoming PT sessions
        </Text>
        <Text style={[styles.summaryValue, { color: colors.accentText }]}>
          {formatCurrency(upcomingProjected, currencyCode)}
        </Text>
      </Card>
      {paymentMethods.size > 0 && (
        <Card>
          <Text style={[styles.breakdownTitle, { color: colors.text }]}>
            Paid by method
          </Text>
          <View style={styles.methodGrid}>
            {[...paymentMethods.entries()].map(([method, amount]) => (
              <TouchableOpacity
                key={method}
                accessibilityRole="button"
                accessibilityLabel={`Show payments with method ${method}`}
                accessibilityState={{ selected: paymentMethodFilter === method }}
                onPress={() => setPaymentMethodFilter(current => current === method ? undefined : method)}
                style={[
                  styles.methodItem,
                  {
                    borderColor: paymentMethodFilter === method ? colors.primary : colors.border,
                    backgroundColor: paymentMethodFilter === method ? colors.secondaryButton : undefined,
                  },
                ]}
              >
                <Text style={{ color: colors.secondaryText, fontSize: 12 }}>{method}</Text>
                <Text style={{ color: colors.success, fontWeight: "800" }}>
                  {formatCurrency(amount, currencyCode)}
                </Text>
                {method === "Not recorded" && (
                  <Text style={{ color: colors.accentText, fontSize: 11, fontWeight: "700" }}>
                    View affected records
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
          {paymentMethodFilter && (
            <View style={styles.methodRecords}>
              <Text style={[styles.methodRecordsTitle, { color: colors.text }]}>
                Affected records ({methodRecords.length})
              </Text>
              {methodRecords.map(item => (
                <TouchableOpacity
                  key={`${item.type}-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${item.name}`}
                  onPress={() => item.type === "class"
                    ? onOpenClass?.(item.id)
                    : item.type === "session"
                      ? onOpenSession?.(item.id)
                      : undefined}
                  style={[styles.methodRecord, { borderTopColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: "700" }}>{item.name}</Text>
                    <Text style={{ color: colors.secondaryText, fontSize: 12 }}>
                      {item.date || "No date"} · {formatCurrency(item.paidAmount ?? 0, currencyCode)}
                    </Text>
                  </View>
                  <Text style={{ color: colors.accentText, fontWeight: "800" }}>Open</Text>
                </TouchableOpacity>
              ))}
              <Text
                accessibilityRole="button"
                onPress={() => setPaymentMethodFilter(undefined)}
                style={{ color: colors.accentText, fontWeight: "800", marginTop: 8 }}
              >
                Clear {paymentMethodFilter} filter
              </Text>
            </View>
          )}
        </Card>
      )}

      {sessionType !== "session" && earnings.classMonths.length > 0 && (
        <Card>
          <Text style={[styles.breakdownTitle, { color: colors.text }]}>
            Class earnings by month
          </Text>
          <Text style={[styles.monthlyNote, { color: colors.secondaryText }]}>
            Grouped by class date, not payment date. Upcoming classes are not outstanding.
          </Text>
          <ScrollView
            accessibilityLabel="Class earnings by month"
            nestedScrollEnabled
            showsVerticalScrollIndicator={earnings.classMonths.length > 3}
            scrollEnabled={earnings.classMonths.length > 3}
            style={[
              styles.monthlyList,
              earnings.classMonths.length > 3 && styles.scrollableMonthlyList,
            ]}
          >
            {earnings.classMonths.map(([month, pay]) => (
              <View key={month} style={[styles.monthlyItem, { borderColor: colors.border }]}>
                <Text style={[styles.breakdownName, { color: colors.text }]}>
                  {month || "Date missing or invalid"} · {pay.count} {pay.count === 1 ? "class" : "classes"}
                </Text>
                <Text style={{ color: colors.text }}>
                  Total: {formatCurrency((pay.paidCents + pay.upcomingCents + pay.unpaidCents) / 100, currencyCode)}
                </Text>
                <Text style={{ color: colors.success }}>
                  Paid: {formatCurrency(pay.paidCents / 100, currencyCode)}
                </Text>
                {pay.upcomingCents > 0 && (
                  <Text style={{ color: colors.accentText }}>
                    Upcoming: {formatCurrency(pay.upcomingCents / 100, currencyCode)}
                  </Text>
                )}
                <Text style={{ color: colors.warning }}>
                  Outstanding: {formatCurrency(pay.unpaidCents / 100, currencyCode)}
                </Text>
              </View>
            ))}
          </ScrollView>
          {earnings.classMonths.some(([month]) => !month) && (
            <Text style={[styles.monthlyNote, { color: colors.warning }]}>
              Edit classes with missing or invalid dates to include them in a month.
            </Text>
          )}
        </Card>
      )}

      {earnings.breakdown.length > 0 && (
        <Card>
          <View style={styles.breakdownHeader}>
            <Text style={[styles.breakdownTitle, { color: colors.text }]}>Payment Breakdown</Text>
            <Text style={{ color: colors.secondaryText }}>{visibleBreakdown.length} shown</Text>
          </View>
          <Text
            accessibilityRole="button"
            accessibilityHint="Exports the currently filtered payment breakdown."
            onPress={() => void exportCsv()}
            style={[
              styles.exportButton,
              {
                color: colors.text,
                backgroundColor: colors.secondaryButton,
                borderColor: colors.border,
              },
            ]}
          >
            Export CSV
          </Text>
          <View style={styles.filterRow}>
            {(["all", "outstanding", "upcoming", "cancelled", "month"] as const).map(value => (
              <Text
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: filter === value }}
                onPress={() => setFilter(value)}
                style={[
                  styles.filter,
                  {
                    color: filter === value ? "#FFFFFF" : colors.text,
                    backgroundColor: filter === value ? colors.primary : colors.secondaryButton,
                  },
                ]}
              >
                {value === "all"
                  ? "Active"
                  : value === "month"
                    ? "This month"
                    : value.charAt(0).toUpperCase() + value.slice(1)}
              </Text>
            ))}
          </View>
          <View style={styles.filterRow}>
            {(["all", "30", "90"] as const).map(value => (
              <Text
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: period === value }}
                onPress={() => setPeriod(value)}
                style={[
                  styles.filter,
                  {
                    color: period === value ? "#FFFFFF" : colors.text,
                    backgroundColor: period === value ? colors.primary : colors.secondaryButton,
                  },
                ]}
              >
                {value === "all" ? "All time" : `Last ${value} days`}
              </Text>
            ))}
          </View>
          <ScrollView
            accessibilityLabel="Payment breakdown"
            nestedScrollEnabled
            showsVerticalScrollIndicator={visibleBreakdown.length > 5}
            scrollEnabled={visibleBreakdown.length > 5}
            style={[
              styles.breakdownList,
              { borderColor: colors.border },
              visibleBreakdown.length > 5 && styles.scrollableBreakdown,
            ]}
          >
            {visibleBreakdown.map((item, index) => (
              <View key={index}>
                <View style={styles.breakdownItem}>
                  <View style={styles.breakdownItemText}>
                    <View style={styles.breakdownNameRow}>
                      <Text
                        accessibilityRole={item.type === "student" || item.type === "package" ? undefined : "link"}
                        onPress={() => item.type === "class"
                          ? onOpenClass?.(item.id)
                          : item.type === "session"
                            ? onOpenSession?.(item.id)
                            : undefined}
                        style={[styles.breakdownName, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      {(item.status === "Unpaid" || item.status === "Partial") && item.type !== "student" && item.type !== "package" && onMarkPaid && (
                        <Text
                          accessibilityRole="button"
                          accessibilityState={{ disabled: busyId === item.id }}
                          onPress={() => void markPaid(item)}
                          style={[styles.markPaid, { color: colors.primary }]}
                        >
                          {busyId === item.id ? "Saving…" : "Mark paid"}
                        </Text>
                      )}
                      {item.type !== "student" && item.type !== "package" && (
                        <Text style={[styles.sessionBadge, { color: colors.gold, backgroundColor: colors.gold + "20" }]}>
                          {item.type === "class" ? "Class" : "Session"}
                        </Text>
                      )}
                    </View>
                    {item.date && (
                      <Text style={[styles.breakdownDate, { color: colors.secondaryText }]}>
                        {paymentDateLabel(item.date, today)}
                      </Text>
                    )}
                  </View>
                  <View style={styles.breakdownItemAmount}>
                    <Text style={[
                      styles.breakdownAmount,
                      { color: item.status === "Partial" ? colors.warning : statusColor(item.status) }
                    ]}>
                      {item.amount === undefined ? "Rate needed" : formatCurrency(item.amount, currencyCode)}
                    </Text>
                    <StatusBadge tone={item.status === "Partial" ? "warning" : statusTone(item.status)}>
                      {item.status}
                    </StatusBadge>
                  </View>
                </View>
                {index < visibleBreakdown.length - 1 && (
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                )}
              </View>
            ))}
          </ScrollView>
        </Card>
      )}

      {earnings.breakdown.length === 0 && (
        <Card>
          <Text style={[styles.emptyState, { color: colors.secondaryText }]}>
            No payment information recorded yet.
          </Text>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  methodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  methodItem: {
    flexGrow: 1,
    minWidth: 120,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  methodRecords: {
    marginTop: 12,
    gap: 8,
  },
  methodRecordsTitle: {
    fontSize: 13,
    fontWeight: "800",
  },
  methodRecord: {
    minHeight: 48,
    borderTopWidth: 1,
    paddingTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  container: {
    gap: 12,
  },
  summaryGrid: {
    flexDirection: "row",
    gap: 12,
  },
  summaryItem: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "900",
  },
  summaryCount: {
    fontSize: 11,
    fontWeight: "400",
  },
  breakdownTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 8,
  },
  breakdownHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  exportButton: {
    alignSelf: "flex-start",
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
    overflow: "hidden",
    fontSize: 12,
    fontWeight: "800",
  },
  filter: {
    minHeight: 40,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: "hidden",
    fontSize: 12,
    fontWeight: "800",
  },
  markPaid: { fontSize: 12, fontWeight: "800", minHeight: 32 },
  monthlyNote: {
    fontSize: 12,
    marginBottom: 8,
  },
  monthlyItem: {
    borderTopWidth: 1,
    paddingVertical: 8,
    gap: 4,
  },
  monthlyList: {
    borderRadius: 8,
  },
  scrollableMonthlyList: {
    maxHeight: 260,
  },
  breakdownList: {
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden",
  },
  scrollableBreakdown: {
    maxHeight: 360,
  },
  breakdownItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    gap: 12,
  },
  breakdownItemText: {
    flex: 1,
    gap: 4,
  },
  breakdownNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  breakdownName: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  sessionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 9,
    fontWeight: "600",
    overflow: "hidden",
  },
  breakdownDate: {
    fontSize: 12,
  },
  breakdownItemAmount: {
    alignItems: "flex-end",
    gap: 4,
  },
  breakdownAmount: {
    fontSize: 14,
    fontWeight: "700",
  },
  divider: {
    height: 1,
  },
  emptyState: {
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 12,
  },
});
