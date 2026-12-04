import { getDay, getDate, startOfDay, subDays, subWeeks } from "date-fns";
import type { Interval } from "../types";
import { BIWEEKLY, MONTHLY, WEEKLY } from "../constants";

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

/** Most recent occurrence of `dayOfWeek` (0 = Sunday) on or before `ref`. */
export function weeklyAnchorFromDayOfWeek(dayOfWeek: number, ref: Date = new Date()): Date {
  const today = startOfDay(ref);
  const diff = (today.getDay() - dayOfWeek + 7) % 7;
  return subDays(today, diff);
}

/** Biweekly anchor: weekday + 0 = most recent that weekday, 1 = one week earlier. */
export function biweeklyAnchorFromDayOfWeek(dayOfWeek: number, weeksAgo: 0 | 1, ref: Date = new Date()): Date {
  const recent = weeklyAnchorFromDayOfWeek(dayOfWeek, ref);
  return weeksAgo === 0 ? recent : subWeeks(recent, 1);
}

export function inferDayOfWeekFromAnchor(date: Date): number {
  return getDay(startOfDay(date));
}

export function inferDayOfMonthFromAnchor(date: Date): number {
  return getDate(startOfDay(date));
}

/** Whether stored anchor is 0 or 1 weeks before the most recent matching weekday (biweekly phase). */
export function inferBiweeklyWeeksAgo(anchor: Date, ref: Date = new Date()): 0 | 1 {
  const dow = inferDayOfWeekFromAnchor(anchor);
  const recent = weeklyAnchorFromDayOfWeek(dow, ref);
  const a = startOfDay(anchor).getTime();
  const r = startOfDay(recent).getTime();
  const oneWeek = subWeeks(recent, 1).getTime();
  if (a === r) return 0;
  if (a === oneWeek) return 1;
  return 0;
}

export const PAY_DATE_HELP: Record<string, string> = {
  WEEKLY:
    "Pick the day you’re usually paid. We only use it to line up your weeks—you can pick any recent payday on that weekday.",
  BIWEEKLY:
    "Pick your payday weekday, then which paycheck was most recent. Any payday on that every-other-week pattern works.",
  MONTHLY:
    "Pick the day of the month you’re usually paid (e.g. the 1st or 15th). Your budget period runs month-to-month from that day.",
};

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function buildAnchorDate(
  interval: Interval,
  opts: { dayOfWeek: number; biweeklyWeeksAgo: 0 | 1; dayOfMonth: number },
  ref?: Date,
): Date | null {
  switch (interval) {
    case WEEKLY:
      return weeklyAnchorFromDayOfWeek(opts.dayOfWeek, ref);
    case BIWEEKLY:
      return biweeklyAnchorFromDayOfWeek(opts.dayOfWeek, opts.biweeklyWeeksAgo, ref);
    case MONTHLY:
      return monthlyAnchorFromDayOfMonth(opts.dayOfMonth, ref);
    default:
      return null;
  }
}