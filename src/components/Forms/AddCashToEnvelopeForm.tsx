import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { Nvelope } from "../../types";
import Btn from "../Buttons/Btn";
import MoneyInput from "../Payments/MoneyInput";
import { MyText } from "../MyText";

interface AddCashToEnvelopeFormProps {
  envelope: Nvelope;
  addCashToEnvelope: (amount: number) => Promise<void>;
  handleBack: () => void;
}

export default function AddCashToEnvelopeForm({
  envelope,
  addCashToEnvelope,
  handleBack,
}: AddCashToEnvelopeFormProps) {
  const { totalSpendingBudget } = useDatabase();
  const [cashAmount, setCashAmount] = useState(0);

  return (
    <Modal onRequestClose={handleBack}>
      <ScrollView className="w-full h-full bg-my-white-light" contentContainerClassName="items-center justify-center min-h-full">
        <View className={`${totalSpendingBudget - cashAmount < 0 ? "bg-my-red-dark" : "bg-my-green-dark "} h-fit w-full  p-4`}>
          <MyText className="text-my-white-base mb-2 text-center">Available Budget: ${totalSpendingBudget.toFixed(2)}</MyText>
          {cashAmount > 0 && (
            <MyText className="text-my-white-base mb-2 text-center">
              Remainder: ${(totalSpendingBudget - cashAmount).toFixed(2)}
            </MyText>
          )}
          <MyText className="p-2 text-my-white-light text-center">Add cash to</MyText>
          <MyText className="text-my-white-dark text-center mb-4">{envelope.name}</MyText>
          <MoneyInput id="add-cash-amount" label="" value={cashAmount} onChange={setCashAmount} placeholder="Amount" />
        </View>
        <View className="w-full items-center gap-2 mt-4">
          {cashAmount > 0 && <Btn text={`Add ${cashAmount}`} onPress={() => addCashToEnvelope(cashAmount)} color="green" />}
          {totalSpendingBudget > 0 && (
            <Btn
              text={`Add all $${totalSpendingBudget.toFixed(2)}`}
              onPress={() => {
                addCashToEnvelope(totalSpendingBudget);
              }}
              color="gold"
            />
          )}
          <Btn
            onPress={() => {
              setCashAmount(0);
              handleBack();
            }}
            color="red"
            text="Cancel"
          />
        </View>
      </ScrollView>
    </Modal>
  );
}
