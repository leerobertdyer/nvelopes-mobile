import DateDropdownPicker from "./DateDropdownPicker";
import { BIWEEKLY, MONTHLY, ONE_TIME, SPLIT, WEEKLY, YEARLY } from "../../constants";
import type { Interval, Payment } from "../../types";
import { useMemo, useState } from "react";
import { editDatabaseWithTransaction, editPayments } from "../../firebase/editData";
import { createTransactionId, generateFreshPayment, removeVirtualIdPortion } from "../../util/util";
import { format } from "date-fns";
import PaymentTypeSelector from "./PaymentTypeSelector";
import PaymentScheduleSelector from "./PaymentScheduleSelector";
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
import { roundDollars } from "../../util/bankStyleMoney";

type User = FirebaseAuthTypes.User;
const { Timestamp } = firestore;

/** Step 1: what kind of payment. Step 2 (schedule) decides one-time vs recurring independently. */
type PaymentCategory = "BILL" | "DEBT";
type ScheduleOption = "ONE_TIME" | "RECURRING";

type WizardStep =
  | "type"
  | "schedule"
  | "name"
  | "amount"
  | "dueDate"
  | "total"
  | "originalTotal"
  | "interestRate"
  | "interval"
  | "review";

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

/** Legacy rows stored type: "ONE_TIME"; new rows always store BILL/DEBT with interval ONE_TIME instead. */
function getPaymentCategoryFromPayment(p: Payment): PaymentCategory {
  return p.type === "DEBT" ? "DEBT" : "BILL";
}

function getScheduleFromPayment(p: Payment): ScheduleOption {
  return p.type === "ONE_TIME" || p.interval === ONE_TIME ? "ONE_TIME" : "RECURRING";
}

function buildWizardSteps(
  paymentToEdit: Payment | null,
  selectedCategory: PaymentCategory | null,
  schedule: ScheduleOption | null,
  splitBillAcrossPayPeriods: boolean,
): WizardStep[] {
  if (!paymentToEdit) {
    if (!selectedCategory) return ["type"];
    if (selectedCategory !== "DEBT" && !schedule) return ["type", "schedule"];
  }

  const steps: WizardStep[] = [];
  if (!paymentToEdit) {
    steps.push("type");
    if (selectedCategory !== "DEBT") steps.push("schedule");
  }
  steps.push("name", "amount", "dueDate");
  if (selectedCategory === "DEBT") {
    steps.push("total", "originalTotal", "interestRate");
  }
  if (schedule === "RECURRING" && !(selectedCategory === "BILL" && splitBillAcrossPayPeriods)) {
    steps.push("interval");
  }
  steps.push("review");
  return steps;
}

/** Wizard save merges onto the stored payment so paidDates / paidAmounts are not dropped.
 * originalTotal comes from the edited form when provided (manual correction), otherwise
 * stays whatever was already stored - payments/extra-payments never touch this field. */
