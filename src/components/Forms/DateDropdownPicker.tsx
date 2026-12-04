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
  yearWindow = { past: 15, future: 1 },
  className = "",
}: DateDropdownPickerProps) {
  const month = value.getMonth();
  const day = value.getDate();
  const year = value.getFullYear();

  const years = useMemo(() => {
    const now = new Date().getFullYear();
    const min = now - yearWindow.past;
    const max = now + yearWindow.future;
    const set = new Set<number>();
    for (let y = min; y <= max; y++) set.add(y);
    if (!Number.isNaN(year)) set.add(year);
    return Array.from(set).sort((a, b) => a - b);
  }, [yearWindow.past, yearWindow.future, year]);

  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        index: i,
        label: new Date(2000, i, 1).toLocaleString(undefined, { month: "short" }),
      })),
    [],
  );

  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);

  const days = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);
  const safeDay = Math.min(day, daysInMonth);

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
          <Picker
            style={pickerStyle}
            selectedValue={safeDay}
            onValueChange={(d) => emit(year, month, Number(d))}
          >
            {days.map((d) => (
              <Picker.Item key={d} label={String(d)} value={d} />
            ))}
          </Picker>
        </View>
        <View className="flex-[1.2]">
          <Picker
            style={pickerStyle}
            selectedValue={years.includes(year) ? year : years[years.length - 1]}
            onValueChange={(y) => emit(Number(y), month, safeDay)}
          >
            {years.map((y) => (
              <Picker.Item key={y} label={String(y)} value={y} />
            ))}
          </Picker>
        </View>
      </View>
    </View>
  );
}