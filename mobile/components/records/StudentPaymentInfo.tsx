import { View, Text, StyleSheet } from "react-native";
import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { formatCurrency, getCurrencyCode } from "../../utils/currency";

export function StudentPaymentInfo({
  student,
  currency = "GBP",
}: {
  student: Entry;
  currency?: string;
}) {
  const { colors } = useAppTheme();
  const currencyCode = getCurrencyCode(currency);
  
  const paymentAmount = student.fields.ptPaymentAmount
    ? Number(student.fields.ptPaymentAmount)
    : 0;
  const paymentStatus = student.fields.ptPaid || "Not specified";
  const paymentDate = student.fields.ptPaymentDate || "";
  const ptCredits = student.fields.ptCredits ? Number(student.fields.ptCredits) : 0;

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
              Amount Paid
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
              {ptCredits} sessions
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
        </View>
        {paymentDate ? (
          <View style={styles.dateContainer}>
            <Text style={[styles.dateLabel, { color: colors.secondaryText }]}>
              Payment Date
            </Text>
            <Text style={[styles.dateValue, { color: colors.text }]}>
              {paymentDate}
            </Text>
          </View>
        ) : null}
        {paymentAmount === 0 ? (
          <Text style={[styles.noPaymentText, { color: colors.secondaryText }]}>
            {`No payment information recorded. Add payment amount and date to track this student's PT package payment.`}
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
    minWidth: "30%",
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
});
