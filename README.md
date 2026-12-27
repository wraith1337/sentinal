# SENTINAL — DETECT. ANALYSE. RESPOND. PROTECT.

A community hazard reporting and risk intelligence platform, built as a static site so it can run on GitHub Pages with no server, no database service and no build step.

**Live demo:** https://wraith1337.github.io/sentinal/
**Source:** https://github.com/wraith1337/sentinal

---

## Accounts

Accounts are created from `signup.html` (name, email, username, password + confirmation) or with the two accounts below. Passwords are stored as PBKDF2-SHA-256 hashes with a per-account random salt, in the local SQLite database — never in plain text, never in the source. Two roles:

| Role | Username | Password | Can do |
| --- | --- | --- | --- |
| Administrator | `admin` | `admin123` | Everything, plus triage, status changes, deletes, exports and database maintenance |
| Reporter | `demo` | `demo123` | File reports, browse the map, follow the tracker, read analytics, talk to PIP |

Sign in at `/login.html`. Credentials are deliberately **not** printed anywhere on the site itself.

> Accounts live on the device that created them: a new account works after a reload, and it is not shared with another browser. Two accounts ship with a fresh database (documented above) so the district desk is usable immediately.

---

## What it does

- **Hazard reporting** — category, severity, address, a pin dropped on the map (or your device location), description and an optional photo. Inline validation, real error messages, a confirmation with the report reference.
- **Explainable risk engine** — every report is scored 0–100 from category weight, severity, time of day, wording, nearby reports and photo metrics. Each factor and its contribution is shown, in the report page and in the live preview while you type.
- **On-device image analysis** — brightness, contrast, edge density and dominant colour computed on a canvas. Only a small thumbnail and the numbers are stored; the photo never leaves the browser.
- **Hazard map** — Leaflet with OpenStreetMap tiles (no key). Pins coloured by risk band, filters for category, status and band, and a synchronised result list.
- **Resolution tracker** — a board from Reported → Triaged → In progress → Resolved with an SLA clock on every card and an audit trail on every move.
- **Administration** — full table with filters and sorting, one-click status advance, delete with confirmation, CSV and JSON export, demo dataset restore, audit log.
- **Analytics** — volume trend, risk mix, category load, median resolution time, hotspots and department workload, all computed with SQL over the local database.
- **PIP assistant** — a real language model behind a pool of free-tier keys, with the live statistics and the risk model in its context.
- **NOVA** — a small tutorial character that walks a first-time user through the platform and changes its advice based on what is actually in the database.

Every button does something. There are no placeholder screens and no "coming soon" panels.

---

## Run it locally

There is no build step and no dependency install. The only requirement is any static file server, because `sql.js` needs to fetch its `.wasm` file over `http://` (opening `index.html` from the filesystem will not work).

```bash
# from the project folder
python3 -m http.server 8000
# then open http://localhost:8000
```

Alternatives: `npx serve .`, `php -S localhost:8000`, or any static host. `requirements.txt` explains why no Python packages are needed.

---

## Architecture

| Layer | Choice | Why |
| --- | --- | --- |
| Hosting | GitHub Pages (static) | No server, no cost, no key management for infrastructure |
| Database | **SQLite** via `sql.js` (WebAssembly) | The requirement said SQLite; this is real SQLite, not a localStorage imitation |
| Persistence | IndexedDB, one database file | The exported SQLite bytes are saved after every write and reloaded on start |
| Map | Leaflet + OpenStreetMap tiles | No API key, no account |
| Charts | Hand-written SVG | No chart dependency, full control of the visual language |
| Assistant | Browser `fetch` to free-tier providers | Real model output, no server to hide a key behind |

### Files

```
index.html            landing page
login.html            demo sign-in
dashboard.html        overview (KPIs, trend, SLA watch, hotspots)
report.html           hazard report form + live risk preview
map.html              hazard map
tracker.html          resolution board
analytics.html        analytics
admin.html            administration (admin role only)
guide.html            field guide
report-detail.html    single report, factors, timeline, map
404.html
assets/css/sentinal.css
assets/js/config.js   categories, statuses, risk weights, AI provider pool
assets/js/db.js       SQLite engine + schema + IndexedDB persistence
assets/js/auth.js     demo accounts and session
assets/js/ui.js       shell, toasts, modals, charts, icons
assets/js/risk.js     the scoring model
assets/js/vision.js   on-device image metrics
assets/js/seed.js     demonstration dataset
assets/js/reports.js  report service and SQL aggregates
assets/js/pip.js      assistant + provider pool + rotation
assets/js/nova.js     tutorial character
assets/js/mapview.js  Leaflet helpers
assets/js/pages/*.js  one script per page
assets/vendor/        sql.js and Leaflet, vendored (no CDN dependency)
```

