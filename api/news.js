// Emergency news for Pune, Pimpri-Chinchwad (PCMC) and Mumbai: recent reports of fires, collapses, floods,
// accidents and rescues, taken from Google News and kept only when an established news outlet published them.
// Past 14 days. Runs as a Vercel function at /api/news (and inside the Node server at the same path). No key needed.
// Nothing here is made up: every item is a real headline with a link to the outlet's article.

const CITIES = {
  pune: { name: 'Pune', q: 'Pune' },
  pcmc: { name: 'Pimpri-Chinchwad', q: '"Pimpri Chinchwad" OR PCMC OR Pimpri OR Chinchwad OR Hinjewadi OR Bhosari OR Chakan' },
  mumbai: { name: 'Mumbai', q: 'Mumbai OR BMC' },
};
// two searches per city, so one busy kind of news doesn't crowd out the rest
const WHAT = ['(fire OR blaze OR "gas leak" OR cylinder OR explosion OR blast OR "fire brigade")',
  '(collapse OR flood OR waterlogging OR accident OR crash OR drowned OR landslide OR "tree fall" OR rescued OR NDRF)'];

// established outlets only (as Google News names them)
const OUTLETS = /^(the )?(times of india|hindustan times|indian express|the hindu|ndtv|india today|news18|mid-day|mid day|free press journal|pune mirror|mumbai mirror|lokmat times|lokmat|punekar news|deccan herald|etv bharat|the print|theprint|business standard|press trust of india|pti|ani|scroll|the quint|moneycontrol|economic times|the economic times|zee news|abp live|republic world|dna india|loksatta|maharashtra times|sakal|tv9 marathi|the free press journal)\b/i;

// a real incident, not a plan, a drill, sport or politics
const INCIDENT = /\b(fire|blaze|gutted|charred|catches fire|caught fire|collaps\w*|caved?[- ]in|flood(ed|ing|s)?|waterlog\w*|inundat\w*|deluge|accident|crash(es|ed)?|collid\w*|run over|mowed down|overturn\w*|gas leak|cylinder (blast|explosion|explodes|exploded)|explo(sion|des|ded)|blast|drown\w*|landslide|landslip|tree (fall|falls|fell|crash\w*|collaps\w*)|uprooted|electrocut\w*|stampede|short circuit)\b/i;
const NOT = /\b(mock drill|drill|preparedness|awareness|audit\w*|safety (week|measures|norms|overhaul)|plan(s|ned)?|budget|policy|tender|election|poll|polls|stock|shares|sensex|nifty|ipl|cricket|match|football|league|victory|goal|fc|box office|film|movie|trailer|actor|actress|celebrity|stage|concert|sunburn|show|festival|review|opinion|editorial|explained|how to|tips|quiz|anniversary|years after|years ago|ceasefire|under fire|playing with fire|play with fire|line of fire|fire up|firing|open(s|ed)? fire|shooter|shooting|shots? fired|gun\w*|arrested|crime|murder|stabb\w*|shot dead|robbery|rape|assault|racket|court|bail|verdict|mact|awards?|compensation|donat\w*|organs?|panel|flags|fine[ds]?|penalty|probe|inquiry|recommends|report says|experts?|blame\w*|crisis|sop|propos\w*|suggestions|seeks|demands?|directs?|mla|mp|minister|bjp|congress|ncp|sena|mns|barriers?|demolish\w*|encroachment\w*|crore|celebrat\w*|fans|wins|winner|bigg boss|rally|protest|quick take|roundup|live updates|top news|headlines|snake|leopard|python|dog|cat|bird|monkey|missing|meet|profile|hero|resumes?|reopen\w*|months after|weeks after|campaign|volunteers|statistics|data shows|so far this year|in \d{4})\b/i;
// a headline that names another city is about that city, even if Mumbai or Pune is mentioned too
const ELSEWHERE = /\b(hyderabad|delhi|nagpur|nashik|igatpuri|samruddhi|bengaluru|bangalore|kolkata|chennai|jaipur|ahmedabad|surat|gujarat|goa|kolhapur|satara|sangli|aurangabad|sambhajinagar|malaysia|dubai)\b/i;
const PCMC = /\b(pimpri|chinchwad|pcmc|hinjewadi|hinjawadi|bhosari|chakan|wakad|moshi|akurdi|nigdi|ravet|tathawade|punawale|dighi|talawade|chikhli|thergaon|sangvi|dapodi|kasarwadi)\b/i;
const PUNE = /\b(pune|pmc|kothrud|hadapsar|katraj|swargate|shivajinagar|deccan|yerawada|yerwada|kondhwa|wagholi|kharadi|viman nagar|baner|aundh|warje|sinhagad|bibwewadi|camp|kalyani nagar|koregaon park|hingne|dhayari|undri|mundhwa|lohegaon|pashan|sus)\b/i;
const MUMBAI = /\b(mumbai|bmc|andheri|bandra|borivali|dadar|kurla|ghatkopar|malad|goregaon|kandivali|dahisar|mulund|bhandup|vikhroli|chembur|powai|worli|colaba|byculla|sion|matunga|santacruz|vile parle|jogeshwari|juhu|versova|lower parel|parel|mahim|grant road|girgaon|kalbadevi|dharavi|govandi|mankhurd|wadala|marine drive|cst|churchgate)\b/i;

