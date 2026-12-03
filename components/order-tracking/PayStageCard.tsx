// ============================================================
// PAY STAGE CARD — the customer's part of pay-after-accept (backend 0219).
//
// Before the order is confirmed, this card says what is being waited for, and
// when it is the customer's turn, opens the payment with the time left to pay.
// Once nothing is waited for, it says what happened to the money instead
// (refunded with amount + date, or nothing charged), or renders nothing.
// ============================================================

import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import useTheme from "../../theme/useTheme";
import { typography } from "../../theme/typography";
import { countdown, payStage, payStageLine, type PayStageInput } from "../../lib/payStage";
import { refundLine } from "../../lib/refundLine";
import { payForOrder } from "../../services/paymentsService";
import { useRazorpay } from "../../hooks/useRazorpay";

interface Props {
  pay: PayStageInput | null;
  orderId: string;
  customerId: string;
  pickup: boolean;
  /** Read the order again — after a payment, or when the window closes. */
  onChanged: () => void;
}

export default function PayStageCard({ pay, orderId, customerId, pickup, onChanged }: Props) {
  const { colors } = useTheme();
  const { collect, sheet } = useRazorpay(customerId || undefined);
  const [now, setNow] = useState(Date.now());
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stage = pay ? payStage(pay, now) : null;
  const isPayNow = stage?.kind === "pay_now";

  // A visible countdown needs a clock; only while there is one to show.
  useEffect(() => {
    if (!isPayNow) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [isPayNow]);

  const line = stage ? payStageLine(stage, pickup) : null;
  // Same wording as the order card: one rule for what the customer is told about money.
  const money = pay && pay.totalCents != null
    ? refundLine({ status: pay.status, paymentMode: pay.paymentMode, paymentStatus: pay.paymentStatus, totalCents: pay.totalCents, refund: pay.refund ?? null })
    : null;
  if (!line && money) {
    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.row}>
          <Ionicons name="cash-outline" size={20} color={colors.primaryInk} />
          <Text style={[styles.line, { color: colors.text, fontFamily: typography.fontFamily.medium, fontSize: typography.size.sm }]}>
            {money}
          </Text>
        </View>
      </View>
    );
  }
  if (!stage || !line) return null;

  async function handlePay() {
    setError(null);
    setPaying(true);
    try {
      // Same idempotency key as every other pay button for this order: a retry
      // continues one attempt instead of opening a second charge.
      const r = await payForOrder(orderId, customerId, `order-${orderId}`, collect);
      if (!r.paid) setError("The payment did not go through. Try again.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "The payment did not go through. Try again.");
    } finally {
      setPaying(false);
      onChanged();
    }
  }

  const tone = isPayNow ? colors.primary : stage.kind === "pay_window_closed" ? colors.danger : colors.warning;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: tone + "60" }]}>
      {sheet}
      <View style={styles.row}>
        <Ionicons
          name={isPayNow ? "card-outline" : stage.kind === "pay_window_closed" ? "close-circle-outline" : "time-outline"}
          size={20}
          color={isPayNow ? colors.primaryInk : tone}
        />
        <Text style={[styles.line, { color: colors.text, fontFamily: typography.fontFamily.medium, fontSize: typography.size.sm }]}>
          {line}
        </Text>
      </View>

      {stage.kind === "pay_now" && (
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: colors.primary, opacity: paying ? 0.6 : 1 }]}
          onPress={handlePay}
          disabled={paying}
          activeOpacity={0.85}
        >
          {paying
            ? <ActivityIndicator size="small" color={colors.white} />
            : <Ionicons name="lock-closed-outline" size={16} color={colors.white} />}
          <Text style={[styles.btnText, { color: colors.white, fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}>
            {paying
              ? "Paying…"
              : `Pay${pay?.totalCents != null ? ` ₹${(pay.totalCents / 100).toFixed(pay.totalCents % 100 === 0 ? 0 : 2)}` : ""} now · ${countdown(stage.dueAt, now)} left`}
          </Text>
        </TouchableOpacity>
      )}

      {!!error && (
        <Text style={[styles.error, { color: colors.danger, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  line: { flex: 1, lineHeight: 20 },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 12 },
  btnText: {},
  error: { lineHeight: 17 },
});
