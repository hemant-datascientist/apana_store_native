// ============================================================
// NOTIFICATIONS SCREEN — Apana Store (Customer App)
//
// Shows the customer's notification feed grouped into:
//   Unread — highlighted, shown first
//   Earlier — already read
//
// Tap a notification → marks it read.
// "Mark all read" button in header.
//
// Backend:
//   GET   /customer/notifications         → NotifItem[]
//   PATCH /customer/notifications/read    → mark all read
//   PATCH /customer/notifications/:id/read
// ============================================================

import React, { useState, useMemo } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, StatusBar, Switch,
} from "react-native";
import { Linking } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons }     from "@expo/vector-icons";
import { useRouter }    from "expo-router";
import { goBackOr }     from "../../lib/goBack";

import useTheme         from "../../theme/useTheme";
import { typography }   from "../../theme/typography";
import { useStoreUpdatesPref } from "../../hooks/useNotificationPrefs";
import {
  NotifItem,
} from "../../data/notificationsData";
import { useCustomerNotifications } from "../../hooks/useCustomerNotifications";
import { useEmailConsent } from "../../hooks/useEmailConsent";

export default function NotificationsScreen() {
  const { colors, isDark } = useTheme();
  const router             = useRouter();

  // REAL order events (§13 Phase 2 dispatch). This was seeded with
  // MOCK_NOTIFICATIONS — a bundled feed shown to every customer.
  const { items, markRead, markAllRead } = useCustomerNotifications();
  const { optedIn: emailOptIn, loaded: emailLoaded, setOptedIn: setEmailOptIn } = useEmailConsent();
  const { storeUpdates, setStoreUpdates } = useStoreUpdatesPref();

  const unread  = useMemo(() => items.filter(n => !n.read),  [items]);
  const earlier = useMemo(() => items.filter(n =>  n.read),  [items]);
  const unreadCount = unread.length;

  // ── Mark single notification as read ─────────────────────
  // PERSISTS now. The local version cleared the dot on screen and forgot it
  // the moment the screen reopened.
  function handleTap(id: string) {
    void markRead(id);
    const target = items.find((n) => n.id === id)?.target;
    if (!target) return;
    if (target.kind === "route") router.push(target.path as never);
    else Linking.openURL(target.url).catch(() => {});
  }

  // ── Mark all as read ──────────────────────────────────────
  function handleMarkAllRead() {
    void markAllRead();
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.card} />

      {/* ── Header ── */}
      <SafeAreaView style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]} edges={["top"]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.background }]}
            onPress={() => goBackOr()}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.lg }]}>
              Notifications
            </Text>
            {unreadCount > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
                <Text style={[styles.unreadBadgeText, { fontFamily: typography.fontFamily.bold, fontSize: typography.size.ss }]}>
                  {unreadCount}
                </Text>
              </View>
            )}
          </View>

          {/* Mark all read — only shown when there are unread items */}
          {unreadCount > 0 ? (
            <TouchableOpacity onPress={handleMarkAllRead} activeOpacity={0.75}>
              <Text style={[styles.markAll, { color: colors.primaryInk, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                Mark all read
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.backBtn} />
          )}
        </View>
      </SafeAreaView>

      {/* ── Promotions off switch — saved on the server, which filters (0131) ── */}
      <View style={[styles.prefRow, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={[styles.prefIcon, { backgroundColor: colors.primary + "14" }]}>
          <Ionicons name="storefront-outline" size={18} color={colors.primaryInk} />
        </View>
        <View style={styles.prefText}>
          <Text style={[styles.prefTitle, { color: colors.text, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.sm }]}>
            Offers & news
          </Text>
          <Text style={[styles.prefSub, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
            From shops you follow and from Apana. Order updates always arrive.
          </Text>
        </View>
        <Switch
          value={storeUpdates}
          onValueChange={setStoreUpdates}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor="#fff"
        />
      </View>

      {/* ── Marketing email opt-in (off until turned on; one-click unsubscribe in every email) ── */}
      <View style={[styles.prefRow, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={[styles.prefIcon, { backgroundColor: colors.primary + "14" }]}>
          <Ionicons name="mail-outline" size={18} color={colors.primaryInk} />
        </View>
        <View style={styles.prefText}>
          <Text style={[styles.prefTitle, { color: colors.text, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.sm }]}>
            Offers by email
          </Text>
          <Text style={[styles.prefSub, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
            Apana offers & updates to the email on your profile
          </Text>
        </View>
        <Switch
          value={emailOptIn}
          onValueChange={setEmailOptIn}
          disabled={!emailLoaded}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor="#fff"
        />
      </View>

      {/* ── Notification list ── */}
      {items.length === 0 ? (
        // Empty state
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="notifications-off-outline" size={36} color={colors.subText} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.md }]}>
            No Notifications
          </Text>
          <Text style={[styles.emptySub, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.sm }]}>
            You're all caught up! Check back later.
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
        >
          {/* ── Unread section ── */}
          {unread.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.subText, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                NEW
              </Text>
              {unread.map(item => (
                <NotifRow
                  key={item.id}
                  item={item}
                  onTap={handleMarkAllRead}
                  colors={colors}
                  onPress={() => handleTap(item.id)}
                />
              ))}
            </View>
          )}

          {/* ── Earlier section ── */}
          {earlier.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.subText, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                EARLIER
              </Text>
              {earlier.map(item => (
                <NotifRow
                  key={item.id}
                  item={item}
                  onTap={handleMarkAllRead}
                  colors={colors}
                  onPress={() => handleTap(item.id)}
                />
              ))}
            </View>
          )}

          <View style={styles.bottomSpacer} />
        </ScrollView>
      )}
    </View>
  );
}

// ── Notification row sub-component ───────────────────────────
interface NotifRowProps {
  item:    NotifItem;
  onTap:   (id: string) => void;
  onPress: () => void;
  colors:  ReturnType<typeof useTheme>["colors"];
}

function NotifRow({ item, onPress, colors }: NotifRowProps) {
  return (
    <TouchableOpacity
      style={[
        styles.row,
        { backgroundColor: item.read ? colors.card : colors.primary + "08", borderColor: colors.border },
        !item.read && { borderLeftColor: colors.primary, borderLeftWidth: 3 },
      ]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      {/* Icon circle */}
      <View style={[styles.iconCircle, { backgroundColor: item.bg }]}>
        <Ionicons name={item.icon as any} size={20} color={item.color} />
      </View>

      {/* Content */}
      <View style={styles.rowContent}>
        <View style={styles.rowTop}>
          <Text style={[styles.rowTitle, {
            color:      colors.text,
            fontFamily: item.read ? typography.fontFamily.regular : typography.fontFamily.semiBold,
            fontSize:   typography.size.sm,
            flex:       1,
          }]} numberOfLines={1}>
            {item.title}
          </Text>
          {!item.read && (
            <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
          )}
        </View>
        <Text style={[styles.rowBody, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]} numberOfLines={2}>
          {item.body}
        </Text>
        <Text style={[styles.rowTime, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.ss }]}>
          {item.time}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1 },
  header: { borderBottomWidth: 1 },

  headerRow: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               10,
    paddingHorizontal: 12,
    paddingVertical:   12,
  },
  backBtn: {
    width:          38,
    height:         38,
    borderRadius:   12,
    alignItems:     "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex:          1,
    flexDirection: "row",
    alignItems:    "center",
    gap:           8,
  },
  headerTitle: {},
  unreadBadge: {
    paddingHorizontal: 7,
    paddingVertical:   2,
    borderRadius:      20,
  },
  unreadBadgeText: { color: "#fff" },
  markAll: {},

  // Store-updates opt-out row
  prefRow: {
    flexDirection:     "row",
    alignItems:        "center",
    gap:               12,
    paddingHorizontal: 16,
    paddingVertical:   12,
    borderBottomWidth: 1,
  },
  prefIcon: {
    width:          36,
    height:         36,
    borderRadius:   12,
    alignItems:     "center",
    justifyContent: "center",
  },
  prefText:  { flex: 1 },
  prefTitle: {},
  prefSub:   { marginTop: 1 },

  // Empty state
  emptyWrap: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
    gap:            14,
    padding:        32,
  },
  emptyIcon: {
    width:          80,
    height:         80,
    borderRadius:   24,
    alignItems:     "center",
    justifyContent: "center",
    borderWidth:    1,
  },
  emptyTitle: {},
  emptySub:   { textAlign: "center", lineHeight: 20 },

  // List
  scroll:       { gap: 16, padding: 16 },
  section:      { gap: 8 },
  sectionLabel: { letterSpacing: 0.8, marginBottom: 2 },

  row: {
    flexDirection:     "row",
    alignItems:        "flex-start",
    gap:               12,
    padding:           14,
    borderRadius:      14,
    borderWidth:       1,
  },
  iconCircle: {
    width:          44,
    height:         44,
    borderRadius:   14,
    alignItems:     "center",
    justifyContent: "center",
    flexShrink:     0,
  },
  rowContent: { flex: 1, gap: 4 },
  rowTop: {
    flexDirection: "row",
    alignItems:    "center",
    gap:           6,
  },
  rowTitle:    {},
  unreadDot: {
    width:        8,
    height:       8,
    borderRadius: 4,
    flexShrink:   0,
  },
  rowBody:     { lineHeight: 17 },
  rowTime:     {},

  bottomSpacer: { height: 20 },
});
