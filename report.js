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
    const k = V.key + JSON.stringify(place);
    if (k === drawn) return; drawn = k;
    $('rpMap').innerHTML = RSMap.draw(V, { pick: true, place });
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

  // ---------- send ----------
  async function send(text) {
    if (busy || !text.trim()) return;
    busy = true; $('rpSend').disabled = true;
    const name = $('rpName').value.trim().slice(0, 40) || 'You';
    store('rescuesync-name', $('rpName').value.trim());
    try {
      const r = await act('sms', { from: phone, name, text: text.trim(), ...(place && !thread ? { loc: { x: place.x, y: place.y } } : {}) });
      const v = A.V, th = r && r.thread ? r.thread : (v.threads.find(t => t.name === name && t.msgs.some(m => m.text === text.trim())) || {}).id;
      if (th) thread = th;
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
  function update(v) {
    if (!v) return;
    V = v; drawMap();
    const th = thread && V.threads.find(t => t.id === thread);
    if (th && th.incident) inc = th.incident;
    const i = inc && V.incidents.find(x => x.id === inc);
    const k = JSON.stringify([thread, th && th.msgs.length, i && [i.score, i.closed, i.times, V.teams.filter(t => t.target === i.id).map(t => [t.id, t.status, t.eta])]]);
    if (k === key) return; key = k;
    $('rpStatus').innerHTML = status(i);
    $('rpReply').hidden = !th; $('rpNew').hidden = !th;
    $('rpChatSub').textContent = th ? `${th.name || 'You'} · ${th.via || 'SMS'} · demo` : 'Your conversation appears here';
    if (th) {
      $('rpMsgs').innerHTML = th.msgs.map(m => `<div class="kd-bub ${m.dir === 'in' ? 'out' : 'in'}"><small>${m.dir === 'in' ? 'You' : '🛟 Control room'}</small>${esc(clean(m.text))}<span class="kd-at">${esc(m.at || '')}${m.dir === 'in' ? ' ✓✓' : ''}</span></div>`).join('');
      $('rpMsgs').scrollTop = $('rpMsgs').scrollHeight;
    }
  }
  self.RSReport = { update };
})();
