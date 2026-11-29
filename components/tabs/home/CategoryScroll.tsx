// ============================================================
// CATEGORY SCROLL — Apana Store (Flipkart-style Duo-Tone Strip)
//
// Horizontal scroll of store/product categories.
// Clean white strip with black-line + amber-accent SVG icons,
// soft blue rounded-square highlight & blue bottom underline on active.
// ============================================================

import React from "react";
import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { typography } from "../../../theme/typography";
import { Category } from "../../../data/homeData";
import { CategoryDuoIcon } from "./CategoryDuoIcon";

interface CategoryScrollProps {
  categories: Category[];
  activeKey: string;
  onSelect: (key: string) => void;
}

export default function CategoryScroll({
  categories,
  activeKey,
  onSelect,
}: CategoryScrollProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.list}
      style={styles.scroll}
    >
      {categories.map((cat) => {
        const active = cat.key === activeKey;
        const label = cat.key === "all" ? "For You" : cat.label;
        return (
          <TouchableOpacity
            key={cat.key}
            style={styles.item}
            onPress={() => onSelect(cat.key)}
            activeOpacity={0.75}
          >
            <View style={[styles.iconBox, active && styles.iconBoxActive]}>
              <CategoryDuoIcon categoryKey={cat.key} size={28} />
            </View>

            <Text
              style={[
                styles.label,
                {
                  color: active ? "#111827" : "#374151",
                  fontFamily: active
                    ? typography.fontFamily.bold
                    : typography.fontFamily.medium,
                  fontSize: typography.size.xs,
                },
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>

            {active && <View style={styles.activeBar} />}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  list: {
    paddingHorizontal: 8,
    paddingTop: 8,
    gap: 2,
  },
  item: {
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 5,
    paddingHorizontal: 8,
    paddingBottom: 10,
    width: 76,
    position: "relative",
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBoxActive: {
    backgroundColor: "#E0F2FE",
  },
  label: {
    textAlign: "center",
    letterSpacing: 0.1,
  },
  activeBar: {
    position: "absolute",
    bottom: 0,
    left: 10,
    right: 10,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: "#2563EB",
  },
});
