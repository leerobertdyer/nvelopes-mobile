import * as StoreReview from "expo-store-review";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { reportError } from "./errorLogger";

/**
 * App Store / Play Store review prompt.
 *
 * Asks up to 3 times, further apart each time, then stops:
 *   1. The first time a new user does something that shows the app is "working" for them -
 *      marking a bill/debt paid, or spending from an envelope (whichever happens first).
 *   2. After DAYS_FOR_SECOND_PROMPT days of using the app (checked on app open).
 *   3. After DAYS_FOR_THIRD_PROMPT days of using the app (checked on app open).
 *
 * Note: iOS/Android both throttle how often `StoreReview.requestReview()` actually shows
 * anything (Apple caps native prompts to ~3/year app-wide) - calling it is a request, not a
 * guarantee it's shown. Our own stage gate just keeps us from asking more than 3 times ever.
 */

const KEY_FIRST_LAUNCH_AT = "nvelope_review_first_launch_at";
const KEY_STAGE = "nvelope_review_stage";

const DAYS_FOR_SECOND_PROMPT = 7;
const DAYS_FOR_THIRD_PROMPT = 21;
const MAX_STAGE = 3;

type Stage = 0 | 1 | 2 | 3;

async function getStage(): Promise<Stage> {
  try {
    const raw = await AsyncStorage.getItem(KEY_STAGE);
    const n = raw ? Number(raw) : 0;
    return (n >= 0 && n <= MAX_STAGE ? n : 0) as Stage;
  } catch {
    return 0;
  }
}

async function setStage(stage: Stage): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY_STAGE, String(stage));
  } catch (e) {
    reportError(e, { area: "reviewPrompt", action: "setStage" });
  }
}

/** Records the first time the app was ever opened; no-ops once already set. Call once at startup. */
export async function ensureFirstLaunchRecorded(): Promise<void> {
  try {
    const existing = await AsyncStorage.getItem(KEY_FIRST_LAUNCH_AT);
    if (!existing) {
      await AsyncStorage.setItem(KEY_FIRST_LAUNCH_AT, String(Date.now()));
    }
  } catch (e) {
    reportError(e, { area: "reviewPrompt", action: "ensureFirstLaunchRecorded" });
  }
}

async function daysSinceFirstLaunch(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(KEY_FIRST_LAUNCH_AT);
    if (!raw) return 0;
    return (Date.now() - Number(raw)) / (24 * 60 * 60 * 1000);
  } catch {
    return 0;
  }
}

async function request(nextStage: Stage): Promise<void> {
  try {
    if (!(await StoreReview.isAvailableAsync())) return;
    await StoreReview.requestReview();
  } catch (e) {
    reportError(e, { area: "reviewPrompt", action: "requestReview" });
  } finally {
    await setStage(nextStage);
  }
}

/**
 * Call right after a new user does something that shows the app is working for them (first
 * bill/debt marked paid, or first envelope spend). Only ever fires once (stage 0 -> 1),
 * whichever of those milestones happens first.
 */
export async function maybeRequestReviewForMilestone(): Promise<void> {
  const stage = await getStage();
  if (stage !== 0) return;
  await request(1);
}

/**
 * Call on app open/foreground to check the time-based follow-up asks (stage 1 -> 2 after
 * ~a week, stage 2 -> 3 after ~three weeks). No-ops once stage 3 is reached.
 */
export async function maybeRequestReviewForTimeElapsed(): Promise<void> {
  const stage = await getStage();
  if (stage === 0 || stage >= MAX_STAGE) return;

  const days = await daysSinceFirstLaunch();
  if (stage === 1 && days >= DAYS_FOR_SECOND_PROMPT) {
    await request(2);
  } else if (stage === 2 && days >= DAYS_FOR_THIRD_PROMPT) {
    await request(3);
  }
}
