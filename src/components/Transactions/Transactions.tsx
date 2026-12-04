import { useMemo } from "react";
import { ScrollView, View } from "react-native";
import { NvelopesTransaction } from "../../types";
import TinyTransaction from "./TinyTransaction";
import Btn from "../Buttons/Btn";
import { MyText } from "../MyText";

interface ITransactions {
  transactions: NvelopesTransaction[];
  onClose?: () => void;
  /** When true, renders as a bordered card without an inner ScrollView (parent scrolls). */
  embedded?: boolean;
}

export default function Transactions({ transactions, onClose, embedded = false }: ITransactions) {
  const sorted = useMemo(
    () => [...transactions].sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis()),
    [transactions],
  );

  const rows =
    sorted.length === 0 ? (
      <View className="py-6 px-4 items-center bg-my-white-light">
        <MyText className="text-my-black-light text-sm text-center">No transactions yet.</MyText>
      </View>
    ) : (
      sorted.map((t) => <TinyTransaction t={t} key={t.id} />)
    );

  if (embedded) {
    return (
      <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className="w-full bg-my-green-dark px-3 py-2.5">
          <MyText className="text-my-white-light text-sm font-bold">All transactions</MyText>
        </View>
        {rows}
      </View>
    );
  }

  return (
    <View className="w-full gap-4">
      <ScrollView contentContainerClassName="justify-center" className="h-fit w-full">
        {rows}
      </ScrollView>
      {onClose && <Btn color="red" text="Back" onPress={onClose} />}
    </View>
  );
}