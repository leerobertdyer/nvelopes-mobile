import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import Entypo from "@expo/vector-icons/Entypo";
import firestore from "@react-native-firebase/firestore";
import { format, parse } from "date-fns";
import Toast from "react-native-toast-message";
import { reportError } from "../util/errorLogger";
import { maybeRequestReviewForMilestone } from "../util/reviewPrompt";
import Loading from "../components/Loading";
import CongratsPaidOffModal from "../components/Payments/CongratsPaidOffModal";
import ExtraPaymentModal from "../components/Payments/ExtraPaymentModal";
import ActionButtonBar from "../components/Buttons/ActionButtonBar";
import PaymentRowActions from "../components/Payments/PaymentRowActions";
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
      placeholder="APR"
      accessibilityLabel={`APR for ${d.name}`}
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
  const [extraMonthly, setExtraMonthly] = useState(0);
  const [showEditSnowball, setShowEditSnowball] = useState(false);
  const [showSnowballTarget, setShowSnowballTarget] = useState(false);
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

  const { activeDebts, debts, paidOffDebts } = useMemo(() => {
    const active: Payment[] = [];
    const paidOff: Payment[] = [];

    for (const p of payments) {
      if (p.type !== "DEBT" || isSnowballPayment(p)) continue;
      if (p.total != null && p.total <= 0) {
        paidOff.push(p);
      } else {
        active.push(p);
      }
    }

    return {
      activeDebts: [...active].sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity)),
      debts: active.filter(debtHasAllValues),
      paidOffDebts: paidOff,
    };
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
    () => activeDebts.filter((d) => (d.total ?? 0) > 0 && debtHasAllValues(d)),
    [activeDebts],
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
        amount: roundDollars(n),
        description: `Manually set snowball to $${n.toFixed(2)}`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(newPayments, activeBudgetId),
    });
    setShowEditSnowball(false);
    Toast.show({ type: "success", text1: "Snowball updated" });
  }

  async function saveDebtInformation(d: Payment) {
    if (!user || !activeBudgetId) return;
    const nextPayments = payments.map((p) => (p.id === d.id ? d : p));
    setPayments(nextPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "EDIT",
        createdAt: firestore.Timestamp.now(),
        amount: d.amount,
        description: `Edited "${d.name}"`,
        nvelopeOrPaymentId: d.id,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(nextPayments, activeBudgetId),
    });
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
      reportError(error, { area: "payments", action: "handleSnowballTargetChange" });
      Toast.show({
        type: "error",
        text1: "Failed to update snowball target",
      });
    }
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

    const occurrenceDate = virtualPayment.dueDate.toDate();
    const nowPaid = !deriveIsPaid(originalPayment, occurrenceDate);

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
      setPendingPayoff({
        paidOffPayment,
        paymentsAtPayoff: updatedPayments,
        remainder: 0,
      });
    }

    setPayments(updatedPayments);
    if (paidOffPayment) {
      // PAID_OFF was already logged above for this tap; don't also log PAID.
      await editPayments(updatedPayments, activeBudgetId);
    } else {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "PAID",
          createdAt: firestore.Timestamp.now(),
          amount: virtualPayment.amount,
          description: `Marked "${updatedPayment.name}" ${nowPaid ? "paid" : "unpaid"} for ${format(occurrenceDate, "MMM d")} ($${virtualPayment.amount.toFixed(2)})`,
          nvelopeOrPaymentId: updatedPayment.id,
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId,
        func: () => editPayments(updatedPayments, activeBudgetId),
      });
    }

    if (nowPaid) void maybeRequestReviewForMilestone();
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

  const paidOffTotal = paidOffDebts.reduce<number | null>(
    (total, d) => (d.originalTotal == null ? total : (total ?? 0) + d.originalTotal),
    null,
  );
  const hasMissingOriginalTotals = paidOffDebts.some((d) => d.originalTotal == null);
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
              {extraMonthly > 0 ? `Snowball (+$${extraMonthly.toFixed(2)}/mo)` : "With Snowball"}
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
                <Picker.Item key={d.id} value={d.id} label={`${d.name} - $${(d.total ?? 0).toFixed(2)}`} />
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
      {activeDebts.length > 0 ? (
        <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
          <View className="bg-my-blue-dark px-4 py-2 flex-row items-center">
            <MyText className="flex-1 text-my-white-light text-xs font-bold">Debt</MyText>
            <MyText className="w-10 shrink-0 text-my-white-light text-xs font-bold text-center">APR</MyText>
            <MyText className="w-16 shrink-0 text-my-white-light text-xs font-bold text-right">Remaining</MyText>
            <View className="w-[5.75rem] shrink-0" />
          </View>

          {activeDebts.map((d) => {
            if (!debtHasAllValues(d)) {
              return (
                <View
                  key={d.id}
                  className="flex-row items-center px-4 py-3 border-t border-my-black-dark/20 bg-my-red-light/40"
                >
                  <Pressable
                    className="flex-1 pr-2"
                    onPress={() => openDebtForm(d)}
                    accessibilityRole="button"
                    accessibilityHint="Edit missing debt information"
                  >
                    <MyText numberOfLines={1} className="text-sm font-bold text-my-black-dark underline">
                      {d.name}
                    </MyText>
                  </Pressable>
                  <View className="w-10 shrink-0 items-center">
                    {d.interestRate != null ? (
                      <MyText className="text-sm text-my-black-light">{d.interestRate}%</MyText>
                    ) : (
                      <InterestRateInput d={d} onSave={(debt, rate) => saveDebtInformation({ ...debt, interestRate: rate })} />
                    )}
                  </View>
                  <MyText className="w-16 shrink-0 text-right text-sm font-bold text-my-red-dark">
                    {d.total != null ? `$${d.total.toFixed(2)}` : "—"}
                  </MyText>
                  <View className="w-[5.75rem] shrink-0" />
                </View>
              );
            }

            const cannotPayOff = d.paymentsLeft == null || d.payOffDate == null;
            const isTarget = d.id === effectiveSnowballTargetId;
            const isPaid = deriveIsPaid(resolvePaymentForPaidToggle(d, paymentsThisPeriod));
            return (
              <View
                key={d.id}
                className={`flex-row items-center px-4 py-3 border-t border-my-black-dark/20 ${
                  isTarget ? "bg-my-blue-light/30" : "bg-my-white-dark/40"
                }`}
              >
                <View className="flex-1 min-w-0 pr-2">
                  <MyText numberOfLines={1} className="text-sm font-bold text-my-black-dark">
                    {isTarget ? `❄️ ${d.name}` : d.name}
                  </MyText>
                  {cannotPayOff ? (
                    <Pressable onPress={() => setPayoffWarningDebtId(d.id)} accessibilityRole="button" hitSlop={8}>
                      <MyText className="text-xs text-my-red-dark underline">Payoff unavailable</MyText>
                    </Pressable>
                  ) : (
                    <MyText className="text-[11px] text-my-black-light">Payoff: {d.payOffDate}</MyText>
                  )}
                </View>

                <MyText className="w-10 shrink-0 text-center text-sm text-my-black-light">
                  {d.interestRate != null ? `${d.interestRate}%` : "—"}
                </MyText>

                <MyText className="w-16 shrink-0 text-right text-sm font-bold text-my-red-dark">
                  ${(d.total ?? 0).toFixed(2)}
                </MyText>

                <PaymentRowActions
                  name={d.name}
                  isPaid={isPaid}
                  onTogglePaid={() => handleTogglePaid(d)}
                  onEdit={() => openDebtForm(d)}
                />
              </View>
            );
          })}
        </View>
      ) : (
        <View className="w-full rounded-md border-2 border-my-green-dark bg-my-green-light/20 p-4 items-center">
          <MyText className="text-my-green-dark font-bold">No active debts!</MyText>
        </View>
      )}

      {/* Paid Off Debts Card */}
      {paidOffDebts.length > 0 && (
        <View className="w-full rounded-md border-2 border-my-green-dark overflow-hidden bg-white">
          <View className="bg-my-green-dark px-4 py-2 flex-row items-center justify-between">
            <MyText className="text-my-white-light text-base font-bold">Paid Off</MyText>
            {paidOffTotal != null && (
              <MyText className="text-my-white-dark text-sm font-bold">
                {hasMissingOriginalTotals ? "Known total" : "Total"}: ${paidOffTotal.toFixed(2)}
              </MyText>
            )}
          </View>
          {paidOffDebts.map((d) => (
            <View
              key={d.id}
              className="flex-row items-center justify-between px-4 py-2.5 border-t border-my-green-dark/20 bg-my-green-light/15"
            >
              <MyText numberOfLines={1} className="text-my-black-dark flex-1 pr-2">
                {d.name}
              </MyText>
              <MyText className="text-my-green-dark font-bold">
                {d.originalTotal != null ? `$${d.originalTotal.toFixed(2)}` : "—"}
              </MyText>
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
            onDelete={() => {
              setShowPaymentForm(false);
              handleDeleteBill(paymentToEdit);
            }}
            onExtraPayment={() => {
              setShowPaymentForm(false);
              handleExtraPayment(paymentToEdit);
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
          originalTotal={pendingPayoff.paidOffPayment.originalTotal}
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
