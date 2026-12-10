import { View, Text, StyleSheet } from "react-native";
import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Label, Card } from "../CoachUI";
import { formatCurrency, getCurrencyCode } from "../../utils/currency";
import { classPay } from "../../utils/classPay";

export function EarningsReport({
  students,
  bookings = [],
  classes = [],
  currency = "GBP",
}: {
  students: Entry[];
  bookings?: Entry[];
  classes?: Entry[];
  currency?: string;
}) {
  const { colors } = useAppTheme();
  const currencyCode = getCurrencyCode(currency);

  const calculateEarnings = () => {
    let totalEarnings = 0;
    let totalUnpaid = 0;
    let totalOutstanding = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let outstandingSessionCount = 0;
    const invalidClasses: string[] = [];
    const breakdown: { 
      name: string; 
      amount: number; 
      status: string; 
      date?: string;
      type: "student" | "session" | "class";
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
        breakdown.push({ name, amount, status, date, type: "student" });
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
      const rate = booking.fields.rate ? Number(booking.fields.rate) : 0;
      const paymentStatus = booking.fields.paymentStatus || "Unpaid";
      const clientName = booking.fields.client || "Unknown";
      const date = booking.fields.date;

      if (rate > 0) {
        breakdown.push({ 
          name: `${clientName} (Session)`, 
          amount: rate, 
          status: paymentStatus, 
          date,
          type: "session"
        });
        if (paymentStatus === "Paid") {
          totalEarnings += rate;
          paidCount++;
        } else {
          totalOutstanding += rate;
          outstandingSessionCount++;
        }
      }
    });

    classes.forEach((entry) => {
      const pay = classPay(entry.fields);
      if (pay.kind === "unset") return;
      if (pay.kind === "invalid") {
        invalidClasses.push(entry.fields.name || "Unnamed class");
        return;
      }
      breakdown.push({
        name: entry.fields.name || "Class",
        amount: pay.amount,
        status: pay.status,
        date: entry.fields.date,
        type: "class",
      });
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
    };
  };

  const earnings = calculateEarnings();

  return (
    <View style={styles.container}>
      <Label>Earnings Report</Label>
      {classes.some(entry => entry.fields.coachPayRate?.trim()) && (
        <Label>Class totals include scheduled classes marked unpaid, as well as paid classes.</Label>
      )}
      {earnings.invalidClasses.length > 0 && (
        <Label>Could not calculate coach pay for: {earnings.invalidClasses.join(", ")}. Edit those classes to correct their pay details.</Label>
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

      {earnings.breakdown.length > 0 && (
        <Card>
          <Text style={[styles.breakdownTitle, { color: colors.text }]}>
            Payment Breakdown
          </Text>
          <View style={[styles.breakdownList, { borderColor: colors.border }]}>
            {earnings.breakdown.map((item, index) => (
              <View key={index}>
                <View style={styles.breakdownItem}>
                  <View style={styles.breakdownItemText}>
                    <View style={styles.breakdownNameRow}>
                      <Text style={[styles.breakdownName, { color: colors.text }]} numberOfLines={1}>
                        {item.name}
                      </Text>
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
                      {formatCurrency(item.amount, currencyCode)}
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
                {index < earnings.breakdown.length - 1 && (
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                )}
              </View>
            ))}
          </View>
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
  breakdownList: {
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden",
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
