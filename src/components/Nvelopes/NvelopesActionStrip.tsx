import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import Btn from "../Buttons/Btn";
import ConfirmOverlay from "../ConfirmOverlay";
import { MyText } from "../MyText";

interface NvelopesActionStripProps {
  hasEnvelopes: boolean;
  unspentTotal: number;
  onResetAll: () => Promise<boolean>;
  onTakeAll: () => Promise<boolean>;
}

type ConfirmAction = "reset" | "takeAll" | null;

export default function NvelopesActionStrip({
  hasEnvelopes,
  unspentTotal,
  onResetAll,
  onTakeAll,
}: NvelopesActionStripProps) {
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [busy, setBusy] = useState(false);

  if (!hasEnvelopes) return null;

  async function handleConfirm() {
    if (!confirmAction || busy) return;
    setBusy(true);
    const ok = confirmAction === "reset" ? await onResetAll() : await onTakeAll();
    setBusy(false);
    if (ok) setConfirmAction(null);
  }

  return (
    <>
      <View className="w-full flex-row border-t border-my-white-light/20 border-b-2 border-my-black-dark/20 bg-my-white-base">
        <Pressable
          className="flex-1 py-2 items-center border-r border-my-black-dark/20"
          onPress={() => setConfirmAction("reset")}
        >
          <MyText className="text-xs font-bold text-my-black-dark">Reset Nvelopes</MyText>
        </Pressable>
        <Pressable
          className={`flex-1 py-2 items-center ${unspentTotal <= 0 ? "opacity-40" : ""}`}
          disabled={unspentTotal <= 0}
          onPress={() => setConfirmAction("takeAll")}
        >
          <MyText className="text-xs font-bold text-my-black-dark">Take All</MyText>
        </Pressable>
      </View>

      <Modal visible={confirmAction != null} transparent animationType="fade" onRequestClose={() => setConfirmAction(null)}>
        <ConfirmOverlay borderClassName="border-my-black-dark">
          <MyText className="text-my-black-dark text-center text-lg font-bold">
            {confirmAction === "reset" ? "Reset all nvelopes?" : "Take all unspent?"}
          </MyText>
          <MyText className="text-my-black-dark text-center text-sm">
            {confirmAction === "reset" ? (
              <>
                Set every nvelope to <MyText className="font-bold">$0.00</MyText> (total and spent). Payments and available
                budget stay the same.
              </>
            ) : (
              <>
                Move <MyText className="font-bold">${unspentTotal.toFixed(2)}</MyText> unspent into available budget. Each
                nvelope's total will match what you've already spent.
              </>
            )}
          </MyText>
          <View className="gap-2 items-center justify-center w-full mt-1">
            <Btn
              color="gold"
              w="w-full"
              h="h-[3.25rem]"
              text={busy ? "Working…" : "Confirm"}
              disabled={busy}
              onPress={handleConfirm}
            />
            <Btn color="red" w="w-full" h="h-[3.25rem]" text="Go Back" disabled={busy} onPress={() => setConfirmAction(null)} />
          </View>
        </ConfirmOverlay>
      </Modal>
    </>
  );
}