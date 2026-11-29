import { useEffect, useRef } from "react";
import { Dimensions, Platform } from "react-native";
import { usePathname } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { effectiveOrigin } from "../lib/backendOverride";

const VISITOR_KEY = "apana_app_visitor_id";
const SESSION_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
let cachedVisitorId: string | null = null;

async function getVisitorId(): Promise<string> {
  if (cachedVisitorId) return cachedVisitorId;
  try {
    const existing = await AsyncStorage.getItem(VISITOR_KEY);
    if (existing) {
      cachedVisitorId = existing;
      return existing;
    }
    const next = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await AsyncStorage.setItem(VISITOR_KEY, next);
    cachedVisitorId = next;
    return next;
  } catch {
    return SESSION_ID;
  }
}

function getMobileDeviceInfo() {
  const { width, height } = Dimensions.get("window");
  const isTablet = Math.min(width, height) >= 600;
  const os = Platform.OS === "ios" ? "iOS" : Platform.OS === "android" ? "Android" : "Mobile";
  const constants = (Platform.constants ?? {}) as Record<string, unknown>;
  const brand = typeof constants.Brand === "string" ? constants.Brand : "";
  const model = typeof constants.Model === "string" ? constants.Model : "";
  const combined = [brand, model].filter(Boolean).join(" ").trim();
  const deviceModel =
    combined || (os === "iOS" ? (isTablet ? "iPad" : "iPhone") : isTablet ? "Android Tablet" : "Android Phone");
  return {
    device: isTablet ? "tablet" : "mobile",
    os,
    browser: "Native App",
    deviceModel,
    screen: `${Math.round(width)}x${Math.round(height)}`,
  };
}

/** Fires an anonymous screen-view beacon to POST /events/visit for apana_admin (/visitors). */
export function ScreenViewTracker({ site }: { site: "store_app" | "seller_app" | "partner_app" }) {
  const pathname = usePathname();
  const lastSentRef = useRef<string>("");

  useEffect(() => {
    if (!pathname || lastSentRef.current === pathname) return;
    lastSentRef.current = pathname;

    const base = effectiveOrigin();
    if (!base) return;

    const info = getMobileDeviceInfo();

    void getVisitorId().then((visitorId) =>
      fetch(`${base}/events/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          site,
          path: pathname,
          visitor_id: visitorId,
          session_id: SESSION_ID,
          device: info.device,
          os: info.os,
          browser: info.browser,
          device_model: info.deviceModel,
          screen: info.screen,
        }),
      }).catch(() => {
        // Never disrupt app navigation if analytics is unreachable.
      }),
    );
  }, [pathname, site]);

  return null;
}
