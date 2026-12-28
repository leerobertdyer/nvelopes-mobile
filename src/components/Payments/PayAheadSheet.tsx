import { format, startOfDay } from "date-fns";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import type { Interval, Payment } from "../../types";
import {
  deriveIsPaid,
  getEffectivePaymentAmount,
  getSnowballExtraForDebtOccurrence,
  isSnowballEffectivelySplit,
  removeVirtualIdPortion,
  resolveEffectiveSnowballTargetId,
} from "../../util/util";
import { getUpcomingOccurrencesForPayment } from "../../util/paymentUtils";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";

type Timestamp = FirebaseFirestoreTypes.Timestamp;

interface PayAheadSheetProps {
  payment: Payment | null;
  storedPayments: Payment[];
  payPeriodInterval: Interval;
  payDate: Timestamp;
  visible: boolean;
  onClose: () => void;
  onTogglePaid: (virtualPayment: Payment) => void;
}

export default function PayAheadSheet({
  payment,
  storedPayments,
  payPeriodInterval,
  payDate,
  visible,
  onClose,
  onTogglePaid,
}: PayAheadSheetProps) {
  const { snowball, snowballTargetPaymentId, snowballSplit, snowballPaidDates } = useDatabase();
  if (!payment) return null;

  const stored = storedPayments.find((p) => p.id === removeVirtualIdPortion(payment)) ?? payment;

  // Combined-mode snowball extra applies to every future occurrence of the target debt too,
  // not just the current period - split mode doesn't touch pay-ahead at all (see supportsPayAhead).
  const snowballConfig = { amount: snowball, targetPaymentId: snowballTargetPaymentId, split: snowballSplit, paidDates: snowballPaidDates };
  const effectiveTargetId = resolveEffectiveSnowballTargetId(storedPayments, snowballTargetPaymentId);
  const splitActive = isSnowballEffectivelySplit(snowballConfig, payPeriodInterval, effectiveTargetId);
  const extraPerOccurrence =
    stored.type === "DEBT" && !splitActive
      ? getSnowballExtraForDebtOccurrence(stored, snowballConfig, payPeriodInterval, effectiveTargetId)
      : 0;
  const occurrences = getUpcomingOccurrencesForPayment(stored, payPeriodInterval, payDate, undefined, extraPerOccurrence);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          className="absolute inset-0 bg-my-black-dark/80"
          onPress={onClose}
          accessibilityLabel="Close pay ahead"
        />
        <View className="w-full max-h-[70%] rounded-t-md border-2 border-my-black-dark bg-my-white-light overflow-hidden">
          <View className="bg-my-green-dark px-4 py-3 items-center">
            <MyText className="text-my-white-light font-bold text-base">Pay ahead — {stored.name}</MyText>
            <MyText className="text-my-white-light/80 text-xs mt-1 text-center">Mark specific due dates paid or unpaid</MyText>
          </View>

          <ScrollView className="max-h-96" contentContainerClassName="py-2">
            {occurrences.length === 0 ? (
              <MyText className="text-center text-my-black-light text-sm py-6 px-4">No upcoming occurrences in this window.</MyText>
            ) : (
              occurrences.map((occurrence) => {
                const due = startOfDay(occurrence.dueDate.toDate());
                const isPaid = deriveIsPaid(stored, due);
                // occurrence.amount already includes any combined-mode snowball extra (see extraPerOccurrence above).
                const amount = getEffectivePaymentAmount(occurrence);
                return (
                  <Pressable
                    key={occurrence.id}
                    onPress={() => onTogglePaid(occurrence)}
                    className={`flex-row items-center justify-between px-4 py-3 border-t border-my-black-dark/15 ${
                      isPaid ? "bg-my-black-light/10" : "bg-my-white-light"
                    }`}
                  >
                    <View>
                      <MyText className="text-sm font-semibold text-my-black-dark">{format(due, "EEE, MMM d, yyyy")}</MyText>
                      <MyText className="text-xs text-my-black-light mt-0.5">${amount.toFixed(2)}</MyText>
                    </View>
                    <View className={`rounded px-2 py-1 ${isPaid ? "bg-my-black-light/20" : "bg-my-red-dark/15"}`}>
                      <MyText className={`text-[10px] font-bold uppercase ${isPaid ? "text-my-black-light" : "text-my-red-dark"}`}>
                        {isPaid ? "Paid" : "Due"}
                      </MyText>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <View className="px-4 py-3 border-t border-my-black-dark/15">
            <Btn color="red" w="w-full" h="h-[2.75rem]" text="Close" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}