import { BudgetMeta, Interval } from "../../types";
import { View } from "react-native";
import { MyText } from "../MyText";
import { useEffect, useState } from "react";
import Btn from "../Buttons/Btn";
import Input from "../Input";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { updateBudgetName } from "../../firebase/budgets";
import { useAuth } from "../../context/AuthContext/useAuth";
import Toast from "react-native-toast-message";
import { addTransaction, editPayDate, editPayPeriodInterval } from "../../firebase/editData";
import { createTransactionId } from "../../util/util";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import firestore from "@react-native-firebase/firestore";
import PayPeriodSetupSection from "./PayPeriodSetupSection";
import PayPeriodSummary from "./PayPeriodSummary";
import ChangePayScheduleModal from "./ChangePayScheduleModal";
import type { PayPeriodInterval } from "../../constants";
import { format, startOfDay } from "date-fns";

export interface BudgetSettingsFieldsProps {
  mode: "create" | "edit";
  intervalValue: Interval | null;
  onIntervalChange: (interval: Interval) => void;
  payDate: Date | null;
  onPayDateChange: (date: Date) => void;
  budgetMeta: BudgetMeta | null;
}

export default function BudgetSettingsFields({
  mode,
  intervalValue,
  onIntervalChange,
  payDate,
  onPayDateChange,
  budgetMeta,
}: BudgetSettingsFieldsProps) {
  const { activeBudgetId, refetchBudgets } = useBudget();
  const { user } = useAuth();
  const { setPayDate, setPayPeriodInterval } = useDatabase();

  const [budgetNameInput, setBudgetNameInput] = useState(budgetMeta?.name ?? "");
  const [isSavingBudgetName, setIsSavingBudgetName] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  useEffect(() => {
    if (budgetMeta?.name) setBudgetNameInput(budgetMeta.name);
  }, [budgetMeta?.name, budgetMeta?.id]);

  async function handleSaveBudgetName() {
    if (!user || !activeBudgetId || !budgetNameInput.trim()) return;
    if (mode === "create") return;
    setIsSavingBudgetName(true);
    try {
      const ok = await updateBudgetName(activeBudgetId, user.uid, budgetNameInput.trim());
      if (ok) {
        await refetchBudgets();
        Toast.show({ type: "success", text1: "Budget name updated" });
      } else {
        Toast.show({ type: "error", text1: "Failed to update budget name" });
      }
    } finally {
      setIsSavingBudgetName(false);
    }
  }

  async function handleSaveSchedule(interval: PayPeriodInterval, date: Date) {
    if (!user || !activeBudgetId) return;
    const nextDate = startOfDay(date);
    const prevDate = payDate ? startOfDay(payDate).getTime() : null;
    const dateChanged = prevDate !== nextDate.getTime();
    const intervalChanged = intervalValue !== interval;

    if (!intervalChanged && !dateChanged) return;

    if (intervalChanged) {
      await editPayPeriodInterval(interval, activeBudgetId);
      setPayPeriodInterval(interval);
      onIntervalChange(interval);
    }
    if (dateChanged) {
      await editPayDate(nextDate, activeBudgetId);
      setPayDate(firestore.Timestamp.fromDate(nextDate));
      onPayDateChange(nextDate);
    }
    await addTransaction(
      {
        id: createTransactionId(user),
        type: "EDIT",
        createdAt: firestore.Timestamp.now(),
        description: `Changed pay schedule to ${interval} starting ${format(nextDate, "MMM d, yyyy")}`,
        createdBy: user.email ?? user.uid,
      },
      activeBudgetId,
    );
    await refetchBudgets();
    Toast.show({ type: "success", text1: "Pay schedule updated" });
  }

  return (
    <View className="w-full gap-4">
      {budgetMeta && (
        <View className="gap-2">
          <MyText className="text-my-black-light text-xs">Budget name</MyText>
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <Input
                id="budget-name-inline"
                label=""
                placeholder="Budget name"
                value={budgetNameInput}
                onChange={(e) => setBudgetNameInput(e)}
              />
            </View>
            {mode === "edit" && (
              <Btn
                text="Save"
                color="green"
                h="h-[2.5rem]"
                w="w-fit"
                onPress={handleSaveBudgetName}
                disabled={isSavingBudgetName || !budgetNameInput.trim() || budgetNameInput.trim() === budgetMeta.name}
              />
            )}
          </View>
        </View>
      )}

      {mode === "edit" ? (
        <>
          <PayPeriodSummary
            interval={intervalValue}
            payDate={payDate}
            onChangeSchedule={() => setShowScheduleModal(true)}
          />
          <ChangePayScheduleModal
            visible={showScheduleModal}
            initialInterval={intervalValue}
            initialPayDate={payDate}
            onClose={() => setShowScheduleModal(false)}
            onSave={handleSaveSchedule}
          />
        </>
      ) : (
        <PayPeriodSetupSection
          interval={intervalValue}
          onIntervalChange={(i) => onIntervalChange(i)}
          payDate={payDate}
          onPayDateChange={onPayDateChange}
        />
      )}
    </View>
  );
}