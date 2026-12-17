import { useState } from "react";
import firestore from "@react-native-firebase/firestore";
import Toast from "react-native-toast-message";
import { type Nvelope } from "../types";
import { useAuth } from "../context/AuthContext/useAuth";
import { useBudget } from "../context/BudgetContext/useBudget";
import { useDatabase } from "../context/DatabaseContext/useDatabase";
import {
  editDatabaseWithTransaction,
  editEnvelopes,
  editTotalSpendingBudget,
  updateBudgetStateAndDBB,
} from "../firebase/editData";
import { createTransactionId } from "../util/util";
import { roundDollars } from "../util/bankStyleMoney";
import { reportError } from "../util/errorLogger";
import { maybeRequestReviewForMilestone } from "../util/reviewPrompt";

export function useEnvelopeActions() {
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();
  const { envelopes, setEnvelopes, totalSpendingBudget, setTotalSpendingBudget } = useDatabase();
  const [loadingText, setLoadingText] = useState("");

  async function saveNewEnvelope(n: Nvelope): Promise<boolean> {
    if (!n.name.trim() || !user || !activeBudgetId) return false;
    setLoadingText("Adding New Nvelope...");
    try {
      const newEnvelopes = [
        ...envelopes,
        {
          id: n.id,
          name: n.name,
          total: roundDollars(n.total),
          spent: roundDollars(n.spent || 0),
          order: n.order || 0,
          hidden: n.hidden ?? false,
          vaulted: n.vaulted ?? false,
        },
      ];
      setEnvelopes(newEnvelopes);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "NEW",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: n.id,
          amount: roundDollars(n.total),
          description: `Added new nvelope ${n.name} with $${roundDollars(n.total).toFixed(2)}`,
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      await updateBudgetStateAndDBB(Number(n.total) * -1, activeBudgetId, totalSpendingBudget, setTotalSpendingBudget);
      Toast.show({ type: "success", text1: "Nvelope created" });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "saveNewEnvelope" });
      setEnvelopes(envelopes);
      Toast.show({ type: "error", text1: "Failed to create nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function spendFromEnvelope(envelope: Nvelope, amountToSpend: number, note?: string): Promise<boolean> {
    if (amountToSpend <= 0 || !user || !activeBudgetId) return false;
    if (Math.round((envelope.spent + amountToSpend) * 100) > Math.round(envelope.total * 100)) {
      Toast.show({
        type: "error",
        text1: "You don't have the funds. Add Money From Budget below",
      });
      return false;
    }

    const newEnvelopes = envelopes.map((n) =>
      n.id === envelope.id ? { ...n, spent: roundDollars(n.spent + amountToSpend) } : n,
    );
    const spendDesc = `Spent $${amountToSpend.toFixed(2)} from ${envelope.name}`;
    const trimmedNote = note?.trim();
    setEnvelopes(newEnvelopes);
    setLoadingText(`Spending from ${envelope.name}...`);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "SPEND",
          description: spendDesc,
          ...(trimmedNote ? { note: trimmedNote } : {}),
          nvelopeOrPaymentId: envelope.id,
          amount: roundDollars(amountToSpend),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      void maybeRequestReviewForMilestone();
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "spendFromEnvelope" });
      Toast.show({
        type: "error",
        text1: "Failed to save spend, please try again",
      });
      setEnvelopes(envelopes);
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function addCashToEnvelope(envelope: Nvelope, amountToAdd: number): Promise<boolean> {
    const n = envelopes.find((e) => e.id === envelope.id);
    if (!n || amountToAdd <= 0 || !user || !activeBudgetId) return false;
    setLoadingText("Filling Nvelope...");
    try {
      const newEnvelopes = envelopes.map((e) => (e.id === n.id ? { ...n, total: roundDollars(n.total + amountToAdd) } : e));
      await updateBudgetStateAndDBB(amountToAdd * -1, activeBudgetId, totalSpendingBudget, setTotalSpendingBudget);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "FILL",
          description: `Added $${amountToAdd.toFixed(2)} to ${n.name}`,
          nvelopeOrPaymentId: n.id,
          amount: roundDollars(amountToAdd),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      setEnvelopes(newEnvelopes);
      Toast.show({ type: "success", text1: `$${amountToAdd.toFixed(2)} added to ${n.name}` });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "addCashToEnvelope" });
      Toast.show({ type: "error", text1: "Failed to add cash to nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function editEnvelope(n: Nvelope, isSpending: boolean, spendDesc?: string, amount?: number): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    const originalEnvelope = envelopes.find((e) => e.id === n.id);
    if (!originalEnvelope) return false;
    setLoadingText(isSpending ? `Spending from ${n.name}...` : "Editing Nvelope...");
    const roundedEnvelope = { ...n, total: roundDollars(n.total), spent: roundDollars(n.spent) };
    const newEnvelopes = envelopes.map((e) => (e.id === n.id ? roundedEnvelope : e));
    setEnvelopes(newEnvelopes);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: isSpending ? "SPEND" : "EDIT",
          description:
            isSpending && amount !== undefined ? `Spent $${amount.toFixed(2)} from ${n.name}` : `Manually edited ${n.name}.`,
          ...(isSpending && spendDesc?.trim() ? { note: spendDesc.trim() } : {}),
          nvelopeOrPaymentId: n.id,
          ...(amount !== undefined && { amount: roundDollars(amount) }),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "editEnvelope" });
      setEnvelopes(envelopes);
      Toast.show({ type: "error", text1: "Failed to update nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function deleteEnvelope(envelope: Nvelope): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    setLoadingText("Deleting Nvelope...");
    try {
      const newEnvelopes = envelopes.filter((e) => e.id !== envelope.id);
      setEnvelopes(newEnvelopes);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "DELETE",
          description: `Deleted nvelope ${envelope.name}`,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      Toast.show({ type: "success", text1: "Nvelope deleted" });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "deleteEnvelope" });
      setEnvelopes(envelopes);
      Toast.show({ type: "error", text1: "Failed to delete nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function takeFromEnvelope(envelope: Nvelope, amount?: number): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    const amountToTake = amount === undefined ? envelope.total - envelope.spent : amount;
    if (amountToTake <= 0) return false;
    setLoadingText("Taking...");
    try {
      const updatedTotal = roundDollars(amount === undefined ? envelope.spent : envelope.total - amountToTake);
      const newEnvelopes = envelopes.map((e) => (e.id === envelope.id ? { ...e, total: updatedTotal } : e));
      const remainingBalancePlusTotal = roundDollars(totalSpendingBudget + amountToTake);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "TAKE",
          description: `Put $${amountToTake.toFixed(2)} from ${envelope.name} back into available funds`,
          nvelopeOrPaymentId: envelope.id,
          amount: roundDollars(amountToTake),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      await editTotalSpendingBudget(remainingBalancePlusTotal, activeBudgetId);
      setEnvelopes(newEnvelopes);
      setTotalSpendingBudget(remainingBalancePlusTotal);
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "takeFromEnvelope" });
      Toast.show({ type: "error", text1: "Failed to take from nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function resetAllEnvelopeAmounts(): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    // Hidden/vaulted nvelopes sit out of bulk actions - matches them being excluded from the
    // everyday total shown alongside this action, and keeps a vault from being swept silently.
    const hasAmounts = envelopes.some((e) => !e.hidden && !e.vaulted && (e.total !== 0 || e.spent !== 0));
    if (!hasAmounts) {
      Toast.show({ type: "info", text1: "Nvelopes are already empty" });
      return false;
    }
    setLoadingText("Resetting nvelopes...");
    const newEnvelopes = envelopes.map((e) => (!e.hidden && !e.vaulted ? { ...e, total: 0, spent: 0 } : e));
    setEnvelopes(newEnvelopes);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "RESET",
          description: "Reset all nvelope amounts to $0",
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      Toast.show({ type: "success", text1: "Nvelopes reset" });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "resetAllEnvelopeAmounts" });
      setEnvelopes(envelopes);
      Toast.show({ type: "error", text1: "Failed to reset nvelopes" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function takeAllUnspentFromEnvelopes(): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    // Hidden/vaulted nvelopes sit out of bulk actions - matches them being excluded from the
    // everyday total shown alongside this action, and keeps a vault from being swept silently.
    const totalUnspent = roundDollars(
      envelopes.reduce((acc, e) => (!e.hidden && !e.vaulted ? acc + Math.max(0, e.total - e.spent) : acc), 0),
    );
    if (totalUnspent <= 0) {
      Toast.show({ type: "info", text1: "No unspent funds in nvelopes" });
      return false;
    }
    setLoadingText("Taking from nvelopes...");
    const newEnvelopes = envelopes.map((e) => (!e.hidden && !e.vaulted ? { ...e, total: e.spent } : e));
    const newBudget = roundDollars(totalSpendingBudget + totalUnspent);
    setEnvelopes(newEnvelopes);
    setTotalSpendingBudget(newBudget);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "TAKE",
          description: `Put $${totalUnspent.toFixed(2)} unspent from all nvelopes back into available funds`,
          amount: totalUnspent,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: async () => {
          await editEnvelopes(newEnvelopes, activeBudgetId);
          await editTotalSpendingBudget(newBudget, activeBudgetId);
        },
      });
      Toast.show({ type: "success", text1: "Unspent funds moved to budget" });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "takeAllUnspentFromEnvelopes" });
      setEnvelopes(envelopes);
      setTotalSpendingBudget(totalSpendingBudget);
      Toast.show({ type: "error", text1: "Failed to take from nvelopes" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function clearEnvelope(envelope: Nvelope): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    if (envelope.total === 0 && envelope.spent === 0) {
      Toast.show({ type: "info", text1: "Nvelope is already cleared" });
      return false;
    }
    setLoadingText("Clearing nvelope...");
    const newEnvelopes = envelopes.map((e) =>
      e.id === envelope.id ? { ...e, total: 0, spent: 0 } : e,
    );
    setEnvelopes(newEnvelopes);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "RESET",
          description: `Cleared nvelope ${envelope.name}`,
          nvelopeOrPaymentId: envelope.id,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      Toast.show({ type: "success", text1: `${envelope.name} cleared` });
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "clearEnvelope" });
      setEnvelopes(envelopes);
      Toast.show({ type: "error", text1: "Failed to clear nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function takeAndGive(sourceEnvelope: Nvelope, targetEnvelope: Nvelope, amount: number): Promise<boolean> {
    if (!targetEnvelope || amount <= 0 || !user || !activeBudgetId) return false;
    setLoadingText("Moving funds...");
    try {
      const newEnvelopes = envelopes.map((e) => {
        if (e.id === targetEnvelope.id) return { ...e, total: roundDollars(e.total + amount) };
        if (e.id === sourceEnvelope.id) return { ...e, total: roundDollars(e.total - amount) };
        return e;
      });
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "GIVE",
          description: `Moved $${amount.toFixed(2)} from "${sourceEnvelope.name}" to "${targetEnvelope.name}"`,
          nvelopeOrPaymentId: sourceEnvelope.id,
          secondaryNvelopeOrPaymentId: targetEnvelope.id,
          amount: roundDollars(amount),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      setEnvelopes(newEnvelopes);
      return true;
    } catch (error) {
      reportError(error, { area: "envelopes", action: "takeAndGive" });
      Toast.show({ type: "error", text1: "Failed to move funds" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  return {
    loadingText,
    saveNewEnvelope,
    spendFromEnvelope,
    addCashToEnvelope,
    editEnvelope,
    deleteEnvelope,
    takeFromEnvelope,
    takeAndGive,
    resetAllEnvelopeAmounts,
    takeAllUnspentFromEnvelopes,
    clearEnvelope,
  };
}
