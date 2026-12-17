import { useState } from "react";
import { createFirstBudget, completeDemoWithDefaults } from "../firebase/budgets";
import { createUserProfile, editPayDate, editPayPeriodInterval, updateUsername } from "../firebase/editData";
import Input from "./Input";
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
import { monthlyAnchorFromDayOfMonth } from "../util/payDateAnchor";
import { reportError } from "../util/errorLogger";
const { Timestamp } = firebase;

export default function FirstTimeSetup() {
  const { user, username, setUsername } = useAuth();
  const { noteBudgetCreated, refetchBudgets } = useBudget();
  const { setPayDate, setPayPeriodInterval, setDocumentExists, setIsNewUser } = useDatabase();

  const [interval, setInterval] = useState<PayPeriodInterval>(MONTHLY);
  const [payAnchor, setPayAnchor] = useState<Date>(() => monthlyAnchorFromDayOfMonth(1));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [displayName, setDisplayName] = useState(() => username ?? user?.displayName ?? "");

  async function saveDisplayNameIfProvided() {
    if (!user || !displayName.trim() || displayName.trim() === (username ?? "")) return;
    const ok = await updateUsername(user, displayName);
    if (ok) setUsername(displayName.trim());
  }

  async function handleSkip() {
    if (!user) return;
    setIsSubmitting(true);
    await createUserProfile(user);
    await saveDisplayNameIfProvided();
    const budgetId = await completeDemoWithDefaults(user);
    if (!budgetId) {
      Toast.show({ type: "error", text1: "Could not continue. Please try again" });
      setIsSubmitting(false);
      return;
    }
    noteBudgetCreated(budgetId, "Sample budget");
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    setPayDate(Timestamp.fromDate(monthStart));
    setPayPeriodInterval(MONTHLY);
    setDocumentExists(true);
    void refetchBudgets();
    setIsSubmitting(false);
  }

  function defaultBudgetName() {
    return user?.email ? `${user.email}'s Budget` : "My Budget";
  }

  async function handleSubmit() {
    if (!user || !interval || !payAnchor) {
      Toast.show({ type: "error", text1: "Choose your pay period and schedule." });
      return;
    }
    await createUserProfile(user);
    await saveDisplayNameIfProvided();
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
      reportError(e, { area: "onboarding", action: "firstTimeSetup" });
      Toast.show({ type: "error", text1: "Something went wrong. Please try again." });
      setIsSubmitting(false);
      return;
    }
    noteBudgetCreated(budgetId, defaultBudgetName());
    setPayDate(Timestamp.fromDate(payAnchor));
    setPayPeriodInterval(interval);
    setDocumentExists(true);
    setIsNewUser(true);
    void refetchBudgets();
    setIsSubmitting(false);
  }

  return (
    <View className="flex-1 w-full bg-my-white-light">
      <ScrollView
        className="flex-1"
        contentContainerClassName="items-center p-6 pb-4 flex-grow"
        keyboardShouldPersistTaps="handled"
      >
        <View className="w-full max-w-md rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
          <View className="bg-my-green-dark px-4 py-4">
            <MyText className="text-center text-lg font-bold text-my-white-light">Set up your budget</MyText>
            <MyText className="text-center text-sm text-my-white-light/90 mt-1">
              Or use sample budget and change these later in
            </MyText>
            <MyText className="text-center text-sm text-my-white-light/90 mt-1">Settings → Budget</MyText>
          </View>
          <View className="p-4 bg-my-white-light gap-4">
            <View className="gap-2 items-center">
              <MyText className="text-my-black-light text-xs text-center">Your name (optional, shown on transactions)</MyText>
              <Input surface="light" placeholder="e.g. Erin" value={displayName} onChange={setDisplayName} />
            </View>
            <PayPeriodSetupSection
              theme="light"
              interval={interval}
              onIntervalChange={setInterval}
              payDate={payAnchor}
              onPayDateChange={setPayAnchor}
            />
          </View>
        </View>
      </ScrollView>
      <View className="w-full items-center px-6 pb-6 pt-3 border-t-2 border-my-black-dark/15 bg-my-white-light">
        <View className="flex-row gap-3 w-full max-w-md">
          <View className="flex-1">
            <Btn color="red" w="w-full" h="h-[3.25rem]" text="Sample budget" onPress={handleSkip} disabled={isSubmitting} />
          </View>
          <View className="flex-1">
            <Btn
              color="green"
              w="w-full"
              h="h-[3.25rem]"
              text={isSubmitting ? "Setting up…" : "Continue"}
              onPress={handleSubmit}
              disabled={isSubmitting}
            />
          </View>
        </View>
      </View>
    </View>
  );
}
