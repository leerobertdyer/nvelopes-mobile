import { Modal, Pressable, View } from "react-native";
import { BackupData, BudgetMeta } from "../../types";
import { MyText } from "../../components/MyText";
import { useAuth } from "../../context/AuthContext/useAuth";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import Btn from "../../components/Buttons/Btn";
import Input from "../../components/Input";
import { useBudget } from "../../context/BudgetContext/useBudget";
import Toast from "react-native-toast-message";
import { useEffect, useState } from "react";
import {
  AsyncStorageBackup,
  editPayDate,
  editPayPeriodInterval,
  getAsyncStorageBackup,
  getSafeBackups,
  restoreFromSafeBackup,
} from "../../firebase/editData";
import Loading from "../../components/Loading";
import { auth } from "../../firebase/firebase";
import { inviteUserToBudget } from "../../firebase/invites";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { Picker } from "@react-native-picker/picker";
import UndoRestoreLastBackup from "./UndoRestoreLastBackupModal";
import LeaveBudgetModal from "./LeaveBudgetModal";
import { format } from "date-fns";
import MyIcon from "../../components/MyIcon";
import firestore from "@react-native-firebase/firestore";
import BudgetSettingsFields from "../../components/Forms/BudgetSettingsFields";
const { Timestamp } = firestore;

interface IBudgetDetails {
  setShowDeleteBudgetConfirm: (b: boolean) => void;
  onSwitchBudget: () => void;
  onNewBudget: () => void;
}

