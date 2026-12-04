import Entypo from "@expo/vector-icons/Entypo";
import { ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

type AccordionProps = {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  contentClassName?: string;
};

export function Accordion({ title, children, defaultOpen = false, className, contentClassName }: AccordionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const contentHeight = useSharedValue(0);
  const progress = useSharedValue(defaultOpen ? 1 : 0);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    progress.value = withTiming(next ? 1 : 0, { duration: 250 });
  };

  const bodyStyle = useAnimatedStyle(() => ({
    height: contentHeight.value * progress.value,
    opacity: progress.value,
  }));

  return (
    <View className="w-full">
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className={className || "flex-row justify-center items-center p-4"}
      >
        <Text className="text-base font-bold">{title}</Text>
        <Entypo name={open ? "chevron-up" : "chevron-down"} size={20} color="black" className="px-2" />
      </Pressable>

      <Animated.View className="overflow-hidden w-full" style={bodyStyle}>
        <View
          className={`absolute left-0 right-0 top-0 ${contentClassName ?? ""}`}
          onLayout={(e) => {
            contentHeight.value = e.nativeEvent.layout.height;
          }}
        >
          {children}
        </View>
      </Animated.View>
    </View>
  );
}
