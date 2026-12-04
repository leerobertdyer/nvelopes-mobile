import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import Entypo from "@expo/vector-icons/Entypo";
import firestore from "@react-native-firebase/firestore";
import { format, parse } from "date-fns";
import Toast from "react-native-toast-message";
import Loading from "../components/Loading";
import CongratsPaidOffModal from "../components/Payments/CongratsPaidOffModal";
import ExtraPaymentModal from "../components/Payments/ExtraPaymentModal";
import ActionButtonBar from "../components/Buttons/ActionButtonBar";
import PaymentForm from "../components/Forms/PaymentForm";
import MoneyInput from "../components/Payments/MoneyInput";
import Btn from "../components/Buttons/Btn";
import Spacer from "../components/Spacer";
import { MyText } from "../components/MyText";
import { useAuth } from "../context/AuthContext/useAuth";
import { useBudget } from "../context/BudgetContext/useBudget";
import { useDatabase } from "../context/DatabaseContext/useDatabase";
import {
  addTransaction,
  editDatabaseWithTransaction,
  editPayments,
  editSnowballTargetPaymentId,
  editTotalSpendingBudget,
} from "../firebase/editData";
import { Payment } from "../types";
import {
  applyPayoffSurplusToTarget,
  calculatePayoffDate,
  calculateSnowballPayoffDate,
  createTransactionId,
  deriveIsPaid,
  getRemainingDebtsForSnowball,
  getVirtualPaymentsForCurrentPeriod,
  paymentsTotal,
  removeVirtualIdPortion,
  rollSnowballOnPayoff,
  setSnowballAmount,
  type SurplusDisposition,
} from "../util/util";
import { roundDollars } from "../util/bankStyleMoney";
import {
  computeUpdatedPayment,
  getSnowballAmount,
  getSnowballName,
  isSnowballPayment,
  resolvePaymentForPaidToggle,
} from "../util/paymentUtils";

function InterestRateInput({ d, onSave }: { d: Payment; onSave: (d: Payment, rate: number) => void }) {
  const [value, setValue] = useState(d.interestRate != null ? String(d.interestRate) : "");

  return (
    <TextInput
      style={{ height: 28, paddingHorizontal: 4, paddingVertical: 0, fontSize: 12, textAlign: "center" }}
      className="bg-white border border-my-black-dark rounded-md w-[3.5rem] text-my-black-dark"
      value={value}
      onChangeText={(text) => {
        if (text === "") {
          setValue("");
          return;
        }
        if (!/^\d*\.?\d*$/.test(text)) return;
        const num = Number(text);
        if (!isNaN(num) && (num < 0 || num > 100)) return;
        setValue(text);
      }}
      onBlur={() => {
        if (value.trim() === "") return;
        const num = Number(value);
        if (!isNaN(num)) onSave(d, num);
      }}
      keyboardType="decimal-pad"
      placeholder="0%"
    />
  );
}

function debtHasAllValues(d: Payment) {
  return typeof d.total === "number" && typeof d.amount === "number" && typeof d.interestRate === "number";
}

