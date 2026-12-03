// ============================================================
// STORE ACTION BUTTONS — Apana Store (Store Detail Component)
//
// 3 quick-action tiles: Directions | Call | Website.
// "Book Ride" removed until a ride system exists (founder 2026-12-03).
// ============================================================

import React from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Linking, Alert,
} from "react-native";
import { Ionicons }   from "@expo/vector-icons";
import useTheme       from "../../theme/useTheme";
import { typography } from "../../theme/typography";
import { StoreDetail } from "../../data/storeDetailData";

interface StoreActionButtonsProps {
  store:         StoreDetail;
  onDirections:  () => void;
  /** The shop's public page, <backend origin>/@<handle> (apana_seller_storefront_web).
   *  Undefined only for the bundled demo store, which has no seller row. */
  webUrl?:       string;
}

export default function StoreActionButtons({
  store, onDirections, webUrl,
}: StoreActionButtonsProps) {
  const { colors } = useTheme();

  async function handleCall() {
    const url = `tel:${store.phone}`;
    const ok  = await Linking.canOpenURL(url);
    if (ok) Linking.openURL(url);
    else    Alert.alert("Unavailable", "Cannot open phone dialler.");
  }

  // "Website" opens the shop's real public page (/@<handle>). Only the bundled
  // demo store has no page, and shows SOON instead of a mock URL (the earlier
  // defect: opening "https://apanastore.in" for every shop).
  async function handleWebsite() {
    if (!webUrl) {
      Alert.alert(
        "Website — coming soon",
        "This shop's page on the web isn't live yet. This button will open it once it is.",
      );
      return;
    }
    const ok = await Linking.canOpenURL(webUrl);
    if (ok) Linking.openURL(webUrl);
    else    Alert.alert("Unavailable", "Cannot open this link.");
  }

  const actions = [
    {
      key:       "directions",
      label:     "Directions",
      icon:      "navigate-outline",
      primary:   false,
      soon:      false,
      onPress:   onDirections,
    },
    {
      key:       "call",
      label:     "Call",
      icon:      "call-outline",
      primary:   false,
      soon:      false,
      onPress:   handleCall,
    },
    {
      key:       "website",
      label:     "Website",
      icon:      "globe-outline",
      primary:   false,
      soon:      !webUrl,
      onPress:   handleWebsite,
    },
  ];

  return (
    <View style={styles.row}>
      {actions.map(action => (
        <TouchableOpacity
          key={action.key}
          style={[
            styles.tile,
            action.primary
              ? { backgroundColor: colors.primary, borderColor: colors.primary }
              : { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          activeOpacity={0.8}
          onPress={action.onPress}
        >
          {action.soon && (
            <View style={[styles.soonBadge, { backgroundColor: colors.warning }]}>
              <Text style={[styles.soonText, { fontFamily: typography.fontFamily.bold }]}>SOON</Text>
            </View>
          )}
          <Ionicons
            name={action.icon as any}
            size={22}
            color={action.primary ? colors.white : (action.soon ? colors.subText : colors.primary)}
          />
          <Text style={[styles.label, {
            color:      action.primary ? colors.white : (action.soon ? colors.subText : colors.text),
            fontFamily: typography.fontFamily.semiBold,
            fontSize:   typography.size.xs,
          }]}>
            {action.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection:     "row",
    paddingHorizontal: 16,
    gap:               10,
  },
  tile: {
    flex:           1,
    alignItems:     "center",
    justifyContent: "center",
    gap:            6,
    paddingVertical: 12,
    borderRadius:   14,
    borderWidth:    1,
    position:       "relative",
  },
  label: { textAlign: "center" },

  soonBadge: {
    position:          "absolute",
    top:               6,
    right:             6,
    paddingHorizontal: 5,
    paddingVertical:   1,
    borderRadius:      6,
  },
  soonText: {
    color:    "#fff",
    fontSize: 8,
    letterSpacing: 0.3,
  },
});
