// ============================================================
// CHECKOUT PAYMENT SCREEN — Apana Store (Customer App)
//
// Step 3 of 4 in checkout flow: Cart → Review → Payment → Track
//
// Receives from checkout (Review) screen via URL params:
//   mode, addressId, promoCode, discount, note, total
//
// Shows:
//   Progress steps (Payment step active)
//   Order total summary card
//   Payment method selector (radio list)
//   Security assurance strip
//   "Pay ₹X" sticky CTA → calls placeOrder() → navigates to:
//     /order-tracking (all modes — pickup gets reorderable store
//     list with per-store QR buttons, delivery/ride gets sticky
//     combined-QR bar)
//
// Backend: POST /customer/orders  →  PlaceOrderResponse
// ============================================================

import React, { useEffect, useState, useMemo } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, StatusBar, ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView }      from "react-native-safe-area-context";
import { Ionicons }          from "@expo/vector-icons";
import * as Haptics          from "expo-haptics";
import { useRouter, useLocalSearchParams } from "expo-router";
import { goBackOr } from "../../lib/goBack";

import useTheme              from "../../theme/useTheme";
import { typography }        from "../../theme/typography";
import { FulfillmentMode, FULFILLMENT_CONFIG } from "../../data/cartData";
import { CHECKOUT_STEPS }    from "../../data/checkoutData";
import { PAY_AT_SHOP, PAYMENT_METHODS } from "../../data/paymentData";
import { useCart }           from "../../context/CartContext";
import { useAuth }           from "../../context/AuthContext";
import { useLocation }       from "../../context/LocationContext";
import {
  fetchBasketFees, placeOrder, PlaceOrderRequest, StoreOrderInput, StoreOrderResult, StockShortError,
} from "../../services/checkoutService";
import { payForOrder } from "../../services/paymentsService";
import { useRazorpay } from "../../hooks/useRazorpay";

import CheckoutPaymentSelector from "../../components/checkout/CheckoutPaymentSelector";
import { offerStockShort } from "../../lib/stockShort";

// ── Payment-method gating by fulfillment mode ────────────────
// COD is allowed ONLY for delivery (delivery partner collects cash
// at the door). For pickup + ride the customer pays the store/rider
// directly via a non-COD method or chooses "Pay at store" prepaid
// alternative — we hide COD entirely so the radio list can't surface
// an unsupported option.
//
// A basket with a shop still being verified is cash only (founder, 2026-11-06).
// An order an ONDC delivery partner carries is online only (founder, 2026-11-21): the
// partner is not asked to collect cash. Both at once cannot be paid — checkout says why.
function getEligibleMethods(mode: FulfillmentMode, onlineAllowed: boolean, cashAllowed: boolean) {
  if (mode === "pickup" || mode === "ride") {
    return onlineAllowed ? PAYMENT_METHODS.filter(m => m.type !== "cod") : [PAY_AT_SHOP];
  }
  if (!cashAllowed && onlineAllowed) return PAYMENT_METHODS.filter(m => m.type !== "cod");
  return onlineAllowed ? PAYMENT_METHODS : PAYMENT_METHODS.filter(m => m.type === "cod");
}

const ACTIVE_STEP = "payment";

