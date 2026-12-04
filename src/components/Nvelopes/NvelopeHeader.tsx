import { View } from "react-native";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Nvelope } from "../../types";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { roundDollars } from "../../util/bankStyleMoney";
import { MyText } from "../MyText";

interface NvelopeHeaderProps {
  envelope: Nvelope;
  subtitle?: string;
  envelopeDelta?: number;
  budgetDelta?: number;
  otherEnvelope?: Nvelope | null;
  otherEnvelopeDelta?: number;
}

export default function NvelopeHeader({
  envelope,
  subtitle,
  envelopeDelta = 0,
  budgetDelta = 0,
  otherEnvelope,
  otherEnvelopeDelta = 0,
}: NvelopeHeaderProps) {
  const { totalSpendingBudget } = useDatabase();

  // Round so previewing an amount that exactly zeroes out a remainder/budget never
  // flashes a false "-0.00" in red from float drift (see roundDollars).
  const envelopeRemainder = envelope.total - envelope.spent;
  const displayedEnvelopeRemainder = roundDollars(envelopeRemainder + envelopeDelta);
  const displayedBudget = roundDollars(totalSpendingBudget + budgetDelta);
  const displayedOtherRemainder = otherEnvelope
    ? roundDollars(otherEnvelope.total - otherEnvelope.spent + otherEnvelopeDelta)
    : 0;

  return (
    <View className="w-full">
      <View className="w-full items-center mt-[4rem] p-4 gap-1 bg-my-white-dark/70">
        <FontAwesome name="envelope-open" size={44} color="#FFF" />
        <MyText numberOfLines={1} className="text-my-black-dark text-center text-3xl">
          {envelope.name}
        </MyText>
        {subtitle && <MyText className="text-my-black-light text-xs uppercase">{subtitle}</MyText>}
      </View>

      <View className="w-full bg-my-black-light px-4 py-2.5">
        <View className="w-full flex-row justify-around items-center">
          <View className="items-center flex-1">
            <MyText className="text-my-white-light/70 text-xs">Remainder</MyText>
            <MyText
              className={`text-base font-bold ${
                displayedEnvelopeRemainder < 0
                  ? "text-my-red-light"
                  : envelopeDelta > 0
                    ? "text-my-green-light"
                    : "text-my-white-light"
              }`}
            >
              ${displayedEnvelopeRemainder.toFixed(2)}
            </MyText>
          </View>

          <View className="w-[1px] h-8 bg-my-white-light/20" />

          <View className="items-center flex-1">
            <MyText className="text-my-white-light/70 text-xs">Available Budget</MyText>
            <MyText
              className={`text-base font-bold ${
                displayedBudget < 0
                  ? "text-my-red-light"
                  : budgetDelta > 0
                    ? "text-my-green-light"
                    : "text-my-white-light"
              }`}
            >
              ${displayedBudget.toFixed(2)}
            </MyText>
          </View>
        </View>

        {otherEnvelope && (
          <View className="w-full border-t border-my-white-light/20 mt-2 pt-2 flex-row justify-center items-center gap-2">
            <MyText numberOfLines={1} className="text-my-white-dark text-sm max-w-[65%]">
              → {otherEnvelope.name}:
            </MyText>
            <MyText
              className={`text-base font-bold ${otherEnvelopeDelta > 0 ? "text-my-green-light" : "text-my-white-light"}`}
            >
              ${displayedOtherRemainder.toFixed(2)}
            </MyText>
          </View>
        )}
      </View>
    </View>
  );
}
