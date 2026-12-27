/* =============================================================================
   SENTINAL — Leaflet helpers
   OpenStreetMap tiles, no key, no account.
   ============================================================================= */

const MapView = (function () {
  const BAND_COLOR = { low: '#2ea36f', moderate: '#cf9b2f', high: '#d9722b', critical: '#d8443f' };

  function base(el, opts) {
    const o = opts || {};
    const map = L.map(el, {
      center: [o.lat || CFG.region.lat, o.lng || CFG.region.lng],
      zoom: o.zoom || CFG.region.zoom,
      zoomControl: o.zoomControl !== false,
      scrollWheelZoom: o.scrollWheelZoom !== false,
      attributionControl: true
    });
    L.tileLayer(CFG.map.tiles, {
      maxZoom: CFG.map.maxZoom,
      attribution: CFG.map.attribution
    }).addTo(map);
    return map;
  }

  function pin(band, opts) {
    const color = BAND_COLOR[band] || '#7d8d9b';
    const size = (opts && opts.size) || 14;
    return L.divIcon({
      className: '',
      html: '<span class="pin" style="display:block;width:' + size + 'px;height:' + size + 'px;background:' + color + '"></span>',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2]
    });
  }

  function popupHtml(r) {
    const cat = UI.category(r.category);
    return '<h4>' + UI.esc(cat.label) + ' · ' + UI.esc(r.ref) + '</h4>' +
      '<div style="color:var(--muted);font-size:11px;margin-bottom:6px">' + UI.esc(r.address) + '</div>' +
      '<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px">' +
      UI.riskBadge(r.risk_band, r.risk_score) + UI.statusBadge(r.status) + '</div>' +
      '<a href="report-detail.html?id=' + r.id + '">Open report →</a>';
  }

  function plot(map, reports, layerGroup) {
    const group = layerGroup || L.layerGroup().addTo(map);
    group.clearLayers();
    reports.forEach(function (r) {
      if (r.lat === null || r.lng === null) return;
      const marker = L.marker([r.lat, r.lng], { icon: pin(r.risk_band), title: r.ref });
      marker.bindPopup(popupHtml(r));
      marker.addTo(group);
    });
    return group;
  }

  function fit(map, reports) {
    const pts = reports.filter(function (r) { return r.lat !== null && r.lng !== null; }).map(function (r) { return [r.lat, r.lng]; });
    if (!pts.length) return;
    if (pts.length === 1) { map.setView(pts[0], 16); return; }
    map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16 });
  }

  return { base: base, pin: pin, plot: plot, fit: fit, popupHtml: popupHtml, BAND_COLOR: BAND_COLOR };
})();

window.MapView = MapView;
