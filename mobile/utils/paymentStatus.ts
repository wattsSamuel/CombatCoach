export type PaymentDisplayStatus = "Paid" | "Cancelled" | "Upcoming" | "Unpaid";

export function paymentDisplayStatus(
  paymentStatus: string | undefined,
  sessionStatus: string | undefined,
  date: string | undefined,
  today: string
): PaymentDisplayStatus {
  if (paymentStatus === "Paid") return "Paid";
  if (sessionStatus === "Cancelled") return "Cancelled";
  if (date && date >= today) return "Upcoming";
  return "Unpaid";
}
