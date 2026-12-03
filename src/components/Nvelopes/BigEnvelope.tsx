import { Modal, Pressable, View } from "react-native";
import Btn from "../Buttons/Btn";
import { Nvelope, NvelopesTransaction } from "../../types";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { MyText } from "../MyText";
import { useEffect, useState } from "react";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { getTransactions } from "../../firebase/budgets";
import Transactions from "../Transactions/Transactions";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
import Loading from "../Loading";
import Spacer from "../Spacer";
import BackButton from "../Nav/BackButton";
import MoneyInput from "../Payments/MoneyInput";
import AddCashToEnvelopeForm from "../Forms/AddCashToEnvelopeForm";
import GiveAndTake from "../Payments/GiveAndTake";
import MainEnvelope from "./MainNvelope";
import { useEnvelopeActions } from "../../hooks/useEnvelopeActions";

type BigEnvelopeView = "main" | "spend" | "add" | "take" | "edit" | "delete" | "transactions";

interface IBigEnvelope {
  handleBack: () => void;
  envelope: Nvelope;
}

export default function BigEnvelope({ handleBack, envelope }: IBigEnvelope) {
  const { activeBudgetId } = useBudget();
  const { loadingText, spendFromEnvelope, addCashToEnvelope, editEnvelope, deleteEnvelope, takeFromEnvelope, takeAndGive } =
    useEnvelopeActions();

  const [activeView, setActiveView] = useState<BigEnvelopeView>("main");
  const [transactions, setTransactions] = useState<NvelopesTransaction[]>([]);
  const [amount, setAmount] = useState(0);

  useEffect(() => {
    if (!activeBudgetId) return;
    let cancelled = false;
    async function getEnvelopeTransactions() {
      const allTransactions = await getTransactions(activeBudgetId!);
      if (cancelled) return;
      const filteredTransactions = allTransactions.filter((t) => t.nvelopeOrPaymentId === envelope.id);
      setTransactions(filteredTransactions);
    }
    getEnvelopeTransactions();
    return () => {
      cancelled = true;
    };
  }, [activeBudgetId, envelope.id, envelope.total, envelope.spent]);

  const envelopeRemainder = envelope.total - envelope.spent;

  function returnToEnvelope() {
    setAmount(0);
    setActiveView("main");
  }

  async function handleSpend(spendAll?: boolean) {
    const amountToSpend = spendAll ? envelopeRemainder : amount;
    const ok = await spendFromEnvelope(envelope, amountToSpend);
    if (ok) handleBack();
  }

  async function handleAddCash(amountToAdd: number) {
    const ok = await addCashToEnvelope(envelope, amountToAdd);
    if (ok) handleBack();
  }

  async function handleTakeFromEnvelope(amountToTake?: number) {
    const ok = await takeFromEnvelope(envelope, amountToTake);
    if (ok) handleBack();
  }

  async function handleTakeAndGive(targetEnvelope: Nvelope, amountToGive: number) {
    const ok = await takeAndGive(envelope, targetEnvelope, amountToGive);
    if (ok) returnToEnvelope();
  }

  async function handleEdit(updated: Nvelope, isSpending: boolean, spendDesc?: string, spendAmount?: number) {
    const ok = await editEnvelope(updated, isSpending, spendDesc, spendAmount);
    if (ok) returnToEnvelope();
  }

  async function handleDelete() {
    const ok = await deleteEnvelope(envelope);
    if (ok) handleBack();
  }

  if (loadingText) return <Loading text={loadingText} />;

  if (activeView === "transactions")
    return (
      <Modal onRequestClose={returnToEnvelope}>
        <View className="bg-my-white-light w-full h-full">
          <View className="h-fit max-h-[45rem] m-auto w-[90%] justify-center items-center border-2 rounded-md">
            <MyText className="text-3xl bg-white w-full text-center rounded-t-md">{envelope.name.toUpperCase()}</MyText>
            <MyText className="text-lg w-full bg-white text-center">Transactions</MyText>
            <View className="shrink w-full">
              <Transactions transactions={transactions} />
            </View>
          </View>
          <BackButton onBack={returnToEnvelope} />
        </View>
      </Modal>
    );

  if (activeView === "spend")
    return (
      <Modal onRequestClose={returnToEnvelope}>
        <View className="bg-my-white-light w-full h-full justify-end pb-[10rem]">
          <View className="h-fit w-full justify-center items-center gap-2">
            <MyText className="text-lg">
              Spend From <MyText className="text-2xl text-my-black-dark underline">{envelope.name.toUpperCase()}</MyText>
            </MyText>
            <View className="bg-my-blue-dark p-8 rounded-md w-[90%] mb-4">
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
              disabled={envelopeRemainder <= 0}
              text={`Spend all $${envelopeRemainder.toFixed(2)}`}
              onPress={() => handleSpend(true)}
            />
          </View>
          <Spacer h={3} />
          <NvelopeActionBtns n={envelope} onBack={returnToEnvelope} />
        </View>
      </Modal>
    );

  if (activeView === "add")
    return <AddCashToEnvelopeForm envelope={envelope} addCashToEnvelope={handleAddCash} handleBack={returnToEnvelope} />;

  if (activeView === "take")
    return (
      <GiveAndTake
        envelope={envelope}
        handleBack={returnToEnvelope}
        takeFromEnvelope={handleTakeFromEnvelope}
        takeAndGive={handleTakeAndGive}
      />
    );

  if (activeView === "edit")
    return (
      <Modal onRequestClose={returnToEnvelope}>
        <MainEnvelope kind="editEnvelope" envelope={envelope} editEnvelope={handleEdit} handleBack={returnToEnvelope} />
      </Modal>
    );

  if (activeView === "delete")
    return (
      <MainEnvelope kind="deleteEnvelope" envelope={envelope} handleBack={returnToEnvelope} handleDeleteEnvelope={handleDelete} />
    );

  return (
    <Modal onRequestClose={handleBack}>
      <View className="bg-my-white-light h-full">
        <View className="w-full items-center mt-[4rem] p-4 gap-2 bg-my-white-dark/70">
          <FontAwesome name="envelope-open" size={50} color="#FFF" />
          <MyText className="text-my-black-dark text-center text-3xl">{envelope.name}</MyText>
        </View>
        <View className="w-fit gap-2 justify-center flex-row itmes-center bg-my-black-light">
          <MyText className="text-my-white-light">Remainder: </MyText>
          <MyText className={`${envelopeRemainder < 0 ? "text-my-red-dark" : "text-my-white-light"} text-center text-s`}>
            ${envelopeRemainder.toFixed(2)}
          </MyText>
        </View>
        <View className="h-fit w-full justify-center items-center py-12 gap-8 flex-1">
          <View className="w-full items-center justify-start gap-4">
            <View className="w-[24rem] items-center justify-center gap-2 bg-my-blue-dark/80 p-8 rounded-md">
              <Spacer h={1} />
              <NvelopeActionBtns
                onSpend={() => {
                  setAmount(0);
                  setActiveView("spend");
                }}
                onAdd={() => setActiveView("add")}
                onTake={() => setActiveView("take")}
                n={envelope}
              />
            </View>

            <Pressable disabled={transactions.length < 1} onPress={() => setActiveView("transactions")}>
              <MyText className="text-center text-my-blue-dark underline">Show Transactions</MyText>
            </Pressable>
          </View>
          <Spacer h={2} />
          <NvelopeActionBtns
            onBack={handleBack}
            onEdit={() => setActiveView("edit")}
            onDelete={() => setActiveView("delete")}
            n={envelope}
          />
        </View>
      </View>
    </Modal>
  );
}
