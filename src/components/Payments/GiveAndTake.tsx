import { useState } from "react";
import MoneyInput from "./MoneyInput";
import { Modal, ScrollView, View } from "react-native";
import RadioBtn from "../Buttons/RadioBtn";
import { Picker } from "@react-native-picker/picker";
import Btn from "../Buttons/Btn";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { MyText } from "../MyText";
import { useAuth } from "../../context/AuthContext/useAuth";
import { addTransaction, editDatabaseWithTransaction, editEnvelopes, editTotalSpendingBudget } from "../../firebase/editData";
import { createTransactionId } from "../../util/util";
import firestore from "@react-native-firebase/firestore";
import { useBudget } from "../../context/BudgetContext/useBudget";
import Loading from "../Loading";

interface GiveAndTakeProps {
  envelope: Nvelope;
  handleBack: () => void;
}

export default function GiveAndTake({ envelope, handleBack }: GiveAndTakeProps) {
  const [amountToGiveOrTake, setAmountToGiveOrTake] = useState(0);
  const [isGiving, setIsGiving] = useState<boolean>(false);
  const [envelopeToGiveTo, setEnvelopeToGiveTo] = useState<Nvelope | null>(null);
  const [loadingText, setLoadingText] = useState("");

  const { envelopes, totalSpendingBudget, setEnvelopes, setTotalSpendingBudget } = useDatabase();
  const { activeBudgetId } = useBudget();
  const { user } = useAuth();

  // Edit just the envelopes without affecting budget
  async function editEnvelope(n: Nvelope, isSpending: boolean, spendDesc?: string, amount?: number) {
    if (!user) return;
    const originalEnvelope = envelopes.find((e) => e.id === n.id);
    if (!originalEnvelope) return;
    setLoadingText(isSpending ? `Spending from ${n.name}...` : "Editing Nvelope...");
    const newEnvelopes = [...envelopes].map((e) => (e.id === n.id ? n : e));
    setEnvelopes(newEnvelopes);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: isSpending ? "SPEND" : "EDIT",
          description: spendDesc || `Manually edited ${n.name}.`,
          nvelopeOrPaymentId: n.id,
          ...(amount !== undefined && { amount }),
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId!,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId!),
      });
    } catch (error) {}

    setLoadingText("");
  }

  async function takeBalanceFromEnvelope(amount?: number) {
    if (!envelopes || !user) return;
    setLoadingText("Taking...");
    let remainingBalancePlusTotal;
    if (amount) {
      envelope.total -= amount;
      remainingBalancePlusTotal = totalSpendingBudget + amount;
    } else {
      remainingBalancePlusTotal = totalSpendingBudget + (envelope.total - envelope.spent);
      envelope.total = envelope.spent;
    }
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "TAKE",
        description: `Put $${amount} from ${envelope.name} back into available funds`,
        nvelopeOrPaymentId: envelope.id,
        createdAt: firestore.Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId!,
      func: () => editEnvelope(envelope, false),
    });
    await editTotalSpendingBudget(remainingBalancePlusTotal, activeBudgetId!);
    setTotalSpendingBudget(remainingBalancePlusTotal);
    setLoadingText("");
    handleBack();
  }

    async function takeAndGive(incomingNvelope: Nvelope, amount: number) {
      if (!envelope || !envelope || !user) return;
  
      incomingNvelope.total += amount;
      envelope.total -= amount;
      const newEnvelopes = [...envelopes];
      const envelopeIndex = newEnvelopes.findIndex((e) => e.id === incomingNvelope.id);
      newEnvelopes[envelopeIndex] = envelope;
      const envelopeToEditIndex = newEnvelopes.findIndex((e) => e.id === envelope.id);
      newEnvelopes[envelopeToEditIndex] = envelope;
  
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "TAKE",
          description: `${user.email ?? user.uid} took $${amount} from "${envelope.name}" and put it in "${incomingNvelope.name}"`,
          nvelopeOrPaymentId: incomingNvelope.id,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId!,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId!),
      });
      await addTransaction(
        {
          id: createTransactionId(user),
          type: "GIVE",
          description: `Gave $${amount} to ${incomingNvelope.name} from ${envelope.name}.`,
          nvelopeOrPaymentId: envelope.id,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        activeBudgetId!,
      );
      setEnvelopes(newEnvelopes);
      handleBack();
    }
  
    if (loadingText) return <Loading text={loadingText} />

  return (
      <ScrollView contentContainerClassName="w-full min-h-screen items-center justify-center bg-my-white-light">
        <View className="w-full h-fit  items-center justify-center bg-my-black-base p-4">
          <MyText className="text-2xl font-bold mb-4 text-my-white-dark">Give and Take</MyText>
          <View className="items-center gap-2 w-full">
            <View className="flex-row justify-around items-center gap-4">
              <View className="flex-row justify-center items-center">
                <MyText numberOfLines={1} className="text-my-white-dark max-w-[30rem]">
                  {envelope.name}
                </MyText>
                <MyText className="text-my-white-light text-sm">
                  : <MyText className="text-xs">${(envelope.total - envelope.spent - amountToGiveOrTake).toFixed(2)}</MyText>/
                  <MyText className="text-my-green-light text-xs">{envelope.total.toFixed(2)}</MyText>
                </MyText>
              </View>
              <View className="flex-row justify-around items-center">
                <MyText numberOfLines={1} className="text-my-white-dark max-w-[30rem]">
                  {isGiving && envelopeToGiveTo ? envelopeToGiveTo.name : "Budget"}
                </MyText>
                <MyText className="text-my-white-light text-sm">
                  : $
                  {isGiving && envelopeToGiveTo ? (
                    <>
                      <MyText className="text-xs">{envelopeToGiveTo.total.toFixed(2)}</MyText>/
                      <MyText className="text-xs text-my-green-light">
                        {(envelopeToGiveTo.total - envelopeToGiveTo.spent + amountToGiveOrTake).toFixed(2)}
                      </MyText>
                    </>
                  ) : (
                    <MyText className="text-xs text-my-green-light">
                      {(totalSpendingBudget + amountToGiveOrTake).toFixed(2)}
                    </MyText>
                  )}
                </MyText>
              </View>
            </View>
            <MyText className="text-my-white-light/70 text-xs mt-4">Amount to take</MyText>

            <MoneyInput id="amount" value={amountToGiveOrTake} onChange={setAmountToGiveOrTake} placeholder="Enter amount" />
            <MyText className="text-my-white-light">Where do you want to put the $$$?</MyText>
            <View className="flex-row items-start justify-center gap-2 p-4  rounded-md">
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
                <MyText className="text-my-white-light">Enter nvelope to give to</MyText>
                <Picker
                  style={{
                    width: "80%",
                    margin: "auto",
                    backgroundColor: "#fff2d9",
                    borderRadius: 9,
                  }}
                  onValueChange={(e) => setEnvelopeToGiveTo(envelopes.find((envelope) => envelope.id === e) || null)}
                  selectedValue={envelopeToGiveTo?.id || ""}
                >
                  <Picker.Item enabled={false} value="" label="Select a nvelope" />
                  {envelopes.map((e) => e.id !== envelope.id && <Picker.Item key={e.id} value={e.id} label={e.name} />)}
                </Picker>
              </>
            )}
            {isGiving && envelopeToGiveTo !== null ? (
              <>
                <Btn onPress={() => takeAndGive(envelopeToGiveTo, amountToGiveOrTake)} color="green" text="Give" />
                <Btn
                  onPress={() => takeAndGive(envelopeToGiveTo, envelope.total - envelope.spent)}
                  color="gold"
                  text="Give All"
                />
              </>
            ) : (
              !isGiving && (
                <>
                  <Btn onPress={() => takeBalanceFromEnvelope(amountToGiveOrTake)} color="gold" text="Take" />
                  <Btn onPress={() => takeBalanceFromEnvelope(envelope.total - envelope.spent)} color="green" text="Take All" />
                </>
              )
            )}

            <Btn
              onPress={() => {
                setIsGiving(false);
                handleBack();
              }}
              color="red"
              text="Cancel"
            />
          </View>
        </View>
      </ScrollView>
  );
}
