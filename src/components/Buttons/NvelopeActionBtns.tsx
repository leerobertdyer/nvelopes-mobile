import { Pressable, View } from "react-native";
import MyIcon, { MyIconType } from "../MyIcon";
import { MyText } from "../MyText";
import { Nvelope } from "../../types";

interface ActionBtnProps {
  label: string;
  icon: string;
  className: string; // background color
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  fill?: string;
  strokeWidth?: number;
}

function ActionBtn({ label, icon, className, onPress, disabled, color = "white", fill, strokeWidth = 1 }: ActionBtnProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`${className} border-2 border-my-black-dark rounded-lg p-[1px] h-[6rem] w-[6rem] ${disabled ? "opacity-40" : ""}`}
    >
      <View className="flex-1 pt-2 justify-center items-center">
        <MyIcon color={color} strokeWidth={strokeWidth} fill={fill} type={icon as MyIconType} />
      </View>
      <MyText className="text-sm w-full text-center text-my-white-light">{label}</MyText>
    </Pressable>
  );
}

interface INvelopeActionBtns {
  n: Nvelope | undefined;
  onTake?: () => void;
  onAdd?: (n: Nvelope) => void;
  onSpend?: () => void;
  onSpendAll?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onBack?: () => void;
}
export default function NvelopeActionBtns({
  n,
  onTake,
  onAdd,
  onSpend,
  onSpendAll,
  onEdit,
  onDelete,
  onBack,
}: INvelopeActionBtns) {
  return (
    <View className="w-full gap-8 items-center">
      <View className="flex-row h-fit justify-center gap-4 items-center">
        {onAdd && n && (
          <ActionBtn
            label="ADD"
            icon="CASH"
            strokeWidth={1}
            color="white"
            className="bg-my-green-dark"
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
            onPress={() => onSpend()}
          />
        )}
        {onTake && n && (
          <ActionBtn
            disabled={n.total - n.spent <= 0}
            label="TAKE"
            icon="TAKE"
            className="bg-my-black-dark/40"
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
            onPress={() => onSpendAll()}
          />
        )}
        {onBack && (
          <ActionBtn
            label="BACK"
            icon="BACK"
            color="white"
            fill="white"
            strokeWidth={2}
            className="bg-my-black-light items-center justify-center"
            onPress={onBack}
          />
        )}
        {onEdit && n && (
          <ActionBtn
            label="EDIT"
            icon="EDIT"
            color="white"
            fill="none"
            strokeWidth={2}
            className="bg-[#995e00]"
            onPress={() => onEdit()}
          />
        )}
        {onDelete && n && (
          <ActionBtn
            label="DELETE"
            icon="DELETE"
            strokeWidth={22}
            fill="none"
            color="white"
            className="bg-my-red-dark"
            onPress={() => onDelete()}
          />
        )}
      </View>
    </View>
  );
}