export default function BudgetDetails({
  setShowDeleteBudgetConfirm,
  onSwitchBudget,
  onNewBudget,
}: IBudgetDetails) {
  const { user } = useAuth();
  const { activeBudgetId, budgets, refetchBudgets } = useBudget();
  const { setPayments, setEnvelopes, setTotalSpendingBudget, payDate, payPeriodInterval, setPayDate, setPayPeriodInterval } =
    useDatabase();

  // Budget Sharing
  const [sharing, setSharing] = useState(false);
  const [shareEmail, setShareEmail] = useState("");
  const [showShareBudgetModal, setShowShareBudgetModal] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<string | null>(null);
  const [isRemovingMember, setIsRemovingMember] = useState(false);
  const [showLeaveBudgetConfirm, setShowLeaveBudgetConfirm] = useState(false);
  const [isLeavingBudget, setIsLeavingBudget] = useState(false);
  const [selectedSafeBackup, setSelectedSafeBackup] = useState<(BackupData & { id: string }) | null>(null);

  // Backups
  const [showUndoConfirm, setShowUndoConfirm] = useState(false);
  const [isLoadingSafeBackups, setIsLoadingSafeBackups] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);

  // asyncStorageBackup for undo last restore
  const [asyncStorageBackup, setAsyncStorageBackup] = useState<AsyncStorageBackup | null>(null);
  const [safeBackups, setSafeBackups] = useState<Array<BackupData & { id: string }>>([]);

  // Show Budget Inputs
  const [showEditBudget, setShowEditBudget] = useState(false);

  // Budget State
  const [newBudgetInterval, setNewBudgetInterval] = useState(payPeriodInterval);
  const [newBudgetPayDate, setNewBudgetPayDate] = useState(payDate);

  const budget = budgets.find((b) => b.id === activeBudgetId);

  // Load safe backups for active budget and check for localStorage backup
  useEffect(() => {
    if (!user || !activeBudgetId) return;
    async function loadBackups() {
      setIsLoadingSafeBackups(true);
      const backups = await getSafeBackups(user!, activeBudgetId!);
      setSafeBackups(backups as Array<BackupData & { id: string }>);
      setIsLoadingSafeBackups(false);
      const lsBackup = await getAsyncStorageBackup();
      setAsyncStorageBackup(lsBackup);
    }
    loadBackups();
  }, [user, activeBudgetId]);

  const isOwner = user && budget && budget!.ownerId === user.uid;
  const isMember = user && budget && budget!.memberIds.includes(user.uid) && !isOwner;

  if (!budget) return;

  function handleSelectBackup(backupId: string) {
    const backup = safeBackups.find((b) => b.id === backupId);
    if (backup) {
      setSelectedSafeBackup(backup);
    } else Toast.show({ type: "error", text1: "No Backup Found" });
  }

  function handleCloseBackup() {
    setSelectedSafeBackup(null);
    setShowBackupModal(false);
  }

  async function handleRestoreBackup() {
    if (!user || !selectedSafeBackup) return;
    if (!activeBudgetId) return;
    const result = await restoreFromSafeBackup(selectedSafeBackup.id, user, activeBudgetId);

    if (result) {
      console.log("[BEFORE setPayments]", typeof result.payments?.[0]?.dueDate?.toDate);
      setPayments(result.payments ?? []);
      setEnvelopes(result.nvelopes ?? []);
      setTotalSpendingBudget(Number(result.totalSpendingBudget));
      handleCloseBackup();
      // After restore, update localStorage backup state (now available for undo)
      const lsBackup = await getAsyncStorageBackup();
      setAsyncStorageBackup(lsBackup);
      Toast.show({ type: "success", text1: "Backup restored successfully" });
    } else {
      Toast.show({ type: "error", text1: "Failed to restore backup" });
    }
  }

  async function handleInvite() {
    if (!user || !activeBudgetId || !shareEmail.trim()) return;
    setSharing(true);
    const toEmail = shareEmail.trim();
    const budgetName = budgets.find((b) => b.id === activeBudgetId)?.name ?? "Budget";
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) {
        Toast.show({
          type: "error",
          text1: "Failed to send invite: No Current User",
        });
        return;
      }

      if (!currentUser.email) {
        Toast.show({
          type: "error",
          text1: `No email for ${user.uid}`,
        });
        return;
      }

      const ok = await inviteUserToBudget({
        activeBudgetId,
        budgetName,
        toEmail,
        user: currentUser,
      });
      if (ok) {
        setShareEmail("");
        Toast.show({
          type: "success",
          text1: `Invite sent to ${toEmail}. They'll receive an email with a link to open or sign up for Nvelopes.`,
        });
      } else {
        Toast.show({
          type: "error",
          text1: "Failed to send invite: Api Error",
        });
      }
    } catch (e) {
      console.error("Error sending invite: ", e);
    } finally {
      setShowShareBudgetModal(false);
      setSharing(false);
    }
  }

  async function handleSave() {
    if (!activeBudgetId || !user) return;
    if (newBudgetInterval !== payPeriodInterval) {
      await editPayPeriodInterval(newBudgetInterval, activeBudgetId);
      setPayPeriodInterval(newBudgetInterval);
    }
    if (newBudgetPayDate && newBudgetPayDate !== payDate) {
      await editPayDate(newBudgetPayDate?.toDate(), activeBudgetId);
      setPayDate(newBudgetPayDate);
    }
    await refetchBudgets();
    setShowEditBudget(false);
  }

  if (sharing) return <Loading text="Sharing..." />;

  if (showLeaveBudgetConfirm)
    return (
      <LeaveBudgetModal
        isLeavingBudget={isLeavingBudget}
        setIsLeavingBudget={setIsLeavingBudget}
        setShowLeaveBudgetConfirm={setShowLeaveBudgetConfirm}
      />
    );

  if (showUndoConfirm && asyncStorageBackup)
    return (
      <UndoRestoreLastBackup
        setShowUndoConfirm={setShowUndoConfirm}
        asyncStorageBackup={asyncStorageBackup}
        setAsyncStorageBackup={setAsyncStorageBackup}
      />
    );

  const nonOwnerMembers = budget!.memberIds.filter((id) => id !== budget!.ownerId);

  function ShareBudgetModal() {
    return (
      <Modal>
        <View className="h-full w-full justify-center bg-my-black-base">
          <View className="bg-my-white-base h-fit w-full p-8 gap-4">
            <View className="w-full gap-2 items-center justify-center">
              <Input
                id="Email to share with"
                label="Share budget by email"
                placeholder="email@example.com"
                value={shareEmail}
                onChange={(e) => setShareEmail(e)}
              />
            </View>
            <Btn color="gold" text="Share" onPress={handleInvite} />
            <Btn color="red" text="Cancel" onPress={() => setShowShareBudgetModal(false)} />
          </View>
        </View>
      </Modal>
    );
  }

  function UndoLastRestoreScreen() {
    if (!asyncStorageBackup) return null;
    return (
      <Pressable
        className="justify-around w-[80%] max-w-[20rem] h-fit items-center p-2 rounded-md my-4 gap-2"
        onPress={() => setShowUndoConfirm(true)}
      >
        <MyText className="text-sm font-bold">Undo Last Restore</MyText>
        <MyText className="text-xs">Saved: {new Date(asyncStorageBackup.timestamp).toLocaleString()}</MyText>
        <MyText className="text-xs">
          {asyncStorageBackup.data.envelopes?.length ?? 0} nvelopes, {asyncStorageBackup.data.payments?.length ?? 0} payments
        </MyText>
        <Btn color="red" text="Undo" onPress={() => setShowUndoConfirm(true)} />
      </Pressable>
    );
  }

  function BackupSelectionScreen() {
    return (
      <View className="justify-between items-center w-full p-4 bg-my-black-base  gap-4">
        <MyText className="text-sm font-bold text-my-white-light">Revert To A Backup</MyText>
        <MyText className="text-xs text-my-white-base">Restores payments and nvelopes</MyText>
        <View className="w-full">
          {isLoadingSafeBackups ? (
            <MyText className="text-xs py-2">Loading backups...</MyText>
          ) : (
            <Picker
              style={{
                width: "100%",
                backgroundColor: "#fff2d9",
                borderRadius: 9,
              }}
              onValueChange={(e) => handleSelectBackup(e as string)}
            >
              <Picker.Item value="" enabled={false} label="--Select A Backup--" />
              {safeBackups.map((b) => (
                <Picker.Item key={b.id} value={b.id} label={format(b.backupTimeStamp.toDate(), "MMMM dd, yyyy hh:mm")} />
              ))}
            </Picker>
          )}
        </View>
        <Btn onPress={() => setShowBackupModal(false)} color="red" text="Close" />
      </View>
    );
  }

  function BackupSelectionConfirmScreen() {
    return (
      <View className="bg-my-white-light h-fit w-full justify-center items-center">
        <View className="w-full h-fit text-center justify-center items-center p-4 bg-my-black-dark">
          <MyText className="text-xl text-my-red-light">Are you sure??</MyText>
          <MyText className="text-my-white-light">You can undo this restore if needed.</MyText>
          <MyText className="text-my-white-light">Your budget will reset to {selectedSafeBackup?.totalSpendingBudget}</MyText>
          <MyText className="text-my-white-light">
            You will have {selectedSafeBackup?.payments?.length ?? 0} payments totaling $
            {(selectedSafeBackup?.payments ?? []).reduce((acc, p) => p.amount + acc, 0).toFixed(2)}
          </MyText>
          <MyText>
            You will have {selectedSafeBackup?.nvelopes?.length ?? 0} nvelopes totaling $
            {(selectedSafeBackup?.nvelopes ?? []).reduce((acc, p) => p.total + acc, 0).toFixed(2)}
          </MyText>
          <View className="gap-2 w-full">
            <Btn color="gold" text="Revert" onPress={handleRestoreBackup} />
            <Btn
              color="red"
              text="Cancel"
              onPress={() => {
                setSelectedSafeBackup(null);
                setShowBackupModal(false);
              }}
            />
          </View>
        </View>
      </View>
    );
  }
  if (showBackupModal && !selectedSafeBackup) return <BackupSelectionScreen />;
  if (selectedSafeBackup) return <BackupSelectionConfirmScreen />;

  return (
    <View className="w-full gap-4 pb-4">
      {showShareBudgetModal && isOwner && <ShareBudgetModal />}
      {memberToRemove && isOwner && (
        <MemberToRemove
          isLeavingBudget={isRemovingMember}
          memberToRemove={memberToRemove}
          memberDisplayName={budget!.memberEmails?.[memberToRemove] ?? memberToRemove.slice(0, 8) + "…"}
          setMemberToRemove={(id) => {
            setMemberToRemove(id);
            if (!id) setIsRemovingMember(false);
          }}
        />
      )}

      {/* Active Budget */}
      <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <Pressable
          onPress={() => (showEditBudget ? setShowEditBudget(false) : setShowEditBudget(true))}
          className="bg-my-blue-dark px-4 py-2.5 flex-row items-center justify-between"
        >
          <MyText className="text-my-white-light text-base font-bold">Active Budget</MyText>
          <MyIcon type={showEditBudget ? "X" : "EDIT"} size={18} color="#fff2d9" strokeWidth={showEditBudget ? 8 : 2} />
        </Pressable>
        <View className="bg-my-white-dark/40 px-4 py-3 gap-3">
          {!showEditBudget && payDate ? (
            <>
              <View className="flex-row justify-between">
                <MyText className="text-my-black-light text-xs">Name</MyText>
                <MyText className="text-my-black-dark font-semibold" numberOfLines={1}>
                  {budget!.name}
                </MyText>
              </View>
              <View className="flex-row justify-between">
                <MyText className="text-my-black-light text-xs">Pay period</MyText>
                <MyText className="text-my-black-dark">{payPeriodInterval?.toLowerCase()}</MyText>
              </View>
              <View className="flex-row justify-between">
                <MyText className="text-my-black-light text-xs">Pay date</MyText>
                <MyText className="text-my-black-dark">{format(payDate.toDate(), "E MM-dd-yy")}</MyText>
              </View>
            </>
          ) : (
            payDate && (
              <BudgetSettingsFields
                budgetMeta={budget}
                mode="edit"
                intervalValue={newBudgetInterval}
                onIntervalChange={(i) => setNewBudgetInterval(i)}
                payDate={newBudgetPayDate?.toDate() ?? payDate.toDate()}
                onPayDateChange={(d) =>
                  setNewBudgetPayDate(Timestamp.fromDate(new Date(d.year, d.month - 1, d.day)))
                }
                intervalLabel="Pay period interval"
                onSave={handleSave}
              />
            )
          )}
          {!showEditBudget && (
            <View className="gap-2 pt-1 border-t border-my-black-dark/15">
              <Btn text="Switch Budget" h="h-[2.5rem]" color="gold" onPress={onSwitchBudget} />
              <Btn text="New Budget" h="h-[2.5rem]" color="green" onPress={onNewBudget} />
            </View>
          )}
        </View>
      </View>

      {/* Sharing & Members */}
      {(isOwner || nonOwnerMembers.length > 0) && !showEditBudget && (
        <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
          <View className="bg-my-green-dark px-4 py-2.5">
            <MyText className="text-my-white-light text-base font-bold">Sharing & Members</MyText>
          </View>
          <View className="bg-my-white-dark/40 px-4 py-3 gap-3">
            {isOwner && (
              <Btn
                subtle
                text="Share by email"
                h="h-[2.5rem]"
                color="green"
                onPress={() => setShowShareBudgetModal(true)}
              />
            )}
            {nonOwnerMembers.length > 0 && (
              <View className="gap-2">
                <MyText className="text-my-black-light text-xs">Members</MyText>
                {nonOwnerMembers.map((mid) => (
                  <View key={mid} className="flex-row items-center justify-between py-1">
                    <MyText className="text-my-black-dark text-sm flex-1" numberOfLines={1}>
                      {budget!.memberEmails?.[mid] ?? mid.slice(0, 8) + "…"}
                    </MyText>
                    {isOwner && (
                      <Pressable onPress={() => setMemberToRemove(mid)} hitSlop={8} className="pl-2">
                        <FontAwesome name="trash" size={18} color="#ad0241" />
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      )}

      {/* Backups */}
      {isOwner && !showEditBudget && (safeBackups.length > 0 || asyncStorageBackup) && (
        <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
          <View className="bg-my-black-light px-4 py-2.5">
            <MyText className="text-my-white-light text-base font-bold">Backups</MyText>
          </View>
          <View className="bg-my-white-dark/40 px-4 py-3 gap-3">
            {safeBackups.length > 0 && (
              <Btn
                subtle
                color="gold"
                text="Revert to backup"
                h="h-[2.5rem]"
                onPress={() => setShowBackupModal(true)}
              />
            )}
            <UndoLastRestoreScreen />
          </View>
        </View>
      )}

      {/* Danger zone */}
      {!showEditBudget && (isOwner || isMember) && (
        <View className="w-full rounded-md border-2 border-my-red-dark overflow-hidden bg-white">
          <View className="bg-my-red-dark px-4 py-2.5">
            <MyText className="text-my-white-light text-base font-bold">Danger Zone</MyText>
          </View>
          <View className="bg-my-white-dark/40 px-4 py-3 gap-2">
            {isOwner && (
              <Btn
                subtle
                text="Delete this budget"
                h="h-[2.5rem]"
                color="red"
                onPress={() => setShowDeleteBudgetConfirm(true)}
              />
            )}
            {isMember && (
              <Btn
                subtle
                text="Leave this budget"
                h="h-[2.5rem]"
                color="red"
                onPress={() => setShowLeaveBudgetConfirm(true)}
              />
            )}
          </View>
        </View>
      )}
    </View>
  );
}
