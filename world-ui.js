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

  function ago(t) { const m = Math.max(0, Math.round((Date.now() - t) / 60e3)); return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; }
  const alerts = () => [...(feeds.usgs?.items || []), ...(feeds.gdacs?.items || [])].sort((a, b) => b.time - a.time);

  // ---------- loading ----------
  function load() {
    return loading ||= Promise.all([
      RSFeeds.feed('usgs').then(f => { feeds.usgs = f; }),
      RSFeeds.feed('gdacs').then(f => { feeds.gdacs = f; }),
      ...cities().map(c => RSFeeds.feed('weather', { lat: c.center[0], lng: c.center[1] }).then(f => { weather[c.key] = f; paint(); })),
    ]).then(() => { paint(); window.RSApp?.refreshWatch?.(); });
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
  function newsRow(n) {
    const [icon, label] = NEWS_KIND[n.kind] || NEWS_KIND.other;
    return `<li class="nitem"><span class="nic" aria-hidden="true">${icon}</span><span class="nt">
      <a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>
      <small><b>${esc(n.source)}</b> · ${esc(n.cityName)} · ${esc(label)} · ${ago(n.time)}</small></span></li>`;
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
    const items = news?.items || [], list = items.filter(n => city === 'all' || n.city === city);
    $('newsStatus').innerHTML = newsBusy && !news ? '<span class="fs wait">Loading the news…</span>'
      : news?.live ? `<span class="fs live"><i></i>Updated ${ago(newsAt)}</span> <button type="button" class="linkish" id="newsRefresh">Refresh</button>`
      : news ? `<span class="fs ex">The news can't be loaded here</span>` : '';
    const count = k => items.filter(n => n.city === k).length;
    $('newsSum').innerHTML = news?.live ? `<div><b>${count('pune')}</b><span>Pune</span></div><div><b>${count('pcmc')}</b><span>Pimpri-Chinchwad</span></div><div><b>${count('mumbai')}</b><span>Mumbai</span></div><div><b>${items.length}</b><span>reports in 14 days</span></div>` : '';
    $('newsList').innerHTML = !news ? '<li class="muted">Loading…</li>'
      : !news.live ? `<li class="nempty">The news loads on the live website, <a href="https://rescuesync-site.vercel.app/#world" target="_blank" rel="noopener">rescuesync-site.vercel.app</a>, or on the RescueSync server. Nothing is shown here rather than made-up examples.</li>`
      : list.length ? list.map(newsRow).join('')
      : `<li class="nempty">No confirmed emergency reports for ${city === 'all' ? 'these cities' : esc({ pune: 'Pune', pcmc: 'Pimpri-Chinchwad', mumbai: 'Mumbai' }[city])} in the past 14 days.</li>`;
    $('worldCities').innerHTML = cityCards();
  }

  // ---------- events ----------
  $('newsFilter')?.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; city = b.dataset.c; for (const x of b.parentElement.children) x.classList.toggle('on', x === b); paint(); });
  document.addEventListener('click', e => {
    if (e.target.closest('#newsRefresh')) { loadNews(true); return; }
    const b = e.target.closest('[data-drill]'); if (b) window.RSApp?.runScenario(b.dataset.drill);
  });
  setInterval(() => { if (shown) loadNews(); }, 60e3);

  // the command centre's watch banner: danger near the city being run, from the live feeds
  function watch(city) {
    const c = cities().find(x => x.key === city); if (!c) return null;
    const out = [], risk = weather[c.key]?.items?.[0]?.risk;
    if (risk && risk.level !== 'green') out.push({ level: risk.level, text: `${c.name}: ${risk.text} (Open-Meteo)`, drill: `${c.key}-flood` });
    for (const a of RSFeeds.nearby(alerts(), c).slice(0, 2)) out.push({ level: a.level, text: `${a.title}, ${a.place}, ${a.km} km from ${c.name} (${a.src}${feeds[a.src === 'USGS' ? 'usgs' : 'gdacs']?.live ? '' : ', example'})`, drill: `${c.key}-${a.kind === 'quake' ? 'quake' : 'flood'}`, alert: a });
    return out;
  }

  window.RSWorld = {
    show() { shown = true; paint(); load(); loadNews(); },
    hide() { shown = false; },
    load, watch, alerts,
  };
  // start fetching quietly a few seconds after the page opens, so the command centre's watch banner can fill in
  setTimeout(() => load(), 4000);
  if (location.hash === '#world') window.RSWorld.show();
})();
