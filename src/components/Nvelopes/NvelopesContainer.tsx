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

const emptyEnvelope: Nvelope = {
  id: "",
  name: "",
  total: 0,
  spent: 0,
};

export default function Nvelopes() {
  const { envelopes, setEnvelopes } = useDatabase();
  const { activeBudgetId } = useBudget();
  const { loadingText, saveNewEnvelope } = useEnvelopeActions();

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

  if (loadingText) return <Loading text={loadingText} />;

  if (isAdding) {
    return (
      <Modal onRequestClose={() => setIsAdding(false)}>
        <MainEnvelope
          kind="addEnvelope"
          envelope={emptyEnvelope}
          handleSaveEnvelope={handleSaveNewEnvelope}
          handleBack={() => setIsAdding(false)}
        />
      </Modal>
    );
  }

  if (selectedEnvelope) {
    return <BigEnvelope envelope={selectedEnvelope} handleBack={() => setSelectedEnvelopeId(null)} />;
  }

  return (
    <View className="justify-between items-center w-full flex-1 mb-4">
      {envelopes.length > 0 && (
        <DraggableNvelope
          onReorder={handleReorderNvelopes}
          envelopes={envelopes}
          onPress={(envelope) => setSelectedEnvelopeId(envelope.id)}
        />
      )}
      <Btn color="blue" text="New Nvelope" h="h-[2.5rem]" onPress={() => setIsAdding(true)} />
    </View>
  );
}
