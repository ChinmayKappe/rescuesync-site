// World page: live earthquakes (USGS), disaster alerts (GDACS) and the weather outlook (Open-Meteo) for every
// RescueSync city, on one world map. Alerts near a city can start that city's drill or go on its live map.
// Also fills the "watch" banner in the command centre when a feed shows danger near the city being run.
(function () {
  const $ = id => document.getElementById(id);
  if (!$('worldMap')) return;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const P = (lat, lng) => [(lng + 180) / 360 * 1000, (90 - lat) / 180 * 500];
  const LEVEL = { red: '#c8261e', orange: '#e07a1f', yellow: '#d6a91c', green: '#3f8f5f' };
  const KIND = {
    quake: { label: 'Earthquake', d: '<path d="M3 12h3l2-5 3 10 3-8 2 3h5"/>' },
    flood: { label: 'Flood', d: '<path d="M3 15c2 0 2-2 4.5-2S10 15 12 15s2.5-2 4.5-2S19 15 21 15M3 19c2 0 2-2 4.5-2S10 19 12 19s2.5-2 4.5-2S19 19 21 19"/><path d="M8 11V7l4-3 4 3v4"/>' },
    cyclone: { label: 'Cyclone', d: '<path d="M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0"/><path d="M5 9c2-5 9-6 12-2M19 15c-2 5-9 6-12 2"/>' },
    volcano: { label: 'Volcano', d: '<path d="M3 20l6-9h6l6 9z"/><path d="M10 7l2-3 2 3"/>' },
    wildfire: { label: 'Wildfire', d: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>' },
    drought: { label: 'Drought', d: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>' },
    tsunami: { label: 'Tsunami', d: '<path d="M2 18c3 0 4-6 9-6 3 0 4 3 6 3s3-1 5-1"/><path d="M2 22h20"/>' },
    other: { label: 'Alert', d: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>' },
  };
  const cities = () => (self.RS_CITY_LIST || []);
  let feeds = { usgs: null, gdacs: null }, weather = {}, filter = 'all', loading = null, shown = false, hover = null;

  function ago(t) { const m = Math.round((Date.now() - t) / 60e3); return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; }
  const alerts = () => [...(feeds.usgs?.items || []), ...(feeds.gdacs?.items || [])].sort((a, b) => b.time - a.time);

  // ---------- loading ----------
  function loadWorld() {
    if (self.RS_WORLD) return Promise.resolve();
    return new Promise(ok => { const s = document.createElement('script'); s.src = 'world.js'; s.onload = s.onerror = ok; document.head.append(s); });
  }
  function load() {
    return loading ||= Promise.all([
      RSFeeds.feed('usgs').then(f => { feeds.usgs = f; paint(); }),
      RSFeeds.feed('gdacs').then(f => { feeds.gdacs = f; paint(); }),
      ...cities().map(c => RSFeeds.feed('weather', { lat: c.center[0], lng: c.center[1] }).then(f => { weather[c.key] = f; paint(); })),
    ]).then(() => { paint(); window.RSApp?.refreshWatch?.(); });
  }

  // ---------- the world map ----------
  function mapSvg() {
    const W = self.RS_WORLD;
    let h = W ? `<path d="${W.land}" fill="var(--w-land)"/><path d="${W.borders}" fill="none" stroke="var(--w-border)" stroke-width=".5"/>` : '<text x="500" y="250" text-anchor="middle" fill="var(--muted)">Loading the world map…</text>';
    for (let lat = -60; lat <= 60; lat += 30) { const y = P(lat, 0)[1]; h += `<path d="M0 ${y}H1000" stroke="var(--w-grid)" stroke-width=".6" stroke-dasharray="2 4"/>`; }
    const list = alerts().filter(a => filter === 'all' || a.kind === filter || (filter === 'storm' && /cyclone|tsunami/.test(a.kind)));
    for (const a of list.slice().reverse()) {
      const [x, y] = P(a.lat, a.lng), col = LEVEL[a.level] || LEVEL.green;
      if (a.kind === 'quake') {
        const r = Math.max(2.6, (a.mag - 2) * 2.6);
        h += `<g class="wq" data-a="${esc(a.id)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" fill-opacity=".55" stroke="${col}" stroke-width=".8"/>${a.mag >= 5.5 ? `<circle class="wpulse" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${col}"/>` : ''}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(7, r + 3)}" fill="transparent"/></g>`;
      } else {
        h += `<g class="wq" data-a="${esc(a.id)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><rect x="-8" y="-8" width="16" height="16" rx="4" fill="${col}" stroke="#fff" stroke-width="1.2"/><g transform="translate(-6 -6) scale(.5)" stroke="#fff" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${(KIND[a.kind] || KIND.other).d}</g></g>`;
      }
    }
    for (const c of cities()) {
      const [x, y] = P(c.center[0], c.center[1]), risk = weather[c.key]?.items?.[0]?.risk;
      h += `<g class="wc" data-city="${c.key}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="5.5" fill="var(--acc)" stroke="#fff" stroke-width="1.6"/>${risk && risk.level !== 'green' ? `<circle r="9" fill="none" stroke="${LEVEL[risk.level]}" stroke-width="2"/>` : ''}
        <text x="${c.key === 'mumbai' ? -9 : 9}" y="${c.key === 'delhi' ? -7 : c.key === 'mumbai' ? 10 : 4}" text-anchor="${c.key === 'mumbai' ? 'end' : 'start'}" class="wcl">${esc(c.name)}</text></g>`;
    }
    return h;
  }

  // ---------- the side list, city cards and status ----------
  function status() {
    const one = (f, name) => !f ? `<span class="fs wait">${esc(name)}: loading…</span>` : f.live ? `<span class="fs live"><i></i>${esc(name)}: live, ${f.items.length} ${name === 'USGS' ? 'earthquakes in 24 h' : 'current alerts'}</span>` : `<span class="fs ex" title="${esc(f.error || '')}">${esc(name)}: can't be reached from here, showing examples</span>`;
    const wl = Object.values(weather), wlive = wl.filter(w => w.live).length;
    return one(feeds.usgs, 'USGS') + one(feeds.gdacs, 'GDACS') + (wl.length ? (wlive ? `<span class="fs live"><i></i>Weather: live for ${wlive} cities</span>` : '<span class="fs ex">Weather: can\'t be reached from here</span>') : '<span class="fs wait">Weather: loading…</span>');
  }
  function row(a) {
    const k = KIND[a.kind] || KIND.other, near = cities().map(c => ({ c, km: RSFeeds.km({ lat: c.center[0], lng: c.center[1] }, a) })).sort((x, y) => x.km - y.km)[0];
    const drill = near && near.km < 1500 && ['quake', 'flood', 'cyclone'].includes(a.kind) ? `<button type="button" data-drill="${near.c.key}-${a.kind === 'quake' ? 'quake' : 'flood'}">Run the ${esc(near.c.name)} ${a.kind === 'quake' ? 'earthquake' : 'flood'} drill</button>` : '';
    return `<li class="wa" data-a="${esc(a.id)}"><span class="wi" style="--c:${LEVEL[a.level] || LEVEL.green}">${ic(k.d)}</span>
      <span class="wt"><b>${esc(a.title)}</b><small>${esc(a.place)}${a.depth ? ` · ${a.depth} km deep` : ''}${a.tsunami ? ' · tsunami flag' : ''}</small>
      <small>${esc(a.src)} · ${ago(a.time)} · ${esc(a.level)} alert${near && near.km < 1500 ? ` · ${Math.round(near.km)} km from ${esc(near.c.name)}` : ''}</small>
      <span class="wact">${a.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">Source</a>` : ''}${drill}</span></span></li>`;
  }
  function cityCards() {
    return cities().map(c => {
      const w = weather[c.key], x = w?.items?.[0], risk = x?.risk, near = RSFeeds.nearby(alerts(), c);
      const max = Math.max(20, ...(x?.days || []).map(d => d.rain || 0));
      return `<article class="wcity"><h3>${esc(c.name)} <span>${esc(c.country)}</span></h3>
        ${x ? `<div class="rainbars" aria-label="Rain forecast for the next 3 days">${x.days.map(d => `<div><i style="height:${Math.max(2, (d.rain || 0) / max * 100)}%"></i><b>${Math.round(d.rain || 0)} mm</b><small>${new Date(d.day).toLocaleDateString(undefined, { weekday: 'short' })}</small></div>`).join('')}</div>
        <p class="risk" style="--c:${LEVEL[risk.level]}">${esc(risk.text)}</p>` : `<p class="muted">${w ? 'Weather feed unavailable here' : 'Loading weather…'}</p>`}
        <p class="muted small">${near.length ? `${near.length} alert${near.length > 1 ? 's' : ''} in range: ${esc(near[0].title)}, ${near[0].km} km away` : 'No earthquake or disaster alert in range'}</p>
        <div class="wbtn"><button type="button" data-drill="${c.key}-${risk?.flood ? 'flood' : near.some(a => a.kind === 'quake') ? 'quake' : 'fire'}" class="${risk?.flood || near.length ? 'primary' : ''}">${risk?.flood ? 'Prepare: run the flood drill' : near.some(a => a.kind === 'quake') ? 'Prepare: run the earthquake drill' : 'Open on the live map'}</button></div></article>`;
    }).join('');
  }
  function paint() {
    if (!shown) return;
    $('worldMap').innerHTML = mapSvg();
    $('worldStatus').innerHTML = status();
    const list = alerts().filter(a => filter === 'all' || a.kind === filter || (filter === 'storm' && /cyclone|tsunami/.test(a.kind)));
    $('worldList').innerHTML = list.slice(0, 60).map(row).join('') || '<li class="muted">No alerts of this kind right now.</li>';
    $('worldCities').innerHTML = cityCards();
    const big = alerts().filter(a => a.kind === 'quake' && a.mag >= 4.5).length, red = alerts().filter(a => a.level === 'red' || a.level === 'orange').length;
    $('worldSum').innerHTML = `<div><b>${(feeds.usgs?.items || []).length}</b><span>earthquakes, past 24 hours</span></div><div><b>${big}</b><span>of magnitude 4.5 or more</span></div><div><b>${red}</b><span>orange or red alerts</span></div><div><b>${Object.values(weather).filter(w => w.items?.[0]?.risk?.level && w.items[0].risk.level !== 'green').length}</b><span>RescueSync cities on weather watch</span></div>`;
  }

  // ---------- events ----------
  $('worldFilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; for (const x of b.parentElement.children) x.classList.toggle('on', x === b); paint(); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-drill]'); if (!b) return; window.RSApp?.runScenario(b.dataset.drill); });
  $('worldMap').addEventListener('pointermove', e => {
    const g = e.target.closest('.wq'), tip = $('worldTip');
    if (!g) { tip.hidden = true; return; }
    const a = alerts().find(x => x.id === g.dataset.a); if (!a) return;
    tip.innerHTML = `<b>${esc(a.title)}</b><br>${esc(a.place)}<br><span class="muted">${esc(a.src)} · ${ago(a.time)}</span>`;
    const r = $('worldMap').parentElement.getBoundingClientRect();
    tip.style.left = Math.min(r.width - 230, e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; tip.hidden = false;
  });
  $('worldMap').addEventListener('pointerleave', () => { $('worldTip').hidden = true; });
  $('worldMap').addEventListener('click', e => { const g = e.target.closest('.wq'); if (!g) return; const li = $('worldList').querySelector(`[data-a="${CSS.escape(g.dataset.a)}"]`); if (li) { li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 1600); } });

  // the command centre's watch banner: danger near the city being run, from the live feeds
  function watch(city) {
    const c = cities().find(x => x.key === city); if (!c) return null;
    const out = [], risk = weather[c.key]?.items?.[0]?.risk;
    if (risk && risk.level !== 'green') out.push({ level: risk.level, text: `${c.name}: ${risk.text} (Open-Meteo)`, drill: `${c.key}-flood` });
    for (const a of RSFeeds.nearby(alerts(), c).slice(0, 2)) out.push({ level: a.level, text: `${a.title}, ${a.place}, ${a.km} km from ${c.name} (${a.src}${feeds[a.src === 'USGS' ? 'usgs' : 'gdacs']?.live ? '' : ', example'})`, drill: `${c.key}-${a.kind === 'quake' ? 'quake' : 'flood'}`, alert: a });
    return out;
  }

  window.RSWorld = {
    show() { shown = true; paint(); loadWorld().then(paint); load(); },
    hide() { shown = false; },
    load, watch, alerts,
  };
  // start fetching quietly a few seconds after the page opens, so the command centre's watch banner can fill in
  setTimeout(() => load(), 4000);
  if (location.hash === '#world') window.RSWorld.show();
})();
