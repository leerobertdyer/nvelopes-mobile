import { useState } from "react";
import firestore from "@react-native-firebase/firestore";
import { addTransaction, editTotalSpendingBudget } from "../../firebase/editData";
import { createTransactionId } from "../../util/util";
import { roundDollars } from "../../util/bankStyleMoney";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import MoneyInput from "../Payments/MoneyInput";
import Btn from "../Buttons/Btn";
import { Modal, View } from "react-native";

interface IProps {
  handleBack: () => void;
}

export default function EditSpendingBudget({ handleBack }: IProps) {
  const { user } = useAuth();
  const { totalSpendingBudget, setTotalSpendingBudget } = useDatabase();
  const { activeBudgetId } = useBudget();

  const [cashAmount, setCashAmount] = useState(totalSpendingBudget);

  function resetState() {
    setCashAmount(0);
    handleBack();
  }

  async function manuallySetBudgetInDB() {
    if (!activeBudgetId) return;
    const rounded = roundDollars(cashAmount);
    await editTotalSpendingBudget(rounded, activeBudgetId);
    setTotalSpendingBudget(rounded);
    if (user && rounded !== roundDollars(totalSpendingBudget)) {
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "EDIT",
          createdAt: firestore.Timestamp.now(),
          amount: rounded,
          description: `Manually set available budget from $${roundDollars(totalSpendingBudget).toFixed(2)} to $${rounded.toFixed(2)}`,
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId,
      );
    }
    handleBack();
  }

  return (
    <Modal>
      <View className="w-full h-full items-center justify-center gap-2  bg-my-black-base">
        <View className="w-full h-fit items-center justify-center gap-2  bg-my-blue-dark py-8">
          <MoneyInput
            label="Manually Adjust Your Remaining Budget"
            id="newBudgetAmount"
            value={cashAmount}
            onChange={setCashAmount}
            placeholder="Amount"
            allowNegative
          />
          <Btn color="gold" text="Save" onPress={manuallySetBudgetInDB} />
          <Btn color="red" text="Go Back" onPress={resetState} />
        </View>
      </View>
    </Modal>
  );
}
