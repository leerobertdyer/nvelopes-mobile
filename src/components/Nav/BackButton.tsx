import { Pressable } from "react-native";
import MyIcon from "../MyIcon";

interface IBackButton {
  onBack: () => void;
  bottom?: number;
  left?: number;
}
export default function BackButton({ onBack, bottom = 50, left = 30 }: IBackButton) {
  return (
    <Pressable
      onPress={onBack}
      style={{ position: "absolute", bottom, left, zIndex: 9999 }}
      className="w-[50px] h-[50px] bg-my-white-base justify-center items-center rounded-lg"
    >
      <MyIcon type="BACK" size={30} />
    </Pressable>
  );
}
