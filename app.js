{
// ---------- helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const band = s => s >= 60 ? 'hi' : s >= 38 ? 'mid' : 'lo';
const svgI = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

let V = null;                 // latest view from the engine (server or local)
let sel = null, place = null; // UI-only state
let seenRecs = new Set();
let mode = 'connecting';      // live | offline
let local = null, timer = null;
let view = 'home', incFilter = 'open';
let hist = [], histKey = null;
let known = null;             // incident ids and gap keys already seen, for alerts
let selTeam = null, tab = 'recs', selThread = null, seenMsgs = {}, radioSeen = 0;
let myThread = null, hold = null, pfPlace = null;

// ---------- pages ----------
const PAGES = [
  { id: 'home', name: 'Home', desc: 'Project overview and live summary', ic: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>' },
  { id: 'command', name: 'Command centre', desc: 'Live map and what to do next', sim: true, ic: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>' },
  { id: 'sim', name: '3D Simulation', desc: 'Fire, earthquake and flood, step by step in 3D', ic: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>' },
  { id: 'world', name: 'Live alerts', desc: 'Emergency news for Pune, PCMC and Mumbai, and the rain watch', ic: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>' },
  { id: 'messages', name: 'Texts', desc: 'Messages from the public, read automatically', sim: true, ic: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>' },
  { id: 'incidents', name: 'Incidents', desc: 'Every emergency, and report a new one', sim: true, ic: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>' },
  { id: 'teams', name: 'Teams', desc: 'Rescue teams, ambulances and beds', sim: true, ic: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2.2 5 5"/>' },
  { id: 'scenarios', name: 'Scenarios', desc: 'Fire, earthquake and flood in 9 real cities', ic: '<path d="M4 20h16"/><path d="M6 20V9l5-4 5 4v11"/><path d="M14 3c2 2 3 4 1 6"/>' },
  { id: 'activity', name: 'Activity', desc: 'Chart and situation log', sim: true, ic: '<path d="M3 12h4l3-8 4 16 3-8h4"/>' },
  { id: 'how', name: 'How it works', desc: 'Priority score and team matching', ic: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/>' },
  { id: 'race', name: 'Race', desc: 'RescueSync against a rival, or against you', ic: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>' },
  { id: 'results', name: 'Results', desc: 'Six ways of sending help, compared', ic: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>' },
  { id: 'drill', name: 'Mock drill', desc: 'Pick a city, tap a spot, watch the rescue step by step', ic: '<path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4"/><circle cx="12" cy="12" r="4"/>' },
  { id: 'downloads', name: 'Downloads', desc: 'Install the app, reports and data files', ic: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>' },
  { id: 'about', name: 'About', desc: 'The team, the problem and future scope', ic: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>' },
  { id: 'report', name: 'Report an emergency', desc: 'Tell us what is happening and where', ic: '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3M12 13.5h.01"/>' },
  { id: 'provider', name: 'Dashboard', desc: 'Alerts, jobs, routes and your teams', ic: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h3M8 16h6"/>' },
];
const PG = Object.fromEntries(PAGES.map(p => [p.id, p]));

// demo accounts: each sees only the pages for its job. The public reports emergencies and practises;
// the control room runs the operation; ambulance and fire & rescue services get alerts, jobs and their own teams
const ACCOUNTS = {
  public: { name: 'Public user', icon: '🙋', who: 'Anyone who sees an emergency', does: 'Report an emergency, see what to do while help comes, practise in the mock drill, watch a rescue in 3D',
    top: ['home', 'report', 'drill', 'sim', 'world', 'about'], groups: [] },
  control: { name: 'Control room', icon: '🖥️', who: 'Emergency coordinators', does: 'See every emergency, approve dispatches, run scenarios and drills',
    top: ['home'], groups: [
      { id: 'live', name: 'Live operations', pages: ['command', 'world', 'messages', 'incidents', 'teams', 'activity'] },
      { id: 'explore', name: 'Demo & results', pages: ['scenarios', 'sim', 'race', 'how', 'results'] },
      { id: 'project', name: 'Project', pages: ['drill', 'downloads', 'about'] }] },
  ambulance: { name: 'Ambulance service', icon: '🚑', org: 'City Ambulance Service', kinds: ['medical'], who: 'Ambulance service provider', does: 'Alerts for injured people, routes ranked by urgency, your ambulances and their jobs',
    top: ['provider', 'world', 'about'], groups: [] },
  rescue: { name: 'Fire & rescue service', icon: '🚒', org: 'Fire & Rescue Services', kinds: ['fire', 'rescue', 'boat'], who: 'Fire brigade and rescue team provider', does: 'Alerts for fires, collapses and floods, routes ranked by urgency, your engines, squads and boats',
    top: ['provider', 'world', 'about'], groups: [] },
};
for (const a of Object.values(ACCOUNTS)) { a.pages = [...a.top, ...a.groups.flatMap(g => g.pages)]; a.start = a.top[0]; }
let acct = (() => { try { const k = new URLSearchParams(location.search).get('as') || localStorage.getItem('rescuesync-acct'); return ACCOUNTS[k] ? k : 'public'; } catch (e) { return 'public'; } })();
const ACC = () => ACCOUNTS[acct];
const allowed = id => ACC().pages.includes(id);
let GROUPS = ACC().groups;
function buildNav() {
GROUPS = ACC().groups;
const item = p => `<a href="#${p.id}" data-nav="${p.id}"><span class="mi">${svgI(p.ic)}</span><span><b>${p.name}</b><small>${p.desc}</small></span><span class="badge" data-badge="${p.id}" hidden></span></a>`;
$('nav').innerHTML = ACC().top.map(id => `<a class="nav-top${id === 'report' ? ' nav-sos' : ''}" href="#${id}" data-nav="${id}">${id === 'report' ? '🆘 Report' : PG[id].name}</a>`).join('') + GROUPS.map(g => `
  <div class="dd" data-group="${g.id}">
    <button type="button" class="nav-top" aria-expanded="false" aria-controls="dd-${g.id}">${g.name}<span class="dot" data-gdot="${g.id}" hidden></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
    <div class="dd-panel" id="dd-${g.id}" hidden>${g.pages.map(id => item(PG[id])).join('')}</div>
  </div>`).join('');
$('drawerLinks').innerHTML = `<p class="dr-lbl">Start</p>${ACC().top.map(id => item(PG[id])).join('')}` + GROUPS.map(g => `<p class="dr-lbl">${g.name}</p>${g.pages.map(id => item(PG[id])).join('')}`).join('');
$('footLinks').innerHTML = ACC().pages.map(id => `<a href="#${id}">${PG[id].name}</a>`).join('') + (acct === 'control' ? '<a href="team.html" id="footTeam">Responder screen</a><a href="hospital.html" id="footHosp">Hospital desk</a>' : '<span id="footTeam" hidden></span><span id="footHosp" hidden></span>');
$('acctBtn').innerHTML = `<span aria-hidden="true">${ACC().icon}</span><span class="acct-name">${esc(ACC().name)}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
document.documentElement.dataset.acct = acct;
}
buildNav();
const closeDD = except => document.querySelectorAll('.dd').forEach(d => { if (d === except) return; d.querySelector('.dd-panel').hidden = true; d.querySelector('button').setAttribute('aria-expanded', 'false'); });
$('nav').addEventListener('click', e => {
  const btn = e.target.closest('.dd > button'); if (!btn) return closeDD();
  const d = btn.parentElement, open = d.querySelector('.dd-panel').hidden;
  closeDD(d); d.querySelector('.dd-panel').hidden = !open; btn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', e => { if (!e.target.closest('.dd')) closeDD(); });

function route() {
  const id = location.hash.slice(1);
  view = PG[id] && allowed(id) ? id : ACC().start;
  if (PG[id] && !allowed(id) && id !== view) history.replaceState(null, '', '#' + view);
  for (const e of document.querySelectorAll('[data-for]')) e.hidden = !e.dataset.for.split(' ').includes(acct);
  for (const a of document.querySelectorAll('main a[href^="#"]:not([data-for])')) { const t = a.getAttribute('href').slice(1); if (!PG[t]) continue; if (a.classList.contains('hero-card') || a.classList.contains('feat')) { a.style.pointerEvents = allowed(t) ? '' : 'none'; a.tabIndex = allowed(t) ? 0 : -1; } else a.hidden = !allowed(t); }
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== view;
  for (const a of document.querySelectorAll('[data-nav]')) { a.classList.toggle('on', a.dataset.nav === view); a.dataset.nav === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  for (const g of GROUPS) document.querySelector(`.dd[data-group=${g.id}] > button`)?.classList.toggle('on', g.pages.includes(view));
  closeDD();
  $('simbar').hidden = !PG[view].sim;
  closeDrawer();
  if (window.RSRace) view === 'race' ? RSRace.show() : RSRace.hide();
  if (window.RSWorld) view === 'world' ? RSWorld.show() : RSWorld.hide();
  if (!PG[view].sim) $('toasts').replaceChildren();
  if (V) render();
}
addEventListener('hashchange', () => { route(); if (!tourOn) scrollTo({ top: 0 }); });
const go = id => { if (location.hash === '#' + id) route(); else location.hash = id; };

// keep the sim bar just under the sticky header, whatever its height
const topRO = new ResizeObserver(() => document.documentElement.style.setProperty('--toph', $('top').offsetHeight + 'px'));
topRO.observe($('top'));

// ---------- drawer ----------
function openDrawer() { $('drawer').hidden = $('drawerBack').hidden = false; $('menuBtn').setAttribute('aria-expanded', 'true'); $('drawerClose').focus(); }
function closeDrawer() { if ($('drawer').hidden) return; $('drawer').hidden = $('drawerBack').hidden = true; $('menuBtn').setAttribute('aria-expanded', 'false'); }
$('menuBtn').addEventListener('click', () => $('drawer').hidden ? openDrawer() : closeDrawer());
$('drawerClose').addEventListener('click', closeDrawer);
$('drawerBack').addEventListener('click', closeDrawer);
addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); closeDD(); if (tourOn) endTour(); } });

// ---------- theme ----------
const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
function syncThemeBtn() { $('themeBtn').setAttribute('aria-checked', String(isDark())); document.documentElement.dataset.theme = isDark() ? 'dark' : 'light'; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = isDark() ? '#16141f' : '#fbf9f5'; }
$('themeBtn').addEventListener('click', () => {
  const t = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('rescuesync-theme', t); } catch (e) {}
  syncThemeBtn(); if (V) render();
});
syncThemeBtn();
// larger text for anyone reading at a distance or on a projector
const syncBig = () => { const on = String(document.documentElement.dataset.big === '1'); $('bigBtn').setAttribute('aria-pressed', on); $('bigBtn').setAttribute('aria-checked', on); };
$('bigBtn').addEventListener('click', () => {
  const on = document.documentElement.dataset.big !== '1';
  if (on) document.documentElement.dataset.big = '1'; else delete document.documentElement.dataset.big;
  try { localStorage.setItem('rescuesync-big', on ? '1' : '0'); } catch (e) {}
  syncBig(); if (V) render();
});
syncBig();
// the display panel (theme, text size, language) stays out of the way behind one button
function openDisp() { $('dispPop').hidden = false; $('dispBtn').setAttribute('aria-expanded', 'true'); }
function closeDisp() { if ($('dispPop').hidden) return; $('dispPop').hidden = true; $('dispBtn').setAttribute('aria-expanded', 'false'); }
$('dispBtn').addEventListener('click', e => { e.stopPropagation(); $('dispPop').hidden ? openDisp() : closeDisp(); });
document.addEventListener('click', e => { if (!e.target.closest('.disp')) closeDisp(); });
addEventListener('hashchange', closeDisp);
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dispPop').hidden) { closeDisp(); $('dispBtn').focus(); } });
// on phones the header slides away while you scroll down and comes back as soon as you scroll up
{
  let lastY = scrollY, ticking = false;
  const small = matchMedia('(max-width: 900px)');
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY, d = y - lastY, top = $('top');
      const keep = !small.matches || view === 'sim' || view === 'command' || !$('dispPop').hidden || !$('drawer').hidden || y < 80;
      if (keep) top.classList.remove('hide'); else if (d > 6) { top.classList.add('hide'); closeDD?.(); } else if (d < -6) top.classList.remove('hide');
      lastY = y; ticking = false;
    });
  }, { passive: true });
}

// ---------- toasts ----------
function toast(msg, opt = {}) {
  if (!PG[view]?.sim && !opt.always) return;   // alerts belong on the live-operations pages; elsewhere they would only cover what people are reading
  const d = document.createElement('div');
  d.className = 'tst' + (opt.alert ? ' alert' : '');
  d.innerHTML = `<b>${esc(opt.title || msg)}</b>${opt.title ? `<p>${esc(msg)}</p>` : ''}<div class="ta">${opt.action ? `<button type="button" class="primary" data-a>${esc(opt.action)}</button>` : ''}<button type="button" data-x>Dismiss</button></div>`;
  d.querySelector('[data-x]').onclick = () => d.remove();
  if (opt.action) d.querySelector('[data-a]').onclick = () => { d.remove(); opt.onAction(); };
  const box = $('toasts'); box.append(d);
  const max = matchMedia('(max-width: 640px)').matches ? 1 : 3;   // on a phone one at a time, so the screen stays usable
  while (box.children.length > max) box.firstChild.remove();
  setTimeout(() => d.remove(), opt.alert ? 9000 : 4500);
}

// ---------- real cities: loaded on demand from cities/<key>.js (OpenStreetMap / Overture Maps) ----------
const DATA = { STREETS, KINDS, HAZARD_KIND, TYPE_LABEL, SCENARIOS, COMMS: RSComms, CITIES: {} };
const CITY_ORDER = ['pune', 'mumbai', 'delhi', 'bengaluru', 'chennai', 'kolkata', 'hyderabad', 'kathmandu', 'istanbul'];
const CITY_LIST = (self.RS_CITY_LIST || []).slice().sort((a, b) => (CITY_ORDER.indexOf(a.key) + 1 || 99) - (CITY_ORDER.indexOf(b.key) + 1 || 99));
const cityLoads = {};
const cityOfKey = key => SCENARIOS[key]?.city || (/^(?:drill:)?([a-z]+)-(fire|quake|flood)$/.exec(key) || [])[1] || null;
function loadCity(city) {
  if (!city || DATA.CITIES[city]) return Promise.resolve();
  return cityLoads[city] ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = `cities/${city}.js`;
    s.onload = () => { RSCityKit.register(DATA, self.RS_CITIES[city]); ok(); };
    s.onerror = () => { delete cityLoads[city]; fail(new Error(`Could not load the map of ${city}`)); };
    document.head.append(s);
  });
}
const streetsFor = sc => sc?.city && DATA.CITIES[sc.city] ? RSCityKit.streets(DATA.CITIES[sc.city]) : STREETS;

// ---------- data source: server when reachable, in-browser engine otherwise ----------
const ROUTES = { floodRoads: b => `/api/incidents/${encodeURIComponent(b.id)}/flood-roads`, teamStatus: b => `/api/teams/${encodeURIComponent(b.id)}/status`, dispatch: '/api/dispatch', dispatchAll: '/api/dispatch/all', report: '/api/reports', control: '/api/control', traffic: '/api/traffic', drill: '/api/drill', scenario: '/api/scenario', sms: '/api/sms', smsReply: b => `/api/sms/${encodeURIComponent(b.thread)}/reply` };
async function act(name, body = {}) {
  try {
    if (name === 'scenario') await loadCity(cityOfKey(body.key));
    if (mode === 'live') {
      const url = typeof ROUTES[name] === 'function' ? ROUTES[name](body) : ROUTES[name];
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Actor': 'coordinator' }, body: JSON.stringify(body) });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || 'Request failed');
      return out;   // the server pushes the new state over the stream
    }
    let out;
    if (name === 'dispatch') local.dispatch(body.teamId, body.incidentId);
    if (name === 'dispatchAll') local.dispatchAll();
    if (name === 'report') out = local.report(body);
    if (name === 'control') local.setControl(body);
    if (name === 'traffic') out = local.setTraffic(body);
    if (name === 'drill') { if (body.key) await loadCity(cityOfKey(body.key)); out = local.drill({ ...body, now: Date.now() }); }
    if (name === 'scenario') local.load(body.key);
    if (name === 'sms') out = local.sms(body);
    if (name === 'smsReply') local.smsReply(body.thread, body.text, body.auto ? 'auto' : undefined);
    if (name === 'aiRead') out = local.aiRead(body);
    if (name === 'teamStatus') local.teamStatus(body.id, body.status);
    if (name === 'floodRoads') out = local.floodRoads(body.id, body.on !== false);
    if (name === 'control' || name === 'scenario' || name === 'drill') scheduleLocal();
    show(local.view());
    return out;
  } catch (e) { toast(e.message, { alert: true, always: true }); }
}

function goLive() {
  mode = 'live'; self.RS_SERVER = true;
  const es = new EventSource('/api/stream');
  es.addEventListener('state', e => { show(JSON.parse(e.data)); setMode('live'); });
  es.onerror = () => setMode('reconnecting');
}
function goOffline() {
  mode = 'offline';
  local = createEngine(DATA, { traffic: 'typical' });
  const hot = window.claude?.hot;
  const start = async d => {
    await loadCity(cityOfKey(d?.S?.key) || 'pune').catch(() => {});
    if (!local.restore(d?.S)) local.load(DATA.CITIES.pune ? 'pune-fire' : 'hotel');
    hot?.snapshot?.(() => ({ S: local.state, sel }));
    sel = d?.sel ?? null;
    scheduleLocal(); show(local.view()); setMode('offline');
  };
  hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
function scheduleLocal() {
  clearInterval(timer);
  if (local.state.running) timer = setInterval(() => { local.step(); show(local.view()); }, 2000 / local.state.speed);
}
function setMode(m) {
  const txt = { live: 'Live', reconnecting: 'Reconnecting…', offline: 'Demo' }[m];
  $('mode').textContent = txt; $('mode').className = 'mode ' + m;
  $('statusChip').title = { live: 'Live, synced with the server', reconnecting: 'Reconnecting to the server', offline: 'Offline demo, running in this browser' }[m] + '. Open the command centre.';
  const live = m !== 'offline';
  $('drawerTeam').hidden = !live; $('drawerHosp').hidden = !live; $('footTeam').hidden = !live; $('footHosp').hidden = !live;
  $('drawerTeamNote').hidden = live;
}

// ---------- state updates, history and alerts ----------
function show(v) {
  if (v.scenario?.city && !DATA.CITIES[v.scenario.city]) { loadCity(v.scenario.city).then(() => show(v), e => toast(e.message, { alert: true })); return; }
  const prevKey = V?.key;
  V = v;
  if (sel && !V.incidents.some(i => i.id === sel)) sel = null;
  if (histKey !== V.key || (hist.length && V.t < hist[hist.length - 1].t)) { hist = []; histKey = V.key; }
  const s = V.stats, pt = { t: V.t, atRisk: s.atRisk, open: V.incidents.filter(i => i.status === 'open').length, free: s.free };
  if (hist.length && hist[hist.length - 1].t === V.t) hist[hist.length - 1] = pt; else hist.push(pt);
  alerts(prevKey !== V.key);
  render();
  self.RSDrillUI?.update(V);
  if (view === 'report') self.RSReport?.update(V);
  if (acct === 'ambulance' || acct === 'rescue') self.RSProvider?.update(V);
}
function alerts(reset) {
  const ids = new Set(V.incidents.map(i => i.id)), gaps = new Set(V.recs.filter(r => r.type === 'gap').map(r => r.key));
  const texts = Object.fromEntries(V.threads.map(th => [th.id, th.msgs.filter(m => m.dir === 'in').length]));
  if (!known || reset || view === 'sim') { known = { ids, gaps, texts }; return; }   // no pop-ups over the 3D story
  for (const i of V.incidents) if (!known.ids.has(i.id)) {
    toast(`${i.title}. Priority ${i.score}, reported by ${i.src || 'a new source'}.`, { title: `New incident ${i.id}`, alert: i.score >= 60, action: 'View on map', onAction: () => { sel = i.id; go('command'); } });
  }
  for (const th of V.threads) {
    const n = th.msgs.filter(m => m.dir === 'in').length, was = known.texts?.[th.id] ?? 0;
    if (n > was && th.id !== myThread && view !== 'messages') {
      const m = th.msgs.filter(m => m.dir === 'in').at(-1);
      toast(m.text.length > 110 ? m.text.slice(0, 108) + '…' : m.text, { title: `Text from ${th.name || th.from}`, action: 'Read', onAction: () => { selThread = th.id; go('messages'); } });
    }
  }
  for (const r of V.recs) if (r.type === 'gap' && !known.gaps.has(r.key)) {
    toast(`${r.title}. Request mutual aid or wait for a team to free up.`, { title: `No free ${V.kinds[r.kind].label.toLowerCase()} team for ${r.incident}`, alert: true, action: 'Open', onAction: () => { sel = r.incident; go('command'); } });
  }
  known = { ids, gaps, texts };
}

// ---------- map ----------
const inc = id => V.incidents.find(i => i.id === id);
const renderMap = (svg, pick) => { svg.innerHTML = RSMap.draw(V, { sel, pick, place }); };
const liveMap = RSMap.live($('map'));
const drawLive = () => liveMap.update(V, { sel, team: selTeam, dur: 2000 / V.speed });
for (const c of document.querySelectorAll('[data-layer]')) c.addEventListener('change', () => $('mapbox').classList.toggle('no-' + c.dataset.layer, !c.checked));

// ---------- command centre ----------
const HDG = d => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(d / 45) % 8];
const ago = m => m <= 0 ? 'just now' : m === 1 ? '1 min ago' : m + ' min ago';
function renderDetail() {
  const t = selTeam && V.teams.find(x => x.id === selTeam);
  if (t) {
    const i = t.target && inc(t.target), K = V.kinds;
    $('detail').innerHTML = `<div class="dh"><div><h3>${esc(t.name)} <span class="muted">· ${esc(t.id)} · ${K[t.kind].label}</span></h3>
      <div class="muted">${t.status === 'idle' ? 'Available' : t.status === 'enroute' ? `On the way to ${esc(i.id)}, ${t.eta} min${t.via ? ' via ' + esc(t.via) : ''}` : `Working at ${esc(i.id)}`}${i ? ` · ${esc(i.title)}` : ''}</div></div>
      <button type="button" class="x" data-close>Close</button></div>
      <div class="kv"><div><span>GPS fix</span><b>${ago(t.gps.ago)}</b></div><div><span>Source</span><b>${t.live ? 'Responder phone' : 'Vehicle tracker'}</b></div>
      <div><span>Speed</span><b>${t.gps.spd} km/h</b></div><div><span>Heading</span><b>${t.gps.spd ? HDG(t.gps.hdg) : 'stopped'}</b></div>
      <div><span>Street</span><b>${esc(t.street || 'off-road')}</b></div><div><span>Driven today</span><b>${t.km.toFixed(1)} km</b></div></div>`;
    return;
  }
  const i = sel && inc(sel), K = V.kinds;
  if (!i) { $('detail').innerHTML = '<p class="muted" style="margin:0">Click an incident pin to see why it ranks where it does, or a team badge to see its GPS position, speed and route. Hover a road block to see why it is closed.</p>'; return; }
  const un = i.unmet.slice();
  const chips = i.needs.map(k => { const m = un.indexOf(k); if (m >= 0) { un.splice(m, 1); return `<span class="chip miss">${K[k].label} needed</span>`; } return `<span class="chip ok">${K[k].label} covered</span>`; }).join('');
  $('detail').innerHTML = `<h3>${esc(i.id)} · ${esc(i.title)}</h3>
    <div class="muted">${esc(i.typeLabel)} · reported ${esc(i.reportedAt)} · ${i.sources} source${i.sources > 1 ? 's' : ''}${i.sms ? ` (${i.sms} text${i.sms > 1 ? 's' : ''})` : ''} · ${i.status === 'open' ? 'priority ' + i.score : 'resolved'}</div>
    ${i.ai ? `<p class="ainote"><b>Read by AI.</b> The rules could not read the ${esc(i.ai.read.join(' or the '))} in the text, so an AI reader filled ${i.ai.read.length > 1 ? 'them' : 'it'} in${i.ai.english ? `: “${esc(i.ai.english)}”` : ''}. Please confirm with the caller.</p>` : ''}
    <div class="chips">${chips || '<span class="chip ok">Nothing more needed</span>'}${i.assigned.map(t => `<span class="chip">${esc(t.name)}, ${t.status === 'onsite' ? 'on site' : 'ETA ' + t.eta + ' min'}</span>`).join('')}</div>
    <div class="dq"><div><h4>How we heard</h4><div class="hchips">${RSProof.heardChips(i)}</div></div>
    <div><h4>Is it over?</h4>${RSProof.checklist(i)}</div></div>
    ${i.status === 'open' ? fcast(i) + spreadCard(i) + brk(i.factors) : ''}`;
}
// how far a flood or fire could spread, from the map's real ground heights and buildings (public/spread.js)
const SPREAD_FROM = { assumed: 'assumed from the danger level', SMS: 'from the text', 'field team': 'from the field team' };
const terrainSource = () => { const p = V && V.scenario.city && self.RS_CITIES && self.RS_CITIES[V.scenario.city]; return p && p.terrain ? 'Heights: ' + p.terrain.source : ''; };
const spreadCard = i => {
  const s = i.spread; if (!s) return '';
  const key = c => `<i class="key" style="background:${c}"></i>`;
  if (s.kind === 'flood') {
    const from = s.said ? `from the text: “${esc(s.said)}”` : SPREAD_FROM[s.from] || 'from ' + esc(s.from);
    const roads = s.roads.length ? `${s.roads.map(esc).join(', ')}${s.roadCount > s.roads.length ? ` and ${s.roadCount - s.roads.length} more` : ''}` : '';
    return `<div class="spr"><h4>How far the water could reach</h4>
      <p>Water about <b>${s.depth} m</b> deep here (${from}). ${key('#2a78b5')}<b>${s.ha} ha</b> under water now${s.growing && s.ha10 > s.ha ? `; ${key('#5aa7dd')}<b>${s.ha10} ha</b> in 10 minutes if it keeps rising` : ''}.
      ${s.mode === 'river' ? `It follows the ${esc(s.near || 'river')}: this spot is ${s.above} m above it.` : 'Rain water filling the low ground within 200 m.'}</p>
      ${roads ? `<p>Roads under 30 cm or more of water: ${roads}.${s.roads10.length ? ` In 10 minutes also ${s.roads10.map(esc).join(', ')}.` : ''}</p>
      <button type="button" class="btn ghost" data-flood="${esc(i.id)}" data-on="${s.closed ? 0 : 1}">${s.closed ? 'Reopen these roads' : 'Close these roads to vehicles'}</button>${s.closed ? ' <span class="muted">Closed: cars and ambulances go round, boats still go.</span>' : ''}` : '<p>No road here is under 30 cm of water yet.</p>'}
      <p class="note">From the map's ground heights on a 25 m grid, which can be off by several metres, with no rain, drains or river flow. 30 cm of moving water can carry away a small car (US National Weather Service). A guide, not a forecast. ${esc(terrainSource())}</p></div>`;
  }
  if (s.fought) return `<div class="spr"><h4>Where the fire could spread</h4><p>A fire crew is at work, so it is not shown spreading.</p></div>`;
  if (!s.growing) return `<div class="spr"><h4>Where the fire could spread</h4><p>Not getting worse right now.</p></div>`;
  return `<div class="spr"><h4>Where the fire could spread</h4>
    <p>If nobody fights it: about ${key('#e8412c')}<b>${s.b10} building${s.b10 === 1 ? '' : 's'}</b> within 10 minutes and ${key('#f59a23')}<b>${s.b30}</b> within 30, going by how closely the buildings around stand.</p>
    <p class="note">From every building outline Overture Maps has here (with OpenStreetMap). How fast a fire crosses a built-up block is an assumption, not a measurement, and wind and walls are left out.</p></div>`;
};
// spread forecast: today's priority next to the priority in 10 minutes if no more help arrives
const fcast = i => {
  const f = i.forecast; if (!f) return '';
  const up = f.score - i.score;
  return `<div class="fc${up >= 8 ? ' up' : ''}"><div><span>Now</span><b class="${band(i.score)}">${i.score}</b></div>
    <svg viewBox="0 0 60 20" aria-hidden="true"><path d="M2 10h50M44 3l9 7-9 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <div><span>In 10 min</span><b class="${band(f.score)}">${f.score}</b></div>
    <p>${up >= 8 ? `If no more help comes it gets worse fast${f.hazard > 80 && f.people ? ': people will start getting hurt' : ''}. RescueSync gives it extra weight.` : up > 0 ? 'Slowly getting worse if no more help comes.' : 'Stable.'}</p></div>`;
};
const brk = (fs, big) => `<div class="brk${big ? ' big' : ''}">${fs.map(x => `<div><span>${esc(x.label)}</span><span><i class="${x.pts < 0 ? 'neg' : ''}" style="width:${Math.min(100, Math.abs(x.pts) / 40 * 100)}%"></i></span><em>${x.pts > 0 ? '+' : ''}${x.pts}</em></div>`).join('')}</div>`;

function renderRecs() {
  const recs = V.recs, K = V.kinds;
  $('approveAll').disabled = !recs.some(r => r.type !== 'gap');
  if (!recs.length) { $('recs').innerHTML = '<li class="empty">Every open need is covered. Recommendations will update as the situation changes.</li>'; seenRecs = new Set(); return; }
  const now = new Set();
  $('recs').innerHTML = recs.slice(0, 8).map(r => {
    now.add(r.key);
    const fresh = seenRecs.size && !seenRecs.has(r.key) ? '<span class="new">New</span>' : '';
    if (r.type === 'gap') return `<li class="gap"><span class="what">No free ${K[r.kind].label.toLowerCase()} team for ${esc(r.incident)}${fresh}</span><span class="why">${esc(r.title)}. Request mutual aid or wait for a team to free up.</span></li>`;
    const verb = r.type === 'redirect' ? 'Redirect' : 'Send';
    return `<li><span class="what">${verb} ${esc(r.teamName)} → ${esc(r.incident)}, ${r.eta} min${fresh}</span><span class="why">${esc(r.title)}. ${esc(r.why)}</span><button type="button" data-team="${esc(r.team)}" data-inc="${esc(r.incident)}">Approve</button></li>`;
  }).join('');
  seenRecs = now;
}
function renderSide() {
  const waiting = V.recs.filter(r => r.type !== 'gap').length;
  $('tbRecs').textContent = waiting; $('tbRecs').hidden = !waiting;
  const unread = V.threads.filter(th => th.msgs.filter(m => m.dir === 'in').length > (seenMsgs[th.id] || 0)).length;
  $('tbMsgs').textContent = unread; $('tbMsgs').hidden = !unread;
  for (const b of document.querySelectorAll('.tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const p of document.querySelectorAll('.tabp')) p.hidden = p.dataset.p !== tab;
  if (tab === 'radio') {
    $('radio').innerHTML = V.radio.length ? V.radio.map((r, n) => `<li class="${n < V.radio.length - radioSeen ? 'fresh' : ''}"><time>${esc(r.at)}</time><span class="rk ${r.kind}">${V.kinds[r.kind].short === 'M' ? '+' : V.kinds[r.kind].short}</span><span>${esc(r.text)}</span></li>`).join('') : '<li class="empty">No radio traffic yet. Crews call in when they are dispatched, arrive and finish.</li>';
    radioSeen = V.radio.length;
  }
  if (tab === 'msgs') $('miniThreads').innerHTML = V.threads.length ? V.threads.map(th => {
    const last = th.msgs.at(-1);
    return `<li><a href="#messages" data-thread="${esc(th.id)}"><b>${esc(th.name || th.from)} ${th.waiting ? '<span class="tagi wait">Waiting for details</span>' : th.incident ? `<span class="tagi inc">${esc(th.incident)}</span>` : ''}</b><p>${last.dir === 'out' ? 'You: ' : ''}${esc(last.text)}</p></a></li>`;
  }).join('') : '<li class="empty">No texts yet. Messages from the public appear here as they arrive.</li>';
}
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; renderSide(); });
$('miniThreads').addEventListener('click', e => { const a = e.target.closest('[data-thread]'); if (a) selThread = a.dataset.thread; });

// ---------- messages ----------
const AVC = ['#c8371e', '#2f6b4f', '#2b4a8a', '#b8660f', '#6b3fa0', '#1f7a8c'];
const initials = s => (s || '#').replace(/^(mr|mrs|ms|dr)\.? /i, '').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const readAs = text => {
  const p = RSComms.parse(text, SCENARIOS[V.key], streetsFor(SCENARIOS[V.key])), out = [];
  if (p.type) out.push(V.kinds && TYPE_LABEL[p.type]);
  if (p.people && !p.estimated) out.push(`${p.more ? '+' : ''}${p.people} ${p.people === 1 ? 'person' : 'people'}`);
  if (p.injured) out.push(`${p.injured} injured`);
  if (p.floor) out.push(`floor ${p.floor}`);
  if (p.place) out.push(p.place.label);
  if (p.kids) out.push('children'); if (p.elderly) out.push('elderly');
  if (p.trend) out.push('getting worse');
  return out;
};
function bubbles(th, mine) {
  let h = '', shown = th.msgs;
  if (mine && hold && hold.thread === th.id && Date.now() < hold.until) shown = th.msgs.slice(0, hold.n);
  for (const m of shown) {
    h += `<div class="bub ${m.dir}${m.dir === 'out' && m.by === 'coordinator' ? ' mine' : ''}">${esc(m.text)}<time>${esc(m.at)}</time></div>`;
    if (!mine && m.dir === 'in') { const r = readAs(m.text); if (m.ai) r.push('the rest read by AI: please confirm'); if (r.length) h += `<div class="read"><span>Read as</span>${r.map(x => `<span>${esc(x)}</span>`).join('')}</div>`; }
  }
  if (mine && hold && hold.thread === th.id && Date.now() < hold.until) h += '<div class="typing" aria-label="Control room is typing"><i></i><i></i><i></i></div>';
  return h;
}
function renderMessages() {
  if (selThread && !V.threads.some(t => t.id === selThread)) selThread = null;
  if (!selThread) selThread = V.threads.find(t => t.id !== myThread)?.id || V.threads[0]?.id || null;
  $('threads').innerHTML = V.threads.length ? V.threads.map((th, n) => {
    const last = th.msgs.at(-1), unread = th.msgs.filter(m => m.dir === 'in').length > (seenMsgs[th.id] || 0) && th.id !== selThread;
    return `<li><button type="button" data-thread="${esc(th.id)}" aria-current="${th.id === selThread}"><span class="av" style="background:${AVC[parseInt(th.id.slice(1)) % AVC.length]}">${esc(initials(th.name || '#'))}</span>
      <b>${unread ? '● ' : ''}${esc(th.name || th.from)}${th.id === myThread && (th.name || '') !== 'You' ? ' (you)' : ''}</b><time>${esc(last.at)}</time><small>${th.via && th.via !== 'SMS' ? `<span class="tvia${th.via === 'Voice call' ? ' voice' : ''}">${th.via === 'Voice call' ? '☎ Call' : 'WhatsApp'}</span> ` : ''}${th.lang && th.lang !== 'en' ? `<span class="tlang" title="Read and answered in ${({ hi: 'Hindi', mr: 'Marathi', gu: 'Gujarati', ta: 'Tamil', bn: 'Bengali', te: 'Telugu' })[th.lang] || th.lang}">${({ hi: 'हिन्दी', mr: 'मराठी', gu: 'ગુજરાતી', ta: 'தமிழ்', bn: 'বাংলা', te: 'తెలుగు' })[th.lang] || th.lang}</span> ` : ''}${th.waiting ? 'Waiting for details · ' : th.incident ? esc(th.incident) + ' · ' : ''}${esc(last.text)}</small></button></li>`;
  }).join('') : '<li class="empty" style="padding:12px">No texts yet. They arrive as the scenario runs, or send one yourself.</li>';
  const th = V.threads.find(t => t.id === selThread);
  if (th) {
    seenMsgs[th.id] = th.msgs.filter(m => m.dir === 'in').length;
    const i = th.incident && inc(th.incident);
    const keep = $('conv').querySelector('.bubbles'), atEnd = !keep || keep.scrollHeight - keep.scrollTop - keep.clientHeight < 40;
    const draft = $('cvText')?.value || '';
    $('conv').innerHTML = `<div class="conv-h"><h2>${esc(th.name || 'Unknown sender')}</h2><span class="muted">${esc(th.from)}</span><span class="grow"></span>
        ${th.waiting ? '<span class="tagi wait">Asked for details</span>' : ''}${i ? `<a class="tagi inc" href="#command" data-open="${esc(i.id)}">${esc(i.id)} · ${esc(i.title)} · ${i.status === 'open' ? 'priority ' + i.score : 'resolved'}</a>` : ''}</div>
      <div class="bubbles">${bubbles(th)}</div>
      <form class="conv-f" id="cvForm" autocomplete="off"><label class="sr" for="cvText">Reply</label><input id="cvText" maxlength="320" placeholder="Reply as the control room"><button type="submit" class="primary">Send</button></form>`;
    $('cvText').value = draft;
    const b = $('conv').querySelector('.bubbles'); if (atEnd) b.scrollTop = b.scrollHeight; else b.scrollTop = keep.scrollTop;
  } else $('conv').innerHTML = '<p class="conv-empty">Pick a conversation on the left.</p>';
  renderPhone();
}
function renderPhone() {
  const th = myThread && V.threads.find(t => t.id === myThread);
  $('pfBody').innerHTML = th ? bubbles(th, true) : '<p class="hint">Write as if you were caught up in the emergency. Try one of the examples below.</p>';
  $('pfBody').scrollTop = $('pfBody').scrollHeight;
  const EX = { hotel: ['we are 5 people stuck in room 712 hotel meridian, door is hot!!', 'old man fainted in the hotel car park, not responding', 'accident on station road near lake lane, bike and car, 2 injured'],
    quake: ['school ke paas building gir gayi, 3 log fase hai', 'my grandmother is injured, we are outside sunrise apartments', 'crack in the market road bridge, cars stuck'],
    flood: ['water entering our house near college road, 3 kids and 2 elders', 'bus stuck in the underpass, water rising fast', 'thank you!'] }[V.key]
    || (/^pune/.test(V.key) ? ['लक्ष्मी रोड और बाजीराव रोड के पास आग, 3 लोग अंदर फंसे हैं', 'कर्वे रोडवर अपघात झाला, २ जण जखमी आहेत', 'smoke on shivaji road, my father cant breathe'] : /^mumbai/.test(V.key) ? ['મિન્ટ રોડ પર બસ અને ટેક્સીનો અકસ્માત, બે લોકો ઘાયલ છે', 'मरीन ड्राइव के पास पानी भर गया, 4 लोग फंसे हैं', 'fire in a shop on kalbadevi road, smoke everywhere'] : /^chennai/.test(V.key) ? ['மூர் சாலையில் கார் மோதியது, 3 பேர் காயமடைந்தனர்', 'எல்லிஸ் சாலையில் ஒரு வீட்டில் தீ பிடித்துள்ளது, புகை அதிகம்', 'water entering houses on pantheon road, 5 of us stuck'] : /^kolkata/.test(V.key) ? ['চৌরঙ্গী রোডে একটা বাড়িতে আগুন লেগেছে, তিনজন ভিতরে আটকে', 'মহাত্মা গান্ধী রোডে লরি উল্টে গেছে, চালক আহত', 'old man fainted near park street'] : /^hyderabad/.test(V.key) ? ['జాంబాగ్ రోడ్డులో లారీ బోల్తా పడింది, ఇద్దరికి గాయాలు', 'సుల్తాన్ బజార్ రోడ్డులో షాపులో మంటలు, ముగ్గురు లోపల చిక్కుకున్నారు', 'smoke from a building on abids road, people on the terrace'] : []);
  const ex = EX.join('|');
  if ($('pfEx').dataset.k !== ex) { $('pfEx').dataset.k = ex; $('pfEx').innerHTML = EX.map(t => `<button type="button" data-ex="${esc(t)}">${esc(t)}</button>`).join(''); }
  if (!$('pfMapBox').hidden) $('pfMap').innerHTML = RSMap.draw(V, { pick: true, place: pfPlace });
}
let myPhone = null;
try { myPhone = localStorage.getItem('rescuesync-phone'); } catch (e) {}
if (!myPhone) { myPhone = '+9190000' + String(Math.floor(10000 + Math.random() * 89999)); try { localStorage.setItem('rescuesync-phone', myPhone); } catch (e) {} }
async function sendMine(text) {
  text = text.trim(); if (!text || !V) return;
  const out = await act('sms', { from: myPhone, name: 'You', text, loc: $('pfLoc').checked && pfPlace ? pfPlace : undefined });
  if (!out) return;
  myThread = out.thread;
  const th = V.threads.find(t => t.id === myThread);
  // a short pause before the reply shows, the way a real control room types
  hold = { thread: myThread, n: (th?.msgs.findLastIndex(m => m.dir === 'in') ?? 0) + 1, until: Date.now() + 1400 };
  renderPhone(); setTimeout(() => { hold = null; if (V && view === 'messages') renderMessages(); }, 1450);
}
$('pfForm').addEventListener('submit', e => { e.preventDefault(); const v = $('pfText').value; $('pfText').value = ''; sendMine(v); });
// speak instead of typing: the browser's speech recognition (Chrome, Edge, Safari) in English, Hindi or Marathi,
// the language of the page picker. The words go through the same reader as a typed text.
{
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  if (SR) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'mic', textContent: '🎤', title: 'Speak your message' });
    b.setAttribute('aria-label', 'Speak your message');
    $('pfForm').insertBefore(b, $('pfForm').querySelector('button[type=submit]'));
    let rec = null;
    b.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = { hi: 'hi-IN', mr: 'mr-IN' }[self.RSI18n ? RSI18n.get() : 'en'] || 'en-IN';
      rec.interimResults = true;
      rec.onresult = e => { $('pfText').value = [...e.results].map(r => r[0].transcript).join(' '); };
      rec.onend = () => { rec = null; b.classList.remove('on'); if ($('pfText').value.trim()) $('pfText').focus(); };
      rec.onerror = e => toast(e.error === 'not-allowed' ? 'Microphone permission was refused.' : 'Could not hear that. Try again or type.');
      b.classList.add('on'); rec.start();
    };
  }
}
$('pfEx').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b) sendMine(b.dataset.ex); });
$('pfLoc').addEventListener('change', e => { $('pfMapBox').hidden = !e.target.checked; if (V) renderPhone(); });
$('pfMap').addEventListener('click', e => {
  const p = RSMap.toMap($('pfMap'), e);
  pfPlace = { x: Math.round(clamp(p.x, 5, 995)), y: Math.round(clamp(p.y, 5, 595)) };
  $('pfLocTxt').textContent = `Your phone is at the cross. Its location is sent with your next text.`;
  renderPhone();
});
$('threads').addEventListener('click', e => { const b = e.target.closest('[data-thread]'); if (b) { selThread = b.dataset.thread; renderMessages(); } });
$('conv').addEventListener('click', e => { const a = e.target.closest('[data-open]'); if (a) { sel = a.dataset.open; selTeam = null; } });
$('conv').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('cvText').value.trim(); if (!v || !selThread) return;
  $('cvText').value = '';
  await act('smsReply', { thread: selThread, text: v });
});

function renderHead() {
  const open = V.incidents.filter(i => i.status === 'open'), crit = open.filter(i => i.score >= 60);
  const top = open.slice().sort((a, b) => b.score - a.score)[0];
  $('clock').textContent = V.clock; $('chipClock').textContent = V.clock;
  $('chipOpen').textContent = `${open.length} open`;
  $('scnName').textContent = `${V.scenario.name} · minute ${V.t}`;
  $('lscale').textContent = V.scenario.city ? 'Real map: OpenStreetMap, Overture Maps' : 'One block ≈ 1 km';
  $('finding').textContent = !open.length ? 'All incidents resolved. Teams are standing down.'
    : `${open.length} open incident${open.length > 1 ? 's' : ''}, ${crit.length || 'none'} critical. Top priority: ${top.title.charAt(0).toLowerCase() + top.title.slice(1)}.`;
  const s = V.stats;
  const stat = [['People at risk', s.atRisk, true], ['Injured waiting', s.injured, true], ['Rescued', s.rescued], ['Treated', s.treated],
    ['Teams available', `${s.free}/${s.teams}`], ['Avg. response', s.avgResponse == null ? '–' : s.avgResponse + ' min']];
  $('stats').innerHTML = stat.map(([l, v, hot]) => `<div class="${hot && +v > 0 ? 'hot' : ''}"><b>${esc(v)}</b><span>${l}</span></div>`).join('');
  $('play').textContent = V.running ? 'Pause' : 'Resume';
  if (document.activeElement !== $('scenario')) $('scenario').value = V.key.replace(/^drill:/, '');
  $('speed').value = V.realtime ? 'real' : V.speed; $('auto').checked = V.auto;
  $('drillBanner').hidden = !(V.drill && V.drill.ended == null);
  if (V.traffic) {
    if (document.activeElement !== $('traffic')) $('traffic').value = V.traffic.mode;
    $('traffic').title = V.traffic.label + '. How traffic slows the routes';
    $('jamBtn').hidden = !V.scenario.city;
    const n = (V.traffic.live || []).filter(l => l.src === 'control room').length;
    $('jamBtn').textContent = n ? `🚗 Jam (${n})` : '🚗 Jam';
  }
  // badges: actions waiting on the command centre, open incidents
  const waiting = V.recs.length;
  for (const b of document.querySelectorAll('[data-badge=command]')) { b.textContent = waiting; b.hidden = !waiting; b.title = `${waiting} recommendation${waiting === 1 ? '' : 's'} waiting`; }
  for (const b of document.querySelectorAll('[data-badge=incidents]')) { b.textContent = open.length; b.hidden = !open.length; }
  const waitingTexts = V.threads.filter(th => th.waiting).length;
  for (const b of document.querySelectorAll('[data-badge=messages]')) { b.textContent = waitingTexts; b.hidden = !waitingTexts; b.title = `${waitingTexts} conversation${waitingTexts === 1 ? '' : 's'} waiting for details`; }
  for (const g of GROUPS) { const d = document.querySelector(`[data-gdot=${g.id}]`); d.hidden = !g.pages.some(id => document.querySelector(`.dd-panel [data-badge=${id}]:not([hidden])`)); }
}

// ---------- incidents ----------
function renderIncidents() {
  const q = $('incSearch').value.trim().toLowerCase();
  const rows = V.incidents.filter(i => incFilter === 'all' || (incFilter === 'open') === (i.status === 'open'))
    .filter(i => !q || (i.id + ' ' + i.title + ' ' + i.typeLabel).toLowerCase().includes(q))
    .sort((a, b) => (a.status === 'open') === (b.status === 'open') ? b.score - a.score : a.status === 'open' ? -1 : 1);
  $('incTable').tBodies[0].innerHTML = rows.length ? rows.map(i => {
    const help = i.status !== 'open' ? (i.closed ? '<b class="vok">✔ Closed, 4 of 4 checks</b>' : `<b class="vwait">Checking, ${RSProof.stage(i)} of 4</b>`) : i.assigned.map(t => esc(t.id)).join(', ') || '<b class="up">None yet</b>';
    return `<tr data-id="${esc(i.id)}">
      <td>${i.status === 'open' ? `<span class="score p-${band(i.score)}">${i.score}</span>${Math.abs(i.delta) >= 3 ? `<span class="delta ${i.delta > 0 ? 'up' : 'down'}">${i.delta > 0 ? '▲' : '▼'}${Math.abs(i.delta)}</span>` : ''}` : '—'}</td>
      <td><b>${esc(i.id)}</b> ${esc(i.title)}<span class="sub">${esc(i.typeLabel)}${i.sources > 1 ? ` · ${i.sources} reports merged` : ''}${i.trend > 0 ? ' · getting worse' : ''}${i.ai ? ' · read by AI, to confirm' : ''}</span></td>
      <td>${i.people}</td><td>${i.injured}</td><td>${i.hazard}%</td><td>${help}</td></tr>`;
  }).join('') : `<tr><td colspan="6" class="muted">No incidents match.</td></tr>`;
  renderMap($('pickMap'), true);
}

// ---------- teams ----------
const LAB = { idle: 'Available', enroute: 'On the way', onsite: 'Working on site' };
function renderTeams() {
  const K = V.kinds;
  $('kinds').innerHTML = Object.keys(K).filter(k => V.teams.some(t => t.kind === k)).map(k => {
    const ts = V.teams.filter(t => t.kind === k), n = s => ts.filter(t => t.status === s).length;
    return `<div class="kind"><span class="muted">${K[k].label} teams</span><br><b>${n('idle')}</b> <span class="muted">of ${ts.length} free</span>
      <div class="kbar">${['idle', 'enroute', 'onsite'].map(s => `<i class="${s[0]}" style="width:${n(s) / ts.length * 100}%"></i>`).join('')}</div>
      <small>${n('enroute')} on the way · ${n('onsite')} on site</small></div>`;
  }).join('');
  $('teamCards').innerHTML = V.teams.map(t => {
    const i = t.target && inc(t.target);
    return `<div class="tcard"><span class="tk ${t.status}">${K[t.kind].short}</span><b>${esc(t.name)}</b><span>${esc(t.id)} · ${K[t.kind].label} · <span class="st-${t.status}">${LAB[t.status]}${t.status === 'enroute' ? `, ${t.eta} min` : ''}</span></span>
      <p>${i ? `${esc(i.id)}: ${esc(i.title)}${t.status === 'enroute' && t.via ? ` · via ${esc(t.via)}` : ''}` : 'Ready to go.'}</p>
      <div class="gps">${t.live ? '<span class="live">● Live phone GPS</span>' : '<span>GPS tracker</span>'}<span>fix <b>${ago(t.gps.ago)}</b></span><span><b>${t.gps.spd}</b> km/h${t.gps.spd ? ' ' + HDG(t.gps.hdg) : ''}</span><span>${esc(t.street || 'off-road')}</span><span><b>${t.km.toFixed(1)}</b> km driven</span></div></div>`;
  }).join('');
  $('hosp').innerHTML = V.hospitals.map(h => `<div><b>${h.beds}</b>beds free at ${esc(h.name)}</div>`).join('');
}

// ---------- scenarios ----------
const SCN_ART = {
  hotel: `<rect width="320" height="130" fill="#1c1a2b"/><ellipse cx="160" cy="40" rx="120" ry="70" fill="#ff8a3d" opacity=".12"/><rect x="120" y="22" width="80" height="108" fill="#3d3547"/>${[0, 1, 2, 3, 4].map(r => [0, 1, 2].map(c => `<rect x="${130 + c * 22}" y="${32 + r * 18}" width="14" height="10" fill="${r < 2 && c > 0 ? '#ff6a2b' : '#f3d58a'}" opacity="${(r + c) % 3 ? 1 : .35}"/>`).join('')).join('')}<path d="M170 22c-4-12 6-16 4-26 8 10 14 14 10 26z" fill="#ffc94a"/><rect y="118" width="320" height="12" fill="#2a2733"/><rect x="30" y="102" width="60" height="18" rx="3" fill="#c8371e"/><rect x="236" y="102" width="50" height="18" rx="3" fill="#f4f1ec"/>`,
  quake: `<rect width="320" height="130" fill="#e9dcc6"/><rect x="40" y="40" width="70" height="80" fill="#8a7c6c"/><path d="M60 40l10 30-8 20 12 30" stroke="#3b332b" stroke-width="3" fill="none"/><path d="M130 70 l60 -12 6 62 h-66z" fill="#a8998a"/><path d="M200 30h70v90h-70z" fill="#7a6e60"/><path d="M215 120l8-20-10-14 16-20" stroke="#3b332b" stroke-width="3" fill="none"/><g fill="#6b6155"><rect x="140" y="108" width="12" height="10" transform="rotate(20 146 113)"/><rect x="160" y="112" width="16" height="8"/><rect x="118" y="114" width="10" height="6"/></g><rect y="120" width="320" height="10" fill="#5a5048"/><path d="M0 125h90l10-5 10 5h210" stroke="#2b2520" stroke-width="2" fill="none"/>`,
  flood: `<rect width="320" height="130" fill="#bcd3dc"/><path d="M60 40l30-22 30 22v40h-60z" fill="#8a6f5a"/><path d="M180 50l30-20 30 20v40h-60z" fill="#7d6a5d"/><g fill="#f4ead8"><circle cx="200" cy="40" r="4"/><circle cx="214" cy="38" r="4"/><circle cx="84" cy="26" r="4"/></g><path d="M0 76 C40 66 80 86 120 76 S200 66 240 78 S300 70 320 76 V130 H0Z" fill="#4f8aa5"/><path d="M0 92 C40 84 80 100 120 92 S200 84 240 94 S300 86 320 92" stroke="#d6eef7" stroke-width="3" fill="none"/><path d="M130 92h40l-6 10h-28z" fill="#f2a63b"/>`,
};
const SCN_TXT = {
  hotel: 'A kitchen fire at 2 AM spreads upwards through a nine-floor hotel. Guests are trapped on balconies and in a smoky stairwell, and the lobby fills with injured people.',
  quake: 'A strong earthquake hits the city centre. An apartment block and a school wall collapse, a gas fire starts in the old market, and an aftershock makes it worse.',
  flood: 'After an upstream dam release, the river floods the east bank. Families are on rooftops, a car is swept off a bridge and a clinic starts taking water. Boats are slow.',
};
const KIND_NAME = { fire: 'Market fire', quake: 'Earthquake', flood: 'Flood' };
const KIND_IC = { fire: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>', quake: '<path d="M3 12h3l2-5 3 10 3-8 2 3h5"/>', flood: '<path d="M3 15c2 0 2-2 4.5-2S10 15 12 15s2.5-2 4.5-2S19 15 21 15M3 19c2 0 2-2 4.5-2S10 19 12 19s2.5-2 4.5-2S19 19 21 19"/><path d="M8 11V7l4-3 4 3v4"/>' };
function fillScenarioSelect() {
  $('scenario').innerHTML = CITY_LIST.map(c => `<optgroup label="${esc(c.name)}, ${esc(c.country)}">${Object.keys(KIND_NAME).map(k => `<option value="${c.key}-${k}">${esc(c.name)}: ${KIND_NAME[k].toLowerCase()}</option>`).join('')}</optgroup>`).join('')
    + '<optgroup label="Practice town"><option value="hotel">Hotel fire, 2:00 AM</option><option value="quake">Earthquake, city centre</option><option value="flood">River flood, east bank</option></optgroup>';
}
fillScenarioSelect();
function renderCities() {
  const cur = SCENARIOS[V.key]?.city;
  $('cityCards').innerHTML = CITY_LIST.map(c => `<article class="ccard${cur === c.key ? ' on' : ''}">
    <img src="cities/${c.key}.jpg" alt="Street map of central ${esc(c.name)}" loading="lazy" width="500" height="300">
    <div class="cc-b"><h3>${esc(c.name)} <span>${esc(c.country)}</span></h3>
    <p class="cc-n"><b>${c.roads.toLocaleString()}</b> road stretches · <b>${c.buildings.toLocaleString()}</b> buildings · <b>${c.hospitals}</b> hospitals · <b>${c.fire + c.police}</b> fire and police stations</p>
    <div class="cc-a">${Object.keys(KIND_NAME).map(k => `<button type="button" class="${V.key === c.key + '-' + k ? 'primary' : ''}" data-run="${c.key}-${k}">${svgI(KIND_IC[k])}${KIND_NAME[k]}</button>`).join('')}</div></div></article>`).join('');
}
function renderScenarios() {
  renderCities();
  $('scnCards').innerHTML = Object.entries(SCENARIOS).filter(([, s]) => !s.city).map(([k, s]) => `<article class="scard${V.key === k ? ' on' : ''}">
    <svg viewBox="0 0 320 130" aria-hidden="true">${SCN_ART[k]}</svg>
    <div class="sb2"><h3>${esc(s.name)}</h3><p>${SCN_TXT[k]}</p><div class="meta"><span>${s.incidents.length} starting incidents</span><span>${s.events.length} scripted updates</span><span>${s.teams.length} teams</span></div></div>
    <div class="sacts"><button type="button" class="${V.key === k ? '' : 'primary'}" data-run="${k}">${V.key === k ? 'Running now: open the map' : 'Run this scenario'}</button><button type="button" data-watch="${k}">Watch in 3D</button></div></article>`).join('');
  const sc = SCENARIOS[V.key], fmt = t => { const m = sc.start + t; return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  $('tlTitle').textContent = `Timeline: ${sc.name}`;
  const items = [{ t: 0, txt: `${sc.incidents.length} first reports arrive: ${sc.incidents.map(i => i.title[0].toLowerCase() + i.title.slice(1)).join('; ')}` },
    ...sc.events.map(e => ({ t: e.t, txt: e.add ? `New report from ${e.add.src.toLowerCase()}: ${e.add.title}` : e.note }))];
  const nx = items.findIndex(e => e.t > V.t);
  $('timeline').innerHTML = items.map((e, n) => `<li class="${e.t <= V.t ? 'done' : n === nx ? 'next' : ''}"><time>${fmt(e.t)}</time>minute ${e.t} · ${esc(e.txt)}</li>`).join('');
}

// ---------- activity ----------
function renderActivity() {
  $('log').innerHTML = V.log.map(e => `<li><time>${esc(e.at)}</time><span class="${e.alert ? 'alert' : ''}">${esc(e.text)}</span></li>`).join('');
  drawChart();
}
function drawChart() {
  const svg = $('chart'), W = svg.clientWidth || 800, H = 300, L = 40, R = 16, T = 14, B = 34;
  if (view !== 'activity') return;
  const pts = hist.length ? hist : [{ t: 0, atRisk: 0, open: 0, free: 0 }];
  const maxT = Math.max(10, pts[pts.length - 1].t), maxY = Math.max(5, ...pts.map(p => Math.max(p.atRisk, p.open, p.free)));
  const niceY = Math.ceil(maxY / 10) * 10 || 10;
  const x = t => L + (W - L - R) * t / maxT, y = v => T + (H - T - B) * (1 - v / niceY);
  let h = '';
  for (let k = 0; k <= 4; k++) { const v = niceY * k / 4; h += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" font-size="12" text-anchor="end" fill="var(--muted)">${v}</text>`; }
  const step = Math.max(5, Math.ceil(maxT / 8 / 5) * 5);
  for (let t = 0; t <= maxT; t += step) h += `<text x="${x(t)}" y="${H - 12}" font-size="12" text-anchor="middle" fill="var(--muted)">${t} min</text>`;
  const line = (k, col) => `<polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => x(p.t) + ',' + y(p[k])).join(' ')}"/>`;
  h += line('free', 'var(--ok)') + line('open', 'var(--ink)') + line('atRisk', 'var(--acc)');
  const last = pts[pts.length - 1];
  h += `<circle cx="${x(last.t)}" cy="${y(last.atRisk)}" r="4" fill="var(--acc)"/><text x="${Math.min(x(last.t) + 8, W - R - 70)}" y="${y(last.atRisk) - 8}" font-size="13" font-weight="700" fill="var(--acc)">${last.atRisk} at risk</text>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = h;
}
const chartRO = new ResizeObserver(() => V && drawChart());
chartRO.observe($('chart'));

// ---------- home ----------
$('steps').innerHTML = [['Collect', 'Reports from calls, texts, field teams, alarms and social media arrive on one live map.'], ['Merge', 'A report close to an open incident of the same kind joins it instead of creating a duplicate.'],
  ['Rank', 'Each incident gets a 0–100 priority from hazard, people at risk, injuries, worsening and waiting time.'], ['Match', 'The free team of the right kind that is quickest by road goes to the highest unmet need. Gaps are flagged.']]
  .map(([b, s]) => `<li><b>${b}</b><span>${s}</span></li>`).join('');

// hotel windows in the hero picture
{
  let w = '';
  for (let f = 0; f < 9; f++) for (let c = 0; c < 6; c++) {
    const x = 238 + c * 29, y = 132 + f * 34.5;
    if (f === 8) continue;
    const fire = (f < 2 && c > 2) || (f === 2 && c === 5) || (f === 7 && c === 5);
    const lit = (f * 7 + c * 3) % 5 > 1;
    w += `<rect x="${x}" y="${y}" width="20" height="17" rx="2" fill="${fire ? '#ff7a2f' : lit ? '#f3d58a' : '#221e2a'}" ${fire ? 'class="win-fire"' : lit ? 'opacity=".9"' : ''}/>`;
  }
  w += '<rect x="298" y="412" width="44" height="34" rx="2" fill="#f3d58a"/><rect x="319" y="412" width="2" height="34" fill="#3d3547"/>';
  document.getElementById('windows').innerHTML = w;
}

function renderHome() {
  const open = V.incidents.filter(i => i.status === 'open'), crit = open.filter(i => i.score >= 60), s = V.stats;
  const r = V.recs.find(x => x.type !== 'gap') || V.recs[0];
  $('hcWhat').textContent = !r ? 'Every need is covered' : r.type === 'gap' ? `No free ${V.kinds[r.kind].label.toLowerCase()} team for ${r.incident}` : `${r.type === 'redirect' ? 'Redirect' : 'Send'} ${r.teamName} → ${r.incident}, ${r.eta} min`;
  $('hcWhy').textContent = r ? `${r.title} · ${V.scenario.name}, ${V.clock}` : `${V.scenario.name}, ${V.clock}`;
  const last = V.log[0];
  const cards = [
    ['command', 'Command centre', open.length, `open incident${open.length === 1 ? '' : 's'}, ${crit.length} critical`, open.length > 0, 'Open the map'],
    ['incidents', 'People at risk', s.atRisk, `${s.injured} injured waiting · ${s.rescued} rescued so far`, s.atRisk > 0, 'See incidents'],
    ['teams', 'Teams free', `${s.free}/${s.teams}`, 'available to send right now', false, 'See teams'],
    ['activity', 'Latest update', last ? last.at : '–', last ? last.text : 'Nothing yet', false, 'See activity'],
  ];
  $('liveCards').innerHTML = cards.map(([id, l, b, p, hot, g]) => `<a class="lcard" href="#${id}"><span class="ll">${l}</span><b class="${hot ? 'hot' : ''}">${esc(b)}</b><p>${esc(p)}</p><span class="go">${g} →</span></a>`).join('');
}

// ---------- how it works ----------
function calc() {
  const H = +$('cH').value, P = +$('cP').value, J = +$('cJ').value, T = +$('cT').value, C = +$('cC').value / 100, W = $('cW').checked;
  $('oH').textContent = H + '%'; $('oP').textContent = P; $('oJ').textContent = J; $('oT').textContent = T; $('oC').textContent = Math.round(C * 100) + '%';
  const fs = [{ label: 'Hazard intensity', pts: H * .35 }, { label: 'People at risk', pts: Math.min(P, 25) * 1.6 }, { label: 'Injured', pts: Math.min(J, 15) * 2.2 },
    { label: 'Getting worse', pts: W ? 12 : 0 }, { label: 'Waiting for help', pts: Math.min(T, 30) * .6 }, { label: 'Already covered', pts: -C * 22 }].map(f => ({ ...f, pts: Math.round(f.pts) }));
  const sc = clamp(Math.round(8 + fs.reduce((s, f) => s + f.pts, 0)), 0, 100);
  $('cScore').textContent = sc;
  $('cBand').textContent = sc >= 60 ? 'Critical: goes to the top of the list' : sc >= 38 ? 'Serious: handled after critical incidents' : 'Lower priority: handled when teams are free';
  $('cBrk').innerHTML = brk(fs, true).replace(/^<div class="brk big">|<\/div>$/g, '');
}
$('calc').addEventListener('input', calc); calc();
$('rules').innerHTML = [['Work out needs', 'Hazard needs its own team kind (fire, rescue or boat). People at risk need rescue, a second team above 10. Injured need medical, a second ambulance above 6.'],
  ['Look ahead 10 minutes', 'A fire nobody is fighting grows. RescueSync predicts the score in 10 minutes and gives growing incidents extra urgency.'],
  ['Best trip first', 'Every free team and every unmet need are paired up. The pair with the highest trip value (urgency ÷ drive time) is sent first, then the next, until no team is free.'],
  ['Travel by road', 'Travel time follows the street grid. Main roads are about 25% faster, the last stretch off the road is slower, and closed roads are avoided. Boats can cross flooded bridges.'],
  ['Redirect only on the way', 'If no team is free, a team still travelling to an incident at least 25 points lower can be redirected. Teams already working on site are never pulled away.'],
  ['Otherwise flag a gap', 'If no team can be found, the coordinator sees a gap so they can ask neighbouring stations for help.']]
  .map(([b, s]) => `<li><b>${b}</b><span>${s}</span></li>`).join('');
function trip() {
  const v = [...document.querySelectorAll('#trip .tp')].map(c => {
    const [u, d] = [...c.querySelectorAll('input')].map(x => { x.previousElementSibling.textContent = x.value; return +x.value; });
    return { c, val: u / (d + 3) };
  });
  const max = Math.max(...v.map(x => x.val)), win = v[0].val >= v[1].val ? 0 : 1;
  v.forEach((x, k) => { x.c.classList.toggle('win', k === win); x.c.querySelector('.tp-bar i').style.width = (x.val / Math.max(max, 1e-9) * 100) + '%';
    x.c.querySelector('.tp-v').textContent = `Trip value ${x.val.toFixed(1)}${k === win ? ' · go here' : ''}`; });
  $('tripPick').textContent = 'Send it to ' + (win ? 'B' : 'A');
}
$('trip').addEventListener('input', trip); trip();
$('arch').innerHTML = [['Coordinator dashboard', 'This website: map, ranked incidents, recommendations, texts and reports'], ['Responder screen', 'Phone page for field teams: route, arrival, job done, head counts and live GPS'],
  ['SMS gateway', 'Texts from the public arrive at /api/sms. Replies go back the same way'], ['Message reader', 'Finds the emergency type, head count and place in everyday English and Hinglish', 1], ['Road router', 'Quickest route on the street grid, around closures', 1],
  ['Node.js server', 'REST API, live updates to every screen by Server-Sent Events, input checks', 1], ['Coordination engine', 'Priority score, duplicate merging and team matching. Also runs offline in the browser', 1],
  ['SQLite database', 'Saves the situation and an audit log of every report, text and dispatch'], ['Report sources', 'Phone calls, text messages, field teams, social media and alarms']]
  .map(([b, s, core]) => `<div class="${core ? 'core' : ''}"><b>${b}</b><span>${s}</span></div>`).join('');

// ---------- results ----------
// headline numbers come from public/results.js (generated from the experiments)
const RS = RESULTS.policies, pctOf = (a, b) => Math.round((1 - a / b) * 100);
const HEAD = { fast: pctOf(RS.smart.criticalResponse, RS.fcfs.criticalResponse), less: pctOf(RS.smart.exposure, RS.fcfs.exposure), us: RS.smart.criticalResponse.toFixed(1), them: RS.fcfs.criticalResponse.toFixed(1) };
document.querySelectorAll('[data-res]').forEach(el => { el.textContent = HEAD[el.dataset.res]; });

// ---------- downloads ----------
const csvCell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };
const FILES = {
  report: { name: 'Situation report', ext: 'html', type: 'text/html', fi: 'HTML', desc: 'A one-page summary to open in any browser, print or save as PDF: open incidents, teams, recommendations and the log.', build: reportHtml },
  incidents: { name: 'Incidents', ext: 'csv', type: 'text/csv', fi: 'CSV', desc: 'Every incident with its priority, type, people at risk, injured, hazard, status and assigned teams. Opens in Excel.',
    build: () => csv([['ID', 'Title', 'Type', 'Status', 'Priority', 'People at risk', 'Injured', 'Hazard %', 'Getting worse', 'Reports merged', 'Reported at', 'Assigned teams', 'Unmet needs'],
      ...V.incidents.map(i => [i.id, i.title, i.typeLabel, i.status, i.status === 'open' ? i.score : '', i.people, i.injured, i.hazard, i.trend > 0 ? 'yes' : 'no', i.sources, i.reportedAt, i.assigned.map(t => t.id).join(' '), i.unmet.map(k => V.kinds[k].label).join(' ')])]) },
  teams: { name: 'Teams', ext: 'csv', type: 'text/csv', fi: 'CSV', desc: 'Each team with its kind, status, assigned incident and travel time.',
    build: () => csv([['ID', 'Name', 'Kind', 'Status', 'Assigned to', 'ETA (min)'], ...V.teams.map(t => [t.id, t.name, V.kinds[t.kind].label, LAB[t.status], t.target || '', t.status === 'enroute' ? t.eta : ''])]) },
  log: { name: 'Situation log', ext: 'csv', type: 'text/csv', fi: 'CSV', desc: 'Every report, dispatch, arrival and change, with its time. Useful as an audit trail.',
    build: () => csv([['Time', 'Event', 'Alert'], ...V.log.slice().reverse().map(e => [e.at, e.text, e.alert ? 'yes' : ''])]) },
  history: { name: 'Activity history', ext: 'csv', type: 'text/csv', fi: 'CSV', desc: 'Minute-by-minute people at risk, open incidents and free teams, the data behind the Activity chart.',
    build: () => csv([['Minute', 'People at risk', 'Open incidents', 'Free teams'], ...hist.map(p => [p.t, p.atRisk, p.open, p.free])]) },
  messages: { name: 'Text messages', ext: 'csv', type: 'text/csv', fi: 'CSV', desc: 'Every text from the public and every reply, with the sender, the time and the incident it was linked to.',
    build: () => csv([['Conversation', 'Sender', 'Number', 'Time', 'Direction', 'Message', 'Incident'], ...V.threads.slice().reverse().flatMap(th => th.msgs.map(m => [th.id, th.name, th.from, m.at, m.dir === 'in' ? 'received' : m.by === 'coordinator' ? 'sent by coordinator' : 'sent automatically', m.text, th.incident || '']))]) },
  radio: { name: 'Radio log', ext: 'csv', type: 'text/csv', fi: 'CSV', desc: 'What each crew called in: dispatch, arrival, progress and all clear.',
    build: () => csv([['Time', 'Team', 'Message'], ...V.radio.slice().reverse().map(r => [r.at, r.team, r.text])]) },
  cap: { name: 'Public alerts (CAP 1.2)', ext: 'xml', type: 'application/atom+xml', fi: 'CAP', desc: 'Every incident as a Common Alerting Protocol alert, the standard used by NDMA SACHET, IPAWS, MeteoAlarm and GDACS, in an Atom feed. Marked as an exercise.',
    build: () => { const pk = V.scenario.city && self.RS_CITIES && self.RS_CITIES[V.scenario.city], now = new Date().toISOString();
      return `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title>RescueSync alerts: ${esc(V.scenario.name)}</title><id>urn:rescuesync:${esc(V.key)}</id><updated>${now}</updated>`
        + V.incidents.map(i => `<entry><id>urn:rescuesync:${esc(V.key)}:${esc(i.id)}</id><title>${esc(i.title)}</title><updated>${now}</updated><content type="application/cap+xml">${RSCap.toCAP(i, { scenario: V.key, ll: pk ? RSCityKit.unproject(pk, i.x, i.y) : null }).replace(/^<\?xml[^>]*>\s*/, '')}</content></entry>`).join('') + '</feed>'; } },
  geojson: { name: 'Map data (GeoJSON)', ext: 'geojson', type: 'application/geo+json', fi: 'GIS', desc: 'Incidents, teams and hospitals with latitude and longitude, for QGIS, ArcGIS, Google Earth or any web map. Real cities only.',
    build: () => { const pk = V.scenario.city && self.RS_CITIES && self.RS_CITIES[V.scenario.city]; if (!pk) return JSON.stringify({ error: 'The practice town has no real coordinates. Run a city scenario first.' }); return JSON.stringify(RSCap.geojson(V, (x, y) => RSCityKit.unproject(pk, x, y)), null, 1); } },
  snapshot: { name: 'Full snapshot', ext: 'json', type: 'application/json', fi: 'JSON', desc: 'The complete current state as data, including every score factor and recommendation.',
    build: () => JSON.stringify({ exportedAt: new Date().toString(), ...V }, null, 2) },
};
function reportHtml() {
  const open = V.incidents.filter(i => i.status === 'open').sort((a, b) => b.score - a.score), s = V.stats;
  const tr = cells => '<tr>' + cells.map(c => `<td>${esc(c)}</td>`).join('') + '</tr>';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>RescueSync situation report</title>
<style>body{font:15px/1.5 Arial,sans-serif;color:#141210;max-width:900px;margin:24px auto;padding:0 20px}h1{font-size:26px;margin:0}h2{font-size:18px;margin:24px 0 6px;border-bottom:2px solid #141210}table{width:100%;border-collapse:collapse;font-size:14px}td,th{border-bottom:1px solid #ccc;padding:5px 6px 5px 0;text-align:left;vertical-align:top}th{color:#555;font-weight:normal}.k{display:flex;flex-wrap:wrap;gap:20px;margin:12px 0}.k b{display:block;font-size:24px;color:#c8371e}.m{color:#555}</style></head><body>
<h1>RescueSync situation report</h1><p class="m">${esc(V.scenario.name)} · scenario time ${esc(V.clock)} (minute ${V.t}) · exported ${esc(new Date().toLocaleString())} · ${mode === 'live' ? 'live server' : 'offline demo, simulated data'}</p>
<div class="k"><div><b>${open.length}</b>open incidents</div><div><b>${s.atRisk}</b>people at risk</div><div><b>${s.injured}</b>injured waiting</div><div><b>${s.rescued}</b>rescued</div><div><b>${s.free}/${s.teams}</b>teams free</div><div><b>${s.avgResponse ?? '–'}</b>avg. response, min</div></div>
<h2>Open incidents, highest priority first</h2><table><tr><th>Priority</th><th>Incident</th><th>At risk</th><th>Injured</th><th>Hazard</th><th>Teams</th></tr>${open.map(i => tr([i.score, `${i.id} ${i.title} (${i.typeLabel})`, i.people, i.injured, i.hazard + '%', i.assigned.map(t => t.name).join(', ') || 'None yet'])).join('') || '<tr><td colspan="6">None</td></tr>'}</table>
<h2>Recommended next actions</h2><table>${V.recs.map(r => tr([r.type === 'gap' ? `No free ${V.kinds[r.kind].label.toLowerCase()} team for ${r.incident}` : `${r.type === 'redirect' ? 'Redirect' : 'Send'} ${r.teamName} to ${r.incident}, ${r.eta} min`, r.title])).join('') || '<tr><td>Every open need is covered.</td></tr>'}</table>
<h2>Teams</h2><table><tr><th>Team</th><th>Kind</th><th>Status</th><th>Assigned to</th></tr>${V.teams.map(t => tr([`${t.id} ${t.name}`, V.kinds[t.kind].label, LAB[t.status] + (t.status === 'enroute' ? `, ${t.eta} min` : ''), t.target || ''])).join('')}</table>
<h2>Situation log</h2><table>${V.log.map(e => tr([e.at, e.text])).join('')}</table>
<p class="m">Generated by RescueSync, an EDI project by CS-C Group 10, VIT Pune.</p></body></html>`;
}
function download(key) {
  if (!V) return;
  const f = FILES[key];
  saveFile(`rescuesync-${key}-${V.key}-${stamp()}.${f.ext}`, f.build(), f.type);
}
// Saving a file. Inside a sandboxed frame (a shared Claude artifact, an embed) browsers silently block downloads,
// so there the file opens in a window instead, with Copy and Open in a new tab.
const framed = (() => { try { return self !== top; } catch (e) { return true; } })();
let fileNow = null;
function saveFile(name, text, type = 'text/plain') {
  fileNow = { name, text, type: type + (/charset/.test(type) ? '' : ';charset=utf-8') };
  if (!framed) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: fileNow.type }));
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(`Saved ${name}`, { always: true });
      return;
    } catch (e) { /* fall through to the window */ }
  }
  $('fileName').textContent = name;
  $('fileSize').textContent = `${text.length < 2048 ? text.length + ' characters' : Math.round(text.length / 1024) + ' KB'}`;
  $('fileText').value = text;
  $('fileNote').textContent = framed ? 'Downloads are blocked inside this embedded page. Copy the text into a new file with this name, open it in a new tab, or open the full website to download.' : 'This browser could not save the file. Copy the text into a new file with this name.';
  $('fileDlg').showModal();
}
function showCopy(text) { saveFile('rescuesync.txt', text); }
$('fileCopy').addEventListener('click', async () => {
  const t = $('fileText');
  try { await navigator.clipboard.writeText(fileNow.text); }
  catch (e) { t.focus(); t.select(); try { document.execCommand('copy'); } catch (e2) {} }
  $('fileCopy').textContent = 'Copied ✓'; setTimeout(() => { $('fileCopy').textContent = 'Copy all'; }, 1800);
});
$('fileOpen').addEventListener('click', () => {
  const html = /html/.test(fileNow.type), url = URL.createObjectURL(new Blob([fileNow.text], { type: html ? fileNow.type : 'text/plain;charset=utf-8' }));
  const w = window.open(url, '_blank', 'noopener');
  if (!w) toast('This page may not open new tabs. Use Copy all instead.', { always: true });
  setTimeout(() => URL.revokeObjectURL(url), 60000);
});
$('fileTry').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([fileNow.text], { type: fileNow.type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileNow.name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
});
$('dlList').innerHTML = Object.entries(FILES).map(([k, f]) => `<div class="dlc"><span class="fi">${f.fi}</span><b>${f.name}</b><p>${f.desc}</p><div class="acts"><button type="button" class="primary" data-dl="${k}">Download</button><button type="button" data-copy="${k}">Show to copy</button></div></div>`).join('')
  + `<div class="dlc"><span class="fi">ZIP</span><b>Source code</b><p>The full project: website, server, engine, tests and the experiment. Run it with Node.js 22 and <code>npm start</code>.</p><p class="muted">Ask the project team, CS-C Group 10 at VIT Pune, for a copy.</p></div>`;
document.addEventListener('click', e => {
  const d = e.target.closest('[data-dl]'); if (d) download(d.dataset.dl);
  const c = e.target.closest('[data-copy]'); if (c && V) { const f = FILES[c.dataset.copy]; saveFile(`rescuesync-${c.dataset.copy}-${V.key}-${stamp()}.${f.ext}`, f.build(), f.type); }
});

// install as an app (Progressive Web App)
let installEvt = null;
const inApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function syncInstall() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $('installBtn').hidden = !installEvt;
  $('installNote').textContent = inApp() ? 'You are already using the installed app.'
    : installEvt ? 'Your browser is ready to install RescueSync.'
    : ios ? 'On iPhone and iPad, use Safari: tap Share, then Add to Home Screen.'
    : location.protocol.startsWith('http') && mode === 'live' ? 'If no install button appears, open your browser menu and choose Install app or Add to Home screen.'
    : 'Installing needs the site served by the RescueSync server (npm start) or another web host. Open it there in Chrome, Edge or Safari.';
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; syncInstall(); });
addEventListener('appinstalled', () => { installEvt = null; toast('RescueSync is installed.', { always: true }); syncInstall(); });
$('installBtn').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; syncInstall(); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

