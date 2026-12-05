import { Pressable, View } from "react-native";
import { MenuView } from "@react-native-menu/menu";
import MyIcon from "../MyIcon";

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
  /** Debt-only "extra payment" action; omit to hide from the menu. */
  onExtra?: () => void;
}

/**
 * Compact row-level actions shared by PaymentMap and Debt: an always-visible
 * Pay/Unpay toggle plus a native More menu for Edit/Extra/Delete. Replaces the
 * old tap-to-expand ActionButtonBar toolbar so rows never change color/layout
 * just from opening the menu.
 */
export default function PaymentRowActions({ name, isPaid, onTogglePaid, onEdit, onDelete, onExtra }: PaymentRowActionsProps) {
  const actions = [
    { id: "edit", title: "Edit", image: "pencil" },
    ...(onExtra ? [{ id: "extra", title: "Extra payment", image: "plus.circle" }] : []),
    { id: "delete", title: "Delete", attributes: { destructive: true }, image: "trash" },
  ];

  function handlePressAction(id: string) {
    if (id === "edit") onEdit();
    else if (id === "delete") onDelete();
    else if (id === "extra") onExtra?.();
  }

  return (
    <View className="flex-row items-center gap-1 shrink-0">
      {onTogglePaid && (
        <Pressable
          onPress={onTogglePaid}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${isPaid ? "Mark unpaid" : "Mark paid"}: ${name}`}
          className={`${TOUCH_TARGET} ${isPaid ? "bg-my-black-light" : "bg-my-black-dark"}`}
        >
          <MyIcon
            type={isPaid ? "PAID" : "UNPAID"}
            size={20}
            color={isPaid ? "#e8e8e8" : "white"}
            fill={isPaid ? "#e8e8e8" : "white"}
            strokeWidth={isPaid ? 0 : 0.5}
          />
        </Pressable>
      )}
      <MenuView onPressAction={({ nativeEvent }) => handlePressAction(nativeEvent.event)} actions={actions}>
        <Pressable
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`More actions: ${name}`}
          className={`${TOUCH_TARGET} bg-my-black-dark/10`}
        >
          <MyIcon type="ELLIPSIS" color="#3d3d3d" fill="#3d3d3d" size={18} />
        </Pressable>
      </MenuView>
    </View>
  );
}
