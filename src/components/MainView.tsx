import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ViewContent, type Payment, type SnowballConfig } from "../types";
import {
  addTransaction,
  editDatabaseWithTransaction,
  editPayments,
  editSnowballConfig,
  editTotalSpendingBudget,
  updateBudgetStateAndDBB,
} from "../firebase/editData";
import firestore from "@react-native-firebase/firestore";
import {
  applyPayoffSurplusToTarget,
  createTransactionId,
  deriveIsPaid,
  getPayPeriodsInMonth,
  getRemainingDebtsForSnowball,
  getVirtualPaymentsForCurrentPeriod,
  pruneCompletedOneTimePayments,
  removeVirtualIdPortion,
  resolveEffectiveSnowballTargetId,
  shouldPromptSnowballSplit,
  toggleDateInList,
  type SurplusDisposition,
} from "../util/util";
import { roundDollars } from "../util/bankStyleMoney";
import Loading from "./Loading";
import { format, startOfDay } from "date-fns";
import AddIncomeForm from "./Forms/AddIncomeForm";
import { useDatabase } from "../context/DatabaseContext/useDatabase";
import { useAuth } from "../context/AuthContext/useAuth";
import { useBudget } from "../context/BudgetContext/useBudget";
import { InteractionManager, Pressable, ScrollView, View } from "react-native";
import ConfirmOverlay from "./ConfirmOverlay";
import CongratsPaidOffModal from "./Payments/CongratsPaidOffModal";
import ExtraPaymentModal from "./Payments/ExtraPaymentModal";
import EditSnowballModal, { type EditSnowballSaveResult } from "./Payments/EditSnowballModal";
import SplitSnowballPromptModal from "./Payments/SplitSnowballPromptModal";
import PaymentForm from "./Forms/PaymentForm";
import PaymentMap from "./Payments/PaymentMap";
import { MyText } from "./MyText";
import Btn from "./Buttons/Btn";
import Header from "./Nav/Header";
import Toast from "react-native-toast-message";
import { applyAmountToTotal, computeUpdatedPayment, getSnowballName, isSnowballPayment } from "../util/paymentUtils";
import { ONE_TIME, SNOWBALL_PAYMENT_ID } from "../constants";
import NvelopesContainer from "./Nvelopes/NvelopesContainer";
import { DraxProvider } from "react-native-drax";
import ContentSelector from "./ContentSelector";
import Debt from "../screens/Debt";
import { SettingsContent } from "../screens/Settings";
import type { SettingsTab } from "./SettingsTabBar";
import SpendCashForm from "./Forms/SpendCashForm";
import Spacer from "./Spacer";
import Transactions from "./Transactions/Transactions";
import { useTransactions } from "../context/TransactionContext/useTransactions";
import OnboardingModal from "./Onboarding/OnboardingModal";
import { editIsNewUser } from "../firebase/editData";
import { markOnboardingSeen } from "../util/onboardingStorage";
import { maybeRequestReviewForMilestone } from "../util/reviewPrompt";

