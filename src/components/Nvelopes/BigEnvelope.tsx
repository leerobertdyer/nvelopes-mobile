import { Modal, Pressable, View } from "react-native";
import Btn from "../Buttons/Btn";
import { Nvelope, NvelopesTransaction } from "../../types";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { MyText } from "../MyText";
import { useEffect, useState } from "react";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { getTransactions } from "../../firebase/budgets";
import Transactions from "../Transactions/Transactions";
import { createTransactionId } from "../../util/util";
import { editDatabaseWithTransaction, editEnvelopes } from "../../firebase/editData";
import { useAuth } from "../../context/AuthContext/useAuth";
import firestore from "@react-native-firebase/firestore";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import Toast from "react-native-toast-message";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
import Loading from "../Loading";
import Spacer from "../Spacer";
import BackButton from "../Nav/BackButton";
import BottomIcon from "../Nav/BottomIcon";
import MoneyInput from "../Payments/MoneyInput";

interface IBigEnvelope {
  handleBack: () => void;
  envelope: Nvelope;
  resetState: () => void;
  handleSetShowSpendingPage: (envelope: Nvelope) => void;
  handleSetupEdit: (envelope: Nvelope) => void;
  setUpShowGiveAndTake: (envelope: Nvelope) => void;
  handleDeleteEnvelope: (id: string) => void;
  handleAddCashToEnvelope: (envelope: Nvelope) => void;
}

export default function BigEnvelope({
  handleBack,
  envelope,
  handleSetupEdit,
  setUpShowGiveAndTake,
  handleDeleteEnvelope,
  handleAddCashToEnvelope,
}: IBigEnvelope) {
  const { activeBudgetId } = useBudget();
  const { envelopes, setEnvelopes, totalSpendingBudget } = useDatabase();

  const { user } = useAuth();

  const [transactions, setTransactions] = useState<NvelopesTransaction[]>([]);
  const [showTransactions, setShowTransactions] = useState(false);
  const [amount, setAmount] = useState(0);
  const [isSpending, setIsSpending] = useState(false);
  const [showSpendInput, setShowSpendInput] = useState(false);

  useEffect(() => {
    async function getEnvelopeTransactions() {
      const allTransactions = await getTransactions(activeBudgetId!);
      const filteredTransactions = allTransactions.filter((t) => t.nvelopeOrPaymentId === envelope.id);
      setTransactions(filteredTransactions);
    }
    getEnvelopeTransactions();
  }, [activeBudgetId, envelope.id]);

  const envelopeRemainder = envelope.total - envelope.spent;

  async function handleSpend(spendAll?: boolean) {
    const amountToSpend = spendAll ? envelopeRemainder : amount;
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

  if (isSpending) return <Loading text={`Spending from ${envelope.name}...`} />;

  if (showTransactions)
    return (
      <Modal>
        <View className="bg-my-white-light w-full h-full">
          <View className="h-fit max-h-[45rem] m-auto w-[90%] justify-center items-center border-2 rounded-md">
            <MyText className="text-3xl bg-white w-full text-center rounded-t-md">{envelope.name.toUpperCase()}</MyText>
            <MyText className="text-lg w-full bg-white text-center">Transactions</MyText>
            <View className="shrink w-full">
              <Transactions transactions={transactions} />
            </View>
          </View>
          <BackButton onBack={() => setShowTransactions(false)} />
        </View>
      </Modal>
    );

  if (showSpendInput)
    return (
      <Modal>
        <View className="bg-my-white-light w-full h-full justify-center">
          <View className="h-fit w-full justify-center items-center pt-12 gap-8">
            <MyText className="text-lg">Spend From {envelope.name.toUpperCase()}</MyText>
            <View className="bg-my-blue-dark p-8 rounded-md w-[90%] m-auto">
              <MoneyInput value={amount} onChange={(n) => setAmount(n)} />
            </View>
            <Btn
              color="green"
              disabled={amount === 0}
              text={amount ? `Spend ${amount.toFixed(2)}` : "Spend"}
              onPress={() => handleSpend(false)}
            />
            <Btn
              color="gold"
              disabled={envelope.total - envelope.spent <= 0}
              text={`Spend all $${(envelope.total - envelope.spent).toFixed(2)}`}
              onPress={() => handleSpend(true)}
            />
          </View>
          <BackButton onBack={() => setShowSpendInput(false)} />
        </View>
      </Modal>
    );

  return (
    <Modal>
      <View className="bg-my-white-light h-full">
        <View className="w-full items-center mt-[7rem] p-4 gap-2 bg-my-white-dark/70">
          <FontAwesome name="envelope-open" size={50} color="#FFF" />
          <MyText className="text-my-black-dark text-center text-3xl">{envelope.name}</MyText>
        </View>
        <View className="h-fit w-full justify-center items-center py-12 gap-8 flex-1">
          <View className="w-full items-center justify-start gap-4">
            <View className="w-[24rem] items-center justify-center gap-2 bg-my-blue-dark/80 p-8 rounded-md">
              <View className="w-fit gap-2 justify-between flex-row itmes-center">
                <MyText className="text-my-white-light">Remainder: </MyText>
                <MyText
                  className={`${envelopeRemainder - amount < 0 ? "text-my-red-dark" : "text-my-white-light"} text-center text-s`}
                >
                  ${(envelopeRemainder - amount).toFixed(2)}
                </MyText>
              </View>
              <Spacer h={1} />
              <NvelopeActionBtns
                onSpend={() => setShowSpendInput(true)}
                onAdd={() => handleAddCashToEnvelope(envelope)}
                onTake={() => setUpShowGiveAndTake(envelope)}
                n={envelope}
              />
            </View>

            <Pressable disabled={transactions.length < 1} onPress={() => setShowTransactions(true)}>
              <MyText className="text-center text-my-blue-dark underline">Show Transactions</MyText>
            </Pressable>
          </View>
        </View>
        <BottomIcon
          kind="EDIT"
          right={170}
          strokeWidth={2}
          stroke="#242424"
          fill="none"
          onPress={() => handleSetupEdit(envelope)}
        />
        <BottomIcon
          kind="DELETE"
          stroke="#ad0241"
          strokeWidth={25}
          fill="none"
          onPress={() => handleDeleteEnvelope(envelope.id)}
        />
        <BackButton onBack={handleBack} />
      </View>
    </Modal>
  );
}
