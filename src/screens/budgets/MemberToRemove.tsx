import { Modal, View } from "react-native";
import { MyText } from "../../components/MyText";
import Btn from "../../components/Buttons/Btn";
import Toast from "react-native-toast-message";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { removeMemberFromBudget } from "../../firebase/budgets";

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
      const ok = await removeMemberFromBudget(
        user.uid,
        activeBudgetId,
        memberToRemove,
      );
      setMemberToRemove(null);
      if (ok) {
        await refetchBudgets();
        Toast.show({ type: "success", text1: "Member removed" });
      } else {
        Toast.show({ type: "error", text1: "Failed to remove member" });
      }
    } catch {
      Toast.show({ type: "error", text1: "Failed to remove member" });
    }
  }
  return (
    <Modal>
      <View className="bg-my-black-dark h-full justify-center items-center">
        <View className="bg-my-blue-dark h-fit w-full justify-center items-center py-8 gap-4">
          <View className="text-center w-full">
            <MyText className="text-xl text-my-white-dark mb-2 bg-my-red-dark w-full text-center">
              Remove {memberDisplayName}?
            </MyText>
            <MyText className="text-my-white-light text-center">
              They will lose access to this budget.
            </MyText>
          </View>
          <Btn
            color="gold"
            text="Remove member"
            disabled={isLeavingBudget}
            onPress={handleRemoveMemberConfirm}
          />
          <Btn
            color="red"
            text="Cancel"
            onPress={() => setMemberToRemove(null)}
          />
        </View>
      </View>
    </Modal>
  );
}
