import { Pressable, View } from "react-native";
import MyIcon from "../MyIcon";

/** 44pt minimum touch target, consistent rounded-square border so every action matches. */
const BUTTON = "h-11 w-11 items-center justify-center rounded-md border-2";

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
 * (debt-only) Extra as matching bordered-square icons, plus a Pay/Unpay
 * toggle in the same style that turns green only once paid.
 */
export default function PaymentRowActions({ name, isPaid, onTogglePaid, onEdit, onDelete, onExtra }: PaymentRowActionsProps) {
  return (
    <View className="flex-row items-center gap-1 shrink-0">
      <Pressable
        onPress={onEdit}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Edit: ${name}`}
        className={`${BUTTON} border-my-black-light/30`}
      >
        <MyIcon type="EDIT" size={18} color="#484848" strokeWidth={1.75} />
      </Pressable>

      <Pressable
        onPress={onDelete}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Delete: ${name}`}
        className={`${BUTTON} border-my-red-dark/35`}
      >
        <MyIcon type="DELETE" size={18} color="#ad0241" fill="#ad0241" />
      </Pressable>

      {onExtra && (
        <Pressable
          onPress={onExtra}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Extra payment: ${name}`}
          className={`${BUTTON} border-my-blue-dark/35`}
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
          className={`${BUTTON} ${isPaid ? "border-my-green-base" : "border-my-black-light/30"}`}
        >
          <View className={isPaid ? "opacity-100" : "opacity-55"}>
            <MyIcon type="PAID" size={18} color={isPaid ? "#0bb07c" : "#484848"} fill={isPaid ? "#0bb07c" : "#484848"} />
          </View>
        </Pressable>
      )}
    </View>
  );
}
