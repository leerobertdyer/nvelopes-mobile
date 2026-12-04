import { View } from "react-native";
import type { Interval } from "../../types";
import { MONTHLY } from "../../constants";
import type { PayPeriodInterval } from "../../constants";
import { PAY_PERIOD_INTERVALS } from "../../constants";
import { monthlyAnchorFromDayOfMonth } from "../../util/payDateAnchor";
import { startOfDay } from "date-fns";
import PayPeriodIntervalTabs from "./PayPeriodIntervalTabs";
import PayDateAnchorEditor from "./PayDateAnchorEditor";
import { MyText } from "../MyText";

function isPayPeriodInterval(i: Interval | null): i is PayPeriodInterval {
  return i != null && (PAY_PERIOD_INTERVALS as readonly string[]).includes(i);
}

interface PayPeriodSetupSectionProps {
  interval: Interval | null;
  onIntervalChange: (interval: PayPeriodInterval) => void;
  payDate: Date | null;
  onPayDateChange: (date: Date) => void;
  intervalDisabled?: boolean;
  theme?: "light" | "dark";
}

export default function PayPeriodSetupSection({
  interval,
  onIntervalChange,
  payDate,
  onPayDateChange,
  intervalDisabled,
  theme = "light",
}: PayPeriodSetupSectionProps) {
  const payPeriod = isPayPeriodInterval(interval) ? interval : null;
  const labelMuted = theme === "dark" ? "text-my-white-dark" : "text-my-black-light";
  const scheduleLabel = payPeriod === MONTHLY ? "Budget month starts" : "Last payday";

  function handleIntervalChange(next: PayPeriodInterval) {
    onIntervalChange(next);
    if (next === MONTHLY) {
      onPayDateChange(monthlyAnchorFromDayOfMonth(1));
    } else if (!payDate || interval === MONTHLY) {
      onPayDateChange(startOfDay(new Date()));
    }
  }

  return (
    <View className="w-full gap-4">
      <View className="gap-2">
        <MyText className={`text-xs ${labelMuted}`}>Pay period</MyText>
        <PayPeriodIntervalTabs value={payPeriod} onChange={handleIntervalChange} disabled={intervalDisabled} />
      </View>

      <View className="gap-2">
        <MyText className={`text-xs ${labelMuted}`}>{scheduleLabel}</MyText>
        <PayDateAnchorEditor
          interval={payPeriod}
          payDate={payDate}
          onChange={onPayDateChange}
          theme={theme}
        />
      </View>
    </View>
  );
}