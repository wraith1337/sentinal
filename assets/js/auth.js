/* =============================================================================
   SENTINAL — accounts and sessions
   Accounts live in the local SQLite database. Passwords are never stored:
   each account carries a random 16-byte salt and a PBKDF2-SHA-256 derivation
   (120,000 iterations) of the password, computed in the browser with WebCrypto.
   The sign-in gate is real for this deployment: it authenticates against the
   accounts table and nothing else.
   ============================================================================= */

const Auth = (function () {
  const SESSION_KEY = 'sentinal.session';
  const SESSION_HOURS = 8;
  const ITERATIONS = 120000;

  // Accounts that ship with a fresh database so the district desk is usable
  // immediately. Their passwords are documented in README.md.
  const SEED_ACCOUNTS = [
    {
      username: 'admin', display: 'Control Room', email: 'control@sentin-al.local', role: 'admin',
      salt: 'fae0c744dc684b0f62bfd7ae565ffef8',
      hash: '794efc70945f0857021e225d55c089b7b11025de3ffcdeaccb90606d8f1d6f2e'
    },
    {
      username: 'demo', display: 'Field Reporter', email: 'field@sentin-al.local', role: 'citizen',
      salt: '191287c37bb0399db54a24d273e23d36',
      hash: '25a08a0f7c021abe81d14c30d476161eeefc619b6f0a7ac5f33363dd5811403d'
    }
  ];

  function hex(buf) {
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function randomSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  async function derive(password, salt, username) {
    if (!(window.crypto && crypto.subtle && crypto.subtle.importKey)) {
      throw new Error('This page must be served over http:// or https:// for sign-in to work.');
    }
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(salt + ':' + username), iterations: ITERATIONS, hash: 'SHA-256' },
      key, 256
    );
    return hex(bits);
  }

  function ensureAccounts() {
    try {
      SEED_ACCOUNTS.forEach(function (a) {
        const existing = DB.one('SELECT id FROM accounts WHERE lower(username) = ?', [a.username]);
        if (!existing) {
          DB.run('INSERT INTO accounts (username, display_name, email, role, salt, hash, created_at) VALUES (?,?,?,?,?,?,?)',
            [a.username, a.display, a.email, a.role, a.salt, a.hash, new Date().toISOString()]);
        } else {
          // Keep the built-in desk accounts on their documented credentials.
          DB.run('UPDATE accounts SET salt = ?, hash = ?, role = ?, display_name = ? WHERE id = ?',
            [a.salt, a.hash, a.role, a.display, existing.id]);
        }
      });
    } catch (err) {
      console.warn('[SENTINAL] could not prepare accounts', err);
    }
  }

  function findAccount(identifier) {
    const id = String(identifier || '').trim().toLowerCase();
    if (!id) return null;
    return DB.one('SELECT * FROM accounts WHERE lower(username) = ? OR lower(email) = ?', [id, id]);
  }

  /* ---------------------------------------------------------------- sign in */

  async function signIn(identifier, password) {
    const id = String(identifier || '').trim();
    if (!id || !password) throw new Error('Enter both your account and your password.');
    const account = findAccount(id);
    if (!account) throw new Error('No account matches that username or email address.');
    const attempt = await derive(password, account.salt, account.username);
    if (attempt !== account.hash) throw new Error('That password is not correct for this account.');
    const session = {
      username: account.username,
      display: account.display_name,
      email: account.email,
      role: account.role,
      issued: Date.now(),
      expires: Date.now() + SESSION_HOURS * 3600 * 1000
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  /* ---------------------------------------------------------------- sign up */

  function validateSignUp(input) {
    const errors = {};
    const name = String(input.name || '').trim();
    const email = String(input.email || '').trim();
    const username = String(input.username || '').trim();
    const password = String(input.password || '');
    const confirm = String(input.confirm || '');

    if (name.length < 2) errors.name = 'Enter your full name (at least 2 characters).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address, for example name@example.com.';
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) errors.username = 'Use 3 to 20 characters: letters, numbers or underscores.';
    if (password.length < 8) errors.password = 'Use at least 8 characters.';
    if (password !== confirm) errors.confirm = 'The two passwords do not match.';
    return { errors: errors, name: name, email: email, username: username, password: password };
  }

  async function signUp(input) {
    const v = validateSignUp(input);
    if (Object.keys(v.errors).length) {
      const err = new Error('Check the highlighted fields.');
      err.fields = v.errors;
      throw err;
    }
    const taken = DB.one('SELECT id FROM accounts WHERE lower(username) = ?', [v.username.toLowerCase()]);
    if (taken) {
      const err = new Error('That username is already registered.');
      err.fields = { username: 'That username is already registered. Choose another.' };
      throw err;
    }
    const takenEmail = DB.one('SELECT id FROM accounts WHERE lower(email) = ?', [v.email.toLowerCase()]);
    if (takenEmail) {
      const err = new Error('An account already exists for that email address.');
      err.fields = { email: 'An account already exists for that email address. Sign in instead.' };
      throw err;
    }

    const salt = randomSalt();
    const hash = await derive(v.password, salt, v.username);
    DB.run('INSERT INTO accounts (username, display_name, email, role, salt, hash, created_at) VALUES (?,?,?,?,?,?,?)',
      [v.username, v.name, v.email, 'citizen', salt, hash, new Date().toISOString()]);
    await DB.flush();

    const session = {
      username: v.username,
      display: v.name,
      email: v.email,
      role: 'citizen',
      issued: Date.now(),
      expires: Date.now() + SESSION_HOURS * 3600 * 1000
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  /* ---------------------------------------------------------------- session */

  function session() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !s.expires || s.expires < Date.now()) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return s;
    } catch (err) {
      return null;
    }
  }

  function signOut() {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem('sentinal.pip.calls');
    const go = function () { location.replace('login.html'); };
    if (window.DB && DB.isReady()) DB.flush().then(go, go); else go();
  }

  function isAdmin() {
    const s = session();
    return !!s && s.role === 'admin';
  }

  function require(roles) {
    const s = session();
    const next = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    if (!s) {
      location.replace('login.html?next=' + next);
      return null;
    }
    if (roles && roles.indexOf(s.role) === -1) {
      location.replace('dashboard.html?denied=' + encodeURIComponent(roles.join(',')));
      return null;
    }
    return s;
  }

  return {
    signIn: signIn, signUp: signUp, validateSignUp: validateSignUp,
    session: session, signOut: signOut, isAdmin: isAdmin, require: require,
    ensureAccounts: ensureAccounts, findAccount: findAccount, SEED_ACCOUNTS: SEED_ACCOUNTS
  };
})();

window.Auth = Auth;
