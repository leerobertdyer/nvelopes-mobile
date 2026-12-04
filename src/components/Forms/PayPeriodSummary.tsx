import { Pressable, View } from "react-native";
import type { Interval } from "../../types";
import { PAY_PERIOD_INTERVALS } from "../../constants";
import type { PayPeriodInterval } from "../../constants";
import { MyText } from "../MyText";
import PayPeriodPreview from "./PayPeriodPreview";
import { payPeriodLabel, payScheduleSummaryLine } from "./payPeriodLabels";

function asPayPeriodInterval(i: Interval | null): PayPeriodInterval | null {
  return i != null && (PAY_PERIOD_INTERVALS as readonly string[]).includes(i) ? (i as PayPeriodInterval) : null;
}

export default function PayPeriodSummary({
  interval,
  payDate,
  onChangeSchedule,
}: {
  interval: Interval | null;
  payDate: Date | null;
  onChangeSchedule: () => void;
}) {
  const payPeriod = asPayPeriodInterval(interval);

  return (
    <View className="w-full gap-2">
      <MyText className="text-my-black-light text-xs">Pay schedule</MyText>
      <View className="gap-1">
        <MyText className="text-my-black-dark font-semibold">{payPeriodLabel(payPeriod)}</MyText>
        <MyText className="text-my-black-dark text-sm">{payScheduleSummaryLine(payPeriod, payDate)}</MyText>
      </View>
      <PayPeriodPreview interval={payPeriod} payDate={payDate} />
      <Pressable onPress={onChangeSchedule} className="pt-1">
        <MyText className="text-my-blue-dark text-sm font-semibold underline">Change schedule</MyText>
      </Pressable>
    </View>
  );
}