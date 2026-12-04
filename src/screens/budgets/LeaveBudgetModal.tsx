import { Modal, View } from "react-native";
import { MyText } from "../../components/MyText";
import Btn from "../../components/Buttons/Btn";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { leaveBudget } from "../../firebase/budgets";
import Toast from "react-native-toast-message";
import ConfirmOverlay from "../../components/ConfirmOverlay";

export default function LeaveBudgetModal({
  isLeavingBudget,
  setIsLeavingBudget,
  setShowLeaveBudgetConfirm,
}: {
  isLeavingBudget: boolean;
  setIsLeavingBudget: (b: boolean) => void;
  setShowLeaveBudgetConfirm: (b: boolean) => void;
}) {
  const { user } = useAuth();
  const { activeBudgetId, setActiveBudgetId, refetchBudgets, budgets } = useBudget();

  async function handleLeaveBudgetConfirm() {
    if (!user || !activeBudgetId) return;
    setIsLeavingBudget(true);
    try {
      const ok = await leaveBudget(user.uid, activeBudgetId);
      setShowLeaveBudgetConfirm(false);
      if (ok) {
        await refetchBudgets();
        const next = budgets.find((b) => b.id !== activeBudgetId)?.id ?? null;
        setActiveBudgetId(next);
        Toast.show({ type: "success", text1: "You left the budget" });
      } else {
        Toast.show({ type: "error", text1: "Failed to leave budget" });
      }
    } finally {
      setIsLeavingBudget(false);
    }
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={() => setShowLeaveBudgetConfirm(false)}>
      <ConfirmOverlay borderClassName="border-my-black-dark">
        <MyText className="text-xl text-my-black-dark font-bold text-center">Leave this budget?</MyText>
        <MyText className="text-my-black-dark text-center text-sm">
          You will no longer see or edit this budget. Your data elsewhere is unaffected.
        </MyText>
        {isLeavingBudget && <MyText className="text-my-black-light text-sm">Leaving…</MyText>}
        <View className="gap-2 items-center justify-center w-full mt-1">
          <Btn color="gold" w="w-full" h="h-[3.25rem]" text="Leave Budget" disabled={isLeavingBudget} onPress={handleLeaveBudgetConfirm} />
          <Btn color="red" w="w-full" h="h-[3.25rem]" text="Cancel" onPress={() => setShowLeaveBudgetConfirm(false)} />
        </View>
      </ConfirmOverlay>
    </Modal>
  );
}