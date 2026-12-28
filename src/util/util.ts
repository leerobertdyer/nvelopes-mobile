import type { Payment, Interval, IntervalDates, SnowballConfig } from "../types";
import {
  BIWEEKLY,
  MONTHLY,
  ONE_TIME,
  SNOWBALL_PAYMENT_ID,
  SNOWBALL_PAYMENT_NAME,
  SPLIT,
  WEEKLY,
  YEARLY,
} from "../constants";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  getDaysInMonth,
  isAfter,
  isBefore,
  isWithinInterval,
  lastDayOfMonth,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from "date-fns";
import firestore from "@react-native-firebase/firestore";
import { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { roundDollars } from "./bankStyleMoney";
type User = FirebaseAuthTypes.User;
type Timestamp = FirebaseFirestoreTypes.Timestamp;
const { Timestamp } = firestore;

export function recalculateBudget(params: { currentAvailableBudget: number; diffAmount: number }): number {
  const { currentAvailableBudget, diffAmount } = params;
  return currentAvailableBudget + diffAmount;
}

/** UUID v4. Uses crypto.randomUUID() when available (e.g. modern browsers), else a fallback for older iOS Safari/WebViews. */
export function randomUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = (Math.random() * 256) | 0;
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function calculateCurrentIntervalStart(d: Date, i: Interval): Date {
  const start = startOfDay(d);
  const today = startOfDay(new Date());
  if (start > today) return calculateIntervalsFromFutureDate(i, start, today);
  else return calculateIntervalsFromPastDate(i, start, today);
}

export function calculateIntervalsFromPastDate(i: Interval, start: Date, today: Date) {
  // Note: I've left both of these functions in place intentionally for readability
  switch (i) {
    case WEEKLY: {
      // Walk forward by weeks until start <= today
      while (isBefore(start, today)) {
        start = addWeeks(start, 1);
      }
      // If today IS the period start, return it directly (don't subtract)
      if (startOfDay(start).getTime() === startOfDay(today).getTime()) {
        return start;
      }
      return subWeeks(start, 1);
    }
    case BIWEEKLY: {
      while (isBefore(start, today)) {
        start = addWeeks(start, 2);
      }
      // If today IS the period start, return it directly (don't subtract)
      if (startOfDay(start).getTime() === startOfDay(today).getTime()) {
        return start;
      }
      return subWeeks(start, 2);
    }
    case MONTHLY: {
      while (isBefore(start, today)) {
        start = addMonths(start, 1);
      }
      // If today IS the period start, return it directly (don't subtract)
      if (startOfDay(start).getTime() === startOfDay(today).getTime()) {
        return start;
      }
      return subMonths(start, 1);
    }
    case YEARLY: {
      while (isBefore(start, today)) {
        start = addYears(start, 1);
      }
      if (startOfDay(start).getTime() === startOfDay(today).getTime()) {
        return start;
      }
      return subYears(start, 1);
    }
    case SPLIT:
      return calculateIntervalsFromPastDate(MONTHLY, start, today);
    case ONE_TIME:
      return startOfDay(start);
    default:
      console.error(`Unsupported interval: ${i}`);
      return today;
  }
}

export function calculateIntervalsFromFutureDate(i: Interval, start: Date, today: Date): Date {
  // Note: I've left both of these functions in place intentionally for readability
  switch (i) {
    case WEEKLY: {
      // Walk backwards by weeks until start <= today
      while (isAfter(start, today)) {
        start = subWeeks(start, 1);
      }
      return start;
    }
    case BIWEEKLY: {
      while (isAfter(start, today)) {
        start = subWeeks(start, 2);
      }
      return start;
    }
    case MONTHLY: {
      while (isAfter(start, today)) {
        start = subMonths(start, 1);
      }
      return start;
    }
    case YEARLY: {
      while (isAfter(start, today)) {
        start = subYears(start, 1);
      }
      return start;
    }
    case SPLIT:
      return calculateIntervalsFromFutureDate(MONTHLY, start, today);
    case ONE_TIME:
      return startOfDay(start);
    default:
      console.error(`Unsupported interval: ${i}`);
      return today;
  }
}

// Helper to return the start and end dates of a given interval based on a given date
export function getIntervalDateRange(i: Interval, start: Date): IntervalDates {
  let end = startOfDay(new Date(start));

  switch (i) {
    case WEEKLY:
      end = addWeeks(start, 1);
      break;
    case BIWEEKLY:
      end = addWeeks(start, 2);
      break;
    case MONTHLY:
      end = addMonths(start, 1);
      break;
    case YEARLY:
      end = addYears(start, 1);
      break;
    case SPLIT:
      // SPLIT = monthly amount split across pay periods; use same range as MONTHLY
      end = addMonths(start, 1);
      break;
    case ONE_TIME:
      end = addDays(start, 1);
      break;
    default:
      console.error(`Unsupported interval: ${i}`);
  }
  // Remove a day to prevent overlap
  end = subDays(end, 1);

  return {
    start,
    end,
  };
}

export function getDaysToNextPayDate(payPeriodInterval: Interval, payDate: Timestamp) {
  const today = startOfDay(new Date());

  const currentPayPeriodStart = calculateCurrentIntervalStart(payDate.toDate(), payPeriodInterval);
  // If today IS the period start, show the full period length
  if (startOfDay(currentPayPeriodStart).getTime() === today.getTime()) {
    const periodLength = getNumberOfDaysFromInterval(payPeriodInterval);
    return periodLength;
  }

  let { end } = getIntervalDateRange(payPeriodInterval, currentPayPeriodStart);

  const beginningOfPayday = startOfDay(payDate.toDate());
  if (beginningOfPayday > today) {
    // If setting payday to future, set end to the day BEFORE payday (last day of current period)
    // This matches getIntervalDateRange which also subtracts 1 day to get the last day
    end = startOfDay(payDate.toDate());
    const diffDays = differenceInCalendarDays(end, today);
    // Don't add 1 here since end is the reset day, not the last day of period
    return diffDays > 0 ? diffDays : 1;
  }

  // Use differenceInCalendarDays for accurate day counting (adds 1 to include today)
  const diffDays = differenceInCalendarDays(end, today);
  return diffDays >= 0 ? diffDays + 1 : 0;
}

export function getNextPayDate(payPeriodInterval: Interval, payDate: Timestamp) {
  const daysToNextPayDate = getDaysToNextPayDate(payPeriodInterval, payDate);
  const today = new Date();
  return addDays(today, daysToNextPayDate);
}

export function getNumberOfDaysFromInterval(i: Interval) {
  switch (i) {
    case "YEARLY":
      return 365;
    case "MONTHLY":
      return getDaysInMonth(new Date());
    case "BIWEEKLY":
      return 14;
    case "WEEKLY":
      return 7;
    default:
      return 0;
  }
}

export function getPaymentCurrentDueDate(p: Payment): Date {
  if (p.interval === ONE_TIME || p.type === "ONE_TIME") {
    return startOfDay(p.dueDate.toDate());
  }
  const originalDate = p.dueDate.toDate();
  const startOfCurrentPaymentInterval = calculateCurrentIntervalStart(originalDate, p.interval);
  const { end } = getIntervalDateRange(p.interval, startOfCurrentPaymentInterval);
  // console.log(`[getPaymentCurrentDueDate] checking ${p.name} to get current date. OriginalDueDate: ${originalDate}, startOfCurrentPaymentInterval: ${startOfCurrentPaymentInterval}, end: ${end}`)
  return end;
}

export function isDateInCurrentPayPeriod(payPeriodInterval: Interval, payDate: Date, d: Date): boolean {
  const startOfCurrentPaymentInterval = calculateCurrentIntervalStart(payDate, payPeriodInterval);
  const { start, end } = getIntervalDateRange(payPeriodInterval, startOfCurrentPaymentInterval);
  // console.log(`[isDateInCurrentPayPeriod] payPeriodInterval: ${payPeriodInterval}, payDate: ${payDate}, dateToCheck: ${d} PayPeriodRange: START=${start} end=${end}`)
  return isWithinInterval(d, { start, end }); // Is the date within the current pay period
}

export function getCurrentIntervalDateRange(payPeriodInterval: Interval, payDate: Timestamp) {
  const originalDate = payDate.toDate();
  const start = calculateCurrentIntervalStart(originalDate, payPeriodInterval);
  const { end } = getIntervalDateRange(payPeriodInterval, start);
  return { start, end };
}

/**
 * Effective amount for display and period totals.
 * For DEBT: min(amount, total) so last (smaller) payment is correct.
 * Do not use for mark-paid or snowball-update logic.
 */
export function getEffectivePaymentAmount(p: Payment): number {
  if (p.type === "DEBT" && p.total != null) {
    return Math.min(p.amount, p.total);
  }
  return p.amount;
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function paymentsTotal(
  payments: Payment[],
  payPeriodInterval: Interval,
  payDate: Timestamp | null,
  snowball?: SnowballConfig,
) {
  const remainingDebt = payments.reduce((acc, p: Payment) => {
    return p.type === "DEBT" && p.total ? acc + p.total : acc;
  }, 0);

  if (payDate == null) {
    return {
      currentBills: 0,
      totalBills: 0,
      currentDebts: 0,
      monthlyDebts: 0,
      remainingDebt,
      totalMonthlyPayments: 0,
    };
  }

  // Get all virtual payments for the month, then filter for current period totals
  const virtualPayments = getVirtualPaymentsForCurrentPeriod(payments, payPeriodInterval, payDate, snowball);
  const totalMonthlyPayments = virtualPayments.reduce((acc, p: Payment) => acc + getEffectivePaymentAmount(p), 0);
  const currentBills = virtualPayments.reduce((acc, p: Payment) => {
    if (p.type === "ONE_TIME") return acc + p.amount;
    return p.type === "BILL" && isDateInCurrentPayPeriod(payPeriodInterval, payDate.toDate(), getPaymentCurrentDueDate(p))
      ? acc + p.amount
      : acc;
  }, 0);
  const currentDebts = virtualPayments.reduce((acc, p: Payment) => {
    return p.type === "DEBT" && isDateInCurrentPayPeriod(payPeriodInterval, payDate.toDate(), getPaymentCurrentDueDate(p))
      ? acc + getEffectivePaymentAmount(p)
      : acc;
  }, 0);
  const monthlyDebts = virtualPayments.reduce((acc, p: Payment) => {
    return p.type === "DEBT" ? acc + getEffectivePaymentAmount(p) : acc;
  }, 0);
  const totalBills = virtualPayments.reduce((acc, p: Payment) => {
    return p.type === "BILL" || p.type === "ONE_TIME" ? acc + p.amount : acc;
  }, 0);
  return {
    currentBills,
    totalBills,
    currentDebts,
    monthlyDebts,
    remainingDebt,
    totalMonthlyPayments,
  };
}

/**
 * Returns the number of remaining payment periods (n),
 * or null if the debt cannot be paid off with the current payment.
 */
export function calculateRemainingDebtPayments(debt: Payment): number | null {
  if (!debt.total || !debt.amount) return null;

  const L = debt.total;
  const p = debt.amount;

  // When remaining balance <= payment amount, one more payment pays it off
  if (L <= p) return 1;

  if (!debt.interestRate) {
    if (p <= 0) return null;
    return Math.ceil(L / p);
  }

  const periodsPerYear =
    debt.interval === "MONTHLY"
      ? 12
      : debt.interval === "BIWEEKLY"
        ? 26
        : debt.interval === "WEEKLY"
          ? 52
          : debt.interval === "YEARLY"
            ? 1
            : 12;

  const annualRate = debt.interestRate / 100;
  const r = annualRate / periodsPerYear;

  if (r === 0) {
    if (p <= 0) return null;
    return Math.ceil(L / p);
  }

  // Payment too small to ever pay off (period interest exceeds payment)
  const minToPayOff = L * r;
  if (p <= minToPayOff) return null;

  const n = Math.log(p / (p - r * L)) / Math.log(1 + r);

  if (!Number.isFinite(n) || n <= 0) return null;

  return Math.ceil(n);
}

interface iDebtRemainder {
  payOffDate: Date;
  paymentsLeft: number;
}
export function calculatePayoffDate(debt: Payment, fromDate: Date = new Date()): iDebtRemainder | null {
  const paymentsLeft = calculateRemainingDebtPayments(debt);
  if (!paymentsLeft) return null;

  const interval = debt.interval ?? "MONTHLY";
  switch (interval) {
    case "MONTHLY":
      return { payOffDate: addMonths(fromDate, paymentsLeft), paymentsLeft };
    case "BIWEEKLY":
      return { payOffDate: addWeeks(fromDate, paymentsLeft * 2), paymentsLeft };
    case "WEEKLY":
      return { payOffDate: addWeeks(fromDate, paymentsLeft), paymentsLeft };
    case "YEARLY":
      return {
        payOffDate: addMonths(fromDate, paymentsLeft * 12),
        paymentsLeft,
      };
    default:
      return { payOffDate: addMonths(fromDate, paymentsLeft), paymentsLeft };
  }
}

/**
 * Periods per month for each interval (for snowball simulation).
 */
function periodsPerMonth(interval: Interval): number {
  switch (interval) {
    case "MONTHLY":
      return 1;
    case "BIWEEKLY":
      return 2;
    case "WEEKLY":
      return 4;
    case "YEARLY":
      return 1 / 12;
    default:
      return 1;
  }
}

/**
 * Simulates the debt snowball: minimums to all debts, snowball extra to target.
 * When a debt is paid off, its minimum rolls into the snowball and target moves to lowest balance.
 * Any unused snowball (remainder) from a payoff is applied to the next target in the same month,
 * recursively until spent or no debts remain.
 * Returns the date when the last debt would be paid off, or null if no debts / invalid.
 * @param extraMonthly - optional extra $/month toward the snowball target (e.g. 400 = $400 extra).
 */
export function calculateSnowballPayoffDate(
  debts: Payment[],
  snowball: number,
  snowballTargetId: string | null,
  fromDate: Date = new Date(),
  extraMonthly?: number,
): Date | null {
  if (debts.length === 0) return null;

  type DebtState = {
    id: string;
    balance: number;
    amount: number;
    interval: Interval;
  };
  const state: DebtState[] = debts
    .filter((d) => d.total != null && d.total > 0 && d.amount != null)
    .map((d) => ({
      id: d.id,
      balance: d.total!,
      amount: d.amount,
      interval: d.interval ?? "MONTHLY",
    }));
  if (state.length === 0) return null;

  const extra = extraMonthly != null ? Math.max(0, extraMonthly) : 0;
  let rollingSnowball = Math.max(0, snowball) + extra;
  let targetId =
    snowballTargetId && state.some((d) => d.id === snowballTargetId)
      ? snowballTargetId
      : ([...state].sort((a, b) => a.balance - b.balance)[0]?.id ?? null);

  let currentDate = startOfDay(fromDate);
  const maxMonths = 1200; // cap at ~100 years to avoid infinite loop
  let months = 0;

  while (state.length > 0 && months < maxMonths) {
    // One month of payments: each debt gets min, target gets + snowball
    let remainder = 0;
    for (const d of state) {
      const paymentPerPeriod = d.amount + (d.id === targetId ? rollingSnowball : 0);
      const periods = periodsPerMonth(d.interval);
      const payment = paymentPerPeriod * (periods > 0 ? periods : 1);
      const applied = Math.min(d.balance, payment);
      d.balance -= applied;
      if (d.id === targetId && applied > 0) {
        remainder = payment - applied;
      }
    }

    // Roll paid-off minimums into snowball and remove paid-off debts
    const paidOff = state.filter((d) => d.balance <= 0);
    for (const d of paidOff) {
      rollingSnowball += d.amount;
    }
    const remaining = state.filter((d) => d.balance > 0);
    state.length = 0;
    state.push(...remaining);

    if (state.length === 0) return currentDate;

    targetId = state.some((d) => d.id === targetId)
      ? targetId
      : ([...state].sort((a, b) => a.balance - b.balance)[0]?.id ?? null);

    // Apply remainder to next target(s) in the same month until spent or no debts
    while (remainder > 0 && state.length > 0 && targetId != null) {
      const target = state.find((d) => d.id === targetId);
      if (!target) break;
      const applied = Math.min(target.balance, remainder);
      target.balance -= applied;
      remainder -= applied;
      if (target.balance <= 0) {
        rollingSnowball += target.amount;
        remainder += target.amount;
        const idx = state.indexOf(target);
        if (idx !== -1) state.splice(idx, 1);
        if (state.length === 0) return currentDate;
        targetId = [...state].sort((a, b) => a.balance - b.balance)[0]?.id ?? null;
      } else {
        break;
      }
    }

    currentDate = addMonths(currentDate, 1);
    months++;
  }

  return months >= maxMonths ? currentDate : null;
}

/**
 * Debts eligible to become the next snowball target, sorted lowest balance first.
 * Excludes the snowball row itself and (optionally) the debt just paid off.
 */
export function getRemainingDebtsForSnowball(payments: Payment[], excludeId?: string): Payment[] {
  return payments
    .filter((p) => p.type === "DEBT" && p.id !== SNOWBALL_PAYMENT_ID && p.id !== excludeId && p.total != null && p.total > 0)
    .sort((a, b) => (a.total ?? 0) - (b.total ?? 0));
}

/**
 * Picks the next snowball target when a debt is paid off: the remaining debt
 * with the lowest balance, excluding the snowball row itself and the debt just paid off.
 * Returns null when no debts remain.
 */
export function pickNextSnowballTarget(payments: Payment[], paidOffId: string): Payment | null {
  return getRemainingDebtsForSnowball(payments, paidOffId)[0] ?? null;
}

/**
 * Resolves which debt the snowball currently targets: the stored target if it's
 * still an active debt, otherwise falls back to the lowest-balance active debt.
 * Used consistently everywhere the snowball is displayed or applied so the UI and
 * mark-paid logic never disagree about the current target.
 */
export function resolveEffectiveSnowballTargetId(payments: Payment[], snowballTargetPaymentId: string | null): string | null {
  const target = payments.find((p) => p.id === snowballTargetPaymentId && p.type === "DEBT" && (p.total ?? 0) > 0);
  if (target) return target.id;
  return getRemainingDebtsForSnowball(payments)[0]?.id ?? null;
}

/**
 * True when the snowball should render/act as its own split-across-pay-periods row
 * instead of being folded into the target debt's payment. Automatically reverts to
 * combined (false) on monthly pay periods, a zero/negative amount, or when there's
 * no active debt to receive it - callers don't need to re-check those separately.
 */
export function isSnowballEffectivelySplit(
  snowball: SnowballConfig,
  payPeriodInterval: Interval,
  effectiveTargetId: string | null,
): boolean {
  return snowball.split && snowball.amount > 0 && payPeriodInterval !== MONTHLY && effectiveTargetId !== null;
}

/** Snowball $ to add onto one occurrence of `debt`'s payment in combined mode (0 if split, not the target, or no snowball). */
export function getSnowballExtraForDebtOccurrence(
  debt: Payment,
  snowball: SnowballConfig,
  payPeriodInterval: Interval,
  effectiveTargetId: string | null,
): number {
  if (snowball.amount <= 0 || debt.id !== effectiveTargetId) return 0;
  if (isSnowballEffectivelySplit(snowball, payPeriodInterval, effectiveTargetId)) return 0;
  return roundDollars(snowball.amount / periodsPerMonth(debt.interval));
}

/** Combined (min + snowball) amount for `debt`, capped at its remaining balance - never mutates the stored debt. */
export function getEffectiveDebtAmountWithSnowball(
  debt: Payment,
  snowball: SnowballConfig,
  payPeriodInterval: Interval,
  effectiveTargetId: string | null,
): number {
  const combined = debt.amount + getSnowballExtraForDebtOccurrence(debt, snowball, payPeriodInterval, effectiveTargetId);
  return debt.total != null ? Math.min(combined, debt.total) : combined;
}

/** In-memory Payment representing the snowball for split-mode occurrence generation; never persisted to payments[]. */
export function buildVirtualSnowballPayment(snowball: SnowballConfig, payDate: Timestamp): Payment {
  return {
    id: SNOWBALL_PAYMENT_ID,
    name: SNOWBALL_PAYMENT_NAME,
    amount: snowball.amount,
    dueDate: payDate,
    interval: SPLIT as Interval,
    recurring: true,
    paidDates: snowball.paidDates,
    paidAmounts: {},
    type: "DEBT",
  };
}

/** Adds/removes `date` (day-granularity) in a plain Timestamp[] list - used for the split snowball's own paidDates. */
export function toggleDateInList(dates: Timestamp[], date: Date): Timestamp[] {
  const target = startOfDay(date).getTime();
  const exists = dates.some((d) => startOfDay(d.toDate()).getTime() === target);
  if (exists) return dates.filter((d) => startOfDay(d.toDate()).getTime() !== target);
  return [...dates, Timestamp.fromDate(startOfDay(date))];
}

/** Whether a just-created/grown snowball should prompt the user to split it across pay periods. */
export function shouldPromptSnowballSplit(params: {
  payPeriodInterval: Interval;
  snowballSplit: boolean;
  previousAmount: number;
  nextAmount: number;
}): boolean {
  const { payPeriodInterval, snowballSplit, previousAmount, nextAmount } = params;
  return payPeriodInterval !== MONTHLY && !snowballSplit && nextAmount > 0 && nextAmount > previousAmount;
}

/** What to do with snowball surplus (payment amount exceeding the target's remaining balance). */
export type SurplusDisposition = "availableBudget" | "nextTarget" | "none";

export interface PayoffSurplusResult {
  payments: Payment[];
  /** Amount actually applied to the target's balance. */
  applied: number;
  /** Amount still unapplied, e.g. because the target itself got paid off. */
  leftover: number;
  /** The target payment, if applying the surplus paid it off (for cascading the payoff modal). */
  paidOff: Payment | null;
}

export function applyPayoffSurplusToTarget(payments: Payment[], targetId: string, remainder: number): PayoffSurplusResult {
  const target = payments.find((p) => p.id === targetId);
  if (!target || remainder <= 0) {
    return { payments, applied: 0, leftover: Math.max(0, remainder), paidOff: null };
  }
  const currentTotal = target.total ?? 0;
  const applied = roundDollars(Math.min(currentTotal, remainder));
  const newTotal = roundDollars(Math.max(0, currentTotal - applied));
  const updatedTarget = { ...target, total: newTotal };
  const updatedPayments = payments.map((p) => (p.id === targetId ? updatedTarget : p));
  return {
    payments: updatedPayments,
    applied,
    leftover: roundDollars(remainder - applied),
    paidOff: newTotal <= 0 ? updatedTarget : null,
  };
}

/**
 * Removes undefined values from an object.
 * Firebase doesn't accept undefined values, so this cleans objects before saving.
 */
export function removeUndefinedValues<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as Partial<T>;
}

/**
 * Cleans an array of payments by removing undefined values from each.
 * Used before sending to Firebase which doesn't accept undefined values.
 */
export function cleanPaymentsForFirebase(payments: Payment[]): Record<string, unknown>[] {
  return payments.map((payment) => removeUndefinedValues(payment as unknown as Record<string, unknown>));
}

export const generateFreshPayment = () => {
  return {
    id: randomUUID(),
    name: "",
    type: undefined,
    amount: 0,
    interval: undefined,
    dueDate: Timestamp.fromDate(new Date()),
  } as Payment;
};

/**
 * Adjusts a payment's dueDate to the current period, handling month cusp scenarios
 * Returns a new payment object without mutating the original
 */
export function adjustPaymentToCurrentPeriod(payment: Payment, payPeriodInterval: Interval, payDate: Timestamp): Payment {
  const today = startOfDay(new Date());
  const isOnCusp = isTodayCuspDate(payPeriodInterval, payDate);
  const { start: periodStart, end: periodEnd } = getCurrentIntervalDateRange(payPeriodInterval, payDate);
  const payPeriodCrossesMonths = periodStart.getMonth() !== periodEnd.getMonth();
  const paymentDayNumber = payment.dueDate.toDate().getDate();
  const periodEndDayNumber = periodEnd.getDate();
  const shouldMoveToNextMonth = payPeriodCrossesMonths && paymentDayNumber <= periodEndDayNumber && isOnCusp;
  // console.log("current payperiod dates: ", { periodStart, periodEnd, payment: { ...payment, dueDate: payment.dueDate.toDate() }, payPeriodCrossesMonths, paymentDayNumber, periodEndDayNumber, shouldMoveToNextMonth, isOnCusp })

  // YEARLY: only show in the payment's due month (e.g. Jan 16 → Jan 16 of period year, not every month)
  let targetMonth: number;
  let targetYear: number;
  if (payment.interval === YEARLY) {
    targetMonth = payment.dueDate.toDate().getMonth();
    targetYear = periodStart.getFullYear();
  } else {
    targetMonth = shouldMoveToNextMonth ? today.getMonth() + 1 : today.getMonth();
    targetYear = today.getFullYear();
  }
  const dayOfMonth = payment.dueDate.toDate().getDate();
  // Clamp to last day of month when day doesn't exist (e.g. 31st in February)
  const lastDay = lastDayOfMonth(new Date(targetYear, targetMonth, 1));
  const clampedDay = Math.min(dayOfMonth, lastDay.getDate());
  const adjustedDueDate = new Date(targetYear, targetMonth, clampedDay);

  return {
    ...payment,
    dueDate: Timestamp.fromDate(adjustedDueDate),
  };
}

/**
 * Checks if today is on a "cusp" where the current pay period extends into a different month.
 * Used to determine if monthly payments should be adjusted to show in the next month.
 * Returns true if the period end is in the future AND in a different month than today.
 */
export function isTodayCuspDate(payPeriod: Interval, payDate: Timestamp) {
  const today = startOfDay(new Date());
  const { end } = getCurrentIntervalDateRange(payPeriod, payDate);
  return isAfter(end, today) && end.getMonth() !== today.getMonth();
}

/** Paid state is per occurrence date in paidDates; pay-period changes do not reset it. */
export function deriveIsPaid(payment: Payment, occurrenceDate?: Date): boolean {
  return (
    payment.paidDates?.some(
      (pd) => startOfDay(pd.toDate()).getTime() === startOfDay(occurrenceDate ?? payment.dueDate.toDate()).getTime(),
    ) ?? false
  );
}

/**
 * Generates virtual payment instances for weekly/biweekly payments within a date range.
 * Returns an array of payment objects, one for each occurrence within rangeStart to rangeEnd.
 * For monthly/yearly payments, returns array with single adjusted payment.
 */
export function getPaymentOccurrencesInRange(
  payment: Payment,
  payPeriodInterval: Interval,
  payDate: Timestamp,
  rangeStart: Date,
  rangeEnd: Date,
): Payment[] {
  if (payment.interval === ONE_TIME || payment.type === "ONE_TIME") {
    const dueDate = startOfDay(payment.dueDate.toDate());
    if (isWithinInterval(dueDate, { start: rangeStart, end: rangeEnd })) {
      return [{ ...payment }];
    }
    return [];
  }

  // For monthly/yearly: only include if the (adjusted) due date falls within this pay period
  if (payment.interval === MONTHLY || payment.interval === YEARLY) {
    const adjusted = adjustPaymentToCurrentPeriod(payment, payPeriodInterval, payDate);
    const dueDate = startOfDay(adjusted.dueDate.toDate());
    if (isWithinInterval(dueDate, { start: rangeStart, end: rangeEnd })) {
      return [adjusted];
    }
    return [];
  }

  // For SPLIT payments: divide monthly amount across user's pay periods
  if (payment.interval === "SPLIT") {
    return getSplitPaymentOccurrencesInRange(payment, payPeriodInterval, payDate, rangeStart, rangeEnd);
  }

  // For weekly/biweekly, calculate all occurrences in the range
  const occurrences: Payment[] = [];

  // Find the first occurrence in or before the range
  let currentDate = calculateCurrentIntervalStart(payment.dueDate.toDate(), payment.interval);

  // Walk forward and collect all occurrences in the range
  while (!isAfter(currentDate, rangeEnd)) {
    if (isWithinInterval(currentDate, { start: rangeStart, end: rangeEnd })) {
      occurrences.push({
        ...payment,
        id: `${payment.id}-${payment.interval}-${currentDate.getTime()}`, // Unique ID for each occurrence
        dueDate: Timestamp.fromDate(currentDate),
      });
    }

    currentDate = payment.interval === WEEKLY ? addWeeks(currentDate, 1) : addWeeks(currentDate, 2);
  }

  return occurrences;
}

/**
 * Generate virtual payment occurrences for SPLIT payments within a date range.
 *
 * Two modes:
 * - BILL with SPLIT interval - Monthly recurring like rent, splits across current month's pay periods
 *
 * For example: $2000/month rent with weekly pay periods in a 4-week month = 4 payments of $500 each
 */
function getSplitPaymentOccurrencesInRange(
  payment: Payment,
  payPeriodInterval: Interval,
  payDate: Timestamp,
  displayRangeStart: Date,
  displayRangeEnd: Date,
): Payment[] {
  const occurrences: Payment[] = [];
  const today = startOfDay(new Date());

  // Split a recurring bill across the pay periods in the current month
  const periodCount = Math.max(getPayPeriodsInMonth(payDate, payPeriodInterval, today), 1);
  const splitAmount = roundDollars(payment.amount / periodCount);

  // payDate is the user's pay date (could be recent or in the past).
  // To find ALL pay dates in the display range:
  // 1. Walk BACKWARD from payDate to a pay date at or before the range start
  // 2. Walk FORWARD to the first pay date within the range
  let currentPayDate = startOfDay(payDate.toDate());

  if (payPeriodInterval === WEEKLY || payPeriodInterval === BIWEEKLY) {
    const step = payPeriodInterval === WEEKLY ? 1 : 2;

    while (currentPayDate > displayRangeStart) {
      currentPayDate = subWeeks(currentPayDate, step);
    }
    while (currentPayDate < displayRangeStart) {
      currentPayDate = addWeeks(currentPayDate, step);
    }
  } else {
    // Monthly pay period: just use the start of the range
    currentPayDate = displayRangeStart;
  }

  // Generate a virtual payment for each pay date in the display range
  while (currentPayDate <= displayRangeEnd) {
    occurrences.push({
      ...payment,
      id: `${payment.id}-SPLIT-${currentPayDate.getTime()}`,
      amount: splitAmount,
      dueDate: Timestamp.fromDate(currentPayDate),
    });

    if (payPeriodInterval === WEEKLY) {
      currentPayDate = addWeeks(currentPayDate, 1);
    } else if (payPeriodInterval === BIWEEKLY) {
      currentPayDate = addWeeks(currentPayDate, 2);
    } else {
      // Monthly pay period: only one occurrence
      break;
    }
  }

  // Edge case: ensure at least one occurrence (using splitAmount, not the full amount)
  if (occurrences.length === 0) {
    occurrences.push({
      ...payment,
      id: `${payment.id}-SPLIT-${displayRangeStart.getTime()}`,
      amount: splitAmount,
      dueDate: Timestamp.fromDate(displayRangeStart),
    });
  }

  return occurrences;
}

/**
 * Get all virtual payment occurrences for the current pay period only.
 * Used by MainView for display and paymentsTotal for calculations.
 * Aligns with getCurrentIntervalDateRange so we don't show dates outside the interval.
 * Automatically adds Snowball if > 0
 */
/** Drop paid one-time bills from a previous pay period (history lives in transactions). */
export function pruneCompletedOneTimePayments(
  payments: Payment[],
  payPeriodInterval: Interval,
  payDate: Timestamp,
): Payment[] {
  const { start: periodStart } = getCurrentIntervalDateRange(payPeriodInterval, payDate);
  const periodStartDay = startOfDay(periodStart);

  return payments.filter((p) => {
    if (p.interval !== ONE_TIME && p.type !== "ONE_TIME") return true;
    const due = startOfDay(p.dueDate.toDate());
    if (!isBefore(due, periodStartDay)) return true;
    return !deriveIsPaid(p);
  });
}

export function getVirtualPaymentsForCurrentPeriod(
  payments: Payment[],
  payPeriodInterval: Interval,
  payDate: Timestamp,
  snowball?: SnowballConfig,
): Payment[] {
  const virtualPayments: Payment[] = [];
  const { start: periodStart, end: periodEnd } = getCurrentIntervalDateRange(payPeriodInterval, payDate);
  const effectiveTargetId = snowball ? resolveEffectiveSnowballTargetId(payments, snowball.targetPaymentId) : null;
  const splitActive = snowball ? isSnowballEffectivelySplit(snowball, payPeriodInterval, effectiveTargetId) : false;

  for (const payment of payments) {
    const occurrences = getPaymentOccurrencesInRange(payment, payPeriodInterval, payDate, periodStart, periodEnd);
    const extra = snowball ? getSnowballExtraForDebtOccurrence(payment, snowball, payPeriodInterval, effectiveTargetId) : 0;
    const withSnowball = extra > 0 ? occurrences.map((o) => ({ ...o, amount: roundDollars(o.amount + extra) })) : occurrences;
    virtualPayments.push(...withSnowball);
  }

  // Split mode renders the snowball as its own virtual row(s), generated the same way
  // a real SPLIT-interval payment would be - never persisted in payments[].
  if (splitActive && snowball) {
    virtualPayments.push(
      ...getPaymentOccurrencesInRange(buildVirtualSnowballPayment(snowball, payDate), payPeriodInterval, payDate, periodStart, periodEnd),
    );
  }

  return virtualPayments.sort((a, b) => a.dueDate.toMillis() - b.dueDate.toMillis());
}

/*
 * Helper to remove the added -INTERVAL- from a virtual Payment
 */
export function removeVirtualIdPortion(p: Payment) {
  return p.id.split(`-${p.interval}`)[0];
}

/**
 * Calculate total number of pay periods in a given month.
 * Used for SPLIT payment calculations to divide monthly amounts across pay periods.
 *
 * @param payDate - User's pay date (used to align pay periods)
 * @param interval - User's pay period interval (WEEKLY, BIWEEKLY, MONTHLY)
 * @param targetMonth - Optional: the month to calculate for (defaults to current month)
 * @returns Number of pay periods in the month
 */
export function getPayPeriodsInMonth(payDate: Timestamp, interval: Interval, targetMonth: Date = new Date()): number {
  if (!interval || interval === "YEARLY" || interval === "SPLIT") {
    // YEARLY and SPLIT don't make sense here, MONTHLY is always 1
    return 1;
  }

  if (interval === "MONTHLY") {
    return 1;
  }

  const monthStart = startOfMonth(targetMonth);
  const monthEnd = endOfMonth(targetMonth);

  // payDate is the user's pay date (could be recent or in the past)
  // We need to find ALL pay dates in the month, so:
  // 1. Walk BACKWARD from payDate to find a pay date before the month start
  // 2. Then walk FORWARD to find the first pay date in the month
  let currentPayDate = startOfDay(payDate.toDate());

  // First, walk BACKWARD to find a pay date at or before monthStart
  while (currentPayDate > monthStart) {
    if (interval === "WEEKLY") {
      currentPayDate = subWeeks(currentPayDate, 1);
    } else if (interval === "BIWEEKLY") {
      currentPayDate = subWeeks(currentPayDate, 2);
    }
  }

  // Now walk FORWARD to find the first pay date that's within or after the month start
  while (currentPayDate < monthStart) {
    if (interval === "WEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 1);
    } else if (interval === "BIWEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 2);
    }
  }

  // Count all pay periods in the month
  let count = 0;
  while (currentPayDate <= monthEnd) {
    count++;
    if (interval === "WEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 1);
    } else if (interval === "BIWEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 2);
    }
  }

  // Ensure at least 1 period (edge case protection)
  return Math.max(count, 1);
}

/**
 * Calculate total number of pay periods from today until a target date.
 * Used for split payments 
 *
 * @param payDate - User's pay date (used to align pay periods)
 * @param payPeriodInterval - User's pay period interval (WEEKLY, BIWEEKLY, MONTHLY)
 * @param targetDate - The target date for the planned expense
 * @returns Number of pay periods from today until target date
 */
export function getPayPeriodsUntilDate(payDate: Timestamp, payPeriodInterval: Interval, targetDate: Date): number {
  if (!payPeriodInterval || payPeriodInterval === "YEARLY" || payPeriodInterval === "SPLIT") {
    return 1;
  }

  if (payPeriodInterval === "MONTHLY") {
    // Count months from now until target
    const today = startOfDay(new Date());
    const target = startOfDay(targetDate);
    let count = 0;
    let current = today;
    while (current <= target) {
      count++;
      current = addMonths(current, 1);
    }
    return Math.max(count, 1);
  }

  const today = startOfDay(new Date());
  const target = startOfDay(targetDate);

  // payDate is the user's original/first paycheck date (always in the past)
  // Step forward from that anchor to find the first pay date on or after today
  let currentPayDate = startOfDay(payDate.toDate());

  while (currentPayDate < today) {
    if (payPeriodInterval === "WEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 1);
    } else if (payPeriodInterval === "BIWEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 2);
    }
  }

  // Count all pay periods from today until target date
  let count = 0;
  while (currentPayDate <= target) {
    count++;
    if (payPeriodInterval === "WEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 1);
    } else if (payPeriodInterval === "BIWEEKLY") {
      currentPayDate = addWeeks(currentPayDate, 2);
    }
  }

  // Ensure at least 1 period
  return Math.max(count, 1);
}

export function createTransactionId(user: User) {
  return `${new Date().getTime()}-${user.uid.slice(0, 6)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Description without the note, so callers can show the note once instead of twice. */
export function getTransactionDescription(t: { description?: string; note?: string }): string {
  let desc = (t.description ?? "").trim();
  const note = t.note?.trim();
  if (note) {
    const escaped = note.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    desc = desc.replace(new RegExp(`\\s*(?:reason\\s*)?[:—-]\\s*${escaped}$`, "i"), "").trim();
  }
  return desc.replace(/^Spent Cash Reason:/i, "Spent cash:").replace(/^Added Cash:/i, "Added cash:");
}

/**
 * Display label for a transaction's author: their full "name shown on transactions" setting,
 * or the part of their email before @. Same resolution for every viewer (including
 * the author themselves) so budget history reads consistently for everyone sharing it.
 */
export function getTransactionActorLabel(t: { createdBy: string; createdByName?: string }): string {
  const name = t.createdByName?.trim();
  if (name && name !== t.createdBy) return name;
  const at = t.createdBy.indexOf("@");
  return at > 0 ? t.createdBy.slice(0, at) : t.createdBy;
}
