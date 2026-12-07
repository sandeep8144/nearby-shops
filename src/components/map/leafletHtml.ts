import type { CategoryId } from '@/lib/types';

/**
 * A real street map that is free to use: OpenStreetMap data drawn by the open-source Leaflet
 * library, with OpenStreetMap's own tiles (free with attribution, no API key, no billing account).
 * The same page runs inside a WebView (Android/iOS) and an iframe (web).
 *
 * In:  window.__setData({...})  (see MapData)
 * Out: {type:'ready'} | {type:'shop', id} | {type:'pin', latitude, longitude}
 */
export type MapMark = { id: string; kind: 'shop' | 'home' | 'person' | 'rider'; latitude: number; longitude: number; label: string };

export type MapData = {
  center: { latitude: number; longitude: number };
  zoom: number;
  shops: { id: string; name: string; category: CategoryId; latitude: number; longitude: number; is_open: boolean }[];
  selectedId: string | null;
  radius: number;
  showRadius: boolean;
  pin: { latitude: number; longitude: number } | null;
  /** Live tracking markers (shop, home, customer, rider); the map zooms to show them all. */
  marks: MapMark[];
  colors: { open: string; closed: string; brand: string };
};

const EMOJI: Record<CategoryId, string> = {
  grocery: '🧺',
  vegetables: '🥕',
  fruits: '🍎',
  fish: '🐟',
  meat: '🍗',
  dairy: '🥛',
  tea: '🍵',
  bakery: '🥖',
  sweets: '🧁',
  pharmacy: '💊',
  general: '🏪',
};

/** Converts the old "latitude delta" zoom setting to a map zoom level. */
export function zoomFromDelta(delta: number) {
  return Math.max(3, Math.min(18, Math.round(Math.log2(360 / delta))));
}