function mergeEditedPayment(stored: Payment, edits: Payment, storedId: string): Payment {
  const { id: _id, isInInterval: _virtual, ...editFields } = edits;
  return {
    ...stored,
    ...editFields,
    id: storedId,
    paidDates: stored.paidDates,
    paidAmounts: stored.paidAmounts,
    originalTotal: editFields.originalTotal ?? stored.originalTotal,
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

  const [selectedCategory, setSelectedCategory] = useState<PaymentCategory | null>(
    paymentToEdit ? getPaymentCategoryFromPayment(paymentToEdit) : null,
  );
  const [schedule, setSchedule] = useState<ScheduleOption | null>(paymentToEdit ? getScheduleFromPayment(paymentToEdit) : null);
  /** Once the user manually edits "Original total owed", stop auto-mirroring it from "Total owed". */
  const [originalTotalTouched, setOriginalTotalTouched] = useState(paymentToEdit?.originalTotal != null);

  const [splitBillAcrossPayPeriods, setSplitBillAcrossPayPeriods] = useState(
    paymentToEdit?.interval === SPLIT && paymentToEdit?.recurring === true,
  );

  const [currentStep, setCurrentStep] = useState<WizardStep>(paymentToEdit ? "review" : "type");
  const [returnToReview, setReturnToReview] = useState(false);

  const wizardSteps = useMemo(
    () => buildWizardSteps(paymentToEdit, selectedCategory, schedule, splitBillAcrossPayPeriods),
    [paymentToEdit, selectedCategory, schedule, splitBillAcrossPayPeriods],
  );

  const stepIndex = wizardSteps.indexOf(currentStep);
  const stepNumber = stepIndex >= 0 ? stepIndex + 1 : 1;
  const stepTotal = wizardSteps.length;

  function handleSelectCategory(category: PaymentCategory) {
    setSelectedCategory(category);
    setSchedule(category === "DEBT" ? "RECURRING" : null);
    setSplitBillAcrossPayPeriods(false);
    setOriginalTotalTouched(false);

    if (category === "BILL") {
      setInterestRateInput("");
      setNewPayment({
        ...newPayment,
        type: "BILL",
        interval: undefined,
        recurring: undefined,
        total: undefined,
        originalTotal: undefined,
        interestRate: undefined,
      });
    } else {
      setNewPayment({
        ...newPayment,
        type: "DEBT",
        interval: undefined,
        recurring: undefined,
      });
    }
    setReturnToReview(false);
    setCurrentStep(category === "DEBT" ? "name" : "schedule");
  }

  function handleSelectSchedule(next: ScheduleOption) {
    setSchedule(next);
    if (next === "ONE_TIME") {
      setSplitBillAcrossPayPeriods(false);
      setNewPayment((prev) => ({ ...prev, interval: ONE_TIME, recurring: undefined }));
    } else {
      setNewPayment((prev) => ({
        ...prev,
        interval: prev.interval === ONE_TIME ? undefined : prev.interval,
      }));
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
      // Fallback safety net - the wizard always fills this via the originalTotal step.
      updatedPayments = [...payments, { ...newPayment, originalTotal: newPayment.originalTotal ?? newPayment.total }];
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

  function getPaymentCategoryLabel(): string {
    switch (selectedCategory) {
      case "BILL":
        return "Bill";
      case "DEBT":
        return "Debt";
      default:
        return "";
    }
  }

  function getScheduleLabel(): string {
    if (schedule === "ONE_TIME") return "One-time";
    if (schedule === "RECURRING") return splitBillAcrossPayPeriods ? "Recurring (split across pay periods)" : "Recurring";
    return "—";
  }

  const canSave =
    !!selectedCategory &&
    newPayment.name.trim().length > 0 &&
    newPayment.amount > 0 &&
    !!newPayment.interval &&
    !!newPayment.dueDate &&
    (selectedCategory !== "DEBT" || ((newPayment.total ?? 0) > 0 && (newPayment.originalTotal ?? 0) > 0));

  function canProceed(step: WizardStep): boolean {
    switch (step) {
      case "schedule":
        return !!schedule;
      case "name":
        return newPayment.name.trim().length > 0;
      case "amount":
        return newPayment.amount > 0;
      case "dueDate":
        return true;
      case "total":
        return (newPayment.total ?? 0) > 0;
      case "originalTotal":
        return (newPayment.originalTotal ?? 0) > 0;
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
      case "schedule":
        return "One-time or recurring?";
      case "name":
        return "Name";
      case "amount":
        return "Amount";
      case "dueDate":
        return "Due date";
      case "total":
        return "Total owed";
      case "originalTotal":
        return "Original amount owed";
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

  const showStepProgress = currentStep !== "type" || !!selectedCategory;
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
            <PaymentTypeSelector onSelect={handleSelectCategory} />
          </View>
        )}

        {currentStep === "schedule" && (
          <View className="w-full max-w-md">
            <PaymentScheduleSelector onSelect={handleSelectSchedule} />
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
            {selectedCategory === "BILL" && schedule === "RECURRING" && payPeriodInterval !== ("MONTHLY" as Interval) && (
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
                setNewPayment((prev) => ({
                  ...prev,
                  total,
                  // Mirror into originalTotal until the user manually edits that step.
                  ...(!originalTotalTouched ? { originalTotal: total } : {}),
                }))
              }
              placeholder="Total remaining balance"
            />
          </View>
        )}

        {currentStep === "originalTotal" && (
          <View className="w-full max-w-md gap-3 items-center">
            <MoneyInput
              id="originalTotal"
              surface="light"
              label="Original amount owed"
              value={newPayment.originalTotal ?? newPayment.total ?? 0}
              onChange={(originalTotal) => {
                setOriginalTotalTouched(true);
                setNewPayment((prev) => ({ ...prev, originalTotal }));
              }}
              placeholder="Original balance when this debt started"
            />
            <MyText className="text-xs text-my-black-dark/70 text-center">
              Used to celebrate paying this off (e.g. &quot;Paid off $14,000 in debt!&quot;). Marking payments never changes this
              - edit it here only to correct it.
            </MyText>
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
            <MyText className="text-center w-full">Press any of the following to edit:</MyText>
            <View className="rounded-md border-2 border-my-black-dark overflow-hidden bg-white px-4">
              {!paymentToEdit && (
                <>
                  <ReviewRow label="Type" value={getPaymentCategoryLabel()} onPress={() => jumpToStep("type")} />
                  {selectedCategory !== "DEBT" && (
                    <ReviewRow label="Schedule" value={getScheduleLabel()} onPress={() => jumpToStep("schedule")} />
                  )}
                </>
              )}
              <ReviewRow label="Name" value={newPayment.name || "—"} onPress={() => jumpToStep("name")} />
              <ReviewRow label="Amount" value={`$${newPayment.amount.toFixed(2)}`} onPress={() => jumpToStep("amount")} />
              <ReviewRow
                label="Due date"
                value={format(newPayment.dueDate.toDate(), "MMM d, yyyy")}
                onPress={() => jumpToStep("dueDate")}
              />
              {selectedCategory === "DEBT" && (
                <>
                  <ReviewRow
                    label="Total owed"
                    value={`$${(newPayment.total ?? 0).toFixed(2)}`}
                    onPress={() => jumpToStep("total")}
                  />
                  <ReviewRow
                    label="Original total owed"
                    value={`$${roundDollars(newPayment.originalTotal ?? newPayment.total ?? 0).toFixed(2)}`}
                    onPress={() => jumpToStep("originalTotal")}
                  />
                  <ReviewRow
                    label="Interest rate"
                    value={newPayment.interestRate != null ? `${newPayment.interestRate}%` : "None"}
                    onPress={() => jumpToStep("interestRate")}
                  />
                </>
              )}
              {schedule === "RECURRING" && (
                <ReviewRow
                  label="Frequency"
                  value={intervalLabel(newPayment.interval)}
                  onPress={() => {
                    if (splitBillAcrossPayPeriods) jumpToStep("amount");
                    else jumpToStep("interval");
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

        {currentStep !== "type" && currentStep !== "schedule" && currentStep !== "review" && (
          <View className="w-full max-w-md items-center gap-3 mt-8">
            <Btn color="gold" text="Next" w="w-full" onPress={goNext} disabled={!canProceed(currentStep)} />
            {currentStep === "interestRate" && <Btn color="green" text="Skip interest rate" w="w-full" onPress={goNext} />}
            <Btn color="red" text="Back" w="w-full" onPress={goBack} />
          </View>
        )}

        {currentStep === "type" && (
          <View className="w-full max-w-md items-center gap-3 mt-8">
            <Btn color="red" text="Cancel" w="w-full" onPress={handleBack} />
          </View>
        )}

        {currentStep === "schedule" && (
          <View className="w-full max-w-md items-center gap-3 mt-8">
            <Btn color="red" text="Back" w="w-full" onPress={goBack} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}
