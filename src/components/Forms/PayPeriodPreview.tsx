import { format, startOfDay } from "date-fns";
import firestore from "@react-native-firebase/firestore";
import { View } from "react-native";
import type { PayPeriodInterval } from "../../constants";
import { calculateCurrentIntervalStart, getIntervalDateRange, getNextPayDate } from "../../util/util";
import { MyText } from "../MyText";

interface PayPeriodPreviewProps {
  interval: PayPeriodInterval | null;
  payDate: Date | null;
  theme?: "light" | "dark";
}

export default function PayPeriodPreview({ interval, payDate, theme = "light" }: PayPeriodPreviewProps) {
  if (!interval || !payDate) return null;

  const anchor = startOfDay(payDate);
  const periodStart = calculateCurrentIntervalStart(anchor, interval);
  const { end: periodEnd } = getIntervalDateRange(interval, periodStart);
  const nextPay = getNextPayDate(interval, firestore.Timestamp.fromDate(anchor));

  const box = theme === "dark" ? "bg-my-black-light/40 border-my-white-dark/30" : "bg-my-white-base/80 border-my-black-dark/20";
  const label = theme === "dark" ? "text-my-white-dark" : "text-my-black-light";
  const value = theme === "dark" ? "text-my-white-light" : "text-my-black-dark";

  return (
    <View className={`w-full rounded-md border px-3 py-2.5 gap-1 ${box}`}>
      <MyText className={`text-xs ${label}`}>Preview</MyText>
      <MyText className={`text-sm ${value}`}>
        This period: {format(periodStart, "MMM d")} – {format(periodEnd, "MMM d")}
      </MyText>
      <MyText className={`text-sm ${value}`}>Next period starts: {format(nextPay, "EEE, MMM d")}</MyText>
    </View>
  );
}