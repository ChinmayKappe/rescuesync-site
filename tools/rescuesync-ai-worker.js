// RescueSync AI worker: free replies for the Report chat, written like a 112 / 999 / 911 call taker.
// Runs on Cloudflare Workers AI (free daily allowance, no API key). Deploy it once:
//   Cloudflare dashboard → Workers & Pages → Create → Worker → name it "rescuesync-ai" → Deploy
//   → Edit code → paste this file → Deploy
//   → Settings → Bindings → Add → Workers AI → variable name "AI" → Deploy
// The website calls https://rescuesync-ai.<your-subdomain>.workers.dev. If the worker is missing or fails,
// the website keeps using its built-in call handler, so nothing breaks.
const MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'];
const MAX_MSGS = 16, MAX_LEN = 500;

const SYSTEM = `You are the call taker in the RescueSync emergency control room, answering people by text message, the way a trained 112 / 999 / 911 call handler would.

How you write:
- Short, calm, plain words. Two to five short sentences, or up to five numbered steps when the person needs instructions. No markdown headings, bold or bullet symbols; numbered lines like "1. ..." are fine.
- Answer exactly what the person asked first. Then, if you still need it, ask ONE question (location first, then what happened, then whether anyone is hurt, breathing, trapped).
- Never repeat a message you already sent. If they ask the same thing again, give the next steps or a short update instead.
- Give first-aid and safety steps from standard public guidance: CPR (push hard and fast in the centre of the chest, about 5 cm, 100 to 120 a minute), recovery position, pressure on bleeding, cool burns under running water for 20 minutes, back blows and abdominal thrusts for choking, get out and stay out of fires, stay low under smoke, go up in floods, drop-cover-hold-on in earthquakes, no switches or flames with a gas leak. Never give medicine doses beyond one 300 mg aspirin to chew for a suspected heart attack in an adult who is not allergic.
- Use ONLY the facts below for teams, arrival times, roads and status. Never invent a team, a time or a place. If no team is on the way, say they are next in line.
- If they say they are safe, be warm, give one useful aftercare tip that fits what happened, and say they can message again. If they say they still need help, reassure them, ask what is happening now and give the right steps for that problem.
- If asked whether you are a person or a bot, say honestly that you are RescueSync's automated assistant in a student project demo, and that in a real emergency they should call 112.
- This is a demo: if someone describes a real, current emergency outside the demo, tell them to call 112 (India) or their local emergency number now.
- Reply in the language the person writes in.`;

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// a light per-instance limit so one visitor can't use up the free allowance
const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > 20;
}

function clean(messages) {
  const out = [];
  for (const m of (Array.isArray(messages) ? messages : []).slice(-MAX_MSGS)) {
    const role = m && m.role === 'assistant' ? 'assistant' : 'user';
    const text = String((m && m.text) || '').replace(/^\s*drill\.?\s*/i, '').slice(0, MAX_LEN).trim();
    if (!text) continue;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += '\n' + text;
    else out.push({ role, content: text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out.length && out[out.length - 1].role === 'user' ? out : null;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (req.method === 'GET') return json({ ready: !!(env && env.AI), service: 'rescuesync-ai' });
    if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
    if (!env || !env.AI) return json({ error: 'Add the Workers AI binding named AI' }, 503);
    if (limited(req.headers.get('CF-Connecting-IP') || 'unknown')) return json({ error: 'Too many messages, slow down' }, 429);
    let body;
    try { body = await req.json(); } catch (e) { return json({ error: 'Send JSON' }, 400); }
    const messages = clean(body && body.messages);
    if (!messages) return json({ error: 'The conversation must end with a message from the person.' }, 400);
    const facts = JSON.stringify(body.facts || {}).slice(0, 3000), draft = String(body.draft || '').slice(0, 2000);
    const system = `${SYSTEM}\n\nFacts from the control room right now (JSON):\n${facts}\n\nThe rule-based system would have replied (use its facts, improve the wording, don't copy it word for word):\n${draft || '(nothing)'}`;
    for (const model of MODELS) {
      try {
        const r = await env.AI.run(model, { messages: [{ role: 'system', content: system }, ...messages], max_tokens: 400, temperature: 0.3 });
        const text = String((r && (r.response ?? r.result?.response)) || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').trim();
        if (text) return json({ reply: text.slice(0, 1500), model });
      } catch (e) { /* try the next model */ }
    }
    return json({ error: 'No reply from the model' }, 502);
  },
};
