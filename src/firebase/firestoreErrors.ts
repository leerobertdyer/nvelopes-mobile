/** True when Firestore rejected the call (often a listener racing logout or account deletion). */
export function isFirestorePermissionDenied(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  return (
    code === "firestore/permission-denied" ||
    code === "permission-denied" ||
    code === "permission_denied" ||
    /permission|insufficient/i.test(String((error as { message?: string })?.message ?? ""))
  );
}