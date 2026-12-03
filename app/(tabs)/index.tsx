// ============================================================
// HOME SCREEN — Apana Store (Customer App)
//
// Products mode:
//   Hero  — HomeHeader + HomeSearchBar + DiscoveryToggle + CategoryScroll
//   Feed  — dedicated <XxxFeed /> component per category
//
// Stores mode:
//   Hero  — HomeHeader + HomeSearchBar + DiscoveryToggle + StoreDiscoveryTabs
//   Feed  — StoreFilterBar → store-tab feed
//
// Each category has its own feed folder in components/home/<category>/
// Data: GET /customer/home — replace mocks from homeData.ts
// ============================================================

import React, { useState, useRef } from "react";
import {
  View, ScrollView, StyleSheet, StatusBar, Alert, RefreshControl,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter }    from "expo-router";
import useTheme         from "../../theme/useTheme";
import {
  STORES_LIVE_COUNT,
  CATEGORIES,
  HEADER_BG,
  DiscoveryMode,
} from "../../data/homeData";
import { useLocation } from "../../context/LocationContext";
import { useStoreLiveStats } from "../../hooks/useStoreLiveStats";

// ── Hero components ──────────────────────────────────────────
import HomeHeader          from "../../components/tabs/home/HomeHeader";
import HomeSearchBar       from "../../components/tabs/home/HomeSearchBar";
import DiscoveryToggle     from "../../components/tabs/home/DiscoveryToggle";
import CategoryScroll      from "../../components/tabs/home/CategoryScroll";
import StoreDiscoveryTabs, { StoreTab }    from "../../components/tabs/home/StoreDiscoveryTabs";
import StoreFilterBar,     { StoreFilters } from "../../components/tabs/home/StoreFilterBar";
import MenuDrawer                          from "../../components/tabs/home/MenuDrawer";
import LiveBanners                         from "../../components/tabs/home/LiveBanners";
import { handleMenuSelect }                from "../../lib/menuNav";

// ── Product category feeds ───────────────────────────────────
import AllFeed        from "../../components/tabs/home/all/AllFeed";
import GroceryFeed    from "../../components/tabs/home/grocery/GroceryFeed";
import FashionFeed    from "../../components/tabs/home/fashion/FashionFeed";
import MobilesFeed    from "../../components/tabs/home/mobiles/MobilesFeed";
import ElectronicsFeed from "../../components/tabs/home/electronics/ElectronicsFeed";
import AppliancesFeed from "../../components/tabs/home/appliances/AppliancesFeed";
import BeautyFeed     from "../../components/tabs/home/beauty/BeautyFeed";
import SportsFeed     from "../../components/tabs/home/sports/SportsFeed";
import HomeFeed       from "../../components/tabs/home/home/HomeFeed";
import PharmacyFeed   from "../../components/tabs/home/pharmacy/PharmacyFeed";
import FoodFeed       from "../../components/tabs/home/food/FoodFeed";
import BooksFeed      from "../../components/tabs/home/books/BooksFeed";
import IceCreamFeed   from "../../components/tabs/home/icecream/IceCreamFeed";
import FurnitureFeed  from "../../components/tabs/home/furniture/FurnitureFeed";
import HardwareFeed   from "../../components/tabs/home/hardware/HardwareFeed";
import MiscFeed       from "../../components/tabs/home/misc/MiscFeed";

// ── Store feeds ──────────────────────────────────────────────
import NearbyStoresFeed    from "../../components/tabs/home/stores/NearbyStoresFeed";
import WholesaleStoresFeed from "../../components/tabs/home/stores/WholesaleStoresFeed";
import B2CStoresFeed       from "../../components/tabs/home/stores/B2CStoresFeed";
import ServiceStoresFeed   from "../../components/tabs/home/stores/ServiceStoresFeed";
import { clearLiveProductsCache } from "../../hooks/useLiveProducts";

