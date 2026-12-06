import { Pressable, View } from "react-native";
import MyIcon from "../MyIcon";

/** 44pt minimum touch target, consistent rounded-square border so Edit/Extra match each other. */
const BUTTON = "h-11 w-11 items-center justify-center rounded-md border-2";

export interface PaymentRowActionsProps {
  /** Payment/debt name, used to build accessible labels. */
  name: string;
  /** Omit to hide the inline paid-state control entirely. */
  isPaid?: boolean;
  /** Direct pay/unpay toggle for a single resolved occurrence. */
  onTogglePaid?: () => void;
  /** For recurring bills without one exact occurrence: opens the Mark Paid Dates sheet instead. */
  onOpenPaidDates?: () => void;
  onEdit: () => void;
}

/**
 * Compact row-level actions shared by PaymentMap and Debt: Edit as a bordered
 * square icon, plus a circular paid-state control. The circle looks the same
 * whether it directly toggles paid state or opens the Mark Paid Dates sheet —
 * only one of onTogglePaid/onOpenPaidDates should be passed per row. Delete
 * and Extra Payment live inside the Edit form instead of row icons.
 */
export default function PaymentRowActions({ name, isPaid, onTogglePaid, onOpenPaidDates, onEdit }: PaymentRowActionsProps) {
  const paidAction = onTogglePaid ?? onOpenPaidDates;
  const paidActionLabel = onTogglePaid ? (isPaid ? "Mark unpaid" : "Mark paid") : "Mark paid dates";

  return (
    <View className="flex-row items-center gap-1 shrink-0">
      <Pressable
        onPress={onEdit}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Edit: ${name}`}
        className={`${BUTTON} bg-my-white-dark/20`}
      >
        <MyIcon type="EDIT" size={18} color="#484848" strokeWidth={1.75} />
      </Pressable>

      {paidAction && (
        <Pressable
          onPress={paidAction}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${paidActionLabel}: ${name}`}
          className="h-11 w-11 items-center justify-center rounded-md border-2 border-my-black-light bg-my-green-dark/20"
        >
          <MyIcon type="PAID" size={28} fill={"none"} color={"black"} />
        </Pressable>
      )}
    </View>
  );
}
