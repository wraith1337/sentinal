/* SENTINAL — sign-in page */

(function () {
  const form = document.getElementById('loginForm');
  const userField = document.getElementById('userField');
  const passField = document.getElementById('passField');
  const alertBox = document.getElementById('formAlert');
  const btn = document.getElementById('submitBtn');

  const params = new URLSearchParams(location.search);
  const next = params.get('next');
  const denied = params.get('denied');

  if (denied) {
    alertBox.style.display = 'flex';
    alertBox.textContent = 'That page needs the ' + denied + ' role. Sign in with the matching account.';
  }

  // Already signed in: skip the form.
  const existing = Auth.session();
  if (existing) {
    location.replace(next || 'dashboard.html');
    return;
  }

  function setError(field, message) {
    field.classList.add('has-error');
    const box = field.querySelector('.field__error');
    if (box) box.textContent = message;
  }
  function clearErrors() {
    [userField, passField].forEach(function (f) {
      f.classList.remove('has-error');
      const box = f.querySelector('.field__error');
      if (box) box.textContent = '';
    });
    alertBox.style.display = 'none';
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    clearErrors();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username) return setError(userField, 'Enter your username or email.');
    if (!password) return setError(passField, 'Enter your password.');

    UI.setBusy(btn, true, 'Signing in…');
    try {
      await DB.init();
      await Auth.signIn(username, password);
      location.replace(next || 'dashboard.html');
    } catch (err) {
      UI.setBusy(btn, false);
      alertBox.style.display = 'flex';
      alertBox.textContent = err.message || 'Sign-in failed.';
      document.getElementById('password').select();
    }
  });

  // Prepare the local account store before the first attempt.
  DB.init().catch(function (err) {
    alertBox.style.display = 'flex';
    alertBox.textContent = 'The account store could not be opened: ' + err.message;
  });

  document.getElementById('username').focus();
})();
