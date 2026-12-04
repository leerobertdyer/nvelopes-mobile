import { Pressable, View } from "react-native";
import { PAY_PERIOD_INTERVALS, type PayPeriodInterval } from "../../constants";
import { MyText } from "../MyText";

const LABELS: Record<PayPeriodInterval, string> = {
  WEEKLY: "Weekly",
  BIWEEKLY: "Bi-Weekly",
  MONTHLY: "Monthly",
};

interface PayPeriodIntervalTabsProps {
  value: PayPeriodInterval | null;
  onChange: (interval: PayPeriodInterval) => void;
  disabled?: boolean;
}

export default function PayPeriodIntervalTabs({ value, onChange, disabled }: PayPeriodIntervalTabsProps) {
  return (
    <View className="flex-row bg-my-white-base h-[3rem] w-full rounded-xl border-2 border-my-black-dark overflow-hidden">
      {PAY_PERIOD_INTERVALS.map((interval, index) => {
        const selected = value === interval;
        return (
          <View key={interval} className="flex-1 flex-row h-full">
            {index > 0 && <View className="h-full w-[1px] bg-my-black-dark" />}
            <Pressable
              disabled={disabled}
              className={`flex-1 justify-center px-1 ${selected ? "bg-my-white-dark" : ""}`}
              onPress={() => onChange(interval)}
            >
              <MyText numberOfLines={1} className={`text-center ${selected ? "font-bold" : "text-sm"}`}>
                {LABELS[interval]}
              </MyText>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}