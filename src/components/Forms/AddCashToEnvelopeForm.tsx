import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { roundDollars } from "../../util/bankStyleMoney";
import { Nvelope } from "../../types";
import Btn from "../Buttons/Btn";
import Input from "../Input";
import MoneyInput from "../Payments/MoneyInput";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import NvelopeHeader from "../Nvelopes/NvelopeHeader";
import Spacer from "../Spacer";

interface AddCashToEnvelopeFormProps {
  envelope: Nvelope;
  addCashToEnvelope: (amount: number, note?: string) => Promise<void>;
  handleBack: () => void;
}

export default function AddCashToEnvelopeForm({ envelope, addCashToEnvelope, handleBack }: AddCashToEnvelopeFormProps) {
  const { totalSpendingBudget } = useDatabase();
  const [cashAmount, setCashAmount] = useState(0);
  const [note, setNote] = useState("");

  return (
    <View className="flex-1 w-full bg-my-white-light">
      <NvelopeHeader
        envelope={envelope}
        subtitle="Add Cash"
        envelopeDelta={cashAmount}
        budgetDelta={-cashAmount}
      />

      <ScrollView
        className="flex-1 w-full"
        contentContainerClassName="flex-grow justify-center items-center px-4 pb-8 gap-4"
        keyboardShouldPersistTaps="handled"
      >
        <View
          className={`${roundDollars(totalSpendingBudget - cashAmount) < 0 ? "bg-my-red-dark" : "bg-my-green-dark"} w-[90%] rounded-md p-6`}
        >
          <MoneyInput id="add-cash-amount" label="" value={cashAmount} onChange={setCashAmount} placeholder="Amount" />
        </View>

        <Input surface="light" placeholder="Source (optional)" value={note} onChange={setNote} />

        <View className="w-full items-center gap-2">
          <Btn
            text={cashAmount > 0 ? `Add $${cashAmount.toFixed(2)}` : "Add"}
            onPress={() => addCashToEnvelope(cashAmount, note)}
            color="green"
            disabled={cashAmount <= 0}
          />
          {totalSpendingBudget > 0 && (
            <Btn
              text={`Add all $${totalSpendingBudget.toFixed(2)}`}
              onPress={() => addCashToEnvelope(totalSpendingBudget, note)}
              color="gold"
            />
          )}
        </View>

        <Spacer h={2} />
        <ActionButtonBar
          n={envelope}
          onBack={() => {
            setCashAmount(0);
            handleBack();
          }}
        />
      </ScrollView>
    </View>
  );
}
