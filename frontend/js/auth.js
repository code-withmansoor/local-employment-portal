(function () {
  const { api, esc, getUser, dashPath, qs } = App, mode = document.body.dataset.auth, msg = document.getElementById('msg'), btn = document.getElementById('submitBtn');
  const show = (t, type) => { msg.innerHTML = '<div class="alert alert-' + type + '">' + t + '</div>'; };
  const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//')) ? n : null;
  async function submit(e, fn) { e.preventDefault(); btn.disabled = true; msg.innerHTML = ''; const old = btn.textContent; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Please wait...';
    try { await fn(Object.fromEntries(new FormData(e.target))); } catch (err) { show(esc(err.message), 'danger'); } finally { btn.disabled = false; btn.textContent = old; } }

  if (mode === 'login') {
    getUser().then(u => { if (u) location.href = dashPath(u.role); });
    if (qs('registered')) show('Account created. Please log in.', 'success');
    document.getElementById('loginForm').addEventListener('submit', (e) => submit(e, async (d) => {
      const r = await api('/auth/login', { method: 'POST', body: d });
      location.href = (r.user.role === 'student' && safeNext(qs('next'))) || (r.user.mustChangePassword ? dashPath(r.user.role) + '#settings' : dashPath(r.user.role));
    }));
  }
  if (mode === 'register') {
    const form = document.getElementById('registerForm'), org = document.getElementById('orgBox');
    const sync = () => { const r = form.role.value; org.classList.toggle('d-none', r === 'student');
      document.getElementById('orgLabel').textContent = r === 'ceo' ? 'Company name' : 'Training institute name'; form.orgName.required = r !== 'student'; };
    form.querySelectorAll('input[name=role]').forEach(i => i.addEventListener('change', sync));
    if (['student', 'ceo', 'institute'].includes(qs('role'))) form.role.value = qs('role'); sync();
    form.addEventListener('submit', (e) => submit(e, async (d) => {
      const body = { name: d.name, email: d.email, password: d.password, role: d.role, phone: d.phone, location: d.location };
      if (d.role === 'ceo') body.companyName = d.orgName; if (d.role === 'institute') body.instituteName = d.orgName;
      const r = await api('/auth/register', { method: 'POST', body });
      location.href = dashPath(r.user.role);
    }));
  }
  if (mode === 'forgot') document.getElementById('forgotForm').addEventListener('submit', (e) => submit(e, async (d) => {
    const r = await api('/auth/forgot-password', { method: 'POST', body: d });
    show(esc(r.message) + (r.devResetLink ? '<hr class="my-2"><strong>Development mode:</strong> no email server is configured, so use this link: <a href="' + esc(r.devResetLink) + '">Reset my password</a>' : ''), 'success');
  }));
  if (mode === 'reset') document.getElementById('resetForm').addEventListener('submit', (e) => submit(e, async (d) => {
    const r = await api('/auth/reset-password', { method: 'POST', body: { token: qs('token'), password: d.password } });
    show(esc(r.message) + ' <a href="/login.html">Go to login</a>', 'success');
  }));
})();
