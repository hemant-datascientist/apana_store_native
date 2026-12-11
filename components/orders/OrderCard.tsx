// ============================================================
// ORDER CARD — Apana Store (Orders Component)
//
// Full-width card showing one order summary:
//   • Store icon + name + category + date
//   • Status badge
//   • Item summary (first item name + overflow count)
//   • Total + payment method
//   • Divider + action row: "Track Order" (active) or "Reorder"
//
// Props:
//   order     — Order
//   onTrack   — called for active orders
//   onReorder — called for completed/cancelled orders
// ============================================================

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons }       from "@expo/vector-icons";
import useTheme           from "../../theme/useTheme";
import { typography }     from "../../theme/typography";
import { Order, ACTIVE_STATUSES } from "../../data/orderHistoryData";
import OrderStatusBadge   from "./OrderStatusBadge";
import DeliveryCodeCard   from "./DeliveryCodeCard";
import AcceptCountdown    from "./AcceptCountdown";
import { rupees } from "../../lib/money";

interface OrderCardProps {
  /** Open the conversation with this shop about this order. */
  onMessage?: (order: Order) => void;
  order:     Order;
  onTrack:   (order: Order) => void;
  onReorder: (order: Order) => void;
  /** Pay an unpaid online order (opens the payment sheet). */
  onPay?: (order: Order) => void;
  onRate?:   (order: Order) => void;
  /** Ask to return goods from a delivered order (the shop's own window). */
  onReturn?: (order: Order) => void;
}

