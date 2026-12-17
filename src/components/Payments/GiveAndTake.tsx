import { useState } from "react";
import MoneyInput from "./MoneyInput";
import { Modal, ScrollView, View } from "react-native";
import RadioBtn from "../Buttons/RadioBtn";
import { Picker } from "@react-native-picker/picker";
import Btn from "../Buttons/Btn";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { MyText } from "../MyText";
import { roundDollars } from "../../util/bankStyleMoney";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import NvelopeHeader from "../Nvelopes/NvelopeHeader";
import Spacer from "../Spacer";
import ConfirmOverlay from "../ConfirmOverlay";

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
  const [pendingVaultWithdrawal, setPendingVaultWithdrawal] = useState<{ amount: number; run: () => void } | null>(
    null,
  );
  const { envelopes } = useDatabase();

  const envelopeRemainder = roundDollars(envelope.total - envelope.spent);
  // Hidden envelopes stay tucked away as "give" destinations unless unhidden; a vaulted
  // envelope (e.g. Emergency Fund) is still a fine place to stash money into.
  const otherEnvelopes = envelopes.filter((e) => e.id !== envelope.id && !e.hidden);

  function handleClose() {
    setIsGiving(false);
    handleBack();
  }

  // This envelope is the one being withdrawn FROM - gate it behind a confirmation when vaulted.
  function withdraw(amount: number, run: () => void) {
    if (envelope.vaulted) {
      setPendingVaultWithdrawal({ amount, run });
    } else {
      run();
    }
  }

  return (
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
                  onPress={() => withdraw(amountToGiveOrTake, () => takeAndGive(envelopeToGiveTo, amountToGiveOrTake))}
                  color="green"
                  text={amountToGiveOrTake > 0 ? `Give $${amountToGiveOrTake.toFixed(2)}` : "Give"}
                  disabled={amountToGiveOrTake <= 0}
                />
                <Btn
                  onPress={() => withdraw(envelopeRemainder, () => takeAndGive(envelopeToGiveTo, envelopeRemainder))}
                  color="gold"
                  text={`Give All $${envelopeRemainder.toFixed(2)}`}
                  disabled={envelopeRemainder <= 0}
                />
              </View>
            ) : (
              !isGiving && (
                <View className="w-full items-center gap-2 mt-2">
                  <Btn
                    onPress={() => withdraw(amountToGiveOrTake, () => takeFromEnvelope(amountToGiveOrTake))}
                    color="gold"
                    text={amountToGiveOrTake > 0 ? `Take $${amountToGiveOrTake.toFixed(2)}` : "Take"}
                    disabled={amountToGiveOrTake <= 0}
                  />
                  <Btn
                    onPress={() => withdraw(envelopeRemainder, () => takeFromEnvelope(envelopeRemainder))}
                    color="green"
                    text={`Take All $${envelopeRemainder.toFixed(2)}`}
                    disabled={envelopeRemainder <= 0}
                  />
                </View>
              )
            )}
          </View>

          <Spacer h={1} />
          <ActionButtonBar n={envelope} onBack={handleClose} />
        </ScrollView>

        {pendingVaultWithdrawal && (
          <Modal transparent animationType="fade" onRequestClose={() => setPendingVaultWithdrawal(null)}>
            <ConfirmOverlay borderClassName="border-my-blue-dark">
              <MyText className="text-my-black-dark text-center text-lg font-bold">Withdraw from protected vault?</MyText>
              <MyText className="text-my-black-dark text-center text-sm">
                &quot;{envelope.name}&quot; is a protected vault envelope. Withdraw ${pendingVaultWithdrawal.amount.toFixed(2)}?
              </MyText>
              <View className="gap-2 items-center justify-center w-full mt-1">
                <Btn
                  color="gold"
                  w="w-full"
                  h="h-[3.25rem]"
                  text="Withdraw"
                  onPress={() => {
                    pendingVaultWithdrawal.run();
                    setPendingVaultWithdrawal(null);
                  }}
                />
                <Btn color="red" w="w-full" h="h-[3.25rem]" text="Cancel" onPress={() => setPendingVaultWithdrawal(null)} />
              </View>
            </ConfirmOverlay>
          </Modal>
        )}
    </View>
  );
}
