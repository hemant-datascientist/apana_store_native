// ============================================================
// LIVE CATALOG SERVICE — Apana Store (Customer App)
//
// The customer-facing view of "what sellers have actually scanned / added".
// Reads the public catalog surface backed by seller_products:
//   GET {BASE}/catalog/products?q=&page=&limit=
//     → { items:[CustomerProductOut], page, limit, total }
//   GET {BASE}/catalog/stores/:storeId/products?...   (same shape)
// (modules/catalog listLiveProducts / listStoreProducts — approved store +
//  active listing + stock_qty > 0, newest-add first, honest-empty §19.8.)
//
// Mode gate (same as services/api/client.ts):
//   EXPO_PUBLIC_API_MODE=local|prod → real fetch; errors PROPAGATE so the
//     screen shows a retry state — never invents products in live mode.
//   anything else (mock)            → empty (there is no bundled mock for
//     real seller inventory; the whole point is that it is real).
// ============================================================
// Image addresses load natively (no fetch override): built on the origin actually in use,
// or a dev phone connected by QR points every photo at a dead built-in host.
import { effectiveOrigin } from "../lib/backendOverride";
import type { BusinessHours } from "../lib/storeHours";
import AsyncStorage from "@react-native-async-storage/async-storage";


const API_MODE = process.env.EXPO_PUBLIC_API_MODE ?? "mock";
const TOWER_IP = process.env.EXPO_PUBLIC_TOWER_IP ?? "10.153.78.94";
const IS_LIVE = API_MODE === "local" || API_MODE === "prod";

const BASE_URL =
  API_MODE === "prod"
    ? `${(process.env.EXPO_PUBLIC_BE_BASE_URL ?? "").replace(/\/+$/, "")}/api/customer`
    : `${(process.env.EXPO_PUBLIC_BE_BASE_URL ?? "").replace(/\/+$/, "") || `http://${TOWER_IP}:8000`}/api/customer`;

// BE origin — seller-uploaded images are stored as BE-relative refs
// (/api/seller/uploads/file/… or bare assets/…); master/CDN images are
// already absolute and pass through untouched.
const API_ORIGIN = BASE_URL.replace(/\/api\/customer$/, "");

const FETCH_TIMEOUT_MS = 10_000;

export const LIVE_CATALOG_IS_LIVE = IS_LIVE;

// ── FE-facing product shape (rupees, resolved image) ──────────
export interface LiveProductStore {
  id: string;
  name: string;
  type: string;
  city: string;
  ascCode: string | null;
  /** Rupees the basket from THIS shop must reach before its deal prices
   *  apply. null = the shop set no threshold, so a deal is unconditional.
   *  Showing a deal price without this is a misleading price. */
  dealUnlockThreshold: number | null;
  /** Trading right now. A closed shop is still shown — checkout refuses. */
  isOpen: boolean;
  /** "Closed · opens 09:00", or null when open. Never a bare flag to render. */
  closedLabel: string | null;
}

// §23 — one sellable SKU of a product. `price`/`mrp` are null when the SKU
// inherits the parent's; the picker resolves that, never the raw null.
export interface ProductVariant {
  id: string;
  axes: Record<string, string>;
  axisSig: string;
  sku: string | null;
  barcode: string | null;
  price: number | null; // rupees, null = same as parent
  mrp: number | null;
  dealPrice: number | null;
  stockQty: number;
  isActive: boolean;
}

export interface LiveProduct {
  id: string;
  name: string;
  brand: string | null;
  price: number; // rupees
  mrp: number | null;
  dealPrice: number | null;
  unit: string;
  stockQty: number;
  /** The shop's cap on one order (rationing a scarce item); null = none. */
  maxPerOrder: number | null;
  isVeg: boolean | null;
  image: string | null; // absolute URL, resolved (first image)
  images: string[]; // all images, resolved
  category: string | null;
  subCategory: string | null;
  apcClassCode: string | null;
  apcFamilyCode: string | null;
  apcVarietyCode: string | null;
  /** 0192 — optional kind (Mango > Alphonso). */
  apcKindCode: string | null;
  // Real review aggregate for the card ★ (0/0 = no reviews yet, never faked).
  rating: number;
  reviewCount: number;
  // Food prep time (minutes) when the seller set one; drives an honest ETA
  // chip. null = not a made-to-order item → no ETA shown (no fake "8 mins").
  prepMinutes: number | null;
  // §28 schema key + free-form descriptive fields the category defined.
  kind: string | null;
  /** Loose (weight/volume/piece): must be added through the amount picker. */
  isLoose: boolean;
  attributes: Record<string, unknown>;
  // Empty when the listing does not sell as SKUs.
  variants: ProductVariant[];
  store: LiveProductStore;
  /** 0147 — paid placement; the card must say "Sponsored" (ASCI). */
  sponsored: boolean;
  /** Where a tap on it is reported (it may cost the shop). null = not promoted. */
  promotionId: string | null;
  /** 0233 — the shop installs it free after delivery (AC, washing machine, furniture). */
  freeInstallation: boolean;
}

