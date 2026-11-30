import { Modal, ScrollView, View } from "react-native";
import { NvelopesTransaction } from "../../types";
import TinyTransaction from "./TinyTransaction";
import BackButton from "../Nav/BackButton";
import Btn from "../Buttons/Btn";

interface ITransactions {
  transactions: NvelopesTransaction[];
  onClose?: () => void;
}
export default function Transactions({ transactions, onClose }: ITransactions) {
  return (
    <View className="w-full gap-4">
      <ScrollView contentContainerClassName="justify-center bg-blue-400" className="h-fit w-full">
        {transactions.map((t) => (
          <TinyTransaction t={t} key={t.id} />
        ))}
      </ScrollView>
        {onClose && <Btn color="red" text="Back" onPress={onClose} />}
    </View>
  );
}
