/* =============================================================================
   SENTINAL — storage layer
   Real SQLite (sql.js / WebAssembly) persisted to IndexedDB as a database file.
   Every read and write in the app goes through this module.
   ============================================================================= */

const DB = (function () {
  const IDB_NAME = 'sentinal-storage';
  const IDB_STORE = 'sqlite';
  const IDB_KEY = 'sentinal.db';
  const SCHEMA_VERSION = 1;

  let sql = null;
  let db = null;
  let saveTimer = null;
  let ready = false;

  const SCHEMA = `
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL,
      salt TEXT NOT NULL,
      hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL,
      severity INTEGER NOT NULL,
      description TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL,
      lng REAL,
      reporter TEXT NOT NULL,
      contact TEXT,
      photo_name TEXT,
      vision TEXT,
      risk_score REAL NOT NULL,
      risk_band TEXT NOT NULL,
      risk_factors TEXT NOT NULL,
      department TEXT NOT NULL,
      sla_hours INTEGER NOT NULL,
      due_at TEXT,
      status TEXT NOT NULL DEFAULT 'reported',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT
    );
    CREATE TABLE IF NOT EXISTS report_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id INTEGER NOT NULL,
      status TEXT,
      note TEXT,
      actor TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pip_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      provider TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
    CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at);
    CREATE INDEX IF NOT EXISTS idx_events_report ON report_events(report_id);
  `;

  /* ---------------------------------------------------------------- IndexedDB */

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!('indexedDB' in window)) return reject(new Error('This browser blocks IndexedDB, so SENTINAL cannot store reports.'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        const idb = req.result;
        if (!idb.objectStoreNames.contains(IDB_STORE)) idb.createObjectStore(IDB_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB could not be opened.')); };
    });
  }

  async function idbGet() {
    const idb = await idbOpen();
    return new Promise(function (resolve, reject) {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function idbSet(bytes) {
    const idb = await idbOpen();
    return new Promise(function (resolve, reject) {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  /* -------------------------------------------------------------------- save */

  function scheduleSave() {
    if (!ready) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 400);
  }

  async function flush() {
    if (!db) return;
    try {
      const bytes = db.export();
      await idbSet(bytes);
    } catch (err) {
      console.error('[SENTINAL] database persist failed', err);
      if (window.UI && UI.toast) {
        UI.toast('error', 'Could not save to this browser', 'Reports are in memory for this tab only. Storage error: ' + err.message);
      }
    }
  }

  /* ------------------------------------------------------------------ queries */

  function all(sqlText, params) {
    const stmt = db.prepare(sqlText);
    try {
      if (params) stmt.bind(params);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }

  function one(sqlText, params) {
    const rows = all(sqlText, params);
    return rows.length ? rows[0] : null;
  }

  function scalar(sqlText, params) {
    const row = one(sqlText, params);
    if (!row) return null;
    const keys = Object.keys(row);
    return keys.length ? row[keys[0]] : null;
  }

  function run(sqlText, params) {
    db.run(sqlText, params || []);
    scheduleSave();
  }

  function insert(sqlText, params) {
    db.run(sqlText, params || []);
    scheduleSave();
    return scalar('SELECT last_insert_rowid() AS id');
  }

  /* --------------------------------------------------------------------- init */

  let initPromise = null;

  function init() {
    if (ready) return Promise.resolve();
    if (initPromise) return initPromise;
    initPromise = doInit();
    return initPromise;
  }

  async function doInit() {
    if (ready) return;
    if (typeof initSqlJs !== 'function') {
      throw new Error('The SQLite engine (sql.js) did not load. Check that assets/vendor/sql-wasm.js is present.');
    }
    sql = await initSqlJs({ locateFile: function (f) { return 'assets/vendor/' + f; } });

    let bytes = null;
    try {
      bytes = await idbGet();
    } catch (err) {
      console.warn('[SENTINAL] IndexedDB unavailable, running in memory only', err);
    }

    if (bytes && bytes.length) {
      db = new sql.Database(new Uint8Array(bytes));
    } else {
      db = new sql.Database();
    }

    db.run(SCHEMA);

    const v = scalar("SELECT value FROM meta WHERE key = 'schema_version'");
    if (!v) {
      db.run("INSERT INTO meta (key, value) VALUES ('schema_version', ?)", [String(SCHEMA_VERSION)]);
    }

    // Accounts that ship with the deployment (documented in README.md).
    if (window.Auth && Auth.ensureAccounts) Auth.ensureAccounts();

    // Seed the district dataset once, on a brand-new database.
    const seeded = scalar("SELECT value FROM meta WHERE key = 'seeded'");
    if (!seeded && window.Seed) {
      Seed.apply();
      db.run("INSERT INTO meta (key, value) VALUES ('seeded', '1')");
    }

    ready = true;
    await flush();

    window.addEventListener('pagehide', function () { if (db) idbSet(db.export()); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && db) idbSet(db.export());
    });
  }

  /* -------------------------------------------------------------------- admin */

  async function reset() {
    db.run('DROP TABLE IF EXISTS report_events; DROP TABLE IF EXISTS reports; DROP TABLE IF EXISTS pip_messages; DROP TABLE IF EXISTS users; DROP TABLE IF EXISTS accounts; DROP TABLE IF EXISTS meta;');
    db.run(SCHEMA);
    db.run("INSERT INTO meta (key, value) VALUES ('schema_version', ?)", [String(SCHEMA_VERSION)]);
    Seed.apply();
    db.run("INSERT INTO meta (key, value) VALUES ('seeded', '1')");
    await flush();
  }

  async function clearReports() {
    db.run('DELETE FROM report_events; DELETE FROM reports;');
    await flush();
  }

  function exportJSON() {
    const dump = {};
    ['users', 'reports', 'report_events', 'meta'].forEach(function (t) {
      dump[t] = all('SELECT * FROM ' + t);
    });
    return dump;
  }

  function toCSV(rows) {
    if (!rows.length) return '';
    const cols = Object.keys(rows[0]);
    const esc = function (v) {
      if (v === null || v === undefined) return '';
      const s = String(v).replace(/"/g, '""');
      return /[",\n]/.test(s) ? '"' + s + '"' : s;
    };
    return [cols.join(',')].concat(rows.map(function (r) { return cols.map(function (c) { return esc(r[c]); }).join(','); })).join('\n');
  }

  return {
    init: init,
    all: all,
    one: one,
    scalar: scalar,
    run: run,
    insert: insert,
    flush: flush,
    reset: reset,
    clearReports: clearReports,
    exportJSON: exportJSON,
    toCSV: toCSV,
    isReady: function () { return ready; }
  };
})();

window.DB = DB;
