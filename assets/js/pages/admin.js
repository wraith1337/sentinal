/* SENTINAL — administration page */

(function () {
  let session = null;

  const NEXT = { reported: 'triaged', triaged: 'in_progress', in_progress: 'resolved' };

  function filters() {
    return {
      status: document.getElementById('fStatus').value,
      category: document.getElementById('fCategory').value,
      q: document.getElementById('fSearch').value.trim(),
      order: document.getElementById('fSort').value
    };
  }

  function render() {
    const s = Reports.stats(30);
    document.getElementById('adminStats').innerHTML =
      '<div class="stat"><div class="stat__label">Reports</div><div class="stat__value">' + s.total + '</div><div class="stat__foot">' + s.open + ' open</div></div>' +
      '<div class="stat"><div class="stat__label">Awaiting triage</div><div class="stat__value">' + s.reported + '</div><div class="stat__foot">oldest first in the queue</div></div>' +
      '<div class="stat"><div class="stat__label">Overdue</div><div class="stat__value">' + s.overdue + '</div><div class="stat__foot">past the SLA target</div></div>' +
      '<div class="stat"><div class="stat__label">Critical open</div><div class="stat__value">' + (s.byBand.critical || 0) + '</div><div class="stat__foot">4 hour SLA</div></div>';

    const f = filters();
    const rows = Reports.list(f);
    const tbody = document.querySelector('#adminTable tbody');
    tbody.innerHTML = rows.length ? rows.map(function (r) {
      const next = NEXT[r.status];
      return '<tr>' +
        '<td class="mono nowrap"><a href="report-detail.html?id=' + r.id + '">' + UI.esc(r.ref) + '</a></td>' +
        '<td class="cell-desc strong" title="' + UI.esc(r.description) + '">' + UI.esc(UI.category(r.category).label) + ' — ' + UI.esc(r.address) + '</td>' +
        '<td>' + UI.riskBadge(r.risk_band, r.risk_score) + '</td>' +
        '<td>' + UI.statusBadge(r.status) + '</td>' +
        '<td class="nowrap muted">' + UI.fmtDate(r.due_at, { short: true }) + '</td>' +
        '<td class="nowrap muted">' + UI.esc(r.reporter) + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' +
        (next ? '<button class="btn btn--sm" data-advance="' + r.id + '">' + UI.esc(next.replace('_', ' ')) + '</button> ' : '') +
        '<a class="btn btn--sm btn--ghost" href="report-detail.html?id=' + r.id + '">Open</a> ' +
        '<button class="btn btn--sm btn--danger" data-delete="' + r.id + '" data-ref="' + UI.esc(r.ref) + '">Delete</button>' +
        '</td></tr>';
    }).join('') : '<tr><td colspan="7">' + UI.emptyState('No reports match', 'Change the filters or file a report.') + '</td></tr>';

    tbody.querySelectorAll('[data-advance]').forEach(function (b) {
      b.addEventListener('click', function () {
        const id = Number(b.dataset.advance);
        const report = Reports.get(id);
        const next = NEXT[report.status];
        try {
          Reports.updateStatus(id, next, 'Advanced from the administration table by ' + session.display + '.', session.display);
          UI.toast('ok', report.ref + ' → ' + next.replace('_', ' '));
          render();
          UI.refreshOpenBadge();
        } catch (err) {
          UI.toast('error', 'Update failed', err.message);
        }
      });
    });

    tbody.querySelectorAll('[data-delete]').forEach(function (b) {
      b.addEventListener('click', function () {
        const id = Number(b.dataset.delete);
        UI.confirm({
          title: 'Delete ' + b.dataset.ref + '?',
          body: 'The report and its whole audit trail are removed from the local database. This cannot be undone.',
          confirmLabel: 'Delete report',
          danger: true
        }).then(function (ok) {
          if (!ok) return;
          Reports.remove(id);
          UI.toast('ok', 'Report deleted');
          render();
          UI.refreshOpenBadge();
        });
      });
    });

    const audit = DB.all('SELECT e.created_at, e.status, e.actor, e.note, r.ref FROM report_events e LEFT JOIN reports r ON r.id = e.report_id ORDER BY e.created_at DESC, e.id DESC LIMIT 12');
    document.querySelector('#auditTable tbody').innerHTML = audit.map(function (e) {
      return '<tr><td class="nowrap muted">' + UI.relTime(e.created_at) + '</td>' +
        '<td class="mono">' + UI.esc(e.ref || '—') + '</td>' +
        '<td>' + UI.statusBadge(e.status || 'reported') + '</td>' +
        '<td class="muted">' + UI.esc(e.actor) + '</td></tr>';
    }).join('') || '<tr><td colspan="4">No events yet.</td></tr>';

    document.querySelector('#userTable tbody').innerHTML = DB.all('SELECT username, display_name, email, role FROM accounts ORDER BY role DESC, username ASC').map(function (u) {
      return '<tr><td class="mono">' + UI.esc(u.username) + '</td><td>' + UI.esc(u.display_name) +
        '<div class="muted" style="font-size:11px">' + UI.esc(u.email) + '</div></td>' +
        '<td><span class="badge badge--' + (u.role === 'admin' ? 'accent' : 'neutral') + '">' + UI.esc(u.role) + '</span></td></tr>';
    }).join('');

    const bytes = DB.scalar('SELECT COUNT(*) FROM reports');
    document.getElementById('dbSize').textContent = bytes + ' report rows';
  }

  UI.boot(async function () {
    session = Auth.require(['admin']);
    if (!session) return;
    UI.renderShell('admin', { title: 'Administration', subtitle: 'Admin role' });
    await DB.init();

    document.getElementById('fStatus').innerHTML = '<option value="">Any status</option>' +
      CFG.statuses.map(function (s) { return '<option value="' + s.id + '">' + UI.esc(s.label) + '</option>'; }).join('');
    document.getElementById('fCategory').innerHTML = UI.categoryOptions('', true);

    render();

    ['fStatus', 'fCategory', 'fSort'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', render);
    });
    document.getElementById('fSearch').addEventListener('input', UI.debounce(render, 200));

    document.getElementById('exportCsv').addEventListener('click', function () {
      const rows = Reports.list({});
      if (!rows.length) { UI.toast('warn', 'Nothing to export'); return; }
      const flat = rows.map(function (r) {
        const o = Object.assign({}, r);
        delete o.risk_factors; delete o.vision;
        return o;
      });
      UI.download('sentinal-reports-' + new Date().toISOString().slice(0, 10) + '.csv', DB.toCSV(flat), 'text/csv;charset=utf-8');
      UI.toast('ok', 'CSV exported', flat.length + ' rows.');
    });

    document.getElementById('exportJson').addEventListener('click', function () {
      const dump = DB.exportJSON();
      UI.download('sentinal-database-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(dump, null, 2), 'application/json');
      UI.toast('ok', 'JSON exported', 'Full table dump.');
    });

    document.getElementById('reseedBtn').addEventListener('click', function () {
      UI.confirm({
        title: 'Restore the district dataset?',
        body: 'This replaces the current reports with the district dataset. Accounts are kept.',
        confirmLabel: 'Restore dataset',
        danger: true
      }).then(async function (ok) {
        if (!ok) return;
        try {
          await DB.reset();
          UI.toast('ok', 'District dataset restored');
          render();
          UI.refreshOpenBadge();
        } catch (err) {
          UI.toast('error', 'Reset failed', err.message);
        }
      });
    });

    document.getElementById('wipeBtn').addEventListener('click', function () {
      UI.confirm({
        title: 'Delete every report?',
        body: 'All reports and their audit events are removed. The district dataset can be restored afterwards.',
        confirmLabel: 'Delete all reports',
        danger: true
      }).then(async function (ok) {
        if (!ok) return;
        try {
          await DB.clearReports();
          UI.toast('ok', 'All reports deleted');
          render();
          UI.refreshOpenBadge();
        } catch (err) {
          UI.toast('error', 'Delete failed', err.message);
        }
      });
    });

    PIP.mount();
    Nova.mount();
  });
})();
