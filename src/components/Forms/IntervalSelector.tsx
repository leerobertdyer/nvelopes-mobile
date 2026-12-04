import { BIWEEKLY, MONTHLY, PAY_PERIOD_INTERVALS, WEEKLY, YEARLY } from "../../constants";
import type { Interval } from "../../types";
import { View } from "react-native";
import { MyText } from "../MyText";
import { Picker } from "@react-native-picker/picker";
import PayPeriodIntervalChips from "./PayPeriodIntervalChips";
import type { PayPeriodInterval } from "../../constants";

interface IntervalSelectorProps {
  value: Interval | null;
  onChange: (interval: Interval) => void;
  label?: string;
  className?: string;
  /** payPeriod = weekly/biweekly/monthly chips or picker; payment = includes yearly bills/debts */
  variant?: "payPeriod" | "payment";
}

export default function IntervalSelector({
  value,
  onChange,
  label = "Change Budget Interval",
  className = "",
  variant = "payment",
}: IntervalSelectorProps) {
  if (variant === "payPeriod") {
    const chipValue =
      value && (PAY_PERIOD_INTERVALS as readonly string[]).includes(value) ? (value as PayPeriodInterval) : null;
    return (
      <View className={`w-full items-center ${className}`}>
        {label ? <MyText className="text-my-white-dark text-center w-full mb-2">{label}</MyText> : null}
        <PayPeriodIntervalChips value={chipValue} onChange={onChange} />
      </View>
    );
  }

  return (
    <View className={`w-full p-2 rounded-md my-4 items-center ${className}`}>
      {label && <MyText className="text-my-white-dark text-center w-full">{label}</MyText>}
      <Picker
        style={{
          width: "70%",
          backgroundColor: "#fff2d9",
          borderRadius: 9,
        }}
        selectedValue={value ?? ""}
        onValueChange={(e) => onChange(e.toUpperCase() as Interval)}
        className="w-full border-2 bg-my-white-light p-2 rounded-md my-4 text-my-black-dark"
      >
        <Picker.Item value="" enabled={false} label="Select Interval" />
        <Picker.Item value={WEEKLY} label="Weekly" />
        <Picker.Item value={BIWEEKLY} label="Bi-Weekly" />
        <Picker.Item value={MONTHLY} label="Monthly" />
        <Picker.Item value={YEARLY} label="Yearly" />
      </Picker>
    </View>
  );
}