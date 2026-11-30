import { MenuView } from "@react-native-menu/menu";
import { Pressable } from "react-native";
import MyIcon from "../MyIcon";

export default function EllipsisMenu({ onSelect }: { onSelect: (id: string) => void }) {
  return (
    <MenuView
      style={{
        position: "absolute",
        bottom: 50,
        right: 30,
        zIndex: 9999,
        backgroundColor: "#ffe0a3",
        borderRadius: 8,
        width: 50,
        height: 50,
        justifyContent: "center",
        alignItems: "center"
      }}
      onPressAction={({ nativeEvent }) => onSelect(nativeEvent.event)}
      actions={[
        { id: "edit", title: "Edit", image: "pencil" },
        { id: "delete", title: "Delete", attributes: { destructive: true }, image: "trash" },
      ]}
    >
      <Pressable hitSlop={12}>
        <MyIcon type="ELLIPSIS" color="white" fill="black" size={20} />
      </Pressable>
    </MenuView>
  );
}
