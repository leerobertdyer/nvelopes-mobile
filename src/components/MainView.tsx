import { useEffect, useMemo, useRef, useState } from "react";
import { ViewContent, type Payment } from "../types";
import {
  addTransaction,
  editDatabaseWithTransaction,
  editPayments,
  editSnowballTargetPaymentId,
  editTotalSpendingBudget,
  resetAllNvelopes,
  updateBudgetStateAndDBB,
} from "../firebase/editData";
import firestore from "@react-native-firebase/firestore";
import {
  applyPayoffSurplusToTarget,
  createTransactionId,
  getRemainingDebtsForSnowball,
  getVirtualPaymentsForCurrentPeriod,
  pruneCompletedOneTimePayments,
  removeVirtualIdPortion,
  rollSnowballOnPayoff,
  type SurplusDisposition,
} from "../util/util";
import { roundDollars } from "../util/bankStyleMoney";
import Loading from "./Loading";
import { startOfDay } from "date-fns";
import AddIncomeForm from "./Forms/AddIncomeForm";
import { useDatabase } from "../context/DatabaseContext/useDatabase";
import { useAuth } from "../context/AuthContext/useAuth";
import { useBudget } from "../context/BudgetContext/useBudget";
import { Pressable, ScrollView, View } from "react-native";
import ConfirmOverlay from "./ConfirmOverlay";
import CongratsPaidOffModal from "./Payments/CongratsPaidOffModal";
import ExtraPaymentModal from "./Payments/ExtraPaymentModal";
import PaymentForm from "./Forms/PaymentForm";
import PaymentMap from "./Payments/PaymentMap";
import { MyText } from "./MyText";
import Btn from "./Buttons/Btn";
import Header from "./Nav/Header";
import Toast from "react-native-toast-message";
import { applyAmountToTotal, computeUpdatedPayment, getOriginalIdFromVirtualId, togglePaidDates } from "../util/paymentUtils";
import { SNOWBALL_PAYMENT_ID } from "../constants";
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

