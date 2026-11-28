import { Modal, View } from "react-native";
import Btn from "../Buttons/Btn";
import { Nvelope, NvelopesTransaction } from "../../types";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { MyText } from "../MyText";
import { useEffect, useState } from "react";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { getTransactions } from "../../firebase/budgets";
import Transactions from "../Transactions/Transactions";
import MoneyInput from "../Payments/MoneyInput";
import { createTransactionId } from "../../util/util";
import { editDatabaseWithTransaction, editEnvelopes } from "../../firebase/editData";
import { useAuth } from "../../context/AuthContext/useAuth";
import firestore from "@react-native-firebase/firestore";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import Toast from "react-native-toast-message";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
import Loading from "../Loading";
import { KeyboardStickyView, useKeyboardState, useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { Keyboard } from "react-native";
import GiveAndTake from "../Payments/GiveAndTake";

interface IBigEnvelope {
  handleBack: () => void;
  envelope: Nvelope;
  resetState: () => void;
  handleSetShowSpendingPage: (envelope: Nvelope) => void;
  handleSetupEdit: (envelope: Nvelope) => void;
  handleDeleteEnvelope: (id: string) => void;
  handleAddCashToEnvelope: (envelope: Nvelope) => void;
}

export default function BigEnvelope({ handleBack, envelope, handleAddCashToEnvelope }: IBigEnvelope) {
  const { activeBudgetId } = useBudget();
  const { envelopes, setEnvelopes } = useDatabase();

  const { user } = useAuth();

  const [transactions, setTransactions] = useState<NvelopesTransaction[]>([]);
  const [showTransactions, setShowTransactions] = useState(false);
  const [amount, setAmount] = useState(0);
  const [isSpending, setIsSpending] = useState(false);
  const [showGiveAndTake, setShowGiveAndTake] = useState(false);

  const { progress } = useReanimatedKeyboardAnimation();
  const isKeyboardVisible = useKeyboardState((s) => s.isVisible);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const fadeOutStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  useEffect(() => {
    async function getEnvelopeTransactions() {
      const allTransactions = await getTransactions(activeBudgetId!);
      const filteredTransactions = allTransactions.filter((t) => t.nvelopeOrPaymentId === envelope.id);
      setTransactions(filteredTransactions);
    }
    getEnvelopeTransactions();
  }, [activeBudgetId, envelope.id]);

  useEffect(() => {
    console.log(showGiveAndTake);
  }, [showGiveAndTake]);
  const envelopeRemainder = envelope.total - envelope.spent;

  async function handleSpend(spendAll?: boolean) {
    const amountToSpend = spendAll ? envelopeRemainder : amount;
    console.log({ spendAll, amountToSpend });
    if ((!spendAll && amount <= 0) || !user) return;

    if (envelope.spent + amountToSpend > envelope.total) {
      Toast.show({
        type: "error",
        text1: "You don't have the funds. Add Money From Budget below",
      });
      return;
    }

    const newEnvelopes = envelopes.map((n) => (n.id === envelope.id ? { ...n, spent: n.spent + amountToSpend } : n));
    const spendDesc = `${user.email} spent $${amountToSpend} from ${envelope.name}`;
    setEnvelopes(newEnvelopes);
    setIsSpending(true);
    try {
      await editDatabaseWithTransaction({
        t: {
          id: createTransactionId(user),
          type: "SPEND",
          description: spendDesc,
          nvelopeOrPaymentId: envelope.id,
          amount: spendAll ? envelopeRemainder : amount,
          createdAt: firestore.Timestamp.now(),
          createdBy: user.email ?? user.uid,
        },
        budgetId: activeBudgetId!,
        func: () => editEnvelopes(newEnvelopes, activeBudgetId!),
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Failed to save spend, please try again",
      });
      setEnvelopes(envelopes); // roll back optimistic update
    } finally {
      setIsSpending(false);
    }

    handleBack?.();
  }

  function handleSetupGiveAndTake() {
    console.log("SHYYY");
    setShowGiveAndTake(true);
  }

  if (isSpending) return <Loading text={`Spending from ${envelope.name}...`} />;

  if (showGiveAndTake) return <GiveAndTake envelope={envelope} handleBack={() => setShowGiveAndTake(false)} />;

  if (showTransactions)
    return (
      <Modal>
        <Transactions
          transactions={transactions}
          onClose={() => {
            setShowTransactions(false);
          }}
          name={envelope.name}
        />
      </Modal>
    );

  return (
    <Modal>
      <View className="bg-my-white-light">
        <View className="h-full w-full justify-start items-center py-12 gap-8">
          <View className="w-full items-center mt-[4rem] pt-6 gap-2 border-t-[1rem] border-white bg-my-white-dark/70">
            <FontAwesome name="envelope-open" size={50} color="#FFF" />
            <MyText className="text-my-black-dark text-center text-3xl">{envelope.name}</MyText>
            <View className="items-center gap-2 w-full justify-around flex-row bg-white">
              <View className="w-[10rem] justify-start gap-2 flex-row itmes-center">
                <MyText className="text-my-black-light">Current: </MyText>
                <MyText className="text-my-black-light">{envelopeRemainder.toFixed(2)}</MyText>
              </View>
              <View className="w-[10rem] justify-end gap-2 flex-row itmes-center">
                <MyText className="text-my-black-light">After: </MyText>
                <MyText
                  className={`${envelopeRemainder - amount < 0 ? "text-my-red-dark" : "text-my-black-light"} text-center text-s`}
                >
                  {(envelopeRemainder - amount).toFixed(2)}
                </MyText>
              </View>
            </View>
          </View>
          <View className="w-[24rem] items-center justify-center gap-2 bg-my-blue-dark/80 p-8 rounded-md mb-4">
            <MyText className="text-my-black-base">Amount To Spend/Move/Add</MyText>
            <MoneyInput w="w-[65%]" value={amount} onChange={(n) => setAmount(n)} />
          </View>
          <View className="w-full">
            <Animated.View
              style={fadeOutStyle}
              className="gap-8"
              pointerEvents={isKeyboardVisible ? "none" : "auto"}
              accessibilityElementsHidden={isKeyboardVisible}
              importantForAccessibility={isKeyboardVisible ? "no-hide-descendants" : "auto"}
            >
              <View className="gap-2">
                <Btn onPress={() => handleSpend(true)} color="gold" text="Spend All" />
                <Btn onPress={() => setShowTransactions(true)} color="blue" text="Show Transactions" />
                <Btn onPress={handleBack} color="red" text="Go Back" />
              </View>
            </Animated.View>
            <KeyboardStickyView offset={{ closed: 0, opened: 60 }}>
              <Animated.View
                style={fadeStyle}
                pointerEvents={isKeyboardVisible ? "auto" : "none"}
                accessibilityElementsHidden={!isKeyboardVisible}
                importantForAccessibility={isKeyboardVisible ? "auto" : "no-hide-descendants"}
              >
                <NvelopeActionBtns
                  n={envelope}
                  amount={amount}
                  onTake={() => {
                    console.log("onTake fired");
                    handleSetupGiveAndTake();
                  }}
                  onAdd={() => handleAddCashToEnvelope(envelope)}
                  onSpend={() => handleSpend(false)}
                  onClose={() => Keyboard.dismiss}
                />
              </Animated.View>
            </KeyboardStickyView>
          </View>
        </View>
      </View>
    </Modal>
  );
}
