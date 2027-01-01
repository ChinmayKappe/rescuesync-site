// RescueSync communications: reads citizens' text messages and writes the control room's replies
// and the teams' radio calls. Pure functions, shared by the server and the browser.
// The parser is rule-based on purpose: it works offline, it is fast, and every decision can be explained.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSComms = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const L = typeof RSLang !== 'undefined' ? RSLang : typeof require === 'function' ? require('./lang.js') : null;
  const CH = typeof RSCallHandler !== 'undefined' ? RSCallHandler : typeof require === 'function' ? require('./callhandler.js') : null;
  const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pick = (arr, seed) => arr[hash(seed) % arr.length];
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  // ---------- reading a message ----------
  // words that point to each incident type, in English and the Hinglish people actually type
  const TYPE_WORDS = {
    fire: /\b(fire|flames?|burn\w*|smoke|smoky|aag|dhu[ae]n?|jal (?:raha|rahi)|blaze|cylinder|gas leak|blast|explosion|pet(?:li|la|le)|bhajle)\b/,
    trapped: /\b(trap+ed|stuck|cant get out|can't get out|cannot get out|cant come down|can't come down|locked in|fas(?:a|e|i)|phas(?:a|e|i)|adak\w*|balcony|terrace|roof ?top|lift)\b/,
    collapse: /\b(collaps\w*|fell|fallen|gir (?:gaya|gayi|gai)|giri|padl[ia]|rubble|debris|crack\w*|daraar|caved|under the (?:rubble|debris)|bhukamp|earthquake|quake)\b/,
    flood: /\b(flood\w*|water|paani|pani|drown\w*|doob\w*|swept|washed|boat|river|naala|nala)\b/,
    accident: /\b(accident|crash\w*|collid\w*|overturn\w*|hit by|bike|truck|bus|car|tempo|rickshaw|skid\w*)\b/,
    medical: /\b(injur\w*|bleed\w*|blood|khoon|unconscious|behosh|faint\w*|not responding|breath\w*|saans|chest pain|heart|hurt|ghayal|zakhmi|cough\w*|burns?|fracture|broken (?:leg|arm)|fever|bukhar|bite|bitten|asthma|slipped|dizzy|chakkar)\b/,
  };
  const URGENT = /\b(spread\w*|rising|getting worse|bigger|fast|everywhere|quick|hurry|jaldi|badh (?:raha|rahi)|tez|asap|please+|pls+|plz|help+|bachao|urgent|emergency)\b|!!/;
  const CALM = /\b(under control|stopped|out now|bujh gay[ai]|receding|going down|safe now)\b/;
  const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
    a: 1, an: 1, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, dozen: 12, couple: 2 };
  const PEOPLE_W = /^(people|ppl|persons?|of|us|log|logo|members?|kids?|children|child|bacche|bachhe|baccha|students?|guests?|workers?|family|families|elderly|old|ladies|women|men|man|woman|person|boys?|girls?|guys?|lok|jan|mula|inside|trapped|stuck|more|patients?|passengers?|fishermen|neighbou?rs?|residents?)$/;
  const HURT_W = /^(injured|hurt|bleeding|wounded|ghayal|zakhmi|unconscious|behosh|patients?|need|burnt|burned|critical|serious)$/;
  const MORE_W = /\b(more|another|aur|extra|also)\b/;

  function numbers(t) {
    // returns [{n, after: next few words}] for "3", "3-4", "15 to 20", "two", "family of 4"
    const words = t.replace(/[^a-z0-9\s+-]/g, ' ').split(/\s+/).filter(Boolean), out = [];
    for (let k = 0; k < words.length; k++) {
      let w = words[k], n = null, skip = 0;
      const range = w.match(/^(\d{1,3})[-–](\d{1,3})$/);
      if (range) n = Math.max(+range[1], +range[2]);
      else if (/^\d{1,3}\+?$/.test(w)) { n = parseInt(w, 10); if (words[k + 1] === 'to' && /^\d+$/.test(words[k + 2] || '')) { n = Math.max(n, +words[k + 2]); skip = 2; } }
      else if (NUMW[w] != null && !(w === 'a' || w === 'an' || w === 'do') ) n = NUMW[w];
      else if ((w === 'a' || w === 'an') && /^(couple|few|dozen)$/.test(words[k + 1] || '')) { n = words[k + 1] === 'dozen' ? 12 : 2; skip = 1; }
      else if (w === 'do' && PEOPLE_W.test(words[k + 1] || '')) n = 2;
      if (n == null) continue;
      if (/^(\d+)(st|nd|rd|th)$/.test(words[k + 1 + skip] || '') || /^(floor|flr|mala|%|percent|min|mins|minutes|km|am|pm|lane|no|number)$/.test(words[k + 1 + skip] || '')) continue;
      out.push({ n, before: words.slice(Math.max(0, k - 3), k), after: words.slice(k + 1 + skip, k + 5 + skip) });
      k += skip;
    }
    return out;
  }

  // places: landmarks, hospitals and streets in the scenario, matched by their distinctive words
  function places(sc, streets) {
    const P = [];
    const STOP = /^(the|of|a|floors?|\d+|block|park|public|old|road|street|lane|colony|camp|centre|center|hospital|general)$/;
    for (const l of (sc && sc.landmarks) || []) {
      const words = l.label.toLowerCase().replace(/[(),]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.test(w));
      const extra = /school/i.test(l.label) ? ['school'] : /market/i.test(l.label) ? ['market', 'bazaar', 'bazar'] : /office/i.test(l.label) ? ['office', 'offices'] : /car park/i.test(l.label) ? ['parking', 'car park'] : /depot/i.test(l.label) ? ['depot', 'bus stand'] : /camp/i.test(l.label) ? ['camp', 'relief'] : [];
      P.push({ label: l.label.replace(/,.*$/, ''), keys: [...new Set([...words, ...extra])], x: l.x + l.w / 2, y: l.y + l.h / 2, area: { x: l.x - 10, y: l.y - 10, w: l.w + 20, h: l.h + 20 }, prec: 'building' });
    }
    // a hospital is found by its own word ("sassoon") or its whole name, never by a city's name or "city" alone:
    // "Mumbai Pune expressway" is not KEM Hospital Pune, and "the city centre" is not City Hospital
    const CITYN = /^(pune|mumbai|delhi|chennai|kolkata|hyderabad|bengaluru|bangalore|kathmandu|istanbul)$/;
    const hkeys = n => { const ws = n.toLowerCase().replace(/['’.]/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean), short = ws.filter(w => !CITYN.test(w));
      return [...new Set([ws.find(w => w.length > 3 && !STOP.test(w) && !CITYN.test(w) && w !== 'city' && w !== 'town'), ws.join(' '), short.length >= 2 ? short.join(' ') : null].filter(k => k && k.length >= 4))]; };
    for (const h of sc.hospitals || []) P.push({ label: h.name, keys: hkeys(h.name), x: h.x, y: h.y, area: { x: h.x - 50, y: h.y - 45, w: 100, h: 90 }, prec: 'building' });
    if (streets && streets.named) {
      // a real city: every named street, plus hospitals, stations, colleges, temples and other known places
      const generic = /^(main|old|new|link|service|internal|station|market|ring|cross|first|second|third)$/;
      const strip = n => n.replace(/\s+(road|rd\.?|marg|path|street|st\.?|lane|sadak|galli|gali|chowk|sokağı|sokak|caddesi|bulvarı|avenue|salai|sarani|high road|rasta)$/i, '').trim();
      for (const st of streets.named) {
        const k = st.name.toLowerCase().replace(/[.]/g, ''), short = strip(k);
        const keys = [k]; if (short !== k && short.length >= 5 && !generic.test(short)) keys.push(short);
        // "Lokmanya Tilak Road" is also just "Tilak Road" (but "Egmore High Road" is not just "High Road")
        const ws = k.split(/\s+/); if (ws.length >= 3 && short !== k && ws[ws.length - 2].length >= 4 && !/^(high|main|cross|link|new|old|ring|station|service)$/.test(ws[ws.length - 2])) keys.push(ws.slice(-2).join(' '));
        // a two-word name is often written as one: "Mukharam Jahi Road" is also "Mukharamjahi Road" (ముకరంజాహి రోడ్డు)
        // (and "Chader Ghat Bridge" is "Chaderghat Bridge")
        const jn = k.match(/^([a-z]{3,}) ([a-z]{3,})( (?:high |main )?(?:road|rd|marg|path|street|st|lane|salai|sarani|bridge|flyover))$/);
        if (jn && ![jn[1], jn[2]].some(w => generic.test(w) || w === 'high')) keys.push(jn[1] + jn[2] + jn[3]);
        // people say "road" for a marg, a path, a salai (Tamil) or a sarani (Bengali), and the other way round
        for (const x of [...keys]) { const m = x.match(/^(.*) (road|marg|path|salai|sarani)$/); if (m && m[1].length >= 4) for (const w of ['road', 'marg', 'path']) if (w !== m[2]) keys.push(m[1] + ' ' + w); }
        P.push({ label: st.name, keys, street: true, x: st.x, y: st.y, pts: st.pts, area: { x: st.x - 45, y: st.y - 45, w: 90, h: 90 }, prec: 'street' });
      }
      for (const pl of streets.places || []) {
        const n = pl.name.replace(/\s*\(.*\)|,.*$|\s+[-–|].*$/g, '').trim(), k = n.toLowerCase();
        if (k.length < 5) continue;
        const keys = [k];
        if (pl.cat === 'station') { const w = k.split(/\s+/)[0]; if (w.length > 3) keys.push(w + ' station'); }
        P.push({ label: n, keys, x: pl.x, y: pl.y, area: { x: pl.x - 40, y: pl.y - 40, w: 80, h: 80 }, prec: 'building' });
      }
    } else if (streets) {
      for (const [x, n] of Object.entries(streets.x)) if (+x > 0 && +x < 1000) P.push({ label: n, keys: [n.toLowerCase()], street: true, x: +x, y: 300, area: { x: +x - 25, y: 0, w: 50, h: 600 }, prec: 'street' });
      for (const [y, n] of Object.entries(streets.y)) if (+y > 0 && +y < 600) P.push({ label: n, keys: [n.toLowerCase()], street: true, x: 500, y: +y, area: { x: 0, y: +y - 25, w: 1000, h: 50 }, prec: 'street' });
    }
    return P;
  }
  // words that only say what kind of street it is
  const TYPE_W = ['road', 'street', 'lane', 'marg', 'path', 'salai', 'sarani', 'nagar', 'chowk', 'galli', 'gali', 'bazar', 'market', 'station', 'bridge', 'colony', 'circle', 'cross', 'main', 'avenue'];
  const lite = s => String(s).toLowerCase().replace(/[^a-z ]/g, '').replace(/(.)\1+/g, '$1');
  function lev(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[b.length];
  }
  function locate(t, sc, streets, loose) {
    const P = places(sc, streets);
    // a message first written in Devanagari is matched loosely, by consonants: "lakshmi rod" finds Laxmi Road
    const sk = s => ' ' + s.split(/\s+/).map(w => L.skel(w, loose)).filter(Boolean).join(' ') + ' ', tsk = loose && L ? sk(t) : '';
    // ...but a name that sounds like a plain street word is not found by that word: "street" is not Stuart Lane
    const plain = loose && L ? new Set(TYPE_W.map(w => sk(w))) : null;
    const test = (p, s) => { p.hit = p.keys.filter(k => new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(s) || (loose && L && sk(k).length >= 6 && !plain.has(sk(k)) && tsk.includes(sk(k)))).sort((a, b) => b.length - a.length)[0]; return !!p.hit; };
    // a street's own name is not a landmark: "Market Road" is not the old market
    const rest = P.filter(p => p.street).reduce((s, p) => s.split(p.keys[0]).join(' '), t);
    let hits = P.filter(p => test(p, p.street ? t : rest));
    // one stretch of text can name only one street: "laxmi road" is Laxmi Road, not also Laxmi Path (read as "road")
    // or Gadge Maharaj Road (read from "maharaj road"); the street whose own name matched the longest text wins
    const K = p => sk(p.hit).trim();
    // the same holds between a street and a place when names are matched by sound: "nampalli station road" is
    // Nampally Station Road, not Nampally Railway Station, and "nampalli railway station" is not Railway Station Lane
    if (loose && L) hits = hits.filter(a => !hits.some(b => b !== a && !b.street !== !a.street && K(b).length > K(a).length && (' ' + K(b) + ' ').includes(' ' + K(a) + ' ')));
    const bld = hits.find(p => !p.street);
    // two map streets read from the same words ("Laxmi Road" and "Laxmi Path") are taken as one street, drawn by both
    let st = hits.filter(p => p.street).filter((a, _, all) => !all.some(b => b !== a && K(b).length > K(a).length && K(b).includes(K(a))));
    // which words of the text a street was read from, and how far its spelling is from them
    const W = t.replace(/[.]/g, '').replace(/[^\p{L}\p{N}'\s]/gu, ' ').split(/\s+/).filter(Boolean);
    const at = p => { if (p.at) return p.at; const n = p.hit.split(/\s+/).length, kk = sk(p.hit); let best = { i: -1, d: 99 };
      for (let i = 0; i + n <= W.length; i++) { const s = W.slice(i, i + n).join(' '); if (s === p.hit || (loose && L && sk(s) === kk)) { const d = lev(lite(s), lite(p.hit)); if (d < best.d) best = { i, d }; } }
      return (p.at = best); };
    const same = (a, b) => K(a) === K(b) && at(a).i >= 0 && at(a).i === at(b).i;
    // of two streets read from the same words, the one spelt more like them wins: "hals road" is Halls Road, not Ellis Road
    st = st.filter((a, _, all) => !all.some(b => b !== a && same(a, b) && at(b).d < at(a).d));
    st = st.filter((a, _, all) => !all.some(b => b !== a && K(b) === K(a) && b.hit === b.keys[0] && a.hit !== a.keys[0]))
      .map(b => { const m = st.filter(a => a !== b && K(a) === K(b) && a.hit !== a.keys[0]); return m.length && b.pts ? { ...b, pts: [].concat(b.pts, ...m.map(a => a.pts || [])) } : b; });
    // what is still left from the same words is one street (drawn by all), not a junction of two
    st = st.filter((a, i, all) => !all.slice(0, i).some(b => same(a, b)));
    if (bld) return bld;
    return junction(st) || st[0] || null;
  }
  // where two streets named together meet
  function junction(st) {
    if (st.length >= 2 && st[0].pts) {    // two real streets: where they meet or come closest
      let best = null;
      for (let a = 0; a < st.length; a++) for (let b = a + 1; b < st.length; b++) {
        const A = st[a].pts, B = st[b].pts;
        for (let i = 0; i < A.length; i += 2) for (let j = 0; j < B.length; j += 2) { const d = Math.hypot(A[i] - B[j], A[i + 1] - B[j + 1]); if (!best || d < best.d) best = { d, x: (A[i] + B[j]) / 2, y: (A[i + 1] + B[j + 1]) / 2, a: st[a], b: st[b] }; }
      }
      if (best && best.d < 40) return { label: `${best.a.label} and ${best.b.label} junction`, x: best.x, y: best.y, area: { x: best.x - 45, y: best.y - 45, w: 90, h: 90 }, prec: 'junction' };
    }
    if (st.length >= 2) {    // "corner of Station Road and Temple Road"
      const v = st.find(p => p.area.h === 600), h = st.find(p => p.area.w === 1000);
      if (v && h) return { label: `${v.label} and ${h.label} junction`, x: v.x, y: h.y, area: { x: v.x - 45, y: h.y - 45, w: 90, h: 90 }, prec: 'junction' };
    }
    return null;
  }
  // for an AI reader (optional): the names it may choose from, and the place a chosen name means. A name that is
  // not on the map's own list finds nothing, so the reader cannot send a team to a place it made up.
  function placeNames(sc, streets) { return [...new Set(places(sc, streets).map(p => p.label))]; }
  function placeOf(names, sc, streets) {
    const P = places(sc, streets), picked = [], norm = x => String(x || '').toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
    for (const n of [].concat(names || []).slice(0, 2)) {
      const k = norm(n), same = k ? P.filter(p => norm(p.label) === k) : [];
      if (!same.length || picked.some(p => p.label === same[0].label)) continue;
      picked.push(same.length > 1 && same[0].pts ? { ...same[0], pts: [].concat(...same.map(p => p.pts || [])) } : same[0]);
    }
    const one = picked.find(p => !p.street) || junction(picked) || picked[0];
    return one ? (({ keys, hit, pts, street, ...p }) => p)(one) : null;
  }

  const BASE_HAZARD = { fire: 60, trapped: 50, collapse: 52, flood: 55, accident: 28, medical: 0 };
  function parse(text, sc, streets) {
    const lang = L ? L.lang(String(text || '')) : 'en';
    if (lang !== 'en') text = L.normalize(text);
    const t = ' ' + String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ') + ' ';
    // place names must not decide the type: "car park" is not a car accident, "bus depot" is not a bus crash
    let tt = t;
    for (const l of (sc && sc.landmarks) || []) tt = tt.split(l.label.toLowerCase().replace(/\s*\(.*\)|,.*$/g, '')).join(' place ');
    for (const h of (sc && sc.hospitals) || []) tt = tt.split(h.name.toLowerCase()).join(' place ');
    tt = tt.replace(/\b(car park|parking|bus depot|bus stand|trauma centre|relief camp)\b/g, ' place ');
    tt = tt.replace(/\b(no ?one|nobody|koi nahi)\b ((\w+) ){0,2}(injured|hurt)\b/g, ' ');   // "no one hurt" is not a medical case
    const has = {}; for (const k in TYPE_WORDS) has[k] = TYPE_WORDS[k].test(tt);
    const STRUCT = /\b(building|wall|deewar|house|ghar|roof|bridge|flyover|balcony|imarat|ceiling|rubble|debris|stairs|apartments?|school|block|pole|daraar|crack\w*|bhukamp|earthquake|quake)\b/.test(tt);
    // a person collapsing or falling is a medical case, not a building collapse
    if (has.collapse && !STRUCT && has.medical) has.collapse = false;
    // a vehicle hit by something is an accident first
    if (has.collapse && has.accident && /\b(hit by|collid\w*|crash\w*|overturn\w*)\b/.test(tt) && !/\b(building|wall|house|imarat)\b/.test(tt)) has.collapse = false;
    // people shut in by smoke are trapped
    if (has.fire && !has.trapped && /\b(room \d+|inside|corridor|locked|door)\b/.test(tt) && /\b(us|we|me|people|ppl|log|kids|guests|of us)\b|\d/.test(tt)) has.trapped = true;
    // burns or breathing trouble after getting out is a medical case
    if (has.fire && has.medical && /\b(got out|we are out|are out|outside|escaped|bahar)\b/.test(tt) && !has.trapped) has.fire = false;
    // pick the type: people stuck in a fire or smoke are "trapped"; water outranks the generic words
    let type = null;
    if (has.collapse && !(has.flood && /\b(water|paani|pani)\b/.test(t))) type = 'collapse';
    else if (has.flood && !/\b(water ?(pipe|tank|bottle))\b/.test(t)) type = 'flood';
    else if (has.fire && has.trapped) type = 'trapped';
    else if (has.fire) type = 'fire';
    else if (has.trapped) type = 'trapped';
    else if (has.accident) type = 'accident';
    else if (has.medical) type = 'medical';

    let people = 0, injured = 0, more = false;
    for (const m of numbers(t)) {
      // look at the next few words, but stop at the next number: in "two bikes, 1 injured" the 2 are bikes
      const cut = m.after.findIndex(w => /^\d/.test(w) || NUMW[w] != null && !/^(a|an|do)$/.test(w)), near = m.after.slice(0, cut < 0 ? 3 : Math.min(3, cut)), before = m.before;
      if (/^(no|not|koi)$/.test(before[before.length - 1] || '')) continue;   // "no one hurt"
      if (before.slice(-3).some(w => /^(injured|hurt|ghayal|zakhmi)$/.test(w)) && /^(maybe|around|about|approx|nearly|almost)$/.test(before[before.length - 1] || '')) { injured = Math.max(injured, m.n); continue; }
      if (near.some(w => HURT_W.test(w)) && !near.some(w => /^(oxygen|floor)$/.test(w)) || /^(injured|hurt)$/.test(before[before.length - 1] || '')) injured = Math.max(injured, m.n);
      else if (near.some(w => PEOPLE_W.test(w)) || before.some(w => /^(are|r|hai|family|of|we)$/.test(w))) { people = Math.max(people, m.n); if (near.includes('more') || before.some(w => MORE_W.test(w))) more = true; }
    }
    { const w = t.match(/\bwith (\d{1,2}|one|two|three|four|five|six) others?\b/); if (w) people = Math.max(people, (+w[1] || NUMW[w[1]]) + 1); }
    if (/\b(amhi|aamhi|hum)\b/.test(t)) { const m = numbers(t).find(x => x.after.some(w => /^(jan|lok|log)$/.test(w))); if (m) people = Math.max(people, m.n); }
    if (/\b(on oxygen|cant be moved|can't be moved|bedridden|wheelchair)\b/.test(t)) { const m = numbers(t).find(x => x.after.includes('on') || x.after.includes('patients')); if (m) injured = Math.max(injured, m.n); }
    if (/\b(me|i am|i'm|im)\b/.test(t) && !people && (type === 'trapped' || type === 'flood' || type === 'collapse')) people = 1;
    // one person named without a number: "a man is drowning", "pregnant woman on the terrace"
    if (!people && (type === 'trapped' || type === 'flood' || type === 'collapse') && /\b(man|woman|boy|girl|child|baby|brother|sister|lady|person)\b/.test(t) && !/\b(men|women|people|children|kids|family)\b/.test(t)) people = 1;
    if (!people && (type === 'trapped' || type === 'flood' || type === 'collapse') && /\b(neighbou?rs|couple|parents)\b/.test(t)) people = 2;
    if (/\b(my (mom|mother|father|dad|wife|husband|son|daughter|baby|mother in law|grandmother|grandfather))\b/.test(t) && type !== 'medical') people = Math.max(people, 2);
    if (!injured && (has.medical || /\b(injur\w*|bleed\w*|unconscious|fracture)\b/.test(t)) && !/\b(no ?one|nobody|not|no|koi nahi)\b ((\w+) ){0,2}(is |was |got )?(injur|hurt)/.test(t) && /\b(bleed\w*|blood|unconscious|behosh|faint\w*|not responding|cant breathe|can't breathe|not breathing|saans|chest pain|fracture|broke|hurt|injur\w*|burns|burnt|coughing a lot|asthma|fever|bukhar|bite|bitten|slipped|cant stand|heart attack|dizzy|chakkar)\b/.test(t)) injured = 1;
    const estimated = !people && (type === 'trapped' || type === 'flood' || type === 'collapse');
    if (estimated) people = 2;
    const worse = URGENT.test(t) && !CALM.test(t);
    const base = BASE_HAZARD[type] ?? 40;
    const hazard = type === 'medical' ? 0 : Math.min(95, base + (worse ? 10 : 0) + (/\b(everywhere|whole|huge|massive|big|bahut)\b/.test(t) ? 8 : 0) - (CALM.test(t) ? 25 : 0));
    const floor = t.match(/\b(\d{1,2})(?:st|nd|rd|th)? ?(?:floor|flr|mala|manzil)\b/);
    const loc = locate(t, sc, streets, lang !== 'en' && lang);
    const kids = /\b(kids?|children|child|bacche|bachhe|baby|students?)\b/.test(t), elderly = /\b(old|elderly|grand(?:mother|father)|mother in law|senior|budhe|dadi|nani)\b/.test(t);
    const update = /\b(still|now|again|update|more|another|getting|stopped)\b/.test(t);
    const self = /\b(we|we're|were|us|our|me|i'm|im|i am|my|mine)\b/.test(t) && !/\b(my neighbou?rs?)\b/.test(t);
    const voices = /\b(hear (them|people|voices|someone)|shouting|calling out|under the (rubble|debris))\b/.test(t);
    const wd = waterDepth(t);
    const breathing = /\b(breath\w*|cough\w*)\b/.test(t) || /\bchest\b/.test(t.replace(wd ? wd.said : '\u0000', ' '));
    return { lang, self, voices, breathing, type, people, injured, more, estimated, hazard, trend: worse ? 1 : 0, calm: CALM.test(t), floor: floor ? +floor[1] : null, place: loc, kids, elderly, update, depth: wd ? wd.m : null, depthSaid: wd ? wd.said : null, words: Object.keys(has).filter(k => has[k]) };
  }

  // how deep the water is, from the way people say it: "knee deep", "up to the waist", "kamar tak paani",
  // "gudaghabhar paani", "3 feet of water". Body heights are rough adult averages, in metres.
  const BODY = [[0.15, 'ankles?|takhn\\w*|ghotya\\w*'], [0.5, 'knees?|ghut\\w*|gudagh\\w*|gudgh\\w*|muzhang\\w*|mokal\\w*'],
    [1.0, 'waist|hips?|kamar|kanbar\\w*|kambar\\w*|ituppu|iduppu|nadumu'], [1.3, 'chest|chhati|chhaati|seene|seena|chaati|maarbu|marbu'],
    [1.5, 'necks?|shoulders?|gale|galya\\w*|kazhuthu|kaluttu|meda']].map(([m, w]) => [m, new RegExp(
      `\\b(?:up ?to|till|until|reaching) (?:the |my |our |his |her |their )?(?:${w})\\b|\\b(?:${w})(?:[- ]?(?:deep|high|level)|\\s+(?:tak|bhar|paryant\\w*|alavu|lotu|varai|varaku|level|deep|high))\\b|\\b(?:${w})(?:bhar|paryant)\\b`)]);
  function waterDepth(t) {
    let m = t.match(/\b(?:(?:over|above) (?:my |our |the |a |his |her )?heads?|sir (?:ke )?upar|sar se upar|dokyavar\w*)\b/);
    if (m) return { m: 2, said: m[0] };
    for (const [d, re] of BODY) if ((m = t.match(re))) return { m: d, said: m[0] };
    m = t.match(/\b(\d+(?:\.\d+)?) ?(feet|foot|ft|metres?|meters?|m|inch(?:es)?)\b(?: of)? (?:water|deep|paani|pani)\b|\b(?:water|paani|pani) (?:is )?(\d+(?:\.\d+)?) ?(feet|foot|ft|metres?|meters?|m|inch(?:es)?) (?:deep|high)\b/);
    if (m) {
      const n = +(m[1] || m[3]), u = m[2] || m[4], v = /^f/.test(u) ? n * 0.3048 : /^i/.test(u) ? n * 0.0254 : n;
      if (v > 0 && v <= 6) return { m: Math.round(v * 100) / 100, said: m[0] };
    }
    return null;
  }

  const TYPE_TXT = { fire: 'fire', trapped: 'people trapped', collapse: 'building collapse', flood: 'flooding', accident: 'road accident', medical: 'medical emergency' };
  function title(p) {
    const bits = [cap(TYPE_TXT[p.type] || 'emergency')];
    if (p.floor) bits.push(`${p.floor}${['th', 'st', 'nd', 'rd'][(p.floor % 100 > 10 && p.floor % 100 < 14) || p.floor % 10 > 3 ? 0 : p.floor % 10]} floor`);
    if (p.place) bits.push(p.place.label);
    if (p.kids) bits.push('children inside'); else if (p.elderly) bits.push('elderly person');
    return bits.join(', ');
  }

  // ---------- the control room's replies ----------
  const TIPS = {
    fire: ['Get out if the way is clear and don\'t use the lift. If smoke blocks the stairs, stay in a room with the door shut and a wet cloth along the gap.',
      'Keep low, under the smoke. Don\'t go back inside for anything.', 'Move upwind and keep everyone away from the building and any gas cylinders.'],
    trapped: ['Keep the door shut and put a wet towel along the bottom. Stay near a window or the balcony and wave something bright so the crew can see you.',
      'Stay low where the air is cleaner and cover your nose and mouth with a damp cloth. Don\'t try the stairs if they\'re full of smoke.',
      'Stay where you are and keep the door closed. Switch on your phone torch at the window when you hear the sirens.'],
    collapse: ['Don\'t go into the damaged building and keep away from walls that look cracked. If someone is under the debris, keep talking to them but don\'t pull at the rubble.',
      'Move to an open area, away from walls, glass and power lines. There could be aftershocks.',
      'If you can hear people under the rubble, note where the voices are so you can show the rescue team. Please don\'t move heavy debris yourselves.'],
    flood: ['Go to the highest floor or the roof, and switch off the main power if it\'s safe to reach. Don\'t try to walk or drive through moving water.',
      'Stay on the roof or terrace and keep everyone together. Hang a bedsheet or something bright where a boat can see it.',
      'Keep away from the water, even if it looks shallow. Fast water can knock an adult over.'],
    accident: ['Don\'t move anyone who might have a neck or back injury. Switch on hazard lights and keep people off the road.',
      'Keep the injured warm and still, and press a clean cloth firmly on any bleeding.', 'Stay well back from the vehicles in case of fuel leaks.'],
    medical: ['Keep them sitting up if they\'re struggling to breathe, and loosen anything tight around the neck. Don\'t give food or water.',
      'Stay with them and keep them still. If they stop responding, call 112 straight away.', 'Press firmly on any bleeding with a clean cloth and keep the person warm.'],
  };
  // "Mr. Kulkarni" stays whole; "Riya Deshpande" becomes "Riya"
  const name1 = n => !n ? '' : /^(mr|mrs|ms|dr|prof)\.?$/i.test(n.split(' ')[0]) ? n.split(' ').slice(0, 2).join(' ') : n.split(' ')[0];
  const tidy = s => s.replace(/\s+/g, ' ').replace(/([.!?]) ([a-z])/g, (m, a, b) => a + ' ' + b.toUpperCase()).trim();
  const hi = (n, seed) => n ? pick([`Hi ${name1(n)}, `, `${name1(n)}, `, `Thanks ${name1(n)}. `], seed) : pick(['Thank you. ', ''], seed);
  const first = th => !th.msgs.some(m => m.dir === 'out');
  // the first reply introduces the control room; later ones just answer
  const open = (th, seed) => first(th) ? (th.name ? `Hi ${name1(th.name)}, this is the RescueSync control room. ` : 'This is the RescueSync control room. ') : hi(th.name, seed);
  const selfIn = p => p.self;
  // choose the safety advice that fits what the person described
  function tip(p, seed) {
    if (p.type === 'collapse' && p.voices) return TIPS.collapse[2];
    if (p.injured >= 1 && (p.type === 'collapse' || p.type === 'accident')) return 'Press firmly on any bleeding with a clean cloth, keep the injured still and warm, and don\'t move anyone with a neck or back injury.';
    if (p.type === 'medical' && p.breathing) return TIPS.medical[0];
    if (p.type === 'fire' && !p.self) return TIPS.fire[2];
    if (p.type === 'flood' && !p.self) return TIPS.flood[2];
    return pick(TIPS[p.type] || TIPS.medical, seed + 'tip');
  }

  // Hindi and Marathi replies: the same information, in the language the person wrote in
  const LR = th => th && th.lang && L && L.R[th.lang] ? L.R[th.lang] : null;
  const LH = th => first(th) ? LR(th).head : '';
  const local = {
    askWhere: th => LH(th) + LR(th).askWhere,
    askWhat: th => LH(th) + LR(th).askWhat,
    logged: (th, p, merged, coming) => {
      const R = LR(th), lg = th.lang, where = p.place ? p.place.label : '';
      const ask = p.estimated && p.self && !p.injured ? R.askCount : '';
      return `${LH(th)}${merged ? R.merged : R.logged(L.TYPE[lg][p.type] || '', where)}${coming ? ' ' + coming : ''} ${L.TIP[lg][p.type] || L.TIP[lg].medical}${ask}`.replace(/\s+/g, ' ').trim();
    },
  };
  const reply = {
    askWhere: (th, seed) => LR(th) ? local.askWhere(th) : tidy(`${open(th, seed)}We have your message. Where exactly are you? A street name, building or landmark near you helps us send the right team.`),
    askWhat: (th, seed) => LR(th) ? local.askWhat(th) : tidy(`${open(th, seed)}We have your location. What's happening there, and how many people are with you?`),
    logged(th, p, inc, merged, seed, coming, noTip) {
      if (LR(th)) return local.logged(th, p, merged, coming);
      const what = p.type === 'trapped' ? 'people trapped' : TYPE_TXT[p.type];
      const where = p.place && !/^near /.test(p.place.label) && p.place.prec !== 'street' ? ` at ${p.place.label}` : p.place?.prec === 'street' ? ` on ${p.place.label}` : '';
      const head = merged
        ? pick([`we already know about this and help is being organised. I've added your message to it.`,
          `we're already working on the ${what}${where}. I've added what you told us.`,
          `thanks for telling us. This is already on our board and I've added your details.`], seed)
        : pick([`we've logged it: ${what}${where}. Help is being arranged right now.`,
          `got it. ${cap(what)}${where} is on our board and we're sending help.`], seed);
      const ask = p.estimated && p.self && !p.injured ? ' How many people are with you?' : p.kids && p.self ? ' Keep the children close to you.' : '';
      const now = coming ? ' ' + coming : '';
      return tidy(`${open(th, seed)}${head}${now} ${noTip ? '' : tip(p, seed)}${noTip ? '' : ask}`);
    },
    // after an AI reader filled in what the rules could not read: the person can put it right
    check: th => LR(th) && LR(th).check || 'If I have the place or what is happening wrong, reply and tell me.',
    updated: (th, seed) => LR(th) ? LR(th).updated : pick([`Got it${th.name ? ', ' + name1(th.name) : ''}. I've passed that on to the crew. Hang in there.`, 'Thanks, that helps. The crew has the update.', 'Understood, we\'ve updated the crew. Stay where you are if it\'s safe.'], seed),
    onTheWay: (team, eta, seed, lang) => L && L.R[lang] ? L.R[lang].onTheWay(team, eta) : pick([`${team} is on the way, about ${eta} min out.`, `${team} has been sent and should reach you in about ${eta} minutes.`, `Help is coming: ${team} is about ${eta} min away.`], seed),
    dispatched: (th, team, eta, seed) => LR(th) ? LR(th).dispatched(team, eta) : pick([`Update: ${team} is on the way to you, about ${eta} min out.`, `${team} has been sent and should reach you in about ${eta} minutes.`, `Help is coming. ${team} is about ${eta} min away.`], seed) + (eta > 6 ? ' Please stay where you are.' : ''),
    arrived: (th, team, seed) => LR(th) ? LR(th).arrived(team) : pick([`${team} has reached the scene. Please follow the crew's instructions.`, `The crew from ${team} is there now. Make yourself seen if you can.`, `${team} has arrived. Shout or wave so they know where you are.`], seed),
    resolved: (th, seed) => `The emergency you reported is now marked as resolved. If you still need help, reply here or call 112. – RescueSync control room`,
    confirm: (th, seed) => LR(th) ? LR(th).confirm : `Our team reports the emergency you told us about is over. Are you and everyone with you safe now? Reply YES, or tell us what you still need. – RescueSync control room`,
    safeReply: (seed, lang) => L && L.R[lang] ? L.R[lang].safe : pick(['Yes we are all safe now, thank you so much', 'yes. everyone is ok. thanks', 'Yes safe. Thank you for sending help', 'haan sab theek hai, thank you'], seed),
    reopened: (th, seed) => LR(th) ? LR(th).reopened : `Sorry. We have reopened your case and are sending a team back to you now. Stay where you are if it is safe. – RescueSync control room`,
    thanks: (th, seed) => LR(th) ? LR(th).thanks : pick(['You\'re welcome. Stay safe.', 'Glad you\'re safe. Take care.', 'Thank you for letting us know.'], seed),
  };
  // answers to "are you safe now?": yes in English, Hindi and Marathi, or a plain thank-you
  const isSafe = t => (L && L.YES.test(t) && !L.NO.test(t)) || isSafeEn(t);
  const isSafeEn = t => /^\s*(yes|yeah|yep|y|ok|okay|safe|haan|ha|ho|hoy|हाँ|हां|हो|होय)\b/i.test(t) || /\b(we are|we're|i am|i'm|all|everyone is|sab) (safe|ok|fine|theek)\b/i.test(t) || /सुरक्षित/.test(t) || (/\b(thank|thanks|thx|shukriya|dhanyavad)\b/i.test(t) && !/\b(no|not|still|help|again)\b/i.test(t));
  const stillNeed = t => (L && L.NO.test(t)) || stillNeedEn(t);
  const stillNeedEn = t => /\b(no|not yet|still|again|help|nahi|nahin|nako)\b/i.test(t) || /नहीं|नाही|मदत/.test(t);
  const isThanks = t => (/\b(thank|thanks|thx|ty|shukriya|dhanyavad)\b/i.test(t) || /धन्यवाद|शुक्रिया|आभार/.test(t)) && String(t).length < 60;

  // ---------- radio calls from the teams ----------
  const STREET = r => r ? ` via ${r}` : '';
  const radio = {
    dispatch: (tm, inc, road, seed) => pick([`${tm.name}, copy. Responding to ${inc.id}${STREET(road)}.`, `${tm.name} en route to ${inc.id}${STREET(road)}.`, `Copy control, ${tm.name} rolling to ${inc.title.toLowerCase().split(',')[0]}.`], seed),
    reroute: (tm, label, road, seed) => pick([`${tm.name}: ${label} is blocked, going round${STREET(road)}.`, `${tm.name} rerouting${STREET(road)}, ${label.toLowerCase()} ahead.`], seed),
    redirect: (tm, from, to, seed) => `${tm.name}: copy, breaking off from ${from} and heading to ${to}.`,
    arrive(tm, inc, seed) {
      const k = tm.kind, ty = inc.type;
      const L = {
        fire: ty === 'flood' ? ['On scene, setting up the pumps.', 'On scene. Water is deep here, starting to pump out.']
          : ['On scene. Heavy smoke showing, laying a line now.', 'On scene, fire visible. Getting water on it.', 'On scene. Starting search and attack.'],
        rescue: ty === 'collapse' ? ['On scene. Partial collapse, starting a void search.', 'On scene. We can hear voices under the debris, shoring up first.']
          : ty === 'trapped' ? ['On scene. Raising the ladder to the balconies.', 'On scene. People visible at the windows, going up.']
          : ['On scene, assessing now.', 'On scene. Securing the area.'],
        medical: [`On scene. Triage started, ${Math.max(1, Math.round(inc.injured))} patients.`, 'On scene, treating patients now.', 'At the scene, setting up a casualty point.'],
        boat: ['Boat in the water. Making for the rooftops.', 'On the water, current is strong. Approaching now.', 'Boat launched, heading to the people on the roofs.'],
      }[k] || ['On scene.'];
      return `${tm.name}: ${pick(L, seed)}`;
    },
    progress(tm, inc, what, seed) {
      const L = {
        knock: inc.type === 'collapse' ? ['Structure is shored up, the area is stable now.', 'Unsafe walls are propped, we can work safely now.']
          : inc.type === 'accident' ? ['Vehicles are secured, the scene is safe now.', 'Fuel leak is contained, scene is safe.']
          : ['Fire is knocked down, checking for spread.', 'We have the fire under control.', 'Main body of fire is out, damping down.'],
        rescued: [`Got ${what} more out, ${Math.round(inc.people)} still to go.`, `${what} more people out safe. ${Math.round(inc.people)} remaining.`],
        treated: [`${what} patients treated, moving them to hospital.`, `Transporting ${what} to hospital.`],
        clear: ['All clear here. Available.', 'Job done, we\'re available.', 'Scene is clear, heading back to base.'],
      }[what === 'knock' || what === 'clear' ? what : typeof what === 'number' ? (tm.kind === 'medical' ? 'treated' : 'rescued') : 'clear'];
      return `${tm.name}: ${pick(L, seed)}`;
    },
  };

  // words worth matching against incident titles when a message could fit more than one incident
  const hints = text => (String(text).toLowerCase().match(/\b(kitchen|balcon\w*|lobby|reception|stair\w*|corridor|car ?park|parking|roof\w*|terrace|bridge|clinic|school|playground|wall|market|bus|office|lift|east|west|north|south|underpass|substation|flyover|lane|colony|camp)\b/g) || []).map(w => w.replace(/s$|ies$|ys$/, '').slice(0, 5));
  const mask = p => { const d = String(p).replace(/[^\d+]/g, ''); return d.length > 6 ? d.slice(0, 3) + ' ' + d.slice(3, 8) + ' •••' + d.slice(-2) : p; };
  return { CH, lang: t => L ? L.lang(String(t || '')) : 'en', parse, title, reply, radio, isThanks, isSafe, stillNeed, mask, hints, TYPE_TXT, BASE_HAZARD, placeNames, placeOf };
});
