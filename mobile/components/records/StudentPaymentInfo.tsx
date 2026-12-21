import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from "../../utils/currency";
import { paymentAmounts, paymentDisplayStatus } from "../../utils/paymentStatus";

export function StudentPaymentInfo({
  student,
  purchases = [],
  bookings = [],
  onMarkPackagePaid,
  currency = "GBP",
}: {
  student: Entry;
  purchases?: Entry[];
  bookings?: Entry[];
  onMarkPackagePaid?: (id: string) => Promise<void>;
  currency?: string;
}) {
  const { colors } = useAppTheme();
  const currencyCode = getCurrencyCode(currency);
  const today = new Date().toISOString().slice(0, 10);
  
  const historicPurchases = purchases.filter(purchase =>
    purchase.fields.studentId === student.id ||
    purchase.fields.student?.trim().toLowerCase() === student.fields.name?.trim().toLowerCase()
  );
  const studentBookings = bookings.filter(booking =>
    booking.fields.clientId === student.id ||
    booking.fields.client?.trim().toLowerCase() === student.fields.name?.trim().toLowerCase()
  );
  const paidSessionTotal = studentBookings.reduce(
    (total, booking) =>
      total +
      (booking.fields.paymentSource !== "package"
        ? paymentAmounts(
            parsePaymentAmount(booking.fields.rate),
            booking.fields.paymentStatus,
            booking.fields.amountPaid
          ).paid
        : 0),
    0
  );
  const outstandingSessionTotal = studentBookings.reduce(
    (total, booking) =>
      total +
      (["Unpaid", "Partial"].includes(paymentDisplayStatus(booking.fields.paymentStatus, booking.fields.status, booking.fields.date, today)) &&
        (booking.fields.date ?? "") < today &&
        booking.fields.paymentSource !== "package"
        ? paymentAmounts(
            parsePaymentAmount(booking.fields.rate),
            booking.fields.paymentStatus,
            booking.fields.amountPaid
          ).balance
        : 0),
    0
  );
  const paidSessionCount = studentBookings.filter(
    booking =>
      booking.fields.paymentStatus === "Paid" &&
      booking.fields.paymentSource !== "package"
  ).length;
  const packageCoveredCount = studentBookings.filter(
    booking => booking.fields.paymentSource === "package"
  ).length;
  const unpaidSessionCount = studentBookings.filter(
    booking =>
      ["Unpaid", "Partial"].includes(paymentDisplayStatus(booking.fields.paymentStatus, booking.fields.status, booking.fields.date, today)) &&
      (booking.fields.date ?? "") < today &&
      booking.fields.paymentSource !== "package"
  ).length;
  const upcomingSessionTotal = studentBookings.reduce(
    (total, booking) =>
      total + (
        (booking.fields.date ?? "") >= today &&
        paymentDisplayStatus(booking.fields.paymentStatus, booking.fields.status, booking.fields.date, today) !== "Cancelled" &&
        booking.fields.paymentStatus !== "Paid" &&
        booking.fields.paymentSource !== "package"
          ? paymentAmounts(
            parsePaymentAmount(booking.fields.rate),
            booking.fields.paymentStatus,
            booking.fields.amountPaid
          ).balance
          : 0
      ),
    0
  );
  const paymentAmount =
    (parsePaymentAmount(student.fields.ptPaymentAmount) ?? 0) +
    historicPurchases.reduce(
      (total, purchase) => total + (parsePaymentAmount(purchase.fields.amount) ?? 0),
      0
    );
  const legacyUnpaid = student.fields.ptPaid === "Unpaid";
  const historicUnpaid = historicPurchases.some(purchase => purchase.fields.paid === "Unpaid");
  const paymentStatus = legacyUnpaid || historicUnpaid || unpaidSessionCount > 0
    ? "Unpaid"
    : historicPurchases.length > 0 || student.fields.ptPaid === "Paid"
      ? "Paid"
      : paidSessionCount > 0
        ? "Paid"
      : "Not specified";
  const paymentDate = historicPurchases
    .map(purchase => purchase.fields.date)
    .concat(
      studentBookings
        .filter(booking => booking.fields.paymentStatus === "Paid")
        .map(booking => booking.fields.date ?? "")
    )
    .concat(student.fields.ptPaymentDate || "")
    .filter(Boolean)
    .sort()
    .at(-1) || "";
  const ptCredits =
    (Number(student.fields.ptCredits) || 0) +
    historicPurchases.reduce(
      (total, purchase) => total + (Number(purchase.fields.sessions) || 0),
      0
    );
  const packagePurchaseCount =
    historicPurchases.length + (student.fields.ptPaymentAmount ? 1 : 0);
  const ledger = [
    ...(student.fields.ptPaymentAmount
      ? [{
          id: `legacy-${student.id}`,
          date: student.fields.ptPaymentDate ?? "",
          label: "Legacy PT package",
          amount: parsePaymentAmount(student.fields.ptPaymentAmount) ?? 0,
          paid: student.fields.ptPaid === "Paid",
          status: student.fields.ptPaid === "Paid" ? "Paid" : "Unpaid",
          package: false,
        }]
      : []),
    ...historicPurchases.map(purchase => ({
      id: purchase.id,
      date: purchase.fields.date ?? "",
      label: "PT package purchase",
      amount: parsePaymentAmount(purchase.fields.amount) ?? 0,
      paid: purchase.fields.paid === "Paid",
      status: purchase.fields.paid === "Paid" ? "Paid" : "Unpaid",
      package: true,
    })),
    ...studentBookings.map(booking => ({
      id: booking.id,
      date: booking.fields.date ?? "",
      label: booking.fields.paymentSource === "package" ? "Session covered by package" : "PT session",
      amount: booking.fields.paymentStatus === "Paid"
        ? (parsePaymentAmount(booking.fields.rate) ?? 0)
        : paymentAmounts(
            parsePaymentAmount(booking.fields.rate),
            booking.fields.paymentStatus,
            booking.fields.amountPaid
          ).balance,
      paid: booking.fields.paymentStatus === "Paid" || booking.fields.paymentSource === "package",
      status: booking.fields.paymentSource === "package"
        ? "Paid"
        : paymentDisplayStatus(booking.fields.paymentStatus, booking.fields.status, booking.fields.date, today),
      package: false,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const perSessionCost = ptCredits > 0 && paymentAmount > 0 
    ? formatCurrency(paymentAmount / ptCredits, currencyCode)
    : formatCurrency(0, currencyCode);

  const isPaymentOverdue = 
    paymentStatus === "Unpaid" && 
    paymentDate && 
    new Date(paymentDate) < new Date();

  return (
    <View style={styles.container}>
      <Text style={[styles.paymentHeading, { color: colors.accentText }]}>PT PAYMENT DETAILS</Text>
      <View style={[styles.paymentPanel, { backgroundColor: colors.input, borderColor: colors.border }]}>
        <View style={styles.paymentGrid}>
          <View style={[styles.paymentItemBox, { borderColor: colors.border }]}>
            <Text style={[styles.paymentLabel, { color: colors.secondaryText }]}>
              Payment Status
            </Text>
            <Text style={[
              styles.paymentStatus,
              {
                color: paymentStatus === "Paid" ? colors.success : colors.warning,
                backgroundColor: paymentStatus === "Paid" ? colors.success + "20" : colors.warning + "20"
              }
            ]}>
              {paymentStatus}
            </Text>
            {isPaymentOverdue ? (
              <Text style={[styles.overdueText, { color: colors.warning }]}>
                ⚠ Overdue
              </Text>
            ) : null}
          </View>

          <View style={[styles.paymentItemBox, { borderColor: colors.border }]}>
            <Text style={[styles.paymentLabel, { color: colors.secondaryText }]}>
              Package Payments
            </Text>
            <Text style={[
              styles.paymentValue,
              {
                color: paymentAmount > 0 ? colors.success : colors.secondaryText
              }
            ]}>
              {formatCurrency(paymentAmount, currencyCode)}
            </Text>
            <Text style={[styles.paymentSubtext, { color: colors.secondaryText }]}>
              {ptCredits} sessions across {packagePurchaseCount} package purchase{packagePurchaseCount === 1 ? "" : "s"}
            </Text>
          </View>

          <View style={[styles.paymentItemBox, { borderColor: colors.border }]}>
            <Text style={[styles.paymentLabel, { color: colors.secondaryText }]}>
              Per Session
            </Text>
            <Text style={[styles.paymentValue, { color: colors.text }]}>
              {perSessionCost}
            </Text>
            {ptCredits === 0 ? (
              <Text style={[styles.paymentSubtext, { color: colors.secondaryText }]}>
                No sessions set
              </Text>
            ) : null}
          </View>
          <View style={[styles.paymentItemBox, { borderColor: colors.border }]}>
            <Text style={[styles.paymentLabel, { color: colors.secondaryText }]}>
              Session Payments
            </Text>
            <Text style={[styles.paymentValue, { color: colors.success }]}>
              {formatCurrency(paidSessionTotal, currencyCode)}
            </Text>
            <Text style={[styles.paymentSubtext, { color: colors.secondaryText }]}>
              {paidSessionCount} paid session{paidSessionCount === 1 ? "" : "s"}
            </Text>
            {outstandingSessionTotal > 0 && (
              <Text style={[styles.paymentSubtext, { color: colors.warning }]}>
                {formatCurrency(outstandingSessionTotal, currencyCode)} outstanding across{" "}
                {unpaidSessionCount}
              </Text>
            )}
            {upcomingSessionTotal > 0 && (
              <Text style={[styles.paymentSubtext, { color: colors.secondaryText }]}>
                {formatCurrency(upcomingSessionTotal, currencyCode)} upcoming
              </Text>
            )}
          </View>
        </View>
        {packageCoveredCount > 0 && (
          <Text style={[styles.ledgerNote, { color: colors.success }]}>
            {packageCoveredCount} session{packageCoveredCount === 1 ? "" : "s"} covered by PT package credits.
          </Text>
        )}
        {ledger.length > 0 && (
          <View style={styles.ledger}>
            <Text style={[styles.paymentHeading, { color: colors.text }]}>PAYMENT LEDGER</Text>
            {ledger.map(item => (
              <View key={item.id} style={[styles.ledgerRow, { borderTopColor: colors.border }]}>
                <View style={styles.ledgerMain}>
                  <Text style={[styles.ledgerLabel, { color: colors.text }]}>{item.label}</Text>
                  <Text style={[styles.paymentSubtext, { color: colors.secondaryText }]}>
                    {item.date || "Date not set"} · {item.status}
                  </Text>
                </View>
                <View style={styles.ledgerAmount}>
                  <Text
                    style={{
                      color: item.status === "Paid" ? colors.success : item.status === "Unpaid" ? colors.warning : colors.secondaryText,
                      fontWeight: "800",
                      textAlign: "right",
                    }}
                  >
                    {item.amount > 0 ? formatCurrency(item.amount, currencyCode) : "Rate needed"}
                  </Text>
                  {item.package && !item.paid && onMarkPackagePaid && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => void onMarkPackagePaid(item.id)}
                      style={styles.ledgerAction}
                    >
                      <Text style={{ color: colors.primary, fontWeight: "800" }}>
                        Mark package paid
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}
        {paymentDate ? (
          <View style={styles.dateContainer}>
            <Text style={[styles.dateLabel, { color: colors.secondaryText }]}>
              Latest Payment Date
            </Text>
            <Text style={[styles.dateValue, { color: colors.text }]}>
              {paymentDate}
            </Text>
          </View>
        ) : null}
        {paymentAmount === 0 && studentBookings.length === 0 ? (
          <Text style={[styles.noPaymentText, { color: colors.secondaryText }]}>
            {`No payment information recorded. Add a PT package purchase or individual session payment.`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
    marginTop: 16,
  },
  paymentHeading: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  paymentPanel: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 12,
  },
  paymentGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  paymentItemBox: {
    flex: 1,
    minWidth: 145,
    flexBasis: 145,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    justifyContent: "center",
  },
  paymentLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  paymentStatus: {
    fontSize: 14,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    overflow: "hidden",
    textAlign: "center",
  },
  overdueText: {
    fontSize: 10,
    fontWeight: "600",
    marginTop: 2,
  },
  paymentValue: {
    fontSize: 16,
    fontWeight: "900",
  },
  paymentSubtext: {
    fontSize: 10,
    fontWeight: "400",
  },
  dateContainer: {
    gap: 6,
  },
  dateLabel: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  dateValue: {
    fontSize: 14,
    fontWeight: "500",
  },
  noPaymentText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    paddingVertical: 8,
  },
  ledgerNote: { fontSize: 12, fontWeight: "700" },
  ledger: { gap: 2 },
  ledgerRow: {
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 9,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  ledgerMain: {
    flexGrow: 1,
    flexBasis: 150,
    minWidth: 150,
  },
  ledgerAmount: {
    flexGrow: 1,
    flexBasis: 100,
    alignItems: "flex-end",
    gap: 4,
  },
  ledgerAction: {
    minHeight: 44,
    justifyContent: "center",
  },
  ledgerLabel: { fontSize: 14, fontWeight: "700" },
});
