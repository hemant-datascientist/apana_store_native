// ============================================================
// MAPPLS WEB VIEW — Apana Store
//
// Reusable real map component powered by MapMyIndia (Mappls)
// Map JS SDK v3, rendered inside react-native-webview.
//
// Why WebView:
//   The Mappls React Native SDK requires bare-workflow native
//   modules. react-native-webview (already installed) lets us
//   embed the Mappls Map JS SDK without any native code changes,
//   keeping the project in Expo managed workflow.
//
// Architecture:
//   • This component generates an HTML string that loads the
//     Mappls Map JS SDK from their CDN.
//   • Initial markers, centre, and zoom are baked into the HTML.
//   • RN → WebView: injectJavaScript() syncs marker / route /
//     user-location prop changes after mount (so parents can
//     update them reactively instead of imperatively).
//   • WebView → RN: window.ReactNativeWebView.postMessage() for
//     tap events (markerPress, mapPress), ready / error events.
//
// Robustness:
//   • SDK-load error handler (network / bad key / CDN down).
//   • 12 s in-page init timeout — fires mapError if Mappls never
//     finishes booting (e.g. invalid REST key).
//   • 15 s RN-side timeout — parent notified via onMapError.
//   • Pending-action queue inside the page — any RN → WebView
//     messages that arrive before the map is ready are buffered
//     and replayed once `mappls.ready` fires.
//   • Guarded render functions — no crash if `map` is undefined.
//
// TODO (when Mappls React Native SDK is production-ready):
//   Replace this component with @mappls/map-react-native-sdk.
//   The props interface (MapMarker, MapplsWebViewProps) stays
//   the same — only the render implementation changes.
//
// Props:
//   markers       — store / partner pins (auto-syncs on change)
//   center        — initial lat/lng focus (only applied on mount;
//                   use panTo() imperatively for runtime changes)
//   zoom          — initial zoom level (1–18)
//   height        — pixel height of the map container
//   showUserDot   — render the "You are here" marker
//   userLocation  — lat/lng of the device's GPS fix
//   routeLine     — [origin, destination] route (auto-syncs)
//   onMarkerPress — fired when a store pin is tapped
//   onMapPress    — fired when the bare map canvas is tapped
//   onCenterChanged — fired ~180 ms after the map settles from a pan/zoom.
//                   Powers "drag the map under a fixed crosshair", the way a
//                   doorstep is picked: the thumb never covers the target.
//   onMapReady    — fired once the Mappls SDK finishes loading
//   onMapError    — fired if the SDK fails to load in time
//   isDark        — pass isDark from useTheme() for map style
// ============================================================

import React, {
  useRef, useState, useCallback, useEffect,
  useMemo, forwardRef, useImperativeHandle, type ComponentRef,
} from "react";
import {
  View, StyleSheet, ActivityIndicator,
  StyleProp, ViewStyle,
} from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import {
  MAPPLS_MAP_SDK_JS,
  MAPPLS_MAP_SDK_CSS,
  DEFAULT_LAT,
  DEFAULT_LNG,
  DEFAULT_ZOOM,
} from "../../config/mapplsConfig";

// ── Types ─────────────────────────────────────────────────────

export interface MapMarker {
  id:        string;
  lat:       number;
  lng:       number;
  title:     string;          // shown in popup
  subtitle?: string;          // second line in popup
  color?:    string;          // hex — tints the default pin
  icon?:     "store" | "partner" | "customer" | "pin";
  isLive?:   boolean;         // reserved for future pulse animation
  isOpen?:   boolean;         // closed stores get a greyed pin
}

// Filled area overlay. Preferred shape is GeoJSON MultiPolygon
// coordinates ([lng,lat], holes preserved) rendered through one MapLibre
// fill layer — the same polygon system the Testing/ harness proved out.
// `paths` (one lat/lng ring) is the legacy form, still accepted.
export interface MapPolygon {
  id:            string;
  // GeoJSON MultiPolygon coordinates — [[[ [lng,lat], … ]], …]
  coordinates?:  number[][][][];
  paths?:        Array<{ lat: number; lng: number }>;
  // H3 cell indexes for a honeycomb overlay — expanded to hexagons IN the
  // WebView (h3-js) so a large set (a whole district, ~17k cells) transfers as
  // compact strings instead of megabytes of pre-expanded coordinates.
  cells?:        string[];
  fillColor?:    string;      // hex (default Apana Blue)
  fillOpacity?:  number;      // 0–1 (default 0.45, the harness value)
  outlineColor?: string;      // hairline fill-outline-color (default = fill)
  strokeColor?:  string;      // thin top border colour (the crisp centreline)
  strokeWeight?: number;      // thin top border px; 0 = no top line
  // Optional heavier "casing" drawn UNDER the thin line → a cased
  // (thick + thin) cartographic border on every polygon. Absent / 0 = a
  // plain single-line border (back-compatible).
  casingColor?:   string;     // thick underlay colour (default white halo)
  casingWeight?:  number;     // thick underlay px; 0 = no casing
  casingOpacity?: number;     // 0–1 (default 0.9)
}