// ── Product detail (SmartConsumer-style) ──────────────────────
export interface EnrichmentCompany {
  name: string | null;
  address: string | null;
}
export interface EnrichmentCustomerCare {
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
}
export interface ProductEnrichment {
  gtin: string | null;
  verified: boolean;
  netContent: string | null;
  country: string | null;
  packagingType: string | null;
  shelfLife: string | null;
  mrp: number | null; // rupees
  company: EnrichmentCompany;
  customerCare: EnrichmentCustomerCare | null;
  tabs: Record<string, Record<string, string>>; // rawTabs, label → key/value
}
export interface StockingStore {
  sellerProductId: string;
  storeId: string;
  storeName: string;
  storeType: string;
  city: string;
  lat: number | null;
  lng: number | null;
  price: number; // rupees
  mrp: number | null;
  dealPrice: number | null;
  stockQty: number;
  unit: string;
  isCurrent: boolean;
}
/**
 * 0176 — photos per colour: pick Red, see the red one. Detail-only on purpose:
 * cards carry no colour photos (cardView CARD_FIELDS), so toLiveProduct must
 * not read them. A value with no photos falls back to the product's own.
 */
export interface ColourPhotos {
  axis: string;
  byValue: Record<string, string[]>;
}
export interface SpecRow { label: string; value: string }
export interface ProductDetail {
  product: LiveProduct;
  colourPhotos: ColourPhotos | null;
  /** 0177 — whose name is on the label; null = the shop did not say. */
  labelOwner: "brand" | "own" | "made_here" | "none" | null;
  /** A6 — the shop's typed details, labelled by the server. Empty when none. */
  specs: { details: SpecRow[]; legal: SpecRow[] };
  enrichment: ProductEnrichment | null;
  stores: StockingStore[];
  rating: number;       // real AVG; 0 = no ratings yet (never a fake star)
  reviewCount: number;
}

// One customer review of a product.
export interface ProductReview {
  id: string;
  rating: number;
  comment: string | null;
  authorName: string | null;
  createdAt: string;
}
export interface ProductReviews {
  rating: number;
  reviewCount: number;
  items: ProductReview[];
}

