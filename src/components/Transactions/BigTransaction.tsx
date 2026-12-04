import { Modal, View } from "react-native";
import { NvelopesTransaction } from "../../types";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";
import { format } from "date-fns";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { useEffect, useState } from "react";
import ConfirmOverlay from "../ConfirmOverlay";

export default function BigTransaction({
  t,
  onClose,
}: {
  t: NvelopesTransaction;
  onClose: () => void;
}) {
  const { envelopes, payments } = useDatabase();
  const isEnvelopeOrPayment = !!t.nvelopeOrPaymentId;
  const [transactionDesc, setTransactionDesc] = useState("");

  useEffect(() => {
    if (isEnvelopeOrPayment) {
      const envelope = envelopes.find((e) => e.id === t.nvelopeOrPaymentId);
      if (envelope) {
        const name = `${envelope.name}`;
        const desc = createDesc(name);
        setTransactionDesc(desc);
      } else {
        const payment = payments.find((p) => p.id === t.nvelopeOrPaymentId);
        if (payment) {
          const name = `${payment.name}`;
          const desc = createDesc(name);
          setTransactionDesc(desc);
        }
      }
    }
  }, [envelopes, payments, isEnvelopeOrPayment, t]);

  function createDesc(name: string): string {
    const workingTimestamp = t.modifiedAt ?? t.createdAt;
    const workingDate = format(workingTimestamp.toDate(), "MM/dd/yyyy");
    switch (t.type) {
      case "EDIT":
        return `On ${workingDate}, ${t.createdBy} manually edited "${name}".`;
      case "EXTRA":
        return `On ${workingDate}, ${t.createdBy} paid $${t.amount} extra towards "${name}".`;
      case "FILL":
        return `On ${workingDate}, ${t.createdBy} added $${t.amount} to "${name}".`;
      case "SPEND":
        return `On ${workingDate}, ${t.createdBy} spent $${t.amount} from "${name}".`;
      case "PAID":
        return `On ${workingDate}, ${t.createdBy} toggled "${name}" as Paid/Unpaid`;
      default:
        return t.description ?? "";
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <ConfirmOverlay borderClassName="border-my-black-dark">
        <MyText className="text-xl font-bold text-my-black-dark text-center">Transaction</MyText>
        {transactionDesc ? (
          <MyText className="text-center text-my-black-dark text-sm">{transactionDesc}</MyText>
        ) : (
          <View className="gap-1 items-center">
            <MyText className="text-my-black-dark">{format(t.createdAt.toDate(), "MM/dd/yyyy")}</MyText>
            <MyText className="text-my-black-dark">{t.createdBy}</MyText>
            <MyText className="text-center text-my-black-dark text-sm">{t.description}</MyText>
          </View>
        )}
        <Btn onPress={onClose} color="red" w="w-full" h="h-[3.25rem]" text="Close" />
      </ConfirmOverlay>
    </Modal>
  );
}