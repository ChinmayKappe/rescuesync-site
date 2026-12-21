{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let V = null, me = null, shownInc = null;
try { me = localStorage.getItem('rescuesync-team'); } catch {}

function toast(msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 3500); }
async function post(url, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Actor': me || 'team' }, body: JSON.stringify(body) });
    const out = await r.json(); if (!r.ok) throw new Error(out.error || 'Request failed'); return out;
  } catch (e) { toast(e.message); }
}

// the street a stretch of route runs along: the real city's road names, or the practice town's grid
const cityPack = () => V.scenario.city && self.RS_CITIES && self.RS_CITIES[V.scenario.city];
function streetOf(ax, ay, bx, by) {
  const pk = cityPack();
  if (pk) { const v = RSCityKit.prep(pk).near({ x: (ax + bx) / 2, y: (ay + by) / 2 }, 14, v => v.name); return v ? v.name : ''; }
  return ax === bx && V.streets.x[ax] != null ? V.streets.x[ax] : ay === by && V.streets.y[ay] != null ? V.streets.y[ay] : '';
}
function loadCity(city) {
  return new Promise(ok => { if (!city || (self.RS_CITIES && self.RS_CITIES[city])) return ok(); const s = document.createElement('script'); s.src = `cities/${city}.js`; s.onload = s.onerror = () => ok(); document.head.append(s); });
}

// turn-by-turn directions from the route: one line per street, with distances (1 map unit is about 5 m)
function directions(t) {
  const pts = [[t.x, t.y], ...t.path], legs = [];
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k], d = Math.hypot(bx - ax, by - ay) * 5;
    const name = streetOf(ax, ay, bx, by);
    const last = legs[legs.length - 1];
    if (last && last.name === name) last.d += d; else legs.push({ name, d });
  }
  const m = d => d >= 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
  return legs.filter(l => l.d >= 10).map((l, n, a) => l.name ? `${n ? 'Turn onto' : 'Head along'} ${l.name} for ${m(l.d)}` : n === a.length - 1 ? `Final ${m(l.d)} into the site to the scene` : `Join the road (${m(l.d)})`);
}

