import { View } from "react-native";
import BackButton from "./BackButton";
import EllipsisMenu from "./ElipsisMenu";

interface IFooter {
  onBack: () => void;
  onSelect: () => void;
  bg?: string;
}
export default function Footer({ onBack, onSelect, bg = "my-white-light" }: IFooter) {
  return (
    <View className={`absolute bottom-0 w-full h-[8rem] bg-${bg} justify-between p-4`}>
      <BackButton onBack={onBack} />
      <EllipsisMenu onSelect={onSelect} />
    </View>
  );
}
