import { Pressable, View } from "react-native";
import { ViewContent } from "../types";
import { MyText } from "./MyText";

interface IContentSelector {
  content: ViewContent;
  setContent: React.Dispatch<React.SetStateAction<ViewContent>>;
}

export default function ContentSelector({
  content,
  setContent,
}: IContentSelector) {
  function select(next: ViewContent) {
    if (next !== content) setContent(next);
  }

  const mainView =
    content === "NVELOPES" ||
    content === "BILLS" ||
    content === "DEBT" ||
    content === "SETTINGS" ||
    content === "TRANSACTIONS";

  return (
    <View className="w-full px-4 pt-2 pb-0 bg-my-white-light">
      {mainView ? (
        <>
          <View className="flex-row justify-around bg-my-white-base h-[2.5rem] w-full rounded-t-xl">
            <Pressable
              className={`justify-center px-2 w-[50%]
                ${content === "NVELOPES" && "rounded-tl-xl bg-my-white-dark"}`}
              onPress={() => select("NVELOPES")}
            >
              <MyText numberOfLines={1} className="text-center">
                Nvelopes
              </MyText>
            </Pressable>
            <View className="h-full w-[1px] bg-black" />

            <Pressable
              className={`justify-center px-2 w-[50%]
                ${content === "BILLS" && "rounded-tr-xl bg-my-white-dark"}`}
              onPress={() => select("BILLS")}
            >
              <MyText numberOfLines={1} className="text-center">
                Bills
              </MyText>
            </Pressable>
          </View>
          <View className="w-full h-[1px] bg-black" />

          <View className="flex-row justify-around bg-my-white-base h-[2.5rem] w-full">
            <Pressable
              className={`justify-center px-2 w-[50%] ${content === "DEBT" && "bg-my-white-dark"}`}
              onPress={() => select("DEBT")}
            >
              <MyText numberOfLines={1} className="text-center">
                Debt
              </MyText>
            </Pressable>
            <View className="h-full w-[1px] bg-black" />
            <Pressable
              className={`justify-center px-2 w-[50%] ${content === "SETTINGS" && "bg-my-white-dark"}`}
              onPress={() => select("SETTINGS")}
            >
              <MyText numberOfLines={1} className="text-center">
                Settings
              </MyText>
            </Pressable>
          </View>
          <View className="w-full h-[1px] bg-black" />
          <Pressable
            className={`justify-center h-[2.5rem] w-full rounded-b-xl ${
              content === "TRANSACTIONS" ? "bg-my-white-dark" : "bg-my-white-base"
            }`}
            onPress={() => select("TRANSACTIONS")}
          >
            <MyText numberOfLines={1} className="text-center font-semibold">
              Transactions
            </MyText>
          </Pressable>
        </>
      ) : (
        <View className="flex-row justify-around bg-my-white-base h-[2.5rem] w-full rounded-xl">
          <Pressable
            className={`justify-center px-2 w-[50%]
            ${content === "BUDGET" && "rounded-tl-xl bg-my-white-dark"}`}
            onPress={() => select("BUDGET")}
          >
            <MyText numberOfLines={1} className="text-center">
              Budget
            </MyText>
          </Pressable>
          <Pressable
            className={`justify-center px-2 w-[50%]
            ${content === "ACCOUNT" && "rounded-tr-xl bg-my-white-dark"}`}
            onPress={() => select("ACCOUNT")}
          >
            <MyText numberOfLines={1} className="text-center">
              Account
            </MyText>
          </Pressable>
        </View>
      )}
    </View>
  );
}
