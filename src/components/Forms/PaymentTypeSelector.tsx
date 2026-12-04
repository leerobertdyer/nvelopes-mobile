import { View } from "react-native";
import Btn from "../Buttons/Btn";
import { MyText } from "../MyText";

interface IPaymentTypeSelector {
  onSelect: (type: "BILL" | "DEBT" | "ONE_TIME") => void;
  onSkip?: () => void;
  onBack?: () => void;
  skipText?: string;
}

function OptionSubtitle({ children, onLightBg }: { children: string; onLightBg?: boolean }) {
  return (
    <MyText className={`text-xs text-center ${onLightBg ? "text-my-black-dark/85" : "text-my-white-light/90"}`}>
      {children}
    </MyText>
  );
}

export default function PaymentTypeSelector({
  onSelect,
  onSkip,
  onBack,
  skipText = "Skip - I'll add payments later",
}: IPaymentTypeSelector) {
  return (
    <View
      className={`
    justify-center
    items-center 
    gap-4 
    w-full
    shrink-0`}
    >
      <Btn color="gold" shadow onPress={() => onSelect("BILL")} text="BILL">
        <OptionSubtitle onLightBg>Utilities, Subscriptions, Rent...</OptionSubtitle>
      </Btn>

      <Btn color="blue" shadow onPress={() => onSelect("DEBT")} text="DEBT">
        <OptionSubtitle>Loans, Credit Cards, etc.</OptionSubtitle>
      </Btn>

      <Btn color="green" shadow onPress={() => onSelect("ONE_TIME")} text="ONE TIME">
        <OptionSubtitle>Car repair, gift, single bill...</OptionSubtitle>
      </Btn>

      {onSkip && <Btn color="green" shadow onPress={onSkip} text={skipText}></Btn>}

      {onBack && <Btn color="red" shadow onPress={onBack} text="Go Back"></Btn>}
    </View>
  );
}
