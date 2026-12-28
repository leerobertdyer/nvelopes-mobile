import { Modal, View } from "react-native";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";

interface SplitSnowballPromptModalProps {
  visible: boolean;
  monthlyAmount: number;
  perPayPeriodAmount: number;
  targetName: string;
  onSplit: () => void;
  onKeep: () => void;
}

/**
 * Shown when the snowball is created or grows on a non-monthly pay period and isn't
 * already split - offers to split it across pay periods instead of defaulting either way.
 */
export default function SplitSnowballPromptModal({
  visible,
  monthlyAmount,
  perPayPeriodAmount,
  targetName,
  onSplit,
  onKeep,
}: SplitSnowballPromptModalProps) {
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onKeep}>
      <View className="flex-1 bg-my-black-dark/80 items-center justify-center p-4">
        <View className="bg-my-white-light border-2 border-my-blue-dark rounded-md p-5 w-full max-w-[24rem] items-center gap-3">
          <MyText className="text-3xl">❄️</MyText>
          <MyText className="text-my-black-dark text-center text-lg font-bold">
            Your snowball is now ${monthlyAmount.toFixed(2)}/mo
          </MyText>
          <MyText className="text-my-black-light text-center text-sm">
            Split it across your pay periods (${perPayPeriodAmount.toFixed(2)} each) instead of paying it all at once with
            "{targetName}"?
          </MyText>
          <Btn color="green" w="w-full" h="h-[3.25rem]" text="Split across pay periods" onPress={onSplit} />
          <Btn color="red" w="w-full" h="h-[3.25rem]" text={`Keep with "${targetName}"`} onPress={onKeep} />
        </View>
      </View>
    </Modal>
  );
}
