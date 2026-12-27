/* SENTINAL — single report view */

(function () {
  let session = null;
  let report = null;
  let map = null;

  function notFound() {
    document.getElementById('detailRoot').innerHTML =
      '<div class="card">' + UI.emptyState('That report is not in this database',
        'The reference may belong to another browser or was deleted. Reports are stored per browser, not on a server.',
        '<a class="btn btn--primary btn--sm" href="tracker.html">Back to the tracker</a>') + '</div>';
    document.getElementById('boot').remove();
  }

  function render() {
    const r = report;
    const cat = UI.category(r.category);
    const late = r.status !== 'resolved' && new Date(r.due_at).getTime() < Date.now();
    const factors = r.factors || [];
    const vision = r.vision;

    document.getElementById('topbar').querySelector('.topbar__title').innerHTML =
      '<h1>' + UI.esc(r.ref) + '</h1><span>' + UI.esc(cat.label) + ' · filed ' + UI.fmtDateTime(r.created_at) + '</span>';

    document.getElementById('detailRoot').innerHTML =
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:16px">' +
      '<a class="btn btn--ghost btn--sm" href="tracker.html">← Tracker</a>' +
      UI.statusBadge(r.status) + UI.riskBadge(r.risk_band, r.risk_score) +
      (late ? '<span class="badge badge--critical">past SLA</span>' : '') +
      '<div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn btn--sm" id="explainBtn">Ask PIP about this</button>' +
      '<button class="btn btn--sm" id="printBtn">Print</button>' +
      '</div></div>' +

      '<div class="grid grid--sidebar">' +
      '<div style="display:flex;flex-direction:column;gap:14px;min-width:0">' +

      '<section class="card">' +
      '<div class="card__head"><h2>Hazard</h2><div class="spacer"></div><span class="pill">' + UI.esc(cat.label) + '</span></div>' +
      '<p style="font-size:13.5px;line-height:1.65;color:var(--text);margin:0 0 14px">' + UI.esc(r.description) + '</p>' +
      '<div class="kv">' +
      '<dt>Location</dt><dd>' + UI.esc(r.address) + '</dd>' +
      '<dt>Coordinates</dt><dd class="mono">' + (r.lat !== null ? r.lat.toFixed(5) + ', ' + r.lng.toFixed(5) : 'not pinned') + '</dd>' +
      '<dt>Reported severity</dt><dd>' + r.severity + ' / 5</dd>' +
      '<dt>Reporter</dt><dd>' + UI.esc(r.reporter) + (r.contact ? ' · ' + UI.esc(r.contact) : '') + '</dd>' +
      '<dt>Filed</dt><dd>' + UI.fmtDateTime(r.created_at) + ' (' + UI.relTime(r.created_at) + ')</dd>' +
      '</div></section>' +

      (vision ? '<section class="card">' +
        '<div class="card__head"><h2>Photo analysis</h2><div class="spacer"></div><span class="pill">on-device</span></div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap">' +
        (vision.thumb ? '<img src="' + vision.thumb + '" alt="Reported photo" style="width:220px;border-radius:8px;border:1px solid var(--line-strong)" />' : '') +
        '<div style="flex:1;min-width:180px">' +
        '<div class="kv">' +
        '<dt>Brightness</dt><dd>' + vision.meanLum + '/255</dd>' +
        '<dt>Contrast</dt><dd>' + vision.contrast + '</dd>' +
        '<dt>Edge density</dt><dd>' + vision.edgeDensity + '%</dd>' +
        '<dt>Dominant</dt><dd>' + UI.esc(vision.dominant ? vision.dominant.name : '—') + '</dd>' +
        '</div>' +
        '<p class="muted" style="font-size:11.5px;margin:10px 0 0">' + UI.esc((vision.flags || []).join(' ')) + '</p>' +
        '</div></div></section>' : '') +

      '<section class="card">' +
      '<div class="card__head"><h2>Timeline</h2><div class="spacer"></div><span class="muted">' + Reports.events(r.id).length + ' events</span></div>' +
      '<ul class="timeline">' + Reports.events(r.id).map(function (e, i, arr) {
        return '<li class="' + (i === arr.length - 1 ? 'is-current' : '') + '">' +
          '<div class="timeline__title">' + UI.esc((UI.statusBadge(e.status || 'reported')).replace(/<[^>]+>/g, '')) + '</div>' +
          '<div class="timeline__meta">' + UI.fmtDateTime(e.created_at) + ' · ' + UI.esc(e.actor) + '</div>' +
          '<div class="timeline__note">' + UI.esc(e.note) + '</div></li>';
      }).join('') + '</ul>' +
      (session.role === 'admin' ? '<div style="margin-top:14px;border-top:1px solid var(--line);padding-top:14px">' +
        '<div class="field" style="margin-bottom:10px"><label class="field__label" for="statusSelect">Move this report</label>' +
        '<select class="select" id="statusSelect">' + UI.statusOptions(r.status) + '</select></div>' +
        '<div class="field" style="margin-bottom:10px"><label class="field__label" for="statusNote">Note (optional)</label>' +
        '<input class="input" id="statusNote" placeholder="What changed, who is on it" /></div>' +
        '<button class="btn btn--primary btn--sm" id="statusBtn">Update status</button>' +
        '</div>' : '<p class="muted" style="font-size:11.5px;margin:14px 0 0">Only an administrator can change the status. Sign in as admin to move it.</p>') +
      '</section>' +

      '</div>' +

      '<aside style="display:flex;flex-direction:column;gap:14px;min-width:0">' +
      '<section class="card">' +
      '<div class="card__head"><h2>Risk score</h2><div class="spacer"></div>' + UI.riskBadge(r.risk_band) + '</div>' +
      '<div class="gauge" style="margin-bottom:12px">' +
      '<div class="gauge__num" style="color:' + (r.risk_band === 'critical' ? '#f0736e' : r.risk_band === 'high' ? '#ee8f4d' : r.risk_band === 'moderate' ? '#e0b357' : '#58c48f') + '">' + Math.round(r.risk_score) + '</div>' +
      '<div class="gauge__scale"><div class="gauge__track"><div class="gauge__needle" style="left:calc(' + r.risk_score + '% - 1px)"></div></div>' +
      '<div class="gauge__labels"><span>Low</span><span>Moderate</span><span>High</span><span>Critical</span></div></div>' +
      '</div>' +
      '<div class="kv" style="margin-bottom:12px">' +
      '<dt>Department</dt><dd>' + UI.esc(r.department) + '</dd>' +
      '<dt>SLA target</dt><dd>' + r.sla_hours + ' hours</dd>' +
      '<dt>Due</dt><dd>' + UI.fmtDateTime(r.due_at) + '</dd>' +
      '</div>' +
      '<div class="factors">' + factors.map(function (f) {
        return '<div class="factor"><span class="factor__name">' + UI.esc(f.name) + '</span>' +
          '<span class="factor__delta">' + (f.delta >= 0 ? '+' : '') + f.delta + '</span>' +
          '<span class="factor__why">' + UI.esc(f.why) + '</span></div>';
      }).join('') + '</div>' +
      '</section>' +

      '<section class="card card--flush">' +
      '<div class="card__head" style="padding:12px 14px 10px;margin:0"><h2>On the map</h2></div>' +
      (r.lat !== null ? '<div id="detailMap" style="height:240px"></div>' : '<div style="padding:14px"><p class="muted" style="font-size:12px;margin:0">No coordinates were captured with this report.</p></div>') +
      '</section>' +
      '</aside></div>';

    if (r.lat !== null) {
      setTimeout(function () {
        map = MapView.base(document.getElementById('detailMap'), { lat: r.lat, lng: r.lng, zoom: 16, scrollWheelZoom: false });
        L.marker([r.lat, r.lng], { icon: MapView.pin(r.risk_band, { size: 16 }) }).addTo(map)
          .bindPopup(MapView.popupHtml(r)).openPopup();
        setTimeout(function () { map.invalidateSize(); }, 60);
      }, 30);
    }

    document.getElementById('explainBtn').addEventListener('click', function () {
      PIP.ask('Explain the risk score for ' + r.ref + ' in plain language: which factors drove it, and what should happen next.');
    });
    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });

    const statusBtn = document.getElementById('statusBtn');
    if (statusBtn) {
      statusBtn.addEventListener('click', function () {
        const status = document.getElementById('statusSelect').value;
        const note = document.getElementById('statusNote').value.trim();
        if (status === r.status && !note) {
          UI.toast('warn', 'Nothing to update', 'Pick a different status or add a note.');
          return;
        }
        UI.setBusy(statusBtn, true, 'Updating…');
        try {
          Reports.updateStatus(r.id, status, note || ('Status set to ' + status + ' by ' + session.display + '.'), session.display);
          UI.toast('ok', r.ref + ' is now ' + status.replace('_', ' '));
          report = Reports.parse(Reports.get(r.id));
          render();
          UI.refreshOpenBadge();
        } catch (err) {
          UI.setBusy(statusBtn, false);
          UI.toast('error', 'Could not update', err.message);
        }
      });
    }
  }

  UI.boot(async function () {
    session = Auth.require();
    if (!session) return;
    UI.renderShell('tracker', { title: 'Report', subtitle: '' });
    await DB.init();

    const id = new URLSearchParams(location.search).get('id');
    if (!id) { notFound(); return; }
    const raw = Reports.get(id);
    if (!raw) { notFound(); return; }
    report = Reports.parse(raw);

    render();
    PIP.mount();
  });
})();
