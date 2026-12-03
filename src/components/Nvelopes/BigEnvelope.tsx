import { Modal, Pressable, ScrollView, View } from "react-native";
import Btn from "../Buttons/Btn";
import { Nvelope, NvelopesTransaction } from "../../types";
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
import NvelopeHeader from "./NvelopeHeader";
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
    if (ok) handleBack();
  }

  async function handleEdit(updated: Nvelope, isSpending: boolean, spendDesc?: string, spendAmount?: number) {
    const ok = await editEnvelope(updated, isSpending, spendDesc, spendAmount);
    if (ok) returnToEnvelope();
  }

  async function handleDelete() {
    const ok = await deleteEnvelope(envelope);
    if (ok) handleBack();
  }

  function renderContent() {
    if (loadingText) return <Loading text={loadingText} asModal={false} />;

    if (activeView === "transactions") {
      return (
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
      );
    }

    if (activeView === "spend") {
      return (
        <View className="flex-1 w-full bg-my-white-light">
          <NvelopeHeader envelope={envelope} subtitle="Spend" envelopeDelta={-amount} />

          <ScrollView
            className="flex-1 w-full"
            contentContainerClassName="flex-grow justify-center items-center px-4 pb-8 gap-4"
            keyboardShouldPersistTaps="handled"
          >
            <View
              className={`${envelopeRemainder - amount < 0 ? "bg-my-red-dark" : "bg-my-blue-dark"} w-[90%] rounded-md p-6`}
            >
              <MoneyInput value={amount} onChange={(n) => setAmount(n)} />
            </View>

            <View className="w-full items-center gap-2">
              <Btn
                color="green"
                disabled={amount <= 0 || amount > envelopeRemainder}
                text={amount > 0 ? `Spend $${amount.toFixed(2)}` : "Spend"}
                onPress={() => handleSpend(false)}
              />
              <Btn
                color="gold"
                disabled={envelopeRemainder <= 0}
                text={`Spend all $${envelopeRemainder.toFixed(2)}`}
                onPress={() => handleSpend(true)}
              />
            </View>

            <Spacer h={2} />
            <NvelopeActionBtns n={envelope} onBack={returnToEnvelope} />
          </ScrollView>
        </View>
      );
    }

    if (activeView === "add") {
      return <AddCashToEnvelopeForm envelope={envelope} addCashToEnvelope={handleAddCash} handleBack={returnToEnvelope} />;
    }

    if (activeView === "take") {
      return (
        <GiveAndTake
          envelope={envelope}
          handleBack={returnToEnvelope}
          takeFromEnvelope={handleTakeFromEnvelope}
          takeAndGive={handleTakeAndGive}
        />
      );
    }

    if (activeView === "edit") {
      return <MainEnvelope kind="editEnvelope" envelope={envelope} editEnvelope={handleEdit} handleBack={returnToEnvelope} />;
    }

    if (activeView === "delete") {
      return (
        <MainEnvelope kind="deleteEnvelope" envelope={envelope} handleBack={returnToEnvelope} handleDeleteEnvelope={handleDelete} />
      );
    }

    return (
      <View className="flex-1 w-full bg-my-white-light">
        <NvelopeHeader envelope={envelope} />

        <View className="flex-1 w-full justify-center items-center px-4 pb-8 gap-6">
          <View className="w-full items-center gap-4">
            <View className="w-[24rem] items-center justify-center gap-2 bg-my-blue-dark/80 p-8 rounded-md">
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

          <NvelopeActionBtns
            onBack={handleBack}
            onEdit={() => setActiveView("edit")}
            onDelete={() => setActiveView("delete")}
            n={envelope}
          />
        </View>
      </View>
    );
  }

  return (
    <Modal onRequestClose={activeView === "main" ? handleBack : returnToEnvelope}>
      {renderContent()}
    </Modal>
  );
}
