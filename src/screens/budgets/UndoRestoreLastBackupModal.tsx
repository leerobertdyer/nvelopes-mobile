import { View } from "react-native";
import { MyText } from "../../components/MyText";
import Btn from "../../components/Buttons/Btn";
import { useAuth } from "../../context/AuthContext/useAuth";
import { AsyncStorageBackup, restoreFromAsyncStorageBackup } from "../../firebase/editData";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import Toast from "react-native-toast-message";
import ConfirmOverlay from "../../components/ConfirmOverlay";

export default function UndoRestoreLastBackup({
  setShowUndoConfirm,
  asyncStorageBackup,
  setAsyncStorageBackup,
}: {
  setShowUndoConfirm: (b: boolean) => void;
  asyncStorageBackup: AsyncStorageBackup;
  setAsyncStorageBackup: (a: AsyncStorageBackup | null) => void;
}) {
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();
  const {
    setPayments,
    setEnvelopes,
    setTotalSpendingBudget,
    setSnowball,
    setSnowballSplit,
    setSnowballPaidDates,
    setSnowballTargetPaymentId,
  } = useDatabase();

  async function handleUndoRestore() {
    if (!user || !asyncStorageBackup || !activeBudgetId) return;
    const restored = await restoreFromAsyncStorageBackup(user, activeBudgetId);
    if (restored) {
      setPayments(restored.payments);
      setEnvelopes(restored.envelopes);
      setTotalSpendingBudget(restored.totalSpendingBudget);
      setSnowball(restored.snowball);
      setSnowballSplit(restored.snowballSplit);
      setSnowballPaidDates(restored.snowballPaidDates);
      setSnowballTargetPaymentId(restored.snowballTargetPaymentId);
      setAsyncStorageBackup(null);
      setShowUndoConfirm(false);
      Toast.show({ type: "success", text1: "Restore undone successfully" });
    } else {
      Toast.show({ type: "error", text1: "Failed to undo restore" });
    }
  }

  if (!asyncStorageBackup) return null;

  return (
    <ConfirmOverlay variant="screen" borderClassName="border-my-black-dark">
      <MyText className="text-xl text-my-black-dark font-bold text-center">Undo last restore?</MyText>
      <MyText className="text-my-black-dark text-center text-sm">
        This will restore your data to the state before the last restore.
      </MyText>
      <View className="w-full gap-1">
        <MyText className="text-my-black-light text-sm text-center">
          Budget: ${Number(asyncStorageBackup.data.totalSpendingBudget).toFixed(2)}
        </MyText>
        <MyText className="text-my-black-light text-sm text-center">
          {asyncStorageBackup.data.payments?.length ?? 0} payments · {asyncStorageBackup.data.envelopes?.length ?? 0}{" "}
          nvelopes
        </MyText>
      </View>
      <View className="gap-2 items-center justify-center w-full mt-1">
        <Btn color="gold" w="w-full" h="h-[3.25rem]" text="Confirm" onPress={handleUndoRestore} />
        <Btn color="red" w="w-full" h="h-[3.25rem]" text="Cancel" onPress={() => setShowUndoConfirm(false)} />
      </View>
    </ConfirmOverlay>
  );
}