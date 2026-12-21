// RescueSync city kit: turns a real-city pack (public/cities/<key>.js, built from Overture Maps / OpenStreetMap)
// into scenarios the coordination engine can run, and gives the message reader the city's street names.
// Incidents are placed at real buildings next to named streets, teams start at real fire stations, police
// stations and hospitals, and closures fall on real roads and bridges. Incidents, people, bed counts and
// messages are simulated; no real business or school is named as the site of an emergency.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSCityKit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const rng = seed => { let s = hash(seed); return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const R = Math.round;
  const ROAD_CLASS = ['highway', 'main road', 'main road', 'road', 'street', 'lane'];

  // map units are 5 m: x east from the west edge, y south from the north edge
  function project(pack, lat, lng) {
    const [w, , , n] = pack.bbox, mx = 111320 * Math.cos(pack.center[0] * Math.PI / 180);
    return { x: (lng - w) * mx / pack.unit, y: (n - lat) * 110540 / pack.unit };
  }
  function unproject(pack, x, y) {
    const [w, , , n] = pack.bbox, mx = 111320 * Math.cos(pack.center[0] * Math.PI / 180);
    return { lat: n - y * pack.unit / 110540, lng: w + x * pack.unit / mx };
  }

  // ---------- geometry helpers, cached per pack ----------
  const prepCache = new Map();
  function prep(pack) {
    if (prepCache.has(pack.key)) return prepCache.get(pack.key);
    const verts = [], grid = new Map(), cell = 25;
    for (const [cls, ni, br, p, main] of pack.roads) {
      if (!main) continue;
      for (let k = 0; k < p.length; k += 2) {
        const nm0 = ni >= 0 ? pack.names[ni] : '', v = { x: p[k], y: p[k + 1], cls, name: nm0, br: br && !/tunnel|tünel|geçid|underpass|subway/i.test(nm0) ? 1 : 0 };
        verts.push(v);
        const g = Math.floor(v.x / cell) + ',' + Math.floor(v.y / cell);
        if (!grid.has(g)) grid.set(g, []); grid.get(g).push(v);
      }
    }
    const near = (p, maxd, test = () => true) => {
      let best = null; const r = Math.ceil(maxd / cell), gx = Math.floor(p.x / cell), gy = Math.floor(p.y / cell);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const v of grid.get((gx + i) + ',' + (gy + j)) || []) {
        const d = dist(p, v); if (d <= maxd && test(v) && (!best || d < best.d)) best = { ...v, d };
      }
      return best;
    };
    // buildings: centre and area
    const blds = [];
    for (const b of pack.buildings) {
      const n = b.length - (b.length % 2), pts = [];
      for (let k = 0; k < n; k += 2) pts.push({ x: b[k], y: b[k + 1] });
      if (pts.length < 3) continue;
      let a = 0, cx = 0, cy = 0;
      for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length], c = p.x * q.y - q.x * p.y; a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c; }
      if (Math.abs(a) < 1e-6) continue;
      const c = { x: cx / (3 * a), y: cy / (3 * a), area: Math.abs(a) / 2, floors: b.length % 2 ? b[b.length - 1] : null };
      if (c.x < 60 || c.x > 940 || c.y < 50 || c.y > 550) continue;
      const road = near(c, 30);
      if (!road) continue;
      const named = near(c, 70, v => v.name && !v.br && !/bridge|flyover|pul\b|köprü|tunnel|tünel|geçid/i.test(v.name));
      blds.push({ ...c, road, street: named ? named.name : '' });
    }
    // water: river lines, lakes and the sea coast (edges of land that are not the map border)
    const water = [];
    for (const [, , p] of pack.rivers || []) for (let k = 0; k < p.length; k += 2) water.push({ x: p[k], y: p[k + 1] });
    for (const [, p] of pack.water || []) for (let k = 0; k < p.length; k += 2) water.push({ x: p[k], y: p[k + 1] });
    for (const p of pack.coast || []) for (let k = 0; k < p.length; k += 2) if (p[k] > 3 && p[k] < 997 && p[k + 1] > 3 && p[k + 1] < 597) water.push({ x: p[k], y: p[k + 1] });
    const out = { verts, near, blds, water };
    prepCache.set(pack.key, out);
    return out;
  }
  function pickSpread(cands, n, rand, minD, avoid = []) {
    const order = cands.map(c => [rand(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]), got = [];
    for (let d = minD; got.length < n; d *= 0.7) {
      if (d < 8) d = 0;
      for (const c of order) { if (got.length >= n) break; if (!got.includes(c) && [...got, ...avoid.filter(Boolean)].every(g => dist(g, c) >= d)) got.push(c); }
      if (d === 0) break;
    }
    return got;
  }
  const near = (cands, p, lo, hi) => cands.filter(c => { const d = dist(c, p); return d >= lo && d <= hi; });
  const on = s => s ? `on ${s}` : 'in a side lane';
  const off = s => s ? `off ${s}` : 'in a side lane';
  const short = n => n.replace(/\s*\(.*\)|,.*$/g, '').trim();

  const PEOPLE = {
    India: { pre: '+91 9', names: ['Riya Deshpande', 'Arjun', 'Neha Joshi', 'Imran', 'Sunita Pawar', 'Rahul', 'Ganesh', 'Kavita', 'Rohit', 'Priya Nair', 'Sameer', 'Dr. Mehta'] },
    Nepal: { pre: '+977 98', names: ['Sita Shrestha', 'Ramesh', 'Anish Gurung', 'Pema', 'Bikash', 'Sunita Tamang', 'Rajan', 'Dr. Karki', 'Nisha', 'Suraj'] },
    'Türkiye': { pre: '+90 5', names: ['Ayşe Yılmaz', 'Mehmet', 'Elif', 'Murat', 'Zeynep Kaya', 'Can', 'Emre', 'Dr. Demir', 'Selin', 'Burak'] },
  };
  function phone(rand, pre) { let s = pre.replace(/\s/g, ''); while (s.replace(/\D/g, '').length < (pre.startsWith('+91') ? 12 : pre.startsWith('+977') ? 13 : 12)) s += Math.floor(rand() * 10); return s; }

  // ---------- teams and hospitals at real places ----------
  // stations that look like stations: no offices, cyber cells, banks or quarters that the map files under police
  const isFire = p => /fire|itfaiye|İtfaiye|agni|दमकल|अग्निशमन/i.test(p.name) && !/control room|zabita|ruhsat|hqrs/i.test(p.name);
  const isPolice = p => /police station|police chowki|polis merkezi|police merkezi|karakol|thana|थाना|ps\s|range|valley police|police office|police headquarter/i.test(p.name + ' ') && !/cyber|crime|economic|traffic|tourist|quarters|stores|yabanc|strateji|cinayet|bilişim|inceleme/i.test(p.name);
  const isStation = p => p.k === 'fire' ? isFire(p) : p.k === 'police' ? isPolice(p) : false;
  function servicePlaces(pack, rand, P) {
    const ok = p => P.near(p, 40);
    const fire = pack.places.filter(p => p.k === 'fire' && ok(p) && isFire(p)), police = pack.places.filter(p => p.k === 'police' && ok(p) && isPolice(p));
    // real hospitals that look like hospitals: no clinics, departments, adverts or company names
    const bad = /\||\s-\s|best|dept|department|solution|pvt|prison|surgeon|^dr\.?\s|polikl|semt|gastro|ward\b|clinic|pharmacy|yoga|naturopathy|ayur|homoeo|centre for|eye|dental|maternity|children|ent\b|e\.? ?n\.? ?t\b|neuro|cancer|ortho/i;
    const score = h => (/general|civil|government|govt|sassoon|kem|aiims|lnjp|lok nayak|ram manohar|bir hospital|medical college|teaching|railway|devlet|eğitim ve araştırma|egitim ve arastirma|state|city hospital|jaslok|bombay hospital|st\.? george|gt hospital/i.test(h.name) ? 3 : 0) + h.c;
    const hosp = pack.places.filter(p => p.k === 'hospital' && ok(p) && !bad.test(p.name)).sort((a, b) => score(b) - score(a));
    const hs = [];
    const words = n => new Set(n.toLowerCase().split(/[^a-zçğıöşü]+/).filter(w => w.length > 4 && !/hospital|hastanesi|medical|general|college|egitim|eğitim|arastirma|araştırma|devlet/.test(w)));
    const same = (a, b) => dist(a, b) < 40 || [...words(a.name)].some(w => words(b.name).has(w));
    for (const h of hosp) { if (hs.length >= 3) break; if (hs.every(g => dist(g, h) > 200 && !same(g, h))) hs.push(h); }
    for (const h of hosp) { if (hs.length >= 3) break; if (!hs.includes(h) && hs.every(g => dist(g, h) > 90 && !same(g, h))) hs.push(h); }
    return { fire, police: pickSpread(police, 4, rand, 200), hospitals: hs };
  }
  function base(list, k, fallback) { return list[k % Math.max(1, list.length)] || fallback; }

  // ---------- the three scenarios ----------
  function scenarios(pack) {
    const P = prep(pack), out = {}, folk = PEOPLE[pack.country] || PEOPLE.India, city = pack.name;
    for (const type of ['fire', 'quake', 'flood']) {
      const rand = rng(pack.key + type), sv = servicePlaces(pack, rand, P);
      const edgePt = { x: rand() < .5 ? 40 : 960, y: 120 + rand() * 360 };
      const hospitals = sv.hospitals.map(h => ({ name: short(h.name), x: R(h.x), y: R(h.y), beds: 6 + Math.floor(rand() * 11), real: true }));
      const fireBases = sv.fire.length ? sv.fire : sv.police, pol = sv.police.length ? sv.police : sv.fire;
      const amb = (n, from) => ({ id: 'A' + n, name: 'Ambulance ' + n, kind: 'medical', x: R(from.x), y: R(from.y), base: from.name || 'roadside' });
      const nm = k => folk.names[k % folk.names.length], ph = k => phone(rng(pack.key + type + k), folk.pre);
      const blds = P.blds;
      let sc;
      if (type === 'fire') {
        const named = blds.filter(b => b.street && b.road.cls <= 4);
        const b0 = pickSpread(named.filter(b => b.x > 250 && b.x < 750 && b.y > 150 && b.y < 450), 1, rand, 0)[0] || named[0];
        const [b1, b2, b3] = pickSpread(near(blds, b0, 25, 80), 3, rand, 22, [b0]);
        const [b4] = pickSpread(near(blds, b0, 30, 70), 1, rand, 20, [b0, b1, b2, b3]);
        const [b5] = pickSpread(near(blds, b0, 250, 450), 1, rand, 0);
        const st = b0.street, cl = P.near({ x: b0.x + 60, y: b0.y }, 120, v => v.name && v.name !== st && v.cls <= 3) || P.near(b0, 160, v => v.name && v.cls <= 3);
        sc = {
          name: `${city}: market fire at night`, start: 1290,
          incidents: [
            { id: 'I1', title: `Fire in shops ${on(st)}`, type: 'fire', x: R(b0.x), y: R(b0.y), hazard: 72, people: 0, injured: 2, trend: 1, src: 'Fire alarm' },
            { id: 'I2', title: `Families trapped on upper floors ${on(b1.street)}`, type: 'trapped', x: R(b1.x), y: R(b1.y), hazard: 45, people: 9, injured: 0, trend: 1, src: 'Phone call' },
            { id: 'I3', title: `Smoke in the stairwell of an apartment block ${off(b2.street)}`, type: 'trapped', x: R(b2.x), y: R(b2.y), hazard: 50, people: 4, injured: 1, trend: 0, src: 'Phone call' },
            { id: 'I4', title: `People with smoke inhalation ${on(b3.street || st)}`, type: 'medical', x: R(b3.x), y: R(b3.y), hazard: 0, people: 0, injured: 6, trend: 0, src: 'Shopkeeper' },
          ],
          teams: [
            ...fireBases.slice(0, 3).map((f, k) => ({ id: 'E' + (k + 1), name: 'Engine ' + (k + 1), kind: 'fire', x: R(f.x), y: R(f.y), base: f.name })),
            ...(fireBases.length < 2 ? [{ id: 'E2', name: 'Engine 2', kind: 'fire', x: R(base(pol, 1, edgePt).x), y: R(base(pol, 1, edgePt).y), base: base(pol, 1, {}).name || 'roadside' }] : []),
            { id: 'L1', name: 'Ladder 1', kind: 'rescue', x: R(base(fireBases, 0, edgePt).x), y: R(base(fireBases, 0, edgePt).y), base: base(fireBases, 0, {}).name || 'roadside' },
            { id: 'R1', name: 'Rescue squad', kind: 'rescue', x: R(base(pol, 2, edgePt).x), y: R(base(pol, 2, edgePt).y), base: base(pol, 2, {}).name || 'roadside' },
            ...hospitals.map((h, k) => amb(k + 1, h)),
          ],
          closures: cl ? [{ id: 'crowd', label: `Onlookers and parked cars block ${cl.name}`, x: R(cl.x - 14), y: R(cl.y - 14), w: 28, h: 28 }] : [],
          sms: [
            { t: 1, from: ph(1), name: nm(0), loc: { x: R(b1.x + 3), y: R(b1.y - 2) }, text: `pls help we r stuck on the top floor${b1.street ? ' on ' + b1.street : ''}, smoke coming under the door. 3 of us + my mom` },
            { t: 2, from: ph(2), name: nm(1), text: `theres a big fire in the shops${st ? ' on ' + st : ''}, flames from the road. is someone coming??` },
            { t: 4, from: ph(3), name: nm(9), loc: { x: R(b3.x), y: R(b3.y) }, text: `my father cant breathe properly, lots of people coughing here${b3.street ? ', ' + b3.street : ''}` },
            { t: 7, from: ph(4), name: nm(10), text: `smoke in our stairs cant go down${b2.street ? '. building off ' + b2.street : ''}. 2 people` },
          ],
          events: [
            { t: 4, add: { title: `Fire spreading to the next building ${on(b4 && b4.street || st)}`, type: 'fire', x: R((b4 || b0).x), y: R((b4 || b0).y), hazard: 58, people: 6, injured: 0, trend: 1, src: 'Field team' } },
            { t: 6, add: { title: 'More people seen on a terrace', type: 'trapped', x: R(b1.x + 6), y: R(b1.y - 6), hazard: 45, people: 3, injured: 0, trend: 1, src: 'Social media' } },
            { t: 11, id: 'I3', d: { hazard: -10 }, trend: 0, note: 'Stairwell smoke venting through the roof door' },
            { t: 14, id: 'I1', d: { hazard: 22, injured: 1 }, trend: 1, note: 'Gas cylinders in a shop are heating up' },
            { t: 20, add: { title: `Elderly man collapsed during the power cut ${on(b5 && b5.street)}`, type: 'medical', x: R((b5 || b3).x), y: R((b5 || b3).y), hazard: 0, people: 0, injured: 1, trend: 0, src: 'Phone call' } },
          ],
        };
      } else if (type === 'quake') {
        const big = blds.filter(b => b.area > 60 || (b.floors || 0) >= 4);
        const [b0, b1, b2] = pickSpread(big.length > 20 ? big : blds, 3, rand, 230);
        const junc = pickSpread(P.verts.filter(v => v.cls <= 2 && v.name && v.x > 120 && v.x < 880 && v.y > 90 && v.y < 510), 1, rand, 0, [b0, b1, b2])[0];
        const [b3] = pickSpread(near(blds, b1, 15, 50), 1, rand, 0);
        const [b4] = pickSpread(blds, 1, rand, 200, [b0, b1, b2, junc]);
        const bridges = P.verts.filter(v => v.br && v.x > 80 && v.x < 920 && v.y > 60 && v.y < 540);
        const fly = pickSpread(bridges.length ? bridges : P.verts.filter(v => v.cls <= 1), 1, rand, 150, [b0, b1, b2])[0];
        const deb = P.near(b0, 60, v => v.cls >= 3 && v.name) || P.near(b0, 90, v => v.cls >= 2);
        sc = {
          name: `${city}: earthquake, magnitude 6.1`, start: 700,
          incidents: [
            { id: 'I1', title: `Apartment block partly collapsed ${on(b0.street)}`, type: 'collapse', x: R(b0.x), y: R(b0.y), hazard: 62, people: 14, injured: 5, trend: 0, src: 'Phone call', heard: ['Earthquake alert (USGS feed)', 'Phone call'] },
            { id: 'I2', title: `School wall collapsed onto the playground ${off(b1.street)}`, type: 'collapse', x: R(b1.x), y: R(b1.y), hazard: 40, people: 6, injured: 8, trend: 0, src: 'Teacher' },
            { id: 'I3', title: `Gas leak fire in a market lane ${off(b2.street)}`, type: 'fire', x: R(b2.x), y: R(b2.y), hazard: 66, people: 3, injured: 2, trend: 1, src: 'Sensor / alarm' },
            { id: 'I4', title: `Bus overturned ${on(junc.name)}`, type: 'accident', x: R(junc.x + 6), y: R(junc.y + 6), hazard: 20, people: 2, injured: 9, trend: 0, src: 'Traffic police' },
          ],
          teams: [
            { id: 'U1', name: 'USAR team 1', kind: 'rescue', x: R(base(pol, 0, edgePt).x), y: R(base(pol, 0, edgePt).y), base: base(pol, 0, {}).name || 'roadside' },
            { id: 'U2', name: 'USAR team 2', kind: 'rescue', x: R(base(pol, 1, edgePt).x), y: R(base(pol, 1, edgePt).y), base: base(pol, 1, {}).name || 'roadside' },
            { id: 'U3', name: 'Army rescue', kind: 'rescue', x: R(edgePt.x), y: R(edgePt.y), base: 'arriving from outside the city' },
            { id: 'E1', name: 'Engine 1', kind: 'fire', x: R(base(fireBases, 0, edgePt).x), y: R(base(fireBases, 0, edgePt).y), base: base(fireBases, 0, {}).name || 'roadside' },
            { id: 'E2', name: 'Engine 2', kind: 'fire', x: R(base(fireBases, 1, edgePt).x + 4), y: R(base(fireBases, 1, edgePt).y + 4), base: base(fireBases, 1, {}).name || 'roadside' },
            ...hospitals.map((h, k) => amb(k + 1, h)),
          ],
          closures: deb ? [{ id: 'debris', label: `Debris on ${deb.name || 'a side street'}`, x: R(deb.x - 14), y: R(deb.y - 14), w: 28, h: 28 }] : [],
          sms: [
            { t: 1, from: ph(1), name: nm(2), loc: { x: R(b0.x + 4), y: R(b0.y - 4) }, text: `building collapsed!!${b0.street ? ' ' + b0.street + '.' : ''} my neighbours are under the rubble i can hear them shouting. pls send help fast` },
            { t: 2, from: ph(2), name: nm(7), loc: { x: R(b1.x), y: R(b1.y) }, text: `This is a teacher at the school${b1.street ? ' off ' + b1.street : ''}. The wall fell on the playground, around 8 kids hurt, some bleeding.` },
            { t: 4, from: ph(3), name: nm(3), text: `gas leak and fire in the market lane${b2.street ? ' near ' + b2.street : ''}, come fast` },
            { t: 12, from: ph(1), name: nm(2), loc: { x: R(b0.x + 4), y: R(b0.y - 4) }, text: 'aftershock just now and more of the building came down. there were 2 more people on the stairs' },
          ],
          events: [
            { t: 5, add: { title: 'Children still inside the school east wing', type: 'collapse', x: R((b3 || b1).x), y: R((b3 || b1).y), hazard: 40, people: 4, injured: 0, trend: 0, src: 'Social media' } },
            { t: 10, id: 'I1', d: { hazard: 15, people: 2 }, trend: 1, note: 'Aftershock, magnitude 4.8. Apartment block unstable' },
            { t: 10, add: { title: `Office building cracked, 20 inside ${on(b4.street)}`, type: 'collapse', x: R(b4.x), y: R(b4.y), hazard: 50, people: 20, injured: 2, trend: 1, src: 'Field team' } },
            { t: 18, add: { title: `${fly.br ? 'Flyover' : 'Road'} cracked, cars stuck ${on(fly.name)}`, type: 'accident', x: R(fly.x + 8), y: R(fly.y + 8), hazard: 30, people: 5, injured: 1, trend: 0, src: 'Traffic police' } },
            { t: 18, close: { id: 'flyover', label: `${fly.name || 'Main road'} ${fly.br ? 'flyover' : ''} closed`.replace(/\s+/g, ' '), x: R(fly.x - 16), y: R(fly.y - 16), w: 32, h: 32 }, note: `Traffic police closed ${fly.name || 'the main road'} at the cracked ${fly.br ? 'flyover' : 'section'}` },
            ...(deb ? [{ t: 26, open: 'debris', note: `${deb.name || 'The side street'} reopened after the debris was cleared` }] : []),
          ],
        };
      } else {
        const wet = P.water.length >= 20;
        const nearW = b => { let d = 1e9; for (const w of P.water) { const e = dist(b, w); if (e < d) d = e; if (d < 15) break; } return d; };
        const shore = wet ? blds.filter(b => { const d = nearW(b); return d >= 12 && d <= 110; }) : blds;
        const pool = shore.length >= 12 ? shore : blds;
        const [b0, b2, b3] = pickSpread(pool, 3, rand, 200);
        const [b1] = pickSpread(near(pool, b0, 20, 70), 1, rand, 0);
        const bridges = P.verts.filter(v => v.br && (!wet || nearW(v) < 45) && v.x > 60 && v.x < 940 && v.y > 40 && v.y < 560);
        const [br1, br2] = pickSpread(bridges, 2, rand, 150);
        const low = P.near(b0, 140, v => v.cls <= 2 && v.name) || P.verts[0];
        const wpts = wet ? pickSpread(P.water.filter(w => w.x > 40 && w.x < 960 && w.y > 30 && w.y < 570 && P.near(w, 60)), 3, rand, 220) : pickSpread(P.verts, 3, rand, 250);
        const cross = br1 || P.near(b2, 150, v => v.name) || b2;
        const wclose = (v, id, what) => v && { id, label: `${v.name || 'Low'} ${what} under water`.replace(/\s+/g, ' '), x: R(v.x - 16), y: R(v.y - 16), w: 32, h: 32, water: true };
        sc = {
          name: `${city}: monsoon flood`, start: 960, flood: true,
          incidents: [
            { id: 'I1', title: `Families on rooftops ${on(b0.street)}`, type: 'flood', x: R(b0.x), y: R(b0.y), hazard: 60, people: 18, injured: 2, trend: 1, src: 'Phone call', heard: ['Flood warning (official alert)', 'Phone call'] },
            { id: 'I2', title: `Car swept away ${br1 ? 'near the ' + (br1.name ? br1.name + ' ' : '') + 'bridge' : on(cross.name || cross.street)}`, type: 'flood', x: R(cross.x + 10), y: R(cross.y + 10), hazard: 70, people: 3, injured: 1, trend: 1, src: 'Field team' },
            { id: 'I3', title: `Water entering a nursing home ${on(b2.street)}`, type: 'flood', x: R(b2.x), y: R(b2.y), hazard: 40, people: 8, injured: 4, trend: 1, src: 'Staff' },
            { id: 'I4', title: `Electric shock near a flooded transformer ${on(b3.street)}`, type: 'accident', x: R(b3.x), y: R(b3.y), hazard: 35, people: 0, injured: 2, trend: 0, src: 'Phone call' },
          ],
          teams: [
            ...wpts.map((w, k) => ({ id: 'B' + (k + 1), name: k === 2 ? 'NDRF boat' : 'Boat ' + (k + 1), kind: 'boat', x: R(w.x), y: R(w.y), base: wet ? 'on the water' : 'boat trailer' })),
            { id: 'R1', name: 'Rope rescue', kind: 'rescue', x: R(base(pol, 0, edgePt).x), y: R(base(pol, 0, edgePt).y), base: base(pol, 0, {}).name || 'roadside' },
            { id: 'F1', name: 'Pump unit', kind: 'fire', x: R(base(fireBases, 0, edgePt).x), y: R(base(fireBases, 0, edgePt).y), base: base(fireBases, 0, {}).name || 'roadside' },
            ...hospitals.slice(0, 2).map((h, k) => amb(k + 1, h)),
          ],
          closures: [wclose(br1 || low, 'lowbridge', br1 ? 'bridge' : 'underpass')].filter(Boolean),
          sms: [
            { t: 1, from: ph(1), name: nm(4), loc: { x: R(b0.x + 3), y: R(b0.y + 3) }, text: `water is till the first floor now${b0.street ? ', ' + b0.street : ''}. we are on the terrace, 6 people including 2 small kids. phone battery 12%` },
            { t: 3, from: ph(2), name: nm(5), text: `a car got washed away${br1 && br1.name ? ' near the ' + br1.name + ' bridge' : ''}, someone is holding on to a tree` },
            { t: 5, from: ph(3), name: nm(11), loc: { x: R(b2.x), y: R(b2.y) }, text: `Nursing home${b2.street ? ' on ' + b2.street : ''}: ground floor flooded, 4 patients on oxygen cant be moved easily. Need a boat and an ambulance.` },
            { t: 8, from: ph(4), name: nm(6), text: `paani ghar me aa gaya hai bachao, 4 log hai${b1 && b1.street ? ', ' + b1.street : ''}` },
          ],
          events: [
            { t: 6, id: 'I1', d: { hazard: 12, people: 4 }, trend: 1, note: 'Upstream dam releases water, level rising 30 cm an hour' },
            { t: 9, add: { title: 'Elderly couple on the first floor', type: 'flood', x: R((b1 || b0).x), y: R((b1 || b0).y), hazard: 55, people: 2, injured: 0, trend: 1, src: 'Social media' } },
            ...(br2 ? [{ t: 7, close: wclose(br2, 'bridge2', 'bridge'), note: `Water is over the ${br2.name ? br2.name + ' ' : ''}bridge, closed to vehicles` }] : []),
            { t: 14, add: { title: `Bus stranded in a flooded underpass ${on(low.name)}`, type: 'flood', x: R(low.x + 8), y: R(low.y + 8), hazard: 50, people: 22, injured: 0, trend: 1, src: 'Traffic police' } },
          ],
        };
      }
      sc.city = pack.key; sc.cityName = city; sc.country = pack.country; sc.kind = type; sc.landmarks = []; sc.hospitals = hospitals;
      out[pack.key + '-' + type] = sc;
    }
    return out;
  }

  // the city's street names for the message reader, each with sample points along the street
  const streetCache = new Map();
  function streets(pack) {
    if (streetCache.has(pack.key)) return streetCache.get(pack.key);
    const by = new Map();
    for (const [cls, ni, , p] of pack.roads) {
      if (ni < 0) continue;
      const n = pack.names[ni]; if (n.length < 4 || /^\d+$/.test(n)) continue;
      // one street, however the map spells it: "King koti road" and "King Koti Road", "Troop Bazar Rd" and "Troop Bazar Road"
      const key = n.toLowerCase().replace(/\./g, '').replace(/\brd$/, 'road').replace(/\bst$/, 'street').replace(/\bln$/, 'lane').replace(/\s+/g, ' ').trim();
      if (!by.has(key)) by.set(key, { name: n, cls, pts: [] });
      const s = by.get(key); s.cls = Math.min(s.cls, cls);
      if (s.name === s.name.toLowerCase() && n !== n.toLowerCase() || /\b(rd|st|ln)\.?$/i.test(s.name) && !/\b(rd|st|ln)\.?$/i.test(n)) s.name = n;
      for (let k = 0; k < p.length; k += 2) { const q = s.pts; if (!q.length || Math.hypot(q[q.length - 2] - p[k], q[q.length - 1] - p[k + 1]) > 18) q.push(p[k], p[k + 1]); }
    }
    const list = [...by.values()].map(s => {
      let cx = 0, cy = 0; const n = s.pts.length / 2;
      for (let k = 0; k < s.pts.length; k += 2) { cx += s.pts[k]; cy += s.pts[k + 1]; }
      cx /= n; cy /= n; let best = 0, bd = 1e9;
      for (let k = 0; k < s.pts.length; k += 2) { const d = Math.hypot(s.pts[k] - cx, s.pts[k + 1] - cy); if (d < bd) { bd = d; best = k; } }
      return { ...s, x: s.pts[best], y: s.pts[best + 1] };
    });
    const places = pack.places.filter(p => p.k !== 'police' || true).map(p => ({ name: p.name, k: p.k, cat: p.cat, x: p.x, y: p.y }));
    const res = { named: list, places };
    streetCache.set(pack.key, res);
    return res;
  }

  // load a pack into the shared data object used by the engine: D.CITIES[key] and its three scenarios
  function register(D, pack) {
    D.CITIES = D.CITIES || {};
    D.CITIES[pack.key] = pack;
    Object.assign(D.SCENARIOS, scenarios(pack));
    return Object.keys(D.SCENARIOS).filter(k => k.startsWith(pack.key + '-'));
  }
  return { project, unproject, scenarios, streets, register, prep, isStation, ROAD_CLASS };
});
