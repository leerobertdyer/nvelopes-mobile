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
import { editPayDate, editPayPeriodInterval } from "../../firebase/editData";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import firestore from "@react-native-firebase/firestore";
import PayPeriodIntervalChips from "./PayPeriodIntervalChips";
import PayDateAnchorEditor from "./PayDateAnchorEditor";
import type { PayPeriodInterval } from "../../constants";
import { PAY_PERIOD_INTERVALS } from "../../constants";

export interface BudgetSettingsFieldsProps {
  mode: "create" | "edit";
  intervalValue: Interval | null;
  onIntervalChange: (interval: Interval) => void;
  payDate: Date | null;
  onPayDateChange: (date: Date) => void;
  intervalLabel?: string;
  budgetMeta: BudgetMeta | null;
}

function isPayPeriodInterval(i: Interval | null): i is PayPeriodInterval {
  return i != null && (PAY_PERIOD_INTERVALS as readonly string[]).includes(i);
}

export default function BudgetSettingsFields({
  mode,
  intervalValue,
  onIntervalChange,
  payDate,
  onPayDateChange,
  intervalLabel,
  budgetMeta,
}: BudgetSettingsFieldsProps) {
  const { activeBudgetId, refetchBudgets } = useBudget();
  const { user } = useAuth();
  const { setPayDate, setPayPeriodInterval } = useDatabase();

  const [budgetNameInput, setBudgetNameInput] = useState(budgetMeta?.name ?? "");
  const [isSavingBudgetName, setIsSavingBudgetName] = useState(false);
  const [savingInterval, setSavingInterval] = useState(false);
  const [savingPayDate, setSavingPayDate] = useState(false);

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

  async function handleIntervalChip(i: PayPeriodInterval) {
    onIntervalChange(i);
    if (mode === "create") return;
    if (!user || !activeBudgetId) return;
    setSavingInterval(true);
    try {
      await editPayPeriodInterval(i, activeBudgetId);
      setPayPeriodInterval(i);
      await refetchBudgets();
      Toast.show({ type: "success", text1: "Pay period updated" });
    } catch {
      Toast.show({ type: "error", text1: "Failed to update pay period" });
    } finally {
      setSavingInterval(false);
    }
  }

  async function handlePayDateChange(date: Date) {
    onPayDateChange(date);
    if (mode === "create") return;
    if (!user || !activeBudgetId) return;
    setSavingPayDate(true);
    try {
      await editPayDate(date, activeBudgetId);
      setPayDate(firestore.Timestamp.fromDate(date));
      await refetchBudgets();
      Toast.show({ type: "success", text1: "Payday anchor updated" });
    } catch {
      Toast.show({ type: "error", text1: "Failed to update payday" });
    } finally {
      setSavingPayDate(false);
    }
  }

  const chipInterval = isPayPeriodInterval(intervalValue) ? intervalValue : null;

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
                onPress={handleSaveBudgetName}
                disabled={isSavingBudgetName || !budgetNameInput.trim() || budgetNameInput.trim() === budgetMeta.name}
              />
            )}
          </View>
        </View>
      )}

      <View className="gap-2">
        <MyText className="text-my-black-light text-xs">{intervalLabel ?? "Pay period"}</MyText>
        <PayPeriodIntervalChips
          value={chipInterval}
          onChange={handleIntervalChip}
          disabled={savingInterval}
        />
      </View>

      <View className="gap-2">
        <MyText className="text-my-black-light text-xs">Payday</MyText>
        {savingPayDate && (
          <MyText className="text-my-black-light text-xs italic">Saving…</MyText>
        )}
        <PayDateAnchorEditor
          interval={chipInterval ?? intervalValue}
          payDate={payDate}
          onChange={handlePayDateChange}
        />
      </View>
    </View>
  );
}