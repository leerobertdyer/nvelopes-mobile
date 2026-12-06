import { Pressable, View } from "react-native";
import MyIcon from "../MyIcon";

/** 44pt minimum touch target, consistent rounded-square border so Edit/Extra match each other. */
const BUTTON = "h-11 w-11 items-center justify-center rounded-md border-2";

export interface PaymentRowActionsProps {
  /** Payment/debt name, used to build accessible labels. */
  name: string;
  /** Omit to hide the inline Pay/Unpay control entirely (e.g. recurring rows in All Bills). */
  isPaid?: boolean;
  onTogglePaid?: () => void;
  onEdit: () => void;
  /** Debt-only "extra payment" action; omit to hide the icon. */
  onExtra?: () => void;
}

/**
 * Compact row-level actions shared by PaymentMap and Debt: Edit and (debt-only)
 * Extra as matching bordered-square icons, plus a circular Pay/Unpay toggle
 * that fills solid dark green with a white $ once paid. Delete lives inside
 * the Edit form instead of a row icon.
 */
export default function PaymentRowActions({ name, isPaid, onTogglePaid, onEdit, onExtra }: PaymentRowActionsProps) {
  return (
    <View className="flex-row items-center gap-1 shrink-0">
      {onExtra && (
        <Pressable
          onPress={onExtra}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Extra payment: ${name}`}
          className={`${BUTTON} bg-my-blue-dark/20`}
        >
          <MyIcon type="CASH" size={28} color="black" strokeWidth={8} fill="none" />
        </Pressable>
      )}
      <Pressable
        onPress={onEdit}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Edit: ${name}`}
        className={`${BUTTON} bg-my-white-dark/20`}
      >
        <MyIcon type="EDIT" size={18} color="#484848" strokeWidth={1.75} />
      </Pressable>

      {onTogglePaid && (
        <Pressable
          onPress={onTogglePaid}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${isPaid ? "Mark unpaid" : "Mark paid"}: ${name}`}
          className={`h-11 w-11 items-center justify-center rounded-md border-2 border-my-black-light bg-my-green-dark/20`}
        >
          <MyIcon type="PAID" size={28} fill={"none"} color={"black"} />
        </Pressable>
      )}
    </View>
  );
}
