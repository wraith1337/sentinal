/* =============================================================================
   SENTINAL — PIP, the in-app assistant
   Two layers:
   1. Suggested questions. Each one is answered immediately from the local
      SQLite database, so the panel is useful with no network at all.
   2. Free text. Sent to the assistant proxy configured in runtime-config.json;
      the provider keys stay server-side. If the proxy is busy or unreachable,
      the suggested questions keep working and the panel says so plainly.
   ============================================================================= */

const PIP = (function () {
  const CALLS_KEY = 'sentinal.pip.calls';
  const COOLDOWN_KEY = 'sentinal.pip.cooldown';
  const OPEN_KEY = 'sentinal.pip.open';

  let panel = null;
  let log = null;
  let busy = false;
  let configLoaded = false;

  /* -------------------------------------------------------------- providers */

  function providerList() {
    return (CFG.ai.providers || []).filter(function (p) { return p && p.key && p.baseUrl && p.model; });
  }

  function cooldowns() {
    try { return JSON.parse(sessionStorage.getItem(COOLDOWN_KEY) || '{}'); } catch (e) { return {}; }
  }
  function setCooldown(id, ms) {
    const c = cooldowns(); c[id] = Date.now() + ms;
    sessionStorage.setItem(COOLDOWN_KEY, JSON.stringify(c));
  }
  function isCooling(id) { const c = cooldowns(); return c[id] && c[id] > Date.now(); }
  function coolingFor(id) { const c = cooldowns(); return c[id] ? Math.max(0, Math.ceil((c[id] - Date.now()) / 1000)) : 0; }
  function readyProviders() { return providerList().filter(function (p) { return !isCooling(p.id); }); }

  function callsUsed() { return Number(sessionStorage.getItem(CALLS_KEY) || 0); }
  function bumpCalls() { sessionStorage.setItem(CALLS_KEY, String(callsUsed() + 1)); }

  async function loadRuntimeConfig() {
    if (configLoaded) return providerList();
    configLoaded = true;
    if (providerList().length) return providerList();
    if (!CFG.ai.configUrl) return [];
    try {
      const res = await fetch(CFG.ai.configUrl, { cache: 'no-store' });
      if (!res.ok) return [];
      const cfg = await res.json();
      const list = Array.isArray(cfg.providers) ? cfg.providers : [];
      CFG.ai.providers = list.filter(function (p) { return p && p.key && p.baseUrl && p.model; });
      if (cfg.systemPrompt) CFG.ai.systemPrompt = cfg.systemPrompt;
    } catch (err) {
      console.info('[SENTINAL] assistant endpoint not reachable:', err.message);
    }
    return providerList();
  }

  async function callProvider(provider, messages) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, CFG.ai.requestTimeoutMs);
    const headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + provider.key };
    if (provider.headers) Object.assign(headers, provider.headers);

    let res;
    try {
      res = await fetch(provider.baseUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ model: provider.model, messages: messages, temperature: 0.35, max_tokens: provider.maxTokens || 480 }),
        signal: controller.signal
      });
    } catch (err) {
      clearTimeout(timer);
      const e = new Error(err.name === 'AbortError' ? 'no answer within ' + Math.round(CFG.ai.requestTimeoutMs / 1000) + 's' : 'network error');
      e.kind = 'network';
      throw e;
    }
    clearTimeout(timer);

    if (!res.ok) {
      let detail = '';
      try {
        const j = await res.json();
        detail = (j.error && (j.error.message || j.error)) || j.message || '';
      } catch (e) { /* not JSON */ }
      const err = new Error(String(detail).slice(0, 240) || ('HTTP ' + res.status));
      err.status = res.status;
      err.kind = res.status === 429 ? 'rate' : (res.status === 401 || res.status === 403 ? 'auth' : (res.status >= 500 ? 'server' : 'request'));
      throw err;
    }

    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text || !String(text).trim()) {
      const err = new Error('empty answer'); err.kind = 'request'; throw err;
    }
    return { text: String(text).trim(), model: data.model || provider.model };
  }

  async function complete(messages) {
    await loadRuntimeConfig();
    const pool = readyProviders();
    if (!pool.length) {
      const err = new Error('The assistant service is busy right now. The questions below still work from your own records.');
      err.kind = 'busy';
      throw err;
    }
    let lastErr = null;
    const attempts = Math.min(pool.length, CFG.ai.maxPoolAttempts);
    for (let i = 0; i < attempts; i++) {
      const provider = pool[(Math.floor(Math.random() * pool.length) + i) % pool.length];
      if (isCooling(provider.id)) continue;
      try {
        const out = await callProvider(provider, messages);
        return { text: out.text, model: out.model, provider: provider };
      } catch (err) {
        lastErr = err;
        const ms = err.kind === 'rate' ? CFG.ai.cooldownMs.rate
          : err.kind === 'auth' ? CFG.ai.cooldownMs.auth
            : err.kind === 'server' ? CFG.ai.cooldownMs.server
              : CFG.ai.cooldownMs.network;
        setCooldown(provider.id, ms);
      }
    }
    const err = new Error('The assistant service is busy right now. Try again in about a minute — the questions below keep working from your own records.');
    err.kind = 'busy';
    err.cause = lastErr;
    throw err;
  }

  /* --------------------------------------------------------------- context */

  function systemMessage() {
    let stats = '';
    try { stats = Reports.contextSummary(30); } catch (e) { stats = 'Statistics are unavailable right now.'; }
    const session = window.Auth ? Auth.session() : null;
    return CFG.ai.systemPrompt + '\n\n--- SENTINAL CONTEXT ---\n' + stats +
      '\nThe signed-in user is ' + (session ? session.display + ' (' + session.role + ')' : 'unknown') + '.' +
      '\n--- END CONTEXT ---\nAnswer using only this context plus general safety knowledge. Never invent statistics or claim an authority was notified.';
  }

  /* ----------------------------------------------------- computed answers */

  function refLink(r) {
    return '<a href="report-detail.html?id=' + r.id + '">' + UI.esc(r.ref) + '</a>';
  }

  const QUESTIONS = [
    {
      id: 'riskiest',
      label: 'Which open reports are the riskiest?',
      answer: function () {
        const rows = Reports.list({ openOnly: true, order: 'risk_score DESC', limit: 3 });
        if (!rows.length) return 'Nothing is open right now — every report in the district has been resolved.';
        return 'Highest risk open right now:\n' + rows.map(function (r) {
          return '• ' + refLink(r) + ' · ' + UI.esc(UI.category(r.category).label) + ' · ' + Math.round(r.risk_score) + '/100 · ' + UI.esc(r.address) + ' · ' + UI.esc(UI.statusBadge(r.status).replace(/<[^>]+>/g, ''));
        }).join('\n');
      }
    },
    {
      id: 'sla',
      label: 'What is past its SLA?',
      answer: function () {
        const open = Reports.list({ openOnly: true, order: 'due_at ASC' });
        const late = open.filter(function (r) { return new Date(r.due_at).getTime() < Date.now(); });
        if (!late.length) return 'Nothing is past its SLA. ' + open.length + ' report' + (open.length === 1 ? '' : 's') + ' open, all inside their target window.';
        return late.length + ' of ' + open.length + ' open reports are past their SLA:\n' + late.slice(0, 3).map(function (r) {
          const hours = (Date.now() - new Date(r.due_at).getTime()) / 3600000;
          return '• ' + refLink(r) + ' · ' + UI.esc(UI.category(r.category).label) + ' · ' + UI.fmtHours(hours) + ' overdue · ' + UI.esc(r.department);
        }).join('\n');
      }
    },
    {
      id: 'week',
      label: 'How many reports came in this week?',
      answer: function () {
        const now = Date.now();
        const week = Reports.list({ days: 7 });
        const prev = Reports.list({ days: 14 }).filter(function (r) { return new Date(r.created_at).getTime() < now - 7 * 86400000; });
        const open = week.filter(function (r) { return r.status !== 'resolved'; }).length;
        const resolved = week.filter(function (r) { return r.status === 'resolved'; }).length;
        const diff = week.length - prev.length;
        const trend = diff === 0 ? 'the same as the week before' : (diff > 0 ? diff + ' more than the week before' : Math.abs(diff) + ' fewer than the week before');
        return week.length + ' report' + (week.length === 1 ? '' : 's') + ' in the last 7 days (' + open + ' still open, ' + resolved + ' resolved) — ' + trend + '.';
      }
    },
    {
      id: 'hotspots',
      label: 'Where are the hotspots?',
      answer: function () {
        const s = Reports.stats(30);
        if (!s.hotspots.length) return 'No open clusters right now.';
        return 'Open clusters within about 700 m:\n' + s.hotspots.slice(0, 3).map(function (h) {
          return '• ' + UI.esc(h.addresses[0] || 'Unnamed location') + ' · ' + h.count + ' open · worst band ' + UI.esc(h.worst);
        }).join('\n') + '\nOpen the hazard map to see them plotted.';
      }
    },
    {
      id: 'score',
      label: 'How is the risk score calculated?',
      answer: function () {
        return 'The score is deterministic, from 0 to 100, and every factor is shown on the report page:\n' +
          '• Category baseline (fire 78, electrical 74, structural 70, road 58, public safety 56, drainage 52, lighting 44, waste 30, other 34)\n' +
          '• Severity 1-5 moves it by (severity − 3) × 7\n' +
          '• +6 for lighting, road and public-safety reports filed between 20:00 and 06:00\n' +
          '• Up to +12 for wording that signals immediate danger, vulnerable people, a repeat fault or heavy public exposure\n' +
          '• Up to +10 for other reports within 400 m in the last 30 days\n' +
          '• Up to +9 from the photo: dark frame, low contrast, busy scene\n' +
          'Bands: Low 0-34 (120 h), Moderate 35-59 (48 h), High 60-79 (12 h), Critical 80-100 (4 h).';
      }
    },
    {
      id: 'actions',
      label: 'What should I do about a hazard right now?',
      answer: function () {
        const open = Reports.list({ openOnly: true, order: 'risk_score DESC', limit: 1 });
        const cat = open.length ? open[0].category : 'other';
        const guide = {
          electrical: 'Treat every conductor as live. Keep people 3 m back, do not touch the pole or the wire, and ask for the feeder to be isolated before anyone works on it.',
          fire: 'Remove ignition sources, keep the lane clear for the fire crew, and report it to the fire liaison desk the same day.',
          structural: 'Keep the footpath clear with a barrier and get a structural inspection before the area reopens.',
          road: 'Cone or barricade the defect if it is in a live lane, and note the nearest landmark for the repair crew.',
          drainage: 'Clear the grate by hand only if it is safe, and photograph the water level for the drainage crew.',
          lighting: 'Ask for a temporary light tower if the stretch is used after dark, and note the pole numbers that are out.',
          waste: 'Request a same-week clearance and a second bin if the site is a repeat.',
          safety: 'Add a temporary barrier or signage until the fix lands.',
          other: 'Route it to general works for an inspection.'
        };
        return 'For the highest-risk open report (' + UI.esc(UI.category(cat).label) + '): ' + guide[cat] +
          '\nWhatever the category: keep yourself safe first, do not put yourself in the hazard to photograph it, and record the exact spot.';
      }
    },
    {
      id: 'urgent',
      label: 'How do I escalate something urgent?',
      answer: function () {
        return 'If someone is in danger now, call your local emergency number first — SENTINAL does not dispatch police, fire or medical services.\n' +
          'Then, inside SENTINAL: file the report at severity 4 or 5, put the hazard in the description ("live wire", "gas smell", "collapse"), and pin the exact spot. A critical score opens a 4 hour target and appears at the top of the desk queue.\n' +
          'If it is already filed, open it from the resolution tracker and tell your desk administrator the reference — they can move it to triaged immediately.';
      }
    },
    {
      id: 'mine',
      label: 'Where did my report go?',
      answer: function () {
        const session = window.Auth ? Auth.session() : null;
        if (!session) return 'Sign in to see your own reports.';
        const mine = Reports.list({ order: 'created_at DESC' }).filter(function (r) {
          return String(r.reporter || '').toLowerCase() === String(session.display || '').toLowerCase();
        });
        if (!mine.length) {
          return 'You have not filed a report from this account yet. The report form takes about a minute, and you get a reference to follow it.';
        }
        return 'Your last ' + Math.min(3, mine.length) + ' report' + (mine.length === 1 ? '' : 's') + ':\n' + mine.slice(0, 3).map(function (r) {
          return '• ' + refLink(r) + ' · ' + UI.esc(UI.category(r.category).label) + ' · ' + UI.esc(UI.statusBadge(r.status).replace(/<[^>]+>/g, '')) + ' · due ' + UI.fmtDate(r.due_at, { short: true });
        }).join('\n') + '\nOpen one to see its timeline and who it is with.';
      }
    }
  ];

  /* ------------------------------------------------------------------- view */

  function escapeHtml(text) {
    return UI.esc(text).replace(/\n/g, '<br>');
  }

  function richHtml(text) {
    // answers are built from escaped data plus our own <a> links
    return String(text).split('\n').map(function (line) { return line; }).join('<br>');
  }

  function bubble(role, html, opts) {
    const o = opts || {};
    const wrap = document.createElement('div');
    wrap.className = 'msg msg--' + (role === 'user' ? 'user' : (o.error ? 'error' : 'pip'));
    wrap.innerHTML = '<div class="msg__avatar">' + (role === 'user' ? 'You' : 'PIP') + '</div>' +
      '<div class="msg__bubble">' + html + '</div>';
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
    return wrap;
  }

  function renderQuestions() {
    const host = panel.querySelector('#pipChips');
    host.innerHTML = QUESTIONS.map(function (q) {
      return '<button class="pip-chip" type="button" data-q="' + q.id + '">' + UI.esc(q.label) + '</button>';
    }).join('');
    host.querySelectorAll('[data-q]').forEach(function (b) {
      b.addEventListener('click', function () { answerQuestion(b.dataset.q); });
    });
  }

  function answerQuestion(id) {
    const q = QUESTIONS.find(function (x) { return x.id === id; });
    if (!q) return;
    bubble('user', UI.esc(q.label));
    let text;
    try {
      text = q.answer();
    } catch (err) {
      text = 'That could not be read from the database: ' + err.message;
    }
    const el = bubble('pip', richHtml(text));
    el.dataset.answer = id;
    persist('user', q.label);
    persist('assistant', String(text).replace(/<[^>]+>/g, ''), 'local data');
  }

  function typing() {
    const el = bubble('pip', '<span class="typing"><i></i><i></i><i></i></span>');
    return el;
  }

  function persist(role, content, provider) {
    try {
      DB.run('INSERT INTO pip_messages (role, content, provider, created_at) VALUES (?,?,?,?)',
        [role, content, provider || null, new Date().toISOString()]);
    } catch (e) { /* history is a convenience */ }
  }

  function updateStatus() {
    const el = panel && panel.querySelector('#pipStatus');
    if (!el) return;
    const ready = readyProviders().length;
    el.textContent = ready ? 'your data + live assistant' : 'answers from your data';
  }

  function updateCounter() {
    const el = panel && panel.querySelector('#pipCounter');
    if (el) el.textContent = callsUsed() + '/' + CFG.ai.sessionCallCap;
  }

  function setOpen(open) {
    if (!panel) return;
    panel.hidden = !open;
    document.dispatchEvent(new CustomEvent('sentinal:pip-open', { detail: { open: open } }));
    const fab = document.getElementById('pipFab');
    if (fab) fab.style.display = open ? 'none' : '';
    sessionStorage.setItem(OPEN_KEY, open ? '1' : '0');
    if (open) {
      updateStatus();
      setTimeout(function () { panel.querySelector('#pipInput').focus(); }, 30);
      log.scrollTop = log.scrollHeight;
    }
  }

  function toggle() { setOpen(panel.hidden); }

  function loadHistory() {
    let rows = [];
    try { rows = DB.all('SELECT role, content FROM pip_messages ORDER BY id DESC LIMIT 16').reverse(); } catch (e) { rows = []; }
    log.innerHTML = '';
    bubble('pip', 'I can answer these from the district records right now. Ask one, or type a question and I will pass it to the assistant service.');
    if (rows.length) {
      rows.forEach(function (r) {
        bubble(r.role === 'user' ? 'user' : 'pip', escapeHtml(r.content));
      });
    }
  }

  function clearConversation() {
    UI.confirm({ title: 'Clear this conversation?', body: 'The messages in this panel will be deleted from the local database. Reports are not affected.', confirmLabel: 'Clear' })
      .then(function (ok) {
        if (!ok) return;
        DB.run('DELETE FROM pip_messages');
        loadHistory();
        UI.toast('ok', 'Conversation cleared');
      });
  }

  async function send(text) {
    if (!panel) mount();
    if (busy) return;
    const content = String(text || '').trim();
    if (!content) return;

    if (callsUsed() >= CFG.ai.sessionCallCap) {
      bubble('pip', 'This session has used its ' + CFG.ai.sessionCallCap + ' assistant messages. The question buttons above still work from your records; reload the page for a fresh allowance.', { error: false });
      return;
    }

    setOpen(true);
    bubble('user', escapeHtml(content));
    persist('user', content);
    const typingEl = typing();
    busy = true;

    const history = [];
    try {
      const rows = DB.all('SELECT role, content FROM pip_messages ORDER BY id DESC LIMIT 10').reverse();
      rows.forEach(function (r) { history.push({ role: r.role === 'user' ? 'user' : 'assistant', content: r.content }); });
    } catch (e) { history.push({ role: 'user', content: content }); }

    const messages = [{ role: 'system', content: systemMessage() }].concat(history);

    try {
      const out = await complete(messages);
      typingEl.remove();
      bubble('pip', escapeHtml(out.text));
      persist('assistant', out.text, 'assistant service');
      bumpCalls();
      updateCounter();
      updateStatus();
    } catch (err) {
      typingEl.remove();
      bubble('pip', UI.esc(err.message) + '<div style="margin-top:8px"><button class="btn btn--sm" data-retry>Try again</button></div>');
      const retry = log.querySelector('[data-retry]:last-of-type');
      if (retry) retry.addEventListener('click', function () { send(content); });
      updateStatus();
    } finally {
      busy = false;
    }
  }

  function mount() {
    if (panel) return;
    const session = window.Auth ? Auth.session() : null;
    if (!session) return;

    const fab = document.createElement('button');
    fab.className = 'pip-fab';
    fab.id = 'pipFab';
    fab.innerHTML = '<span class="pip-fab__dot"></span>Ask PIP';
    fab.setAttribute('aria-label', 'Open the PIP assistant');
    document.body.appendChild(fab);

    panel = document.createElement('section');
    panel.className = 'pip-panel';
    panel.id = 'pipPanel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'PIP assistant');
    panel.innerHTML =
      '<header class="pip-head">' +
      '<div class="pip-head__title">PIP<span class="pip-head__sub" id="pipStatus">answers from your data</span></div>' +
      '<div class="pip-head__actions">' +
      '<button class="btn btn--ghost btn--icon" id="pipClear" aria-label="Clear conversation" title="Clear conversation">' + UI.icon('refresh') + '</button>' +
      '<button class="btn btn--ghost btn--icon" id="pipClose" aria-label="Close assistant">' + UI.icon('close') + '</button>' +
      '</div></header>' +
      '<div class="pip-log" id="pipLog" aria-live="polite"></div>' +
      '<div class="pip-chips" id="pipChips"></div>' +
      '<form class="pip-form" id="pipForm">' +
      '<textarea class="textarea" id="pipInput" rows="1" placeholder="Or ask in your own words…" aria-label="Message PIP"></textarea>' +
      '<button class="btn btn--primary btn--icon" type="submit" id="pipSend" aria-label="Send">' + UI.icon('arrow') + '</button>' +
      '</form>' +
      '<div class="pip-foot"><span>SENTINAL never contacts emergency services.</span><span id="pipCounter">0/' + CFG.ai.sessionCallCap + '</span></div>';
    document.body.appendChild(panel);
    log = panel.querySelector('#pipLog');

    fab.addEventListener('click', toggle);
    panel.querySelector('#pipClose').addEventListener('click', function () { setOpen(false); });
    panel.querySelector('#pipClear').addEventListener('click', clearConversation);
    panel.querySelector('#pipForm').addEventListener('submit', function (e) {
      e.preventDefault();
      const input = panel.querySelector('#pipInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      input.style.height = '';
      send(text);
    });
    panel.querySelector('#pipInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        panel.querySelector('#pipForm').dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
    panel.querySelector('#pipInput').addEventListener('input', function (e) {
      e.target.style.height = 'auto';
      e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px';
    });

    renderQuestions();
    updateCounter();
    loadHistory();
    loadRuntimeConfig().then(updateStatus);
    if (sessionStorage.getItem(OPEN_KEY) === '1') setOpen(true);
  }

  function ask(text) {
    if (!panel) mount();
    setOpen(true);
    send(text);
  }

  return { mount: mount, ask: ask, toggle: toggle, open: function () { setOpen(true); }, close: function () { setOpen(false); }, QUESTIONS: QUESTIONS };
})();

window.PIP = PIP;
