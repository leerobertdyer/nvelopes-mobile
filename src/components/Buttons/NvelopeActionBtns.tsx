import { Pressable, View } from "react-native";
import MyIcon, { MyIconType } from "../MyIcon";
import { MyText } from "../MyText";
import { Nvelope } from "../../types";
import Btn from "./Btn";

interface ActionBtnProps {
  label: string;
  icon: string;
  className: string; // background color
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  strokeWidth?: number;
}

function ActionBtn({ label, icon, className, onPress, disabled, color = "white", strokeWidth = 1 }: ActionBtnProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`${className} border-2 border-my-black-dark rounded-lg p-[1px] h-[6rem] w-[6rem] ${disabled ? "opacity-40" : ""}`}
    >
      <View className="flex-1 pt-2 justify-center items-center">
        <MyIcon color={color} strokeWidth={strokeWidth} type={icon as MyIconType} />
      </View>
      <MyText className="text-sm w-full text-center text-my-white-light">{label}</MyText>
    </Pressable>
  );
}

interface INvelopeActionBtns {
  n: Nvelope;
  onTake: () => void;
  onAdd: (n: Nvelope) => void;
  onSpend: (b: boolean) => void;
  onClose: () => void;
  amount: number;
}
export default function NvelopeActionBtns({ n, onTake, onAdd, onSpend, onClose, amount }: INvelopeActionBtns) {
  return (
    <View className="w-full">
      <View className="flex-row w-full h-fit justify-center gap-4 items-center bg-my-white-light px-3 pt-3 pb-[1rem]">
        <ActionBtn
          disabled={amount === 0}
          label="ADD"
          icon="ADD"
          strokeWidth={1}
          color="white"
          className="bg-my-green-dark"
          onPress={() => onAdd(n)}
        />
        <ActionBtn disabled={amount === 0} label="MOVE" icon="TAKE" className="bg-my-blue-dark" onPress={() => onTake()} />
        <ActionBtn
          disabled={amount === 0}
          label="SPEND"
          icon="CASH"
          strokeWidth={2}
          className="bg-my-red-dark"
          onPress={() => onSpend(false)}
        />
      </View>
      <Btn color="red" text="Close" onPress={onClose} />
    </View>
  );
}
