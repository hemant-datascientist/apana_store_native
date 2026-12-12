// ============================================================
// PUSH — ring this phone when the server has news (Expo push → FCM).
//
// The inbox the app polls only works while the app is open. A new order at a
// shop whose app is in the background was silent until the 2-minute accept
// window expired — push is what tells them in time.
//
// Kept PARALLEL in all three apps (like lib/sound.ts); only the API call and
// the tap destination differ, and those are passed in.
//
// ⚠ NATIVE: needs expo-notifications in a dev/release build, the app's
// google-services.json from Firebase (Expo delivers through FCM on Android),
// and an EAS projectId in app.json (`eas init`). Without them every step below
// is a no-op — the inbox still works, nothing crashes.
// ============================================================

import { Platform } from "react-native";
import Constants from "expo-constants";

// Lazy: a top-level import crashes
// Expo Go, and on web it touches localStorage during server render.
let Notifications: typeof import("expo-notifications") | null = null;
// 🔴 EXPO GO CANNOT DO REMOTE PUSH (Android, SDK 53+): addPushTokenListener THROWS there, and a throw inside
// a layout effect unmounts the whole app. Importing the module is fine; using it is not — so in Expo Go
// push is switched off here and nothing below can reach it. A dev or release build is unaffected.
const IN_EXPO_GO = Constants.executionEnvironment === "storeClient" || Constants.appOwnership === "expo";
if (Platform.OS !== "web" && !IN_EXPO_GO) {
  try {
    Notifications = require("expo-notifications");
  } catch {
    // Push unavailable in this build.
  }
}

/** Must match the channel the server names (modules/notifications/src/push.ts). */
// "orders_ring", not "orders": Android freezes a channel's sound when it is
// first created, so the silent old channel could never be given a ring.
const CHANNEL_ID = "orders_ring";

let handlerSet = false;

/** The Expo push token for this install. Throws without an EAS projectId. */
async function expoToken(
  N: typeof import("expo-notifications"),
  device?: import("expo-notifications").DevicePushToken,
): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error("no EAS projectId in app.json — run `eas init`");
  // Given a device token, Expo skips its own native fetch (see the listener).
  return (await N.getExpoPushTokenAsync({ projectId, devicePushToken: device })).data;
}

/**
 * Asks permission, registers this phone's Expo push token with `send`, re-sends
 * it if FCM rotates the device token under it, and routes a tap to `onOpen`.
 * Returns a cleanup.
 */
export function startPush(
  send: (token: string) => Promise<unknown>,
  onOpen: (data: Record<string, unknown>) => void,
): () => void {
  const N = Notifications;
  if (!N) return () => {};
  const subs: { remove(): void }[] = [];

  if (!handlerSet) {
    handlerSet = true;
    // Shown while the app is open too — a new order must not be silent just
    // because the shopkeeper happens to be on another screen.
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
      }),
    });
  }

  void (async () => {
    try {
      if (Platform.OS === "android") {
        await N.setNotificationChannelAsync(CHANNEL_ID, {
          name: "Orders",
          importance: N.AndroidImportance.MAX,
          // Bundled by the expo-notifications plugin (app.json "sounds").
          sound: "order_ring.wav",
          vibrationPattern: [0, 400, 250, 400, 250, 400],
          lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
        });
        // The old silent channel; left behind it shows as a dead toggle in Settings.
        await N.deleteNotificationChannelAsync("orders").catch(() => {});
      }
      const current = await N.getPermissionsAsync();
      const granted = current.granted || (await N.requestPermissionsAsync()).granted;
      if (!granted) return;
      // An Expo token (PUSH_PROVIDER=expo on the server sends via exp.host).
      await send(await expoToken(N));
    } catch (err) {
      // No google-services.json, no projectId, no Play services, or offline — the inbox
      // still works. Logged, never thrown into a screen.
      console.warn("[push] not registered:", (err as Error).message);
    }
  })();

  // Fires with the new DEVICE token; the Expo token is derived from it, so re-ask.
  // Push must never be able to take the app down: a listener that cannot be added is a push that does
  // not work, not a crash.
  try {
    // 🔴 FETCHING THE DEVICE TOKEN FIRES THIS LISTENER (expo-notifications calls
    // onNewToken on every fetch). Re-asking with a plain expoToken(N) fetched it
    // again, so it looped forever: an exp.host call and a token POST each turn,
    // until the app ran out of memory (phone test 2026-12-12). So: use the token
    // the event carries, and ignore one already handled.
    let lastDevice: string | null = null;
    subs.push(N.addPushTokenListener((device) => {
      const key = String(device.data);
      if (key === lastDevice) return;
      lastDevice = key;
      void expoToken(N, device).then(send).catch(() => {});
    }));
    subs.push(N.addNotificationResponseReceivedListener((r) => {
      onOpen((r.notification.request.content.data ?? {}) as Record<string, unknown>);
    }));
  } catch (err) {
    console.warn("[push] listeners not added:", (err as Error).message);
  }
  return () => subs.forEach((s) => { try { s.remove(); } catch { /* already gone */ } });
}

/** This phone's current token, for sign-out. null when push never registered. */
export async function currentPushToken(): Promise<string | null> {
  try {
    return Notifications ? await expoToken(Notifications) : null;
  } catch {
    return null;
  }
}
