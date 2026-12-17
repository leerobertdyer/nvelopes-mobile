import { useState } from "react";
import { Modal, View } from "react-native";
import Toast from "react-native-toast-message";
import { NvelopesTransaction } from "../../types";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";
import { format } from "date-fns";
import ConfirmOverlay from "../ConfirmOverlay";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { deleteTransaction } from "../../firebase/editData";
import { getTransactionActorLabel, getTransactionDescription } from "../../util/util";

export default function BigTransaction({
  t,
  onClose,
  onDeleted,
}: {
  t: NvelopesTransaction;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const { user } = useAuth();
  const { budgets, activeBudgetId } = useBudget();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const actor = getTransactionActorLabel(t);
  const workingTimestamp = t.modifiedAt ?? t.createdAt;
  const isOwner = !!user && budgets.find((b) => b.id === activeBudgetId)?.ownerId === user.uid;

  async function handleDelete() {
    if (!activeBudgetId || isDeleting) return;
    setIsDeleting(true);
    try {
      const ok = await deleteTransaction(t.id, activeBudgetId);
      if (ok) {
        Toast.show({ type: "success", text1: "Transaction record deleted" });
        onDeleted?.();
        onClose();
      } else {
        Toast.show({ type: "error", text1: "Failed to delete transaction" });
        setConfirmingDelete(false);
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <ConfirmOverlay borderClassName="border-my-black-dark">
        <MyText className="text-xl font-bold text-my-black-dark text-center">Transaction</MyText>
        <View className="gap-1 items-center">
          <MyText className="text-my-black-dark text-sm">{format(workingTimestamp.toDate(), "MMM d, yyyy • h:mm a")}</MyText>
          <MyText className="text-my-black-light text-xs uppercase">By {actor}</MyText>
          <MyText className="text-center text-my-black-dark text-sm mt-1">{getTransactionDescription(t)}</MyText>
          {t.note ? (
            <MyText className="text-center text-my-black-light text-sm">{`Reason: ${t.note}`}</MyText>
          ) : null}
        </View>
        {confirmingDelete ? (
          <View className="gap-2 items-center w-full">
            <MyText className="text-center text-my-red-dark text-sm font-bold">Delete this record?</MyText>
            <MyText className="text-center text-my-black-light text-xs">
              This only removes the history entry. It won’t undo the spend or payment.
            </MyText>
            <Btn
              onPress={handleDelete}
              color="red"
              w="w-full"
              h="h-[3.25rem]"
              text={isDeleting ? "Deleting…" : "Delete record"}
              disabled={isDeleting}
            />
            <Btn onPress={() => setConfirmingDelete(false)} color="gold" w="w-full" h="h-[3.25rem]" text="Cancel" disabled={isDeleting} />
          </View>
        ) : (
          <View className="gap-2 items-center w-full">
            <Btn onPress={onClose} color="red" w="w-full" h="h-[3.25rem]" text="Close" />
            {isOwner && (
              <Btn onPress={() => setConfirmingDelete(true)} color="gold" subtle w="w-full" h="h-[3.25rem]" text="Delete record" />
            )}
          </View>
        )}
      </ConfirmOverlay>
    </Modal>
  );
}
