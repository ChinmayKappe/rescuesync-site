// The two questions every coordinator is asked: how do you find out about an emergency, and how do you know it is over?
// Pictures for the home page and live panels for the command centre. Used by app.js (window.RSProof).
(function () {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (d, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  // where a report came from, grouped into the channels people actually use
  const CHANNELS = [
    { id: 'call', label: 'Phone calls (112)', short: 'Calls', col: '#c8371e', d: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>', test: /call|caller|manager|teacher|guest|resident|neighbo|112|108|101|100|ivr|voice/i },
    { id: 'sms', label: 'Text and WhatsApp', short: 'Texts', col: '#2f6b4f', d: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>', test: /sms|text|whatsapp/i },
    { id: 'sensor', label: 'Alarms and sensors', short: 'Alarms', col: '#b8660f', d: '<path d="M6 16V11a6 6 0 0 1 12 0v5"/><path d="M4 16h16M10 20h4"/><path d="M12 3v2M4.5 6l1.4 1.4M19.5 6l-1.4 1.4"/>', test: /alarm|sensor|gauge|smoke detector|cctv|camera/i },
    { id: 'alert', label: 'Official alerts (USGS, GDACS, IMD)', short: 'Alerts', col: '#6b3fa0', d: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', test: /alert|usgs|gdacs|imd|ndma|seismic|met office|warning|feed|cap/i },
    { id: 'social', label: 'Social media', short: 'Social', col: '#1f7a8c', d: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6"/>', test: /social|twitter|x post|facebook|instagram|news/i },
    { id: 'field', label: 'Field teams and police', short: 'Field', col: '#2b4a8a', d: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', test: /team|police|crew|patrol|officer|army|ndrf|marshal/i },
  ];
  const channel = src => CHANNELS.find(c => c.test.test(src || '')) || CHANNELS[0];

  // the four things that must agree before an incident is closed
  const STEPS = [
    { k: 'arrived', title: 'Team reaches the scene', sub: 'GPS shows the vehicle there, or the crew taps Arrived', d: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>' },
    { k: 'done', title: 'Crew says: job done', sub: 'Danger over and everyone out, tapped on the crew\'s phone', d: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M9.5 12l2 2 3.5-4"/>' },
    { k: 'hospital', title: 'Hospital confirms patients', sub: 'Every injured person handed over and counted', d: '<path d="M4 21V7l8-4 8 4v14"/><path d="M12 9v6M9 12h6"/><path d="M2 21h20"/>' },
    { k: 'reporter', title: 'Reporter says "I\'m safe"', sub: 'A reply to our text, or the control room calls back', d: '<path d="M4 5h16v11H9l-5 4z"/><path d="M9 10.5l2 2 4-4"/>' },
  ];

  // ---------- small pieces for an incident ----------
  function heardChips(i) {
    const list = (i.heard && i.heard.length ? i.heard : [i.src]).filter(Boolean);
    return list.map(s => { const c = channel(s); return `<span class="hchip" style="--c:${c.col}" title="${esc(c.label)}">${ic(c.d)}${esc(s)}</span>`; }).join('');
  }
  function checklist(i) {
    const cs = i.checks || [];
    const n = cs.filter(c => c.ok).length;
    return `<ol class="proof${i.closed ? ' closed' : ''}">${STEPS.map(st => {
      const c = cs.find(x => x.k === st.k) || {};
      return `<li class="${c.ok ? 'ok' : ''}"><span class="pi">${ic(c.ok ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : st.d)}</span><span class="pt"><b>${esc(st.title)}</b><small>${esc(c.text || st.sub)}${c.at && c.ok ? ` · ${esc(c.at)}` : ''}</small></span></li>`;
    }).join('')}</ol><p class="proof-sum ${i.closed ? 'ok' : ''}">${i.closed ? `${ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>')} Closed and verified at ${esc(i.closedAt)}` : i.status === 'open' ? `${n} of 4 checks done. It stays open until all four agree.` : `Work finished. ${n} of 4 checks done, waiting for the rest before closing.`}</p>`;
  }
  const stage = i => i.closed ? 4 : (i.checks || []).filter(c => c.ok).length;

  // ---------- the live strip in the command centre ----------
  function strip(V) {
    const all = V.incidents, counts = Object.fromEntries(CHANNELS.map(c => [c.id, 0]));
    for (const i of all) for (const s of (i.heard && i.heard.length ? i.heard : [i.src])) counts[channel(s).id]++;
    const reports = Object.values(counts).reduce((a, b) => a + b, 0);
    const at = k => all.filter(i => (i.checks || []).find(c => c.k === k)?.ok).length;
    const closed = all.filter(i => i.closed).length;
    return `<section class="qcard" aria-labelledby="qHeard"><h2 id="qHeard">${ic('<circle cx="12" cy="12" r="3"/><path d="M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a5.5 5.5 0 0 0 0 8M16 8a5.5 5.5 0 0 1 0 8"/>')}How we heard: <span>${reports} reports became ${all.length} incidents</span></h2>
      <ul class="chan">${CHANNELS.map(c => `<li style="--c:${c.col}" class="${counts[c.id] ? '' : 'zero'}"><span class="ci">${ic(c.d)}</span><b>${counts[c.id]}</b><small>${esc(c.short)}</small></li>`).join('')}</ul></section>
      <section class="qcard" aria-labelledby="qDone"><h2 id="qDone">${ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>')}How we know it's over: <span>${closed} of ${all.length} closed and verified</span></h2>
      <ol class="flow">${STEPS.map((s, n) => `<li><span class="ci">${ic(s.d)}</span><b>${at(s.k)}</b><small>${esc(['Reached', 'Job done', 'Hospital OK', 'Reporter safe'][n])}</small></li>`).join('')}<li class="end"><span class="ci">${ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>')}</span><b>${closed}</b><small>Closed</small></li></ol></section>`;
  }

  // ---------- the two pictures on the home page ----------
  function homeHeard() {
    const n = CHANNELS.length, cx = 300, cy = 190, R = 150;
    let s = '';
    CHANNELS.forEach((c, k) => {
      const a = -Math.PI / 2 + (k / n) * Math.PI * 2, x = cx + Math.cos(a) * R * 1.35, y = cy + Math.sin(a) * R;
      s += `<path class="flowline" d="M${x.toFixed(0)} ${y.toFixed(0)} L${cx} ${cy}" stroke="${c.col}" style="animation-delay:${k * .35}s"/>`;
      s += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><circle r="30" fill="${c.col}"/><g transform="translate(-14 -14) scale(1.17)" stroke="#fff" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${c.d}</g>
        <text y="${y < cy - 40 ? -40 : 48}" text-anchor="middle" class="hl">${esc({ Field: "Field teams", Alerts: "Official alerts", Calls: "Calls to 112" }[c.short] || c.short)}</text></g>`;
    });
    s += `<g transform="translate(${cx} ${cy})"><circle r="52" fill="#c8371e"/><circle r="52" fill="none" stroke="#c8371e" stroke-opacity=".35" stroke-width="14" class="pulse"/><path d="M-9 -26h18v17h17v18h-17v17h-18v-17h-17v-18h17z" fill="#fff"/></g>`;
    return `<svg viewBox="0 -30 600 420" role="img" aria-label="Six ways RescueSync hears of an emergency: phone calls, texts and WhatsApp, alarms and sensors, official alerts, social media and field teams, all flowing into one incident">${s}</svg>`;
  }
  function homeDone() {
    return `<ol class="donepath">${STEPS.map((s, n) => `<li><span class="dn">${n + 1}</span><span class="di">${ic(s.d)}</span><b>${esc(s.title)}</b><small>${esc(s.sub)}</small></li>`).join('')}
      <li class="end"><span class="di">${ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>')}</span><b>Closed</b><small>Only when all four agree. If the reporter says they still need help, the case reopens and a team goes back.</small></li></ol>`;
  }

  window.RSProof = { CHANNELS, STEPS, channel, heardChips, checklist, stage, strip, homeHeard, homeDone };
})();
