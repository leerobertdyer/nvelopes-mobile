import { Pressable, View } from "react-native";
import type { BaseToastProps } from "react-native-toast-message";
import { MyText } from "./MyText";

function NvelopeToastCard({
  variant,
  text1,
  text2,
  onPress,
}: BaseToastProps & { variant: "success" | "error" }) {
  const headerBg = variant === "success" ? "bg-my-green-dark" : "bg-my-red-dark";
  const headerLabel = variant === "success" ? "Saved" : "Heads up";

  return (
    <Pressable onPress={onPress} className="w-[92%] self-center">
      <View className="rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className={`${headerBg} px-3 py-1.5`}>
          <MyText className="text-my-white-light text-xs font-bold">{headerLabel}</MyText>
        </View>
        <View className="bg-my-white-light px-3 py-2.5">
          {text1 ? (
            <MyText className="text-my-black-dark font-semibold text-sm leading-snug">{text1}</MyText>
          ) : null}
          {text2 ? <MyText className="text-my-black-light text-xs mt-1 leading-snug">{text2}</MyText> : null}
        </View>
      </View>
    </Pressable>
  );
}

export const nvelopeToastConfig = {
  success: (props: BaseToastProps) => <NvelopeToastCard variant="success" {...props} />,
  error: (props: BaseToastProps) => <NvelopeToastCard variant="error" {...props} />,
};