import { FULL_YEAR_TERM } from "@/lib/academic-period";
import { calendarToday } from "@/lib/dates";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

export const dateLabel = (date: Date) => dateFormat.format(date);
// Only calendar dates (birth dates and fee due dates) use this formatter.
export const dateInput = (date: Date) => date.toISOString().slice(0, 10);
export const currency = (amount: number | string) => gbp.format(Number(amount));
export const termLabel = (term: number) => term === FULL_YEAR_TERM ? "Full year" : `Term ${term}`;
export const statusLabel = (status: string) =>
  status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function utcToday(now = new Date()) {
  return new Date(`${dateInput(now)}T00:00:00.000Z`);
}

export function addUtcDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function academicYearFor(start: number) {
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
}

export function currentYearStart(now = new Date(), timeZone = "UTC") {
  const today = calendarToday(now, timeZone);
  return today.getUTCFullYear() - (today.getUTCMonth() < 8 ? 1 : 0);
}
