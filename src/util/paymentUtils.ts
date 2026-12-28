import {
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  isAfter,
  isBefore,
  lastDayOfMonth,
  startOfDay,
  startOfMonth,
} from "date-fns";
import type { Interval } from "../types";
import { Payment } from "../types";
import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { BIWEEKLY, MONTHLY, ONE_TIME, SPLIT, WEEKLY, YEARLY, SNOWBALL_PAYMENT_ID, SNOWBALL_PAYMENT_NAME } from "../constants";

type Timestamp = FirebaseFirestoreTypes.Timestamp;
import {
  deriveIsPaid,
  getPaymentCurrentDueDate,
  getPaymentOccurrencesInRange,
  removeVirtualIdPortion,
} from "./util";
import { roundDollars } from "./bankStyleMoney";

/** Adds or removes one occurrence in paidDates; does not clear on new pay periods. */
export function togglePaidDates(payment: Payment, occurrenceDate: Date): Payment {
  const paidDates = payment.paidDates || [];
  const occurrenceTime = startOfDay(occurrenceDate).getTime();
  const alreadyPaid = paidDates.some((pd) => startOfDay(pd.toDate()).getTime() === occurrenceTime);
  if (alreadyPaid) {
    return {
      ...payment,
      paidDates: paidDates.filter((pd) => startOfDay(pd.toDate()).getTime() !== occurrenceTime),
    };
  }
  return {
    ...payment,
    paidDates: [...paidDates, firestore.Timestamp.fromDate(startOfDay(occurrenceDate))],
  };
}

export function applyAmountToTotal(payment: Payment, amount: number, occurrenceKey: string): Payment {
  const paidAmounts = { ...(payment.paidAmounts || {}) };
  const alreadyPaid = occurrenceKey in paidAmounts;
  if (alreadyPaid) {
    const amountToAddBack = paidAmounts[occurrenceKey] ?? 0;
    delete paidAmounts[occurrenceKey];
    return {
      ...payment,
      total: roundDollars(Math.max(0, (payment.total ?? 0) + amountToAddBack)),
      paidAmounts,
    };
  }
  const amountToApply = roundDollars(Math.min(amount, payment.total ?? 0));
  paidAmounts[occurrenceKey] = amountToApply;
  return {
    ...payment,
    total: roundDollars(Math.max(0, (payment.total ?? 0) - amountToApply)),
    paidAmounts,
  };
}

export function isSnowballPayment(p: Payment): boolean {
  return p.id === SNOWBALL_PAYMENT_ID || p.name.toUpperCase() === SNOWBALL_PAYMENT_NAME.toUpperCase();
}

export interface ExtractedLegacySnowball {
  payments: Payment[];
  snowball: number;
  snowballSplit: boolean;
  snowballPaidDates: Timestamp[];
}

/**
 * Pulls a legacy synthetic SNOWBALL row out of a payments[] array (older budgets/backups
 * stored the snowball this way instead of as flat fields on the budget data doc).
 * Returns null if no legacy row is present.
 */
export function extractLegacySnowballFromPayments(payments: Payment[]): ExtractedLegacySnowball | null {
  const idx = payments.findIndex(isSnowballPayment);
  if (idx === -1) return null;
  const legacy = payments[idx];
  return {
    payments: payments.filter((_, i) => i !== idx),
    snowball: roundDollars(legacy.amount ?? 0),
    snowballSplit: legacy.interval === SPLIT,
    snowballPaidDates: legacy.paidDates ?? [],
  };
}

export function getSnowballName(payments: Payment[], snowballTargetPaymentId: string): string {
  return payments.find((p) => p.id === snowballTargetPaymentId)?.name ?? "Set Snowball";
}

export function getSnowballPayment(payments: Payment[], snowballTargetPaymentId: string): Payment | undefined {
  return payments.find((p) => p.id === snowballTargetPaymentId);
}

