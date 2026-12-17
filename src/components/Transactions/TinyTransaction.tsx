import { Pressable, View } from "react-native";
import { NvelopesTransaction } from "../../types";
import { MyText } from "../MyText";
import { format } from "date-fns";
import BigTransaction from "./BigTransaction";
import { memo, useState } from "react";
import { getTransactionActorLabel, getTransactionDescription } from "../../util/util";

/** Lowercase just the first letter so "Spent $5 from X" reads naturally after the actor's name. */
function lowercaseFirstChar(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

function TinyTransaction({ t, onDeleted }: { t: NvelopesTransaction; onDeleted?: (id: string) => void }) {
  const actor = getTransactionActorLabel(t);
  const description = lowercaseFirstChar(getTransactionDescription(t));
  const localTime = format(t.createdAt.toDate(), "h:mm a");
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState<NvelopesTransaction | null>(null);

  function handleSelectTransaction(t: NvelopesTransaction) {
    setTransactionToEdit(t);
    setShowTransactionModal(true);
  }

  function resetState() {
    setShowTransactionModal(false);
    setTransactionToEdit(null);
  }

  if (showTransactionModal && transactionToEdit)
    return <BigTransaction t={transactionToEdit} onClose={resetState} onDeleted={() => onDeleted?.(t.id)} />;

  return (
    <Pressable onPress={() => handleSelectTransaction(t)} className="border-b border-my-black-dark/15 bg-my-white-base">
      <View className="flex-row items-center px-4 py-2.5 w-full">
        <MyText className="flex-1 underline text-my-blue-dark text-sm" numberOfLines={2}>
          {`${actor} ${description} at ${localTime}`}
          {t.note ? ` — ${t.note}` : ""}
        </MyText>
      </View>
    </Pressable>
  );
}

export default memo(TinyTransaction);
