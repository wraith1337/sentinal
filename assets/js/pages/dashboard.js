/* SENTINAL — overview page */

(function () {
  let rangeDays = 14;

  function tile(label, value, foot, accent) {
    return '<div class="stat' + (accent ? ' stat--accent' : '') + '">' +
      '<div class="stat__label">' + UI.esc(label) + '</div>' +
      '<div class="stat__value">' + value + '</div>' +
      '<div class="stat__foot">' + foot + '</div></div>';
  }

  function render() {
    const s = Reports.stats(rangeDays);

    document.getElementById('statRow').innerHTML =
      tile('Total reports', s.total, 'in the local database') +
      tile('Open', s.open, s.reported + ' awaiting triage', true) +
      tile('High &amp; critical open', s.criticalOpen, 'of ' + s.open + ' open reports') +
      tile('Resolved', s.resolved, s.total ? Math.round((s.resolved / s.total) * 100) + '% of all reports' : '—') +
      tile('Median resolution', s.medianResolution ? UI.fmtHours(s.medianResolution) : '—', s.overdue + ' past SLA');

    UI.lineChart(document.getElementById('trend'), {
      labels: s.series.labels,
      values: s.series.values,
      height: 168,
      aria: 'Reports filed per day over the last ' + rangeDays + ' days'
    });

    const openByCat = {};
    Reports.list({ openOnly: true }).forEach(function (r) {
      openByCat[r.category] = (openByCat[r.category] || 0) + 1;
    });
    const items = Object.keys(openByCat).map(function (k) {
      return { label: UI.category(k).label, value: openByCat[k] };
    }).sort(function (a, b) { return b.value - a.value; });
    UI.barRows(document.getElementById('catBars'), items);

    const tbody = document.querySelector('#recentTable tbody');
    const recent = Reports.list({ limit: 6 });
    tbody.innerHTML = recent.map(function (r) {
      return '<tr>' +
        '<td class="mono nowrap"><a href="report-detail.html?id=' + r.id + '">' + UI.esc(r.ref) + '</a></td>' +
        '<td class="cell-desc strong" title="' + UI.esc(r.description) + '">' + UI.esc(UI.category(r.category).label) + ' — ' + UI.esc(r.address) + '</td>' +
        '<td>' + UI.riskBadge(r.risk_band, r.risk_score) + '</td>' +
        '<td>' + UI.statusBadge(r.status) + '</td>' +
        '<td class="nowrap muted">' + UI.relTime(r.created_at) + '</td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="5">' + UI.emptyState('No reports yet', 'File the first one to start the dataset.', '<a class="btn btn--primary btn--sm" href="report.html">File a report</a>') + '</td></tr>';

    UI.donut(document.getElementById('riskDonut'), [
      { label: 'Low', value: s.byBand.low || 0, color: '#2ecc8f' },
      { label: 'Moderate', value: s.byBand.moderate || 0, color: '#e6b64c' },
      { label: 'High', value: s.byBand.high || 0, color: '#ef8a45' },
      { label: 'Critical', value: s.byBand.critical || 0, color: '#f0616b' }
    ], { centerLabel: 'reports', aria: 'Risk band distribution' });

    const open = Reports.list({ openOnly: true, order: 'due_at ASC' }).slice(0, 5);
    const slaEl = document.getElementById('slaList');
    if (!open.length) {
      slaEl.innerHTML = UI.emptyState('Nothing open', 'Every report is resolved.');
    } else {
      slaEl.innerHTML = open.map(function (r) {
        const due = new Date(r.due_at).getTime();
        const diffH = (due - Date.now()) / 3600000;
        const late = diffH < 0;
        return '<a href="report-detail.html?id=' + r.id + '" style="display:flex;gap:9px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);color:inherit">' +
          '<span class="mono" style="font-size:11px;color:var(--muted)">' + UI.esc(r.ref) + '</span>' +
          '<span style="flex:1;min-width:0;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + UI.esc(UI.category(r.category).label) + '</span>' +
          '<span class="badge badge--' + (late ? 'critical' : 'neutral') + '">' + (late ? 'overdue ' + UI.fmtHours(Math.abs(diffH)) : 'due in ' + UI.fmtHours(diffH)) + '</span>' +
          '</a>';
      }).join('') + '<div style="padding-top:10px"><a class="btn btn--ghost btn--sm" href="tracker.html">Full tracker →</a></div>';
    }

    const hs = document.getElementById('hotspots');
    hs.innerHTML = s.hotspots.length ? s.hotspots.map(function (h) {
      return '<div style="display:flex;gap:9px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--line)">' +
        '<span style="color:var(--accent);margin-top:2px">' + UI.icon('pin') + '</span>' +
        '<span style="flex:1;min-width:0"><span style="display:block;font-size:12px;color:var(--text)">' + UI.esc(h.addresses[0] || 'Unnamed location') + '</span>' +
        '<span class="muted" style="font-size:11px">' + h.count + ' open · worst ' + UI.esc(h.worst) + '</span></span>' +
        '<a class="btn btn--ghost btn--sm" href="map.html">Map</a>' +
        '</div>';
    }).join('') : UI.emptyState('No open hotspots', 'Resolved reports do not appear here.');

    UI.refreshOpenBadge();
  }

  UI.boot(async function () {
    const session = Auth.require();
    if (!session) return;
    UI.renderShell('dashboard', { title: 'Overview', subtitle: CFG.region.name });
    await DB.init();

    const denied = new URLSearchParams(location.search).get('denied');
    if (denied) {
      UI.toast('warn', 'Restricted page', 'That page needs the ' + denied + ' role. You are signed in as ' + session.role + '.');
      history.replaceState({}, '', 'dashboard.html');
    }

    render();
    PIP.mount();
    Nova.mount();

    document.getElementById('refreshBtn').addEventListener('click', function () {
      render();
      UI.toast('ok', 'Refreshed', 'Re-read from SQLite.');
    });

    document.querySelectorAll('#trendRange button').forEach(function (b) {
      b.addEventListener('click', function () {
        rangeDays = Number(b.dataset.days);
        document.querySelectorAll('#trendRange button').forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        render();
      });
    });
  });
})();
