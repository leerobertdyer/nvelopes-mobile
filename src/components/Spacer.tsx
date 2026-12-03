import { View } from "react-native";

interface ISpacer {
  w?: number;
  h?: number;
}
export default function Spacer({ w = 1, h = 1 }: ISpacer) {
  const c = `w-[${w}rem] h-[${h}rem]`
  return <View className={c} />;
}
