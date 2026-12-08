import type { Locale } from "@/lib/i18n/types";

function getIntlLocale(locale: Locale): string {
  return locale === "id" ? "id-ID" : "en-US";
}

export function formatCurrency(
  val: number,
  locale: Locale,
  decimals = 2
): string {
  const formatted = new Intl.NumberFormat(getIntlLocale(locale), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(val));
  return val < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function formatNumber(
  val: number,
  locale: Locale,
  decimals = 0
): string {
  return new Intl.NumberFormat(getIntlLocale(locale), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatPercent(
  val: number,
  locale: Locale,
  decimals = 1
): string {
  return `${formatNumber(val, locale, decimals)}%`;
}

export function formatSimDate(isoDate: string, locale: Locale): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(parsed);
}
