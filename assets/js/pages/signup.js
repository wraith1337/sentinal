/* SENTINAL — account creation */

(function () {
  const form = document.getElementById('signupForm');
  const alertBox = document.getElementById('formAlert');
  const btn = document.getElementById('submitBtn');

  const fields = {
    name: document.getElementById('nameField'),
    email: document.getElementById('emailField'),
    username: document.getElementById('usernameField'),
    password: document.getElementById('passwordField'),
    confirm: document.getElementById('confirmField')
  };

  function clearErrors() {
    Object.keys(fields).forEach(function (k) {
      fields[k].classList.remove('has-error');
      const box = fields[k].querySelector('.field__error');
      if (box) box.textContent = '';
    });
    alertBox.style.display = 'none';
  }

  function showErrors(errors) {
    Object.keys(errors).forEach(function (k) {
      if (!fields[k]) return;
      fields[k].classList.add('has-error');
      const box = fields[k].querySelector('.field__error');
      if (box) box.textContent = errors[k];
    });
    const first = Object.keys(errors).map(function (k) { return fields[k]; }).filter(Boolean)[0];
    if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function read() {
    return {
      name: document.getElementById('name').value,
      email: document.getElementById('email').value,
      username: document.getElementById('username').value,
      password: document.getElementById('password').value,
      confirm: document.getElementById('confirm').value
    };
  }

  // Live validation of the field being edited, once it has been touched.
  ['name', 'email', 'username', 'password', 'confirm'].forEach(function (id) {
    const el = document.getElementById(id);
    el.addEventListener('blur', function () {
      const result = Auth.validateSignUp(read());
      const key = id === 'confirm' ? 'confirm' : id;
      if (result.errors[key]) {
        fields[key].classList.add('has-error');
        fields[key].querySelector('.field__error').textContent = result.errors[key];
      } else {
        fields[key].classList.remove('has-error');
        fields[key].querySelector('.field__error').textContent = '';
      }
    });
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    clearErrors();
    const input = read();

    const pre = Auth.validateSignUp(input);
    if (Object.keys(pre.errors).length) {
      showErrors(pre.errors);
      return;
    }

    UI.setBusy(btn, true, 'Creating your account…');
    try {
      await DB.init();
      const session = await Auth.signUp(input);
      UI.toast('ok', 'Welcome, ' + session.display, 'Your account is ready and you are signed in.');
      location.replace('dashboard.html?welcome=1');
    } catch (err) {
      UI.setBusy(btn, false);
      if (err.fields) {
        showErrors(err.fields);
      } else {
        alertBox.style.display = 'flex';
        alertBox.textContent = err.message || 'The account could not be created.';
      }
    }
  });

  document.getElementById('name').focus();
})();
