import firestore from "@react-native-firebase/firestore";
import type { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { MONTHLY, BUDGET_DATA_DOC_ID } from "../constants";
import { buildDemoSeedPayload } from "./demoSeedData";
import type { BudgetMeta, Interval, NvelopesTransaction } from "../types";
import { reportError } from "../util/errorLogger";

type User = FirebaseAuthTypes.User;

function budgetRef(budgetId: string) {
  return firestore().doc(`budgets/${budgetId}`);
}

export function budgetDataRef(budgetId: string) {
  return firestore().doc(`budgets/${budgetId}/data/${BUDGET_DATA_DOC_ID}`);
}

const BUDGET_INVITES_COLLECTION = "budgetInvites";

const defaultBudgetName = (user: User) => (user?.email ? `${user.email}'s Budget` : "My Budget");

/**
 * Creates the first budget for a user (first-time setup). Writes budget meta, data doc, and users/{uid}/budgets/{budgetId}.
 * Returns the new budgetId or null on failure.
 */
export async function createFirstBudget(user: User, name?: string): Promise<string | null> {
  if (!user) {
    reportError(new Error("createFirstBudget: No user provided"), { area: "budgets", action: "createFirstBudget" });
    return null;
  }
  const budgetName = name ?? defaultBudgetName(user);
  try {
    const newBudgetRef = firestore().collection("budgets").doc();
    const budgetId = newBudgetRef.id;
    const dataRef = budgetDataRef(budgetId);
    const userBudgetRef = firestore().doc(`users/${user.uid}/budgets/${budgetId}`);

    const budgetMeta = {
      name: budgetName,
      ownerId: user.uid,
      memberIds: [user.uid],
      memberEmails: { [user.uid]: (user.email ?? "").trim().toLowerCase() },
      createdAt: firestore.Timestamp.now(),
    };
    const initialData = {
      envelopes: [],
      payDate: null,
      payPeriodInterval: "MONTHLY",
      payments: [],
      totalSpendingBudget: 0,
      oneTimeCash: null,
      snowball: 0,
      snowballTargetPaymentId: null,
      snowballSplit: false,
      snowballPaidDates: [],
      isNewUser: true,
      backups: null,
    };
    const userBudgetDoc = { name: budgetName, budgetId };

    await newBudgetRef.set(budgetMeta);
    await dataRef.set(initialData);
    await userBudgetRef.set(userBudgetDoc);
    return budgetId;
  } catch (error) {
    reportError(error, { area: "budgets", action: "createFirstBudget" });
    return null;
  }
}

/**
 * Create a new budget (from Settings). Requires payDate and payPeriodInterval so the budget is ready to use.
 * Same as createFirstBudget but isNewUser: false and accepts initial pay date/interval.
 */
export async function createBudget(
  user: User,
  name: string | undefined,
  payDate: Date,
  payPeriodInterval: Interval,
): Promise<string | null> {
  if (!user) return null;
  const budgetName = name?.trim() || defaultBudgetName(user);
  try {
    const newBudgetRef = firestore().collection("budgets").doc();
    const budgetId = newBudgetRef.id;
    const dataRef = budgetDataRef(budgetId);
    const userBudgetRef = firestore().doc(`users/${user.uid}/budgets/${budgetId}`);
    const budgetMeta = {
      name: budgetName,
      ownerId: user.uid,
      memberIds: [user.uid],
      memberEmails: { [user.uid]: (user.email ?? "").trim().toLowerCase() },
      createdAt: firestore.Timestamp.now(),
    };
    const initialData = {
      envelopes: [],
      payDate: firestore.Timestamp.fromDate(payDate),
      payPeriodInterval: payPeriodInterval ?? MONTHLY,
      payments: [],
      totalSpendingBudget: 0,
      oneTimeCash: null,
      snowball: 0,
      snowballTargetPaymentId: null,
      snowballSplit: false,
      snowballPaidDates: [],
      isNewUser: false,
      backups: null,
    };
    const userBudgetDoc = { name: budgetName, budgetId };
    await newBudgetRef.set(budgetMeta);
    await dataRef.set(initialData);
    await userBudgetRef.set(userBudgetDoc);
    return budgetId;
  } catch (error) {
    reportError(error, { area: "budgets", action: "createBudget" });
    return null;
  }
}

/** Get budget metadata (ownerId, memberIds, name, memberEmails). */
export async function getBudgetMeta(budgetId: string) {
  const snap = await budgetRef(budgetId).get();
  if (!snap.exists()) return null;
  const d = snap.data();
  if (!d) return;
  return {
    id: budgetId,
    name: d.name ?? "Budget",
    ownerId: d.ownerId as string,
    memberIds: (d.memberIds as string[]) ?? [],
    memberEmails: (d.memberEmails as Record<string, string>) ?? undefined,
    createdAt: d.createdAt,
    payPeriodInterval: d.payPeriodInterval,
    payDate: d.payDate,
  };
}

// Gets budget metadata INCLUDING envelope/bill count and available budget
export async function getAllBudgetData(budgetId: string): Promise<BudgetMeta> {
  const meta = await getBudgetMeta(budgetId);
  const snapshot = firestore().doc(`budgets/${budgetId}/data/${BUDGET_DATA_DOC_ID}`).get();
  const data = (await snapshot).data();
  return {
    id: budgetId,
    name: meta?.name,
    ownerId: meta?.ownerId ?? "",
    memberIds: meta?.memberIds ?? [],
    memberEmails: meta?.memberEmails ?? {},
    createdAt: meta?.createdAt,
    envelopeCount: data?.envelopes.length,
    billCount: data?.payments.length,
    availableBudget: data?.totalSpendingBudget,
    payPeriodInterval: data?.payPeriodInterval,
    payDate: data?.payDate,
  };
}

/** Owner: delete budget, its data doc, and all users' budget refs. Member: leave (remove self from memberIds, delete own ref). */
export async function deleteBudgetAsOwner(ownerId: string, budgetId: string): Promise<boolean> {
  try {
    const meta = await getBudgetMeta(budgetId);
    if (!meta || meta.ownerId !== ownerId) return false;
    const dataRef = budgetDataRef(budgetId);
    for (const uid of meta.memberIds) {
      const userBudgetRef = firestore().doc(`users/${uid}/budgets/${budgetId}`);
      await userBudgetRef.delete();
    }
    await dataRef.delete();
    await budgetRef(budgetId).delete();
    return true;
  } catch (error) {
    reportError(error, { area: "budgets", action: "deleteBudgetAsOwner" });
    return false;
  }
}

/** Member leaves budget: remove self from memberIds, delete own users/{uid}/budgets/{budgetId}. */
export async function leaveBudget(userId: string, budgetId: string): Promise<boolean> {
  try {
    const meta = await getBudgetMeta(budgetId);
    if (!meta || meta.ownerId === userId) return false;
    await budgetRef(budgetId).update({
      memberIds: firestore.FieldValue.arrayRemove(userId),
    });
    const userBudgetRef = firestore().doc(`users/${userId}/budgets/${budgetId}`);
    await userBudgetRef.delete();
    return true;
  } catch (error) {
    reportError(error, { area: "budgets", action: "leaveBudget" });
    return false;
  }
}

/** Owner removes a member from the budget. */
export async function removeMemberFromBudget(ownerId: string, budgetId: string, memberId: string): Promise<boolean> {
  try {
    const meta = await getBudgetMeta(budgetId);
    if (!meta || meta.ownerId !== ownerId || memberId === ownerId) return false;
    await budgetRef(budgetId).update({
      memberIds: firestore.FieldValue.arrayRemove(memberId),
    });
    const userBudgetRef = firestore().doc(`users/${memberId}/budgets/${budgetId}`);
    await userBudgetRef.delete();
    return true;
  } catch (error) {
    reportError(error, { area: "budgets", action: "removeMemberFromBudget" });
    return false;
  }
}

/** Update budget name and sync to all members' user budget refs. Caller must be owner or member. */
export async function updateBudgetName(budgetId: string, _userId: string, newName: string): Promise<boolean> {
  const trimmed = newName.trim();
  if (!trimmed) return false;
  try {
    const meta = await getBudgetMeta(budgetId);
    if (!meta) return false;
    await budgetRef(budgetId).update({ name: trimmed });
    for (const uid of meta.memberIds) {
      const userBudgetRef = firestore().doc(`users/${uid}/budgets/${budgetId}`);
      await userBudgetRef.update({ name: trimmed });
    }
    return true;
  } catch (error) {
    reportError(error, { area: "budgets", action: "updateBudgetName" });
    return false;
  }
}

/**
 * Create first budget with defaults so MainView can render (e.g. when user skips first-time setup).
 */
/** Demo skip: create budget with defaults and skip the post-signup onboarding flag. */
export async function completeDemoWithDefaults(user: User): Promise<string | null> {
  if (!user) return null;
  try {
    const now = new Date();
    const defaultPayDate = firestore.Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const seed = buildDemoSeedPayload(now);
    const budgetId = await createFirstBudget(user);
    if (!budgetId) return null;
    const dataRef = budgetDataRef(budgetId);
    const userBudgetRef = firestore().doc(`users/${user.uid}/budgets/${budgetId}`);
    await dataRef.update({
      payDate: defaultPayDate,
      payPeriodInterval: seed.payPeriodInterval,
      isNewUser: false,
      envelopes: seed.envelopes,
      payments: seed.payments,
      totalSpendingBudget: seed.totalSpendingBudget,
    });
    await budgetRef(budgetId).update({ name: seed.budgetName });
    await userBudgetRef.update({ name: seed.budgetName });
    return budgetId;
  } catch (error) {
    reportError(error, { area: "budgets", action: "completeDemoWithDefaults" });
    return null;
  }
}

export async function getTransactions(budgetId: string): Promise<NvelopesTransaction[]> {
  try {
    const snapshot = await firestore().collection(`budgets/${budgetId}/transactions`).orderBy("createdAt", "desc").get();
    return snapshot.docs.map((doc) => doc.data() as NvelopesTransaction);
  } catch (error) {
    reportError(error, { area: "budgets", action: "getTransactions" });
  }
  return [];
}
