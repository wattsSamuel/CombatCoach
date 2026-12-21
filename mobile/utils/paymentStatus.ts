export type PaymentDisplayStatus = "Paid" | "Partial" | "Cancelled" | "Upcoming" | "Unpaid";

export function paymentDisplayStatus(
  paymentStatus: string | undefined,
  sessionStatus: string | undefined,
  date: string | undefined,
  today: string
): PaymentDisplayStatus {
  if (paymentStatus === "Paid") return "Paid";
  if (paymentStatus === "Partial") return "Partial";
  if (sessionStatus === "Cancelled") return "Cancelled";
  if (date && date >= today) return "Upcoming";
  return "Unpaid";
}

export function paymentAmounts(
  rate: number | undefined,
  paymentStatus: string | undefined,
  amountPaidValue: string | undefined
) {
  if (rate === undefined) return { paid: 0, balance: 0 };
  if (paymentStatus === "Paid") return { paid: rate, balance: 0 };
  const parsedPaid = Number(amountPaidValue);
  const paid = Number.isFinite(parsedPaid) ? Math.min(rate, Math.max(0, parsedPaid)) : 0;
  return { paid, balance: Math.max(0, rate - paid) };
}
