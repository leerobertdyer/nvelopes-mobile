/**
 * Nvelopes – Main envelope list container on the main view.
 * Coordinates drag-and-drop reorder, adding new envelopes, and opening the
 * selected envelope in BigEnvelope.
 */

import { useState } from "react";
import { Modal, View } from "react-native";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { editEnvelopes } from "../../firebase/editData";
import BigEnvelope from "./BigEnvelope";
import DraggableNvelope from "./DraggableNvelope";
import Loading from "../Loading";
import Btn from "../Buttons/Btn";
import MainEnvelope from "./MainNvelope";
import { useEnvelopeActions } from "../../hooks/useEnvelopeActions";
import { MyText } from "../MyText";
import NvelopesActionStrip from "./NvelopesActionStrip";

const emptyEnvelope: Nvelope = {
  id: "",
  name: "",
  total: 0,
  spent: 0,
};

export default function Nvelopes() {
  const { envelopes, setEnvelopes } = useDatabase();
  const { activeBudgetId, budgets } = useBudget();
  const activeBudgetName = budgets.find((b) => b.id === activeBudgetId)?.name ?? "Budget";
  const { loadingText, saveNewEnvelope, resetAllEnvelopeAmounts, takeAllUnspentFromEnvelopes } =
    useEnvelopeActions();

  const [selectedEnvelopeId, setSelectedEnvelopeId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const selectedEnvelope = selectedEnvelopeId ? (envelopes.find((e) => e.id === selectedEnvelopeId) ?? null) : null;

  async function handleReorderNvelopes(nvelopes: Nvelope[]) {
    setEnvelopes(nvelopes);
    await editEnvelopes(nvelopes, activeBudgetId!);
  }

  async function handleSaveNewEnvelope(n: Nvelope) {
    const ok = await saveNewEnvelope(n);
    if (ok) setIsAdding(false);
  }

  const nvelopesTotal = envelopes.reduce((acc, n) => n.total - n.spent + acc, 0);

  return (
    <View className="w-full flex-1 mb-4">
      <View className="w-full shrink-0 mb-2">
        <View className="w-full bg-my-black-light px-4 py-2.5 flex-row items-center justify-around">
          <MyText numberOfLines={1} className="text-my-white-light text-sm font-semibold">
            {activeBudgetName}
          </MyText>
          <View className="flex-row items-center gap-2 shrink-0">
            <MyText className="text-my-white-light/70 text-xs uppercase">Nvelopes Total</MyText>
            <MyText className="text-lg font-bold text-my-green-light">${nvelopesTotal.toFixed(2)}</MyText>
          </View>
        </View>
        <NvelopesActionStrip
          hasEnvelopes={envelopes.length > 0}
          unspentTotal={nvelopesTotal}
          onResetAll={resetAllEnvelopeAmounts}
          onTakeAll={takeAllUnspentFromEnvelopes}
        />
      </View>
      <View className="flex-1 w-full items-center justify-center">
        {envelopes.length > 0 && (
          <DraggableNvelope
            onReorder={handleReorderNvelopes}
            envelopes={envelopes}
            onPress={(envelope) => setSelectedEnvelopeId(envelope.id)}
          />
        )}
      </View>
      <View className="w-full items-center shrink-0 pt-2">
        <Btn color="blue" text="New Nvelope" h="h-[2.5rem]" onPress={() => setIsAdding(true)} />
      </View>

      {isAdding && (
        <Modal onRequestClose={() => setIsAdding(false)}>
          {loadingText ? (
            <Loading text={loadingText} asModal={false} />
          ) : (
            <MainEnvelope
              kind="addEnvelope"
              envelope={emptyEnvelope}
              handleSaveEnvelope={handleSaveNewEnvelope}
              handleBack={() => setIsAdding(false)}
            />
          )}
        </Modal>
      )}

      {selectedEnvelope && <BigEnvelope envelope={selectedEnvelope} handleBack={() => setSelectedEnvelopeId(null)} />}
    </View>
  );
}