export const LEAFLET_HTML = `<!doctype html>
<html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #map { margin: 0; height: 100%; width: 100%; background: #EEF2F0; }
  .leaflet-control-attribution { font-size: 9px; background: rgba(255,255,255,0.7) !important; }
  .shop { display: flex; align-items: center; justify-content: center; border-radius: 50%; background: #fff;
          border: 2.5px solid; box-shadow: 0 2px 6px rgba(0,0,0,0.25); font-size: 15px; line-height: 1;
          transition: transform .15s; }
  .shop.sel { font-size: 19px; border-color: #fff !important; transform: scale(1.05); }
  .me { width: 16px; height: 16px; border-radius: 50%; background: #2563EB; border: 3px solid #fff;
        box-shadow: 0 0 0 6px rgba(37,99,235,0.2); }
  .pin { width: 30px; height: 42px; }
  .mk { display: flex; align-items: center; justify-content: center; border-radius: 50%; font-size: 20px; line-height: 1;
        border: 3px solid #fff; box-shadow: 0 3px 10px rgba(0,0,0,0.3); }
  .mk.person, .mk.rider { animation: pulse 1.6s ease-out infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(37,99,235,0.55); } 100% { box-shadow: 0 0 0 18px rgba(37,99,235,0); } }
  .leaflet-tooltip { font: 600 12px system-ui, sans-serif; border-radius: 8px; }
</style>
</head><body><div id="map"></div>
<script>
(function () {
  var EMOJI = ${JSON.stringify(EMOJI)};
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage({ nearbyMap: s }, '*');
  }
  if (!window.L) { send({ type: 'error' }); return; }
  var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([20.3, 85.8], 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  var shopLayer = L.layerGroup().addTo(map);
  var circle = null, me = null, pin = null, lastCenter = '';
  var markLayer = L.layerGroup().addTo(map), fitKey = '';
  var MK = { shop: ['🏪', '#0B7A3B'], home: ['🏠', '#E08A00'], person: ['🚶', '#2563EB'], rider: ['🛵', '#2563EB'] };

  function pinIcon(color) {
    return L.divIcon({ className: '', iconSize: [30, 42], iconAnchor: [15, 41],
      html: '<svg class="pin" viewBox="0 0 30 42"><path d="M15 0C6.7 0 0 6.6 0 14.8 0 25.9 15 42 15 42s15-16.1 15-27.2C30 6.6 23.3 0 15 0z" fill="' + color + '"/><circle cx="15" cy="15" r="6" fill="#fff"/></svg>' });
  }

  window.__setData = function (d) {
    var key = d.center.latitude.toFixed(6) + ',' + d.center.longitude.toFixed(6) + ',' + d.zoom;
    if (key !== lastCenter) {
      var first = !lastCenter;
      lastCenter = key;
      map.setView([d.center.latitude, d.center.longitude], d.zoom, { animate: !first });
    }

    if (circle) { map.removeLayer(circle); circle = null; }
    if (me) { map.removeLayer(me); me = null; }
    if (d.showRadius) {
      circle = L.circle([d.center.latitude, d.center.longitude], { radius: d.radius, color: d.colors.brand, weight: 1.5, opacity: 0.6, fillOpacity: 0.06 }).addTo(map);
      me = L.marker([d.center.latitude, d.center.longitude], { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), interactive: false }).addTo(map);
    }

    shopLayer.clearLayers();
    d.shops.forEach(function (s) {
      var tint = s.is_open ? d.colors.open : d.colors.closed;
      var sel = s.id === d.selectedId;
      var size = sel ? 42 : 34;
      var html = '<div class="shop' + (sel ? ' sel' : '') + '" style="width:' + (size - 5) + 'px;height:' + (size - 5) + 'px;border-color:' + tint + ';' + (sel ? 'background:' + tint : '') + '">' + (EMOJI[s.category] || '🏪') + '</div>';
      var m = L.marker([s.latitude, s.longitude], { icon: L.divIcon({ className: '', html: html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }), zIndexOffset: sel ? 1000 : 0 });
      m.bindTooltip(s.name, { direction: 'top', offset: [0, -size / 2] });
      m.on('click', function () { send({ type: 'shop', id: s.id }); });
      shopLayer.addLayer(m);
    });

    markLayer.clearLayers();
    var marks = d.marks || [];
    marks.forEach(function (m) {
      var k = MK[m.kind] || MK.shop;
      var html = '<div class="mk ' + m.kind + '" style="width:38px;height:38px;background:' + k[1] + '">' + k[0] + '</div>';
      var mk = L.marker([m.latitude, m.longitude], { icon: L.divIcon({ className: '', html: html, iconSize: [44, 44], iconAnchor: [22, 22] }), zIndexOffset: m.kind === 'rider' || m.kind === 'person' ? 2000 : 500 });
      mk.bindTooltip(m.label, { direction: 'top', offset: [0, -20], permanent: m.kind === 'person' || m.kind === 'rider' });
      markLayer.addLayer(mk);
    });
    var movers = marks.filter(function (m) { return m.kind === 'person' || m.kind === 'rider'; });
    var goal = marks.filter(function (m) { return m.kind === (movers[0] && movers[0].kind === 'rider' ? 'home' : 'shop'); })[0];
    if (movers[0] && goal) {
      markLayer.addLayer(L.polyline([[movers[0].latitude, movers[0].longitude], [goal.latitude, goal.longitude]], { color: '#2563EB', weight: 4, opacity: 0.7, dashArray: '8 10' }));
    }
    var key = marks.map(function (m) { return m.id; }).join(',');
    if (marks.length >= 2 && key !== fitKey) {
      fitKey = key;
      map.fitBounds(L.latLngBounds(marks.map(function (m) { return [m.latitude, m.longitude]; })), { padding: [60, 60], maxZoom: 17 });
    } else if (marks.length === 1 && key !== fitKey) {
      fitKey = key;
      map.setView([marks[0].latitude, marks[0].longitude], 16);
    }

    if (d.pin) {
      if (!pin) {
        pin = L.marker([d.pin.latitude, d.pin.longitude], { draggable: true, icon: pinIcon(d.colors.brand) }).addTo(map);
        pin.on('dragend', function () { var p = pin.getLatLng(); send({ type: 'pin', latitude: p.lat, longitude: p.lng }); });
        map.on('click', function (e) { pin.setLatLng(e.latlng); send({ type: 'pin', latitude: e.latlng.lat, longitude: e.latlng.lng }); });
      } else {
        pin.setLatLng([d.pin.latitude, d.pin.longitude]);
      }
    } else if (pin) { map.removeLayer(pin); pin = null; }
  };

  window.addEventListener('message', function (e) {
    if (e.data && e.data.nearbyMapData) window.__setData(e.data.nearbyMapData);
  });
  send({ type: 'ready' });
})();
</script></body></html>`;
