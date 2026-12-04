import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { MyText } from "../MyText";
import {
  centsToDollars,
  dollarsToCents,
  formatCentsForDisplay,
} from "../../util/bankStyleMoney";

const MAX_CENTS = 999999999999;

interface MoneyInputProps {
  value: number;
  onChange: (dollars: number) => void;
  id?: string;
  label?: string;
  labelColor?: string;
  placeholder?: string;
  allowNegative?: boolean;
  w?: string;
  surface?: "saturated" | "light";
}

export default function MoneyInput({
  value,
  onChange,
  label,
  labelColor,
  placeholder = "0.00",
  allowNegative = false,
  w = "w-[90%]",
  surface = "saturated",
}: MoneyInputProps) {
  const fieldClass =
    surface === "light"
      ? "bg-white border-2 border-my-black-dark rounded-md p-2 w-full max-w-[20rem] text-my-black-dark text-center"
      : "bg-my-white-light border-2 border-my-white-dark rounded-md p-2 w-full max-w-[20rem] text-my-black-dark text-center";
  const inputRef = useRef<TextInput>(null);
  const cents = dollarsToCents(value);
  const displayStr = formatCentsForDisplay(cents);
  const [isNegative, setIsNegative] = useState(cents < 0);

  useEffect(() => {
    if (cents !== 0) setIsNegative(cents < 0);
  }, [cents]);

  function applySign(negative: boolean, text: string) {
    const digits = text.replace(/[^0-9]/g, "");
    if (digits === "") {
      onChange(0);
      return;
    }
    const newCents = Math.min(parseInt(digits, 10), MAX_CENTS);
    onChange(negative ? -centsToDollars(newCents) : centsToDollars(newCents));
  }

  function handleChangeText(text: string) {
    applySign(isNegative, text);
  }

  function toggleSign() {
    const next = !isNegative;
    setIsNegative(next);
    applySign(next, displayStr); // re-run current digits under the new sign
  }

  // function handleChangeText(text: string) {
  //   const digitsOnly = text.replace(/[^0-9]/g, "");

  //   if (digitsOnly === "") {
  //     onChange(0);
  //     return;
  //   }

  //   const newCents = parseInt(digitsOnly, 10);
  //   if (newCents > MAX_CENTS) return;
  //   const dollars = centsToDollars(newCents);
  //   onChange(isNegative ? -dollars : dollars);
  // }

  return (
    <View className={`${w} m-auto gap-2 items-center justify-center`}>
      {label != null && label !== "" && (
        <MyText
          className={`
          ${surface === "light" || labelColor === "black" ? "text-my-black-dark" : "text-my-white-light"}
          p-2 w-full 
          text-center`}
        >
          {label}
        </MyText>
      )}
      {allowNegative ? (
        <View className="flex-row w-[20rem] gap-2 items-center">
          <TextInput
            ref={inputRef}
            keyboardType={"number-pad"}
            value={displayStr}
            onChangeText={handleChangeText}
            placeholder={placeholder}
            selection={{ start: displayStr.length, end: displayStr.length }}
            className={fieldClass}
          />
          <Pressable
            onPress={() => {
             toggleSign()
            }}
            className="bg-my-white-dark rounded-md w-[1.75rem] h-[1.75rem] justify-center items-center"
          >
            <MyText className="text-center text-my-black-dark">
              {isNegative ? "+" : "-"}
            </MyText>
          </Pressable>
        </View>
      ) : (
        <TextInput
          ref={inputRef}
          keyboardType={"number-pad"}
          value={displayStr}
          onChangeText={handleChangeText}
          placeholder={placeholder}
          selection={{ start: displayStr.length, end: displayStr.length }}
          className={fieldClass}
        />
      )}
    </View>
  );
}
