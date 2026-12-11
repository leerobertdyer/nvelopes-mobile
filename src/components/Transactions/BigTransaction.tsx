import { Modal, View } from "react-native";
import { NvelopesTransaction } from "../../types";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";
import { format } from "date-fns";
import ConfirmOverlay from "../ConfirmOverlay";
import { useAuth } from "../../context/AuthContext/useAuth";
import { getTransactionActorLabel } from "../../util/util";

export default function BigTransaction({
  t,
  onClose,
}: {
  t: NvelopesTransaction;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const actor = getTransactionActorLabel(t, user);
  const workingTimestamp = t.modifiedAt ?? t.createdAt;

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <ConfirmOverlay borderClassName="border-my-black-dark">
        <MyText className="text-xl font-bold text-my-black-dark text-center">Transaction</MyText>
        <View className="gap-1 items-center">
          <MyText className="text-my-black-dark">{format(workingTimestamp.toDate(), "MM/dd/yyyy")}</MyText>
          <MyText className="text-my-black-dark">{actor}</MyText>
          <MyText className="text-center text-my-black-dark text-sm">{t.description}</MyText>
          {t.note ? (
            <MyText className="text-center text-my-black-light text-sm">{`Reason: ${t.note}`}</MyText>
          ) : null}
        </View>
        <Btn onPress={onClose} color="red" w="w-full" h="h-[3.25rem]" text="Close" />
      </ConfirmOverlay>
    </Modal>
  );
}
