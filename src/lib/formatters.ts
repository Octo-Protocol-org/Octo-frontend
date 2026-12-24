/**
 * Centralized Intl-based date and number formatting helpers.
 */

export function formatUtcDate(
  input: Date | string | number,
  locale: string = "en-US",
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function formatTokenDisplay(
  value: number,
  options: { locale?: string; minimumFractionDigits?: number; maximumFractionDigits?: number } = {},
): string {
  if (!Number.isFinite(value)) {
    return "0";
  }
  const {
    locale = "en-US",
    minimumFractionDigits = 2,
    maximumFractionDigits = 7,
  } = options;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}
