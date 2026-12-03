// ============================================================
// STORE VERIFICATION STATUS — one pill for a shop's verification.
//
// pending === true  → "Verification pending" (founder, 2026-11-06): the shop is
//                     live but takes cash only until verified.
// pending === false → "Verified" (checklist 6.5): Apana checked the shop and
//                     delivered its kit (admin › Verify sets verified_at).
//                     Earned, never bought.
// undefined         → nothing: no live answer (e.g. the bundled demo shop), and
//                     a badge with no source would be a claim Apana cannot back.
// ============================================================

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import useTheme from "../../theme/useTheme";
import { typography } from "../../theme/typography";

interface Props {
  pending: boolean | undefined;
  /** Smaller, for a list card. */
  compact?: boolean;
}

export default function StoreVerificationStatus({ pending, compact }: Props) {
  const { colors } = useTheme();
  if (pending === undefined) return null;
  const tone = pending ? colors.warning : colors.success;
  return (
    <View style={compact ? styles.compactWrap : styles.wrap}>
      <View style={[styles.pill, compact && styles.pillCompact, { backgroundColor: tone + "18", borderColor: tone + "50" }]}>
        <Ionicons
          name={pending ? "time-outline" : "shield-checkmark"}
          size={compact ? 12 : 14}
          color={tone}
        />
        <Text style={{ color: tone, fontFamily: typography.fontFamily.semiBold, fontSize: compact ? typography.size.ss : typography.size.xs }}>
          {pending ? "Verification pending" : "Verified"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 10 },
  compactWrap: { flexDirection: "row", marginTop: 4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  pillCompact: { gap: 4, paddingHorizontal: 7, paddingVertical: 2 },
});
