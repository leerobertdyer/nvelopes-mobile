import DateDropdownPicker from "./DateDropdownPicker";
import { BIWEEKLY, MONTHLY, ONE_TIME, SPLIT, WEEKLY, YEARLY } from "../../constants";
import type { Interval, Payment, PaymentTypeOption } from "../../types";
import { useMemo, useState } from "react";
import { editDatabaseWithTransaction, editPayments } from "../../firebase/editData";
import { createTransactionId, generateFreshPayment, removeVirtualIdPortion } from "../../util/util";
import { format } from "date-fns";
import PaymentTypeSelector from "./PaymentTypeSelector";
import { Pressable, ScrollView, View } from "react-native";
import Input from "../Input";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import MoneyInput from "../Payments/MoneyInput";
import Btn from "../Buttons/Btn";
import { Picker } from "@react-native-picker/picker";
import { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { MyText } from "../MyText";
import firestore from "@react-native-firebase/firestore";
import Toast from "react-native-toast-message";

type User = FirebaseAuthTypes.User;
const { Timestamp } = firestore;

type WizardStep = "type" | "name" | "amount" | "dueDate" | "total" | "interestRate" | "interval" | "review";

interface IPaymentForm {
  paymentToEdit: Payment | null;
  user: User;
  handleBack: () => void;
  /** Called when a payment is updated in place (e.g. Pay extra on a debt). Optional. */
  onPaymentUpdated?: (payment: Payment) => void;
  /** Only shown (as a link under Cancel) when editing an existing payment. */
  onDelete?: () => void;
  /** Only shown, for debts with a remaining balance, when editing. */
  onExtraPayment?: () => void;
}

function getPaymentTypeFromPayment(p: Payment): PaymentTypeOption {
  if (p.type === "DEBT") return "DEBT";
  if (p.type === "ONE_TIME" || p.interval === ONE_TIME) return "ONE_TIME";
  return "BILL";
}

function buildWizardSteps(
  paymentToEdit: Payment | null,
  selectedPaymentType: PaymentTypeOption | null,
  splitBillAcrossPayPeriods: boolean,
): WizardStep[] {
  if (!selectedPaymentType && !paymentToEdit) return ["type"];

  const steps: WizardStep[] = [];
  if (!paymentToEdit) steps.push("type");
  steps.push("name", "amount", "dueDate");
  if (selectedPaymentType === "DEBT") {
    steps.push("total", "interestRate", "interval");
  } else if (selectedPaymentType === "BILL" && !splitBillAcrossPayPeriods) {
    steps.push("interval");
  }
  // ONE_TIME: name → amount → dueDate → review only
  steps.push("review");
  return steps;
}

/** Wizard save merges onto the stored payment so paidDates / paidAmounts / originalTotal are not dropped. */
function mergeEditedPayment(stored: Payment, edits: Payment, storedId: string): Payment {
  const { id: _id, isInInterval: _virtual, ...editFields } = edits;
  return {
    ...stored,
    ...editFields,
    id: storedId,
    paidDates: stored.paidDates,
    paidAmounts: stored.paidAmounts,
    originalTotal: stored.originalTotal,
  };
}

function intervalLabel(interval: Interval | undefined): string {
  switch (interval) {
    case MONTHLY:
      return "Monthly";
    case WEEKLY:
      return "Weekly";
    case BIWEEKLY:
      return "Bi-Weekly";
    case YEARLY:
      return "Yearly";
    case SPLIT:
      return "Split across pay periods";
    case ONE_TIME:
      return "One time";
    default:
      return "—";
  }
}

interface ReviewRowProps {
  label: string;
  value: string;
  onPress: () => void;
}

function ReviewRow({ label, value, onPress }: ReviewRowProps) {
  return (
    <Pressable onPress={onPress} className="w-full flex-row justify-between items-center py-3 border-b border-my-black-dark/20">
      <MyText className="text-my-black-dark/70">{label}</MyText>
      <MyText className="text-my-black-dark font-bold text-right flex-shrink ml-4">{value}</MyText>
    </Pressable>
  );
}

export default function PaymentForm({
  paymentToEdit,
  user,
  handleBack,
  onPaymentUpdated,
  onDelete,
  onExtraPayment,
}: IPaymentForm) {
  const { activeBudgetId } = useBudget();
  const { payPeriodInterval, payments, setPayments } = useDatabase();

  const [dueDateValue, setDueDateValue] = useState<Date>(paymentToEdit?.dueDate.toDate() ?? new Date());
  const [newPayment, setNewPayment] = useState<Payment>(paymentToEdit ?? generateFreshPayment());
  const [interestRateInput, setInterestRateInput] = useState<string>(
    paymentToEdit?.interestRate != null ? String(paymentToEdit.interestRate) : "",
  );

  const [selectedPaymentType, setSelectedPaymentType] = useState<PaymentTypeOption | null>(
    paymentToEdit ? getPaymentTypeFromPayment(paymentToEdit) : null,
  );

  const [splitBillAcrossPayPeriods, setSplitBillAcrossPayPeriods] = useState(
    paymentToEdit?.interval === SPLIT && paymentToEdit?.recurring === true,
  );

  const [currentStep, setCurrentStep] = useState<WizardStep>(paymentToEdit ? "review" : "type");
  const [returnToReview, setReturnToReview] = useState(false);

  const wizardSteps = useMemo(
    () => buildWizardSteps(paymentToEdit, selectedPaymentType, splitBillAcrossPayPeriods),
    [paymentToEdit, selectedPaymentType, splitBillAcrossPayPeriods],
  );

  const stepIndex = wizardSteps.indexOf(currentStep);
  const stepNumber = stepIndex >= 0 ? stepIndex + 1 : 1;
  const stepTotal = wizardSteps.length;

  function handleSelectPaymentType(type: "BILL" | "DEBT" | "ONE_TIME") {
    setSelectedPaymentType(type);
    setSplitBillAcrossPayPeriods(false);

    switch (type) {
      case "BILL":
        setInterestRateInput("");
        setNewPayment({
          ...newPayment,
          type: "BILL",
          interval: undefined,
          recurring: undefined,
          total: undefined,
          interestRate: undefined,
        });
        break;
      case "DEBT":
        setNewPayment({
          ...newPayment,
          type: "DEBT",
          interval: undefined,
          recurring: undefined,
        });
        break;
      case "ONE_TIME":
        setInterestRateInput("");
        setNewPayment({
          ...newPayment,
          type: "ONE_TIME",
          interval: ONE_TIME,
          recurring: undefined,
          total: undefined,
          interestRate: undefined,
        });
        break;
    }
    setReturnToReview(false);
    setCurrentStep("name");
  }

  function handleToggleSplitBill(enabled: boolean) {
    setSplitBillAcrossPayPeriods(enabled);
    if (enabled) {
      setNewPayment({
        ...newPayment,
        interval: SPLIT,
        recurring: true,
      });
    } else {
      setNewPayment({
        ...newPayment,
        interval: undefined,
        recurring: undefined,
      });
    }
  }

  function handleSetNewInterval(i: Interval) {
    setNewPayment({
      ...newPayment,
      interval: i,
      recurring: undefined,
    });
  }

  function handleDueDateChange(localDate: Date) {
    setDueDateValue(localDate);
    setNewPayment((prev) => ({
      ...prev,
      dueDate: Timestamp.fromDate(localDate),
    }));
  }

  function jumpToStep(step: WizardStep) {
    setReturnToReview(currentStep === "review");
    setCurrentStep(step);
  }

  function goNext() {
    if (returnToReview) {
      setCurrentStep("review");
      setReturnToReview(false);
      return;
    }
    const idx = wizardSteps.indexOf(currentStep);
    if (idx >= 0 && idx < wizardSteps.length - 1) {
      setCurrentStep(wizardSteps[idx + 1]);
    }
  }

  function goBack() {
    if (returnToReview) {
      setCurrentStep("review");
      setReturnToReview(false);
      return;
    }
    const idx = wizardSteps.indexOf(currentStep);
    if (idx <= 0) {
      handleBack();
      return;
    }
    setCurrentStep(wizardSteps[idx - 1]);
  }

  async function editPayment() {
    if (!user || !newPayment || !paymentToEdit || !activeBudgetId) return;
    const originalPaymentToEditId = removeVirtualIdPortion(paymentToEdit);
    const stored = payments.find((p) => p.id === originalPaymentToEditId);
    if (!stored) return;

    const merged = mergeEditedPayment(stored, newPayment, originalPaymentToEditId);
    const updatedPayments = payments.map((p) => (p.id === originalPaymentToEditId ? merged : p));

    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "EDIT",
        createdAt: Timestamp.now(),
        amount: merged.amount,
        description: `Edited "${merged.name}"`,
        nvelopeOrPaymentId: merged.id,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(updatedPayments, activeBudgetId),
    });
    onPaymentUpdated?.(merged);
    Toast.show({ type: "success", text1: "Payment updated" });
    handleBack();
  }

  async function addPayment() {
    if (!user || !newPayment || !activeBudgetId) return;
    if (payments.some((p) => p.id === newPayment.id)) {
      Toast.show({ type: "error", text1: "Payment name already exists" });
      return;
    }
    let updatedPayments: Payment[] = [];
    if (newPayment.type === "DEBT") {
      updatedPayments = [...payments, { ...newPayment, originalTotal: newPayment.total }];
    } else {
      updatedPayments = [...payments, newPayment];
    }
    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "NEW",
        createdAt: Timestamp.now(),
        amount: newPayment.amount,
        description: `Added new payment "${newPayment.name}" ($${newPayment.amount.toFixed(2)})`,
        nvelopeOrPaymentId: newPayment.id,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(updatedPayments, activeBudgetId),
    });
    Toast.show({ type: "success", text1: "Payment added" });
    handleBack();
  }

  async function handleSavePayment() {
    if (paymentToEdit) await editPayment();
    else await addPayment();
  }

  function getPaymentTypeLabel(): string {
    switch (selectedPaymentType) {
      case "BILL":
        return splitBillAcrossPayPeriods ? "Bill (split)" : "Bill";
      case "DEBT":
        return "Debt";
      case "ONE_TIME":
        return "One-time bill";
      default:
        return "";
    }
  }

  const canSave =
    selectedPaymentType && newPayment.name.trim() && newPayment.amount > 0 && newPayment.interval && newPayment.dueDate;

  function canProceed(step: WizardStep): boolean {
    switch (step) {
      case "name":
        return newPayment.name.trim().length > 0;
      case "amount":
        return newPayment.amount > 0;
      case "dueDate":
        return true;
      case "total":
        return (newPayment.total ?? 0) > 0;
      case "interestRate":
        return true;
      case "interval":
        return !!newPayment.interval;
      case "review":
        return !!canSave;
      default:
        return false;
    }
  }

  function stepTitle(step: WizardStep): string {
    switch (step) {
      case "type":
        return "Payment type";
      case "name":
        return "Name";
      case "amount":
        return "Amount";
      case "dueDate":
        return "Due date";
      case "total":
        return "Total owed";
      case "interestRate":
        return "Interest rate";
      case "interval":
        return "Frequency";
      case "review":
        return "Review";
      default:
        return "";
    }
  }

  const showStepProgress = currentStep !== "type" || !!selectedPaymentType;
  const headerTitle = paymentToEdit ? "Edit Payment" : "Add Payment";

  return (
    <View className="flex-1 w-full bg-my-white-light">
      <View className="bg-my-green-dark w-full px-4 py-6 items-center">
        <MyText className="text-my-white-light text-2xl font-bold">{headerTitle}</MyText>
        {showStepProgress && currentStep !== "review" && (
          <MyText className="text-my-white-light/90 mt-1">
            Step {stepNumber} of {stepTotal} — {stepTitle(currentStep)}
          </MyText>
        )}
        {currentStep === "review" && <MyText className="text-my-white-light/90 mt-1">Review & save</MyText>}
      </View>

      <ScrollView
        className="flex-1 w-full"
        contentContainerClassName="flex-grow justify-center items-center px-4 py-6"
        keyboardShouldPersistTaps="handled"
      >
        {currentStep === "type" && (
          <View className="w-full max-w-md">
            <PaymentTypeSelector onSelect={handleSelectPaymentType} />
          </View>
        )}

        {currentStep === "name" && (
          <View className="w-full max-w-md gap-4">
            <MyText className="text-center text-my-black-dark">What is this payment called?</MyText>
            <Input
              id="name"
              surface="light"
              value={newPayment.name}
              placeholder="Enter payment name"
              onChange={(e) =>
                setNewPayment({
                  ...newPayment,
                  name: e.toLowerCase(),
                })
              }
            />
          </View>
        )}

        {currentStep === "amount" && (
          <View className="w-full max-w-md gap-4 items-center">
            <MoneyInput
              id="amount"
              surface="light"
              label="Payment amount"
              value={newPayment.amount ?? 0}
              onChange={(amount) => {
                setNewPayment({
                  ...newPayment,
                  amount,
                });
              }}
              placeholder="Payment amount"
            />
            {selectedPaymentType === "BILL" && payPeriodInterval !== ("MONTHLY" as Interval) && (
              <View className="flex-row items-center gap-3 w-full justify-center">
                <MyText className="text-sm text-my-black-dark">Split across pay periods</MyText>
                <Pressable
                  className={`w-5 h-5 rounded-sm border-2 border-my-black-dark ${splitBillAcrossPayPeriods ? "bg-my-black-dark" : "bg-white"}`}
                  onPress={() => handleToggleSplitBill(!splitBillAcrossPayPeriods)}
                />
              </View>
            )}
            {splitBillAcrossPayPeriods && (
              <MyText className="text-xs text-my-black-dark/70 text-center">
                This monthly amount will be split across your pay periods
              </MyText>
            )}
          </View>
        )}

        {currentStep === "dueDate" && (
          <View className="w-full max-w-md gap-3 items-center">
            <MyText className="text-my-black-dark">When is it due?</MyText>
            <View className="rounded-md border-2 border-my-black-dark bg-white p-2 w-full">
              <DateDropdownPicker value={dueDateValue} onChange={handleDueDateChange} yearWindow={{ past: 1, future: 2 }} />
            </View>
          </View>
        )}

        {currentStep === "total" && (
          <View className="w-full max-w-md">
            <MoneyInput
              id="total"
              surface="light"
              label="Total owed"
              value={newPayment.total ?? 0}
              onChange={(total) =>
                setNewPayment({
                  ...newPayment,
                  total,
                })
              }
              placeholder="Total remaining balance"
            />
          </View>
        )}

        {currentStep === "interestRate" && (
          <View className="w-full max-w-md gap-3 items-center">
            <MyText className="text-my-black-dark text-center">Annual interest rate (optional)</MyText>
            <Input
              id="interestRate"
              surface="light"
              numeric
              value={interestRateInput}
              onChange={(text) => {
                if (text === "") {
                  setInterestRateInput("");
                  setNewPayment((prev) => ({ ...prev, interestRate: undefined }));
                  return;
                }
                if (!/^\d*\.?\d*$/.test(text)) return;
                const num = Number(text);
                if (!isNaN(num) && (num < 0 || num > 100)) return;
                setInterestRateInput(text);
                setNewPayment((prev) => ({
                  ...prev,
                  interestRate: text === "." ? undefined : num,
                }));
              }}
              placeholder="e.g. 5.5"
            />
          </View>
        )}

        {currentStep === "interval" && (
          <View className="w-full max-w-md gap-3 items-center">
            <MyText className="text-my-black-dark">How often is this payment due?</MyText>
            <View className="w-full rounded-md border-2 border-my-black-dark bg-white overflow-hidden">
            <Picker
              selectedValue={newPayment.interval || ""}
              onValueChange={(e) => handleSetNewInterval(e.toUpperCase() as Interval)}
              style={{
                width: "100%",
                backgroundColor: "#ffffff",
              }}
            >
              <Picker.Item value="" enabled={false} label="-- Select frequency --" />
              <Picker.Item value={MONTHLY} label="Monthly" />
              <Picker.Item value={WEEKLY} label="Weekly" />
              <Picker.Item value={BIWEEKLY} label="Bi-Weekly" />
              <Picker.Item value={YEARLY} label="Yearly" />
            </Picker>
            </View>
          </View>
        )}

        {currentStep === "review" && (
          <View className="w-full max-w-md gap-4">
            <View className="rounded-md border-2 border-my-black-dark overflow-hidden bg-white px-4">
              {!paymentToEdit && (
                <ReviewRow label="Type" value={getPaymentTypeLabel()} onPress={() => jumpToStep("type")} />
              )}
              <ReviewRow label="Name" value={newPayment.name || "—"} onPress={() => jumpToStep("name")} />
              <ReviewRow label="Amount" value={`$${newPayment.amount.toFixed(2)}`} onPress={() => jumpToStep("amount")} />
              <ReviewRow
                label="Due date"
                value={format(newPayment.dueDate.toDate(), "MMM d, yyyy")}
                onPress={() => jumpToStep("dueDate")}
              />
              {selectedPaymentType === "DEBT" && (
                <>
                  <ReviewRow
                    label="Total owed"
                    value={`$${(newPayment.total ?? 0).toFixed(2)}`}
                    onPress={() => jumpToStep("total")}
                  />
                  <ReviewRow
                    label="Interest rate"
                    value={newPayment.interestRate != null ? `${newPayment.interestRate}%` : "None"}
                    onPress={() => jumpToStep("interestRate")}
                  />
                </>
              )}
              {selectedPaymentType !== "ONE_TIME" && (
                <ReviewRow
                  label="Frequency"
                  value={intervalLabel(newPayment.interval)}
                  onPress={() => {
                    if (splitBillAcrossPayPeriods) jumpToStep("amount");
                    else if (selectedPaymentType === "DEBT" || selectedPaymentType === "BILL") jumpToStep("interval");
                  }}
                />
              )}
            </View>

            <View className="gap-3 items-center w-full">
              <Btn color="gold" text="Save" w="w-full" onPress={handleSavePayment} disabled={!canSave} />
              {paymentToEdit?.type === "DEBT" && (paymentToEdit.total ?? 0) > 0 && onExtraPayment && (
                <Btn color="blue" text="Make extra payment" w="w-full" onPress={onExtraPayment} />
              )}
              <Btn color="red" text="Cancel" w="w-full" onPress={handleBack} />
              {paymentToEdit && onDelete && (
                <Pressable onPress={onDelete} hitSlop={8} className="py-2">
                  <MyText className="text-my-red-dark underline text-sm">Delete this payment</MyText>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {currentStep !== "type" && currentStep !== "review" && (
          <View className="w-full max-w-md items-center gap-3 mt-8">
            <Btn color="gold" text="Next" w="w-full" onPress={goNext} disabled={!canProceed(currentStep)} />
            {currentStep === "interestRate" && (
              <Btn color="green" text="Skip interest rate" w="w-full" onPress={goNext} />
            )}
            <Btn color="red" text="Back" w="w-full" onPress={goBack} />
          </View>
        )}

        {currentStep === "type" && (
          <View className="w-full max-w-md items-center gap-3 mt-8">
            <Btn color="red" text="Cancel" w="w-full" onPress={handleBack} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}