// ---------- render ----------
// alerts from the live feeds that matter to the city being run: a heads-up to prepare, before the calls come
let watchKey = '';
function renderWatch() {
  const w = V.scenario.city && window.RSWorld ? RSWorld.watch(V.scenario.city) : null;
  const key = JSON.stringify(w);
  if (key === watchKey) return; watchKey = key;
  $('watch').hidden = !w || !w.length;
  if (!w || !w.length) return;
  $('watch').innerHTML = `<span class="wh">${svgI('<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>')}Watch</span><ul>${w.map(x => `<li style="--c:${{ red: '#c8261e', orange: '#e07a1f', yellow: '#b8860b' }[x.level] || '#3f8f5f'}">${esc(x.text)}${x.alert && x.alert.km < 150 ? ` <button type="button" data-addalert="${esc(x.alert.id)}">Add to the live map</button>` : ''}${x.drill && x.drill !== V.key ? ` <button type="button" data-drill="${esc(x.drill)}">Run the drill</button>` : ''}</li>`).join('')}</ul><a href="#world">Live alerts</a>`;
}
// an official alert inside the city becomes an incident: crews check the area it names
$('watch').addEventListener('click', e => {
  const b = e.target.closest('[data-addalert]'); if (!b) return;
  const a = RSWorld.alerts().find(x => x.id === b.dataset.addalert), pack = DATA.CITIES[V.scenario.city]; if (!a || !pack) return;
  const p = RSCityKit.project(pack, a.lat, a.lng), inside = p.x > 20 && p.x < 980 && p.y > 20 && p.y < 580;
  act('report', { title: a.kind === 'quake' ? `${a.title} felt: check buildings` : `${a.title}: check the area`, type: a.kind === 'quake' ? 'collapse' : a.kind === 'flood' || a.kind === 'cyclone' ? 'flood' : 'fire',
    x: inside ? Math.round(p.x) : 500, y: inside ? Math.round(p.y) : 300, people: 0, injured: 0, hazard: a.level === 'red' ? 60 : a.level === 'orange' ? 45 : 30, source: `${a.kind === 'quake' ? 'Earthquake' : 'Disaster'} alert (${a.src} feed)` });
  b.disabled = true; b.textContent = 'Added';
});
window.RSApp = {
  runScenario(key) { sel = null; act('scenario', { key }).then(() => go('command')); },
  refreshWatch() { watchKey = ''; if (V && view === 'command') renderWatch(); },
  // for the drill and study pages
  get V() { return V; }, get mode() { return mode; }, get account() { return { id: acct, ...ACC() }; }, act,
  // the map's place names, for the optional AI reader on the Report page (only in the browser engine)
  placeNames: () => mode === 'live' || !local ? [] : local.placeNames(),
  // a team's road route to an incident: drive minutes, distance and the roads it takes (only in the browser engine)
  routeInfo(teamId, incId) {
    if (mode === 'live' || !local) return null;
    try {
      const t = V.teams.find(x => x.id === teamId), pts = local.route(teamId, incId); if (!t) return null;
      let d = 0, x = t.x, y = t.y; const roads = [];
      for (const p of pts) { d += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; if (p.name && roads[roads.length - 1] !== p.name && !roads.includes(p.name)) roads.push(p.name); }
      return { eta: local.etaOf(teamId, incId), km: d * 5 / 1000, roads };
    } catch (e) { return null; }
  }, loadCity, DATA, CITY_LIST, esc, toast, showCopy, saveFile, framed, go,
};

