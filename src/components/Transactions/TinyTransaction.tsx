import { Pressable, View } from "react-native";
import { NvelopesTransaction } from "../../types";
import { MyText } from "../MyText";
import { format } from "date-fns";
import BigTransaction from "./BigTransaction";
import { memo, useState } from "react";
import { getTransactionDescription } from "../../util/util";

function TinyTransaction({ t, onDeleted }: { t: NvelopesTransaction; onDeleted?: (id: string) => void }) {
  const description = getTransactionDescription(t);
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
    <Pressable onPress={() => handleSelectTransaction(t)} className="border-b border-my-black-dark/15">
      <View className="flex-row items-center justify-between px-3 w-full h-[3.5rem] bg-my-white-base gap-4">
        <View className="w-10 h-10 ml-4 rounded-md bg-my-white-light border border-my-black-light mr-4">
          <View className="h-2 bg-my-red-base" />
          <View className="flex-1 items-center justify-center">
            <MyText className="text-sm font-bold">{format(t.createdAt.toDate(), "M/d")}</MyText>
          </View>
        </View>
        <MyText className={`flex-1 underline text-my-blue-dark text-sm`} numberOfLines={1}>
          {t.note ? `${description} — ${t.note}` : description}
        </MyText>
      </View>
    </Pressable>
  );
}

export default memo(TinyTransaction);