const OUTSIDE = /\b(navi mumbai|thane\w*|dombivali|dombivli|kalyan|panvel|vasai|virar|bhiwandi|ulhasnagar|ambernath|badlapur|mira road|bhayandar|palghar|raigad|lonavala|khandala)\b/i;

const KIND = [
  ['tree', /\b(tree (fall|falls|fell|crash\w*|collaps\w*)|uprooted)\b/i],
  ['fire', /\b(fire|blaze|gutted|charred|short circuit|fire tenders?|fire brigade)\b/i],
  ['collapse', /\b(collaps\w*|caved?[- ]in|slab|wall)\b/i],
  ['flood', /\b(flood\w*|waterlog\w*|inundat\w*|deluge|landslide|landslip|rain)\b/i],
  ['accident', /\b(accident|crash\w*|collid\w*|run over|mowed|overturn\w*)\b/i],
  ['gas', /\b(gas leak|cylinder|explosion|blast)\b/i],
  ['water', /\b(drown\w*)\b/i],
];

const decode = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]) : ''; };

function parse(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const x = m[1], source = tag(x, 'source'), srcUrl = (x.match(/<source url="([^"]+)"/) || [])[1] || '';
    let title = tag(x, 'title');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    if (source && title.endsWith(' | ' + source)) title = title.slice(0, -(source.length + 3));
    out.push({ title, link: tag(x, 'link'), time: Date.parse(tag(x, 'pubDate')) || 0, source, srcUrl });
  }
  return out;
}

const words = t => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3));
const same = (a, b, cut = 0.6) => { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.min(A.size, B.size)) > cut; };

function cityOf(title, asked) {
  if (PCMC.test(title)) return 'pcmc';
  if (OUTSIDE.test(title)) return null;   // Thane district and the rest of the region are not Mumbai
  if (MUMBAI.test(title)) return 'mumbai';
  if (PUNE.test(title)) return 'pune';
  return null;   // the headline doesn't say where: leave it out rather than guess
}

const CITYWORD = /^(pune|mumbai|pmc|bmc|pcmc)$/;
const places = t => [PCMC, PUNE, MUMBAI].flatMap(re => [...t.matchAll(new RegExp(re.source, 'gi'))].map(m => m[0].toLowerCase())).filter(w => !CITYWORD.test(w));

function pick(raw, days = 14) {
  const since = Date.now() - days * 864e5, kept = [];
  for (const it of raw.sort((a, b) => b.time - a.time)) {
    if (!it.title || !it.link || it.time < since || it.time > Date.now() + 36e5) continue;
    if (!OUTLETS.test(it.source)) continue;
    if (!INCIDENT.test(it.title) || NOT.test(it.title) || ELSEWHERE.test(it.title)) continue;
    const city = cityOf(it.title, it.asked); if (!city) continue;
    const kind = (KIND.find(([, re]) => re.test(it.title)) || ['other'])[0], spots = places(it.title);
    // the same emergency from several outlets: similar words, or the same kind at the same place within a day
    const nums = t => (t.match(/\b\d{2,}\b/g) || []);
    if (kept.some(k => same(k.title, it.title) || (k.city === city && k.kind === kind && Math.abs(k.time - it.time) < 864e5 && nums(k.title).some(n => nums(it.title).includes(n))) || (k.city === city && k.kind === kind && Math.abs(k.time - it.time) < 864e5 && same(k.title, it.title, 0.5)) || (k.city === city && Math.abs(k.time - it.time) < 864e5 && k.spots.some(x => spots.includes(x)) && (k.kind === kind || [k.kind, kind].every(x => x === 'fire' || x === 'gas'))))) continue;
    kept.push({ id: 'n' + kept.length, title: it.title, city, cityName: CITIES[city].name, kind, source: it.source, url: it.link, time: it.time, spots });
    if (kept.length >= 40) break;
  }
  return kept.map(({ spots, ...k }) => k);
}

async function getNews(fetchImpl = fetch) {
  const raw = [], errors = [];
  await Promise.all(Object.entries(CITIES).flatMap(([key, c]) => WHAT.map(w => [key, c, w])).map(async ([key, c, w]) => {
    const q = encodeURIComponent(`(${c.q}) ${w} when:14d`);
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
      const r = await fetchImpl(`https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RescueSyncNews/1.0)' } });
      clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      for (const it of parse(await r.text())) raw.push({ ...it, asked: key });
    } catch (e) { errors.push(`${c.name}: ${e.message}`); }
  }));
  return { live: raw.length > 0, fetched: Date.now(), items: pick(raw), errors, source: 'Google News (established outlets only)' };
}

let cache = null;
async function handler(req, res) {
  try {
    if (!cache || Date.now() - cache.fetched > 10 * 60e3) cache = await getNews();
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
    res.status(200).json(cache);
  } catch (e) {
    res.status(502).json({ live: false, items: [], error: 'Could not load the news' });
  }
}
module.exports = handler;
module.exports.getNews = getNews;
module.exports.parse = parse;
module.exports.pick = pick;
