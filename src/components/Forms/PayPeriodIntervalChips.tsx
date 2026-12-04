import { Pressable, View } from "react-native";
import { PAY_PERIOD_INTERVALS, type PayPeriodInterval } from "../../constants";
import { MyText } from "../MyText";

const LABELS: Record<PayPeriodInterval, string> = {
  WEEKLY: "Weekly",
  BIWEEKLY: "Bi-Weekly",
  MONTHLY: "Monthly",
};

interface PayPeriodIntervalChipsProps {
  value: PayPeriodInterval | null;
  onChange: (interval: PayPeriodInterval) => void;
  disabled?: boolean;
}

export default function PayPeriodIntervalChips({ value, onChange, disabled }: PayPeriodIntervalChipsProps) {
  return (
    <View className="flex-row flex-wrap justify-center gap-2 w-full">
      {PAY_PERIOD_INTERVALS.map((interval) => {
        const selected = value === interval;
        return (
          <Pressable
            key={interval}
            disabled={disabled}
            onPress={() => onChange(interval)}
            className={`px-3 py-2 rounded-md border-2 border-my-black-dark ${
              selected ? "bg-my-blue-dark scale-105" : "bg-my-white-light"
            }`}
          >
            <MyText
              className={`text-center ${selected ? "text-my-white-light font-bold text-base" : "text-my-black-dark text-sm"}`}
            >
              {LABELS[interval]}
            </MyText>
          </Pressable>
        );
      })}
    </View>
  );
}