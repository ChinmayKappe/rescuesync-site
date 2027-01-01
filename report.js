// The public user's page: report an emergency like a text message, mark the spot on the map, and follow the
// conversation with the control room and the progress of the help. Uses window.RSApp (app.js) and RSMap (map.js).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('rpForm') || !self.RSApp || !self.RSMap) return;
  const A = self.RSApp, { act, esc } = A;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  // this browser's pretend phone number, so all its reports join one conversation
  let phone = store('rescuesync-phone');
  if (!phone) { phone = '+9198' + String(Math.floor(1e7 + Math.random() * 9e7)); store('rescuesync-phone', phone); }
  $('rpName').value = store('rescuesync-name') || '';
  let V = null, place = null, thread = null, inc = null, key = '', drawn = '', busy = false;

  const QUICK = [
    ['🔥', 'Fire', 'Fire in a building near {road}. Lots of smoke, {n} people are trapped inside'],
    ['🌊', 'Flood', 'Flood water rising near {road}, {n} people stuck and need a boat'],
    ['🏚️', 'Building fell', 'A building collapsed near {road}, {n} people are trapped'],
    ['🚗', 'Accident', 'Car accident near {road}, {n} people are hurt'],
    ['🚑', 'Someone collapsed', 'A man collapsed near {road} and he is not responding'],
  ];
  $('rpQuick').innerHTML = QUICK.map((q, k) => `<button type="button" class="btn" data-q="${k}"><span aria-hidden="true">${q[0]}</span> ${esc(q[1])}</button>`).join('');
  $('rpQuick').addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const q = QUICK[+b.dataset.q];
    $('rpText').value = q[2].replace('{road}', place && place.street ? place.street : 'the main road').replace('{n}', 3);
    $('rpText').focus();
  });

  // ---------- the map: tap to mark where you are ----------
  function drawMap() {
    if (!V) return;
    const i = inc && V.incidents.find(x => x.id === inc);
    const k = V.key + JSON.stringify(place) + (i ? JSON.stringify([i.status, V.teams.filter(t => t.target === i.id).map(t => [t.id, Math.round(t.x), Math.round(t.y)])]) : '');
    if (k === drawn) return; drawn = k;
    $('rpMap').innerHTML = RSMap.draw(V, { mine: inc || null, place });
  }
  RSMap.interactive($('rpMap'), e => {
    if (!V) return;
    const p = RSMap.toMap($('rpMap'), e);
    if (p.x < 5 || p.x > 995 || p.y < 5 || p.y > 595) return;
    place = { x: Math.round(p.x), y: Math.round(p.y) };
    const pack = A.DATA.CITIES[V.scenario.city], st = pack && self.RSCityKit && self.RSDrill ? RSDrill.nearestStreet(RSCityKit.streets(pack), place) : null;
    place.street = st && st.d < 200 ? st.name : null;
    $('rpWhere').textContent = `📍 Spot marked${place.street ? ` near ${place.street}` : ''}, ${V.scenario.cityName || 'on the map'}. Tap again to move it.`;
    drawMap();
  });

  // ---------- optional: replies written by Claude (api/chat on the Vercel site, when an API key is set) ----------
  // The built-in call handler always writes a reply first; Claude rewrites it with the same facts. If the
  // function is missing, slow or fails, the built-in reply is sent as it is.
  // Two optional writers, tried in order: Claude through the site's own api/chat (needs an API key on Vercel),
  // then the free Cloudflare Workers AI worker (tools/rescuesync-ai-worker.js, no key). Neither? Built-in replies.
  const WORKER_URL = 'https://rescuesync-ai.chinmay-k1708.workers.dev';
  let aiUrl = null, aiChecked = false, readUrl = null, readChecked = false, typing = false;
  const infos = {};
  const info = url => infos[url] ||= (async () => {
    try { const c = new AbortController(), t = setTimeout(() => c.abort(), 2500); const r = await fetch(url, { signal: c.signal }); clearTimeout(t); return r.ok ? await r.json() : null; } catch (e) { return null; }
  })();
  const usable = () => A.mode !== 'live' && /^https?:$/.test(location.protocol);
  async function aiReady() {
    if (aiChecked) return !!aiUrl;
    aiChecked = true;
    if (!usable()) return false;
    for (const url of ['api/chat', WORKER_URL]) if ((await info(url))?.ready) { aiUrl = url; break; }
    return !!aiUrl;
  }
  // a third optional step: when the rules cannot read a text (they ask for the place or for details), a worker
  // that says it can read ({ read: true }) gets the text and this map's place names, and answers with a type and a
  // name from that list. The engine checks the answer again (aiRead) and marks the report as read by AI.
  async function readerReady() {
    if (readChecked) return !!readUrl;
    readChecked = true;
    if (!usable()) return false;
    for (const url of ['api/chat', WORKER_URL]) { const j = await info(url); if (j && j.ready && j.read) { readUrl = url; break; } }
    return !!readUrl;
  }
  async function aiReadText(thId) {
    const th = A.V.threads.find(t => t.id === thId), places = A.placeNames();
    if (!th || !places.length) return null;
    // the texts since the last one that became a report: the ones the rules asked about
    const ins = th.msgs.filter(m => m.dir === 'in'), recent = [];
    for (let k = ins.length - 1; k >= 0 && recent.length < 3; k--) { if (k < ins.length - 1 && !/^ask-/.test(ins[k].act || '')) break; recent.unshift(ins[k].text); }
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
      const r = await fetch(readUrl, { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: 'read', text: recent.join('\n'), places, city: A.V.scenario.cityName || '' }) });
      clearTimeout(t);
      const j = await r.json();
      return r.ok && j.reading ? { reading: j.reading, by: j.model || 'AI' } : null;
    } catch (e) { return null; }
  }
  function facts(thId) {
    const v = A.V, th = v.threads.find(t => t.id === thId), i = th && th.incident && v.incidents.find(x => x.id === th.incident);
    return { city: v.scenario.cityName || '', caller: th && th.name, waitingForDetails: !!(th && th.waiting),
      emergency: i ? { title: i.title, type: i.type, peopleAtRisk: Math.round(i.people), injured: Math.round(i.injured), urgency: i.score, gettingWorse: !!i.trend, status: i.closed ? 'closed' : i.status } : null,
      teams: i ? v.teams.filter(t => t.target === i.id).map(t => ({ name: t.name, kind: t.kind, status: t.status, etaMinutes: t.status === 'enroute' ? t.eta : 0, comingVia: t.via || null })) : [] };
  }
  async function aiWrite(thId, draft) {
    const th = A.V.threads.find(t => t.id === thId); if (!th) return null;
    const messages = th.msgs.map(m => ({ role: m.dir === 'in' ? 'user' : 'assistant', text: m.text }));
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
      const r = await fetch(aiUrl, { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, facts: facts(thId), draft }) });
      clearTimeout(t);
      const j = await r.json();
      return r.ok && j.reply ? j.reply : null;
    } catch (e) { return null; }
  }

  // ---------- send ----------
  async function send(text) {
    if (busy || !text.trim()) return;
    busy = true; $('rpSend').disabled = true;
    const name = $('rpName').value.trim().slice(0, 40);
    store('rescuesync-name', $('rpName').value.trim());
    try {
      const ai = await aiReady(), reader = await readerReady(), quiet = ai || reader;
      const r = await act('sms', { from: phone, name, real: true, text: text.trim(), ...(place && !thread ? { loc: { x: place.x, y: place.y } } : {}), ...(quiet ? { quiet: true } : {}) });
      const v = A.V, th = r && r.thread ? r.thread : (v.threads.find(t => t.name === name && t.msgs.some(m => m.text === text.trim())) || {}).id;
      if (th) thread = th;
      if (quiet && th && r && r.reply != null) {
        typing = true; key = ''; update(A.V);
        const wasRunning = A.V.running;
        if (wasRunning) await act('control', { running: false });   // the demo clock waits while the reply is written
        let draft = r.reply;
        // the rules asked for the place or for details: the AI reader may fill them in from the map's own names
        if (reader && /^ask-/.test(r.action || '')) {
          const got = await aiReadText(th);
          const r2 = got && await act('aiRead', { thread: th, reading: got.reading, by: got.by, quiet: true });
          if (r2 && r2.reply) draft = r2.reply;
        }
        const better = ai && draft ? await aiWrite(th, draft) : null;
        typing = false;
        const reply = better || draft;
        if (reply) await act('smsReply', { thread: th, text: reply, auto: true });
        if (wasRunning) await act('control', { running: true });
      }
      if (A.V && !A.V.running) await act('control', { running: true });
    } finally { busy = false; $('rpSend').disabled = false; }
    key = ''; update(A.V);
  }
  $('rpForm').addEventListener('submit', async e => {
    e.preventDefault();
    await send($('rpText').value);
    $('rpText').value = '';
    $('rpChatBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  $('rpMore').addEventListener('submit', async e => { e.preventDefault(); const t = $('rpMoreText').value; $('rpMoreText').value = ''; await send(t); });
  $('rpReply').addEventListener('click', e => {
    const b = e.target.closest('[data-rp]'); if (!b) return;
    send(b.dataset.rp === 'safe' ? 'Yes we are safe now, thank you' : 'No, we still need help here');
  });
  $('rpNew').addEventListener('click', () => { thread = null; inc = null; place = null; drawn = ''; $('rpWhere').textContent = 'No spot marked: RescueSync will find the place from your words, or ask you.'; key = ''; update(A.V); $('rpText').focus(); });

  // ---------- the conversation and the progress of the help ----------
  const clean = t => String(t).replace(/^\s*drill\.?\s*/i, '');
  function status(i) {
    if (!i) return thread ? `<div class="rp-st wait"><b>⏳ The control room is reading your message…</b></div>` : '';
    const team = V.teams.filter(t => t.target === i.id), on = team.filter(t => t.status === 'enroute');
    const steps = [
      ['📨', 'Report received', true],
      ['📍', `On the map, urgency ${i.score}/100`, true],
      ['🚒', team.length || i.times.arrived != null ? `Help sent: ${team.map(t => esc(t.name)).join(', ') || 'team'}` : 'Finding the nearest free team', team.length > 0 || i.times.arrived != null],
      ['🛣️', on.length ? `On the way: about ${Math.max(...on.map(t => t.eta || 0))} min` : i.times.arrived != null ? 'Help has arrived' : 'Help on the way', i.times.arrived != null],
      ['✅', i.closed ? 'Closed: everyone is safe' : 'Closed when everyone is safe', !!i.closed],
    ];
    return `<ol class="rp-steps">${steps.map(([ic, t, ok]) => `<li class="${ok ? 'ok' : ''}"><span aria-hidden="true">${ok ? '✓' : ic}</span>${t}</li>`).join('')}</ol>`;
  }
  // In the browser demo nobody sits in the control room, so the recommended team for this person's own
  // emergency is approved after a short pause, as a coordinator would. With a live server, people decide.
  let sendAt = 0, autoOn = false;
  function autoSend(i) {
    if (!i || i.status !== 'open' || A.mode === 'live' || V.teams.some(t => t.target === i.id)) { sendAt = 0; return; }
    const r = V.recs.find(x => x.incident === i.id && x.team);
    // every team is promised to other emergencies that nobody approves: let the demo run itself
    if (!r) { if (!V.auto && !autoOn) { autoOn = true; act('control', { auto: true }).catch(() => {}); } return; }
    if (!sendAt) { sendAt = Date.now() + 2500; return; }
    if (Date.now() < sendAt) return;
    sendAt = Date.now() + 8000;
    act('dispatch', { teamId: r.team, incidentId: i.id }).catch(() => {});
  }
  function update(v) {
    if (!v) return;
    V = v; drawMap();
    const th = thread && V.threads.find(t => t.id === thread);
    if (th && th.incident) inc = th.incident;
    const i = inc && V.incidents.find(x => x.id === inc);
    autoSend(i);
    const k = JSON.stringify([thread, th && th.msgs.length, i && [i.score, i.closed, i.times, V.teams.filter(t => t.target === i.id).map(t => [t.id, t.status, t.eta])]]);
    if (k === key) return; key = k;
    $('rpStatus').innerHTML = status(i);
    $('rpReply').hidden = !th; $('rpNew').hidden = !th;
    $('rpChatSub').textContent = th ? `${th.name || 'You'} · ${th.via || 'SMS'} · demo` : 'Your conversation appears here';
    if (th) {
      const mb = $('rpMsgs'), oldN = mb.children.length, oldTop = mb.scrollTop, atEnd = mb.scrollHeight - mb.scrollTop - mb.clientHeight < 40;
      $('rpMsgs').innerHTML = th.msgs.map(m => `<div class="kd-bub ${m.dir === 'in' ? 'out' : 'in'}"><small>${m.dir === 'in' ? 'You' : '🛟 Control room'}</small>${esc(clean(m.text))}<span class="kd-at">${esc(m.at || '')}${m.dir === 'in' ? ' ✓✓' : ''}</span></div>`).join('') + (typing ? '<div class="kd-bub in rp-typing"><small>🛟 Control room</small>typing…</div>' : '');
      mb.scrollTop = mb.children.length !== oldN && atEnd ? mb.scrollHeight : oldTop;
    }
  }
  self.RSReport = { update };
})();
