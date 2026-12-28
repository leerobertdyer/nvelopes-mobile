import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import firestore from "@react-native-firebase/firestore";
import Toast from "react-native-toast-message";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { editDatabaseWithTransaction, editSnowballConfig } from "../../firebase/editData";
import { createTransactionId, getPayPeriodsInMonth } from "../../util/util";
import { roundDollars } from "../../util/bankStyleMoney";
import { MONTHLY } from "../../constants";
import MoneyInput from "./MoneyInput";
import Btn from "../Buttons/Btn";
import Spacer from "../Spacer";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import { MyText } from "../MyText";

export interface EditSnowballSaveResult {
  previousAmount: number;
  nextAmount: number;
  /** True if the user manually toggled split this session, regardless of the final value. */
  splitTouched: boolean;
}

interface EditSnowballModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (result: EditSnowballSaveResult) => void;
}

/** Edits the monthly snowball amount and (for non-monthly pay periods) whether it's split across pay periods. */
export default function EditSnowballModal({ visible, onClose, onSaved }: EditSnowballModalProps) {
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();
  const { snowball, snowballSplit, payPeriodInterval, payDate, setSnowball, setSnowballSplit, setSnowballPaidDates } =
    useDatabase();

  const [amount, setAmount] = useState(snowball);
  const [splitEnabled, setSplitEnabled] = useState(snowballSplit);

  useEffect(() => {
    if (visible) {
      setAmount(snowball);
      setSplitEnabled(snowballSplit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const canSplit = payPeriodInterval !== MONTHLY && amount > 0 && !!payDate;
  const perPayPeriodPreview = canSplit && payDate ? roundDollars(amount / getPayPeriodsInMonth(payDate, payPeriodInterval)) : 0;

  async function handleSave() {
    if (!user || !activeBudgetId) return;
    const previousAmount = snowball;
    const nextAmount = roundDollars(amount);
    const nextSplit = nextAmount > 0 ? splitEnabled : false;
    const splitTouched = splitEnabled !== snowballSplit;

    setSnowball(nextAmount);
    setSnowballSplit(nextSplit);
    if (nextAmount <= 0) setSnowballPaidDates([]);

    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "SNOWBALL",
        createdAt: firestore.Timestamp.now(),
        amount: nextAmount,
        description: `Manually set snowball to $${nextAmount.toFixed(2)}`,
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () =>
        editSnowballConfig(activeBudgetId, {
          amount: nextAmount,
          split: nextSplit,
          ...(nextAmount <= 0 ? { paidDates: [] } : {}),
        }),
    });
    Toast.show({ type: "success", text1: "Snowball updated" });
    onSaved?.({ previousAmount, nextAmount, splitTouched });
    onClose();
  }

  return (
    <Modal visible={visible} onRequestClose={onClose}>
      <View className="flex-1 w-full bg-my-white-light">
        <View className="w-full items-center mt-[4rem] p-4 gap-1 bg-my-white-dark/70">
          <MyText className="text-my-black-dark text-center text-3xl">❄️ Snowball</MyText>
          <MyText className="text-my-black-light text-xs uppercase">Monthly Extra Payment</MyText>
        </View>
        <View className="w-full bg-my-black-light px-4 py-2.5 items-center">
          <MyText className="text-my-white-light/70 text-xs">Current Snowball</MyText>
          <MyText className="text-my-green-light text-base font-bold">${snowball.toFixed(2)}</MyText>
        </View>

        <ScrollView
          className="flex-1 w-full"
          contentContainerClassName="flex-grow justify-center items-center px-4 pb-8 gap-4"
          keyboardShouldPersistTaps="handled"
        >
          <View className="bg-my-blue-dark w-[90%] rounded-md p-6">
            <MoneyInput
              id="editSnowballAmount"
              label=""
              value={amount}
              onChange={(n) => setAmount(Number(n))}
              placeholder={`$${snowball.toFixed(2)}`}
            />
          </View>

          {canSplit && (
            <Pressable
              onPress={() => setSplitEnabled((prev) => !prev)}
              className="flex-row items-center gap-3 w-[90%] justify-center"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: splitEnabled }}
            >
              <View
                className={`w-5 h-5 rounded-sm border-2 border-my-black-dark ${splitEnabled ? "bg-my-black-dark" : "bg-white"}`}
              />
              <MyText className="text-sm text-my-black-dark text-center flex-shrink">
                Split across pay periods (${perPayPeriodPreview.toFixed(2)} / paycheck)
              </MyText>
            </Pressable>
          )}

          <Btn color="green" onPress={handleSave} text="Save" />
          <Spacer h={2} />
          <ActionButtonBar onBack={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
