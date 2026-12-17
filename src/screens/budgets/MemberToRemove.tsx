import { Modal, View } from "react-native";
import { MyText } from "../../components/MyText";
import Btn from "../../components/Buttons/Btn";
import Toast from "react-native-toast-message";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { removeMemberFromBudget } from "../../firebase/budgets";
import ConfirmOverlay from "../../components/ConfirmOverlay";
import { reportError } from "../../util/errorLogger";

interface IMemberToRemove {
  isLeavingBudget: boolean;
  memberToRemove: string;
  memberDisplayName: string;
  setMemberToRemove: (s: string | null) => void;
}
export default function MemberToRemove({
  isLeavingBudget,
  memberToRemove,
  memberDisplayName,
  setMemberToRemove,
}: IMemberToRemove) {
  const { user } = useAuth();
  const { activeBudgetId, refetchBudgets } = useBudget();

  async function handleRemoveMemberConfirm() {
    if (!user || !activeBudgetId || !memberToRemove) return;
    try {
      const ok = await removeMemberFromBudget(user.uid, activeBudgetId, memberToRemove);
      setMemberToRemove(null);
      if (ok) {
        await refetchBudgets();
        Toast.show({ type: "success", text1: "Member removed" });
      } else {
        Toast.show({ type: "error", text1: "Failed to remove member" });
      }
    } catch (e) {
      reportError(e, { area: "budgets", action: "removeMember" });
      Toast.show({ type: "error", text1: "Failed to remove member" });
    }
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={() => setMemberToRemove(null)}>
      <ConfirmOverlay>
        <MyText className="text-xl text-my-red-dark font-bold text-center">Remove {memberDisplayName}?</MyText>
        <MyText className="text-my-black-dark text-center text-sm">They will lose access to this budget.</MyText>
        <View className="gap-2 items-center justify-center w-full mt-1">
          <Btn color="gold" w="w-full" h="h-[3.25rem]" text="Remove member" disabled={isLeavingBudget} onPress={handleRemoveMemberConfirm} />
          <Btn color="red" w="w-full" h="h-[3.25rem]" text="Cancel" onPress={() => setMemberToRemove(null)} />
        </View>
      </ConfirmOverlay>
    </Modal>
  );
}