export default function HomeScreen() {
  const { colors, setCategoryPrimary } = useTheme();
  const router                         = useRouter();
  const { selectedAddress }            = useLocation();

  // Products mode state
  const [search,   setSearch]   = useState("");
  const [mode,     setMode]     = useState<DiscoveryMode>("products");
  const [category, setCategory] = useState("all");

  function handleCategorySelect(key: string) {
    setCategory(key);
    const cat = CATEGORIES.find(c => c.key === key);
    setCategoryPrimary(
      !cat || cat.color === "primary" ? null : cat.color
    );
  }

  // Hero background: category color when active, else dark navy
  const activeCategory = CATEGORIES.find(c => c.key === category);
  const heroBg = activeCategory && activeCategory.color !== "primary"
    ? activeCategory.color
    : HEADER_BG;

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Live store count for the header badge — scoped to the customer's city
  // (same scope the Store Live screen opens with). null until loaded; the
  // badge shows grey/"…" rather than claiming a number (§19.8). Mock mode
  // keeps the bundled count so FE-only dev looks unchanged.
  const liveStats = useStoreLiveStats({
    city: selectedAddress.city,
    mockStateTotal: STORES_LIVE_COUNT,
  });
  const storesLiveCount = liveStats.stats?.totalLive ?? null;

  // Stores mode state
  const [storeTab, setStoreTab] = useState<StoreTab>("nearby");
  const [filters,  setFilters]  = useState<StoreFilters>({
    nearest:  true,
    liveOnly: true,
    topRated: false,
  });

  // Search-bar map button → full-screen Map screen (/map).
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Pull to refresh. The feeds load once and cache by location, so a shop that
  // listed something new never appeared until the app restarted. Clearing the
  // cache and remounting the feed (new key) makes every section ask again.
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  function handleRefresh() {
    setRefreshing(true);
    clearLiveProductsCache();
    setRefreshKey((k) => k + 1);
    // The feeds show their own loading state; the spinner only acknowledges the pull.
    setTimeout(() => setRefreshing(false), 600);
  }
  function openMapView() {
    router.push("/map");
  }

  // The "Map View" tab is just another door to the same /map screen — it never
  // becomes an inline storeTab, so there's a single map UI (no old duplicate).
  function handleStoreTabChange(key: StoreTab) {
    if (key === "map_view") { openMapView(); return; }
    setStoreTab(key);
  }

  // ── Category feed renderer ───────────────────────────────
  function renderCategoryFeed() {
    switch (category) {
      case "all":         return <AllFeed />;
      case "grocery":     return <GroceryFeed />;
      case "fashion":     return <FashionFeed />;
      case "mobiles":     return <MobilesFeed />;
      case "electronics": return <ElectronicsFeed />;
      case "appliances":  return <AppliancesFeed />;
      case "beauty":      return <BeautyFeed />;
      case "sports":      return <SportsFeed />;
      case "home":        return <HomeFeed />;
      case "pharmacy":    return <PharmacyFeed />;
      case "food":        return <FoodFeed />;
      case "books":       return <BooksFeed />;
      case "icecream":    return <IceCreamFeed />;
      case "furniture":   return <FurnitureFeed />;
      case "hardware":    return <HardwareFeed />;
      case "misc":        return <MiscFeed />;
      default:            return <AllFeed />;
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="light-content" />

      {/* ── Menu drawer (Modal — doesn't affect layout) ── */}
      <MenuDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSelect={key => handleMenuSelect(router, key)}
      />

      {/* ── Single scrollable page ── */}
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >

        {/* ── Hero — scrolls with the page ── */}
        <SafeAreaView style={[styles.hero, { backgroundColor: heroBg }]} edges={["top"]}>

          <HomeHeader
            location={{ area: selectedAddress.city, state: selectedAddress.state, pincode: selectedAddress.pincode }}
            storesLive={storesLiveCount}
            onLocationPress={() => router.push("/address-book")}
            onStoreLivePress={() => router.push("/store-live")}
          />

          <HomeSearchBar
            value={search}
            onChangeText={setSearch}
            onSubmit={q => q.trim() && router.push(`/search-results?q=${encodeURIComponent(q.trim())}` as any)}
            mode={mode}
            onMenuPress={() => setDrawerOpen(true)}
            onBellPress={() => router.push("/notifications")}
            onScanPress={()   => router.push("/scanner")}
            onLocatePress={openMapView}
          />

          <DiscoveryToggle mode={mode} onChange={setMode} />

          {mode === "products" ? (
            <CategoryScroll
              categories={CATEGORIES}
              activeKey={category}
              onSelect={handleCategorySelect}
            />
          ) : (
            <StoreDiscoveryTabs
              activeTab={storeTab}
              onChange={handleStoreTabChange}
            />
          )}

        </SafeAreaView>

        {/* ── Store filter bar (stores mode only) ── */}
        {mode === "stores" && (
          <StoreFilterBar
            filters={filters}
            onFilterChange={setFilters}
            onFilterPress={() => Alert.alert("Filter", "Filtering shops isn't built yet. The list is every open Apana shop near you.")}
            onSortPress={()   => Alert.alert("Sort", "Shops are always sorted nearest first. No other order is available yet.")}
          />
        )}

        {/* ── Products feed — one component per category ── */}
        {/* Admin-published banners for this area (renders nothing if none). */}
        <View key={refreshKey}>
          {mode === "products" && <LiveBanners />}
          {mode === "products" && renderCategoryFeed()}

          {/* ── Store feeds ── */}
          {mode === "stores" && storeTab === "nearby"        && <NearbyStoresFeed />}
          {mode === "stores" && storeTab === "wholesale"     && <WholesaleStoresFeed />}
          {mode === "stores" && storeTab === "b2c"           && <B2CStoresFeed />}
          {mode === "stores" && storeTab === "service_based" && <ServiceStoresFeed />}
        </View>

      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1 },
  hero:    {},
  scroll:  { flex: 1 },
  content: { paddingBottom: 32 },
});
