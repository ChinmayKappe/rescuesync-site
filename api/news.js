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
const NOT = /\b(mock drill|drill|preparedness|awareness|audit\w*|safety (week|measures|norms|overhaul)|plan(s|ned)?|budget|policy|tender|election|poll|polls|stock|shares|sensex|nifty|ipl|cricket|match|football|league|victory|goal|fc|box office|film|movie|trailer|actor|actress|celebrity|stage|concert|sunburn|show|festival|review|opinion|editorial|explained|how to|tips|quiz|anniversary|years after|years ago|ceasefire|under fire|playing with fire|play with fire|line of fire|fire up|firing|open(s|ed)? fire|shooter|shooting|shots? fired|gun\w*|arrested|crime|murder|stabb\w*|shot dead|robbery|rape|assault\w*|road rage|extinguisher|transplant|racket|court|bail|verdict|mact|awards?|compensation|donat\w*|organs?|panel|flags|fine[ds]?|penalty|probe|inquiry|recommends|report says|experts?|blame\w*|crisis|sop|propos\w*|suggestions|seeks|demands?|directs?|mla|mp|minister|bjp|congress|ncp|sena|mns|barriers?|demolish\w*|encroachment\w*|crore|celebrat\w*|fans|wins|winner|bigg boss|rally|protest|quick take|roundup|live updates|top news|headlines|snake|leopard|python|dog|cat|bird|monkey|missing|meet|profile|hero|resumes?|reopen\w*|months after|weeks after|campaign|volunteers|statistics|data shows|so far this year|in \d{4})\b/i;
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

