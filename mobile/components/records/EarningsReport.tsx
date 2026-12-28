import { Modal, ScrollView, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useState } from "react";
import { Entry } from "../../repositories/records";
import { useAppTheme } from "../../contexts/ThemeContext";
import { Label, Card, StatusBadge, StatusTone } from "../CoachUI";
import { formatCurrency, getCurrencyCode, parsePaymentAmount } from "../../utils/currency";
import { classPay } from "../../utils/classPay";
import { compareUpcomingDate, isValidDateKey } from "../../utils/dates";
import { paymentAmounts, paymentDisplayStatus, PaymentDisplayStatus } from "../../utils/paymentStatus";
import { DatePicker } from "../TimePickers";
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

function taxYearForDate(date: string) {
  if (!isValidDateKey(date)) return undefined;
  const year = Number(date.slice(0, 4));
  const startYear = date >= `${year}-04-06` ? year : year - 1;
  return startYear;
}

function todayForFilter(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

type EarningsStatusFilter =
  | "all"
  | "paid"
  | "unpaid"
  | "partial"
  | "outstanding"
  | "upcoming"
  | "cancelled"
  | "incomplete";

function CompactFilterPicker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
}) {
  const { colors } = useAppTheme();
  const [visible, setVisible] = useState(false);
  const selected = options.find(option => option.value === value)?.label ?? value;

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected}`}
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible(true)}
        style={[
          styles.compactPicker,
          { borderColor: colors.border, backgroundColor: colors.secondaryButton },
        ]}
      >
        <Text style={[styles.compactPickerLabel, { color: colors.secondaryText }]}>{label}</Text>
        <Text numberOfLines={1} style={[styles.compactPickerValue, { color: colors.text }]}>
          {selected}
        </Text>
        <Text style={[styles.compactPickerArrow, { color: colors.secondaryText }]}>⌄</Text>
      </TouchableOpacity>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.filterBackdrop}>
          <View
            accessibilityViewIsModal
            style={[styles.filterModal, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.filterModalHeader}>
              <Text style={[styles.filterModalTitle, { color: colors.text }]}>{label}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Close ${label} filter`}
                onPress={() => setVisible(false)}
                style={styles.filterCloseButton}
              >
                <Text style={[styles.filterCloseText, { color: colors.primary }]}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.filterOptions} keyboardShouldPersistTaps="handled">
              {options.map(option => {
                const selectedOption = option.value === value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedOption }}
                    onPress={() => {
                      onChange(option.value);
                      setVisible(false);
                    }}
                    style={[
                      styles.filterOption,
                      { borderBottomColor: colors.border },
                      selectedOption && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={{
                        color: selectedOption ? "#FFFFFF" : colors.text,
                        fontWeight: selectedOption ? "800" : "500",
                      }}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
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
  const [sessionType, setSessionType] = useState("all");
  const [filter, setFilter] = useState<EarningsStatusFilter>("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [clientFilter, setClientFilter] = useState("all");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>();
  const [customStart, setCustomStart] = useState(todayForFilter(30));
  const [customEnd, setCustomEnd] = useState(todayForFilter(0));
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
      client?: string;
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
        breakdown.push({ id: student.id, name, amount, status, date, client: name, type: "student", paidAmount: status === "Paid" ? amount : 0 });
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
        client: name,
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
        client: clientName,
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
        client: undefined,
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
  const currentTaxYear = taxYearForDate(today) ?? new Date().getFullYear();
  const taxYears = [
    ...new Set([
      currentTaxYear,
      ...earnings.breakdown
        .map(item => item.date ? taxYearForDate(item.date.slice(0, 10)) : undefined)
        .filter((year): year is number => year !== undefined),
    ]),
  ].sort((a, b) => b - a);
  const calendarYears = [
    ...new Set([
      new Date().getFullYear(),
      ...earnings.breakdown
        .map(item => item.date?.slice(0, 4))
        .filter((year): year is string => Boolean(year && /^\d{4}$/.test(year)))
        .map(Number),
    ]),
  ].sort((a, b) => b - a);
  const dateOptions = [
    { value: "all", label: "All time" },
    { value: "month", label: "This month" },
    { value: "30", label: "Last 30 days" },
    { value: "90", label: "Last 90 days" },
    { value: `tax-${currentTaxYear}`, label: `${currentTaxYear}/${String(currentTaxYear + 1).slice(-2)} · current tax year` },
    { value: `tax-${currentTaxYear - 1}`, label: `${currentTaxYear - 1}/${String(currentTaxYear).slice(-2)} · previous tax year` },
    ...taxYears.map(year => ({
      value: `tax-${year}`,
      label: `${year}/${String(year + 1).slice(-2)} tax year`,
    })),
    ...calendarYears.map(year => ({
      value: `year-${year}`,
      label: `${year} calendar year`,
    })),
    { value: "custom", label: "Custom date range" },
  ].filter((option, index, options) =>
    options.findIndex(candidate => candidate.value === option.value) === index
  );
  const matchesDateFilter = (date: string | undefined) => {
    if (dateFilter === "all") return true;
    const dateKey = date?.slice(0, 10);
    if (!dateKey || !isValidDateKey(dateKey)) return false;
    if (dateFilter === "month") return dateKey.startsWith(monthKey);
    if (dateFilter === "30" || dateFilter === "90") {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - Number(dateFilter));
      return new Date(`${dateKey}T12:00:00`) >= cutoff;
    }
    if (dateFilter === "custom") {
      return dateKey >= customStart && dateKey <= customEnd;
    }
    if (dateFilter.startsWith("tax-")) {
      const taxYear = Number(dateFilter.replace("tax-", ""));
      return dateKey >= `${taxYear}-04-06` && dateKey <= `${taxYear + 1}-04-05`;
    }
    const calendarYear = dateFilter.replace("year-", "");
    return dateKey >= `${calendarYear}-01-01` && dateKey <= `${calendarYear}-12-31`;
  };
  const paymentMethodFor = (item: (typeof earnings.breakdown)[number]) =>
    item.type === "class"
      ? classes.find(entry => entry.id === item.id)?.fields.coachPaymentMethod || "Not recorded"
      : item.type === "session"
        ? bookings.find(entry => entry.id === item.id)?.fields.paymentMethod || "Not recorded"
        : "Not recorded";
  const matchesSessionType = (item: (typeof earnings.breakdown)[number]) =>
    sessionType === "all" ||
    item.type === sessionType ||
    (sessionType === "package" && item.type === "student");
  const matchesStatus = (item: (typeof earnings.breakdown)[number]) => {
    if (filter === "paid") return item.status === "Paid";
    if (filter === "unpaid") return item.status === "Unpaid";
    if (filter === "partial") return item.status === "Partial";
    if (filter === "outstanding") return item.status === "Unpaid" || (item.status === "Partial" && Boolean(item.date && item.date < today));
    if (filter === "upcoming") return item.status === "Upcoming";
    if (filter === "cancelled") return item.status === "Cancelled";
    if (filter === "incomplete") return item.amount === undefined;
    return item.status !== "Cancelled";
  };
  const visibleBreakdown = earnings.breakdown.filter((item) => {
      if (!matchesSessionType(item)) return false;
      if (clientFilter !== "all" && item.client !== clientFilter) return false;
      if (paymentMethodFilter && paymentMethodFor(item) !== paymentMethodFilter) return false;
      if (!matchesDateFilter(item.date)) return false;
      return matchesStatus(item);
    });
  const filteredPaid = visibleBreakdown
    .reduce((sum, item) => sum + (item.paidAmount ?? 0), 0);
  const filteredOutstanding = visibleBreakdown
    .filter(item => item.status === "Unpaid" || (item.status === "Partial" && Boolean(item.date && item.date < today)))
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const upcomingProjected = visibleBreakdown
    .filter(item => item.type === "session" && item.status === "Upcoming")
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const methodRecords = paymentMethodFilter
    ? earnings.breakdown.filter(item =>
        matchesSessionType(item) &&
        (clientFilter === "all" || item.client === clientFilter) &&
        item.paidAmount &&
        matchesDateFilter(item.date) &&
        matchesStatus(item) &&
        paymentMethodFor(item) === paymentMethodFilter
      )
    : [];
  const paymentMethods = earnings.breakdown.reduce((totals, item) => {
    if (!matchesSessionType(item)) return totals;
    if (clientFilter !== "all" && item.client !== clientFilter) return totals;
    if (!item.paidAmount) return totals;
    if (!matchesDateFilter(item.date)) return totals;
    if (!matchesStatus(item)) return totals;
    const key = paymentMethodFor(item);
    totals.set(key, (totals.get(key) ?? 0) + item.paidAmount);
    return totals;
  }, new Map<string, number>());
  const clientOptions = [
    { value: "all", label: "All clients" },
    ...[...new Set(earnings.breakdown.map(item => item.client).filter((client): client is string => Boolean(client)))]
      .sort((a, b) => a.localeCompare(b))
      .map(client => ({ value: client, label: client })),
  ];
  const paymentMethodOptions = [
    { value: "all", label: "All methods" },
    ...[...new Set(earnings.breakdown.map(item => paymentMethodFor(item)))]
      .sort((a, b) => a.localeCompare(b))
      .map(method => ({ value: method, label: method })),
  ];
  const typeOptions = [
    { value: "all", label: "All income" },
    { value: "session", label: "PT bookings" },
    { value: "class", label: "Classes" },
    { value: "package", label: "PT packages" },
  ];
  const statusOptions = [
    { value: "all", label: "Active" },
    { value: "paid", label: "Paid" },
    { value: "unpaid", label: "Unpaid" },
    { value: "partial", label: "Partial" },
    { value: "outstanding", label: "Outstanding" },
    { value: "upcoming", label: "Upcoming" },
    { value: "cancelled", label: "Cancelled" },
    { value: "incomplete", label: "Rate needed" },
  ];
  const activeFilters = [
    sessionType !== "all" ? { label: typeOptions.find(option => option.value === sessionType)?.label ?? "", clear: () => setSessionType("all") } : undefined,
    filter !== "all" ? { label: statusOptions.find(option => option.value === filter)?.label ?? "", clear: () => setFilter("all") } : undefined,
    dateFilter !== "all" ? { label: dateOptions.find(option => option.value === dateFilter)?.label ?? "", clear: () => setDateFilter("all") } : undefined,
    clientFilter !== "all" ? { label: clientFilter, clear: () => setClientFilter("all") } : undefined,
    paymentMethodFilter ? { label: paymentMethodFilter, clear: () => setPaymentMethodFilter(undefined) } : undefined,
  ].filter((item): item is { label: string; clear: () => void } => Boolean(item));
  const resetFilters = () => {
    setSessionType("all");
    setFilter("all");
    setDateFilter("all");
    setClientFilter("all");
    setPaymentMethodFilter(undefined);
  };
  const filteredUpcoming = visibleBreakdown
    .filter(item => item.status === "Upcoming")
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const visibleClassMonths = [...visibleBreakdown
    .filter(item => item.type === "class")
    .reduce((months, item) => {
      const month = item.date && isValidDateKey(item.date) ? item.date.slice(0, 7) : "";
      const summary = months.get(month) ?? { paidCents: 0, upcomingCents: 0, unpaidCents: 0, count: 0 };
      summary.count++;
      summary.paidCents += Math.round((item.paidAmount ?? 0) * 100);
      if (item.status === "Upcoming" || (item.status === "Partial" && item.date && item.date >= today)) {
        summary.upcomingCents += Math.round((item.amount ?? 0) * 100);
      } else if (item.status === "Unpaid" || item.status === "Partial") {
        summary.unpaidCents += Math.round((item.amount ?? 0) * 100);
      }
      months.set(month, summary);
      return months;
    }, new Map<string, { paidCents: number; upcomingCents: number; unpaidCents: number; count: number }>())
    .entries()]
    .sort(([a], [b]) => b.localeCompare(a));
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
        <View style={styles.filterHeader}>
          <Text style={[styles.breakdownTitle, { color: colors.text, marginBottom: 0 }]}>Filters</Text>
          {activeFilters.length > 0 && (
            <TouchableOpacity accessibilityRole="button" onPress={resetFilters}>
              <Text style={[styles.resetFilters, { color: colors.primary }]}>Reset</Text>
            </TouchableOpacity>
          )}
        </View>
        <ScrollView
          horizontal
          accessibilityLabel="Earnings filters"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterBar}
        >
          <CompactFilterPicker label="Type" value={sessionType} options={typeOptions} onChange={setSessionType} />
          <CompactFilterPicker label="Status" value={filter} options={statusOptions} onChange={value => setFilter(value as EarningsStatusFilter)} />
          <CompactFilterPicker label="Period" value={dateFilter} options={dateOptions} onChange={setDateFilter} />
          <CompactFilterPicker label="Client" value={clientFilter} options={clientOptions} onChange={setClientFilter} />
          <CompactFilterPicker
            label="Method"
            value={paymentMethodFilter ?? "all"}
            options={paymentMethodOptions}
            onChange={value => setPaymentMethodFilter(value === "all" ? undefined : value)}
          />
        </ScrollView>
        {dateFilter === "custom" && (
          <View style={styles.customDateRange}>
            <View style={{ flex: 1 }}>
              <DatePicker label="From" value={customStart} onChange={setCustomStart} />
            </View>
            <View style={{ flex: 1 }}>
              <DatePicker label="To" value={customEnd} onChange={setCustomEnd} />
            </View>
          </View>
        )}
        {dateFilter === "custom" && customStart > customEnd && (
          <Text style={[styles.filterError, { color: colors.warning }]}>
            The end date must be on or after the start date.
          </Text>
        )}
        {activeFilters.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeFilters}
          >
            {activeFilters.map((activeFilter, index) => (
              <TouchableOpacity
                key={`${activeFilter.label}-${index}`}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${activeFilter.label} filter`}
                onPress={activeFilter.clear}
                style={[styles.activeFilter, { backgroundColor: colors.secondaryButton, borderColor: colors.border }]}
              >
                <Text style={[styles.activeFilterText, { color: colors.text }]}>{activeFilter.label} ×</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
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
      {(paymentMethods.size > 0 || paymentMethodFilter) && (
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

      {(sessionType === "all" || sessionType === "class") && visibleClassMonths.length > 0 && (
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
            showsVerticalScrollIndicator={visibleClassMonths.length > 3}
            scrollEnabled={visibleClassMonths.length > 3}
            style={[
              styles.monthlyList,
              visibleClassMonths.length > 3 && styles.scrollableMonthlyList,
            ]}
          >
            {visibleClassMonths.map(([month, pay]) => (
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
          {visibleClassMonths.some(([month]) => !month) && (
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
            <View style={styles.breakdownActions}>
              <Text style={{ color: colors.secondaryText }}>{visibleBreakdown.length} shown</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Export filtered payment breakdown"
                accessibilityHint="Exports the currently filtered payment breakdown."
                onPress={() => void exportCsv()}
                style={[styles.exportButton, { backgroundColor: colors.secondaryButton, borderColor: colors.border }]}
              >
                <Text style={[styles.exportButtonText, { color: colors.text }]}>Export CSV</Text>
              </TouchableOpacity>
            </View>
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
  breakdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  breakdownActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  resetFilters: {
    fontSize: 12,
    fontWeight: "800",
  },
  filterBar: {
    flexDirection: "row",
    gap: 6,
  },
  compactPicker: {
    minWidth: 105,
    maxWidth: 180,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: "center",
  },
  compactPickerLabel: {
    fontSize: 10,
    fontWeight: "700",
  },
  compactPickerValue: {
    paddingRight: 14,
    fontSize: 12,
    fontWeight: "800",
  },
  compactPickerArrow: {
    position: "absolute",
    right: 9,
    bottom: 8,
    fontSize: 14,
  },
  filterBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  filterModal: {
    maxHeight: "70%",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  filterModalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  filterModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  filterCloseButton: {
    minHeight: 36,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  filterCloseText: {
    fontSize: 13,
    fontWeight: "800",
  },
  filterOptions: {
    flexGrow: 0,
  },
  filterOption: {
    minHeight: 46,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderBottomWidth: 1,
  },
  customDateRange: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  filterError: {
    marginTop: 6,
    fontSize: 12,
  },
  activeFilters: {
    flexDirection: "row",
    gap: 6,
    marginTop: 10,
  },
  activeFilter: {
    minHeight: 30,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  activeFilterText: {
    fontSize: 11,
    fontWeight: "700",
  },
  exportButton: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  exportButtonText: {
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