export interface MapplsWebViewHandle {
  // Imperatively update markers without re-mounting the WebView
  setMarkers: (markers: MapMarker[]) => void;
  // Smoothly pan the map to a new centre
  panTo:      (lat: number, lng: number, zoom?: number) => void;
  // Draw / redraw a route line between two coords
  drawRoute:  (route: Array<{ lat: number; lng: number }>) => void;
  // Step the zoom level by ±1 (custom control rail)
  zoomIn:     () => void;
  zoomOut:    () => void;
}

interface MapplsWebViewProps {
  markers?:       MapMarker[];
  polygons?:      MapPolygon[];
  center?:        { lat: number; lng: number };
  zoom?:          number;
  height:         number;
  zoomControl?:   boolean;   // native +/- buttons (default true; hide when a custom rail is used)
  showUserDot?:   boolean;
  userLocation?:  { lat: number; lng: number };
  routeLine?:     Array<{ lat: number; lng: number }>;
  onMarkerPress?: (id: string) => void;
  onMapPress?:    () => void;
  /** Map settled after a pan/zoom. Debounced — NOT one call per frame. */
  onCenterChanged?: (lat: number, lng: number) => void;
  onMapReady?:    () => void;
  onMapError?:    (reason: string) => void;
  onMapDiag?:     (caps: Record<string, boolean>) => void;
  onPolygonStatus?: (s: { id: string; ok: boolean; err: string }) => void;
  isDark?:        boolean;
  style?:         StyleProp<ViewStyle>;
}

// ── HTML builder ──────────────────────────────────────────────
// Generates the full HTML page injected into the WebView.
// Called once on mount — subsequent updates go via injectJavaScript.

