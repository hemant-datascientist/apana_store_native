// ============================================================
// CART STORE CARD — Apana Store
//
// Full card for one store in the cart:
//   - Store header (icon, name, type badge, subtotal)
//   - CartFulfillmentSelector
//   - CartItemRow × N
// ============================================================

import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import useTheme from "../../theme/useTheme";
import { typography } from "../../theme/typography";
import { CartStore, FulfillmentMode, storeSubtotal } from "../../data/cartData";
import { resolveStoreDiscount, isItemUnlocked } from "../../lib/discount";
import CartFulfillmentSelector from "./CartFulfillmentSelector";
import CartDiscountBar         from "./CartDiscountBar";
import CartItemRow             from "./CartItemRow";
import { rupees } from "../../lib/money";
import { storeTypeLabel } from "../../services/nearbyStoresService";

interface CartStoreCardProps {
  store:           CartStore;
  onUpdateQty:     (storeId: string, itemId: string, delta: number) => void;
  onRemoveItem:    (storeId: string, itemId: string) => void;
  onSetFulfillment:(storeId: string, mode: FulfillmentMode) => void;
  /** Server's reason delivery is refused for this shop right now; null = fine. */
  deliveryBlock?:  string | null;
  /** An ONDC delivery partner carries this shop's order (no Apana rider near it). */
  outsidePartner?: string | null;
}

export default function CartStoreCard({
  store, onUpdateQty, onRemoveItem, onSetFulfillment, deliveryBlock, outsidePartner,
}: CartStoreCardProps) {
  const { colors } = useTheme();
  const subtotal   = storeSubtotal(store);
  const disc       = resolveStoreDiscount(store);

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>

      {/* ── Store header ── */}
      <View style={styles.storeHeader}>
        <View style={[styles.storeIconWrap, { backgroundColor: store.typeBg }]}>
          <Ionicons name="storefront-outline" size={18} color={store.typeColor} />
        </View>

        <View style={styles.storeInfo}>
          <Text style={[styles.storeName, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}
            numberOfLines={1}>
            {store.name}
          </Text>
          <View style={[styles.typePill, { backgroundColor: store.typeBg }]}>
            <Text style={[styles.typeText, { color: store.typeColor, fontFamily: typography.fontFamily.semiBold, fontSize: 10 }]}>
              {storeTypeLabel(store.type)}
            </Text>
          </View>
        </View>

        {/* Any saving (stop-loss floor OR brand-funded) → show charged with everyday struck through */}
        {disc.charged < subtotal ? (
          <View style={styles.priceCol}>
            <Text style={[styles.strike, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
              {rupees(subtotal)}
            </Text>
            <Text style={[styles.subtotal, { color: "#15803D", fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}>
              {rupees(disc.charged)}
            </Text>
          </View>
        ) : (
          <Text style={[styles.subtotal, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}>
            {rupees(subtotal)}
          </Text>
        )}
      </View>

      {/* ── Fulfillment mode selector ── */}
      <CartFulfillmentSelector
        storeId={store.id}
        fulfillment={store.fulfillment}
        onSelect={onSetFulfillment}
      />

      {/* ── No Apana rider near: an ONDC partner delivers, paid online only ── */}
      {outsidePartner && !deliveryBlock && store.fulfillment !== "pickup" ? (
        <View style={[styles.block, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Ionicons name="globe-outline" size={16} color={colors.primaryInk} />
          <Text style={[styles.blockText, { color: colors.text, fontFamily: typography.fontFamily.medium, fontSize: typography.size.xs }]}>
            No Apana rider nearby, so {outsidePartner} (ONDC) delivers this. Online payment only.
          </Text>
        </View>
      ) : null}

      {/* ── Delivery not possible right now (no rider near the shop) ── */}
      {deliveryBlock && store.fulfillment !== "pickup" ? (
        <View style={[styles.block, { backgroundColor: colors.warningLight, borderColor: colors.warning }]}>
          <Ionicons name="bicycle-outline" size={16} color={colors.warning} />
          <Text style={[styles.blockText, { color: colors.text, fontFamily: typography.fontFamily.medium, fontSize: typography.size.xs }]}>
            {deliveryBlock}
          </Text>
          <TouchableOpacity onPress={() => onSetFulfillment(store.id, "pickup")} activeOpacity={0.8}>
            {/* Underlined body text, not brand blue: blue all but vanished on the dark-mode brown. */}
            <Text style={{ color: colors.text, textDecorationLine: "underline", fontFamily: typography.fontFamily.bold, fontSize: typography.size.xs }}>
              Pickup
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* ── Stop-loss discount nudge / unlocked savings ── */}
      <CartDiscountBar disc={disc} />

      {/* ── Item rows ── each item unlocks on its OWN trailing threshold ── */}
      {store.items.map((item, idx) => (
        <CartItemRow
          key={item.id}
          item={item}
          storeId={store.id}
          isLast={idx === store.items.length - 1}
          unlocked={isItemUnlocked(item, disc.subtotal, disc.threshold)}
          onUpdateQty={onUpdateQty}
          onRemove={onRemoveItem}
        />
      ))}

    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    flexDirection: "row", alignItems: "center", gap: 8,
    marginHorizontal: 12, marginBottom: 8, padding: 10,
    borderRadius: 10, borderWidth: 1,
  },
  blockText: { flex: 1 },
  card: {
    borderRadius: 14,
    borderWidth:  1,
    overflow:     "hidden",
  },
  storeHeader: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    padding:           12,
  },
  storeIconWrap: {
    width:          38,
    height:         38,
    borderRadius:   10,
    alignItems:     "center",
    justifyContent: "center",
  },
  storeInfo: { flex: 1, gap: 3 },
  storeName: {},
  typePill: {
    alignSelf:         "flex-start",
    paddingHorizontal: 7,
    paddingVertical:   2,
    borderRadius:      20,
  },
  typeText:  {},
  subtotal:  {},
  priceCol:  { alignItems: "flex-end" },
  strike:    { textDecorationLine: "line-through" },
});
