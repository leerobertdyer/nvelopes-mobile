import { Pressable, View } from "react-native";
import MyIcon, { MyIconType } from "../MyIcon";
import { MyText } from "../MyText";
import { Nvelope } from "../../types";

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
  onTake: (n: Nvelope) => void;
  onAdd: (n: Nvelope) => void;
  onSpend: (b: boolean) => void;
  onSpendAll?: (b: boolean) => void;
}
export default function NvelopeActionBtns({ n, onTake, onAdd, onSpend, onSpendAll }: INvelopeActionBtns) {
  return (
    <View className="flex-row w-full justify-center gap-4 items-center bg-my-white-light px-3 pt-3 pb-[1rem]">
      <ActionBtn label="ADD" icon="ADD" strokeWidth={2} color="white" className="bg-my-green-dark" onPress={() => onAdd(n)} />
      <ActionBtn label="MOVE" icon="TAKE" className="bg-my-blue-dark" onPress={() => onTake(n)} />
      <ActionBtn label="SPEND" icon="CASH" strokeWidth={2} className="bg-my-red-dark" onPress={() => onSpend(false)} />
    </View>
  );
}
