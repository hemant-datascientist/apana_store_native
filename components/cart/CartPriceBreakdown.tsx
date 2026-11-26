// ============================================================
// CART PRICE BREAKDOWN — Apana Store
//
// Itemised cost card: subtotal, delivery, promo discount, total.
// Shows a green savings badge when a promo is applied.
// ============================================================

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import useTheme from "../../theme/useTheme";
import { typography } from "../../theme/typography";
import { rupees } from "../../lib/money";

interface CartPriceBreakdownProps {
  subtotal:      number;
  bulkSavings?:  number; // stop-loss floor savings unlocked across stores
  brandSavings?: number; // brand-funded markdowns (brand pays, seller kept whole)
  /** null = not priced yet (no delivery pin) — shown as "—", never guessed. */
  deliveryTotal: number | null;
  /** False when every shop is pickup: there is no delivery to price (it read "FREE"). */
  hasDelivery?: boolean;
  platformFee:   number;     // ₹5 per shop order, from the server
  /** GST on Apana's delivery + platform fee (₹); null = not priced yet. */
  gst?:          number | null;
  discountAmt?:  number;  // promo code — removed from the cart screen (never backend-validated)
  appliedPromo?: string | null;
  total:         number | null;
}

export default function CartPriceBreakdown({
  subtotal, bulkSavings = 0, brandSavings = 0, deliveryTotal, hasDelivery = true, platformFee, gst = null, discountAmt = 0, appliedPromo = null, total,
}: CartPriceBreakdownProps) {
  const { colors } = useTheme();
  const totalSaved = bulkSavings + brandSavings + discountAmt;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.cardTitle, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}>
        Price Details
      </Text>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      {/* Line items */}
      <PriceRow label="Item Subtotal"    value={rupees(subtotal)}          labelColor={colors.text} valueColor={colors.subText} />
      {bulkSavings > 0 && (
        <PriceRow
          label="Bulk price savings"
          value={"−" + rupees(bulkSavings)}
          labelColor={colors.text}
          valueColor="#16A34A"
        />
      )}
      {brandSavings > 0 && (
        <PriceRow
          label="Brand-funded savings"
          value={"−" + rupees(brandSavings)}
          labelColor={colors.text}
          valueColor="#0F4C81"
        />
      )}
      {hasDelivery ? <PriceRow
        label="Delivery Charges"
        value={deliveryTotal == null ? "—" : deliveryTotal === 0 ? "FREE" : rupees(deliveryTotal)}
        labelColor={colors.text}
        valueColor={deliveryTotal === 0 ? "#16A34A" : colors.subText}
      /> : null}
      {/* Pickup pays no platform fee (founder 2026-11-21): no row rather than "₹0". */}
      {platformFee > 0 && <PriceRow label="Platform Fee" value={rupees(platformFee)} labelColor={colors.text} valueColor={colors.subText} />}
      {/* GST on Apana's delivery + platform fee — its own line, added on top (0154) */}
      {gst != null && gst > 0 && (
        <PriceRow label={hasDelivery ? "GST on delivery & platform fee" : "GST on platform fee"} value={rupees(gst)} labelColor={colors.text} valueColor={colors.subText} />
      )}
      {discountAmt > 0 && appliedPromo && (
        <PriceRow
          label={`Promo (${appliedPromo})`}
          value={"−" + rupees(discountAmt)}
          labelColor={colors.text}
          valueColor="#16A34A"
        />
      )}

      <View style={[styles.divider, { backgroundColor: colors.border, marginTop: 4 }]} />

      {/* Grand total */}
      <View style={styles.totalRow}>
        <Text style={[styles.totalLabel, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.md }]}>
          Total Payable
        </Text>
        <Text style={[styles.totalValue, { color: colors.primaryInk, fontFamily: typography.fontFamily.bold, fontSize: typography.size.lg }]}>
          {total == null ? "—" : rupees(total)}
        </Text>
      </View>

      {/* Savings badge — bulk floors + promo combined */}
      {totalSaved > 0 && (
        <View style={[styles.savingsBadge, { backgroundColor: "#DCFCE7" }]}>
          <Ionicons name="happy-outline" size={14} color="#15803D" />
          <Text style={[styles.savingsText, { color: "#15803D", fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
            You're saving {rupees(totalSaved)} on this order!
          </Text>
        </View>
      )}
    </View>
  );
}

// ── Reusable line-item row ────────────────────────────────────

function PriceRow({ label, value, labelColor, valueColor }: {
  label: string; value: string; labelColor: string; valueColor: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: labelColor, fontFamily: typography.fontFamily.regular, fontSize: typography.size.sm }]}>
        {label}
      </Text>
      <Text style={[styles.rowValue, { color: valueColor, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.sm }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth:  1,
    padding:      14,
    gap:          10,
  },
  cardTitle: {},
  divider:   { height: 1 },

  row: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
  },
  // A long label wraps beside its amount instead of running into it.
  rowLabel: { flex: 1, marginRight: 12 },
  rowValue: {},

  totalRow: {
    flexDirection:  "row",
    justifyContent: "space-between",
    alignItems:     "center",
    marginTop:      4,
  },
  totalLabel: {},
  totalValue: {},

  savingsBadge: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               6,
    paddingHorizontal: 12,
    paddingVertical:   8,
    borderRadius:      10,
    marginTop:         4,
  },
  savingsText: {},
});
