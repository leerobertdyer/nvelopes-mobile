import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { startOfDay } from "date-fns";
import type { Interval } from "../../types";
import { BIWEEKLY, MONTHLY, WEEKLY } from "../../constants";
import { inferDayOfMonthFromAnchor, monthlyAnchorFromDayOfMonth } from "../../util/payDateAnchor";
import DateDropdownPicker from "./DateDropdownPicker";
import { MyText } from "../MyText";
import PayPeriodPreview from "./PayPeriodPreview";
import type { PayPeriodInterval } from "../../constants";

interface PayDateAnchorEditorProps {
  interval: Interval | null;
  payDate: Date | null;
  onChange: (date: Date) => void;
  theme?: "light" | "dark";
}

function asPayPeriodInterval(interval: Interval | null): PayPeriodInterval | null {
  if (interval === WEEKLY || interval === BIWEEKLY || interval === MONTHLY) return interval;
  return null;
}

export default function PayDateAnchorEditor({
  interval,
  payDate,
  onChange,
  theme = "light",
}: PayDateAnchorEditorProps) {
  const payPeriod = asPayPeriodInterval(interval);
  const [lastPayday, setLastPayday] = useState<Date>(() => startOfDay(payDate ?? new Date()));
  const [monthStartDay, setMonthStartDay] = useState(() => inferDayOfMonthFromAnchor(payDate ?? monthlyAnchorFromDayOfMonth(1)));

  useEffect(() => {
    if (!payDate) return;
    setLastPayday(startOfDay(payDate));
    setMonthStartDay(inferDayOfMonthFromAnchor(payDate));
  }, [payDate?.getTime()]);

  const muted = theme === "dark" ? "text-my-white-dark" : "text-my-black-light";
  const dayPicker = useMemo(() => Array.from({ length: 31 }, (_, i) => i + 1), []);

  if (!payPeriod) {
    return <MyText className={`text-sm ${muted}`}>Choose a pay period first.</MyText>;
  }

  const weeklyCopy =
    "Pick any recent payday. We’ll line up your weeks from that date—last paycheck vs next doesn’t change the pattern.";
  const monthlyCopy =
    "Which day should each new budget month start? The 1st is common; if you budget around a mid-month payday, pick that day instead.";

  return (
    <View className="w-full gap-3">
      {(payPeriod === WEEKLY || payPeriod === BIWEEKLY) && (
        <View className="gap-2">
          <MyText className={`text-xs ${muted}`}>{weeklyCopy}</MyText>
          <DateDropdownPicker
            value={lastPayday}
            onChange={(d) => {
              const day = startOfDay(d);
              setLastPayday(day);
              onChange(day);
            }}
          />
        </View>
      )}

      {payPeriod === MONTHLY && (
        <View className="gap-2">
          <MyText className={`text-xs ${muted}`}>{monthlyCopy}</MyText>
          <Picker
            style={{ width: "100%", backgroundColor: "#fff2d9", borderRadius: 8 }}
            selectedValue={monthStartDay}
            onValueChange={(d) => {
              const dom = Number(d);
              setMonthStartDay(dom);
              onChange(monthlyAnchorFromDayOfMonth(dom));
            }}
          >
            {dayPicker.map((d) => (
              <Picker.Item key={d} label={d === 1 ? "1st of the month" : `Day ${d}`} value={d} />
            ))}
          </Picker>
        </View>
      )}

      <PayPeriodPreview interval={payPeriod} payDate={payDate} theme={theme} />
    </View>
  );
}