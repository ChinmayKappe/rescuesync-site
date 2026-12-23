// Mock drill kit: a script of test messages for a real-phone drill, and the after-drill report.
// The drill itself has to be run by people (a safety team, phones, a test number). This file only plans it
// and measures what happened. Every message in the script starts with "DRILL" so nobody mistakes it for a
// real emergency, and the streets are real streets of the city, but the emergencies are made up.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSDrill = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // messages in the language of the city, plus English and Hinglish everywhere; {S} is a street name
  const LOCAL = {
    pune: { lang: 'mr', text: 'DRILL. {S} वर इमारत कोसळली, 4 लोक अडकले आहेत', type: 'collapse', people: 4 },
    mumbai: { lang: 'mr', text: 'DRILL. {S} वर इमारत कोसळली, 4 लोक अडकले आहेत', type: 'collapse', people: 4 },
    delhi: { lang: 'hi', text: 'DRILL. {S} पर इमारत गिर गई है, 4 लोग फंसे हैं', type: 'collapse', people: 4 },
    chennai: { lang: 'ta', text: 'DRILL. {S} அருகே கட்டிடம் இடிந்து விழுந்தது, 4 பேர் சிக்கியுள்ளனர்', type: 'collapse', people: 4 },
    kolkata: { lang: 'bn', text: 'DRILL. {S} এ বাড়ি ভেঙে পড়েছে, 4 জন আটকে আছে', type: 'collapse', people: 4 },
    hyderabad: { lang: 'te', text: 'DRILL. {S} దగ్గర భవనం కూలిపోయింది, 4 మంది చిక్కుకున్నారు', type: 'collapse', people: 4 },
    bengaluru: { lang: 'en', text: 'DRILL. Building collapsed near {S}, 4 people trapped inside', type: 'collapse', people: 4 },
    kathmandu: { lang: 'en', text: 'DRILL. Old house collapsed on {S}, 4 people stuck inside', type: 'collapse', people: 4 },
    istanbul: { lang: 'en', text: 'DRILL. Building collapsed on {S}, 4 people trapped', type: 'collapse', people: 4 },
  };
  // [minute, phone, language, text, expected type(s), people, injured, note]
  const SCRIPT = [
    [0, 'Public phone 1', 'en', 'DRILL. Fire in a shop on {S1}, smoke coming out, 2 people inside', ['fire', 'trapped'], 2, 0, 'First report. The team should be dispatched within 2 minutes.'],
    [3, 'Public phone 2', 'hi', 'DRILL. {S2} pe accident hua hai, 3 log ghayal hai', ['accident'], 0, 3, 'Hinglish. Two incidents at once: which one goes first?'],
    [6, 'Public phone 3', 'local', null, null, 0, 0, 'In the language of the city.'],
    [9, 'Public phone 1', 'en', 'DRILL. Fire spreading to the first floor now', null, 0, 0, 'An update from the same phone: it must not become a new incident.'],
    [12, 'Public phone 4', 'en', 'DRILL. Water coming into houses, we need a boat', 'ask', 0, 0, 'No place given: RescueSync should ask "where are you?"'],
    [13, 'Public phone 4', 'en', 'DRILL. Near {S3}', ['flood'], 0, 0, 'The answer to "where are you?". Now it becomes an incident.'],
    [16, 'Public phone 6', 'hi', 'DRILL. {S4} पर एक आदमी बेहोश हो गया है', ['medical'], 0, 1, 'Hindi. A medical case for an ambulance. (From the same phone as an open incident it would count as an update.)'],
    [20, 'Public phone 5', 'en', 'DRILL. Car crashed into a wall on {S2}, driver hurt', ['accident'], 0, 1, 'Same street as message 2: is it merged or kept apart?'],
  ];
  // the longest named main streets near the middle of the map, so teams have somewhere real to drive
  function pickStreets(streets, n = 6) {
    const named = (streets && streets.named) || [];
    const mid = named.filter(s => s.cls <= 3 && s.x > 150 && s.x < 850 && s.y > 100 && s.y < 500 && !/^lane\b|^\d/i.test(s.name));
    const seen = new Set(), out = [];
    const latin = n => /^[\u0000-\u024f\u1e00-\u1eff\s.'’-]+$/.test(n);
    for (const s of mid.sort((a, b) => (latin(b.name) - latin(a.name)) || b.pts.length - a.pts.length)) { if (!seen.has(s.name)) { seen.add(s.name); out.push(s.name); } if (out.length >= n) break; }
    while (out.length < n && named[out.length]) out.push(named[out.length].name);
    return out;
  }
  // the script for one city
  const INDIA = new Set(['pune', 'mumbai', 'delhi', 'bengaluru', 'chennai', 'kolkata', 'hyderabad']);
  const ENGLISH = { 2: 'DRILL. Accident on {S2}, 3 people hurt', 7: 'DRILL. A man fainted on {S4}, not responding' };
  function plan(cityKey, streets) {
    const S = pickStreets(streets, 6), fill = t => t.replace(/\{S(\d)?\}/g, (_, k) => S[(+k || 4) - 1] || S[0]);
    const loc = LOCAL[cityKey] || LOCAL.istanbul;
    return SCRIPT.map(([min, phone, lang, text, type, people, injured, note], n) => {
      const local = lang === 'local', en = !INDIA.has(cityKey) && ENGLISH[n + 1];
      return { n: n + 1, min, phone, lang: local ? loc.lang : en ? 'en' : lang, text: fill(local ? loc.text.replace('{S}', '{S5}') : en || text),
        expect: local ? { type: [loc.type], people: loc.people } : type === 'ask' ? { ask: true } : type ? { type, people, injured } : null, note };
    });
  }

  // ---------- after the drill ----------
  const med = a => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : null; };
  const gap = (a, b) => a != null && b != null ? b - a : null;
  const norm = t => String(t || '').toLowerCase().replace(/^\s*\[?\s*(mock\s*)?drill\s*\]?\s*[:.\-–—!]*\s*/i, '').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  // view: engine.view(); script: plan(...) or null
  function report(view, script) {
    const V = view, d = V.drill || {};
    const incidents = V.incidents.map(i => {
      const t = i.times || {};
      return { id: i.id, title: i.title, type: i.type, src: i.src, heard: (i.heard || []).join(', '), reportedAt: i.reportedAt,
        toDispatch: gap(t.reported, t.sent), toArrive: gap(t.reported, t.arrived), toDone: gap(t.reported, t.done), toClose: gap(t.reported, t.closed),
        closed: !!i.closed, open: i.status === 'open', checks: (i.checks || []).map(c => ({ text: c.text, ok: c.ok, at: c.at })) };
    });
    // every text that came in, with what RescueSync did with it
    const msgs = [];
    for (const th of V.threads || []) for (const m of th.msgs) if (m.dir === 'in') msgs.push({ thread: th.id, from: th.from, via: th.via, lang: m.lang || th.lang, at: m.at, t: m.t, text: m.text, incident: m.inc !== undefined ? m.inc : th.incident, act: m.act || '' });
    msgs.sort((a, b) => a.t - b.t);
    // match the scripted messages to what arrived (same words once the DRILL tag is removed)
    const used = new Set();
    const injects = (script || []).map(s => {
      const k = norm(s.text), hit = msgs.find((m, n) => !used.has(n) && norm(m.text) === k);
      if (hit) used.add(msgs.indexOf(hit));
      const inc = hit && hit.incident ? V.incidents.find(i => i.id === hit.incident) : null;
      const typeOk = !s.expect || !hit ? null : s.expect.ask ? /^ask/.test(hit.act) : inc ? s.expect.type.includes(inc.type) : false;
      return { n: s.n, min: s.min, phone: s.phone, lang: s.lang, text: s.text, arrived: !!hit, at: hit ? hit.at : null, incident: inc ? inc.id : null, type: inc ? inc.type : null, expected: !s.expect ? '(update)' : s.expect.ask ? 'ask where' : s.expect.type.join(' or '), act: hit ? hit.act : null, typeOk };
    });
    const sum = {
      name: d.name || 'Drill', city: V.scenario.cityName || V.scenario.name, minutes: V.t, realtime: !!V.realtime, ended: d.ended != null,
      started: d.startedAt ? new Date(d.startedAt).toISOString() : null, endedAt: d.endedAt ? new Date(d.endedAt).toISOString() : null,
      incidents: incidents.length, closed: incidents.filter(i => i.closed).length, stillOpen: incidents.filter(i => i.open).length,
      texts: msgs.length, scripted: injects.length, scriptedArrived: injects.filter(x => x.arrived).length,
      readRight: injects.filter(x => x.typeOk === true).length, readWrong: injects.filter(x => x.typeOk === false).length,
      median: { toDispatch: med(incidents.map(i => i.toDispatch)), toArrive: med(incidents.map(i => i.toArrive)), toDone: med(incidents.map(i => i.toDone)), toClose: med(incidents.map(i => i.toClose)) },
      liveTeams: V.teams.filter(t => t.live).map(t => t.name), handovers: V.hospitals.reduce((n, h) => n + h.received.filter(r => !/automatic/.test(r.by)).length, 0),
    };
    return { summary: sum, incidents, messages: msgs, injects };
  }
  const m = x => x == null ? '–' : x + ' min';
  const cell = s => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\n/g, ' ');
  function markdown(R) {
    const s = R.summary, L = [];
    L.push(`# Drill report: ${s.name}`, '', `**This was an exercise. No real emergency took place.**`, '');
    L.push(`- City map: ${s.city}`, `- Clock: ${s.realtime ? 'real time (one minute per minute)' : 'simulation speed (minutes are simulated minutes)'}; ran for ${s.minutes} min${s.ended ? '' : ' (not ended yet)'}`);
    if (s.started) L.push(`- Started ${s.started}${s.endedAt ? `, ended ${s.endedAt}` : ''} (UTC)`);
    L.push(`- ${s.incidents} incidents reported, ${s.closed} closed and verified, ${s.stillOpen} still open`, `- ${s.texts} texts received; ${s.scriptedArrived} of ${s.scripted} scripted texts arrived; type read right for ${s.readRight}, wrong for ${s.readWrong}`);
    L.push(`- Responder phones that sent GPS: ${s.liveTeams.length ? s.liveTeams.join(', ') : 'none'}; hospital handovers confirmed on the hospital screen: ${s.handovers}`, '');
    L.push('## Median times from first report', '', '| Dispatch | Team arrives | Job done | Closed and verified |', '|---|---|---|---|', `| ${m(s.median.toDispatch)} | ${m(s.median.toArrive)} | ${m(s.median.toDone)} | ${m(s.median.toClose)} |`, '');
    L.push('## Incidents', '', '| ID | What | How we heard | Reported | To dispatch | To arrive | To done | To close |', '|---|---|---|---|---|---|---|---|');
    for (const i of R.incidents) L.push(`| ${i.id} | ${cell(i.title)} | ${cell(i.heard)} | ${i.reportedAt} | ${m(i.toDispatch)} | ${m(i.toArrive)} | ${m(i.toDone)} | ${m(i.toClose)} |`);
    if (R.injects.length) {
      L.push('', '## Scripted texts', '', '| # | Planned minute | Phone | Language | Arrived | Incident | Read as | Expected | Right? |', '|---|---|---|---|---|---|---|---|---|');
      for (const x of R.injects) L.push(`| ${x.n} | ${x.min} | ${x.phone} | ${x.lang} | ${x.arrived ? x.at : 'no'} | ${x.incident || '–'} | ${x.type || (x.act && /^ask/.test(x.act) ? 'asked where' : '–')} | ${x.expected} | ${x.typeOk == null ? '–' : x.typeOk ? 'yes' : 'no'} |`);
    }
    L.push('', '## All texts received', '', '| Time | From | Channel | Language | Text | Incident |', '|---|---|---|---|---|---|');
    for (const t of R.messages) L.push(`| ${t.at} | ${t.from} | ${t.via} | ${t.lang} | ${cell(t.text)} | ${t.incident ? t.incident + (t.act === 'update' ? ' (update)' : t.act === 'confirmed' ? ' (says safe)' : '') : t.act === 'thanks' ? '–' : 'asked for more'} |`);
    L.push('', '## For the debrief', '', '- What went well?', '- What was slow, and why (phone signal, typing, reading the screen, deciding)?', '- Did any text get read wrongly? What did the sender actually mean?', '- Did every incident get closed for the right reason?', '- What will we change before the next drill?', '');
    return L.join('\n');
  }
  // ---------- the practice drill on the website: pick a city, tap a spot, pick what happens ----------
  // Each choice becomes a pretend text message from a pretend phone, with the phone's location, so the drill
  // goes through the same steps as a real emergency: read the text, put a pin, pick a team, drive, hospital, check.
  const KINDS = [
    { k: 'fire', icon: '🔥', label: 'Fire', text: 'DRILL. Help! There is a fire in a building near {S}. Lots of smoke, 3 people are trapped on the 2nd floor', want: ['fire', 'trapped'], team: 'fire engine' },
    { k: 'flood', icon: '🌊', label: 'Flood', text: 'DRILL. Please help, flood water is rising fast near {S}. 5 of us are stuck on a roof, we need a boat', want: ['flood'], team: 'rescue boat' },
    { k: 'collapse', icon: '🏚️', label: 'Building fell', text: 'DRILL. A building just collapsed near {S}! 4 people are trapped under it, we can hear them', want: ['collapse', 'trapped'], team: 'rescue squad' },
    { k: 'accident', icon: '🚗', label: 'Road accident', text: 'DRILL. Bad car accident near {S}, 2 people are hurt and bleeding', want: ['accident'], team: 'ambulance' },
    { k: 'medical', icon: '🚑', label: 'Someone fainted', text: 'DRILL. Please come quick, a man fainted near {S} and he is not responding', want: ['medical'], team: 'ambulance' },
  ];
  // the named street closest to a point on the map (map units), and how far it is
  function nearestStreet(streets, p) {
    let best = null, bd = Infinity;
    for (const s of (streets && streets.named) || []) {
      const P = s.pts || [];
      for (let k = 0; k + 3 < P.length; k += 2) {
        const ax = P[k], ay = P[k + 1], bx = P[k + 2], by = P[k + 3], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / L)) : 0;
        const d = Math.hypot(ax + u * dx - p.x, ay + u * dy - p.y);
        if (d < bd || (d < bd + 8 && best && s.cls < best.cls && !/^\d/.test(s.name))) { bd = d; best = s; }
      }
    }
    return best ? { name: best.name, d: Math.round(bd) } : null;
  }
  function textFor(kind, street) { const K = KINDS.find(x => x.k === kind) || KINDS[0]; return K.text.replace('{S}', street || 'the main road'); }

  // The story of one practice emergency, step by step, in words a ten-year-old can follow.
  // view: engine.view(); incId: its incident (null until the text is read); threadId: the pretend phone's thread
  function story(view, incId, threadId) {
    const V = view, i = incId && V.incidents.find(x => x.id === incId), th = threadId && (V.threads || []).find(x => x.id === threadId);
    const ins = th ? th.msgs.filter(m => m.dir === 'in') : [], outs = th ? th.msgs.filter(m => m.dir === 'out') : [];
    const teams = i ? V.teams.filter(t => t.target === i.id) : [], rec = i && (V.recs || []).find(r => r.incident === i.id && r.type !== 'gap');
    const chk = k => i && (i.checks || []).find(c => c.k === k);
    const arrived = !!(chk('arrived') && chk('arrived').ok), done = !!(chk('done') && chk('done').ok), closed = !!(i && i.closed);
    const sent = !!(i && (teams.length || arrived)), hosp = chk('hospital'), patients = i ? i.patients || 0 : 0;
    const steps = [
      { k: 'text', icon: '📱', title: 'Someone sends a text', ok: ins.length > 0,
        say: 'A person who sees the emergency texts RescueSync, just like texting a friend. Their phone also shares where they are.' },
      { k: 'read', icon: '🧠', title: 'RescueSync reads it', ok: !!i,
        say: 'The computer reads the words and works out what happened, where, and how many people need help. It understands 7 languages.' },
      { k: 'pin', icon: '📍', title: 'A pin goes on the map', ok: !!i,
        say: 'Now everyone in the control room can see the emergency. The number on the pin shows how urgent it is: bigger means help first.' },
      { k: 'team', icon: '🚒', title: 'It picks the best team', ok: sent, wait: !!(i && !sent && rec),
        say: 'RescueSync looks at every free team and picks the right kind of team that can get there fastest. A person says yes before it goes.' },
      { k: 'drive', icon: '🛣️', title: 'The team drives there', ok: arrived, wait: sent && !arrived,
        say: 'The team follows real roads of this city. GPS shows where the team is every minute, and RescueSync tells the person help is coming.' },
      { k: 'help', icon: '🧯', title: 'The team helps', ok: done, wait: arrived && !done,
        say: patients ? 'The team rescues the people. Anyone hurt goes to the nearest hospital with a free bed, and the hospital says when they arrive.' : 'The team puts things right and gets everyone out safely. Anyone hurt goes to a hospital with a free bed.' },
      { k: 'safe', icon: '✅', title: 'Everyone checks it is over', ok: closed, wait: done && !closed,
        say: 'It is only finished when four things agree: the team got there, the team says it is done, the hospital has the patients, and the person who texted says they are safe.' },
    ];
    const cur = steps.findIndex(s => !s.ok);
    return {
      steps, current: cur < 0 ? steps.length : cur, incident: i || null, rec: rec || null, teams,
      askedSafe: !!(i && done && !closed && outs.length && !(chk('reporter') || {}).ok && (chk('reporter') || {}).text && /Asked/.test(chk('reporter').text)),
      waitingHospital: !!(hosp && !hosp.ok && done), asked: th ? th.pending || !!(ins.length && !i) : false,
      times: i ? { reported: i.times.reported, sent: i.times.sent, arrived: i.times.arrived, done: i.times.done, closed: i.times.closed } : null,
      replies: outs.map(m => m.text),
    };
  }
  return { LOCAL, SCRIPT, pickStreets, plan, report, markdown, norm, KINDS, nearestStreet, textFor, story };
});