// ── BE wire shape (snake_case, cents) ─────────────────────────
interface WireStore {
  id: string;
  name: string;
  type: string;
  city: string;
  asc_code: string | null;
  deal_unlock_threshold_cents?: number | null;
  /** Is the shop trading right now. Absent on a stale server. */
  is_open?: boolean;
  /** "Closed · opens 09:00". Null when open. */
  closed_label?: string | null;
}
interface WireVariant {
  id: string;
  axes: Record<string, string>;
  axis_sig: string;
  sku: string | null;
  barcode: string | null;
  price_cents: number | null;
  mrp_cents: number | null;
  deal_price_cents: number | null;
  stock_qty: number;
  is_active: boolean;
}
interface WireProduct {
  id: string;
  name: string;
  /** 0147 — a paid promoted listing (shown first, labelled Sponsored). */
  sponsored?: boolean;
  promotion_id?: string;
  free_installation?: boolean;
  brand: string | null;
  price_cents: number;
  mrp_cents: number | null;
  deal_price_cents: number | null;
  unit: string;
  stock_qty: number;
  max_per_order?: number | null;
  is_veg: boolean | null;
  images: string[];
  category: string | null;
  sub_category: string | null;
  apc_class_code: string | null;
  apc_family_code: string | null;
  apc_variety_code: string | null;
  apc_kind_code?: string | null;
  rating?: number;
  review_count?: number;
  prep_minutes?: number | null;
  kind: string | null;
  sale_mode?: "packaged" | "loose";
  attributes: Record<string, unknown>;
  variants: WireVariant[];
  store: WireStore;
}
interface WireFamilyFacet {
  code: string | null;
  name: string | null;
  count: number;
}
interface WireList {
  items: WireProduct[];
  page: number;
  limit: number;
  total: number;
  families?: WireFamilyFacet[];
  kinds?: ApcKindFacet[];
}
interface WireEnrichment {
  gtin: string | null;
  verified: boolean;
  net_content: string | null;
  country: string | null;
  packaging_type: string | null;
  shelf_life: string | null;
  mrp_cents: number | null;
  company: { name: string | null; address: string | null };
  customer_care: EnrichmentCustomerCare | null;
  tabs: Record<string, Record<string, string>>;
}
interface WireStockingStore {
  seller_product_id: string;
  store_id: string;
  store_name: string;
  store_type: string;
  city: string;
  lat: number | null;
  lng: number | null;
  price_cents: number;
  mrp_cents: number | null;
  deal_price_cents: number | null;
  stock_qty: number;
  unit: string;
  is_current: boolean;
}
interface WireDetail {
  product: WireProduct & {
    visual_axis?: string | null;
    axis_images?: Record<string, string[]>;
    label_owner?: "brand" | "own" | "made_here" | "none" | null;
  };
  enrichment: WireEnrichment | null;
  stores: WireStockingStore[];
  rating: number;
  review_count: number;
  /** Absent on a server older than A6. */
  specs?: { details?: SpecRow[]; legal?: SpecRow[] };
}
interface WireReview {
  id: string;
  rating: number;
  comment: string | null;
  author_name: string | null;
  created_at: string;
}
interface WireReviews {
  rating: number;
  review_count: number;
  items: WireReview[];
}

// A bare "assets/<section>/<item>.webp" ref (no leading slash) is the
// loose-catalog master-seed path (image_path in modules/loose-catalog/data/
// looseSeed/*.json, e.g. "assets/fruits/apple.webp") — only loose listings
// ever store that shape (normalizeImageRef never produces it for packaged
// uploads). Those files live under modules/loose-catalog/data/looseSeed/,
// served at /loose-media/<ref>, NOT under the generic /assets/* tree (that
// serves apana_backend/assets/, a different directory). Hitting /assets/
// for these 404s every time — the mirror of the fix the seller app already
// has in services/api/client.ts (looseMediaUrl / resolveLooseImages).
const LOOSE_SEED_PATH_RE = /^assets\//i;

