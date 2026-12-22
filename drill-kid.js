// Practice drill on the Mock drill page, made to be understood by anyone, even a ten-year-old:
// 1. pick a city on the map of India, 2. the map flies into that city's real street map, 3. tap a spot and pick
// what happens there, 4. watch each step of the rescue, explained in plain words, and help at the key moments.
// Uses window.RSApp (app.js), RSMap (map.js), RSDrill (drill.js), RSCityKit (citykit.js) and RS_INDIA (india.js).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('kdStage') || !self.RSDrill || !self.RSApp || !self.RSMap) return;
  const D = self.RSDrill, A = self.RSApp, { act, loadCity, DATA, CITY_LIST, esc, toast } = A;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LOCAL_NAME = { pune: 'पुणे', mumbai: 'मुंबई', delhi: 'दिल्ली', bengaluru: 'ಬೆಂಗಳೂರು', chennai: 'சென்னை', kolkata: 'কলকাতা', hyderabad: 'హైదరాబాద్', kathmandu: 'काठमाडौँ', istanbul: 'İstanbul' };
  // label side on the India map, so close cities (Mumbai and Pune) don't overlap
  const LEFT = new Set(['mumbai', 'bengaluru']);
  // pretend people who send the texts, and an icon for each kind of team
  const FOLK = ['Riya', 'Arjun', 'Meera', 'Kabir', 'Sara', 'Dev', 'Anu', 'Ravi'];
  const TEAM_ICON = { fire: '🚒', rescue: '🦺', medical: '🚑', boat: '🚤' };
  const TEAM_WORD = { fire: 'fire engine', rescue: 'rescue squad', medical: 'ambulance', boat: 'rescue boat' };
  let V = null, city = null, mine = [], sel = -1, place = null, lastKey = '', busy = false, starting = false;

  // ---------- 1. the map of India ----------
  const I = self.RS_INDIA;
  const proj = (lat, lng) => [(lng - I.lng0) * I.cx * I.k, (I.lat1 - lat) * I.k];
  const inFrame = c => { const [x, y] = proj(c.center[0], c.center[1]); return x > 0 && x < I.w && y > 0 && y < I.h; };
  function drawIndia() {
    const dots = CITY_LIST.filter(inFrame).map(c => {
      const [x, y] = proj(c.center[0], c.center[1]), left = LEFT.has(c.key), abroad = c.country !== 'India';
      return `<g class="kd-dot${abroad ? ' abroad' : ''}" data-city="${esc(c.key)}" tabindex="0" role="button" aria-label="${esc(c.name)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        <circle class="kd-ring" r="9"/><circle class="kd-core" r="6"/><circle class="kd-hit" r="16"/>
        <text x="${left ? -13 : 13}" y="5" text-anchor="${left ? 'end' : 'start'}">${esc(c.name)}</text></g>`;
    }).join('');
    $('kdIndia').setAttribute('viewBox', `0 0 ${I.w} ${I.h}`);
    $('kdIndia').innerHTML = `<rect width="${I.w}" height="${I.h}" class="kd-sea"/><path class="kd-land" d="${I.land}"/>
      <text class="kd-water" x="${proj(15, 66.5)[0]}" y="${proj(15, 66.5)[1]}">Arabian Sea</text>
      <text class="kd-water" x="${proj(15.5, 86)[0]}" y="${proj(15.5, 86)[1]}">Bay of Bengal</text>
      <text class="kd-water" x="${proj(6.5, 74.5)[0]}" y="${proj(6.5, 74.5)[1]}">Indian Ocean</text>
      <text class="kd-hills" x="${proj(32.6, 79.5)[0]}" y="${proj(32.6, 79.5)[1]}">⛰ Himalayas ⛰</text>
      <text class="kd-country" x="${proj(22.5, 78.5)[0]}" y="${proj(22.5, 78.5)[1]}">INDIA</text>${dots}`;
    const btn = c => `<button type="button" class="kd-cbtn" data-city="${esc(c.key)}"><img src="cities/${esc(c.key)}.jpg" alt="" loading="lazy" width="96" height="58"><b>${esc(c.name)}</b><span lang="und">${esc(LOCAL_NAME[c.key] || '')}</span></button>`;
    $('kdCities').innerHTML = CITY_LIST.filter(c => c.country === 'India').map(btn).join('');
    $('kdAbroad').innerHTML = CITY_LIST.filter(c => c.country !== 'India').map(c => btn(c).replace('</b>', `</b><small>${esc(c.country)}</small>`)).join('');
  }
  drawIndia();
  const pickFrom = e => { const g = e.target.closest('[data-city]'); if (g) pick(g.dataset.city, g); };
  $('kdIndia').addEventListener('click', pickFrom);
  $('kdIndia').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFrom(e); } });
  $('kdCities').addEventListener('click', pickFrom);
  $('kdAbroad').addEventListener('click', pickFrom);

  // ---------- 2. fly into the city ----------
  async function pick(key, from) {
    if (starting) return;
    const c = CITY_LIST.find(x => x.key === key); if (!c) return;
    if (A.mode === 'live' && A.V && A.V.incidents.some(i => i.status === 'open') && !A.V.drill
      && !confirm('This website is connected to a live server. Starting a practice drill clears the current scenario for everyone watching. Go ahead?')) return;
    starting = true;
    const svg = $('kdIndia'), still = reduce();
    // zoom the map of India into the city's dot (or its middle, for a city that is not on it)
    const [x, y] = inFrame(c) ? proj(c.center[0], c.center[1]) : [I.w / 2, I.h / 2];
    svg.style.transformOrigin = `${(x / I.w * 100).toFixed(1)}% ${(y / I.h * 100).toFixed(1)}%`;
    if (!still) svg.classList.add('kd-zoom');
    $('kdTip').textContent = `Flying to ${c.name}…`;
    const t0 = performance.now();
    try {
      await loadCity(key);
      const now = new Date();
      await act('drill', { action: 'start', key: `${key}-fire`, name: `Practice drill: ${c.name}`, start: now.getHours() * 60 + now.getMinutes(), realtime: false });
      await act('control', { running: false, speed: 2 });
    } catch (e) { toast(e.message, { alert: true, always: true }); }
    const wait = still ? 0 : Math.max(0, 850 - (performance.now() - t0));
    setTimeout(() => {
      city = key; mine = []; sel = -1; place = null; lastKey = '';
      $('kdCityName').textContent = `${c.name}${c.country !== 'India' ? ', ' + c.country : ''}`;
      $('kdPick').hidden = true; $('kdCity').hidden = false; hideKinds(); mark(null);
      const box = $('kdCity'); box.classList.remove('kd-enter'); void box.offsetWidth; if (!still) box.classList.add('kd-enter');
      svg.classList.remove('kd-zoom'); $('kdTip').textContent = '👆 Tap a red dot to go to that city';
      starting = false;
      update(A.V);
      $('kdStage').scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }, wait);
  }
  $('kdBack').addEventListener('click', () => {
    city = null; $('kdCity').hidden = true; $('kdPick').hidden = false; hideKinds();
    if (A.V && A.V.running && A.V.drill) act('control', { running: false });
    steps();
  });

  // ---------- 3. tap a spot, pick what happens ----------
  const live = RSMap.live($('kdMap'));
  RSMap.interactive($('kdMap'), e => {
    if (!city || !V) return;
    const p = RSMap.toMap($('kdMap'), e);
    if (p.x < 5 || p.x > 995 || p.y < 5 || p.y > 595) return;
    place = { x: Math.round(p.x), y: Math.round(p.y) };
    mark(place);
    const st = DATA.CITIES[city] && self.RSCityKit ? D.nearestStreet(RSCityKit.streets(DATA.CITIES[city]), place) : null;
    place.street = st && st.d < 60 ? st.name : null;
    $('kdWhere').textContent = place.street ? `near ${place.street}` : '';
    const box = $('kdMapBox').getBoundingClientRect(), k = $('kdKinds');
    k.hidden = false;
    const w = k.offsetWidth, h = k.offsetHeight;
    k.style.left = Math.max(8, Math.min(box.width - w - 8, e.clientX - box.left - w / 2)) + 'px';
    k.style.top = Math.max(8, Math.min(box.height - h - 8, e.clientY - box.top + 24)) + 'px';
    k.querySelector('button').focus({ preventScroll: true });
    steps();
  });
  $('kdKbtns').innerHTML = D.KINDS.map(K => `<button type="button" data-kind="${K.k}"><i aria-hidden="true">${K.icon}</i>${esc(K.label)}</button>`).join('');
  function hideKinds() { $('kdKinds').hidden = true; steps(); }
  $('kdKclose').addEventListener('click', () => { hideKinds(); mark(null); place = null; });
  function mark(p) {
    let g = $('kdMark');
    if (!p) { if (g) g.remove(); return; }
    if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'kdMark'; $('kdMap').append(g); }
    g.innerHTML = `<circle class="kd-mk-ring" cx="${p.x}" cy="${p.y}" r="22"/><path d="M${p.x} ${p.y}l-11 -24a12 12 0 1 1 22 0z" fill="#c8371e" stroke="#fff" stroke-width="2.5"/><circle cx="${p.x}" cy="${p.y - 30}" r="4.5" fill="#fff"/>`;
  }
  $('kdKbtns').addEventListener('click', async e => {
    const b = e.target.closest('[data-kind]'); if (!b || !place || busy) return;
    busy = true;
    const K = D.KINDS.find(x => x.k === b.dataset.kind), n = mine.length + 1;
    const phone = '+91900000' + String(1000 + n), text = D.textFor(K.k, place.street), who = FOLK[(n - 1) % FOLK.length];
    const spot = place; hideKinds();
    try {
      const r = await act('sms', { from: phone, text, name: who, loc: { x: spot.x, y: spot.y } });
      // the server answers with the engine's result; find the conversation by phone if it did not say
      const th = r && r.thread ? r.thread : (A.V.threads.find(t => t.name === who) || {}).id;
      const inc = r && r.incident ? r.incident : (A.V.threads.find(t => t.id === th) || {}).incident;
      mine.push({ n, who, kind: K.k, icon: K.icon, label: K.label, phone, text, street: spot.street, thread: th || null, inc: inc || null, merged: !!(r && r.merged) });
      sel = mine.length - 1;
      mark(null); place = null;
      if (A.V && !A.V.running) await act('control', { running: true });
    } finally { busy = false; }
    lastKey = ''; update(A.V);
  });

  // ---------- 4. the story of each emergency ----------
  const fmtMin = m => m == null ? '–' : m === 1 ? '1 minute' : m + ' minutes';
  function story() {
    if (!V || !city) return '';
    if (!mine.length) return `<div class="kd-intro"><h2>How it works</h2>
      <p>When something bad happens, people text for help. RescueSync reads every text, puts it on the map, and helps the control room send the right team, fast.</p>
      <p class="kd-big">📍 Tap anywhere on the map to start.</p>
      <p class="muted">You can try a fire, a flood, a building that fell, a road accident or someone who fainted. Everything here is pretend, on the real streets of ${esc(V.scenario.cityName || '')}.</p>
      <p class="kd-safe">☎️ In a real emergency in India, call <b>112</b>. Never call it for practice: this drill only pretends.</p></div>`;
    const me = mine[sel];
    // refresh the incident id: the text may have been read after the first answer (live server)
    if (!me.inc && me.thread) { const th = V.threads.find(t => t.id === me.thread); if (th && th.incident) me.inc = th.incident; }
    const S = D.story(V, me.inc, me.thread);
    const chips = mine.map((m, k) => {
      const i = m.inc && V.incidents.find(x => x.id === m.inc), st = !i ? 'wait' : i.closed ? 'done' : i.status === 'open' ? 'open' : 'check';
      return `<button type="button" class="kd-chip ${st}${k === sel ? ' on' : ''}" data-sel="${k}" aria-pressed="${k === sel}">${m.icon} ${esc(m.label)}${i ? ` <span class="kd-chip-id">${esc(i.id)}</span>` : ''}${st === 'done' ? ' ✓' : ''}</button>`;
    }).join('');
    const th = me.thread && V.threads.find(t => t.id === me.thread);
    const bubbles = th ? th.msgs.slice(-3).map(m => `<div class="kd-bub ${m.dir}"><small>${m.dir === 'in' ? `📱 ${esc(me.who)} (pretend)` : '🛟 RescueSync'} · ${esc(m.at)}</small>${esc(m.text)}</div>`).join('') : '';
    const open = V.incidents.filter(i => i.status === 'open');
    const two = open.length > 1 ? (() => {
      const top = open.slice().sort((a, b) => b.score - a.score)[0];
      return `<p class="kd-note">🧩 <b>${open.length} emergencies at once!</b> RescueSync helps the most urgent first. Right now that is <b>${esc(top.id)}</b> (urgency ${top.score}), because ${top.people > 0 ? `${top.people} people are at risk there` : 'it is the most dangerous'}.</p>`;
    })() : '';
    const i = S.incident, rec = S.rec;
    const action = (k) => {
      if (k === 'team' || ((k === 'drive' || k === 'help') && rec)) {
        if (rec) return `<div class="kd-act">${k === 'team' ? '' : `<p class="kd-eta">➕ RescueSync wants one more team here${rec.kind === 'medical' ? ' for the people who are hurt' : ''}.</p>`}
          <button type="button" class="primary kd-go" data-send="${esc(rec.team)}|${esc(rec.incident)}">${TEAM_ICON[rec.kind] || '🚒'} Send ${esc(rec.teamName)}</button>
          <p class="kd-why"><b>Why this team?</b> It is a ${TEAM_WORD[rec.kind] || 'team'}, the right kind for this, and it is the free one that can get there fastest${rec.eta != null ? `: about ${fmtMin(rec.eta)} away` : ''}.</p>
          <details class="kd-more"><summary>The computer's reasons</summary><p>${esc(rec.why || '')}</p></details>
          <label class="tog kd-auto"><input type="checkbox" data-auto ${V.auto ? 'checked' : ''}> Let RescueSync send teams by itself</label></div>`;
        if (k === 'team') return `<div class="kd-act"><p class="kd-why">⏳ The right teams are all busy. RescueSync will send the first one that becomes free.</p></div>`;
      }
      if (k === 'drive' && S.teams.length) return `<div class="kd-act">${S.teams.map(t => `<p class="kd-eta">${t.status === 'enroute' ? `🛣️ <b>${esc(t.name)}</b> is on the way: about <b>${fmtMin(t.eta)}</b> to go.` : `📍 <b>${esc(t.name)}</b> is there.`}</p>`).join('')}</div>`;
      if (k === 'help' && i) return `<div class="kd-act"><p class="kd-eta">🧯 Working on it… ${i.people ? `${i.people} still to get out.` : ''} ${i.injured ? `${i.injured} hurt.` : ''}</p></div>`;
      if (k === 'safe') {
        const rep = (i.checks || []).find(c => c.k === 'reporter') || {}, hosp = (i.checks || []).find(c => c.k === 'hospital') || {};
        let h = '';
        if (!hosp.ok) h += `<p class="kd-eta">🏥 ${esc(hosp.text || 'Waiting for the hospital')}${V.realHospitals ? ' (the hospital desk confirms on its own screen)' : ''}.</p>`;
        if (/Asked/.test(rep.text || '') && !rep.ok) h += `<p class="kd-eta">📱 RescueSync texted the person: “Are you safe now?” <b>You answer for them:</b></p>
          <div class="kd-yn"><button type="button" class="primary" data-reply="yes">👍 Yes, we are safe</button><button type="button" data-reply="no">🙋 No, we still need help</button></div>`;
        else if (!rep.ok) h += `<p class="kd-eta">📱 ${esc(rep.text || '')}</p>`;
        return `<div class="kd-act">${h}</div>`;
      }
      return '';
    };
    const list = S.steps.map((s, k) => {
      const cls = s.ok ? 'done' : k === S.current ? 'now' : 'later';
      return `<li class="${cls}"><span class="kd-si" aria-hidden="true">${s.ok ? '✓' : s.icon}</span><div><b>${esc(s.title)}</b>${cls === 'now' ? `<p>${esc(s.say)}</p>${i ? action(s.k) : (S.asked ? '<p class="kd-eta">❓ RescueSync asked the person where they are.</p>' : '')}` : ''}</div></li>`;
    }).join('');
    const end = i && i.closed ? `<div class="kd-done"><p class="kd-party" aria-hidden="true">🎉</p><h3>All safe! The emergency is over.</h3>
        <ul><li>Help arrived <b>${fmtMin(S.times.arrived - S.times.reported)}</b> after the text.</li><li>It was checked and closed <b>${fmtMin(S.times.closed - S.times.reported)}</b> after the text.</li></ul>
        <div class="acts"><button type="button" class="primary" data-kd="again">📍 Add another emergency</button><button type="button" data-kd="cities">🗺️ Pick another city</button><button type="button" data-kd="report">📄 Get the drill report</button></div></div>` : '';
    return `<div class="kd-chips">${chips}<span class="kd-add">📍 Tap the map to add another</span></div>${two}
      <div class="kd-msgs">${bubbles}</div>
      <ol class="kd-tl">${list}</ol>${end}`;
  }
  $('kdStory').addEventListener('click', async e => {
    const s = e.target.closest('[data-sel]'); if (s) { sel = +s.dataset.sel; lastKey = ''; update(A.V); return; }
    const go = e.target.closest('[data-send]');
    if (go) { const [teamId, incidentId] = go.dataset.send.split('|'); go.disabled = true; await act('dispatch', { teamId, incidentId }); return; }
    const r = e.target.closest('[data-reply]');
    if (r) { const me = mine[sel]; r.disabled = true; await act('sms', { from: me.phone, text: r.dataset.reply === 'yes' ? 'DRILL. Yes we are safe now, thank you' : 'DRILL. No, we still need help here' }); return; }
    const k = e.target.closest('[data-kd]'); if (!k) return;
    if (k.dataset.kd === 'again') { $('kdHint').classList.remove('kd-flash'); void $('kdHint').offsetWidth; $('kdHint').classList.add('kd-flash'); $('kdMapBox').scrollIntoView({ block: 'center', behavior: reduce() ? 'auto' : 'smooth' }); }
    if (k.dataset.kd === 'cities') $('kdBack').click();
    if (k.dataset.kd === 'report' && A.V) A.saveFile(`practice-drill-${city}-${new Date().toISOString().slice(0, 10)}.md`, D.markdown(D.report(A.V, null)), 'text/markdown');
  });
  $('kdStory').addEventListener('change', e => { if (e.target.matches('[data-auto]')) act('control', { auto: e.target.checked }); });
  $('kdPause').addEventListener('click', () => A.V && act('control', { running: !A.V.running }));
  $('kdSpeed').addEventListener('click', () => A.V && act('control', { speed: A.V.speed >= 4 ? 2 : 4 }));

  // which of the four big steps we are on
  function steps() {
    const n = !city ? 1 : !$('kdKinds').hidden ? 3 : mine.length ? 4 : 2;
    for (const li of $('kdSteps').children) { const s = +li.dataset.s; li.className = s < n ? 'done' : s === n ? 'now' : ''; }
  }

  function update(v) {
    if (!v) return;
    V = v; steps();
    if (!city) return;
    // somebody started another scenario: back to the city picker
    if (!V.drill || V.scenario.city !== city) { if (!starting) { city = null; $('kdCity').hidden = true; $('kdPick').hidden = false; steps(); } return; }
    if (!$('kdCity').hidden && !$('view-drill').hidden) live.update(V, { sel: mine[sel] && mine[sel].inc, dur: 2000 / V.speed });
    $('kdClock').textContent = `🕒 ${V.clock} · minute ${V.t}`;
    $('kdPause').textContent = V.running ? '⏸ Pause' : '▶ Play';
    $('kdSpeed').setAttribute('aria-pressed', String(V.speed >= 4));
    $('kdHint').hidden = !$('kdKinds').hidden;
    const key = JSON.stringify([sel, mine.map(m => [m.inc, m.thread]), V.auto, V.recs.map(r => r.key), V.incidents.map(i => [i.id, i.status, i.closed, i.score, i.people, i.injured, i.checks.map(c => c.ok + c.text)]),
      V.teams.map(t => [t.status, t.target, t.eta]), V.threads.map(t => t.msgs.length)]);
    if (key === lastKey) return;
    lastKey = key;
    const focus = document.activeElement && $('kdStory').contains(document.activeElement);
    $('kdStory').innerHTML = story();
    if (focus) { const b = $('kdStory').querySelector('.kd-go, .kd-yn button, .kd-done .primary'); if (b) b.focus({ preventScroll: true }); }
  }
  steps();
  self.RSDrillKid = { update, pick };
})();