export default function Debt() {
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();
  const {
    payments,
    setPayments,
    payPeriodInterval,
    payDate,
    snowballTargetPaymentId,
    setSnowballTargetPaymentId,
    totalSpendingBudget,
    setTotalSpendingBudget,
  } = useDatabase();

  const { remainingDebt } = paymentsTotal(payments, payPeriodInterval, payDate ?? null);

  const paymentsThisPeriod = useMemo(() => {
    if (!payDate || !payments?.length || !payPeriodInterval) return [];
    return getVirtualPaymentsForCurrentPeriod(payments, payPeriodInterval, payDate);
  }, [payments, payDate, payPeriodInterval]);

  const [isLoading, setIsLoading] = useState(true);
  const [showMissingInfoDebts, setShowMissingInfoDebts] = useState(false);
  const [extraMonthly, setExtraMonthly] = useState(0);
  const [showEditSnowball, setShowEditSnowball] = useState(false);
  const [showSnowballTarget, setShowSnowballTarget] = useState(false);
  const [expandedDebtId, setExpandedDebtId] = useState<string | null>(null);
  const [debtPendingDelete, setDebtPendingDelete] = useState<Payment | null>(null);
  const [showDeletePayment, setShowDeletePayment] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentToEdit, setPaymentToEdit] = useState<Payment | null>(null);
  const [extraPaymentTarget, setExtraPaymentTarget] = useState<Payment | null>(null);
  const selectedDebtHadBalanceRef = useRef(false);
  const [payoffWarningDebtId, setPayoffWarningDebtId] = useState<string | null>(null);
  const [pendingPayoff, setPendingPayoff] = useState<{
    paidOffPayment: Payment;
    paymentsAtPayoff: Payment[];
    /** Amount the payment exceeded the debt's remaining balance by, still awaiting a disposition. */
    remainder: number;
  } | null>(null);
  const [newSnowballAmount, setNewSnowballAmount] = useState(getSnowballAmount(payments));

  useEffect(() => {
    setNewSnowballAmount(getSnowballAmount(payments));
  }, [payments]);

  const { debts, debtsMissingInfo, paidOffDebts } = useMemo(() => {
    const nextMissingInfo: Payment[] = [];
    const nextDebts: Payment[] = [];
    const nextPaidOff: Payment[] = [];

    for (const p of payments) {
      if (p.type !== "DEBT" || isSnowballPayment(p)) continue;
      if (p.total != null && p.total <= 0) {
        if (p.originalTotal) nextPaidOff.push(p);
        continue;
      }
      if (!debtHasAllValues(p)) {
        nextMissingInfo.push(p);
        continue;
      }
      nextDebts.push(p);
    }

    return { debts: nextDebts, debtsMissingInfo: nextMissingInfo, paidOffDebts: nextPaidOff };
  }, [payments]);

  useEffect(() => {
    setIsLoading(false);
  }, [payments]);

  const updateAllPayOffDatesIfNeeded = useCallback(async () => {
    if (!payments?.length || !user?.uid || !activeBudgetId) return;

    let changed = false;

    const nextPayments = payments.map((p) => {
      if (p.type !== "DEBT" || isSnowballPayment(p)) return p;
      if (p.total != null && p.total <= 0) return p;

      const resp = calculatePayoffDate(p);
      if (!resp) {
        if (debtHasAllValues(p) && (p.payOffDate !== undefined || p.paymentsLeft !== undefined)) {
          changed = true;
          return { ...p, payOffDate: undefined, paymentsLeft: undefined };
        }
        return p;
      }

      const nextDate = resp.payOffDate ? format(resp.payOffDate, "MMM do, yyyy") : undefined;
      if (nextDate !== p.payOffDate || resp.paymentsLeft !== p.paymentsLeft) {
        changed = true;
        return { ...p, payOffDate: nextDate, paymentsLeft: resp.paymentsLeft };
      }
      return p;
    });

    if (!changed) return;
    setPayments(nextPayments);
    await editPayments(nextPayments, activeBudgetId);
  }, [payments, user?.uid, activeBudgetId, setPayments]);

  useEffect(() => {
    updateAllPayOffDatesIfNeeded();
  }, [updateAllPayOffDatesIfNeeded]);

  const debtsByLowestOwed = useMemo(
    () => [...debts].filter((d) => (d.total ?? 0) > 0).sort((a, b) => (a.total ?? 0) - (b.total ?? 0)),
    [debts],
  );

  const effectiveSnowballTargetId =
    snowballTargetPaymentId && debtsByLowestOwed.some((d) => d.id === snowballTargetPaymentId)
      ? snowballTargetPaymentId
      : (debtsByLowestOwed[0]?.id ?? null);

  async function handleUpdateSnowball(n: number) {
    if (!user || !activeBudgetId) return;
    const newPayments = setSnowballAmount(payments, n, payDate);
    setPayments(newPayments);
    setNewSnowballAmount(n);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "SNOWBALL",
        createdAt: firestore.Timestamp.now(),
        amount: n,
        description: `Manually set snowball to $${n}`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(newPayments, activeBudgetId),
    });
    setShowEditSnowball(false);
    Toast.show({ type: "success", text1: "Snowball updated" });
  }

  async function saveDebtInformation(d: Payment) {
    if (!activeBudgetId) return;
    const nextPayments = payments.map((p) => (p.id === d.id ? d : p));
    setPayments(nextPayments);
    await editPayments(nextPayments, activeBudgetId);
    Toast.show({ type: "success", text1: "Debt updated" });
  }

  async function deleteBill() {
    if (!user || !activeBudgetId || !debtPendingDelete) return;
    const debtToDelete = debtPendingDelete;
    const originalId = removeVirtualIdPortion(debtToDelete);
    const updatedPayments = payments.filter((p) => removeVirtualIdPortion(p) !== originalId);
    setPayments(updatedPayments);
    setShowDeletePayment(false);
    setDebtPendingDelete(null);
    setExpandedDebtId(null);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "DELETE",
        createdAt: firestore.Timestamp.now(),
        nvelopeOrPaymentId: originalId,
        description: `Deleted debt ${debtToDelete.name}`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(updatedPayments, activeBudgetId),
    });
    Toast.show({ type: "success", text1: "Debt deleted" });
  }

  async function handleSnowballTargetChange(debtId: string) {
    if (!user || !activeBudgetId) return;
    try {
      setSnowballTargetPaymentId(debtId);
      const debt = payments.find((p) => p.id === debtId);
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "SNOWBALL",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: debt?.id,
          description: `Snowball target changed to ${debt?.name}`,
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editSnowballTargetPaymentId(activeBudgetId, debtId),
      });
      Toast.show({ type: "success", text1: "Snowball target updated" });
      setShowSnowballTarget(false);
    } catch (error) {
      console.error(`There was an issue changing snowball targets: ${error}`);
      Toast.show({
        type: "error",
        text1: "Failed to update snowball target",
      });
    }
  }

  function toggleDebtExpanded(d: Payment) {
    setExpandedDebtId((prev) => (prev === d.id ? null : d.id));
  }

  function openDebtForm(d: Payment) {
    setPaymentToEdit(d);
    setShowPaymentForm(true);
  }

  function handleExtraPayment(d: Payment) {
    selectedDebtHadBalanceRef.current = (d.total ?? 0) > 0;
    setExtraPaymentTarget(d);
  }

  function handlePaymentUpdated(updated: Payment) {
    if (!selectedDebtHadBalanceRef.current || updated.type !== "DEBT" || (updated.total ?? 0) > 0) return;
    selectedDebtHadBalanceRef.current = false;
    const updatedPayments = payments.map((p) => (p.id === updated.id ? updated : p));
    setExpandedDebtId(null);
    setPendingPayoff({
      paidOffPayment: updated,
      paymentsAtPayoff: updatedPayments,
      remainder: 0,
    });
  }

  const payoffCandidates = pendingPayoff
    ? getRemainingDebtsForSnowball(pendingPayoff.paymentsAtPayoff, pendingPayoff.paidOffPayment.id)
    : [];

  async function handleConfirmPayoff(choice: { roll: boolean; targetId: string | null; surplus: SurplusDisposition }) {
    if (!pendingPayoff || !user || !activeBudgetId) return;
    const { paidOffPayment, paymentsAtPayoff, remainder } = pendingPayoff;
    const { roll, targetId, surplus } = choice;

    let workingPayments = paymentsAtPayoff;

    if (roll && targetId) {
      workingPayments = rollSnowballOnPayoff(workingPayments, paidOffPayment, payDate);
      const nextTarget = workingPayments.find((p) => p.id === targetId);
      setSnowballTargetPaymentId(targetId);
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "SNOWBALL",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: paidOffPayment.id,
          description: `Rolled "${paidOffPayment.name}"'s payment into the snowball, targeting "${nextTarget?.name}"`,
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId,
      );
      await editSnowballTargetPaymentId(activeBudgetId, targetId);
    }

    let cascadePayoff: typeof pendingPayoff | null = null;

    if (remainder > 0 && surplus === "availableBudget") {
      const newBudget = roundDollars(totalSpendingBudget + remainder);
      setTotalSpendingBudget(newBudget);
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "SNOWBALL",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: paidOffPayment.id,
          description: `Snowball exceeded final payment. Applied $${remainder.toFixed(2)} to available budget`,
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId,
      );
      await editTotalSpendingBudget(newBudget, activeBudgetId);
      Toast.show({
        type: "success",
        text1: `$${remainder.toFixed(2)} returned to budget`,
      });
    } else if (remainder > 0 && surplus === "nextTarget" && targetId) {
      const result = applyPayoffSurplusToTarget(workingPayments, targetId, remainder);
      workingPayments = result.payments;
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "EXTRA",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: targetId,
          description: `Applied $${result.applied.toFixed(2)} snowball surplus to "${paymentsAtPayoff.find((p) => p.id === targetId)?.name}"`,
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId,
      );
      Toast.show({
        type: "success",
        text1: `$${result.applied.toFixed(2)} applied to next target`,
      });
      if (result.paidOff) {
        await addTransaction(
          {
            id: createTransactionId(user),
            type: "PAID_OFF",
            createdAt: firestore.Timestamp.now(),
            nvelopeOrPaymentId: result.paidOff.id,
            description: `Paid off "${result.paidOff.name}"`,
            createdBy: user.email ?? user.uid,
          },
          activeBudgetId,
        );
        cascadePayoff = {
          paidOffPayment: result.paidOff,
          paymentsAtPayoff: workingPayments,
          remainder: result.leftover,
        };
      }
    }

    setPayments(workingPayments);
    await editPayments(workingPayments, activeBudgetId);
    setPendingPayoff(cascadePayoff);
  }

  function handleDeclinePayoffRoll() {
    setPendingPayoff(null);
  }

  function handleDeleteBill(p: Payment) {
    setDebtPendingDelete(p);
    setShowDeletePayment(true);
  }

  async function handleTogglePaid(debt: Payment) {
    if (!user || !activeBudgetId) return;
    const virtualPayment = resolvePaymentForPaidToggle(debt, paymentsThisPeriod);
    const originalPayment = payments.find((p) => p.id === debt.id);
    if (!originalPayment) return;

    const updatedPayment = computeUpdatedPayment(originalPayment, virtualPayment);
    let updatedPayments = payments.map((p) => (p.id === debt.id ? updatedPayment : p));

    const paidOffPayment = updatedPayments.find(
      (p) => p.id === debt.id && p.type === "DEBT" && p.total != null && p.total <= 0,
    );
    if (paidOffPayment) {
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "PAID_OFF",
          createdAt: firestore.Timestamp.now(),
          nvelopeOrPaymentId: paidOffPayment.id,
          description: `Paid off "${paidOffPayment.name}"`,
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId,
      );
      Toast.show({ type: "success", text1: `${paidOffPayment.name} paid off!` });
      setExpandedDebtId(null);
      setPendingPayoff({
        paidOffPayment,
        paymentsAtPayoff: updatedPayments,
        remainder: 0,
      });
    }

    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "PAID",
        createdAt: firestore.Timestamp.now(),
        description: `Toggled "${updatedPayment.name}" Paid/Unpaid`,
        nvelopeOrPaymentId: updatedPayment.id,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(updatedPayments, activeBudgetId),
    });
  }

  if (isLoading) return <Loading text="Crunching Numbers" />;

  const payoffDatesParsed = debts
    .map((d) => (d.payOffDate ? parse(d.payOffDate, "MMM do, yyyy", new Date()) : null))
    .filter((d): d is Date => d !== null && !isNaN(d.getTime()));

  const finalPaymentDateStr =
    payoffDatesParsed.length > 0 ? format(new Date(Math.max(...payoffDatesParsed.map((d) => d.getTime()))), "MMM yyyy") : null;

  const snowballPayoffDate = calculateSnowballPayoffDate(
    debts,
    getSnowballAmount(payments),
    effectiveSnowballTargetId,
    new Date(),
    extraMonthly || undefined,
  );
  const snowballPayoffDateStr = snowballPayoffDate ? format(snowballPayoffDate, "MMM yyyy") : null;

  const snowballTargetName = effectiveSnowballTargetId ? getSnowballName(payments, effectiveSnowballTargetId) : "None";

  const paidOffTotal = paidOffDebts.reduce((acc, d) => acc + (d.originalTotal ?? 0), 0);
  const warningDebt = payoffWarningDebtId ? debts.find((d) => d.id === payoffWarningDebtId) : null;

  return (
    <Pressable onPress={Keyboard.dismiss} className="w-full pt-2 pb-8 gap-4">
      {/* Total Debt Summary Card */}
      <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className="bg-my-red-dark py-3 px-4 items-center">
          <MyText className="text-my-white-light/80 text-xs uppercase">Total Debt</MyText>
          <MyText className="text-my-white-light text-3xl font-bold">${remainingDebt.toFixed(2)}</MyText>
        </View>

        <View className="w-full bg-my-black-light px-4 py-2.5 flex-row justify-around items-center">
          <View className="items-center flex-1">
            <MyText className="text-my-white-light/70 text-xs">Payoff Date</MyText>
            <MyText className="text-my-white-light text-base font-bold">{finalPaymentDateStr ?? "—"}</MyText>
          </View>

          <View className="w-[1px] h-8 bg-my-white-light/20" />

          <View className="items-center flex-1">
            <MyText className="text-my-white-light/70 text-xs">
              {extraMonthly > 0 ? `Snowball (+$${extraMonthly.toFixed(0)}/mo)` : "With Snowball"}
            </MyText>
            <MyText className="text-my-green-light text-base font-bold">{snowballPayoffDateStr ?? "—"}</MyText>
          </View>
        </View>

        {debts.length > 0 && (
          <View className="bg-my-white-base/60 px-4 py-3 items-center gap-2 border-t border-my-black-dark/15">
            <MyText className="text-my-black-dark text-xs text-center">What if you pay extra each month?</MyText>
            <View className="w-full flex-row items-center justify-center gap-2">
              <View className="flex-1">
                <MoneyInput
                  id="extra-monthly"
                  label=""
                  placeholder="e.g. 400"
                  value={extraMonthly}
                  onChange={setExtraMonthly}
                  w="w-full"
                />
              </View>
            </View>
          </View>
        )}
      </View>

      {/* Missing Info Alert Card */}
      {debtsMissingInfo.length > 0 && (
        <View className="w-full rounded-md border-2 border-my-red-dark overflow-hidden bg-white">
          <Pressable
            onPress={() => setShowMissingInfoDebts((prev) => !prev)}
            className="bg-my-red-dark px-4 py-2.5 flex-row items-center justify-between"
          >
            <MyText className="text-my-white-light text-sm font-bold">
              Missing Info on {debtsMissingInfo.length} {debtsMissingInfo.length === 1 ? "Debt" : "Debts"}
            </MyText>
            <Entypo name={showMissingInfoDebts ? "chevron-up" : "chevron-down"} size={18} color="#fff2d9" />
          </Pressable>

          {showMissingInfoDebts && (
            <View className="bg-my-white-light px-3 py-2">
              <View className="flex-row items-center pb-2 border-b border-my-black-dark/20">
                <MyText className="flex-[3] text-xs text-my-black-light font-bold">Name</MyText>
                <MyText className="flex-[2] text-xs text-my-black-light font-bold text-center">APR %</MyText>
                <MyText className="flex-[2] text-xs text-my-black-light font-bold text-right">Owed</MyText>
              </View>
              {debtsMissingInfo.map((d) => (
                <View key={d.id} className="flex-row items-center py-2.5 border-b border-my-black-dark/10">
                  <Pressable className="flex-[3]" onPress={() => openDebtForm(d)}>
                    <MyText numberOfLines={1} className="text-sm text-my-blue-dark underline">
                      {d.name}
                    </MyText>
                  </Pressable>
                  <View className="flex-[2] items-center">
                    {d.interestRate != null ? (
                      <MyText className="text-sm text-my-black-dark">{d.interestRate}%</MyText>
                    ) : (
                      <InterestRateInput d={d} onSave={(debt, rate) => saveDebtInformation({ ...debt, interestRate: rate })} />
                    )}
                  </View>
                  <MyText className="flex-[2] text-sm text-my-black-dark text-right">
                    {d.total != null ? `$${d.total.toFixed(2)}` : "—"}
                  </MyText>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Snowball Card */}
      <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className="bg-my-blue-dark px-4 py-2 flex-row items-center justify-between">
          <MyText className="text-my-white-light text-base font-bold">❄️ Snowball</MyText>
        </View>

        <View className="bg-my-white-dark/40 px-4 py-3 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-2">
              <MyText className="text-my-black-light text-xs">Target</MyText>
              <MyText numberOfLines={1} className="text-my-black-dark text-base font-bold">
                {snowballTargetName}
              </MyText>
            </View>
            {debtsByLowestOwed.length > 1 && (
              <Pressable onPress={() => setShowSnowballTarget((prev) => !prev)}>
                <MyText className="text-my-blue-dark underline text-sm">{showSnowballTarget ? "Done" : "Change"}</MyText>
              </Pressable>
            )}
          </View>

          {debtsByLowestOwed.length > 1 && showSnowballTarget && (
            <Picker
              selectedValue={effectiveSnowballTargetId ?? ""}
              onValueChange={(value) => {
                const id = value as string;
                if (id) handleSnowballTargetChange(id);
              }}
              style={{
                width: "100%",
                backgroundColor: "#fff2d9",
                borderRadius: 8,
              }}
            >
              {debtsByLowestOwed.map((d) => (
                <Picker.Item key={d.id} value={d.id} label={`${d.name} - $${(d.total ?? 0).toFixed(0)}`} />
              ))}
            </Picker>
          )}

          <View className="h-[1px] bg-my-black-dark/15" />

          <View className="flex-row items-center justify-between">
            <View>
              <MyText className="text-my-black-light text-xs">Monthly Snowball</MyText>
              <MyText className="text-my-green-dark text-base font-bold">${getSnowballAmount(payments).toFixed(2)}</MyText>
            </View>
            <Pressable onPress={() => setShowEditSnowball(true)}>
              <MyText className="text-my-blue-dark underline text-sm">Edit</MyText>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Active Debts List */}
      {debtsByLowestOwed.length > 0 ? (
        <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
          <View className="bg-my-blue-dark px-4 py-2 flex-row items-center">
            <MyText className="flex-[4] text-my-white-light text-xs font-bold">Debt</MyText>
            <MyText className="flex-[2] text-my-white-light text-xs font-bold text-center">APR</MyText>
            <MyText className="flex-[3] text-my-white-light text-xs font-bold text-right">Remaining</MyText>
          </View>

          {debtsByLowestOwed.map((d) => {
            const cannotPayOff = d.paymentsLeft == null || d.payOffDate == null;
            const isTarget = d.id === effectiveSnowballTargetId;
            const isExpanded = expandedDebtId === d.id;
            return (
              <View key={d.id}>
                <Pressable
                  onPress={() => toggleDebtExpanded(d)}
                  className={`flex-row items-center px-4 py-3 border-t border-my-black-dark/20 ${
                    isTarget ? "bg-my-blue-light/30" : "bg-my-white-dark/40"
                  } ${isExpanded ? "bg-my-white-dark/60" : ""}`}
                >
                  <View className="flex-[4] pr-2">
                    <View className="flex-row items-center gap-1">
                      <MyText numberOfLines={1} className="text-sm font-bold text-my-black-dark shrink">
                        {isTarget ? `❄️ ${d.name}` : d.name}
                      </MyText>
                      {cannotPayOff && (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            setPayoffWarningDebtId(d.id);
                          }}
                          hitSlop={8}
                        >
                          <Entypo name="warning" size={14} color="#ad0241" />
                        </Pressable>
                      )}
                    </View>
                    {d.payOffDate && <MyText className="text-[11px] text-my-black-light">Payoff: {d.payOffDate}</MyText>}
                  </View>

                  <MyText className="flex-[2] text-center text-sm text-my-black-light">
                    {d.interestRate != null ? `${d.interestRate}%` : "—"}
                  </MyText>

                  <MyText className="flex-[3] text-right text-sm font-bold text-my-red-dark">${(d.total ?? 0).toFixed(2)}</MyText>
                </Pressable>
                {isExpanded && (
                  <ActionButtonBar
                    variant="toolbar"
                    isPaid={deriveIsPaid(resolvePaymentForPaidToggle(d, paymentsThisPeriod))}
                    onTogglePaid={() => handleTogglePaid(d)}
                    onEdit={() => openDebtForm(d)}
                    onDelete={() => handleDeleteBill(d)}
                    onExtra={(d.total ?? 0) > 0 ? () => handleExtraPayment(d) : undefined}
                  />
                )}
              </View>
            );
          })}
        </View>
      ) : (
        debtsMissingInfo.length === 0 && (
          <View className="w-full rounded-md border-2 border-my-green-dark bg-my-green-light/20 p-4 items-center">
            <MyText className="text-my-green-dark font-bold">No active debts!</MyText>
          </View>
        )
      )}

      {/* Paid Off Debts Card */}
      {paidOffDebts.length > 0 && (
        <View className="w-full rounded-md border-2 border-my-green-dark overflow-hidden bg-white">
          <View className="bg-my-green-dark px-4 py-2 flex-row items-center justify-between">
            <MyText className="text-my-white-light text-base font-bold">Paid Off</MyText>
            <MyText className="text-my-white-dark text-sm font-bold">Total: ${paidOffTotal.toFixed(2)}</MyText>
          </View>
          {paidOffDebts.map((d) => (
            <View
              key={d.id}
              className="flex-row items-center justify-between px-4 py-2.5 border-t border-my-green-dark/20 bg-my-green-light/15"
            >
              <MyText numberOfLines={1} className="text-my-black-dark flex-1 pr-2">
                {d.name}
              </MyText>
              <MyText className="text-my-green-dark font-bold">${(d.originalTotal ?? 0).toFixed(2)}</MyText>
            </View>
          ))}
        </View>
      )}

      {/* Edit Snowball Modal */}
      {showEditSnowball && (
        <Modal onRequestClose={() => setShowEditSnowball(false)}>
          <View className="flex-1 w-full bg-my-white-light">
            <View className="w-full items-center mt-[4rem] p-4 gap-1 bg-my-white-dark/70">
              <MyText className="text-my-black-dark text-center text-3xl">❄️ Snowball</MyText>
              <MyText className="text-my-black-light text-xs uppercase">Monthly Extra Payment</MyText>
            </View>
            <View className="w-full bg-my-black-light px-4 py-2.5 items-center">
              <MyText className="text-my-white-light/70 text-xs">Current Snowball</MyText>
              <MyText className="text-my-green-light text-base font-bold">${getSnowballAmount(payments).toFixed(2)}</MyText>
            </View>

            <ScrollView
              className="flex-1 w-full"
              contentContainerClassName="flex-grow justify-center items-center px-4 pb-8 gap-4"
              keyboardShouldPersistTaps="handled"
            >
              <View className="bg-my-blue-dark w-[90%] rounded-md p-6">
                <MoneyInput
                  id="newSnowballAmount"
                  label=""
                  value={newSnowballAmount}
                  onChange={(n) => setNewSnowballAmount(Number(n))}
                  placeholder={`$${getSnowballAmount(payments).toFixed(2)}`}
                />
              </View>
              <Btn color="green" onPress={() => handleUpdateSnowball(newSnowballAmount)} text="Save" />
              <Spacer h={2} />
              <ActionButtonBar onBack={() => setShowEditSnowball(false)} />
            </ScrollView>
          </View>
        </Modal>
      )}

      {showDeletePayment && debtPendingDelete && (
        <Modal
          transparent
          animationType="fade"
          onRequestClose={() => {
            setShowDeletePayment(false);
            setDebtPendingDelete(null);
          }}
        >
          <View className="w-full h-full bg-my-black-dark/90 items-center justify-center p-4">
            <View className="w-full max-w-[24rem] justify-center items-center gap-3 bg-my-white-light border-2 border-my-red-dark rounded-md p-5">
              <MyText className="p-2 text-my-black-dark w-full text-center text-lg">
                Are you sure you want to delete "{debtPendingDelete.name}"?
              </MyText>
              <MyText className="text-xs text-my-black-light text-center mb-2">
                Removing this debt will not change your available budget.
              </MyText>
              <View className="gap-2 items-center justify-center w-full">
                <Btn text="Delete" color="gold" w="w-full" h="h-[3.25rem]" onPress={deleteBill} />
                <Btn
                  text="Go Back"
                  color="red"
                  w="w-full"
                  h="h-[3.25rem]"
                  onPress={() => {
                    setShowDeletePayment(false);
                    setDebtPendingDelete(null);
                  }}
                />
              </View>
            </View>
          </View>
        </Modal>
      )}

      {showPaymentForm && user && paymentToEdit && (
        <Modal onRequestClose={() => setShowPaymentForm(false)}>
          <PaymentForm
            paymentToEdit={paymentToEdit}
            user={user}
            handleBack={() => {
              setShowPaymentForm(false);
              setPaymentToEdit(null);
            }}
          />
        </Modal>
      )}

      <ExtraPaymentModal
        payment={extraPaymentTarget}
        onClose={() => setExtraPaymentTarget(null)}
        onPaymentUpdated={handlePaymentUpdated}
      />

      {/* Payoff Warning Modal */}
      {warningDebt && (
        <Modal transparent animationType="fade" onRequestClose={() => setPayoffWarningDebtId(null)}>
          <Pressable
            className="flex-1 bg-my-black-dark/80 items-center justify-center p-4"
            onPress={() => setPayoffWarningDebtId(null)}
          >
            <Pressable
              className="bg-my-white-light border-2 border-my-red-dark rounded-md p-5 w-full max-w-[24rem] items-center gap-3"
              onPress={() => {}}
            >
              <Entypo name="warning" size={28} color="#ad0241" />
              <MyText className="text-my-black-dark text-sm text-center">
                Payoff cannot be calculated for "{warningDebt.name}". Your minimum payment may be too low to cover interest — try
                increasing the payment amount.
              </MyText>
              <Btn color="red" text="Got it" w="w-full" h="h-[3.5rem]" onPress={() => setPayoffWarningDebtId(null)} />
            </Pressable>
          </Pressable>
        </Modal>
      )}

      {pendingPayoff && (
        <CongratsPaidOffModal
          // Remount on each payoff (including cascades) so the roll/target/surplus
          // choices don't carry stale state from the previous debt.
          key={pendingPayoff.paidOffPayment.id}
          debtName={pendingPayoff.paidOffPayment.name}
          freedUpAmount={pendingPayoff.paidOffPayment.amount ?? 0}
          remainder={pendingPayoff.remainder}
          candidates={payoffCandidates}
          defaultTargetId={payoffCandidates[0]?.id ?? null}
          onConfirm={handleConfirmPayoff}
          onDecline={handleDeclinePayoffRoll}
        />
      )}
    </Pressable>
  );
}
