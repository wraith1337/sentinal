/* SENTINAL — analytics page */

(function () {
  let days = 30;

  function kpi(label, value, foot, accent) {
    return '<div class="stat' + (accent ? ' stat--accent' : '') + '"><div class="stat__label">' + label + '</div>' +
      '<div class="stat__value">' + value + '</div><div class="stat__foot">' + foot + '</div></div>';
  }

  function render() {
    const s = Reports.stats(days);
    document.getElementById('rangeLabel').textContent = 'last ' + days + ' days';

    const resolvedPct = s.total ? Math.round((s.resolved / s.total) * 100) : 0;
    document.getElementById('kpis').innerHTML =
      kpi('Filed in range', s.inRange, 'of ' + s.total + ' all-time') +
      kpi('Open now', s.open, s.overdue + ' past SLA', true) +
      kpi('Resolved', s.resolved, resolvedPct + '% of all reports') +
      kpi('Median resolution', s.medianResolution ? UI.fmtHours(s.medianResolution) : '—', 'across resolved reports') +
      kpi('High &amp; critical open', s.criticalOpen, 'needs a site visit today');

    UI.lineChart(document.getElementById('volume'), {
      labels: s.series.labels,
      values: s.series.values,
      height: 180,
      aria: 'Reports filed per day'
    });

    UI.donut(document.getElementById('riskMix'), [
      { label: 'Low', value: s.byBand.low || 0, color: '#2ecc8f' },
      { label: 'Moderate', value: s.byBand.moderate || 0, color: '#e6b64c' },
      { label: 'High', value: s.byBand.high || 0, color: '#ef8a45' },
      { label: 'Critical', value: s.byBand.critical || 0, color: '#f0616b' }
    ], { centerLabel: 'reports', aria: 'Risk band distribution' });

    UI.barRows(document.getElementById('catBars'), s.byCategory.map(function (c) {
      return { label: UI.category(c.category).label, value: c.n };
    }));

    UI.barRows(document.getElementById('resBars'), s.resolutionByCategory.map(function (c) {
      return { label: UI.category(c.category).label, value: Math.round(c.hours), color: '#2d7ff9' };
    }), { suffix: 'h' });

    const hb = document.querySelector('#hotspotTable tbody');
    hb.innerHTML = s.hotspots.length ? s.hotspots.map(function (h) {
      return '<tr><td class="strong">' + UI.esc(h.addresses[0] || 'Unnamed') + '</td>' +
        '<td class="mono">' + h.count + '</td>' +
        '<td>' + UI.riskBadge(h.worst) + '</td>' +
        '<td><a class="btn btn--ghost btn--sm" href="map.html">Map</a></td></tr>';
    }).join('') : '<tr><td colspan="4">' + UI.emptyState('No open hotspots', 'All open reports are resolved.') + '</td></tr>';

    const openRows = Reports.list({ openOnly: true });
    const dept = {};
    openRows.forEach(function (r) {
      const key = r.department;
      dept[key] = dept[key] || { open: 0, overdue: 0 };
      dept[key].open++;
      if (new Date(r.due_at).getTime() < Date.now()) dept[key].overdue++;
    });
    const db = document.querySelector('#deptTable tbody');
    const rows = Object.keys(dept).sort(function (a, b) { return dept[b].open - dept[a].open; });
    db.innerHTML = rows.length ? rows.map(function (k) {
      return '<tr><td class="strong">' + UI.esc(k) + '</td><td class="mono">' + dept[k].open + '</td>' +
        '<td class="mono" style="color:' + (dept[k].overdue ? '#ff8a92' : 'inherit') + '">' + dept[k].overdue + '</td></tr>';
    }).join('') : '<tr><td colspan="3">' + UI.emptyState('Nothing open', 'The department queue is clear.') + '</td></tr>';
  }

  UI.boot(async function () {
    const session = Auth.require();
    if (!session) return;
    UI.renderShell('analytics', { title: 'Analytics', subtitle: 'SQL aggregates over the local database' });
    await DB.init();
    render();

    document.querySelectorAll('#rangePicker button').forEach(function (b) {
      b.addEventListener('click', function () {
        days = Number(b.dataset.days);
        document.querySelectorAll('#rangePicker button').forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        render();
      });
    });

    document.getElementById('exportBtn').addEventListener('click', function () {
      const rows = Reports.list({}).map(function (r) {
        return {
          ref: r.ref, category: r.category, severity: r.severity, risk_score: r.risk_score,
          risk_band: r.risk_band, status: r.status, department: r.department,
          address: r.address, lat: r.lat, lng: r.lng, reporter: r.reporter,
          created_at: r.created_at, due_at: r.due_at, resolved_at: r.resolved_at
        };
      });
      if (!rows.length) { UI.toast('warn', 'Nothing to export', 'There are no reports in the database.'); return; }
      UI.download('sentinal-reports-' + new Date().toISOString().slice(0, 10) + '.csv', DB.toCSV(rows), 'text/csv;charset=utf-8');
      UI.toast('ok', 'CSV exported', rows.length + ' reports written to your downloads folder.');
    });

    PIP.mount();
    Nova.mount();
  });
})();
