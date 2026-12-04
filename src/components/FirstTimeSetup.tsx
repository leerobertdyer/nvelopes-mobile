import { useState } from "react";
import { createFirstBudget, completeDemoWithDefaults } from "../firebase/budgets";
import { createUserProfile, editPayDate, editPayPeriodInterval } from "../firebase/editData";
import PayPeriodSetupSection from "./Forms/PayPeriodSetupSection";
import { useAuth } from "../context/AuthContext/useAuth";
import { useDatabase } from "../context/DatabaseContext/useDatabase";
import { useBudget } from "../context/BudgetContext/useBudget";
import firebase from "@react-native-firebase/firestore";
import { ScrollView, View } from "react-native";
import { MyText } from "./MyText";
import Btn from "./Buttons/Btn";
import type { PayPeriodInterval } from "../constants";
import { MONTHLY } from "../constants";
import Toast from "react-native-toast-message";
import { navigationRef } from "../../App";
import { monthlyAnchorFromDayOfMonth } from "../util/payDateAnchor";
const { Timestamp } = firebase;

export default function FirstTimeSetup() {
  const { user } = useAuth();
  const { setActiveBudgetId, refetchBudgets } = useBudget();
  const { setPayDate, setPayPeriodInterval, setDocumentExists } = useDatabase();

  const [interval, setInterval] = useState<PayPeriodInterval>(MONTHLY);
  const [payAnchor, setPayAnchor] = useState<Date>(() => monthlyAnchorFromDayOfMonth(1));
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSkip() {
    if (!user) return;
    setIsSubmitting(true);
    await createUserProfile(user);
    const budgetId = await completeDemoWithDefaults(user);
    if (!budgetId) {
      Toast.show({ type: "error", text1: "Could not continue. Please try again" });
      setIsSubmitting(false);
      return;
    }
    await setActiveBudgetId(budgetId);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    setPayDate(Timestamp.fromDate(monthStart));
    setPayPeriodInterval(MONTHLY);
    setDocumentExists(true);
    await refetchBudgets();
    setIsSubmitting(false);
    navigationRef.navigate("Home" as never);
  }

  async function handleSubmit() {
    if (!user || !interval || !payAnchor) {
      Toast.show({ type: "error", text1: "Choose your pay period and schedule." });
      return;
    }
    await createUserProfile(user);
    setIsSubmitting(true);
    const budgetId = await createFirstBudget(user);
    if (!budgetId) {
      Toast.show({ type: "error", text1: "Could not create account. Please try again." });
      setIsSubmitting(false);
      return;
    }
    try {
      await editPayDate(payAnchor, budgetId);
      await editPayPeriodInterval(interval, budgetId);
    } catch (e) {
      console.error("FirstTimeSetup save failed:", e);
      Toast.show({ type: "error", text1: "Something went wrong. Please try again." });
      setIsSubmitting(false);
      return;
    }
    await setActiveBudgetId(budgetId);
    setPayDate(Timestamp.fromDate(payAnchor));
    setPayPeriodInterval(interval);
    setDocumentExists(true);
    await refetchBudgets();
    setIsSubmitting(false);
    navigationRef.navigate("Home" as never);
  }

  return (
    <ScrollView
      className="flex-1 w-full bg-my-white-light"
      contentContainerClassName="items-center p-6 pb-10"
      keyboardShouldPersistTaps="handled"
    >
      <View className="w-full max-w-md rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className="bg-my-green-dark px-4 py-5">
          <MyText className="text-center text-lg font-bold text-my-white-light">Set up your budget</MyText>
          <MyText className="text-center text-sm text-my-white-light/90 mt-1">
            Same options you’ll see later in Settings → Budget.
          </MyText>
        </View>
        <View className="p-4 bg-my-white-light">
          <PayPeriodSetupSection
            theme="light"
            interval={interval}
            onIntervalChange={setInterval}
            payDate={payAnchor}
            onPayDateChange={setPayAnchor}
          />
        </View>
      </View>
      <View className="gap-3 pt-6 w-full max-w-md">
        <Btn
          color="green"
          text={isSubmitting ? "Setting up…" : "Continue"}
          onPress={handleSubmit}
          disabled={isSubmitting}
        />
        <Btn color="red" text="Skip setup — load sample budget" onPress={handleSkip} disabled={isSubmitting} />
      </View>
    </ScrollView>
  );
}