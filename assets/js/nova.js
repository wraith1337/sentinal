/* =============================================================================
   SENTINAL — NOVA, the tutorial character
   A small guided walkthrough that changes with what is actually in the
   database. It is dismissible, and it never blocks the interface.
   ============================================================================= */

const Nova = (function () {
  const KEY = 'sentinal.nova';

  const AVATAR =
    '<svg width="46" height="46" viewBox="0 0 46 46" fill="none" aria-hidden="true">' +
    '<rect x="6" y="11" width="34" height="26" rx="9" fill="#131c24" stroke="#2a3945"/>' +
    '<rect x="12" y="19" width="22" height="7" rx="3.5" fill="#0b1016" stroke="#2d7ff9" stroke-width="1.4"/>' +
    '<circle cx="18" cy="22.5" r="1.8" fill="#2d7ff9"/>' +
    '<circle cx="26" cy="22.5" r="1.8" fill="#5b6b78"/>' +
    '<path d="M23 11V6" stroke="#2a3945" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="23" cy="5" r="2.4" fill="#2d7ff9"/>' +
    '<path d="M16 31h14" stroke="#2a3945" stroke-width="1.6" stroke-linecap="round"/>' +
    '</svg>';

  function state() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; }
  }
  function save(patch) {
    localStorage.setItem(KEY, JSON.stringify(Object.assign(state(), patch)));
  }

  function steps() {
    const total = 0;
    let has = total;
    try { has = DB.scalar('SELECT COUNT(*) FROM reports') || 0; } catch (e) { has = 0; }
    const list = [];
    if (!has) {
      list.push({ title: 'Start here', text: 'The database is empty. File your first hazard report — the risk engine scores it as you type.', action: { label: 'File a report', href: 'report.html' } });
    } else {
      list.push({ title: 'Overview', text: 'This is the control room: open hazards, risk mix and everything past its SLA.', action: { label: 'Next', step: true } });
      list.push({ title: 'Hazard map', text: 'Every report with coordinates is plotted. Click a pin for its score and status.', action: { label: 'Open the map', href: 'map.html' } });
      list.push({ title: 'Resolution tracker', text: 'Reports move left to right: reported, triaged, in progress, resolved. Admins move them; everyone can watch.', action: { label: 'Open the tracker', href: 'tracker.html' } });
      list.push({ title: 'Ask PIP', text: 'The assistant reads this database — scores, hotspots, SLAs — and answers from it. It never claims to have contacted anyone.', action: { label: 'Finish', done: true } });
    }
    return list;
  }

  function mount() {
    const s = state();
    if (s.dismissed) return;
    if (!window.Auth || !Auth.session()) return;
    const list = steps();
    let index = Math.min(s.step || 0, list.length - 1);
    if (s.done) return;

    const el = document.createElement('div');
    el.className = 'nova';
    el.id = 'novaRoot';
    el.innerHTML =
      '<button class="nova__avatar" id="novaToggle" aria-label="Open the guided tour" aria-expanded="false" title="Guided tour">' + AVATAR + '<span class="nova__dot"></span></button>' +
      '<div class="nova__bubble" id="novaBubble" hidden><div class="nova__title">NOVA · guide' +
      '<button class="nova__close" id="novaClose" aria-label="Close the guide">×</button></div>' +
      '<div id="novaText"></div>' +
      '<div class="nova__actions"><span id="novaAction"></span>' +
      '<button class="btn btn--ghost btn--sm" id="novaSkip">Skip tour</button>' +
      '<span class="nova__step" id="novaStep"></span></div></div>';
    // Dock the guide into the top bar so it never sits on top of content.
    const bar = document.querySelector('.topbar__right');
    if (bar) {
      el.classList.add('nova--bar');
      bar.insertBefore(el, bar.firstChild);
    } else {
      document.body.appendChild(el);
    }

    function paint() {
      const step = list[index];
      el.querySelector('#novaText').innerHTML = '<strong>' + UI.esc(step.title) + '</strong><br>' + UI.esc(step.text);
      el.querySelector('#novaStep').textContent = (index + 1) + '/' + list.length;
      const host = el.querySelector('#novaAction');
      host.innerHTML = '';
      const a = step.action;
      const btn = document.createElement('button');
      btn.className = 'btn btn--primary btn--sm';
      btn.textContent = a.label;
      btn.addEventListener('click', function () {
        if (a.href) { save({ step: index + 1 }); location.href = a.href; return; }
        if (a.done) { save({ done: true, step: index + 1 }); el.remove(); return; }
        index = Math.min(index + 1, list.length - 1);
        save({ step: index });
        paint();
      });
      host.appendChild(btn);
    }

    const bubble = el.querySelector('#novaBubble');
    const toggle = el.querySelector('#novaToggle');

    function setOpen(open) {
      bubble.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) paint();
    }

    toggle.addEventListener('click', function () { setOpen(bubble.hidden); });
    el.querySelector('#novaClose').addEventListener('click', function () { setOpen(false); });
    el.querySelector('#novaSkip').addEventListener('click', function () {
      save({ dismissed: true });
      el.remove();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !bubble.hidden) setOpen(false);
    });
    // Keep the guide out of the way of the assistant panel.
    document.addEventListener('sentinal:pip-open', function (e) {
      if (e.detail && e.detail.open) { setOpen(false); el.style.display = 'none'; }
      else { el.style.display = ''; }
    });

  }

  function reset() {
    localStorage.removeItem(KEY);
  }

  return { mount: mount, reset: reset };
})();

window.Nova = Nova;
