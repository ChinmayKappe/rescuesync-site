// Dashboard for a service provider (ambulance service, fire & rescue service): notifications of new emergencies
// that need its kind of team, the jobs ranked most urgent first with the best team, its road route and drive time,
// its own teams with where they are and what they are doing, and the work waiting for a free team.
// Uses window.RSApp (app.js) and RSMap (map.js).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('pvJobs') || !self.RSApp || !self.RSMap) return;
  const A = self.RSApp, { act, esc, toast } = A;
  const ICON = { fire: '🚒', rescue: '🦺', medical: '🚑', boat: '🚤' };
  const WORD = { fire: 'fire engine', rescue: 'rescue squad', medical: 'ambulance', boat: 'rescue boat' };
  const STATUS = { idle: ['free', 'Free at base'], enroute: ['go', 'On the way'], onsite: ['on', 'On scene'], returning: ['back', 'Returning'] };
  let V = null, keys = {}, seen = null, alerts = [], acctId = null, mapKey = '';
  const live = RSMap.live($('pvMap'));
  const band = s => s >= 60 ? 'hi' : s >= 38 ? 'mid' : 'lo';

  function reset() { seen = null; alerts = []; keys = {}; mapKey = ''; }
  const notify = (text, i, loud) => {
    alerts.unshift({ at: V.clock, text, inc: i && i.id });
    if (alerts.length > 30) alerts.pop();
    if (loud && !$('view-provider').hidden) toast(text, { title: '🔔 New job', alert: true, always: true });
  };

  // ---------- what changed since the last update: the notifications ----------
  function watch(mine) {
    const st = { inc: new Map(), team: new Map() };
    for (const i of V.incidents) st.inc.set(i.id, { open: i.status === 'open', need: i.unmet.filter(k => mine.includes(k)), closed: i.closed });
    for (const t of V.teams.filter(t => mine.includes(t.kind))) st.team.set(t.id, { status: t.status, target: t.target });
    if (!seen) { seen = st; if (!alerts.length) alerts.push({ at: V.clock, text: `Signed in. Watching for emergencies that need your ${mine.map(k => WORD[k] + 's').join(', ')}.` }); return; }
    for (const i of V.incidents) {
      const was = seen.inc.get(i.id), now = st.inc.get(i.id);
      if (now.need.length && (!was || !was.need.length)) notify(`${i.id} ${i.title}: needs ${now.need.map(k => WORD[k]).join(' and ')}. Urgency ${i.score}/100.`, i, true);
      if (now.closed && was && !was.closed && V.teams.some(t => mine.includes(t.kind) && (t.target === i.id))) notify(`${i.id} closed: all four checks agreed.`, i);
    }
    for (const [id, now] of st.team) {
      const was = seen.team.get(id), t = V.teams.find(x => x.id === id);
      if (!was || was.status === now.status) continue;
      const i = now.target && V.incidents.find(x => x.id === now.target);
      if (now.status === 'enroute') notify(`${t.name} deployed to ${i ? i.id + ' ' + i.title : 'a job'}, about ${t.eta ?? '?'} min.`, i);
      if (now.status === 'onsite') notify(`${t.name} reached ${i ? i.id : 'the scene'}.`, i);
      if (now.status === 'idle' && was.status !== 'idle') notify(`${t.name} is free again.`);
    }
    seen = st;
  }

  // ---------- one job: the incident, the best free team and its route ----------
  function routeLine(teamId, incId, eta) {
    const r = A.routeInfo(teamId, incId);
    if (!r) return `<p class="pv-route">🛣️ About <b>${eta ?? '?'} min</b> by road</p>`;
    const roads = r.roads.slice(0, 4).map(esc).join(' → ');
    return `<p class="pv-route">🛣️ <b>${r.eta ?? eta} min</b> · ${r.km.toFixed(1)} km${roads ? `<br><span class="muted">via ${roads}${r.roads.length > 4 ? ' …' : ''}</span>` : ''}</p>`;
  }
  function job(i, rank, mine) {
    const need = i.unmet.filter(k => mine.includes(k));
    const recs = V.recs.filter(r => r.incident === i.id && r.type !== 'gap' && mine.includes(r.kind));
    const free = V.teams.filter(t => t.status === 'idle' && need.includes(t.kind));
    const coming = V.teams.filter(t => t.target === i.id && mine.includes(t.kind));
    const opts = recs.map(r => {
      const others = free.filter(t => t.kind === r.kind && t.id !== r.team);
      return `<div class="pv-opt"><p><b>${ICON[r.kind]} Best: ${esc(r.teamName)}</b> <span class="muted">(${esc(r.team)}, ${WORD[r.kind]})</span></p>
        ${routeLine(r.team, i.id, r.eta)}
        <p class="muted pv-why">${esc(r.why || '')}</p>
        <div class="pv-acts"><button type="button" class="btn primary" data-deploy="${esc(r.team)}|${esc(i.id)}">🚀 Deploy ${esc(r.teamName)}</button>
        ${others.length ? `<label class="sr" for="pvAlt-${esc(i.id)}-${r.kind}">Or send another team</label><select id="pvAlt-${esc(i.id)}-${r.kind}" data-alt="${esc(i.id)}"><option value="">or send another…</option>${others.map(t => { const ri = A.routeInfo(t.id, i.id); return `<option value="${esc(t.id)}">${esc(t.name)}${ri ? ` · ${ri.eta} min` : ''}</option>`; }).join('')}</select>` : ''}</div></div>`;
    }).join('');
    const where = (i.title.match(/near (.+)$/) || [])[1];
    return `<article class="pv-job ${band(i.score)}${rank === 0 ? ' top' : ''}">
      <div class="pv-jh"><span class="pv-rank">#${rank + 1}</span><span class="pv-score ${band(i.score)}" title="Urgency out of 100">${i.score}</span>
        <div><b>${esc(i.id)} · ${esc(i.typeLabel || i.type)}</b>${rank === 0 ? ' <span class="pv-tag">Highest priority</span>' : ''}<small>${where ? '📍 ' + esc(where) : esc(i.title)} · reported ${esc(i.reportedAt || '')}</small></div></div>
      <p class="pv-facts">👥 ${i.people} at risk · 🤕 ${i.injured} hurt${i.trend > 0 ? ' · ⚠️ getting worse' : ''} · needs ${need.map(k => `${ICON[k]} ${WORD[k]}`).join(', ')}</p>
      ${coming.length ? `<p class="pv-coming">Already going: ${coming.map(t => `${esc(t.name)} (${STATUS[t.status] ? STATUS[t.status][1].toLowerCase() : t.status}${t.eta ? `, ${t.eta} min` : ''})`).join(', ')}</p>` : ''}
      ${opts || `<p class="pv-busy">All your ${need.map(k => WORD[k] + 's').join(' and ')} are busy. It moves to the top of the list as soon as one is free.</p>`}
    </article>`;
  }

  // ---------- your teams ----------
  function team(t) {
    const i = t.target && V.incidents.find(x => x.id === t.target), [cls, word] = STATUS[t.status] || ['', t.status];
    const act2 = t.status === 'enroute' ? `<button type="button" class="btn" data-status="${esc(t.id)}|onsite">📍 Mark arrived</button>`
      : t.status === 'onsite' ? `<button type="button" class="btn primary" data-status="${esc(t.id)}|done">✅ Job done</button>` : '';
    return `<div class="pv-team"><span class="pv-ti" aria-hidden="true">${ICON[t.kind]}</span>
      <div><b>${esc(t.name)}</b> <span class="pv-st ${cls}">${esc(word)}</span>
        <small>📍 ${esc(t.street || 'at base')}${t.status === 'enroute' && t.via ? ` · via ${esc(t.via)}` : ''}</small>
        <small>${i ? `Job: ${esc(i.id)} ${esc(i.title)}${t.status === 'enroute' && t.eta != null ? ` · <b>${t.eta} min</b> to go` : ''}` : 'No job: ready to deploy'}</small></div>
      <div class="pv-ta">${act2}</div></div>`;
  }

  function update(v) {
    if (!v) return;
    V = v;
    const acc = A.account; if (!acc.kinds) return;
    if (acc.id !== acctId) { acctId = acc.id; reset(); }
    const mine = acc.kinds;
    watch(mine);
    if ($('view-provider').hidden) return;
    live.update(V, { dur: 2000 / (V.speed === 'real' ? 1 : V.speed || 1) });
    const jobs = V.incidents.filter(i => i.status === 'open' && i.unmet.some(k => mine.includes(k))).sort((a, b) => b.score - a.score);
    const withTeam = jobs.filter(i => V.recs.some(r => r.incident === i.id && r.type !== 'gap' && mine.includes(r.kind)));
    const waiting = jobs.filter(i => !withTeam.includes(i));
    const myTeams = V.teams.filter(t => mine.includes(t.kind));
    const n = s => myTeams.filter(t => t.status === s).length;
    // each part is redrawn only when what it shows has changed, so buttons stay put while you click them
    const part = (id, k, html) => { if (keys[id] === k) return; keys[id] = k; $(id).innerHTML = html(); };
    part('pvHead', JSON.stringify([acc.id, V.clock, V.running, myTeams.map(t => t.status), jobs.length]), () => `<div class="pv-org"><span class="pv-logo" aria-hidden="true">${acc.icon}</span><div><h1>${esc(acc.org)}</h1>
        <p class="muted">Demo account · ${esc(V.scenario.cityName || V.scenario.name || '')} · 🕒 ${esc(V.clock)}${V.drill ? ' · DRILL' : ''}</p></div></div>
      <div class="pv-stats"><span class="free"><b>${n('idle')}</b> free</span><span class="go"><b>${n('enroute')}</b> on the way</span><span class="on"><b>${n('onsite')}</b> on scene</span><span class="job"><b>${jobs.length}</b> jobs open</span></div>
      <div class="pv-ctl"><button type="button" class="btn" data-pv="play">${V.running ? '⏸ Pause' : '▶ Play'}</button></div>`);
    const jk = i => [i.id, i.score, i.unmet, i.people, i.injured, i.trend > 0, V.teams.filter(t => t.target === i.id).map(t => t.id + t.status)];
    part('pvJobs', JSON.stringify([acc.id, withTeam.map(jk), V.recs.map(r => r.key + r.eta)]), () => withTeam.length ? withTeam.map((i, r) => job(i, r, mine)).join('') : `<p class="pv-none">✅ No new jobs for you right now. New emergencies that need your ${mine.map(k => WORD[k] + 's').join(', ')} appear here, most urgent first.</p>`);
    part('pvNext', JSON.stringify([acc.id, withTeam.length, waiting.map(jk)]), () => waiting.length ? waiting.map((i, r) => job(i, withTeam.length + r, mine)).join('') : '<p class="pv-none">Nothing waiting.</p>');
    part('pvTeams', JSON.stringify(myTeams.map(t => [t.id, t.status, t.target, t.eta, t.street, t.via])), () => myTeams.sort((a, b) => ['enroute', 'onsite', 'idle', 'returning'].indexOf(a.status) - ['enroute', 'onsite', 'idle', 'returning'].indexOf(b.status)).map(team).join(''));
    part('pvAlerts', alerts.length + (alerts[0] || {}).text, () => alerts.map(a => `<li><time>${esc(a.at)}</time> ${esc(a.text)}</li>`).join(''));
  }

  $('view-provider').addEventListener('click', async e => {
    const d = e.target.closest('[data-deploy]');
    if (d) { d.disabled = true; const [teamId, incidentId] = d.dataset.deploy.split('|'); await act('dispatch', { teamId, incidentId }); if (A.V && !A.V.running) act('control', { running: true }); return; }
    const s = e.target.closest('[data-status]');
    if (s) { s.disabled = true; const [id, status] = s.dataset.status.split('|'); await act('teamStatus', { id, status }); return; }
    const p = e.target.closest('[data-pv=play]');
    if (p && A.V) act('control', { running: !A.V.running });
  });
  $('view-provider').addEventListener('change', async e => {
    const s = e.target.closest('[data-alt]'); if (!s || !s.value) return;
    await act('dispatch', { teamId: s.value, incidentId: s.dataset.alt });
  });
  self.RSProvider = { update, reset };
})();
