import AsyncStorage from "@react-native-async-storage/async-storage";
import auth from "@react-native-firebase/auth";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { clearAsyncStorageBackup } from "./editData";
import { reportError } from "../util/errorLogger";

const ACTIVE_BUDGET_KEY = "nvelope_activeBudgetId";

/** Clear local session state and sign out of Firebase / Google. Safe after account deletion. */
export default async function signout() {
  try {
    await clearAsyncStorageBackup();
    await AsyncStorage.removeItem(ACTIVE_BUDGET_KEY);
    try {
      await GoogleSignin.signOut();
    } catch {
      // Not signed in with Google or SDK not configured
    }
    if (auth().currentUser) {
      await auth().signOut();
    }
  } catch (e) {
    reportError(e, { area: "auth", action: "signOut" });
  }
}
