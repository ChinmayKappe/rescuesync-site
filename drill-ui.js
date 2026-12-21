// Mock drill page: start and end a drill, the script of test texts, live measurements and the report.
// Uses what app.js shares in window.RSApp (state, act, loadCity, ...) and RSDrill (drill.js).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('view-drill') || !self.RSDrill || !self.RSApp) return;
  const D = self.RSDrill, A = self.RSApp, { act, loadCity, DATA, CITY_LIST, esc, toast, showCopy } = A;
  let V = null;
  const LANG = { en: 'English', hi: 'Hindi', mr: 'Marathi', gu: 'Gujarati', ta: 'Tamil', bn: 'Bengali', te: 'Telugu' };
  const phoneNo = p => '+9190000000' + String(p).replace(/\D/g, '').padStart(2, '0');   // made-up test numbers for Play
  let script = null, scriptCity = null, last = '';

  $('drillCity').innerHTML = CITY_LIST.map(c => `<option value="${esc(c.key)}">${esc(c.name)}${c.country && c.country !== 'India' ? ', ' + esc(c.country) : ''}</option>`).join('');

  async function planFor(city) {
    if (scriptCity === city && script) return script;
    await loadCity(city);
    script = D.plan(city, RSCityKit.streets(DATA.CITIES[city])); scriptCity = city;
    return script;
  }
  const drillCity = () => V && V.drill && V.scenario.city;
  const running = () => !!(V && V.drill && V.drill.ended == null);

  function phones() {
    const live = A.mode === 'live', o = location.origin;
    $('drillPhones').innerHTML = live ? `<ul>
        <li><b>Public phones</b> (volunteers): text the SMS or WhatsApp number of your gateway. It forwards to <code>${esc(o)}/api/sms</code>. Use a test number, never a real helpline.</li>
        <li><b>Crews</b>: open <code>${esc(o)}/team.html</code>, pick the team, allow location.</li>
        <li><b>Hospital desk</b>: open <code>${esc(o)}/hospital.html</code> and confirm patients when they arrive.</li>
        <li><b>Coordinator</b>: this website, on the command centre.</li></ul>`
      : `<p>This copy runs in your browser only, so real phones cannot reach it. Use <b>Play</b> to send each scripted text from here and watch what happens.</p>
         <p class="muted">For a drill with real phones, run the server (<code>npm start</code>) on a laptop or a cloud host and connect an SMS gateway. See docs/mock-drill.md.</p>`;
  }

  function stats(R) {
    const s = R.summary, m = x => x == null ? '–' : x + ' min';
    $('drillStats').innerHTML = [[s.incidents, 'Incidents reported'], [m(s.median.toDispatch), 'Median to dispatch'], [m(s.median.toArrive), 'Median to arrive'],
      [`${s.closed}/${s.incidents}`, 'Closed and verified'], [`${s.scriptedArrived}/${s.scripted}`, 'Scripted texts received']]
      .map(([v, l]) => `<div><b>${esc(v)}</b><span>${l}</span></div>`).join('');
  }

  function table(R) {
    const rows = (R ? R.injects : script.map(s => ({ ...s, arrived: false }))).map(x => {
      const s = script.find(y => y.n === x.n);
      const res = !x.arrived ? (running() ? '<span class="muted">waiting</span>' : '')
        : `${esc(x.at)} · ${x.incident ? esc(x.incident) + ' ' + esc(x.type) : x.act && /^ask/.test(x.act) ? 'asked where' : 'update'}${x.typeOk == null ? '' : x.typeOk ? ' <span class="ok">✓</span>' : ' <span class="no">✗ expected ' + esc(x.expected) + '</span>'}`;
      return `<tr><td>${x.n}</td><td>${s.min}</td><td>${esc(s.phone)}</td><td>${esc(LANG[s.lang] || s.lang)}</td><td class="tx" lang="${esc(s.lang)}">${esc(s.text)}<br><span class="muted">${esc(s.note)}</span></td><td>${res}</td><td>${running() && !x.arrived ? `<button type="button" data-play="${x.n}">Play</button>` : ''}</td></tr>`;
    }).join('');
    $('drillScript').innerHTML = `<thead><tr><th>#</th><th>Minute</th><th>Phone</th><th>Language</th><th>Text</th><th>What happened</th><th></th></tr></thead><tbody>${rows}</tbody>`;
  }

  async function update(v) {
    if (!v) return;
    V = v;
    const city = drillCity() || $('drillCity').value || 'pune';
    if (drillCity() && document.activeElement !== $('drillCity')) $('drillCity').value = city;
    await planFor(city);
    const run = running(), R = v.drill ? D.report(v, script) : null;
    const key = JSON.stringify([city, v.drill, R && R.injects.map(x => [x.arrived, x.incident, x.act]), R && R.summary, A.mode]);
    $('drillStart').hidden = run; $('drillEnd').hidden = !run;
    $('drillStatus').textContent = !v.drill ? 'No drill running. Starting one clears the current scenario.'
      : run ? `${v.drill.name} is running: minute ${v.t}${v.realtime ? ' (real time)' : ' (simulation speed)'}. The command centre shows a DRILL badge.`
      : `${v.drill.name} ended after ${v.drill.ended} min. Download the report below.`;
    $('drillReport').disabled = !R;
    if (key === last) return;
    last = key;
    phones();
    if (R) stats(R); else $('drillStats').innerHTML = '';
    table(R);
  }

  $('drillCity').addEventListener('change', () => { last = ''; update(A.V); });
  $('drillStart').addEventListener('click', async () => {
    const city = $('drillCity').value, now = new Date();
    if (V && V.drill && V.drill.ended == null) return;
    await act('drill', { action: 'start', key: `${city}-fire`, name: $('drillName').value.trim() || 'Mock drill', start: now.getHours() * 60 + now.getMinutes(), realtime: $('drillReal').checked });
    toast('Drill started. Everything from now on is an exercise.', { always: true });
  });
  $('drillEnd').addEventListener('click', async () => {
    if (!confirm('End the drill? The clock stops and the report is final.')) return;
    await act('drill', { action: 'end' });
    await act('control', { running: false });
  });
  $('drillScript').addEventListener('click', e => {
    const b = e.target.closest('[data-play]'); if (!b) return;
    const s = script.find(x => x.n === +b.dataset.play);
    b.disabled = true;
    act('sms', { from: phoneNo(s.phone), text: s.text, name: s.phone });
  });
  $('drillPrint').addEventListener('click', () => window.print());
  $('drillReport').addEventListener('click', () => {
    if (!V || !V.drill) return;
    const text = D.markdown(D.report(V, script)), name = `drill-report-${scriptCity}-${new Date().toISOString().slice(0, 10)}.md`;
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(`Saved ${name}`, { always: true });
    } catch { showCopy(text); }
  });
  self.RSDrillUI = { update };
})();