export function computeUpdatedPayment(original: Payment, virtual: Payment): Payment {
  const occurrenceDate =
    original.interval === "YEARLY"
      ? new Date(
          virtual.dueDate.toDate().getFullYear(),
          original.dueDate.toDate().getMonth(),
          original.dueDate.toDate().getDate(),
        )
      : virtual.dueDate.toDate();
  const occurrenceKey = startOfDay(occurrenceDate).getTime().toString();

  if (original.type === "DEBT") {
    const withTotal = applyAmountToTotal(original, virtual.amount, occurrenceKey);
    return togglePaidDates(withTotal, occurrenceDate);
  }

  return togglePaidDates(original, occurrenceDate);
}

export type PaidToggleContext = {
  payPeriodInterval: Interval;
  payDate: Timestamp;
  today?: Date;
};

export function supportsPayAhead(payment: Payment): boolean {
  if (isSnowballPayment(payment)) return false;
  if (payment.type === "ONE_TIME" || payment.interval === ONE_TIME) return false;
  const interval = payment.interval;
  return (
    interval === WEEKLY ||
    interval === BIWEEKLY ||
    interval === MONTHLY ||
    interval === SPLIT ||
    interval === YEARLY ||
    payment.type === "DEBT"
  );
}

export function getPayAheadHorizonEnd(payment: Payment, today: Date = startOfDay(new Date())): Date {
  const t = startOfDay(today);
  switch (payment.interval) {
    case WEEKLY:
    case BIWEEKLY:
      return startOfDay(addWeeks(t, 8));
    case YEARLY:
      return startOfDay(addYears(t, 2));
    case MONTHLY:
    case SPLIT:
    default:
      return endOfMonth(addMonths(t, 2));
  }
}

function buildVirtualOccurrence(payment: Payment, occurrenceDate: Date): Payment {
  const due = startOfDay(occurrenceDate);
  const interval = payment.interval ?? MONTHLY;
  return {
    ...payment,
    id: `${payment.id}-${interval}-${due.getTime()}`,
    dueDate: firestore.Timestamp.fromDate(due),
  };
}

function getMonthlyStyleOccurrencesInRange(payment: Payment, rangeStart: Date, rangeEnd: Date): Payment[] {
  const anchor = payment.dueDate.toDate();
  const dayOfMonth = anchor.getDate();
  // Include the whole current month, not just from today onward, so a monthly bill whose due day
  // already passed this month (but is still unpaid) still shows up instead of silently disappearing.
  const start = startOfMonth(startOfDay(rangeStart));
  const end = startOfDay(rangeEnd);
  const occurrences: Payment[] = [];
  let cursor = startOfMonth(start);

  while (!isAfter(cursor, end)) {
    const lastDay = lastDayOfMonth(cursor);
    const clampedDay = Math.min(dayOfMonth, lastDay.getDate());
    const due = startOfDay(new Date(cursor.getFullYear(), cursor.getMonth(), clampedDay));
    if (!isBefore(due, start) && !isAfter(due, end)) {
      occurrences.push(buildVirtualOccurrence(payment, due));
    }
    cursor = addMonths(cursor, 1);
  }
  return occurrences;
}

function getYearlyOccurrencesFromToday(payment: Payment, today: Date, maxCount: number): Payment[] {
  const anchor = payment.dueDate.toDate();
  const t = startOfDay(today);
  const occurrences: Payment[] = [];
  let year = t.getFullYear();

  for (let added = 0; added < maxCount && year <= t.getFullYear() + 10; year++) {
    const due = startOfDay(new Date(year, anchor.getMonth(), anchor.getDate()));
    if (isBefore(due, t)) continue;
    occurrences.push(buildVirtualOccurrence(payment, due));
    added++;
  }
  return occurrences;
}