export default function MainView() {
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();

  const {
    totalSpendingBudget,
    setTotalSpendingBudget,
    envelopes,
    setEnvelopes,
    payDate,
    payPeriodInterval,
    snowballTargetPaymentId,
    setSnowballTargetPaymentId,
    payments,
    setPayments,
    isNewUser,
    setIsNewUser,
  } = useDatabase();
  const { transactions, isLoadingTransactions } = useTransactions();

  const [paymentToEdit, setPaymentToEdit] = useState<Payment | null>(null);
  const [showPaymentInputs, setShowPaymentInputs] = useState(false);
  const [showDeletePayment, setShowDeletePayment] = useState(false);
  const [extraPaymentTarget, setExtraPaymentTarget] = useState<Payment | null>(null);
  const hadDebtBalanceBeforeExtraRef = useRef(false);

  const [isAddingCash, setIsAddingCash] = useState(false);
  const [isSpendingCash, setIsSpendingCash] = useState(false);
  const [showBudgetWarning, setShowBudgetWarning] = useState(false);
  const [cashName, setCashName] = useState("");
  const [cashAmount, setCashAmount] = useState(0);
  const [loadingText, setLoadingText] = useState("");
  const [showLoading, setShowLoading] = useState(false);
  const [showClearEnvelopes, setShowClearNvelopes] = useState(false);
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

  useEffect(() => {
    if (!isNewUser || onboardingAutoShownRef.current) return;
    onboardingAutoShownRef.current = true;
    setShowOnboarding(true);
  }, [isNewUser]);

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

  // Only ever show current pay period's payments (derived, never full list)
  const paymentsThisPeriod = useMemo(() => {
    if (!payDate || !payments?.length || !payPeriodInterval) return [];
    const virtual = getVirtualPaymentsForCurrentPeriod(payments, payPeriodInterval, payDate);
    // Hide paid-off debts from main payment view (they appear on Debt page)
    return virtual.filter((p) => !(p.type === "DEBT" && p.total != null && p.total <= 0));
  }, [payments, payDate, payPeriodInterval]);

  function handleEditPayment(p: Payment) {
    setPaymentToEdit(p);
    setShowPaymentInputs(true);
  }

  function handleDeleteBill(p: Payment) {
    setPaymentToEdit(p);
    setShowDeletePayment(true);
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
    if (!snowballTargetPaymentId || !activeBudgetId || !user) return;

    const snowballPayment = payments.find((p) => p.id === SNOWBALL_PAYMENT_ID);
    const targetDebt = payments.find((p) => p.id === snowballTargetPaymentId);
    if (!snowballPayment || !targetDebt) return;

    const occurrenceDate = virtualPayment.dueDate.toDate();
    const occurrenceKey = startOfDay(occurrenceDate).getTime().toString();

    const updatedSnowball = togglePaidDates(snowballPayment, occurrenceDate);
    const updatedTarget = applyAmountToTotal(targetDebt, virtualPayment.amount, occurrenceKey);

    let updatedPayments: Payment[] = payments.map((p) => {
      if (p.id === SNOWBALL_PAYMENT_ID) return updatedSnowball;
      if (p.id === snowballTargetPaymentId) return updatedTarget;
      return p;
    });

    if (updatedTarget.total! <= 0) {
      const remainder = virtualPayment.amount - (targetDebt.total ?? 0);
      updatedPayments = await handleDebtPayoff(targetDebt, updatedPayments, remainder);
    }
    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "SNOWBALL",
        createdAt: firestore.Timestamp.now(),
        nvelopeOrPaymentId: virtualPayment.id,
        description: `Applied snowball to  "${targetDebt?.name}"`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => editPayments(updatedPayments, activeBudgetId!),
    });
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

  async function handleUpdatePaid(virtualPayment: Payment) {
    if (!user) return;
    const originalId = getOriginalIdFromVirtualId(virtualPayment.id);

    // Snowball payment routes to its own handler
    if (originalId === SNOWBALL_PAYMENT_ID) {
      await applySnowballToTarget(virtualPayment);
      return;
    }

    const originalPayment = payments.find((p) => p.id === originalId);
    if (!originalPayment) return;

    const updatedPayment = computeUpdatedPayment(originalPayment, virtualPayment);
    let updatedPayments: Payment[] = payments.map((p) => (p.id === originalId ? updatedPayment : p));

    // Is Debt Paid Off?
    const paidOffPayment = updatedPayments.find(
      (p) => p.id === originalId && p.type === "DEBT" && p.total != null && p.total <= 0,
    );
    if (paidOffPayment) {
      updatedPayments = await handleDebtPayoff(paidOffPayment, updatedPayments);
    }
    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "PAID",
        createdAt: firestore.Timestamp.now(),
        description: `Toggled "${updatedPayment?.name}" Paid/Unpaid `,
        nvelopeOrPaymentId: updatedPayment.id,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => editPayments(updatedPayments, activeBudgetId!),
    });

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

  async function handleResetEnvelopesAndPaid() {
    if (!activeBudgetId || !user) return;
    const paymentsMarkedPaid = payments.map((p) => {
      return { ...p, paidDates: [], paidAmounts: {} };
    });
    setPayments(paymentsMarkedPaid);
    setShowClearNvelopes(false);
    await resetAllNvelopes(envelopes, setEnvelopes, activeBudgetId);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "RESET",
        description: "Reset Nvelopes & Marked Payments as UNPAID",
        createdAt: firestore.Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => editPayments(paymentsMarkedPaid, activeBudgetId!),
    });
    Toast.show({ type: "success", text1: "Nvelopes and Payments reset" });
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
        amount: cashAmount,
        description: spending ? `Spent Cash Reason: ${cashName}` : `Added Cash: ${cashName}`,
        createdAt: firestore.Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => updateBudgetStateAndDBB(amountSpentOrAdded, activeBudgetId!, totalSpendingBudget, setTotalSpendingBudget),
    });
    resetState();
    Toast.show({ type: "success", text1: spending ? "Cash removed from budget" : "Cash added to budget" });
  }

  if (showClearEnvelopes) {
    return (
      <ConfirmOverlay variant="screen" borderClassName="border-my-black-dark">
        <MyText className="text-my-black-dark text-center text-lg font-bold">Clear nvelopes & payments?</MyText>
        <MyText className="text-my-black-dark text-center text-sm">
          Reset all nvelope amounts to <MyText className="font-bold">$0.00</MyText> and mark every payment{" "}
          <MyText className="font-bold">unpaid</MyText>. Your available budget total stays the same.
        </MyText>
        <View className="gap-2 items-center justify-center w-full mt-1">
          <Btn color="gold" w="w-full" h="h-[3.25rem]" text="Clear" onPress={handleResetEnvelopesAndPaid} />
          <Btn color="red" w="w-full" h="h-[3.25rem]" text="Go Back" onPress={() => setShowClearNvelopes(false)} />
        </View>
      </ConfirmOverlay>
    );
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
    return <PaymentForm paymentToEdit={paymentToEdit} user={user} handleBack={resetPaymentState} />;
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
        <View className="flex-1 min-h-0 w-full items-center">
          <DraxProvider>
            <ScrollView
              className="w-full flex-1"
              contentContainerClassName="grow items-center pb-4"
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
            >
            {content !== "DEBT" && content !== "SETTINGS" && (
              <>
                <Header
                  handleAddCash={() => setIsAddingCash(true)}
                  handleSpendCash={() => setIsSpendingCash(true)}
                />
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

            {content === "NVELOPES" ? (
              <NvelopesContainer />
            ) : content === "BILLS" ? (
              <PaymentMap
                paymentsThisPeriod={paymentsThisPeriod}
                handleUpdatePaid={handleUpdatePaid}
                handleEditBill={handleEditPayment}
                handleDeleteBill={handleDeleteBill}
                handleExtraPayment={handleExtraPayment}
              />
            ) : content === "DEBT" ? (
              <Debt />
            ) : content === "TRANSACTIONS" ? (
              <View className="px-4 pt-4 pb-2 w-full">
                {isLoadingTransactions ? (
                  <MyText className="text-center text-my-black-light text-sm">Loading transactions…</MyText>
                ) : (
                  <Transactions transactions={transactions} embedded />
                )}
              </View>
            ) : (
              content === "SETTINGS" && (
                <SettingsContent settingsTab={settingsTab} onSettingsTabChange={setSettingsTab} />
              )
            )}
            </ScrollView>
          </DraxProvider>
        </View>
        <View className="w-full shrink-0">
          {content === "BILLS" && (
            <View className="w-full items-center pt-2 pb-1 px-4 border-t-2 border-my-black-dark/15 bg-my-white-light">
              <Btn
                color="red"
                text="New Bill"
                h="h-[2.5rem]"
                onPress={() => {
                  setPaymentToEdit(null);
                  setShowPaymentInputs(true);
                }}
              />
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
    </>
  );
}
