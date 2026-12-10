import { ScrollView, View, Text, StyleSheet } from "react-native";
import { useMemo, useState } from "react";
import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Label, Card } from "../CoachUI";
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from "../../utils/currency";
import { classPay } from "../../utils/classPay";
import { isValidDateKey } from "../../utils/dates";

export function EarningsReport({
  students,
  bookings = [],
  classes = [],
  currency = "GBP",
  onMarkPaid,
  onOpenClass,
  onOpenSession,
}: {
  students: Entry[];
  bookings?: Entry[];
  classes?: Entry[];
  currency?: string;
  onMarkPaid?: (type: "session" | "class", id: string) => Promise<void>;
  onOpenClass?: (id: string) => void;
  onOpenSession?: (id: string) => void;
}) {
  const { colors } = useAppTheme();
  const currencyCode = getCurrencyCode(currency);
  const [filter, setFilter] = useState<"all" | "outstanding" | "month">("all");
  const [busyId, setBusyId] = useState("");
  const monthKey = new Date().toISOString().slice(0, 7);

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
    const classMonths = new Map<string, { paidCents: number; unpaidCents: number; count: number }>();
    const breakdown: { 
      name: string; 
      amount: number | undefined;
      status: string; 
      date?: string;
      type: "student" | "session" | "class";
      id: string;
    }[] = [];

    // Process student payment records
    students.forEach((student) => {
      const amount = student.fields.ptPaymentAmount
        ? Number(student.fields.ptPaymentAmount)
        : 0;
      const status = student.fields.ptPaid || "Unpaid";
      const name = student.fields.name || "Unknown";
      const date = student.fields.ptPaymentDate;

      if (amount > 0) {
        breakdown.push({ id: student.id, name, amount, status, date, type: "student" });
        if (status === "Paid") {
          totalEarnings += amount;
          paidCount++;
        } else {
          totalUnpaid += amount;
          unpaidCount++;
        }
      }
    });

    // Process PT session bookings
    bookings.forEach((booking) => {
      const rate = parsePaymentAmount(booking.fields.rate);
      const paymentStatus = booking.fields.paymentStatus || "Unpaid";
      const clientName = booking.fields.client || "Unknown";
      const date = booking.fields.date;

      breakdown.push({
        id: booking.id,
        name: `${clientName} (Session)`,
        amount: rate,
        status: paymentStatus,
        date,
        type: "session"
      });
      if (rate === undefined) missingSessionRates++;
      if (paymentStatus === "Paid") {
        if (rate !== undefined) totalEarnings += rate;
        paidCount++;
      } else {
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
      breakdown.push({
        id: entry.id,
        name: entry.fields.name || "Class",
        amount: pay.amount,
        status: pay.status,
        date: entry.fields.date,
        type: "class",
      });
      const date = entry.fields.date || "";
      const month = isValidDateKey(date) ? date.slice(0, 7) : "";
      const monthlyPay = classMonths.get(month) ?? { paidCents: 0, unpaidCents: 0, count: 0 };
      if (pay.status === "Paid") {
        monthlyPay.paidCents += Math.round(pay.amount * 100);
      } else {
        monthlyPay.unpaidCents += Math.round(pay.amount * 100);
      }
      monthlyPay.count++;
      classMonths.set(month, monthlyPay);
      if (pay.status === "Paid") {
        totalEarnings += pay.amount;
        paidCount++;
      } else {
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
      breakdown: breakdown.sort((a, b) => (b.date || "").localeCompare(a.date || "")),
      invalidClasses,
      classesWithoutPay,
      missingSessionRates,
      classMonths: [...classMonths.entries()].sort(([a], [b]) => b.localeCompare(a)),
    };
  };

  const earnings = calculateEarnings();
  const visibleBreakdown = useMemo(
    () => earnings.breakdown.filter((item) => {
      if (filter === "outstanding") return item.status !== "Paid";
      if (filter === "month") return item.date?.startsWith(monthKey);
      return true;
    }),
    [earnings.breakdown, filter, monthKey]
  );
  const markPaid = async (item: (typeof earnings.breakdown)[number]) => {
    if (!onMarkPaid || item.type === "student") return;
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
        <Label>Class totals include scheduled classes marked unpaid, as well as paid classes.</Label>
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
        <View style={styles.summaryGrid}>
          <View style={[styles.summaryItem, { borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.secondaryText }]}>
              Total Earnings
            </Text>
            <Text style={[styles.summaryValue, { color: colors.success }]}>
              {formatCurrency(earnings.totalEarnings, currencyCode)}
            </Text>
            <Text style={[styles.summaryCount, { color: colors.secondaryText }]}>
              {earnings.paidCount} paid
            </Text>
          </View>

          <View style={[styles.summaryItem, { borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.secondaryText }]}>
              Outstanding
            </Text>
            <Text style={[styles.summaryValue, { color: colors.warning }]}>
              {formatCurrency(earnings.totalUnpaid, currencyCode)}
            </Text>
            <Text style={[styles.summaryCount, { color: colors.secondaryText }]}>
              {earnings.unpaidCount} unpaid
            </Text>
          </View>
        </View>
      </Card>

      {earnings.classMonths.length > 0 && (
        <Card>
          <Text style={[styles.breakdownTitle, { color: colors.text }]}>
            Class earnings by month
          </Text>
          <Text style={[styles.monthlyNote, { color: colors.secondaryText }]}>
            Grouped by class date, not payment date. Includes scheduled classes.
          </Text>
          {earnings.classMonths.map(([month, pay]) => (
            <View key={month} style={[styles.monthlyItem, { borderColor: colors.border }]}>
              <Text style={[styles.breakdownName, { color: colors.text }]}>
                {month || "Date missing or invalid"} · {pay.count} {pay.count === 1 ? "class" : "classes"}
              </Text>
              <Text style={{ color: colors.text }}>
                Total: {formatCurrency((pay.paidCents + pay.unpaidCents) / 100, currencyCode)}
              </Text>
              <Text style={{ color: colors.success }}>
                Paid: {formatCurrency(pay.paidCents / 100, currencyCode)}
              </Text>
              <Text style={{ color: colors.warning }}>
                Outstanding: {formatCurrency(pay.unpaidCents / 100, currencyCode)}
              </Text>
            </View>
          ))}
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
          <View style={styles.filterRow}>
            {(["all", "outstanding", "month"] as const).map(value => (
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
                {value === "all" ? "All" : value === "month" ? "This month" : "Outstanding"}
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
                        accessibilityRole={item.type === "student" ? undefined : "link"}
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
                      {item.status !== "Paid" && item.type !== "student" && onMarkPaid && (
                        <Text
                          accessibilityRole="button"
                          accessibilityState={{ disabled: busyId === item.id }}
                          onPress={() => void markPaid(item)}
                          style={[styles.markPaid, { color: colors.primary }]}
                        >
                          {busyId === item.id ? "Saving…" : "Mark paid"}
                        </Text>
                      )}
                      {item.type !== "student" && (
                        <Text style={[styles.sessionBadge, { color: colors.gold, backgroundColor: colors.gold + "20" }]}>
                          {item.type === "class" ? "Class" : "Session"}
                        </Text>
                      )}
                    </View>
                    {item.date && (
                      <Text style={[styles.breakdownDate, { color: colors.secondaryText }]}>
                        {item.date}
                      </Text>
                    )}
                  </View>
                  <View style={styles.breakdownItemAmount}>
                    <Text style={[
                      styles.breakdownAmount,
                      { color: item.status === "Paid" ? colors.success : colors.warning }
                    ]}>
                      {item.amount === undefined ? "Rate needed" : formatCurrency(item.amount, currencyCode)}
                    </Text>
                    <Text style={[
                      styles.breakdownStatus,
                      { 
                        color: item.status === "Paid" ? colors.success : colors.warning,
                        backgroundColor: item.status === "Paid" ? colors.success + "20" : colors.warning + "20"
                      }
                    ]}>
                      {item.status}
                    </Text>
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
  filterRow: { flexDirection: "row", gap: 6, marginBottom: 10 },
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
  breakdownStatus: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 10,
    fontWeight: "600",
    overflow: "hidden",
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
