import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import MyIcon, { MyIconType } from "../MyIcon";
import { MyText } from "../MyText";
import { Nvelope } from "../../types";

interface ActionBtnProps {
  label: string;
  icon: string;
  className: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  fill?: string;
  strokeWidth?: number;
  compact?: boolean;
}

function ActionBtn({
  label,
  icon,
  className,
  onPress,
  disabled,
  color = "white",
  fill,
  strokeWidth = 1,
  compact = false,
}: ActionBtnProps) {
  const sizeClass = compact ? "flex-1 min-w-[4.5rem] max-w-[5.5rem] p-1" : "p-[1px] h-[6rem] w-[6rem]";

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`${className} border-2 border-my-black-dark rounded-lg ${sizeClass} ${disabled ? "opacity-40" : ""}`}
    >
      <View className={`items-center justify-center ${compact ? "py-1" : "flex-1 pt-2"}`}>
        <MyIcon color={color} strokeWidth={strokeWidth} fill={fill} type={icon as MyIconType} />
      </View>
      <MyText className={`${compact ? "text-[10px] font-bold" : "text-sm"} w-full text-center text-my-white-light`}>
        {label}
      </MyText>
    </Pressable>
  );
}

export interface ActionButtonBarProps {
  n?: Nvelope;
  /** Compact row under list items (e.g. bills/debt). */
  variant?: "panel" | "toolbar";
  isPaid?: boolean;
  onTogglePaid?: () => void;
  onExtra?: () => void;
  onTake?: () => void;
  onAdd?: (n: Nvelope) => void;
  onSpend?: () => void;
  onSpendAll?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onClear?: () => void;
  onBack?: () => void;
  /** Rendered below toolbar icons, same background (e.g. slim secondary action). */
  toolbarFooter?: ReactNode;
}

export default function ActionButtonBar({
  n,
  variant = "panel",
  isPaid,
  onTogglePaid,
  onExtra,
  onTake,
  onAdd,
  onSpend,
  onSpendAll,
  onEdit,
  onDelete,
  onClear,
  onBack,
  toolbarFooter,
}: ActionButtonBarProps) {
  const compact = variant === "toolbar";

  const buttons = (
    <>
      {onBack && (
        <ActionBtn
          label="BACK"
          icon="BACK"
          color="white"
          fill="white"
          strokeWidth={2}
          className="bg-my-black-light items-center justify-center"
          compact={compact}
          onPress={onBack}
        />
      )}
      {onTogglePaid && (
        <ActionBtn
          label={isPaid ? "UNPAY" : "PAY"}
          icon={isPaid ? "PAID" : "UNPAID"}
          className={isPaid ? "bg-my-green-dark" : "bg-my-black-dark/70"}
          fill={isPaid ? "green" : "white"}
          color={isPaid ? "green" : "white"}
          strokeWidth={isPaid ? 0 : 0.5}
          compact={compact}
          onPress={onTogglePaid}
        />
      )}
      {onClear && (
        <ActionBtn
          label="CLEAR"
          icon="RESET"
          strokeWidth={2}
          className="bg-my-black-dark/70"
          compact={compact}
          onPress={onClear}
        />
      )}
      {onExtra && <ActionBtn label="EXTRA" icon="CASH" className="bg-my-blue-dark" compact={compact} onPress={onExtra} />}
      {onAdd && n && (
        <ActionBtn
          label="ADD"
          icon="CASH"
          strokeWidth={1}
          color="white"
          className="bg-my-green-dark"
          compact={compact}
          onPress={() => onAdd(n)}
        />
      )}
      {onSpend && n && (
        <ActionBtn
          disabled={n.total - n.spent <= 0}
          label="SPEND"
          icon="CASH"
          color="white"
          strokeWidth={1}
          className="bg-my-red-dark"
          compact={compact}
          onPress={() => onSpend()}
        />
      )}
      {onTake && n && (
        <ActionBtn
          disabled={n.total - n.spent <= 0}
          label="TAKE"
          icon="TAKE"
          className="bg-my-black-dark/40"
          compact={compact}
          onPress={() => onTake()}
        />
      )}
      {onSpendAll && n && (
        <ActionBtn
          disabled={n.total - n.spent <= 0}
          label="SPEND ALL"
          icon="CASH"
          strokeWidth={2}
          className="bg-[#995e00]"
          compact={compact}
          onPress={() => onSpendAll()}
        />
      )}
      {onEdit && (
        <ActionBtn
          label="EDIT"
          icon="EDIT"
          color="white"
          fill="none"
          strokeWidth={2}
          className="bg-[#995e00]"
          compact={compact}
          onPress={() => onEdit()}
        />
      )}
      {onDelete && (
        <ActionBtn
          label="DELETE"
          icon="DELETE"
          strokeWidth={22}
          fill="none"
          color="white"
          className="bg-my-red-dark"
          compact={compact}
          onPress={() => onDelete()}
        />
      )}
    </>
  );

  if (variant === "toolbar") {
    return (
      <View className="w-full bg-my-white-base border-b-2 border-my-black-dark px-2 pt-2 pb-2">
        <View className="flex-row justify-center gap-2 flex-wrap">{buttons}</View>
        {toolbarFooter ? <View className="w-full pt-2">{toolbarFooter}</View> : null}
      </View>
    );
  }

  return (
    <View className="w-full gap-8 items-center">
      <View className="flex-row h-fit justify-center gap-4 items-center">{buttons}</View>
    </View>
  );
}
