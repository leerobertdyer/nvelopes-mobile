/** Single doc id under budgets/{budgetId}/data (holds envelopes, payments, etc.) */
export const BUDGET_DATA_DOC_ID = "main";

export const WEEKLY = "WEEKLY";
export const BIWEEKLY = "BIWEEKLY";
export const MONTHLY = "MONTHLY";
export const YEARLY = "YEARLY";
export const SPLIT = "SPLIT"; // Monthly amount split across pay periods (e.g., rent/mortgage)
export const FIXED = "FIXED";
export const BILL = "BILL";
export const DEBT = "DEBT";
export const ONE_TIME = "ONE_TIME";

/** Pay period options for budget settings & first-time setup (not bill/debt frequency). */
export const PAY_PERIOD_INTERVALS = [WEEKLY, BIWEEKLY, MONTHLY] as const;
export type PayPeriodInterval = (typeof PAY_PERIOD_INTERVALS)[number];

/** id of the synthetic "payment" that tracks accumulated snowball funds. */
export const SNOWBALL_PAYMENT_ID = "SNOWBALL";
/** display name for the snowball row; kept for legacy rows that only have a name match. */
export const SNOWBALL_PAYMENT_NAME = "❄️Snowball❄️";