import { useEffect, useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import type { Interval } from "../../types";
import type { PayPeriodInterval } from "../../constants";
import { PAY_PERIOD_INTERVALS } from "../../constants";
import PayPeriodSetupSection from "./PayPeriodSetupSection";
import Btn from "../Buttons/Btn";
import { MyText } from "../MyText";
import { startOfDay } from "date-fns";

function asPayPeriodInterval(i: Interval | null): PayPeriodInterval | null {
  return i != null && (PAY_PERIOD_INTERVALS as readonly string[]).includes(i) ? (i as PayPeriodInterval) : null;
}

export default function ChangePayScheduleModal({
  visible,
  initialInterval,
  initialPayDate,
  onClose,
  onSave,
}: {
  visible: boolean;
  initialInterval: Interval | null;
  initialPayDate: Date | null;
  onClose: () => void;
  onSave: (interval: PayPeriodInterval, payDate: Date) => Promise<void>;
}) {
  const [draftInterval, setDraftInterval] = useState<Interval | null>(initialInterval);
  const [draftPayDate, setDraftPayDate] = useState<Date | null>(initialPayDate);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDraftInterval(initialInterval);
    setDraftPayDate(initialPayDate ? startOfDay(initialPayDate) : null);
  }, [visible, initialInterval, initialPayDate?.getTime()]);

  async function handleSave() {
    const interval = asPayPeriodInterval(draftInterval);
    if (!interval || !draftPayDate) return;
    setSaving(true);
    try {
      await onSave(interval, draftPayDate);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView
        className="flex-1 bg-my-white-light"
        contentContainerClassName="px-[5%] py-8 mt-[9rem] gap-4 justify-center"
        keyboardShouldPersistTaps="handled"
      >
        <MyText className="text-xl font-bold text-my-black-dark text-center">Change schedule</MyText>
        <MyText className="text-my-black-light text-sm text-center">
          Adjust pay period and dates below, then save. Nothing changes until you tap Save.
        </MyText>

        <PayPeriodSetupSection
          interval={draftInterval}
          onIntervalChange={(i) => setDraftInterval(i)}
          payDate={draftPayDate}
          onPayDateChange={setDraftPayDate}
        />

        <View className="gap-2 pt-4">
          <Btn
            text="Save"
            color="green"
            h="h-[2.75rem]"
            disabled={saving || !asPayPeriodInterval(draftInterval) || !draftPayDate}
            onPress={handleSave}
          />
          <Btn text="Cancel" color="red" h="h-[2.75rem]" onPress={onClose} disabled={saving} />
        </View>
      </ScrollView>
    </Modal>
  );
}