// Where each report happened, for the map: neighbourhoods, chowks and roads that headlines name, with the
// approximate centre of each (from OpenStreetMap). A pin marks the area, not the exact building. When a
// headline names no area we know, the report gets no pin of its own.
const PLACES = {
  pune: {   // Pune and Pimpri-Chinchwad
    'Shivajinagar|Shivaji Nagar': [18.5308, 73.8475], 'Deccan|Deccan Gymkhana': [18.5167, 73.8414], 'Goodluck Chowk': [18.5170, 73.8410],
    'FC Road|Fergusson College Road': [18.5230, 73.8410], 'JM Road|Jangli Maharaj Road': [18.5200, 73.8470], 'Kothrud': [18.5074, 73.8077],
    'Karve Nagar': [18.4900, 73.8200], 'Karve Road': [18.5060, 73.8290], 'Erandwane': [18.5100, 73.8300], 'Warje': [18.4847, 73.8010],
    'Swargate': [18.5018, 73.8636], 'Shankarsheth Road': [18.5000, 73.8700], 'Katraj': [18.4529, 73.8652], 'Katraj tunnel|Katraj ghat': [18.4180, 73.8580],
    'Bibwewadi': [18.4700, 73.8650], 'Kondhwa': [18.4700, 73.8900], 'NIBM Road|NIBM': [18.4800, 73.9000], 'Undri': [18.4560, 73.9100],
    'Wanowrie': [18.4950, 73.8990], 'Hadapsar': [18.5089, 73.9260], 'Magarpatta': [18.5150, 73.9290], 'Manjri': [18.5160, 73.9750],
    'Fursungi': [18.4720, 73.9700], 'Mundhwa': [18.5330, 73.9300], 'Kharadi': [18.5515, 73.9430], 'Wagholi': [18.5793, 73.9789],
    'Viman Nagar': [18.5679, 73.9143], 'Lohegaon': [18.5960, 73.9230], 'Dhanori': [18.5910, 73.9000], 'Vishrantwadi': [18.5740, 73.8780],
    'Yerawada|Yerwada': [18.5530, 73.8800], 'Kalyani Nagar': [18.5480, 73.9020], 'Koregaon Park': [18.5362, 73.8940], 'Pune Camp|Camp area': [18.5150, 73.8780],
    'Pune station|Pune railway station': [18.5285, 73.8740], 'Sangamwadi': [18.5390, 73.8640], 'Aundh': [18.5590, 73.8080], 'Baner': [18.5590, 73.7868],
    'Balewadi': [18.5770, 73.7790], 'Pashan': [18.5400, 73.7950], 'Bavdhan': [18.5170, 73.7780], 'Chandni Chowk': [18.5080, 73.7810],
    'Sinhagad Road': [18.4800, 73.8250], 'Hingne': [18.4880, 73.8200], 'Dhayari': [18.4500, 73.8090], 'Narhe': [18.4530, 73.8240],
    'Ambegaon': [18.4560, 73.8380], 'Sadashiv Peth': [18.5100, 73.8490], 'Shaniwar Peth': [18.5190, 73.8550], 'Kasba Peth': [18.5220, 73.8590],
    'Budhwar Peth': [18.5160, 73.8570], 'Narayan Peth': [18.5160, 73.8510], 'Shaniwar Wada': [18.5195, 73.8553],
    'Pimpri': [18.6298, 73.7997], 'Chinchwad': [18.6440, 73.7800], 'Akurdi': [18.6480, 73.7650], 'Nigdi': [18.6550, 73.7700],
    'Bhosari': [18.6200, 73.8500], 'Moshi': [18.6700, 73.8500], 'Chakan': [18.7600, 73.8630], 'Chimbli': [18.7030, 73.8330],
    'Hinjewadi|Hinjawadi': [18.5913, 73.7389], 'Wakad': [18.5980, 73.7650], 'Ravet': [18.6460, 73.7380], 'Tathawade': [18.6250, 73.7450],
    'Punawale': [18.6300, 73.7300], 'Thergaon': [18.6100, 73.7700], 'Sangvi': [18.5770, 73.8190], 'Pimple Saudagar': [18.5980, 73.8030],
    'Dapodi': [18.5830, 73.8330], 'Kasarwadi': [18.6040, 73.8200], 'Dighi': [18.6170, 73.8700], 'Talawade': [18.6870, 73.7900],
    'Chikhli': [18.6780, 73.8100], 'Alandi': [18.6770, 73.8970], 'Talegaon': [18.7350, 73.6750],
  },
  mumbai: {
    'Colaba': [18.9067, 72.8147], 'Cuffe Parade': [18.9150, 72.8200], 'Nariman Point': [18.9260, 72.8230], 'Churchgate': [18.9322, 72.8264],
    'CST|CSMT|Chhatrapati Shivaji Maharaj Terminus': [18.9398, 72.8355], 'Marine Drive': [18.9440, 72.8230],
    'Walkeshwar': [18.9460, 72.7950], 'Malabar Hill': [18.9550, 72.8050], 'Girgaon': [18.9550, 72.8150], 'Kalbadevi': [18.9480, 72.8280],
    'Grant Road': [18.9630, 72.8160], 'Tardeo': [18.9700, 72.8120], 'Breach Candy': [18.9700, 72.8050], 'Mumbai Central': [18.9690, 72.8190],
    'Mazgaon': [18.9650, 72.8430], 'Byculla': [18.9790, 72.8330], 'Lower Parel': [18.9950, 72.8300], 'Parel': [19.0020, 72.8400],
    'Worli': [19.0100, 72.8170], 'Prabhadevi': [19.0160, 72.8290], 'Dadar': [19.0180, 72.8440], 'Wadala': [19.0170, 72.8650],
    'Matunga': [19.0270, 72.8550], "King's Circle|Kings Circle|Matunga Circle": [19.0273, 72.8573], 'Antop Hill': [19.0250, 72.8680],
    'Sion': [19.0390, 72.8620], 'Mahim': [19.0410, 72.8400], 'Dharavi': [19.0400, 72.8530], 'Bandra': [19.0600, 72.8360],
    'BKC|Bandra Kurla Complex': [19.0660, 72.8650], 'Khar': [19.0700, 72.8370], 'Khar West': [19.0710, 72.8340], 'Santacruz': [19.0810, 72.8410],
    'Kalina': [19.0750, 72.8650], 'Vile Parle': [19.1000, 72.8450], 'Juhu': [19.1000, 72.8270], 'Andheri': [19.1190, 72.8470],
    'Versova': [19.1310, 72.8150], 'Jogeshwari': [19.1380, 72.8490], 'Goregaon': [19.1650, 72.8490], 'Malad': [19.1870, 72.8480],
    'Kandivali': [19.2050, 72.8520], 'Borivali': [19.2290, 72.8570], 'Dahisar': [19.2500, 72.8590], 'Kurla': [19.0650, 72.8790],
    'Chunabhatti': [19.0520, 72.8700], 'Tilak Nagar': [19.0660, 72.8930], 'Chembur': [19.0620, 72.9000], 'Govandi': [19.0550, 72.9150],
    'Shivaji Nagar|Shivajinagar': [19.0600, 72.9270], 'Mankhurd': [19.0480, 72.9320], 'Ghatkopar': [19.0860, 72.9080], 'Sakinaka|Saki Naka': [19.1030, 72.8880],
    'Marol': [19.1190, 72.8820], 'Chandivali': [19.1100, 72.8980], 'Powai': [19.1180, 72.9050], 'Vikhroli': [19.1110, 72.9280],
    'Kanjurmarg': [19.1290, 72.9330], 'Bhandup': [19.1440, 72.9370], 'Mulund': [19.1720, 72.9560],
  },
};
const CENTRE = { pune: [18.5204, 73.8567], pcmc: [18.6298, 73.7997], mumbai: [19.0760, 72.8777] };
const LOOKUP = Object.fromEntries(Object.entries(PLACES).map(([k, list]) => [k, Object.entries(list).flatMap(([names, at]) =>
  names.split('|').map(n => ({ name: names.split('|')[0], re: new RegExp(`(^|[^a-z])${n.toLowerCase().replace(/[.*+?^${}()[\]\\]/g, '\\$&').replace(/'/g, "['’]?").replace(/ /g, '[\\s-]*')}(?![a-z])`, 'i'), len: n.length, at })))]));
// the first area a headline names, and the most specific one at that spot ("Khar West" before "Khar")
function locate(title, city) {
  let best = null;
  title = title.replace(/pimpri[\s-]*chinchwad/ig, ' ');   // the whole city, not an area in it
  for (const p of LOOKUP[city === 'mumbai' ? 'mumbai' : 'pune']) {
    const m = title.match(p.re); if (!m) continue;
    const i = m.index + m[1].length;
    if (!best || i < best.index || (i === best.index && p.len > best.len)) best = { ...p, index: i };
  }
  return best ? { place: best.name, lat: best.at[0], lng: best.at[1] } : null;
}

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
    kept.push({ id: 'n' + kept.length, title: it.title, city, cityName: CITIES[city].name, kind, source: it.source, url: it.link, time: it.time, spots, ...(locate(it.title, city) || {}) });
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
module.exports.locate = locate;
module.exports.CENTRE = CENTRE;
