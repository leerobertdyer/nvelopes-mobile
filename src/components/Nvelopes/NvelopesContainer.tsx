/**
 * Nvelopes – Main envelope list container on the main view.
 * Coordinates drag-and-drop reorder, adding new envelopes, and opening the
 * selected envelope in BigEnvelope.
 */

import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import Entypo from "@expo/vector-icons/Entypo";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { editEnvelopes } from "../../firebase/editData";
import BigEnvelope from "./BigEnvelope";
import DraggableNvelope from "./DraggableNvelope";
import Loading from "../Loading";
import MainEnvelope from "./MainNvelope";
import { useEnvelopeActions } from "../../hooks/useEnvelopeActions";
import { MyText } from "../MyText";
import NvelopesActionStrip from "./NvelopesActionStrip";
import { roundDollars } from "../../util/bankStyleMoney";

const emptyEnvelope: Nvelope = {
  id: "",
  name: "",
  total: 0,
  spent: 0,
};

export default function Nvelopes({ isAdding, onCloseAdd }: { isAdding: boolean; onCloseAdd: () => void }) {
  const { envelopes, setEnvelopes } = useDatabase();
  const { activeBudgetId, budgets } = useBudget();
  const activeBudgetName = budgets.find((b) => b.id === activeBudgetId)?.name ?? "Budget";
  const { loadingText, saveNewEnvelope, resetAllEnvelopeAmounts, takeAllUnspentFromEnvelopes } =
    useEnvelopeActions();

  const [selectedEnvelopeId, setSelectedEnvelopeId] = useState<string | null>(null);
  const [showHiddenSection, setShowHiddenSection] = useState(false);

  const selectedEnvelope = selectedEnvelopeId ? (envelopes.find((e) => e.id === selectedEnvelopeId) ?? null) : null;

  const visibleEnvelopes = envelopes.filter((e) => !e.hidden && !e.vaulted);
  const hiddenOrVaultedEnvelopes = envelopes.filter((e) => e.hidden || e.vaulted);

  // Reordering only happens within the visible grid; hidden/vaulted envelopes are tucked onto
  // the end of the stored array so they're never dropped or reshuffled by a drag in the grid.
  async function handleReorderNvelopes(newVisibleOrder: Nvelope[]) {
    const merged = [...newVisibleOrder, ...hiddenOrVaultedEnvelopes];
    setEnvelopes(merged);
    await editEnvelopes(merged, activeBudgetId!);
  }

  async function handleSaveNewEnvelope(n: Nvelope) {
    const ok = await saveNewEnvelope(n);
    if (ok) onCloseAdd();
  }

  const nvelopesTotal = roundDollars(visibleEnvelopes.reduce((acc, n) => n.total - n.spent + acc, 0));
  const hiddenOrVaultedTotal = roundDollars(hiddenOrVaultedEnvelopes.reduce((acc, n) => n.total - n.spent + acc, 0));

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
        {visibleEnvelopes.length > 0 && (
          <DraggableNvelope
            onReorder={handleReorderNvelopes}
            envelopes={visibleEnvelopes}
            onPress={(envelope) => setSelectedEnvelopeId(envelope.id)}
          />
        )}
      </View>

      {hiddenOrVaultedEnvelopes.length > 0 && (
        <View className="w-full shrink-0 rounded-md border-2 border-my-black-dark overflow-hidden bg-white mx-4 mb-2" style={{ width: "92%", alignSelf: "center" }}>
          <Pressable
            onPress={() => setShowHiddenSection((prev) => !prev)}
            className="bg-my-black-light px-3 py-2.5 flex-row items-center justify-between"
          >
            <MyText className="text-my-white-light text-sm font-bold">
              Hidden &amp; Vaulted ({hiddenOrVaultedEnvelopes.length})
            </MyText>
            <View className="flex-row items-center gap-2">
              <MyText className="text-my-white-light text-sm font-bold">${hiddenOrVaultedTotal.toFixed(2)}</MyText>
              <Entypo name={showHiddenSection ? "chevron-up" : "chevron-down"} size={18} color="#fff2d9" />
            </View>
          </Pressable>
          {showHiddenSection &&
            hiddenOrVaultedEnvelopes.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => setSelectedEnvelopeId(e.id)}
                className="flex-row items-center justify-between px-3 py-3 border-t border-my-black-dark/15 bg-my-white-light"
              >
                <View className="flex-1 min-w-0 pr-2">
                  <MyText numberOfLines={1} className="text-sm font-semibold text-my-black-dark">
                    {e.name}
                  </MyText>
                  <View className="flex-row gap-1 mt-0.5">
                    {e.vaulted && (
                      <MyText className="text-[9px] font-bold px-1.5 py-[1px] rounded-sm bg-my-blue-dark text-my-white-light">
                        VAULTED
                      </MyText>
                    )}
                    {e.hidden && (
                      <MyText className="text-[9px] font-bold px-1.5 py-[1px] rounded-sm bg-my-black-light text-my-white-light">
                        HIDDEN
                      </MyText>
                    )}
                  </View>
                </View>
                <MyText className="text-sm font-bold text-my-green-dark">
                  ${roundDollars(e.total - e.spent).toFixed(2)}
                </MyText>
              </Pressable>
            ))}
        </View>
      )}

      {isAdding && (
        <Modal onRequestClose={onCloseAdd}>
          {loadingText ? (
            <Loading text={loadingText} asModal={false} />
          ) : (
            <MainEnvelope
              kind="addEnvelope"
              envelope={emptyEnvelope}
              handleSaveEnvelope={handleSaveNewEnvelope}
              handleBack={onCloseAdd}
            />
          )}
        </Modal>
      )}

      {selectedEnvelope && <BigEnvelope envelope={selectedEnvelope} handleBack={() => setSelectedEnvelopeId(null)} />}
    </View>
  );
}
