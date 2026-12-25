// RescueSync call handler: answers the public the way a trained emergency call taker does.
// It reads what the person is asking (what to do, how long, first aid, is it safe to leave), gives clear
// numbered steps, asks one useful question at a time, and remembers what it has already said in this
// conversation so that a repeated question gets the next steps, not the same text again.
// Rule-based on purpose: it works offline, never makes up a team or a time, and every reply can be explained.
// English and Hinglish; other languages keep the replies in lang.js. Shared by the server and the browser.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSCallHandler = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pick = (arr, seed) => arr[hash(seed) % arr.length];

  // ---------- first aid and safety steps: what to do now, then what to do next ----------
  // Based on standard public first-aid guidance (CPR, recovery position, bleeding, burns, choking...).
  const STEPS = {
    cpr: { title: 'Start CPR now', now: ['Lay them flat on their back on the floor.', 'Put the heel of your hand in the centre of the chest, your other hand on top. Push down hard, about 5 cm, twice a second.', 'Don\'t stop. If someone else is there, swap every 2 minutes.'],
      next: ['Keep pushing hard and fast. Count out loud to keep the rhythm.', 'If there is a defibrillator (AED) nearby, send someone for it, switch it on and do what it says.', 'Stop only if they start breathing normally, wake up, or the crew takes over.'] },
    unconscious: { title: 'Check their breathing', now: ['Look at the chest for 10 seconds. Is it rising and falling normally?', 'If they are breathing, roll them onto their side with the top knee bent, so they can\'t choke.', 'If they are not breathing normally, tell me straight away and start pushing on the centre of the chest.'],
      next: ['Keep checking their breathing every minute.', 'Loosen tight clothing and keep them warm. Give nothing to eat or drink.', 'Stay with them and tell me if anything changes.'] },
    bleeding: { title: 'Stop the bleeding', now: ['Press hard on the wound with a clean cloth, or your hand if you have nothing else.', 'Keep pressing. Don\'t lift it to look. If blood soaks through, put another cloth on top.', 'If it is an arm or a leg, raise it above the heart if you can.'],
      next: ['Keep up the pressure and leave the soaked cloth in place.', 'Keep them lying down and warm.', 'If something is stuck in the wound, don\'t pull it out. Press around it instead.'] },
    burn: { title: 'Cool the burn', now: ['Hold the burn under cool running water for 20 minutes.', 'Take off rings, watches or tight clothing near it, unless they are stuck to the skin.', 'Don\'t use ice, toothpaste, butter or oil.'],
      next: ['After cooling, cover it loosely with cling film or a clean plastic bag.', 'Keep the person warm: cool the burn, not the person.', 'Don\'t burst any blisters.'] },
    choking: { title: 'Clear the airway', now: ['If they can cough, tell them to keep coughing.', 'If they can\'t, lean them forward and give up to 5 sharp blows between the shoulder blades with the heel of your hand.', 'Still stuck? Stand behind them, put your fist just above the belly button and pull sharply in and up, up to 5 times.'],
      next: ['Keep switching between 5 back blows and 5 pulls in and up.', 'If they become unconscious, lay them down and start pushing on the centre of the chest.', 'For a baby under 1 year, use 5 back blows and 5 chest pushes with two fingers instead.'] },
    breathing: { title: 'Help them breathe', now: ['Help them sit upright, leaning slightly forward.', 'Loosen anything tight around the neck and chest.', 'If they have an inhaler or their own medicine, help them use it.'],
      next: ['Keep them calm and breathe slowly with them.', 'Get them into fresh air, away from any smoke.', 'If their lips turn blue or they stop responding, tell me at once.'] },
    seizure: { title: 'Keep them safe during the fit', now: ['Don\'t hold them down and don\'t put anything in their mouth.', 'Move hard or sharp things away and put something soft under their head.', 'Note the time it started.'],
      next: ['When the shaking stops, roll them onto their side.', 'Stay with them. They may be confused for a while.', 'Tell me if it lasts more than 5 minutes or another one starts.'] },
    chest: { title: 'Possible heart attack', now: ['Sit them down, half sitting with knees bent, and keep them calm.', 'If they are an adult and not allergic to aspirin, give one 300 mg aspirin to chew slowly.', 'Loosen tight clothing and don\'t let them walk around.'],
      next: ['If they have their own heart medicine, like a spray under the tongue, help them take it.', 'Watch their breathing.', 'If they collapse and stop breathing normally, start pushing on the centre of the chest and tell me.'] },
    stroke: { title: 'Possible stroke', now: ['Note the time the signs started. The doctors will need it.', 'Keep them comfortable, lying with head and shoulders slightly raised.', 'Give nothing to eat or drink, not even water.'],
      next: ['Talk to them calmly. They may understand you even if they can\'t speak.', 'If they are sick, roll them onto their side.', 'Don\'t let them sleep it off. The crew must see them.'] },
    fracture: { title: 'Keep the injury still', now: ['Don\'t try to straighten it.', 'Support it so it can\'t move, with a rolled towel or a pillow.', 'Put something cold wrapped in a cloth on it to ease the swelling.'],
      next: ['Don\'t let them walk on it.', 'If bone is showing, cover it with a clean cloth without pressing.', 'Keep them warm and still.'] },
    snake: { title: 'Snake bite', now: ['Keep them still and calm. Moving spreads the venom.', 'Keep the bitten arm or leg still and below the heart. Take off rings and watches.', 'Don\'t cut, suck or tie anything tight around the bite.'],
      next: ['Note the time of the bite and what the snake looked like, from a safe distance. Don\'t try to catch it.', 'No alcohol and no home remedies.', 'Tell me if they feel faint or find it hard to breathe.'] },
    shock: { title: 'Electric shock', now: ['Don\'t touch them while they are still touching the wire or appliance.', 'Switch off the power at the main switch, or push the wire away with something dry and wooden.', 'Once they are clear, check if they are breathing.'],
      next: ['If they are not breathing normally, start pushing on the centre of the chest.', 'Cool any burns under running water.', 'Even if they seem fine, the crew needs to check them.'] },
    drowning: { title: 'Someone in the water', now: ['Don\'t jump in unless you are trained. Throw them something that floats, or reach with a rope or a long stick.', 'Once they are out, check if they are breathing.', 'If they are not, give 5 rescue breaths, then start pushing on the centre of the chest.'],
      next: ['Keep them warm with dry clothes or a blanket.', 'If they are breathing, lay them on their side.', 'They must be checked even if they seem fine.'] },
    poison: { title: 'Poisoning', now: ['Don\'t make them vomit.', 'Keep the packet, bottle or pills to show the crew.', 'If it is on the skin or in the eyes, rinse with lots of clean water.'],
      next: ['Give nothing to eat or drink unless the crew says so.', 'If they become drowsy, lay them on their side.', 'Tell me what they took and roughly how much, if you know.'] },
    labour: { title: 'The baby is coming', now: ['Help her lie or sit comfortably on clean towels or sheets.', 'Don\'t pull the baby. Let it come by itself.', 'Once the baby is born, dry it and put it skin to skin on the mother\'s chest, and cover them both.'],
      next: ['Don\'t cut or pull the cord. The crew will do that.', 'Keep mother and baby warm.', 'Tell me if there is heavy bleeding or the baby isn\'t crying or breathing.'] },
    gas: { title: 'Gas leak', now: ['Don\'t switch anything electric on or off, and no flames or lighters.', 'Open doors and windows and turn off the gas cylinder.', 'Get everyone out and wait outside, away from the building.'],
      next: ['Don\'t go back in for anything.', 'Keep people and vehicles away.', 'Tell the crew where the cylinder or pipe is.'] },
    fireTrapped: { title: 'If you can\'t get out', now: ['Close the door between you and the fire and block the gaps with wet towels or clothes.', 'Stay low near a window and cover your nose and mouth with a wet cloth.', 'Wave something bright at the window so the crew can find you. Don\'t jump.'],
      next: ['Keep the door shut, even if you feel hot air.', 'Keep wetting the cloth on your face if you have water.', 'Tell me your floor and which side of the building you are on.'] },
    fireOut: { title: 'Get out and stay out', now: ['Get everyone out by the stairs. Don\'t stop to take things.', 'Never use the lift.', 'Close doors behind you to slow the fire down.'],
      next: ['Once out, stay well away from the building and don\'t go back in for anything.', 'Count everyone. Tell me if anyone is missing and where they might be.', 'Keep the road clear for the fire engines.'] },
    flood: { title: 'Rising water', now: ['Go to the highest floor or the roof.', 'Switch off the main power if you can reach it without touching water.', 'Don\'t walk or drive through moving water, even if it looks shallow.'],
      next: ['Take drinking water, a phone and a torch with you.', 'Hang something bright from a window or the roof so the boat can see you.', 'Keep away from electric poles and fallen wires.'] },
    quake: { title: 'Earthquake', now: ['Drop down, get under a strong table and hold on until the shaking stops.', 'Stay away from windows, glass and heavy furniture.', 'When it stops, leave by the stairs and expect aftershocks.'],
      next: ['Once outside, stay in an open space away from buildings and wires.', 'Don\'t use lifts or light matches in case of gas leaks.', 'Tell me if anyone is trapped or hurt.'] },
    collapse: { title: 'Building damage', now: ['If you can get out safely, leave now by the stairs.', 'Stay clear of cracked walls, glass and power lines.', 'If you are trapped, cover your mouth, tap on a pipe or wall so rescuers can hear you, and shout only when you hear them.'],
      next: ['Don\'t try to move heavy rubble yourselves. You could bring more down.', 'Talk to anyone trapped and keep them calm.', 'Tell the crew exactly where you last saw each person.'] },
    accident: { title: 'At the accident', now: ['Switch on hazard lights and keep everyone off the road.', 'Don\'t move anyone who may have a neck or back injury, unless there is fire.', 'Turn off the engines if you can do it safely, and no smoking nearby.'],
      next: ['Press firmly on any bleeding with a clean cloth.', 'Keep the injured warm and talk to them.', 'Don\'t give them anything to eat or drink.'] },
    calm: { prose: true, title: '', now: ['I know this is frightening. You are doing the right thing by staying in touch.', 'Breathe slowly with me: in for 4, out for 4.', 'Help is coming, and I\'m here with you.'], next: ['You\'re doing well. Keep breathing slowly.', 'Stay where you are if it is safe.', 'Tell me if anything changes.'] },
  };

  // ---------- what the person is saying ----------
  const T = {
    bot: /\b(are you (a |an )?(bot|robot|human|real|person|ai|machine|computer)|is this (a |an )?(bot|real person|human|automated|ai)|talking to (a |an )?(bot|robot|human|person|ai))\b/i,
    eta: /\b(how long|how much (more )?time|how many min\w*|when (will|is|are|do)|where (is|are) (the |my |our )?(help|team|ambulance|engine|fire ?(engine|brigade)|boat|police|rescue|crew|they)|eta\b|kab (tak|aa|aayega|aayenge|pahunch)|kitna (time|der|samay)|kitni der|on (the|their) way\??|still waiting|hurry|taking (so )?long|no ?one (has )?(come|came|is here)|nobody (has )?(come|came|is here)|not (here|arrived|come) yet|are they coming|is (help|anyone) coming)/i,
    whatdo: /\b(what (should|do|can|shall|must) (i|we)|what now|what to do|what do i do|tell me what to do|kya (karu|karun|karein|kare|karna|karoon)|ab kya|guide me|help me what|instructions?|steps)\b/i,
    cpr: /\b(pushing on (his|her|the|their) chest|chest compressions|doing cpr|not breathing|stopped breathing|isn'?t breathing|no breath|no pulse|cpr|heart (has )?stopped|no heartbeat|saans nahi|saans nahin)/i,
    unconscious: /\b(unconscious|not responding|unresponsive|isn'?t responding|fainted|passed out|collapsed|behosh|not waking|won'?t wake|not moving)/i,
    bleeding: /\b(bleed\w*|blood|deep cut|wound|khoon)/i,
    burn: /\b((a|the|bad|his|her|my|have|has|with|got) burns?\b|burns? (on|to)|burnt|burned|got burn\w*|scald\w*|jal gay\w*|jhulas)/i,
    choking: /\b(chok\w*|something stuck in (his|her|my|the) throat)/i,
    breathing: /\b((can'?t|cannot|can not|difficulty|trouble|struggling to|hard to) breath\w*|breathless|short of breath|asthma|saans (lene )?mein)/i,
    seizure: /\b(seizure|having (a )?fits?|convuls\w*|shaking (all over|uncontrollably)|epilep\w*|mirgi)/i,
    chest: /\b(chest pain|heart attack|pain in (his|her|my|the) chest|chest (is )?(tight|hurts|pressure))/i,
    stroke: /\b(stroke|face (is )?droop\w*|slurred|speech is slurred|can'?t (move|lift) (his|her|my) (arm|leg)|one side (of (his|her|my) (body|face))?)/i,
    fracture: /\b(broken (arm|leg|bone|hand|ankle|wrist)|fracture\w*|bone (is )?(sticking|showing))/i,
    snake: /\b(snake|saap|saanp)/i,
    shock: /\b(electric shock|electrocut\w*|live wire|got (a )?shock|current (laga|lag gaya))/i,
    drowning: /\b(drown\w*|swept away|fell in(to)? the (water|river|well|lake))/i,
    poison: /\b(poison\w*|swallowed|overdose|too many (pills|tablets)|drank (bleach|acid|kerosene|phenyl))/i,
    labour: /\b(labou?r pain|giving birth|baby is coming|water (has )?broken|water broke|in labou?r)/i,
    gas: /\b(gas leak|smell (of )?gas|gas (is )?leaking|lpg)/i,
    fireTrapped: /\b(trapped|can'?t get out|cannot get out|stuck (inside|in the|on the)|smoke (is )?(coming|entering|filling|back)|the smoke is back)/i,
    flood: /\b(water (is )?(rising|coming in|entering)|water level|flood\w*)/i,
    quake: /\b(earthquake|aftershock|tremor|bhukamp|bhookamp)/i,
    collapse: /\b(crack\w* (in|on) the (wall|ceiling|building)|walls? (is |are )?(falling|cracking)|building (is )?(shaking|leaning|falling))/i,
    calm: /\b(scared|afraid|panic\w*|frightened|terrified|dar lag|darr|anxious)/i,
    call112: /\b(should i call|do i (need to )?call|call 112|call (the )?police|call (an )?ambulance)\b/i,
    leave: /\b(should (i|we) (leave|go out|stay|move|run)|can (i|we) (leave|go out|move|go back( in)?)|is it safe to (leave|go|move|go back))\b/i,
    safe: /\b(we are safe|we're safe|i am safe|i'm safe|everyone is (safe|ok|fine)|all (are )?(safe|ok|fine)|we are (ok|fine)|sab (safe|theek))\b/i,
    still: /\b(still need help|need help|still (here|waiting|stuck|trapped)|not safe|nahi aaya|help please|please help)\b/i,
  };
  const FIRST_AID = ['cpr', 'choking', 'unconscious', 'breathing', 'bleeding', 'chest', 'stroke', 'seizure', 'burn', 'shock', 'drowning', 'poison', 'labour', 'snake', 'fracture', 'gas', 'fireTrapped', 'collapse', 'quake', 'flood'];
  function topics(text) {
    const t = String(text || '');
    const found = FIRST_AID.filter(k => T[k].test(t));
    // the most urgent wins: someone not breathing needs CPR, not the recovery position
    if (found.includes('cpr')) return ['cpr'];
    if (found.includes('choking')) return ['choking'];
    return found.slice(0, 2);
  }
  // the steps that fit an emergency when the person just asks "what should I do?"
  const forType = (type, text, th) => (th && mem(th).lastTopic && !T.fireTrapped.test(text || '') ? mem(th).lastTopic : null) || ({ fire: T.fireTrapped.test(text || '') || (th && mem(th).said.fireTrapped) ? 'fireTrapped' : 'fireOut', trapped: 'fireTrapped', flood: 'flood', collapse: 'collapse', earthquake: 'quake', accident: 'accident', medical: 'unconscious', gas: 'gas' }[type] || 'calm');

  // ---------- what the person has already been told, per conversation ----------
  const mem = th => { th.ch = th.ch || { said: {}, asked: [], last: null, n: 0 }; return th.ch; };

  // numbered steps; the second time the same thing comes up, the next steps; after that, a short reminder
  function steps(th, key) {
    const s = STEPS[key], m = mem(th), n = m.said[key] || 0;
    m.said[key] = n + 1;
    if (key !== 'calm') m.lastTopic = key;
    if (s.prose) return (n === 0 ? s.now : s.next).join(' ');
    if (n === 0) return `${s.title ? s.title + ':' : ''}\n${s.now.map((x, k) => `${k + 1}. ${x}`).join('\n')}`.trim();
    if (n === 1) return `${s.title ? s.title + ', next:' : 'Next:'}\n${s.next.map((x, k) => `${k + 1}. ${x}`).join('\n')}`;
    return pick([`Keep going with what you are doing: ${s.now[1].charAt(0).toLowerCase() + s.now[1].slice(1)}`,
      `You're doing the right things. ${s.next[2]}`, `Stay with it. ${s.next[0]}`], key + n);
  }

  // where help is, from the real state: never an invented team or time
  function eta(ctx, seed) {
    const on = (ctx.teams || []).filter(t => t.status === 'onsite'), way = (ctx.teams || []).filter(t => t.status === 'enroute').sort((a, b) => a.eta - b.eta);
    if (on.length) return pick([`${on[0].name} is already at the scene. Go to them or wave so they can see you.`, `The crew from ${on[0].name} is there now. Make yourself seen and tell them what you told me.`], seed);
    if (way.length) {
      const w = way[0], m = Math.max(1, Math.round(w.eta || 1));
      const road = w.via ? ` They are coming along ${w.via}.` : '';
      const more = way.length > 1 ? ` ${way.slice(1).map(t => t.name).join(' and ')} ${way.length > 2 ? 'are' : 'is'} coming too.` : '';
      return pick([`${w.name} is about ${m} minute${m === 1 ? '' : 's'} away.${road}${more}`, `${w.name} should reach you in about ${m} minute${m === 1 ? '' : 's'}.${road}${more}`, `Help is close: ${w.name}, about ${m} min out.${road}${more}`], seed);
    }
    if (ctx.closed) return 'This case is closed. If you need help again, tell me what is happening.';
    if (ctx.inc) return pick(['Every nearby team is busy right now. You are next in line and I will tell you the moment one is sent.', 'All teams near you are on other jobs at this moment. Your case is on the board and the next free team comes to you.'], seed);
    return 'I can send help as soon as I know where you are.';
  }

  // one question at a time, in the order a call taker asks them; "no" or "yes" to some of them leads to steps
  const QS = {
    fire: [{ q: 'Is everyone out of the building?', no: 'fireTrapped', yes: 'Good. Stay out and keep everyone away. Nobody goes back in for anything.' },
      { q: 'Is anyone hurt? Any burns?', yes: 'burn' }, { q: 'Can you see flames, or only smoke?' }],
    trapped: [{ q: 'Which floor are you on, and how many of you are there?' }, { q: 'Is smoke coming into the room?', yes: 'fireTrapped' }, { q: 'Is anyone injured?', yes: 'bleeding' }],
    flood: [{ q: 'How deep is the water where you are?' }, { q: 'Is the water still rising?', yes: 'flood' }, { q: 'Is there anyone with you who can\'t move easily, like children, elderly people or someone ill?' }],
    collapse: [{ q: 'Can you hear anyone under the rubble?', yes: 'Talk to them, keep them calm, and remember exactly where they are. Don\'t dig with heavy tools.' }, { q: 'Is anyone injured?', yes: 'bleeding' }, { q: 'Can you smell gas?', yes: 'gas' }],
    earthquake: [{ q: 'Is anyone trapped or hurt?', yes: 'collapse' }, { q: 'Are there cracks in your building?', yes: 'collapse' }, { q: 'Can you smell gas?', yes: 'gas' }],
    accident: [{ q: 'How many people are hurt?' }, { q: 'Is anyone trapped inside a vehicle?', yes: 'Don\'t pull them out unless there is fire. Talk to them and keep them still until the crew arrives.' }, { q: 'Is any fuel leaking, or is there smoke?', yes: 'Move everyone well back from the vehicles, at least 30 metres, and no smoking.' }],
    medical: [{ q: 'Is the person awake and breathing normally?', no: 'unconscious' }, { q: 'Roughly how old are they?' }, { q: 'Do they have any illness we should know about, like heart problems, diabetes or epilepsy?' }],
  };
  function ask(th, type) {
    const m = mem(th), list = QS[type] || QS.medical;
    // skip a question whose answer is already clear from the steps given (no "is he breathing?" during CPR)
    const done = q => (q.no && m.said[q.no]) || (q.no === 'unconscious' && m.said.cpr) || (q.yes && STEPS[q.yes] && m.said[q.yes]);
    const next = list.find(x => !m.asked.includes(x.q) && !done(x));
    if (!next) return '';
    m.asked.push(next.q); m.last = next;
    return next.q;
  }
  // a short yes or no answer to the question asked last
  const YES = /^\s*(yes|yeah|yep|ya|y|haan|ha|han|ho|hoy|correct|right)\b/i, NO = /^\s*(no|nope|nah|n|nahi|nahin|nako|not)\b/i;
  function answered(th, text) {
    const m = mem(th), q = m.last;
    if (!q || String(text).length > 60) return '';
    const yes = YES.test(text), no = NO.test(text);
    if (!yes && !no) return '';
    const r = yes ? q.yes : q.no;
    // "no, we still need help..." is not an answer to the question
    if (!r && String(text).trim().split(/\s+/).length > 3) return '';
    m.last = null;
    if (!r) return pick(['Okay, thank you.', 'Got it, thanks.', 'Understood.'], text + m.asked.length);
    return STEPS[r] ? steps(th, r) : r;
  }

  const name1 = n => !n ? '' : /^(mr|mrs|ms|dr|prof)\.?$/i.test(n.split(' ')[0]) ? n.split(' ').slice(0, 2).join(' ') : n.split(' ')[0];

  // ---------- the reply to a message about an emergency we already know about ----------
  // ctx: { inc, type, teams: [{ name, kind, status, eta, via }], closed, changes: ['injured 1→3', ...] }
  function followUp(th, text, ctx) {
    const m = mem(th), seed = th.id + (m.n++), parts = [];
    const type = ctx.type;
    if (T.bot.test(text)) parts.push('I\'m RescueSync\'s automated control-room assistant in this project demo. In real life a trained call taker would answer, and in a real emergency you should call 112.');
    if (T.calm.test(text)) parts.push(steps(th, 'calm'));
    const yn = answered(th, text);
    if (yn) parts.push(yn);
    const tp = topics(text);
    for (const k of tp) parts.push(steps(th, k));
    if (T.safe.test(text) && !T.still.test(text)) parts.push(pick(['I\'m glad you are safe. Stay where you are so the crew can check on everyone when they arrive.', 'Good to hear you are safe. Please wait for the crew anyway; they need to check everyone and the place.'], seed));
    else if (T.still.test(text) && !tp.length) parts.push('I hear you, help is coming. ' + steps(th, forType(type, text, th)));
    if (T.eta.test(text) || T.still.test(text)) parts.push(eta(ctx, seed));
    if (T.whatdo.test(text) && !tp.length && !yn) parts.push(steps(th, forType(type, text, th)));
    if (T.call112.test(text)) parts.push('In this demo I am your control room. In real life, yes: call 112 now and keep this chat open as well.');
    if (T.leave.test(text)) parts.push({ fire: 'Leave if the way out is clear of smoke and fire, using the stairs. If it isn\'t, stay in a room with the door shut and wait by the window.', trapped: 'Only leave if the way out is clear of smoke. Otherwise stay in the room, door shut, and wave from the window.', flood: 'Don\'t leave through the water. Stay high and wait for the boat.', collapse: 'Leave only if you can do it safely by the stairs, away from cracked walls.', earthquake: 'Stay down until the shaking stops, then leave by the stairs to an open space.', accident: 'Stay at the scene, off the road, so you can show the crew what happened.', medical: 'Please stay with the person until the crew arrives.' }[type] || 'Stay where you are if it is safe, so the crew can find you.');
    const said = (ctx.changes || []).map(c => { const m2 = /^(people|injured) \d+→(\d+)/.exec(c); return m2 ? (m2[1] === 'people' ? `${m2[2]} ${m2[2] === '1' ? 'person' : 'people'} there` : `${m2[2]} hurt`) : c === 'getting worse' ? 'it is getting worse' : c === 'no longer worsening' ? 'it has calmed down' : c; });
    if (said.length) parts.unshift(pick(['Thank you, I have told the crew', 'Okay, the crew now knows', 'Got it, I have updated the crew'], seed) + `: ${said.join(', ')}.`);
    // nothing to answer: ask the next useful question, or tell them where help is
    if (!parts.length) {
      const q = ask(th, type);
      if (q) return pick(['Thank you. ', 'Okay. ', 'Got it. ', `Thanks${th.name ? ', ' + name1(th.name) : ''}. `], seed) + q;
      return eta(ctx, seed) + ' ' + pick(['Tell me if anything changes.', 'Stay with me and tell me if anything changes.', 'Keep this chat open; I\'m here.'], seed + 'x');
    }
    // keep the conversation going with one question, unless the reply already asks one
    const out = parts.join('\n\n');
    if (!/\?\s*$/.test(out) && !tp.includes('cpr') && !tp.includes('choking')) { const q = ask(th, type); if (q) return out + '\n\n' + q; }
    return out;
  }

  // steps to add to the first reply, when the first message already asks or describes something urgent
  function firstAid(th, text) {
    const tp = topics(text), parts = tp.map(k => steps(th, k));
    if (!tp.length && T.whatdo.test(text)) return '';
    return parts.join('\n\n');
  }
  // the first question after a new report is logged
  const firstQuestion = (th, type) => ask(th, type);

  // asked again where they are: a different, more helpful way each time
  function where(th) {
    const m = mem(th), n = m.said.__where = (m.said.__where || 0) + 1;
    if (n <= 1) return '';
    return n === 2 ? 'I still need to know where you are. Can you see a street sign, a shop name or a landmark? You can also tap the map to mark the spot.'
      : 'Try the name of the area or the nearest big road, even roughly. Or tell me what you can see around you, like a temple, a school, a petrol pump or a bridge.';
  }

  // the reporter says they are safe after the crew finished: a closing message that fits what happened
  function closing(th, type, seed) {
    const tail = { fire: 'Don\'t go back inside until the fire brigade says it is safe.', trapped: 'Don\'t go back inside until the fire brigade says it is safe.', flood: 'Stay away from flood water; it can carry sewage and live wires. Switch power back on only when an electrician says it is safe.', collapse: 'Keep away from the damaged building until engineers check it.', earthquake: 'Be ready for aftershocks and stay out of damaged buildings.', accident: 'If anyone feels pain later, even hours later, please get checked by a doctor.', medical: 'Follow what the doctors tell you, and message us again if they get worse.' }[type] || 'Take care of yourselves.';
    return pick(['I\'m so glad everyone is safe. ', 'Thank you for confirming, that is a relief. ', 'Good, everyone is safe. '], seed) + tail + ' I am closing your case now. If you need help again, just message here.';
  }
  // the reporter says they still need help after the crew said the job was done
  function reopen(th, text, type) {
    const tp = topics(text);
    // a new phase: give the full steps again, not a reminder
    const keys = tp.length ? tp : [forType(type, text, th)];
    for (const k of keys) delete mem(th).said[k];
    const steps1 = keys.map(k => steps(th, k)).join('\n\n');
    const q = tp.length ? 'Tell me anything else that has changed.' : 'What is happening now? Is it the same problem, or something new? Is anyone hurt?';
    return `I'm sorry. I have reopened your case and a team is being sent back to you now.\n\n${steps1}\n\n${q}`;
  }
  // a thank-you while help is still coming, or after
  function thanks(th, ctx, seed) {
    const m = mem(th); m.n++;
    if (ctx.inc && !ctx.closed) return pick(['You\'re welcome. ', 'Of course. ', 'No problem. '], seed) + eta(ctx, seed);
    return pick(['You\'re welcome. Stay safe.', 'Take care. Message here any time you need help.', 'Glad we could help. Take care.'], seed + m.n);
  }

  return { topics, followUp, firstAid, firstQuestion, where, closing, reopen, thanks, eta, STEPS, T };
});
