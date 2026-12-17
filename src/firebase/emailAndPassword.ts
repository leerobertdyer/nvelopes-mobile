import auth from '@react-native-firebase/auth';

export async function sendPasswordResetEmailToUser(email: string): Promise<void> {
  await auth().sendPasswordResetEmail(email);
}

export async function createUserEmailPass(email: string, password: string) {
  // Errors are rethrown; the caller (LoginForm) reports unexpected ones via reportError.
  const userCredential = await auth().createUserWithEmailAndPassword(email, password);
  return userCredential.user;
}

export async function loginWithEmailAndPassword(email: string, password: string) {
  // Expected to throw for new users - the caller falls back to signup, so no logging here.
  const userCredential = await auth().signInWithEmailAndPassword(email, password);
  return userCredential.user;
}