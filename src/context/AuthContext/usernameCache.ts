/**
 * Module-level cache of the signed-in user's chosen username.
 * Lets plain functions outside React (e.g. addTransaction in firebase/editData.ts)
 * read the current username synchronously without a Firestore round trip.
 * Kept in sync by AuthProvider.
 */
let cachedUsername: string | null = null;

export function setCachedUsername(username: string | null) {
  cachedUsername = username;
}

export function getCachedUsername(): string | null {
  return cachedUsername;
}
