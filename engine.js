// RescueSync coordination engine.
// Pure logic, no DOM and no I/O: the Node.js server runs it as the single source of truth,
// and the browser runs the same file when no server is reachable (offline demo mode).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.createEngine = factory;
})(typeof self !== 'undefined' ? self : this, function createEngine(D, hooks = {}) {
  const { KINDS, HAZARD_KIND, TYPE_LABEL, SCENARIOS } = D;
  const ST = D.STREETS || { x: { 0: '', 200: '', 400: '', 600: '', 800: '', 1000: '' }, y: { 0: '', 200: '', 400: '', 600: '' }, arterial: { x: [], y: [] } };
  const C = D.COMMS || (typeof RSComms !== 'undefined' ? RSComms : require('./comms.js'));
  const TYPES = Object.keys(TYPE_LABEL);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const num = (v, lo, hi, def) => { v = Number(v); return Number.isFinite(v) ? clamp(v, lo, hi) : def; };
  const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const fmtClock = m => { m = ((Math.floor(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

  let S;
  const VERSION = 3;
  const inside = (r, p, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
  const noise = (a, b) => { let h = 2166136261; for (const c of a + '|' + b) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };

  // ---------- road network ----------
  // Roads run along the city grid. Closures (a hotel site, debris, a flooded bridge) are rectangles that cut
  // the roads passing through them. Boats ignore water closures. Routes are the quickest path by travel time,
  // with main roads about 25% faster and the last stretch off the road (a driveway, a yard) at half speed.
  const RX = Object.keys(ST.x).map(Number).sort((a, b) => a - b), RY = Object.keys(ST.y).map(Number).sort((a, b) => a - b);
  const OFF = 0.5, M_PER_UNIT = 5;
  const nets = new Map();

  // ---------- real-city road graph ----------
  // A real city (public/cities/<key>.js, from OpenStreetMap / Overture Maps) is a graph of a few thousand
  // junctions. Speeds follow the road class; closures cut every road segment that crosses them. Routes use
  // Dijkstra with a binary heap; one shortest-path tree per starting junction is cached, so a team's travel
  // time to every incident comes from a single search.
  const KIT = D.CITYKIT || (typeof RSCityKit !== 'undefined' ? RSCityKit : (typeof require === 'function' ? require('./citykit.js') : null));
  const CITY_F = [1.45, 1.3, 1.2, 1.1, 0.95, 0.7];
  // traffic (public/traffic.js): each road's speed is also multiplied by a factor for the time of day or a live feed;
  // the factors are worked out once per hour of the scenario clock (or when live speeds change)
  const TR = D.TRAFFIC || (typeof RSTraffic !== 'undefined' ? RSTraffic : (typeof require === 'function' ? require('./traffic.js') : null));
  // spread from real map data (public/spread.js): which ground and roads a flood covers, which cells a fire can reach
  const SP = D.SPREAD || (typeof RSSpread !== 'undefined' ? RSSpread : (typeof require === 'function' ? require('./spread.js') : null));
  const nowMin = () => (SCENARIOS[S.key]?.start || 0) + S.t;
  const tKey = () => TR && S.traffic ? TR.key(S.traffic, nowMin()) : 'off';
  const tFac = (main, name) => TR && S.traffic ? TR.factor(S.traffic, main, name, nowMin()) : 1;
  function cityTF(g) {
    const k = tKey();
    if (g.tf && g.tf.k === k) return g.tf.a;
    const a = new Float32Array(g.E.length);
    g.E.forEach((e, n) => { a[n] = tFac(e.cl <= 2, e.name); });
    g.tf = { k, a };
    return a;
  }
  const cities = () => D.CITIES || (typeof self !== 'undefined' && self.RS_CITIES) || {};
  const cityOf = key => { const sc = SCENARIOS[key || (S && S.key)]; return sc && sc.city ? cities()[sc.city] || null : null; };
  const graphs = new Map();
  function cityGraph(pack) {
    if (graphs.has(pack.key)) return graphs.get(pack.key);
    const id = new Map(), X = [], Y = [], adj = [], E = [];
    const node = (x, y) => { const k = (x + 50) * 4000 + (y + 50); let n = id.get(k); if (n == null) { n = X.length; id.set(k, n); X.push(x); Y.push(y); adj.push([]); } return n; };
    for (const [cl, ni, , p, main] of pack.roads) {
      if (!main) continue;
      for (let k = 2; k < p.length; k += 2) {
        const a = node(p[k - 2], p[k - 1]), b = node(p[k], p[k + 1]);
        if (a === b) continue;
        const e = E.length; E.push({ a, b, len: Math.hypot(X[a] - X[b], Y[a] - Y[b]), f: CITY_F[cl] || 1, cl, name: ni >= 0 ? pack.names[ni] : '' });
        adj[a].push(e); adj[b].push(e);
      }
    }
    const cell = 20, grid = new Map();
    for (let n = 0; n < X.length; n++) { const g = Math.floor(X[n] / cell) * 1000 + Math.floor(Y[n] / cell); if (!grid.has(g)) grid.set(g, []); grid.get(g).push(n); }
    const g = { X, Y, adj, E, grid, cell, blocked: new Map(), trees: new Map() };
    graphs.set(pack.key, g);
    return g;
  }
  // does the segment a-b cross the rectangle r? (Liang-Barsky clipping)
  function segHits(r, ax, ay, bx, by) {
    let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
    for (const [p, q] of [[-dx, ax - r.x], [dx, r.x + r.w - ax], [-dy, ay - r.y], [dy, r.y + r.h - ay]]) {
      if (p === 0) { if (q < 0) return false; continue; }
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
    return true;
  }
  function cityBlocked(g, closed) {
    const key = closed.map(c => c.id).join(',');
    if (g.blocked.has(key)) return g.blocked.get(key);
    const b = new Uint8Array(g.E.length);
    if (closed.length) g.E.forEach((e, n) => { if (closed.some(c => segHits(c, g.X[e.a], g.Y[e.a], g.X[e.b], g.Y[e.b]))) b[n] = 1; });
    const out = { key, b };
    g.blocked.set(key, out);
    return out;
  }
  function nearestNode(g, p, bl) {
    const gx = Math.floor(p.x / g.cell), gy = Math.floor(p.y / g.cell);
    for (let r = 0; r <= 12; r++) {
      let best = -1, bd = Infinity;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const n of g.grid.get((gx + i) * 1000 + gy + j) || []) {
          if (!g.adj[n].some(e => !bl.b[e])) continue;
          const d = Math.hypot(g.X[n] - p.x, g.Y[n] - p.y); if (d < bd) { bd = d; best = n; }
        }
      }
      if (best >= 0 && bd <= (r + 1) * g.cell) return best;
    }
    return -1;
  }
  function cityTree(g, src, bl) {
    const tf = cityTF(g), ck = bl.key + '|' + g.tf.k + '|' + src;
    if (g.trees.has(ck)) { const t = g.trees.get(ck); g.trees.delete(ck); g.trees.set(ck, t); return t; }
    const n = g.X.length, D2 = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
    const hk = [], hv = [];                     // binary heap of (cost, node)
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const pa = (i - 1) >> 1; if (hk[pa] <= k) break; hk[i] = hk[pa]; hv[i] = hv[pa]; i = pa; } hk[i] = k; hv[i] = v; };
    const pop = () => { const v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hk[c + 1] < hk[c]) c++; if (hk[c] >= lk) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = lk; hv[i] = lv; } return v; };
    D2[src] = 0; push(0, src);
    while (hk.length) {
      const k0 = hk[0], u = pop();
      if (k0 > D2[u]) continue;
      for (const e of g.adj[u]) {
        if (bl.b[e]) continue;
        const E = g.E[e], v = E.a === u ? E.b : E.a, nd = D2[u] + E.len / (E.f * tf[e]);
        if (nd < D2[v]) { D2[v] = nd; prev[v] = e; push(nd, v); }
      }
    }
    const t = { D: D2, prev };
    g.trees.set(ck, t);
    if (g.trees.size > 120) g.trees.delete(g.trees.keys().next().value);
    return t;
  }
  function cityRoute(pack, c, from, to) {
    if (dist(from, to) < 22) return [{ x: to.x, y: to.y, f: OFF, name: '' }];
    const g = cityGraph(pack), bl = cityBlocked(g, closedFor(c));
    const A = nearestNode(g, from, bl), B = nearestNode(g, to, bl);
    if (A < 0 || B < 0) return [{ x: to.x, y: to.y, f: OFF * 0.6, name: '' }];
    const t = cityTree(g, A, bl);
    if (!Number.isFinite(t.D[B])) return [{ x: to.x, y: to.y, f: OFF * 0.6, name: '' }];      // cut off: cross-country, slowly
    const pts = [];
    const tf = cityTF(g);
    for (let v = B; v !== A;) { const E = g.E[t.prev[v]]; pts.unshift({ x: g.X[v], y: g.Y[v], f: E.f * tf[t.prev[v]], b: E.f, m: E.cl <= 2, name: E.name }); v = E.a === v ? E.b : E.a; }
    return [...(Math.hypot(g.X[A] - from.x, g.Y[A] - from.y) > 1 ? [{ x: g.X[A], y: g.Y[A], f: OFF, name: '' }] : []), ...pts, { x: to.x, y: to.y, f: OFF, name: '' }]
      .filter((p, n, a) => n === 0 ? dist(p, from) > 0.5 : dist(p, a[n - 1]) > 0.5);
  }
  function cityStreetAt(pack, p, maxd = 26) {
    const g = cityGraph(pack), gx = Math.floor(p.x / g.cell), gy = Math.floor(p.y / g.cell), r = Math.ceil(maxd / g.cell);
    let best = null;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const n of g.grid.get((gx + i) * 1000 + gy + j) || []) {
      const d = Math.hypot(g.X[n] - p.x, g.Y[n] - p.y);
      if (d > maxd || (best && d >= best.d)) continue;
      const e = g.adj[n].map(k => g.E[k]).find(e => e.name);
      if (e) best = { d, name: e.name };
    }
    return best ? best.name : '';
  }
  function closedFor(cls) { return (S.closures || []).filter(c => c.active && !(c.water && cls === 'boat')); }
  function netFor(cls) {
    const closed = closedFor(cls), key = cls + '|' + closed.map(c => c.id).join(',') + '|' + tKey();
    if (nets.has(key)) return nets.get(key);
    const edges = [];
    const addLine = (v, at, lo, hi, name, f) => {
      const cuts = new Set([lo, hi, ...(v ? RY : RX)]);
      for (const c of closed) {
        if (v && at > c.x && at < c.x + c.w) { cuts.add(c.y); cuts.add(c.y + c.h); }
        if (!v && at > c.y && at < c.y + c.h) { cuts.add(c.x); cuts.add(c.x + c.w); }
      }
      const pts = [...cuts].filter(k => k >= lo && k <= hi).sort((a, b) => a - b);
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = v ? { x: at, y: pts[k] } : { x: pts[k], y: at }, b = v ? { x: at, y: pts[k + 1] } : { x: pts[k + 1], y: at };
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (closed.some(c => inside(c, mid))) continue;
        edges.push({ a, b, len: dist(a, b), f: f * tFac(f > 1, name), b0: f, name });
      }
    };
    for (const x of RX) addLine(true, x, RY[0], RY[RY.length - 1], ST.x[x], (ST.arterial?.x || []).includes(x) ? 1.25 : 1);
    for (const y of RY) addLine(false, y, RX[0], RX[RX.length - 1], ST.y[y], (ST.arterial?.y || []).includes(y) ? 1.25 : 1);
    const net = { edges, key };
    nets.set(key, net);
    return net;
  }
  function attach(net, p) {
    let best = null;
    for (const e of net.edges) {
      const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, L2 = dx * dx + dy * dy || 1;
      const u = clamp(((p.x - e.a.x) * dx + (p.y - e.a.y) * dy) / L2, 0, 1), q = { x: e.a.x + u * dx, y: e.a.y + u * dy }, d = dist(p, q);
      if (!best || d < best.d) best = { e, q, d, u };
    }
    return best;
  }
  const nk = p => Math.round(p.x) + ',' + Math.round(p.y);
  const cls = t => t.kind === 'boat' ? 'boat' : 'road';
  let routeCache = new Map();
  // quickest route from a point to a point for a kind of vehicle: [{x, y, f, name}], each point with the speed
  // factor of the stretch that ends there
  function route(c, from, to) {
    const ck = c + '|' + nk(from) + '|' + nk(to) + '|' + (S.closures || []).filter(x => x.active).map(x => x.id).join(',') + '|' + tKey();
    if (routeCache.has(ck)) return routeCache.get(ck);
    const pack = cityOf();
    if (pack) { const r = cityRoute(pack, c, from, to); routeCache.set(ck, r); if (routeCache.size > 4000) routeCache = new Map(); return r; }
    const net = netFor(c), A = attach(net, from), B = attach(net, to);
    let out;
    // two places in the same site or the same city block are reached directly, on foot or by the driveway
    const site = (S.closures || []).find(x => x.active && x.site && inside(x, from) && inside(x, to));
    const blk = p => [Math.floor(p.x / 200), Math.floor(p.y / 200)].join();
    const offRoad = p => !RX.some(x => Math.abs(p.x - x) < 14) && !RY.some(y => Math.abs(p.y - y) < 14);
    const direct = (site || (offRoad(from) && offRoad(to) && blk(from) === blk(to))) && dist(from, to) < 260;
    if (direct) out = [{ x: to.x, y: to.y, f: OFF, name: '' }];
    else if (!A || !B) out = [{ x: to.x, y: to.y, f: OFF, name: '' }];
    else {
      const adj = new Map(), P = new Map();
      const link = (a, b, len, f, name, b0) => {
        const ka = nk(a), kb = nk(b); P.set(ka, a); P.set(kb, b);
        if (!adj.has(ka)) adj.set(ka, []); if (!adj.has(kb)) adj.set(kb, []);
        adj.get(ka).push({ k: kb, w: len / f, f, name, b0 }); adj.get(kb).push({ k: ka, w: len / f, f, name, b0 });
      };
      for (const e of net.edges) if (e !== A.e && e !== B.e) link(e.a, e.b, e.len, e.f, e.name, e.b0);
      const qa = { ...A.q, tag: 'A' }, qb = { ...B.q, tag: 'B' };
      for (const [E, q] of [[A.e, A.q], [B.e, B.q]]) { link(E.a, q, dist(E.a, q), E.f, E.name, E.b0); link(q, E.b, dist(q, E.b), E.f, E.name, E.b0); }
      if (A.e === B.e) link(A.q, B.q, dist(A.q, B.q), A.e.f, A.e.name, A.e.b0);
      // Dijkstra over ~60 nodes: a plain array is fast enough
      const src = nk(qa), dst = nk(qb), D2 = new Map([[src, 0]]), prev = new Map(), done = new Set();
      for (;;) {
        let u = null, du = Infinity;
        for (const [k, v] of D2) if (!done.has(k) && v < du) { u = k; du = v; }
        if (u == null || u === dst) break;
        done.add(u);
        for (const e of adj.get(u) || []) { const nd = du + e.w; if (nd < (D2.get(e.k) ?? Infinity)) { D2.set(e.k, nd); prev.set(e.k, { k: u, f: e.f, name: e.name, b0: e.b0 }); } }
      }
      if (!D2.has(dst)) out = [{ x: to.x, y: to.y, f: OFF * 0.6, name: '' }];      // cut off: go cross-country, slowly
      else {
        const pts = [];
        for (let k = dst; k !== src; k = prev.get(k).k) { const pr = prev.get(k), pt = P.get(k); pts.unshift({ x: pt.x, y: pt.y, f: pr.f, b: pr.b0, m: pr.b0 > 1, name: pr.name }); }
        out = [...(A.d > 1 ? [{ x: A.q.x, y: A.q.y, f: OFF, name: '' }] : []), ...pts.filter((p, n, a) => n === 0 || dist(p, a[n - 1]) > 0.5), { x: to.x, y: to.y, f: OFF, name: '' }]
          .filter((p, n, a) => n === 0 ? dist(p, from) > 0.5 : dist(p, a[n - 1]) > 0.5);
      }
    }
    routeCache.set(ck, out);
    return out;
  }
  const travel = (kind, from, path) => { let m = 0, at = from; for (const p of path) { m += dist(at, p) / (KINDS[kind].speed * p.f); at = p; } return m; };
  const mainRoad = path => { const len = {}; let at = null; for (const p of path) { if (at && p.name) len[p.name] = (len[p.name] || 0) + dist(at, p); at = p; } return Object.entries(len).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
  function streetAt(p) {
    const pack = cityOf();
    if (pack) return cityStreetAt(pack, p);
    let best = null;
    for (const x of RX) { const d = Math.abs(p.x - x); if (!best || d < best.d) best = { d, name: ST.x[x] }; }
    for (const y of RY) { const d = Math.abs(p.y - y); if (d < best.d) best = { d, name: ST.y[y] }; }
    return best.d < 26 ? best.name : '';
  }
  // a short human description of a point: the landmark it is in or next to, else the nearest street
  function describe(p) {
    const sc = SCENARIOS[S.key];
    const l = (sc.landmarks || []).find(l => inside(l, p, 30)) || (sc.hospitals || []).map(h => ({ x: h.x - 35, y: h.y - 30, w: 70, h: 60, label: h.name })).find(l => inside(l, p, 30));
    if (l) return { label: l.label.replace(/,.*$/, ''), x: p.x, y: p.y, area: { x: p.x - 45, y: p.y - 45, w: 90, h: 90 }, prec: 'gps' };
    const s2 = streetAt(p) || (cityOf() ? cityStreetAt(cityOf(), p, 90) : ST.x[RX.reduce((a, b) => Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a)]);
    return { label: s2 ? 'near ' + s2 : 'shared location', x: p.x, y: p.y, area: { x: p.x - 45, y: p.y - 45, w: 90, h: 90 }, prec: 'gps' };
  }

  function fail(msg) { const e = new Error(msg); e.status = 400; throw e; }
  function log(text, alert) {
    const e = { t: S.t, text, alert: !!alert };
    S.log.unshift(e); S.log = S.log.slice(0, 100);
    hooks.onLog?.(e, S);
  }
  const inc = id => S.incidents.find(i => i.id === id);
  const team = id => S.teams.find(t => t.id === id);
  const openInc = () => S.incidents.filter(i => i.status === 'open');

  // ---------- lifecycle ----------
  function load(key) {
    const sc = SCENARIOS[key] || fail('Unknown scenario');
    const keep = S ? { running: S.running, speed: S.speed, auto: S.auto } : { running: true, speed: 2, auto: false };
    S = {
      v: VERSION, key, t: 0, ...keep, rev: (S?.rev || 0) + 1,
      nextId: sc.incidents.length + 1,
      incidents: sc.incidents.map(i => ({ ...i, reported: 0, firstHelp: null, status: 'open', hist: [], sms: 0, heard: i.heard ? i.heard.slice() : [i.src], sources: i.heard ? i.heard.length : 1, proof: newProof() })),
      teams: sc.teams.map(t => ({ ...t, status: 'idle', target: null, path: [], trail: [[t.x, t.y]], gps: { spd: 0, hdg: 0, at: 0, src: 'sim' }, km: 0 })),
      hospitals: sc.hospitals.map((h, n) => ({ ...h, id: h.id || 'H' + (n + 1) })),
      closures: (sc.closures || []).map(c => ({ ...c, active: true })),
      traffic: { mode: S?.traffic?.mode || hooks.traffic || 'off', live: {}, rev: 0 },
      stats: { rescued: 0, treated: 0, responses: [] },
      log: [], fired: [], radio: [], threads: [], smsFired: [], nextThread: 1,
    };
    nets.clear(); routeCache = new Map();
    log(`Scenario started: ${sc.name}. ${S.incidents.length} incidents reported.`, true);
  }
  function restore(saved) {
    if (saved && saved.drill && saved.drill.base && !SCENARIOS[saved.key] && SCENARIOS[saved.drill.base]) drillScenario(saved.drill.base, saved.drill.start);
    if (!saved || saved.v !== VERSION || !SCENARIOS[saved.key] || !Array.isArray(saved.incidents)) return false;
    S = saved; S.traffic ||= { mode: hooks.traffic || 'off', live: {}, rev: 0 }; nets.clear(); routeCache = new Map(); return true;
  }
  function say(team, text) {
    const e = { t: S.t, team: team.id, kind: team.kind, text };
    S.radio.unshift(e); S.radio = S.radio.slice(0, 60);
    hooks.onRadio?.(e, S);
  }

  // ---------- needs and priority ----------
  function needs(i) {
    const n = [], hz = HAZARD_KIND[i.type], pk = i.type === 'flood' ? 'boat' : 'rescue';
    if (hz && i.hazard > 5) n.push(hz);
    if (i.people > 0.5) { if (!n.includes(pk)) n.push(pk); if (i.people > 10) n.push(pk); }
    if (i.injured > 0.5) { n.push('medical'); if (i.injured > 6) n.push('medical'); }
    return n;
  }
  const assigned = i => S.teams.filter(t => t.target === i.id);
  function unmet(i) {
    const left = needs(i);
    for (const t of assigned(i)) { const k = left.indexOf(t.kind); if (k >= 0) left.splice(k, 1); }
    return left;
  }
  // weights of the priority score; the experiment varies them to test how sensitive the results are
  const W = { hazard: 0.35, people: 1.6, injured: 2.2, worse: 12, wait: 0.6, cover: 22, ...(hooks.weights || {}) };
  function factors(i, o = {}) {
    const nd = needs(i), cover = nd.length ? (nd.length - unmet(i).length) / nd.length : 1;
    const wait = (i.firstHelp == null ? S.t - i.reported : 0) + (o.later || 0);
    const hz = o.hazard ?? i.hazard, pp = o.people ?? i.people, jj = o.injured ?? i.injured;
    return [
      { label: 'Hazard intensity', pts: hz * W.hazard },
      { label: 'People at risk', pts: Math.min(pp, 25) * W.people },
      { label: 'Injured', pts: Math.min(jj, 15) * W.injured },
      { label: 'Getting worse', pts: i.trend > 0 ? W.worse : 0 },
      { label: 'Waiting for help', pts: Math.min(wait, 30) * W.wait },
      { label: 'Already covered', pts: -cover * W.cover },
    ];
  }
  const score = i => i.status !== 'open' ? 0 : clamp(Math.round(8 + factors(i).reduce((s, f) => s + f.pts, 0)), 0, 100);
  // spread prediction: the score the incident will have in m minutes if no more help arrives. A worsening fire or
  // flood with nobody fighting it grows 2 points of hazard a minute, and above 80 people at risk start getting hurt,
  // the same rules the simulation itself uses.
  function forecast(i, m = 10) {
    if (i.status !== 'open') return { score: 0, hazard: 0, people: 0, injured: 0 };
    const hzKind = HAZARD_KIND[i.type], fought = assigned(i).some(t => t.kind === hzKind && t.status === 'onsite');
    let hz = i.hazard, pp = i.people, jj = i.injured;
    if (i.trend > 0 && !fought) for (let k = 0; k < m; k++) { hz = Math.min(100, hz + 2); if (hz > 80 && pp > 0) { pp = Math.max(0, pp - 0.15); jj += 0.15; } }
    const sc = clamp(Math.round(8 + factors(i, { hazard: hz, people: pp, injured: jj, later: m }).reduce((s, f) => s + f.pts, 0)), 0, 100);
    return { score: sc, hazard: Math.round(hz), people: Math.round(pp), injured: Math.round(jj) };
  }
  // urgency used to choose between incidents: today's score plus half of the rise expected in the next 10 minutes
  const urgency = i => { const s0 = score(i); return s0 + 0.5 * Math.max(0, forecast(i).score - s0); };
  // the score an incident would have if its teams left; used before pulling a team away
  const rawScore = i => clamp(Math.round(8 + factors(i).reduce((s, f) => s + Math.max(0, f.pts), 0)), 0, 100);
  // travel time in whole minutes along the road: the planned route for a team on its way, a fresh route otherwise
  const etaMin = (t, i) => t.target === i.id && t.status === 'enroute' && t.path?.length ? travel(t.kind, t, t.path) : travel(t.kind, t, route(cls(t), t, i));
  const eta = (t, i) => Math.max(1, Math.ceil(etaMin(t, i) - 0.05));

  // ---------- recommendations ----------
  // Which free team goes where. Policies (hooks.policy):
  //   smart    (default) RescueSync: greedy on value per minute of travel, using the 10-minute spread forecast
  //   priority RescueSync v1: highest score first, then the quickest team by road
  //   optimal  each round, the assignment of free teams that minimises urgency-weighted arrival time (Hungarian method)
  //   nearest  each free team goes to the closest incident that needs its kind
  //   fcfs     incidents served in the order they were reported
  //   tiered   (experiment) critical incidents (score 60 or more) by value per minute, then the rest nearest-first
  //   wspt     (experiment) people helped per minute of team time, ignoring the score (Smith's rule)
  //   next     RescueSync next (experiments/travel.js): smart, but a team's value counts only the people that kind of
  //            team can help (4 points each), and an idle team is not sent far when a busy team nearby will get
  //            there at least a minute sooner. Chosen on separate tuning scenarios; not yet the default.
  const POLICY = hooks.policy || 'smart', NEXT = POLICY === 'next';
  // value of sending a team: urgency plus 2 points per person waiting, divided by the drive. LAMBDA sets how strongly
  // travel time counts; 1 was chosen on separate tuning scenarios, 0 ignores travel, large values approach nearest-first.
  const LAMBDA = hooks.lambda ?? 1;
  // TEAM_TIME (experiment, off by default) also counts the minutes the team will spend on site, so a team is not
  // tied up on a long job when it could finish several short ones nearby: value per minute of the team's time
  const TEAM_TIME = hooks.teamTime ?? 0;
  // minutes a team of kind k is expected to spend at incident i, from the same rates the simulation uses
  function serviceMin(i, k) {
    const hz = HAZARD_KIND[i.type], pk = i.type === 'flood' ? 'boat' : 'rescue';
    let m = 0;
    if (k === hz) m = Math.max(m, Math.max(0, i.hazard - 5) / 6);
    if (k === pk) m = Math.max(m, i.people / ((i.people > 10 ? 2 : 1) * (i.hazard > 70 ? 0.5 : 1)));
    if (k === 'medical') m = Math.max(m, i.injured / ((i.injured > 6 ? 2 : 1) * 0.7));
    return m;
  }
  // people a team of kind k helps directly: rescuers and boats take people out, medics treat the injured
  const helped = (i, k) => k === 'medical' ? i.injured : k === (i.type === 'flood' ? 'boat' : 'rescue') ? i.people : 0.5 * (i.people + i.injured);
  // KIND_AWARE (experiment, off by default): the people term counts only the people this kind of team can help,
  // KIND_AWARE points each, instead of 2 points for everyone at the incident
  const KIND_AWARE = hooks.kindAware ?? (NEXT ? 4 : 0), U_SCALE = hooks.urgencyScale ?? 1;
  // ADDITIVE (experiment, off by default): value minus ADDITIVE points per minute of driving, instead of a ratio
  const ADDITIVE = hooks.additive ?? 0;
  const benefit = (i, k) => U_SCALE * urgency(i) + (KIND_AWARE && k ? KIND_AWARE * helped(i, k) : 2 * (i.people + i.injured));
  const value = (i, e, k) => ADDITIVE ? benefit(i, k) - ADDITIVE * e
    : benefit(i, k) / Math.pow(e + 3 + (TEAM_TIME && k ? TEAM_TIME * serviceMin(i, k) : 0), LAMBDA);
  // LOOKAHEAD (experiment, off by default): before sending an idle team far, check whether a team of the same kind
  // that is busy nearby will finish and get there at least LOOKAHEAD minutes sooner; if so, wait for it and keep the
  // idle team free. Finishing time comes from serviceMin at the incident the busy team is working on.
  const LOOKAHEAD = hooks.lookahead ?? (NEXT ? 1 : 0);
  function soonest(i, k) {
    let best = Infinity, who = null;
    for (const t of S.teams) {
      if (t.kind !== k || t.status !== 'onsite' || !t.target || t.target === i.id) continue;
      const at = inc(t.target); if (!at) continue;
      const m = serviceMin(at, k) + etaMin(t, i);
      if (m < best) { best = m; who = t; }
    }
    return { m: best, t: who };
  }
  const slotsOf = list => list.flatMap(i => unmet(i).map(k => ({ i, k })));
  function hungarian(cost) {          // square matrix, returns column chosen for each row (minimum total cost)
    const n = cost.length, INF = 1e18, u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = Array(n + 1).fill(INF), used = Array(n + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let d = INF, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) {
          const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < d) { d = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const ans = Array(n); for (let j = 1; j <= n; j++) ans[p[j] - 1] = j - 1; return ans;
  }
  function assign(policy) {
    if (policy === 'next') policy = 'smart';           // the same greedy, with the value and look-ahead set above
    const free = S.teams.filter(t => t.status === 'idle'), out = [];
    const open = openInc();
    if (policy === 'priority' || policy === 'fcfs') {
      const order = policy === 'fcfs' ? open.sort((a, b) => a.reported - b.reported || +a.id.slice(1) - +b.id.slice(1)) : open.sort((a, b) => score(b) - score(a));
      const taken = new Set();
      for (const { i, k } of slotsOf(order)) {
        let best = null;
        for (const t of free) { if (taken.has(t.id) || t.kind !== k) continue; const e = eta(t, i); if (!best || e < best.eta) best = { t, eta: e }; }
        if (best) { taken.add(best.t.id); out.push({ type: 'send', i, t: best.t, eta: best.eta, k }); } else out.push({ type: 'open', i, k });
      }
      return out;
    }
    const slots = slotsOf(open);
    if (policy === 'optimal') {
      const n = Math.max(slots.length, free.length), U = slots.map(x => urgency(x.i)), BIG = 1e6;
      const cost = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => {
        if (a >= slots.length) return 0;                         // a spare team stays free
        if (b >= free.length) return U[a] * 60;                 // a need left without a team costs an hour of waiting
        return free[b].kind === slots[a].k ? U[a] * eta(free[b], slots[a].i) : BIG;
      }));
      const pick = hungarian(cost);
      slots.forEach((x, a) => { const b = pick[a]; if (b < free.length && free[b].kind === x.k) out.push({ type: 'send', i: x.i, t: free[b], eta: eta(free[b], x.i), k: x.k }); else out.push({ type: 'open', ...x }); });
      return out.sort((a, b) => score(b.i) - score(a.i));
    }
    if (policy === 'smart' && hooks.global) {
      // (experiment) the assignment of free teams that maximises the total value, instead of greedy pairs
      const n = Math.max(slots.length, free.length), BIG = 1e6;
      const V = slots.map(x => free.map(t => t.kind === x.k ? value(x.i, eta(t, x.i), x.k) : null));
      const top = Math.max(1, ...V.flat().filter(v => v != null));
      const cost = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => a >= slots.length || b >= free.length ? top : V[a][b] == null ? BIG : top - V[a][b]));
      const pick = hungarian(cost);
      slots.forEach((x, a) => { const b = pick[a]; if (b < free.length && V[a][b] != null) out.push({ type: 'send', i: x.i, t: free[b], eta: eta(free[b], x.i), k: x.k }); else out.push({ type: 'open', ...x }); });
      return out.sort((a, b) => urgency(b.i) - urgency(a.i));
    }
    // smart, nearest and the experiments: greedy over (team, need) pairs
    const pairs = [], crit = new Set(policy === 'tiered' ? open.filter(i => score(i) >= 60).map(i => i.id) : []);
    const soon = LOOKAHEAD && policy === 'smart' ? slots.map(x => soonest(x.i, x.k).m) : null;
    slots.forEach((x, n) => { for (const t of free) if (t.kind === x.k) {
      const e = eta(t, x.i);
      if (soon && soon[n] + LOOKAHEAD <= e) continue;          // a busy team nearby will get there sooner
      const val = policy === 'nearest' ? -e
        : policy === 'wspt' ? (helped(x.i, x.k) + 0.5) / (e + 1 + serviceMin(x.i, x.k))
        : policy === 'tiered' ? (crit.has(x.i.id) ? 1e6 + value(x.i, e, x.k) : -e)
        : value(x.i, e, x.k);
      pairs.push({ n, t, eta: e, val });
    } });
    pairs.sort((a, b) => b.val - a.val || score(slots[b.n].i) - score(slots[a.n].i));
    const usedT = new Set(), usedS = new Set();
    for (const pr of pairs) {
      if (usedT.has(pr.t.id) || usedS.has(pr.n)) continue;
      usedT.add(pr.t.id); usedS.add(pr.n);
      out.push({ type: 'send', i: slots[pr.n].i, t: pr.t, eta: pr.eta, k: slots[pr.n].k });
    }
    slots.forEach((x, n) => { if (!usedS.has(n)) out.push({ type: 'open', ...x }); });
    return out.sort((a, b) => urgency(b.i) - urgency(a.i));
  }
  function recommend() {
    const recs = assign(POLICY), taken = new Set(recs.filter(r => r.t).map(r => r.t.id));
    return recs.map(r => {
      if (r.type !== 'open') return r;
      if (POLICY !== 'smart' && POLICY !== 'priority' && POLICY !== 'tiered' && !NEXT) return { type: 'gap', i: r.i, k: r.k };
      const si = score(r.i);
      let pull = null;
      for (const t of S.teams) {
        // only teams still travelling are redirected: pulling a team off a job it has started wastes the trip
        if (t.kind !== r.k || taken.has(t.id) || !t.target || t.target === r.i.id) continue;
        if (t.status !== 'enroute' && !hooks.redirectOnsite) continue;
        const from = inc(t.target), gap = si - rawScore(from);
        if (gap >= 25 && (!pull || gap > pull.gap)) pull = { t, from, gap };
      }
      if (pull) { taken.add(pull.t.id); return { type: 'redirect', i: r.i, t: pull.t, from: pull.from, eta: eta(pull.t, r.i), k: r.k }; }
      return { type: 'gap', i: r.i, k: r.k };
    });
  }
  function why(r) {
    const i = r.i, bits = [];
    if (i.people >= 1) bits.push(`${Math.round(i.people)} at risk`);
    if (i.injured >= 1) bits.push(`${Math.round(i.injured)} injured`);
    if (i.trend > 0) bits.push('getting worse');
    if (i.firstHelp == null && S.t - i.reported >= 3) bits.push(`no help for ${S.t - i.reported} min`);
    const f = forecast(i);
    if ((POLICY === 'smart' || NEXT) && f.score - score(i) >= 8) bits.push(`will reach ${f.score} in 10 min`);
    if (r.type === 'send') bits.push(POLICY === 'smart' || NEXT ? `best ${KINDS[r.k].label.toLowerCase()} team for the drive (${r.eta} min)` : `quickest free ${KINDS[r.k].label.toLowerCase()} team by road`);
    if (r.type === 'gap' && LOOKAHEAD) { const w = soonest(i, r.k); if (w.t && w.m < 60) bits.push(`${w.t.name} finishes nearby and should get there in about ${Math.ceil(w.m)} min`); }
    if (r.type === 'redirect') bits.push(`pull from ${r.from.id}, which is less urgent (${rawScore(r.from)} without teams)`);
    return bits.join(' · ');
  }

  // ---------- actions ----------
  function dispatch(teamId, incId) {
    const t = team(teamId) || fail('Unknown team'), i = inc(incId) || fail('Unknown incident');
    if (i.status !== 'open') fail('Incident is already resolved');
    if (t.target === i.id) return;
    const prev = t.target ? inc(t.target) : null;
    t.target = i.id; t.status = 'enroute'; t.path = route(cls(t), t, i); t.live = null;
    if (i.sent == null) i.sent = S.t;               // first dispatch, for drill reports
    const m = eta(t, i), road = mainRoad(t.path);
    log(prev ? `${t.name} redirected from ${prev.id} to ${i.id}, ETA ${m} min.` : `${t.name} dispatched to ${i.id} (${i.title}), ETA ${m} min${road ? ' via ' + road : ''}.`);
    say(t, prev ? C.radio.redirect(t, prev.id, i.id, t.id + S.t) : C.radio.dispatch(t, i, road, t.id + i.id + S.t));
    notify(i, th => C.reply.dispatched(th, t.name, m, th.id + t.id), 'd');
    S.rev++;
  }
  function dispatchAll() { recommend().forEach(r => r.type !== 'gap' && dispatch(r.t.id, r.i.id)); }

  function report(input) {
    const r = {
      title: str(input.title, 80) || 'Unnamed report',
      type: TYPES.includes(input.type) ? input.type : fail('Unknown incident type'),
      x: num(input.x, 0, 1000, 500), y: num(input.y, 0, 600, 300),
      people: num(input.people, 0, 500, 0), injured: num(input.injured, 0, 500, 0),
      hazard: input.type === 'medical' ? 0 : num(input.hazard, 0, 100, 50),
      src: str(input.src ?? input.source, 40) || 'Unknown',
    };
    // how deep the water is, when the report says ("waist deep", "3 feet of water"), in metres
    if (r.type === 'flood' && input.depth != null && input.depth !== '') { r.depth = num(input.depth, 0, 6, null); r.depthSaid = str(input.depthSaid, 40) || null; }
    const area = input.area && [input.area.x, input.area.y, input.area.w, input.area.h].every(Number.isFinite) ? input.area : null;
    r.trend = input.trend != null ? (input.trend > 0 ? 1 : 0) : (r.hazard >= 60 ? 1 : 0);
    S.rev++;
    // the same emergency reported again: close by, or inside the place a text message named, and of a matching kind
    const same = i => i.type === r.type || (HAZARD_KIND[i.type] === HAZARD_KIND[r.type] && r.type !== 'medical' && i.type !== 'medical');
    const hint = C.hints(input.hint || ''), overlap = i => hint.filter(w => C.hints(i.title).includes(w)).length;
    const twin = openInc().filter(i => same(i) && (dist(i, r) < 45 || (area && inside(area, i)))).sort((a, b) => overlap(b) - overlap(a) || dist(a, r) - dist(b, r))[0];
    if (twin) {
      // a citizen's text usually describes people already counted, so it can raise the numbers but not add to them
      if (input.merge === 'max') { twin.people = Math.max(twin.people, r.people); twin.injured = Math.max(twin.injured, r.injured); }
      else { twin.people += r.people; twin.injured += r.injured; }
      twin.hazard = Math.max(twin.hazard, r.hazard);
      if (r.depth != null && twin.type === 'flood') { twin.depth = r.depth; twin.depthSaid = r.depthSaid; twin.depthFrom = r.src; }   // the latest depth heard
      if (r.src === 'SMS') twin.sms = (twin.sms || 0) + 1;
      if (r.trend > 0) twin.trend = 1;
      twin.sources++;
      if (!twin.heard.includes(r.src)) twin.heard.push(r.src);
      log(`New report "${r.title}" (${r.src}) merged into ${twin.id}. ${twin.sources} sources now.`, true);
      return { id: twin.id, merged: true };
    }
    const i = { ...r, id: 'I' + S.nextId++, reported: S.t, firstHelp: null, status: 'open', sources: 1, hist: [], sms: r.src === 'SMS' ? 1 : 0, heard: [r.src], proof: newProof() };
    if (r.depth != null) i.depthFrom = r.src;
    S.incidents.push(i);
    log(`New incident ${i.id}: ${i.title} (${r.src}).`, true);
    return { id: i.id, merged: false };
  }

  // A field team reports its own status from the responder screen
  function teamStatus(teamId, status) {
    const t = team(teamId) || fail('Unknown team');
    if (status === 'onsite') {
      const i = t.target ? inc(t.target) : fail('Team has no assignment');
      arrive(t, i, ' (reported by team)');
    } else if (status === 'idle') {
      const was = t.target;
      t.status = 'idle'; t.target = null; t.path = [];
      log(`${t.name} reports available${was ? `, left ${was}` : ''}.`);
    } else if (status === 'done') {
      // the crew taps "Job done": the danger is over and everyone is out; patients still need an ambulance
      const i = t.target ? inc(t.target) : fail('Team has no assignment');
      if (t.status !== 'onsite') arrive(t, i, ' (reported by team)');
      i.hazard = 0; i.trend = 0; i.people = 0;
      if (i.injured > 0 && !S.teams.some(x => x.target === i.id && x.kind === 'medical')) log(`${t.name} reports ${i.id} done, ${Math.round(i.injured)} injured still need an ambulance.`, true);
      proofOf(i).crew = [t.name];
      resolveIfDone(i);
      if (i.status === 'resolved') proofOf(i).done.what += ' (tapped Job done on the phone)';
      else { t.status = 'idle'; t.target = null; t.path = []; }
    } else fail('Status must be onsite, done or idle');
    S.rev++;
  }
  // A field team corrects the numbers at its incident
  function updateIncident(incId, input) {
    const i = inc(incId) || fail('Unknown incident');
    if (i.status !== 'open') fail('Incident is already resolved');
    const ch = [];
    for (const k of ['people', 'injured', 'hazard']) if (input[k] != null && input[k] !== '') { const v = num(input[k], 0, k === 'hazard' ? 100 : 500, i[k]); if (Math.round(v) !== Math.round(i[k])) ch.push(`${k} ${Math.round(i[k])}→${Math.round(v)}`); i[k] = v; }
    if (input.trend != null) i.trend = input.trend > 0 ? 1 : 0;
    if (i.type === 'flood' && input.depth != null && input.depth !== '') {
      const d = Math.round(num(input.depth, 0, 6, i.depth ?? 0) * 10) / 10;
      if (d !== i.depth) { ch.push(`water ${d} m deep`); i.depth = d; i.depthSaid = null; i.depthFrom = 'field team'; }
    }
    if (ch.length) log(`${i.id} updated from the field: ${ch.join(', ')}.`, true);
    resolveIfDone(i);
    S.rev++;
  }
  function setControl(c) {
    if (c.running != null) S.running = !!c.running;
    if (c.speed != null) S.speed = c.speed === 'real' || Math.abs(c.speed - REAL) < 1e-9 ? REAL : [1, 2, 4].includes(+c.speed) ? +c.speed : S.speed;
    if (c.auto != null && !!c.auto !== S.auto) {
      S.auto = !!c.auto;
      log(S.auto ? 'Auto-dispatch on: recommendations are approved automatically.' : 'Auto-dispatch off: coordinator approves each dispatch.');
      if (S.auto) dispatchAll();
    }
    S.rev++;
  }

  // ---------- simulation step (1 tick = 1 minute) ----------
  function arrive(t, i, note = '') {
    t.x = i.x; t.y = i.y; t.status = 'onsite'; t.path = [];
    if (i.firstHelp == null) { i.firstHelp = S.t; S.stats.responses.push(S.t - i.reported); }
    if (!i.proof.arrived) i.proof.arrived = { t: S.t, team: t.name, how: note ? 'team tapped Arrived' : 'GPS shows the team on site' };
    log(`${t.name} arrived at ${i.id}${note}.`);
    say(t, C.radio.arrive(t, i, t.id + i.id));
    notify(i, th => C.reply.arrived(th, t.name, th.id + t.id), 'a');
  }
  // ---------- proof that an emergency is over ----------
  // An incident is only closed when four separate things agree: the team got there (GPS or the team's own tap),
  // the team says the job is done, every patient is handed over at a hospital, and the person who reported it
  // confirms they are safe (a reply to our text, or the control room's call back).
  function newProof() { return { arrived: null, done: null, patients: 0, hospital: null, handover: null, reporter: null, asked: null }; }
  const proofOf = i => i.proof || (i.proof = newProof());
  function checks(i) {
    const p = proofOf(i);
    return [
      { k: 'arrived', ok: !!p.arrived, t: p.arrived?.t, text: p.arrived ? `${p.arrived.team} reached the scene: ${p.arrived.how}` : 'Waiting for a team to reach the scene' },
      { k: 'done', ok: !!p.done, t: p.done?.t, text: p.done ? `${p.done.team} reported the job done: ${p.done.what}` : 'Waiting for the team to report the job done' },
      { k: 'hospital', ok: i.status !== 'open' && (!p.patients || !!p.handover), t: p.handover?.t, text: i.status === 'open' && Math.round(i.injured) > 0 ? `${Math.round(i.injured)} injured still to be treated and handed over` : i.status === 'open' && !p.patients ? 'No injured so far' : !p.patients ? 'No patients to hand over' : p.handover ? `${p.handover.hospital} confirmed ${p.patients} patient${p.patients === 1 ? '' : 's'} received` : `Waiting for ${p.hospital || 'the hospital'} to confirm ${p.patients} patient${p.patients === 1 ? '' : 's'}` },
      { k: 'reporter', ok: !!p.reporter, t: p.reporter?.t, text: p.reporter ? `Reporter confirmed safe: ${p.reporter.how}` : p.asked ? `Asked the reporter to confirm (${p.asked.how})` : 'The reporter will be asked to confirm' },
    ];
  }
  function verify() {
    for (const i of S.incidents) {
      if (i.status !== 'resolved' || i.closed != null) continue;
      const p = proofOf(i), since = S.t - p.done.t;
      if (p.patients && !p.handover && since >= 1 && !hooks.realHospitals) { p.handover = { t: S.t, hospital: p.hospital || 'Hospital' }; log(`${p.handover.hospital} confirmed receiving ${p.patients} patient${p.patients === 1 ? '' : 's'} from ${i.id}.`); }
      // the reporter: a text thread gets a question; other reports get a call back from the control room
      const th = S.threads.find(x => x.incident === i.id);
      if (!p.asked) {
        p.asked = { t: S.t, how: th ? 'text sent' : 'call back' };
        if (th) {
          const again = EN(th) && th.msgs.some(m => m.dir === 'out' && /Are you and everyone with you safe now/.test(m.text));
          out(th, again ? 'The crew says the job is done again. Is everyone safe now? Reply YES, or tell me what you still need.' : C.reply.confirm ? C.reply.confirm(th, th.id) : C.reply.resolved(th, th.id));
        }
      } else if (!p.reporter && !th && since >= 2) {
        const src = String(i.src || '');
        p.reporter = { t: S.t, how: /alarm|sensor|gauge|feed|alert|usgs|gdacs|imd/i.test(src) ? `the ${src.toLowerCase()} has gone quiet` : /team|police|crew/i.test(src) ? `the ${src.toLowerCase()} that reported it confirmed` : 'the control room called the caller back' };
      }
      else if (!p.reporter && th && since >= 3 && !hooks.realPublic && !S.drill && !th.real) { th.msgs.push({ t: S.t, dir: 'in', text: C.reply.safeReply ? C.reply.safeReply(th.id, th.lang) : 'Yes we are safe now, thank you' }); th.last = S.t; p.reporter = { t: S.t, how: 'replied YES to our text' }; }
      if (checks(i).every(c => c.ok)) { i.closed = S.t; log(`${i.id} closed and verified: team on site, job done, ${p.patients ? 'patients handed over, ' : ''}reporter confirmed safe.`, true); }
    }
  }
  function resolveIfDone(i) {
    if (i.status !== 'open' || needs(i).length) return;
    i.status = 'resolved'; i.done = S.t;
    if (S.closures.some(c => c.flood === i.id && c.active)) floodRoads(i.id, false, true);
    { const p = proofOf(i), on = S.teams.filter(t => t.target === i.id && t.status === 'onsite'); p.done = { t: S.t, team: (on.length ? on.map(t => t.name) : p.crew || []).join(', ') || 'Field team', what: [HAZARD_KIND[i.type] === 'fire' && i.type !== 'medical' ? 'fire out' : i.type === 'flood' ? 'water danger over' : null, 'everyone out', p.patients ? 'injured treated' : null].filter(Boolean).join(', ') }; }
    for (const t of S.teams) if (t.target === i.id) { t.status = 'idle'; t.target = null; t.path = []; say(t, C.radio.progress(t, i, 'clear', t.id + i.id)); }
    log(`${i.id} resolved: ${i.title}. Checking before it is closed.`, true);
  }
  // ---------- mock drill ----------
  // A drill runs on a real city map with its real stations and hospitals but no made-up incidents: everything
  // comes from people with real phones (texts to the test number, the responder screen, the hospital screen).
  // The clock runs in real time (one minute a minute) and nothing answers for the public on its own.
  const REAL = 1 / 30;     // speed at which one scenario minute takes one real minute (2 s per minute at 1x)
  const DRILL_RE = /^\s*(?:\[?\s*(?:mock\s*)?drill\s*\]?|exercise)\s*[:.\-–—!]*\s*/i;
  function drillScenario(base, start) {
    const sc = SCENARIOS[base] || fail('Unknown scenario');
    const key = 'drill:' + base;
    // a drill can be any kind of emergency, so a city drill gets the city's boats too (the fire set has none)
    const flood = sc.city && SCENARIOS[sc.city + '-flood'], have = new Set(sc.teams.map(t => t.id));
    const teams = sc.teams.concat(flood && !sc.teams.some(t => t.kind === 'boat') ? flood.teams.filter(t => t.kind === 'boat' && !have.has(t.id)).slice(0, 2) : []);
    SCENARIOS[key] = { ...sc, teams, name: `Drill: ${sc.cityName || sc.name}`, start: Number.isFinite(+start) ? ((+start % 1440) + 1440) % 1440 : sc.start,
      incidents: [], events: [], sms: [], closures: [], landmarks: sc.landmarks || [], drill: true };
    return key;
  }
  function drill(o = {}) {
    if (o.action === 'end') {
      if (!S.drill || S.drill.ended != null) fail('No drill is running');
      S.drill.ended = S.t; S.drill.endedAt = +o.now || Date.now();
      log(`Drill ended after ${S.t} min. ${S.incidents.length} incident${S.incidents.length === 1 ? '' : 's'} reported, ${S.incidents.filter(i => i.closed != null).length} closed and verified.`, true);
      S.rev++;
      return S.drill;
    }
    if (o.action !== 'start') fail('action must be start or end');
    const base = String(o.key || '').startsWith('drill:') ? String(o.key).slice(6) : String(o.key || S.key).replace(/^drill:/, '');
    const start = o.start != null ? +o.start : null;
    const key = drillScenario(base, start);
    load(key);
    S.drill = { name: str(o.name, 80) || 'Mock drill', base, start: SCENARIOS[key].start, startedAt: +o.now || Date.now(), ended: null, endedAt: null };
    S.running = true; S.auto = false;
    if (o.realtime !== false) S.speed = REAL;
    log(`Drill started: ${S.drill.name}. This is an exercise. Texts to the test number, the responder screen and the hospital screen are the only inputs.`, true);
    S.rev++;
    return S.drill;
  }
  // ---------- traffic ----------
  // mode: off, typical (time of day) or live; live speeds come from a provider or from the control room
  function setTraffic(o = {}) {
    const T = S.traffic;
    if (o.mode != null) { if (!TR || !TR.MODES.includes(o.mode)) fail('Traffic mode must be off, typical or live'); T.mode = o.mode; }
    if (o.live && typeof o.live === 'object') {      // a feed: { "Road name": ratio of current to free-flow speed }
      for (const [k, v] of Object.entries(T.live)) if (v.src === (o.src || 'feed')) delete T.live[k];   // a new reading replaces the old one
      for (const [k, v] of Object.entries(o.live)) { const r = Number(v && v.ratio != null ? v.ratio : v); if (k && Number.isFinite(r)) T.live[String(k).slice(0, 120)] = { ratio: clamp(r, 0.05, 1), src: o.src || 'feed', t: S.t }; }
    }
    if (o.road) {                                    // the control room reports a jam on one road, or clears it
      o.road = String(o.road).slice(0, 120);
      const r = Number(o.ratio);
      if (o.clear || !Number.isFinite(r)) delete T.live[o.road];
      else { T.live[o.road] = { ratio: clamp(r, 0.05, 1), src: 'control room', t: S.t }; if (T.mode === 'off') T.mode = 'live'; }
      log(o.clear ? `Traffic cleared on ${o.road}.` : `Heavy traffic reported on ${o.road}.`, true);
    }
    T.rev++; routeCache = new Map(); nets.clear();
    rerouteFaster();
    return T;
  }
  // the road a team is already on is re-priced for the traffic now (a copy: cached routes are shared)
  const reprice = path => path.map(p => p.b == null ? p : { ...p, f: p.b * tFac(p.m, p.name) });
  // teams on the way switch to a route that is now at least half a minute quicker
  function rerouteFaster() {
    for (const t of S.teams) {
      if (t.status !== 'enroute' || t.live || !t.path) continue;
      const i = inc(t.target), np = route(cls(t), t, i), cur = reprice(t.path);
      t.path = travel(t.kind, t, np) < travel(t.kind, t, cur) - 0.5 ? np : cur;
    }
  }

  // ---------- road closures ----------
  function setClosure(c, on, note) { setClosures([c], on, note); }
  // close or open several stretches of road at once; teams on the way are re-routed once, after all of them
  function setClosures(list, on, note, label) {
    const changed = [];
    for (const c of list) {
      let cl = S.closures.find(x => x.id === c.id);
      if (!cl && on) S.closures.push(cl = { ...c, active: true });
      else if (cl) cl.active = on;
      if (cl) changed.push(cl);
    }
    routeCache = new Map();
    S.rev++;
    if (note) log(note + '.', true);
    // teams on the way take a new route if theirs is affected
    for (const t of S.teams) {
      if (t.status !== 'enroute' || t.live) continue;
      const i = inc(t.target), old = travel(t.kind, t, t.path), np = route(cls(t), t, i), nm = travel(t.kind, t, np);
      const hit = on && changed.find(cl => !(cl.water && t.kind === 'boat') && t.path.some((p, n) => { const a = n ? t.path[n - 1] : t; return inside(cl, { x: (a.x + p.x) / 2, y: (a.y + p.y) / 2 }); }));
      if (hit || nm < old - 0.5) {
        t.path = np;
        if (hit) say(t, C.radio.reroute(t, label || hit.label, mainRoad(np), t.id + S.t));
      }
    }
  }

  // ---------- spread from real map data ----------
  // the water now and in 10 minutes for a flood, the cells a fire not being fought can reach in 10 and 30 minutes.
  // Shown to the control room only: dispatch and scoring do not use it.
  const spreadCache = new Map();
  function spreadOf(i) {
    const pack = cityOf();
    if (!SP || !pack || i.status !== 'open' || !(i.type === 'flood' || i.type === 'fire' || i.type === 'trapped')) return null;
    const hz = HAZARD_KIND[i.type], fought = assigned(i).some(t => t.kind === hz && t.status === 'onsite'), growing = i.trend > 0 && !fought;
    const later = forecast(i, 10).hazard;
    if (i.type === 'flood') {
      if (!pack.terrain) return null;
      const d = SP.depth(i), d10 = SP.depth(i, later), closed = S.closures.some(c => c.flood === i.id && c.active);
      const key = [i.id, i.x, i.y, d.m.toFixed(2), d10.m.toFixed(2), growing, closed].join('|');
      if (spreadCache.has(key)) return spreadCache.get(key);
      const F = SP.flood(pack, i.x, i.y, d.m), R = SP.wetRoads(pack, F);
      const F2 = growing && d10.m > d.m ? SP.flood(pack, i.x, i.y, d10.m) : F, R2 = F2 === F ? R : SP.wetRoads(pack, F2);
      const out = { kind: 'flood', mode: F.mode, near: F.near, above: F.above, depth: Math.round(d.m * 10) / 10, depth10: Math.round(d10.m * 10) / 10, from: d.from, said: i.depthSaid || null,
        ha: Math.round(F.ha * 10) / 10, ha10: Math.round(F2.ha * 10) / 10, roads: R.names.slice(0, 8), roadCount: R.names.length,
        roads10: R2.names.filter(n => !R.names.includes(n)).slice(0, 6), growing, closed, cut: R.cells.length };
      spreadCache.set(key, out);
      return out;
    }
    if (!pack.cover) return null;
    const key = [i.id, i.x, i.y, growing].join('|');
    if (spreadCache.has(key)) return spreadCache.get(key);
    let out = { kind: 'fire', growing, fought };
    if (growing) {
      const a = SP.fire(pack, i.x, i.y, 10), b = SP.fire(pack, i.x, i.y, 30);
      out = { ...out, b10: a.buildings, b30: b.buildings, ha10: Math.round(a.ha * 100) / 100, ha30: Math.round(b.ha * 100) / 100 };
    }
    spreadCache.set(key, out);
    return out;
  }
  // close (or reopen) the roads under water around a flood to vehicles: boats still go
  function floodRoads(incId, on, quiet) {
    const i = inc(incId) || fail('Unknown incident'), pack = cityOf();
    if (i.type !== 'flood') fail('Only a flood closes roads');
    if (!on) {
      const mine = S.closures.filter(c => c.flood === i.id && c.active);
      if (mine.length) setClosures(mine, false, quiet ? `Roads under water near ${i.title} reopened as the flood is over` : `Roads under water near ${i.title} reopened`);
      return { closed: 0 };
    }
    if (i.status !== 'open') fail('Incident is already resolved');
    if (!SP || !pack || !pack.terrain) fail('No ground heights for this map');
    const F = SP.flood(pack, i.x, i.y, SP.depth(i).m), R = SP.wetRoads(pack, F), w = F.cell, cols = Math.round(1000 / w);
    // join the cut cells of each row into runs, one closed stretch per run
    const list = [];
    for (let k = 0; k < R.cells.length; k++) {
      const c0 = R.cells[k], row = Math.floor(c0 / cols);
      let c1 = c0;
      while (k + 1 < R.cells.length && R.cells[k + 1] === c1 + 1 && Math.floor((c1 + 1) / cols) === row) c1 = R.cells[++k];
      const x = (c0 % cols) * w, y = row * w;
      list.push({ id: `fl-${i.id}-${c0}`, label: `Water on the road near ${i.title}`, x, y, w: (c1 - c0 + 1) * w, h: w, water: true, hidden: true, flood: i.id });
    }
    S.closures.filter(c => c.flood === i.id && c.active && !list.some(l => l.id === c.id)).forEach(c => { c.active = false; });
    if (!list.length) { log(`${i.id}: no road is under ${SP.DEEP * 100} cm of water here, so none was closed.`, true); S.rev++; return { closed: 0 }; }
    const names = R.names.slice(0, 3).join(', ') + (R.names.length > 3 ? ` and ${R.names.length - 3} more` : '');
    setClosures(list, true, `${names || 'Roads'} near ${i.title} closed to vehicles: water ${SP.DEEP * 100} cm or deeper. Boats can still go`, 'water on the road');
    return { closed: list.length, roads: R.names };
  }

  // ---------- hospitals: beds and handovers, from the hospital's own screen ----------
  const hosp = id => S.hospitals.find((h, n) => (h.id || 'H' + (n + 1)) === id) || fail('Unknown hospital');
  function hospitalBeds(id, beds) {
    const h = hosp(id), b = Math.round(num(beds, 0, 5000, NaN));
    if (!Number.isFinite(b)) fail('Beds must be a number from 0 to 5000');
    const was = Math.round(h.beds); h.beds = b; S.rev++;
    if (b !== was) log(`${h.name} updated free beds: ${was} → ${b}.`);
    return { id: h.id, beds: b };
  }
  // the hospital confirms it received an incident's patients: the third of the four checks
  function handover(incId, input = {}) {
    const i = inc(incId) || fail('Unknown incident'), p = proofOf(i), h = input.hospital ? hosp(input.hospital) : S.hospitals.find(x => x.name === p.hospital);
    if (!p.patients && !(+input.count > 0)) fail('No patients from this incident to confirm');
    if (+input.count > 0) p.patients = Math.max(p.patients, Math.round(num(input.count, 1, 500, 1)));
    p.handover = { t: S.t, hospital: h ? h.name : p.hospital || 'Hospital', by: str(input.by, 40) || 'hospital screen' };
    log(`${p.handover.hospital} confirmed receiving ${p.patients} patient${p.patients === 1 ? '' : 's'} from ${i.id} (${p.handover.by}).`, true);
    if (i.status === 'resolved' && i.closed == null && checks(i).every(c => c.ok)) { i.closed = S.t; log(`${i.id} closed and verified.`, true); }
    S.rev++;
    return { incident: i.id, hospital: p.handover.hospital, patients: p.patients };
  }

  // ---------- text messages from the public ----------
  const normPhone = v => { const d = String(v ?? '').replace(/[^\d+]/g, '').slice(0, 16); return d.length >= 6 ? d : fail('Phone number is missing or too short'); };
  // during a drill every text we send is marked as practice, like the texts that come in
  // quiet: the reply is handed back instead of sent, so the page can have it written by a language model first
  let capture = null;
  function out(th, text, by) { if (capture && !by) { capture.push(text); return; } if (S.drill && S.drill.ended == null && !/^\s*drill\b/i.test(text)) text = 'DRILL. ' + text; th.msgs.push({ t: S.t, dir: 'out', text, ...(by ? { by } : {}) }); th.last = S.t; hooks.onSms?.({ to: th.from, text }, S); }
  // send a follow-up to everyone who texted about an incident, once per kind of update
  function notify(i, make, tag) {
    for (const th of S.threads) if (th.incident === i.id && !th.told.includes(tag)) { th.told.push(tag); out(th, make(th)); }
  }
  // each text remembers what it became (an incident, an update, a question back), for the drill report
  function sms(input) {
    capture = input.quiet ? [] : null;
    let r;
    try { r = smsIn(input); } finally { if (capture) { r && (r.reply = capture.join('\n\n')); capture = null; } }
    const th = S.threads.find(x => x.id === r.thread);
    const m = th && [...th.msgs].reverse().find(x => x.dir === 'in');
    if (m) { m.inc = r.incident || null; m.act = r.action; m.lang = th.lang || 'en'; }
    return r;
  }
  // the call handler (callhandler.js) answers questions in English and Hinglish like a trained call taker
  const CH = C.CH || null, EN = th => CH && (!th.lang || th.lang === 'en');
  const help = i => ({ inc: i, type: i.type, closed: i.closed != null, teams: S.teams.filter(t => t.target === i.id).map(t => ({ name: t.name, kind: t.kind, status: t.status, eta: t.status === 'enroute' ? eta(t, i) : 0, via: t.status === 'enroute' && t.path ? mainRoad(t.path) || null : null })) });
  function smsIn(input) {
    const from = normPhone(input.from), text = str(input.text ?? input.body, 480) || fail('Message is empty');
    let th = S.threads.find(x => x.from === from);
    if (!th) { th = { id: 'M' + S.nextThread++, from, name: str(input.name, 40) || '', msgs: [], incident: null, pending: null, told: [], last: S.t }; S.threads.unshift(th); }
    else { S.threads.splice(S.threads.indexOf(th), 1); S.threads.unshift(th); }
    // the channel it came by: SMS, WhatsApp or a voice call (speech turned into text by the phone gateway)
    if (input.real) th.real = true;   // a person typing on the Report page: never answer "are you safe?" for them
    th.via = /^whatsapp/i.test(String(input.from)) ? 'WhatsApp' : str(input.via, 20) || th.via || 'SMS';
    th.msgs.push({ t: S.t, dir: 'in', text }); th.last = S.t; S.rev++;
    if (C.lang) th.lang = C.lang(text);   // reply in the language of the latest message: English, Hindi or Marathi
    if (th.msgs.length > 40) th.msgs.splice(0, th.msgs.length - 40);
    const sc = SCENARIOS[S.key], seed = th.id + th.msgs.length;
    const cur = th.incident && inc(th.incident);
    // the reporter answers our "are you safe?" question after the team reported the job done
    if (cur && cur.status === 'resolved' && cur.closed == null) {
      const p = proofOf(cur);
      if (C.isSafe ? C.isSafe(text) : C.isThanks(text)) {
        p.reporter = { t: S.t, how: 'replied to our text' };
        out(th, EN(th) ? CH.closing(th, cur.type, seed) : C.reply.thanks(th, seed));
        if (checks(cur).every(c => c.ok)) { cur.closed = S.t; log(`${cur.id} closed and verified: the reporter confirmed by text.`, true); }
        return { thread: th.id, incident: cur.id, action: 'confirmed' };
      }
      // "still need help", or a new problem at the same place ("he is bleeding as well"), reopens the case
      if ((C.stillNeed && C.stillNeed(text)) || (EN(th) && CH.topics(text).length)) {
        cur.status = 'open'; p.done = null; p.asked = null; cur.trend = 1; cur.people = Math.max(cur.people, 1); cur.hazard = Math.max(cur.hazard, 30);
        log(`${cur.id} reopened: the reporter says they still need help.`, true);
        out(th, EN(th) ? CH.reopen(th, text, cur.type) : C.reply.reopened ? C.reply.reopened(th, seed) : C.reply.updated(th, seed));
        if (S.auto) dispatchAll();
        return { thread: th.id, incident: cur.id, action: 'reopened' };
      }
    }
    if (C.isThanks(text) && !(EN(th) && cur && cur.closed == null && (CH.T.eta.test(text) || CH.T.still.test(text) || CH.T.safe.test(text) || CH.topics(text).length))) { out(th, EN(th) && cur ? CH.thanks(th, help(cur), seed) : C.reply.thanks(th, seed)); return { thread: th.id, incident: th.incident, action: 'thanks' }; }

    const pack = cityOf(), p = C.parse(S.drill ? text.replace(DRILL_RE, '') : text, sc, pack && KIT ? KIT.streets(pack) : ST);
    if (input.loc && Number.isFinite(+input.loc.x) && Number.isFinite(+input.loc.y)) p.place = describe({ x: clamp(+input.loc.x, 0, 1000), y: clamp(+input.loc.y, 0, 600) });

    // more news about an incident this person already reported
    if (cur && cur.status === 'open' && (!p.type || p.update || HAZARD_KIND[p.type] === HAZARD_KIND[cur.type] || p.type === 'medical')) {
      const ch = [];
      if (p.people && !p.estimated) { const n = p.more ? cur.people + p.people : Math.max(cur.people, p.people); if (Math.round(n) !== Math.round(cur.people)) ch.push(`people ${Math.round(cur.people)}→${Math.round(n)}`); cur.people = n; }
      if (p.injured > cur.injured) { ch.push(`injured ${Math.round(cur.injured)}→${p.injured}`); cur.injured = p.injured; }
      if (p.trend && !cur.trend) { cur.trend = 1; ch.push('getting worse'); }
      if (p.calm && cur.trend) { cur.trend = 0; ch.push('no longer worsening'); }
      cur.sms = (cur.sms || 0) + 1;
      log(`Text from ${th.name || C.mask(th.from)} about ${cur.id}${ch.length ? ': ' + ch.join(', ') : ''}.`, ch.length > 0);
      out(th, EN(th) ? CH.followUp(th, text, { ...help(cur), changes: ch }) : C.reply.updated(th, seed));
      return { thread: th.id, incident: cur.id, action: 'update' };
    }

    // put together what this person has told us across messages
    const q = th.pending ? { ...th.pending, ...Object.fromEntries(Object.entries(p).filter(([k, v]) => v != null && v !== false && v !== 0 && !(Array.isArray(v) && !v.length))) } : p;
    if (th.pending) { q.people = Math.max(th.pending.people || 0, p.estimated ? 0 : p.people) || q.people; q.estimated = !(th.pending.people && !th.pending.estimated) && p.estimated; }
    if (!q.type || !q.place) {
      th.pending = q;
      let ask = !q.place ? (EN(th) && CH.where(th)) || C.reply.askWhere(th, seed) : C.reply.askWhat(th, seed);
      const aid = EN(th) ? CH.firstAid(th, text) : '';
      if (aid) ask += '\n\n' + aid + '\n\nHelp will be sent as soon as I know ' + (!q.place ? 'where you are.' : 'what is happening.');
      out(th, ask);
      log(`Text from ${th.name || C.mask(th.from)}: asked for ${!q.place ? 'a location' : 'details'}.`);
      return { thread: th.id, incident: null, action: !q.place ? 'ask-location' : 'ask-details' };
    }
    return file(th, q, seed);
  }
  // turn what a person told us into an incident (or add it to one we have) and tell them; extra goes after the first line
  function file(th, q, seed, extra) {
    th.pending = null;
    const r = report({ title: C.title(q), type: q.type, x: q.place.x, y: q.place.y, people: q.people, injured: q.injured, hazard: q.hazard, trend: q.trend, depth: q.depth, depthSaid: q.depthSaid, src: th.via || 'SMS', area: q.place.area, merge: 'max', hint: th.msgs.filter(m => m.dir === 'in').map(m => m.text).join(' ') });
    th.incident = r.id;
    // if a team is already there or on the way, say so in the same message
    // mention the team that matters most to this person: firefighters for a fire, a boat in a flood
    const want = q.type === 'medical' ? 'medical' : q.type === 'flood' ? 'boat' : q.type === 'trapped' || q.type === 'collapse' ? (HAZARD_KIND[q.type] === 'fire' ? 'fire' : 'rescue') : HAZARD_KIND[q.type];
    const fits = t => t.kind === want ? 2 : t.kind !== 'medical' ? 1 : 0;
    const i = inc(r.id), on = S.teams.find(t => t.target === r.id && t.status === 'onsite'), way = S.teams.filter(t => t.target === r.id && t.status === 'enroute').sort((a, b) => fits(b) - fits(a) || eta(a, i) - eta(b, i))[0];
    let coming = '';
    if (on) { th.told.push('a', 'd'); coming = `A crew from ${on.name} is already there.`; }
    else if (way) { th.told.push('d'); coming = C.reply.onTheWay(way.name, eta(way, i), seed, th.lang); }
    const aid = EN(th) ? CH.firstAid(th, th.msgs.filter(m => m.dir === 'in').slice(-3).map(m => m.text).join(' ')) : '';
    let msg = C.reply.logged(th, q, i, r.merged, seed, coming, !!aid);
    if (extra) msg += ' ' + extra;
    if (aid) msg += '\n\n' + aid;
    if (EN(th) && !aid) { const fq = CH.firstQuestion(th, q.type); if (fq && !/\?\s*$/.test(msg)) msg += ' ' + fq; }
    out(th, msg);
    return { thread: th.id, incident: r.id, merged: r.merged, action: 'report' };
  }
  // ---------- an AI reader (optional) for a text the rules could not read ----------
  // Used only after the rules asked for a place or for details (the browser or the server asks a model, see
  // tools/rescuesync-ai-worker.js). The reading can fill only what the rules left empty: a type from the list and a
  // place from the map's own names (C.placeOf), so a made-up place finds nothing. Numbers are capped. A report it
  // completes is marked as read by AI, the control room is asked to confirm it, and the reply asks the person to
  // correct it if it is wrong.
  function aiReadIn(input) {
    const th = S.threads.find(x => x.id === input.thread) || fail('Unknown conversation');
    const a = input.reading && typeof input.reading === 'object' ? input.reading : {};
    if (!th.pending) return { thread: th.id, incident: null, action: 'ignored' };
    const pack = cityOf(), type = TYPES.includes(a.type) ? a.type : null;
    const place = C.placeOf([a.place, a.cross], SCENARIOS[S.key], pack && KIT ? KIT.streets(pack) : ST);
    const q = { ...th.pending }, used = [];
    if (!q.type && type) { q.type = type; used.push('type'); }
    if (!q.place && place) { q.place = place; used.push('place'); }
    if (!used.length) return { thread: th.id, incident: null, action: 'no-help' };
    const n = (v, max) => Number.isFinite(+v) && +v > 0 ? Math.min(max, Math.round(+v)) : 0, people = n(a.people, 200), injured = n(a.injured, 100);
    if (people && (q.estimated || !q.people)) { q.people = people; q.estimated = false; }
    if (injured > (q.injured || 0)) q.injured = injured;
    if (a.worse === true && !q.trend) { q.trend = 1; q.hazard = Math.min(95, (q.hazard || 0) + 10); }
    if (used.includes('type')) {
      // the rules scored the danger without a type (40 points); move it to this type's starting point
      q.hazard = q.type === 'medical' ? 0 : Math.max(0, Math.min(95, (q.hazard ?? 40) - 40 + (C.BASE_HAZARD[q.type] ?? 40)));
      if (!q.people && ['trapped', 'flood', 'collapse'].includes(q.type)) { q.people = 2; q.estimated = true; }
    }
    const who = th.name || C.mask(th.from), what = used.join(' and ');
    if (!q.type || !q.place) {
      th.pending = q;
      log(`Text from ${who}: the ${what} read by AI; still waiting for the ${!q.place ? 'location' : 'details'}.`);
      return { thread: th.id, incident: null, action: 'ai-partial', ai: used };
    }
    const r = file(th, q, th.id + th.msgs.length, C.reply.check(th)), i = inc(r.incident);
    if (!r.merged) i.ai = { t: S.t, read: used, by: str(input.by, 40) || 'AI', english: str(a.english, 200) || null };
    log(`${r.incident}: the ${what} in a text from ${who} ${used.length > 1 ? 'were' : 'was'} read by AI${r.merged ? ', which matched it to this incident' : ''}. Please confirm with the caller.`, true);
    return { ...r, action: 'report', ai: used };
  }
  function aiRead(input) {
    capture = input.quiet ? [] : null;
    let r;
    try { r = aiReadIn(input); } finally { if (capture) { r && (r.reply = capture.join('\n\n')); capture = null; } }
    const th = S.threads.find(x => x.id === r.thread), m = th && [...th.msgs].reverse().find(x => x.dir === 'in');
    if (m && r.incident) { m.inc = r.incident; m.act = r.action; m.ai = true; }
    S.rev++;
    return r;
  }
  // by 'auto': the automatic reply, held back while an optional AI model read the text or rewrote the wording
  function smsReply(threadId, text, by) {
    const th = S.threads.find(x => x.id === threadId) || fail('Unknown conversation');
    text = str(text, 480) || fail('Message is empty');
    out(th, text, by === 'auto' ? 'auto' : 'coordinator'); S.rev++;
    if (by !== 'auto') log(`Control room replied to ${th.name || C.mask(th.from)}.`);
  }

  // ---------- GPS from a responder's phone ----------
  // The first fix anchors the phone to the team's position on the map; later fixes move the team by the
  // real distance walked or driven (1 map unit is about 5 m). Fine for a demo anywhere; a real deployment
  // would use the city's own coordinates.
  function teamLocation(teamId, g) {
    const t = team(teamId) || fail('Unknown team');
    const lat = +g.lat, lng = +g.lng;
    let x, y;
    const pack = cityOf(), inCity = pack && KIT && lat >= pack.bbox[1] && lat <= pack.bbox[3] && lng >= pack.bbox[0] && lng <= pack.bbox[2];
    if (inCity) ({ x, y } = KIT.project(pack, lat, lng));      // a real city: the phone's true position on the map
    else if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      if (!t.anchor) t.anchor = { lat, lng, x: t.x, y: t.y };
      x = t.anchor.x + (lng - t.anchor.lng) * 111320 * Math.cos(t.anchor.lat * Math.PI / 180) / M_PER_UNIT;
      y = t.anchor.y - (lat - t.anchor.lat) * 110540 / M_PER_UNIT;
    } else if (Number.isFinite(+g.x) && Number.isFinite(+g.y)) { x = +g.x; y = +g.y; }
    else fail('Send lat and lng, or x and y');
    x = clamp(x, 0, 1000); y = clamp(y, 0, 600);
    const d = dist(t, { x, y });
    t.gps = { spd: Number.isFinite(+g.speed) && +g.speed >= 0 ? Math.round(+g.speed * 3.6) : t.gps.spd, hdg: d > 2 ? Math.round((Math.atan2(x - t.x, -(y - t.y)) * 180 / Math.PI + 360) % 360) : t.gps.hdg, at: S.t, src: 'device', acc: Math.round(num(g.accuracy, 0, 5000, 10)) };
    t.km += d * M_PER_UNIT / 1000; t.x = x; t.y = y; t.live = { until: S.t + 3 };
    t.trail.push([Math.round(x), Math.round(y)]); if (t.trail.length > 16) t.trail.shift();
    if (t.status === 'enroute') {
      const i = inc(t.target);
      if (dist(t, i) < 30) arrive(t, i, ' (GPS)');
      else t.path = route(cls(t), t, i);
    }
    S.rev++;
  }

  // ---------- simulation step (1 tick = 1 minute) ----------
  function drive(t) {
    // follow the route for one minute; speed varies a little with traffic and turns
    let time = 1;
    const from = { x: t.x, y: t.y }, jit = 0.88 + 0.2 * noise(t.id, S.t);
    while (time > 1e-6 && t.path.length) {
      const p = t.path[0], d = dist(t, p), v = KINDS[t.kind].speed * p.f * jit, need = d / v;
      if (need <= time) { t.x = p.x; t.y = p.y; time -= need; t.path.shift(); }
      else { t.x += (p.x - t.x) * time / need; t.y += (p.y - t.y) * time / need; time = 0; }
    }
    const d = dist(from, t);
    t.km += d * M_PER_UNIT / 1000;
    t.gps = { spd: Math.round(d * M_PER_UNIT * 60 / 1000), hdg: d > 1 ? Math.round((Math.atan2(t.x - from.x, -(t.y - from.y)) * 180 / Math.PI + 360) % 360) : t.gps.hdg, at: S.t, src: 'sim', acc: 5 + Math.round(noise(t.id + 'a', S.t) * 8) };
    t.trail.push([Math.round(t.x), Math.round(t.y)]); if (t.trail.length > 16) t.trail.shift();
    if (!t.path.length) arrive(t, inc(t.target));
  }
  function step() {
    const tk0 = tKey();
    S.t++; S.rev++;
    routeCache = new Map();
    // a new hour of the day: traffic changes, so teams on the way drive on at the new speeds
    if (tKey() !== tk0) { nets.clear(); rerouteFaster(); }
    const sc = SCENARIOS[S.key];
    sc.events.forEach((e, n) => {
      if (e.t !== S.t || S.fired.includes(n)) return;
      S.fired.push(n);
      if (e.add) report({ ...e.add });
      else if (e.close) setClosure(e.close, true, e.note || `${e.close.label}`);
      else if (e.open) { const c = S.closures.find(x => x.id === e.open); if (c) setClosure(c, false, e.note || `${c.label} reopened`); }
      else {
        const i = inc(e.id); if (!i || i.status !== 'open') return;
        for (const k in e.d) i[k] = Math.max(0, i[k] + e.d[k]);
        if (e.trend != null) i.trend = e.trend;
        log(`${i.id}: ${e.note}.`, true);
      }
    });
    (sc.sms || []).forEach((m, n) => {
      if (m.t !== S.t || S.smsFired.includes(n)) return;
      S.smsFired.push(n);
      sms(m);
    });

    for (const t of S.teams) {
      if (t.live && S.t > t.live.until) t.live = null;
      if (t.status === 'enroute' && !t.live) drive(t);
      else if (t.status !== 'enroute' && !t.live) t.gps = { ...t.gps, spd: 0, at: S.t };
    }

    for (const i of openInc()) {
      const on = S.teams.filter(t => t.target === i.id && t.status === 'onsite');
      if (on.length) proofOf(i).crew = on.map(t => t.name);
      const hz = HAZARD_KIND[i.type], pk = i.type === 'flood' ? 'boat' : 'rescue';
      const fighting = on.filter(t => t.kind === hz).length, hz0 = i.hazard;
      if (fighting) i.hazard = Math.max(0, i.hazard - fighting * 6);
      else if (i.trend > 0) {
        i.hazard = Math.min(100, i.hazard + 2);
        if (i.hazard > 80 && i.people > 0) { i.people -= 0.15; i.injured += 0.15; }
      }
      if (fighting && hz0 >= 30 && i.hazard < 30 && hz !== 'boat') { const f = on.find(t => t.kind === hz); say(f, C.radio.progress(f, i, 'knock', f.id + i.id)); }
      const rescuers = on.filter(t => t.kind === pk);
      const p0 = i.people;
      if (rescuers.length && i.people > 0) { const r = Math.min(i.people, rescuers.length * (i.hazard > 70 ? 0.5 : 1)); i.people -= r; S.stats.rescued += r; }
      if (rescuers.length && Math.floor(p0 / 3) !== Math.floor(i.people / 3) && i.people >= 1) { const f = rescuers[0]; say(f, C.radio.progress(f, i, Math.max(1, Math.round(p0 - i.people + 2)), f.id + i.id + S.t)); }
      const medics = on.filter(t => t.kind === 'medical').length;
      if (medics && i.injured > 0) {
        const r = Math.min(i.injured, medics * 0.7), j0 = i.injured; i.injured -= r; S.stats.treated += r;
        const h = S.hospitals.slice().sort((a, b) => dist(a, i) - dist(b, i)).find(h => h.beds > 0);
        if (h) h.beds = Math.max(0, h.beds - r);
        { const p = proofOf(i); p.patients = Math.round(p.patients + r) || p.patients; if (h) p.hospital = h.name; }
        if (Math.floor(j0 / 2) !== Math.floor(i.injured / 2) && i.injured >= 1) { const f = on.find(t => t.kind === 'medical'); say(f, `${f.name}: ${Math.max(1, Math.round(j0 - i.injured + 1))} patients on their way to ${h ? h.name : 'hospital'}${h ? `, ${Math.round(h.beds)} beds left there` : ''}.`); }
      }
      if (i.hazard < 1) i.trend = 0;
      if (i.people < 0.3) i.people = 0;
      if (i.injured < 0.3) i.injured = 0;

      const nd = needs(i);
      for (const t of on) {
        const k = nd.indexOf(t.kind);
        if (k >= 0) nd.splice(k, 1);
        else { t.status = 'idle'; t.target = null; t.path = []; log(`${t.name} finished at ${i.id} and is available.`); say(t, C.radio.progress(t, i, 'clear', t.id + i.id)); }
      }
      resolveIfDone(i);
      i.hist.push(score(i)); if (i.hist.length > 6) i.hist.shift();
    }
    verify();
    if (S.auto) dispatchAll();
  }

  // ---------- read model sent to screens ----------
  function view() {
    const sc = SCENARIOS[S.key];
    const recs = recommend().map(r => ({
      type: r.type, kind: r.k, incident: r.i.id, title: r.i.title, team: r.t?.id, teamName: r.t?.name,
      from: r.from?.id, eta: r.eta, why: why(r), key: r.type + r.i.id + (r.t ? r.t.id : r.k),
    }));
    const resp = S.stats.responses;
    return {
      rev: S.rev, key: S.key, t: S.t, clock: fmtClock(sc.start + S.t),
      traffic: { mode: S.traffic?.mode || 'off', label: TR ? TR.label(S.traffic, sc.start + S.t) : '', live: Object.entries(S.traffic?.live || {}).map(([road, v]) => ({ road, ratio: v.ratio, src: v.src })) }, running: S.running, speed: S.speed, realtime: Math.abs(S.speed - REAL) < 1e-9, auto: S.auto, drill: S.drill ? { ...S.drill } : null,
      scenario: { name: sc.name, start: sc.start, river: !!sc.river, landmarks: sc.landmarks, city: sc.city || null, cityName: sc.cityName || null, country: sc.country || null, kind: sc.kind || null }, streets: sc.city ? null : ST,
      incidents: S.incidents.map(i => ({
        id: i.id, title: i.title, type: i.type, typeLabel: TYPE_LABEL[i.type], x: i.x, y: i.y, status: i.status, patients: i.proof ? i.proof.patients : 0,
        people: Math.round(i.people), injured: Math.round(i.injured), hazard: Math.round(i.hazard), trend: i.trend,
        sources: i.sources, sms: i.sms || 0, src: i.src, reportedAt: fmtClock(sc.start + i.reported),
        score: score(i), delta: i.hist.length > 1 ? score(i) - i.hist[0] : 0, forecast: forecast(i),
        needs: needs(i), unmet: unmet(i), factors: factors(i).map(f => ({ label: f.label, pts: Math.round(f.pts) })),
        assigned: assigned(i).map(t => ({ id: t.id, name: t.name, status: t.status, eta: eta(t, i) })),
        ai: i.ai ? { read: i.ai.read, by: i.ai.by, english: i.ai.english } : null,
        depth: i.depth ?? null, spread: spreadOf(i),
        heard: i.heard || [i.src], closed: i.closed != null, closedAt: i.closed != null ? fmtClock(sc.start + i.closed) : null,
        times: { reported: i.reported, sent: i.sent ?? null, arrived: i.firstHelp, done: i.done ?? null, closed: i.closed ?? null },
        checks: checks(i).map(c => ({ k: c.k, ok: c.ok, text: c.text, at: c.t != null ? fmtClock(sc.start + c.t) : null })),
      })),
      teams: S.teams.map(t => ({
        id: t.id, name: t.name, kind: t.kind, x: Math.round(t.x), y: Math.round(t.y), status: t.status, target: t.target,
        eta: t.target ? eta(t, inc(t.target)) : null,
        path: t.status === 'enroute' ? t.path.map(p => [Math.round(p.x), Math.round(p.y)]) : [],
        via: t.status === 'enroute' ? mainRoad(t.path) : '', street: streetAt(t), trail: t.trail,
        gps: { ...t.gps, ago: S.t - t.gps.at }, live: !!t.live, km: +t.km.toFixed(2),
      })),
      closures: S.closures.filter(c => c.active && !c.hidden && !c.site).map(c => ({ id: c.id, label: c.label, x: c.x, y: c.y, w: c.w, h: c.h, water: !!c.water })),
      threads: S.threads.map(th => ({ id: th.id, from: C.mask(th.from), name: th.name, lang: th.lang || 'en', via: th.via || 'SMS', incident: th.incident, waiting: !!th.pending, last: th.last,
        msgs: th.msgs.slice(-24).map(m => ({ ...m, at: fmtClock(sc.start + m.t) })) })),
      radio: S.radio.slice(0, 40).map(e => ({ ...e, at: fmtClock(sc.start + e.t) })),
      hospitals: S.hospitals.map((h, n) => ({ id: h.id || 'H' + (n + 1), name: h.name, x: h.x, y: h.y, beds: Math.round(h.beds),
        incoming: S.incidents.filter(i => i.proof && i.proof.patients > 0 && i.proof.hospital === h.name && !i.proof.handover).map(i => ({ id: i.id, title: i.title, patients: i.proof.patients, status: i.status })),
        received: S.incidents.filter(i => i.proof && i.proof.handover && i.proof.handover.hospital === h.name).map(i => ({ id: i.id, title: i.title, patients: i.proof.patients, at: fmtClock(sc.start + i.proof.handover.t), by: i.proof.handover.by || 'automatic (demo)' })) })),
      realHospitals: !!hooks.realHospitals,
      stats: {
        atRisk: Math.round(openInc().reduce((s, i) => s + i.people, 0)), injured: Math.round(openInc().reduce((s, i) => s + i.injured, 0)),
        rescued: Math.round(S.stats.rescued), treated: Math.round(S.stats.treated),
        free: S.teams.filter(t => t.status === 'idle').length, teams: S.teams.length,
        avgResponse: resp.length ? +(resp.reduce((a, b) => a + b, 0) / resp.length).toFixed(1) : null,
      },
      log: S.log.map(e => ({ ...e, at: fmtClock(sc.start + e.t) })),
      recs, kinds: KINDS, policy: POLICY,
    };
  }

  return {
    load, restore, step, report, dispatch, dispatchAll, teamStatus, updateIncident, setControl, view,
    sms, smsReply, aiRead, teamLocation, setClosure, floodRoads, hospitalBeds, handover, setTraffic, drill,
    // the map's own place names, for an AI reader to choose from
    placeNames: () => { const pack = cityOf(); return C.placeNames(SCENARIOS[S.key], pack && KIT ? KIT.streets(pack) : ST); },
    etaOf: (teamId, incId) => eta(team(teamId), inc(incId)),
    route: (teamId, incId) => { const t = team(teamId), i = inc(incId); return route(cls(t), t, i).map(p => ({ x: p.x, y: p.y, name: p.name })); },
    get state() { return S; },
  };
});
