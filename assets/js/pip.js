/* =============================================================================
   SENTINAL — PIP, the in-app assistant
   Real model calls from the browser against a pool of free-tier provider keys.
   The pool rotates on rate limits, auth failures, server errors and timeouts,
   puts the failed key on a cooldown, and only reports "busy" when every key in
   the pool is cooling down.
   ============================================================================= */

const PIP = (function () {
  const CALLS_KEY = 'sentinal.pip.calls';
  const COOLDOWN_KEY = 'sentinal.pip.cooldown';
  const OPEN_KEY = 'sentinal.pip.open';

  let panel = null;
  let log = null;
  let busy = false;

  /* ------------------------------------------------------------- cooldowns */

  function cooldowns() {
    try { return JSON.parse(sessionStorage.getItem(COOLDOWN_KEY) || '{}'); } catch (e) { return {}; }
  }
  function setCooldown(id, ms) {
    const c = cooldowns();
    c[id] = Date.now() + ms;
    sessionStorage.setItem(COOLDOWN_KEY, JSON.stringify(c));
  }
  function isCooling(id) {
    const c = cooldowns();
    return c[id] && c[id] > Date.now();
  }
  function coolingFor(id) {
    const c = cooldowns();
    return c[id] ? Math.max(0, Math.ceil((c[id] - Date.now()) / 1000)) : 0;
  }

  function callsUsed() {
    return Number(sessionStorage.getItem(CALLS_KEY) || 0);
  }
  function bumpCalls() {
    sessionStorage.setItem(CALLS_KEY, String(callsUsed() + 1));
  }

  /* --------------------------------------------------------------- requests */

  function providerList() {
    return (CFG.ai.providers || []).filter(function (p) { return p && p.key && p.baseUrl && p.model; });
  }

  let configLoaded = false;

  /**
   * Load the provider pool at runtime. Nothing is compiled into the bundle:
   * a deployment drops in runtime-config.json (or a proxy URL), and the
   * assistant works from whatever that returns.
   */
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
      console.info('[SENTINAL] no runtime assistant config:', err.message);
    }
    return providerList();
  }

  function readyProviders() {
    return providerList().filter(function (p) { return !isCooling(p.id); });
  }

  async function callProvider(provider, messages) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, CFG.ai.requestTimeoutMs);
    const body = {
      model: provider.model,
      messages: messages,
      temperature: 0.35,
      max_tokens: provider.maxTokens || 480
    };
    const headers = { 'Content-Type': 'application/json' };
    if (provider.kind === 'gemini') headers['Authorization'] = 'Bearer ' + provider.key;
    else headers['Authorization'] = 'Bearer ' + provider.key;
    if (provider.headers) Object.assign(headers, provider.headers);

    let res;
    try {
      res = await fetch(provider.baseUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body),
        signal: controller.signal
      });
    } catch (err) {
      clearTimeout(timer);
      const e = new Error(err.name === 'AbortError' ? 'The provider did not answer within ' + Math.round(CFG.ai.requestTimeoutMs / 1000) + 's.' : 'Network error reaching ' + provider.label + '.');
      e.kind = 'network';
      throw e;
    }
    clearTimeout(timer);

    if (!res.ok) {
      let detail = '';
      try {
        const j = await res.json();
        detail = (j.error && (j.error.message || j.error)) || j.message || '';
      } catch (e) { /* body was not JSON */ }
      const friendly = /busy|try again|rate|quota|capacity/i.test(String(detail)) ? String(detail).slice(0, 240) : '';
      const err = new Error(friendly || ('HTTP ' + res.status + (detail ? ': ' + String(detail).slice(0, 220) : '')));
      err.status = res.status;
      err.friendly = friendly;
      err.kind = res.status === 429 ? 'rate' : (res.status === 401 || res.status === 403 ? 'auth' : (res.status >= 500 ? 'server' : 'request'));
      throw err;
    }

    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text || !String(text).trim()) {
      const err = new Error('The provider returned an empty answer.');
      err.kind = 'request';
      throw err;
    }
    return { text: String(text).trim(), model: data.model || provider.model };
  }

  /**
   * Ask the pool. Returns {text, provider, model} or throws an Error with a
   * user-facing message.
   */
  async function complete(messages) {
    await loadRuntimeConfig();
    const pool = readyProviders();
    if (!providerList().length) {
      const err = new Error('The assistant is not available in this deployment right now. You can still file, track and analyse reports without it.');
      err.kind = 'nokey';
      throw err;
    }
    if (!pool.length) {
      const waits = providerList().map(function (p) { return coolingFor(p.id); }).filter(function (n) { return n > 0; });
      const soonest = waits.length ? Math.min.apply(null, waits) : 30;
      const err = new Error('Every key in the pool is cooling down right now. Try again in about ' + soonest + ' seconds.');
      err.kind = 'cooldown';
      throw err;
    }

    // Rotate: start from the key with the shortest cooldown history.
    const attempts = Math.min(pool.length, CFG.ai.maxPoolAttempts);
    let lastErr = null;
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
        console.warn('[SENTINAL] PIP provider failed', provider.id, err.message);
      }
    }
    if (lastErr && lastErr.friendly) {
      const busy = new Error(lastErr.friendly);
      busy.kind = 'busy';
      throw busy;
    }
    const err = new Error('The assistant is busy right now. Try again in about a minute.');
    err.kind = 'busy';
    throw err;
  }

  /* ---------------------------------------------------------------- context */

  function pageContext() {
    const bits = [];
    const page = location.pathname.split('/').pop() || 'dashboard.html';
    bits.push('The user is currently on the SENTINAL page "' + page + '".');
    if (page === 'report-detail.html') {
      const id = new URLSearchParams(location.search).get('id');
      const r = id ? Reports.get(id) : null;
      if (r) {
        const p = Reports.parse(r);
        bits.push('They are looking at report ' + p.ref + ': category ' + UI.category(p.category).label + ', severity ' + p.severity + '/5, status ' + p.status + ', risk ' + p.risk_score + '/100 (' + p.risk_band + '), department ' + p.department + ', address ' + p.address + '.');
        bits.push('Description: ' + p.description);
        if (p.factors && p.factors.length) {
          bits.push('Risk factors: ' + p.factors.map(function (f) { return f.name + ' ' + (f.delta >= 0 ? '+' : '') + f.delta; }).join(', ') + '.');
        }
      }
    }
    return bits.join('\n');
  }

  function systemMessage() {
    let stats = '';
    try { stats = Reports.contextSummary(30); } catch (e) { stats = 'Statistics are unavailable right now.'; }
    return CFG.ai.systemPrompt + '\n\n--- SENTINAL CONTEXT ---\n' + stats + '\n' + pageContext() +
      '\n--- END CONTEXT ---\nAnswer using only this context plus general safety knowledge. Never invent statistics or claim an authority was notified.';
  }

  /* ------------------------------------------------------------------- view */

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
      '<div class="pip-head__title">PIP<span class="pip-head__sub" id="pipStatus">assistant</span></div>' +
      '<div class="pip-head__actions">' +
      '<button class="btn btn--ghost btn--icon" id="pipClear" aria-label="Clear conversation" title="Clear conversation">' + UI.icon('refresh') + '</button>' +
      '<button class="btn btn--ghost btn--icon" id="pipClose" aria-label="Close assistant">' + UI.icon('close') + '</button>' +
      '</div></header>' +
      '<div class="pip-log" id="pipLog" aria-live="polite"></div>' +
      '<div class="pip-chips" id="pipChips"></div>' +
      '<form class="pip-form" id="pipForm">' +
      '<textarea class="textarea" id="pipInput" rows="1" placeholder="Ask about a report, a score or the statistics…" aria-label="Message PIP"></textarea>' +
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

    renderChips();
    updateCounter();
    updateStatus();
    loadRuntimeConfig().then(function (list) {
      updateStatus();
      if (!list.length) setUnavailable();
    });

    if (sessionStorage.getItem(OPEN_KEY) === '1') setOpen(true);
    loadHistory();
  }

  function renderChips() {
    const chips = [
      'What does my risk score mean?',
      'Which area has the most open hazards?',
      'What should I do about a live electrical hazard?',
      'How do I write a stronger report?'
    ];
    panel.querySelector('#pipChips').innerHTML = chips.map(function (c) {
      return '<button class="pip-chip" type="button">' + UI.esc(c) + '</button>';
    }).join('');
    panel.querySelectorAll('.pip-chip').forEach(function (b) {
      b.addEventListener('click', function () { send(b.textContent); });
    });
  }

  function updateCounter() {
    const el = panel && panel.querySelector('#pipCounter');
    if (el) el.textContent = callsUsed() + '/' + CFG.ai.sessionCallCap;
  }

  function updateStatus() {
    const el = panel && panel.querySelector('#pipStatus');
    if (!el) return;
    const total = providerList().length;
    const ready = readyProviders().length;
    if (!total) el.textContent = 'no keys configured';
    else el.textContent = ready + ' of ' + total + ' keys ready';
  }

  function setUnavailable() {
    if (!panel) return;
    const input = panel.querySelector('#pipInput');
    const sendBtn = panel.querySelector('#pipSend');
    input.disabled = true;
    input.placeholder = 'Assistant unavailable in this deployment';
    sendBtn.disabled = true;
    panel.querySelector('#pipChips').innerHTML = '<span class="muted" style="font-size:11.5px">The assistant endpoint is not configured here. Reports, the map, the tracker and analytics all work normally.</span>';
    log.innerHTML = '';
    bubble('pip', 'The assistant is not available in this deployment right now. Everything else works: file a report, follow it on the map and in the tracker, and read the analytics.');
  }

  function setOpen(open) {
    if (!panel) return;
    panel.hidden = !open;
    const fab = document.getElementById('pipFab');
    if (fab) fab.style.display = open ? 'none' : '';
    sessionStorage.setItem(OPEN_KEY, open ? '1' : '0');
    if (open) {
      updateStatus();
      setTimeout(function () { panel.querySelector('#pipInput').focus(); }, 30);
      log.scrollTop = log.scrollHeight;
    }
  }

  function toggle() {
    setOpen(panel.hidden);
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

  function escapeHtml(text) {
    return UI.esc(text).replace(/\n/g, '<br>');
  }

  function typing() {
    const el = bubble('pip', '<span class="typing"><i></i><i></i><i></i></span>');
    el.dataset.typing = '1';
    return el;
  }

  function persist(role, content, provider) {
    try {
      DB.run('INSERT INTO pip_messages (role, content, provider, created_at) VALUES (?,?,?,?)',
        [role, content, provider || null, new Date().toISOString()]);
    } catch (e) { /* conversation history is a convenience, not critical */ }
  }

  function loadHistory() {
    let rows = [];
    try {
      rows = DB.all('SELECT role, content FROM pip_messages ORDER BY id DESC LIMIT 24').reverse();
    } catch (e) { rows = []; }
    log.innerHTML = '';
    if (!rows.length) {
      bubble('pip', 'Hello. I am PIP, the SENTINAL assistant. I can explain a risk score, help you describe a hazard, or read the statistics in this database. I do not contact emergency services — for anything happening now, call your local emergency number.');
      return;
    }
    rows.forEach(function (r) { bubble(r.role === 'user' ? 'user' : 'pip', escapeHtml(r.content)); });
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
      bubble('pip', 'This session has used all ' + CFG.ai.sessionCallCap + ' assistant messages (a cap that keeps the free keys usable for everyone). Reload the page to start a new session.', { error: true });
      return;
    }

    setOpen(true);
    bubble('user', escapeHtml(content));
    persist('user', content);
    const typingEl = typing();
    busy = true;

    const history = [];
    try {
      const rows = DB.all('SELECT role, content FROM pip_messages ORDER BY id DESC LIMIT 12').reverse();
      rows.forEach(function (r) { history.push({ role: r.role === 'user' ? 'user' : 'assistant', content: r.content }); });
    } catch (e) { history.push({ role: 'user', content: content }); }

    const messages = [{ role: 'system', content: systemMessage() }].concat(history);
    if (messages[messages.length - 1].content !== content) messages.push({ role: 'user', content: content });

    try {
      const out = await complete(messages);
      typingEl.remove();
      bubble('pip', escapeHtml(out.text));
      persist('assistant', out.text, out.provider.label + ' · ' + out.model);
      bumpCalls();
      updateCounter();
      updateStatus();
    } catch (err) {
      typingEl.remove();
      const soft = err.kind === 'busy' || err.kind === 'cooldown' || err.kind === 'rate' || err.kind === 'exhausted';
      const hint = err.kind === 'nokey' ? '' : '<div style="margin-top:8px"><button class="btn btn--sm" data-retry>Try again</button></div>';
      const el = bubble('pip', UI.esc(err.message) + hint, { error: !soft });
      const retry = el.querySelector('[data-retry]');
      if (retry) retry.addEventListener('click', function () { el.remove(); send(content); });
      updateStatus();
    } finally {
      busy = false;
    }
  }

  /** Used by page buttons ("Explain this report"). */
  function ask(text) {
    if (!panel) mount();
    setOpen(true);
    send(text);
  }

  return { mount: mount, ask: ask, toggle: toggle, open: function () { setOpen(true); }, close: function () { setOpen(false); } };
})();

window.PIP = PIP;
