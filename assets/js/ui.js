/* =============================================================================
   SENTINAL — shared UI: shell, formatting, toasts, modals, charts, icons
   ============================================================================= */

const UI = (function () {
  const ICONS = {
    grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    flag: '<path d="M4 21V4M4 4h9l-1.5 4L13 12H4"/>',
    map: '<path d="M9 3 3 5v16l6-2 6 2 6-2V3l-6 2-6-2z"/><path d="M9 3v16M15 5v16"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l3-4 3 3 4-6"/>',
    shield: '<path d="M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6l7-3z"/>',
    book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4z"/><path d="M20 4h-3a3 3 0 0 0-3 3v13"/>',
    chat: '<path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.4-5A8 8 0 1 1 21 12z"/>',
    logout: '<path d="M15 17l5-5-5-5"/><path d="M20 12H9"/><path d="M12 3H5v18h7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 21h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    alert: '<path d="M12 3l9 17H3z"/><path d="M12 9v5M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    road: '<path d="M6 21 9 3M18 21 15 3M12 5v3M12 11v3M12 17v3"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
    water: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    building: '<path d="M4 21V6l8-3 8 3v15"/><path d="M9 21v-5h6v5M8 9h.01M12 9h.01M16 9h.01M8 12h.01M12 12h.01M16 12h.01"/>',
    fire: '<path d="M12 3c3 4 6 6 6 10a6 6 0 1 1-12 0c0-2 1-3.5 2.5-5C10 6.5 11 5 12 3z"/>',
    bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    edit: '<path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M14 6l4 4"/>'
  };

  function icon(name, cls) {
    const p = ICONS[name] || ICONS.dot;
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------- formatting */

  function fmtDate(iso, opts) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    const o = opts || {};
    if (o.short) return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    return fmtDate(iso) + ', ' + fmtTime(iso);
  }

  function relTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    const s = Math.round((Date.now() - d.getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = Math.round(s / 60);
    if (m < 60) return m + 'm ago';
    const h = Math.round(m / 60);
    if (h < 24) return h + 'h ago';
    const days = Math.round(h / 24);
    if (days < 30) return days + 'd ago';
    return fmtDate(iso);
  }

  function fmtHours(h) {
    if (h === null || h === undefined || isNaN(h)) return '—';
    if (h < 1) return Math.round(h * 60) + 'm';
    if (h < 48) return (Math.round(h * 10) / 10) + 'h';
    return (Math.round(h / 24 * 10) / 10) + 'd';
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function debounce(fn, ms) {
    let t;
    return function () {
      const args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 250);
    };
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 200);
  }

  /* ------------------------------------------------------------------ toasts */

  function toast(type, title, msg, ms) {
    let host = document.getElementById('toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'toasts'; host.className = 'toasts';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = 'toast toast--' + (type || 'info');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = '<div class="toast__body"><div class="toast__title">' + esc(title) + '</div>' +
      (msg ? '<div class="toast__msg">' + esc(msg) + '</div>' : '') + '</div>' +
      '<button class="toast__close" aria-label="Dismiss">×</button>';
    const close = function () { el.remove(); };
    el.querySelector('.toast__close').addEventListener('click', close);
    host.appendChild(el);
    setTimeout(close, ms || (type === 'error' ? 8000 : 4500));
    return el;
  }

  /* ------------------------------------------------------------------ modals */

  function modal(opts) {
    const back = document.createElement('div');
    back.className = 'modal-backdrop';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(opts.title) + '">' +
      '<div class="modal__head"><h2>' + esc(opts.title) + '</h2>' +
      '<button class="btn btn--ghost btn--icon" data-close aria-label="Close" style="margin-left:auto">' + icon('close') + '</button></div>' +
      '<div class="modal__body">' + (opts.body || '') + '</div>' +
      '<div class="modal__foot">' + (opts.foot || '') + '</div></div>';
    document.body.appendChild(back);
    const close = function () { back.remove(); document.removeEventListener('keydown', onKey); };
    function onKey(e) { if (e.key === 'Escape') close(); }
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.closest('[data-close]')) close();
    });
    document.addEventListener('keydown', onKey);
    return { el: back, close: close };
  }

  function confirm(opts) {
    return new Promise(function (resolve) {
      const m = modal({
        title: opts.title || 'Confirm',
        body: '<p style="margin:0">' + esc(opts.body || '') + '</p>',
        foot: '<button class="btn" data-close>Cancel</button>' +
          '<button class="btn ' + (opts.danger ? 'btn--danger' : 'btn--primary') + '" data-ok>' + esc(opts.confirmLabel || 'Confirm') + '</button>'
      });
      m.el.querySelector('[data-ok]').addEventListener('click', function () { m.close(); resolve(true); });
      m.el.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { resolve(false); }); });
      m.el.addEventListener('click', function (e) { if (e.target === m.el) resolve(false); });
    });
  }

  /* ------------------------------------------------------------------- shell */

  const NAV = [
    { id: 'dashboard', label: 'Overview', href: 'dashboard.html', icon: 'grid' },
    { id: 'report', label: 'File a report', href: 'report.html', icon: 'flag' },
    { id: 'map', label: 'Hazard map', href: 'map.html', icon: 'map' },
    { id: 'tracker', label: 'Resolution tracker', href: 'tracker.html', icon: 'list' },
    { id: 'analytics', label: 'Analytics', href: 'analytics.html', icon: 'chart' },
    { id: 'admin', label: 'Administration', href: 'admin.html', icon: 'shield', adminOnly: true },
    { id: 'guide', label: 'Field guide', href: 'guide.html', icon: 'book' }
  ];

  const MOBILE = ['dashboard', 'report', 'map', 'tracker', 'analytics'];

  function brandMark(size) {
    const s = size || 22;
    return '<svg class="brand__mark" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M12 2.5 20.5 6v6.2c0 4.9-3.5 8.6-8.5 9.8-5-1.2-8.5-4.9-8.5-9.8V6L12 2.5z" stroke="#2d7ff9" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M8.4 12.2l2.6 2.6 4.8-5" stroke="#e7eef5" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function navMarkup(active, session) {
    return '<a class="brand" href="dashboard.html">' + brandMark(24) +
      '<span><span class="brand__name">SENTINAL</span><span class="brand__sub">Safety intelligence</span></span></a>' +
      '<nav class="nav" aria-label="Main">' +
      NAV.filter(function (n) { return !n.adminOnly || (session && session.role === 'admin'); }).map(function (n) {
        const isActive = n.id === active;
        return '<a class="nav__item" href="' + n.href + '"' + (isActive ? ' aria-current="page"' : '') + '>' +
          icon(n.icon, 'nav__icon') + '<span>' + n.label + '</span>' +
          (n.id === 'tracker' ? '<span class="nav__badge" data-nav-open>—</span>' : '') +
          (n.id === 'admin' ? '<span class="nav__badge">A</span>' : '') +
          '</a>';
      }).join('') +
      '</nav>';
  }

  function renderShell(active, opts) {
    const session = Auth.session();
    const o = opts || {};
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.innerHTML = navMarkup(active, session) +
        '<div class="sidebar__foot"><div class="who">' +
        '<div class="who__avatar">' + esc((session ? session.display : '?').split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase()) + '</div>' +
        '<div class="who__meta"><div class="who__name">' + esc(session ? session.display : 'Signed out') + '</div>' +
        '<div class="who__role">' + esc(session ? session.role : '') + '</div></div></div>' +
        '<button class="btn btn--ghost btn--block" id="signOut" style="justify-content:flex-start;margin-top:6px">' + icon('logout') + 'Sign out</button>' +
        '<div style="font-size:10.5px;color:var(--faint);padding:8px 4px 0">v' + esc(CFG.version) + ' · local SQLite build</div>' +
        '</div>';
      const so = document.getElementById('signOut');
      if (so) so.addEventListener('click', Auth.signOut);
    }

    const topbar = document.getElementById('topbar');
    if (topbar) {
      topbar.innerHTML =
        '<button class="btn btn--ghost btn--icon" id="menuBtn" aria-label="Open navigation" style="display:none">' + icon('menu') + '</button>' +
        '<div class="topbar__title"><h1>' + esc(o.title || '') + '</h1>' + (o.subtitle ? '<span>' + esc(o.subtitle) + '</span>' : '') + '</div>' +
        '<div class="topbar__right">' +
        (session ? '<span class="badge badge--' + (session.role === 'admin' ? 'accent' : 'neutral') + '">' + esc(session.role) + '</span>' : '') +
        (o.actions || '') +
        '</div>';
      const mb = document.getElementById('menuBtn');
      if (mb) {
        mb.style.display = '';
        mb.addEventListener('click', function () {
          const sb = document.getElementById('sidebar');
          sb.classList.toggle('is-open');
        });
      }
    }

    const mobile = document.getElementById('mobilebar');
    if (mobile) {
      mobile.innerHTML = MOBILE.map(function (id) {
        const n = NAV.find(function (x) { return x.id === id; });
        return '<a href="' + n.href + '"' + (id === active ? ' aria-current="page"' : '') + '>' + icon(n.icon, 'nav__icon') + '<span>' + n.label.split(' ')[0] + '</span></a>';
      }).join('');
    }

    document.addEventListener('click', function (e) {
      const sb = document.getElementById('sidebar');
      if (sb && sb.classList.contains('is-open') && !e.target.closest('#sidebar') && !e.target.closest('#menuBtn')) {
        sb.classList.remove('is-open');
      }
    });
  }

  function refreshOpenBadge() {
    try {
      const n = DB.scalar("SELECT COUNT(*) FROM reports WHERE status != 'resolved'");
      document.querySelectorAll('[data-nav-open]').forEach(function (el) { el.textContent = n; });
    } catch (err) { /* database not ready yet */ }
  }

  /* -------------------------------------------------------------------- boot */

  async function boot(pageFn) {
    const bootEl = document.getElementById('boot');
    try {
      await pageFn();
      if (bootEl) bootEl.remove();
    } catch (err) {
      console.error('[SENTINAL] boot failed', err);
      if (bootEl) {
        bootEl.innerHTML = '<div class="boot__inner" style="max-width:420px;padding:20px">' +
          '<div style="color:var(--crit)">' + icon('alert') + '</div>' +
          '<h2>Something went wrong loading SENTINAL</h2>' +
          '<p style="font-size:12.5px;color:var(--muted)">' + esc(err.message || String(err)) + '</p>' +
          '<button class="btn btn--primary" onclick="location.reload()">Reload the page</button></div>';
      } else {
        toast('error', 'SENTINAL could not start', err.message || String(err));
      }
    }
  }

  /* ------------------------------------------------------------------ charts */

  function pathFrom(values, w, h, pad) {
    const p = pad === undefined ? 4 : pad;
    const max = Math.max.apply(null, values.concat([1]));
    const min = Math.min.apply(null, values.concat([0]));
    const span = Math.max(1, max - min);
    const step = values.length > 1 ? (w - p * 2) / (values.length - 1) : 0;
    return values.map(function (v, i) {
      const x = p + i * step;
      const y = h - p - ((v - min) / span) * (h - p * 2);
      return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
  }

  function sparkline(values, w, h, color) {
    if (!values.length) return '';
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" height="' + h + '">' +
      '<path d="' + pathFrom(values, w, h, 3) + '" fill="none" stroke="' + (color || 'var(--accent)') + '" stroke-width="1.6"/></svg>';
  }

  function lineChart(el, data) {
    const labels = data.labels || [];
    const values = data.values || [];
    const h = data.height || 170;
    const w = 640;
    const padL = 26, padR = 8, padT = 10, padB = 22;
    const max = Math.max.apply(null, values.concat([1]));
    const niceMax = Math.ceil(max / 4) * 4 || 4;
    const innerW = w - padL - padR, innerH = h - padT - padB;
    const step = values.length > 1 ? innerW / (values.length - 1) : 0;
    const pts = values.map(function (v, i) {
      return [padL + i * step, padT + innerH - (v / niceMax) * innerH];
    });
    const line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    const area = line + ' L' + (padL + innerW) + ' ' + (padT + innerH) + ' L' + padL + ' ' + (padT + innerH) + ' Z';
    let grid = '';
    for (let g = 0; g <= 4; g++) {
      const y = padT + (innerH / 4) * g;
      grid += '<line class="grid-line" x1="' + padL + '" x2="' + (w - padR) + '" y1="' + y + '" y2="' + y + '"/>';
      grid += '<text x="' + (padL - 6) + '" y="' + (y + 3) + '" text-anchor="end">' + Math.round(niceMax - (niceMax / 4) * g) + '</text>';
    }
    const ticks = labels.map(function (l, i) {
      if (labels.length > 8 && i % Math.ceil(labels.length / 6) !== 0 && i !== labels.length - 1) return '';
      const x = padL + i * step;
      return '<text x="' + x.toFixed(1) + '" y="' + (h - 6) + '" text-anchor="middle">' + esc(l) + '</text>';
    }).join('');
    const dots = pts.map(function (p, i) {
      return '<circle class="point" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.6"><title>' + esc(labels[i] + ': ' + values[i]) + '</title></circle>';
    }).join('');
    el.innerHTML = '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(data.aria || 'Trend chart') + '">' +
      '<defs><linearGradient id="grad-accent" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="rgba(46,204,143,0.30)"/><stop offset="100%" stop-color="rgba(46,204,143,0)"/>' +
      '</linearGradient></defs>' + grid +
      '<path d="' + area + '" fill="url(#grad-accent)"/>' +
      '<path class="series" d="' + line + '"/>' + dots + ticks + '</svg>';
  }

  function barRows(el, items, opts) {
    const o = opts || {};
    const max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    if (!items.length) {
      el.innerHTML = '<div class="empty">No data for this period.</div>';
      return;
    }
    el.innerHTML = '<div class="bars">' + items.map(function (i) {
      const pct = Math.round((i.value / max) * 100);
      return '<div class="bars__row"><span class="muted" title="' + esc(i.label) + '">' + esc(i.label) + '</span>' +
        '<span class="bars__track"><span class="bars__fill" style="width:' + pct + '%' + (i.color ? ';background:' + i.color : '') + '"></span></span>' +
        '<span class="bars__val">' + esc(i.value) + (o.suffix || '') + '</span></div>';
    }).join('') + '</div>';
  }

  function donut(el, items, opts) {
    const o = opts || {};
    const total = items.reduce(function (a, b) { return a + b.value; }, 0);
    if (!total) { el.innerHTML = '<div class="empty">No data yet.</div>'; return; }
    const size = 132, r = 52, cx = size / 2, cy = size / 2, stroke = 14;
    let acc = 0;
    const circ = 2 * Math.PI * r;
    const arcs = items.map(function (it) {
      const frac = it.value / total;
      const dash = frac * circ;
      const seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + it.color + '" stroke-width="' + stroke +
        '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (circ - dash).toFixed(2) + '" stroke-dashoffset="' + (-acc * circ).toFixed(2) +
        '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' + esc(it.label + ': ' + it.value) + '</title></circle>';
      acc += frac;
      return seg;
    }).join('');
    el.innerHTML = '<div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">' +
      '<svg class="chart" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(o.aria || 'Distribution') + '">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--surface-3)" stroke-width="' + stroke + '"/>' + arcs +
      '<text x="' + cx + '" y="' + (cy - 1) + '" text-anchor="middle" style="font-size:18px;font-weight:600;fill:var(--text)">' + total + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" style="font-size:9px;letter-spacing:.1em;text-transform:uppercase">' + esc(o.centerLabel || 'total') + '</text>' +
      '</svg>' +
      '<div class="legend-inline" style="flex-direction:column;gap:7px">' + items.map(function (it) {
        return '<span><i style="background:' + it.color + '"></i>' + esc(it.label) + ' <b style="color:var(--text);font-weight:600">' + it.value + '</b></span>';
      }).join('') + '</div></div>';
  }

  /* ------------------------------------------------------------------ badges */

  const BAND_CLASS = { low: 'low', moderate: 'moderate', high: 'high', critical: 'critical' };
  function riskBadge(band, score) {
    const b = (band || 'low').toLowerCase();
    return '<span class="badge badge--' + (BAND_CLASS[b] || 'neutral') + '"><span class="badge__dot"></span>' +
      b.charAt(0).toUpperCase() + b.slice(1) + (score !== undefined && score !== null ? ' · ' + Math.round(score) : '') + '</span>';
  }

  const STATUS_CLASS = { reported: 'neutral', triaged: 'accent', in_progress: 'high', resolved: 'low' };
  const STATUS_LABEL = { reported: 'Reported', triaged: 'Triaged', in_progress: 'In progress', resolved: 'Resolved' };
  function statusBadge(status) {
    return '<span class="badge badge--' + (STATUS_CLASS[status] || 'neutral') + '"><span class="badge__dot"></span>' + (STATUS_LABEL[status] || status) + '</span>';
  }

  function category(id) {
    return CFG.categories.find(function (c) { return c.id === id; }) || { id: id, label: id, dept: 'General Works', icon: 'dot', weight: 30 };
  }

  function categoryChip(id) {
    const c = category(id);
    return '<span style="display:inline-flex;align-items:center;gap:6px">' + icon(c.icon) + esc(c.label) + '</span>';
  }

  function statusOptions(selected) {
    return CFG.statuses.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === selected ? ' selected' : '') + '>' + esc(s.label) + '</option>';
    }).join('');
  }

  function categoryOptions(selected, includeAll) {
    return (includeAll ? '<option value="">All categories</option>' : '<option value="">Choose a category</option>') +
      CFG.categories.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === selected ? ' selected' : '') + '>' + esc(c.label) + '</option>';
      }).join('');
  }

  /* ------------------------------------------------------------ page helpers */

  function emptyState(title, body, actionHtml) {
    return '<div class="empty">' + icon('search') +
      '<strong>' + esc(title) + '</strong><span>' + esc(body) + '</span>' + (actionHtml || '') + '</div>';
  }

  function skeletonRows(n) {
    let out = '';
    for (let i = 0; i < n; i++) out += '<div class="skeleton skeleton--line" style="width:' + (60 + Math.random() * 35) + '%"></div>';
    return out;
  }

  function setBusy(btn, busy, labelWhenBusy) {
    if (!btn) return;
    if (busy) {
      btn.dataset.label = btn.innerHTML;
      btn.classList.add('is-loading');
      btn.disabled = true;
      btn.innerHTML = '<span class="btn__spinner"></span>' + esc(labelWhenBusy || 'Working…');
    } else {
      btn.classList.remove('is-loading');
      btn.disabled = false;
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  }

  return {
    icon: icon, esc: esc,
    fmtDate: fmtDate, fmtTime: fmtTime, fmtDateTime: fmtDateTime, relTime: relTime, fmtHours: fmtHours,
    clamp: clamp, debounce: debounce, download: download,
    toast: toast, modal: modal, confirm: confirm,
    renderShell: renderShell, refreshOpenBadge: refreshOpenBadge, boot: boot, brandMark: brandMark,
    NAV: NAV,
    sparkline: sparkline, lineChart: lineChart, barRows: barRows, donut: donut,
    riskBadge: riskBadge, statusBadge: statusBadge, statusOptions: statusOptions,
    category: category, categoryChip: categoryChip, categoryOptions: categoryOptions,
    emptyState: emptyState, skeletonRows: skeletonRows, setBusy: setBusy
  };
})();

window.UI = UI;
