import { Pressable, View } from "react-native";
import MyIcon from "../MyIcon";
import { MyText } from "../MyText";

/** 44pt minimum touch target per accessibility guidelines. */
const TOUCH_TARGET = "h-11 w-11 items-center justify-center rounded-md";

export interface PaymentRowActionsProps {
  /** Payment/debt name, used to build accessible labels. */
  name: string;
  /** Omit to hide the inline Pay/Unpay control entirely (e.g. recurring rows in All Bills). */
  isPaid?: boolean;
  onTogglePaid?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Debt-only "extra payment" action; omit to hide the icon. */
  onExtra?: () => void;
}

/**
 * Compact row-level actions shared by PaymentMap and Debt: Edit, Delete, and
 * (debt-only) Extra as plain inline icons, plus a bordered Pay/Unpay toggle
 * that fills green only once paid. Replaces the old tap-to-expand toolbar and
 * the "..." menu so every action is one direct tap, no color change on open.
 */
export default function PaymentRowActions({ name, isPaid, onTogglePaid, onEdit, onDelete, onExtra }: PaymentRowActionsProps) {
  return (
    <View className="flex-row items-center gap-1 shrink-0">
      <Pressable
        onPress={onEdit}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Edit: ${name}`}
        className={TOUCH_TARGET}
      >
        <MyIcon type="EDIT" size={18} color="#3d3d3d" strokeWidth={1.75} />
      </Pressable>

      <Pressable
        onPress={onDelete}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Delete: ${name}`}
        className={TOUCH_TARGET}
      >
        <MyIcon type="DELETE" size={18} color="#ad0241" fill="#ad0241" />
      </Pressable>

      {onExtra && (
        <Pressable
          onPress={onExtra}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Extra payment: ${name}`}
          className={TOUCH_TARGET}
        >
          <MyIcon type="CASH" size={18} color="#038894" fill="#038894" />
        </Pressable>
      )}

      {onTogglePaid && (
        <Pressable
          onPress={onTogglePaid}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${isPaid ? "Mark unpaid" : "Mark paid"}: ${name}`}
          className={`h-11 w-11 items-center justify-center rounded-full border-2 ${
            isPaid ? "border-my-green-dark" : "border-my-black-light/50"
          }`}
        >
          <MyText className={`text-base font-bold ${isPaid ? "text-my-green-dark" : "text-my-black-light/70"}`}>$</MyText>
        </Pressable>
      )}
    </View>
  );
}
