// RescueSync hospital desk: free beds, and confirming the patients received from each emergency.
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let V = null, me = null, beds = null, dirty = false;
try { me = localStorage.getItem('rescuesync-hospital'); } catch {}
document.addEventListener('rs-user', e => { if (e.detail.hospital) { me = e.detail.hospital; render(); } });

function toast(msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 3500); }
async function post(url, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Actor': 'hospital ' + (me || '') }, body: JSON.stringify(body) });
    const out = await r.json(); if (!r.ok) throw new Error(out.error || 'Request failed'); return out;
  } catch (e) { toast(e.message); }
}
function render() {
  if (!V) return;
  const hs = V.hospitals;
  if (!hs.some(h => h.id === me)) me = hs[0] && hs[0].id;
  const opts = hs.map(h => `<option value="${esc(h.id)}">${esc(h.name)}${h.incoming.length ? ` (${h.incoming.length} coming)` : ''}</option>`).join('');
  if ($('hosp').dataset.k !== opts) { $('hosp').dataset.k = opts; $('hosp').innerHTML = opts; }
  $('hosp').value = me;
  $('demoNote').hidden = !!V.realHospitals;
  const h = hs.find(x => x.id === me); if (!h) return;
  if (!dirty) beds = h.beds;
  $('bedN').textContent = beds; $('bSave').hidden = !dirty;
  $('incoming').innerHTML = h.incoming.length ? h.incoming.map(i => `<div class="pt"><span class="n">${i.patients}</span><span style="flex:1"><b>${esc(i.title)}</b><small class="muted">${esc(i.id)} · ${i.status === 'open' ? 'crew still on site' : 'crew finished'}</small></span><button type="button" class="primary" data-hand="${esc(i.id)}">Received ${i.patients}</button></div>`).join('') : '<p class="muted">None right now.</p>';
  $('received').innerHTML = h.received.length ? h.received.slice().reverse().map(i => `<div class="pt"><span class="n">${i.patients}</span><span style="flex:1"><b>${esc(i.title)}</b><small class="muted">${esc(i.id)} · ${esc(i.at)} · ${esc(i.by)}</small></span><span aria-hidden="true">✔</span></div>`).join('') : '<p class="muted">Nothing yet.</p>';
}
$('hosp').addEventListener('change', e => { me = e.target.value; dirty = false; try { localStorage.setItem('rescuesync-hospital', me); } catch {} render(); });
$('bMinus').onclick = () => { beds = Math.max(0, beds - 1); dirty = true; render(); };
$('bPlus').onclick = () => { beds = Math.min(5000, beds + 1); dirty = true; render(); };
$('bSave').onclick = async () => { if (await post(`/api/hospitals/${encodeURIComponent(me)}`, { beds })) { dirty = false; toast('Beds saved.'); } };
$('incoming').addEventListener('click', async e => {
  const b = e.target.closest('[data-hand]'); if (!b) return;
  b.disabled = true;
  if (await post(`/api/hospitals/${encodeURIComponent(me)}/handover`, { incident: b.dataset.hand })) toast('Patients confirmed. Thank you.');
  b.disabled = false;
});

if (!location.protocol.startsWith('http')) $('incoming').innerHTML = '<p class="muted">Needs the server: start it with <code>npm start</code> and open http://localhost:3000/hospital.html.</p>';
else {
  const es = new EventSource('/api/stream');
  es.addEventListener('state', e => { V = JSON.parse(e.data); $('mode').textContent = 'Live'; $('mode').className = 'mode live'; render(); });
  es.onerror = () => { $('mode').textContent = 'Reconnecting…'; $('mode').className = 'mode reconnecting'; };
}
}