export default function CheckoutPaymentScreen() {
  const { colors, isDark } = useTheme();
  const router             = useRouter();
  const { cart: fullCart, clearCart, limitItem } = useCart();
  const { user } = useAuth();

  // ── Route params passed from checkout (Review) screen ────────
  const {
    mode:       modeParam   = "delivery",
    addressId:  addrId      = "",
    promoCode:  promoParam  = "",
    discount:   discParam   = "0",
    note:       noteParam   = "",
    total:      totalParam  = "0",
  } = useLocalSearchParams<{
    mode?:      string;
    addressId?: string;
    promoCode?: string;
    discount?:  string;
    note?:      string;
    total?:     string;
  }>();

  const mode        = modeParam as FulfillmentMode;
  const discount    = parseFloat(discParam);
  const total       = parseFloat(totalParam);
  const note        = decodeURIComponent(noteParam);
  const promoCode   = promoParam || null;

  const modeCfg = FULFILLMENT_CONFIG[mode];

  // ── Filter cart to this mode ──────────────────────────────────
  const cart = useMemo(
    () => fullCart.filter(s => s.fulfillment === mode),
    [fullCart, mode],
  );

  const totalItems = useMemo(
    () => cart.reduce((s, st) => s + st.items.reduce((si, i) => si + i.qty, 0), 0),
    [cart],
  );

  // ── Payment method state ──────────────────────────────────────
  const [onlineAllowed, setOnlineAllowed] = useState(true);
  const [cashAllowed, setCashAllowed] = useState(true);
  const { selectedAddress } = useLocation();
  const dropLat = selectedAddress.lat;
  const dropLng = selectedAddress.lng;
  const dropPincode = selectedAddress.pincode;
  useEffect(() => {
    const ids = cart.flatMap(s => s.items.map(i => i.productId)).filter((id): id is string => !!id);
    if (ids.length === 0) return;
    let live = true;
    // The drop pin lets the answer include an ONDC delivery partner (online payment only).
    const pin = mode === "delivery" && dropLat != null && dropLng != null ? { lat: dropLat, lng: dropLng, pincode: dropPincode } : null;
    // If this fails the option stays on screen and the server still refuses it, with its reason.
    fetchBasketFees(ids, mode, pin)
      .then(fees => {
        if (!live) return;
        setOnlineAllowed(Object.values(fees).every(f => f.onlineAllowed));
        setCashAllowed(!Object.values(fees).some(f => f.outside?.status === "ready"));
      })
      .catch(() => {});
    return () => { live = false; };
  }, [cart, mode, dropLat, dropLng, dropPincode]);
  const eligibleMethods = useMemo(() => getEligibleMethods(mode, onlineAllowed, cashAllowed), [mode, onlineAllowed, cashAllowed]);
  const [selectedId, setSelectedId] = useState(eligibleMethods[0].id);
  const selectedPayment = eligibleMethods.find(m => m.id === selectedId) ?? eligibleMethods[0];
  const isCod = selectedPayment.type === "cod";
  const [placing,  setPlacing]  = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const { collect, sheet: razorpaySheet } = useRazorpay(user?.phone ?? undefined);

  // ── Progress step ─────────────────────────────────────────────
  const activeProgressIdx = useMemo(
    () => CHECKOUT_STEPS.findIndex(s => s.key === ACTIVE_STEP),
    [],
  );

  // ── Confirm payment → place order → navigate ─────────────────
  // placeOrder() → POST /customer/orders
  //
  // `payAtShop` is the "Skip — Pay at Store" CTA (pickup + ride only): the
  // customer settles in cash on arrival, so it goes to the server as "cod"
  // and never opens the gateway, whatever method is selected above it.
  async function handlePay(payAtShop = false) {
    setPayError(null);
    setPlacing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const paysLater = payAtShop || selectedPayment.type === "cod";

    try {
      const storeOrders: StoreOrderInput[] = cart.map(store => ({
        storeId:   store.id,
        storeName: store.name,
        items:     store.items.map(item => ({
          itemId:    item.id,
          // Real backend identity — without these the order cannot be placed.
          productId: item.productId,
          variantId: item.variantId ?? null,
          name:      item.name,
          qty:       item.qty,
          unitPrice: item.price,
        })),
      }));

      const req: PlaceOrderRequest = {
        mode,
        addressId:       addrId || null,
        storeOrders,
        promoCode,
        note,
        // §13 keys orders on the phone; there is no customer FK yet.
        customerId: user?.phone ?? null,
        // Cash settles on delivery; every other method is an online payment the
        // server will not treat as paid until a signature verifies.
        paymentMode: paysLater ? "cod" : "online",
      };

      const res = await placeOrder(req);

      if (!res.success) {
        setPayError(res.message ?? "Payment failed. Please try again.");
        return;
      }

      // The order exists but is UNPAID. Collect the money before calling this
      // done — navigating first would show the customer a confirmed order the
      // shop has not been paid for.
      if (!paysLater) {
        try {
          // MUST be the real backend id — the payment module looks the order
          // up by primary key (WHERE id = ... AND customer_id = ...), and
          // res.orderId is the display invoice, which matches no row. The
          // idempotency key is derived from the same real id, so a retry
          // reuses the same attempt rather than opening a second one.
          // A multi-shop basket is one payment for every shop (server-side).
          await payForOrder(res.serverOrderId, user?.phone ?? "", `order-${res.serverOrderId}`, collect);
        } catch (payErr: any) {
          // The order stands, unpaid — deleting it would lose a basket the
          // customer may still want to pay for. Say what happened and let them
          // retry from their orders.
          setPayError(
            `${payErr?.message ?? "Payment failed."} Your order was created but is not paid yet — you can retry from My Orders.`,
          );
          return;
        }
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // The basket is now an order on the server. Leaving it in the cart
      // invites a duplicate order on the next tap.
      clearCart();

      // All modes go to Track first — QR is shown from there after order is ready.
      // storeOrdersJson is forwarded so Track can pass it to the QR screen.
      const storeOrdersJson = encodeURIComponent(JSON.stringify(res.storeOrders));
      router.replace(
        `/order-tracking?mode=${mode}&orderId=${res.orderId}&serverOrderId=${res.serverOrderId}&total=${total}&storeOrdersJson=${storeOrdersJson}`,
      );
    } catch (err: any) {
      if (err instanceof StockShortError) {
        // Name it the way the cart does, so the shopper knows which line moved.
        const line = fullCart.flatMap((s) => s.items)
          .find((i) => i.productId === err.productId && (i.variantId ?? null) === err.variantId);
        const name = line ? (line.variantLabel ? `${line.name} (${line.variantLabel})` : line.name) : "An item";
        setPayError(null);
        offerStockShort(err, name, user?.phone ?? "", limitItem, setPayError);
        return;
      }
      setPayError(err?.message ?? "Something went wrong. Please try again.");
    } finally {
      setPlacing(false);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.card} />
      {razorpaySheet}

      {/* ── Header ── */}
      <SafeAreaView style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]} edges={["top"]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.background }]}
            onPress={() => goBackOr()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>

          <Text style={[styles.headerTitle, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.xl }]}>
            Payment
          </Text>

          {/* Lock badge */}
          <View style={[styles.lockBadge, { backgroundColor: "#22C55E" + "15", borderColor: "#22C55E" + "40" }]}>
            <Ionicons name="lock-closed" size={13} color="#22C55E" />
          </View>
        </View>

        {/* ── Progress steps ── */}
        <View style={styles.stepsRow}>
          {CHECKOUT_STEPS.map((step, idx) => {
            const isDone   = idx < activeProgressIdx;
            const isActive = step.key === ACTIVE_STEP;
            return (
              <React.Fragment key={step.key}>
                <View style={styles.stepNode}>
                  <View style={[
                    styles.stepCircle,
                    isActive && { backgroundColor: colors.primary, borderColor: colors.primary },
                    isDone   && { backgroundColor: "#22C55E",      borderColor: "#22C55E"      },
                    !isActive && !isDone && { borderColor: colors.border },
                  ]}>
                    {isDone
                      ? <Ionicons name="checkmark" size={11} color="#fff" />
                      : <Ionicons name={step.icon as any} size={11} color={isActive ? "#fff" : colors.subText} />
                    }
                  </View>
                  <Text style={[styles.stepLabel, {
                    color:      isActive ? colors.primary : isDone ? "#22C55E" : colors.subText,
                    fontFamily: isActive ? typography.fontFamily.semiBold : typography.fontFamily.regular,
                    fontSize:   typography.size.ss,
                  }]}>
                    {step.label}
                  </Text>
                </View>
                {idx < CHECKOUT_STEPS.length - 1 && (
                  <View style={[styles.stepLine, { backgroundColor: isDone ? "#22C55E" : colors.border }]} />
                )}
              </React.Fragment>
            );
          })}
        </View>
      </SafeAreaView>

      {/* ── Scrollable content ── */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Error banner — dangerLight/danger tokens flip with theme ── */}
        {!!payError && (
          <View style={[styles.errorBanner, { backgroundColor: colors.dangerLight, borderColor: colors.danger }]}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={[styles.errorText, { color: colors.danger, fontFamily: typography.fontFamily.medium, fontSize: typography.size.xs, flex: 1 }]}>
              {payError}
            </Text>
            <TouchableOpacity onPress={() => setPayError(null)}>
              <Ionicons name="close" size={16} color={colors.danger} />
            </TouchableOpacity>
          </View>
        )}

        {/* ── Order summary card ── */}
        <View style={[styles.summaryCard, { backgroundColor: modeCfg.bg }]}>
          <View style={styles.summaryTop}>
            <View style={[styles.modeIcon, { backgroundColor: modeCfg.color + "22" }]}>
              <Ionicons name={modeCfg.icon as any} size={22} color={modeCfg.color} />
            </View>
            <View style={styles.summaryInfo}>
              <Text style={[styles.summaryMode, { color: modeCfg.color, fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}>
                {modeCfg.label} Order
              </Text>
              <Text style={[styles.summarySub, { color: modeCfg.color + "CC", fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
                {cart.length} store{cart.length > 1 ? "s" : ""} · {totalItems} item{totalItems > 1 ? "s" : ""}
              </Text>
            </View>
          </View>

          {/* Total amount */}
          <View style={[styles.totalRow, { borderTopColor: modeCfg.color + "25" }]}>
            <Text style={[styles.totalLabel, { color: modeCfg.color + "AA", fontFamily: typography.fontFamily.regular, fontSize: typography.size.sm }]}>
              Order Total
            </Text>
            <Text style={[styles.totalAmt, { color: modeCfg.color, fontFamily: typography.fontFamily.bold, fontSize: typography.size.xl }]}>
              ₹{total.toFixed(2)}
            </Text>
          </View>

          {/* Discount strip */}
          {discount > 0 && (
            <View style={[styles.discountStrip, { backgroundColor: "#22C55E" + "18", borderColor: "#22C55E" + "30" }]}>
              <Ionicons name="pricetag-outline" size={13} color="#16A34A" />
              <Text style={[styles.discountText, { color: "#15803D", fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                You save ₹{discount.toFixed(2)} with {promoCode}
              </Text>
            </View>
          )}
        </View>

        {/* ── Payment method selector ── */}
        <CheckoutPaymentSelector
          methods={eligibleMethods}
          selectedId={selectedPayment.id}
          onSelect={m => setSelectedId(m.id)}
        />

        {/* ── Cash only while a shop is being verified ── */}
        {!onlineAllowed && (
          <View style={[styles.codStrip, { backgroundColor: colors.warningLight, borderColor: colors.warning + "70" }]}>
            <Ionicons name="time-outline" size={18} color={colors.warning} />
            <Text style={[styles.codSub, { flex: 1, color: colors.warning, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
              A shop in this order is still being verified, so it takes cash for now.
            </Text>
          </View>
        )}

        {/* ── COD info strip — warning tokens so amber surface reads cleanly in dark ── */}
        {isCod && mode === "delivery" && (
          <View style={[styles.codStrip, { backgroundColor: colors.warningLight, borderColor: colors.warning + "70" }]}>
            <Ionicons name="cash-outline" size={18} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.codTitle, { color: colors.warning, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.sm }]}>
                Pay with Cash on Delivery
              </Text>
              <Text style={[styles.codSub, { color: colors.warning, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
                Keep exact change ready (₹{total.toFixed(0)}). The delivery partner will collect cash when they arrive.
              </Text>
            </View>
          </View>
        )}

        {/* ── Security assurance ── only for an online payment: with cash these were claims
             about a card gateway the order never touches. */}
        {!isCod ? <View style={[styles.securityCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {[
            { icon: "shield-checkmark-outline", color: "#16A34A", text: "256-bit SSL encrypted transaction" },
            { icon: "lock-closed-outline",      color: "#F59E0B", text: "CVV and card data never stored"   },
            { icon: "checkmark-circle-outline", color: colors.primaryInk, text: "PCI-DSS compliant payment gateway" },
          ].map((item, i) => (
            <View key={i} style={styles.securityRow}>
              <Ionicons name={item.icon as any} size={14} color={item.color} />
              <Text style={[styles.securityText, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
                {item.text}
              </Text>
            </View>
          ))}
        </View> : null}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ── Sticky Pay CTA ──
           Pickup + ride get a "Skip — Pay at Store" outline button
           in addition to "Pay Now" — the customer can settle directly
           with the store / rider on arrival. Delivery only shows
           "Pay Now" (COD radio inside the list handles cash-at-door). */}
      <SafeAreaView
        style={[styles.ctaBar, { backgroundColor: modeCfg.color }]}
        edges={["bottom"]}
      >
        <View style={styles.ctaContent}>
          <View>
            <Text style={[styles.ctaMethod, { fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
              via {selectedPayment.label}
            </Text>
            <Text style={[styles.ctaAmount, { fontFamily: typography.fontFamily.bold, fontSize: typography.size.lg }]}>
              {isCod ? "₹" + total.toFixed(2) + (mode === "delivery" ? " COD" : "") : "Pay ₹" + total.toFixed(2)}
            </Text>
          </View>

          <View style={styles.ctaBtnRow}>
            {/* Skip — pickup + ride only. Bypasses prepaid; customer pays
                 store/rider directly on arrival. */}
            {(mode === "pickup" || mode === "ride") && onlineAllowed && (
              <TouchableOpacity
                style={[
                  styles.skipBtn,
                  { borderColor: "rgba(255,255,255,0.55)", opacity: placing ? 0.6 : 1 },
                ]}
                onPress={() => handlePay(true)}
                disabled={placing}
                activeOpacity={0.85}
              >
                <Ionicons name="walk-outline" size={16} color="#fff" />
                <Text style={[styles.skipBtnText, { fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                  Skip · Pay at {mode === "ride" ? "Pickup" : "Store"}
                </Text>
              </TouchableOpacity>
            )}

            {/* Primary Pay CTA */}
            <TouchableOpacity
              style={[styles.ctaBtn, { backgroundColor: "rgba(255,255,255,0.2)", opacity: placing ? 0.6 : 1 }]}
              onPress={() => handlePay()}
              disabled={placing}
              activeOpacity={0.85}
            >
              {placing
                ? <ActivityIndicator size="small" color="#fff" />
                : <Ionicons name={isCod ? "cash-outline" : "lock-closed-outline"} size={18} color="#fff" />
              }
              <Text style={[styles.ctaBtnText, { fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}>
                {placing ? "Placing…" : isCod ? (mode === "delivery" ? "Place (COD)" : "Place Order") : "Pay Now"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1 },
  header: { borderBottomWidth: 1 },

  headerRow: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               12,
    paddingHorizontal: 16,
    paddingVertical:   12,
  },
  backBtn: {
    width:          36,
    height:         36,
    borderRadius:   10,
    alignItems:     "center",
    justifyContent: "center",
  },
  headerTitle: { flex: 1 },
  lockBadge: {
    width:          36,
    height:         36,
    borderRadius:   10,
    alignItems:     "center",
    justifyContent: "center",
    borderWidth:    1,
  },

  stepsRow: {
    flexDirection:     "row",
    alignItems:        "center",
    paddingHorizontal: 20,
    paddingBottom:     14,
    paddingTop:        4,
  },
  stepNode:   { alignItems: "center", gap: 4 },
  stepCircle: {
    width:          26,
    height:         26,
    borderRadius:   13,
    borderWidth:    1.5,
    alignItems:     "center",
    justifyContent: "center",
  },
  stepLabel: {},
  stepLine: {
    flex:         1,
    height:       1.5,
    marginBottom: 14,
  },

  scroll:  { flex: 1 },
  content: { padding: 16, gap: 14 },

  // Error
  errorBanner: {
    flexDirection: "row",
    alignItems:    "flex-start",
    gap:           8,
    padding:       12,
    borderRadius:  12,
    borderWidth:   1,
  },
  errorText: {},

  // Summary
  summaryCard: {
    borderRadius: 16,
    padding:      16,
    gap:          12,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           12,
  },
  modeIcon: {
    width:          48,
    height:         48,
    borderRadius:   14,
    alignItems:     "center",
    justifyContent: "center",
  },
  summaryInfo: { flex: 1 },
  summaryMode: {},
  summarySub:  { marginTop: 2 },
  totalRow: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
    borderTopWidth: 1,
    paddingTop:     12,
  },
  totalLabel: {},
  totalAmt:   {},
  discountStrip: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               7,
    padding:           10,
    borderRadius:      10,
    borderWidth:       1,
  },
  discountText: {},

  // COD info strip
  codStrip: {
    flexDirection:  "row",
    alignItems:     "flex-start",
    gap:            12,
    padding:        14,
    borderRadius:   14,
    borderWidth:    1,
  },
  codTitle: { marginBottom: 3 }, // color set inline from theme
  codSub:   { lineHeight: 18 },  // color set inline from theme

  // Security
  securityCard: {
    borderRadius: 14,
    borderWidth:  1,
    padding:      14,
    gap:          10,
  },
  securityRow: {
    flexDirection: "row",
    alignItems:    "flex-start",
    gap:           8,
  },
  securityText: { flex: 1, lineHeight: 17 },

  // CTA
  ctaBar: {
    position: "absolute",
    bottom:   0,
    left:     0,
    right:    0,
  },
  ctaContent: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "space-between",
    paddingHorizontal: 16,
    paddingVertical:   12,
    gap:               12,
  },
  ctaMethod: { color: "rgba(255,255,255,0.75)", marginBottom: 2 },
  ctaAmount: { color: "#fff" },

  // Right-side button stack — holds Skip + Pay (or just Pay)
  ctaBtnRow: {
    flex:           1,
    flexDirection:  "row",
    alignItems:     "center",
    justifyContent: "flex-end",
    gap:            8,
  },

  // Skip — Pay at Store / Pickup (outline)
  skipBtn: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               6,
    paddingHorizontal: 12,
    paddingVertical:   12,
    borderRadius:      14,
    borderWidth:       1,
  },
  skipBtnText: { color: "#fff" },

  ctaBtn: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "center",
    gap:               8,
    paddingHorizontal: 16,
    paddingVertical:   14,
    borderRadius:      14,
  },
  ctaBtnText: { color: "#fff" },
});
