// User study on the Race page: consent, a practice game, four counterbalanced games (alone and with
// RescueSync's suggestions), the System Usability Scale, and the researcher's downloads.
// Everything stays in this browser (localStorage) until the researcher downloads it. Only a participant code is kept.
(function () {
  const $ = id => document.getElementById(id);
  if (!$('studyStart') || !self.RSStudy || !self.RSRace) return;
  const ST = self.RSStudy, KEY = 'rescuesync-study-sessions';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NAME = { hotel: 'Hotel fire', quake: 'Earthquake', flood: 'Flood' };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  const save = all => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
  let cur = null;     // the session being run

  function put(sess) { const all = load(), k = all.findIndex(s => s.id === sess.id); if (k >= 0) all[k] = sess; else all.push(sess); save(all); summary(); }
  const dlg = $('studyDlg'), body = $('studyBody');
  function show(html, onSubmit) {
    body.innerHTML = html;
    dlg.onsubmit = e => { e.preventDefault(); const v = e.submitter ? e.submitter.value : ''; if (v === 'cancel') { dlg.close(); return; } onSubmit(new FormData(body.closest('form')), v); };
    if (!dlg.open) dlg.showModal();
    body.querySelector('input,select,button')?.focus();
  }
  const nextCode = () => { const n = load().reduce((m, s) => Math.max(m, ST.codeNum(s.code)), 0) + 1; return 'P' + String(n).padStart(2, '0'); };

  // ---------- 1. consent ----------
  function consent() {
    show(`<h2>Before you start</h2>
      <p>You are invited to try RescueSync, a student project (CS-C Group 10, VIT Pune). You will play coordinator in five short <b>simulated</b> disasters, about 15 minutes in all, then answer 10 short questions. Nothing is real.</p>
      <p>We keep only: a participant code, your role, your experience, your game results and your answers. <b>No name, phone number or email.</b> The results stay on this device until the researcher downloads them, and are reported only as totals.</p>
      <p>Taking part is voluntary. You can stop at any time without giving a reason; your results are then deleted if you ask.</p>
      <div class="st-row"><label for="stCode">Participant code</label><input id="stCode" name="code" required maxlength="12" value="${nextCode()}" pattern="[A-Za-z0-9\\-]+"></div>
      <div class="st-row"><label for="stRole">Your role</label><select id="stRole" name="role" required><option value="">Choose…</option><option value="coordinator">Emergency or safety staff</option><option value="hospital">Hospital staff</option><option value="student">Student</option><option value="other">Other</option></select></div>
      <div class="st-row"><label for="stExp">Experience of emergencies or drills</label><select id="stExp" name="experience" required><option value="">Choose…</option><option value="none">None</option><option value="some">Some (drills, volunteering)</option><option value="professional">Professional</option></select></div>
      <label class="tog"><input type="checkbox" name="ok" required> I have read this and agree to take part.</label>
      <p class="st-acts"><button type="submit" value="cancel" formnovalidate>Cancel</button><button type="submit" class="primary" value="next">Next</button></p>`,
    f => {
      const code = String(f.get('code')).trim().toUpperCase();
      if (load().some(s => s.code === code)) { alert(`${code} is already used on this device. Pick another code.`); return; }
      cur = { id: Date.now().toString(36), code, role: f.get('role'), experience: f.get('experience'), consentAt: new Date().toISOString(), plan: ST.order(ST.codeNum(code)), trials: [], status: 'started' };
      put(cur); intro();
    });
  }
  // ---------- 2. instructions and the practice game ----------
  function intro() {
    show(`<h2>How to play</h2>
      <ol class="st-list"><li>Emergencies appear as pins on <b>your map</b> (left). Click one.</li><li>Pick a free team from the list under the map. The team drives there and helps.</li><li>In some games a dashed box shows <b>what RescueSync suggests</b>. Use it or not: it is your choice.</li><li>Fewer people waiting is better. RescueSync plays the same disaster on its own on the right map.</li></ol>
      <p>First a <b>practice game</b> (not counted). Then four games.</p>
      <p class="st-acts"><button type="submit" value="cancel">Stop</button><button type="submit" class="primary" value="go">Start the practice game</button></p>`,
    (f, v) => { if (v !== 'go') return abort(); dlg.close(); play(ST.PRACTICE, 0); });
  }
  function play(t, n) {
    bar(t, n);
    self.RSRace.playTrial({ scenario: t.scenario, assisted: t.assisted, done: res => {
      cur.trials.push({ n, practice: !!t.practice, ...res, when: new Date().toISOString() }); put(cur);
      setTimeout(() => between(n), 1800);
    } });
    document.getElementById('view-race').scrollIntoView({ block: 'start' });
  }
  function between(n) {
    if (n >= 4) return sus();
    const t = cur.plan[n];
    show(`<h2>${n === 0 ? 'Practice done' : `Game ${n} of 4 done`}</h2>
      <p>Next: <b>game ${n + 1} of 4</b>, ${esc(NAME[t.scenario])}, <b>${t.assisted ? 'with RescueSync\'s suggestions' : 'on your own (no suggestions)'}</b>.</p>
      <p class="st-acts"><button type="submit" value="cancel">Stop the session</button><button type="submit" class="primary" value="go">Start game ${n + 1}</button></p>`,
    (f, v) => { if (v !== 'go') return abort(); dlg.close(); play(t, n + 1); });
  }
  // ---------- 3. the questionnaire ----------
  function sus() {
    bar(null);
    const scale = k => [1, 2, 3, 4, 5].map(x => `<label><input type="radio" name="s${k}" value="${x}" required><span>${x}</span></label>`).join('');
    show(`<h2>Ten short questions</h2>
      <p>About RescueSync <b>with its suggestions</b>. 1 = strongly disagree, 5 = strongly agree.</p>
      <ol class="st-sus">${ST.SUS.map((q, k) => `<li><p>${esc(q)}</p><div class="st-scale" role="radiogroup" aria-label="${esc(q)}"><span class="muted">disagree</span>${scale(k)}<span class="muted">agree</span></div></li>`).join('')}</ol>
      <div class="st-row"><label for="stPrefer">Which did you prefer?</label><select id="stPrefer" name="prefer" required><option value="">Choose…</option><option value="assisted">With RescueSync's suggestions</option><option value="manual">On my own</option><option value="none">No preference</option></select></div>
      <div class="st-row"><label for="stComment">Anything else? (optional, please no names)</label><textarea id="stComment" name="comment" rows="3" maxlength="600"></textarea></div>
      <p class="st-acts"><button type="submit" class="primary" value="done">Finish</button></p>`,
    f => {
      cur.sus = ST.SUS.map((_, k) => +f.get('s' + k)); cur.prefer = f.get('prefer'); cur.comment = String(f.get('comment') || '').slice(0, 600);
      cur.status = 'complete'; cur.doneAt = new Date().toISOString(); put(cur);
      show(`<h2>Thank you</h2><p>That's all. Please hand the device back to the researcher.</p><p class="st-acts"><button type="submit" class="primary" value="close">Close</button></p>`, () => { dlg.close(); cur = null; });
    });
  }
  function abort() {
    if (cur) { cur.status = 'stopped'; put(cur); }
    cur = null; dlg.close(); bar(null); self.RSRace.stopTrial();
  }
  function bar(t, n) {
    $('studyBar').hidden = !t;
    if (t) $('studyBarText').innerHTML = `Study · participant <b>${esc(cur.code)}</b> · ${t.practice ? 'practice game' : `game ${n} of 4`} · ${esc(NAME[t.scenario])} · <b>${t.assisted ? 'with suggestions' : 'on your own'}</b>`;
  }
  $('studyStop').addEventListener('click', () => { if (confirm('Stop this study session? Games played so far are kept, marked as stopped.')) abort(); });

  // ---------- the researcher's panel ----------
  function summary() {
    const all = load(), done = all.filter(s => s.status === 'complete');
    const R = ST.analyse(ST.parseCsv(ST.trialsCsv(done)), ST.parseCsv(ST.susCsv(done)));
    $('studySum').innerHTML = !all.length ? 'No sessions on this device yet.'
      : `${all.length} session${all.length === 1 ? '' : 's'} on this device, ${done.length} complete.` + (R.participants ? ` People waiting (person-minutes, mean): on their own <b>${R.waiting.manual.mean}</b>, with suggestions <b>${R.waiting.assisted.mean}</b>, RescueSync alone <b>${R.waiting.rescuesyncAlone.mean}</b>. SUS <b>${R.sus.mean}</b> (${R.sus.word}).${R.participants < 8 ? ' Too few people for any conclusion yet.' : ''}` : '');
    for (const b of document.querySelectorAll('[data-study-dl]')) b.disabled = !all.length;
  }
  function file(name, text, type) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-study-dl]'); if (!b) return;
    const all = load(), day = new Date().toISOString().slice(0, 10);
    if (b.dataset.studyDl === 'trials') file(`rescuesync-study-trials-${day}.csv`, ST.trialsCsv(all.filter(s => s.status === 'complete')), 'text/csv');
    if (b.dataset.studyDl === 'sus') file(`rescuesync-study-sus-${day}.csv`, ST.susCsv(all.filter(s => s.status === 'complete')), 'text/csv');
    if (b.dataset.studyDl === 'json') file(`rescuesync-study-all-${day}.json`, JSON.stringify(all, null, 1), 'application/json');
  });
  $('studyClear').addEventListener('click', () => { if (confirm('Delete every study session stored on this device? Download them first.')) { save([]); summary(); } });
  $('studyStart').addEventListener('click', () => { if (!cur) consent(); });
  summary();
})();
