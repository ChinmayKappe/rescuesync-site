// Draws the RescueSync city map as SVG: streets, blocks, buildings, parks, river, landmarks,
// incident pins, team markers and road routes. Map units: 1000 × 600, roads every 200 units.
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ROAD_X = [0, 200, 400, 600, 800, 1000], ROAD_Y = [0, 200, 400, 600];
  const ART_X = 400, ART_Y = 200;                      // main roads, drawn wider and yellow
  const NAMES_X = { 200: 'Lake Lane', 400: 'Main Street', 600: 'Temple Road', 800: 'College Road' };
  const NAMES_Y = { 200: 'Station Road', 400: 'Market Road' };
  const KIND_COL = { fire: ['#c8371e', '#fff'], rescue: ['#d9731a', '#fff'], medical: ['#ffffff', '#c8371e'], boat: ['#2a78b5', '#fff'] };

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const hash = str => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const RIVER = 'M0 262 C250 242 350 332 600 292 S850 252 1000 282 L1000 356 C850 326 700 376 550 366 S200 336 0 336Z';
  const inRiver = r => r.y + r.h > 236 && r.y < 382;

  // ---------- static base, cached per scenario ----------
  const cache = {};
  function base(key, sc, hospitals, detail) {
    const ck = key + (detail ? ':d' : '');
    if (cache[ck]) return cache[ck];
    if (sc.city && self.RS_CITIES && self.RS_CITIES[sc.city]) return (cache[ck] = cityBase(sc, hospitals, detail));
    const R = rng(hash(key)), main = sc.landmarks.find(l => l.main), others = sc.landmarks.filter(l => !l.main);
    const site = main && (main.w > 180 || main.h > 180) ? main : null;   // a site big enough to close roads (the hotel complex)
    let h = `<rect x="-200" y="-200" width="1400" height="1000" fill="var(--m-land)"/>`;

    // blocks
    for (let bx = 16; bx < 1000; bx += 200) for (let by = 16; by < 600; by += 200) {
      const blk = { x: bx, y: by, w: 168, h: 168 };
      if (site && hit(blk, site)) continue;
      const kind = R() < .17 ? 'park' : 'bld';
      h += `<rect x="${bx}" y="${by}" width="168" height="168" rx="6" fill="var(--m-walk)"/>`;
      if (kind === 'park' && !others.some(l => hit(l, blk)) && !(sc.river && inRiver(blk))) {
        h += `<rect x="${bx + 6}" y="${by + 6}" width="156" height="156" rx="10" fill="var(--m-park)"/>`;
        h += `<path d="M${bx + 10} ${by + 140} C${bx + 60} ${by + 90} ${bx + 100} ${by + 120} ${bx + 158} ${by + 30}" stroke="var(--m-walk)" stroke-width="5" fill="none"/>`;
        for (let k = 0; k < 9; k++) { const tx = bx + 22 + R() * 124, ty = by + 22 + R() * 124, r = 7 + R() * 7; h += `<circle cx="${tx + 2}" cy="${ty + 3}" r="${r}" fill="#00000014"/><circle cx="${tx}" cy="${ty}" r="${r}" fill="var(--m-tree)"/>`; }
        continue;
      }
      // building footprints in a rough grid, with a light shadow on the south-east
      const cols = 2 + Math.floor(R() * 2), rows = 2 + Math.floor(R() * 2), cw = 156 / cols, rh = 156 / rows;
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        if (R() < .12) continue;
        const pad = 4 + R() * 6, x = bx + 6 + c * cw + pad, y = by + 6 + r * rh + pad, w = cw - pad * 2 - R() * 10, hh = rh - pad * 2 - R() * 10;
        const b = { x, y, w, h: hh };
        if (others.some(l => hit(l, b)) || hospitals.some(p => hit({ x: p.x - 34, y: p.y - 30, w: 68, h: 60 }, b)) || (sc.river && inRiver(b))) continue;
        h += `<rect x="${x + 3}" y="${y + 3}" width="${w}" height="${hh}" rx="2" fill="var(--m-shade)"/><rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="2" fill="var(--m-bld)" stroke="var(--m-bld-s)"/>`;
      }
    }

    // river
    if (sc.river) h += `<path d="${RIVER}" fill="var(--m-water)"/><path d="M0 262 C250 242 350 332 600 292 S850 252 1000 282" stroke="var(--m-water-s)" stroke-width="3" fill="none"/><path d="M0 336 C200 336 350 376 550 366 S850 326 1000 356" stroke="var(--m-water-s)" stroke-width="3" fill="none"/>`;

    // roads: casing first, then fill, so crossings join cleanly
    const roads = [];
    for (const x of ROAD_X) roads.push({ v: 1, at: x, art: x === ART_X });
    for (const y of ROAD_Y) roads.push({ v: 0, at: y, art: y === ART_Y });
    const seg = (r, w, col) => {
      // a road stops at the edge of a closed site
      const parts = [];
      if (r.v) { const lo = site && r.at > site.x && r.at < site.x + site.w ? [[-20, site.y], [site.y + site.h, 620]] : [[-20, 620]]; for (const [a, b] of lo) parts.push(`M${r.at} ${a}V${b}`); }
      else { const lo = site && r.at > site.y && r.at < site.y + site.h ? [[-20, site.x], [site.x + site.w, 1020]] : [[-20, 1020]]; for (const [a, b] of lo) parts.push(`M${a} ${r.at}H${b}`); }
      return `<path d="${parts.join('')}" stroke="${col}" stroke-width="${w}" fill="none"/>`;
    };
    for (const r of roads) h += seg(r, r.art ? 36 : 30, r.art ? 'var(--m-art-s)' : 'var(--m-case)');
    for (const r of roads) h += seg(r, r.art ? 31 : 25, r.art ? 'var(--m-art)' : 'var(--m-road)');
    for (const r of roads) if (r.art) h += `<path d="${r.v ? `M${r.at} -20V620` : `M-20 ${r.at}H1020`}" stroke="var(--m-art-s)" stroke-width="1.5" stroke-dasharray="14 12" fill="none" opacity=".8"/>`;
    if (sc.river) for (const x of ROAD_X.slice(1, -1)) h += `<path d="M${x - 17} 250V372M${x + 17} 250V372" stroke="var(--m-bridge)" stroke-width="3"/>`;

    // the closed site (hotel complex): grounds, driveway, pool, tower, wings
    if (site) {
      const { x, y, w, h: hh } = site;
      h += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="10" fill="var(--m-walk)" stroke="var(--m-bld-s)" stroke-width="2"/>`;
      h += `<rect x="${x + 10}" y="${y + 10}" width="${w - 20}" height="${hh - 20}" rx="8" fill="var(--m-park)" opacity=".7"/>`;
      h += `<path d="M${x + w / 2} ${y + hh}V${y + hh - 46}" stroke="var(--m-road)" stroke-width="18"/>`;
      h += `<rect x="${x + w * .66}" y="${y + 30}" width="${w * .2}" height="${hh * .14}" rx="8" fill="var(--m-water)"/>`;
      const bx = x + w * .12, by = y + hh * .16, bw = w * .7, bh = hh * .66;
      h += `<rect x="${bx + 5}" y="${by + 5}" width="${bw}" height="${bh}" rx="4" fill="var(--m-shade)"/><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="4" fill="var(--m-key)" stroke="var(--m-key-s)" stroke-width="2"/>`;
      h += `<path d="M${bx + bw * .3} ${by}V${by + bh}M${bx} ${by + bh * .5}H${bx + bw}" stroke="var(--m-key-s)" stroke-width="1.5" opacity=".6"/>`;
    }
    // other landmarks: highlighted footprints
    for (const l of sc.landmarks) {
      if (l === site) continue;
      h += `<rect x="${l.x + 4}" y="${l.y + 4}" width="${l.w}" height="${l.h}" rx="4" fill="var(--m-shade)"/><rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" rx="4" fill="${l.main ? 'var(--m-key)' : /car park|depot/i.test(l.label) ? 'var(--m-lot)' : 'var(--m-bld2)'}" stroke="${l.main ? 'var(--m-key-s)' : 'var(--m-bld-s)'}" stroke-width="${l.main ? 2.5 : 1.5}"/>`;
      if (/car park/i.test(l.label)) for (let k = 1; k < 7; k++) h += `<path d="M${l.x + k * l.w / 7} ${l.y + 8}v${l.h * .35}M${l.x + k * l.w / 7} ${l.y + l.h - 8}v${-l.h * .35}" stroke="#fff" stroke-width="1.5" opacity=".7"/>`;
      if (/school/i.test(l.label)) h += `<rect x="${l.x + 12}" y="${l.y + l.h * .5}" width="${l.w - 24}" height="${l.h * .4}" rx="30" fill="var(--m-park)" stroke="#fff" stroke-width="2"/>`;
    }
    // hospitals
    for (const p of hospitals) h += `<rect x="${p.x - 32}" y="${p.y - 26}" width="64" height="52" rx="4" fill="var(--m-bld2)" stroke="var(--m-bld-s)"/><rect x="${p.x - 13}" y="${p.y - 13}" width="26" height="26" rx="6" fill="#d23b2d"/><path d="M${p.x - 3} ${p.y - 9}h6v6h6v6h-6v6h-6v-6h-6v-6h6z" fill="#fff"/>`;

    // labels: street names along roads, landmark and hospital names on a halo
    const halo = 'paint-order="stroke" stroke="var(--m-halo)" stroke-width="4" stroke-linejoin="round"';
    for (const [x, n] of Object.entries(NAMES_X)) { const y = sc.river && +x === 400 ? 470 : 104; if (!(site && +x > site.x && +x < site.x + site.w && y > site.y && y < site.y + site.h)) h += `<text transform="translate(${+x + 5} ${y}) rotate(-90)" font-size="13" font-weight="500" text-anchor="middle" fill="var(--m-label)" ${halo}>${n}</text>`; }
    for (const [y, n] of Object.entries(NAMES_Y)) { const x = site ? 900 : 300; h += `<text x="${x}" y="${+y + 5}" font-size="13" font-weight="500" text-anchor="middle" fill="var(--m-label)" ${halo}>${n}</text>`; }
    if (sc.river) h += `<text x="140" y="306" font-size="16" font-style="italic" fill="var(--m-water-t)" ${halo.replace('var(--m-halo)', 'var(--m-water)')}>River, rising</text>`;
    for (const l of sc.landmarks) h += `<text x="${l.x + l.w / 2}" y="${l === site ? l.y - 10 : l.y + l.h / 2 + 5}" font-size="${l.main ? 17 : 14}" font-weight="700" text-anchor="middle" fill="var(--m-ink)" ${halo}>${esc(l.label)}</text>`;
    for (const p of hospitals) h += `<text x="${p.x}" y="${p.y + 44}" font-size="14" font-weight="700" text-anchor="middle" fill="#b02a1e" ${halo}>${esc(p.name)}</text>`;
    // north arrow and scale
    h += `<g transform="translate(962 548)"><circle r="20" fill="var(--m-halo)" stroke="var(--m-bld-s)"/><path d="M0 -14 L7 8 L0 3 L-7 8Z" fill="var(--m-ink)"/><text y="-23" font-size="11" font-weight="700" text-anchor="middle" fill="var(--m-ink)">N</text></g>`;
    return (cache[key] = h);
  }

  // ---------- a real city, drawn from its OpenStreetMap / Overture pack ----------
  const flatD = (f, close) => { let d = ''; for (let k = 0; k < f.length; k += 2) d += (k ? 'L' : 'M') + f[k] + ' ' + f[k + 1]; return close ? d + 'Z' : d; };
  const RW = [[9, 7], [7.5, 5.8], [6.5, 5], [5, 3.8], [3.6, 2.6], [2.4, 1.6]];   // casing and fill width per road class
  function cityBase(sc, hospitals, detail) {
    const pack = self.RS_CITIES[sc.city], halo = 'paint-order="stroke" stroke="var(--m-halo)" stroke-width="4" stroke-linejoin="round"';
    let h = '';
    if (pack.coast && pack.coast.length) h += `<rect x="-200" y="-200" width="1400" height="1000" fill="var(--m-water)"/>` + `<path d="${pack.coast.map(f => flatD(f, 1)).join('')}" fill="var(--m-land)"/>`;
    else h += `<rect x="-200" y="-200" width="1400" height="1000" fill="var(--m-land)"/>`;
    h += `<path d="${pack.parks.map(f => flatD(f, 1)).join('')}" fill="var(--m-park)"/>`;
    h += `<path d="${pack.water.map(w => flatD(w[1], 1)).join('')}" fill="var(--m-water)" stroke="var(--m-water-s)" stroke-width="1"/>`;
    h += `<path d="${pack.rivers.filter(r => r[2].length > 2).map(r => flatD(r[2])).join('')}" fill="none" stroke="var(--m-water)" stroke-width="${pack.rivers.some(r => r[0] === 'river') ? 9 : 5}" stroke-linecap="round" stroke-linejoin="round"/>`;
    h += `<path d="${pack.buildings.map(b => flatD(b.length % 2 ? b.slice(0, -1) : b, 1)).join('')}" fill="var(--m-bld)" stroke="var(--m-bld-s)" stroke-width=".6"/>`;
    // roads: minor first, all casings before fills so junctions join cleanly; bridges get a dark edge
    const byCls = [[], [], [], [], [], []], bridges = [];
    const TUN = /tunnel|tünel|underpass|subway|geçidi/i, tunnels = [];
    for (const r of pack.roads) { if (r[3].length < 4) continue; const d = flatD(r[3]); if (TUN.test(pack.names[r[1]] || '')) { tunnels.push(d); continue; } byCls[r[0]].push(d); if (r[2]) bridges.push([r[0], d]); }
    const fillOf = c => c <= 1 ? 'var(--m-art)' : 'var(--m-road)', caseOf = c => c <= 1 ? 'var(--m-art-s)' : 'var(--m-case)';
    for (let c = 5; c >= 0; c--) if (byCls[c].length) h += `<path d="${byCls[c].join('')}" stroke="${caseOf(c)}" stroke-width="${RW[c][0]}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    for (let c = 5; c >= 0; c--) if (byCls[c].length) h += `<path d="${byCls[c].join('')}" stroke="${fillOf(c)}" stroke-width="${RW[c][1]}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (tunnels.length) h += `<path d="${tunnels.join('')}" stroke="var(--m-bridge)" stroke-width="2.4" stroke-dasharray="7 5" fill="none" opacity=".75"/>`;
    for (const [c, d] of bridges) h += `<path d="${d}" stroke="var(--m-bridge)" stroke-width="${RW[c][0] + 2}" fill="none" stroke-linecap="butt"/><path d="${d}" stroke="${fillOf(c)}" stroke-width="${RW[c][1]}" fill="none"/>`;
    // police and fire stations from the map
    for (const p of pack.places) {
      if (self.RSCityKit && !RSCityKit.isStation(p)) continue;
      if (p.k === 'fire') h += `<g transform="translate(${p.x} ${p.y})"><title>${esc(p.name)}</title><circle r="7" fill="#c8371e" stroke="#fff" stroke-width="1.5"/><path d="M0 -4c2 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1-3 1 1 1 1 2 1 0-1-1-2 0-3z" fill="#fff"/></g>`;
      if (p.k === 'police') h += `<g transform="translate(${p.x} ${p.y})"><title>${esc(p.name)}</title><circle r="6.5" fill="#2b4c8c" stroke="#fff" stroke-width="1.5"/><path d="M0 -4l3.5 1.4v2.2c0 2-1.6 3.4-3.5 4-1.9-.6-3.5-2-3.5-4v-2.2z" fill="#fff"/></g>`;
    }
    // hospitals in the scenario
    for (const p of hospitals) h += `<rect x="${p.x - 11}" y="${p.y - 11}" width="22" height="22" rx="5" fill="#d23b2d" stroke="#fff" stroke-width="2"/><path d="M${p.x - 2.5} ${p.y - 7}h5v4.5h4.5v5h-4.5v4.5h-5v-4.5h-4.5v-5h4.5z" fill="#fff"/>`;
    // labels: the longest stretch of each main road, along its direction, skipping ones that would overlap
    const boxes = [], free = b => !boxes.some(o => hit(o, b)) && (boxes.push(b), true);
    for (const p of hospitals) free({ x: p.x - 70, y: p.y - 30, w: 140, h: 20 });
    const extra = detail ? detailLabels(pack, free, halo) : '';
    // each named main road is labelled once, along the curve of its longest stretch
    // each named main road is labelled once, along the curve of its longest joined-up stretch
    const plen = f => { let L = 0; for (let k = 2; k < f.length; k += 2) L += Math.hypot(f[k] - f[k - 2], f[k + 1] - f[k - 1]); return L; };
    const byName = new Map();
    for (const r of pack.roads) { if (r[0] > 3 || r[1] < 0 || r[2] || !pack.names[r[1]] || r[3].length < 4) continue; const nm = pack.names[r[1]]; if (!byName.has(nm)) byName.set(nm, []); byName.get(nm).push(r); }
    const best = new Map();
    for (const [nm, list] of byName) {
      const ends = new Map(), key = (f, k) => f[k] + ',' + f[k + 1], used = new Set();
      for (const r of list) for (const k of [0, r[3].length - 2]) { const e = key(r[3], k); if (!ends.has(e)) ends.set(e, []); ends.get(e).push(r); }
      for (const r0 of list) {
        if (used.has(r0)) continue; used.add(r0);
        let f = r0[3].slice();
        for (let side = 0; side < 2; side++) {
          for (;;) {
            const e = key(f, f.length - 2), nx = (ends.get(e) || []).find(r => !used.has(r)); if (!nx) break;
            used.add(nx); const g = nx[3], fwd = key(g, 0) === e;
            const add = fwd ? g.slice(2) : (() => { const o = []; for (let k = g.length - 4; k >= 0; k -= 2) o.push(g[k], g[k + 1]); return o; })();
            f = f.concat(add);
          }
          const o = []; for (let k = f.length - 2; k >= 0; k -= 2) o.push(f[k], f[k + 1]); f = o;   // turn round and extend the other end
        }
        const L = plen(f);
        if (!best.has(nm) || best.get(nm).L < L) best.set(nm, { L, cls: Math.min(...list.map(r => r[0])), f });
      }
    }
    let lab = '', defs = '', n = 0;
    for (const [nm, s] of [...best].sort((a, b) => a[1].cls - b[1].cls || b[1].L - a[1].L).slice(0, 90)) {
      const fs = s.cls <= 1 ? 12.5 : 10.5, tw = nm.length * fs * .56;
      if (tw + 16 > s.L) continue;
      // the middle stretch that the text covers: for the overlap test, and to keep the text the right way up
      const mid = f => { const o = []; let acc = 0; const lo = (s.L - tw) / 2, hi = lo + tw; for (let k = 2; k < f.length; k += 2) { const d = Math.hypot(f[k] - f[k - 2], f[k + 1] - f[k - 1]); if (acc + d >= lo && acc <= hi) o.push(f[k - 2], f[k - 1], f[k], f[k + 1]); acc += d; } return o; };
      let f = s.f, pts = mid(f);
      if (pts[pts.length - 2] < pts[0]) { const g = []; for (let k = f.length - 2; k >= 0; k -= 2) g.push(f[k], f[k + 1]); f = g; pts = mid(f); }
      // skip roads too twisty under the text to read
      if (pts.length >= 4 && Math.hypot(pts[pts.length - 2] - pts[0], pts[pts.length - 1] - pts[1]) < tw * .8) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let k = 0; k < pts.length; k += 2) { x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); y0 = Math.min(y0, pts[k + 1]); y1 = Math.max(y1, pts[k + 1]); }
      if (x0 < 8 || x1 > 992 || y0 < 8 || y1 > 560) continue;
      if (!free({ x: x0 - 5, y: y0 - 5, w: x1 - x0 + 10, h: y1 - y0 + 10 })) continue;
      const id = `rl-${pack.key}-${n++}`;
      defs += `<path id="${id}" d="${flatD(f)}"/>`;
      lab += `<text font-size="${fs}" font-weight="${s.cls <= 1 ? 600 : 500}" fill="var(--m-label)" dy="3.3" ${halo}><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(nm)}</textPath></text>`;
    }
    h += `<defs>${defs}</defs>`;
    for (const w of pack.water) if (w[0]) { const f = w[1]; let sx = 0, sy = 0; for (let k = 0; k < f.length; k += 2) { sx += f[k]; sy += f[k + 1]; } const n = f.length / 2, b = { x: sx / n - 40, y: sy / n - 8, w: 80, h: 14 }; if (free(b)) lab += `<text x="${sx / n}" y="${sy / n + 4}" font-size="11" font-style="italic" text-anchor="middle" fill="var(--m-water-t)">${esc(w[0])}</text>`; }
    for (const r of pack.rivers) if (r[1] && r[2].length > 8) { const f = r[2], m = (f.length >> 2) << 1; if (free({ x: f[m] - 30, y: f[m + 1] - 7, w: 60, h: 14 })) lab += `<text x="${f[m]}" y="${f[m + 1] + 4}" font-size="11" font-style="italic" text-anchor="middle" fill="var(--m-water-t)" ${halo}>${esc(r[1])}</text>`; }
    for (const p of hospitals) lab += `<text x="${p.x}" y="${p.y - 16}" font-size="12" font-weight="700" text-anchor="middle" fill="#b02a1e" ${halo}>${esc(p.name)}</text>`;
    h += extra + lab + (detail ? areaLabels(pack, free) : '');
    // north arrow, scale bar (100 units = 500 m) and the data credit
    h += `<g transform="translate(962 540)"><circle r="18" fill="var(--m-halo)" stroke="var(--m-bld-s)"/><path d="M0 -12 L6 7 L0 3 L-6 7Z" fill="var(--m-ink)"/><text y="-21" font-size="10" font-weight="700" text-anchor="middle" fill="var(--m-ink)">N</text></g>`;
    h += `<g transform="translate(16 574)"><rect x="-6" y="-14" width="114" height="22" rx="4" fill="var(--m-halo)"/><path d="M0 0h100" stroke="var(--m-ink)" stroke-width="3"/><path d="M0 -4v8M100 -4v8M50 -2v4" stroke="var(--m-ink)" stroke-width="1.5"/><text x="50" y="-4" font-size="9" text-anchor="middle" fill="var(--m-ink)">500 m</text></g>`;
    h += `<text x="994" y="594" font-size="8.5" text-anchor="end" fill="var(--m-label)" ${halo}>${esc(pack.name)} map data © OpenStreetMap contributors, Overture Maps</text>`;
    return h;
  }

  // ---------- extra detail for the practice drill: neighbourhoods, stations and well-known places ----------
  // neighbourhood centres are approximate (placed by hand from their latitude and longitude)
  const AREAS = {
    pune: [['Deccan Gymkhana', 18.5167, 73.8406], ['Shivajinagar', 18.5262, 73.8470], ['Sadashiv Peth', 18.5108, 73.8495], ['Narayan Peth', 18.5163, 73.8512],
      ['Shaniwar Peth', 18.5196, 73.8545], ['Kasba Peth', 18.5222, 73.8600], ['Budhwar Peth', 18.5163, 73.8578], ['Raviwar Peth', 18.5138, 73.8610],
      ['Shukrawar Peth', 18.5068, 73.8570], ['Ganesh Peth', 18.5118, 73.8650], ['Somwar Peth', 18.5232, 73.8695], ['Rasta Peth', 18.5175, 73.8668],
      ['Erandwane', 18.5068, 73.8362], ['Camp', 18.5140, 73.8765], ['Navi Peth', 18.5060, 73.8452]],
    mumbai: [['Fort', 18.9338, 72.8350], ['Ballard Estate', 18.9398, 72.8410], ['Kala Ghoda', 18.9282, 72.8318], ['Marine Lines', 18.9448, 72.8238],
      ['Dhobi Talao', 18.9445, 72.8302], ['Kalbadevi', 18.9488, 72.8305], ['Girgaon', 18.9528, 72.8175], ['Masjid Bandar', 18.9505, 72.8392],
      ['Churchgate', 18.9318, 72.8262], ['Nariman Point', 18.9272, 72.8222]],
  };
  const POI_ICON = { station: '🚉', stadium: '🏟', museum: '🏛', landmark: '⭐', park: '🌳', college: '🎓', mall: '🛍', temple: '🛕', mosque: '🕌', church: '⛪', market: '🧺', office: '🏢', school: '🏫' };
  const POI_RANK = ['station', 'landmark', 'museum', 'stadium', 'park', 'market', 'temple', 'mosque', 'church', 'office', 'college', 'mall', 'school'];
  function detailLabels(pack, free, halo) {
    let h = '';
    const tag = (x, y, icon, name, fill, weight) => {
      const short = name.length > 30 ? name.slice(0, 28) + '…' : name, w = short.length * 6 + 22;
      if (x < 10 || x > 990 || y < 14 || y > 556 || !free({ x: x - 9, y: y - 9, w, h: 18 })) return '';
      return `<g class="map-poi"><title>${esc(name)}</title>${icon ? `<text x="${x}" y="${y + 4.5}" font-size="12" text-anchor="middle">${icon}</text>` : ''}<text x="${x + 10}" y="${y + 4}" font-size="10.5" font-weight="${weight}" fill="${fill}" ${halo}>${esc(short)}</text></g>`;
    };
    for (const p of pack.places) if (self.RSCityKit && RSCityKit.isStation(p)) h += tag(p.x, p.y, '', p.name, p.k === 'fire' ? '#b02a1e' : '#2b4c8c', 700);
    const pois = pack.places.filter(p => p.k === 'poi' && POI_ICON[p.cat]).sort((a, b) => POI_RANK.indexOf(a.cat) - POI_RANK.indexOf(b.cat) || b.c - a.c);
    let n = 0;
    for (const p of pois) { if (n >= 34) break; const t = tag(p.x, p.y, POI_ICON[p.cat], p.name, 'var(--m-ink)', 600); if (t) { h += t; n++; } }
    return h;
  }
  function areaLabels(pack, free) {
    let h = '';
    for (const [nm, lat, lng] of AREAS[pack.key] || []) {
      const { x, y } = RSCityKit.project(pack, lat, lng), w = nm.length * 8.2 + 10;
      if (x < 40 || x > 960 || y < 20 || y > 550) continue;
      free({ x: x - w / 2, y: y - 9, w, h: 16 });
      h += `<text class="map-area" x="${x.toFixed(0)}" y="${y.toFixed(0)}" font-size="12.5" font-weight="700" letter-spacing="2" text-anchor="middle" fill="var(--m-label)" opacity=".62" paint-order="stroke" stroke="var(--m-halo)" stroke-width="3">${esc(nm.toUpperCase())}</text>`;
    }
    return h;
  }

  const DEFS = `<defs>
    <radialGradient id="fxFire"><stop offset="0" stop-color="#ffcf5a" stop-opacity=".95"/><stop offset=".35" stop-color="#ff7a2f" stop-opacity=".7"/><stop offset="1" stop-color="#e8401c" stop-opacity="0"/></radialGradient>
    <radialGradient id="fxSmoke"><stop offset="0" stop-color="#5d5660" stop-opacity=".55"/><stop offset="1" stop-color="#5d5660" stop-opacity="0"/></radialGradient>
    <radialGradient id="fxWater"><stop offset="0" stop-color="#3f86b0" stop-opacity=".6"/><stop offset=".75" stop-color="#4f97c0" stop-opacity=".42"/><stop offset="1" stop-color="#4f97c0" stop-opacity="0"/></radialGradient>
    <radialGradient id="fxDust"><stop offset="0" stop-color="#a58c6c" stop-opacity=".65"/><stop offset="1" stop-color="#a58c6c" stop-opacity="0"/></radialGradient>
    <pattern id="fxBar" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#fff"/><rect width="6" height="12" fill="#d0312d"/></pattern>
    <pattern id="fxWet" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#e8f3fa"/><rect width="6" height="12" fill="#2a78b5"/></pattern>
    <pattern id="fxWetS" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="#e8f3fa"/><rect width="1.5" height="3" fill="#1d5f93"/></pattern>
  </defs>`;

  // the hazard drawn under each open incident: fire glow and smoke, flood water, collapse dust, accident lights
  function fx(i) {
    const k = i.type, h = i.hazard / 100, x = i.x, y = i.y;
    if (k === 'fire' || k === 'trapped') {
      // smaller where the map shows the real ground the fire could reach (spread below)
      const r = i.spread && i.spread.kind === 'fire' && i.spread.growing ? 10 + h * 18 : 16 + h * 46, sm = (n, dx, dy, rr, d) => `<circle class="fx-smoke" style="animation-delay:${d}s" cx="${x + dx}" cy="${y + dy}" r="${rr}" fill="url(#fxSmoke)"/>`;
      return `<g class="fx">${h > .05 ? sm(0, 14, -28, r * .9, 0) + sm(1, 30, -52, r * 1.05, 1.3) + sm(2, 46, -74, r * 1.2, 2.6) : ''}<circle class="fx-fire" cx="${x}" cy="${y}" r="${r}" fill="url(#fxFire)"/></g>`;
    }
    // on a real city map the water itself is drawn from the ground heights (spread below), so only the ripple shows
    if (k === 'flood') return `<g class="fx">${i.spread && i.spread.kind === 'flood' ? '' : `<ellipse cx="${x}" cy="${y + 4}" rx="${34 + h * 70}" ry="${26 + h * 52}" fill="url(#fxWater)"/>`}<ellipse class="fx-ripple" cx="${x}" cy="${y + 4}" rx="${24 + h * 40}" ry="${18 + h * 30}" fill="none" stroke="#2a78b5" stroke-width="2"/></g>`;
    if (k === 'collapse') {
      let rub = ''; for (let n = 0; n < 7; n++) { const a = n * 2.4, d = 12 + (n * 7) % 16; rub += `<rect x="${x + Math.cos(a) * d - 3}" y="${y + Math.sin(a) * d - 2}" width="${5 + n % 3 * 2}" height="${4 + n % 2 * 2}" transform="rotate(${n * 37} ${x + Math.cos(a) * d} ${y + Math.sin(a) * d})" fill="#7a6a58" opacity=".85"/>`; }
      return `<g class="fx"><circle class="fx-dust" cx="${x}" cy="${y}" r="${22 + h * 40}" fill="url(#fxDust)"/>${rub}</g>`;
    }
    if (k === 'accident') return `<g class="fx"><circle class="fx-ring" cx="${x}" cy="${y}" r="22" fill="none" stroke="#e0a21b" stroke-width="3"/><circle class="fx-ring r2" cx="${x}" cy="${y}" r="22" fill="none" stroke="#e0a21b" stroke-width="3"/></g>`;
    return `<g class="fx"><circle class="fx-ring" cx="${x}" cy="${y}" r="18" fill="none" stroke="#c8371e" stroke-width="2.5"/></g>`;
  }
  function closures(V) {
    return (V.closures || []).map(c => {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2, vert = c.h > c.w;
      const bar = vert ? `<rect x="${cx - 16}" y="${c.y + 6}" width="32" height="8" rx="2" fill="url(#${c.water ? 'fxWet' : 'fxBar'})" stroke="#0006"/><rect x="${cx - 16}" y="${c.y + c.h - 14}" width="32" height="8" rx="2" fill="url(#${c.water ? 'fxWet' : 'fxBar'})" stroke="#0006"/>`
        : `<rect x="${c.x + 6}" y="${cy - 16}" width="8" height="32" rx="2" fill="url(#${c.water ? 'fxWet' : 'fxBar'})" stroke="#0006"/><rect x="${c.x + c.w - 14}" y="${cy - 16}" width="8" height="32" rx="2" fill="url(#${c.water ? 'fxWet' : 'fxBar'})" stroke="#0006"/>`;
      return `<g class="closure"><title>${esc(c.label)}</title>${c.water ? `<rect x="${vert ? cx - 14 : c.x + 14}" y="${vert ? c.y + 14 : cy - 14}" width="${vert ? 28 : c.w - 28}" height="${vert ? c.h - 28 : 28}" fill="#2a78b5" opacity=".35"/>` : `<rect x="${vert ? cx - 13 : c.x + 14}" y="${vert ? c.y + 14 : cy - 13}" width="${vert ? 26 : c.w - 28}" height="${vert ? c.h - 28 : 26}" fill="#5a4a3a" opacity=".28"/>`}${bar}
        <circle cx="${cx}" cy="${cy}" r="11" fill="${c.water ? '#2a78b5' : '#d0312d'}" stroke="#fff" stroke-width="2.5"/><rect x="${cx - 6}" y="${cy - 2}" width="12" height="4" rx="1" fill="#fff"/></g>`;
    }).join('');
  }
  // how a flood or fire could spread (public/spread.js), for the control room: water now in blue, the extra water in
  // 10 minutes lighter; for a fire, the ground it could reach in 10 minutes in red and in 30 in orange, with the
  // buildings there outlined. Worked out here from the same numbers the engine shows, and kept until they change.
  const spreadMemo = new Map();
  function spread(V) {
    const SP = self.RSSpread, pack = V.scenario && V.scenario.city && self.RS_CITIES && self.RS_CITIES[V.scenario.city];
    if (!SP || !pack) return '';
    let h = '';
    for (const i of V.incidents) {
      const s = i.status === 'open' && i.spread;
      if (!s || (s.kind === 'fire' && !s.growing)) continue;
      const k = [pack.key, i.id, i.x, i.y, s.kind, s.depth, s.depth10, s.growing, s.closed].join('|');
      if (!spreadMemo.has(k)) { if (spreadMemo.size > 60) spreadMemo.clear(); spreadMemo.set(k, spreadSvg(SP, pack, i, s)); }
      h += spreadMemo.get(k);
    }
    return h;
  }
  const runsD = (runs, w) => runs.map(([r, a, b]) => `M${a * w} ${r * w}h${(b - a + 1) * w}v${w}h${-(b - a + 1) * w}Z`).join('');
  function spreadSvg(SP, pack, i, s) {
    if (s.kind === 'flood') {
      const F = SP.flood(pack, i.x, i.y, s.depth), w = F.cell;
      let h = '';
      if (s.growing && s.depth10 > s.depth) {
        const F2 = SP.flood(pack, i.x, i.y, s.depth10), now = new Set(F.runs.map(r => r.join(',')));
        h += `<path d="${runsD(F2.runs.filter(r => !now.has(r.join(','))), w)}" fill="#5aa7dd" opacity=".28"/>`;
      }
      h += `<path d="${runsD(F.runs, w)}" fill="#2a78b5" opacity=".42"/>`;
      if (s.closed) {
        const R = SP.wetRoads(pack, F), cols = Math.round(1000 / w);
        h += `<path d="${R.cells.map(c => `M${(c % cols) * w} ${Math.floor(c / cols) * w}h${w}v${w}h${-w}Z`).join('')}" fill="url(#fxWetS)" opacity=".85"/>`;
      }
      return `<g class="spread" pointer-events="none"><title>${esc(i.title)}: water ${s.depth} m deep here</title>${h}</g>`;
    }
    const A = SP.fire(pack, i.x, i.y, 30), w = A.cell, cols = Math.round(1000 / w);
    const near = A.cells.filter(c => c[1] <= 10).map(c => c[0]), far = A.cells.filter(c => c[1] > 10).map(c => c[0]);
    const sq = cs => cs.map(c => `M${(c % cols) * w} ${Math.floor(c / cols) * w}h${w}v${w}h${-w}Z`).join('');
    const bd = list => list.map(n => { const b = pack.buildings[n], P = b.length % 2 ? b.slice(0, -1) : b; let d = ''; for (let q = 0; q < P.length; q += 2) d += (q ? 'L' : 'M') + P[q] + ' ' + P[q + 1]; return d + 'Z'; }).join('');
    const bNear = SP.outlinesIn(pack, near, w), bFar = SP.outlinesIn(pack, far, w);
    return `<g class="spread" pointer-events="none"><path d="${sq(far)}" fill="#f59a23" opacity=".22"/><path d="${sq(near)}" fill="#e8412c" opacity=".3"/>` +
      `<path d="${bd(bFar)}" fill="#f59a23" fill-opacity=".35" stroke="#c46a00" stroke-width="1.2"/><path d="${bd(bNear)}" fill="#e8412c" fill-opacity=".45" stroke="#a3200f" stroke-width="1.2"/></g>`;
  }

  // roads slowed by a live feed or a reported jam: red when crawling (under 40% of normal speed), orange when slow
  let jamKey = '', jamSvg = '';
  function jams(V) {
    const pack = V.scenario && V.scenario.city && self.RS_CITIES && self.RS_CITIES[V.scenario.city];
    const slow = pack && V.traffic && V.traffic.mode !== 'off' ? (V.traffic.live || []).filter(l => l.ratio < 0.7) : [];
    const k = (pack ? pack.key : '') + '|' + slow.map(l => l.road + ':' + l.ratio.toFixed(2)).join(',');
    if (k === jamKey) return jamSvg;
    jamKey = k; jamSvg = '';
    if (!slow.length) return jamSvg;
    const want = new Map(slow.map(l => [l.road, l]));
    const lines = { red: [], orange: [] };
    for (const r of pack.roads) {
      const l = r[1] >= 0 && want.get(pack.names[r[1]]);
      if (l && r[3].length >= 4) lines[l.ratio < 0.4 ? 'red' : 'orange'].push(flatD(r[3]));
    }
    const col = { red: '#d0312d', orange: '#e8891c' };
    for (const c of ['orange', 'red']) if (lines[c].length) jamSvg += `<path class="jam" d="${lines[c].join('')}" fill="none" stroke="${col[c]}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity=".75" stroke-dasharray="10 6"><title>${esc(slow.filter(l => (l.ratio < 0.4) === (c === 'red')).map(l => `${l.road}: ${Math.round(l.ratio * 100)}% of normal speed (${l.src})`).join('\n'))}</title></path>`;
    return jamSvg;
  }
  const routePts = (t, at) => [[at ? at.x : t.x, at ? at.y : t.y], ...(t.path || [])];

  function pin(i, sel, small) {
    const b = i.score >= 60 ? 'hi' : i.score >= 38 ? 'mid' : 'lo', col = b === 'hi' ? '#c8371e' : b === 'mid' ? '#d98a12' : '#7a736b';
    const s = small ? .8 : .85 + i.score / 250, H = 34 * s;
    return `<g class="inc" data-id="${esc(i.id)}" style="cursor:pointer">
      ${b === 'hi' && !small ? `<ellipse class="ring2" cx="${i.x}" cy="${i.y}" rx="16" ry="6" fill="none" stroke="${col}" stroke-width="3"/>` : ''}
      <ellipse cx="${i.x}" cy="${i.y}" rx="${7 * s}" ry="${3 * s}" fill="#0000004d"/>
      <path transform="translate(${i.x} ${i.y}) scale(${s})" d="M0 0 C-5 -9 -17 -18 -17 -31 A17 17 0 1 1 17 -31 C17 -18 5 -9 0 0Z" fill="${col}" stroke="${sel ? 'var(--m-ink)' : '#fff'}" stroke-width="${sel ? 3.5 : 2}"/>
      <text x="${i.x}" y="${i.y - H + 6}" font-size="${14 * s}" font-weight="800" text-anchor="middle" fill="#fff">${i.score}</text>
      <text x="${i.x + 18 * s + 3}" y="${i.y - H - 4}" font-size="15" font-weight="800" fill="var(--m-ink)" paint-order="stroke" stroke="var(--m-halo)" stroke-width="4">${esc(i.id)}</text></g>`;
  }
  // a team badge; moving teams get a heading arrow, teams with a live phone get a green GPS ring
  function teamBadge(t, K, label, sel) {
    const [bg, fg] = KIND_COL[t.kind] || ['#333', '#fff'];
    const moving = t.status === 'enroute' && t.gps && t.gps.spd > 0;
    return `${t.live ? '<circle class="gps-ring" r="19" fill="none" stroke="#2fae6b" stroke-width="2.5"/>' : ''}
      ${moving ? `<path transform="rotate(${t.gps.hdg})" d="M0 -26 L7 -15 L-7 -15Z" fill="${t.kind === 'medical' ? '#c8371e' : bg}" stroke="#fff" stroke-width="1.5"/>` : ''}
      <rect x="-15" y="-11" width="30" height="22" rx="6" fill="${bg}" stroke="${sel ? '#2f7de1' : t.status === 'idle' ? 'var(--m-ink)' : '#fff'}" stroke-width="${sel ? 3.5 : 2}"/>
      ${t.kind === 'medical' ? '<path d="M-2 -7h4v5h5v4h-5v5h-4v-5h-5v-4h5z" fill="#c8371e"/>' : `<text y="5" font-size="13" font-weight="800" text-anchor="middle" fill="${fg}">${K[t.kind].short}</text>`}
      ${label ? `<text y="26" font-size="12" font-weight="700" text-anchor="middle" fill="var(--m-ink)" paint-order="stroke" stroke="var(--m-halo)" stroke-width="3.5">${esc(t.id)}</text>` : ''}`;
  }
  // where a team is drawn: teams working at the same incident stand side by side under its pin
  function spot(V, t) {
    if (t.status !== 'onsite') return { x: t.x, y: t.y };
    const k = V.teams.filter(o => o.target === t.target && o.status === 'onsite').indexOf(t);
    return { x: t.x + k * 34 - 30, y: t.y + 22 };
  }
  const poly = pts => pts.map(p => p.join(',')).join(' ');
  function routes(V, at = {}) {
    let h = '';
    for (const t of V.teams) if (t.status === 'enroute' && t.path?.length) {
      const pts = poly(routePts(t, at[t.id]));
      h += `<polyline data-route="${esc(t.id)}" points="${pts}" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/><polyline data-route2="${esc(t.id)}" class="route" points="${pts}" fill="none" stroke="#2f7de1" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    return h;
  }
  function trails(V) {
    let h = '';
    for (const t of V.teams) if (t.trail?.length > 1 && t.status !== 'idle') h += `<polyline points="${poly(t.trail)}" fill="none" stroke="${t.live ? '#2fae6b' : '#6b5f7a'}" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round" opacity=".8"/>`;
    return h;
  }
  function resolved(V) {
    return V.incidents.filter(i => i.status !== 'open').map(i => `<g><circle cx="${i.x}" cy="${i.y}" r="9" fill="#2f8a5a" stroke="#fff" stroke-width="2"/><path d="M${i.x - 4} ${i.y}l3 3 5-6" stroke="#fff" stroke-width="2" fill="none"/></g>`).join('');
  }

  // a static picture of the map (report picker, responder phone, message locations)
  function draw(V, { sel, pick, place, focus, mine } = {}) {
    // mine: the public reporter's view: their spot, their own emergency and the team coming to it, nobody else's
    if (mine !== undefined) {
      let h = DEFS + base(V.key, V.scenario, V.hospitals, true) + closures(V);
      const i = mine && V.incidents.find(x => x.id === mine);
      if (i) {
        for (const t of V.teams.filter(t => t.target === i.id)) { const p = spot(V, t); h += `<g transform="translate(${p.x} ${p.y})">${teamBadge(t, V.kinds, true, true)}</g>`; }
        if (i.status === 'open') h += pin(i, true, false);
      }
      if (place && !(i && i.status === 'open')) h += `<g><circle cx="${place.x}" cy="${place.y}" r="16" fill="#c8371e33" stroke="#c8371e" stroke-width="4" stroke-dasharray="5 4"/><path d="M${place.x - 26} ${place.y}h52M${place.x} ${place.y - 26}v52" stroke="#c8371e" stroke-width="3"/></g>`;
      return h;
    }
    let h = DEFS + base(V.key, V.scenario, V.hospitals) + (pick ? '' : spread(V)) + jams(V) + closures(V);
    if (!pick) h += V.incidents.filter(i => i.status === 'open').map(fx).join('') + routes(V);
    h += resolved(V);
    if (!pick) for (const t of V.teams) { const p = spot(V, t); h += `<g transform="translate(${p.x} ${p.y})" opacity="${focus && focus !== t.id ? .55 : 1}">${teamBadge(t, V.kinds, t.status === 'idle' || focus === t.id, focus === t.id)}</g>`; }
    for (const i of V.incidents.filter(i => i.status === 'open').sort((a, b) => a.y - b.y)) h += pin(i, sel === i.id && !pick, pick);
    if (pick && place) h += `<g><circle cx="${place.x}" cy="${place.y}" r="16" fill="#c8371e33" stroke="#c8371e" stroke-width="4" stroke-dasharray="5 4"/><path d="M${place.x - 26} ${place.y}h52M${place.x} ${place.y - 26}v52" stroke="#c8371e" stroke-width="3"/></g>`;
    return h;
  }

  // the live map: layers that update on every new state, and teams that glide along their roads in between
  function live(svg, liveOpts = {}) {
    svg.innerHTML = DEFS + '<g data-l="base"></g><g data-l="fx"></g><g data-l="trails"></g><g data-l="routes"></g><g data-l="done"></g><g data-l="teams"></g><g data-l="pins"></g>';
    const L = Object.fromEntries([...svg.querySelectorAll('[data-l]')].map(g => [g.dataset.l, g]));
    let key = null, prev = null, anim = {}, raf = 0, t0 = 0, dur = 1000, cur = null, opts = {};
    const lenOf = pts => { let s = 0; for (let k = 1; k < pts.length; k++) s += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); return s; };
    const at = (pts, f) => {   // the point a fraction f of the way along a polyline, and the rest of the line after it
      let want = lenOf(pts) * f;
      for (let k = 1; k < pts.length; k++) {
        const [ax, ay] = pts[k - 1], [bx, by] = pts[k], d = Math.hypot(bx - ax, by - ay);
        if (want <= d || k === pts.length - 1) { const u = d ? Math.min(1, want / d) : 1; return { x: ax + (bx - ax) * u, y: ay + (by - ay) * u, rest: pts.slice(k) }; }
        want -= d;
      }
      return { x: pts[0][0], y: pts[0][1], rest: [] };
    };
    function frame(now) {
      const f = Math.min(1, (now - t0) / dur), e = f < .5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      const pos = {};
      for (const t of cur.teams) {
        const a = anim[t.id], g = L.teams.querySelector(`[data-team="${CSS.escape(t.id)}"]`);
        const p = a ? at(a, e) : { ...spot(cur, t), rest: [] };
        pos[t.id] = p;
        if (g) g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        if (a && t.status === 'enroute') {
          const pts = poly([[p.x, p.y], ...p.rest.slice(0, -1), ...routePts(t).slice(0)].filter((q, n, arr) => !n || q[0] !== arr[n - 1][0] || q[1] !== arr[n - 1][1]));
          for (const r of L.routes.querySelectorAll(`[data-route="${CSS.escape(t.id)}"],[data-route2="${CSS.escape(t.id)}"]`)) r.setAttribute('points', pts);
        }
      }
      if (f < 1) raf = requestAnimationFrame(frame);
    }
    function update(V, o = {}) {
      opts = o;
      if (key !== V.key) { L.base.innerHTML = base(V.key, V.scenario, V.hospitals, liveOpts.detail); prev = null; key = V.key; }
      L.fx.innerHTML = (liveOpts.spread === false ? '' : spread(V)) + jams(V) + closures(V) + V.incidents.filter(i => i.status === 'open').map(fx).join('');
      L.trails.innerHTML = o.trails === false ? '' : trails(V);
      L.routes.innerHTML = routes(V);
      L.done.innerHTML = resolved(V);
      L.pins.innerHTML = V.incidents.filter(i => i.status === 'open').sort((a, b) => a.y - b.y).map(i => pin(i, o.sel === i.id)).join('');
      L.teams.innerHTML = V.teams.map(t => `<g class="tm" data-team="${esc(t.id)}" transform="translate(${spot(V, t).x} ${spot(V, t).y})">${teamBadge(t, V.kinds, t.status === 'idle' || o.team === t.id, o.team === t.id)}</g>`).join('');
      // animate each team from where it was drawn to where it is now, along the road it was following
      cancelAnimationFrame(raf); anim = {};
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prev && prev.key === V.key && V.t === prev.t + 1 && !reduce) {
        for (const t of V.teams) {
          const p = prev.teams.find(x => x.id === t.id); if (!p) continue;
          const a = spot(prev, p), b = spot(V, t);
          if (Math.hypot(a.x - b.x, a.y - b.y) < 1) continue;
          const pts = [[a.x, a.y]];
          if (p.status === 'enroute' && p.path?.length) {
            // follow the previous route up to the corner nearest the new position
            let found = t.status === 'onsite';
            for (const q of p.path) { pts.push(q); if (Math.hypot(q[0] - t.x, q[1] - t.y) < 2) { found = true; break; } const nx = pts[pts.length - 2]; if (onSeg(nx, q, t)) { pts.pop(); found = true; break; } }
            if (!found) pts.length = 1;    // the team took a new route: just glide straight
          }
          pts.push([b.x, b.y]);
          anim[t.id] = pts;
        }
        t0 = performance.now(); dur = Math.max(300, (o.dur || 1000) * .92); cur = V;
        if (Object.keys(anim).length) { frame(t0); }
      }
      prev = V;
    }
    const onSeg = (a, b, p) => Math.abs((b[0] - a[0]) * (p.y - a[1]) - (b[1] - a[1]) * (p.x - a[0])) < 2 && p.x >= Math.min(a[0], b[0]) - 1 && p.x <= Math.max(a[0], b[0]) + 1 && p.y >= Math.min(a[1], b[1]) - 1 && p.y <= Math.max(a[1], b[1]) + 1;
    return { update };
  }

  // ---------- zoom and drag ----------
  function interactive(svg, onClick) {
    const vb = { x: 0, y: 0, w: 1000, h: 600 };
    const set = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    const fit = () => { vb.x = Math.max(0, Math.min(1000 - vb.w, vb.x)); vb.y = Math.max(0, Math.min(600 - vb.h, vb.y)); set(); };
    const zoom = (f, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) => {
      const w = Math.max(250, Math.min(1000, vb.w * f)), k = w / vb.w;
      vb.x = cx - (cx - vb.x) * k; vb.y = cy - (cy - vb.y) * k; vb.w = w; vb.h = w * .6; fit();
    };
    let drag = null, moved = false;
    svg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; moved = false; });
    addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      if (moved && vb.w < 1000) { const k = vb.w / svg.clientWidth; vb.x = drag.vx - dx * k; vb.y = drag.vy - dy * k; fit(); svg.classList.add('panning'); }
    });
    addEventListener('pointerup', () => { drag = null; svg.classList.remove('panning'); });
    svg.addEventListener('click', e => { if (moved) { moved = false; return; } onClick(e); });
    svg.addEventListener('dblclick', e => { const p = toMap(svg, e); zoom(.6, p.x, p.y); });
    const box = svg.parentElement, ctl = document.createElement('div');
    ctl.className = 'mapctl';
    ctl.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Show the whole map">⤢</button>';
    const [zi, zo, zr] = ctl.children;
    zi.onclick = () => zoom(.7); zo.onclick = () => zoom(1 / .7); zr.onclick = () => { Object.assign(vb, { x: 0, y: 0, w: 1000, h: 600 }); set(); };
    box.style.position = 'relative'; box.append(ctl);
    set();
  }
  function toMap(svg, e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }

  window.RSMap = { draw, live, interactive, toMap };
})();
