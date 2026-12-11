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
      {suggestions.map((s) => (
        <Pressable
          key={s.value}
          onPress={() => onSelect(s.value)}
          accessibilityRole="button"
          accessibilityLabel={`Use ${s.label}`}
          className="rounded-full border border-my-black-light bg-white px-2.5 py-1"
        >
          <MyText className="text-[11px] font-bold text-my-black-light">{s.label}</MyText>
        </Pressable>
      ))}
    </View>
  );
}