// share this phone's GPS position with the coordinator
let watch = null, sent = 0;
function gpsUi(txt, on) { $('gpsTxt').innerHTML = txt; $('gpsBtn').textContent = on ? 'Stop sharing' : 'Share my location'; $('gpsBtn').classList.toggle('primary', !on); }
$('gpsBtn').addEventListener('click', () => {
  if (watch != null) { navigator.geolocation.clearWatch(watch); watch = null; return gpsUi('Location sharing is off.', false); }
  if (!('geolocation' in navigator)) return gpsUi('This browser cannot share its location.', false);
  gpsUi('Asking for permission…', true);
  watch = navigator.geolocation.watchPosition(async p => {
    if (Date.now() - sent < 4000) return;      // at most one fix every few seconds
    sent = Date.now();
    const c = p.coords;
    const ok = await post(`/api/teams/${encodeURIComponent(me)}/location`, { lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, speed: c.speed, heading: c.heading });
    if (ok) gpsUi(`<span class="gps-on">● Sharing</span> · accuracy ${Math.round(c.accuracy)} m · last sent ${new Date().toLocaleTimeString()}. Your team moves on the coordinator's map as you move.`, true);
  }, err => { gpsUi(err.code === 1 ? 'Location permission was refused. Allow it in the browser settings to share.' : 'Could not get a GPS fix. Try again outdoors.', false); navigator.geolocation.clearWatch(watch); watch = null; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
});

function render() {
  const sel = $('team');
  if (sel.options.length !== V.teams.length || V.teams.some((t, n) => sel.options[n].value !== t.id)) {
    sel.innerHTML = V.teams.map(t => `<option value="${esc(t.id)}">${esc(t.id)} · ${esc(t.name)} (${esc(V.kinds[t.kind].label)})</option>`).join('');
  }
  if (!V.teams.some(t => t.id === me)) me = V.teams[0]?.id;
  sel.value = me;
  const t = V.teams.find(x => x.id === me), i = t?.target && V.incidents.find(x => x.id === t.target);
  if (!t) return;
  if (!i) {
    $('job').innerHTML = `<h2>No assignment</h2><p class="muted">${esc(t.name)} is available${t.street ? ' on ' + esc(t.street) : ''}. Stay ready: a dispatch from the coordinator appears here straight away.</p>
      <div class="mini"><svg viewBox="0 0 1000 600" role="img" aria-label="Your position on the map">${RSMap.draw(V, { focus: t.id })}</svg></div>`;
    $('upd').hidden = true; shownInc = null; return;
  }
  const others = i.assigned.filter(a => a.id !== t.id).map(a => esc(a.name)).join(', ');
  const dirs = t.status === 'enroute' ? directions(t) : [];
  $('job').innerHTML = `
    <p class="clock" style="margin:0">${t.status === 'enroute' ? `En route, about ${t.eta} min` : 'On site'} · priority ${i.score}</p>
    <h2>${esc(i.id)} · ${esc(i.title)}</h2>
    <p class="muted">${esc(i.typeLabel)} · ${i.people} at risk · ${i.injured} injured · hazard ${i.hazard}%${i.trend > 0 ? ' · getting worse' : ''}</p>
    ${others ? `<p>Also assigned: ${others}</p>` : ''}
    ${dirs.length ? `<ol class="dirs">${dirs.map(d => `<li>${esc(d)}</li>`).join('')}</ol>` : ''}
    <div class="mini"><svg viewBox="0 0 1000 600" role="img" aria-label="Your route on the map">${RSMap.draw(V, { focus: t.id, sel: i.id })}</svg></div>
    <div class="big">
      ${t.status === 'enroute' ? '<button type="button" class="primary" data-s="onsite">Arrived on scene</button>' : ''}
      ${t.status === 'onsite' ? '<button type="button" class="primary" data-s="done">Job done: danger over, everyone out</button>' : ''}
      <button type="button" data-s="idle">We're available (leave this job)</button>
    </div>`;
  $('upd').hidden = false;
  if (shownInc !== i.id) { $('uPeople').value = i.people; $('uInjured').value = i.injured; $('uHazard').value = i.hazard; shownInc = i.id; }
}

$('team').addEventListener('change', e => { me = e.target.value; shownInc = null; try { localStorage.setItem('rescuesync-team', me); } catch {} render(); });
$('job').addEventListener('click', async e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  if (await post(`/api/teams/${encodeURIComponent(me)}/status`, { status: b.dataset.s })) toast({ onsite: 'Arrival reported.', done: 'Job done reported. The control room will check with the hospital and the reporter.', idle: 'Reported as available.' }[b.dataset.s]);
});
$('upd').addEventListener('submit', async e => {
  e.preventDefault();
  const t = V.teams.find(x => x.id === me); if (!t?.target) return;
  if (await post(`/api/incidents/${encodeURIComponent(t.target)}`, { people: $('uPeople').value, injured: $('uInjured').value, hazard: $('uHazard').value })) { toast('Update sent.'); shownInc = null; }
});

if (!location.protocol.startsWith('http')) {
  $('job').innerHTML = '<h2>Needs the server</h2><p class="muted">Start it with <code>npm start</code> and open this page from http://localhost:3000/team.html.</p>';
} else {
  const es = new EventSource('/api/stream');
  es.addEventListener('state', async e => { const v = JSON.parse(e.data); await loadCity(v.scenario.city); V = v; $('mode').textContent = 'Live'; $('mode').className = 'mode live'; render(); });
  es.onerror = () => { $('mode').textContent = 'Reconnecting…'; $('mode').className = 'mode reconnecting'; };
}
}