export default function OrderCard({ order, onTrack, onReorder, onRate, onMessage, onPay, onReturn }: OrderCardProps) {
  const { colors } = useTheme();
  // ⚠ undefined means "never counted" (mock rows, or a reader the server could
  // not place); 0 means "counted, none waiting". Neither draws a badge, but
  // only the second is an assertion — so the fallback is 0 for RENDERING, and
  // nothing anywhere reports it as a fact.
  const unread = order.unreadMessages ?? 0;
  const isActive    = ACTIVE_STATUSES.includes(order.status);
  const isDelivered = order.status === "delivered";

  // Build item summary: "Tata Salt 1 kg +2 more"
  const firstItem     = order.items[0];
  const overflowCount = order.items.length - 1;
  const itemSummary   = overflowCount > 0
    ? `${firstItem.name}  +${overflowCount} more`
    : firstItem.name;

  return (
    <View style={[styles.card, {
      backgroundColor: colors.card,
      borderColor:     colors.border,
    }]}>

      {/* ── Top row: icon + store info + status badge ── */}
      <View style={styles.topRow}>
        <View style={[styles.storeIcon, { backgroundColor: colors.primary + "15" }]}>
          <Ionicons name={order.storeIcon as any} size={20} color={colors.primaryInk} />
        </View>

        <View style={styles.storeInfo}>
          <Text style={[styles.storeName, {
            color:      colors.text,
            fontFamily: typography.fontFamily.semiBold,
            fontSize:   typography.size.sm,
          }]} numberOfLines={1}>
            {order.storeName}
          </Text>
          <Text style={[styles.storeMeta, {
            color:      colors.subText,
            fontFamily: typography.fontFamily.regular,
            fontSize:   typography.size.xs,
          }]}>
            {/* no category → no leading " · " */}
            {[order.storeCategory, order.date].filter(Boolean).join("  ·  ")}
          </Text>
        </View>

        <OrderStatusBadge status={order.status} readyToCollect={order.readyToCollect} collected={order.mode === "pickup"} small />
      </View>

      {/* ── Divider ── */}
      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      {/* ── Order detail row ── */}
      <View style={styles.detailRow}>
        {/* Order number */}
        <Text style={[styles.orderNo, {
          color:      colors.subText,
          fontFamily: typography.fontFamily.regular,
          fontSize:   typography.size.xs,
        }]}>
          {order.orderNo}
        </Text>

        {/* Items summary */}
        <Text style={[styles.items, {
          color:      colors.text,
          fontFamily: typography.fontFamily.medium,
          fontSize:   typography.size.sm,
        }]} numberOfLines={1}>
          {itemSummary}
        </Text>

        {/* Total + payment */}
        <View style={styles.totalRow}>
          <Text style={[styles.total, {
            color:      colors.text,
            fontFamily: typography.fontFamily.bold,
            fontSize:   typography.size.sm,
          }]}>
            {rupees(order.total)}
          </Text>
          <Text style={[styles.payment, {
            color:      colors.subText,
            fontFamily: typography.fontFamily.regular,
            fontSize:   typography.size.xs,
          }]}>
            {order.paymentMethod}
          </Text>
          {order.needsPayment && onPay && (
            <TouchableOpacity onPress={() => onPay(order)} hitSlop={8}>
              <Text style={{ color: colors.primaryInk, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }}>
                {order.payDueAt
                  ? `Pay now · by ${new Date(order.payDueAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`
                  : "Pay now"}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* What the order waits for before the shop may start (0219). */}
        {!!order.stageLine && (
          <Text style={{ color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }}>
            {order.stageLine}
          </Text>
        )}
      </View>

      {/* The handover code, only while the goods are actually on their way.
          A code shown before pickup has nothing to scan against, and one shown
          after delivery is spent — both invite a customer to hold out a code
          that does nothing while looking exactly like one that works. */}
      {(order.status === "picked_up" || order.readyToCollect) && order.handoverCode ? (
        <DeliveryCodeCard code={order.handoverCode} pickup={order.readyToCollect} />
      ) : null}

      {order.status === "pending" && order.acceptDeadline ? (
        <AcceptCountdown deadline={order.acceptDeadline} />
      ) : null}

      {/* Why it ended — the customer used to see only "cancelled". */}
      {order.status === "cancelled" && order.closeReason ? (
        <Text style={{ color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs, marginHorizontal: 14, marginBottom: 8 }}>
          Reason: {order.closeReason}
        </Text>
      ) : null}

      {/* What happened to the money (drill 6): refunded with amount + date, or nothing charged. */}
      {order.moneyLine ? (
        <Text style={{ color: colors.text, fontFamily: typography.fontFamily.medium, fontSize: typography.size.xs, marginHorizontal: 14, marginBottom: 8 }}>
          {order.moneyLine}
        </Text>
      ) : null}

      {/* 0233 — free installation: promised, or the visit the shop booked. */}
      {order.installationLine ? (
        <Text style={{ color: colors.success, fontFamily: typography.fontFamily.medium, fontSize: typography.size.xs, marginHorizontal: 14, marginBottom: 8 }}>
          {order.installationLine}
        </Text>
      ) : null}

      {/* ── Action row ── */}
      <View style={[styles.actionRow, { borderTopColor: colors.border }]}>
        {/* Address chip — its own line; none for pickup (it was a pin with nothing beside it) */}
        {order.deliveryAddress ? (
          <View style={styles.addressChip}>
            <Ionicons name="location-outline" size={12} color={colors.subText} />
            <Text style={[styles.addressText, {
              color:      colors.subText,
              fontFamily: typography.fontFamily.regular,
              fontSize:   typography.size.xs,
            }]} numberOfLines={1}>
              {order.deliveryAddress}
            </Text>
          </View>
        ) : null}

        {/* Message the shop about THIS order.
            🔴 On every order, not only live ones. The shop can write at any
            point — "your paneer is back in stock", "we short-shipped one" —
            and an unread message the customer cannot reach is the same as no
            message at all. The badge is what makes it findable; without it a
            shopkeeper's question sits in a thread nobody opens. */}
        {onMessage && (
          <TouchableOpacity
            style={[styles.cta, {
              backgroundColor: unread > 0 ? colors.primary : "transparent",
              borderWidth:     1,
              borderColor:     colors.primary,
            }]}
            activeOpacity={0.8}
            onPress={() => onMessage(order)}
            accessibilityLabel={unread > 0 ? `Message shop, ${unread} unread` : "Message shop"}
          >
            <Ionicons
              name={unread > 0 ? "chatbubble-ellipses" : "chatbubble-ellipses-outline"}
              size={14}
              color={unread > 0 ? colors.white : colors.primary}
            />
            <Text style={[styles.ctaLabel, {
              color:      unread > 0 ? colors.white : colors.primary,
              fontFamily: typography.fontFamily.semiBold,
              fontSize:   typography.size.xs,
            }]}>
              {/* The count itself, not a dot: "2" tells the customer there is a
                  conversation to catch up on, a dot only that something moved. */}
              {unread > 0 ? `Chat ${unread}` : "Chat"}
            </Text>
          </TouchableOpacity>
        )}

        {/* Return — delivered orders; the screen says if the shop's window allows it */}
        {isDelivered && onReturn && (
          <TouchableOpacity
            style={[styles.cta, { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.border }]}
            activeOpacity={0.8}
            onPress={() => onReturn(order)}
          >
            <Ionicons name="return-down-back-outline" size={14} color={colors.text} />
            <Text style={[styles.ctaLabel, {
              color:      colors.text,
              fontFamily: typography.fontFamily.semiBold,
              fontSize:   typography.size.xs,
            }]}>
              Return
            </Text>
          </TouchableOpacity>
        )}

        {/* Rate store — delivered orders only (real buyers can review) */}
        {isDelivered && onRate && (
          <TouchableOpacity
            style={[styles.cta, { backgroundColor: "transparent", borderWidth: 1, borderColor: "#F59E0B" }]}
            activeOpacity={0.8}
            onPress={() => onRate(order)}
          >
            <Ionicons name="star-outline" size={14} color="#F59E0B" />
            <Text style={[styles.ctaLabel, {
              color:      "#B45309",
              fontFamily: typography.fontFamily.semiBold,
              fontSize:   typography.size.xs,
            }]}>
              Rate
            </Text>
          </TouchableOpacity>
        )}

        {/* CTA button */}
        {isActive
          ? (
            <TouchableOpacity
              style={[styles.cta, { backgroundColor: colors.primary }]}
              activeOpacity={0.8}
              onPress={() => onTrack(order)}
            >
              <Ionicons name="navigate-outline" size={14} color={colors.white} />
              <Text style={[styles.ctaLabel, {
                color:      colors.white,
                fontFamily: typography.fontFamily.semiBold,
                fontSize:   typography.size.xs,
              }]}>
                Track
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.cta, {
                backgroundColor: "transparent",
                borderWidth:     1,
                borderColor:     colors.primary,
              }]}
              activeOpacity={0.8}
              onPress={() => onReorder(order)}
            >
              <Ionicons name="refresh-outline" size={14} color={colors.primaryInk} />
              <Text style={[styles.ctaLabel, {
                color:      colors.primary,
                fontFamily: typography.fontFamily.semiBold,
                fontSize:   typography.size.xs,
              }]}>
                Reorder
              </Text>
            </TouchableOpacity>
          )
        }
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth:  1,
    overflow:     "hidden",
  },

  // ── Top row ──
  topRow: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    padding:           14,
    paddingBottom:     12,
  },
  storeIcon: {
    width:          40,
    height:         40,
    borderRadius:   11,
    alignItems:     "center",
    justifyContent: "center",
  },
  storeInfo:  { flex: 1 },
  storeName:  {},
  storeMeta:  { marginTop: 2 },

  divider: { height: 1, marginHorizontal: 14 },

  // ── Detail row ──
  detailRow: {
    paddingHorizontal: 14,
    paddingVertical:   12,
    gap:               4,
  },
  orderNo:   {},
  items:     {},
  totalRow:  { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  total:     {},
  payment:   {},

  // ── Action row ──
  actionRow: {
    flexDirection:     "row",
    flexWrap:          "wrap", // four+ buttons ran off the card edge and could not be reached
    alignItems:        "center",
    paddingHorizontal: 14,
    paddingVertical:   10,
    borderTopWidth:    1,
    gap:               8,
  },
  addressChip: {
    flexBasis:     "100%",
    flexDirection: "row",
    alignItems:    "center",
    gap:           4,
  },
  addressText: { flex: 1 },
  cta: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               5,
    paddingHorizontal: 12,
    paddingVertical:   7,
    borderRadius:      8,
  },
  ctaLabel: {},
});