### Database schema

```sql
users(id, username, display_name, role, created_at)
reports(id, ref, category, severity, description, address, lat, lng,
        reporter, contact, photo_name, vision, risk_score, risk_band,
        risk_factors, department, sla_hours, due_at, status,
        created_at, updated_at, resolved_at)
report_events(id, report_id, status, note, actor, created_at)
pip_messages(id, role, content, provider, created_at)
meta(key, value)
```

The first load seeds a demonstration dataset (18 reports around a central demonstration district, with realistic audit trails) so the dashboard, map, tracker and analytics have something to work on. Administration → *Restore demo dataset* puts it back; *Delete all reports* empties it.

---

## Risk model

| Factor | Effect |
| --- | --- |
| Category baseline | road 58, lighting 44, drainage 52, waste 30, structural 70, fire 78, electrical 74, public safety 56, other 34 |
| Severity 1–5 | `(severity − 3) × 7`, so 5 adds 14 and 1 subtracts 14 |
| Time of day | +6 for lighting, road and public-safety reports filed between 20:00 and 06:00 |
| Wording | immediate-danger, vulnerable-people, repeat-fault and public-exposure phrases, capped at +12 |
| Cluster density | +3 per other report within 400 m in the last 30 days, capped at +10 |
| Photo analysis | dark photo +5 for low-visibility categories, low contrast +2, busy scene +2 |

Total clamped to 5–100. Bands: Low 0–34, Moderate 35–59, High 60–79, Critical 80–100. SLA: 120 h / 48 h / 12 h / 4 h.

The model is deterministic: the same inputs always produce the same score, and every contribution is listed in the interface.

---

## AI provider pool (PIP)

**No API key is stored in this repository.** The assistant loads its provider pool at runtime:

1. `assets/js/config.js` sets `CFG.ai.configUrl` (default `runtime-config.json`, relative to the site root).
2. On first use PIP fetches that file. If it is missing or empty, the assistant shows a clean "not available in this deployment" state — the rest of the platform is unaffected.
3. `runtime-config.example.json` documents the shape. A deployment either drops in a `runtime-config.json`, or points `configUrl` at a proxy (for example a Cloudflare Worker) that holds the keys server-side and forwards the request.

```json
{
  "providers": [
    { "id": "proxy-1", "label": "Assistant proxy", "kind": "openai",
      "baseUrl": "https://your-worker.example.workers.dev/v1/chat/completions",
      "model": "llama-3.3-70b-versatile", "key": "provided-by-proxy" }
  ]
}
```

Behaviour, whichever pool is loaded:

- One system prompt for every provider (SENTINAL's rules: never claim an authority was notified, tell people to call emergency services for anything happening now, never invent statistics).
- Keys are tried in rotation. A `429` puts that key on a 60 s cooldown, `401/403` on 30 minutes, `5xx` on 30 s, a timeout on 20 s.
- If every key is cooling, the panel says so with the number of seconds to wait, and offers a retry.
- 40 assistant messages per browser session, shown in the panel footer.

### Why there are no keys in this repository

Earlier in this build the pool lived in `assets/js/config.js`. OpenRouter's secret scanning detected the keys in the public repository and disabled them automatically within minutes, and GitHub's push protection blocks committing provider keys at all. A key committed to a public repo is a dead key.

The two exposed keys have been removed from the working tree and are disabled at the provider. Git history still contains them; they are dead, and they should be treated as burned. The correct place for keys is a small server-side proxy in front of this site — the client is already wired to accept one.

---

## Honest limits

- Reports live in **this browser only**. They do not sync between devices or users, and clearing site data deletes them.
- SENTINAL **never contacts an authority**, a dispatch system or an emergency service, and the interface never claims it did.
- The seeded dataset is fictional and describes a demonstration district around a real map centre.
- The sign-in is a demonstration gate, not authentication.
- Photos are analysed with simple image metrics (brightness, contrast, edge density, dominant colour), not a vision model.
- The assistant depends on third-party free tiers; when they are all rate-limited, PIP says so instead of pretending.

---

## Testing notes

The build was exercised in a real browser on desktop and at 390 px width: sign-in for both roles, report submission with validation failures and a success, the report appearing in SQLite, on the map, in the tracker and in analytics, a status change through the tracker, admin delete and exports, the analytics range switch, and PIP answering with a live key.
