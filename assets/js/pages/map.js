/* SENTINAL — hazard map page */

(function () {
  let map = null;
  let group = null;
  let current = [];

  function filters() {
    return {
      category: document.getElementById('fCategory').value,
      status: document.getElementById('fStatus').value,
      band: document.getElementById('fBand').value,
      q: document.getElementById('fSearch').value.trim()
    };
  }

  function paint() {
    const f = filters();
    const rows = Reports.list({ category: f.category, status: f.status, band: f.band, q: f.q });
    current = rows.filter(function (r) { return r.lat !== null && r.lng !== null; });

    MapView.plot(map, current, group);
    if (current.length) MapView.fit(map, current);

    document.getElementById('mapCount').textContent = current.length + ' pinned';
    document.getElementById('listCount').textContent = rows.length + ' report' + (rows.length === 1 ? '' : 's');

    const list = document.getElementById('mapList');
    if (!rows.length) {
      list.innerHTML = UI.emptyState('Nothing matches', 'Loosen the filters to see reports again.');
      return;
    }
    list.innerHTML = rows.map(function (r) {
      return '<a href="report-detail.html?id=' + r.id + '" style="display:block;padding:10px 0;border-bottom:1px solid var(--line);color:inherit">' +
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:3px">' +
        '<span class="mono" style="font-size:10.5px;color:var(--muted)">' + UI.esc(r.ref) + '</span>' +
        UI.riskBadge(r.risk_band, r.risk_score) +
        (r.lat === null ? '<span class="pill">no pin</span>' : '') +
        '</div>' +
        '<div style="font-size:12.5px;color:var(--text);margin-bottom:2px">' + UI.esc(UI.category(r.category).label) + '</div>' +
        '<div style="font-size:11.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + UI.esc(r.address) + '</div>' +
        '<div style="font-size:11px;color:var(--faint);margin-top:3px">' + UI.statusBadge(r.status) + ' · ' + UI.relTime(r.created_at) + '</div>' +
        '</a>';
    }).join('');
  }

  UI.boot(async function () {
    const session = Auth.require();
    if (!session) return;
    UI.renderShell('map', { title: 'Hazard map', subtitle: 'OpenStreetMap tiles' });
    await DB.init();

    document.getElementById('fCategory').innerHTML = UI.categoryOptions('', true);
    document.getElementById('fStatus').innerHTML = '<option value="">Any status</option>' +
      CFG.statuses.map(function (s) { return '<option value="' + s.id + '">' + UI.esc(s.label) + '</option>'; }).join('');

    map = MapView.base(document.getElementById('map'), { zoom: 13 });
    group = L.layerGroup().addTo(map);
    setTimeout(function () { map.invalidateSize(); }, 80);

    paint();

    ['fCategory', 'fStatus', 'fBand'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', paint);
    });
    document.getElementById('fSearch').addEventListener('input', UI.debounce(paint, 200));
    document.getElementById('fReset').addEventListener('click', function () {
      document.getElementById('fCategory').value = '';
      document.getElementById('fStatus').value = '';
      document.getElementById('fBand').value = '';
      document.getElementById('fSearch').value = '';
      paint();
      UI.toast('ok', 'Filters reset');
    });

    PIP.mount();
    Nova.mount();
  });
})();
