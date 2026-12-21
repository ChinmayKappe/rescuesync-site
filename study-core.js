// User study kit, shared by the website (study.js) and the analysis script (experiments/user_study.js).
// Design: each participant plays coordinator on the Race page, alone ("manual") and with RescueSync's
// suggestions ("assisted"), two trials each, in a counterbalanced ABBA order; then fills in the System
// Usability Scale (SUS; Brooke, 1996). RescueSync on its own plays the same disasters on the other map as a
// reference. No names are stored: only a participant code.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSStudy = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // the ten SUS statements, in Brooke's wording (1 = strongly disagree … 5 = strongly agree)
  const SUS = [
    'I think that I would like to use this system frequently.',
    'I found the system unnecessarily complex.',
    'I thought the system was easy to use.',
    'I think that I would need the support of a technical person to be able to use this system.',
    'I found the various functions in this system were well integrated.',
    'I thought there was too much inconsistency in this system.',
    'I would imagine that most people would learn to use this system very quickly.',
    'I found the system very cumbersome to use.',
    'I felt very confident using the system.',
    'I needed to learn a lot of things before I could get going with this system.',
  ];
  // odd items count (answer − 1), even items (5 − answer); the sum times 2.5 gives 0 to 100
  function susScore(a) {
    if (!Array.isArray(a) || a.length !== 10 || a.some(x => !(x >= 1 && x <= 5))) return null;
    return a.reduce((s, x, k) => s + (k % 2 ? 5 - x : x - 1), 0) * 2.5;
  }
  // a rough reading of a SUS score (Bangor, Kortum and Miller, 2009); 68 is about average (Sauro, 2011)
  const susWord = s => s == null ? '' : s >= 85 ? 'excellent' : s >= 72 ? 'good' : s >= 52 ? 'OK' : s >= 39 ? 'poor' : 'awful';

  // the four trials for participant number n: ABBA (odd) or BAAB (even); each condition gets each disaster once
  function order(n) {
    const odd = n % 2 === 1;
    return odd
      ? [{ scenario: 'quake', assisted: false }, { scenario: 'flood', assisted: true }, { scenario: 'quake', assisted: true }, { scenario: 'flood', assisted: false }]
      : [{ scenario: 'quake', assisted: true }, { scenario: 'flood', assisted: false }, { scenario: 'quake', assisted: false }, { scenario: 'flood', assisted: true }];
  }
  const PRACTICE = { scenario: 'hotel', assisted: true, practice: true };
  const codeNum = code => +(String(code).match(/\d+/) || [0])[0];

  // ---------- export ----------
  const csvCell = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCsv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const TRIAL_COLS = ['participant', 'role', 'experience', 'trial', 'scenario', 'condition', 'waiting_player', 'waiting_rescuesync_alone', 'teams_sent', 'sent_as_suggested', 'avg_decision_seconds', 'sim_minutes', 'real_seconds', 'when'];
  function trialsCsv(sessions) {
    const rows = [TRIAL_COLS];
    for (const s of sessions) for (const t of s.trials || []) if (!t.practice)
      rows.push([s.code, s.role, s.experience, t.n, t.scenario, t.assisted ? 'assisted' : 'manual', t.you, t.rescuesync, t.dispatches, t.followed, t.avgDecisionSec, t.minutes, t.seconds, t.when]);
    return toCsv(rows);
  }
  function susCsv(sessions) {
    const rows = [['participant', 'role', 'experience', ...SUS.map((_, k) => 'sus' + (k + 1)), 'sus_score', 'prefer', 'comment']];
    for (const s of sessions) if (s.sus) rows.push([s.code, s.role, s.experience, ...s.sus, susScore(s.sus), s.prefer || '', s.comment || '']);
    return toCsv(rows);
  }
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if (q) { if (c === '"' && text[k + 1] === '"') { cell += '"'; k++; } else if (c === '"') q = false; else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[k + 1] === '\n') k++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const [head, ...body] = rows.filter(r => r.length > 1 || r[0]);
    return body.map(r => Object.fromEntries(head.map((h, k) => [h, r[k]])));
  }

  // ---------- analysis ----------
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const median = a => { const b = [...a].sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : null; };
  function phi(z) { const t = 1 / (1 + 0.2316419 * z), d = 0.3989423 * Math.exp(-z * z / 2); return 1 - d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); }
  // Wilcoxon signed-rank test on paired values: exact for n ≤ 20 (all sign patterns), normal approximation above
  function wilcoxon(a, b) {
    const d = a.map((x, k) => x - b[k]).filter(x => x !== 0), n = d.length;
    if (!n) return { n: 0, W: 0, p: 1, method: 'none' };
    const ab = d.map(x => ({ v: Math.abs(x), s: Math.sign(x) })).sort((x, y) => x.v - y.v);
    let tie = 0;
    for (let k = 0; k < n;) { let j = k; while (j < n && ab[j].v === ab[k].v) j++; const r = (k + 1 + j) / 2; for (let q = k; q < j; q++) ab[q].r = r; tie += (j - k) ** 3 - (j - k); k = j; }
    const Wp = ab.filter(x => x.s > 0).reduce((s, x) => s + x.r, 0), total = n * (n + 1) / 2, W = Math.min(Wp, total - Wp);
    if (n <= 20) {
      // exact: count the sign patterns whose smaller rank sum is as extreme (ranks doubled to keep ties whole)
      const R = ab.map(x => Math.round(x.r * 2)), max = R.reduce((s, x) => s + x, 0);
      let f = new Array(max + 1).fill(0); f[0] = 1;
      for (const r of R) { const g = f.slice(); for (let s = r; s <= max; s++) g[s] += f[s - r]; f = g; }
      const lim = Math.round(W * 2), all = 2 ** n;
      let tail = 0; for (let s = 0; s <= lim; s++) tail += f[s];
      return { n, W, p: Math.min(1, 2 * tail / all), method: 'exact' };
    }
    const mu = total / 2, sdv = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24 - tie / 48), z = (Wp - mu) / sdv;
    return { n, W, z: +z.toFixed(2), p: Math.min(1, 2 * (1 - phi(Math.abs(z)))), method: 'normal' };
  }
  // rows: trial rows (as in trialsCsv, parsed or built); sus: SUS rows
  function analyse(rows, susRows = []) {
    const num = x => x === '' || x == null ? null : +x;
    const by = new Map();
    for (const r of rows) {
      const p = by.get(r.participant) || { code: r.participant, role: r.role, experience: r.experience, manual: [], assisted: [], alone: [], decManual: [], decAssisted: [], sent: 0, followed: 0 };
      const cond = r.condition === 'assisted' ? 'assisted' : 'manual';
      p[cond].push(num(r.waiting_player)); p.alone.push(num(r.waiting_rescuesync_alone));
      const dec = num(r.avg_decision_seconds); if (dec != null) p[cond === 'assisted' ? 'decAssisted' : 'decManual'].push(dec);
      if (cond === 'assisted') { p.sent += num(r.teams_sent) || 0; p.followed += num(r.sent_as_suggested) || 0; }
      by.set(r.participant, p);
    }
    const P = [...by.values()].filter(p => p.manual.length && p.assisted.length).map(p => ({
      code: p.code, role: p.role, experience: p.experience, manual: mean(p.manual), assisted: mean(p.assisted), alone: mean(p.alone),
      decManual: p.decManual.length ? mean(p.decManual) : null, decAssisted: p.decAssisted.length ? mean(p.decAssisted) : null,
      followedShare: p.sent ? p.followed / p.sent : null,
    }));
    const M = P.map(p => p.manual), A = P.map(p => p.assisted), S = P.map(p => p.alone);
    const pairsDec = P.filter(p => p.decManual != null && p.decAssisted != null);
    const sus = susRows.map(r => num(r.sus_score) ?? susScore(Array.from({ length: 10 }, (_, k) => num(r['sus' + (k + 1)])))).filter(x => x != null);
    const prefer = {}; for (const r of susRows) if (r.prefer) prefer[r.prefer] = (prefer[r.prefer] || 0) + 1;
    const r2 = x => x == null ? null : +x.toFixed(2);
    return {
      participants: P.length, incomplete: by.size - P.length,
      waiting: { manual: { mean: r2(mean(M)), median: r2(median(M)), sd: r2(sd(M)) }, assisted: { mean: r2(mean(A)), median: r2(median(A)), sd: r2(sd(A)) }, rescuesyncAlone: { mean: r2(mean(S)), median: r2(median(S)) } },
      assistedVsManual: { better: P.filter(p => p.assisted < p.manual).length, worse: P.filter(p => p.assisted > p.manual).length, change: mean(M) ? r2((mean(A) - mean(M)) / mean(M) * 100) : null, wilcoxon: wilcoxon(A, M) },
      manualVsAlone: { rescuesyncBetter: P.filter(p => p.alone < p.manual).length, wilcoxon: wilcoxon(M, S) },
      decisionSeconds: { manual: r2(mean(pairsDec.map(p => p.decManual))), assisted: r2(mean(pairsDec.map(p => p.decAssisted))), wilcoxon: wilcoxon(pairsDec.map(p => p.decAssisted), pairsDec.map(p => p.decManual)) },
      followedShare: r2(mean(P.map(p => p.followedShare).filter(x => x != null))),
      sus: { n: sus.length, mean: r2(mean(sus)), sd: r2(sd(sus)), median: r2(median(sus)), word: susWord(mean(sus)) }, prefer,
      perParticipant: P.map(p => ({ ...p, manual: r2(p.manual), assisted: r2(p.assisted), alone: r2(p.alone), decManual: r2(p.decManual), decAssisted: r2(p.decAssisted), followedShare: r2(p.followedShare) })),
    };
  }
  return { SUS, susScore, susWord, order, PRACTICE, codeNum, trialsCsv, susCsv, toCsv, parseCsv, analyse, wilcoxon, mean, sd, median, TRIAL_COLS };
});
