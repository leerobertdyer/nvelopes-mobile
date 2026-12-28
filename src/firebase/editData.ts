import type { Payment, Nvelope, Interval, NvelopesTransaction, SnowballConfig } from "../types";
import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import auth from "@react-native-firebase/auth";
import type { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { budgetDataRef } from "./budgets";
import { cleanPaymentsForFirebase, createTransactionId } from "../util/util";
import { extractLegacySnowballFromPayments } from "../util/paymentUtils";
import { roundDollars } from "../util/bankStyleMoney";
import { getCachedUsername } from "../context/AuthContext/usernameCache";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { reportError } from "../util/errorLogger";

type Timestamp = FirebaseFirestoreTypes.Timestamp;
type User = FirebaseAuthTypes.User;

export async function addTransaction(t: NvelopesTransaction, budgetId: string) {
  try {
    // Snapshot the actor here so every call site gets uid/name without repeating it.
    const currentUser = auth().currentUser;
    const enriched: NvelopesTransaction = currentUser
      ? {
          ...t,
          createdByUid: t.createdByUid ?? currentUser.uid,
          createdByName:
            t.createdByName ?? (getCachedUsername()?.trim() || currentUser.displayName?.trim() || t.createdBy),
        }
      : t;
    if (enriched.amount !== undefined) enriched.amount = roundDollars(enriched.amount);
    await firestore().collection(`budgets/${budgetId}/transactions`).doc(enriched.id).set(enriched);
  } catch (error) {
    reportError(error, { area: "transactions", action: "addTransaction" });
  }
}

/** Deletes a transaction record only; it does not undo the spend/payment it logged. */
export async function deleteTransaction(transactionId: string, budgetId: string): Promise<boolean> {
  try {
    await firestore().collection(`budgets/${budgetId}/transactions`).doc(transactionId).delete();
    return true;
  } catch (error) {
    reportError(error, { area: "transactions", action: "deleteTransaction" });
    return false;
  }
}

export async function editDatabaseWithTransaction<T>({
  t,
  budgetId,
  func,
}: {
  t: NvelopesTransaction;
  budgetId: string;
  func: () => Promise<T>;
}): Promise<T> {
  await addTransaction(t, budgetId);
  return await func();
}

export async function createUserProfile(user: { uid: string; email: string | null }) {
  try {
    const userRef = firestore().collection("users").doc(user.uid);

    // Use set with merge: true so it won't overwrite existing fields if they run this twice
    await userRef.set(
      {
        email: user.email?.toLowerCase() ?? "",
        updatedAt: firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  } catch (e) {
    reportError(e, { area: "auth", action: "createUserProfile" });
    return false;
  }
}

/** Sets the name shown on transactions: Auth profile (read by the transaction snapshot) + users doc. */
export async function updateUserDisplayName(user: User, displayName: string): Promise<boolean> {
  const trimmed = displayName.trim();
  if (!trimmed) return false;
  try {
    await user.updateProfile({ displayName: trimmed });
    await firestore()
      .collection("users")
      .doc(user.uid)
      .set({ displayName: trimmed, updatedAt: firestore.FieldValue.serverTimestamp() }, { merge: true });
    return true;
  } catch (e) {
    reportError(e, { area: "auth", action: "updateUserDisplayName" });
    return false;
  }
}

/**
 * Sets the single-word username shown on transactions, stored on the user's Firestore
 * profile. Kept separate from the Firebase Auth displayName so it can be short/casual
 * without touching the account's real name; addTransaction prefers it over displayName.
 */
export async function updateUsername(user: User, username: string): Promise<boolean> {
  const trimmed = username.trim();
  if (!trimmed) return false;
  try {
    await firestore()
      .collection("users")
      .doc(user.uid)
      .set({ username: trimmed, updatedAt: firestore.FieldValue.serverTimestamp() }, { merge: true });
    return true;
  } catch (e) {
    reportError(e, { area: "auth", action: "updateUsername" });
    return false;
  }
}

export async function updateBudgetStateAndDBB(
  amount: number,
  budgetId: string,
  totalSpendingBudget: number,
  setTotalSpendingBudget: (totalSpendingBudget: number) => void,
) {
  const newBudget = roundDollars(totalSpendingBudget + amount);
  await editTotalSpendingBudget(newBudget, budgetId);
  setTotalSpendingBudget(newBudget);
}

export async function editEnvelopes(envelopes: Nvelope[], budgetId: string) {
  const toFixedEnvelopes = envelopes.map((e: Nvelope) => ({
    ...e,
    total: roundDollars(e.total),
    spent: roundDollars(e.spent),
  }));
  try {
    await budgetDataRef(budgetId).update({ envelopes: toFixedEnvelopes });
  } catch (error) {
    reportError(error, { area: "firestore", action: "editEnvelopes" });
  }
}

export async function editPayments(p: Payment[], budgetId: string) {
  const sortedPayments = [...p].sort((a, b) => {
    const aSec = a.dueDate?.seconds ?? Number.MAX_SAFE_INTEGER;
    const bSec = b.dueDate?.seconds ?? Number.MAX_SAFE_INTEGER;
    return aSec - bSec;
  });
  const roundedPayments = sortedPayments.map((payment) => ({
    ...payment,
    amount: roundDollars(payment.amount),
    ...(payment.total != null ? { total: roundDollars(payment.total) } : {}),
    ...(payment.originalTotal != null ? { originalTotal: roundDollars(payment.originalTotal) } : {}),
    ...(payment.paidAmounts
      ? {
          paidAmounts: Object.fromEntries(
            Object.entries(payment.paidAmounts).map(([key, value]) => [key, roundDollars(value)]),
          ),
        }
      : {}),
  }));
  const cleanedPayments = cleanPaymentsForFirebase(roundedPayments);
  try {
    await budgetDataRef(budgetId).update({ payments: cleanedPayments });
  } catch (error) {
    reportError(error, { area: "firestore", action: "editPayments" });
  }
}

export async function editPayPeriodInterval(i: Interval, budgetId: string) {
  try {
    await budgetDataRef(budgetId).update({ payPeriodInterval: i });
  } catch (error) {
    reportError(error, { area: "firestore", action: "editPayPeriodInterval" });
  }
}

export async function editIsNewUser(isNewUser: boolean, budgetId: string) {
  try {
    await budgetDataRef(budgetId).update({ isNewUser });
  } catch (error) {
    reportError(error, { area: "firestore", action: "editIsNewUser" });
  }
}

export async function editPayDate(payDate: Date, budgetId: string) {
  const date = firestore.Timestamp.fromDate(payDate);
  try {
    await budgetDataRef(budgetId).update({ payDate: date });
  } catch (error) {
    reportError(error, { area: "firestore", action: "editPayDate" });
  }
}

export async function editTotalSpendingBudget(newTotal: number, budgetId: string) {
  try {
    // Defensive: always persist a clean cent-rounded value so float drift from any
    // caller never lands in the DB as e.g. -0.000000003 (see roundDollars).
    await budgetDataRef(budgetId).update({ totalSpendingBudget: roundDollars(newTotal) });
  } catch (error) {
    reportError(error, { area: "firestore", action: "editTotalSpendingBudget" });
  }
}

/**
 * FUTURE FEATURE: Analytics & Period Tracking
 *
 * TODO: Consider using the newly added transactions for this
 *
 * The previous snapshot-based approach (previousIntervalDetails, resetBudget,
 * isResetToday, storePreviousIntervalDetails) was removed as it had limited value.
 *
 * For meaningful analytics ("last month you spent X on groceries"), consider:
 *
 * 1. Event-based tracking: Log each spend/income event with timestamp,
 *    category, amount, envelope
 * 2. Aggregation queries: Sum events by time period and category
 * 3. Separate analytics collection: /userAnalytics/{userId}/events/{eventId}
 *
 * This would enable pie charts, spending trends, and period comparisons.
 */

/** Atomically updates any subset of the snowball's flat fields on the budget data doc. */
export async function editSnowballConfig(budgetId: string, patch: Partial<SnowballConfig>) {
  const update: Record<string, unknown> = {};
  if (patch.amount !== undefined) update.snowball = roundDollars(patch.amount);
  if (patch.targetPaymentId !== undefined) update.snowballTargetPaymentId = patch.targetPaymentId;
  if (patch.split !== undefined) update.snowballSplit = patch.split;
  if (patch.paidDates !== undefined) update.snowballPaidDates = patch.paidDates;
  try {
    await budgetDataRef(budgetId).update(update);
  } catch (error) {
    reportError(error, { area: "firestore", action: "editSnowballConfig" });
  }
}

const TEN_MINUTES_MS = 10 * 60 * 1000; // 10 minutes in milliseconds
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000; // 4 hours in milliseconds
const MAX_BACKUPS = 30;

/**
 * SAFE BACKUP SYSTEM - Stores backups in a SEPARATE collection from user data
 * This prevents backups from being lost if the user document gets corrupted/overwritten
 *
 * Structure: /userBackups/{userId}/backups/{backupId}
 *
 * Backup strategy:
 * - If < 30 backups exist: backup frequently (every 10 min) to quickly build up safety net
 * - If >= 30 backups exist: only backup if > 4 hours since last backup
 *   This ensures we maintain at least 5 days of backup history (30 × 4 hours = 120 hours)
 */
/** Backups for a budget: filter by budgetId or missing (migrated). */
function backupsForBudget(docs: { id: string; data: () => Record<string, unknown> }[], budgetId: string) {
  return docs.filter((d) => {
    const data = d.data();
    const bid = data.budgetId;
    return bid === budgetId || bid === undefined;
  });
}

export async function shouldBackupUserDataSafe(user: User, budgetId: string) {
  if (!user) return false;
  try {
    const now = firestore.Timestamp.fromDate(new Date());
    const backupsCollectionRef = firestore().collection(`userBackups/${user.uid}/backups`);
    const snapshot = await backupsCollectionRef.orderBy("backupTimeStamp", "desc").get();
    const forBudget = backupsForBudget(snapshot.docs, budgetId);
    const backupCount = forBudget.length;
    if (backupCount === 0) return true;
    const mostRecent = forBudget[0].data();
    const backupTimeStamp = mostRecent.backupTimeStamp as Timestamp;
    const timeSinceLastBackup = now.toMillis() - backupTimeStamp.toMillis();
    if (backupCount < MAX_BACKUPS) return timeSinceLastBackup > TEN_MINUTES_MS;
    return timeSinceLastBackup > FOUR_HOURS_MS;
  } catch (error) {
    // Permission-denied here usually just means the user logged out while this
    // check was in flight - reportError already skips that case.
    reportError(error, { area: "backup", action: "shouldBackupUserDataSafe" });
    return false;
  }
}

/**
 * Creates a backup in userBackups/{userId}/backups with budgetId. Reads from budget data doc.
 */
export async function backupUserDataSafe(user: User, budgetId: string) {
  if (!user) return;
  try {
    const dataRef = budgetDataRef(budgetId);
    const docSnap = await dataRef.get();
    if (!docSnap.exists) return;
    const data = docSnap.data();
    if (!data) return;
    const hasEnvelopes = Array.isArray(data.envelopes) && data.envelopes.length > 0;
    const hasPayments = Array.isArray(data.payments) && data.payments.length > 0;
    if (!hasEnvelopes && !hasPayments) return;
    const newTime = firestore.Timestamp.fromDate(new Date());
    const backupData = {
      backupTimeStamp: newTime,
      budgetId,
      nvelopes: data.envelopes ?? [],
      payments: data.payments ?? [],
      cash: data.oneTimeCash ?? [],
      payDate: data.payDate ?? null,
      payPeriodInterval: data.payPeriodInterval ?? "MONTHLY",
      shouldReset: data.shouldReset ?? false,
      snowball: data.snowball ?? 0,
      snowballTargetPaymentId: data.snowballTargetPaymentId ?? null,
      snowballSplit: data.snowballSplit ?? false,
      snowballPaidDates: data.snowballPaidDates ?? [],
      totalSpendingBudget: data.totalSpendingBudget ?? 0,
    };
    const backupsCollectionRef = firestore().collection(`userBackups/${user.uid}/backups`);
    await backupsCollectionRef.add(backupData);
    await pruneOldBackups(user.uid, 30);
  } catch (error) {
    // Permission-denied here usually just means the user logged out while this
    // backup was in flight - reportError already skips that case.
    reportError(error, { area: "backup", action: "backupUserDataSafe" });
  }
}

/** Get safe backups for the given budget (includes migrated backups with no budgetId). */
export async function getSafeBackups(user: User, budgetId: string) {
  if (!user) return [];
  try {
    const backupsCollectionRef = firestore().collection(`userBackups/${user.uid}/backups`);
    const snapshot = await backupsCollectionRef.orderBy("backupTimeStamp", "desc").get();
    const forBudget = backupsForBudget(snapshot.docs, budgetId);
    return forBudget.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    reportError(error, { area: "backup", action: "getSafeBackups" });
    return [];
  }
}

export async function restoreFromSafeBackup(backupId: string, user: User, budgetId: string) {
  if (!user || !backupId) return null;
  try {
    const dataRef = budgetDataRef(budgetId);
    const currentDataSnap = await dataRef.get();
    const currentData = currentDataSnap.data();
    if (!currentData) return;
    saveToAsyncStorageBackup({
      envelopes: currentData.envelopes ?? [],
      payments: currentData.payments ?? [],
      totalSpendingBudget: currentData.totalSpendingBudget ?? 0,
      payDate: currentData.payDate ?? null,
      payPeriodInterval: currentData.payPeriodInterval ?? "MONTHLY",
      snowball: currentData.snowball ?? 0,
      snowballTargetPaymentId: currentData.snowballTargetPaymentId ?? null,
      snowballSplit: currentData.snowballSplit ?? false,
      snowballPaidDates: currentData.snowballPaidDates ?? [],
    });
    const backupDocRef = firestore().doc(`userBackups/${user.uid}/backups/${backupId}`);
    const backupSnap = await backupDocRef.get();
    if (!backupSnap.exists) return null;
    const b = backupSnap.data();
    if (!b) return;

    // Older backups may still carry the snowball as a synthetic payments[] row.
    const legacy = extractLegacySnowballFromPayments((b.payments ?? []) as Payment[]);
    const restoredPayments = legacy?.payments ?? ((b.payments ?? []) as Payment[]);
    const restoredSnowball = legacy?.snowball ?? (b.snowball ?? 0);
    const restoredSnowballSplit = legacy?.snowballSplit ?? (b.snowballSplit ?? false);
    const restoredSnowballPaidDates = legacy?.snowballPaidDates ?? (b.snowballPaidDates ?? []);
    const restoredSnowballTargetPaymentId = b.snowballTargetPaymentId ?? null;

    await editTotalSpendingBudget(Number(b.totalSpendingBudget), budgetId);
    await editEnvelopes(b.nvelopes ?? [], budgetId);
    await editPayments(restoredPayments, budgetId);
    await editSnowballConfig(budgetId, {
      amount: restoredSnowball,
      targetPaymentId: restoredSnowballTargetPaymentId,
      split: restoredSnowballSplit,
      paidDates: restoredSnowballPaidDates,
    });
    await addTransaction(
      {
        id: createTransactionId(user),
        type: "RESET",
        createdAt: firestore.Timestamp.now(),
        description: "Restored budget from a backup",
        createdBy: user.email ?? user.uid,
      },
      budgetId,
    );
    return {
      ...b,
      payments: restoredPayments,
      snowball: restoredSnowball,
      snowballTargetPaymentId: restoredSnowballTargetPaymentId,
      snowballSplit: restoredSnowballSplit,
      snowballPaidDates: restoredSnowballPaidDates,
    };
  } catch (error) {
    reportError(error, { area: "backup", action: "restoreFromSafeBackup" });
    return null;
  }
}

/**
 * Prune old backups, keeping only the most recent N
 */
async function pruneOldBackups(userId: string, keepCount: number) {
  try {
    const backupsCollectionRef = firestore().collection(`userBackups/${userId}/backups`);

    const snapshot = await backupsCollectionRef.orderBy("backupTimeStamp", "desc").get();

    if (snapshot.size <= keepCount) return;

    // Delete backups beyond keepCount
    const docsToDelete = snapshot.docs.slice(keepCount);
    for (const docToDelete of docsToDelete) {
      await firestore().doc(`userBackups/${userId}/backups/${docToDelete.id}`).delete();
    }
  } catch (error) {
    reportError(error, { area: "backup", action: "pruneOldBackups" });
  }
}

/**
 * Async STORAGE BACKUP SYSTEM
 *
 * Saves the current user data to localStorage before a restore operation.
 * This provides an "undo last restore" feature without consuming Firestore backups.
 * Only the most recent pre-restore state is kept (auto-overwrites).
 */
const ASYNCSTORAGE_BACKUP_KEY = "nvelope_pre_restore_backup";

export interface AsyncStorageBackup {
  data: {
    envelopes: Nvelope[];
    payments: Payment[];
    totalSpendingBudget: number;
    payDate: unknown;
    payPeriodInterval: string;
    snowball: number;
    snowballTargetPaymentId: string | null;
    snowballSplit: boolean;
    snowballPaidDates: unknown[];
  };
  timestamp: string;
  reason: string;
}

/**
 * Save current user data to localStorage before restore
 */
export async function saveToAsyncStorageBackup(userData: {
  envelopes: Nvelope[];
  payments: Payment[];
  totalSpendingBudget: number;
  payDate: unknown;
  payPeriodInterval: string;
  snowball: number;
  snowballTargetPaymentId: string | null;
  snowballSplit: boolean;
  snowballPaidDates: unknown[];
}): Promise<void> {
  try {
    const backup: AsyncStorageBackup = {
      data: userData,
      timestamp: new Date().toISOString(),
      reason: "pre-restore-backup",
    };
    // Overwrite any existing backup (only keep most recent)
    await AsyncStorage.setItem(ASYNCSTORAGE_BACKUP_KEY, JSON.stringify(backup));
  } catch (error) {
    reportError(error, { area: "backup", action: "saveToAsyncStorageBackup" });
  }
}

/**
 * Get the async storage backup if it exists
 */
export async function getAsyncStorageBackup(): Promise<AsyncStorageBackup | null> {
  try {
    const stored = await AsyncStorage.getItem(ASYNCSTORAGE_BACKUP_KEY);
    if (!stored) return null;
    return JSON.parse(stored) as AsyncStorageBackup;
  } catch (error) {
    reportError(error, { area: "backup", action: "getAsyncStorageBackup" });
    return null;
  }
}

/**
 * Clear the localStorage backup after successful undo
 */
export async function clearAsyncStorageBackup(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ASYNCSTORAGE_BACKUP_KEY);
  } catch (error) {
    reportError(error, { area: "backup", action: "clearAsyncStorageBackup" });
  }
}

/**
 * Convert a plain object with seconds/nanoseconds to a Firestore Timestamp.
 * This is needed because JSON serialization loses the Timestamp class.
 */
function toTimestamp(obj: unknown): Timestamp | null {
  if (!obj) return null;
  if (obj instanceof firestore.Timestamp) return obj;
  if (typeof obj === "object" && obj !== null && "seconds" in obj) {
    const tsObj = obj as { seconds: number; nanoseconds?: number };
    return new firestore.Timestamp(tsObj.seconds, tsObj.nanoseconds ?? 0);
  }
  return null;
}

/**
 * Restore from backup (undo last restore) into the given budget.
 */
export async function restoreFromAsyncStorageBackup(
  user: User,
  budgetId: string,
): Promise<{
  payments: Payment[];
  envelopes: Nvelope[];
  totalSpendingBudget: number;
  snowball: number;
  snowballTargetPaymentId: string | null;
  snowballSplit: boolean;
  snowballPaidDates: Timestamp[];
} | null> {
  if (!user) return null;
  const backup = await getAsyncStorageBackup();
  if (!backup) return null;
  try {
    const { data } = backup;
    const payments = (data.payments ?? []).flatMap((p: Payment & { dueDate?: unknown; paidDates?: unknown[] }) => {
      const dueDate = toTimestamp(p.dueDate);
      if (!dueDate) {
        console.warn("Skipping payment with unreadable dueDate", p.id);
        return [];
      }
      const paidDates = (p.paidDates ?? []).map(toTimestamp).filter((t): t is Timestamp => t !== null);
      return [{ ...p, dueDate, paidDates }];
    });
    const envelopes = data.envelopes ?? [];
    const totalSpendingBudget = Number(data.totalSpendingBudget);
    const snowball = Number(data.snowball ?? 0);
    const snowballTargetPaymentId = data.snowballTargetPaymentId ?? null;
    const snowballSplit = Boolean(data.snowballSplit ?? false);
    const snowballPaidDates = (data.snowballPaidDates ?? []).map(toTimestamp).filter((t): t is Timestamp => t !== null);

    await editTotalSpendingBudget(totalSpendingBudget, budgetId);
    await editEnvelopes(envelopes, budgetId);
    await editPayments(payments, budgetId);
    await editSnowballConfig(budgetId, {
      amount: snowball,
      targetPaymentId: snowballTargetPaymentId,
      split: snowballSplit,
      paidDates: snowballPaidDates,
    });
    await addTransaction(
      {
        id: createTransactionId(user),
        type: "RESET",
        createdAt: firestore.Timestamp.now(),
        description: "Restored budget from the local pre-restore backup",
        createdBy: user.email ?? user.uid,
      },
      budgetId,
    );
    await clearAsyncStorageBackup();
    return { payments, envelopes, totalSpendingBudget, snowball, snowballTargetPaymentId, snowballSplit, snowballPaidDates };
  } catch (error) {
    reportError(error, { area: "backup", action: "restoreFromAsyncStorageBackup" });
    return null;
  }
}
