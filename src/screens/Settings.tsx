import { useEffect, useState } from "react";

import CreateLoginWithEmail from "../components/Forms/CreateLoginWithEmail";
import { useAuth } from "../context/AuthContext/useAuth";
import { useBudget } from "../context/BudgetContext/useBudget";
import { sendPasswordResetEmailToUser } from "../firebase/emailAndPassword";
import { updateUserDisplayName } from "../firebase/editData";
import auth from "@react-native-firebase/auth";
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
import ConfirmOverlay from "../components/ConfirmOverlay";
import OnboardingModal from "../components/Onboarding/OnboardingModal";

type SettingsRouteProp = RouteProp<RootStackParamList, "Settings">;

export type SettingsContentProps = {
  settingsTab?: SettingsTab;
  onSettingsTabChange?: (tab: SettingsTab) => void;
  /** Initial tab when embedded in MainView (no useRoute). */
  defaultTab?: SettingsTab;
};

/** Settings UI for MainView tab — does not use React Navigation hooks. */
export function SettingsContent({
  settingsTab: controlledTab,
  onSettingsTabChange,
  defaultTab = "ACCOUNT",
}: SettingsContentProps = {}) {
  const { user, setUser } = useAuth();
  const { setActiveBudgetId } = useBudget();
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);

  useEffect(() => {
    setDisplayNameInput(user?.displayName ?? "");
  }, [user?.displayName]);
  const [internalTab, setInternalTab] = useState<SettingsTab>(defaultTab);
  const tab = controlledTab ?? internalTab;
  const setTab = onSettingsTabChange ?? setInternalTab;

  const [providerType, setProviderType] = useState("");
  const [hasPassword, setHasPassword] = useState(false);

  const [showDeleteAccountConfirm, setShowDeleteAccountConfirm] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deletePasswordStep, setDeletePasswordStep] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [showOnboardingGuide, setShowOnboardingGuide] = useState(false);

  const currentProviderTypes = ["google.com"];
  const canAddPassword = currentProviderTypes.includes(providerType) && !hasPassword;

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

  async function handleSaveDisplayName() {
    if (!user || !displayNameInput.trim() || isSavingDisplayName) return;
    setIsSavingDisplayName(true);
    try {
      const ok = await updateUserDisplayName(user, displayNameInput);
      if (ok) {
        setUser(auth().currentUser);
        Toast.show({ type: "success", text1: "Name saved" });
      } else {
        Toast.show({ type: "error", text1: "Failed to save name" });
      }
    } finally {
      setIsSavingDisplayName(false);
    }
  }

  async function handleDeleteAccount(password?: string) {
    if (isDeletingAccount) return;
    setIsDeletingAccount(true);
    try {
      await setActiveBudgetId(null);
      const result = await deleteAccount(password ? { password } : undefined);
      if (result.success) {
        setShowDeleteAccountConfirm(false);
        setDeletePasswordStep(false);
        setDeletePassword("");
        await signout();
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
      <ConfirmOverlay variant="screen">
        {!deletePasswordStep ? (
          <>
            <MyText className="text-xl text-my-red-dark font-bold text-center">Are you sure?</MyText>
            <MyText className="text-my-black-dark text-center text-sm">
              This will permanently delete your account and all your data (nvelopes, payments, backups).
            </MyText>
            <MyText className="text-my-red-dark font-bold text-center">This cannot be undone.</MyText>
            <MyText className="text-my-black-light text-xs text-center">
              To confirm, you may see a Google sign-in window or be asked for your password, depending on how you signed up.
            </MyText>
          </>
        ) : (
          <>
            <MyText className="text-xl text-my-red-dark font-bold text-center">Enter your password</MyText>
            <MyText className="text-my-black-dark text-center text-sm">Confirm your identity to delete your account.</MyText>
            <Input
              id="deletePassword"
              surface="light"
              label="Password"
              placeholder="Enter your password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e)}
            />
          </>
        )}
        {isDeletingAccount && <MyText className="text-my-black-light text-sm">Deleting…</MyText>}
        <View className="gap-2 w-full mt-1">
          <Btn
            color="gold"
            w="w-full"
            h="h-[3.25rem]"
            text="Delete account"
            disabled={isDeletingAccount || (deletePasswordStep && !deletePassword.trim())}
            onPress={() => handleDeleteAccount(deletePasswordStep ? deletePassword : undefined)}
          />
          <Btn
            color="red"
            w="w-full"
            h="h-[3.25rem]"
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
      </ConfirmOverlay>
    );
  }

  return (
    <>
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

                    <View className="gap-2">
                      <MyText className="text-my-black-light text-xs">Name shown on transactions</MyText>
                      <Input
                        id="displayName"
                        surface="light"
                        placeholder="e.g. Erin"
                        value={displayNameInput}
                        onChange={setDisplayNameInput}
                      />
                      <Btn
                        subtle
                        color="gold"
                        text={isSavingDisplayName ? "Saving…" : "Save name"}
                        h="h-[2.5rem]"
                        disabled={
                          isSavingDisplayName ||
                          !displayNameInput.trim() ||
                          displayNameInput.trim() === (user.displayName ?? "")
                        }
                        onPress={handleSaveDisplayName}
                      />
                    </View>

                    {canAddPassword && !showAddPassword && (
                      <View className="gap-2">
                        <MyText className="text-my-black-light text-xs">You’re using Google sign-in.</MyText>
                        <MyText className="text-my-black-light text-xs">
                          Optionally add a password to sign in with email on another device.
                        </MyText>
                        <Pressable onPress={() => setShowAddPassword(true)}>
                          <MyText className="text-my-blue-dark text-sm underline">Add a password</MyText>
                        </Pressable>
                      </View>
                    )}

                    {canAddPassword && showAddPassword && (
                      <CreateLoginWithEmail
                        defaultEmail={user.email ?? ""}
                        onDone={() => {
                          handleAddPassword();
                          setShowAddPassword(false);
                        }}
                        onCancel={() => setShowAddPassword(false)}
                      />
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

                    <Btn text="Log Out" color="red" h="h-[2.5rem]" onPress={handleLogOut} />
                  </View>
                </View>

                <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
                  <View className="bg-my-green-dark px-4 py-2.5">
                    <MyText className="text-my-white-light text-base font-bold">Help</MyText>
                  </View>
                  <View className="bg-my-white-dark/40 px-4 py-3">
                    <Btn color="gold" text="How Nvelopes works" h="h-[2.5rem]" onPress={() => setShowOnboardingGuide(true)} />
                  </View>
                </View>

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

                <Pressable className="items-center py-2" onPress={() => Linking.openURL("https://www.nvelopes.app/privacy")}>
                  <MyText className="text-my-blue-dark underline text-sm">Privacy Policy</MyText>
                </Pressable>
              </>
            )}
          </View>
        )}
      </ScrollView>
      <OnboardingModal visible={showOnboardingGuide} onDismiss={() => setShowOnboardingGuide(false)} />
    </>
  );
}

/** Stack screen wrapper — reads route params only here. */
export default function SettingsScreen() {
  const route = useRoute<SettingsRouteProp>();
  const initialTab: SettingsTab = route.params?.showEditMenu ? "BUDGET" : "ACCOUNT";
  return <SettingsContent defaultTab={initialTab} />;
}
