import { Pressable } from "react-native";
import MyIcon from "../MyIcon";

interface IBottomIcon {
  kind: "DELETE" | "EDIT";
  onPress: () => void;
  stroke?: string;
  fill?: string;
  strokeWidth?: number;
  bottom?: number;
  right?: number;
}
export default function BottomIcon({
  kind,
  onPress,
  stroke = "black",
  fill = "black",
  strokeWidth = 1,
  bottom = 50,
  right = 20,
}: IBottomIcon) {
  return (
    <Pressable onPress={onPress} style={{ position: "absolute", bottom, right, zIndex: 9999 }} className=" w-[50px] h-[50px] items-center justify-center">
      <MyIcon type={kind} size={35} color={stroke} fill={fill} strokeWidth={strokeWidth} />
    </Pressable>
  );
}
