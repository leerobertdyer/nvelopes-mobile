import { Modal } from "react-native";
import { MyText } from "../../components/MyText";
import { useState } from "react";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { deleteBudgetAsOwner } from "../../firebase/budgets";
import Toast from "react-native-toast-message";
import Btn from "../../components/Buttons/Btn";
import ConfirmOverlay from "../../components/ConfirmOverlay";

export default function DeleteBudgetModal({ setShowDeleteBudgetConfirm }: { setShowDeleteBudgetConfirm: (b: boolean) => void }) {
  const { user } = useAuth();
  const { activeBudgetId, setActiveBudgetId, refetchBudgets, budgets } = useBudget();

  const [isDeletingBudget, setIsDeletingBudget] = useState(false);

  async function handleDeleteBudgetConfirm() {
    if (!user || !activeBudgetId) return;
    setIsDeletingBudget(true);
    try {
      const ok = await deleteBudgetAsOwner(user.uid, activeBudgetId);
      setShowDeleteBudgetConfirm(false);
      if (ok) {
        await refetchBudgets();
        const next = budgets.find((b) => b.id !== activeBudgetId)?.id ?? null;
        setActiveBudgetId(next);
        Toast.show({ type: "success", text1: "Budget deleted" });
      } else {
        Toast.show({ type: "error", text1: "Failed to delete budget" });
      }
    } finally {
      setIsDeletingBudget(false);
    }
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={() => setShowDeleteBudgetConfirm(false)}>
      <ConfirmOverlay>
        <MyText className="text-xl text-my-red-dark font-bold text-center">Delete this budget?</MyText>
        <MyText className="text-my-black-dark text-center text-sm">
          All data (nvelopes, payments) will be permanently deleted. All members will lose access.{" "}
          <MyText className="text-my-red-dark font-bold">This cannot be undone.</MyText>
        </MyText>
        {isDeletingBudget && <MyText className="text-my-black-light text-sm">Deleting…</MyText>}
        <View className="gap-2 items-center justify-center w-full mt-1">
          <Btn color="gold" w="w-full" h="h-[3.25rem]" text="Delete Budget" disabled={isDeletingBudget} onPress={handleDeleteBudgetConfirm} />
          <Btn color="red" w="w-full" h="h-[3.25rem]" text="Go Back" onPress={() => setShowDeleteBudgetConfirm(false)} />
        </View>
      </ConfirmOverlay>
    </Modal>
  );
}