export function resolveImage(u: string | undefined): string | null {
  if (!u) return null;
  if (/^https?:\/\//i.test(u)) return u;
  if (LOOSE_SEED_PATH_RE.test(u)) return `${effectiveOrigin()}/loose-media/${u}`;
  return `${effectiveOrigin()}${u.startsWith("/") ? "" : "/"}${u}`;
}

function toLiveProduct(w: WireProduct): LiveProduct {
  const images = (w.images ?? []).map(resolveImage).filter((u): u is string => u != null);
  return {
    id: w.id,
    name: w.name,
    brand: w.brand,
    price: w.price_cents / 100,
    mrp: w.mrp_cents != null ? w.mrp_cents / 100 : null,
    dealPrice: w.deal_price_cents != null ? w.deal_price_cents / 100 : null,
    unit: w.unit,
    stockQty: w.stock_qty,
    maxPerOrder: w.max_per_order ?? null,
    isVeg: w.is_veg,
    image: images[0] ?? null,
    images,
    category: w.category,
    subCategory: w.sub_category,
    apcClassCode: w.apc_class_code,
    apcFamilyCode: w.apc_family_code ?? null,
    apcVarietyCode: w.apc_variety_code ?? null,
    apcKindCode: w.apc_kind_code ?? null,
    rating: w.rating ?? 0,
    reviewCount: w.review_count ?? 0,
    prepMinutes: w.prep_minutes ?? null,
    kind: w.kind ?? null,
    // Sold by weight/volume/piece: price and amount live in the measure, so a
    // one-tap ADD (qty 1 at the card price) would bill something different.
    isLoose: w.sale_mode === "loose",
    attributes: w.attributes ?? {},
    // Only SKUs the shop can actually sell reach the picker — a paused
    // variant is not a choice, and offering it is a phantom option (§19.8).
    variants: (w.variants ?? [])
      .filter((v) => v.is_active)
      .map(toVariant),
    sponsored: w.sponsored === true,
    promotionId: w.promotion_id ?? null,
    freeInstallation: w.free_installation === true,
    store: {
      id: w.store.id,
      name: w.store.name,
      type: w.store.type,
      city: w.store.city,
      ascCode: w.store.asc_code,
      // paise -> rupees, like every other money field here. Absent stays null
      // rather than becoming 0, which would read as "no minimum".
      dealUnlockThreshold:
        w.store.deal_unlock_threshold_cents == null ? null : w.store.deal_unlock_threshold_cents / 100,
      // 🔴 A closed shop is LISTED, not hidden — hiding it teaches the shopper
      // that Apana has nothing near them, for a reason as ordinary as nine
      // o'clock. Checkout is what refuses; this is what lets the card say so
      // before they fill a basket they cannot order.
      //
      // ⚠ Defaults to OPEN when the field is absent. A server that predates
      // this would otherwise make every shop in the country look shut — and
      // the real gate is at checkout, which cannot be fooled by a stale client.
      isOpen: w.store.is_open ?? true,
      closedLabel: w.store.closed_label ?? null,
    },
  };
}

function toVariant(w: WireVariant): ProductVariant {
  return {
    id: w.id,
    axes: w.axes ?? {},
    axisSig: w.axis_sig,
    sku: w.sku,
    barcode: w.barcode,
    price: w.price_cents != null ? w.price_cents / 100 : null,
    mrp: w.mrp_cents != null ? w.mrp_cents / 100 : null,
    dealPrice: w.deal_price_cents != null ? w.deal_price_cents / 100 : null,
    stockQty: w.stock_qty,
    isActive: w.is_active,
  };
}

function toEnrichment(w: WireEnrichment): ProductEnrichment {
  return {
    gtin: w.gtin,
    verified: w.verified,
    netContent: w.net_content,
    country: w.country,
    packagingType: w.packaging_type,
    shelfLife: w.shelf_life,
    mrp: w.mrp_cents != null ? w.mrp_cents / 100 : null,
    company: w.company,
    customerCare: w.customer_care,
    tabs: w.tabs ?? {},
  };
}

function toStockingStore(w: WireStockingStore): StockingStore {
  return {
    sellerProductId: w.seller_product_id,
    storeId: w.store_id,
    storeName: w.store_name,
    storeType: w.store_type,
    city: w.city,
    lat: w.lat,
    lng: w.lng,
    price: w.price_cents / 100,
    mrp: w.mrp_cents != null ? w.mrp_cents / 100 : null,
    dealPrice: w.deal_price_cents != null ? w.deal_price_cents / 100 : null,
    stockQty: w.stock_qty,
    unit: w.unit,
    isCurrent: w.is_current,
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`${url} ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

// ── Public API ────────────────────────────────────────────────

// Every visible product across all sellers, newest-add first.
export async function fetchLiveProducts(
  limit = 30,
  q = "",
  // Restrict to shops the customer can actually order from (§19.6 k-ring).
  // The HOME feed passes this; search deliberately does not.
  near?: { lat: number; lng: number } | null,
  // 0147 — where the shopper is, ONLY to pick nearby promoted listings; it
  // does not narrow the results the way `near` does.
  viewer?: { lat: number; lng: number } | null,
): Promise<LiveProduct[]> {
  if (!IS_LIVE) return []; // mock: no real inventory to show
  // view=card: only the fields toLiveProduct reads — ~1/3 of the bytes on a
  // weak link. The backend's cardView.check.ts fails if this mapper starts
  // reading a field the card omits.
  const params = new URLSearchParams({ limit: String(limit), view: "card" });
  if (q.trim()) params.set("q", q.trim());
  if (near) {
    params.set("lat", String(near.lat));
    params.set("lng", String(near.lng));
  }
  if (viewer) {
    params.set("viewer_lat", String(Math.round(viewer.lat * 1000) / 1000));
    params.set("viewer_lng", String(Math.round(viewer.lng * 1000) / 1000));
  }
  const body = await fetchJson<WireList>(`${BASE_URL}/catalog/products?${params.toString()}`);
  return body.items.map(toLiveProduct);
}

// One store's visible products.
export async function fetchStoreProducts(storeId: string, limit = 50): Promise<LiveProduct[]> {
  if (!IS_LIVE) return [];
  const body = await fetchJson<WireList>(
    `${BASE_URL}/catalog/stores/${encodeURIComponent(storeId)}/products?limit=${limit}&view=card`,
  );
  return body.items.map(toLiveProduct);
}

// ── Products of one APC class (§27) — the customer category listing ──────────
// A family that has live products in the class, for the left sub-category rail.
export interface ApcFamilyFacet {
  code: string | null;
  name: string | null;
  count: number;
}

/** 0192 — a kind with live products nearby (Mango > Alphonso · 3), for kind chips. */
export interface ApcKindFacet {
  code: string;
  name: string;
  variety_code: string;
  family_code: string;
  count: number;
}

export interface ApcProductsResult {
  products: LiveProduct[];
  families: ApcFamilyFacet[];
  kinds: ApcKindFacet[];
  total: number;
}

// Every visible product classified under an APC class (e.g. Mobile = APC-12-A7),
// plus the family facet for the rail. `family` narrows further. Honest-empty in
// mock mode (there is no bundled real inventory) and on any error in live mode
// the caller shows a retry state — never invents products (§19.8).
export async function fetchApcProducts(
  apcClass: string,
  // `near` restricts the result to shops the customer can actually order from
  // (§19.6 k-ring). Pass it on the HOME feed; leave it off for APC browsing and
  // search, which legitimately span the whole catalogue.
  opts: { family?: string; limit?: number; near?: { lat: number; lng: number } | null; viewer?: { lat: number; lng: number } | null } = {},
): Promise<ApcProductsResult> {
  if (!IS_LIVE) return { products: [], families: [], kinds: [], total: 0 };
  const params = new URLSearchParams({ apc_class: apcClass, limit: String(opts.limit ?? 100), view: "card" });
  if (opts.family) params.set("apc_family", opts.family);
  if (opts.near) {
    params.set("lat", String(opts.near.lat));
    params.set("lng", String(opts.near.lng));
  }
  if (opts.viewer) {
    params.set("viewer_lat", String(Math.round(opts.viewer.lat * 1000) / 1000));
    params.set("viewer_lng", String(Math.round(opts.viewer.lng * 1000) / 1000));
  }
  const body = await fetchJson<WireList>(`${BASE_URL}/catalog/products?${params.toString()}`);
  return {
    products: body.items.map(toLiveProduct),
    families: body.families ?? [],
    kinds: body.kinds ?? [],
    total: body.total,
  };
}

// ── One store's header meta (name, category, city, rating, live) ──
export interface StoreMeta {
  id: string;
  /** Public slug ("roy-general-store") — the Website button opens
   *  <backend>/@<handle>, never the raw id. */
  handle: string;
  name: string;
  /** The shop's real number, for the store screen's call button. */
  phone: string;
  type: string;
  ascCode: string | null;
  categoryLabel: string;
  city: string;
  /**
   * The shop's address, for finding the door — above all on a SELF-PICKUP
   * order, where the customer walks there and a coordinate leaves them at the
   * gate. Every part can be absent; nothing here is ever invented (§19.8).
   */
  door: string;
  address: string | null;
  landmark: string | null;
  pincode: string | null;
  state: string | null;
  lat: number | null;
  lng: number | null;
  isLive: boolean;
  rating: number;
  reviewCount: number;
  /** The shop's OWN photos (seller-uploaded, migration 0052) — resolved,
   *  absolute URLs. Empty when the seller hasn't uploaded any; never a
   *  stand-in image (§19.8). */
  logoUrl: string | null;
  coverUrl: string | null;
  gallery: string[];
  /** Weekly hours as the shop set them; null = never set (open when online). */
  businessHours: BusinessHours | null;
  /** The shop's free-delivery amount (0162), ₹: 0 = always free, null = the customer pays. */
  freeDeliveryAbove: number | null;
  verificationPending: boolean | undefined;
}
interface WireStoreMeta {
  id: string;
  handle: string;
  name: string;
  phone: string;
  type: string;
  asc_code: string | null;
  category_label: string;
  city: string;
  door: string;
  address: string | null;
  landmark: string | null;
  pincode: string | null;
  state: string | null;
  lat: number | null;
  lng: number | null;
  is_live: boolean;
  rating: number;
  review_count: number;
  logo_url: string | null;
  cover_url: string | null;
  gallery: string[] | null;
  business_hours?: BusinessHours | null;
  free_delivery_above_cents?: number | null;
  verification_pending?: boolean;
}

// null when the id isn't an approved store (404) or in mock mode — the caller
// then falls back to bundled sample data rather than inventing a store (§19.8).
export async function fetchStoreMeta(storeId: string): Promise<StoreMeta | null> {
  if (!IS_LIVE) return null;
  try {
    const w = await fetchJson<WireStoreMeta>(
      `${BASE_URL}/stores/${encodeURIComponent(storeId)}`,
    );
    return {
      id: w.id,
      handle: w.handle,
      name: w.name,
      phone: w.phone,
      type: w.type,
      ascCode: w.asc_code,
      categoryLabel: w.category_label,
      city: w.city,
      door: w.door ?? "",
      address: w.address ?? null,
      landmark: w.landmark ?? null,
      pincode: w.pincode ?? null,
      state: w.state ?? null,
      lat: w.lat,
      lng: w.lng,
      isLive: w.is_live,
      rating: w.rating,
      reviewCount: w.review_count,
      logoUrl: resolveImage(w.logo_url ?? undefined),
      coverUrl: resolveImage(w.cover_url ?? undefined),
      gallery: (w.gallery ?? []).map(resolveImage).filter((u): u is string => u != null),
      businessHours: w.business_hours ?? null,
      // Absent stays absent: a default of false would now show a "Verified" badge.
      verificationPending: w.verification_pending,
      freeDeliveryAbove: w.free_delivery_above_cents == null ? null : w.free_delivery_above_cents / 100,
    };
  } catch {
    return null;
  }
}

// Full SmartConsumer-style detail: product + GTIN enrichment + stocking stores.
// null when the id doesn't resolve (404) or in mock mode.
function toColourPhotos(
  axis: string | null | undefined,
  images: Record<string, string[]> | undefined,
): ColourPhotos | null {
  if (!axis || !images) return null;
  const byValue: Record<string, string[]> = {};
  for (const [value, refs] of Object.entries(images)) {
    const resolved = (refs ?? []).map(resolveImage).filter((u): u is string => u != null);
    if (resolved.length > 0) byValue[value] = resolved;
  }
  return Object.keys(byValue).length > 0 ? { axis, byValue } : null;
}

export async function fetchProductDetail(id: string): Promise<ProductDetail | null> {
  if (!IS_LIVE) return null;
  try {
    const body = await fetchJson<WireDetail>(
      `${BASE_URL}/catalog/products/${encodeURIComponent(id)}`,
    );
    return {
      product: toLiveProduct(body.product),
      colourPhotos: toColourPhotos(body.product.visual_axis, body.product.axis_images),
      labelOwner: body.product.label_owner ?? null,
      specs: { details: body.specs?.details ?? [], legal: body.specs?.legal ?? [] },
      enrichment: body.enrichment ? toEnrichment(body.enrichment) : null,
      stores: (body.stores ?? []).map(toStockingStore),
      rating: body.rating ?? 0,
      reviewCount: body.review_count ?? 0,
    };
  } catch {
    return null;
  }
}

// ── Product reviews (§ real-buyer gated) ──────────────────────
export async function fetchProductReviews(productId: string, limit = 20): Promise<ProductReviews> {
  if (!IS_LIVE) return { rating: 0, reviewCount: 0, items: [] };
  const body = await fetchJson<WireReviews>(
    `${BASE_URL}/catalog/products/${encodeURIComponent(productId)}/reviews?limit=${limit}`,
  );
  return {
    rating: body.rating,
    reviewCount: body.review_count,
    items: (body.items ?? []).map((r) => ({
      id: r.id, rating: r.rating, comment: r.comment, authorName: r.author_name, createdAt: r.created_at,
    })),
  };
}

// Submit a 1–5★ review. The BE gates on a delivered order containing the
// product; a non-buyer gets a 403, no auth a 401 — both surface to the caller
// (never silently swallowed). Returns the fresh aggregate.
export async function submitProductReview(
  productId: string,
  input: { customerId: string; rating: number; comment?: string; authorName?: string },
): Promise<{ rating: number; reviewCount: number }> {
  const res = await fetch(`${BASE_URL}/catalog/products/${encodeURIComponent(productId)}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer_id: input.customerId,
      rating: input.rating,
      comment: input.comment,
      author_name: input.authorName,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { message?: string }).message ?? `review failed (${res.status})`);
  return { rating: (data as { rating: number }).rating, reviewCount: (data as { review_count: number }).review_count };
}

