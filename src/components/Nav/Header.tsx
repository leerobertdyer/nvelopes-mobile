import { useEffect, useState } from "react";
import { getDaysToNextPayDate } from "../../util/util";
import { roundDollars } from "../../util/bankStyleMoney";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { Pressable, View } from "react-native";
import { MyText } from "../MyText";
import EditSpendingBudget from "../Forms/EditSpendingBudget";
import MyIcon from "../MyIcon";
export default function Header({ handleAddCash, handleSpendCash }: { handleSpendCash: () => void; handleAddCash: () => void }) {
  const { totalSpendingBudget: rawTotalSpendingBudget, payPeriodInterval, payDate } = useDatabase();
  // Guard against tiny float drift from repeated add/subtract so the header never
  // shows a false "-0.00" in red when the budget is actually exactly zero.
  const totalSpendingBudget = roundDollars(rawTotalSpendingBudget);
  const [daysTillReset, setDaysTillReset] = useState(0);
  const [showEditSpendingBudget, setShowEditSpendingBudget] = useState(false);

  // Handle Display for payPeriod and remaining Budget
  useEffect(() => {
    if (!payDate || !payPeriodInterval) {
      setDaysTillReset(0);
      return;
    }
    const daysToNextPayDate = getDaysToNextPayDate(payPeriodInterval, payDate);
    setDaysTillReset(daysToNextPayDate);
  }, [payPeriodInterval, payDate, totalSpendingBudget]);

  if (showEditSpendingBudget) return <EditSpendingBudget handleBack={() => setShowEditSpendingBudget(false)} />;

  function DayCounter() {
    return (
      <View
        className={`mr-4 w-1/3 h-14 items-center justify-center border-2 border-my-white-light rounded-md ${daysTillReset > 3 ? "bg-my-red-dark" : "bg-my-green-dark"}`}
      >
        <MyText
          className={`text-xl text-my-white-light py-[.3rem] px-3 font-bold  text-center
              `}
        >
          {daysTillReset} {daysTillReset > 1 ? "days" : daysTillReset === 1 ? "day" : "days"}
        </MyText>
      </View>
    );
  }

  function BudgetDisplay() {
    return (
      <View
        className={`rounded-md border-2 border-my-white-light  h-14 justify-center 
            ${totalSpendingBudget < 0 ? "bg-my-red-dark" : totalSpendingBudget === 0 ? "bg-my-black-light" : "bg-my-green-dark"}`}
      >
        <MyText
          onPress={() => setShowEditSpendingBudget(true)}
          className={`text-xl text-my-white-light py-[.3rem] px-3 font-bold text-center
              `}
        >
          ${totalSpendingBudget.toFixed(2)}
        </MyText>
      </View>
    );
  }

  function CashButtonBadge({ sign }: { sign: "+" | "−" }) {
    return (
      <View className="absolute -top-1.5 -right-1.5 h-[1.1rem] min-w-[1.1rem] px-0.5 rounded-full border border-my-black-dark bg-my-white-light items-center justify-center">
        <MyText className="text-[11px] font-bold text-my-black-dark leading-none">{sign}</MyText>
      </View>
    );
  }

  function AddCash() {
    return (
      <Pressable
        onPress={handleAddCash}
        className="relative bg-my-green-light border-2 border-my-black-dark rounded-lg p-[1px] h-[3.25rem] w-[3.25rem] justify-center items-center"
        accessibilityLabel="Add cash to budget"
      >
        <CashButtonBadge sign="+" />
        <MyIcon type={"CASH"} size={30} strokeWidth={6} />
      </Pressable>
    );
  }

  function RemoveCash() {
    return (
      <Pressable
        onPress={handleSpendCash}
        className="relative bg-my-red-light border-2 border-my-black-dark rounded-lg p-[1px] h-[3.25rem] w-[3.25rem] justify-center items-center"
        accessibilityLabel="Spend cash from budget"
      >
        <CashButtonBadge sign="−" />
        <MyIcon type={"CASH"} size={30} strokeWidth={6} />
      </Pressable>
    );
  }

  return (
    <View className="w-full mb-2">
      <View className="flex-row justify-center items-center gap-2 w-screen px-6">
        <DayCounter />
        <View className="flex-row justify-start items-center gap-[2px]">
          <RemoveCash />
          <BudgetDisplay />
          <AddCash />
        </View>
      </View>
    </View>
  );
}
