import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { format } from "date-fns";
import type { Interval } from "../../types";
import { BIWEEKLY, MONTHLY, WEEKLY } from "../../constants";
import {
  biweeklyAnchorFromDayOfWeek,
  DAY_NAMES,
  inferBiweeklyWeeksAgo,
  inferDayOfMonthFromAnchor,
  inferDayOfWeekFromAnchor,
  monthlyAnchorFromDayOfMonth,
  PAY_DATE_HELP,
  weeklyAnchorFromDayOfWeek,
} from "../../util/payDateAnchor";
import DateDropdownPicker from "./DateDropdownPicker";
import { MyText } from "../MyText";

interface PayDateAnchorEditorProps {
  interval: Interval | null;
  payDate: Date | null;
  onChange: (date: Date) => void;
  showExactDatePicker?: boolean;
  theme?: "light" | "dark";
}

export default function PayDateAnchorEditor({
  interval,
  payDate,
  onChange,
  showExactDatePicker = false,
  theme = "light",
}: PayDateAnchorEditorProps) {
  const anchor = payDate ?? new Date();
  const [dayOfWeek, setDayOfWeek] = useState(() => inferDayOfWeekFromAnchor(anchor));
  const [biweeklyWeeksAgo, setBiweeklyWeeksAgo] = useState<0 | 1>(() => inferBiweeklyWeeksAgo(anchor));
  const [dayOfMonth, setDayOfMonth] = useState(() => inferDayOfMonthFromAnchor(anchor));
  const [exactDate, setExactDate] = useState(anchor);

  useEffect(() => {
    if (!payDate) return;
    setDayOfWeek(inferDayOfWeekFromAnchor(payDate));
    setBiweeklyWeeksAgo(inferBiweeklyWeeksAgo(payDate));
    setDayOfMonth(inferDayOfMonthFromAnchor(payDate));
    setExactDate(payDate);
  }, [payDate?.getTime()]);

  const help = interval ? PAY_DATE_HELP[interval] : undefined;
  const muted = theme === "dark" ? "text-my-white-dark" : "text-my-black-light";
  const text = theme === "dark" ? "text-my-white-light" : "text-my-black-dark";

  const biweeklyOptions = useMemo(() => {
    const recent = weeklyAnchorFromDayOfWeek(dayOfWeek);
    const prior = biweeklyAnchorFromDayOfWeek(dayOfWeek, 1);
    return [
      { weeksAgo: 0 as const, label: `Most recent: ${format(recent, "EEE, MMM d")}` },
      { weeksAgo: 1 as const, label: `The one before: ${format(prior, "EEE, MMM d")}` },
    ];
  }, [dayOfWeek]);

  const dayOfMonthPicker = useMemo(() => Array.from({ length: 31 }, (_, i) => i + 1), []);

  if (!interval) {
    return <MyText className={`text-sm ${muted}`}>Choose how often you’re paid first.</MyText>;
  }

  return (
    <View className="w-full gap-3">
      {help ? <MyText className={`text-xs ${muted}`}>{help}</MyText> : null}

      {interval === WEEKLY && (
        <View className="gap-2">
          <MyText className={`text-xs font-semibold ${text}`}>Payday</MyText>
          <View className="flex-row flex-wrap gap-2 justify-center">
            {DAY_NAMES.map((name, i) => (
              <Pressable
                key={name}
                onPress={() => {
                  setDayOfWeek(i);
                  onChange(weeklyAnchorFromDayOfWeek(i));
                }}
                className={`px-3 py-1.5 rounded-md border border-my-black-dark ${
                  dayOfWeek === i ? "bg-my-green-dark" : "bg-my-white-light"
                }`}
              >
                <MyText
                  className={`text-sm ${dayOfWeek === i ? "text-my-white-light font-bold" : "text-my-black-dark"}`}
                >
                  {name}
                </MyText>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {interval === BIWEEKLY && (
        <View className="gap-3">
          <View className="gap-2">
            <MyText className={`text-xs font-semibold ${text}`}>Payday weekday</MyText>
            <View className="flex-row flex-wrap gap-2 justify-center">
              {DAY_NAMES.map((name, i) => (
                <Pressable
                  key={name}
                  onPress={() => {
                    setDayOfWeek(i);
                    onChange(biweeklyAnchorFromDayOfWeek(i, biweeklyWeeksAgo));
                  }}
                  className={`px-3 py-1.5 rounded-md border border-my-black-dark ${
                    dayOfWeek === i ? "bg-my-green-dark" : "bg-my-white-light"
                  }`}
                >
                  <MyText
                    className={`text-sm ${dayOfWeek === i ? "text-my-white-light font-bold" : "text-my-black-dark"}`}
                  >
                    {name}
                  </MyText>
                </Pressable>
              ))}
            </View>
          </View>
          <View className="gap-2">
            <MyText className={`text-xs font-semibold ${text}`}>Most recent paycheck</MyText>
            {biweeklyOptions.map((opt) => (
              <Pressable
                key={opt.weeksAgo}
                onPress={() => {
                  setBiweeklyWeeksAgo(opt.weeksAgo);
                  onChange(biweeklyAnchorFromDayOfWeek(dayOfWeek, opt.weeksAgo));
                }}
                className={`px-3 py-2 rounded-md border-2 border-my-black-dark ${
                  biweeklyWeeksAgo === opt.weeksAgo ? "bg-my-blue-dark" : "bg-my-white-light"
                }`}
              >
                <MyText
                  className={`text-sm text-center ${
                    biweeklyWeeksAgo === opt.weeksAgo ? "text-my-white-light font-bold" : "text-my-black-dark"
                  }`}
                >
                  {opt.label}
                </MyText>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {interval === MONTHLY && (
        <View className="gap-2">
          <MyText className={`text-xs font-semibold ${text}`}>Day of month</MyText>
          <Picker
            style={{ width: "100%", backgroundColor: "#fff2d9", borderRadius: 8 }}
            selectedValue={dayOfMonth}
            onValueChange={(d) => {
              const dom = Number(d);
              setDayOfMonth(dom);
              onChange(monthlyAnchorFromDayOfMonth(dom));
            }}
          >
            {dayOfMonthPicker.map((d) => (
              <Picker.Item key={d} label={`${d}`} value={d} />
            ))}
          </Picker>
        </View>
      )}

      {showExactDatePicker && (
        <View className="gap-1 pt-2 border-t border-my-black-dark/20">
          <MyText className={`text-xs ${muted}`}>Pick a date</MyText>
          <DateDropdownPicker
            value={exactDate}
            onChange={(d) => {
              setExactDate(d);
              onChange(d);
            }}
          />
        </View>
      )}

      {payDate && (
        <MyText className={`text-xs text-center ${muted}`}>
          Budget anchor: {format(payDate, "EEE, MMM d, yyyy")}
        </MyText>
      )}
    </View>
  );
}