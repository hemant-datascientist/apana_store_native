// ============================================================
// MAPPLS CONFIG — Apana Store
//
// Single source of truth for all MapMyIndia (Mappls) credentials.
// Fill these in from https://apis.mappls.com/console/
//
// HOW TO GET KEYS:
//   1. Sign up at https://apis.mappls.com/console/
//   2. Create a new project → copy the three values below.
//
// SECURITY NOTE:
//   Only the REST key ships: the Map JS SDK URL needs it (unavoidable
//   for client-side map rendering). Search and reverse geocoding go
//   through the backend (services/mapplsService.ts), which holds the
//   OAuth client id/secret — the app has neither.
//
// Defaults (Pune) — used as map centre before GPS fix is obtained.
// ============================================================

// ── Mappls API credentials ────────────────────────────────────
// From the app's .env (gitignored), never written in source: the keys used to sit here and
// so went to GitHub. ⚠ EXPO_PUBLIC_* values are still baked into the APK — anyone can pull
// them out of an installed app, so only the REST key the map SDK needs is read here.
export const MAPPLS_REST_KEY      = process.env.EXPO_PUBLIC_MAPPLS_REST_KEY ?? "";

// ── Default map centre (Pune, Maharashtra) ────────────────────
// Overridden by the user's real GPS location once permission is granted.
export const DEFAULT_LAT  = 18.5204;
export const DEFAULT_LNG  = 73.8567;
export const DEFAULT_ZOOM = 13;

// ── Map JS SDK CDN URLs (loaded inside the WebView) ──────────
// NOTE: only `v` (version) and `layer` (vector|raster) are
// documented query params for map_sdk. Extra params can cause the
// SDK bootstrap to skip registering the `window.mappls` global.
export const MAPPLS_MAP_SDK_JS  = `https://apis.mappls.com/advancedmaps/v1/${MAPPLS_REST_KEY}/map_sdk?layer=vector&v=3.0`;
export const MAPPLS_MAP_SDK_CSS = `https://apis.mappls.com/advancedmaps/v1/${MAPPLS_REST_KEY}/map_sdk_plugins?layer=vector&v=3.0`;
