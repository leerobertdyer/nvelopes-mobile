import { useEffect, useState } from "react";

import CreateLoginWithEmail from "../components/Forms/CreateLoginWithEmail";
import { useAuth } from "../context/AuthContext/useAuth";
import { sendPasswordResetEmailToUser } from "../firebase/emailAndPassword";
import { deleteAccount } from "../firebase/deleteAccount";
import { Pressable, ScrollView, View, Linking } from "react-native";
import Btn from "../components/Buttons/Btn";
import Input from "../components/Input";
import { MyText } from "../components/MyText";
import signout from "../firebase/signOut";
import Toast from "react-native-toast-message";
import { navigationRef, RootStackParamList } from "../../App";
import SettingsTabBar, { SettingsTab } from "../components/SettingsTabBar";
import BudgetSettingsPanel from "./budgets/BudgetSettings";
import { RouteProp, useRoute } from "@react-navigation/native";

type SettingsRouteProp = RouteProp<RootStackParamList, "Settings">;

type SettingsProps = {
  settingsTab?: SettingsTab;
  onSettingsTabChange?: (tab: SettingsTab) => void;
};

export default function Settings({ settingsTab: controlledTab, onSettingsTabChange }: SettingsProps = {}) {
  const route = useRoute<SettingsRouteProp>();
  const { user } = useAuth();
  const [internalTab, setInternalTab] = useState<SettingsTab>(
    route.params?.showEditMenu ? "BUDGET" : "ACCOUNT",
  );
  const tab = controlledTab ?? internalTab;
  const setTab = onSettingsTabChange ?? setInternalTab;

  const [providerType, setProviderType] = useState("");
  const [hasPassword, setHasPassword] = useState(false);

  const [showDeleteAccountConfirm, setShowDeleteAccountConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deletePasswordStep, setDeletePasswordStep] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");

  const currentProviderTypes = ["google.com"];

  useEffect(() => {
    if (route.params?.showEditMenu) {
      setTab("BUDGET");
    }
  }, [route.params?.showEditMenu, setTab]);

  useEffect(() => {
    if (user) {
      user.providerData.forEach((profile) => {
        setProviderType(profile.providerId);
      });
      user.providerData.some((provider) => {
        setHasPassword(provider.providerId === "password");
      });
    }
  }, [user]);

  function handleAddPassword() {
    setHasPassword(true);
  }

  async function handleDeleteAccount(password?: string) {
    if (isDeletingAccount) return;
    setIsDeletingAccount(true);
    try {
      const result = await deleteAccount(password ? { password } : undefined);
      if (result.success) {
        setShowDeleteAccountConfirm(false);
        setDeletePasswordStep(false);
        setDeletePassword("");
        if (navigationRef.isReady()) {
          navigationRef.reset({ index: 0, routes: [{ name: "Home" }] });
        }
        return;
      }
      if ("needPassword" in result && result.needPassword) {
        setDeletePasswordStep(true);
        return;
      }
      Toast.show({ type: "error", text1: result.error });
      if (!password) {
        setShowDeleteAccountConfirm(false);
        setDeletePasswordStep(false);
        setDeletePassword("");
      }
    } finally {
      setIsDeletingAccount(false);
    }
  }

  async function resetPasswordForEmail(email: string) {
    if (!email?.trim()) {
      Toast.show({ type: "error", text1: "No email address" });
      return;
    }
    try {
      await sendPasswordResetEmailToUser(email.trim());
      Toast.show({
        type: "success",
        text1: "Password reset email sent. Check your inbox.",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send reset email";
      Toast.show({ type: "error", text1: message });
    }
  }

  function handleLogOut() {
    signout();
    navigationRef.navigate("Home" as never);
  }

  if (showDeleteAccountConfirm) {
    return (
      <View className="bg-my-black-dark h-full p-8 ">
        <View className="w-full justify-center items-center mt-4">
          {!deletePasswordStep ? (
            <View className="items-center justify-center w-full">
              <MyText className="text-xl text-my-red-light font-bold mb-4">Are you sure?</MyText>
              <MyText className="text-my-white-light mb-2 text-center">
                This will permanently delete your account and all your data (nvelopes, payments, backups).
              </MyText>
              <MyText className="text-my-red-light text-xl">This cannot be undone.</MyText>
              <MyText className="text-my-white-light text-sm mt-4 text-center">
                To confirm, you may see a Google sign-in window or be asked for your password, depending on how you
                signed up.
              </MyText>
            </View>
          ) : (
            <View className="items-center justify-center w-full">
              <MyText className="text-xl text-my-red-light font-bold mb-4">Enter your password</MyText>
              <MyText className="text-my-white-light mb-2">Confirm your identity to delete your account.</MyText>
              <Input
                id="deletePassword"
                label="Password"
                placeholder="Enter your password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e)}
              />
            </View>
          )}
          {isDeletingAccount && (
            <MyText className="text-my-white-dark text-sm mt-4">Deleting…</MyText>
          )}
        </View>
        <View className="mt-[2rem] gap-4">
          <Btn
            color="red"
            text="Delete account"
            disabled={isDeletingAccount || (deletePasswordStep && !deletePassword.trim())}
            onPress={() => handleDeleteAccount(deletePasswordStep ? deletePassword : undefined)}
          />
          <Btn
            color="green"
            text="Cancel"
            onPress={() => {
              if (!isDeletingAccount) {
                setShowDeleteAccountConfirm(false);
                setDeletePasswordStep(false);
                setDeletePassword("");
              }
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <ScrollView className="w-full px-[5%]" keyboardShouldPersistTaps="handled">
      <SettingsTabBar tab={tab} setTab={setTab} />
      {tab === "BUDGET" ? (
        <BudgetSettingsPanel />
      ) : (
        <View className="w-full gap-4 pb-8">
          {user && (
            <>
              <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
                <View className="bg-my-blue-dark px-4 py-2.5">
                  <MyText className="text-my-white-light text-base font-bold">Account</MyText>
                </View>
                <View className="bg-my-white-dark/40 px-4 py-3 gap-3">
                  <View>
                    <MyText className="text-my-black-light text-xs">Signed in as</MyText>
                    <MyText className="text-my-black-dark font-semibold">{user.email}</MyText>
                  </View>
                  <Btn text="Log Out" color="red" h="h-[2.5rem]" onPress={handleLogOut} />
                </View>
              </View>

              {(currentProviderTypes.includes(providerType) && !hasPassword) || hasPassword ? (
                <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
                  <View className="bg-my-green-dark px-4 py-2.5">
                    <MyText className="text-my-white-light text-base font-bold">Sign-in & Security</MyText>
                  </View>
                  <View className="bg-my-white-dark/40 px-4 py-3 gap-3">
                    {currentProviderTypes.includes(providerType) && !hasPassword && (
                      <CreateLoginWithEmail onDone={() => handleAddPassword()} />
                    )}
                    {hasPassword && (
                      <Btn
                        subtle
                        color="gold"
                        text="Reset password"
                        h="h-[2.5rem]"
                        onPress={() => resetPasswordForEmail(user.email ?? "")}
                      />
                    )}
                  </View>
                </View>
              ) : null}

              <View className="w-full rounded-md border-2 border-my-red-dark overflow-hidden bg-white">
                <View className="bg-my-red-dark px-4 py-2.5">
                  <MyText className="text-my-white-light text-base font-bold">Danger Zone</MyText>
                </View>
                <View className="bg-my-white-dark/40 px-4 py-3 gap-2">
                  <Btn
                    subtle
                    text="Delete account"
                    h="h-[2.5rem]"
                    color="red"
                    onPress={() => {
                      setShowDeleteAccountConfirm(true);
                      setDeletePasswordStep(false);
                      setDeletePassword("");
                    }}
                  />
                  <MyText className="text-my-black-light text-xs text-center">
                    Permanently deletes your account and all budgets.
                  </MyText>
                </View>
              </View>

              <Pressable
                className="items-center py-2"
                onPress={() => Linking.openURL("https://www.nvelopes.app/privacy")}
              >
                <MyText className="text-my-blue-dark underline text-sm">Privacy Policy</MyText>
              </Pressable>
            </>
          )}
        </View>
      )}
    </ScrollView>
  );
}