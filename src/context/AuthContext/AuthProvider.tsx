import { useState, useEffect } from "react";
import auth from "@react-native-firebase/auth";
import firestore from "@react-native-firebase/firestore";
import type { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { AuthContext } from "./AuthContext";
import { setCachedUsername } from "./usernameCache";

type User = FirebaseAuthTypes.User;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [username, setUsernameState] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = auth().onAuthStateChanged((authUser) => {
      setUser(authUser);
      setIsLoadingUser(false);
    });
    return unsubscribe;
  }, []);

  // Keep the username in sync with the user's Firestore profile (and the module
  // cache addTransaction reads from) so renaming applies immediately everywhere.
  useEffect(() => {
    if (!user) {
      setUsernameState(null);
      setCachedUsername(null);
      return;
    }
    const unsubscribe = firestore()
      .collection("users")
      .doc(user.uid)
      .onSnapshot(
        (snap) => {
          const value = (snap.data()?.username as string | undefined)?.trim() || null;
          setUsernameState(value);
          setCachedUsername(value);
        },
        () => {
          // Permission-denied, e.g. mid sign-out - not fatal, keep previous value.
        },
      );
    return unsubscribe;
  }, [user]);

  function setUsername(next: string | null) {
    setUsernameState(next);
    setCachedUsername(next);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, isLoadingUser, username, setUsername }}>
      {children}
    </AuthContext.Provider>
  );
}
