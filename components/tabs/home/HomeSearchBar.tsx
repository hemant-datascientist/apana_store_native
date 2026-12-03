// ============================================================
// HOME SEARCH BAR — Apana Store
//
// Full search row:
//   [≡]  [🔍 Search for products/stores …]  [🔔] [⊡] [⊙]
//
// Hamburger  — opens side drawer / filter panel
// Search pill— full-width text input (no mic: voice search is not built)
// Bell       — notifications
// Scan       — barcode / QR scanner
// Map        — opens the nearby-stores map view (stores → map)
//
// The placeholder text changes with the discovery mode.
// ============================================================

import React, { useRef } from "react";
import {
  View, TextInput, TouchableOpacity, StyleSheet,
} from "react-native";
import type { TextInputInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { typography } from "../../../theme/typography";
import { DiscoveryMode } from "../../../data/homeData";

// Semi-transparent white pill — sits on the dark header
const PILL_BG    = "rgba(255,255,255,0.14)";
const ICON_COLOR = "#fff";
const ICON_SIZE  = 22;

interface HomeSearchBarProps {
  value:          string;
  onChangeText:   (t: string) => void;
  onSubmit?:      (q: string) => void;   // navigate to search results
  mode:           DiscoveryMode;
  onMenuPress:    () => void;
  /** Voice search is not built; the mic was removed. Optional so the two
   *  callers do not have to pass a handler for a control that no longer
   *  renders — and so restoring it is one prop, not a refactor. */
  onMicPress?:    () => void;
  onBellPress:    () => void;
  onScanPress:    () => void;
  onLocatePress:  () => void;
}

export default function HomeSearchBar({
  value, onChangeText, onSubmit, mode,
  onMenuPress, onMicPress,
  onBellPress, onScanPress, onLocatePress,
}: HomeSearchBarProps) {
  const inputRef = useRef<TextInputInstance>(null);

  const placeholder =
    // Short: the pill is narrow, and with large system text "Search for products" was cut off.
    mode === "products" ? "Search products" : "Search stores";

  return (
    <View style={styles.row}>

      {/* ── Hamburger menu ── */}
      <TouchableOpacity onPress={onMenuPress} style={styles.iconBtn} activeOpacity={0.7}>
        <Ionicons name="menu-outline" size={ICON_SIZE + 2} color={ICON_COLOR} />
      </TouchableOpacity>

      {/* ── Search pill ── */}
      <TouchableOpacity
        style={styles.pill}
        activeOpacity={0.85}
        onPress={() => inputRef.current?.focus()}
      >
        <Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.65)" />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={() => onSubmit?.(value)}
          placeholder={placeholder}
          placeholderTextColor="rgba(255,255,255,0.55)"
          style={[styles.input, { fontFamily: typography.fontFamily.regular, fontSize: typography.size.sm }]}
          returnKeyType="search"
        />
        {/* 🔴 MIC REMOVED — there is no voice search.
            It opened an Alert saying "Voice search coming soon". Voice needs
            speech recognition (expo-speech-recognition or a cloud STT), a
            permission, and a language model that copes with Indian languages
            and shop names — none of which exists. A microphone icon is a
            promise a customer taps expecting to speak; an absent icon
            promises nothing. Restore it when there is something behind it. */}
      </TouchableOpacity>

      {/* ── Right action icons ── */}
      <View style={styles.actions}>
        <TouchableOpacity onPress={onBellPress} style={styles.iconBtn} activeOpacity={0.7}>
          <Ionicons name="notifications-outline" size={ICON_SIZE} color={ICON_COLOR} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onScanPress} style={styles.iconBtn} activeOpacity={0.7}>
          <Ionicons name="scan-outline" size={ICON_SIZE} color={ICON_COLOR} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onLocatePress} style={styles.iconBtn} activeOpacity={0.7}>
          <Ionicons name="map-outline" size={ICON_SIZE} color={ICON_COLOR} />
        </TouchableOpacity>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection:  "row",
    alignItems:     "center",
    paddingHorizontal: 12,
    paddingVertical:    6,
    gap: 8,
  },

  iconBtn: {
    width:  36,
    height: 36,
    justifyContent: "center",
    alignItems:     "center",
  },

  pill: {
    flex:          1,
    flexDirection: "row",
    alignItems:    "center",
    backgroundColor: PILL_BG,
    borderRadius:  24,
    paddingHorizontal: 12,
    paddingVertical:    9,
    gap: 8,
  },
  input: {
    flex:  1,
    color: "#fff",
    padding: 0,
  },

  actions: {
    flexDirection: "row",
    alignItems:    "center",
  },
});