/** Most one order may take: the shelf, or the shop's ration if lower. The
 *  cart stepper stops here, so the customer is stopped before checkout. */
export function orderCeiling(p: { stockQty: number; maxPerOrder: number | null }): number {
  return p.maxPerOrder != null ? Math.min(p.stockQty, p.maxPerOrder) : p.stockQty;
}

// ── Brands stocked near the customer ──────────────────────────
// GET {BASE}/catalog/brands?lat=&lng= — grouped from what nearby shops actually
// have on the shelf. Replaces the bundled list of famous brands with no shop
// behind them.
export interface NearbyBrand {
  name: string;
  productCount: number;
  shopCount: number;
}

export async function fetchNearbyBrands(lat: number, lng: number): Promise<NearbyBrand[]> {
  if (!IS_LIVE) return []; // mock: no real inventory to group
  const body = await fetchJson<{ items: { brand: string; product_count: number; shop_count: number }[] }>(
    `${BASE_URL}/catalog/brands?lat=${lat}&lng=${lng}`,
  );
  return (body.items ?? []).map((b) => ({ name: b.brand, productCount: b.product_count, shopCount: b.shop_count }));
}

// ── Admin-managed banners / promotions (GET /api/customer/content) ─────────
// Only what an admin published for this area; an empty list shows nothing —
// never the old bundled BANNERS (§19.8).
export interface LiveBanner {
  id: string;
  kind: "banner" | "promotion";
  title: string;
  body: string | null;
  image: string | null;
  link: string | null;
  sponsored: boolean;
}

