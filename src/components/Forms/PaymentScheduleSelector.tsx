import { View } from "react-native";
import Btn from "../Buttons/Btn";
import { MyText } from "../MyText";

interface IPaymentScheduleSelector {
  onSelect: (schedule: "ONE_TIME" | "RECURRING") => void;
}

function OptionSubtitle({ children }: { children: string }) {
  return <MyText className="text-xs text-center text-my-white-light/90">{children}</MyText>;
}

/** Step 2 of the payment wizard: does this happen once, or repeat on a schedule? */
export default function PaymentScheduleSelector({ onSelect }: IPaymentScheduleSelector) {
  return (
    <View className="justify-center items-center gap-4 w-full shrink-0">
      <Btn color="green" shadow onPress={() => onSelect("ONE_TIME")} text="ONE TIME">
        <OptionSubtitle>Happens once — car repair, gift, single bill...</OptionSubtitle>
      </Btn>

      <Btn color="blue" shadow onPress={() => onSelect("RECURRING")} text="RECURRING">
        <OptionSubtitle>Repeats on a schedule — rent, loan payment...</OptionSubtitle>
      </Btn>
    </View>
  );
}
