// Race page: the same disaster on two maps at once. RescueSync on the right, a rival on the left:
// another way of sending teams, or the visitor playing coordinator. Runs entirely in the browser.
// When a person plays, their result is kept in this browser so a small user study can be downloaded.
(function () {
  const $ = id => document.getElementById(id);
  if (!$('raceGo')) return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const D = { STREETS, KINDS, HAZARD_KIND, TYPE_LABEL, SCENARIOS, COMMS: RSComms };
  const RIVAL = {
    human: { name: 'You', sub: 'Click an emergency, then pick a team' },
    fcfs: { name: 'First come, first served', sub: 'Helps in the order calls came in' },
    nearest: { name: 'Nearest first', sub: 'Each team goes to the closest emergency' },
    priority: { name: 'RescueSync v1', sub: 'Most urgent first, ignores drive time' },
  };
  const KIND_IC = { fire: 'F', rescue: 'R', medical: '+', boat: 'B' };
  let key = 'hotel', rival = 'human', speed = 1, run = null;

  // ---------- setup choices ----------
  $('raceScn').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || (run?.on && !run.done)) return; key = b.dataset.k; for (const x of e.currentTarget.children) x.classList.toggle('on', x === b); prep(); });
  $('raceRival').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b || (run?.on && !run.done)) return; rival = b.dataset.r; for (const x of e.currentTarget.children) x.classList.toggle('on', x === b); prep(); });
  $('raceSpeed').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; speed = +b.dataset.s; for (const x of e.currentTarget.children) x.classList.toggle('on', x === b); if (run?.on && !run.paused) loop(); });
  $('raceGo').addEventListener('click', () => { if (!run || run.done) { prep(); start(); } else if (!run.on) start(); else { run.paused = !run.paused; run.paused ? clearInterval(run.timer) : loop(); syncBtn(); } });
  $('raceReset').addEventListener('click', () => { prep(); });
  $('raceEnd').addEventListener('click', () => { $('raceEnd').hidden = true; });

  const maps = { a: RSMap.live($('raceMapA')), b: RSMap.live($('raceMapB')) };
  RSMap.interactive($('raceMapA'), e => {
    if (!run || rival !== 'human') return;
    const g = e.target.closest('.inc'); run.pick = g ? g.dataset.id : null; draw(); teamPicker();
  });

  function side(policy) {
    const e = createEngine(D, { policy: policy === 'human' ? 'smart' : policy });
    e.load(key); e.setControl({ auto: false, running: false });
    return { e, policy, waited: 0, hist: [], done: false };
  }
  function prep() {
    if (run) clearInterval(run.timer);
    run = { a: side(rival), b: side('smart'), t: 0, on: false, done: false, paused: false, pick: null, seen: {}, waits: [], moves: 0, started: 0 };
    $('raceNameA').textContent = RIVAL[rival].name; $('raceSubA').textContent = RIVAL[rival].sub;
    $('raceEnd').hidden = true; $('racePick').hidden = rival !== 'human';
    $('raceBoard').classList.toggle('human', rival === 'human');
    draw(); chart(); teamPicker(); syncBtn();
  }
  function start() {
    run.on = true; run.started = performance.now();
    for (const s of [run.a, run.b]) if (s.policy !== 'human') { s.e.setControl({ auto: true }); s.e.dispatchAll(); }
    draw(); loop(); syncBtn();
    if (rival === 'human') $('racePickHint').textContent = 'Click an emergency pin on your map.';
  }
  function loop() { clearInterval(run.timer); run.timer = setInterval(tick, 1600 / speed); syncBtn(); }
  function syncBtn() {
    const b = $('raceGo');
    b.textContent = !run.on ? 'Start the race' : run.done ? 'Race again' : run.paused ? 'Carry on' : 'Pause';
    b.classList.toggle('primary', !run.on || run.done || run.paused);
  }
  const waiting = v => v.stats.atRisk + v.stats.injured;
  function tick() {
    for (const s of [run.a, run.b]) {
      if (s.done) continue;
      const v = s.e.view();
      s.waited += waiting(v); s.hist.push(waiting(v));
      if (v.incidents.every(i => i.status === 'resolved') && run.t > 3) { s.done = true; s.doneAt = run.t; continue; }
      s.e.step();
    }
    run.t++;
    if (run.a.done && run.b.done || run.t >= 150) finish();
    draw(); chart(); if (rival === 'human') teamPicker();
  }
  function finish() {
    clearInterval(run.timer); run.done = true; run.on = true; syncBtn();
    const A = run.a.waited, B = run.b.waited, win = B <= A;
    const diff = Math.round(Math.abs(1 - B / Math.max(1, A)) * 100);
    $('raceEndT').textContent = win ? (diff ? `RescueSync wins: ${diff}% less waiting` : 'A draw') : `${RIVAL[rival].name} ${rival === 'human' ? 'win' : 'wins'} this one, by ${diff}%`;
    $('raceEndA').textContent = Math.round(A).toLocaleString('en-IN'); $('raceEndB').textContent = Math.round(B).toLocaleString('en-IN');
    $('raceEndNameA').textContent = RIVAL[rival].name;
    $('raceEndBarA').style.width = (A / Math.max(A, B) * 100) + '%'; $('raceEndBarB').style.width = (B / Math.max(A, B) * 100) + '%';
    $('raceEnd').hidden = false;
    if (rival === 'human') {
      const avg = run.waits.length ? run.waits.reduce((x, y) => x + y, 0) / run.waits.length : null;
      const rec = { when: new Date().toISOString().slice(0, 16).replace('T', ' '), scenario: key, you: Math.round(A), rescuesync: Math.round(B), dispatches: run.moves, avgDecisionSec: avg == null ? '' : +avg.toFixed(1), minutes: run.t };
      const all = study(); all.push(rec); try { localStorage.setItem('rescuesync-study', JSON.stringify(all)); } catch (e) {}
      $('raceEndNote').textContent = `You sent ${run.moves} teams${avg != null ? ` and took ${avg.toFixed(1)} s on average to send the first team to a new emergency` : ''}.`;
      studyTable();
    } else $('raceEndNote').textContent = 'Both maps had the same emergencies, the same teams and the same roads.';
  }

  // ---------- drawing ----------
  function draw() {
    for (const [k, s] of [['a', run.a], ['b', run.b]]) {
      const v = s.e.view();
      maps[k].update(v, { sel: k === 'a' ? run.pick : null, dur: 1600 / speed, trails: false });
      $('raceWait' + k.toUpperCase()).textContent = waiting(v);
      $('raceHelp' + k.toUpperCase()).textContent = v.stats.rescued + v.stats.treated;
      $('raceTotal' + k.toUpperCase()).textContent = Math.round(s.waited).toLocaleString('en-IN');
      $('raceClock').textContent = v.clock;
      if (k === 'a' && rival === 'human' && run.on) {
        // note when each emergency first needs a team, to time the player's decisions
        for (const i of v.incidents) if (i.status === 'open' && i.unmet.length && !i.assigned.length && run.seen[i.id] == null) run.seen[i.id] = performance.now();
      }
    }
    const tot = Math.max(1, run.a.waited, run.b.waited);
    $('raceBarA').style.width = run.a.waited / tot * 100 + '%'; $('raceBarB').style.width = run.b.waited / tot * 100 + '%';
  }
  function chart() {
    const W = 600, H = 170, P = 8, A = run.a.hist, B = run.b.hist, n = Math.max(30, A.length, B.length), mx = Math.max(10, ...A, ...B);
    const line = h => h.map((v, k) => `${(P + k / (n - 1) * (W - 2 * P)).toFixed(1)},${(H - P - v / mx * (H - 2 * P)).toFixed(1)}`).join(' ');
    const area = h => h.length ? `${P},${H - P} ${line(h)} ${(P + (h.length - 1) / (n - 1) * (W - 2 * P)).toFixed(1)},${H - P}` : '';
    if (!A.length) { $('raceChart').innerHTML = '<p class="race-empty">Press <b>Start the race</b>. Two lines will show how many people are still waiting on each side.</p>'; return; }
    $('raceChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <polygon class="ra" points="${area(A)}"/><polygon class="rb" points="${area(B)}"/>
      <polyline class="la" points="${line(A)}"/><polyline class="lb" points="${line(B)}"/></svg>`;
  }

  // ---------- the player's controls ----------
  function teamPicker() {
    if (rival !== 'human') return;
    const v = run.a.e.view(), i = run.pick && v.incidents.find(x => x.id === run.pick && x.status === 'open');
    if (!i) { run.pick = null; $('racePickHint').textContent = run.on ? 'Click an emergency pin on your map.' : 'Press Start, then click an emergency pin on your map.'; $('racePickTeams').innerHTML = ''; return; }
    const needs = i.unmet;
    $('racePickHint').innerHTML = `<b>${esc(i.title)}</b> · ${i.people} at risk · ${i.injured} injured · ${needs.length ? 'needs ' + needs.map(k => v.kinds[k].label.toLowerCase()).join(', ') : 'has all the teams it needs'}`;
    const free = v.teams.filter(t => t.status === 'idle').map(t => ({ t, eta: run.a.e.etaOf(t.id, i.id), fits: needs.includes(t.kind) })).sort((a, b) => b.fits - a.fits || a.eta - b.eta);
    $('racePickTeams').innerHTML = free.length ? free.map(({ t, eta, fits }) => `<button type="button" class="tbtn${fits ? '' : ' dim'}" data-t="${esc(t.id)}"><span class="kb k-${t.kind}">${KIND_IC[t.kind]}</span><span><b>${esc(t.name)}</b><small>${eta} min away${fits ? '' : ' · not needed here'}</small></span></button>`).join('') : '<p class="muted">No free teams right now. Wait for one to finish.</p>';
  }
  $('racePickTeams').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b || !run.on || run.done || !run.pick) return;
    const id = run.pick;
    try { run.a.e.dispatch(b.dataset.t, id); } catch (err) { return; }
    run.moves++;
    if (run.seen[id] != null && run.seen[id] > 0) { run.waits.push((performance.now() - run.seen[id]) / 1000); run.seen[id] = -1; }
    draw(); teamPicker();
  });

  // ---------- user study results ----------
  const study = () => { try { return JSON.parse(localStorage.getItem('rescuesync-study') || '[]'); } catch (e) { return []; } };
  function studyTable() {
    const all = study();
    $('raceStudy').hidden = !all.length;
    if (!all.length) return;
    const won = all.filter(r => r.rescuesync <= r.you).length;
    $('raceStudySum').textContent = `${all.length} game${all.length > 1 ? 's' : ''} played on this device. RescueSync did as well or better in ${won}.`;
    $('raceStudyRows').innerHTML = all.slice(-6).reverse().map(r => `<tr><td>${esc({ hotel: 'Hotel fire', quake: 'Earthquake', flood: 'Flood' }[r.scenario] || r.scenario)}</td><td>${r.you}</td><td>${r.rescuesync}</td><td>${r.dispatches}</td><td>${r.avgDecisionSec === '' ? '–' : r.avgDecisionSec + ' s'}</td></tr>`).join('');
  }
  $('raceStudyCsv').addEventListener('click', () => {
    const rows = [['time', 'scenario', 'waiting_you', 'waiting_rescuesync', 'teams_sent', 'avg_decision_seconds', 'minutes'], ...study().map(r => [r.when, r.scenario, r.you, r.rescuesync, r.dispatches, r.avgDecisionSec, r.minutes])];
    const blob = new Blob([rows.map(r => r.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rescuesync-user-study.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('raceStudyClear').addEventListener('click', () => { try { localStorage.removeItem('rescuesync-study'); } catch (e) {} studyTable(); });

  window.RSRace = { show() { if (!run) prep(); studyTable(); }, hide() { if (run?.on && !run.done && !run.paused) { run.paused = true; clearInterval(run.timer); syncBtn(); } } };
  if (location.hash === '#race') window.RSRace.show();
})();
