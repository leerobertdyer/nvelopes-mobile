import { useState } from "react";
import firestore from "@react-native-firebase/firestore";
import Toast from "react-native-toast-message";
import { type Nvelope } from "../types";
import { useAuth } from "../context/AuthContext/useAuth";
import { useBudget } from "../context/BudgetContext/useBudget";
import { useDatabase } from "../context/DatabaseContext/useDatabase";
import {
  addTransaction,
  editDatabaseWithTransaction,
  editEnvelopes,
  editTotalSpendingBudget,
  updateBudgetStateAndDBB,
} from "../firebase/editData";
import { createTransactionId } from "../util/util";
import { roundDollars } from "../util/bankStyleMoney";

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
          total: n.total,
          spent: n.spent || 0,
          order: n.order || 0,
        },
      ];
      setEnvelopes(newEnvelopes);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "NEW",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: n.id,
          amount: n.total,
          description: `Added new nvelope ${n.name} with $${n.total}`,
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      await updateBudgetStateAndDBB(Number(n.total) * -1, activeBudgetId, totalSpendingBudget, setTotalSpendingBudget);
      Toast.show({ type: "success", text1: "Nvelope created" });
      return true;
    } catch (error) {
      console.error("Error adding envelope:", error);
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

    const newEnvelopes = envelopes.map((n) => (n.id === envelope.id ? { ...n, spent: n.spent + amountToSpend } : n));
    const spendDesc = `Spent $${amountToSpend} from ${envelope.name}`;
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
          amount: amountToSpend,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      return true;
    } catch (error) {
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

  async function addCashToEnvelope(envelope: Nvelope, amountToAdd: number, note?: string): Promise<boolean> {
    const n = envelopes.find((e) => e.id === envelope.id);
    if (!n || amountToAdd <= 0 || !user || !activeBudgetId) return false;
    setLoadingText("Filling Nvelope...");
    try {
      const newEnvelopes = envelopes.map((e) => (e.id === n.id ? { ...n, total: n.total + amountToAdd } : e));
      await updateBudgetStateAndDBB(amountToAdd * -1, activeBudgetId, totalSpendingBudget, setTotalSpendingBudget);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "FILL",
          description: `Added $${amountToAdd} to ${n.name}`,
          ...(note?.trim() ? { note: note.trim() } : {}),
          nvelopeOrPaymentId: n.id,
          amount: amountToAdd,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      setEnvelopes(newEnvelopes);
      Toast.show({ type: "success", text1: `${amountToAdd} added to ${n.name}` });
      return true;
    } catch (error) {
      console.error("Error filling envelope:", error);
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
    const newEnvelopes = envelopes.map((e) => (e.id === n.id ? n : e));
    setEnvelopes(newEnvelopes);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: isSpending ? "SPEND" : "EDIT",
          description: isSpending && amount !== undefined ? `Spent $${amount} from ${n.name}` : `Manually edited ${n.name}.`,
          ...(isSpending && spendDesc?.trim() ? { note: spendDesc.trim() } : {}),
          nvelopeOrPaymentId: n.id,
          ...(amount !== undefined && { amount }),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      return true;
    } catch (error) {
      console.error("Error editing envelope:", error);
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
      console.error("Error deleting envelope:", error);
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
      const updatedTotal = amount === undefined ? envelope.spent : envelope.total - amountToTake;
      const newEnvelopes = envelopes.map((e) => (e.id === envelope.id ? { ...e, total: updatedTotal } : e));
      const remainingBalancePlusTotal = roundDollars(totalSpendingBudget + amountToTake);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "TAKE",
          description: `Put $${amountToTake} from ${envelope.name} back into available funds`,
          nvelopeOrPaymentId: envelope.id,
          amount: amountToTake,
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
      console.error("Error taking from envelope:", error);
      Toast.show({ type: "error", text1: "Failed to take from nvelope" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function resetAllEnvelopeAmounts(): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    const hasAmounts = envelopes.some((e) => e.total !== 0 || e.spent !== 0);
    if (!hasAmounts) {
      Toast.show({ type: "info", text1: "Nvelopes are already empty" });
      return false;
    }
    setLoadingText("Resetting nvelopes...");
    const newEnvelopes = envelopes.map((e) => ({ ...e, total: 0, spent: 0 }));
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
      console.error("Error resetting nvelopes:", error);
      setEnvelopes(envelopes);
      Toast.show({ type: "error", text1: "Failed to reset nvelopes" });
      return false;
    } finally {
      setLoadingText("");
    }
  }

  async function takeAllUnspentFromEnvelopes(): Promise<boolean> {
    if (!user || !activeBudgetId) return false;
    const totalUnspent = roundDollars(
      envelopes.reduce((acc, e) => acc + Math.max(0, e.total - e.spent), 0),
    );
    if (totalUnspent <= 0) {
      Toast.show({ type: "info", text1: "No unspent funds in nvelopes" });
      return false;
    }
    setLoadingText("Taking from nvelopes...");
    const newEnvelopes = envelopes.map((e) => ({ ...e, total: e.spent }));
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
      console.error("Error taking from all nvelopes:", error);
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
      console.error("Error clearing envelope:", error);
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
        if (e.id === targetEnvelope.id) return { ...e, total: e.total + amount };
        if (e.id === sourceEnvelope.id) return { ...e, total: e.total - amount };
        return e;
      });
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "TAKE",
          description: `Took $${amount} from "${sourceEnvelope.name}" and put it in "${targetEnvelope.name}"`,
          nvelopeOrPaymentId: targetEnvelope.id,
          amount,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId),
      });
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "GIVE",
          description: `Gave $${amount} to ${targetEnvelope.name} from ${sourceEnvelope.name}.`,
          nvelopeOrPaymentId: sourceEnvelope.id,
          amount,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId,
      );
      setEnvelopes(newEnvelopes);
      return true;
    } catch (error) {
      console.error("Error moving funds between envelopes:", error);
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
