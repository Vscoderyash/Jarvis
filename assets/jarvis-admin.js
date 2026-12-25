const panel = document.createElement('dialog');
panel.className = 'improve-dialog jarvis-admin';
panel.setAttribute('aria-label', 'JARVIS Admin');
panel.innerHTML = `<h2>JARVIS Admin</h2>
  <p>Review changes proposed by JARVIS before publishing to GitHub.</p>
  <form class="admin-login"><label>Username<input name="username" autocomplete="username" value="admin" required></label>
  <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
  <button class="primary" type="submit">Sign in</button></form>
  <section class="admin-work" hidden><div class="admin-details"></div>
  <div class="improve-preview" hidden><section>Current source<pre class="admin-before"></pre></section><section>Proposed source<pre class="admin-after"></pre></section></div>
  <div class="improve-actions"><button class="admin-generate">Generate proposal</button><button class="primary admin-approve">Approve &amp; commit</button><button class="admin-reject">Reject</button><button class="admin-refresh">Refresh</button><button class="admin-logout">Sign out</button></div></section>
  <p class="admin-status" role="status" aria-live="polite"></p><div class="improve-actions"><button class="admin-close">Close</button></div>`;
document.body.append(panel);
const find = s => panel.querySelector(s);
const login = find('.admin-login'), work = find('.admin-work'), status = find('.admin-status');
let proposal = null, busy = false;
async function request(action, data = {}) {
  const response = await fetch('/api/admin-improvements', action ? {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ action, ...data })
  } : { cache:'no-store' });
  const result = await response.json();
  if (!response.ok) { const e = new Error(result.error || 'Admin request failed.'); e.status = response.status; throw e; }
  return result;
}
function signedIn(value) { login.hidden = value; work.hidden = !value; }
function render(p) {
  proposal = p;
  const pending = p?.status === 'pending';
  find('.admin-details').textContent = p ? `${p.file} · ${p.status} · ${new Date(p.createdAt).toLocaleString()}` : 'No proposals yet.';
  find('.improve-preview').hidden = !p;
  find('.admin-before').textContent = p?.source || '';
  find('.admin-after').textContent = p?.candidate || '';
  find('.admin-approve').disabled = find('.admin-reject').disabled = !pending;
  find('.admin-generate').disabled = pending;
  if (p?.commitUrl && p.status === 'approved') {
    const link = document.createElement('a'); link.href = p.commitUrl; link.target = '_blank'; link.rel = 'noopener'; link.textContent = ' View GitHub commit';
    find('.admin-details').append(link);
  }
}
async function refresh() {
  try { const result = await request(); signedIn(true); render(result.proposal); status.textContent = ''; }
  catch (e) { signedIn(false); status.textContent = e.status === 401 ? 'Sign in to review proposals.' : e.message; }
}
async function act(action, data) {
  if (busy) return;
  busy = true; status.textContent = 'Working…';
  const buttons = [...panel.querySelectorAll('button')]; buttons.forEach(b => b.disabled = true);
  try {
    const result = await request(action, data);
    if (action === 'login') { login.reset(); await refresh(); }
    else if (action === 'logout') { proposal = null; signedIn(false); status.textContent = 'Signed out.'; }
    else { render(result.proposal); status.textContent = action === 'approve' ? 'Committed to GitHub main.' : action === 'reject' ? 'Proposal rejected.' : 'Proposal ready for review.'; }
  } catch (e) { if (e.status === 401 && action !== 'login') signedIn(false); status.textContent = e.message; }
  finally {
    busy = false; buttons.forEach(b => b.disabled = false);
    if (work.hidden === false) {
      find('.admin-approve').disabled = find('.admin-reject').disabled = proposal?.status !== 'pending';
      find('.admin-generate').disabled = proposal?.status === 'pending';
    }
  }
}
login.onsubmit = e => { e.preventDefault(); const data = new FormData(login); act('login', { username:data.get('username'), password:data.get('password') }); };
find('.admin-generate').onclick = () => act('generate');
find('.admin-approve').onclick = () => { if (proposal && confirm('Commit this reviewed change to GitHub main?')) act('approve', { id:proposal.id }); };
find('.admin-reject').onclick = () => act('reject', { id:proposal.id });
find('.admin-refresh').onclick = refresh;
find('.admin-logout').onclick = () => act('logout');
find('.admin-close').onclick = () => { if (!busy) panel.close(); };
panel.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
function openAdmin() { if (!panel.open) panel.showModal(); refresh(); }
const entry = document.createElement('button'); entry.type = 'button'; entry.textContent = 'Admin'; entry.onclick = openAdmin;
document.querySelector('.sbbot')?.append(entry);
if (typeof commandItems !== 'undefined') commandItems.unshift({ title:'Admin', detail:'Review and publish JARVIS improvements', icon:'◇', keys:'admin github approval', run:openAdmin });