export type BannerPlacement = "home" | "category" | "store" | "checkout";

export interface BannerQuery {
  state: string | null;
  city: string | null;
  /** Rounded shopper point, so banners aimed at picked areas can find them. */
  lat?: number | null;
  lng?: number | null;
  placement: BannerPlacement;
  category?: string | null; // APC class code on a category page
  storeId?: string | null;  // the shop whose page is open
}

// The token is optional: signed in, it unlocks new/returning and follower
// targeting; signed out, only banners aimed at everyone come back.
async function bannerHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem("apana_access_token").catch(() => null);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchLiveBanners(q: BannerQuery): Promise<LiveBanner[]> {
  if (!IS_LIVE) return [];
  const qs = new URLSearchParams({ placement: q.placement });
  if (q.state) qs.set("state", q.state);
  if (q.city) qs.set("city", q.city);
  if (q.lat != null && q.lng != null) { qs.set("lat", String(q.lat)); qs.set("lng", String(q.lng)); }
  if (q.category) qs.set("category", q.category);
  if (q.storeId) qs.set("store_id", q.storeId);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  let body: { items: { id: string; kind: "banner" | "promotion"; title: string; body: string | null; image_url: string | null; link: string | null; sponsored: boolean }[] };
  try {
    const res = await fetch(`${BASE_URL}/content?${qs.toString()}`, { signal: ctl.signal, headers: await bannerHeaders() });
    if (!res.ok) throw new Error(`content ${res.status}`);
    body = await res.json();
  } finally {
    clearTimeout(timer);
  }
  return (body.items ?? []).map((i) => ({
    id: i.id, kind: i.kind, title: i.title, body: i.body,
    image: resolveImage(i.image_url ?? undefined), link: i.link, sponsored: i.sponsored,
  }));
}

/**
 * A tap on a promoted listing (0147). Sent signed in, because a pay-per-tap
 * listing charges the shop once per customer per day — and only for a tap the
 * server can tie to a real customer. Fire and forget.
 */
export function recordPromotedTap(promotionId: string | null): void {
  if (!IS_LIVE || !promotionId) return;
  bannerHeaders()
    .then((auth) => fetch(`${BASE_URL}/content/${encodeURIComponent(promotionId)}/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify({ type: "click" }),
    }))
    .catch(() => {});
}

// Views count once per banner per app session; taps every time. Fire and
// forget: a lost count must never get in the way of the screen.
const viewedBanners = new Set<string>();
export function recordBannerEvent(id: string, type: "view" | "click"): void {
  if (!IS_LIVE) return;
  if (type === "view") {
    if (viewedBanners.has(id)) return;
    viewedBanners.add(id);
  }
  fetch(`${BASE_URL}/content/${encodeURIComponent(id)}/event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type }),
  }).catch(() => {});
}
