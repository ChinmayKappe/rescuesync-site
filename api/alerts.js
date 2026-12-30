// Official warnings for Pune, Pimpri-Chinchwad and Mumbai from SACHET, the National Disaster Management Authority's
// Common Alerting Protocol (CAP 1.2) system. The State Disaster Management Authority, IMD, the Forest Survey of India
// and others publish their warnings there. Public, no key needed. Runs as a Vercel function at /api/alerts (and inside
// the Node server at the same path). Every item is a real government alert with a link to its CAP file; nothing is made up.

const BASE = 'https://sachet.ndma.gov.in/cap_public_website/';
const FEEDS = ['rss/rss_maharashtra.xml', 'rss/rss_india.xml'];
// alerts in the all-India feed are read only when their text names Maharashtra or one of our cities
const MAHA = /maharashtra|महाराष्ट्र|pune|पुणे|mumbai|मुंबई|pimpri|chinchwad|पिंपरी|thane|ठाणे|raigad|konkan|कोकण|madhya maharashtra|marathwada|vidarbha/i;
const CITY = { pune: /\bpune\b|पुणे/i, pcmc: /pimpri|chinchwad|पिंपरी|चिंचवड/i, mumbai: /mumbai|मुंबई|बृहन्मुंबई/i };
const STATEWIDE = /^\s*(maharashtra|महाराष्ट्र)( state)?\s*$/i;
const DAYS = 10, MAX_CAP = 24;

const decode = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();

// the feed is served as a small web page (or, sometimes, as RSS): read identifier, title and date from either
function parseFeed(text) {
  const out = [];
  const html = /<dd>\s*<a href="[^"]*identifier=(\d+)"[^>]*>([\s\S]*?)<\/a>\s*<\/dd>\s*<dt>[\s\S]*?<span class="comments">([^<]*)<\/span>/g;
  for (let m; (m = html.exec(text));) out.push({ id: m[1], title: decode(m[2]), time: Date.parse(m[3]) || null });
  if (!out.length) for (const it of text.split(/<item[\s>]/).slice(1)) {
    const id = (it.match(/identifier=(\d+)/) || [])[1], title = decode((it.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
    if (id) out.push({ id, title, time: Date.parse(decode((it.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1])) || null });
  }
  return out;
}

// one CAP 1.2 alert: the English info block first, the Marathi or Hindi one as a second language
function parseCap(xml) {
  const tag = (s, t) => decode((s.match(new RegExp(`<(?:cap:)?${t}>([\\s\\S]*?)</(?:cap:)?${t}>`)) || [])[1]);
  const infos = xml.split(/<(?:cap:)?info>/).slice(1).map(s => ({
    lang: tag(s, 'language'), event: tag(s, 'event'), category: tag(s, 'category'), urgency: tag(s, 'urgency'), severity: tag(s, 'severity'),
    certainty: tag(s, 'certainty'), effective: tag(s, 'effective'), onset: tag(s, 'onset'), expires: tag(s, 'expires'),
    headline: tag(s, 'headline'), description: tag(s, 'description'), instruction: tag(s, 'instruction'), area: tag(s, 'areaDesc'),
    polygon: (s.match(/Polygon URL<\/(?:cap:)?valueName>\s*<(?:cap:)?value>([^<]+)</) || [])[1] || '',
  }));
  if (!infos.length) return null;
  const en = infos.find(i => /^en/i.test(i.lang)) || infos[0], local = infos.find(i => i !== en && i.headline);
  return {
    capId: tag(xml, 'identifier'), sender: tag(xml, 'sender'), sent: Date.parse(tag(xml, 'sent')) || null, status: tag(xml, 'status'), msgType: tag(xml, 'msgType'),
    ...en, effective: Date.parse(en.effective || en.onset) || null, expires: Date.parse(en.expires) || null, onset: undefined,
    ...(local ? { localHeadline: local.headline, localLang: local.lang } : {}),
  };
}

// which of our cities an alert's area covers; 'state' when it is for the whole of Maharashtra
function cities(a) {
  const area = a.area || '';
  const c = Object.keys(CITY).filter(k => CITY[k].test(area));
  if (c.includes('pune') && !c.includes('pcmc')) c.push('pcmc');   // Pune district includes Pimpri-Chinchwad
  if (!c.length && STATEWIDE.test(area)) return ['state'];
  return c;
}
const LEVEL = { Extreme: 'red', Severe: 'orange', Moderate: 'yellow', Minor: 'green' };

async function getAlerts(fetchImpl = fetch, now = Date.now()) {
  const errors = [], seen = new Map();
  const get = async (url, ms = 7000) => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetchImpl(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RescueSyncAlerts/1.0)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } finally { clearTimeout(t); }
  };
  const feeds = await Promise.all(FEEDS.map(f => get(BASE + f).then(parseFeed).catch(e => { errors.push(`${f}: ${e.message}`); return null; })));
  feeds.forEach((list, i) => (list || []).forEach(x => {
    if (x.time && now - x.time > DAYS * 864e5) return;
    if (i > 0 && !MAHA.test(x.title)) return;
    if (!seen.has(x.id)) seen.set(x.id, x);
  }));
  const wanted = [...seen.values()].sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, MAX_CAP);
  const items = (await Promise.all(wanted.map(async x => {
    try {
      const a = parseCap(await get(BASE + 'FetchXMLFile?identifier=' + x.id, 6000));
      if (!a || a.status !== 'Actual' || a.msgType === 'Cancel') return null;
      const c = cities(a);
      return { id: x.id, url: BASE + 'FetchXMLFile?identifier=' + x.id, ...a, cities: c, local: c.length > 0,
        level: LEVEL[a.severity] || 'yellow', active: !a.expires || a.expires > now, time: a.sent || x.time };
    } catch (e) { errors.push(`alert ${x.id}: ${e.message}`); return null; }
  }))).filter(Boolean).sort((a, b) => (b.active - a.active) || (b.time - a.time));
  return { live: feeds.some(Boolean), fetched: now, items, errors, source: 'NDMA SACHET (CAP 1.2)' };
}

let cache = null;
async function handler(req, res) {
  try {
    if (!cache || Date.now() - cache.fetched > 10 * 60e3) cache = await getAlerts();
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800');
    res.status(200).json(cache);
  } catch (e) {
    res.status(502).json({ live: false, items: [], error: 'Could not load the official alerts' });
  }
}
module.exports = handler;
module.exports.getAlerts = getAlerts;
module.exports.parseFeed = parseFeed;
module.exports.parseCap = parseCap;
module.exports.cities = cities;