// the two questions, answered on the home page with the live simulation's numbers
function renderQuestions() {
  if (!$('homeHeard').firstChild) { $('homeHeard').innerHTML = RSProof.homeHeard(); $('homeDone').innerHTML = RSProof.homeDone(); }
  const reports = V.incidents.reduce((a, i) => a + (i.heard?.length || 1), 0), closed = V.incidents.filter(i => i.closed).length;
  $('homeHeardLive').innerHTML = `Right now in ${esc(V.scenario.cityName || 'the practice town')}: <b>${reports}</b> reports from <b>${new Set(V.incidents.flatMap(i => (i.heard || [i.src]).map(s => RSProof.channel(s).id))).size}</b> channels, joined into <b>${V.incidents.length}</b> incidents. <a href="#command">See them live</a>`;
  $('homeDoneLive').innerHTML = `Right now: <b>${closed}</b> of ${V.incidents.length} incidents closed and verified, <b>${V.incidents.filter(i => i.status !== 'open' && !i.closed).length}</b> being checked. <a href="#incidents">See each check</a>`;
}
function render() {
  renderHead(); renderHome();
  if (view === 'command') { drawLive(); renderDetail(); renderRecs(); renderSide(); $('qstrip').innerHTML = RSProof.strip(V); renderWatch(); }
  if (view === 'home') renderQuestions();
  if (view === 'messages') renderMessages();
  if (view === 'incidents') renderIncidents();
  if (view === 'teams') renderTeams();
  if (view === 'scenarios') renderScenarios();
  if (view === 'activity') renderActivity();
  if (view === 'downloads') syncInstall();
  if (view === 'report') self.RSReport?.update(V);
  if (view === 'provider') self.RSProvider?.update(V);
}

