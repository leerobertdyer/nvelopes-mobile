import { Picker } from "@react-native-picker/picker";
import { useMemo } from "react";
import { View } from "react-native";
import { dateWithDayOfMonth } from "../../util/payDateAnchor";
import { MyText } from "../MyText";

interface DateDropdownPickerProps {
  value: Date;
  onChange: (date: Date) => void;
  label?: string;
  /** Years before/after today to include */
  yearWindow?: { past: number; future: number };
  className?: string;
}

export default function DateDropdownPicker({
  value,
  onChange,
  label,
  yearWindow = { past: 5, future: 2 },
  className = "",
}: DateDropdownPickerProps) {
  const month = value.getMonth();
  const day = value.getDate();
  const year = value.getFullYear();

  const years = useMemo(() => {
    const now = new Date().getFullYear();
    const out: number[] = [];
    for (let y = now - yearWindow.past; y <= now + yearWindow.future; y++) out.push(y);
    return out;
  }, [yearWindow.past, yearWindow.future]);

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        index: i,
        label: new Date(2000, i, 1).toLocaleString(undefined, { month: "long" }),
      })),
    [],
  );

  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);

  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);

  function emit(nextYear: number, nextMonth: number, nextDay: number) {
    onChange(dateWithDayOfMonth(nextYear, nextMonth, nextDay));
  }

  const pickerStyle = {
    width: "100%" as const,
    backgroundColor: "#fff2d9",
    borderRadius: 8,
  };

  return (
    <View className={`w-full gap-1 ${className}`}>
      {label ? <MyText className="text-my-black-light text-xs">{label}</MyText> : null}
      <View className="flex-row gap-1 w-full">
        <View className="flex-[2]">
          <Picker
            style={pickerStyle}
            selectedValue={month}
            onValueChange={(m) => emit(year, Number(m), Math.min(day, new Date(year, Number(m) + 1, 0).getDate()))}
          >
            {months.map((m) => (
              <Picker.Item key={m.index} label={m.label} value={m.index} />
            ))}
          </Picker>
        </View>
        <View className="flex-1">
          <Picker style={pickerStyle} selectedValue={day} onValueChange={(d) => emit(year, month, Number(d))}>
            {days.map((d) => (
              <Picker.Item key={d} label={String(d)} value={d} />
            ))}
          </Picker>
        </View>
        <View className="flex-1">
          <Picker style={pickerStyle} selectedValue={year} onValueChange={(y) => emit(Number(y), month, day)}>
            {years.map((y) => (
              <Picker.Item key={y} label={String(y)} value={y} />
            ))}
          </Picker>
        </View>
      </View>
    </View>
  );
}