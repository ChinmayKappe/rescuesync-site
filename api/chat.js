// Optional: replies to the public written by Claude, as a trained emergency call taker would write them.
// Runs as a Vercel serverless function at /api/chat. Without ANTHROPIC_API_KEY it reports { ready: false }
// and the website keeps using its built-in call handler (public/callhandler.js), so nothing breaks.
//
// Set in Vercel: Project → Settings → Environment Variables → ANTHROPIC_API_KEY (and optionally CHAT_MODEL).
const sdk = require('@anthropic-ai/sdk');
const Anthropic = sdk.default || sdk;

const MODEL = process.env.CHAT_MODEL || 'claude-opus-5-6';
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

// a light per-instance limit so one visitor can't run up the bill
const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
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

async function chat(body) {
  const messages = clean(body && body.messages);
  if (!messages) return { status: 400, json: { error: 'The conversation must end with a message from the person.' } };
  const facts = JSON.stringify(body.facts || {}).slice(0, 3000);
  const draft = String(body.draft || '').slice(0, 2000);
  const client = new Anthropic();
  try {
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: `${SYSTEM}\n\nFacts from the control room right now (JSON):\n${facts}\n\nThe rule-based system would have replied (use its facts, improve the wording, don't copy it word for word):\n${draft || '(nothing)'}`,
      messages,
    });
    if (r.stop_reason === 'refusal') return { status: 502, json: { error: 'No reply' } };
    const text = r.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    return text ? { status: 200, json: { reply: text.slice(0, 1500) } } : { status: 502, json: { error: 'Empty reply' } };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { status: 503, json: { error: 'The API key is not valid' } };
    if (e instanceof Anthropic.RateLimitError) return { status: 429, json: { error: 'Busy, try again' } };
    if (e instanceof Anthropic.APIError) return { status: 502, json: { error: `Model error ${e.status}` } };
    return { status: 502, json: { error: 'Could not reach the model' } };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const ready = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  if (req.method === 'GET') return res.status(200).json({ ready, model: ready ? MODEL : null });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!ready) return res.status(503).json({ error: 'No API key set' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ error: 'Too many messages, slow down' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const r = await chat(body);
  return res.status(r.status).json(r.json);
};
module.exports.chat = chat;
module.exports.clean = clean;