// ---------- events ----------
RSMap.interactive($('map'), e => {
  if (!V) return;
  const g = e.target.closest('.inc'), tm = e.target.closest('.tm');
  sel = g ? g.dataset.id : null; selTeam = !g && tm ? tm.dataset.team : null;
  render();
});
$('detail').addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { selTeam = null; sel = null; render(); }
  const f = e.target.closest('[data-flood]');
  if (f) { f.disabled = true; act('floodRoads', { id: f.dataset.flood, on: f.dataset.on === '1' }).then(out => { if (out && out.closed === 0 && f.dataset.on === '1') toast('No road there is deep enough under water to close.'); }); }
});
RSMap.interactive($('pickMap'), e => {
  if (!V) return;
  const p = RSMap.toMap($('pickMap'), e);
  place = { x: Math.round(clamp(p.x, 10, 990)), y: Math.round(clamp(p.y, 10, 590)) };
  $('rLoc').textContent = `Location set on the map (${place.x}, ${place.y}). Click again to move it.`;
  $('rLoc').classList.add('set');
  renderMap($('pickMap'), true);
});
$('incTable').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) { sel = tr.dataset.id; go('command'); } });
document.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; incFilter = b.dataset.f; for (const x of e.currentTarget.children) x.classList.toggle('on', x === b); renderIncidents(); });
$('incSearch').addEventListener('input', () => V && renderIncidents());
$('rHazard').addEventListener('input', e => $('rHazOut').textContent = e.target.value + '%');
$('recs').addEventListener('click', e => { const b = e.target.closest('[data-team]'); if (b) act('dispatch', { teamId: b.dataset.team, incidentId: b.dataset.inc }); });
$('approveAll').addEventListener('click', () => act('dispatchAll'));
$('play').addEventListener('click', () => V && act('control', { running: !V.running }));
$('speed').addEventListener('change', e => act('control', { speed: e.target.value === 'real' ? 'real' : +e.target.value }));
$('auto').addEventListener('change', e => act('control', { auto: e.target.checked }));
$('traffic').addEventListener('change', e => act('traffic', { mode: e.target.value }));
// report a jam: the longest named main roads of the city, slowed roads first
$('jamBtn').addEventListener('click', () => {
  const pack = V && V.scenario.city && self.RS_CITIES[V.scenario.city];
  if (!pack) return;
  const len = new Map();
  for (const [cl, ni, , p] of pack.roads) if (ni >= 0 && cl <= 3) { let d = 0; for (let k = 2; k < p.length; k += 2) d += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); len.set(pack.names[ni], (len.get(pack.names[ni]) || 0) + d); }
  const live = new Map((V.traffic.live || []).map(l => [l.road, l]));
  const names = [...len].sort((a, b) => (live.has(b[0]) - live.has(a[0])) || b[1] - a[1]).slice(0, 40).map(x => x[0]);
  $('jamRoad').innerHTML = names.map(n => `<option value="${esc(n)}">${esc(n)}${live.has(n) ? ` (now ${Math.round(live.get(n).ratio * 100)}%)` : ''}</option>`).join('');
  $('jamNow').textContent = V.traffic.label + '.';
  $('jamList').textContent = live.size ? 'Slowed now: ' + [...live.values()].map(l => `${l.road} ${Math.round(l.ratio * 100)}%`).join(', ') + '.' : '';
  $('jamDlg').showModal();
});
$('jamDlg').addEventListener('close', () => {
  const v = $('jamDlg').returnValue, road = $('jamRoad').value;
  if (!v || !road) return;
  act('traffic', v === 'clear' ? { road, clear: true } : { road, ratio: +v });
});
$('scenario').addEventListener('change', e => { sel = null; act('scenario', { key: e.target.value }); });
$('reset').addEventListener('click', () => { sel = null; act('scenario', { key: V.key }); });
$('cityCards').addEventListener('click', e => { const b = e.target.closest('[data-run]'); if (!b) return; if (b.dataset.run !== V.key) { sel = null; act('scenario', { key: b.dataset.run }); } go('command'); });
$('scnCards').addEventListener('click', e => { const w = e.target.closest('[data-watch]'); if (w) return window.RSSim?.open(w.dataset.watch); const b = e.target.closest('[data-run]'); if (!b) return; if (b.dataset.run !== V.key) { sel = null; act('scenario', { key: b.dataset.run }); } go('command'); });
$('statusChip').addEventListener('click', () => go(allowed('command') ? 'command' : ACC().start));
// ---------- demo accounts ----------
function pickAccount() {
  $('acctList').innerHTML = Object.entries(ACCOUNTS).map(([k, a]) => `<button type="button" class="acct-card${k === acct ? ' on' : ''}" data-acct="${k}" aria-pressed="${k === acct}">
    <i aria-hidden="true">${a.icon}</i><span><b>${esc(a.name)}</b><small>${esc(a.who)}</small><span>${esc(a.does)}</span></span></button>`).join('');
  $('acctDlg').showModal();
}
$('acctBtn').addEventListener('click', pickAccount);
$('acctList').addEventListener('click', e => {
  const b = e.target.closest('[data-acct]'); if (!b) return;
  acct = b.dataset.acct;
  try { localStorage.setItem('rescuesync-acct', acct); } catch (x) {}
  $('acctDlg').close(); buildNav(); closeDD();
  self.RSProvider?.reset?.();
  toast(`Signed in as ${ACC().name} (demo account)`, { always: true });
  if (location.hash === '#' + ACC().start) route(); else location.hash = ACC().start;
});
$('report').addEventListener('submit', async e => {
  e.preventDefault();
  const p = place || { x: 500, y: 300 };
  const out = await act('report', { title: $('rTitle').value.trim(), type: $('rType').value, x: p.x, y: p.y,
    people: +$('rPeople').value || 0, injured: +$('rInjured').value || 0, hazard: +$('rHazard').value, source: $('rSource').value });
  if (!out) return;
  sel = out.id; place = null;
  known?.ids.add(out.id);
  e.target.reset(); $('rHazOut').textContent = '50%';
  $('rLoc').textContent = 'Location: click the map to place the report.'; $('rLoc').classList.remove('set');
  toast(out.merged ? `Merged into existing incident ${out.id}.` : `Created incident ${out.id}.`, { always: true, action: 'View on map', onAction: () => go('command') });
  if (V) render();
});

