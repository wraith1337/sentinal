/* =============================================================================
   SENTINAL — runtime configuration
   -----------------------------------------------------------------------------
   SECURITY NOTE (read before publishing):
   SENTINAL is a static site. Every value in this file, including the AI keys
   below, is downloaded by the browser and therefore public. The keys are
   free-tier keys created for this demonstration only, and they are pooled so a
   single exhausted key does not break the assistant. Do not put a paid key, a
   card-backed key, or any key you would not publish in this file.
   ============================================================================= */

const CFG = {
  version: '1.0.0',
  build: '2026-12-27',

  site: {
    name: 'SENTINAL',
    tagline: 'DETECT. ANALYSE. RESPOND. PROTECT.',
    repo: 'https://github.com/wraith1337/sentinal'
  },

  // Demo area used by the seeded dataset and as the map fallback.
  region: {
    name: 'Central District (demo dataset)',
    lat: 28.6315,
    lng: 77.2167,
    zoom: 13
  },

  map: {
    tiles: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  },

  // Reporting taxonomy. Weight feeds the risk engine.
  categories: [
    { id: 'road',        label: 'Road & traffic',      dept: 'Roads & Transport',    weight: 58, icon: 'road' },
    { id: 'lighting',    label: 'Street lighting',     dept: 'Electrical Services',  weight: 44, icon: 'bulb' },
    { id: 'drainage',    label: 'Drainage & flooding', dept: 'Water & Drainage',     weight: 52, icon: 'water' },
    { id: 'waste',       label: 'Waste & sanitation',  dept: 'Sanitation',           weight: 30, icon: 'bin' },
    { id: 'structural',  label: 'Structural damage',   dept: 'Building Safety',      weight: 70, icon: 'building' },
    { id: 'fire',        label: 'Fire risk',           dept: 'Fire & Rescue Liaison',weight: 78, icon: 'fire' },
    { id: 'electrical',  label: 'Electrical hazard',   dept: 'Electrical Services',  weight: 74, icon: 'bolt' },
    { id: 'safety',      label: 'Public safety',       dept: 'Community Safety',     weight: 56, icon: 'shield' },
    { id: 'other',       label: 'Other',               dept: 'General Works',        weight: 34, icon: 'dot' }
  ],

  statuses: [
    { id: 'reported',    label: 'Reported',    desc: 'Submitted and waiting for triage' },
    { id: 'triaged',     label: 'Triaged',     desc: 'Reviewed and routed to a department' },
    { id: 'in_progress', label: 'In progress', desc: 'Work order open, crew assigned' },
    { id: 'resolved',    label: 'Resolved',    desc: 'Fix verified and closed out' }
  ],

  severity: [
    { value: 1, label: '1 — Minor', hint: 'Cosmetic or low inconvenience' },
    { value: 2, label: '2 — Low', hint: 'Needs attention, no immediate danger' },
    { value: 3, label: '3 — Moderate', hint: 'Could injure someone if left' },
    { value: 4, label: '4 — Serious', hint: 'Active danger to the public' },
    { value: 5, label: '5 — Severe', hint: 'Immediate risk to life or property' }
  ],

  // Free-tier AI providers. The assistant walks this list in order and rotates
  // on rate limits, quota errors and server errors.
  ai: {
    requestTimeoutMs: 22000,
    sessionCallCap: 40,          // messages per browser session
    maxPoolAttempts: 8,          // provider attempts per message
    cooldownMs: { rate: 60000, auth: 1800000, server: 30000, network: 20000 },
    providers: [],               // filled in below
    systemPrompt: [
      'You are PIP (Public Incident Partner), the in-app assistant for SENTINAL, a community hazard reporting and risk intelligence platform built as a school project.',
      'You help people file clear hazard reports, understand their risk score, and read the platform analytics.',
      'Rules you never break:',
      '1. SENTINAL is a local prototype. It does not dispatch crews and it does not notify police, fire, medical or any authority. Never claim or imply that a report reached any authority or emergency service.',
      '2. If someone describes an emergency happening now (fire, injury, live electrical contact, gas leak, someone trapped), tell them to contact local emergency services immediately and do not imply SENTINAL can help faster.',
      '3. Use only the SENTINAL context you are given (the live statistics, the risk model explanation and the report fields). If the context does not contain the answer, say so plainly instead of inventing numbers, agencies, phone numbers or timelines.',
      '4. You do not know the user\'s real city. The seeded dataset is a demonstration dataset for a central district; say so when location matters.',
      '5. Be concise and practical: two to five short sentences, or a short list. No filler, no apologies, no repeating the question.',
      '6. You can explain the risk score factors, suggest how to write a stronger report, explain statuses and SLAs, and summarise the statistics you were given.'
    ].join('\n')
  }
};

/* ---------------------------------------------------------------------------
   AI key pool.
   One entry per key. Same system prompt for all of them; the client rotates
   when a provider returns 429, 401/403, 5xx or a network error.
   `model` can be a single id or a comma-separated fallback list.
   --------------------------------------------------------------------------- */
CFG.ai.providers = [
  {
    id: 'or-1-nemotron-lightning', label: 'OpenRouter', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'nvidia/nemotron-3.5-lightning:free',
    key: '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',
    headers: { 'HTTP-Referer': 'https://wraith1337.github.io/sentinal/', 'X-Title': 'SENTINAL' }
  },
  {
    id: 'or-2-flint', label: 'OpenRouter', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'recursive/flint-v1.1:free',
    key: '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',
    headers: { 'HTTP-Referer': 'https://wraith1337.github.io/sentinal/', 'X-Title': 'SENTINAL' }
  },
  {
    id: 'or-3-particle', label: 'OpenRouter', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'particle-ai/particle-1:free',
    key: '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',
    headers: { 'HTTP-Referer': 'https://wraith1337.github.io/sentinal/', 'X-Title': 'SENTINAL' }
  },
  {
    id: 'or-4-nemotron-ultra', label: 'OpenRouter', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    key: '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',
    headers: { 'HTTP-Referer': 'https://wraith1337.github.io/sentinal/', 'X-Title': 'SENTINAL' }
  },
  {
    id: 'or-5-glm', label: 'OpenRouter', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'z-ai/glm-5.3:free',
    key: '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',
    headers: { 'HTTP-Referer': 'https://wraith1337.github.io/sentinal/', 'X-Title': 'SENTINAL' }
  },
  {
    id: 'or-6-gemma', label: 'OpenRouter', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'google/gemma-4-31b-it:free',
    key: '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',
    headers: { 'HTTP-Referer': 'https://wraith1337.github.io/sentinal/', 'X-Title': 'SENTINAL' }
  }
];

window.CFG = CFG;
