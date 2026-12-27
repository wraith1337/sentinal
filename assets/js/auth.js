/* =============================================================================
   SENTINAL — demo access gate
   Two demonstration accounts. Only salted SHA-256 hashes live in the source;
   the plain-text credentials are documented in README.md for the evaluator.
   This is a client-side gate for a static prototype, not real authentication:
   anyone can read the database in devtools. It exists so the demo has roles.
   ============================================================================= */

const Auth = (function () {
  const SESSION_KEY = 'sentinal.session';
  const SALT = 'sentinal.v1';
  const SESSION_HOURS = 8;

  // sha256(SALT + ':' + username + ':' + password)
  const ACCOUNTS = [
    {
      username: 'admin',
      hash: 'b549c3784f22a0a8656c660bb01987535effc183a02f206231d0047cddd7503f',
      display: 'Control Room',
      role: 'admin'
    },
    {
      username: 'demo',
      hash: '54d8e949e17da1e578d4887e601e4a190ccb2dc4f4bdaabe58c96371fbb2ffdd',
      display: 'Field Reporter',
      role: 'citizen'
    }
  ];

  async function sha256(text) {
    if (!(window.crypto && crypto.subtle && crypto.subtle.digest)) {
      throw new Error('This page must be served over http:// or https:// for the sign-in to work. Opening the file directly will not work.');
    }
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  async function signIn(username, password) {
    const u = String(username || '').trim().toLowerCase();
    if (!u || !password) throw new Error('Enter both a username and a password.');
    const account = ACCOUNTS.find(function (a) { return a.username === u; });
    const attempt = await sha256(SALT + ':' + u + ':' + password);
    // Compare against both candidates so timing does not reveal which half failed.
    const ok = account ? attempt === account.hash : attempt === ACCOUNTS[0].hash && false;
    if (!account || !ok) throw new Error('Those details do not match a SENTINAL account.');
    const session = {
      username: account.username,
      display: account.display,
      role: account.role,
      issued: Date.now(),
      expires: Date.now() + SESSION_HOURS * 3600 * 1000
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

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
    location.replace('login.html');
  }

  function isAdmin() {
    const s = session();
    return !!s && s.role === 'admin';
  }

  /**
   * Guard an app page. Returns the session or redirects to the sign-in page.
   * roles: optional array, e.g. ['admin'].
   */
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

  return { signIn: signIn, session: session, signOut: signOut, isAdmin: isAdmin, require: require };
})();

window.Auth = Auth;
