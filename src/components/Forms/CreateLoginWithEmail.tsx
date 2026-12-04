import { useState } from "react";
import { createLoginForExistingUser } from "../../firebase/createLoginForExistingUser";
import { View } from "react-native";
import Input from "../Input";
import Toast from "react-native-toast-message";
import Btn from "../Buttons/Btn";

export default function CreateLoginWithEmail({
  defaultEmail = "",
  onDone,
  onCancel,
}: {
  defaultEmail?: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleAddPassword() {
    if (!email.trim() || !password) {
      Toast.show({ type: "error", text1: "Enter email and password" });
      return;
    }
    setBusy(true);
    try {
      await createLoginForExistingUser(email.trim(), password);
      Toast.show({
        type: "success",
        text1: "Password added. You can sign in with email next time.",
      });
      setPassword("");
      onDone();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not add password. Try again.";
      Toast.show({ type: "error", text1: message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="w-full gap-3 pt-1 border-t border-my-black-dark/15">
      <Input id="link-email" label="" placeholder="Email" value={email} onChange={(e) => setEmail(e)} />
      <Input
        id="link-password"
        label=""
        placeholder="New password"
        value={password}
        onChange={(e) => setPassword(e)}
      />
      <View className="gap-2">
        <Btn
          text={busy ? "Adding…" : "Add password"}
          onPress={handleAddPassword}
          color="gold"
          h="h-[2.5rem]"
          disabled={busy}
        />
        {onCancel && <Btn text="Cancel" onPress={onCancel} color="red" h="h-[2.5rem]" subtle />}
      </View>
    </View>
  );
}