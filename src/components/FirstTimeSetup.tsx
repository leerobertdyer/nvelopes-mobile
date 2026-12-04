import { useState } from "react";
import { createFirstBudget, completeDemoWithDefaults } from "../firebase/budgets";
import { createUserProfile, editPayDate, editPayPeriodInterval } from "../firebase/editData";
import Header from "./Nav/Header";
import PayPeriodIntervalChips from "./Forms/PayPeriodIntervalChips";
import PayDateAnchorEditor from "./Forms/PayDateAnchorEditor";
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
import { buildAnchorDate, monthlyAnchorFromDayOfMonth } from "../util/payDateAnchor";
const { Timestamp } = firebase;

export default function FirstTimeSetup() {
  const { user } = useAuth();
  const { setActiveBudgetId, refetchBudgets } = useBudget();
  const { setPayDate, setPayPeriodInterval, setDocumentExists } = useDatabase();

  const [interval, setInterval] = useState<PayPeriodInterval | null>(MONTHLY);
  const [payAnchor, setPayAnchor] = useState<Date | null>(() => monthlyAnchorFromDayOfMonth(1));
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSkip() {
    if (!user) return;
    setIsSubmitting(true);
    await createUserProfile(user);
    const ok = await completeDemoWithDefaults(user);
    if (!ok) {
      Toast.show({ type: "error", text1: "Could not continue. Please try again" });
      setIsSubmitting(false);
      return;
    }
    const now = new Date();
    const defaultPayDate = new Date(now.getFullYear(), now.getMonth(), 1);
    setPayDate(Timestamp.fromDate(defaultPayDate));
    setPayPeriodInterval(MONTHLY);
    setDocumentExists(true);
    await refetchBudgets();
    setIsSubmitting(false);
    navigationRef.navigate("Home" as never);
  }

  async function handleSubmit() {
    if (!user || !interval || !payAnchor) {
      Toast.show({
        type: "error",
        text1: "Choose how often you’re paid and your usual payday.",
      });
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
    setActiveBudgetId(budgetId);
    setPayDate(Timestamp.fromDate(payAnchor));
    setPayPeriodInterval(interval);
    setDocumentExists(true);
    refetchBudgets();
    setIsSubmitting(false);
    navigationRef.navigate("Home" as never);
  }

  return (
    <ScrollView className="h-full w-full bg-my-black-dark text-my-white-light" keyboardShouldPersistTaps="handled">
      {user && (
        <Header handleAddCash={() => {}} handleSpendCash={() => {}} showBudgetSettings={() => {}} />
      )}
      <View className="items-center justify-center gap-5 p-6">
        <MyText className="text-center text-lg text-white">How often do you get paid?</MyText>
        <PayPeriodIntervalChips
          value={interval}
          onChange={(v) => {
            setInterval(v);
            const anchor = buildAnchorDate(v, {
              dayOfWeek: payAnchor?.getDay() ?? new Date().getDay(),
              biweeklyWeeksAgo: 0,
              dayOfMonth: payAnchor?.getDate() ?? 1,
            });
            if (anchor) setPayAnchor(anchor);
          }}
        />

        <MyText className="text-center text-lg text-white pt-2">When’s your usual payday?</MyText>
        <View className="w-full bg-my-white-dark/30 rounded-md p-4">
          <PayDateAnchorEditor
            theme="dark"
            interval={interval}
            payDate={payAnchor}
            onChange={setPayAnchor}
          />
        </View>

        <View className="gap-3 pt-4 w-full">
          <Btn
            color="green"
            text={isSubmitting ? "Setting up…" : "Continue"}
            onPress={handleSubmit}
            disabled={isSubmitting}
          />
          <Btn text="Skip for now" color="red" onPress={handleSkip} disabled={isSubmitting} />
        </View>
      </View>
    </ScrollView>
  );
}