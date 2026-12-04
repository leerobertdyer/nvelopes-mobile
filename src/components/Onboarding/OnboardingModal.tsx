import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";
import ActionButtonBar from "../Buttons/ActionButtonBar";

const CARDS = [
  {
    title: "The Nvelopes model",
    body: "Budget the cash you have right now—not projected income minus expenses. Put available cash into envelopes and spend from them until they’re empty.",
  },
  {
    title: "Your available budget",
    body: "The header shows days until your next pay period and unallocated cash. Use + and − to add income or spend directly, or tap the amount to adjust it.",
  },
  {
    title: "Nvelopes",
    body: "Create envelopes for spending categories, drag to reorder, and tap any envelope to Add, Spend, Take/Move, Edit, or view its transactions.",
  },
  {
    title: "Bills & debt snowball",
    body: "Track recurring, split, yearly, and one-time bills under Bills. Track balances, APR, and snowball payoff timelines under Debt.",
  },
  {
    title: "Pay periods",
    body: "Your pay date and interval decide which bills are due now. Change them anytime in Settings → Budget.",
  },
] as const;

export interface OnboardingModalProps {
  visible: boolean;
  onDismiss: () => void;
}

export default function OnboardingModal({ visible, onDismiss }: OnboardingModalProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (visible) setStep(0);
  }, [visible]);

  const card = CARDS[step];
  const isFirst = step === 0;
  const isLast = step === CARDS.length - 1;

  function closeAndReset() {
    setStep(0);
    onDismiss();
  }

  function handleSkip() {
    closeAndReset();
  }

  function handleNext() {
    if (isLast) closeAndReset();
    else setStep((s) => s + 1);
  }

  function handleBack() {
    if (isFirst) closeAndReset();
    else setStep((s) => s - 1);
  }

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={handleSkip}>
      <View className="flex-1 bg-my-black-dark/85 items-center justify-center px-4 py-8">
        <View className="w-full max-w-md rounded-md border-2 border-my-black-dark bg-my-white-light overflow-hidden">
          <View className="bg-my-green-dark px-4 py-3 items-center">
            <MyText className="text-my-white-light font-bold text-lg">How Nvelopes works</MyText>
            <View className="flex-row gap-2 mt-3">
              {CARDS.map((_, i) => (
                <View
                  key={i}
                  className={`h-2 rounded-full ${i === step ? "w-6 bg-my-white-light" : "w-2 bg-my-white-light/40"}`}
                />
              ))}
            </View>
          </View>

          <ScrollView className="max-h-72" contentContainerClassName="p-5 gap-3">
            <MyText className="text-my-black-dark text-xl font-bold text-center">{card.title}</MyText>
            <MyText className="text-my-black-dark text-center text-base leading-6">{card.body}</MyText>
          </ScrollView>

          <View className="px-4 pb-4 pt-2 gap-2 border-t border-my-black-dark/15">
            <View className="flex-row justify-between items-center gap-2">
              <Pressable onPress={handleSkip} className="py-2 px-1">
                <MyText className="text-my-blue-dark text-sm font-semibold">Skip</MyText>
              </Pressable>
              <MyText className="text-my-black-light text-xs">
                {step + 1} of {CARDS.length}
              </MyText>
            </View>
            <Btn
              color="gold"
              w="w-full"
              h="h-[3rem]"
              text={isLast ? "Get started" : "Next"}
              onPress={handleNext}
            />
            <ActionButtonBar onBack={handleBack} />
          </View>
        </View>
      </View>
    </Modal>
  );
}