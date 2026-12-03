// ============================================================
// LOGIN — Apana Store (Customer App)
//
// OTP-based login. No passwords.
// Two methods: Phone number (+91) OR Email address.
//
// Flow:
//   Enter phone/email → "Send OTP" → navigates to /otp
//
// Backend:
//   POST /auth/send-otp  { phone | email, app: "customer" }
//   → 200 { expires_in: 300 }
//
// Components: AuthHeader, WelcomeBlock, MethodToggle, PhoneInput,
//             EmailInput, InputHint, SendOtpButton, CreateAccountLink,
//             OrDivider, AuthTerms
// ============================================================

import React, { useState, useRef } from "react";
import {
  KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, StatusBar, Alert,
  TextInput,
} from "react-native";
import type { TextInputInstance } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { goBackOr }         from "../../lib/goBack";
import useTheme             from "../../theme/useTheme";
import { useAuth }          from "../../context/AuthContext";
import { sendOtp, toE164 }  from "../../services/authService";
import { useLocation }      from "../../context/LocationContext";
import AuthHeader           from "../../components/auth/AuthHeader";
import WelcomeBlock         from "../../components/auth/WelcomeBlock";
import MethodToggle         from "../../components/auth/MethodToggle";
import PhoneInput           from "../../components/auth/PhoneInput";
import EmailInput           from "../../components/auth/EmailInput";
import InputHint            from "../../components/auth/InputHint";
import SendOtpButton        from "../../components/auth/SendOtpButton";
import CreateAccountLink    from "../../components/auth/CreateAccountLink";
import OrDivider            from "../../components/shared/OrDivider";
import AuthTerms            from "../../components/auth/AuthTerms";
import BackendScanLink      from "../../components/auth/BackendScanLink";
import { friendlyError } from "../../lib/friendlyError";

type Method = "phone" | "email";

function isValidPhone(v: string) { return /^[6-9]\d{9}$/.test(v.replace(/\s/g, "")); }
function isValidEmail(v: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

// Why a typed number cannot be used — only once it is clearly wrong, never
// while the customer is still half-way through typing a good one.
function phoneProblem(v: string): string | null {
  const d = v.replace(/\s/g, "");
  if (d.length === 0) return null;
  if (/\D/.test(d)) return "Use digits only.";
  if (/^[0-5]/.test(d)) return "Indian mobile numbers start with 6, 7, 8 or 9.";
  if (d.length > 10) return "A mobile number has 10 digits.";
  return null;
}

export default function LoginScreen() {
  const router          = useRouter();

  const { colors }        = useTheme();
  const { locationReady } = useLocation();

  const [method,  setMethod]  = useState<Method>("phone");
  const [phone,   setPhone]   = useState("");
  const [email,   setEmail]   = useState("");
  const [loading, setLoading] = useState(false);
  // True only when the last send never reached the server (network error or
  // timeout) — not for a refusal the server itself sent back.
  const [unreachable, setUnreachable] = useState(false);

  const phoneRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);

  const isPhone  = method === "phone";
  const value    = isPhone ? phone : email;
  const isValid  = isPhone ? isValidPhone(value) : isValidEmail(value);
  const isNew    = useLocalSearchParams<{ new?: string }>().new === "1";

  // ── Switch method + auto-focus the relevant input ─────────────
  function switchMethod(m: Method) {
    setMethod(m);
    setTimeout(() => {
      if (m === "phone") phoneRef.current?.focus();
      else emailRef.current?.focus();
    }, 100);
  }

  async function handleSendOtp() {
    if (!isValid) return;
    setLoading(true);
    setUnreachable(false);
    try {
      const contact = isPhone ? toE164(phone) : email.trim();
      const res = await sendOtp(contact, isPhone ? "sms" : "email");

      router.push({
        pathname: "/otp",
        params: {
          method,
          contact,
          display: isPhone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : email,
          // Mock provider only — lets the next screen prefill so a tester is not
          // waiting for an SMS that was never sent.
          ...(res.devOtp ? { devOtp: res.devOtp } : {}),
        },
      });
    } catch (e) {
      // fetch throws TypeError("Network request failed") when nothing answers,
      // and the timeout aborts; a server refusal arrives as a plain Error.
      setUnreachable(e instanceof TypeError || (e as Error)?.name === "AbortError");
      // STAY on this screen. Pushing to the code boxes after a failed send
      // leaves someone waiting for a code that does not exist.
      Alert.alert("Could not send code", friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  // 🔴 GUEST MODE IS GONE. It entered the app with no account at all, so the
  // home screen loaded and Profile showed an empty name, no number and no
  // orders — because there was nobody to show. Everything this app does is
  // keyed to a phone: orders, addresses, the cart it checks out. A browse-only
  // mode is a real product option, but it has to be BUILT as one; it was not.

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.card }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="light-content" />

      {/* ── Header ── */}
      <AuthHeader title="Sign In" onBack={() => goBackOr("/(auth)/login")} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <WelcomeBlock isNew={isNew} />

        {/* ── Method toggle (Phone / Email) ── */}
        <MethodToggle method={method} onChange={switchMethod} />

        {/* ── Input — swaps based on method ── */}
        {isPhone ? (
          <PhoneInput
            value={phone}
            onChange={setPhone}
            inputRef={phoneRef}
            onSubmit={isValid ? handleSendOtp : undefined}
            autoFocus
          />
        ) : (
          <EmailInput
            value={email}
            onChange={setEmail}
            inputRef={emailRef}
            onSubmit={isValid ? handleSendOtp : undefined}
            autoFocus
          />
        )}

        <InputHint method={method} problem={isPhone ? phoneProblem(value) : null} />

        {/* ── Primary CTA ── */}
        <SendOtpButton isValid={isValid} loading={loading} onPress={handleSendOtp} />

        {/* Reachable BEFORE sign-in — the only other connect entry is Profile. */}
        <BackendScanLink unreachable={unreachable} />

        {/* ── Create Account shortcut ── */}
        <CreateAccountLink onPress={() => router.push("/create-account")} />

        <OrDivider />

        {/* ── Guest mode ── */}

        <AuthTerms action="signing in" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1 },
  scroll: {
    paddingHorizontal: 24,
    paddingTop:        32,
    paddingBottom:     48,
    gap:               16,
  },
});
