import { format } from "date-fns";
import type { PayPeriodInterval } from "../../constants";
import { BIWEEKLY, MONTHLY, WEEKLY } from "../../constants";
import { inferDayOfMonthFromAnchor } from "../../util/payDateAnchor";

const INTERVAL_LABELS: Record<PayPeriodInterval, string> = {
  WEEKLY: "Weekly",
  BIWEEKLY: "Bi-weekly",
  MONTHLY: "Monthly",
};

export function payPeriodLabel(interval: PayPeriodInterval | null): string {
  if (!interval) return "Not set";
  return INTERVAL_LABELS[interval];
}

export function payScheduleSummaryLine(interval: PayPeriodInterval | null, payDate: Date | null): string {
  if (!interval || !payDate) return "—";
  if (interval === MONTHLY) {
    const dom = inferDayOfMonthFromAnchor(payDate);
    return `Budget month starts on the ${format(new Date(2000, 0, dom), "do")}`;
  }
  return `Last payday: ${format(payDate, "EEE, MMM d, yyyy")}`;
}