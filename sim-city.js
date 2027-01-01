/* RescueSync 3D: the city around each story.
   Every building is one mesh drawn with one shared texture atlas. Each band of the atlas is one storey of one
   kind of facade (flats, shops, offices, glass towers, old houses, sheds), so a building is a stack of storeys
   and a single material draws all of them. Paint colour comes from vertex colours, so one street of flats can be
   peach, mint and cream without more textures, and every storey picks its own place along the band so the lit
   windows never line up. */
(function () {
  'use strict';
  const CITY = {};
  const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

  // ------------------------------------------------------------------------------------------
  // the atlas: 8 window bays across, one storey per band
  // ------------------------------------------------------------------------------------------
  const BANDS = ['solid', 'res1', 'res2', 'res3', 'old1', 'shop1', 'shop2', 'off1', 'off2', 'glass1', 'glass2', 'glass3', 'lobby', 'ind1', 'house1', 'crown', 'stilt'];
  const NB = 18;
  const BW = 2;                                    // one bay, in world units
  const FH = { res1: 1.45, res2: 1.45, res3: 1.4, old1: 1.6, shop1: 2.1, shop2: 2.1, off1: 1.65, off2: 1.65, glass1: 1.7, glass2: 1.7, glass3: 1.7, lobby: 2.8, ind1: 3.6, house1: 1.6, crown: 1.5, stilt: 1.9 };
  CITY.FH = FH;
  const WHITE = [1, 1, 1];
  // bands whose walls take the building's paint colour; shops and glass keep their own
  const TINTED = new Set(['res1', 'res2', 'res3', 'old1', 'off2', 'ind1', 'house1', 'stilt']);

  const orm = (r, m) => `rgb(255,${Math.round(r * 255)},${Math.round(m * 255)})`;
  // a painter draws each band once per map: base colour by day or by night, the glow map, and roughness/metalness
  function painter(g, mode, W, H) {
    const p = { g, mode, W, H, bw: W / 8 };
    p.col = M => mode === 'orm' ? orm(M.r ?? .9, M.m ?? 0) : mode === 'emis' ? (M.e || '#000') : mode === 'night' ? (M.n || M.c) : M.c;
    p.rect = (x, y, w, h, M) => { g.fillStyle = p.col(M); g.fillRect(x, y, w, h); };
    // a soft shade (dirt, shadow, light) that only shows in the colour maps
    p.shade = (x, y, w, h, css) => { if (mode === 'day' || mode === 'night') { g.fillStyle = css; g.fillRect(x, y, w, h); } };
    p.vgrad = (x, y, w, h, top, bot, M) => {
      if (mode === 'day' || (mode === 'night' && !M.n)) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(x, y, w, h); }
      else p.rect(x, y, w, h, M);
    };
    return p;
  }
  // plaster with speckle; the same number of random draws in every mode keeps the maps lined up
  function wall(p, R, c, M = {}) {
    p.rect(0, 0, p.W, p.H, Object.assign({ c, r: .93, m: 0 }, M));
    for (let k = 0; k < 160; k++) {
      const x = R() * p.W, y = R() * p.H, s = 1 + R() * 2.5, dark = R() < .55;
      p.shade(x, y, s, s, dark ? 'rgba(60,50,40,.06)' : 'rgba(255,255,255,.07)');
    }
  }
  function streak(p, R, x, y, len) {
    const w = 2 + R() * 4, a = .04 + R() * .06;
    if (p.mode === 'day' || p.mode === 'night') { const gr = p.g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, `rgba(70,60,50,${a})`); gr.addColorStop(1, 'rgba(70,60,50,0)'); p.g.fillStyle = gr; p.g.fillRect(x, y, w, len); }
  }
  const WARM = ['#ffd494', '#ffe4b8', '#ffc77e', '#fff0d2'], COOL = ['#dfeaff', '#c6d8ff'], CURT = ['#e8c9a8', '#d9a7a7', '#a9c1d9', '#d8d0b0', '#b9d2b0', '#e6b98a'];
  // one window: frame, glass and whatever shows behind it
  function glass(p, R, x, y, w, h, o = {}) {
    const lit = R() < (o.p ?? .4), tone = R(), curtain = R(), cw = .25 + R() * .3, side = R() < .5, sky = R();
    const litCol = tone < .82 ? WARM[Math.floor(tone * 4.8) % 4] : COOL[Math.floor(tone * 10) % 2];
    const dim = curtain < .35;                                   // a drawn curtain softens the light
    const f = o.fw ?? Math.max(1, p.bw * .035);
    p.rect(x - f, y - f, w + 2 * f, h + 2 * f, { c: o.frame || '#4d5157', r: .5, m: .3 });
    const top = `rgb(${170 + sky * 30 | 0},${186 + sky * 24 | 0},${200 + sky * 16 | 0})`, bot = `rgb(${70 + sky * 25 | 0},${86 + sky * 22 | 0},${100 + sky * 20 | 0})`;
    p.vgrad(x, y, w, h, top, bot, { c: '#7d8f9e', n: lit ? (dim ? '#6b5a44' : '#8c7654') : '#171a22', e: lit ? (dim ? shadeHex(litCol, .55) : litCol) : null, r: .16, m: .45 });
    if (curtain < .5) {                                           // curtain panel at one side
      const cc = CURT[Math.floor(curtain * 12) % CURT.length], cx = side ? x : x + w * (1 - cw);
      p.rect(cx, y, w * cw, h, { c: cc, n: lit ? shadeHex(cc, .8) : shadeHex(cc, .18), e: lit ? shadeHex(litCol, .35) : null, r: .85, m: 0 });
    }
    if (o.grille) { const n = Math.max(2, Math.round(w / (p.bw * .09))); for (let k = 1; k < n; k++) p.rect(x + (w * k) / n - .5, y, Math.max(1, p.bw * .012), h, { c: o.grilleCol || '#e4e4e0', n: '#2e2f33', r: .5, m: .5 }); }
    if (o.mullion) p.rect(x + w / 2 - f / 2, y, f, h, { c: o.frame || '#4d5157', r: .5, m: .3 });
    return lit;
  }
  function shadeHex(hex, k) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
  }
  function sill(p, x, y, w, h) { p.rect(x, y, w, h, { c: '#d9d3c9', r: .8 }); p.shade(x, y + h, w, h * 1.6, 'rgba(40,30,20,.12)'); }
  function acUnit(p, R, x, y, w, h) {
    p.rect(x, y, w, h, { c: '#efefec', n: '#cfcfcc', r: .55, m: .2 });
    for (let k = 1; k < 4; k++) p.rect(x + w * .12, y + (h * k) / 4, w * .76, Math.max(1, h * .06), { c: '#9ea2a6', r: .5, m: .3 });
    p.shade(x, y + h, w, h * .5, 'rgba(30,25,20,.14)');
    R();
  }
  const slab = (p, c) => { p.rect(0, p.H * .9, p.W, p.H * .1, { c, r: .9 }); p.shade(0, p.H * .9 - 2, p.W, 2, 'rgba(0,0,0,.12)'); };

  const PAINT = {
    solid(p) { p.rect(0, 0, p.W, p.H, { c: '#f4f4f2', r: .88, m: 0 }); },
    // flats: windows with white grilles, sills, air-conditioners and the odd rain stain
    res1(p, R) {
      const { bw, H } = p; wall(p, R, '#e2ded6'); slab(p, '#cbc5bb');
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw, wx = x0 + bw * .2, ww = bw * .6, wy = H * .22, wh = H * .5;
        glass(p, R, wx, wy, ww, wh, { grille: true, p: .42 });
        sill(p, wx - 2, wy + wh, ww + 4, H * .045);
        const ac = R() < .3, left = R() < .5; if (ac) acUnit(p, R, left ? x0 + bw * .03 : x0 + bw * .82, wy + wh * .45, bw * .15, H * .17); else R();
        streak(p, R, wx + ww * R(), wy + wh + H * .07, H * .28);
      }
    },
    // flats with balcony doors (the balcony slabs themselves are real geometry)
    res2(p, R) {
      const { bw, H } = p; wall(p, R, '#e3dfd7'); slab(p, '#cbc5bb');
      p.shade(0, 0, p.W, H * .12, 'rgba(40,35,30,.10)');
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw;
        if (b % 2 === 0) glass(p, R, x0 + bw * .14, H * .14, bw * .72, H * .76, { p: .48, mullion: true, frame: '#3f4349' });
        else { glass(p, R, x0 + bw * .3, H * .24, bw * .4, H * .42, { grille: true, p: .35 }); sill(p, x0 + bw * .28, H * .66, bw * .44, H * .04); }
        streak(p, R, x0 + bw * R(), H * .72, H * .2);
      }
    },
    // older blocks: sliding windows, louvred bathroom vents, drain pipes and clothes drying on the grilles
    res3(p, R) {
      const { bw, H } = p; wall(p, R, '#ddd8ce'); slab(p, '#c4bdb1');
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw, vent = R() < .35;
        if (vent) { p.rect(x0 + bw * .38, H * .22, bw * .24, H * .18, { c: '#5c5f63', r: .6 }); for (let k = 1; k < 4; k++) p.rect(x0 + bw * .38, H * (.22 + k * .045), bw * .24, 1, { c: '#b9bcbf', r: .6 }); R(); R(); R(); R(); R(); R(); R(); }
        else {
          glass(p, R, x0 + bw * .12, H * .26, bw * .76, H * .38, { grille: true, grilleCol: '#cfd2cf', p: .45 });
          p.rect(x0 + bw * .12, H * .44, bw * .76, Math.max(1, H * .02), { c: '#5a5d62', r: .5 });
        }
        const clothes = R() < .22; for (let k = 0; k < 4; k++) { const cc = ['#c8372d', '#2f6db3', '#f0c23c', '#3d8a5a', '#e8e4dc', '#8a4fa0'][Math.floor(R() * 6)]; if (clothes) p.rect(x0 + bw * (.18 + k * .17), H * .5, bw * .12, H * .16, { c: cc, n: shadeHex(cc.length === 7 ? cc : '#888888', .3), r: .9 }); }
        if (b % 3 === 0) p.rect(x0 + 1, 0, Math.max(2, bw * .03), H, { c: '#5f6166', r: .5, m: .3 });
        streak(p, R, x0 + bw * R(), H * .66, H * .34); streak(p, R, x0 + bw * R(), 0, H * .5);
      }
    },
    // old town houses: pilasters, a cornice and arched windows with painted wooden shutters
    old1(p, R) {
      const { bw, H, g } = p; wall(p, R, '#e6e0d3');
      p.rect(0, 0, p.W, H * .11, { c: '#f7f3ea', r: .85 }); p.shade(0, H * .11, p.W, H * .03, 'rgba(50,40,30,.16)');
      p.rect(0, H * .93, p.W, H * .07, { c: '#ddd5c6', r: .9 });
      const SH = ['#3f6b4f', '#3b5d7a', '#6b4a32', '#7a3b33'];
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw, sc = SH[Math.floor(R() * 4)], open = R() < .55;
        p.rect(x0, H * .11, bw * .07, H * .82, { c: '#f8f5ee', r: .85 }); p.shade(x0 + bw * .07, H * .11, 2, H * .82, 'rgba(40,30,20,.1)');
        const wx = x0 + bw * .3, ww = bw * .4, wy = H * .34, wh = H * .44;
        // the arch over the window
        g.fillStyle = p.col({ c: '#e3dccd', r: .85 }); g.beginPath(); g.arc(wx + ww / 2, wy, ww / 2 + 3, Math.PI, 0); g.fill();
        g.fillStyle = p.col({ c: '#2b2d31', n: '#15161a', r: .3 }); g.beginPath(); g.arc(wx + ww / 2, wy, ww / 2, Math.PI, 0); g.fill();
        glass(p, R, wx, wy, ww, wh, { p: .38, frame: '#3a332c' });
        if (open) { p.rect(wx - ww * .42, wy, ww * .4, wh, { c: sc, r: .7 }); p.rect(wx + ww * 1.02, wy, ww * .4, wh, { c: sc, r: .7 }); }
        else { p.rect(wx, wy, ww, wh, { c: sc, r: .7 }); p.rect(wx + ww / 2 - .5, wy, 1, wh, { c: '#1d1f22', r: .7 }); }
        for (let k = 1; k < 7; k++) p.shade(open ? wx - ww * .42 : wx, wy + (wh * k) / 7, open ? ww * 1.84 : ww, 1, 'rgba(0,0,0,.2)');
        sill(p, wx - 3, wy + wh, ww + 6, H * .04);
        streak(p, R, wx + ww * R(), wy + wh + H * .05, H * .2);
      }
    },
    // ground-floor shops: signboards over rolling shutters, open shops lit from inside
    shop1(p, R) {
      const { bw, H } = p; wall(p, R, '#e6e0d5');
      const BOARD = ['#c8372d', '#f0b429', '#2f6db3', '#2f8a5a', '#e8742a', '#f4f1ea', '#7a3fa0', '#1f8a9a'];
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw, bc = BOARD[Math.floor(R() * BOARD.length)], state = R(), glow = R() < .7, txt = R() < .5 ? '#ffffff' : '#1d1d1f';
        p.rect(x0, 0, bw * .07, H, { c: '#ece6db', r: .9 });
        const bx = x0 + bw * .07, bwid = bw * .93;
        p.rect(bx, H * .04, bwid, H * .24, { c: bc, n: shadeHex(bc, .55), e: glow ? shadeHex(bc, .85) : null, r: .5, m: .1 });
        for (let k = 0, xx = bx + bwid * .1; k < 3; k++) { const w = bwid * (.12 + R() * .16); if (xx + w < bx + bwid * .92) p.rect(xx, H * (.11 + R() * .02), w, H * .09, { c: txt, n: txt === '#ffffff' ? '#e8e8e8' : '#111', e: glow && txt === '#ffffff' ? '#ffffff' : null, r: .5 }); xx += w + bwid * .06; }
        const sy = H * .3, sh = H * .62;
        const interior = { c: '#8a7a64', n: '#6e5e48', e: '#ffd9a0', r: .8 }, shelf = ['#c84a3a', '#e0b040', '#4a78b0', '#5a9a5a', '#e8e0d0'];
        if (state < .3) { p.rect(bx, sy, bwid, sh, { c: '#a3a6aa', n: '#8a8d92', r: .45, m: .5 }); for (let k = 1; k < 14; k++) p.rect(bx, sy + (sh * k) / 14, bwid, 1, { c: '#7f8287', r: .45, m: .5 }); R(); R(); R(); }
        else {
          const open = state < .6 ? .45 : 0, iy = sy + sh * open;
          p.rect(bx, iy, bwid, sh * (1 - open), interior);
          for (let k = 0; k < 3; k++) { const sc = shelf[Math.floor(R() * 5)]; p.rect(bx + bwid * .1, iy + sh * (1 - open) * (.15 + k * .25), bwid * .8, sh * .06, { c: sc, n: shadeHex(sc.length === 7 ? sc : '#888888', .7), e: shadeHex(sc, .8), r: .8 }); }
          p.rect(bx + bwid * .15, sy + sh * .82, bwid * .7, sh * .18, { c: '#5a4a3a', n: '#3e3226', e: '#6b5030', r: .8 });
          if (open) { p.rect(bx, sy, bwid, sh * open, { c: '#a3a6aa', n: '#8a8d92', r: .45, m: .5 }); for (let k = 1; k < 6; k++) p.rect(bx, sy + (sh * open * k) / 6, bwid, 1, { c: '#7f8287', r: .45, m: .5 }); }
        }
        p.rect(x0, H * .92, bw, H * .08, { c: '#c2b9ab', r: .9 });
      }
    },
    // glass storefronts: cafes and showrooms
    shop2(p, R) {
      const { bw, H } = p; wall(p, R, '#e9e6df');
      for (let b = 0; b < 8; b += 2) {
        const x0 = b * bw, logo = ['#ffffff', '#f0b429', '#e8432a', '#5ab0e8'][Math.floor(R() * 4)], cool = R() < .5;
        p.rect(x0, H * .02, bw * 2, H * .2, { c: '#25272c', r: .5, m: .2 });
        p.rect(x0 + bw * (.5 + R() * .4), H * .07, bw * .7, H * .1, { c: logo, e: logo, r: .5 });
        p.vgrad(x0 + bw * .06, H * .24, bw * 1.88, H * .68, '#b8c9d4', '#5f7280', { c: '#8fa3b0', n: cool ? '#8593a8' : '#9a8668', e: cool ? '#dce8ff' : '#ffe1b0', r: .1, m: .5 });
        p.rect(x0 + bw * .06, H * .78, bw * 1.88, H * .14, { c: '#d8d2c8', n: '#b8aa98', e: cool ? '#9aa8c0' : '#b09070', r: .7 });
        for (const k of [0, .66, 1.33, 1.94]) p.rect(x0 + bw * k, H * .22, Math.max(2, bw * .05), H * .72, { c: '#2d3035', r: .4, m: .7 });
        p.rect(x0 + bw * 1.1, H * .4, bw * .5, H * .52, { c: '#3a3e44', n: '#2a2c30', e: cool ? '#aab8d0' : '#c8a070', r: .3, m: .5 });
        p.rect(x0, H * .94, bw * 2, H * .06, { c: '#bdb5a8', r: .9 });
      }
    },
    // offices: concrete bands and a continuous ribbon of glass
    off1(p, R) {
      const { bw, H } = p;
      p.rect(0, 0, p.W, p.H, { c: '#e8e6e1', r: .85 });
      for (let k = 0; k < 120; k++) { const x = R() * p.W, y = R() * p.H * .4; p.shade(x + 0, H * .6 + y, 2, 2, 'rgba(0,0,0,.04)'); }
      let run = 0;
      for (let b = 0; b < 24; b++) {
        if (run <= 0) run = 2 + Math.floor(R() * 6);
        const lit = (b + Math.floor(R() * 2)) % 7 < 3; run--;
        const x = (b * p.W) / 24, sky = R();
        p.vgrad(x, H * .08, p.W / 24, H * .5, `rgb(${150 + sky * 30 | 0},${170 + sky * 25 | 0},${190 + sky * 20 | 0})`, '#52687a', { c: '#72879a', n: lit ? '#8190a8' : '#151b26', e: lit ? '#e6eeff' : null, r: .08, m: .6 });
        p.rect(x, H * .08, Math.max(1, bw * .025), H * .5, { c: '#c9ced3', r: .35, m: .8 });
      }
      p.shade(0, H * .58, p.W, 3, 'rgba(0,0,0,.18)');
    },
    // offices: precast panels with deep punched windows
    off2(p, R) {
      const { bw, H } = p; wall(p, R, '#d9d5cc');
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw;
        p.rect(x0, 0, 1, H, { c: '#b9b4aa', r: .9 }); p.rect(0, H * .5, p.W, 1, { c: '#c8c3b9', r: .9 });
        const wx = x0 + bw * .2, wy = H * .2, ww = bw * .6, wh = H * .56;
        glass(p, R, wx, wy, ww, wh, { p: .5, fw: 1, frame: '#3c4046', mullion: true });
        p.shade(wx, wy, ww, wh * .14, 'rgba(0,0,0,.3)'); p.shade(wx, wy, ww * .06, wh, 'rgba(0,0,0,.25)');
      }
    },
    glass1: (p, R) => curtain(p, R, { base: [60, 105, 112], mull: '#aebdc2', spand: '#24434a', litP: .26 }),
    glass2: (p, R) => curtain(p, R, { base: [112, 92, 66], mull: '#c9b48a', spand: '#3c2f22', litP: .24 }),
    glass3: (p, R) => curtain(p, R, { base: [62, 76, 94], mull: '#d2d6da', spand: '#1a2028', litP: .28, fins: true }),
    // tower lobbies: double-height glass, stone columns, warm light inside
    lobby(p, R) {
      const { bw, H } = p;
      p.rect(0, 0, p.W, p.H, { c: '#d5ccbe', r: .6 });
      p.vgrad(0, H * .06, p.W, H * .86, '#c2d0d8', '#56697a', { c: '#8fa3b0', n: '#8b7a5e', e: '#ffdcaa', r: .08, m: .5 });
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw; R();
        p.rect(x0 + bw * .45, H * .06, bw * .1, H * .86, { c: '#2f3237', r: .35, m: .7 });
        if (b % 2 === 0) p.rect(x0, H * .02, bw * .14, H * .96, { c: '#d9d0c2', n: '#b9ae9c', e: '#2a2418', r: .55 });
      }
      p.rect(0, H * .5, p.W, 2, { c: '#2f3237', r: .35, m: .7 });
      p.rect(0, H * .92, p.W, H * .08, { c: '#c4bbad', r: .8 });
    },
    // sheds: ribbed metal cladding, a clerestory strip and roller doors
    ind1(p, R) {
      const { bw, H } = p;
      for (let x = 0; x < p.W; x += 4) p.rect(x, 0, 2, H, { c: x % 8 ? '#cfd3d6' : '#b9bec2', r: .45, m: .55 });
      for (let x = 2; x < p.W; x += 4) p.rect(x, 0, 2, H, { c: '#c2c7cb', r: .45, m: .55 });
      for (let k = 0; k < 24; k++) { const x = R() * p.W; streak(p, R, x, H * .3, H * .5); }
      for (let b = 0; b < 8; b++) { const lit = R() < .4; p.rect(b * bw + bw * .06, H * .08, bw * .88, H * .14, { c: '#6f8190', n: lit ? '#807058' : '#1a1d24', e: lit ? '#ffe0a8' : null, r: .15, m: .5 }); }
      for (const d of [1, 5]) { p.rect(d * bw + bw * .1, H * .4, bw * 1.6, H * .6, { c: '#8e9297', r: .45, m: .6 }); for (let k = 1; k < 12; k++) p.rect(d * bw + bw * .1, H * (.4 + k * .05), bw * 1.6, 1, { c: '#6e7277', r: .45, m: .6 }); }
      p.rect(3.6 * bw, H * .56, bw * .45, H * .44, { c: '#4a4f55', r: .5, m: .4 });
    },
    // small houses: a window with a sunshade over it, the odd wooden door, a plinth
    house1(p, R) {
      const { bw, H } = p; wall(p, R, '#e4dfd6');
      p.rect(0, H * .88, p.W, H * .12, { c: '#bdb4a6', r: .9 });
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw, door = R() < .22;
        if (door) { p.rect(x0 + bw * .3, H * .3, bw * .4, H * .58, { c: '#7a5234', n: '#5a3c26', r: .7 }); p.rect(x0 + bw * .34, H * .36, bw * .14, H * .2, { c: '#6a4529', r: .7 }); p.rect(x0 + bw * .52, H * .36, bw * .14, H * .2, { c: '#6a4529', r: .7 }); R(); R(); R(); R(); R(); R(); }
        else glass(p, R, x0 + bw * .26, H * .3, bw * .48, H * .4, { grille: true, grilleCol: '#3a3c3f', frame: '#6e4d33', p: .45 });
        p.rect(x0 + bw * .18, H * .2, bw * .64, H * .05, { c: '#e6e0d4', r: .85 }); p.shade(x0 + bw * .18, H * .25, bw * .64, H * .05, 'rgba(40,30,20,.16)');
      }
    },
    // rooftop plant rooms: louvres
    crown(p) {
      const { H } = p;
      for (let y = 0; y < H; y += 4) p.rect(0, y, p.W, 2, { c: y % 8 ? '#a9aeb3' : '#8b9095', r: .5, m: .6 });
      for (let x = 0; x < p.W; x += p.bw) p.rect(x, 0, 2, H, { c: '#6f7479', r: .5, m: .6 });
    },
    // ground-floor parking under flats: shade, columns, a parked car or scooter, a tube light
    stilt(p, R) {
      const { bw, H } = p;
      p.rect(0, 0, p.W, H, { c: '#3b3c40', n: '#26272b', r: .9 });
      p.rect(0, H * .06, p.W, H * .04, { c: '#8b8d92', n: '#56585c', e: '#5a6070', r: .8 });
      for (let b = 0; b < 8; b++) {
        const x0 = b * bw, car = R(), cc = ['#c8372d', '#e8e4dc', '#2f6db3', '#40444a', '#b8bcc0'][Math.floor(R() * 5)];
        p.rect(x0, 0, bw * .12, H, { c: '#e8e4dc', r: .9 });
        p.rect(x0 + bw * .4, H * .09, bw * .3, Math.max(1, H * .02), { c: '#fafafa', n: '#cfd6e0', e: '#eef4ff', r: .5 });
        if (car < .55) { p.rect(x0 + bw * .2, H * .62, bw * .66, H * .26, { c: cc, n: shadeHex(cc, .45), r: .4, m: .3 }); p.rect(x0 + bw * .3, H * .5, bw * .44, H * .14, { c: '#2b3036', r: .3, m: .3 }); }
        else if (car < .8) p.rect(x0 + bw * .4, H * .66, bw * .2, H * .22, { c: cc, n: shadeHex(cc, .45), r: .5 });
        p.rect(x0, H * .9, bw, H * .1, { c: '#6a6b70', n: '#46474b', r: .9 });
      }
    },
  };
  // curtain walls: panels that each catch the sky a little differently, mullions, dark spandrels at the slab
  function curtain(p, R, o) {
    const { bw, H } = p, n = 16;
    let run = 0, on = false, warm = false;
    for (let k = 0; k < n; k++) {
      if (run <= 0) { on = R() < o.litP; warm = R() < .3; run = 2 + Math.floor(R() * 6); } else { R(); R(); }
      run--;
      const x = (k * p.W) / n, w = p.W / n, t = .86 + R() * .28, [r, g, b] = o.base.map(v => Math.min(255, v * t)), sky = R();
      const top = `rgb(${Math.min(255, r + 70 + sky * 40) | 0},${Math.min(255, g + 70 + sky * 40) | 0},${Math.min(255, b + 70 + sky * 45) | 0})`, bot = `rgb(${r * .7 | 0},${g * .7 | 0},${b * .7 | 0})`;
      // by night: lit floors in runs of panels, the rest dark glass with a faint glow from inside
      const litE = warm ? '#a08a64' : '#7c879e';
      p.vgrad(x, 0, w, H * .8, top, bot, { c: `rgb(${r | 0},${g | 0},${b | 0})`, n: on ? (warm ? '#6a5a44' : '#4d5668') : `rgb(${r * .5 | 0},${g * .5 | 0},${b * .56 | 0})`, e: on ? litE : `rgb(${r * .16 | 0},${g * .17 | 0},${b * .2 | 0})`, r: .06, m: .55 });
      if (on) p.rect(x, H * .04, w, Math.max(1, H * .03), { c: top, n: '#c8d0e0', e: warm ? '#d8c49c' : '#b8c4dc', r: .06, m: .55 });
    }
    p.rect(0, H * .8, p.W, H * .2, { c: o.spand, n: o.spand, r: .15, m: .5 });
    p.rect(0, H * .8, p.W, Math.max(1, H * .02), { c: o.mull, r: .3, m: .85 });
    for (let k = 0; k <= n; k++) p.rect((k * p.W) / n - 1, 0, Math.max(2, bw * .02), H, { c: o.mull, r: .3, m: .85 });
    if (o.fins) for (let k = 0; k <= 8; k++) p.rect(k * bw - 2, 0, Math.max(3, bw * .05), H, { c: '#e4e7ea', r: .25, m: .9 });
  }
  const ATLAS = {};
  function atlas(THREE, mode, W, aniso) {
    const key = mode + W;
    if (ATLAS[key]) return ATLAS[key];
    const H = W * 2, BH = Math.floor(H / NB);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = mode === 'emis' ? '#000' : mode === 'orm' ? orm(.9, 0) : '#d8d4cc'; g.fillRect(0, 0, W, H);
    BANDS.forEach((name, i) => {
      g.save(); g.translate(0, H - (i + 1) * BH); g.beginPath(); g.rect(0, 0, W, BH); g.clip();
      PAINT[name](painter(g, mode, W, BH), seeded(1013 + i * 7919));
      g.restore();
    });
    const t = new THREE.CanvasTexture(cv);
    if (mode !== 'orm') t.encoding = THREE.sRGBEncoding;
    t.wrapS = THREE.RepeatWrapping; t.anisotropy = aniso;
    return (ATLAS[key] = t);
  }
  // v range of each band (texture v runs bottom to top); a hair inside the band so filtering stays in it
  function bandV(W) {
    const H = W * 2, BH = Math.floor(H / NB), out = {};
    BANDS.forEach((n, i) => { out[n] = [(i * BH + 1.5) / H, ((i + 1) * BH - 1.5) / H]; });
    return out;
  }
  CITY.atlas = atlas;

  // ------------------------------------------------------------------------------------------
  // geometry: flat arrays of position, normal, uv and colour, turned into one BufferGeometry per mesh
  // ------------------------------------------------------------------------------------------
  function Geo(V) { this.p = []; this.n = []; this.u = []; this.c = []; this.V = V; this.su = .5; this.sv = (V.solid[0] + V.solid[1]) / 2; }
  Geo.prototype.v = function (x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); };
  Geo.prototype.tri = function (a, b, c, col) {          // a flat solid-coloured triangle, a b c anticlockwise from outside
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    for (const q of [a, b, c]) this.v(q[0], q[1], q[2], nx, ny, nz, this.su, this.sv, col);
  };
  Geo.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  // a wall from (ax, az) to (bx, bz), facing away from (cx, cz); band gives the storey's texture, u0..u1 its bays
  Geo.prototype.wall = function (ax, az, bx, bz, y0, y1, band, u0, u1, col, colB, cx, cz, na, nb) {
    let nx = bz - az, nz = -(bx - ax); const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
    if (((ax + bx) / 2 - cx) * nx + ((az + bz) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; }
    if ((bx - ax) * nz + (bz - az) * -nx < 0) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; if (na) [na, nb] = [nb, na]; }
    const [v0, v1] = band ? this.V[band] : [this.sv, this.sv], U0 = band ? u0 : this.su, U1 = band ? u1 : this.su;
    const A = na || [nx, 0, nz], Bn = nb || [nx, 0, nz];
    this.v(ax, y0, az, A[0], A[1], A[2], U0, v0, colB); this.v(bx, y0, bz, Bn[0], Bn[1], Bn[2], U1, v0, colB); this.v(bx, y1, bz, Bn[0], Bn[1], Bn[2], U1, v1, col);
    this.v(ax, y0, az, A[0], A[1], A[2], U0, v0, colB); this.v(bx, y1, bz, Bn[0], Bn[1], Bn[2], U1, v1, col); this.v(ax, y1, az, A[0], A[1], A[2], U0, v1, col);
  };
  // a flat convex polygon facing up (roofs, terraces, lawns)
  Geo.prototype.flat = function (poly, y, col) {
    const [cx, cz] = centroid(poly);
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      const cr = (a[0] - cx) * (b[1] - cz) - (a[1] - cz) * (b[0] - cx);
      if (cr < 0) { this.v(cx, y, cz, 0, 1, 0, this.su, this.sv, col); this.v(a[0], y, a[1], 0, 1, 0, this.su, this.sv, col); this.v(b[0], y, b[1], 0, 1, 0, this.su, this.sv, col); }
      else { this.v(cx, y, cz, 0, 1, 0, this.su, this.sv, col); this.v(b[0], y, b[1], 0, 1, 0, this.su, this.sv, col); this.v(a[0], y, a[1], 0, 1, 0, this.su, this.sv, col); }
    }
  };
  // a solid-coloured box (slabs, parapets, tanks seen from afar, plant, fins); ry turns it about its centre
  Geo.prototype.box = function (x, y, z, w, h, d, col, ry = 0, bottom = false) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c];
    const pts = [P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2)];
    for (let k = 0; k < 4; k++) { const a = pts[k], b = pts[(k + 1) % 4]; this.wall(a[0], a[1], b[0], b[1], y, y + h, null, 0, 0, col, col, x, z); }
    this.flat(pts, y + h, col);
    if (bottom) this.flat(pts.slice().reverse(), y, col);
  };
  // an upright cylinder with smooth sides (water tanks, round towers when band is given)
  Geo.prototype.cyl = function (x, y, z, r, h, seg, col, top = true, band = null, u0 = 0) {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const ax = x + Math.cos(a0) * r, az = z + Math.sin(a0) * r, bx = x + Math.cos(a1) * r, bz = z + Math.sin(a1) * r;
      const per = band ? (2 * Math.PI * r) / seg / (8 * BW) : 0;
      this.wall(ax, az, bx, bz, y, y + h, band, u0 + k * per, u0 + (k + 1) * per, col, col, x, z, [Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)]);
    }
    if (top) this.flat(circle(x, z, r, seg), y + h, col);
  };
  // a pitched roof over a w x d box top at height y, ridge along the longer side
  Geo.prototype.gable = function (x, y, z, w, d, rh, roof, wallCol, ov = .25) {
    const alongX = w >= d, hw = w / 2 + ov, hd = d / 2 + ov;
    if (alongX) {
      const e = rh * ov / (d / 2);                      // the eaves hang below the top of the wall
      const A = [x - hw, y - e, z - hd], B2 = [x + hw, y - e, z - hd], C = [x + hw, y + rh, z], D = [x - hw, y + rh, z], E = [x + hw, y - e, z + hd], F = [x - hw, y - e, z + hd];
      this.quad(A, D, C, B2, roof); this.quad(F, E, C, D, roof);
      this.tri([x - w / 2, y, z + d / 2], [x - w / 2, y + rh, z], [x - w / 2, y, z - d / 2], wallCol);
      this.tri([x + w / 2, y, z - d / 2], [x + w / 2, y + rh, z], [x + w / 2, y, z + d / 2], wallCol);
    } else {
      const e = rh * ov / (w / 2);
      const A = [x - hw, y - e, z + hd], B2 = [x - hw, y - e, z - hd], C = [x, y + rh, z - hd], D = [x, y + rh, z + hd], E = [x + hw, y - e, z - hd], F = [x + hw, y - e, z + hd];
      this.quad(A, D, C, B2, roof); this.quad(E, C, D, F, roof);
      this.tri([x - w / 2, y, z - d / 2], [x, y + rh, z - d / 2], [x + w / 2, y, z - d / 2], wallCol);
      this.tri([x + w / 2, y, z + d / 2], [x, y + rh, z + d / 2], [x - w / 2, y, z + d / 2], wallCol);
    }
  };
  // a four-sided spire or temple tower
  Geo.prototype.pyramid = function (x, y, z, w, h, col) {
    const t = [x, y + h, z], a = [x - w / 2, y, z - w / 2], b = [x + w / 2, y, z - w / 2], c = [x + w / 2, y, z + w / 2], d = [x - w / 2, y, z + w / 2];
    this.tri(a, t, b, col); this.tri(b, t, c, col); this.tri(c, t, d, col); this.tri(d, t, a, col);
  };
  // one storey all round a convex footprint; each storey starts at its own bay so lit windows never line up
  Geo.prototype.storey = function (poly, y, band, col, R, ao) {
    if (!TINTED.has(band)) col = WHITE;
    const h = FH[band], [cx, cz] = centroid(poly), colB = ao ? col.map(v => v * .58) : col;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const bays = Math.max(1, Math.round(len / BW)), s = Math.floor(R() * 8) / 8;
      this.wall(a[0], a[1], b[0], b[1], y, y + h, band, s, s + bays / 8, col, colB, cx, cz);
    }
    return y + h;
  };
  // a low wall round a roof or a plot
  Geo.prototype.parapet = function (poly, y, h, t, col) {
    const [cx, cz] = centroid(poly);
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let nx = b[1] - a[1], nz = -(b[0] - a[0]); const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
      if (((a[0] + b[0]) / 2 - cx) * nx + ((a[1] + b[1]) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; }
      this.box((a[0] + b[0]) / 2 - nx * t / 2, y, (a[1] + b[1]) / 2 - nz * t / 2, len + t, h, t, col, Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
    }
  };
  Geo.prototype.build = function (THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  };
  Geo.prototype.empty = function () { return this.p.length === 0; };

  function centroid(poly) { let x = 0, z = 0; for (const p of poly) { x += p[0]; z += p[1]; } return [x / poly.length, z / poly.length]; }
  function rect(x, z, w, d) { return [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]; }
  function circle(x, z, r, n) { const out = []; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return out; }
  function octagon(x, z, w, d, c) { const hw = w / 2, hd = d / 2; return [[x - hw + c, z - hd], [x + hw - c, z - hd], [x + hw, z - hd + c], [x + hw, z + hd - c], [x + hw - c, z + hd], [x - hw + c, z + hd], [x - hw, z + hd - c], [x - hw, z - hd + c]]; }
  function shrink(poly, k) { const [cx, cz] = centroid(poly); return poly.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]); }
  const rgb = hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const pick = (R, list) => list[Math.floor(R() * list.length) % list.length];

  // ------------------------------------------------------------------------------------------
  // palettes
  // ------------------------------------------------------------------------------------------
  const PASTEL = [0xf3d9a8, 0xf0b48e, 0xbcd8b0, 0xf2d37a, 0xee9f8c, 0xaecbe8, 0xcdbde8, 0xfaf6ee, 0xdcd8d0, 0xe8a070, 0xb0dede, 0xf2c4cc, 0xfaf6ee, 0xf3d9a8].map(rgb);
  const OLDC = [0xf0c060, 0x9fc0ee, 0xf2a9b6, 0xf8f0dc, 0xc4e0a8, 0xf09a60, 0x96d4cc, 0xe0785a].map(rgb);
  const OFFC = [0xf3f1ec, 0xe8e2d6, 0xdadcde, 0xf0e6d4].map(rgb);
  const INDC = [0xdde3e8, 0xcdd9e6, 0xeae3d1, 0xc7d3cc, 0xe6e6e6].map(rgb);
  const ROOFF = [0xb0aba2, 0xa29e95, 0xbdb7ab, 0x97938b, 0xc7c1b5].map(rgb);
  const TILE = [0xa4472d, 0x934029, 0xb8593b, 0x7a4a38, 0x61666c, 0x8c6a4a].map(rgb);
  const TANK = rgb(0x1f2124), TANK2 = rgb(0x2b5c8a), DARK = rgb(0x3a3d42), STEEL = rgb(0x9aa0a6), CONC = rgb(0xcfcac1), RAIL = rgb(0x4a4e54);

  // ------------------------------------------------------------------------------------------
  // rooftops
  // ------------------------------------------------------------------------------------------
  function roofTop(G, poly, y, R, o = {}) {
    const [cx, cz] = centroid(poly), rc = o.roof || pick(R, ROOFF);
    G.flat(poly, y, rc);
    G.parapet(poly, y, o.par ?? .4, .16, o.parCol || mix(rc, WHITE, .35));
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs);
    if (o.tanks !== 0) {                                  // black water tanks, the mark of every Indian rooftop
      const n = o.tanks ?? 1 + Math.floor(R() * Math.min(5, w * d / 14));
      for (let k = 0; k < n; k++) { const tx = cx + (R() - .5) * w * .6, tz = cz + (R() - .5) * d * .6, r = .42 + R() * .14; G.box(tx, y, tz, r * 2.2, .16, r * 2.2, CONC); G.cyl(tx, y + .16, tz, r, .8 + R() * .3, 10, R() < .85 ? TANK : TANK2); }
    }
    if (o.mumty !== false && w > 4 && d > 4) { const mx = cx + (R() - .5) * w * .3, mz = cz + (R() - .5) * d * .3, mc = o.wallCol || CONC; G.box(mx, y, mz, 2.2, 1.7, 2.2, mc); G.box(mx, y + 1.7, mz, 2.5, .14, 2.5, mix(mc, DARK, .25)); }
    if (o.solar && w > 5) for (let k = 0; k < 3; k++) { const px = cx - w * .25 + k * 1.2, pz = cz + d * .2; G.box(px, y + .3, pz, 1, .06, 1.6, rgb(0x27405e), 0); G.box(px, y, pz + .6, .08, .3, .08, STEEL); }
    if (o.plant) for (let k = 0; k < o.plant; k++) G.box(cx + (R() - .5) * w * .55, y, cz + (R() - .5) * d * .55, 1.4 + R(), .9 + R() * .5, 1 + R() * .6, mix(STEEL, WHITE, .3 * R()));
  }

  // ------------------------------------------------------------------------------------------
  // buildings. Each returns its height and, for the tall ones, where the red aviation light goes
  // ------------------------------------------------------------------------------------------
  const B = {};
  // glass towers: a lobby, a curtain wall that may step back, and a crown
  B.tower = (G, L, R, o) => {
    const band = pick(R, ['glass1', 'glass2', 'glass3', 'glass1', 'glass3']), s = Math.min(L.w, L.d) * (.62 + R() * .18), shape = o.shape || pick(R, ['box', 'octa', 'round', 'box', 'step']);
    let poly = shape === 'round' ? circle(L.x, L.z, s / 2, 22) : shape === 'octa' ? octagon(L.x, L.z, s, s * (.85 + R() * .3), s * .2) : rect(L.x, L.z, s, s * (.8 + R() * .4));
    const floors = o.floors, cc = mix(rgb(0xd8d2c6), WHITE, .3);
    let y = G.storey(poly, 0, 'lobby', WHITE, R, true);
    G.parapet(shrink(poly, 1.06), y - .1, .22, .5, cc);           // canopy line over the lobby
    const steps = shape === 'step' ? [Math.floor(floors * .45), Math.floor(floors * .75)] : (floors > 18 && R() < .5 ? [Math.floor(floors * .7)] : []);
    for (let f = 0; f < floors; f++) {
      if (steps.includes(f)) { G.flat(poly, y, mix(rgb(0xa8a49c), WHITE, .2)); G.parapet(poly, y, .5, .12, rgb(0xcfd3d6)); poly = shrink(poly, .8); }
      y = G.storey(poly, y, band, WHITE, R, false);
      if (f % 6 === 5 && shape !== 'round') G.parapet(shrink(poly, 1.012), y - .09, .12, .06, rgb(0xc9ced2));
    }
    // the crown: plant room louvres, then a spire, fins or a helipad
    const crown = pick(R, ['louvre', 'fins', 'heli', 'louvre']);
    const cp = shrink(poly, crown === 'louvre' ? .9 : 1);
    if (crown !== 'fins') { y = G.storey(cp, y, 'crown', WHITE, R, false); }
    roofTop(G, cp, y, R, { tanks: 0, mumty: false, plant: crown === 'heli' ? 0 : 2, par: crown === 'fins' ? 2.2 : .5, parCol: rgb(0xd7dbde) });
    let top = y + (crown === 'fins' ? 2.2 : .5);
    if (crown === 'heli') { const [cx, cz] = centroid(cp); G.cyl(cx, y, cz, s * .32, .06, 20, rgb(0x2f3237)); G.cyl(cx, y, cz, s * .27, .08, 20, rgb(0xe8b830)); G.cyl(cx, y, cz, s * .23, .1, 20, rgb(0x2f3237)); }
    if (floors > 20 && R() < .6) { const [cx, cz] = centroid(cp), sh = 4 + R() * 7; G.cyl(cx, top, cz, .12, sh, 6, rgb(0xd7dbde)); top += sh; }
    return { top, beacon: centroid(cp).concat(top + .3) };
  };
  // a shopping podium with a tower of flats or offices on it
  B.podium = (G, L, R, o) => {
    const pw = L.w * .92, pd = L.d * .92, pp = rect(L.x, L.z, pw, pd);
    let y = G.storey(pp, 0, 'shop2', WHITE, R, true);
    const pc = pick(R, OFFC); y = G.storey(pp, y, 'off2', pc, R, false);
    roofTop(G, pp, y, R, { tanks: 0, mumty: false, par: .5, roof: rgb(0x8fa08a) });      // a terrace garden on the podium
    const tw = pw * (.5 + R() * .12), td = pd * (.48 + R() * .12), tx = L.x + (R() - .5) * (pw - tw) * .6, tz = L.z + (R() - .5) * (pd - td) * .6;
    const tp = rect(tx, tz, tw, td), flats = R() < .55, band = flats ? pick(R, ['res1', 'res2']) : pick(R, ['glass1', 'glass3', 'off1']), tint = flats ? pick(R, PASTEL) : WHITE;
    const y0 = y;
    for (let f = 0; f < o.floors; f++) { y = G.storey(tp, y, band, tint, R, false); if (band === 'res2') balcony(G, tp, y - FH.res2, tint); }
    roofTop(G, tp, y, R, { wallCol: tint, tanks: flats ? undefined : 0, plant: flats ? 0 : 2 });
    if (y - y0 > 14) return { top: y + .4, beacon: [tx + tw * .4, tz + td * .4, y + .8] };
    return { top: y + .4 };
  };
  // balcony slabs and railings along the two long faces of a block
  function balcony(G, poly, y, tint) {
    const [cx, cz] = centroid(poly), rc = mix(tint, rgb(0x5a5e64), .65), sc = mix(tint, WHITE, .5);
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const alongX = (x1 - x0) >= (z1 - z0), len = alongX ? x1 - x0 : z1 - z0;
    for (const sgn of [-1, 1]) {
      if (alongX) { const z = sgn < 0 ? z0 - .35 : z1 + .35; G.box(cx, y, z, len - .3, .12, .7, sc); G.box(cx, y + .12, z + sgn * .33, len - .3, .5, .05, rc); }
      else { const x = sgn < 0 ? x0 - .35 : x1 + .35; G.box(x, y, cz, .7, .12, len - .3, sc); G.box(x + sgn * .33, y + .12, cz, .05, .5, len - .3, rc); }
    }
  }
  // a block of flats: parking under stilts, six to twelve floors, balconies, tanks on the roof
  B.flats = (G, L, R, o) => {
    const poly = rect(L.x, L.z, L.w, L.d), tint = pick(R, PASTEL), band = pick(R, ['res1', 'res2', 'res3', 'res2', 'res1']);
    let y = G.storey(poly, 0, R() < .7 ? 'stilt' : 'shop1', tint, R, true);
    const floors = o.floors;
    for (let f = 0; f < floors; f++) {
      y = G.storey(poly, y, band, tint, R, false);
      if (band === 'res2') balcony(G, poly, y - FH.res2, tint);
      else if (f % 2 === 1) G.parapet(shrink(poly, 1.02), y - .08, .1, .06, mix(tint, WHITE, .45));   // floor bands
    }
    roofTop(G, poly, y, R, { wallCol: tint, solar: R() < .3 });
    return { top: y + 1.8, beacon: y > 16 ? [L.x + L.w * .4, L.z + L.d * .4, y + .6] : null };
  };
  // the old town: narrow houses shoulder to shoulder, shops below, a mix of flat and tin roofs
  B.oldRow = (G, L, R, o) => {
    const alongX = L.w >= L.d, n = Math.max(1, Math.round((alongX ? L.w : L.d) / (3.6 + R() * 1.6)));
    let top = 0;
    for (let k = 0; k < n; k++) {
      const f = (k + .5) / n - .5, segL = (alongX ? L.w : L.d) / n;
      const x = alongX ? L.x + f * L.w : L.x, z = alongX ? L.z : L.z + f * L.d, w = alongX ? segL - .02 : L.w, d = alongX ? L.d : segL - .02;
      const poly = rect(x, z, w, d), tint = pick(R, OLDC), floors = Math.max(1, Math.min(o.maxFloors || 4, 1 + Math.floor(R() * 4)));
      let y = G.storey(poly, 0, 'shop1', WHITE, R, true);
      const upper = pick(R, ['old1', 'old1', 'res3', 'res1']);
      for (let i = 0; i < floors; i++) y = G.storey(poly, y, upper, tint, R, false);
      // an awning over the shops on the street side
      const ac = pick(R, [0xc8371e, 0x2f7d6a, 0xe0a020, 0x2a78b5, 0x8a4fa0, 0xe8e0d0].map(rgb));
      if (alongX) G.box(x, FH.shop1 - .25, z + (L.face || 1) * (d / 2 + .45), w - .2, .08, .9, ac); else G.box(x + (L.face || 1) * (w / 2 + .45), FH.shop1 - .25, z, .9, .08, d - .2, ac);
      if (R() < .35) G.gable(x, y, z, w, d, .9 + R() * .5, pick(R, [rgb(0x8a9096), rgb(0x9a5a3c), rgb(0x6e7378)]), tint, .2);
      else roofTop(G, poly, y, R, { wallCol: tint, tanks: R() < .6 ? 1 : 0, mumty: false, par: .5 });
      top = Math.max(top, y + 1);
    }
    return { top };
  };
  // offices: ribbon windows or punched panels, with fins, a lobby and plant on the roof
  B.office = (G, L, R, o) => {
    const poly = rect(L.x, L.z, L.w, L.d), band = pick(R, ['off1', 'off2', 'off1']), tint = band === 'off2' ? pick(R, OFFC) : WHITE;
    let y = G.storey(poly, 0, pick(R, ['lobby', 'shop2']), WHITE, R, true);
    const y0 = y;
    for (let f = 0; f < o.floors; f++) y = G.storey(poly, y, band, tint, R, false);
    const fins = R() < .6, fc = rgb(0xe9e7e2);
    if (fins) {                                             // vertical sun fins on the long faces
      const alongX = L.w >= L.d, n = Math.max(2, Math.round((alongX ? L.w : L.d) / BW));
      for (let k = 0; k <= n; k++) {
        const t = -.5 + k / n;
        if (alongX) for (const s of [-1, 1]) G.box(L.x + t * L.w, y0, L.z + s * (L.d / 2 + .18), .12, y - y0, .36, fc);
        else for (const s of [-1, 1]) G.box(L.x + s * (L.w / 2 + .18), y0, L.z + t * L.d, .36, y - y0, .12, fc);
      }
    }
    if (R() < .45) { const pp = shrink(poly, .7); G.flat(poly, y, rgb(0xa9a59d)); G.parapet(poly, y, .5, .14, rgb(0xd9dcde)); y = G.storey(pp, y, 'glass3', WHITE, R, false); roofTop(G, pp, y, R, { tanks: 0, mumty: false, plant: 1 }); }
    else roofTop(G, poly, y, R, { tanks: 0, mumty: false, plant: 3 });
    return { top: y + 1, beacon: y > 14 ? [L.x + L.w * .4, L.z + L.d * .4, y + 1.2] : null };
  };
  // a college or government building round a lawn: two or three floors, an L or a U
  B.campus = (G, L, R) => {
    const tint = pick(R, [rgb(0xf3e3c3), rgb(0xf0d9b5), rgb(0xe9e4da), rgb(0xf2cfa8)]), band = pick(R, ['old1', 'off2']), floors = 2 + Math.floor(R() * 2);
    const t = Math.min(L.w, L.d) * .3, wings = R() < .5 ? ['n', 'w'] : ['n', 'w', 'e'];
    let top = 0;
    for (const wg of wings) {
      const poly = wg === 'n' ? rect(L.x, L.z - L.d / 2 + t / 2, L.w, t) : wg === 'w' ? rect(L.x - L.w / 2 + t / 2, L.z + t / 2 + .02, t, L.d - t - .04) : rect(L.x + L.w / 2 - t / 2, L.z + t / 2 + .02, t, L.d - t - .04);
      let y = 0; for (let f = 0; f < floors; f++) y = G.storey(poly, y, band, tint, R, f === 0);
      const [cx, cz] = centroid(poly), xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
      if (R() < .5) G.gable(cx, y, cz, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 1.1, pick(R, TILE), tint, .3);
      else roofTop(G, poly, y + (wg === 'n' ? 0 : .02), R, { wallCol: tint, tanks: 1, mumty: false });
      top = Math.max(top, y + 1.2);
    }
    return { top };
  };
  // a house: one or two floors, a tiled roof or a terrace with a tank
  B.house = (G, L, R) => {
    const tint = pick(R, PASTEL), floors = R() < .55 ? 1 : 2, poly = rect(L.x, L.z, L.w, L.d);
    let y = 0; for (let f = 0; f < floors; f++) y = G.storey(poly, y, 'house1', tint, R, f === 0);
    if (R() < .6) G.gable(L.x, y, L.z, L.w, L.d, .9 + R() * .6, pick(R, TILE), tint, .3);
    else roofTop(G, poly, y, R, { wallCol: tint, tanks: 1, mumty: false, par: .35 });
    return { top: y + 1.2 };
  };
  // a shed with a saw-tooth or barrel roof
  B.shed = (G, L, R) => {
    const tint = pick(R, INDC), poly = rect(L.x, L.z, L.w, L.d);
    const y = G.storey(poly, 0, 'ind1', tint, R, true);
    const alongX = L.w >= L.d, n = Math.max(2, Math.round((alongX ? L.w : L.d) / 3)), seg = (alongX ? L.w : L.d) / n, rc = pick(R, [rgb(0xb6bcc2), rgb(0x8f9aa3), rgb(0xc9c2b2)]);
    if (R() < .6) for (let k = 0; k < n; k++) {             // saw-tooth: glass faces the north light
      const c0 = -(alongX ? L.w : L.d) / 2 + k * seg;
      if (alongX) { const a = [L.x + c0, y, L.z - L.d / 2], b = [L.x + c0 + seg, y, L.z - L.d / 2], c = [L.x + c0 + seg, y, L.z + L.d / 2], d = [L.x + c0, y, L.z + L.d / 2], t1 = [L.x + c0 + seg, y + 1.3, L.z - L.d / 2], t2 = [L.x + c0 + seg, y + 1.3, L.z + L.d / 2]; G.quad(a, d, t2, t1, rc); G.quad(b, t1, t2, c, rgb(0x55687a)); G.tri(a, t1, b, tint); G.tri(c, t2, d, tint); }
      else { const a = [L.x - L.w / 2, y, L.z + c0], b = [L.x - L.w / 2, y, L.z + c0 + seg], c = [L.x + L.w / 2, y, L.z + c0 + seg], d = [L.x + L.w / 2, y, L.z + c0], t1 = [L.x - L.w / 2, y + 1.3, L.z + c0 + seg], t2 = [L.x + L.w / 2, y + 1.3, L.z + c0 + seg]; G.quad(a, t1, t2, d, rc); G.quad(b, c, t2, t1, rgb(0x55687a)); G.tri(a, b, t1, tint); G.tri(c, d, t2, tint); }
    }
    else G.gable(L.x, y, L.z, L.w, L.d, 1.2, rc, tint, .3);
    return { top: y + 1.3 };
  };
  // a small temple in a park: plinth, shrine and a tapering tower with a flag
  B.temple = (G, x, z, R) => {
    const stone = pick(R, [rgb(0xf2e6cf), rgb(0xf4d7a8), rgb(0xf0f0ea)]), accent = rgb(0xe07a1f);
    G.box(x, 0, z, 5.2, .5, 5.2, mix(stone, DARK, .15)); G.box(x, .5, z, 4.2, .3, 4.2, stone);
    G.box(x, .8, z + 1.4, 3, 1.6, 1.4, stone); G.box(x, 2.4, z + 1.4, 3.3, .2, 1.7, mix(stone, accent, .3));
    let y = .8, w = 2.8; G.box(x, y, z - .3, w, 1.8, w, stone); y += 1.8;
    for (let k = 0; k < 4; k++) { w *= .82; G.box(x, y, z - .3, w, .55, w, k % 2 ? stone : mix(stone, accent, .25)); y += .55; }
    G.pyramid(x, y, z - .3, w, 1.6, stone); y += 1.6;
    G.cyl(x, y, z - .3, .16, .5, 8, rgb(0xd4a020)); G.box(x, y, z - .3, .05, 2.4, .05, DARK); G.tri([x, y + 2.4, z - .3], [x + 1.1, y + 2.05, z - .3], [x, y + 1.7, z - .3], accent); G.tri([x, y + 1.7, z - .3], [x + 1.1, y + 2.05, z - .3], [x, y + 2.4, z - .3], accent);
    return { top: y + 2.4 };
  };
  CITY.B = B;

  // ------------------------------------------------------------------------------------------
  // the whole city: every cell between roads gets a kind of block, chosen by how far it is from the
  // centre and from the business district
  // ------------------------------------------------------------------------------------------
  CITY.build = (THREE, o) => {
    const W = o.hi ? 1024 : 512, V = bandV(W), R = seeded(o.seed * 7 + 3);
    const mode = o.night ? 'night' : 'day';
    const mat = new THREE.MeshStandardMaterial({
      map: atlas(THREE, mode, W, o.aniso), roughnessMap: atlas(THREE, 'orm', W, o.aniso), metalnessMap: atlas(THREE, 'orm', W, o.aniso),
      roughness: 1, metalness: 1, vertexColors: true, envMapIntensity: o.night ? .9 : 1,
    });
    if (o.night) Object.assign(mat, { emissive: new THREE.Color(0xffffff), emissiveMap: atlas(THREE, 'emis', W, o.aniso), emissiveIntensity: o.glow > 1 ? 1.2 : .7 });
    const ground = new Geo(V), outer = new Geo(V), inner = [], beacons = [], trees = [], cars = [], lamps = [];
    const ex = Math.max(...o.xs.map(Math.abs)), ez = Math.max(...o.zs.map(Math.abs));
    const pave = rgb(o.night ? 0x43424c : 0x9d988e), kerb = rgb(o.night ? 0x5d5b65 : 0xb9b3a8), lawn = rgb(o.night ? 0x23402b : 0x5d8a45), soil = rgb(o.night ? 0x3a3830 : 0x8c7f66);
    const tall = o.tall / 8;
    const isInner = (x, z) => Math.abs(x) < (o.innerX || 64) && Math.abs(z) < (o.innerZ || 52);
    const cbd = o.cbd || [-55, -45];
    let temples = 0;
    const add = (fn, L, args, near) => {
      const g = near ? new Geo(V) : outer, r = fn(g, L, R, args || {});
      if (near && !g.empty()) inner.push({ g, L });
      if (r && r.beacon && r.beacon[2] > 11) beacons.push([r.beacon[0], r.beacon[2], r.beacon[1]]);
      return r;
    };
    for (let i = 1; i < o.xs.length; i++) for (let j = 1; j < o.zs.length; j++) {
      const x0 = o.xs[i - 1] + 1.8, x1 = o.xs[i] - 1.8, z0 = o.zs[j - 1] + 1.8, z1 = o.zs[j] - 1.8, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      if (o.skip(cx, cz)) continue;
      // pavement with a kerb, then the plot inside it
      ground.box(cx, 0, cz, w, .1, d, pave);
      ground.parapet(rect(cx, cz, w, d), .1, .06, .35, kerb);
      const SW = 1.1, lx = cx, lz = cz, lw = w - SW * 2, ld = d - SW * 2;
      const r = Math.max(Math.abs(cx) / ex, Math.abs(cz) / ez), dc = Math.hypot(cx - cbd[0], cz - cbd[1]) / 62, near = isInner(cx, cz);
      const low = r < .34;                              // keep the middle of the map low so the story stays in view
      let kind;
      const q = R();
      if (dc < .9 && !low && q < .25 + .55 * (1 - dc)) kind = R() < .3 ? 'podium' : 'tower';
      else if (q < .09) kind = 'park';
      else if (low) kind = q < .5 ? 'old' : q < .8 ? 'flats' : q < .92 ? 'office' : 'park';
      else if (r < .72) kind = q < .52 ? 'flats' : q < .68 ? 'office' : q < .8 ? 'old' : q < .9 ? 'campus' : 'podium';
      else kind = q < .38 ? 'houses' : q < .62 ? 'flats' : q < .82 ? 'sheds' : q < .9 ? 'campus' : 'park';
      const lot = (x, z, ww, dd, face) => ({ x, z, w: ww, d: dd, face });
      if (kind === 'park') {
        ground.box(lx, .1, lz, lw, .06, ld, lawn);
        ground.box(lx, .16, lz, lw, .02, 1.1, soil); ground.box(lx, .16, lz, 1.1, .02, ld, soil);
        if (temples < 2 && R() < .5 && lw > 9) { temples++; const tg = near ? new Geo(V) : outer; B.temple(tg, lx + lw * .22, lz - ld * .22, R); if (near) inner.push({ g: tg, L: lot(lx, lz, lw, ld) }); }
        else if (R() < .5) { ground.cyl(lx + lw * .2, .1, lz + ld * .2, Math.min(lw, ld) * .18, .08, 18, rgb(0x3d6f8f)); }
        for (let k = 0, n = 6 + Math.floor(R() * 6); k < n; k++) trees.push([lx + (R() - .5) * (lw - 1.5), lz + (R() - .5) * (ld - 1.5), .8 + R() * .7, R()]);
        continue;
      }
      // every plot but the old town has a compound wall with a gate
      if (kind !== 'old') { ground.box(lx, .1, lz, lw, .04, ld, kind === 'houses' || kind === 'campus' ? lawn : mix(pave, WHITE, .12)); }
      if (kind === 'tower') {
        const floors = Math.min(34, Math.round((10 + Math.pow(Math.max(0, 1 - dc), 1.3) * 20 + R() * 6) * tall));
        const twin = lw > 10 && ld > 10 && R() < .25;
        if (twin) { const a = add(B.tower, lot(lx - lw / 4, lz - ld / 4, lw / 2, ld / 2), { floors }, near); add(B.tower, lot(lx + lw / 4, lz + ld / 4, lw / 2, ld / 2), { floors: Math.round(floors * .8), shape: 'box' }, near); }
        else add(B.tower, lot(lx, lz, lw, ld), { floors }, near);
        for (let k = 0; k < 4; k++) trees.push([lx + (k % 2 ? 1 : -1) * (lw / 2 - .6), lz + (k < 2 ? 1 : -1) * (ld / 2 - .6), .7, R()]);
      } else if (kind === 'podium') add(B.podium, lot(lx, lz, lw, ld), { floors: Math.round((6 + R() * 10) * tall) }, near);
      else if (kind === 'flats') {
        const floors = Math.round((low ? 4 + R() * 3 : 6 + R() * 7) * Math.min(1.1, tall));
        const layout = R();
        if (layout < .4 && lw > 9) { add(B.flats, lot(lx, lz - ld * .24, lw * .8, ld * .34), { floors }, near); add(B.flats, lot(lx, lz + ld * .24, lw * .8, ld * .34), { floors: Math.max(3, floors - 2) }, near); }
        else if (layout < .75) { const ww = Math.min(lw * .36, 6); add(B.flats, lot(lx - lw / 4, lz, ww, ww), { floors }, near); add(B.flats, lot(lx + lw / 4, lz, ww, ww), { floors: floors + 1 }, near); }
        else add(B.flats, lot(lx, lz, lw * .85, ld * .6), { floors }, near);
        ground.parapet(rect(lx, lz, lw + .2, ld + .2), .1, .7, .14, mix(pave, WHITE, .3));
        for (let k = 0; k < 3; k++) trees.push([lx + (R() - .5) * lw * .9, lz + (k % 2 ? 1 : -1) * (ld / 2 - .5), .6 + R() * .3, R()]);
      } else if (kind === 'old') {
        // a row of shophouses on each street side, a courtyard behind
        const dd = Math.min(5, ld * .4);
        add(B.oldRow, lot(lx, lz - ld / 2 + dd / 2, lw, dd, -1), { maxFloors: low ? 3 : 4 }, near);
        add(B.oldRow, lot(lx, lz + ld / 2 - dd / 2, lw, dd, 1), { maxFloors: low ? 3 : 4 }, near);
        if (ld - dd * 2 > 3) add(B.oldRow, lot(lx - lw / 2 + 2.2, lz, 4.4, ld - dd * 2 - .2, -1), { maxFloors: 2 }, near);
        ground.box(lx, .1, lz, lw, .03, ld - dd * 2, soil);
        trees.push([lx + lw * .2, lz, 1.1, R()]);
      } else if (kind === 'office') add(B.office, lot(lx, lz, lw * .82, ld * .68), { floors: Math.round((low ? 3 + R() * 2 : 4 + R() * 6) * Math.min(1.2, tall)) }, near);
      else if (kind === 'campus') { add(B.campus, lot(lx, lz, lw, ld), null, near); trees.push([lx + lw * .12, lz + ld * .15, .9, R()], [lx - lw * .05, lz + ld * .3, .9, R()]); }
      else if (kind === 'houses') {
        const nx = lw > 9 ? 2 : 1, nz = ld > 9 ? 2 : 1;
        for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
          const hx = lx - lw / 2 + (a + .5) * lw / nx, hz = lz - ld / 2 + (c + .5) * ld / nz, hw = Math.min(lw / nx - 1.6, 5), hd = Math.min(ld / nz - 1.6, 4.6);
          add(B.house, lot(hx, hz, hw, hd), null, near);
          trees.push([hx + (a ? 1 : -1) * (lw / nx / 2 - .6), hz + (c ? 1 : -1) * (ld / nz / 2 - .6), .6, R()]);
        }
      } else if (kind === 'sheds') {
        add(B.shed, lot(lx - lw * .1, lz, lw * .7, ld * .7), null, near);
        for (let k = 0; k < 5; k++) { const c = pick(R, [0xb8412f, 0x2f6db3, 0x3d8a5a, 0xd9822b, 0x9a9da2].map(rgb)); ground.box(lx + lw * .38, .1 + (k % 2) * 1.1, lz - ld * .3 + Math.floor(k / 2) * 1.4, 1.1, 1.1, 2.6, c); }
      }
      // street trees and parked cars along the kerb, lamps at the corners
      if (near && R() < .7) for (let k = 0; k < 2; k++) { const side = R() < .5 ? -1 : 1, t = (R() - .5) * (w - 6); if (R() < .5) cars.push([cx + t, cz + side * (d / 2 + .05), Math.PI / 2, R()]); else cars.push([cx + side * (w / 2 + .05), cz + t, 0, R()]); }
      if (near) lamps.push([x0 + .4, z0 + .4], [x1 - .4, z1 - .4]);
    }
    // meshes: the buildings near the story one by one (so they can fade out of a shot), the rest merged
    const meshes = [], occ = [];
    const mk = (g, shadow) => { const m = new THREE.Mesh(g.build(THREE), mat); m.castShadow = shadow; m.receiveShadow = true; meshes.push(m); return m; };
    for (const it of inner) { const m = mk(it.g, true); m.userData.fadeTo = .05; occ.push(m); }
    if (!outer.empty()) { const m = mk(outer, false); m.userData.noOcc = true; }
    if (!ground.empty()) { const m = mk(ground, false); m.userData.noOcc = true; m.userData.ground = true; }
    return { meshes, occ, beacons, trees, cars, lamps, material: mat };
  };

  // trees, parked cars and street lamps, instanced so hundreds cost a few draw calls
  CITY.props = (THREE, o, list) => {
    const out = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    if (list.trees.length) {
      const n = list.trees.length, R = seeded(77);
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .18, 1, 6), new THREE.MeshStandardMaterial({ color: 0x5a4532, roughness: .9 }), n);
      const round = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, flatShading: true }), n);
      const GREENS = o.night ? [0x2c4a34, 0x2a4430, 0x36523a, 0x3a4a2c] : [0x4f7d3a, 0x3f6e35, 0x5e8a40, 0x6b8f3a, 0x46753f];
      const BLOOM = o.night ? [0x5a2f2a, 0x3e3558] : [0xd9532b, 0x8e6bbf, 0xe8a23a];     // gulmohar, jacaranda, amaltas
      list.trees.forEach(([x, z, s, r], i) => {
        const h = 1.2 + s * 1.2, tall = r < .25;
        trunk.setMatrixAt(i, m4.compose(new THREE.Vector3(x, .15 + h / 2, z), q, new THREE.Vector3(1, h, 1)));
        const k = tall ? new THREE.Vector3(s * .75, s * 2.1, s * .75) : new THREE.Vector3(s * 1.3, s * (1 + R() * .3), s * 1.3);
        round.setMatrixAt(i, m4.compose(new THREE.Vector3(x, .15 + h + k.y * .7, z), q.setFromEuler(e.set(0, R() * 6, 0)), k));
        c.setHex(r > .88 ? BLOOM[Math.floor(R() * BLOOM.length)] : GREENS[Math.floor(R() * GREENS.length)]); c.offsetHSL(0, 0, (R() - .5) * .05); round.setColorAt(i, c);
      });
      for (const m of [trunk, round]) { m.castShadow = true; m.receiveShadow = true; m.userData.noOcc = true; out.push(m); }
    }
    if (list.cars.length) {
      const n = list.cars.length, R = seeded(91);
      const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, .55, 2.5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35, metalness: .45 }), n);
      const cab = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .45, 1.3), new THREE.MeshStandardMaterial({ color: 0x1e252d, roughness: .15, metalness: .6 }), n);
      const CARC = [0xf2f2ef, 0xc8c9cc, 0x2b2d31, 0xb8342b, 0x2f5f9e, 0x8a8d92, 0xf2f2ef, 0x1f4d3a, 0xe0b23a];
      list.cars.forEach(([x, z, ry, r], i) => {
        const rick = r < .22;                       // an auto-rickshaw: green and yellow, smaller
        q.setFromEuler(e.set(0, ry, 0));
        body.setMatrixAt(i, m4.compose(new THREE.Vector3(x, .42, z), q, rick ? new THREE.Vector3(.8, 1.1, .7) : new THREE.Vector3(1, 1, 1)));
        cab.setMatrixAt(i, m4.compose(new THREE.Vector3(x, rick ? .98 : .88, z), q, rick ? new THREE.Vector3(.95, 1, 1.25) : new THREE.Vector3(1, 1, 1)));
        body.setColorAt(i, c.setHex(rick ? 0x2e7d3a : CARC[Math.floor(R() * CARC.length)]));
        cab.setColorAt(i, c.setHex(rick ? 0xf0c020 : 0xffffff));
      });
      for (const m of [body, cab]) { m.castShadow = true; m.receiveShadow = true; m.userData.noOcc = true; out.push(m); }
    }
    if (list.lamps.length) {
      const n = list.lamps.length;
      const pole = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, 3.4, .1), new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: .6, metalness: .4 }), n);
      const head = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .12, .28), new THREE.MeshBasicMaterial({ color: new THREE.Color(o.night ? 0xffd9a0 : 0xdedad0).multiplyScalar(o.night && o.glow > 1 ? 3.2 : 1) }), n);
      list.lamps.forEach(([x, z], i) => {
        pole.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 1.7, z), q.identity(), new THREE.Vector3(1, 1, 1)));
        head.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 3.42, z), q.identity(), new THREE.Vector3(1, 1, 1)));
      });
      pole.castShadow = true; head.userData.noGB = true; pole.userData.noOcc = true; head.userData.noOcc = true; out.push(pole, head);
    }
    return out;
  };

  // the sky as an environment map, so glass and car paint reflect it
  CITY.envMap = (THREE, renderer, skyMesh, groundCol) => {
    const sc = new THREE.Scene(); const dome = skyMesh.clone(); dome.scale.setScalar(.05); sc.add(dome);
    const g = new THREE.Mesh(new THREE.CircleGeometry(44, 32), new THREE.MeshBasicMaterial({ color: groundCol })); g.rotation.x = -Math.PI / 2; g.position.y = -1.5; sc.add(g);
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(sc, .04); pm.dispose();
    g.geometry.dispose(); g.material.dispose();
    return rt;
  };

  window.RSCity = CITY;
})();