/**
 * Upcoming occurrence rows from today through the pay-ahead window for this bill/debt.
 * `extraPerOccurrence` (e.g. a combined-mode snowball extra) is added onto each occurrence's
 * amount - callers resolve that amount themselves via getSnowballExtraForDebtOccurrence.
 */
export function getUpcomingOccurrencesForPayment(
  payment: Payment,
  payPeriodInterval: Interval,
  payDate: Timestamp,
  today: Date = startOfDay(new Date()),
  extraPerOccurrence: number = 0,
): Payment[] {
  const rangeStart = startOfDay(today);
  const rangeEnd = getPayAheadHorizonEnd(payment, rangeStart);

  let occurrences: Payment[];
  if (payment.interval === WEEKLY || payment.interval === BIWEEKLY || payment.interval === SPLIT) {
    occurrences = getPaymentOccurrencesInRange(payment, payPeriodInterval, payDate, rangeStart, rangeEnd);
  } else if (payment.interval === YEARLY) {
    occurrences = getYearlyOccurrencesFromToday(payment, rangeStart, 2);
  } else if (payment.interval === MONTHLY || payment.type === "DEBT" || payment.interval === undefined) {
    occurrences = getMonthlyStyleOccurrencesInRange(payment, rangeStart, rangeEnd);
  } else {
    occurrences = getPaymentOccurrencesInRange(payment, payPeriodInterval, payDate, rangeStart, rangeEnd);
  }

  return extraPerOccurrence > 0
    ? occurrences.map((o) => ({ ...o, amount: roundDollars(o.amount + extraPerOccurrence) }))
    : occurrences;
}

export type NextOccurrenceForPaidUI = {
  occurrence: Payment;
  /** Every occurrence from today through the pay-ahead horizon is marked paid. */
  caughtUpInHorizon: boolean;
};

/** Next unpaid occurrence on or after today (All Bills badge + default pay toggle). */
export function getNextOccurrenceForPaidUI(
  payment: Payment,
  payPeriodInterval: Interval,
  payDate: Timestamp,
  options?: { today?: Date },
): NextOccurrenceForPaidUI {
  const today = startOfDay(options?.today ?? new Date());
  if (payment.type === "ONE_TIME" || payment.interval === ONE_TIME) {
    const occurrence = buildVirtualOccurrence(payment, payment.dueDate.toDate());
    return { occurrence, caughtUpInHorizon: deriveIsPaid(payment) };
  }

  const occurrences = getUpcomingOccurrencesForPayment(payment, payPeriodInterval, payDate, today);
  const nextUnpaid = occurrences.find((o) => !deriveIsPaid(payment, o.dueDate.toDate()));
  if (nextUnpaid) {
    return { occurrence: nextUnpaid, caughtUpInHorizon: false };
  }
  if (occurrences.length > 0) {
    return { occurrence: occurrences[occurrences.length - 1], caughtUpInHorizon: true };
  }

  const fallbackDate = startOfDay(getPaymentCurrentDueDate(payment));
  return {
    occurrence: buildVirtualOccurrence(payment, fallbackDate),
    caughtUpInHorizon: deriveIsPaid(payment, fallbackDate),
  };
}

/** Map a stored payment to the occurrence used for paid/unpaid toggling (current period when possible). */
export function resolvePaymentForPaidToggle(
  payment: Payment,
  paymentsThisPeriod: Payment[],
  context?: PaidToggleContext,
): Payment {
  const originalId = removeVirtualIdPortion(payment);
  const virtual = paymentsThisPeriod.find((vp) => removeVirtualIdPortion(vp) === originalId);
  if (virtual) return virtual;

  if (context?.payDate && context.payPeriodInterval) {
    return getNextOccurrenceForPaidUI(payment, context.payPeriodInterval, context.payDate, {
      today: context.today,
    }).occurrence;
  }

  const occurrenceDate = startOfDay(getPaymentCurrentDueDate(payment));
  return buildVirtualOccurrence(payment, occurrenceDate);
}

