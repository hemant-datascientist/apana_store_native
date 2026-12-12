// ============================================================
// MAPPLS SERVICE — Apana Store
//
// Place search and reverse geocoding for the location screens.
// Both go through Apana's backend (`/api/map/*`), which holds the
// Mappls OAuth client secret. The app never mints a Mappls token:
// a secret inside an APK is a secret anyone can unzip.
//
// The map itself (MapplsWebView) still loads the SDK with the REST key —
// the SDK needs it in the page; restrict that key by app in the console.
// ============================================================

import { effectiveOrigin } from "../lib/backendOverride";

const TIMEOUT_MS = 10_000;

// ── Shared types ──────────────────────────────────────────────

export interface PlaceSuggestion {
  eLoc:         string;
  placeName:    string;
  placeAddress: string;
  city:         string;
  state:        string;
  pincode:      string;
  lat:          number;
  lng:          number;
}

export interface ReverseGeocodeResult {
  formattedAddress: string;
  area:             string;
  city:             string;
  state:            string;
  pincode:          string;
}

// GET on the live backend origin (follows a connect-QR scan), with a timeout
// so a dead tunnel ends as "no result" instead of a spinner forever.
async function getMap<T>(path: string): Promise<T | null> {
  const origin = effectiveOrigin();
  if (!origin) return null;
  const ctrl  = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${origin}/api/map${path}`, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ── reverseGeocode ────────────────────────────────────────────
// GPS lat/lng → human-readable address (location-access screen).
export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<ReverseGeocodeResult | null> {
  const r = await getMap<{
    formattedAddress?: string; area?: string; city?: string; state?: string; pincode?: string;
  }>(`/reverse?lat=${lat}&lng=${lng}`);
  if (!r) return null;
  return {
    formattedAddress: r.formattedAddress ?? "",
    area:             r.area             ?? "",
    city:             r.city             ?? "",
    state:            r.state            ?? "",
    pincode:          r.pincode          ?? "",
  };
}

// ── autosuggest ───────────────────────────────────────────────
// Debounced place search for the location-access + address screens.
export async function autosuggest(query: string): Promise<PlaceSuggestion[]> {
  if (!query.trim()) return [];
  const list = await getMap<Array<Omit<PlaceSuggestion, "lat" | "lng">>>(
    `/autocomplete?q=${encodeURIComponent(query)}`,
  );
  if (!Array.isArray(list)) return [];

  // Mappls ranks without regard to the rest of what was typed: "Devendra Nagar Jalgaon"
  // put a Raipur Devendra Nagar first. Results naming more of the typed words come first;
  // ties keep Mappls's order (sort is stable).
  const words = query.toLowerCase().split(/[\s,]+/).filter(w => w.length > 2);
  const hits = (x: { placeName: string; placeAddress: string }) => {
    const text = `${x.placeName} ${x.placeAddress}`.toLowerCase();
    return words.filter(w => text.includes(w)).length;
  };

  return [...list]
    .sort((x, y) => hits(y) - hits(x))
    .map(s => ({
      ...s,
      // Mappls search returns no coordinates: NaN (= no point, see isUsablePoint),
      // never 0 — 0,0 is the Atlantic. The pick then opens the pin screen.
      lat: NaN,
      lng: NaN,
    }));
}
