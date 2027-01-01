// RescueSync spread from real map data: how far a flood or a fire could reach from where it was reported.
//
// Flood: the ground heights stored in each city pack (tools/build-terrain.js; NASA SRTM over India and Nepal,
// EU-DEM over Istanbul, a 25 m grid). Every cell gets its height above the river, stream, lake (5 ha or more) or sea
// that its water runs down to ("height above nearest drainage", HAND, with pits filled by a priority flood).
// Near a river (up to RIVER metres above it, 3 m), water reported `depth` deep stands that high above the channel along
// it, so the connected ground up to that height floods, within REACH map units (1 km) of the report: one report says
// nothing about the water level further along. Further up it is local waterlogging: the low ground around the spot,
// within LOCAL map units (200 m), fills to the reported depth. There is no flow, drains, rain or river
// discharge. SRTM heights can be off by several metres (the mission's specification is 16 m absolute and 10 m
// relative; measured errors are nearer 7-10 m), so this shows which way water would spread and which low streets
// go under first; it is not a flood forecast, and on flat ground it means little. Bridges are left open: the ground
// under them is the river.
//
// Fire: how built-up each 25 m cell is, counted from every building Overture Maps (with OpenStreetMap) has in the
// box. A fire not being fought spreads from cell to neighbouring cell where at least a fifth of the ground is built
// on, taking FIRE.cross minutes to cross a fully built cell and longer where buildings stand further apart. Those
// two numbers are assumptions, not measurements: wind, walls, materials and fire breaks are left out, and they need
// calibrating against real fire records before anyone relies on them.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.RSSpread = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const FIRE = { min: 0.2, cross: 5 };
  const RIVER = 3, LOCAL = 40, REACH = 200;
  // water this deep on a road stops cars and ambulances: the U.S. National Weather Service warns that 30 cm
  // (12 inches) of moving water can carry away a small car
  const DEEP = 0.3;
  const grounds = new WeakMap(), indexes = new WeakMap();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- ground heights ----------
  function ground(pack) {
    if (!pack || !pack.terrain) return null;
    if (grounds.has(pack)) return grounds.get(pack);
    const t = pack.terrain;
    const bin = typeof Buffer !== 'undefined' ? Buffer.from(t.dm, 'base64') : Uint8Array.from(atob(t.dm), c => c.charCodeAt(0));
    const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength), z = new Float32Array(t.w * t.h);
    for (let i = 0; i < z.length; i++) z[i] = dv.getInt16(i * 2, true) / 10;
    const G = { w: t.w, h: t.h, cell: t.cell, z, source: t.source };
    G.cellOf = (x, y) => clamp(Math.floor(y / G.cell), 0, G.h - 1) * G.w + clamp(Math.floor(x / G.cell), 0, G.w - 1);
    G.at = (x, y) => z[G.cellOf(x, y)];
    drainage(pack, G);
    grounds.set(pack, G);
    return G;
  }
  // is (x, y) inside the outline P = [x, y, x, y, ...]
  const inPoly = (P, x, y) => {
    let inside = false;
    for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
      const xi = P[i], yi = P[i + 1], xj = P[j], yj = P[j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  // the rivers, streams, lakes and sea on the map, and each cell's height above the nearest of them
  function drainage(pack, G) {
    const n = G.w * G.h, src = new Int32Array(n).fill(-1), base = new Float32Array(n), name = [];
    const mark = (j, b, nm) => { if (src[j] < 0 || b < base[j]) { src[j] = j; base[j] = b; name[j] = nm; } };
    const low = j => { const cx = j % G.w, cy = (j - cx) / G.w; let m = G.z[j]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < G.w && y < G.h) m = Math.min(m, G.z[y * G.w + x]); } return m; };
    for (const [kind, nm, p] of pack.rivers || []) {
      for (let k = 2; k < p.length; k += 2) {
        const ax = p[k - 2], ay = p[k - 1], bx = p[k], by = p[k + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (G.cell / 2)));
        for (let s = 0; s <= m; s++) { const j = G.cellOf(ax + (bx - ax) * s / m, ay + (by - ay) * s / m); mark(j, low(j), nm || kind); }
      }
    }
    const u = pack.unit || 5;
    for (const [nm, P] of pack.water || []) {
      let a = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) { a += (P[j] + P[i]) * (P[j + 1] - P[i + 1]); x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
      if (Math.abs(a / 2) * u * u < 5e4) continue;                  // ponds, tanks and pools under 5 ha are not drainage
      for (let cy = Math.max(0, Math.floor(y0 / G.cell)); cy <= Math.min(G.h - 1, Math.floor(y1 / G.cell)); cy++)
        for (let cx = Math.max(0, Math.floor(x0 / G.cell)); cx <= Math.min(G.w - 1, Math.floor(x1 / G.cell)); cx++)
          if (inPoly(P, (cx + 0.5) * G.cell, (cy + 0.5) * G.cell)) { const j = cy * G.w + cx; mark(j, low(j), nm || 'water'); }
    }
    if (pack.coast && pack.coast.length) {                           // the sea: every cell outside the land
      for (let j = 0; j < n; j++) { const cx = j % G.w, cy = (j - cx) / G.w, x = (cx + 0.5) * G.cell, y = (cy + 0.5) * G.cell; if (!pack.coast.some(P => inPoly(P, x, y))) mark(j, Math.min(0, G.z[j]), 'sea'); }
    }
    // the way water runs from every cell: a priority flood from the drainage and the map's edge, lowest first, so
    // each cell drains to the neighbour it was reached from (pits fill up to their lowest way out)
    const H = new Heap(), seen = new Uint8Array(n), up = new Int32Array(n).fill(-1), order = [], fill = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const cx = j % G.w, cy = (j - cx) / G.w;
      if (src[j] === j || cx === 0 || cy === 0 || cx === G.w - 1 || cy === G.h - 1) { seen[j] = 1; fill[j] = src[j] === j ? base[j] : G.z[j]; H.push(j, fill[j]); }
    }
    while (H.size) {
      const i = H.pop(); order.push(i);
      const cx = i % G.w, cy = (i - cx) / G.w;
      for (const j of [cx > 0 ? i - 1 : -1, cx < G.w - 1 ? i + 1 : -1, cy > 0 ? i - G.w : -1, cy < G.h - 1 ? i + G.w : -1]) {
        if (j < 0 || seen[j]) continue;
        seen[j] = 1; up[j] = i; fill[j] = Math.max(G.z[j], fill[i]); H.push(j, fill[j]);
      }
    }
    // height above the drainage the water reaches by running downhill (HAND); cells that run off the map have none
    const hand = new Float32Array(n).fill(Infinity), to = new Int32Array(n).fill(-1);
    for (const i of order) { to[i] = src[i] === i ? i : up[i] >= 0 ? to[up[i]] : -1; if (to[i] >= 0) hand[i] = Math.max(0, G.z[i] - base[to[i]]); }
    G.hand = hand; G.drain = to; G.drainName = j => (to[j] >= 0 ? name[to[j]] || '' : '');
  }
  // a small binary heap of cells by height
  function Heap() { this.k = []; this.v = []; this.size = 0; }
  Heap.prototype.push = function (key, val) {
    const k = this.k, v = this.v; let i = this.size++;
    k[i] = key; v[i] = val;
    while (i > 0) { const p = (i - 1) >> 1; if (v[p] <= v[i]) break; [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; }
  };
  Heap.prototype.pop = function () {
    const k = this.k, v = this.v, top = k[0], n = --this.size;
    k[0] = k[n]; v[0] = v[n];
    for (let i = 0; ;) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < n && v[l] < v[m]) m = l;
      if (r < n && v[r] < v[m]) m = r;
      if (m === i) break;
      [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m;
    }
    return top;
  };

  // how deep the water is at a flood report, in metres: what the report said, or else assumed from its danger
  // level (hazard 50 = 1 m). `hazard` gives the depth at another danger level, such as the one forecast.
  function depth(i, hazard = i.hazard) {
    if (i.depth != null) return { m: Math.max(0.05, i.depth + (hazard - i.hazard) / 50), from: i.depthFrom || 'report' };
    return { m: clamp(hazard / 50, 0.1, 2.5), from: 'assumed' };
  }

  // ---------- flood ----------
  // the ground covered when the water is `depth` metres deep at the spot (x, y) on the map
  function flood(pack, x, y, depth, max = 8000) {
    const G = ground(pack);
    if (!G) return null;
    const s = G.cellOf(x, y), here = G.z[s], above = G.hand[s], river = above <= RIVER, feed = G.drainName(s);
    // near a river the water stands `stage` metres above the channel; elsewhere it fills the low ground nearby
    const stage = Math.max(0, above) + depth, level = here + depth, sx = s % G.w, sy = (s - sx) / G.w, R = (river ? REACH : LOCAL) / G.cell;
    const near = j => { const cx = j % G.w, cy = (j - cx) / G.w; return Math.hypot(cx - sx, cy - sy) <= R; };
    const ok = river ? j => G.hand[j] <= stage && near(j) && G.drainName(j) === feed : j => G.z[j] <= level && near(j);
    const depthOf = river ? j => stage - G.hand[j] : j => level - G.z[j];
    const wet = new Uint8Array(G.w * G.h), q = [s];
    wet[s] = 1;
    for (let k = 0; k < q.length && q.length < max; k++) {
      const i = q[k], cx = i % G.w, cy = (i - cx) / G.w;
      if (cx > 0 && !wet[i - 1] && ok(i - 1)) { wet[i - 1] = 1; q.push(i - 1); }
      if (cx < G.w - 1 && !wet[i + 1] && ok(i + 1)) { wet[i + 1] = 1; q.push(i + 1); }
      if (cy > 0 && !wet[i - G.w] && ok(i - G.w)) { wet[i - G.w] = 1; q.push(i - G.w); }
      if (cy < G.h - 1 && !wet[i + G.w] && ok(i + G.w)) { wet[i + G.w] = 1; q.push(i + G.w); }
    }
    // rows of wet cells, for drawing: [row, first column, last column]
    const runs = [];
    for (let r = 0; r < G.h; r++) for (let c = 0; c < G.w; c++) if (wet[r * G.w + c]) { let e = c; while (e + 1 < G.w && wet[r * G.w + e + 1]) e++; runs.push([r, c, e]); c = e; }
    const m = G.cell * (pack.unit || 5);
    return { mode: river ? 'river' : 'local', near: river ? feed : '', above: isFinite(above) ? Math.round(above * 10) / 10 : null, here, depth, wet, depthOf, cells: q.length, runs, cell: G.cell, ha: q.length * m * m / 1e4, capped: q.length >= max };
  }

  // the roads under at least `deep` metres of water in a flood: their names, and the cells where they are cut
  function wetRoads(pack, F, deep = DEEP) {
    const G = ground(pack), names = new Map(), cells = new Set();
    if (!G || !F) return { names: [], cells: [] };
    const step = G.cell / 2;
    for (const r of pack.roads || []) {
      if (r[2]) continue;
      const p = r[3];
      let hit = 0;
      for (let k = 2; k < p.length; k += 2) {
        const ax = p[k - 2], ay = p[k - 1], bx = p[k], by = p[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
        for (let s = 0; s <= n; s++) {
          const j = G.cellOf(ax + (bx - ax) * s / n, ay + (by - ay) * s / n);
          if (F.wet[j] && F.depthOf(j) >= deep) { cells.add(j); hit++; }
        }
      }
      if (hit && r[1] >= 0 && pack.names[r[1]]) names.set(pack.names[r[1]], (names.get(pack.names[r[1]]) || 0) + hit);
    }
    return { names: [...names.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]), cells: [...cells].sort((a, b) => a - b) };
  }

  // ---------- fire ----------
  // how built-up each 25 m cell is, from every building in the box (tools/build-cover.py): share of ground under
  // buildings (0-1) and how many buildings stand in it
  const covers = new WeakMap();
  function cover(pack) {
    if (!pack || !pack.cover) return null;
    if (covers.has(pack)) return covers.get(pack);
    const c = pack.cover, dec = s => (typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64') : Uint8Array.from(atob(s), ch => ch.charCodeAt(0)));
    const pct = dec(c.pct), n = dec(c.n), C = { w: c.w, h: c.h, cell: c.cell, built: new Float32Array(c.w * c.h), n };
    for (let i = 0; i < pct.length; i++) C.built[i] = pct[i] / 100;
    C.cellOf = (x, y) => clamp(Math.floor(y / C.cell), 0, C.h - 1) * C.w + clamp(Math.floor(x / C.cell), 0, C.w - 1);
    covers.set(pack, C);
    return C;
  }
  // the 25 m cells a fire starting at (x, y) could reach within `minutes` if nobody fights it, each with the minute
  // it gets there. A fire enters a cell only if at least FIRE.min of its ground is built on, and takes FIRE.cross
  // minutes to cross a fully built cell (longer where buildings are further apart: FIRE.cross / built share).
  function fire(pack, x, y, minutes, opt = {}) {
    const C = cover(pack);
    if (!C) return null;
    const o = { ...FIRE, ...opt }, s = C.cellOf(x, y), t = new Float32Array(C.w * C.h).fill(Infinity), H = new Heap(), done = new Uint8Array(C.w * C.h);
    t[s] = 0; H.push(s, 0);
    const out = [];
    while (H.size) {
      const i = H.pop();
      if (done[i]) continue;
      done[i] = 1;
      if (t[i] > minutes) break;
      out.push([i, Math.round(t[i] * 10) / 10]);
      const cx = i % C.w, cy = (i - cx) / C.w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, j = ny * C.w + nx;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= C.w || ny >= C.h || done[j] || C.built[j] < o.min) continue;
        // half of this cell and half of the next, slower where fewer buildings stand; diagonals are further
        const step = (o.cross / 2 / Math.max(C.built[i], o.min) + o.cross / 2 / C.built[j]) * (dx && dy ? Math.SQRT2 : 1);
        if (t[i] + step < t[j]) { t[j] = t[i] + step; H.push(j, t[j]); }
      }
    }
    const m = C.cell * (pack.unit || 5);
    let buildings = 0, ground = 0;
    for (const [i] of out) { buildings += C.n[i]; ground += C.built[i] * m * m; }
    return { cells: out, cell: C.cell, buildings, ha: ground / 1e4 };
  }
  // the stored building outlines whose middle lies in one of the given cells (for drawing)
  const mids = new WeakMap();
  function outlinesIn(pack, cells, cell) {
    if (!pack || !pack.buildings) return [];
    if (!mids.has(pack)) mids.set(pack, pack.buildings.map(b => { const P = b.length % 2 ? b.slice(0, -1) : b; let sx = 0, sy = 0; for (let i = 0; i < P.length; i += 2) { sx += P[i]; sy += P[i + 1]; } return [sx / (P.length / 2), sy / (P.length / 2)]; }));
    const want = new Set(cells), w = Math.round(1000 / cell), out = [];
    mids.get(pack).forEach(([mx, my], k) => { if (want.has(Math.floor(my / cell) * w + Math.floor(mx / cell))) out.push(k); });
    return out;
  }

  return { FIRE, DEEP, RIVER, LOCAL, REACH, ground, cover, depth, flood, wetRoads, fire, outlinesIn };
});
