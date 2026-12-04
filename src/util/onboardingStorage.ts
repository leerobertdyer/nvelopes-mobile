import AsyncStorage from "@react-native-async-storage/async-storage";

export function onboardingStorageKey(uid: string) {
  return `@nvelopes:hasSeenOnboarding:${uid}`;
}

export async function markOnboardingSeen(uid: string) {
  await AsyncStorage.setItem(onboardingStorageKey(uid), "true");
}

export async function hasSeenOnboarding(uid: string) {
  const value = await AsyncStorage.getItem(onboardingStorageKey(uid));
  return value === "true";
}