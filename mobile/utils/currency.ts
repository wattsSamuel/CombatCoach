export type CurrencyCode = "GBP" | "USD" | "EUR" | "AUD" | "CAD";

export const currencySymbols: Record<CurrencyCode, string> = {
  GBP: "£",
  USD: "$",
  EUR: "€",
  AUD: "AUD $",
  CAD: "CAD $",
};

export const currencyNames: Record<CurrencyCode, string> = {
  GBP: "British Pounds",
  USD: "US Dollars",
  EUR: "Euros",
  AUD: "Australian Dollars",
  CAD: "Canadian Dollars",
};

export function parsePaymentAmount(value: string | undefined): number | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const amount = Number(text);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = "GBP"
): string {
  const symbol = currencySymbols[currency];
  return `${symbol}${amount.toFixed(2)}`;
}

export function getCurrencySymbol(currency?: string): string {
  const code = (currency || "GBP") as CurrencyCode;
  return currencySymbols[code] || "$";
}

export function getCurrencyCode(currency?: string): CurrencyCode {
  const code = (currency || "GBP") as CurrencyCode;
  return code as CurrencyCode;
}
