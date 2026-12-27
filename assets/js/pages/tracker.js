/* SENTINAL — resolution tracker */

(function () {
  let session = null;

  const NEXT = { reported: 'triaged', triaged: 'in_progress', in_progress: 'resolved' };

  function filters() {
    return {
      category: document.getElementById('fCategory').value,
      q: document.getElementById('fSearch').value.trim(),
      overdue: document.getElementById('fOverdue').checked
    };
  }

  function paint() {
    const f = filters();
    let rows = Reports.list({ category: f.category, q: f.q });
    if (f.overdue) {
      rows = rows.filter(function (r) { return r.status !== 'resolved' && new Date(r.due_at).getTime() < Date.now(); });
    }
    document.getElementById('trackerCount').textContent = rows.length + ' report' + (rows.length === 1 ? '' : 's');

    const board = document.getElementById('board');
    board.innerHTML = CFG.statuses.map(function (s) {
      const items = rows.filter(function (r) { return r.status === s.id; });
      return '<section class="kanban__col" aria-label="' + UI.esc(s.label) + '">' +
        '<div class="kanban__head"><h3>' + UI.esc(s.label) + '</h3><span class="kanban__count">' + items.length + '</span></div>' +
        '<div class="kanban__list">' + (items.length ? items.map(function (r) { return ticket(r); }).join('')
          : '<div style="padding:14px 6px;font-size:11.5px;color:var(--faint);text-align:center">Empty</div>') +
        '</div></section>';
    }).join('');

    board.querySelectorAll('[data-open]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.closest('[data-advance]')) return;
        location.href = 'report-detail.html?id=' + el.dataset.open;
      });
    });

    board.querySelectorAll('[data-advance]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        advance(Number(btn.dataset.advance), btn);
      });
    });
  }

  function ticket(r) {
    const late = r.status !== 'resolved' && new Date(r.due_at).getTime() < Date.now();
    const nextStatus = NEXT[r.status];
    return '<article class="ticket" data-open="' + r.id + '" tabindex="0" role="button" aria-label="Open ' + UI.esc(r.ref) + '">' +
      '<div class="ticket__top"><span class="ticket__ref">' + UI.esc(r.ref) + '</span>' + UI.riskBadge(r.risk_band, r.risk_score) + '</div>' +
      '<div class="ticket__title">' + UI.esc(UI.category(r.category).label) + ' — ' + UI.esc(r.address) + '</div>' +
      '<div class="ticket__meta">' +
      (late ? '<span class="badge badge--critical">overdue</span>' : '<span>' + UI.fmtHours((new Date(r.due_at).getTime() - Date.now()) / 3600000) + ' left</span>') +
      '<span>·</span><span>' + UI.relTime(r.created_at) + '</span></div>' +
      (session.role === 'admin' && nextStatus ? '<div class="ticket__actions"><button class="btn btn--sm" data-advance="' + r.id + '">Move to ' + UI.esc(UI.statusBadge(nextStatus).replace(/<[^>]+>/g, '')) + ' →</button></div>' : '') +
      '</article>';
  }

  function advance(id, btn) {
    const report = Reports.get(id);
    if (!report) return;
    const next = NEXT[report.status];
    if (!next) return;
    UI.setBusy(btn, true, 'Moving…');
    try {
      Reports.updateStatus(id, next, 'Moved from the resolution tracker by ' + session.display + '.', session.display);
      UI.toast('ok', report.ref + ' moved to ' + next.replace('_', ' '), 'Recorded in the audit trail.');
      paint();
      UI.refreshOpenBadge();
    } catch (err) {
      UI.setBusy(btn, false);
      UI.toast('error', 'Could not update the report', err.message);
    }
  }

  UI.boot(async function () {
    session = Auth.require();
    if (!session) return;
    UI.renderShell('tracker', { title: 'Resolution tracker', subtitle: 'Reported → Triaged → In progress → Resolved' });
    await DB.init();

    document.getElementById('fCategory').innerHTML = UI.categoryOptions('', true);
    document.getElementById('roleNote').textContent = session.role === 'admin' ? 'admin: can move reports' : 'read only — sign in as admin to move reports';
    document.getElementById('roleNote').className = 'badge badge--' + (session.role === 'admin' ? 'accent' : 'neutral');

    paint();

    document.getElementById('fCategory').addEventListener('change', paint);
    document.getElementById('fOverdue').addEventListener('change', paint);
    document.getElementById('fSearch').addEventListener('input', UI.debounce(paint, 200));
    document.getElementById('fReset').addEventListener('click', function () {
      document.getElementById('fCategory').value = '';
      document.getElementById('fSearch').value = '';
      document.getElementById('fOverdue').checked = false;
      paint();
      UI.toast('ok', 'Filters reset');
    });

    PIP.mount();
    Nova.mount();
  });
})();