export default function MainView() {
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();

  const {
    totalSpendingBudget,
    setTotalSpendingBudget,
    payDate,
    payPeriodInterval,
    snowballTargetPaymentId,
    setSnowballTargetPaymentId,
    snowball,
    setSnowball,
    snowballSplit,
    setSnowballSplit,
    snowballPaidDates,
    setSnowballPaidDates,
    payments,
    setPayments,
    isNewUser,
    setIsNewUser,
  } = useDatabase();
  const { transactions, isLoadingTransactions } = useTransactions();

  const snowballConfig: SnowballConfig = useMemo(
    () => ({ amount: snowball, targetPaymentId: snowballTargetPaymentId, split: snowballSplit, paidDates: snowballPaidDates }),
    [snowball, snowballTargetPaymentId, snowballSplit, snowballPaidDates],
  );

  const [paymentToEdit, setPaymentToEdit] = useState<Payment | null>(null);
  const [showPaymentInputs, setShowPaymentInputs] = useState(false);
  const [showDeletePayment, setShowDeletePayment] = useState(false);
  const [showEditSnowball, setShowEditSnowball] = useState(false);
  const [splitPromptState, setSplitPromptState] = useState<{ previousAmount: number; nextAmount: number } | null>(null);
  const [extraPaymentTarget, setExtraPaymentTarget] = useState<Payment | null>(null);
  const hadDebtBalanceBeforeExtraRef = useRef(false);

  const [isAddingNvelope, setIsAddingNvelope] = useState(false);
  const [isAddingCash, setIsAddingCash] = useState(false);
  const [isSpendingCash, setIsSpendingCash] = useState(false);
  const [showBudgetWarning, setShowBudgetWarning] = useState(false);
  const [cashName, setCashName] = useState("");
  const [cashAmount, setCashAmount] = useState(0);
  const [loadingText, setLoadingText] = useState("");
  const [showLoading, setShowLoading] = useState(false);
  const [dismissedDuePayments, setDismissedDuePayments] = useState<Set<string>>(new Set());
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("ACCOUNT");
  const [pendingPayoff, setPendingPayoff] = useState<{
    paidOffPayment: Payment;
    paymentsAtPayoff: Payment[];
    /** Amount the payment exceeded the debt's remaining balance by, still awaiting a disposition. */
    remainder: number;
  } | null>(null);
  const [content, setContent] = useState<ViewContent>("NVELOPES");
  const [showOnboarding, setShowOnboarding] = useState(false);
  const hasPrunedOneTimeRef = useRef<string | null>(null);
  const onboardingAutoShownRef = useRef(false);
  // Selector state updates urgently; the heavy tab body renders deferred so taps stay responsive.
  const deferredContent = useDeferredValue(content);
  const showHeader = deferredContent !== "DEBT" && deferredContent !== "SETTINGS";

  useEffect(() => {
    onboardingAutoShownRef.current = false;
    setShowOnboarding(false);
  }, [user?.uid, activeBudgetId]);

  useEffect(() => {
    if (!isNewUser) {
      setShowOnboarding(false);
      return;
    }
    if (!activeBudgetId || onboardingAutoShownRef.current) return;
    onboardingAutoShownRef.current = true;
    const task = InteractionManager.runAfterInteractions(() => {
      setShowOnboarding(true);
    });
    return () => task.cancel();
  }, [isNewUser, activeBudgetId]);

  async function handleOnboardingDismiss() {
    setShowOnboarding(false);
    if (!user) return;
    await markOnboardingSeen(user.uid);
    if (isNewUser && activeBudgetId) {
      await editIsNewUser(false, activeBudgetId);
      setIsNewUser(false);
    }
  }

  useEffect(() => {
    hasPrunedOneTimeRef.current = null;
  }, [activeBudgetId]);

  useEffect(() => {
    if (!activeBudgetId || !payDate || !payPeriodInterval || !payments.length) return;
    if (hasPrunedOneTimeRef.current === activeBudgetId) return;

    const pruned = pruneCompletedOneTimePayments(payments, payPeriodInterval, payDate);
    hasPrunedOneTimeRef.current = activeBudgetId;
    if (pruned.length === payments.length) return;

    setPayments(pruned);
    void editPayments(pruned, activeBudgetId);
  }, [activeBudgetId, payDate, payPeriodInterval, payments, setPayments]);

  // Only ever show current pay period's payments (derived, never full list). Still runs when
  // payments[] is empty but the snowball is > 0 so a split snowball row can appear on its own.
  const paymentsThisPeriod = useMemo(() => {
    if (!payDate || !payPeriodInterval || (!payments?.length && snowball <= 0)) return [];
    const virtual = getVirtualPaymentsForCurrentPeriod(payments, payPeriodInterval, payDate, snowballConfig);
    // Hide paid-off debts from main payment view (they appear on Debt page)
    return virtual.filter((p) => !(p.type === "DEBT" && p.total != null && p.total <= 0));
  }, [payments, payDate, payPeriodInterval, snowballConfig, snowball]);

  function handleEditPayment(p: Payment) {
    if (isSnowballPayment(p)) {
      setShowEditSnowball(true);
      return;
    }
    // Always edit the stored record, never a "This period" virtual occurrence - those can carry a
    // combined-mode snowball extra (or a divided SPLIT amount) baked into `amount` for display only,
    // and saving the form would otherwise overwrite the real stored amount with that inflated value.
    const stored = payments.find((sp) => sp.id === removeVirtualIdPortion(p));
    setPaymentToEdit(stored ?? p);
    setShowPaymentInputs(true);
  }

  function handleSnowballSaved({ previousAmount, nextAmount, splitTouched }: EditSnowballSaveResult) {
    if (!splitTouched && shouldPromptSnowballSplit({ payPeriodInterval, snowballSplit, previousAmount, nextAmount })) {
      setSplitPromptState({ previousAmount, nextAmount });
    }
  }

  function handleExtraPayment(p: Payment) {
    hadDebtBalanceBeforeExtraRef.current = p.type === "DEBT" && (p.total ?? 0) > 0;
    setExtraPaymentTarget(p);
  }

  function handleExtraPaymentUpdated(updated: Payment) {
    if (!hadDebtBalanceBeforeExtraRef.current || updated.type !== "DEBT" || (updated.total ?? 0) > 0) return;
    hadDebtBalanceBeforeExtraRef.current = false;
    const originalId = removeVirtualIdPortion(updated);
    const paymentsAtPayoff = payments.map((pay) => (removeVirtualIdPortion(pay) === originalId ? updated : pay));
    void handleDebtPayoff({ ...updated, id: originalId }, paymentsAtPayoff);
  }

  async function deleteBill() {
    if (!user || !paymentToEdit) return;
    const originalPaymentToEditId = removeVirtualIdPortion(paymentToEdit);
    const updatedPayments = payments.filter((p) => {
      const originalPId = removeVirtualIdPortion(p);
      return originalPId !== originalPaymentToEditId;
    });
    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "DELETE",
        createdAt: firestore.Timestamp.now(),
        nvelopeOrPaymentId: originalPaymentToEditId,
        description: `Deleted payment: "${paymentToEdit?.name}"`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => editPayments(updatedPayments, activeBudgetId!),
    });
    resetPaymentState();
    Toast.show({ type: "success", text1: "Payment deleted" });
  }

  function resetPaymentState() {
    setShowPaymentInputs(false);
    setPaymentToEdit(null);
  }

  async function applySnowballToTarget(virtualPayment: Payment) {
    if (!activeBudgetId || !user) return;

    const effectiveTargetId = resolveEffectiveSnowballTargetId(payments, snowballTargetPaymentId);
    const targetDebt = effectiveTargetId ? payments.find((p) => p.id === effectiveTargetId) : undefined;
    if (!targetDebt) return;

    const occurrenceDate = virtualPayment.dueDate.toDate();
    // Namespaced so it never collides with the target debt's own paidAmounts key on the same date.
    const occurrenceKey = `snowball-${startOfDay(occurrenceDate).getTime()}`;
    const wasAlreadyMarked = snowballPaidDates.some(
      (d) => startOfDay(d.toDate()).getTime() === startOfDay(occurrenceDate).getTime(),
    );
    const nowPaid = !wasAlreadyMarked;

    const nextSnowballPaidDates = toggleDateInList(snowballPaidDates, occurrenceDate);
    const updatedTarget = applyAmountToTotal(targetDebt, virtualPayment.amount, occurrenceKey);

    let updatedPayments: Payment[] = payments.map((p) => (p.id === targetDebt.id ? updatedTarget : p));

    let remainder = 0;
    if (updatedTarget.total! <= 0) {
      remainder = roundDollars(virtualPayment.amount - (targetDebt.total ?? 0));
      updatedPayments = await handleDebtPayoff(updatedTarget, updatedPayments, remainder);
    }
    setPayments(updatedPayments);
    setSnowballPaidDates(nextSnowballPaidDates);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "SNOWBALL",
        createdAt: firestore.Timestamp.now(),
        amount: virtualPayment.amount,
        nvelopeOrPaymentId: virtualPayment.id,
        description: `Applied $${virtualPayment.amount.toFixed(2)} snowball to "${targetDebt.name}"`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: async () => {
        await editPayments(updatedPayments, activeBudgetId);
        await editSnowballConfig(activeBudgetId, { paidDates: nextSnowballPaidDates });
      },
    });

    if (nowPaid) void maybeRequestReviewForMilestone();
  }

  // Persists the payoff itself. Does NOT touch the snowball or any remainder - both are deferred to the Congrats modal,
  // so the user can choose whether to roll, which debt to target next,
  // and what to do with any leftover from an overpayment instead of it happening silently.
  async function handleDebtPayoff(
    paidOffPayment: Payment,
    updatedPayments: Payment[],
    remainder: number = 0,
  ): Promise<Payment[]> {
    if (!user || !activeBudgetId) return updatedPayments;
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

    Toast.show({
      type: "success",
      text1: `${paidOffPayment.name} paid off!`,
    });

    setPendingPayoff({
      paidOffPayment,
      paymentsAtPayoff: updatedPayments,
      remainder,
    });
    return updatedPayments;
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
      const nextTarget = workingPayments.find((p) => p.id === targetId);
      const nextSnowball = roundDollars(snowball + (paidOffPayment.amount ?? 0));
      setSnowball(nextSnowball);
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
      await editSnowballConfig(activeBudgetId, { amount: nextSnowball, targetPaymentId: targetId });
      if (shouldPromptSnowballSplit({ payPeriodInterval, snowballSplit, previousAmount: snowball, nextAmount: nextSnowball })) {
        setSplitPromptState({ previousAmount: snowball, nextAmount: nextSnowball });
      }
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

  async function handleUpdatePaid(virtualPayment: Payment) {
    if (!user) return;
    const originalId = removeVirtualIdPortion(virtualPayment);

    // Snowball payment routes to its own handler
    if (originalId === SNOWBALL_PAYMENT_ID) {
      await applySnowballToTarget(virtualPayment);
      return;
    }

    const originalPayment = payments.find((p) => p.id === originalId);
    if (!originalPayment) return;

    const occurrenceDate = virtualPayment.dueDate.toDate();
    const nowPaid = !deriveIsPaid(originalPayment, occurrenceDate);
    const updatedPayment = computeUpdatedPayment(originalPayment, virtualPayment);
    const isOneTimeBill =
      originalPayment.type !== "DEBT" &&
      (originalPayment.type === "ONE_TIME" || originalPayment.interval === ONE_TIME);

    // Marking a one-time bill paid removes it entirely (confirmed via modal upstream) - the
    // Transactions log below is its only remaining record. One-time debts stay and flow through
    // the normal debt payoff/congrats path instead.
    let updatedPayments: Payment[] =
      isOneTimeBill && nowPaid
        ? payments.filter((p) => p.id !== originalId)
        : payments.map((p) => (p.id === originalId ? updatedPayment : p));

    // Is Debt Paid Off?
    const paidOffPayment = updatedPayments.find(
      (p) => p.id === originalId && p.type === "DEBT" && p.total != null && p.total <= 0,
    );
    if (paidOffPayment) {
      // virtualPayment.amount already includes any combined-mode snowball extra, so any excess
      // over the debt's remaining balance is overpayment surplus the Congrats modal should offer to roll/apply.
      const remainder = roundDollars(Math.max(0, virtualPayment.amount - (originalPayment.total ?? 0)));
      updatedPayments = await handleDebtPayoff(paidOffPayment, updatedPayments, remainder);
    }
    setPayments(updatedPayments);
    if (paidOffPayment) {
      // handleDebtPayoff already logged PAID_OFF for this tap; don't also log PAID.
      await editPayments(updatedPayments, activeBudgetId!);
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
        budgetId: activeBudgetId!,
        func: () => editPayments(updatedPayments, activeBudgetId!),
      });
    }

    if (nowPaid) void maybeRequestReviewForMilestone();

    return updatedPayment;
  }

  function resetState() {
    setCashAmount(0);
    setCashName("");
    setIsAddingCash(false);
    setShowBudgetWarning(false);
    setShowLoading(false);
    setLoadingText("");
  }

  async function editCash(spending: boolean) {
    if (cashAmount <= 0 || !user) return;
    setLoadingText(spending ? "Spending Cash..." : "Adding Cash...");
    setShowLoading(true);
    const amountSpentOrAdded = spending ? cashAmount * -1 : cashAmount;
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: spending ? "SPEND" : "CASH",
        amount: roundDollars(cashAmount),
        ...(cashName.trim() ? { note: cashName.trim() } : {}),
        description: `${spending ? "Spent" : "Added"} $${roundDollars(cashAmount).toFixed(2)} cash`,
        createdAt: firestore.Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => updateBudgetStateAndDBB(amountSpentOrAdded, activeBudgetId!, totalSpendingBudget, setTotalSpendingBudget),
    });
    resetState();
    Toast.show({ type: "success", text1: spending ? "Cash removed from budget" : "Cash added to budget" });
  }

  if (showDeletePayment && payDate && paymentToEdit) {
    return (
      <ConfirmOverlay variant="screen">
        <MyText className="text-my-black-dark w-full text-center text-lg">
          Are you sure you want to delete "{paymentToEdit.name}"?
        </MyText>
        <MyText className="text-xs text-my-black-light text-center">
          Removing this payment will not change your available budget.
        </MyText>
        <View className="gap-2 items-center justify-center w-full mt-1">
          <Btn
            text="Delete"
            color="gold"
            w="w-full"
            h="h-[3.25rem]"
            onPress={() => {
              deleteBill();
              setShowDeletePayment(false);
              resetPaymentState();
            }}
          />
          <Btn
            text="Go Back"
            color="red"
            w="w-full"
            h="h-[3.25rem]"
            onPress={() => {
              setShowDeletePayment(false);
              resetPaymentState();
            }}
          />
        </View>
      </ConfirmOverlay>
    );
  }

  if (showPaymentInputs && user) {
    return (
      <PaymentForm
        paymentToEdit={paymentToEdit}
        user={user}
        handleBack={resetPaymentState}
        onDelete={() => {
          setShowPaymentInputs(false);
          setShowDeletePayment(true);
        }}
        onExtraPayment={
          paymentToEdit
            ? () => {
                const stored = payments.find((p) => p.id === removeVirtualIdPortion(paymentToEdit)) ?? paymentToEdit;
                setShowPaymentInputs(false);
                handleExtraPayment(stored);
              }
            : undefined
        }
      />
    );
  }

  if (showBudgetWarning) {
    return (
      <ConfirmOverlay variant="screen" borderClassName="border-my-black-dark">
        <MyText className="text-my-black-dark text-center text-lg font-bold">Nothing left in your budget</MyText>
        <MyText className="text-my-black-dark text-center text-sm">
          Try moving money from another nvelope or add income first.
        </MyText>
        <Btn color="red" w="w-full" h="h-[3.25rem]" text="Go Back" onPress={() => setShowBudgetWarning(false)} />
      </ConfirmOverlay>
    );
  }

  if (isAddingCash) {
    return (
      <AddIncomeForm
        showLoading={showLoading}
        loadingText={loadingText}
        setIsAddingCash={setIsAddingCash}
        addCashToDb={editCash}
        cashAmount={cashAmount}
        setCashAmount={setCashAmount}
        cashName={cashName}
        setCashName={setCashName}
      />
    );
  }

  if (isSpendingCash) {
    return (
      <SpendCashForm
        showLoading={showLoading}
        loadingText={loadingText}
        setIsSpendingCash={setIsSpendingCash}
        spendCash={editCash}
        cashAmount={cashAmount}
        setCashAmount={setCashAmount}
        cashName={cashName}
        setCashName={setCashName}
      />
    );
  }

  return (
    <>
      <View className="w-full flex-1 bg-my-white-light">
        {showLoading && <Loading text={loadingText} />}
        {showHeader && (
          <View className="w-full shrink-0">
            <Header
              handleAddCash={() => setIsAddingCash(true)}
              handleSpendCash={() => setIsSpendingCash(true)}
            />
          </View>
        )}
        <View className="flex-1 min-h-0 w-full bg-whiteitems-center">
            <ScrollView
              className="w-full flex-1"
              contentContainerClassName="grow items-center pb-4"
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
            >
            {showHeader && (
              <>
                <Spacer h={2} />

                {!payDate && (
                  <Pressable
                    className="mb-4"
                    onPress={() => {
                      setSettingsTab("BUDGET");
                      setContent("SETTINGS");
                    }}
                  >
                    <MyText className="text-my-green-light underline text-center">Set your pay date in Settings</MyText>
                    <MyText className="text-sm text-my-white-light text-center">
                      to see your pay period in the header.
                    </MyText>
                  </Pressable>
                )}
              </>
            )}

            {deferredContent === "NVELOPES" ? (
              <DraxProvider>
                <NvelopesContainer isAdding={isAddingNvelope} onCloseAdd={() => setIsAddingNvelope(false)} />
              </DraxProvider>
            ) : deferredContent === "BILLS" ? (
              <PaymentMap
                paymentsThisPeriod={paymentsThisPeriod}
                handleUpdatePaid={handleUpdatePaid}
                handleEditBill={handleEditPayment}
              />
            ) : deferredContent === "DEBT" ? (
              <Debt />
            ) : deferredContent === "TRANSACTIONS" ? (
              <View className="px-4 pt-4 pb-2 w-full">
                {isLoadingTransactions ? (
                  <MyText className="text-center text-my-black-light text-sm">Loading transactions…</MyText>
                ) : (
                  <Transactions transactions={transactions} embedded />
                )}
              </View>
            ) : (
              deferredContent === "SETTINGS" && (
                <SettingsContent settingsTab={settingsTab} onSettingsTabChange={setSettingsTab} />
              )
            )}
            </ScrollView>
        </View>
        <View className="w-full shrink-0">
          {(content === "NVELOPES" || content === "BILLS") && (
            <View className="w-full items-center pt-2 pb-1 px-4 border-t-2 border-my-black-dark/15 bg-my-white-light">
              {content === "NVELOPES" ? (
                <Btn color="blue" text="New Nvelope" h="h-[2.5rem]" onPress={() => setIsAddingNvelope(true)} />
              ) : (
                <Btn
                  color="red"
                  text="New Bill"
                  h="h-[2.5rem]"
                  onPress={() => {
                    setPaymentToEdit(null);
                    setShowPaymentInputs(true);
                  }}
                />
              )}
            </View>
          )}
          <ContentSelector content={content} setContent={setContent} />
        </View>
      </View>
      <ExtraPaymentModal
        payment={extraPaymentTarget}
        onClose={() => setExtraPaymentTarget(null)}
        onPaymentUpdated={handleExtraPaymentUpdated}
      />
      <OnboardingModal visible={showOnboarding} onDismiss={handleOnboardingDismiss} />
      <EditSnowballModal
        visible={showEditSnowball}
        onClose={() => setShowEditSnowball(false)}
        onSaved={handleSnowballSaved}
      />
      {splitPromptState && payDate && (
        <SplitSnowballPromptModal
          visible
          monthlyAmount={splitPromptState.nextAmount}
          perPayPeriodAmount={roundDollars(splitPromptState.nextAmount / getPayPeriodsInMonth(payDate, payPeriodInterval))}
          targetName={
            getSnowballName(payments, resolveEffectiveSnowballTargetId(payments, snowballTargetPaymentId) ?? "")
          }
          onSplit={async () => {
            setSnowballSplit(true);
            setSplitPromptState(null);
            if (activeBudgetId) await editSnowballConfig(activeBudgetId, { split: true });
          }}
          onKeep={() => setSplitPromptState(null)}
        />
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
    </>
  );
}
