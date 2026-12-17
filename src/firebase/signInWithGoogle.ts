import auth from "@react-native-firebase/auth";
import { GoogleSignin, isErrorWithCode, statusCodes } from "@react-native-google-signin/google-signin";
import Toast from "react-native-toast-message";
import { reportError } from "../util/errorLogger";

// Configure once at app startup (App.tsx or similar)
GoogleSignin.configure({
  webClientId: process.env.EXPO_PUBLIC_FIREBASE_WEB_ID
});

// Sign-in function
export async function signInWithGoogle() {
  try {
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    const idToken = response.data?.idToken;
    const credential = auth.GoogleAuthProvider.credential(idToken ?? '');
    return await auth().signInWithCredential(credential);
  } catch (e) {
    // The user simply backing out of the Google sheet isn't an error worth reporting.
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return;
    reportError(e, { area: "auth", action: "signInWithGoogle" });
    Toast.show({ type: "error", text1: "Google sign-in failed", text2: "Please try again" });
  }
}