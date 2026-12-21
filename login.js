// Sign-in for RescueSync when the server has accounts (node server/users.js add …). Without accounts, or
// without a server (the offline demo, a static site), this does nothing.
(function () {
  if (!location.protocol.startsWith('http')) return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ROLE = { coordinator: 'Coordinator', responder: 'Responder', hospital: 'Hospital desk', viewer: 'Viewer' };
  function chip(u) {
    const spot = document.querySelector('.top .bar');
    if (!spot || document.getElementById('whoChip')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'whoChip'; b.className = 'who-chip'; b.title = 'Sign out';
    b.innerHTML = `<b>${esc(u.name)}</b><small>${esc(ROLE[u.role] || u.role)}</small>`;
    b.onclick = async () => { await fetch('/api/logout', { method: 'POST' }); location.reload(); };
    spot.append(b);
    self.RS_USER = u;
    document.dispatchEvent(new CustomEvent('rs-user', { detail: u }));
  }
  function form() {
    const d = document.createElement('div');
    d.className = 'login-back';
    d.innerHTML = `<form class="login" autocomplete="on"><h2>Sign in to RescueSync</h2><p class="muted">This control room uses accounts. Each role can do only its own job: coordinators run the room, crews update their team, hospital desks confirm patients.</p>
      <label>Name<input name="name" autocomplete="username" required maxlength="32"></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="200"></label>
      <p class="login-err" role="alert"></p><button class="primary" type="submit">Sign in</button></form>`;
    document.body.append(d);
    const f = d.querySelector('form');
    f.name.focus();
    f.onsubmit = async e => {
      e.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name.value, password: f.password.value }) });
      if (r.ok) return location.reload();
      f.querySelector('.login-err').textContent = (await r.json().catch(() => ({}))).error || 'Could not sign in';
    };
  }
  fetch('/api/me').then(r => r.ok ? r.json() : null).then(m => { if (!m || !m.auth) return; if (m.user) chip(m.user); else form(); }).catch(() => {});
})();
