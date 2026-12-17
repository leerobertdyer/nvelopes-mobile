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

function sumRemaining(list: Nvelope[]): number {
  return roundDollars(list.reduce((acc, n) => n.total - n.spent + acc, 0));
}

export default function Nvelopes({ isAdding, onCloseAdd }: { isAdding: boolean; onCloseAdd: () => void }) {
  const { envelopes, setEnvelopes } = useDatabase();
  const { activeBudgetId, budgets } = useBudget();
  const activeBudgetName = budgets.find((b) => b.id === activeBudgetId)?.name ?? "Budget";
  const { loadingText, saveNewEnvelope, resetAllEnvelopeAmounts, takeAllUnspentFromEnvelopes } = useEnvelopeActions();

  const [selectedEnvelopeId, setSelectedEnvelopeId] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [showVaulted, setShowVaulted] = useState(false);

  const selectedEnvelope = selectedEnvelopeId ? (envelopes.find((e) => e.id === selectedEnvelopeId) ?? null) : null;

  const visibleEnvelopes = envelopes.filter((e) => !e.hidden && !e.vaulted);
  // Combined list is only used by reorder so nothing hidden/vaulted is ever dropped on save.
  const hiddenOrVaultedEnvelopes = envelopes.filter((e) => e.hidden || e.vaulted);
  // An envelope that is both hidden and vaulted shows up in the vaulted stack only,
  // so every hidden/vaulted envelope lands in exactly one stack.
  const vaultedEnvelopes = envelopes.filter((e) => e.vaulted);
  const hiddenEnvelopes = envelopes.filter((e) => e.hidden && !e.vaulted);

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

  const nvelopesTotal = sumRemaining(visibleEnvelopes);
  const hiddenTotal = sumRemaining(hiddenEnvelopes);
  const vaultedTotal = sumRemaining(vaultedEnvelopes);

  return (
    <View className="w-full flex-1 mb-4 ">
      <View className="w-full">
        <View className="w-full bg-my-black-light px-4 py-2.5 flex-row items-center justify-between">
          <MyText numberOfLines={1} className="text-my-white-light text-sm font-semibold">
            {activeBudgetName}
          </MyText>
          <View className="flex-row items-center gap-2 ">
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

      <EnvelopeStack
        title="Emergency Funds"
        envelopes={vaultedEnvelopes}
        total={vaultedTotal}
        expanded={showVaulted}
        onToggle={() => setShowVaulted((prev) => !prev)}
        onSelect={setSelectedEnvelopeId}
        headerClassName="bg-my-red-dark"
        rowClassName="bg-white"
      />
      <EnvelopeStack
        title="Hidden"
        envelopes={hiddenEnvelopes}
        total={hiddenTotal}
        expanded={showHidden}
        onToggle={() => setShowHidden((prev) => !prev)}
        onSelect={setSelectedEnvelopeId}
        headerClassName="bg-my-black-light"
        rowClassName="bg-my-black-base/20"
      />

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

interface EnvelopeStackProps {
  title: string;
  envelopes: Nvelope[];
  total: number;
  expanded: boolean;
  onToggle: () => void;
  onSelect: (id: string) => void;
  headerClassName: string;
  rowClassName: string;
}

/** Collapsible list of envelopes with a tappable header showing the count and combined remaining total. */
function EnvelopeStack({
  title,
  envelopes,
  total,
  expanded,
  onToggle,
  onSelect,
  headerClassName,
  rowClassName,
}: EnvelopeStackProps) {
  if (envelopes.length === 0) return null;

  return (
    <View
      className="w-full shrink-0 rounded-md border-2 border-my-black-dark overflow-hidden mx-4 mb-2"
      style={{ width: "92%", alignSelf: "center" }}
    >
      <Pressable onPress={onToggle} className={`${headerClassName} px-3 py-2.5 flex-row items-center justify-between w-full`}>
        <MyText className="text-my-white-light text-sm font-bold">
          {title} ({envelopes.length})
        </MyText>
        <View className="flex-row items-center gap-2">
          <MyText className="text-my-white-light text-sm font-bold">${total.toFixed(2)}</MyText>
          <Entypo name={expanded ? "chevron-up" : "chevron-down"} size={18} color="#fff2d9" />
        </View>
      </Pressable>
      {expanded &&
        envelopes.map((e) => (
          <Pressable
            key={e.id}
            onPress={() => onSelect(e.id)}
            className={`flex-row items-center justify-between px-3 py-3 border-t border-my-black-dark/15 ${rowClassName}`}
          >
            <View className="min-w-0 pr-2">
              <MyText numberOfLines={1} className="text-sm font-semibold text-my-black-dark">
                {e.name}
              </MyText>
              {e.vaulted && e.hidden && (
                <MyText className="self-start mt-0.5 text-[9px] font-bold px-1.5 py-[1px] rounded-sm bg-my-black-light text-my-white-light">
                  ALSO HIDDEN
                </MyText>
              )}
            </View>
            <MyText className="text-sm font-bold text-my-green-dark">${roundDollars(e.total - e.spent).toFixed(2)}</MyText>
          </Pressable>
        ))}
    </View>
  );
}
