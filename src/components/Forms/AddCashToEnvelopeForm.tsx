import { useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { Nvelope } from "../../types";
import Btn from "../Buttons/Btn";
import MoneyInput from "../Payments/MoneyInput";
import { MyText } from "../MyText";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
import Spacer from "../Spacer";

interface AddCashToEnvelopeFormProps {
  envelope: Nvelope;
  addCashToEnvelope: (amount: number) => Promise<void>;
  handleBack: () => void;
}

export default function AddCashToEnvelopeForm({ envelope, addCashToEnvelope, handleBack }: AddCashToEnvelopeFormProps) {
  const { totalSpendingBudget } = useDatabase();
  const [cashAmount, setCashAmount] = useState(0);
  const envelopeRemainder = envelope.total - envelope.spent;

  return (
    <Modal onRequestClose={handleBack}>
      <ScrollView className="w-full h-full bg-my-white-light" contentContainerClassName="items-center justify-center min-h-full">
        <View className="w-full gap-2 justify-center flex-row itmes-center bg-my-black-light mb-[8rem]">
          <MyText className="text-my-white-light">Remainder: </MyText>
          <MyText className={`${envelopeRemainder < 0 ? "text-my-red-dark" : "text-my-white-light"} text-center text-s`}>
            ${envelopeRemainder.toFixed(2)}
          </MyText>
        </View>
        <View className="flex-row items-center gap-2 mb-4">
          <MyText className="text-my-black-light">Add cash to</MyText>
          <MyText className="text-my-black-dark text-3xl underline">{envelope.name}</MyText>
        </View>
        <View className={`${totalSpendingBudget - cashAmount < 0 ? "bg-my-red-dark" : "bg-my-green-dark "} h-fit w-full  p-8`}>
          <MyText className="text-my-white-base mb-2 text-center">Available Budget: ${totalSpendingBudget.toFixed(2)}</MyText>
          {cashAmount > 0 && (
            <MyText className="text-my-white-base mb-2 text-center">
              Remainder: ${(totalSpendingBudget - cashAmount).toFixed(2)}
            </MyText>
          )}
          <MoneyInput id="add-cash-amount" label="" value={cashAmount} onChange={setCashAmount} placeholder="Amount" />
        </View>
        <View className="w-full items-center gap-2 mt-4">
          <Btn
            text={`Add ${cashAmount}`}
            onPress={() => addCashToEnvelope(cashAmount)}
            color="green"
            disabled={cashAmount <= 0}
          />
          {totalSpendingBudget > 0 && (
            <Btn
              text={`Add all $${totalSpendingBudget.toFixed(2)}`}
              onPress={() => {
                addCashToEnvelope(totalSpendingBudget);
              }}
              color="gold"
            />
          )}
          <Spacer h={4} />
          <NvelopeActionBtns
            n={envelope}
            onBack={() => {
              setCashAmount(0);
              handleBack();
            }}
          />
        </View>
      </ScrollView>
    </Modal>
  );
}
