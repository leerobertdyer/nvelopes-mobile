import { getDate, startOfDay } from "date-fns";

/** Clamp day-of-month to the last day when the month is shorter (e.g. Feb 31 → Feb 28). */
export function dateWithDayOfMonth(year: number, monthIndex: number, dayOfMonth: number): Date {
  const last = new Date(year, monthIndex + 1, 0).getDate();
  const day = Math.min(Math.max(1, dayOfMonth), last);
  return startOfDay(new Date(year, monthIndex, day));
}

/** Most recent calendar date on or before `ref` with the given day-of-month. */
export function monthlyAnchorFromDayOfMonth(dayOfMonth: number, ref: Date = new Date()): Date {
  const today = startOfDay(ref);
  let candidate = dateWithDayOfMonth(today.getFullYear(), today.getMonth(), dayOfMonth);
  if (candidate > today) {
    candidate = dateWithDayOfMonth(today.getFullYear(), today.getMonth() - 1, dayOfMonth);
  }
  return candidate;
}

export function inferDayOfMonthFromAnchor(date: Date): number {
  return getDate(startOfDay(date));
}