import { ReactNode } from "react";
import { View } from "react-native";

interface ConfirmOverlayProps {
  children: ReactNode;
  borderClassName?: string;
  /** `overlay` = dim scrim; `screen` = full cream canvas (inline flows). */
  variant?: "overlay" | "screen";
}

export default function ConfirmOverlay({
  children,
  borderClassName = "border-my-red-dark",
  variant = "overlay",
}: ConfirmOverlayProps) {
  const outerClassName =
    variant === "screen"
      ? "flex-1 w-full bg-my-white-light items-center justify-center p-4"
      : "w-full h-full bg-my-black-dark/90 items-center justify-center p-4";

  return (
    <View className={outerClassName}>
      <View
        className={`w-full max-w-[24rem] bg-my-white-light border-2 ${borderClassName} rounded-md p-5 gap-3 items-center`}
      >
        {children}
      </View>
    </View>
  );
}