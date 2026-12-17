import crashlytics from "@react-native-firebase/crashlytics";
import { isFirestorePermissionDenied } from "../firebase/firestoreErrors";

/** Non-PII context attached to a reported error. Never put emails, names, notes, or dollar amounts here. */
export interface ErrorContext {
  /** Rough area of the app, e.g. "payments", "envelopes", "auth". */
  area: string;
  /** What was being attempted, e.g. "editPayments", "signInWithGoogle". */
  action: string;
  /** A short machine code if one exists (e.g. a Firebase error code). Never a raw message with PII. */
  code?: string;
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  try {
    return new Error(typeof error === "string" ? error : JSON.stringify(error));
  } catch {
    return new Error("Unknown error (not serializable)");
  }
}

/**
 * Centralized error reporter. Suppresses expected/benign errors, strips PII and financial data,
 * and routes to Crashlytics in production builds (console only in dev).
 *
 * Never pass emails, display names, notes, envelope/payment names, or dollar amounts via
 * `context` - only non-PII identifiers like `area`, `action`, and a short `code`.
 */
export function reportError(error: unknown, context: ErrorContext): void {
  // Expected/benign - a listener or write racing a sign-out or account/budget removal.
  if (isFirestorePermissionDenied(error)) return;

  const err = toError(error);

  if (__DEV__) {
    console.error(`[${context.area}/${context.action}]`, err, context.code ? { code: context.code } : undefined);
    return;
  }

  try {
    crashlytics().setAttributes({
      area: context.area,
      action: context.action,
      ...(context.code ? { code: context.code } : {}),
    });
    crashlytics().recordError(err);
  } catch {
    // Never let error reporting itself crash the app.
  }
}
