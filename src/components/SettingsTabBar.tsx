import { Pressable, View } from "react-native";
import { MyText } from "./MyText";

export type SettingsTab = "BUDGET" | "ACCOUNT";

export default function SettingsTabBar({
  tab,
  setTab,
}: {
  tab: SettingsTab;
  setTab: (t: SettingsTab) => void;
}) {
  return (
    <View className="flex-row justify-around bg-my-white-base h-[3rem] m-auto w-full rounded-xl border-2 border-my-black-dark overflow-hidden mb-4">
      <Pressable
        className={`justify-center px-2 w-[50%] ${tab === "BUDGET" ? "bg-my-white-dark" : ""}`}
        onPress={() => setTab("BUDGET")}
      >
        <MyText numberOfLines={1} className="text-center font-semibold">
          Budget
        </MyText>
      </Pressable>
      <View className="h-full w-[1px] bg-my-black-dark" />
      <Pressable
        className={`justify-center px-2 w-[50%] ${tab === "ACCOUNT" ? "bg-my-white-dark" : ""}`}
        onPress={() => setTab("ACCOUNT")}
      >
        <MyText numberOfLines={1} className="text-center font-semibold">
          Account
        </MyText>
      </Pressable>
    </View>
  );
}