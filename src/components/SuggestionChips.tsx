import { Pressable, View } from "react-native";
import { MyText } from "./MyText";

export interface Suggestion {
  label: string;
  value: string;
}

/** Tappable past-amount/reason shortcuts above an input. Renders nothing when empty. */
export default function SuggestionChips({
  suggestions,
  onSelect,
}: {
  suggestions: Suggestion[];
  onSelect: (value: string) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-1.5 justify-center">
      {suggestions.map((s, i) => (
        <Pressable
          key={`${s.value}-${i}`}
          onPress={() => onSelect(s.value)}
          accessibilityRole="button"
          accessibilityLabel={`Use ${s.label}`}
          className="max-w-[9.5rem] max-h-[1.75rem] justify-center rounded-full border border-my-black-light bg-white px-2.5 py-1 overflow-hidden"
        >
          <MyText numberOfLines={1} ellipsizeMode="tail" className="text-[11px] font-bold text-my-black-light">
            {s.label}
          </MyText>
        </Pressable>
      ))}
    </View>
  );
}
