import { Modal, View } from "react-native";
import { MyText } from "../../components/MyText";
import { Picker } from "@react-native-picker/picker";
import { useBudget } from "../../context/BudgetContext/useBudget";
import Btn from "../../components/Buttons/Btn";
import ConfirmOverlay from "../../components/ConfirmOverlay";

interface IBudgetSelector {
  setShowBudgetSelector: (b: boolean) => void;
}
export default function BudgetSelector({ setShowBudgetSelector }: IBudgetSelector) {
  const { activeBudgetId, setActiveBudgetId, budgets } = useBudget();

  return (
    <Modal transparent animationType="fade" onRequestClose={() => setShowBudgetSelector(false)}>
      <ConfirmOverlay borderClassName="border-my-black-dark">
        <MyText className="text-lg font-bold text-my-black-dark text-center">Switch budget</MyText>
        <View className="w-full rounded-md border-2 border-my-black-dark bg-white overflow-hidden">
          <Picker
            style={{
              width: "100%",
              backgroundColor: "#ffffff",
            }}
            id="budget-switcher"
            selectedValue={activeBudgetId ?? ""}
            onValueChange={(e) => {
              if (!e) return;
              setActiveBudgetId(e);
            }}
          >
            {budgets.map((b) => (
              <Picker.Item key={b.id} value={b.id} label={b.name} />
            ))}
          </Picker>
        </View>
        <Btn color="red" w="w-full" h="h-[3.25rem]" text="Done" onPress={() => setShowBudgetSelector(false)} />
      </ConfirmOverlay>
    </Modal>
  );
}