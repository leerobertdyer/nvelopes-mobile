import { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
type Timestamp = FirebaseFirestoreTypes.Timestamp;

export interface Nvelope {
  id: string;
  name: string;
  total: number;
  spent: number;
  order?: number;
  /** Tucked away out of the main grid/totals/pickers; still fundable and viewable via the Hidden & Vaulted section. */
  hidden?: boolean;
  /** A protected envelope (e.g. Emergency Fund) - outbound actions require an extra confirmation. */
  vaulted?: boolean;
}
export type ViewContent = "NVELOPES" | "BILLS" | "ACCOUNT" | "BUDGET" | "DEBT" | "SETTINGS" | "TRANSACTIONS";

export type NvelopesTransactionType =
  | "DELETE"
  | "EDIT"
  | "SPEND"
  | "CASH"
  | "NEW"
  | "TAKE"
  | "GIVE"
  | "RESET"
  | "FILL"
  | "EXTRA"
  | "SNOWBALL"
  | "PAID"
  | "PAID_OFF";

export interface NvelopesTransaction {
  id: string;
  type: NvelopesTransactionType;
  createdAt: Timestamp;
  createdBy: string;
  /** Actor snapshot at write time; legacy rows only have the email in createdBy. */
  createdByUid?: string;
  createdByName?: string;
  /** Optional free-text reason, e.g. what a spend was for or where cash came from. */
  note?: string;
  amount?: number;
  description?: string;
  modifiedAt?: Timestamp;
  nvelopeOrPaymentId?: string;
  /** Second envelope a move touches (moves log one entry, visible in both envelopes' histories). */
  secondaryNvelopeOrPaymentId?: string;
}

export type InviteStatus = "pending" | "consumed" | "expired" | "revoked";

export interface Invite {
  budgetId: string;
  budgetName: string;
  invitedByUid: string;
  invitedByName: string;
  invitedEmail: string;
  status: InviteStatus;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  consumedByUid: string | null;
  consumedAt: Timestamp | null;
}

export type PaymentTypeOption = "DEBT" | "BILL" | "ONE_TIME" | undefined;

export interface Payment {
  id: string;
  name: string;
  amount: number;
  dueDate: Timestamp;
  interval: Interval;
  /** Occurrence dates (start-of-day) marked paid. Not cleared on pay-period rollover — each new due date must be marked separately. */
  paidDates?: Timestamp[];
  paidAmounts?: Record<string, number>; // for DEBT: key = occurrence timestamp string, value = amount applied (so we can reverse on unmark)
  type: PaymentTypeOption;
  isInInterval?: boolean;
  total?: number; // Running Total Remaining
  originalTotal?: number; // Original Amount due when added to budget
  interestRate?: number;
  recurring?: boolean; // For SPLIT: true = monthly recurring (like rent)
  paymentsLeft?: number;
  payOffDate?: string;
}
export interface OneTimeAmount {
  id: string;
  name: string;
  amount: number;
  date: Timestamp;
}

// PreviousIntervalDetails removed - see FUTURE FEATURE comment in editData.ts

export type Interval = "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "YEARLY" | "SPLIT" | "ONE_TIME" | undefined;

export type IntervalDates = {
  start: Date;
  end: Date;
};

export type Backup = {
  backupTimeStamp: Timestamp;
  data: BackupData[];
};

export interface BudgetMeta {
  id: string;
  name: string;
  ownerId: string;
  memberIds: string[];
  memberEmails?: Record<string, string>;
  createdAt: string;
  envelopeCount?: number;
  billCount?: number;
  availableBudget?: number;
  payPeriodInterval: Interval;
  payDate: Timestamp;
}

// User's reference to a budget (users/{userId}/budgets/{budgetId})
export interface UserBudgetRef {
  name: string;
  budgetId: string;
}

export interface SnowballConfig {
  amount: number;
  targetPaymentId: string | null;
  /** True = shown as its own row(s) split across pay periods; false = folded into the target debt's payment. */
  split: boolean;
  /** Occurrence dates (start-of-day) marked paid for the split snowball row. Unused in combined mode. */
  paidDates: Timestamp[];
}

// Single doc under budgets/{budgetId}/data/main - same shape as old user doc
export type BudgetDataDoc = {
  nvelopes: Nvelope[];
  payments: Payment[];
  payDate: Timestamp | null;
  payPeriodInterval: Interval;
  totalSpendingBudget: number;
  snowball: number;
  snowballTargetPaymentId: string | null;
  snowballSplit: boolean;
  snowballPaidDates: Timestamp[];
  isNewUser: boolean;
  backups: Backup | null;
  transactions: NvelopesTransaction[];
};

export type BackupData = BudgetDataDoc & {
  backupTimeStamp: Timestamp;
};
