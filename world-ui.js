// Live alerts page: emergency news for Pune, Pimpri-Chinchwad and Mumbai (api/news, established outlets only)
// and the rain watch for Pune and Mumbai. The earthquake, GDACS and weather feeds are still read quietly so the
// command centre's watch banner can warn about danger near the city being run.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LEVEL = { red: '#c8261e', orange: '#e07a1f', yellow: '#d6a91c', green: '#3f8f5f' };
  const cities = () => (self.RS_CITY_LIST || []);
  const RAIN_CITIES = ['pune', 'mumbai'];
  const NEWS_KIND = { fire: ['🔥', 'Fire'], collapse: ['🏚️', 'Collapse'], flood: ['🌊', 'Flood, rain or landslide'], accident: ['🚗', 'Accident'], gas: ['💥', 'Gas leak or blast'], tree: ['🌳', 'Tree fall'], water: ['🛟', 'Drowning'], other: ['⚠️', 'Emergency'] };
  let feeds = { usgs: null, gdacs: null }, weather = {}, loading = null, shown = false;
  let news = null, newsAt = 0, newsBusy = false, city = 'all';
  let official = null, officialAt = 0, officialBusy = false;

  function ago(t) { const m = Math.max(0, Math.round((Date.now() - t) / 60e3)); return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; }
  const alerts = () => [...(feeds.usgs?.items || []), ...(feeds.gdacs?.items || [])].sort((a, b) => b.time - a.time);

  // ---------- loading ----------
  function load() {
    return loading ||= Promise.all([
      RSFeeds.feed('usgs').then(f => { feeds.usgs = f; }),
      RSFeeds.feed('gdacs').then(f => { feeds.gdacs = f; }),
      ...cities().map(c => RSFeeds.feed('weather', { lat: c.center[0], lng: c.center[1] }).then(f => { weather[c.key] = f; paint(); })),
      loadOfficial(),
    ]).then(() => { paint(); window.RSApp?.refreshWatch?.(); });
  }
  // official government warnings: NDMA SACHET (CAP 1.2), read by our own function api/alerts
  async function loadOfficial(force) {
    if (officialBusy || (!force && official && Date.now() - officialAt < 10 * 60e3)) return;
    officialBusy = true; paint();
    try {
      if (!/^https?:$/.test(location.protocol)) throw new Error('offline copy');
      const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
      const r = await fetch('api/alerts', { signal: c.signal }); clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      official = await r.json();
    } catch (e) { official = { live: false, items: [], error: e.message }; }
    officialAt = Date.now(); officialBusy = false; paint(); window.RSApp?.refreshWatch?.();
  }
  const SENDER = { 'Maharashtra-SDMA': 'Maharashtra State Disaster Management Authority', FSI: 'Forest Survey of India', IMD: 'India Meteorological Department', CWC: 'Central Water Commission', INCOIS: 'INCOIS (ocean and tsunami warnings)', NCS: 'National Center for Seismology' };
  const sender = x => SENDER[x] || (/IMD/i.test(x) ? 'India Meteorological Department (' + x + ')' : x);
  const forCity = (a, c) => c === 'all' ? a.local : a.cities.includes(c) || a.cities.includes('state');
  function when(t) { return t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; }
  function officialCard(a) {
    const where = a.cities.includes('state') ? 'All of Maharashtra' : a.area;
    return `<article class="ow ${a.active ? 'on' : 'old'}" style="--c:${LEVEL[a.level] || LEVEL.yellow}">
      <p class="ow-top"><span class="ow-sev">${esc(a.severity || 'Alert')}</span> <b>${esc(a.event || a.category)}</b> · ${esc(where)}</p>
      <p class="ow-h">${esc(a.headline)}</p>
      ${a.localHeadline ? `<p class="ow-l" lang="${/^hi/i.test(a.localLang) ? 'hi' : 'mr'}">${esc(a.localHeadline)}</p>` : ''}
      ${a.instruction ? `<p class="ow-i">What to do: ${esc(a.instruction)}</p>` : ''}
      <p class="ow-m">${esc(sender(a.sender))} · issued ${when(a.time)} · ${a.active ? `valid until ${when(a.expires)}` : `ended ${when(a.expires)}`} · <a href="${esc(a.url)}" target="_blank" rel="noopener">official CAP alert</a></p>
    </article>`;
  }
  function paintOfficial() {
    const box = $('offWarn'); if (!box) return;
    const name = { all: 'Pune, Pimpri-Chinchwad or Mumbai', pune: 'Pune', pcmc: 'Pimpri-Chinchwad', mumbai: 'Mumbai' }[city];
    if (!official) { box.innerHTML = officialBusy ? '<p class="muted">Loading the official warnings…</p>' : ''; return; }
    if (!official.live) { box.innerHTML = `<p class="muted">The official warnings (NDMA SACHET) can't be loaded here. Check <a href="https://sachet.ndma.gov.in" target="_blank" rel="noopener">sachet.ndma.gov.in</a>.</p>`; return; }
    const mine = official.items.filter(a => forCity(a, city)), on = mine.filter(a => a.active), old = mine.filter(a => !a.active);
    const others = official.items.filter(a => a.active && !a.local).length;
    box.innerHTML = (on.length ? on.map(officialCard).join('') : `<p class="ow-none">✅ No active official warning for ${esc(name)} right now.</p>`)
      + (old.length ? `<details class="ow-old"><summary>Earlier warnings in the past 10 days (${old.length})</summary>${old.map(officialCard).join('')}</details>` : '')
      + (others ? `<p class="muted small">${others} other active warning${others > 1 ? 's' : ''} for other districts of Maharashtra are on <a href="https://sachet.ndma.gov.in" target="_blank" rel="noopener">SACHET</a>.</p>` : '');
  }
  // the news comes from our own function (Vercel or the Node server); without it the page says so and shows nothing made up
  async function loadNews(force) {
    if (newsBusy || (!force && news && Date.now() - newsAt < 10 * 60e3)) return;
    newsBusy = true; paint();
    try {
      if (!/^https?:$/.test(location.protocol)) throw new Error('offline copy');
      const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
      const r = await fetch('api/news', { signal: c.signal }); clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      news = await r.json(); newsAt = Date.now();
    } catch (e) { news = { live: false, items: [], error: e.message }; newsAt = Date.now(); }
    newsBusy = false; paint();
  }

  // ---------- the page ----------
  function newsRow(n, i) {
    const [icon, label] = NEWS_KIND[n.kind] || NEWS_KIND.other, pinned = n.lat != null;
    const num = pinned ? `<button type="button" class="nnum k-${esc(n.kind)}" data-pin="${esc(n.id)}" title="Show on the map" aria-label="Report ${i + 1}: show ${esc(n.place)} on the map">${i + 1}</button>`
      : `<span class="nnum none" title="The report doesn't name an area" aria-label="Report ${i + 1}, not on the map">${i + 1}</span>`;
    return `<li class="nitem" id="ni-${esc(n.id)}">${num}<span class="nt">
      <a href="${esc(n.url)}" target="_blank" rel="noopener"><span aria-hidden="true">${icon}</span> ${esc(n.title)}</a>
      <small><b>${esc(n.source)}</b> · ${pinned ? `📍 ${esc(n.place)}, ${esc(n.cityName)}` : `${esc(n.cityName)}, area not named`} · ${esc(label)} · ${ago(n.time)}</small></span></li>`;
  }

  // ---------- the map: one numbered pin per report, at the area the headline names ----------
  // Leaflet (vendor/leaflet) with OpenStreetMap tiles, loaded only when this page opens.
  let map = null, pins = null, mapReady = null, marks = {};
  const VIEW = { all: [[18.40, 72.78], [19.28, 74.00]], pune: [[18.42, 73.73], [18.62, 73.99]], pcmc: [[18.56, 73.70], [18.78, 73.92]], mumbai: [[18.89, 72.78], [19.27, 72.98]] };
  // real hospitals, fire stations and police stations (facilities.js, from OpenStreetMap / Overture open data)
  let facReady = null, facLayer = null;
  const FAC = { h: ['🏥', 'Hospital'], f: ['🚒', 'Fire station'], p: ['🚓', 'Police station'] };
  function facilities() {
    if (self.RS_FACILITIES) return Promise.resolve(self.RS_FACILITIES);
    return facReady ||= new Promise(ok => { const js = document.createElement('script'); js.src = 'facilities.js'; js.onload = () => ok(self.RS_FACILITIES); js.onerror = () => ok(null); document.head.appendChild(js); });
  }
  const km = (a, b, c, d) => { const x = (d - b) * Math.cos((a + c) / 2 * Math.PI / 180), y = c - a; return 111.2 * Math.hypot(x, y); };
  function nearest(lat, lng, kind) {
    let best = null;
    for (const r of self.RS_FACILITIES?.rows || []) {
      if (r[0] !== kind || r[5]) continue;
      const d = km(lat, lng, r[2], r[3]); if (!best || d < best.d) best = { name: r[1], lat: r[2], lng: r[3], d };
    }
    return best && best.d < 15 ? best : null;
  }
  function nearBlock(n) {
    const rows = ['f', 'h', 'p'].map(k => [k, nearest(n.lat, n.lng, k)]).filter(x => x[1]);
    if (!rows.length) return '';
    return `<div class="nnear"><small>Nearest to ${esc(n.place)} (straight line from the area's centre):</small><ul>${rows.map(([k, f]) =>
      `<li>${FAC[k][0]} <b>${esc(f.name)}</b> · ${f.d < 1 ? Math.round(f.d * 1000) + ' m' : f.d.toFixed(1) + ' km'} · <a href="https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${f.lat}%2C${f.lng}%3B${n.lat}%2C${n.lng}" target="_blank" rel="noopener">route</a></li>`).join('')}</ul></div>`;
  }
  async function paintFacilities(L) {
    const on = $('newsFac')?.checked;
    if (!on) { if (facLayer) facLayer.remove(); return; }
    const F = await facilities(); if (!F || !map) return;
    if (!facLayer) {
      const ren = L.canvas({ padding: 0.3 }), COL = { h: '#d63b3b', f: '#e27a12', p: '#2f6fd6' };
      facLayer = L.layerGroup(F.rows.map(r => L.circleMarker([r[2], r[3]], { renderer: ren, radius: r[0] === 'h' ? 4 : 6, color: '#fff', weight: 1.5, fillColor: COL[r[0]], fillOpacity: .95 })
        .bindPopup(`<div class="npop"><small>${FAC[r[0]][0]} ${r[5] ? 'Police outpost (chowki)' : FAC[r[0]][1]}</small><b>${esc(r[1])}</b><small>Open map data (OpenStreetMap / Overture, ${esc(F.release)}). Check before relying on it.</small><a href="https://www.openstreetmap.org/?mlat=${r[2]}&mlon=${r[3]}#map=17/${r[2]}/${r[3]}" target="_blank" rel="noopener">Open in OpenStreetMap</a></div>`, { maxWidth: 260, minWidth: 200 })));
    }
    facLayer.addTo(map);
  }
  function leaflet() {
    if (window.L) return Promise.resolve(window.L);
    return mapReady ||= new Promise((ok, bad) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/leaflet/leaflet.css'; document.head.appendChild(css);
      const js = document.createElement('script'); js.src = 'vendor/leaflet/leaflet.js'; js.onload = () => ok(window.L); js.onerror = bad; document.head.appendChild(js);
    });
  }
  async function paintMap(list) {
    const box = $('newsMapBox'); if (!box) return;
    box.hidden = !(news?.live && news.items.length);
    if (box.hidden) return;
    let L; try { [L] = await Promise.all([leaflet(), facilities()]); } catch (e) { box.hidden = true; return; }
    if (!map) {
      map = L.map('newsMap', { scrollWheelZoom: false, zoomSnap: 0.5 });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
      pins = L.layerGroup().addTo(map);
      // place names next to the pins once the map is close enough to read them
      const names = () => $('newsMap').classList.toggle('names', city !== 'all' || map.getZoom() >= 11.5);
      map.on('zoomend', names); map.whenReady(names);
      if (window.ResizeObserver) new ResizeObserver(() => map.invalidateSize()).observe($('newsMap'));
      map.on('focus', () => map.scrollWheelZoom.enable()); map.on('blur', () => map.scrollWheelZoom.disable());
      $('newsFac')?.addEventListener('change', () => paintFacilities(L));
    }
    paintFacilities(L);
    map.invalidateSize();
    pins.clearLayers(); marks = {};
    const at = {}, shown = list.map((n, i) => ({ n, i })).filter(x => x.n.lat != null);
    for (const { n, i } of shown) {
      // reports at the same area sit in a small ring so every number can be seen
      const key = n.lat + ',' + n.lng, k = at[key] = (at[key] || 0) + 1, a = k * 2.1, r = k > 1 ? 0.0016 * Math.ceil((k - 1) / 6) : 0;
      const ll = [n.lat + r * Math.sin(a), n.lng + r * Math.cos(a)], [icon, label] = NEWS_KIND[n.kind] || NEWS_KIND.other;
      const m = L.marker(ll, { title: `${i + 1}. ${n.place}`, alt: `Report ${i + 1}, ${n.place}`, riseOnHover: true,
        icon: L.divIcon({ className: '', html: `<span class="npin k-${esc(n.kind)}">${i + 1}</span>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14] }) });
      m.bindTooltip(esc(n.place), { permanent: true, direction: 'right', offset: [14, 0], className: 'nlabel' });
      m.bindPopup(`<div class="npop"><small>${icon} ${esc(label)} · 📍 ${esc(n.place)}, ${esc(n.cityName)} (area)</small><b>${esc(n.title)}</b><small>${esc(n.source)} · ${ago(n.time)}</small><a href="${esc(n.url)}" target="_blank" rel="noopener">Read the article</a>${nearBlock(n)}</div>`, { maxWidth: 300, minWidth: 250 });
      m.on('click', () => { const li = $('ni-' + n.id); if (li) { li.classList.add('hl'); setTimeout(() => li.classList.remove('hl'), 1600); } });
      m.addTo(pins); marks[n.id] = m;
    }
    const pts = shown.map(x => marks[x.n.id].getLatLng());
    await new Promise(r => requestAnimationFrame(r)); map.invalidateSize();
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.12), { maxZoom: 14 });
    else if (pts.length === 1) map.setView(pts[0], 13);
    else map.fitBounds(VIEW[city]);
    $('newsMap').classList.toggle('names', city !== 'all' || map.getZoom() >= 11.5);
    const off = list.length - shown.length;
    $('newsMapNote').textContent = `Each number on the map matches a report in the list. Pins mark the area the news names, not the exact building.${city === 'all' ? ' Pick a city or zoom in to see the place names.' : ''}${off ? ` ${off} report${off > 1 ? 's don\'t' : ' doesn\'t'} name an area, so ${off > 1 ? 'they have' : 'it has'} no pin.` : ''}`;
  }
  function showPin(id) {
    const m = marks[id]; if (!m || !map) return;
    $('newsMap').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    map.setView(m.getLatLng(), Math.max(map.getZoom(), 14), { animate: true });
    setTimeout(() => m.openPopup(), 300);
  }
  function cityCards() {
    return cities().filter(c => RAIN_CITIES.includes(c.key)).map(c => {
      const w = weather[c.key], x = w?.items?.[0], risk = x?.risk;
      const max = Math.max(20, ...(x?.days || []).map(d => d.rain || 0));
      return `<article class="wcity"><h3>${esc(c.name)}</h3>
        ${x ? `<div class="rainbars" aria-label="Rain forecast for the next 3 days">${x.days.map(d => `<div><i style="height:${Math.max(2, (d.rain || 0) / max * 100)}%"></i><b>${Math.round(d.rain || 0)} mm</b><small>${new Date(d.day).toLocaleDateString(undefined, { weekday: 'short' })}</small></div>`).join('')}</div>
        <p class="risk" style="--c:${LEVEL[risk.level]}">${esc(risk.text)}</p>` : `<p class="muted">${w ? 'The weather feed can\'t be reached from here.' : 'Loading weather…'}</p>`}</article>`;
    }).join('');
  }
  function paint() {
    if (!shown || !$('newsList')) return;
    paintOfficial();
    const items = news?.items || [], list = items.filter(n => city === 'all' || n.city === city);
    $('newsStatus').innerHTML = newsBusy && !news ? '<span class="fs wait">Loading the news…</span>'
      : news?.live ? `<span class="fs live"><i></i>Updated ${ago(newsAt)}</span> <button type="button" class="linkish" id="newsRefresh">Refresh</button>`
      : news ? `<span class="fs ex">The news can't be loaded here</span>` : '';
    const count = k => items.filter(n => n.city === k).length;
    $('newsSum').innerHTML = news?.live ? `<div><b>${count('pune')}</b><span>Pune</span></div><div><b>${count('pcmc')}</b><span>Pimpri-Chinchwad</span></div><div><b>${count('mumbai')}</b><span>Mumbai</span></div><div><b>${items.length}</b><span>reports in 14 days</span></div>` : '';
    $('newsList').innerHTML = !news ? '<li class="muted">Loading…</li>'
      : !news.live ? `<li class="nempty">The news loads on the live website, <a href="https://rescuesync-site.vercel.app/#world" target="_blank" rel="noopener">rescuesync-site.vercel.app</a>, or on the RescueSync server. Nothing is shown here rather than made-up examples.</li>`
      : list.length ? list.map((n, i) => newsRow(n, i)).join('')
      : `<li class="nempty">No confirmed emergency reports for ${city === 'all' ? 'these cities' : esc({ pune: 'Pune', pcmc: 'Pimpri-Chinchwad', mumbai: 'Mumbai' }[city])} in the past 14 days.</li>`;
    $('worldCities').innerHTML = cityCards();
    paintMap(list);
  }

  // ---------- events ----------
  $('newsFilter')?.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; city = b.dataset.c; for (const x of b.parentElement.children) x.classList.toggle('on', x === b); paint(); });
  document.addEventListener('click', e => {
    if (e.target.closest('#newsRefresh')) { loadNews(true); loadOfficial(true); return; }
    const pin = e.target.closest('[data-pin]'); if (pin) { showPin(pin.dataset.pin); return; }
    const b = e.target.closest('[data-drill]'); if (b) window.RSApp?.runScenario(b.dataset.drill);
  });
  setInterval(() => { if (shown) { loadNews(); loadOfficial(); } }, 60e3);

  // the command centre's watch banner: danger near the city being run, from the live feeds
  function watch(city) {
    const c = cities().find(x => x.key === city); if (!c) return null;
    const out = [], risk = weather[c.key]?.items?.[0]?.risk;
    // active official warnings (NDMA SACHET) for this city or the whole state come first
    for (const a of (official?.items || []).filter(a => a.active && forCity(a, c.key)).slice(0, 2))
      out.push({ level: a.level, text: `Official warning: ${a.event}, ${a.cities.includes('state') ? 'all of Maharashtra' : a.area} (${a.sender}, until ${when(a.expires)})` });
    if (risk && risk.level !== 'green') out.push({ level: risk.level, text: `${c.name}: ${risk.text} (Open-Meteo)`, drill: `${c.key}-flood` });
    for (const a of RSFeeds.nearby(alerts(), c).slice(0, 2)) out.push({ level: a.level, text: `${a.title}, ${a.place}, ${a.km} km from ${c.name} (${a.src}${feeds[a.src === 'USGS' ? 'usgs' : 'gdacs']?.live ? '' : ', example'})`, drill: `${c.key}-${a.kind === 'quake' ? 'quake' : 'flood'}`, alert: a });
    return out;
  }

  window.RSWorld = {
    show() { shown = true; paint(); load(); loadNews(); loadOfficial(); },
    hide() { shown = false; },
    load, watch, alerts,
  };
  // start fetching quietly a few seconds after the page opens, so the command centre's watch banner can fill in
  setTimeout(() => load(), 4000);
  if (location.hash === '#world') window.RSWorld.show();
})();
