// ============================================================
// ROOT LAYOUT — Apana Store (Customer App)
//
// Responsibilities:
//   1. Load Poppins font variants (same scale as all Apana apps)
//   2. Wrap the entire app in ThemeProvider (Apana Blue default)
//   3. Wrap in AuthProvider — exposes useAuth() everywhere
//   4. Wrap in LocationProvider — exposes useLocation() everywhere
//   5. Configure expo-router Stack — no default headers
//
// All screens beneath this layout have access to:
//   - useAuth()       → user, isLoggedIn, isGuest, login, logout, skipAsGuest
//   - useTheme()      → colors, isDark, themeMode, brand, setBrand
//   - useLocation()   → selectedAddress, setSelectedAddress
//   - useResponsive() → width, height, isTablet, spacing, columns
//   - typography      → fontFamily and size constants
//
// Auth flow:
//   First launch → (auth)/get-started → (auth)/login → (auth)/otp → (tabs)
//   Return visit → (tabs) directly (AsyncStorage restores session)
//   Guest        → skipAsGuest() → (tabs) with browse-only access
// ============================================================

import { useEffect } from "react";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import {
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { View } from "react-native";
import { ThemeProvider }    from "../theme/ThemeContext";
import { LocationProvider } from "../context/LocationContext";
import { CoverageProvider } from "../context/CoverageContext";
import { AuthProvider }     from "../context/AuthContext";
import { CartProvider }     from "../context/CartContext";
import { loadOverride }     from "../lib/backendOverride";
import { initSound }        from "../lib/sound";
import ErrorBoundary        from "../components/ui/ErrorBoundary";
import { ToastProvider }    from "../components/ui/Toast";
import { ScreenViewTracker } from "../components/ScreenViewTracker";

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Load a previously scanned backend override (no-op if none) before requests.
  useEffect(() => { loadOverride(); }, []);

  // Read the sound preference once — playSound() reads it in memory so a
  // scan beep never waits on storage.
  useEffect(() => { void initSound(); }, []);

  // Failsafe font loader guard — doesn't lock app if font loading encounters an issue
  if (!fontsLoaded && !fontError) return null;

  return (
    // ErrorBoundary OUTERMOST — deliberately outside ThemeProvider. A crash
    // inside the theme itself must still land on a rendered fallback, and
    // the boundary uses fixed colours precisely so it never depends on the
    // thing that might have thrown.
    <ErrorBoundary>
    <ThemeProvider>
      <AuthProvider>
        <LocationProvider>
          <CoverageProvider>
          <CartProvider>
          {/* Toasts sit above the navigator so one survives a screen
              change — the rollback message for an action must not vanish
              because the action navigated somewhere. */}
          <ToastProvider>
          <ScreenViewTracker site="store_app" />
          <Stack
            screenOptions={{
              headerShown: false,
              // A consistent horizontal push for the whole app. expo-router's
              // default varies by platform and group, so screens pushed from
              // different stacks animated differently for no reason.
              animation: "slide_from_right",
              animationDuration: 220,
            }}
          >
            {/* Root redirect guard */}
            <Stack.Screen name="index"      />
            {/* Auth flow — get-started, login, otp, create-account, edit-profile */}
            <Stack.Screen name="(auth)"     />
            {/* Bottom tab bar — Home, Category, Cart, Bharat, Profile */}
            <Stack.Screen name="(tabs)"     />
            {/* Store browsing — store-detail, store-live, store-qr */}
            <Stack.Screen name="(store)"    />
            {/* Checkout flow — checkout, checkout-payment, order-tracking, order-qr, order-collected, invoice */}
            <Stack.Screen name="(checkout)" />
            {/* Order history */}
            <Stack.Screen name="(orders)"   />
            {/* Account management — address-book, favourite */}
            <Stack.Screen name="(account)"  />
            {/* Discovery — search-results, product-detail, product-finder, scanner, brands, offer-zone, new-launchers */}
            <Stack.Screen name="(discover)" />
            {/* APC browser — §27 cross-retail category taxonomy (index + node) */}
            <Stack.Screen name="(apc)"      />
            {/* APC deep-link entry — /apc/<code> from registry "Shop on Apana" */}
            <Stack.Screen name="apc/[code]" />
            {/* Store short-link entry — /s/<id> from a shared store link or QR (§30) */}
            <Stack.Screen name="s/[id]"     />
            {/* Full-screen store-discovery map — /map (home search-bar map button) */}
            <Stack.Screen name="map"        />
            {/* Order chat — /order-chat, this customer and one shop about one order */}
            <Stack.Screen name="order-chat" />
            {/* Info + settings — about-us, help-support, sell-ondc, rate-us, language, notifications */}
            <Stack.Screen name="(info)"     />
            {/* Rides — auto-riders (Apana Partner fleet: personal + order rides) */}
            <Stack.Screen name="(rides)"    />
            {/* Connect — scan backend /connect QR to point at a live tunnel */}
            <Stack.Screen name="connect"    />
          </Stack>
          </ToastProvider>
          </CartProvider>
          </CoverageProvider>
        </LocationProvider>
      </AuthProvider>
    </ThemeProvider>
    </ErrorBoundary>
  );
}
