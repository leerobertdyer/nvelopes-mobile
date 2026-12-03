import { useState } from "react";
import MoneyInput from "./MoneyInput";
import { Modal, ScrollView, View } from "react-native";
import RadioBtn from "../Buttons/RadioBtn";
import { Picker } from "@react-native-picker/picker";
import Btn from "../Buttons/Btn";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { MyText } from "../MyText";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
import NvelopeHeader from "../Nvelopes/NvelopeHeader";
import Spacer from "../Spacer";

interface GiveAndTakeProps {
  envelope: Nvelope;
  handleBack: () => void;
  takeAndGive: (e: Nvelope, n: number) => Promise<void>;
  takeFromEnvelope: (n?: number) => Promise<void>;
}

export default function GiveAndTake({ envelope, handleBack, takeAndGive, takeFromEnvelope }: GiveAndTakeProps) {
  const [amountToGiveOrTake, setAmountToGiveOrTake] = useState(0);
  const [isGiving, setIsGiving] = useState<boolean>(false);
  const [envelopeToGiveTo, setEnvelopeToGiveTo] = useState<Nvelope | null>(null);
  const { envelopes } = useDatabase();

  const envelopeRemainder = envelope.total - envelope.spent;
  const otherEnvelopes = envelopes.filter((e) => e.id !== envelope.id);

  function handleClose() {
    setIsGiving(false);
    handleBack();
  }

  return (
    <Modal onRequestClose={handleClose}>
      <View className="flex-1 w-full bg-my-white-light">
        <NvelopeHeader
          envelope={envelope}
          subtitle={isGiving ? "Give to Nvelope" : "Take to Budget"}
          envelopeDelta={-amountToGiveOrTake}
          budgetDelta={!isGiving ? amountToGiveOrTake : 0}
          otherEnvelope={isGiving ? envelopeToGiveTo : null}
          otherEnvelopeDelta={isGiving && envelopeToGiveTo ? amountToGiveOrTake : 0}
        />

        <ScrollView
          className="flex-1 w-full"
          contentContainerClassName="flex-grow justify-center items-center px-4 pb-8 gap-4"
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-[95%] rounded-md items-center justify-center bg-my-black-base p-5 gap-3">
            <MyText className="text-my-white-light/70 text-xs">Amount to take</MyText>
            <MoneyInput id="amount" value={amountToGiveOrTake} onChange={setAmountToGiveOrTake} placeholder="Enter amount" />

            <MyText className="text-my-white-light mt-1">Where do you want to put the $$$?</MyText>
            <View className="flex-row items-start justify-center gap-2 py-2">
              <RadioBtn
                option={{ id: "give", label: "Another Nvelope" }}
                onSelect={() => setIsGiving(true)}
                selected={isGiving === true}
              />
              <RadioBtn
                option={{ id: "take", label: "Available Budget" }}
                onSelect={() => setIsGiving(false)}
                selected={isGiving === false}
              />
            </View>

            {isGiving && (
              <>
                <MyText className="text-my-white-light">Select nvelope to give to</MyText>
                <Picker
                  style={{
                    width: "90%",
                    backgroundColor: "#fff2d9",
                    borderRadius: 9,
                  }}
                  onValueChange={(id) => setEnvelopeToGiveTo(otherEnvelopes.find((e) => e.id === id) || null)}
                  selectedValue={envelopeToGiveTo?.id || ""}
                >
                  <Picker.Item enabled={false} value="" label="Select a nvelope" />
                  {otherEnvelopes.map((e) => (
                    <Picker.Item key={e.id} value={e.id} label={e.name} />
                  ))}
                </Picker>
              </>
            )}

            {isGiving && envelopeToGiveTo !== null ? (
              <View className="w-full items-center gap-2 mt-2">
                <Btn
                  onPress={() => takeAndGive(envelopeToGiveTo, amountToGiveOrTake)}
                  color="green"
                  text={amountToGiveOrTake > 0 ? `Give $${amountToGiveOrTake.toFixed(2)}` : "Give"}
                  disabled={amountToGiveOrTake <= 0}
                />
                <Btn
                  onPress={() => takeAndGive(envelopeToGiveTo, envelopeRemainder)}
                  color="gold"
                  text={`Give All $${envelopeRemainder.toFixed(2)}`}
                  disabled={envelopeRemainder <= 0}
                />
              </View>
            ) : (
              !isGiving && (
                <View className="w-full items-center gap-2 mt-2">
                  <Btn
                    onPress={() => takeFromEnvelope(amountToGiveOrTake)}
                    color="gold"
                    text={amountToGiveOrTake > 0 ? `Take $${amountToGiveOrTake.toFixed(2)}` : "Take"}
                    disabled={amountToGiveOrTake <= 0}
                  />
                  <Btn
                    onPress={() => takeFromEnvelope(envelopeRemainder)}
                    color="green"
                    text={`Take All $${envelopeRemainder.toFixed(2)}`}
                    disabled={envelopeRemainder <= 0}
                  />
                </View>
              )
            )}
          </View>

          <Spacer h={1} />
          <NvelopeActionBtns n={envelope} onBack={handleClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
