import { Pressable, View } from "react-native";
import { Payment } from "../../types";
import { deriveIsPaid } from "../../util/util";
import MyIcon from "../MyIcon";
import { MyText } from "../MyText";

type PaymentRowActionBarMode = "current-period" | "all-bills" | "debt";

interface PaymentRowActionBarProps {
  payment: Payment;
  mode: PaymentRowActionBarMode;
  onTogglePaid?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onExtra?: () => void;
}

function BarAction({
  label,
  icon,
  className,
  onPress,
  color = "white",
  fill,
  strokeWidth = 1,
}: {
  label: string;
  icon: string;
  className: string;
  onPress: () => void;
  color?: string;
  fill?: string;
  strokeWidth?: number;
}) {
  return (
    <Pressable onPress={onPress} className={`${className} border-2 border-my-black-dark rounded-lg flex-1 min-w-[4.5rem] max-w-[5.5rem] p-1`}>
      <View className="items-center justify-center py-1">
        <MyIcon color={color} strokeWidth={strokeWidth} fill={fill} type={icon as "PAID" | "UNPAID" | "EDIT" | "DELETE" | "CASH"} />
      </View>
      <MyText className="text-[10px] w-full text-center text-my-white-light font-bold">{label}</MyText>
    </Pressable>
  );
}

export default function PaymentRowActionBar({
  payment,
  mode,
  onTogglePaid,
  onEdit,
  onDelete,
  onExtra,
}: PaymentRowActionBarProps) {
  const showPaidToggle = mode === "current-period" && onTogglePaid;
  const showExtra = payment.type === "DEBT" && (payment.total ?? 0) > 0 && onExtra;
  const isPaid = deriveIsPaid(payment);

  return (
    <View className="w-full bg-my-white-base border-b-2 border-my-black-dark px-2 py-2">
      <View className="flex-row justify-center gap-2 flex-wrap">
        {showPaidToggle && (
          <BarAction
            label={isPaid ? "UNPAID" : "PAID"}
            icon={isPaid ? "UNPAID" : "PAID"}
            className={isPaid ? "bg-my-black-light" : "bg-my-green-dark"}
            fill={isPaid ? "" : "green"}
            strokeWidth={0.25}
            onPress={onTogglePaid}
          />
        )}
        {showExtra && (
          <BarAction label="EXTRA" icon="CASH" className="bg-my-blue-dark" onPress={onExtra} />
        )}
        <BarAction label="EDIT" icon="EDIT" className="bg-[#995e00]" fill="none" strokeWidth={2} onPress={onEdit} />
        <BarAction label="DELETE" icon="DELETE" className="bg-my-red-dark" fill="none" strokeWidth={22} onPress={onDelete} />
      </View>
    </View>
  );
}