// ---------- guided tour ----------
const TOUR = [
  ['home', '.hero-text', 'Welcome to RescueSync', 'A smart emergency coordination platform. It decides where help should go first when many emergencies happen at once. This tour takes about a minute.'],
  ['home', '#heroCard', 'Always the next best move', 'This card shows the top recommendation right now, live from the simulation running in the background.'],
  ['home', '#nav', 'The menus', 'Pages are grouped into three menus: Live operations, Explore and Project. On a phone, the menu button at the top right lists them all.'],
  ['sim', '#stage', 'Watch it in 3D', 'This page tells each scenario step by step in 3D: hotel fire, earthquake and flood. Scroll to move through it, or press Play.'],
  ['command', '.mapbox', 'The live incident map', 'Pins are incidents, coloured by priority. Badges are teams driving along real roads, with their GPS trails. Striped blocks are closed roads. Click a pin or a team for details.'],
  ['command', '.side', 'Send help here next', 'Recommendations in priority order: approve one, or approve all. The other tabs hold texts from the public and the crews\' radio calls.'],
  ['messages', '.msgs', 'Texts from the public', 'Each message is read for the emergency, head count and place, then merged with what is already known. Try sending one from the phone on the right.'],
  ['command', '#simbar', 'Control the simulation', 'Switch scenario, pause, change speed, or turn on auto-dispatch to let RescueSync approve its own recommendations.'],
  ['incidents', '#report', 'Report an emergency', 'Log a new report and click the map to place it. Reports next to a similar incident are merged instead of duplicated.'],
  ['teams', '#kinds', 'Teams and resources', 'See at a glance how many fire, rescue, medical and boat teams are free, on the way or working.'],
  ['scenarios', '#scnCards', 'Three emergencies to try', 'A hotel fire, an earthquake and a flood, each with scripted updates. The timeline shows what is coming next.'],
  ['how', '.calc', 'Try the priority score', 'Move the sliders to see exactly how the score is built. Nothing is a black box.'],
  ['downloads', '#dlList', 'Downloads', 'Install RescueSync as an app, and save a situation report or data files for your records.'],
  ['race', '#raceBoard', 'Race RescueSync yourself', 'Pick a disaster and play against RescueSync on two maps side by side, or watch it race a simple rule. Fewer people waiting wins.'],
  ['results', '#rwins', 'Does it work?', `Over 200 simulated emergencies RescueSync reached critical incidents ${HEAD.fast}% sooner than first-come-first-served. Try the Race page to see it for yourself. That is the end of the tour.`],
];
let tourOn = false, tourAt = 0, tourEl = null;
function tourShow() {
  const [pg, q, t, txt] = TOUR[tourAt];
  tourEl?.classList.remove('tour-hi');
  if (view !== pg) go(pg);
  requestAnimationFrame(() => {
    tourEl = document.querySelector(q);
    if (tourEl && !tourEl.offsetParent && q === '#nav') tourEl = $('menuBtn');   // on a phone the menus sit behind the menu button
    if (tourEl && !tourEl.closest('.top')) { tourEl.classList.add('tour-hi'); tourEl.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }
    else if (tourEl) { tourEl.classList.add('tour-hi'); scrollTo({ top: 0 }); }
  });
  $('tourN').textContent = `Tour · ${tourAt + 1} of ${TOUR.length}`;
  $('tourTitle').textContent = t; $('tourText').textContent = txt;
  $('tourBack').disabled = tourAt === 0;
  $('tourNext').textContent = tourAt === TOUR.length - 1 ? 'Finish' : 'Next';
}
function startTour() { closeDrawer(); tourOn = true; tourAt = 0; $('tour').hidden = false; tourShow(); $('tourNext').focus(); }
function endTour() { tourOn = false; tourEl?.classList.remove('tour-hi'); $('tour').hidden = true; try { localStorage.setItem('rescuesync-toured', '1'); } catch (e) {} }
$('tourNext').addEventListener('click', () => { if (tourAt === TOUR.length - 1) return endTour(); tourAt++; tourShow(); });
$('tourBack').addEventListener('click', () => { if (tourAt) { tourAt--; tourShow(); } });
$('tourSkip').addEventListener('click', endTour);
for (const id of ['heroTour', 'drawerTour']) $(id)?.addEventListener('click', startTour);

// ---------- boot ----------
route();
(async () => {
  const live = location.protocol.startsWith('http') && await fetch('/api/health', { signal: AbortSignal.timeout(1500) }).then(r => r.ok ? r.json() : null).then(j => j?.ok === true).catch(() => false);
  live ? goLive() : goOffline();
})();
}
