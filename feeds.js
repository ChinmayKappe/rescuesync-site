// Live disaster feeds for RescueSync, usable in the browser and in Node:
//   earthquakes  USGS, past 24 hours, magnitude 2.5+          https://earthquake.usgs.gov (public domain)
//   disasters    GDACS, the UN / EU Global Disaster Alert and Coordination System   https://www.gdacs.org
//   weather      Open-Meteo, 3-day rain and wind forecast       https://open-meteo.com (CC BY 4.0)
//   rivers       Open-Meteo flood API, 7-day river discharge (GloFAS)
// Every feed comes back in one shape: { items: [...], live: true|false, source, at }. When a feed can't be reached,
// a small set of example items is returned with live: false, and screens say so.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSFeeds = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const URLS = {
    usgs: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
    gdacs: 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP',
    weather: (lat, lng) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=precipitation_sum,wind_gusts_10m_max,temperature_2m_max&forecast_days=3&timezone=auto`,
    river: (lat, lng) => `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lng}&daily=river_discharge&forecast_days=7`,
  };
  const GD_TYPE = { EQ: 'quake', TC: 'cyclone', FL: 'flood', VO: 'volcano', DR: 'drought', WF: 'wildfire', TS: 'tsunami' };

  // ---------- turning each feed into one list of alerts ----------
  function fromUSGS(j) {
    return (j.features || []).map(f => {
      const p = f.properties || {}, [lng, lat, depth] = f.geometry?.coordinates || [];
      const level = p.alert ? p.alert : p.mag >= 6.5 ? 'orange' : p.mag >= 5 ? 'yellow' : 'green';
      return { id: 'us-' + f.id, kind: 'quake', src: 'USGS', title: `M${(+p.mag).toFixed(1)} earthquake`, place: p.place || '', mag: +p.mag, depth: Math.round(depth || 0), lat, lng, time: p.time, level: String(level).toLowerCase(), tsunami: !!p.tsunami, url: p.url };
    }).filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lng));
  }
  function fromGDACS(j) {
    return (j.features || []).map(f => {
      const p = f.properties || {}, [lng, lat] = f.geometry?.coordinates || [];
      const kind = GD_TYPE[p.eventtype] || 'other';
      return { id: 'gd-' + p.eventtype + p.eventid, kind, src: 'GDACS', title: p.name || p.htmldescription || p.description || kind, place: p.country || '', lat, lng, time: Date.parse(p.fromdate) || Date.now(), level: String(p.alertlevel || 'green').toLowerCase(), severity: p.severitydata?.severitytext || '', url: p.url?.report || 'https://www.gdacs.org' };
    }).filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lng));
  }
  function fromWeather(j, river) {
    const d = j.daily || {};
    const days = (d.time || []).map((t, k) => ({ day: t, rain: d.precipitation_sum?.[k] ?? 0, gust: d.wind_gusts_10m_max?.[k] ?? 0, tmax: d.temperature_2m_max?.[k] ?? null }));
    const q = river?.daily?.river_discharge || [];
    return { days, river: q.filter(v => v != null), rain3: days.reduce((s, x) => s + (x.rain || 0), 0) };
  }
  // India Meteorological Department rain words: heavy 64.5–115.5 mm in a day, very heavy 115.6–204.4, extremely heavy 204.5+
  function rainRisk(w) {
    const max = Math.max(0, ...w.days.map(d => d.rain || 0)), gust = Math.max(0, ...w.days.map(d => d.gust || 0));
    const q = w.river, rising = q.length > 2 && q[q.length - 1] > q[0] * 1.5 && q[q.length - 1] > 20;
    if (max >= 204.5) return { level: 'red', text: `Extremely heavy rain forecast: ${Math.round(max)} mm in a day`, flood: true };
    if (max >= 115.6) return { level: 'orange', text: `Very heavy rain forecast: ${Math.round(max)} mm in a day`, flood: true };
    if (max >= 64.5 || rising) return { level: 'yellow', text: rising ? 'River flow forecast to rise sharply this week' : `Heavy rain forecast: ${Math.round(max)} mm in a day`, flood: true };
    if (gust >= 90) return { level: 'yellow', text: `Strong wind gusts forecast: ${Math.round(gust)} km/h`, flood: false };
    return { level: 'green', text: max >= 7.5 ? `Some rain, up to ${Math.round(max)} mm a day` : 'No heavy rain or strong wind forecast', flood: false };
  }

  // ---------- example data for when the feeds can't be reached (clearly marked, not real events) ----------
  const now = Date.now();
  const EXAMPLE = {
    usgs: [
      { id: 'ex-1', kind: 'quake', src: 'USGS', title: 'M5.6 earthquake', place: 'Example: off the coast of Sumatra', mag: 5.6, depth: 35, lat: -1.2, lng: 98.4, time: now - 3.6e6, level: 'yellow' },
      { id: 'ex-2', kind: 'quake', src: 'USGS', title: 'M4.7 earthquake', place: 'Example: central Nepal', mag: 4.7, depth: 12, lat: 28.1, lng: 84.6, time: now - 9e6, level: 'green' },
      { id: 'ex-3', kind: 'quake', src: 'USGS', title: 'M6.1 earthquake', place: 'Example: off the coast of Japan', mag: 6.1, depth: 40, lat: 37.9, lng: 142.6, time: now - 2.2e7, level: 'yellow' },
      { id: 'ex-4', kind: 'quake', src: 'USGS', title: 'M4.9 earthquake', place: 'Example: western Türkiye', mag: 4.9, depth: 10, lat: 39.1, lng: 28.2, time: now - 3.1e7, level: 'green' },
      { id: 'ex-5', kind: 'quake', src: 'USGS', title: 'M5.2 earthquake', place: 'Example: Chile', mag: 5.2, depth: 60, lat: -30.5, lng: -71.6, time: now - 4.4e7, level: 'yellow' },
      { id: 'ex-6', kind: 'quake', src: 'USGS', title: 'M3.1 earthquake', place: 'Example: California', mag: 3.1, depth: 8, lat: 36.2, lng: -120.8, time: now - 5e7, level: 'green' },
    ],
    gdacs: [
      { id: 'ex-g1', kind: 'cyclone', src: 'GDACS', title: 'Example tropical cyclone', place: 'Bay of Bengal', lat: 15.5, lng: 88.5, time: now - 8.6e7, level: 'orange' },
      { id: 'ex-g2', kind: 'flood', src: 'GDACS', title: 'Example flood', place: 'Assam, India', lat: 26.2, lng: 92.9, time: now - 1.7e8, level: 'orange' },
      { id: 'ex-g3', kind: 'wildfire', src: 'GDACS', title: 'Example wildfire', place: 'Australia', lat: -33.5, lng: 150.2, time: now - 2.6e8, level: 'green' },
      { id: 'ex-g4', kind: 'volcano', src: 'GDACS', title: 'Example volcano', place: 'Indonesia', lat: -7.5, lng: 110.4, time: now - 3e8, level: 'green' },
    ],
  };

  // ---------- fetching: our own server first (no browser limits, cached), then the source, then examples ----------
  const cache = {};
  async function get(url, ms = 9000) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctl && setTimeout(() => ctl.abort(), ms);
    try { const r = await fetch(url, { signal: ctl?.signal, headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
    finally { clearTimeout(t); }
  }
  async function viaServer(path) {
    if (typeof location === 'undefined' || !/^https?:/.test(location.protocol) || !self.RS_SERVER) return null;
    try { return await get(path, 12000); } catch { return null; }
  }
  async function feed(id, opt = {}) {
    const key = id + (opt.lat != null ? `:${opt.lat},${opt.lng}` : '');
    if (cache[key] && Date.now() - cache[key].at < 10 * 60e3) return cache[key];
    let out;
    const server = await viaServer(`/api/feeds/${id}${opt.lat != null ? `?lat=${opt.lat}&lng=${opt.lng}` : ''}`);
    if (server && server.items) out = server;
    else {
      try {
        if (id === 'usgs') out = { items: fromUSGS(await get(URLS.usgs)), live: true };
        else if (id === 'gdacs') out = { items: fromGDACS(await get(URLS.gdacs)), live: true };
        else if (id === 'weather') {
          const [w, r] = await Promise.all([get(URLS.weather(opt.lat, opt.lng)), get(URLS.river(opt.lat, opt.lng)).catch(() => null)]);
          const x = fromWeather(w, r); out = { items: [{ ...x, risk: rainRisk(x) }], live: true };
        }
      } catch (e) {
        out = id === 'weather' ? { items: [], live: false, error: String(e.message || e) } : { items: EXAMPLE[id] || [], live: false, error: String(e.message || e) };
      }
    }
    out.source = { usgs: 'USGS Earthquake Hazards Program', gdacs: 'GDACS (United Nations and European Commission)', weather: 'Open-Meteo' }[id];
    out.at = out.at || Date.now();
    return (cache[key] = out);
  }

  // distance in km between two latitude / longitude points
  function km(a, b) {
    const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }
  // an alert that matters to a city: strong shaking close by, or a big disaster alert in the region
  function nearby(alerts, city) {
    const c = { lat: city.center[0], lng: city.center[1] };
    return alerts.map(a => ({ ...a, km: Math.round(km(c, a)) })).filter(a =>
      (a.kind === 'quake' && (a.km < 150 || (a.mag >= 5.5 && a.km < 400) || (a.mag >= 7 && a.km < 1000))) ||
      (a.kind !== 'quake' && a.level !== 'green' && a.km < 600)).sort((a, b) => a.km - b.km);
  }

  return { URLS, fromUSGS, fromGDACS, fromWeather, rainRisk, feed, km, nearby, EXAMPLE };
});