function buildMapHTML(opts: {
  sdkJsUrl:     string;
  sdkCssUrl:    string;
  centerLat:    number;
  centerLng:    number;
  zoom:         number;
  markers:      MapMarker[];
  polygons:     MapPolygon[];
  showUserDot:  boolean;
  userLat?:     number;
  userLng?:     number;
  routeLine?:   Array<{ lat: number; lng: number }>;
  isDark:       boolean;
  zoomControl:  boolean;
}): string {
  const markersJson  = JSON.stringify(opts.markers || []);
  const polygonsJson = JSON.stringify(opts.polygons || []);
  const routeJson    = opts.routeLine ? JSON.stringify(opts.routeLine) : "null";
  const mapBg       = opts.isDark ? "#0D1F35" : "#E8F4FD";
  const markerColors: Record<string, string> = {
    store:    "#0F4C81",
    partner:  "#3B82F6",
    customer: "#16A34A",
    pin:      "#EF4444",
  };

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"/>
  <link rel="stylesheet" href="${opts.sdkCssUrl}"/>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    html,body,#map { width:100%; height:100%; background:${mapBg}; }
    /* Popup style */
    .mp-popup { font-family: sans-serif; min-width: 140px; }
    .mp-popup-title { font-weight:700; font-size:13px; color:#111; margin-bottom:2px; }
    .mp-popup-sub   { font-size:11px; color:#555; }
  </style>

  <!-- Preamble: set up global error handler BEFORE SDK loads so
       the <script onerror> hook below can call it. -->
  <script>
    (function(){
      window._mapplsErrored = false;
      window.handleSdkError = function(reason) {
        if (window._mapplsErrored) return;
        window._mapplsErrored = true;
        if (window.ReactNativeWebView) {
          try {
            window.ReactNativeWebView.postMessage(
              JSON.stringify({ type: 'mapError', reason: reason || 'sdk_error' })
            );
          } catch(e) {}
        }
      };
    })();
  </script>

  <!-- Mappls Map JS SDK (CDN). onerror fires if the CDN is down
       or the REST key is invalid. -->
  <script src="${opts.sdkJsUrl}" onerror="handleSdkError('cdn_load_failed')"></script>
  <!-- h3-js (UMD) so the page can expand H3 cell indexes into hexagons
       locally. The app ships a compact cell-index list instead of megabytes
       of pre-expanded polygon coordinates, so a whole district's r8
       honeycomb (~17k cells) actually transfers + renders. -->
  <script src="https://cdn.jsdelivr.net/npm/h3-js@4/dist/h3-js.umd.js" onerror="window._h3Failed=true"></script>
</head>
<body>
  <div id="map"></div>

  <script>
    // ── State ────────────────────────────────────────────────
    var map             = null;
    var userMarker      = null;
    var routeLayer      = null;
    var markerMap       = {};            // id → mappls.Marker (fallback path)
    var polygonMap      = {};            // id → mappls.Polygon
    var storesClickBound= false;         // GL store-layer click bound once
    var mapInitialized  = false;         // set once 'load' fires or fallback runs
    var pendingActions  = [];            // RN → WebView messages queued before init
    var COLORS          = ${JSON.stringify(markerColors)};

    // ── Helpers ──────────────────────────────────────────────
    function postToRN(msg) {
      if (window.ReactNativeWebView) {
        try { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); } catch(e) {}
      }
    }

    // ── Marker rendering ─────────────────────────────────────
    // Store pins render as a single MapLibre GL circle layer (the vector SDK
    // is MapLibre underneath — this is reliable and colour-data-driven,
    // unlike custom data-URI marker icons which the SDK drops silently).
    // Falls back to default SDK pins only if the GL layer APIs are absent.
    function storesFC(markers) {
      var feats = [];
      (markers || []).forEach(function(m) {
        if (!m || !m.lat || !m.lng) return;
        var c = COLORS[m.icon || 'pin'] || m.color || '#0F4C81';
        feats.push({
          type: 'Feature',
          properties: { id: m.id, color: c, open: (m.isOpen !== false) },
          geometry: { type: 'Point', coordinates: [m.lng, m.lat] },
        });
      });
      return { type: 'FeatureCollection', features: feats };
    }

    function renderMarkers(markers) {
      if (!map || !markers) return;

      // Preferred: GL circle layer (one source, all pins).
      if (map.addSource && map.addLayer) {
        var fc = storesFC(markers);
        function doStores() {
          try {
            if (map.getSource && map.getSource('stores-src')) {
              map.getSource('stores-src').setData(fc);
            } else {
              map.addSource('stores-src', { type: 'geojson', data: fc });
              map.addLayer({ id: 'stores-halo', type: 'circle', source: 'stores-src',
                paint: { 'circle-radius': 15, 'circle-color': ['get', 'color'],
                  'circle-opacity': ['case', ['get', 'open'], 0.20, 0.10] } });
              map.addLayer({ id: 'stores-core', type: 'circle', source: 'stores-src',
                paint: { 'circle-radius': 8, 'circle-color': ['get', 'color'],
                  'circle-opacity': ['case', ['get', 'open'], 1, 0.5],
                  'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' } });
            }
            if (!storesClickBound && map.on) {
              map.on('click', 'stores-core', function(e) {
                try {
                  var f = e.features && e.features[0];
                  if (f && f.properties) postToRN({ type: 'markerPress', id: f.properties.id });
                } catch(err) {}
              });
              try {
                map.on('mouseenter', 'stores-core', function(){ map.getCanvas().style.cursor = 'pointer'; });
                map.on('mouseleave', 'stores-core', function(){ map.getCanvas().style.cursor = ''; });
              } catch(e) {}
              storesClickBound = true;
            }
          } catch(e) {}
        }
        try {
          if (map.isStyleLoaded && !map.isStyleLoaded()) {
            if (map.once) map.once('load', doStores);
            if (map.on)   map.on('styledata', doStores);
          } else {
            doStores();
          }
          return; // GL path taken
        } catch(e) {}
      }

      // Fallback: default SDK pins (no custom data-URI icon).
      var keep = {};
      markers.forEach(function(m){ if (m && m.id) keep[m.id] = true; });
      Object.keys(markerMap).forEach(function(id) {
        if (!keep[id]) {
          try { markerMap[id].remove && markerMap[id].remove(); } catch(e) {}
          delete markerMap[id];
        }
      });

      markers.forEach(function(m) {
        if (!m || !m.lat || !m.lng) return;
        var pos = { lat: m.lat, lng: m.lng };

        if (markerMap[m.id]) {
          try { markerMap[m.id].setPosition && markerMap[m.id].setPosition(pos); } catch(e) {}
          return;
        }

        try {
          var marker = new mappls.Marker({
            map:       map,
            position:  pos,
            fitbounds: false,
            popupHtml: [
              '<div class="mp-popup">',
                '<div class="mp-popup-title">' + (m.title || '') + '</div>',
                m.subtitle ? '<div class="mp-popup-sub">' + m.subtitle + '</div>' : '',
              '</div>'
            ].join(''),
            popupOptions: { openPopup: false },
          });

          if (marker && marker.addListener) {
            marker.addListener('click', function() {
              postToRN({ type: 'markerPress', id: m.id });
            });
          }

          markerMap[m.id] = marker;
        } catch(e) {}
      });
    }

    // ── Route line ───────────────────────────────────────────
    function drawRoute(routeLine) {
      if (!map || !routeLine || !routeLine.length) return;

      if (routeLayer) {
        try { routeLayer.remove && routeLayer.remove(); } catch(e) {}
        routeLayer = null;
      }

      // Accept both [{lat,lng}] and [[lat,lng]] formats
      var path = routeLine.map(function(p) {
        return Array.isArray(p) ? { lat: p[0], lng: p[1] } : p;
      });

      try {
        routeLayer = new mappls.Polyline({
          map:           map,
          paths:         path,
          strokeColor:   '#3B82F6',
          strokeOpacity: 0.85,
          strokeWeight:  4,
        });
      } catch(e) {}
    }

    // ── Polygon overlays (e.g. an area coverage shape) ───────
    // Three renderers, most-reliable-first, so the FILLED area shows on
    // any SDK build:
    //   1. a MapLibre GL fill layer (the vector SDK is MapLibre under the
    //      hood — addSource/addLayer gives a true filled polygon)
    //   2. mappls.Polygon (best-effort; some builds omit it)
    //   3. a closed Polyline tracing the ring (always renders the border)
    function glRemove(entry) {
      try { if (entry.glTimer) clearInterval(entry.glTimer); } catch(e) {}
      // Layers before the source; thin line and thick casing before the fill.
      try { if (entry.glLine   && map.getLayer && map.getLayer(entry.glLine))   map.removeLayer(entry.glLine); } catch(e) {}
      try { if (entry.glCasing && map.getLayer && map.getLayer(entry.glCasing)) map.removeLayer(entry.glCasing); } catch(e) {}
      try { if (entry.glLyr    && map.getLayer && map.getLayer(entry.glLyr))    map.removeLayer(entry.glLyr); } catch(e) {}
      try { if (entry.glSrc    && map.getSource && map.getSource(entry.glSrc))  map.removeSource(entry.glSrc); } catch(e) {}
    }

    function renderPolygons(polygons) {
      if (!map) return;
      polygons = polygons || [];

      // Remove stale entries
      var keep = {};
      polygons.forEach(function(p){ if (p && p.id) keep[p.id] = true; });
      Object.keys(polygonMap).forEach(function(id) {
        if (!keep[id]) {
          var stale = polygonMap[id] || {};
          try { stale.fill && stale.fill.remove && stale.fill.remove(); } catch(e) {}
          try { stale.line && stale.line.remove && stale.line.remove(); } catch(e) {}
          try { stale.casingLine && stale.casingLine.remove && stale.casingLine.remove(); } catch(e) {}
          glRemove(stale);
          delete polygonMap[id];
        }
      });

      // Add new entries (immutable-by-id: existing ids are left as-is)
      polygons.forEach(function(p) {
        if (!p || !p.id) return;
        if (!((p.coordinates && p.coordinates.length) || (p.paths && p.paths.length) || (p.cells && p.cells.length))) return;
        if (polygonMap[p.id]) return;
        var fill    = p.fillColor || '#0F4C81';
        var op      = (p.fillOpacity != null) ? p.fillOpacity : 0.45;
        var outline = p.outlineColor || fill;
        var color   = p.strokeColor || fill;
        var weight  = (p.strokeWeight != null) ? p.strokeWeight : 0;
        var casing  = p.casingColor || '#ffffff';
        var casingW = (p.casingWeight != null) ? p.casingWeight : 0;
        var casingO = (p.casingOpacity != null) ? p.casingOpacity : 0.9;
        var entry = {};

        // Geometry builder — deferred (a function, not a value) so the cells
        // path can wait for h3-js to finish loading, retried by doAdd's loop.
        //   p.cells       -> expand each H3 index to a hexagon here, in-page,
        //                    via h3-js (compact transfer; the only way a whole
        //                    district's ~17k-cell honeycomb renders at all).
        //   p.coordinates -> MultiPolygon straight through (holes intact).
        //   p.paths       -> one closed ring (legacy).
        function buildGeometry() {
          if (p.cells && p.cells.length) {
            if (!window.h3 || typeof window.h3.cellToBoundary !== 'function') return null;
            var polys = [];
            for (var i = 0; i < p.cells.length; i++) {
              try {
                var hex = window.h3.cellToBoundary(p.cells[i], true); // [lng,lat], closed
                if (hex && hex.length >= 4) polys.push([hex]);
              } catch(e) {}
            }
            return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
          }
          if (p.coordinates && p.coordinates.length) {
            return { type: 'MultiPolygon', coordinates: p.coordinates };
          }
          var ring = p.paths.map(function(pt){ return [pt.lng, pt.lat]; });
          var f0 = ring[0], fN = ring[ring.length - 1];
          if (f0[0] !== fN[0] || f0[1] !== fN[1]) ring.push(f0);
          return { type: 'Polygon', coordinates: [ring] };
        }

        // GL renderer (the Testing/ harness pattern): one geojson source, a
        // fill layer, and — when weight > 0 — a line layer for the border.
        // A fill layer can only draw a 1 px hairline via fill-outline-color,
        // so a real, width-controllable border needs that second layer.
        //
        // The wrapper may not expose addSource/addLayer until the style has
        // loaded, and an entry is immutable-by-id, so a single missed attempt
        // used to lose the fill forever. Now: try immediately, re-try on map
        // events, AND poll until it lands (<= 10s).
        (function(pid, buildGeometry, fill, op, outline, stroke, weight, casing, casingW, casingO){
          var srcId    = 'cov-src-'    + pid;
          var lyrId    = 'cov-fill-'   + pid;
          var casingId = 'cov-casing-' + pid;
          var lineId   = 'cov-line-'   + pid;
          entry.glSrc = srcId;
          entry.glLyr = lyrId;
          if (casingW > 0) entry.glCasing = casingId;
          if (weight > 0)  entry.glLine   = lineId;
          var lastErr = '';
          function doAdd(){
            try {
              if (!map.addSource || !map.addLayer) { lastErr = 'no addSource/addLayer'; return false; }
              if (map.isStyleLoaded && !map.isStyleLoaded()) { lastErr = 'style not loaded'; return false; }
              if (map.getSource && map.getSource(srcId)) return true;
              var geometry = buildGeometry();
              if (!geometry) { lastErr = 'geometry not ready (h3 loading?)'; return false; }
              map.addSource(srcId, {
                type: 'geojson',
                data: { type: 'Feature', properties: {}, geometry: geometry },
              });
              map.addLayer({
                id: lyrId, type: 'fill', source: srcId,
                paint: {
                  'fill-color': fill,
                  'fill-opacity': op,
                  'fill-outline-color': outline,
                },
              });
              // Cased border: thick casing FIRST (drawn underneath), then the
              // thin crisp line on top. Layers stack in insertion order, so
              // this order gives the thin line a clean thick halo on every ring.
              //
              // MITER joins + BUTT caps (NOT round): the real boundary is an H3
              // hex staircase; round joins on a thick line smear the hex steps
              // into a blob (reads as a circle). Miter keeps every corner sharp
              // so the true district/sub-district structure stays visible.
              if (casingW > 0) {
                map.addLayer({
                  id: casingId, type: 'line', source: srcId,
                  layout: { 'line-join': 'miter', 'line-cap': 'butt', 'line-miter-limit': 8 },
                  paint: {
                    'line-color': casing,
                    'line-width': casingW,
                    'line-opacity': casingO,
                  },
                });
              }
              if (weight > 0) {
                map.addLayer({
                  id: lineId, type: 'line', source: srcId,
                  layout: { 'line-join': 'miter', 'line-cap': 'butt', 'line-miter-limit': 8 },
                  paint: {
                    'line-color': stroke,
                    'line-width': weight,
                    'line-opacity': 0.95,
                  },
                });
              }
              return true;
            } catch(e) { lastErr = (e && e.message) ? e.message : 'addLayer threw'; return false; }
          }
          function report(ok){ postToRN({ type: 'polygonStatus', id: pid, ok: ok, err: ok ? '' : lastErr }); }
          if (doAdd()) { report(true); return; }
          try { if (map.on) { map.on('load', doAdd); map.on('styledata', doAdd); } } catch(e) {}
          var tries = 0;
          entry.glTimer = setInterval(function(){
            if (doAdd()) { clearInterval(entry.glTimer); entry.glTimer = null; report(true); }
            else if (++tries >= 40) { clearInterval(entry.glTimer); entry.glTimer = null; report(false); }
          }, 250);
        })(p.id, buildGeometry, fill, op, outline, color, weight, casing, casingW, casingO);

        // Legacy border polyline — fallback only for SDK builds without the
        // GL layer APIs (otherwise the line layer above already drew the
        // border, and this would double-stroke it).
        var hasGl = !!(map.addSource && map.addLayer);
        if (!hasGl && (weight > 0 || casingW > 0) && p.paths && p.paths.length) {
          try {
            var loop = p.paths.slice();
            var a = loop[0], b = loop[loop.length - 1];
            if (a && b && (a.lat !== b.lat || a.lng !== b.lng)) loop.push(a);
            // Thick casing first (under), then the thin line on top.
            if (casingW > 0) {
              entry.casingLine = new mappls.Polyline({
                map:           map,
                paths:         loop,
                strokeColor:   casing,
                strokeOpacity: casingO,
                strokeWeight:  casingW,
              });
            }
            if (weight > 0) {
              entry.line = new mappls.Polyline({
                map:           map,
                paths:         loop,
                strokeColor:   color,
                strokeOpacity: 0.95,
                strokeWeight:  weight,
              });
            }
          } catch(e) {}
        }

        polygonMap[p.id] = entry;
      });
    }

    // ── User location dot ────────────────────────────────────
    // Renders the familiar "blue dot": a solid core with a white ring and a
    // soft halo, so the customer instantly recognises where they are.
    // Preferred path is a MapLibre GL circle (the vector SDK is MapLibre
    // underneath — reliable, and it re-positions by just updating the source).
    // Falls back to the SDK's default pin only if the GL layer APIs are absent.
    function addUserDot(lat, lng) {
      if (!map || !lat || !lng) return;
      var data = { type: 'Feature', properties: {},
        geometry: { type: 'Point', coordinates: [lng, lat] } };

      if (map.addSource && map.addLayer) {
        function doAddUser() {
          try {
            if (map.getSource && map.getSource('user-loc-src')) {
              map.getSource('user-loc-src').setData(data);   // move existing dot
              return;
            }
            map.addSource('user-loc-src', { type: 'geojson', data: data });
            map.addLayer({ id: 'user-loc-halo', type: 'circle', source: 'user-loc-src',
              paint: { 'circle-radius': 18, 'circle-color': '#3B82F6', 'circle-opacity': 0.16 } });
            map.addLayer({ id: 'user-loc-core', type: 'circle', source: 'user-loc-src',
              paint: { 'circle-radius': 7, 'circle-color': '#2563EB',
                'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' } });
          } catch(e) {}
        }
        try {
          if (map.isStyleLoaded && !map.isStyleLoaded()) {
            if (map.once) map.once('load', doAddUser);
            if (map.on)   map.on('styledata', doAddUser);
          } else {
            doAddUser();
          }
          return;   // GL path taken — don't also drop a pin
        } catch(e) {}
      }

      // Fallback: SDK default pin with a "You are here" popup.
      if (userMarker) {
        try { userMarker.remove && userMarker.remove(); } catch(e) {}
      }
      try {
        userMarker = new mappls.Marker({
          map:          map,
          position:     { lat: lat, lng: lng },
          fitbounds:    false,
          draggable:    false,
          popupHtml:    '<div class="mp-popup"><div class="mp-popup-title">You are here</div></div>',
          popupOptions: { openPopup: true },
        });
      } catch(e) {}
    }

    // ── Action dispatcher ────────────────────────────────────
    function executeAction(msg) {
      if (!msg || !map) return;
      if (msg.type === 'setMarkers')      renderMarkers(msg.markers);
      else if (msg.type === 'setPolygons') renderPolygons(msg.polygons);
      else if (msg.type === 'panTo') {
        try {
          map.setCenter({ lat: msg.lat, lng: msg.lng });
          if (msg.zoom) map.setZoom(msg.zoom);
        } catch(e) {}
      }
      else if (msg.type === 'zoomBy') {
        try {
          var z = (typeof map.getZoom === 'function') ? map.getZoom() : 12;
          map.setZoom(Math.max(3, Math.min(18, (z || 12) + msg.delta)));
        } catch(e) {}
      }
      else if (msg.type === 'setUserLocation') addUserDot(msg.lat, msg.lng);
      else if (msg.type === 'drawRoute')       drawRoute(msg.route);
    }

    // Called from RN via injectJavaScript. If the map isn't ready
    // yet, queue the message and replay when initialisation finishes.
    function handleRNMessage(e) {
      try {
        var msg = JSON.parse(e.data);
        if (!mapInitialized) { pendingActions.push(msg); return; }
        executeAction(msg);
      } catch(err) {}
    }
    window.handleRNMessage = handleRNMessage;

    // ── Map canvas tap → notify RN ───────────────────────────
    function onMapClick() {
      postToRN({ type: 'mapPress' });
    }

    // ── Map settled after a pan/zoom → notify RN ─────────────
    // Powers "drag the map under a fixed crosshair", which is how every
    // q-commerce app picks a doorstep: the thumb never covers the target, and
    // the pin is always at a known screen position. Tap-to-place would put the
    // finger exactly where the user needs to look.
    //
    // Emitted on IDLE, not on every frame of the drag — a message per frame
    // would flood the bridge and each one triggers a reverse-geocode upstream.
    var centerTimer = null;
    function reportCenter() {
      try {
        var c = map.getCenter ? map.getCenter() : null;
        if (!c) return;
        var lat = (typeof c.lat === 'function') ? c.lat() : c.lat;
        var lng = (typeof c.lng === 'function') ? c.lng() : c.lng;
        if (typeof lat !== 'number' || typeof lng !== 'number') return;
        postToRN({ type: 'centerChanged', lat: lat, lng: lng });
      } catch(e) {}
    }
    function onMapIdle() {
      if (centerTimer) clearTimeout(centerTimer);
      centerTimer = setTimeout(reportCenter, 180);
    }

    // ── Init sequence ────────────────────────────────────────
    function finishInit() {
      if (mapInitialized) return;
      mapInitialized = true;

      // Initial markers baked into the HTML on mount
      renderMarkers(${markersJson});

      // Initial polygon overlays baked in on mount
      renderPolygons(${polygonsJson});

      // User dot (if provided at mount)
      ${opts.showUserDot && opts.userLat && opts.userLng
        ? `addUserDot(${opts.userLat}, ${opts.userLng});`
        : ''}

      // Route line (if provided at mount)
      ${opts.routeLine ? `drawRoute(${routeJson});` : ''}

      // Map tap listener
      try { map.addListener('click', onMapClick); } catch(e) {}

      // Centre-settled listener. Several event names are attached because the
      // Mappls build in the field is a MapLibre fork on some versions and a
      // Google-style API on others — 'idle' exists on one, 'dragend'/'zoomend'
      // on the other. Attaching all three costs nothing (they debounce into the
      // same call) and means the crosshair keeps working across SDK builds
      // instead of silently going dead after a CDN bump.
      ['idle', 'dragend', 'zoomend', 'moveend'].forEach(function(evt) {
        try { if (map.on) map.on(evt, onMapIdle); } catch(e) {}
        try { if (map.addListener) map.addListener(evt, onMapIdle); } catch(e) {}
      });

      // Replay any RN messages that arrived before init
      var queued = pendingActions.slice();
      pendingActions = [];
      queued.forEach(executeAction);

      // Report which overlay-fill APIs this SDK build exposes — lets the
      // app know whether the GL fill / mappls.Polygon path is available.
      try {
        postToRN({ type: 'mapDiag', caps: {
          polygon:   (typeof mappls !== 'undefined' && typeof mappls.Polygon === 'function'),
          geojson:   (typeof mappls !== 'undefined' && (typeof mappls.GeoJSON === 'function' || typeof mappls.GeoJson === 'function')),
          addLayer:  !!(map && map.addLayer),
          addSource: !!(map && map.addSource),
          styleFn:   !!(map && map.isStyleLoaded),
        }});
      } catch(e) {}

      postToRN({ type: 'mapReady' });
    }

    // Mappls' SDK bootstrap defines window.mappls asynchronously
    // (it fetches sub-modules after the first script runs), so we
    // poll for it instead of failing immediately.
    function waitForMappls(cb, attempts) {
      attempts = attempts || 0;
      if (typeof mappls !== 'undefined' && typeof mappls.Map === 'function') {
        cb();
        return;
      }
      if (attempts > 150) {           // 150 × 100 ms = 15 s
        handleSdkError('mappls_undefined');
        return;
      }
      setTimeout(function(){ waitForMappls(cb, attempts + 1); }, 100);
    }

    function buildMap() {
      try {
        map = new mappls.Map('map', {
          center:      { lat: ${opts.centerLat}, lng: ${opts.centerLng} },
          zoom:        ${opts.zoom},
          zoomControl: ${opts.zoomControl},
          location:    false,
        });

        // 'load' isn't reliably fired across all Mappls SDK
        // versions, so set a short fallback timer too.
        var loadFallback = setTimeout(finishInit, 1500);
        try {
          map.addListener('load', function() {
            clearTimeout(loadFallback);
            finishInit();
          });
        } catch(e) { /* rely on fallback */ }
      } catch(e) {
        handleSdkError('map_construct_failed: ' + (e && e.message ? e.message : ''));
      }
    }

    function initMap() {
      waitForMappls(function() {
        // mappls.ready is the canonical "SDK is fully usable" hook.
        // Some SDK versions fire it synchronously, others after a tick.
        try {
          if (typeof mappls.ready === 'function') {
            mappls.ready(buildMap);
          } else {
            buildMap();
          }
        } catch(e) {
          handleSdkError('ready_failed: ' + (e && e.message ? e.message : ''));
        }
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initMap);
    } else {
      initMap();
    }

    // In-page init timeout — notifies RN if the map never finishes
    // booting (invalid REST key, rate-limited, silent failure).
    // Generous because waitForMappls itself can take up to 15 s.
    setTimeout(function() {
      if (!mapInitialized) handleSdkError('init_timeout');
    }, 25000);
  </script>
</body>
</html>`;
}

// ── Component ─────────────────────────────────────────────────

const MapplsWebView = forwardRef<MapplsWebViewHandle, MapplsWebViewProps>(
  function MapplsWebView(
    {
      markers      = [],
      polygons     = [],
      center,
      zoom         = DEFAULT_ZOOM,
      height,
      zoomControl  = true,
      showUserDot  = false,
      userLocation,
      routeLine,
      onMarkerPress,
      onMapPress,
      onCenterChanged,
      onMapReady,
      onMapError,
      onMapDiag,
      onPolygonStatus,
      isDark       = false,
      style,
    },
    ref,
  ) {
    const webViewRef          = useRef<ComponentRef<typeof WebView>>(null);
    const [mapReady, setReady] = useState(false);
    const [hasErrored, setErr] = useState(false);

    const centerLat = center?.lat ?? DEFAULT_LAT;
    const centerLng = center?.lng ?? DEFAULT_LNG;

    // ── Imperative API exposed to parent ──────────────────────
    // Kept for backward compatibility — but the prop-driven
    // auto-sync below means callers usually don't need this.
    useImperativeHandle(ref, () => ({
      setMarkers(newMarkers: MapMarker[]) {
        webViewRef.current?.injectJavaScript(
          `window.handleRNMessage({ data: JSON.stringify({ type: 'setMarkers', markers: ${JSON.stringify(newMarkers)} }) }); true;`,
        );
      },
      panTo(lat: number, lng: number, z?: number) {
        webViewRef.current?.injectJavaScript(
          `window.handleRNMessage({ data: JSON.stringify({ type: 'panTo', lat: ${lat}, lng: ${lng}, zoom: ${z ?? zoom} }) }); true;`,
        );
      },
      drawRoute(route: Array<{ lat: number; lng: number }>) {
        webViewRef.current?.injectJavaScript(
          `window.handleRNMessage({ data: JSON.stringify({ type: 'drawRoute', route: ${JSON.stringify(route)} }) }); true;`,
        );
      },
      zoomIn() {
        webViewRef.current?.injectJavaScript(
          `window.handleRNMessage({ data: JSON.stringify({ type: 'zoomBy', delta: 1 }) }); true;`,
        );
      },
      zoomOut() {
        webViewRef.current?.injectJavaScript(
          `window.handleRNMessage({ data: JSON.stringify({ type: 'zoomBy', delta: -1 }) }); true;`,
        );
      },
    }), [zoom]);

    // ── Messages from the WebView ─────────────────────────────
    const handleMessage = useCallback((e: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(e.nativeEvent.data);
        if (msg.type === "markerPress") onMarkerPress?.(msg.id);
        else if (msg.type === "mapPress")  onMapPress?.();
        else if (msg.type === "centerChanged" &&
                 typeof msg.lat === "number" && typeof msg.lng === "number") {
          onCenterChanged?.(msg.lat, msg.lng);
        }
        else if (msg.type === "mapReady")  { setReady(true); onMapReady?.(); }
        else if (msg.type === "mapDiag")   { onMapDiag?.(msg.caps || {}); }
        else if (msg.type === "polygonStatus") { onPolygonStatus?.({ id: msg.id, ok: !!msg.ok, err: msg.err || "" }); }
        else if (msg.type === "mapError")  {
          setErr(true);
          onMapError?.(msg.reason || "Map could not be loaded.");
        }
      } catch {}
    }, [onMarkerPress, onMapPress, onCenterChanged, onMapReady, onMapError, onMapDiag, onPolygonStatus]);

    // ── Auto-sync markers prop → map ──────────────────────────
    // Stringify as a key so React re-runs only on meaningful changes.
    const markersKey = useMemo(() => JSON.stringify(markers), [markers]);
    useEffect(() => {
      if (!mapReady) return;
      webViewRef.current?.injectJavaScript(
        `window.handleRNMessage({ data: JSON.stringify({ type: 'setMarkers', markers: ${markersKey} }) }); true;`,
      );
    }, [markersKey, mapReady]);

    // ── Auto-sync polygons prop → map ─────────────────────────
    const polygonsKey = useMemo(() => JSON.stringify(polygons), [polygons]);
    useEffect(() => {
      if (!mapReady) return;
      webViewRef.current?.injectJavaScript(
        `window.handleRNMessage({ data: JSON.stringify({ type: 'setPolygons', polygons: ${polygonsKey} }) }); true;`,
      );
    }, [polygonsKey, mapReady]);

    // ── Auto-sync routeLine prop → map ────────────────────────
    const routeKey = useMemo(() => JSON.stringify(routeLine ?? null), [routeLine]);
    useEffect(() => {
      if (!mapReady || !routeLine) return;
      webViewRef.current?.injectJavaScript(
        `window.handleRNMessage({ data: JSON.stringify({ type: 'drawRoute', route: ${routeKey} }) }); true;`,
      );
    }, [routeKey, mapReady, routeLine]);

    // ── Auto-sync userLocation prop → map ─────────────────────
    useEffect(() => {
      if (!mapReady || !showUserDot || !userLocation) return;
      webViewRef.current?.injectJavaScript(
        `window.handleRNMessage({ data: JSON.stringify({ type: 'setUserLocation', lat: ${userLocation.lat}, lng: ${userLocation.lng} }) }); true;`,
      );
    }, [userLocation?.lat, userLocation?.lng, showUserDot, mapReady]);

    // ── RN-side hard timeout ──────────────────────────────────
    // Belt-and-braces: if in-page init timeout never fires (e.g.
    // the WebView itself froze), notify the parent after 15 s.
    useEffect(() => {
      if (mapReady || hasErrored) return;
      const t = setTimeout(() => {
        if (!mapReady && !hasErrored) {
          setErr(true);
          onMapError?.("Map is taking too long to load — check your connection.");
        }
      }, 28000);
      return () => clearTimeout(t);
    }, [mapReady, hasErrored, onMapError]);

    // ── Build HTML once on mount ──────────────────────────────
    const html = useMemo(
      () => buildMapHTML({
        sdkJsUrl:    MAPPLS_MAP_SDK_JS,
        sdkCssUrl:   MAPPLS_MAP_SDK_CSS,
        centerLat,
        centerLng,
        zoom,
        markers,
        polygons,
        showUserDot,
        userLat:     userLocation?.lat,
        userLng:     userLocation?.lng,
        routeLine,
        isDark,
        zoomControl,
      }),
      // NOTE: HTML is intentionally built once per mount. Changes
      // to markers / routeLine / userLocation flow through the
      // auto-sync useEffects above, not by rebuilding the HTML.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    );

    return (
      <View style={[{ height, overflow: "hidden" }, style]}>
        <WebView
          ref={webViewRef}
          source={{ html }}
          style={StyleSheet.absoluteFill}
          onMessage={handleMessage}
          // WebView-level failure (network, blank page, SSL etc.)
          onError={(e) => {
            setErr(true);
            onMapError?.("WebView error: " + (e.nativeEvent?.description || "unknown"));
          }}
          onHttpError={(e) => {
            setErr(true);
            onMapError?.("HTTP error " + (e.nativeEvent?.statusCode || "?"));
          }}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, styles.loader]}>
              <ActivityIndicator size="large" color="#0F4C81" />
            </View>
          )}
          // Allow loading Mappls CDN resources over mixed content
          mixedContentMode="always"
          allowsInlineMediaPlayback
          // Prevent the WebView itself from scrolling — the map handles pan
          scrollEnabled={false}
          bounces={false}
          // Android: improve touch responsiveness for Mappls interactions
          androidLayerType="hardware"
        />
      </View>
    );
  },
);

export default MapplsWebView;

const styles = StyleSheet.create({
  loader: {
    alignItems:      "center",
    justifyContent:  "center",
    backgroundColor: "#E8F4FD",
  },
});
