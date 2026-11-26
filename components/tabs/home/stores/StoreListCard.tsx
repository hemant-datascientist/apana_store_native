// ============================================================
// STORE LIST CARD — Apana Store (Home Screen, Nearby Feed)
//
// Horizontal card in the nearby stores list:
//   Left  — store thumbnail (placeholder: coloured icon square)
//   Right — name + type badge | rating · reviews · distance |
//            category tags | Direction + View Items buttons
//   Top-right corner — LIVE badge (when isLive)
// ============================================================

import React from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { typography } from "../../../../theme/typography";
import useTheme from "../../../../theme/useTheme";
import { NearbyStore } from "../../../../data/nearbyStoresData";
import { getStoreProfileImage } from "../../../../data/storeProfileImages";
import StoreDeliveryOffer from "../../../store/StoreDeliveryOffer";
import StoreVerificationPending from "../../../store/StoreVerificationPending";

interface StoreListCardProps {
  store:         NearbyStore;
  onPress:       (store: NearbyStore) => void;
  onDirection:   (store: NearbyStore) => void;
  onViewItems:   (store: NearbyStore) => void;
}

export default function StoreListCard({ store, onPress, onDirection, onViewItems }: StoreListCardProps) {
  const { colors } = useTheme();

  // Store's 1:1 PROFILE photo (outside storefront + name board) so
  // customers recognise a familiar shop. NOT the cover/banner (inside
  // shot). Falls back to the coloured type icon until a photo exists.
  const storePhoto = getStoreProfileImage(store.id);

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <TouchableOpacity 
        activeOpacity={0.8}
        onPress={() => onPress(store)}
        style={styles.cardPressable}
      >

      {/* Open / closed badge — absolute top-right. "LIVE" only meant listed, so a
          closed shop showed a green LIVE while its product page said Closed. */}
      {store.isLive && (
        <View style={[styles.liveBadge, store.isOpen === false && { backgroundColor: colors.border }]}>
          <View style={[styles.liveDot, store.isOpen === false && { backgroundColor: colors.subText }]} />
          <Text style={[styles.liveText, { fontFamily: typography.fontFamily.bold, fontSize: 9 }, store.isOpen === false && { color: colors.subText }]}>
            {store.isOpen === false ? "CLOSED" : "OPEN"}
          </Text>
        </View>
      )}

      <View style={styles.row}>

        {/* ── Thumbnail — store's 1:1 photo, else coloured icon ── */}
        <View style={[styles.thumb, { backgroundColor: store.bgColor }]}>
          {storePhoto ? (
            <Image source={storePhoto} style={styles.thumbImg} resizeMode="cover" />
          ) : (
            <Ionicons name={store.icon as any} size={30} color={store.typeColor} />
          )}
        </View>

        {/* ── Right content ── */}
        <View style={styles.info}>

          {/* Name + type badge */}
          <View style={styles.nameRow}>
            <Text
              style={[styles.name, { color: colors.text, fontFamily: typography.fontFamily.bold, fontSize: typography.size.sm }]}
              numberOfLines={1}
            >
              {store.name}
            </Text>
            <View style={[styles.typeBadge, { backgroundColor: store.typeBg }]}>
              <Text style={[styles.typeText, { color: store.typeColor, fontFamily: typography.fontFamily.semiBold, fontSize: 9 }]}>
                {store.type}
              </Text>
            </View>
          </View>

          {/* Rating · Reviews · Distance */}
          <View style={styles.metaRow}>
            {/* "★ 0  0 reviews" read as a zero-star shop; a new shop simply has none yet. */}
            {store.reviews > 0 ? (
              <>
                <Ionicons name="star" size={11} color="#F59E0B" />
                <Text style={[styles.meta, { color: colors.text, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                  {store.rating}
                </Text>
                <Text style={[styles.metaDim, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
                  {store.reviews.toLocaleString("en-IN")} {store.reviews === 1 ? "review" : "reviews"}
                </Text>
              </>
            ) : (
              <Text style={[styles.metaDim, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
                No reviews yet
              </Text>
            )}
            <View style={[styles.metaDot, { backgroundColor: colors.border }]} />
            <Ionicons name="location-outline" size={11} color={colors.subText} />
            <Text style={[styles.metaDim, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: typography.size.xs }]}>
              {store.distanceKm} km
            </Text>
          </View>

          {/* Category tags */}
          <View style={styles.tags}>
            {store.categories.map((cat, i) => (
              <View key={i} style={[styles.tag, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={[styles.tagText, { color: colors.subText, fontFamily: typography.fontFamily.regular, fontSize: 9.5 }]}>
                  {cat}
                </Text>
              </View>
            ))}
          </View>

          <StoreDeliveryOffer freeAbove={store.freeDeliveryAbove} compact />
          <StoreVerificationPending pending={store.verificationPending} compact />

          {/* Action buttons */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.btn, styles.btnOutline, { borderColor: colors.primaryInk }]}
              onPress={() => onDirection(store)}
              activeOpacity={0.75}
            >
              <Ionicons name="navigate-outline" size={13} color={colors.primaryInk} />
              <Text style={[styles.btnText, { color: colors.primaryInk, fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                Direction
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.btn, styles.btnFill, { backgroundColor: colors.primary }]}
              onPress={() => onViewItems(store)}
              activeOpacity={0.75}
            >
              <Ionicons name="grid-outline" size={13} color="#fff" />
              <Text style={[styles.btnText, { color: "#fff", fontFamily: typography.fontFamily.semiBold, fontSize: typography.size.xs }]}>
                View Items
              </Text>
            </TouchableOpacity>
          </View>

        </View>
      </View>
    </TouchableOpacity>
  </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom:      12,
    borderRadius:      14,
    borderWidth:        1,
    overflow:          "hidden",
    position:          "relative",
  },
  cardPressable: {
    // Ensuring the whole area is covered
  },

  // LIVE badge
  liveBadge: {
    position:          "absolute",
    top:               10,
    right:             10,
    flexDirection:     "row",
    alignItems:        "center",
    gap:                4,
    backgroundColor:   "#DCFCE7",
    paddingHorizontal: 7,
    paddingVertical:   3,
    borderRadius:      20,
    zIndex:            1,
  },
  liveDot: {
    width:           6,
    height:          6,
    borderRadius:    3,
    backgroundColor: "#16A34A",
  },
  liveText: {
    color: "#15803D",
  },

  // Layout
  row: {
    flexDirection: "row",
    padding:       12,
    gap:           12,
  },

  // Thumbnail
  thumb: {
    width:          76,
    height:         76,
    borderRadius:   10,
    alignItems:     "center",
    justifyContent: "center",
    flexShrink:     0,
    overflow:       "hidden",
  },
  thumbImg: {
    width:  "100%",
    height: "100%",
  },

  // Info
  info: {
    flex: 1,
    gap:   5,
  },
  nameRow: {
    flexDirection: "row",
    alignItems:    "flex-start",
    gap:            8,
    flexWrap:      "wrap",
    paddingRight:   40,   // space for LIVE badge
  },
  name: {
    flexShrink: 1,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical:   2,
    borderRadius:      20,
    alignSelf:         "flex-start",
  },
  typeText: {},

  // Meta row
  metaRow: {
    flexDirection: "row",
    alignItems:    "center",
    gap:            4,
    flexWrap:      "wrap",
  },
  meta:    {},
  metaDim: {},
  metaDot: {
    width:        3,
    height:       3,
    borderRadius: 2,
    marginHorizontal: 2,
  },

  // Tags
  tags: {
    flexDirection: "row",
    flexWrap:      "wrap",
    gap:            5,
  },
  tag: {
    paddingHorizontal: 7,
    paddingVertical:   2,
    borderRadius:      20,
    borderWidth:        1,
  },
  tagText: {},

  // Buttons
  actions: {
    flexDirection: "row",
    gap:            8,
    marginTop:      6,
  },
  btn: {
    flexDirection:     "row",
    alignItems:        "center",
    justifyContent:    "center",
    gap:                6,
    paddingHorizontal: 12,
    paddingVertical:    7,
    borderRadius:      20,
    flex:               1,
  },
  btnOutline: {
    borderWidth: 1,
  },
  btnFill:    {},
  btnText:    {
    lineHeight: 16,
  },
});


