import { ScrollView, View } from "react-native";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { useState } from "react";
import { createBudget } from "../../firebase/budgets";
import { Interval } from "../../types";
import Btn from "../../components/Buttons/Btn";
import BudgetSettingsFields from "../../components/Forms/BudgetSettingsFields";
import { useAuth } from "../../context/AuthContext/useAuth";
import EditSpendingBudget from "../../components/Forms/EditSpendingBudget";
import Input from "../../components/Input";
import Toast from "react-native-toast-message";
import { DateData } from "react-native-calendars";
import DeleteBudgetModal from "./DeleteBudgetModal";
import BudgetDetails from "./BudgetDetails";
import BudgetSelector from "./BudgetSelector";
import BackButton from "../../components/Nav/BackButton";

export default function BudgetSettings({ handleClose }: { handleClose: () => void }) {
  const { activeBudgetId, setActiveBudgetId, refetchBudgets, budgets } = useBudget();

  const { user } = useAuth();

  const [showBudgetSelector, setShowBudgetSelector] = useState(false);

  const [isCreatingBudget, setIsCreatingBudget] = useState(false);
  const [showCreateBudgetModal, setShowCreateBudgetModal] = useState(false);
  const [isEditingCash, setIsEditingCash] = useState(false);

  // Create New Budget
  const [newBudgetInterval, setNewBudgetInterval] = useState<Interval | null>();
  const [newBudgetName, setNewBudgetName] = useState("");
  const [newBudgetPayDate, setNewBudgetPayDate] = useState<Date | null>();

  const [showDeleteBudgetConfirm, setShowDeleteBudgetConfirm] = useState(false);

  const budget = budgets.find((b) => b.id === activeBudgetId);

  async function handleCreateBudget(): Promise<boolean> {
    if (!user || !newBudgetPayDate || !newBudgetInterval) return false;
    const name = newBudgetName.trim() || `${user.email}'s Budget`;
    setIsCreatingBudget(true);
    try {
      const budgetId = await createBudget(user, name, newBudgetPayDate, newBudgetInterval);
      if (budgetId) {
        setNewBudgetName("");
        setNewBudgetPayDate(null);
        setNewBudgetInterval(null);
        await refetchBudgets();
        setActiveBudgetId(budgetId);
        Toast.show({ type: "success", text1: `Budget "${name}" created` });
        return true;
      } else {
        Toast.show({ type: "error", text1: "Failed to create budget" });
        return false;
      }
    } finally {
      setIsCreatingBudget(false);
    }
  }

  function handleCalendarChange(d: DateData) {
    const newDate = new Date(d.year, d.month - 1, d.day);
    setNewBudgetPayDate(newDate);
  }

  if (showDeleteBudgetConfirm) return <DeleteBudgetModal setShowDeleteBudgetConfirm={setShowDeleteBudgetConfirm} />;

  if (isEditingCash) {
    return <EditSpendingBudget handleBack={() => setIsEditingCash(false)} />;
  }

  if (showCreateBudgetModal && budget)
    return (
      <ScrollView className="py-[2rem] gap-2">
        <View className="items-center gap-4 w-full text-center">
          <Input
            id="new-budget-name"
            label="New budget name"
            placeholder="e.g. Household"
            value={newBudgetName}
            onChange={(e) => setNewBudgetName(e)}
          />
          <BudgetSettingsFields
            budgetMeta={budget}
            mode="create"
            intervalValue={newBudgetInterval}
            onIntervalChange={(i) => setNewBudgetInterval(i)}
            payDate={newBudgetPayDate ?? null}
            onPayDateChange={handleCalendarChange}
            intervalLabel="Pay period interval"
          />
        </View>
        <View className="gap-2 py-4">
          <Btn
            text="Save"
            color="gold"
            onPress={async () => {
              const ok = await handleCreateBudget();
              if (ok) setShowCreateBudgetModal(false);
            }}
            disabled={isCreatingBudget || !newBudgetPayDate || !newBudgetInterval}
          />
          <Btn text="Go Back" color="red" onPress={() => setShowCreateBudgetModal(false)} />
        </View>
      </ScrollView>
    );

  if (showBudgetSelector) return <BudgetSelector setShowBudgetSelector={setShowBudgetSelector} />;
  return (
    <View className="justify-start gap-14 h-full">
      <View className="justify-center items-center">
        <View className="w-[90%] h-fit mb-2 border-2 rounded-md">
          {budget && <BudgetDetails setShowDeleteBudgetConfirm={setShowDeleteBudgetConfirm} />}
        </View>
      </View>
      <View className="gap-2 mb-4">
        <Btn text="New Budget" h="h-[3rem]" color="green" onPress={() => setShowCreateBudgetModal(true)} />
        <Btn text="Switch Budgets" h="h-[3rem]" color="gold" onPress={() => setShowBudgetSelector(true)} />
      </View>
      <BackButton bottom={10} onBack={() => handleClose()} />
    </View>
  );
}
