/**
 * Nvelopes – Main envelope list container on the main view.
 * Renders the envelope section header (Nvelope / Remaining / Total), uses ListEnvelope
 * for each envelope row, and handles give/take between envelopes and opening the
 * selected envelope in BigEnvelope (Views). Parent of ListEnvelope; coordinates
 * drag-and-drop reorder and selection state.
 */

import { useState } from "react";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { addTransaction, editDatabaseWithTransaction, editEnvelopes, editTotalSpendingBudget } from "../../firebase/editData";
import { Pressable, View } from "react-native";
import GiveAndTake from "../Payments/GiveAndTake";
import BigEnvelope from "./BigEnvelope";
import { useAuth } from "../../context/AuthContext/useAuth";
import DraggableNvelope from "./DraggableNvelope";
import Loading from "../Loading";
import { MyText } from "../MyText";
import MyIcon from "../MyIcon";
import { createTransactionId } from "../../util/util";
import firestore from "@react-native-firebase/firestore";
const { Timestamp } = firestore;

interface NvelopeProps {
  resetState: () => void;
  handleSetupEdit: (envelope: Nvelope) => void;
  handleSetShowSpendingPage: (envelope: Nvelope) => void;
  handleDeleteEnvelope: (id?: string) => void;
  handleSetupNewEnvelope: () => void;
  handleAddCashToEnvelope: (envelope: Nvelope) => void;
  editEnvelope: (envelope: Nvelope) => Promise<void>;
}

export default function Nvelopes({
  resetState,
  handleSetupEdit,
  handleSetShowSpendingPage,
  handleDeleteEnvelope,
  handleSetupNewEnvelope,
  handleAddCashToEnvelope,
  editEnvelope,
}: NvelopeProps) {
  const { totalSpendingBudget, setTotalSpendingBudget, envelopes, setEnvelopes } = useDatabase();
  const { activeBudgetId } = useBudget();
  const { user } = useAuth();

  const [showGiveAndTake, setShowGiveAndTake] = useState(false);
  const [envelopeToEdit, setEnvelopeToEdit] = useState<Nvelope | null>(null);
  const [isEnvelopeSelected, setIsEnvelopeSelected] = useState(false);
  const [loadingText, setLoadingText] = useState("");

  async function takeBalanceFromEnvelope(amount?: number) {
    if (!envelopeToEdit || !user || !activeBudgetId) return;
    setLoadingText("Taking...");
    let remainingBalancePlusTotal;
    if (amount) {
      envelopeToEdit.total -= amount;
      remainingBalancePlusTotal = totalSpendingBudget + amount;
    } else {
      remainingBalancePlusTotal = totalSpendingBudget + (envelopeToEdit.total - envelopeToEdit.spent);
      envelopeToEdit.total = envelopeToEdit.spent;
    }
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "TAKE",
        description: `Put $${amount} from ${envelopeToEdit.name} back into available funds`,
        nvelopeOrPaymentId: envelopeToEdit.id,
        createdAt: Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editEnvelope(envelopeToEdit),
    });
    await editTotalSpendingBudget(remainingBalancePlusTotal, activeBudgetId);
    setTotalSpendingBudget(remainingBalancePlusTotal);
    setLoadingText("");
    handleBack();
  }

  async function takeAndGive(envelope: Nvelope, amount: number) {
    if (!envelope || !envelopeToEdit || !user || !activeBudgetId) return;
    envelope.total += amount;
    envelopeToEdit.total -= amount;
    const newEnvelopes = [...envelopes];
    const envelopeIndex = newEnvelopes.findIndex((e) => e.id === envelope.id);
    newEnvelopes[envelopeIndex] = envelope;
    const envelopeToEditIndex = newEnvelopes.findIndex((e) => e.id === envelopeToEdit.id);
    newEnvelopes[envelopeToEditIndex] = envelopeToEdit;
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "TAKE",
        description: `${user.email ?? user.uid} took $${amount} from "${envelopeToEdit.name}" and put it in "${envelope.name}"`,
        nvelopeOrPaymentId: envelope.id,
        createdAt: Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editEnvelopes(newEnvelopes, activeBudgetId),
    });
    await addTransaction(
      {
        id: createTransactionId(user),
        type: "GIVE",
        description: `Gave $${amount} to ${envelope.name} from ${envelopeToEdit.name}.`,
        nvelopeOrPaymentId: envelopeToEdit.id,
        createdAt: Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      activeBudgetId,
    );
    setEnvelopes(newEnvelopes);
    handleBack();
  }

  function handleBack() {
    setShowGiveAndTake(false);
    setIsEnvelopeSelected(false);
    setEnvelopeToEdit(null);
    resetState();
  }

  function handleSelectListEnvelope(envelope: Nvelope) {
    setIsEnvelopeSelected(true);
    setEnvelopeToEdit(envelope);
  }

  async function handleReorderNvelopes(nvelopes: Nvelope[]) {
    setEnvelopes(nvelopes);
    await editEnvelopes(nvelopes, activeBudgetId!);
  }

  function setUpShowGiveAndTake(envelope: Nvelope) {
    setShowGiveAndTake(true);
    setEnvelopeToEdit(envelope);
  }

  function NewNvelopeCard() {
    return (
      <Pressable
        onPress={handleSetupNewEnvelope}
        className={`${envelopes.length === 0 ? "w-full justify-center items-center" : ""}`}
      >
        <View className={`bg-white border-2 border-dotted rounded-md w-[7rem] h-[5.25rem]`}>
          <View className="w-full p-2">
            <View className="items-center justify-between gap-[2px] w-full">
              <MyText className={`text-my-black-dark text-sm font-medium border-b-2 border-dotted w-full text-center`}>
                New Nvelope
              </MyText>
              <MyIcon type="NVELOPE" size={35} strokeWidth={24} />
            </View>
          </View>
        </View>
      </Pressable>
    );
  }

  if (loadingText) return <Loading text={loadingText} />;
  if (showGiveAndTake && envelopeToEdit)
    return (
      <GiveAndTake
        handleBack={handleBack}
        envelope={envelopeToEdit}
        takeFromEnvelope={takeBalanceFromEnvelope}
        takeAndGive={takeAndGive}
      />
    );

  if (isEnvelopeSelected) {
    return (
      <BigEnvelope
        handleAddCashToEnvelope={handleAddCashToEnvelope}
        setUpShowGiveAndTake={setUpShowGiveAndTake}
        handleBack={() => setIsEnvelopeSelected(false)}
        envelope={envelopeToEdit!}
        resetState={resetState}
        handleSetShowSpendingPage={handleSetShowSpendingPage}
        handleSetupEdit={handleSetupEdit}
        handleDeleteEnvelope={handleDeleteEnvelope}
      />
    );
  }

  return (
    <View className="justify-center items-center w-full h-fit">
      {envelopes.length === 0 && <NewNvelopeCard />}
      {envelopes.length > 0 && (
        <DraggableNvelope
          onReorder={handleReorderNvelopes}
          envelopes={envelopes}
          onPress={handleSelectListEnvelope}
          addNvelopeCard={<NewNvelopeCard />}
        />
      )}
    </View>
  );
}
