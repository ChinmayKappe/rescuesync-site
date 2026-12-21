// RescueSync and CAP 1.2, the Common Alerting Protocol (OASIS standard, ITU-T X.1303) used by India's NDMA
// (SACHET), the US IPAWS, MeteoAlarm in Europe and GDACS. Each incident can be sent out as a CAP alert, and a CAP
// alert from an official source can come in as a new incident. Also GeoJSON for any GIS tool. Runs in Node and
// in the browser.
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else self.RSCap = factory();
})(function () {
  const x = s => String(s ?? '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  const CATEGORY = { fire: 'Fire', trapped: 'Rescue', collapse: 'Rescue', flood: 'Met', accident: 'Transport', medical: 'Health' };
  const EVENT = { fire: 'Fire', trapped: 'People trapped', collapse: 'Building collapse', flood: 'Flood', accident: 'Road accident', medical: 'Medical emergency' };
  const severity = s => s >= 75 ? 'Extreme' : s >= 50 ? 'Severe' : s >= 25 ? 'Moderate' : 'Minor';
  // a time with the city's offset, as CAP asks: 2026-12-21T21:35:00+05:30
  function stamp(date, offsetMin) {
    const d = new Date(date.getTime() + offsetMin * 60000), p = n => String(n).padStart(2, '0'), o = Math.abs(offsetMin);
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}${offsetMin < 0 ? '-' : '+'}${p(Math.floor(o / 60))}:${p(o % 60)}`;
  }

  // one incident as a CAP 1.2 alert. ll: {lat, lng} of the incident, or null for the practice town.
  // status: 'Exercise' for scenarios (simulated), 'Actual' only for a real deployment.
  function toCAP(i, o = {}) {
    const now = o.now || new Date(), off = o.offset ?? 330, sender = o.sender || 'rescuesync@localhost';
    const closed = i.closed || i.status === 'resolved';
    const area = o.ll ? `<circle>${o.ll.lat.toFixed(5)},${o.ll.lng.toFixed(5)} ${(o.radiusKm || 0.3).toFixed(2)}</circle>` : '';
    const desc = `${i.title}. ${i.people} people at risk, ${i.injured} injured. Priority ${i.score}/100. Heard through: ${(i.heard || [i.src]).join(', ')}.`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>${x(`rescuesync-${o.scenario || 'demo'}-${i.id}`)}</identifier>
  <sender>${x(sender)}</sender>
  <sent>${stamp(now, off)}</sent>
  <status>${o.status || 'Exercise'}</status>
  <msgType>Alert</msgType>
  <scope>Public</scope>
  ${o.status === 'Actual' ? (closed ? '<note>The incident is over.</note>' : '') : '<note>Simulated incident from a RescueSync scenario. Not a real emergency.</note>'}
  <info>
    <language>en-IN</language>
    <category>${CATEGORY[i.type] || 'Other'}</category>
    <event>${x(EVENT[i.type] || i.typeLabel || 'Emergency')}</event>
    <responseType>${i.type === 'flood' ? 'Evacuate' : 'Avoid'}</responseType>
    <urgency>${closed ? 'Past' : 'Immediate'}</urgency>
    <severity>${severity(i.score || 0)}</severity>
    <certainty>Observed</certainty>
    <senderName>RescueSync control room</senderName>
    <headline>${x(i.title)}</headline>
    <description>${x(desc)}</description>
    <instruction>${x(closed ? 'The incident is over.' : i.type === 'flood' ? 'Move to higher ground. Do not walk or drive through flood water.' : 'Keep away from the area so emergency teams can reach it.')}</instruction>
    <parameter><valueName>RescueSyncPriority</valueName><value>${i.score || 0}</value></parameter>
    <parameter><valueName>PeopleAtRisk</valueName><value>${i.people || 0}</value></parameter>
    <parameter><valueName>Injured</valueName><value>${i.injured || 0}</value></parameter>
    <area>
      <areaDesc>${x(o.areaDesc || i.title)}</areaDesc>
      ${area}
    </area>
  </info>
</alert>`;
  }

  // a CAP alert in: what kind of emergency, where, how bad. Plain text matching, no XML library needed.
  function fromCAP(xml) {
    xml = String(xml || '');
    if (!/<alert[\s>]/.test(xml) || !/urn:oasis:names:tc:emergency:cap:1\.[12]/.test(xml)) throw Object.assign(new Error('Not a CAP 1.1 or 1.2 alert'), { status: 400 });
    const un = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
    const tag = (t, s = xml) => { const m = s.match(new RegExp(`<(?:\\w+:)?${t}[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`)); return m ? un(m[1]) : ''; };
    const info = tag('info') || xml;
    const r = {
      identifier: tag('identifier'), sender: tag('sender'), status: tag('status'), msgType: tag('msgType'),
      event: tag('event', info), category: tag('category', info), urgency: tag('urgency', info), severity: tag('severity', info),
      headline: tag('headline', info), description: tag('description', info), areaDesc: tag('areaDesc', info), senderName: tag('senderName', info),
    };
    const circle = tag('circle', info), poly = tag('polygon', info);
    if (circle) { const [ll] = circle.split(/\s+/), [lat, lng] = ll.split(',').map(Number); r.lat = lat; r.lng = lng; }
    else if (poly) { const pts = poly.split(/\s+/).map(p => p.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite)); if (pts.length) { r.lat = pts.reduce((s, p) => s + p[0], 0) / pts.length; r.lng = pts.reduce((s, p) => s + p[1], 0) / pts.length; } }
    const txt = `${r.event} ${r.category} ${r.headline}`.toLowerCase();
    r.type = /fire|smoke|blast|explos/.test(txt) ? 'fire' : /flood|rain|cyclone|storm|tsunami|surge|met\b/.test(txt) ? 'flood'
      : /earthquake|quake|collapse|landslide|geo\b/.test(txt) ? 'collapse' : /accident|crash|transport/.test(txt) ? 'accident'
      : /health|medical|epidemic|heat/.test(txt) ? 'medical' : /rescue|trapped/.test(txt) ? 'trapped' : 'collapse';
    r.hazard = { Extreme: 85, Severe: 65, Moderate: 45, Minor: 25 }[r.severity] ?? 40;
    return r;
  }

  // incidents, teams and hospitals as GeoJSON; toLL(x, y) gives {lat, lng}
  function geojson(V, toLL) {
    const pt = (o, props) => { const ll = toLL(o.x, o.y); return { type: 'Feature', geometry: { type: 'Point', coordinates: [+ll.lng.toFixed(6), +ll.lat.toFixed(6)] }, properties: props }; };
    return {
      type: 'FeatureCollection',
      name: `RescueSync ${V.scenario.name}`,
      note: 'Simulated scenario on real map data (Overture Maps, OpenStreetMap contributors).',
      features: [
        ...V.incidents.map(i => pt(i, { kind: 'incident', id: i.id, title: i.title, type: i.type, status: i.closed ? 'closed' : i.status, priority: i.score, people: i.people, injured: i.injured, heard: i.heard, checks: (i.checks || []).filter(c => c.ok).map(c => c.k) })),
        ...V.teams.map(t => pt(t, { kind: 'team', id: t.id, name: t.name, team: t.kind, status: t.status, target: t.target })),
        ...V.hospitals.map(h => pt(h, { kind: 'hospital', id: h.id, name: h.name, beds: h.beds })),
      ],
    };
  }
  return { toCAP, fromCAP, geojson, severity };
});
