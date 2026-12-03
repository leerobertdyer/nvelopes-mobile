import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { Nvelope } from "../../types";
import Btn from "../Buttons/Btn";
import MoneyInput from "../Payments/MoneyInput";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
import NvelopeHeader from "../Nvelopes/NvelopeHeader";
import Spacer from "../Spacer";

interface AddCashToEnvelopeFormProps {
  envelope: Nvelope;
  addCashToEnvelope: (amount: number) => Promise<void>;
  handleBack: () => void;
}

export default function AddCashToEnvelopeForm({ envelope, addCashToEnvelope, handleBack }: AddCashToEnvelopeFormProps) {
  const { totalSpendingBudget } = useDatabase();
  const [cashAmount, setCashAmount] = useState(0);

  return (
    <Modal onRequestClose={handleBack}>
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
            className={`${totalSpendingBudget - cashAmount < 0 ? "bg-my-red-dark" : "bg-my-green-dark"} w-[90%] rounded-md p-6`}
          >
            <MoneyInput id="add-cash-amount" label="" value={cashAmount} onChange={setCashAmount} placeholder="Amount" />
          </View>

          <View className="w-full items-center gap-2">
            <Btn
              text={cashAmount > 0 ? `Add $${cashAmount.toFixed(2)}` : "Add"}
              onPress={() => addCashToEnvelope(cashAmount)}
              color="green"
              disabled={cashAmount <= 0}
            />
            {totalSpendingBudget > 0 && (
              <Btn
                text={`Add all $${totalSpendingBudget.toFixed(2)}`}
                onPress={() => addCashToEnvelope(totalSpendingBudget)}
                color="gold"
              />
            )}
          </View>

          <Spacer h={2} />
          <NvelopeActionBtns
            n={envelope}
            onBack={() => {
              setCashAmount(0);
              handleBack();
            }}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}
