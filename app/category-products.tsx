// ============================================================
// CATEGORY PRODUCTS — real listings of ONE APC class (§27), customer app.
//
// Reached from the category browser: tapping "Mobile" lands here showing the
// mobiles that sellers have actually listed under APC-12-A7 — not the taxonomy
// tree. Layout is a left family rail + a 2-col product grid + a View-cart bar
// (Blinkit-shaped, our tokens). Honest-empty (§19.8): a class with no live
// product shows an empty state, never invented items.
//
// Data: GET /customer/catalog/products?apc_class=&apc_family= (fetchApcProducts)
// ============================================================

import React, { useEffect, useMemo, useState } from "react";
import {
  View, Text, ScrollView, StyleSheet, StatusBar, ActivityIndicator, TouchableOpacity, Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import LiveBanners from "../components/tabs/home/LiveBanners";
import { goBackOr } from "../lib/goBack";
import useTheme from "../theme/useTheme";
import { typography } from "../theme/typography";
import { cartRowId, useCart } from "../context/CartContext";
import { storeTint } from "../lib/storeTint";
import { getClasses, getFamilies, familyImage } from "../services/apc";
import {
  fetchApcProducts, ApcFamilyFacet, ApcKindFacet, LiveProduct, orderCeiling, recordPromotedTap,
} from "../services/liveCatalogService";
import ApcFamilyRail from "../components/category/ApcFamilyRail";
import KindChips from "../components/category/KindChips";
import ApcGridCard from "../components/category/ApcGridCard";
import useViewerPoint from "../hooks/useViewerPoint";

const ACCENT = "#0F4C81";
// 2-col product grid sitting to the right of the 96px family rail.
const SCREEN_WIDTH = Dimensions.get("window").width;
const RAIL_W = 96;
const GRID_PAD = 10;
const CARD_GAP = 10;
const CARD_W = Math.floor((SCREEN_WIDTH - RAIL_W - GRID_PAD * 2 - CARD_GAP) / 2);

interface FamilyMeta { code: string; name: string; image: string | null }
interface Section { code: string; name: string; products: LiveProduct[] }

export default function CategoryProducts() {
  const { colors } = useTheme();
  const router = useRouter();
  // Places the shopper for nearby promoted listings (0147); the list stays whole-catalogue.
  const viewer = useViewerPoint();
  const params = useLocalSearchParams<{ code: string; title?: string }>();
  // The browser may hand us a CLASS code (APC-02-BEV), a FAMILY code
  // (APC-02-BEV-SOFTDRINK) or a variety — single-class departments show family
  // tiles. The catalog filters by CLASS, so derive the class from the first 3
  // segments and pre-select the family (4th segment present) in the rail.
  const raw = String(params.code ?? "");
  const parts = raw.split("-");
  const code = parts.length >= 3 ? parts.slice(0, 3).join("-") : raw; // class code
  const initialFamily = parts.length >= 4 ? parts.slice(0, 4).join("-") : null;

  const { cart, addItem, updateQty, removeItem, getItemQty } = useCart();

  const [title, setTitle] = useState(params.title ?? "");
  const [products, setProducts] = useState<LiveProduct[]>([]);
  const [families, setFamilies] = useState<ApcFamilyFacet[]>([]);
  const [family, setFamilyState] = useState<string | null>(initialFamily);
  // 0192 — kinds with live products (Mango > Alphonso), and the one picked.
  const [kindFacets, setKindFacets] = useState<ApcKindFacet[]>([]);
  const [kind, setKind] = useState<string | null>(null);
  const setFamily = (f: string | null) => { setFamilyState(f); setKind(null); };
  // The class's families in CANVAS order (getFamilies = sort_order) — drives
  // both the rail thumbnails and the family section headers below.
  const [taxo, setTaxo] = useState<FamilyMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Resolve the class name for the header when the caller didn't pass one.
  useEffect(() => {
    if (title || !code) return;
    getClasses().then((cs) => {
      const c = cs.find((x) => x.code === code);
      if (c) setTitle(c.name);
    }).catch(() => {});
  }, [code, title]);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    setLoading(true);
    setFailed(false);
    fetchApcProducts(code, { limit: 100, viewer })
      .then((res) => { if (!alive) return; setProducts(res.products); setFamilies(res.families); setKindFacets(res.kinds); })
      .catch(() => { if (alive) setFailed(true); })
      .finally(() => { if (alive) setLoading(false); });
    // The class's families, in canvas order, with tile art (for rail + headers).
    getFamilies(code)
      .then((fs) => { if (alive) setTaxo(fs.map((f) => ({ code: f.code, name: f.name, image: familyImage(f.image_url) }))); })
      .catch(() => {});
    return () => { alive = false; };
  }, [code, viewer]);

  const familyImages = useMemo(
    () => Object.fromEntries(taxo.map((f) => [f.code, f.image])),
    [taxo],
  );

  // Arrange products BY FAMILY, in canvas order (as per the APC canvas). "All"
  // shows one section per family that has products (+ a trailing "More" for
  // products with no family); a rail tap narrows to that single family.
  const sections = useMemo<Section[]>(() => {
    const byFamily = new Map<string, LiveProduct[]>();
    for (const p of products) {
      const k = p.apcFamilyCode ?? "__none";
      const list = byFamily.get(k) ?? [];
      list.push(p);
      byFamily.set(k, list);
    }
    if (family) {
      const inFamily = byFamily.get(family) ?? [];
      return [{ code: family, name: taxo.find((f) => f.code === family)?.name ?? "Products",
        products: kind ? inFamily.filter((p) => p.apcKindCode === kind) : inFamily }];
    }
    const out: Section[] = taxo
      .filter((f) => byFamily.has(f.code))
      .map((f) => ({ code: f.code, name: f.name, products: byFamily.get(f.code)! }));
    const none = byFamily.get("__none");
    if (none?.length) out.push({ code: "__none", name: "More", products: none });
    return out;
  }, [products, taxo, family, kind]);
  const familyKinds = useMemo(() => (family ? kindFacets.filter((k) => k.family_code === family) : []), [kindFacets, family]);

  const cartCount = cart.reduce((n, s) => n + s.items.reduce((m, i) => m + i.qty, 0), 0);

  function addProduct(p: LiveProduct) {
    const tint = storeTint(p.store.id);
    addItem({
      storeId: p.store.id, storeName: p.store.name, storeType: p.store.type,
      storeTypeColor: tint.color, storeTypeBg: tint.bg, fulfillment: "pickup",
        unlockThreshold: p.store.dealUnlockThreshold,
      item: {
        id: cartRowId(p.id, null), productId: p.id, variantId: null,
        maxQty: orderCeiling(p), image: p.image, name: p.name, unit: p.unit,
        price: p.price, qty: 1, icon: "pricetag-outline", bg: tint.bg,
        floorPrice: p.dealPrice ?? undefined,
      },
    });
  }
  const decProduct = (p: LiveProduct) => {
    const qty = getItemQty(p.store.id, p.id);
    if (qty <= 1) removeItem(p.store.id, p.id);
    else updateQty(p.store.id, p.id, -1);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" backgroundColor={ACCENT} />
      <SafeAreaView style={[styles.header, { backgroundColor: ACCENT }]} edges={["top"]}>
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.backBtn} onPress={() => goBackOr()} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={20} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[styles.hTitle, { fontFamily: typography.fontFamily.bold }]}>
              {title || "Category"}
            </Text>
            {!loading && (
              <Text style={[styles.hSub, { fontFamily: typography.fontFamily.regular }]}>
                {products.length} {products.length === 1 ? "product" : "products"}
              </Text>
            )}
          </View>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.push("/scanner")} activeOpacity={0.7}>
            <Ionicons name="scan-outline" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primaryInk} /></View>
      ) : failed ? (
        <View style={styles.center}>
          <Text style={[styles.note, { color: colors.subText, fontFamily: typography.fontFamily.medium }]}>Couldn't load this category. Pull back and retry.</Text>
        </View>
      ) : products.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="cube-outline" size={44} color={colors.subText} />
          <Text style={[styles.note, { color: colors.subText, fontFamily: typography.fontFamily.medium }]}>No {title || "products"} near you yet.</Text>
        </View>
      ) : (
        <>
        <LiveBanners placement="category" category={code} />
        <View style={styles.bodyRow}>
          <ApcFamilyRail families={families} totalCount={products.length} selected={family} onSelect={setFamily} images={familyImages} />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
            <KindChips kinds={familyKinds} selected={kind} onSelect={setKind} />
            {sections.map((sec) => (
              <View key={sec.code} style={styles.section}>
                {/* Family header — the canvas family this block of products sits under */}
                <View style={styles.secHead}>
                  <Text style={[styles.secTitle, { color: colors.text, fontFamily: typography.fontFamily.bold }]} numberOfLines={1}>
                    {sec.name}
                  </Text>
                  <Text style={[styles.secCount, { color: colors.subText, fontFamily: typography.fontFamily.regular }]}>{sec.products.length}</Text>
                </View>
                <View style={styles.secGrid}>
                  {sec.products.map((item) => (
                    <View key={item.id} style={{ width: CARD_W }}>
                      <ApcGridCard
                        product={item}
                        qty={getItemQty(item.store.id, item.id)}
                        onOpen={() => { recordPromotedTap(item.promotionId); router.push(`/live-product-detail?id=${item.id}` as never); }}
                        onAdd={() => addProduct(item)}
                        onInc={() => updateQty(item.store.id, item.id, 1)}
                        onDec={() => decProduct(item)}
                      />
                    </View>
                  ))}
                </View>
              </View>
            ))}
            {sections.length === 0 && (
              <Text style={[styles.note, { color: colors.subText, fontFamily: typography.fontFamily.medium, padding: 24 }]}>
                Nothing in this sub-category yet.
              </Text>
            )}
          </ScrollView>
        </View>
        </>
      )}

      {/* View-cart bar */}
      {cartCount > 0 && (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push("/cart" as never)}
          style={[styles.cartBar, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="cart" size={20} color="#fff" />
          <Text style={[styles.cartText, { fontFamily: typography.fontFamily.bold }]}>
            View cart · {cartCount} {cartCount === 1 ? "item" : "items"}
          </Text>
          <Ionicons name="chevron-forward" size={18} color="#fff" />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {},
  headerRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, gap: 10 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  hTitle: { color: "#fff", fontSize: typography.size.lg },
  hSub: { color: "rgba(255,255,255,0.8)", fontSize: typography.size.xs, marginTop: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  note: { textAlign: "center" },
  bodyRow: { flex: 1, flexDirection: "row" },
  grid: { padding: GRID_PAD, paddingBottom: 96 },
  section: { marginBottom: 6 },
  secHead: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 6, marginBottom: 8 },
  secTitle: { fontSize: typography.size.md },
  secCount: { fontSize: typography.size.xs },
  secGrid: { flexDirection: "row", flexWrap: "wrap", gap: CARD_GAP },
  cartBar: {
    position: "absolute", left: 16, right: 16, bottom: 20, height: 52, borderRadius: 14,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  cartText: { color: "#fff", fontSize: typography.size.md },
});
