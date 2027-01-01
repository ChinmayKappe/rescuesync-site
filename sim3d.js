// Scroll-driven 3D walk-throughs of the three scenarios (hotel fire, earthquake, flood), drawn with three.js r128.
// The story position `s` runs from 0 to the last step. Scrolling moves it, and every object's state is a
// function of `s`, so scrolling back rewinds the scene. Each story is data plus a small build/update pair.
(function () {
  const $ = id => document.getElementById(id);
  const section = $('view-sim'), story = $('story'), stage = $('stage'), canvas = $('simCanvas');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const at = (s, a, b) => clamp((s - a) / (b - a));          // 0 before a, 1 after b
  const ease = x => x * x * (3 - 2 * x);
  const M = (x, y) => [(x - 500) / 12.5, (y - 300) / 12.5]; // scenario map units to 3D ground

  // =====================================================================================
  // Stories
  // =====================================================================================
  const STORIES = {};

  // ---------- hotel fire ----------
  STORIES.hotel = {
    name: 'Hotel fire', title: 'A hotel fire at 2 AM',
    lede: 'A 3D walk-through of the hotel fire scenario, from the first alarm to the last guest rescued.',
    teams: 7,
    steps: [
      ['A quiet night at Hotel Meridian', 'It is 1:59 AM. 180 guests are asleep in a nine-floor hotel. Seven teams are on duty across the city: two fire engines, a ladder truck, a rescue squad and three ambulances.'],
      ['02:00 · The kitchen catches fire', 'A fire starts in the kitchen on the ground floor of the east wing. The fire alarm sends the first report to RescueSync, which puts it on the map as incident I1.'],
      ['Calls start flooding in', 'Within a minute three more emergencies are reported by phone: guests trapped on 6th floor balconies (I2), smoke in the north stairwell (I3), and guests with smoke inhalation in the lobby (I4).'],
      ['Duplicate reports are merged', 'A social media post reports more guests on the same balconies. It is close to I2 and of the same type, so RescueSync merges it into I2 instead of creating a new incident. I2 now has 12 people at risk.'],
      ['Every incident gets a priority score', 'Each column shows a score from 0 to 100: hazard, people at risk, injured, whether it is getting worse, and minutes without help. The kitchen fire scores 80, the balconies 73, the stairwell 49 and the lobby 39.'],
      ['The nearest right team is chosen', 'Highest score first, RescueSync recommends the nearest free team of the right kind: Engine 1 to the kitchen, Ladder 1 to the balconies, two ambulances to the injured. The coordinator approves with one tap.'],
      ['Teams on the way', 'Blue lines are the routes. Every team and the coordinator see the same live picture, and each responder\'s phone shows the job and its travel time.'],
      ['02:04 · The fire spreads upward', 'Flames reach the 7th floor corridor, a new incident with six people at risk. Engine 2 is sent. The stairwell still has no fire team, so RescueSync flags a gap: the coordinator asks a neighbouring station for help.'],
      ['Advice keeps updating', 'Recommendations are recalculated every minute. A team still on its way can be redirected to something far more urgent, but teams already working on site are never pulled away.'],
      ['The ladder rescue', 'Ladder 1 raises its ladder to the 6th floor balconies. Guests climb down one by one while the engines fight the fire.'],
      ['Injured to hospital', 'Ambulances take the injured to City General. Rescued and treated counts update for everyone as responders report from the scene.'],
      ['The fire is under control', 'With the fire knocked down, incidents are resolved one by one, turning green on the map. Freed teams become available for new calls.'],
      ['All clear at 02:38', 'Six reports became five incidents, one duplicate was merged, and every incident was resolved by minute 38, with an average response of 7 minutes. Next, try it yourself in the command centre.'],
    ],
    hud: [['01:59', 0, 0, 0, 7], ['02:00', 1, 0, 2, 7], ['02:01', 4, 13, 9, 7], ['02:01', 4, 16, 9, 7], ['02:01', 4, 16, 9, 7], ['02:02', 4, 16, 9, 3], ['02:03', 4, 16, 9, 3],
      ['02:04', 5, 22, 9, 2], ['02:06', 5, 22, 9, 2], ['02:12', 5, 10, 9, 2], ['02:20', 4, 10, 3, 3], ['02:31', 2, 2, 1, 5], ['02:38', 0, 0, 0, 7]],
    cam: [[[34, 26, 42], [0, 4, 0]], [[22, 9, 22], [6, 2, 1]], [[7, 12, 25], [-1, 5, 2]], [[-7, 12, 17], [-2, 7, 3]], [[27, 19, 31], [0, 6, 0]],
      [[2, 58, 34], [0, 0, 5]], [[-34, 22, 38], [-10, 0, 8]], [[17, 17, 19], [3, 9, 2]], [[32, 30, 30], [0, 5, 0]], [[-11, 9, 19], [-2, 5, 5]],
      [[-34, 22, 14], [-24, 0, -8]], [[20, 16, 28], [0, 5, 0]], [[42, 36, 48], [0, 3, 0]]],
    inc: [
      { id: 'I1', p: [7.5, 2.6, 0.5], score: 80, from: 1, done: 11.3, name: 'Kitchen fire' },
      { id: 'I2', p: [-2, 7.3, 3.9], score: 73, from: 2, done: 10.2, name: 'Guests trapped, 6th floor' },
      { id: 'I3', p: [-3.6, 5.2, -0.5], score: 49, from: 2.15, done: 11.5, name: 'Stairwell smoke' },
      { id: 'I4', p: [0, 1.5, 4.4], score: 39, from: 2.3, done: 10.8, name: 'Lobby, injured' },
      { id: 'I6', p: [3, 9.5, 3.2], score: 67, from: 7, rank: 7.2, done: 11.7, name: '7th floor corridor' },
    ],
    rank: 4,
    dup: { to: 'I2', at: 3, from: [-7, 10.3, 7], text: 'Social media: more guests on balconies' },
    gaps: [{ id: 'I3', a: 7.3, b: 9.6, text: 'Gap: no free fire team' }],
    places: [['City General hospital', [-33, 7, -15], 9.7, 11.2]],
    veh: [
      { id: 'Engine 1', kind: 'fire', path: [[-28, 22], [-28, 10], [6, 10]], go: [5.25, 6.8] },
      { id: 'Ladder 1', kind: 'ladder', path: [[-46, 10], [-2, 10]], go: [5.3, 6.7] },
      { id: 'Ambulance 1', kind: 'amb', path: [[-28, -15], [-28, -10], [-13, -10], [-13, 10], [-7, 10]], go: [5.35, 6.9], back: [10, 10.9], backPath: [[-13, 10], [-13, -10], [-28, -10], [-28, -15.5]] },
      { id: 'Ambulance 3', kind: 'amb', path: [[13, -24], [13, 10], [-10.5, 10]], go: [5.4, 6.95], back: [10.1, 11], backPath: [[-13, 10], [-13, -10], [-28, -10], [-28, -15.5]] },
      { id: 'Engine 2', kind: 'fire', path: [[46, -22], [28, -22], [28, 10], [11, 10]], go: [7.25, 8.6] },
    ],
    fires: [
      { p: [7.5, .2, .5], size: 3, amt: s => at(s, 1, 1.6) * (1 - .35 * at(s, 7.5, 9)) * (1 - at(s, 10.8, 11.6)) },
      { p: [2.4, 7.38, 2.1], size: 1.6, amt: s => at(s, 7, 7.7) * (1 - at(s, 11, 11.8)) },
      { p: [2.6, 8.58, 1.2], size: 1.3, amt: s => .8 * at(s, 7, 7.7) * (1 - at(s, 11, 11.8)) },
    ],
    sprays: [{ veh: 0, fire: 0, on: s => at(s, 6.8, 7) * (1 - at(s, 11.3, 11.6)) }, { veh: 4, fire: 1, on: s => at(s, 8.6, 8.8) * (1 - at(s, 11.6, 11.9)) }],
    dust: [{ p: [-3.2, .5, 0], rise: 10, spread: .6, scale: .32, col: 0x5a5560, op: .7, amt: s => at(s, 2.05, 2.5) * (1 - at(s, 11.2, 11.8)) }],
    build(B) {
      B.hotelCity();
      // grounds, tower, wings, balconies, sign
      B.box(25, .08, 19, B.mat(0x2d3b33), 0, .05, 0, false);
      B.box(5, .1, 7, B.mat(0x3a3944), 0, .07, 6.5, false);
      B.box(5, .1, 3, B.basic(0x2e7fb0), 8.5, .1, -6.5, false);
      // the tower, the kitchen wing and the west wing are cut-away buildings so you can see inside
      B.cutaway({ x: 0, z: 0, w: 8, d: 6, floors: 9, fh: 1.2, kind: ['lobby', 'hotel'], core: true, night: true, glass: 0x8fb0c8, glassOp: .2, seed: 4 });
      B.cutaway({ x: 7, z: .5, w: 6, d: 5, floors: 1, fh: 2.4, kind: 'kitchen', night: true, seed: 6 });
      B.cutaway({ x: -7, z: .5, w: 6, d: 5, floors: 2, fh: 1.8, kind: 'hotel', night: true, seed: 8 });
      // smoke filling the 7th and 8th floors, and the stairwell
      const smokeM = () => B.mat(0x4a4552, { transparent: true, opacity: 0, depthWrite: false });
      B.R.haze = B.box(7.4, 2.2, 5.4, smokeM(), 1, 8.4, 0, false);
      B.R.stairSmoke = B.box(1.2, 1, 5.4, smokeM(), -3.2, 0, 0, false);
      B.box(4.4, .2, 1.8, B.mat(0x6a6070), 0, 1.4, 3.9);
      const rail = B.mat(0x2a2633);
      for (const bx of [-2, 2]) { B.box(3.2, .14, 1.2, rail, bx, 6.0, 3.6); B.box(3.2, .5, .06, rail, bx, 6.3, 4.18); }
      B.sign('HOTEL MERIDIAN', 5, .8, [0, 10.2, 3.06]);
      B.hospital([-33, 3, -15], 7, 6, [-33, 4.6, -11.95]);
      B.trees([[-10, 6], [-11, -6], [10.5, -7], [11, 7], [-6, -8], [6, -8], [-16, 14], [16, -14], [-24, 14], [24, 14]]);
      B.lamps([[-20, 12.2], [-6, 12.2], [8, 12.2], [20, 12.2]]);
      // guests and the ladder
      B.R.guests = [0, 1, 2, 3, 4].map(k => B.person(k));
      B.R.ladder = B.ladder();
    },
    update(B, s, time) {
      const R = B.R, sm = at(s, 2.05, 3) * (1 - at(s, 11.2, 11.8)), hz = at(s, 7, 7.8) * (1 - at(s, 11, 11.8));
      R.stairSmoke.material.opacity = .45 * sm; R.stairSmoke.scale.y = .2 + 10.6 * ease(at(s, 2.05, 3)); R.stairSmoke.position.y = R.stairSmoke.scale.y / 2 + .2; R.stairSmoke.visible = sm > .01;
      R.haze.material.opacity = .42 * hz + Math.sin(time * 2) * .03 * hz; R.haze.visible = hz > .01;
      const up = at(s, 8.6, 9.05), base = new THREE.Vector3(-2, 2.1, 8.7), top = new THREE.Vector3(-2, 6.35, 4.3);
      R.ladder.visible = up > 0 && s < 11.6;
      R.ladder.position.copy(base);
      const tip = top.clone().sub(base);
      R.ladder.rotation.set(Math.atan2(tip.y, -tip.z) * ease(up), Math.PI, 0);
      R.ladder.scale.set(1, 1, 2 + (tip.length() - 2) * ease(up));
      R.guests.forEach((g, j) => {
        const appear = at(s, 2, 2.3), down = at(s, 9.05 + j * .15, 9.3 + j * .15), walk = at(s, 9.4 + j * .1, 9.8 + j * .1);
        g.visible = appear > 0 && s < 10.9;
        const bal = new THREE.Vector3(-3.1 + j * .55, 6.1, 3.85);
        if (down <= 0) { g.position.copy(bal); g.position.y += Math.abs(Math.sin(time * 4 + j)) * .08 * (s < 9 ? 1 : 0); }
        else if (walk <= 0) g.position.copy(top).lerp(base, ease(down)).add(new THREE.Vector3(0, -.25, 0));
        else g.position.set(-2 - 5 * ease(walk), 0, 9 + (j - 2) * .5);
      });
    },
  };

  // ---------- earthquake ----------
  // places from the scenario map: Sunrise Apartments (300,300), school (700,100), old market (700,500), office park (500,300)
  STORIES.quake = {
    name: 'Earthquake', title: 'An earthquake in the city centre',
    lede: 'A 3D walk-through of the earthquake scenario: collapses, a gas fire, an aftershock and a search in the rubble.',
    teams: 8,
    steps: [
      ['A busy late morning', 'It is 11:39 AM in the city centre. Offices, a school and the old market are full. Eight teams are on duty: three rescue teams, two fire engines and three ambulances.'],
      ['11:40 · The ground shakes', 'A strong earthquake hits. Part of Sunrise Apartments collapses, a school wall falls onto the playground, a gas pipe catches fire in the old market and a bus overturns at a junction.'],
      ['Four emergencies at once', 'Calls, a teacher, a gas sensor and the traffic police report them within a minute. RescueSync puts each one on the map: I1 apartments, I2 school, I3 market fire, I4 bus.'],
      ['Same school, merged', 'At 11:45 a social media post says children are still inside the school\'s east wing. It is next to I2 and also a collapse, so RescueSync merges it into I2. I2 now has 10 people at risk.'],
      ['Ranked by urgency', 'The partly collapsed apartment block scores 65: 14 people trapped and a high hazard. The school scores 56, the market fire 52 and the bus 38, because its injured mostly need ambulances.'],
      ['Rescue teams matched', 'Search and rescue (USAR) team 1 goes to the apartments, USAR 2 to the school, Engine 1 to the market fire, and three ambulances to the injured. The Army rescue team and Engine 2 stay free.'],
      ['Teams on the way', 'Every route follows the roads. The coordinator and each team see the same picture. The overturned bus blocks one junction, so Engine 1 goes around it.'],
      ['11:50 · An aftershock', 'A magnitude 4.8 aftershock makes the apartment block unstable: its score jumps to 80. The office tower cracks with 20 people inside, a new incident scoring 73. The Army rescue team, still free, is sent.'],
      ['11:58 · A gap is flagged', 'A crack at the bridge approach traps five people in their cars. Every rescue team is now busy, so RescueSync flags a gap. The coordinator asks the neighbouring district for another team.'],
      ['Search in the rubble', 'USAR teams pull survivors out of the apartment block and the school. Each rescue updates the count on every screen.'],
      ['Injured to hospital', 'Ambulances take the injured to District Hospital and the Trauma Centre, choosing the nearer one with free beds.'],
      ['Fire out, sites cleared', 'The market fire is out and sites are cleared one by one. Each incident turns green, and freed teams go to the next highest need.'],
      ['All clear at 12:16', 'Seven reports, six incidents, one merged. Every incident was resolved by minute 36. In our tests on this scenario, RescueSync reached critical incidents in 4 minutes on average, against 9.5 minutes for first-come-first-served.'],
    ],
    hud: [['11:39', 0, 0, 0, 8], ['11:40', 0, 0, 0, 8], ['11:41', 4, 25, 24, 8], ['11:45', 4, 29, 24, 8], ['11:45', 4, 29, 24, 8], ['11:46', 4, 29, 24, 2], ['11:48', 4, 29, 24, 2],
      ['11:50', 5, 51, 26, 1], ['11:58', 6, 56, 27, 1], ['12:04', 6, 30, 27, 1], ['12:10', 5, 18, 10, 2], ['12:14', 2, 5, 2, 5], ['12:16', 0, 0, 0, 8]],
    cam: [[[44, 34, 46], [0, 3, 0]], [[-4, 16, 22], [-12, 5, 0]], [[30, 40, 40], [0, 2, 0]], [[28, 14, -2], [16, 3, -14]], [[36, 26, 34], [0, 5, 0]],
      [[0, 70, 30], [0, 0, 2]], [[-30, 24, 34], [-8, 0, 4]], [[16, 18, 20], [-6, 7, 0]], [[46, 18, 4], [32, 2, -8]], [[-4, 12, 12], [-15, 3, -5]],
      [[-40, 26, 40], [-28, 2, 18]], [[30, 22, 36], [8, 3, 6]], [[50, 40, 54], [0, 2, 0]]],
    inc: [
      { id: 'I1', p: [-16, 8, -1], score: 65, score2: [7.1, 80], from: 2, done: 11.2, name: 'Apartments, partly collapsed' },
      { id: 'I2', p: [16, 1.5, -13.5], score: 56, from: 2.1, done: 10.6, name: 'School wall' },
      { id: 'I3', p: [16, 2.2, 15], score: 52, from: 2.2, done: 11.4, name: 'Gas fire, old market' },
      { id: 'I4', p: [-8, 2.2, 8], score: 38, from: 2.3, done: 10.4, name: 'Bus overturned' },
      { id: 'I6', p: [0, 9, 4.2], score: 73, from: 7.15, rank: 7.3, done: 11.7, name: 'Office tower cracked' },
      { id: 'I7', p: [33, 2, -8], score: 47, from: 8.05, rank: 8.2, done: 11.85, name: 'Bridge approach' },
    ],
    rank: 4,
    dup: { to: 'I2', at: 3, from: [26, 8, -22], text: 'Social media: children in the east wing' },
    gaps: [{ id: 'I7', a: 8.2, b: 9.8, text: 'Gap: no free rescue team' }],
    places: [['District Hospital', [-33.6, 8, 19.2], 9.8, 11.1], ['Trauma Centre', [34.4, 8, -17.6], 9.8, 11.1]],
    veh: [
      { id: 'USAR team 1', kind: 'rescue', path: [[-46, -24], [-24, -24], [-24, -8], [-16, -8]], go: [5.25, 6.8] },
      { id: 'USAR team 2', kind: 'rescue', path: [[46, 0], [40, 0], [40, -8], [18.5, -8]], go: [5.3, 6.8] },
      { id: 'Engine 1', kind: 'fire', path: [[-8, -30], [-8, -24], [8, -24], [8, 8], [15.5, 8]], go: [5.3, 6.9] },
      { id: 'Ambulance 1', kind: 'amb', path: [[-24, 30], [-24, 8], [-11.5, 8]], go: [5.35, 6.7], back: [10, 10.8], backPath: [[-24, 8], [-24, 24], [-33, 24]] },
      { id: 'Ambulance 2', kind: 'amb', path: [[24, -30], [24, -8], [13, -8]], go: [5.35, 6.7], back: [10.05, 10.85], backPath: [[24, -8], [24, -24], [34, -24]] },
      { id: 'Ambulance 3', kind: 'amb', path: [[-16, 30], [-16, 24], [-24, 24], [-24, -8], [-12, -8]], go: [5.4, 6.95], back: [10.1, 10.95], backPath: [[-24, -8], [-24, 24], [-30, 24]] },
      { id: 'Army rescue', kind: 'rescue', path: [[0, 30], [0, 24], [8, 24], [8, 8], [1, 8]], go: [7.3, 8.6] },
    ],
    fires: [{ p: [16, 1.2, 15.5], size: 2.4, amt: s => at(s, 1.2, 1.8) * (1 - .3 * at(s, 7, 8)) * (1 - at(s, 10.8, 11.5)) }],
    sprays: [{ veh: 2, fire: 0, on: s => at(s, 6.9, 7.1) * (1 - at(s, 11, 11.4)) }],
    dust: [{ p: [-16, 3, 0], amt: s => at(s, 1.05, 1.3) * (1 - at(s, 3, 4)) + at(s, 7.05, 7.2) * (1 - at(s, 8.5, 9.3)) }, { p: [16, 1, -12], amt: s => at(s, 1.1, 1.3) * (1 - at(s, 2.5, 3.5)) }, { p: [0, 6, 4], amt: s => at(s, 7.05, 7.3) * (1 - at(s, 8.5, 9.3)) }],
    shake: [[1, 1.7, 1.2], [7, 7.5, .8]],
    clear: (x, z) => (x === -16 && z === 0) || (x === 16 && z === -16) || (x === 16 && z === 16) || (x === 0 && z === 0) || (x === -32 && z === 16) || (x === 32 && z === -16),
    build(B) {
      B.grid(this.clear, 3);
      const R = B.R;
      // Sunrise Apartments: lower floors stay, the top part tilts and drops, rubble spreads
      const apt = { w: 9, d: 8, kind: 'flat', glass: 0xb7c9d6, glassOp: .22, slab: 0xb3aa9c, frame: 0x8a7f72, floor: 0xa48a6c };
      B.cutaway({ ...apt, x: -16, z: 0, floors: 4, fh: 1.75, seed: 2 });
      R.aptTop = new THREE.Group(); R.aptTop.position.set(-11.5, 7, -4); B.scene.add(R.aptTop);
      B.cutaway({ ...apt, x: -4.5, z: 4, floors: 3, fh: 1.66, seed: 3, parent: R.aptTop });
      // inside the collapse: a fallen ceiling slab, broken concrete and people trapped on the top floors
      R.aptIn = new THREE.Group(); B.scene.add(R.aptIn);
      B.box(4.4, .16, 3.6, B.mat(0x9a958f), -18, 6, 1.2, true, R.aptIn).rotation.set(.3, 0, .25);
      for (let k = 0; k < 14; k++) { const sz = .3 + Math.random() * .6; B.box(sz, sz * .6, sz, B.mat([0x8a7c6c, 0x6b6155, 0xa8998a][k % 3]), -16 + (Math.random() - .5) * 7, 5.45 + sz * .3, (Math.random() - .5) * 6, true, R.aptIn).rotation.set(Math.random(), Math.random(), 0); }
      R.hzApt = B.hazard(-17, 5.8, 0);
      for (let k = 0; k < 5; k++) B.fig(R.aptIn, -19 + k * 1.4, k % 2 ? 5.43 : 3.68, -1.5 + (k % 3), k, k === 2 ? 'lie' : 'stand', .9);
      R.rubble = new THREE.Group(); B.scene.add(R.rubble);
      for (let k = 0; k < 40; k++) { const sz = .4 + Math.random() * 1.2; B.box(sz, sz * .6, sz, B.mat([0x8a7c6c, 0x6b6155, 0xa8998a][k % 3]), -16 + (Math.random() - .5) * 13, sz * .3, 4 + Math.random() * 5, true, R.rubble).rotation.set(Math.random(), Math.random(), Math.random()); }
      B.sign('SUNRISE APARTMENTS', 6, .7, [-16, 6.4, 4.1]);
      // school with a playground wall that falls
      B.cutaway({ x: 16, z: -19, w: 11, d: 5, floors: 2, fh: 1.8, kind: 'class', glass: 0xc9d8e0, glassOp: .2, slab: 0xc9a77c, frame: 0x9a6a3a, seed: 11 });
      B.box(11, .06, 6, B.mat(0x6f8f5a), 16, .06, -12.5, false);
      R.wall = new THREE.Group(); R.wall.position.set(16, 0, -10); B.scene.add(R.wall);
      B.box(11, 2.2, .4, B.mat(0xb59c86), 0, 1.1, 0, true, R.wall);
      B.sign('PUBLIC SCHOOL', 4.5, .6, [16, 3.3, -16.4]);
      // old market stalls with coloured awnings
      const aw = [0xc8371e, 0xe0a020, 0x2f7d6a, 0x2a78b5];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 11 + i * 3.4, z = 11.5 + j * 3.4; B.box(2.6, 1.6, 2.6, B.mat(0x9a8a76), x, .8, z); B.box(3, .15, 3, B.mat(aw[(i + j) % 4]), x, 1.75, z); }
      // office park tower with a crack that appears in the aftershock
      R.office = B.cutaway({ x: 0, z: 0, w: 8, d: 7, floors: 8, fh: 1.75, kind: 'office', glass: 0x6f9ab8, glassOp: .26, frame: 0x2f3a44, slab: 0x8d929a, floor: 0x6c7480, seed: 7 });
      R.hzOffice = B.hazard(0, 8.6, 0);
      R.crack = B.box(.25, 6, .08, B.basic(0x111111), 0, 8, 3.55, false); R.crack.rotation.z = .5;
      // overturned bus at the junction
      R.bus = new THREE.Group(); R.bus.position.set(-8, 0, 8); B.scene.add(R.bus);
      B.box(2.2, 2.2, 7, B.mat(0xe2b23a), 0, 1.3, 0, true, R.bus); B.box(2.25, .7, 6.4, B.mat(0x8fc3e0, { roughness: .2 }), 0, 1.7, 0, false, R.bus);
      // cracked bridge approach with stuck cars
      B.box(10, .5, 4.4, B.mat(0x5a5862), 35, .3, -8); R.cars = [B.box(1.6, 1, 3, B.mat(0x2a78b5), 33, .8, -8.8), B.box(1.6, 1, 3, B.mat(0xd8d2c8), 37, .8, -7.2)];
      R.cars[0].rotation.z = .25; R.cars[1].rotation.x = -.2;
      R.bcrack = B.box(.4, .06, 4.4, B.basic(0x0c0c0c), 34, .58, -8, false);
      B.hospital([-33.6, 3, 19.2], 8, 6, [-33.6, 4.6, 15.6]); B.hospital([34.4, 3, -17.6], 7, 6, [34.4, 4.6, -14.05]);
      B.trees([[-6, -14], [6, -14], [-28, -2], [26, 2], [-4, 14], [4, 18]]);
      R.surv = [0, 1, 2, 3, 4, 5].map(k => B.person(k));
    },
    update(B, s, time) {
      const R = B.R, quake = at(s, 1, 1.35), after = at(s, 7, 7.3);
      R.aptTop.rotation.z = -(.32 * ease(quake) + .18 * ease(after)); R.aptTop.position.y = 7 - 1.4 * ease(quake) - .8 * ease(after);
      R.rubble.visible = quake > 0; R.rubble.scale.set(1, .2 + .8 * ease(quake), 1);
      R.wall.rotation.x = Math.PI / 2 * ease(at(s, 1.05, 1.35)) * .96;
      R.bus.rotation.z = Math.PI / 2 * ease(at(s, 1.1, 1.4)); R.bus.position.y = 1.1 * ease(at(s, 1.1, 1.4));
      R.crack.visible = s > 7.05; R.crack.scale.y = ease(at(s, 7.05, 7.3));
      R.aptIn.visible = R.hzApt.visible = quake > .5 && s < 11.2; R.hzOffice.visible = after > .5 && s < 11.7;
      // the aftershock makes two office floors sag inside the glass
      const sag = ease(after);
      R.office.userData.floors[4].rotation.z = -.07 * sag; R.office.userData.floors[5].rotation.z = .05 * sag; R.office.userData.floors[5].position.y = 5 * 1.75 - .25 * sag;
      R.bcrack.visible = s > 8; R.cars.forEach(c => c.visible = s > 8);
      // survivors climb out of the rubble and walk to the ambulance
      R.surv.forEach((g, j) => {
        const out = at(s, 9.05 + j * .12, 9.35 + j * .12);
        g.visible = out > 0 && s < 10.1;
        g.position.set(-14 + (j % 3) * .8 - 2 * ease(out), .1 + 1.6 * (1 - ease(out)), 4.5 + ease(out) * 3.2 + (j > 2 ? .7 : 0));
      });
    },
  };

  // ---------- flood ----------
  // places from the scenario map: Riverside colony (700,500), relief camp (300,500), clinic (880,540), substation (260,230)
  STORIES.flood = {
    name: 'Flood', title: 'A river flood on the east bank',
    lede: 'A 3D walk-through of the flood scenario: rising water, rooftop rescues, slow boats and a stranded bus.',
    teams: 7, water: true,
    steps: [
      ['A rainy afternoon', 'It is 3:59 PM. Heavy rain has fallen for two days and the river is high. Seven teams are ready: three boats, a rope rescue team, a pump unit and two ambulances.'],
      ['16:00 · The river bursts its banks', 'Water pours over the east bank. Streets in the Riverside colony go under, and the low bridge disappears beneath the current.'],
      ['Reports pour in', 'Families are on rooftops in the Riverside colony (I1), a car is swept off the low bridge (I2), water enters the East Clinic (I3), and someone gets an electric shock near a flooded substation (I4).'],
      ['Ranked by urgency', 'The rooftops score 74: 18 people, rising water. The clinic scores 56, the car 52, and the shock 25, because it needs an ambulance rather than a boat.'],
      ['Boats matched first', 'In a flood, most needs are boat needs. The NDRF boat goes to the rooftops, Boat 1 to the car, Boat 2 to the clinic, the rope team to the bridge and Ambulance 1 to the substation.'],
      ['Boats are slow', 'Boats move at about 35 km/h, compared with 55 for fire engines, so every trip takes longer. Watch how far each boat still has to go.'],
      ['16:06 · Dam release upstream', 'An upstream dam releases water and the level rises another 30 cm an hour. The rooftop incident gets worse: four more people, and its score jumps to 85.'],
      ['Same colony, merged', 'At 16:09 a social media post reports an elderly couple on a first floor in the Riverside colony. It is close to I1 and also flooding, so it is merged into I1.'],
      ['16:14 · A bus is stranded', 'A bus with 22 passengers is stuck in a flooded underpass, a new incident scoring 73. All three boats are busy, so RescueSync flags a gap and the coordinator asks for another boat.'],
      ['Rooftop rescue', 'The NDRF boat ferries families from the rooftops to the relief camp at the school, on higher ground.'],
      ['Clinic evacuated', 'Boat 2 brings patients out of the East Clinic, and an ambulance takes the injured from the relief camp to Civil Hospital.'],
      ['A boat for the bus', 'As soon as Boat 1 is free it is sent to the bus, the highest remaining need. Its passengers are brought out one boatload at a time.'],
      ['All clear at 17:05', 'Everyone was reached and every incident was resolved by minute 65. But this is the scenario where RescueSync did not beat first-come-first-served (1294 against 1219 person-minutes), because long boat trips to the top priority cost time. Weighing travel time more is in our future scope.'],
    ],
    hud: [['15:59', 0, 0, 0, 7], ['16:00', 0, 0, 0, 7], ['16:01', 4, 29, 9, 7], ['16:01', 4, 29, 9, 7], ['16:02', 4, 29, 9, 2], ['16:04', 4, 29, 9, 2],
      ['16:06', 4, 33, 9, 2], ['16:09', 4, 35, 9, 2], ['16:14', 5, 57, 9, 2], ['16:25', 5, 40, 9, 2], ['16:35', 4, 24, 4, 3], ['16:50', 1, 22, 0, 6], ['17:05', 0, 0, 0, 7]],
    cam: [[[44, 30, 46], [2, 0, 4]], [[30, 14, 30], [12, 0, 10]], [[36, 40, 44], [0, 1, 4]], [[30, 24, 38], [4, 3, 6]], [[0, 72, 30], [2, 0, 4]],
      [[-20, 30, 36], [6, 0, 6]], [[30, 12, 30], [16, 3, 14]], [[24, 10, 26], [16, 3, 15]], [[-40, 14, 22], [-25, 1, 3]], [[10, 14, 30], [4, 1, 13]],
      [[46, 18, 34], [26, 1, 14]], [[-36, 18, 30], [-20, 1, 4]], [[50, 42, 56], [0, 0, 4]]],
    inc: [
      { id: 'I1', p: [16, 5.4, 16], score: 74, score2: [6.1, 85], from: 2, done: 10.2, name: 'Families on rooftops' },
      { id: 'I2', p: [-6.5, 1.6, 1.8], score: 52, from: 2.1, done: 9.6, name: 'Car off the low bridge' },
      { id: 'I3', p: [30.4, 4.4, 19.2], score: 56, from: 2.2, done: 10.9, name: 'East Clinic flooding' },
      { id: 'I4', p: [-19.2, 2.2, -5.6], score: 25, from: 2.3, done: 9, name: 'Electric shock, substation' },
      { id: 'I5', p: [-24, 3, 5], score: 73, from: 8, rank: 8.15, done: 11.9, name: 'Bus in underpass, 22 people' },
    ],
    rank: 3,
    dup: { to: 'I1', at: 7, from: [24, 10, 24], text: 'Social media: elderly couple, first floor' },
    gaps: [{ id: 'I5', a: 8.15, b: 10.9, text: 'Gap: no free boat' }],
    places: [['Relief camp (school)', [-16, 6, 16], 9.1, 10.5], ['Civil Hospital', [-30.4, 8, -17.6], 10.1, 10.9]],
    veh: [
      { id: 'NDRF boat', kind: 'boat', path: [[0, 0], [6, 7], [14.5, 12.8]], go: [4.25, 6.4], back: [9.05, 9.9], backPath: [[6, 12], [-5, 12]] },
      { id: 'Boat 1', kind: 'boat', path: [[-34, 0], [-10, .6]], go: [4.3, 6.2], back: [11, 11.6], backPath: [[-16, .4], [-23, 3.2]] },
      { id: 'Boat 2', kind: 'boat', path: [[34, 0], [33, 10], [31.5, 16]], go: [4.3, 6], back: [10, 10.8], backPath: [[26, 14], [12, 8], [-4, 9]] },
      { id: 'Rope rescue', kind: 'rescue', path: [[-24, -30], [-24, -8], [-10, -8]], go: [4.35, 5.6] },
      { id: 'Ambulance 1', kind: 'amb', path: [[-30, -24], [-24, -24], [-24, -8], [-19.5, -8]], go: [4.35, 5.3] },
      { id: 'Ambulance 2', kind: 'amb', path: [[-40, 24], [-24, 24], [-24, 12], [-11, 12]], go: [9.3, 9.9], back: [10.1, 10.9], backPath: [[-24, 12], [-24, -8], [-24, -24], [-30, -24]] },
    ],
    fires: [], sprays: [],
    clear: (x, z) => z === 0 || (x === -16 && z === 16) || (x === 16 && z === 16) || (x === 32 && z === 16) || (x === -32 && z === -16),
    build(B) {
      B.grid(this.clear, 9);
      const R = B.R;
      // river banks and river
      B.box(1100, .06, 12, B.mat(0x2f4a36), 0, .04, 0, false);
      R.river = B.box(1100, .2, 7, B.mat(0x3d6f8f, { roughness: .2, metalness: .1, transparent: true, opacity: .92 }), 0, .1, 0, false);
      // flood water over the east bank, starting just under the ground
      R.flood = B.box(56, .2, 25, B.mat(0x3d6f8f, { roughness: .15, metalness: .1, transparent: true, opacity: .86 }), 20, -.3, 15.5, false);
      R.under = B.box(6, .2, 6, B.mat(0x3d6f8f, { roughness: .15, transparent: true, opacity: .86 }), -24, -.3, 5, false);
      R.river.userData.ssr = .85; R.flood.userData.ssr = .9; R.under.userData.ssr = .9;
      // bridges where the roads cross the river; the low one at x = -8 goes under
      for (const x of B.gridXs.filter(x => x !== -8)) { B.box(4.2, .4, 8, B.mat(0x6a6670), x, 1.6, 0); B.box(.2, .6, 8, B.mat(0x8f877b), x - 2, 2.1, 0); B.box(.2, .6, 8, B.mat(0x8f877b), x + 2, 2.1, 0); }
      B.box(4.2, .3, 8, B.mat(0x6a6670), -8, .55, 0);
      R.car = new THREE.Group(); R.car.position.set(-6.5, .4, 1.8); B.scene.add(R.car);
      B.box(1.6, 1, 3, B.mat(0xc8371e), 0, .5, 0, true, R.car); B.box(1.5, .5, 1.6, B.mat(0x8fc3e0, { roughness: .2 }), 0, 1.1, -.2, true, R.car);
      // Riverside colony houses with pitched roofs, and the clinic
      R.roofs = [];
      const cols = [0xd8b48a, 0xc98e6a, 0xe0cfa8, 0xb9a48a];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const x = 11 + i * 5, z = 11 + j * 5, h = 2.6 + (i + j) % 2;
        B.cutaway({ x, z, w: 3.4, d: 3.4, floors: 1, fh: h, kind: 'house', roof: false, glass: cols[(i + j) % 4], glassOp: .62, frame: 0x8a6a50, slab: 0xb9a48a, seed: i * 3 + j + 1 });
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 4), B.mat(0x7a3a2c)); roof.position.set(x, h + .8, z); roof.rotation.y = Math.PI / 4; roof.castShadow = true; roof.userData.noOcc = true; B.scene.add(roof);
        R.roofs.push([x, h + .4, z]);
      }
      B.cutaway({ x: 30.4, z: 19.2, w: 7, d: 6, floors: 2, fh: 2, kind: 'clinic', glass: 0xd6e4ea, glassOp: .2, slab: 0xd9d4cc, frame: 0xb9b3aa, floor: 0xcfc8bc, seed: 12 }); B.sign('EAST CLINIC', 4, .6, [30.4, 3.6, 16.1]); B.hazard(30.4, 2.4, 19.2);
      // relief camp school on higher ground, with tents
      B.cutaway({ x: -16, z: 20, w: 10, d: 5, floors: 2, fh: 1.7, kind: 'camp', glass: 0xc9d8e0, glassOp: .2, slab: 0xc9a77c, frame: 0x9a6a3a, seed: 13 });
      for (const [x, z] of [[-20, 13], [-16, 13], [-12, 13]]) { const t = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.8, 4), B.mat(0x2a78b5)); t.position.set(x, .9, z); t.rotation.y = Math.PI / 4; B.scene.add(t); }
      B.sign('RELIEF CAMP', 4, .6, [-16, 3.2, 17.4]);
      // substation with transformers behind a fence
      for (const x of [-21, -19, -17]) B.box(1.4, 1.8, 1.4, B.mat(0x7c7a84, { metalness: .4 }), x, .9, -5.5);
      B.box(7, 1.2, .1, B.mat(0x55525e), -19, .6, -3.8);
      // bus in the flooded underpass
      R.bus = B.box(2.2, 2.4, 7, B.mat(0xe2b23a), -24, 1.2, 5);
      B.hospital([-30.4, 3, -17.6], 8, 6, [-30.4, 4.6, -14]);
      B.trees([[-30, 2], [-36, 5], [-12, 22], [-22, 24], [-6, -14], [-36, -8]]);
      // people: families on roofs, then on the boat, then at the camp
      R.fam = [0, 1, 2, 3, 4, 5].map(k => B.person(k));
      R.pass = [0, 1, 2, 3].map(k => B.person(k + 1));
      R.rain = B.rain();
    },
    update(B, s, time) {
      const R = B.R, rise = ease(at(s, 1, 1.8)) * 1.3 + ease(at(s, 6, 6.6)) * .7 - ease(at(s, 11.2, 12.2)) * 1.6;
      R.level = .1 + rise;
      R.flood.position.y = -.3 + rise * 1.05 + Math.sin(time * 1.3) * .03; R.flood.visible = rise > .02;
      R.river.position.y = .1 + rise * .7 + Math.sin(time * 1.1) * .02;
      R.under.position.y = -.3 + 1.7 * ease(at(s, 7.8, 8.3)) * (1 - ease(at(s, 11.6, 12.2)));
      R.car.position.set(-6.5 + ease(at(s, 1.4, 2)) * 1.5, .4 + rise * .5 + Math.sin(time * 2) * .05, 1.8);
      R.car.rotation.set(Math.sin(time) * .06, .5 * ease(at(s, 1.4, 2)), Math.sin(time * 1.3) * .05);
      R.car.visible = s < 9.8;
      // families wait on the roofs, then ride the NDRF boat to the camp
      const boat = B.veh[0].g.position;
      R.fam.forEach((g, j) => {
        const r = R.roofs[[0, 1, 3, 4, 2, 5][j]], on = at(s, 9.02 + j * .02, 9.1 + j * .02), walk = at(s, 9.9, 10.3);
        g.visible = s > 2 && s < 10.6;
        if (on <= 0) g.position.set(r[0] + (j % 2 ? .4 : -.4), r[1] + .5, r[2]);
        else if (walk <= 0) g.position.set(boat.x + (j % 3 - 1) * .4, boat.y + .3, boat.z + (j > 2 ? .5 : -.5));
        else g.position.set(-5 - 9 * ease(walk) + (j % 3) * .5, 0, 12 + j * .3);
      });
      R.pass.forEach((g, j) => {
        const off = at(s, 11.4 + j * .1, 11.6 + j * .1), b1 = B.veh[1].g.position;
        g.visible = s > 8 && s < 11.9;
        g.position.set(off > 0 ? b1.x + (j - 1.5) * .4 : -24 + (j - 1.5) * .45, off > 0 ? b1.y + .3 : 2.5, off > 0 ? b1.z : 5);
      });
      B.updateRain(R.rain, time, 1 - at(s, 11, 12));
    },
  };

  // =====================================================================================
  // Page plumbing (works without 3D)
  // =====================================================================================
  let key = 'hotel', S = STORIES.hotel, N = S.steps.length;
  const visible = () => !section.hidden;
  function progress() { const r = story.getBoundingClientRect(), total = story.offsetHeight - stage.offsetHeight; return clamp(-r.top / Math.max(1, total)); }
  const sOf = p => Math.min(N - 1, p * (N - 0.35));
  function scrollToS(s, smooth) {
    const total = story.offsetHeight - stage.offsetHeight, top = story.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + (s / (N - 0.35)) * total + 2, behavior: smooth ? 'smooth' : 'auto' });
  }
  let rails = [];
  function setupStory() {
    N = S.steps.length;
    story.style.height = (N * 70 + 30) + 'vh';           // about two-thirds of a screen of scrolling per step
    $('simTitle').textContent = S.title; $('simLede').textContent = S.lede + ' Scroll down to move through each step, scroll up to rewind, or press Play.';
    $('rail').innerHTML = S.steps.map((st, k) => `<li><button type="button" data-k="${k}" aria-label="Step ${k + 1}: ${st[0]}" title="${st[0]}"></button></li>`).join('');
    rails = [...$('rail').querySelectorAll('button')];
    for (const b of document.querySelectorAll('[data-story]')) b.setAttribute('aria-pressed', b.dataset.story === key);
    lastStep = -1;
  }
  $('rail').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { stopPlay(); scrollToS(+b.dataset.k + .02, true); } });

  let lastStep = -1;
  const pad2 = n => String(n).padStart(2, '0');
  function setHud(k) {
    const h = S.hud[k];
    $('hud').innerHTML = [['Time', h[0]], ['Open incidents', h[1]], ['People at risk', h[2], h[2] > 0], ['Injured', h[3], h[3] > 0], ['Teams free', `${h[4]}/${S.teams}`]]
      .map(([l, v, hot]) => `<div class="${hot ? 'hot' : ''}"><span>${l}</span><b>${v}</b></div>`).join('');
    rails.forEach((b, j) => { b.classList.toggle('on', j === k); b.classList.toggle('done', j < k); });
  }
  function caption(s) {
    if (ok && tour.mode === 'tour') return;          // the closing tour writes its own caption
    const k = Math.floor(s), [t, x] = S.steps[k];
    if (k !== lastStep) {
      lastStep = k;
      $('scN').textContent = `${S.name} · Step ${pad2(k + 1)} / ${pad2(N)}`; $('scTitle').textContent = t; $('scText').textContent = x;
      setHud(k);
    }
    $('scBar').style.width = ((s + 1) / N * 100) + '%';
    $('cue').style.opacity = s < .05 ? 1 : 0;
  }

  // Play scrolls the page for the person, about four seconds a step
  let playing = false, playLast = 0, playS = 0;
  function stopPlay() { playing = false; $('simPlay').textContent = 'Play'; }
  function playTick(t) {
    if (!playing) return;
    const dt = playLast ? Math.min(250, t - playLast) : 16; playLast = t;
    playS = Math.min(N - 1, playS + dt / 4200);
    if (!visible()) return stopPlay();
    scrollToS(playS);
    if (playS >= N - 1) return stopPlay();
    requestAnimationFrame(playTick);
  }
  $('simPlay').addEventListener('click', () => {
    if (playing) return stopPlay();
    playS = sOf(progress()); if (playS >= N - 1.01) playS = 0;
    playing = true; playLast = 0; $('simPlay').textContent = 'Pause'; requestAnimationFrame(playTick);
  });
  for (const ev of ['wheel', 'touchstart']) addEventListener(ev, () => { if (playing) stopPlay(); }, { passive: true });
  $('simReplay').addEventListener('click', () => { stopPlay(); scrollToS(0, true); });

  function choose(k, scroll = true) {
    if (!STORIES[k]) return;
    stopPlay();
    const changed = k !== key;
    key = k; S = STORIES[k]; setupStory();
    if (changed && ok) buildScene();
    if (scroll) { const top = story.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph')) || 108); scrollTo({ top: Math.max(0, top - 220) }); }
    smoothS = 0; caption(sOf(progress()));
  }
  $('simChapters').addEventListener('click', e => { const b = e.target.closest('[data-story]'); if (b) choose(b.dataset.story); });

  // =====================================================================================
  // 3D
  // =====================================================================================
  let renderer, scene, camera, ok = false, post = null, PS = null;
  const B = { R: {}, glow: 1 };
  const QS = location.search, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fxOn = (() => { try { return localStorage.getItem('rs.fx') !== '0'; } catch (e) { return true; } })();
  function fail() { $('simFail').hidden = false; canvas.hidden = true; }
  function init() {
    if (ok) return;
    if (!window.THREE) return fail();
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return fail(); }
    ok = true;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    camera = new THREE.PerspectiveCamera(42, 1, .5, 1000);
    B.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    // cinematic effects (screen-space reflections and the anamorphic lens) need the effects module and WebGL 2 or a fallback
    if (window.RSFX && !/simfx=off/.test(QS)) { try { post = RSFX.Post(THREE, renderer, { hdr: !/simfx=ldr/.test(QS) }); } catch (e) { post = null; } }
    syncFxBtn();
    buildScene();
    new ResizeObserver(size).observe(stage); size();
    requestAnimationFrame(loop);
  }
  const bufSize = new (window.THREE ? THREE.Vector2 : Object)();
  function size() {
    if (!ok) return;
    const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < 600 ? 58 : 42; camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(bufSize);
    if (post) post.setSize(bufSize.x, bufSize.y);
    if (PS) PS.setScale(bufSize.y, camera.fov);
  }
  const useFx = () => !!(post && fxOn);
  function syncFxBtn() {
    const b = $('simFx'); if (!b) return;
    b.hidden = !post; b.setAttribute('aria-checked', String(useFx()));
  }
  $('simFx')?.addEventListener('click', () => {
    fxOn = !fxOn; try { localStorage.setItem('rs.fx', fxOn ? '1' : '0'); } catch (e) {}
    syncFxBtn(); if (ok) { const keep = smoothS; buildScene(); smoothS = keep; tour.cut = true; }
  });

  function dispose() {
    if (!scene) return;
    scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } });
    $('simLabels').innerHTML = '';
  }

  // ---------- builders shared by the stories ----------
  B.mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .8, metalness: .05 }, o));
  B.basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
  B.box = (w, h, d, m, x = 0, y = 0, z = 0, shadow = true, parent = scene) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
    if (shadow) { b.castShadow = true; b.receiveShadow = true; } parent.add(b); return b;
  };
  B.windows = (lit, cols = 4, rows = 8, wall = '#3a3446', glass) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = wall; g.fillRect(0, 0, 128, 256);
    const cw = 128 / cols, rh = 256 / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const on = ((i * 7 + j * 13) % 10) / 10 < lit;
      g.fillStyle = glass ? (((i * 3 + j) % 4) ? glass : '#c9d6df') : on ? (((i + j) % 3) ? '#f6d68c' : '#fbe7b0') : '#1d1a26';
      g.fillRect(i * cw + cw * .2, j * rh + rh * .22, cw * .6, rh * .5);
    }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = B.aniso || 1;
    if (!glass && lit > 0) {          // the same windows, lit ones only, on black: the emissive map that makes them glow at night
      const e = document.createElement('canvas'); e.width = 128; e.height = 256; const ge = e.getContext('2d');
      ge.fillStyle = '#000'; ge.fillRect(0, 0, 128, 256);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (((i * 7 + j * 13) % 10) / 10 < lit) { ge.fillStyle = ((i + j) % 3) ? '#f6d68c' : '#fbe7b0'; ge.fillRect(i * cw + cw * .2, j * rh + rh * .22, cw * .6, rh * .5); }
      const te = new THREE.CanvasTexture(e); te.encoding = THREE.sRGBEncoding; te.wrapS = te.wrapT = THREE.RepeatWrapping; t.glowTex = te;
    }
    return t;
  };
  B.sign = (text, w, h, p) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 48; const g = c.getContext('2d');
    g.fillStyle = '#191720'; g.fillRect(0, 0, 320, 48); g.fillStyle = '#f3c86b'; g.font = 'bold 26px Arial'; g.textAlign = 'center'; g.fillText(text, 160, 34);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    B.box(w, h, .1, B.basic(0xffffff, { map: t }), ...p, false);
  };
  B.hospital = (p, w, h, crossAt) => {
    B.occ(B.box(w, h * 1, 6, B.mat(0xd9d4cc, { map: B.windows(.8, 5, 4, '#b9b3aa') }), p[0], h / 2, p[2]));
    const cross = new THREE.Group(); B.box(1.8, .5, .1, B.basic(0xe23a2d), 0, 0, 0, false, cross); B.box(.5, 1.8, .1, B.basic(0xe23a2d), 0, 0, 0, false, cross);
    cross.position.set(...crossAt); scene.add(cross);
  };
  B.trees = list => {
    const trunk = B.mat(0x4a3a2c), leaf = B.mat(0x2f5a3a);
    for (const [x, z] of list) { B.box(.3, 1.2, .3, trunk, x, .6, z); const c = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), leaf); c.position.set(x, 1.9, z); c.castShadow = true; scene.add(c); B.occ(c); }
  };
  B.lamps = list => { for (const [x, z] of list) { B.box(.12, 3, .12, B.mat(0x55525e), x, 1.5, z); const l = new THREE.Mesh(new THREE.SphereGeometry(.25, 8, 6), B.basic(new THREE.Color(0xffd98a).multiplyScalar(B.glow > 1 ? 3.4 : 1))); l.position.set(x, 3.05, z); scene.add(l); } };
  B.person = k => {
    const cols = [0xf4ead8, 0xe8b98a, 0xc8d6f0, 0xf2c4c4, 0xd8e8c0, 0xf0d070], g = new THREE.Group(), m = B.mat(cols[k % cols.length]);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.14, .17, .55, 8), m); body.position.y = .3; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), m); head.position.y = .7; g.add(head);
    g.traverse(o => o.castShadow = true); g.visible = false; scene.add(g); return g;
  };
  // ---------- see-through buildings: glass walls, floors, rooms, furniture and people ----------
  // o: { x, z, w, d, floors, fh, y, kind (or kinds per floor), glass, frame, night, parent, seed }
  const figCols = [0xf4ead8, 0xe8b98a, 0xc8d6f0, 0xf2c4c4, 0xd8e8c0, 0xf0d070, 0x9ec5e8, 0xe8a0a0];
  B.fig = (parent, x, y, z, k = 0, pose = 'stand', sc = 1) => {
    const g = new THREE.Group(), m = B.mat(figCols[k % figCols.length]), skin = B.mat(0xc99a78);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .5, 7), m), head = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), skin);
    if (pose === 'lie') { body.rotation.z = Math.PI / 2; body.position.set(0, .14, 0); head.position.set(.36, .16, 0); }
    else if (pose === 'sit') { body.position.y = .42; head.position.y = .8; }
    else { body.position.y = .27; head.position.y = .64; }
    g.add(body, head); g.position.set(x, y, z); g.scale.setScalar(sc); parent.add(g); return g;
  };
  B.hazard = (x, y, z) => { const h = new THREE.Object3D(); h.position.set(x, y, z); scene.add(h); (B.R.hazards ||= []).push(h); return h; };   // a point inside a building the camera must see
  B.cutaway = o => {
    const g = new THREE.Group(), W = o.w, D = o.d, fh = o.fh, H = o.floors * fh, rand = seeded(o.seed || 5);
    g.position.set(o.x, o.y || 0, o.z); (o.parent || scene).add(g);
    const slabM = B.mat(o.slab || 0x9a958f), frameM = B.mat(o.frame || 0x3a3742, { metalness: .3, roughness: .5 });
    const glassM = B.mat(o.glass || 0x9cc4dc, { transparent: true, opacity: o.glassOp ?? .16, roughness: .05, metalness: .3, depthWrite: false });
    const lightM = B.basic(o.night ? 0xffe2a6 : 0xf4f1ea), floorM = B.mat(o.floor || 0x8a7560, { roughness: .9 });
    g.userData.floors = [];
    for (let i = 0; i < o.floors; i++) {
      const y = i * fh, f = new THREE.Group(); f.position.y = y; g.add(f); g.userData.floors.push(f);
      const slab = B.box(W, .16, D, slabM, 0, .08, 0, true, f); slab.userData.slab = true;
      B.box(W - .3, .02, D - .3, floorM, 0, .17, 0, false, f);
      B.box(W + .08, .1, D + .08, frameM, 0, .05, 0, false, f);         // floor edge band
      const kind = Array.isArray(o.kind) ? o.kind[Math.min(i, o.kind.length - 1)] : o.kind;
      ROOMS[kind]?.(f, W, D, fh, rand, lightM, o);
      slab.userData.kids = []; f.traverse(m => { if (m.isMesh && m !== slab) slab.userData.kids.push(m); });   // a floor's rooms fade with it
    }
    if (o.roof !== false) {
    const roof = B.box(W + .2, .24, D + .2, frameM, 0, H + .12, 0, true, g); roof.userData.slab = true;
    B.box(W + .2, .4, .12, frameM, 0, H + .44, D / 2 + .04, true, g); B.box(W + .2, .4, .12, frameM, 0, H + .44, -D / 2 - .04, true, g);
    B.box(.12, .4, D + .2, frameM, W / 2 + .04, H + .44, 0, true, g); B.box(.12, .4, D + .2, frameM, -W / 2 - .04, H + .44, 0, true, g);
    }
    // columns, mullions and glass on all four sides
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.box(.22, H, .22, frameM, sx * W / 2, H / 2, sz * D / 2, true, g);
    const mull = (len, along) => { const n = Math.max(1, Math.round(len / 1.4)); for (let k = 1; k < n; k++) { const t = -len / 2 + k * len / n; for (const sd of [1, -1]) along ? B.box(.07, H, .07, frameM, t, H / 2, sd * D / 2, false, g) : B.box(.07, H, .07, frameM, sd * W / 2, H / 2, t, false, g); } };
    mull(W, true); mull(D, false);
    for (const sd of [1, -1]) { B.box(W, H, .04, glassM, 0, H / 2, sd * D / 2, false, g); B.box(.04, H, D, glassM, sd * W / 2, H / 2, 0, false, g); }
    g.traverse(m => { if (m.isMesh && !m.userData.slab) m.userData.noOcc = true; });
    return g;
  };
  // what each kind of floor has inside
  const ROOMS = {
    hotel(f, W, D, fh, rand, lightM, o) {                 // rooms either side of a corridor, beds and sleeping guests
      const wallM = B.mat(0xd9cfc0), bedM = B.mat(0xf3efe8), headM = B.mat(0x6d4c3d), h = fh * .82, x0 = -W / 2 + (o.core ? 1.6 : .2);
      const n = Math.max(2, Math.floor((W / 2 - x0 + W / 2) / 1.9)), rw = (W / 2 - x0) / n;
      for (const sd of [1, -1]) {
        B.box(W - .3 - (o.core ? 1.4 : 0), h, .06, wallM, (o.core ? .7 : 0), .18 + h / 2, sd * .55, false, f);
        for (let k = 0; k < n; k++) {
          const cx = x0 + rw * (k + .5), cz = sd * (D / 4 + .3);
          if (k) B.box(.06, h, D / 2 - .7, wallM, x0 + rw * k, .18 + h / 2, sd * (D / 4 + .2), false, f);
          B.box(.9, .22, 1.2, bedM, cx, .3, cz + sd * .2, false, f); B.box(.9, .35, .08, headM, cx, .4, cz + sd * .8, false, f);
          if (rand() < .55) B.fig(f, cx - .1, .36, cz + sd * .1, k, 'lie', .8);
          B.box(.5, .03, .5, lightM, cx, fh - .05, cz, false, f);
        }
      }
      if (o.core) B.box(1.3, h, D - .4, B.mat(0x5d5866, { transparent: true, opacity: .5 }), -W / 2 + .8, .18 + h / 2, 0, false, f);   // stair core
    },
    lobby(f, W, D, fh, rand, lightM) {                    // reception desk, sofas, a few people
      B.box(3, .6, .6, B.mat(0x6d4c3d), 0, .48, -D / 2 + 1, false, f);
      for (const x of [-2.4, 2.4]) { B.box(1.6, .35, .7, B.mat(0x8c3b3b), x, .35, 1, false, f); B.box(1.6, .4, .15, B.mat(0x8c3b3b), x, .55, .6, false, f); }
      B.fig(f, 0, .18, -D / 2 + .55, 2); B.fig(f, -1.2, .18, 1.8, 4);
      for (const x of [-2, 0, 2]) B.box(.8, .03, .8, lightM, x, fh - .05, 0, false, f);
    },
    kitchen(f, W, D, fh, rand, lightM) {                  // counters, stoves, a fridge
      const st = B.mat(0xb8bcc4, { metalness: .6, roughness: .35 });
      B.box(W - .8, .7, .6, st, 0, .53, -D / 2 + .6, false, f); B.box(.6, .7, D - 1.6, st, -W / 2 + .6, .53, 0, false, f);
      B.box(1.6, .7, .9, st, .6, .53, .3, false, f);
      for (const x of [-1.2, -.4, .4]) B.box(.5, .04, .4, B.basic(0x222222), x, .9, -D / 2 + .6, false, f);
      B.box(.8, 1.6, .7, B.mat(0xe8e8e8), W / 2 - .7, .98, -D / 2 + .6, false, f);
      for (const x of [-1.5, 1.5]) B.box(.6, .03, .6, lightM, x, fh - .05, 0, false, f);
    },
    flat(f, W, D, fh, rand, lightM) {                     // two flats per floor: sofa, table, bed, people
      const wallM = B.mat(0xe2d6c4), h = fh * .8;
      B.box(.08, h, D - .4, wallM, 0, .18 + h / 2, 0, false, f);
      for (const sd of [-1, 1]) {
        const cx = sd * W / 4;
        B.box(.08, h, D / 2 - .2, wallM, cx, .18 + h / 2, -D / 4, false, f);
        B.box(1.6, .35, .7, B.mat([0x5b7c99, 0x9b5b4a, 0x6b8f5e][Math.floor(rand() * 3)]), cx - sd * .6, .35, D / 2 - 1, false, f);
        B.box(1, .45, .8, B.mat(0x8b6a4e), cx + sd * .9, .4, .4, false, f);
        B.box(1.1, .25, 1.6, B.mat(0xf1ece3), cx + sd * .5, .3, -D / 4 - .3, false, f);
        if (rand() < .7) B.fig(f, cx - sd * .4, .18, .6, Math.floor(rand() * 8), rand() < .5 ? 'sit' : 'stand', .9);
        B.box(.5, .03, .5, lightM, cx, fh - .05, 0, false, f);
      }
    },
    office(f, W, D, fh, rand, lightM) {                   // rows of desks with screens and people
      const deskM = B.mat(0xd8d2c6), scr = B.basic(0x1f2a38), core = B.mat(0x6f6b75);
      B.box(1.4, fh * .85, 1.6, core, 0, .18 + fh * .42, 0, false, f);
      for (const x of [-W / 2 + 1.2, W / 2 - 1.2]) for (const z of [-D / 2 + 1.1, 0, D / 2 - 1.1]) {
        B.box(1.3, .08, .7, deskM, x, .62, z, false, f); B.box(1.2, .44, .6, B.mat(0x77737d), x, .4, z, false, f);
        B.box(.45, .3, .04, scr, x, .82, z - .2, false, f);
        if (rand() < .6) B.fig(f, x, .18, z + .55, Math.floor(rand() * 8), 'sit', .85);
      }
      for (const x of [-W / 4, W / 4]) B.box(1.2, .03, .4, lightM, x, fh - .05, 0, false, f);
    },
    class(f, W, D, fh, rand, lightM) {                    // desks in rows, children, a board
      B.box(W * .5, .7, .05, B.mat(0x2e4a3a), 0, .9, -D / 2 + .25, false, f);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
        const x = -W / 2 + 1.3 + i * (W - 2.6) / 4, z = -.2 + j * 1.2;
        B.box(.8, .4, .45, B.mat(0xc9a77c), x, .38, z, false, f);
        if (rand() < .75) B.fig(f, x, .18, z + .45, i + j, 'sit', .7);
      }
      for (const x of [-W / 4, W / 4]) B.box(1.2, .03, .5, lightM, x, fh - .05, 0, false, f);
    },
    clinic(f, W, D, fh, rand, lightM) {                   // beds with patients behind curtains
      const cur = B.mat(0x8fc6c0, { transparent: true, opacity: .6 });
      for (let i = 0; i < 3; i++) {
        const x = -W / 2 + 1.2 + i * (W - 2.4) / 2;
        B.box(.9, .4, 1.8, B.mat(0xf3f3f0), x, .38, -D / 2 + 1.3, false, f);
        B.fig(f, x - .05, .58, -D / 2 + 1.2, i + 2, 'lie', .8);
        if (i) B.box(.04, fh * .7, 2, cur, x - (W - 2.4) / 4, .18 + fh * .35, -D / 2 + 1.3, false, f);
      }
      B.fig(f, 0, .18, .9, 6); B.fig(f, 1.4, .18, 1.2, 1);
      for (const x of [-W / 4, W / 4]) B.box(1, .03, .5, lightM, x, fh - .05, 0, false, f);
    },
    house(f, W, D, fh, rand, lightM) {                    // one room: table, chairs, a cupboard
      B.box(1, .45, .7, B.mat(0x8b6a4e), 0, .4, 0, false, f);
      B.box(.5, 1.1, .4, B.mat(0x6d4c3d), -W / 2 + .5, .73, -D / 2 + .4, false, f);
      B.box(1.1, .25, 1.4, B.mat(0xf1ece3), W / 2 - .7, .3, -D / 2 + .9, false, f);
      B.box(.4, .03, .4, lightM, 0, fh - .05, 0, false, f);
    },
    camp(f, W, D, fh, rand, lightM) {                     // a school hall used as a relief camp: mats and people
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
        const x = -W / 2 + 1 + i * (W - 2) / 5, z = -.9 + j * 1.8;
        B.box(.7, .06, 1.2, B.mat([0x2a78b5, 0xc8371e, 0xe0a020][(i + j) % 3]), x, .21, z, false, f);
        if (rand() < .6) B.fig(f, x, .24, z, i + j, rand() < .5 ? 'lie' : 'sit', .75);
      }
      for (const x of [-W / 4, W / 4]) B.box(1.2, .03, .5, lightM, x, fh - .05, 0, false, f);
    },
  };
  B.ladder = () => {
    const g = new THREE.Group(), lm = B.mat(0xd9d4cc, { metalness: .4, roughness: .4 }); scene.add(g);
    for (const sx of [-.25, .25]) B.box(.08, .08, 1, lm, sx, 0, .5, true, g);
    for (let k = 1; k < 10; k++) B.box(.5, .05, .05, lm, 0, 0, k / 10, true, g);
    return g;
  };
  B.rain = () => {
    const n = 700, pos = new Float32Array(n * 6), seeds = [];
    for (let k = 0; k < n; k++) seeds.push([(Math.random() - .5) * 120, Math.random() * 40, (Math.random() - .5) * 90]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fb8d8, transparent: true, opacity: .35 })); scene.add(lines);
    return { lines, seeds, pos };
  };
  B.updateRain = (r, time, amt) => {
    r.lines.visible = amt > .02; r.lines.material.opacity = .35 * amt;
    if (!r.lines.visible) return;
    r.seeds.forEach(([x, y0, z], k) => { const y = 40 - ((time * 26 + y0) % 40); r.pos.set([x, y, z, x + .25, y + 1.1, z], k * 6); });
    r.lines.geometry.attributes.position.needsUpdate = true;
  };
  // ---------- the city: every cell between roads gets buildings or a park, out to the horizon ----------
  const OCC = [];          // meshes that fade when they come between the camera and what a step is about
  B.occ = m => { m.updateMatrixWorld(); m.userData.box = new THREE.Box3().setFromObject(m).expandByScalar(.3); m.userData.fade = 1; OCC.push(m); return m; };
  const matCache = {};
  function bMat(tex, rx, ry) {
    const k = tex.uuid + rx + 'x' + ry;
    if (!matCache[k]) {
      const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
      const o = { map: t, roughness: .9 };
      if (B.night && tex.glowTex) { const e = tex.glowTex.clone(); e.needsUpdate = true; e.repeat.set(rx, ry); Object.assign(o, { emissive: 0xffffff, emissiveMap: e, emissiveIntensity: B.glow > 1 ? 1.25 : .55 }); }
      matCache[k] = B.mat(0xffffff, o);
    }
    return matCache[k];
  }
  function city(xs, zs, skip, seed, tall, day) {
    B.roads(xs, zs);
    if (window.RSCity) {
      // varied buildings from one shared atlas: flats, old town rows, offices, glass towers, houses, sheds, parks
      const C = RSCity.build(THREE, { xs, zs, skip, seed, tall, day, night: B.night, glow: B.glow, aniso: B.aniso || 1, hi: innerWidth > 700, cbd: B.cbd });
      C.meshes.forEach(m => scene.add(m));
      C.occ.forEach(m => B.occ(m));
      RSCity.props(THREE, { night: B.night, glow: B.glow }, C).forEach(m => scene.add(m));
      if (C.beacons.length) {
        const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(.22, 8, 6), B.basic(new THREE.Color(0xff2a1a).multiplyScalar(B.glow > 1 ? 5 : 1)), C.beacons.length);
        C.beacons.forEach((p, i) => bm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)));
        bm.userData.noOcc = true; bm.userData.noGB = true; scene.add(bm); B.R.beacons = bm;
      }
      return;
    }
    const rand = seeded(seed), tex = day ? [B.windows(0, 4, 8, '#c9bfae', '#4f6577'), B.windows(0, 3, 6, '#a7a39c', '#41576a'), B.windows(0, 5, 10, '#d8cfc0', '#587083'), B.windows(0, 4, 6, '#b5a48c', '#46596b')] : [B.windows(.35), B.windows(.55, 3, 6, '#3f3a4a'), B.windows(.25, 5, 10, '#35323d'), B.windows(.45, 4, 6, '#4a4458')];
    const parkM = B.mat(0x2d4a34), walkM = B.mat(0x3b3a44, { roughness: .95 }), beacons = [];
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
      const x0 = xs[i - 1] + 1.8, x1 = xs[i] - 1.8, z0 = zs[j - 1] + 1.8, z1 = zs[j] - 1.8, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      if (skip(cx, cz)) continue;
      const far = Math.max(Math.abs(cx) / 60, Math.abs(cz) / 45);
      B.box(w, .08, d, walkM, cx, .04, cz, false);
      if (rand() < .1 && far < 1.4) {                     // a park instead of an empty lot
        B.box(w - 1, .1, d - 1, parkM, cx, .07, cz, false);
        const n = 3 + Math.floor(rand() * 3), pts = [];
        for (let k = 0; k < n; k++) pts.push([cx + (rand() - .5) * (w - 3), cz + (rand() - .5) * (d - 3)]);
        B.trees(pts, true); continue;
      }
      const nx = w > 9 ? 2 : 1, nz = d > 9 ? 2 : 1, cw = w / nx, cd = d / nz;
      for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
        const bw = cw - .8 - rand() * 1.2, bd = cd - .8 - rand() * 1.2, h = 2.5 + rand() * (far > 1 ? tall * 1.6 : tall);
        const ti = Math.floor(rand() * 4), m = bMat(tex[ti], Math.max(1, Math.round(bw / 3)), Math.max(1, Math.min(6, Math.round(h / 3))));
        const bx = x0 + cw * (a + .5), bz = z0 + cd * (c + .5), body = B.box(bw, h, bd, m, bx, h / 2, bz);
        // details that break up the box: shopfront and awning, roof edge, a setback top, rooftop units
        const ex = body.userData.extras = [], top = { y: h }, box = new THREE.Box3();
        if (far < 1.5) { put(ex, 'shop', bx, .65, bz, bw + .12, 1.3, bd + .12); put(ex, 'awn', bx, 1.38, bz, bw + .7, .08, bd + .7, rand()); }
        put(ex, 'cap', bx, h + .15, bz, bw + .3, .3, bd + .3);
        if (h > 6 && rand() < .55) {
          const tw = bw * (.5 + rand() * .2), td = bd * (.5 + rand() * .2), th = 1.5 + rand() * 3;
          put(ex, day ? 'tierD' : 'tierN', bx, h + th / 2, bz, tw, th, td); put(ex, 'cap', bx, h + th + .12, bz, tw + .25, .24, td + .25); top.y = h + th;
          box.setFromCenterAndSize(new THREE.Vector3(bx, h + th / 2, bz), new THREE.Vector3(tw, th, td));
        }
        for (let u = 0, n = 1 + Math.floor(rand() * 2); u < n; u++) put(ex, rand() < .3 ? 'tank' : 'unit', bx + (rand() - .5) * bw * .4, top.y + .5, bz + (rand() - .5) * bd * .4, .9, .7, .8);
        if (top.y > 11) beacons.push([bx + bw * .4, top.y + .5, bz + bd * .4]);
        B.occ(body); if (!box.isEmpty()) body.userData.box.union(box.expandByScalar(.3));
      }
    }
    // one instanced mesh per kind of detail keeps hundreds of buildings cheap to draw
    const shopTex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = day ? '#5d5a63' : '#26232d'; g.fillRect(0, 0, 128, 64);
      for (let k = 0; k < 4; k++) { g.fillStyle = day ? ['#8fb0c4', '#9cbccc', '#86a6ba', '#a5c2d0'][k] : ['#f2c27a', '#e9a95f', '#f6d896', '#d98f52'][k]; g.fillRect(k * 32 + 3, 14, 26, 46); }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
    })();
    const mats = {
      shop: B.mat(0xffffff, { map: shopTex, roughness: .5 }), awn: B.mat(0xffffff, { roughness: .7 }),
      cap: B.mat(day ? 0x8d877d : 0x2a2731), unit: B.mat(day ? 0xa9a9ae : 0x5c5a63, { metalness: .4, roughness: .5 }), tank: B.mat(day ? 0x6f8fa8 : 0x3f4c5a),
      tierD: bMat(tex[0], 2, 2), tierN: bMat(tex[2], 2, 2),
    };
    const awnCols = [0xc8371e, 0x2f7d6a, 0xe0a020, 0x2a78b5, 0x8a4fa0, 0xd8d2c8].map(c => new THREE.Color(c));
    for (const k in mats) {
      const list = EXTRA[k]; if (!list.length) continue;
      const geo = k === 'tank' ? new THREE.CylinderGeometry(.5, .5, 1, 10) : new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(geo, mats[k], list.length);
      list.forEach((e, i) => { im.setMatrixAt(i, e.m); if (k === 'awn') im.setColorAt(i, awnCols[Math.floor(e.c * awnCols.length)]); e.mesh = im; e.i = i; });
      im.castShadow = k !== 'awn'; im.receiveShadow = true; im.frustumCulled = false; im.userData.noOcc = true; scene.add(im);
      list.length = 0;
    }
    // red aviation lights on the tall towers; they blink in the frame loop
    if (beacons.length) {
      const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(.2, 8, 6), B.basic(new THREE.Color(0xff2a1a).multiplyScalar(B.glow > 1 ? 5 : 1)), beacons.length);
      beacons.forEach((p, i) => bm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)));
      bm.userData.noOcc = true; bm.userData.noGB = true; scene.add(bm); B.R.beacons = bm;
    }
  }
  const EXTRA = { shop: [], awn: [], cap: [], unit: [], tank: [], tierD: [], tierN: [] }, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function put(ex, k, x, y, z, w, h, d, c) {
    const e = { m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d)), c };
    EXTRA[k].push(e); ex.push(e);
  }
  // the hotel story's streets: the hotel grounds in the middle, a regular grid outside
  B.hotelCity = () => city([-92, -76, -60, -44, -28, -13, 13, 28, 44, 60, 76, 92], [-86, -70, -54, -38, -22, -10, 10, 22, 38, 54, 70, 86],
    (x, z) => (Math.abs(x) < 15 && Math.abs(z) < 12) || (x === -36 && z === -16), 11, 9);
  // a regular grid matching the scenario maps (roads every 200 map units), extended to the horizon
  B.gridXs = [-88, -72, -56, -40, -24, -8, 8, 24, 40, 56, 72, 88];
  B.grid = (clear, seed) => city(B.gridXs, [-72, -56, -40, -24, -8, 8, 24, 40, 56, 72], clear, seed, 7, true);
  B.roads = (xs, zs) => {
    const roadM = B.mat(B.night ? 0x302f37 : 0x3c3d41, { roughness: .95 });
    const lx = Math.max(...xs.map(Math.abs)) * 2 + 20, lz = Math.max(...zs.map(Math.abs)) * 2 + 20;
    for (const z of zs) B.box(lx, .05, 3.6, roadM, 0, .03, z, false);
    for (const x of xs) B.box(3.6, .05, lz, roadM, x, .035, 0, false);
    // lane dashes and zebra crossings, all in one mesh (they used to be hundreds of little boxes)
    const pos = [], near = (v, list) => list.some(k => Math.abs(v - k) < 2.6);
    const quad = (x, z, w, d, y) => pos.push(x - w / 2, y, z - d / 2, x - w / 2, y, z + d / 2, x + w / 2, y, z + d / 2, x - w / 2, y, z - d / 2, x + w / 2, y, z + d / 2, x + w / 2, y, z - d / 2);
    for (const z of zs) if (Math.abs(z) < 60) for (let x = -lx / 2; x < lx / 2; x += 4) if (!near(x, xs)) quad(x, z, 1.6, .14, .057);
    for (const x of xs) if (Math.abs(x) < 70) for (let z = -lz / 2; z < lz / 2; z += 4) if (!near(z, zs)) quad(x, z, .14, 1.6, .058);
    for (const x of xs) for (const z of zs) {
      if (Math.abs(x) > 62 || Math.abs(z) > 52) continue;
      for (const sg of [-1, 1]) for (let k = 0; k < 6; k++) {
        quad(x - 1.5 + k * .6, z + sg * 2.75, .3, 1.1, .059);          // across the road that runs north-south
        quad(x + sg * 2.75, z - 1.5 + k * .6, 1.1, .3, .059);          // across the road that runs east-west
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const marks = new THREE.Mesh(g, B.mat(B.night ? 0x8e8b84 : 0xd9d5cc, { roughness: .7 })); marks.receiveShadow = true; marks.userData.noOcc = true; scene.add(marks);
  };
  function seeded(s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

  function mkFire(p, size) {
    const g = new THREE.Group(); g.position.set(...p);
    const cols = [0xff5a1f, 0xff8a2b, 0xffc94a]; g.userData.f = [];
    for (let k = 0; k < 7; k++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(.35 + Math.random() * .3, 1.2 + Math.random(), 8), B.basic(new THREE.Color(cols[k % 3]).multiplyScalar(B.glow > 1 ? 4.5 : 1), { transparent: true, opacity: .9, depthWrite: false }));
      m.position.set((Math.random() - .5) * size, .5, (Math.random() - .5) * size * .6); m.userData.ph = Math.random() * 6; g.add(m); g.userData.f.push(m);
    }
    const light = new THREE.PointLight(0xff7a2a, 0, 26, 1.6); light.position.y = 1.2; g.add(light); g.userData.light = light;
    scene.add(g); return g;
  }
  function puffs(p, n, color, opacity) {
    if (PS) n = 0;                    // the particle simulation draws smoke and dust instead
    const out = [], m0 = new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false });
    for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), m0.clone()); m.userData = { seed: Math.random(), base: p }; m.visible = false; scene.add(m); out.push(m); }
    return out;
  }
  function mkVehicle(kind) {
    const g = new THREE.Group(), red = B.mat(0xc8371e, { roughness: .5 }), white = B.mat(0xf1ede6, { roughness: .5 }), orange = B.mat(0xd9731a, { roughness: .5 }), dark = B.mat(0x16141c), glass = B.mat(0x8fc3e0, { roughness: .2, metalness: .3 });
    if (kind === 'boat') {
      B.box(1.6, .6, 3.4, B.mat(0xe8742a, { roughness: .6 }), 0, .3, 0, true, g);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(.8, 1.2, 4), B.mat(0xe8742a)); bow.rotation.set(Math.PI / 2, 0, Math.PI / 4); bow.position.set(0, .3, 2.2); bow.scale.set(1, 1, .5); g.add(bow);
      B.box(1, .7, 1, white, 0, .9, -.4, true, g); B.box(.3, .6, .4, dark, 0, .4, -1.9, true, g);
      const lr = B.box(.25, .15, .25, B.basic(0xff3b30), -.2, 1.35, -.4, false, g), lb = B.box(.25, .15, .25, B.basic(0x3b8bff), .2, 1.35, -.4, false, g);
      g.userData.lights = [lr, lb];
      const glow = new THREE.PointLight(0x3b8bff, 0, 8, 2); glow.position.set(0, 2, 0); g.add(glow); g.userData.glow = glow;
      scene.add(g); return g;
    }
    const body = kind === 'amb' ? white : kind === 'rescue' ? orange : red, L = kind === 'amb' ? 3.2 : 4.2;
    B.box(1.7, 1.3, L, body, 0, 1.0, 0, true, g);
    B.box(1.7, 1.1, 1.1, body, 0, .9, L / 2 + .5, true, g);
    B.box(1.5, .5, .05, glass, 0, 1.15, L / 2 + 1.06, false, g);
    if (kind === 'amb') { B.box(1.72, .25, L, red, 0, .95, 0, false, g); B.box(.1, .6, .6, red, .86, 1.3, -.3, false, g); B.box(.1, .6, .6, red, -.86, 1.3, -.3, false, g); }
    else if (kind === 'rescue') { B.box(1.72, .2, L, white, 0, 1.2, 0, false, g); B.box(1.3, .5, 1.6, dark, 0, 1.9, -.6, true, g); }
    else B.box(1.2, .3, L * .8, B.mat(0x8a8494, { metalness: .5 }), 0, 1.8, -.2, true, g);
    for (const [x, z] of [[-.85, L / 2], [.85, L / 2], [-.85, -L / 2 + .6], [.85, -L / 2 + .6]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .3, 14), dark); w.rotation.z = Math.PI / 2; w.position.set(x, .38, z); g.add(w); }
    const ly = 1.55 + (kind === 'amb' ? 0 : .2);
    const lr = B.box(.35, .18, .25, B.basic(0xff3b30), -.4, ly, L / 2 + .4, false, g), lb = B.box(.35, .18, .25, B.basic(0x3b8bff), .4, ly, L / 2 + .4, false, g);
    g.userData.lights = [lr, lb];
    const glow = new THREE.PointLight(0xff3b30, 0, 9, 2); glow.position.set(0, 2.4, L / 2); g.add(glow); g.userData.glow = glow;
    scene.add(g); return g;
  }
  const cum = pts => { const out = [0]; for (let k = 1; k < pts.length; k++) out.push(out[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); return out; };
  function along(pts, lens, f) {
    const L = lens[lens.length - 1] * f;
    for (let k = 1; k < pts.length; k++) if (L <= lens[k] || k === pts.length - 1) {
      const t = clamp((L - lens[k - 1]) / Math.max(.001, lens[k] - lens[k - 1])), [x1, z1] = pts[k - 1], [x2, z2] = pts[k];
      return { x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, h: Math.atan2(x2 - x1, z2 - z1) };
    }
  }
  function lbl(cls, text) { const el = document.createElement('div'); el.className = 'lbl ' + cls; if (text) el.textContent = text; $('simLabels').append(el); return el; }

  function buildScene() {
    dispose();
    scene = new THREE.Scene(); B.scene = scene; B.R = {}; OCC.length = 0; for (const k in matCache) delete matCache[k];
    const night = key === 'hotel', day = key === 'quake', FXM = window.RSFX;
    B.night = night; B.hdr = useFx() && post.hdr; B.glow = B.hdr ? 2 : 1;
    { let ax = 0, az = 0; for (const [p, t] of S.cam) { ax += p[0] - t[0]; az += p[2] - t[2]; } const L = Math.hypot(ax, az) || 1; B.cbd = [-ax / L * 60, -az / L * 52]; }
    B.exposure = night ? 1.25 : day ? 1 : 1.05;
    // HDR: draw linear light and let the lens pass tone-map; otherwise three tone-maps as it draws
    renderer.toneMapping = B.hdr ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = B.exposure;
    const SKY = night ? { top: 0x04050b, hor: 0x1b1a2e, glow: 0x6a3c44 } : day ? { top: 0x4d82b8, hor: 0xc2d2de, glow: 0xffe6c0 } : { top: 0x26313e, hor: 0x67737f, glow: 0x8d97a2 };
    const sky = FXM ? SKY.hor : night ? 0x141322 : day ? 0x9fb6c9 : 0x5d6a78;
    B.skyCol = new THREE.Color(sky); B.wet = night ? .3 : day ? .08 : .3;
    // fog fades to the sky's horizon colour (as linear light, like the sky dome)
    scene.background = new THREE.Color(sky); scene.fog = FXM ? new THREE.Fog(new THREE.Color(sky).convertSRGBToLinear(), 90, 320) : new THREE.Fog(sky, 80, 190);
    if (FXM) B.skyCol = scene.fog.color.clone();
    const groundCol = night ? 0x23222b : day ? 0x8e8a80 : 0x4a4a50;
    // the sky dome, also turned into an environment map so glass, car paint and wet streets reflect it
    const dome = FXM ? FXM.sky(THREE, SKY.top, SKY.hor, SKY.glow) : null;
    if (dome) { scene.add(dome); if (window.RSCity) { try { B.envRT?.dispose(); B.envRT = RSCity.envMap(THREE, renderer, dome, groundCol); scene.environment = B.envRT.texture; } catch (e) { scene.environment = null; } } }
    const envK = scene.environment ? .75 : 1;
    scene.add(new THREE.HemisphereLight(night ? 0x8a90c8 : day ? 0xdfe8ff : 0xaab4c4, night ? 0x2a2430 : 0x4a4238, (night ? (FXM ? .36 : .55) : day ? .75 : .7) * envK));
    const sun = new THREE.DirectionalLight(night ? 0xb8c4ff : day ? 0xfff0d8 : 0xc8d2e0, night ? (FXM ? .42 : .55) : day ? 1.05 : .55);
    sun.position.set(-30, 50, 25); sun.castShadow = true; sun.shadow.mapSize.set(innerWidth > 900 ? 2048 : 1024, innerWidth > 900 ? 2048 : 1024); sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, far: 150 }); scene.add(sun);
    if (FXM) {
      // ridged fractal mountains around the city; the flat middle of the terrain is the city's ground
      const pal = night ? { ground: groundCol, low: 0x1d2230, mid: 0x232a35, rock: 0x2c2f3a, crest: 0x4a5060 }
        : day ? { ground: groundCol, low: 0x6f7a52, mid: 0x5d6b45, rock: 0x7a6f60, crest: 0xb8b2a6 }
          : { ground: groundCol, low: 0x3d5a40, mid: 0x355238, rock: 0x4f5650, crest: 0x7d8580 };
      B.terrain = FXM.terrain(THREE, { seed: key === 'hotel' ? 11 : key === 'quake' ? 23 : 37, palette: pal, valley: key === 'flood', height: day ? 70 : 82 });
      scene.add(B.terrain);
      PS = FXM.Particles(THREE, innerWidth < 700 ? 4000 : 7000);
      PS.objects.forEach(o => scene.add(o)); PS.setGain(B.hdr ? 1.7 : 1);
      if (night) Object.assign(PS.kinds.smoke, { c0: [.42, .32, .3], c1: [.14, .13, .16] });
      else Object.assign(PS.kinds.smoke, { c0: [.32, .3, .34], c1: [.2, .19, .22] });
      if (renderer.getDrawingBufferSize) { renderer.getDrawingBufferSize(bufSize); PS.setScale(bufSize.y, camera.fov); }
    } else {
      B.terrain = null; PS = null;
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 360), B.mat(groundCol)); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    }

    S.build.call(S, B);
    // the story's own structures (school, office tower, bridges, houses) can fade out of the way too
    scene.updateMatrixWorld(true);
    const own = new Set(OCC), bb = new THREE.Box3(), sz = new THREE.Vector3(), mine = [];
    scene.traverse(o => { if (o.isMesh && !own.has(o) && !o.userData.noOcc && !o.material.transparent) { bb.setFromObject(o).getSize(sz); if (bb.max.y > 1.5 && Math.max(sz.x, sz.y, sz.z) >= 2) mine.push(o); } });
    mine.forEach(B.occ);
    if (scene.environment) { const ei = night ? .9 : day ? .38 : .55; scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) m.envMapIntensity = ei * (m.metalness > .3 ? 1.6 : 1); }); }
    const R = B.R;
    R.fires = S.fires.map(f => ({ g: mkFire(f.p, f.size), f, smoke: puffs(f.p, 16, 0x5d5868, .5) }));
    R.dust = (S.dust || []).map(d => ({ d, puffs: puffs(d.p, 16, d.col ?? 0xa89a88, d.op ?? .55) }));
    R.water = []; const wM = B.basic(0x9fd8ff, { transparent: true, opacity: .8 });
    for (let k = 0; k < (PS ? 0 : 40); k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 6, 4), wM); m.userData.seed = Math.random(); m.visible = false; scene.add(m); R.water.push(m); }

    // incidents: a column whose height shows the score, a glowing head and a pulsing ring
    R.inc = S.inc.map(c => {
      const g = new THREE.Group(); g.position.set(...c.p);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 1, 10), B.basic(0xffffff, { transparent: true, opacity: .55, depthWrite: false })); g.add(col);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 12), B.basic(0xffffff)); g.add(head);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.6, .8, 32), B.basic(0xffffff, { transparent: true, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; g.add(ring);
      scene.add(g);
      return { c, g, col, head, ring, el: lbl('') };
    });
    if (S.dup) { R.dup = new THREE.Mesh(new THREE.SphereGeometry(.38, 14, 10), B.basic(0x4aa3ff)); scene.add(R.dup); R.dupEl = lbl('place', S.dup.text); }
    R.places = S.places.map(p => ({ p, el: lbl('place', p[0]) }));

    // vehicles and their routes
    B.veh = S.veh.map(v => {
      const g = mkVehicle(v.kind === 'ladder' ? 'fire' : v.kind), route = new THREE.Group(); scene.add(route);
      for (let k = 1; k < v.path.length; k++) {
        const [x1, z1] = v.path[k - 1], [x2, z2] = v.path[k];
        if (v.kind === 'boat') { const len = Math.hypot(x2 - x1, z2 - z1), seg = B.box(.5, .06, len, B.basic(0x2f7de1, { transparent: true, opacity: .9 }), (x1 + x2) / 2, 0, (z1 + z2) / 2, false, route); seg.rotation.y = Math.atan2(x2 - x1, z2 - z1); }
        else B.box(Math.abs(x2 - x1) + .5, .06, Math.abs(z2 - z1) + .5, B.basic(0x2f7de1, { transparent: true, opacity: .9 }), (x1 + x2) / 2, .12, (z1 + z2) / 2, false, route);
      }
      return { v, g, route, el: lbl('place', v.id), lens: cum(v.path), back: v.backPath ? [v.path[v.path.length - 1], ...v.backPath] : null };
    });
    B.veh.forEach(o => { if (o.back) o.backLens = cum(o.back); });
    if (PS && S.water) PS.ground = (x, z) => (R.flood.visible && x > -8 && x < 48 && z > 3 && z < 28) ? R.flood.position.y + .1 : Math.abs(z) < 3.5 ? R.river.position.y + .1 : 0;
    smoothS = 0;
    buildShots(); tour.mode = 'story'; tour.next = null; tour.cut = true;
  }

  // ---------- the closing camera tour ----------
  // When the story reaches its last step, the camera revisits every incident, the hospital or camp and each
  // rendering feature, one shot at a time, replaying the moment that mattered. Scrolling back up ends it.
  const tour = { mode: 'story', i: 0, t: 0, fade: 0, next: null, cut: false, start: null };
  let shots = [];
  const SHOT = 5.4, UP = window.THREE ? new THREE.Vector3(0, 1, 0) : null;
  function clearDir(tgt, dist, h, prefer) {
    // the direction around a target with the fewest buildings between the camera and it, nearest the preferred one
    const r = new THREE.Ray(), hp = new THREE.Vector3(), cam = new THREE.Vector3(); let best = prefer, bestN = 1e9;
    for (let k = 0; k <= 16; k++) {
      const a = prefer + Math.PI / 8 * Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      cam.set(tgt.x + Math.sin(a) * dist, tgt.y + h, tgt.z + Math.cos(a) * dist);
      const len = cam.distanceTo(tgt); r.origin.copy(cam); r.direction.copy(tgt).sub(cam).normalize();
      let n = 0;
      for (const m of OCC) { const bx = m.userData.box; if (bx.containsPoint(tgt)) continue; if (bx.containsPoint(cam)) n += 3; else if (r.intersectBox(bx, hp) && cam.distanceTo(hp) < len - 1) n++; }
      if (n < bestN) { bestN = n; best = a; } if (!n) break;
    }
    return new THREE.Vector3(tgt.x + Math.sin(best) * dist, tgt.y + h, tgt.z + Math.cos(best) * dist);
  }
  const awayAngle = p => Math.hypot(p[0], p[2]) < 2 ? .6 : Math.atan2(p[0], p[2]);
  // scene shots woven into the closing tour, captioned as part of the story
  const FEAT = {
    city: ['The whole city', 'Every street, tower and rooftop in the area, now quiet again.'],
    terrain: ['Beyond the city', 'The hills around the city. Reports from the wider area land on the same shared map.'],
    particles: () => S.water ? ['In the rising water', 'Rain and flood water at their worst, just after the dam release upstream.'] : ['At the heart of the fire', 'Flames, smoke and hose spray at the worst moment, when almost every team was already at work.'],
    ssr: () => S.water ? ['At water level', 'The flooded streets as the boat crews saw them.'] : ['From street level', 'The scene from the street, as the crews on the ground saw it.'],
    lens: ['Lights and sirens', 'The first team leaves for the highest-priority incident.'],
  };
  function buildShots() {
    const last = N - 1, hud = k => S.hud[Math.max(0, Math.min(last, Math.floor(k)))], out = [], feats = [];
    const shot = o => Object.assign({ orbit: .32, dolly: .12, fx: {} }, o);
    const fx = !!window.RSFX && !!PS, lensOn = useFx();
    if (fx) {
      out.push(shot({ feat: 'city', s: [last, last], tgt: new THREE.Vector3(0, 2, 0), pos: new THREE.Vector3(70, 72, 92), orbit: .6 }));
      out.push(shot({ feat: 'terrain', s: [last, last], tgt: new THREE.Vector3(0, 24, -300), pos: new THREE.Vector3(-20, 34, 118), orbit: .1, dolly: .05 }));
    }
    // the busiest moment for fire, spray and dust, for the particle and reflection shots
    let pk = 6.5, best = -1;
    for (let x = 1; x < last; x += .1) {
      const v = S.fires.reduce((a, f) => a + f.amt(x), 0) + (S.sprays || []).reduce((a, sp) => a + 1.5 * sp.on(x), 0) + (S.dust || []).reduce((a, d) => a + .5 * d.amt(x), 0);
      if (v > best + 1e-6) { best = v; pk = x; }
    }
    if (best <= 0) pk = Math.min(last - .5, 7.5);    // no fire or dust (the flood): use the time the water is highest
    const fires = S.fires.map(f => [f, f.amt(pk)]).sort((a, b) => b[1] - a[1]), hot = fires[0] && fires[0][1] > .1 ? fires[0][0].p : (S.inc[0] && S.inc[0].p);
    if (fx && hot) {
      const t = new THREE.Vector3(hot[0], hot[1] + 1.4, hot[2]);
      feats.push(shot({ feat: 'particles', s: [pk - .1, pk + .1], tgt: t, pos: clearDir(t, 13, 4.5, awayAngle(hot) + .5) }));
      if (lensOn) {
        // look across open ground at the fire, from the side away from the engine spraying it
        const g = new THREE.Vector3(hot[0], 2.2, hot[2]), sp = (S.sprays || [])[0], ve = sp && S.veh[sp.veh], ve2 = ve && ve.path[ve.path.length - 1];
        const side = ve2 ? Math.atan2(ve2[0] - hot[0], ve2[1] - hot[2]) + Math.PI * .6 : awayAngle(hot) - .3;
        feats.push(shot({ feat: 'ssr', s: [pk - .1, pk + .1], tgt: g, pos: clearDir(g, 28, 2.2, side), orbit: .18, fx: { ground: .95 } }));
      }
    }
    if (lensOn && B.veh[0]) {
      const o = B.veh[0], v = o.v, s0 = v.go[0] + .12, p0 = along(v.path, o.lens, ease(at(s0, v.go[0], v.go[1])));
      feats.push(shot({ feat: 'lens', s: [s0, v.go[0] + .7], follow: 0, off: new THREE.Vector3(Math.sin(p0.h + .5) * 15, 4.5, Math.cos(p0.h + .5) * 15), orbit: .25, dolly: .1, fx: { streak: 1.6, bloom: .7 } }));
    }
    // every incident, most urgent first, at the moment it was being dealt with
    const incs = S.inc.slice().sort((a, b) => b.score - a.score);
    const details = incs.map(c => {
      const rk = c.rank ?? S.rank, x = Math.max(c.from + .6, Math.min(c.done - .45, rk + 4.6)), gap = (S.gaps || []).find(g => g.id === c.id);
      const t = new THREE.Vector3(c.p[0], c.p[1] + 1.4, c.p[2]);
      const text = `Priority score ${c.score}${c.score2 ? `, raised to ${c.score2[1]} as it got worse` : ''}. `
        + (gap ? `It was flagged as a gap (${gap.text.replace(/^Gap:\s*/i, '')}) until help arrived. ` : 'The nearest free team of the right kind was sent. ')
        + `Resolved by ${hud(c.done)[0]}.`;
      return shot({ s: [x - .2, x + .2], tgt: t, pos: clearDir(t, 15, 6, awayAngle(c.p)), title: `${c.id} · ${c.name}`, text });
    });
    // features woven between the incidents so the tour keeps changing pace
    const mid = []; for (let i = 0; i < Math.max(details.length, feats.length); i++) { if (details[i]) mid.push(details[i]); if (feats[i]) mid.push(feats[i]); }
    out.push(...mid);
    for (const [name, p, a, b] of S.places) {
      const t = new THREE.Vector3(...p), care = /hospital|trauma|clinic/i.test(name);
      out.push(shot({ s: [a + .15, Math.max(a + .2, b - .15)], tgt: t, pos: clearDir(t, 20, 8, awayAngle(p)), title: name, text: care ? 'The injured are taken here, to the nearest hospital with free beds. Rescued and treated counts update for everyone as crews report from the scene.' : 'People brought out of danger are taken here, where they are counted, given first aid and kept safe until the water goes down.' }));
    }
    const fin = S.cam[last];
    out.push(shot({ s: [last, last], tgt: new THREE.Vector3(...fin[1]), pos: new THREE.Vector3(...fin[0]), orbit: .7, dolly: .08, title: S.steps[last][0], text: S.steps[last][1] }));
    for (const o of out) if (o.feat) { const f = typeof FEAT[o.feat] === 'function' ? FEAT[o.feat]() : FEAT[o.feat]; o.title = f[0]; o.text = f[1]; }
    shots = out;
    const list = $('simRecap');
    if (list) list.innerHTML = shots.filter(o => !o.feat).map(o => `<li><b>${o.title}</b><span>${o.text}</span></li>`).join('');
    for (const b of document.querySelectorAll('[data-shot]')) b.hidden = !shots.some(o => o.feat === b.dataset.shot);
  }
  const V3 = () => (window.THREE ? new THREE.Vector3() : null), tp = V3(), tt = V3(), off = V3();
  function shotPose(sh, u) {
    if (sh.follow != null && B.veh[sh.follow]) { const g = B.veh[sh.follow].g.position; tt.set(g.x, g.y + 1.3, g.z); off.copy(sh.off); }
    else { tt.copy(sh.tgt); off.copy(sh.pos).sub(sh.tgt); }
    if (!reduced) off.applyAxisAngle(UP, (u - .5) * sh.orbit).multiplyScalar(1 + (.5 - u) * sh.dolly);
    tp.copy(tt).add(off);
  }
  function tourCaption(i, u) {
    const sh = shots[i];
    if (lastStep !== 1000 + i) {
      lastStep = 1000 + i;
      $('scN').textContent = `${S.name} · Recap ${pad2(i + 1)} / ${pad2(shots.length)}`; $('scTitle').textContent = sh.title; $('scText').textContent = sh.text;
      setHud(Math.max(0, Math.min(N - 1, Math.floor(sh.s[0]))));
      for (const b of document.querySelectorAll('[data-shot]')) b.classList.toggle('on', b.dataset.shot === sh.feat);
    }
    $('scBar').style.width = ((i + u) / shots.length * 100) + '%';
    $('cue').style.opacity = 0;
  }
  // features can be opened from the buttons above the story: jump to the end, then start the tour at that shot
  document.querySelectorAll('[data-shot]').forEach(b => b.addEventListener('click', () => {
    stopPlay(); tour.start = b.dataset.shot;
    stage.scrollIntoView({ block: 'nearest' }); scrollToS(N - 1);
  }));

  // ---------- particles: what each story emits this frame ----------
  let prevS = 0;
  function emitParticles(s, dt) {
    const R = B.R;
    R.fires.forEach(({ g, f }, j) => {
      const a = f.amt(s); if (a < .02) return;
      const x = g.position.x, y = g.position.y, z = g.position.z, sz = f.size;
      PS.rate('e' + j, 'ember', [x, y + .5, z], 26 * a * sz, dt, { spread: [sz * .45, .3, sz * .3], vel: [0, 2.4, 0], jitter: [1.1, 1.2, 1.1] });
      PS.rate('s' + j, 'smoke', [x, y + 1.3 * a + .5, z], 4.5 * a * Math.sqrt(sz), dt, { spread: [sz * .35, .25, sz * .25], vel: [0, 1.5, 0], jitter: [.4, .3, .4], size: .55 + sz * .22 });
      PS.rate('k' + j, 'spark', [x, y + .4, z], 5 * a, dt, { spread: [sz * .4, .2, sz * .3], vel: [0, 4.5, 0], jitter: [2.5, 2, 2.5] });
    });
    (S.dust || []).forEach((d, j) => {
      const a = d.amt(s); if (a < .02) return;
      const dark = d.col != null && d.col < 0x808080, sc = d.scale ?? 1, sp = (d.spread ?? 7) * .25;
      PS.rate('d' + j, dark ? 'smoke' : 'dust', d.p, (dark ? 7 : 16) * a, dt, { spread: [sp, .4, sp], vel: [0, (d.rise ?? 6) * .35, 0], jitter: [1.2, .6, 1.2], size: dark ? .3 + sc : .7 + sc * .5 });
    });
    // falling debris when a building gives way
    for (const [a1] of S.shake || []) if (prevS < a1 && s >= a1 && s - prevS < .5) (S.dust || []).forEach(d => PS.emit('debris', d.p, 50, { spread: [2, 1, 2], vel: [0, 4, 0], jitter: [5, 4, 5] }));
    // hose spray on a ballistic arc from the engine to the fire, with mist where it lands
    (S.sprays || []).forEach((sp, j) => {
      const on = sp.on(s); if (on < .05) return;
      const veh = B.veh[sp.veh], fire = R.fires[sp.fire].g;
      const sx = veh.g.position.x, sy = 2.3, sz = veh.g.position.z - .5, ex = fire.position.x, ey = fire.position.y + .9, ez = fire.position.z + .3;
      const T = .9 + Math.hypot(ex - sx, ez - sz) * .025;
      PS.rate('w' + j, 'spray', [sx, sy, sz], 240 * on, dt, { vel: [(ex - sx) / T, (ey - sy) / T + 4.9 * T, (ez - sz) / T], jitter: [.22, .22, .22], spread: [.1, .1, .1] });
      PS.rate('m' + j, 'mist', [ex, ey, ez], 14 * on, dt, { spread: [.8, .4, .8], vel: [0, .6, 0], jitter: [.8, .4, .8] });
    });
    // boats leave a wake
    B.veh.forEach((o, j) => {
      if (o.v.kind !== 'boat') return;
      const p = o.g.position, lp = o.last || (o.last = p.clone()), v = p.distanceTo(lp) / Math.max(dt, 1e-3); lp.copy(p);
      if (v > .5 && v < 80) PS.rate('b' + j, 'splash', [p.x - Math.sin(o.g.rotation.y) * 1.8, p.y + .1, p.z - Math.cos(o.g.rotation.y) * 1.8], 45, dt, { vel: [0, 1.6, 0], jitter: [1.2, .6, 1.2] });
    });
    if (S.water) { PS.rain.on = innerWidth < 700 ? .5 : 1; tmp.copy(ct).sub(cp).setY(0).setLength(22).add(cp); PS.rain.c = [tmp.x, 0, tmp.z]; }
    prevS = s;
  }

  // ---------- frame ----------
  const v3 = () => new THREE.Vector3();
  const cp = v3(), ct = v3(), tmp = v3();
  const DBG = /simdebug/.test(location.search);   // lets automated checks jump to a story position
  if (DBG) window.__simDbg = () => ({ scene, camera, ct, OCC, THREE, R: B.R, veh: B.veh, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, px: renderer.getPixelRatio() });
  let smoothS = 0, lastT = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    const dt = Math.min(.5, (t - lastT) / 1000); lastT = t;
    if (!visible()) return;
    const forced = DBG && window.__simS != null ? window.__simS : null, target = forced ?? sOf(progress());
    if (forced != null) smoothS = forced;
    smoothS += (target - smoothS) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - smoothS) < .0005) smoothS = target;
    const time = t / 1000, R = B.R;
    adapt(dt, t);

    // story or closing tour; every change of view dips to black for a moment, like a cut in a film
    const startAt = tour.start ? shots.findIndex(o => o.feat === tour.start) : -1;
    const want = (target >= N - 1 - 1e-4 && !playing) || startAt >= 0 ? 'tour' : 'story';
    if (DBG && window.__simTour != null) { tour.mode = 'tour'; tour.i = window.__simTour; tour.t = window.__simTourT ?? 2; tour.next = null; tour.fade = 0; }
    else if (!tour.next && shots.length) {
      if (want !== tour.mode) tour.next = { mode: want, i: Math.max(0, startAt) };
      else if (startAt >= 0 && startAt !== tour.i) tour.next = { mode: 'tour', i: startAt };
      else if (tour.mode === 'tour' && tour.t > SHOT) tour.next = { mode: 'tour', i: (tour.i + 1) % shots.length };
      else if (startAt >= 0) tour.start = null;
    }
    if (tour.next) {
      tour.fade = Math.min(1, tour.fade + dt / .38);
      if (tour.fade >= 1) { Object.assign(tour, { mode: tour.next.mode, i: tour.next.i, t: 0, next: null, cut: true }); tour.start = null; lastStep = -1; $('stage').querySelector('.scard3').setAttribute('aria-live', tour.mode === 'tour' ? 'off' : 'polite'); if (tour.mode === 'story') for (const b of document.querySelectorAll('[data-shot]')) b.classList.remove('on'); }
    } else tour.fade = Math.max(0, tour.fade - dt / .6);
    $('simFade').style.opacity = ease(tour.fade);
    const inTour = tour.mode === 'tour' && shots[tour.i];
    let s = smoothS, fxs = {};
    if (inTour) {
      tour.t += dt;
      const sh = shots[tour.i], u = clamp(tour.t / SHOT);
      s = sh.s[0] + (sh.s[1] - sh.s[0]) * u; fxs = sh.fx;
      tourCaption(tour.i, u);
    } else caption(target);

    S.update.call(S, B, s, time);

    if (inTour) { shotPose(shots[tour.i], clamp(tour.t / SHOT)); cp.copy(tp); ct.copy(tt); }
    else {
      // camera: hold each step's view, move to the next one in the last part of the step
      const k = Math.floor(s), f = ease(at(s - k, .62, 1)), a = S.cam[k], b = S.cam[Math.min(N - 1, k + 1)];
      cp.set(...a[0]).lerp(tmp.set(...b[0]), f); ct.set(...a[1]).lerp(tmp.set(...b[1]), f);
      // the first view flies in from high above the city, with the mountains behind it
      if (k === 0 && B.terrain) { const g = 1 - ease(at(s, 0, .55)), a0 = S.cam[0][0]; if (g > 0) { cp.lerp(tmp.set(a0[0] * 3.2, a0[1] * 2.4 + 24, a0[2] * 3.2), g); ct.lerp(tmp.set(0, 9, 0), g); } }
      cp.x += Math.sin(time * .15) * .8; cp.y += Math.sin(time * .2) * .3;
      for (const [a1, b1, amp] of S.shake || []) if (s > a1 && s < b1) { const e = amp * (1 - at(s, a1, b1)); cp.x += Math.sin(time * 41) * e; cp.y += Math.sin(time * 37) * e * .6; ct.x += Math.sin(time * 53) * e * .5; }
    }
    camera.position.copy(cp); camera.lookAt(ct);
    // a shorter sight: the haze begins a little behind whatever the camera is looking at, so the subject stays crisp
    if (B.terrain && scene.fog) { const dT = cp.distanceTo(ct); scene.fog.near = 30 + dT * .8; scene.fog.far = 240 + dT * 1.8; }
    if (R.beacons) R.beacons.visible = (time % 1.6) < .28;

    // fires and smoke
    R.fires.forEach(({ g, f, smoke }) => {
      const a2 = f.amt(s); g.visible = a2 > .01;
      g.userData.f.forEach((m, j) => { const fl = .8 + .3 * Math.sin(time * 9 + m.userData.ph) + .15 * Math.sin(time * 23 + j); m.scale.set(a2 * (1.1 - fl * .2), a2 * fl * 1.4, a2 * (1.1 - fl * .2)); m.position.y = .5 * a2 * fl; });
      g.userData.light.intensity = a2 * (2.4 + Math.sin(time * 13) * .5);
      puffUpdate(smoke, a2, time, 11, 3);
    });
    R.dust.forEach(({ d, puffs: p }) => puffUpdate(p, d.amt(s), time, d.rise ?? 6, d.spread ?? 7, d.scale ?? 1));

    // vehicles drive, flash, park; some go on to the hospital or the camp
    B.veh.forEach((o, n) => {
      const v = o.v, d = at(s, v.go[0], v.go[1]);
      let p = along(v.path, o.lens, ease(d));
      if (o.back && s > v.back[0]) p = along(o.back, o.backLens, ease(at(s, v.back[0], v.back[1])));
      const y = v.kind === 'boat' ? (R.level ?? .1) + .05 + Math.sin(time * 2 + n) * .06 : 0;
      o.g.position.set(p.x, y, p.z); o.g.rotation.y = p.h;
      const flash = s > v.go[0] - .3 && s < N - 1 ? (Math.floor(time * 4 + n) % 2) : -1;
      o.g.userData.lights[0].material.color.setHex(flash === 0 ? 0xff3b30 : 0x441410).multiplyScalar(flash === 0 ? (B.glow > 1 ? 6 : 1) : 1);
      o.g.userData.lights[1].material.color.setHex(flash === 1 ? 0x3b8bff : 0x10203f).multiplyScalar(flash === 1 ? (B.glow > 1 ? 6 : 1) : 1);
      o.g.userData.glow.intensity = flash === -1 ? 0 : 1.2; o.g.userData.glow.color.setHex(flash ? 0x3b8bff : 0xff3b30);
      o.route.visible = s > v.go[0] - .45 && s < v.go[1] + .25;
      o.route.position.y = v.kind === 'boat' ? (R.level ?? .1) + .08 : 0;
      o.route.children.forEach(c => c.material.opacity = .55 + .35 * Math.sin(time * 6));
      label(o.el, tmp.set(o.g.position.x, o.g.position.y + 3.3, o.g.position.z), (s > v.go[0] - .4 && s < v.go[1] + .5) || (o.back && s > v.back[0] && s < v.back[1] + .2) ? 1 : 0);
    });

    // incidents: drop in, grow into score columns, turn green when resolved
    R.inc.forEach(o => {
      const c = o.c, show = at(s, c.from, c.from + .35), rk = c.rank ?? S.rank, ranked = at(s, rk, rk + .7), done = s >= c.done;
      const score = c.score2 && s > c.score2[0] ? c.score2[1] : c.score;
      o.g.visible = show > 0;
      const hgt = done ? .6 : .8 + ranked * score / 12, y0 = c.p[1] + (1 - ease(show)) * 8;
      o.g.position.y = y0;
      o.col.scale.y = hgt; o.col.position.y = hgt / 2; o.head.position.y = hgt + .3 + Math.sin(time * 3 + c.p[0]) * .12;
      const col = done ? 0x2f8a5a : ranked > .02 ? (score >= 60 ? 0xe8432a : score >= 38 ? 0xf0a020 : 0x9a938b) : 0xffffff;
      o.head.material.color.setHex(col).multiplyScalar(B.glow > 1 ? 1.7 : 1); o.col.material.color.setHex(col); o.ring.material.color.setHex(col).multiplyScalar(B.glow > 1 ? 1.4 : 1);
      const pulse = (time * .9 + c.p[0]) % 1; o.ring.scale.setScalar(1 + pulse * 2.5); o.ring.material.opacity = done ? 0 : (1 - pulse) * .8;
      const merged = S.dup && c.id === S.dup.to && s > S.dup.at + .6;
      const gap = (S.gaps || []).find(g => g.id === c.id && s > g.a && s < g.b);
      o.el.className = 'lbl ' + (gap ? 'gap' : done ? 'ok' : ranked > .02 ? (score >= 60 ? 'hi' : score >= 38 ? 'mid' : '') : '');
      o.el.innerHTML = `<b>${done ? '✓' : ranked > .02 ? score : '?'}</b>${c.id} · ${gap ? gap.text : c.name}${merged && !done ? ' · 2 reports' : ''}`;
      label(o.el, tmp.set(c.p[0], y0 + hgt + 1.1, c.p[2]), show * (1 - at(s, N - 1.1, N - .8)));
    });
    // a duplicate report slides into its incident and disappears
    if (S.dup) {
      const dIn = at(s, S.dup.at, S.dup.at + .25), dMerge = at(s, S.dup.at + .35, S.dup.at + .75), to = S.inc.find(c => c.id === S.dup.to).p, fr = S.dup.from;
      R.dup.visible = dIn > 0 && dMerge < 1;
      R.dup.position.set(fr[0] + (to[0] - fr[0]) * ease(dMerge), fr[1] + (1 - dIn) * 6 + (to[1] + 1.5 - fr[1]) * ease(dMerge), fr[2] + (to[2] - fr[2]) * ease(dMerge));
      label(R.dupEl, tmp.copy(R.dup.position).add(v3().set(0, .9, 0)), R.dup.visible ? 1 - dMerge : 0);
    }
    R.places.forEach(({ p, el }) => label(el, tmp.set(...p[1]), s > p[2] && s < p[3] ? 1 : 0));

    // water spray from engines on site
    R.water.forEach((m, j) => {
      const sp = S.sprays[j % Math.max(1, S.sprays.length)];
      if (!sp) { m.visible = false; return; }
      const veh = B.veh[sp.veh], fire = R.fires[sp.fire].g, on = sp.on(s), u = (time * 1.4 + m.userData.seed) % 1;
      m.visible = on > .05; if (!m.visible) return;
      const sx = veh.g.position.x, sz = veh.g.position.z - .5, ex = fire.position.x, ez = fire.position.z + .3, ey = fire.position.y + .8;
      m.position.set(sx + (ex - sx) * u, 2.2 + (ey - 2.2) * u + Math.sin(u * Math.PI) * 3, sz + (ez - sz) * u);
    });

    // particles: after a cut the simulation is warmed up so smoke and embers are already in the air
    if (PS) {
      if (tour.cut) { PS.clear(); prevS = s; for (let i = 0; i < 36; i++) { emitParticles(s, 1 / 24); PS.update(1 / 24, time - (36 - i) / 24); } }
      emitParticles(s, dt); PS.update(dt, time);
    }
    tour.cut = false;

    fadeOccluders(dt);
    if (useFx()) {
      const asp = camera.aspect, wide = asp > 1.25 ? Math.max(0, (1 - asp / 2.39) / 2) : 0;
      post.render(scene, camera, {
        time, exposure: B.exposure, sky: B.skyCol, ground: fxs.ground ?? B.wet,
        streak: (fxs.streak ?? 1) * (B.night ? 1 : .55), bloom: fxs.bloom ?? .45, grain: reduced ? 0 : .01,
        bars: wide * (inTour ? .9 : .5),
      });
    } else renderer.render(scene, camera);
  }
  // keep it smooth on slower devices: drop reflections, then the lens glow, then shadow detail, and only then a
  // little resolution. The picture never drops below 1.5x on a sharp screen, so it stays crisp.
  let perf = { ema: 16, from: 0, step: 0 };
  function adapt(dt, t) {
    if (!post || !fxOn || perf.step > 3) return;
    perf.ema += (dt * 1000 - perf.ema) * .04;
    if (!perf.from) perf.from = t;
    if (t - perf.from < 4000) return;
    if (perf.ema > 45) {
      perf.step++; perf.from = t;
      if (perf.step === 1) post.ssr = false;
      else if (perf.step === 2) post.lens = false;
      else if (perf.step === 3) { renderer.shadowMap.type = THREE.PCFShadowMap; scene.traverse(o => { if (o.isDirectionalLight && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; o.shadow.mapSize.set(1024, 1024); } }); }
      else { const dpr = Math.min(2, devicePixelRatio || 1); if (dpr > 1.5) { renderer.setPixelRatio(1.5); size(); } }
    } else perf.from = t;
  }
  // fade any building or tree that sits between the camera and the step's focus or a visible incident
  const ray = new THREE.Ray(), hit = v3(), aims = [];
  function fadeOccluders(dt) {
    aims.length = 0; aims.push(ct.clone());
    for (const o of B.R.inc) if (o.g.visible) aims.push(o.g.position.clone().add(v3().set(0, o.head.position.y, 0)));
    for (const o of B.veh) if (o.el.style.opacity > 0) aims.push(o.g.position.clone().add(v3().set(0, 1, 0)));
    for (const { g } of B.R.fires) if (g.visible) aims.push(g.position.clone().add(v3().set(0, .5, 0)));   // hazards inside buildings stay in view
    for (const h of B.R.hazards || []) if (h.visible) aims.push(h.getWorldPosition(v3()));
    const k = 1 - Math.exp(-dt * 10);
    for (const m of OCC) {
      let block = false;
      // the building the camera is looking at stays solid; anything else in a line of sight fades
      if (!m.userData.box.containsPoint(ct) && m.userData.box.distanceToPoint(camera.position) < 7) block = true;
      else if (!m.userData.box.containsPoint(ct)) for (const p of aims) {
        const dist = camera.position.distanceTo(p);
        ray.origin.copy(camera.position); ray.direction.copy(p).sub(camera.position).normalize();
        if (m.userData.box.containsPoint(p)) continue;   // the thing this step is about stays solid
        if (ray.intersectBox(m.userData.box, hit) && camera.position.distanceTo(hit) < dist - .5) { block = true; break; }
      }
      const f = m.userData.fade += ((block ? (m.userData.fadeTo ?? .12) : 1) - m.userData.fade) * k;
      const ex = m.userData.extras, hide = f < .5;   // a faded building's shopfront and roof details go with it
      if (ex && hide !== !!m.userData.exHidden) { m.userData.exHidden = hide; for (const e of ex) { e.mesh.setMatrixAt(e.i, hide ? ZERO : e.m); e.mesh.instanceMatrix.needsUpdate = true; } }
      applyFade(m, f);
      if (m.userData.kids) for (const c of m.userData.kids) applyFade(c, f);
    }
  }
  function applyFade(m, f) {
    const u = m.userData;
    if (f > .985) { if (u.ghosted) { m.material = u.solid; m.castShadow = u.shadow; u.ghosted = false; } return; }
    if (!u.ghost) { u.solid = m.material; u.shadow = m.castShadow; u.ghost = m.material.clone(); u.ghost.transparent = true; u.ghost.depthWrite = false; u.baseOp = m.material.opacity; }
    m.material = u.ghost; u.ghost.opacity = f * u.baseOp; m.castShadow = false; u.ghosted = true;
  }
  function puffUpdate(list, amt, time, rise, spread, scale = 1) {
    list.forEach(m => {
      const life = (time * .12 + m.userData.seed) % 1, p = m.userData.base;
      m.visible = amt > .02; if (!m.visible) return;
      m.position.set(p[0] + Math.sin(m.userData.seed * 40 + life * 3) * spread * .4 + life * 3, p[1] + .5 + life * rise, p[2] + Math.cos(m.userData.seed * 30) * spread * .3);
      const sc = (.6 + life * 2.2) * (.4 + amt * .6) * scale; m.scale.set(sc, sc, sc); m.material.opacity = (1 - life) * .55 * amt;
    });
  }
  const proj = v3();
  function label(el, p, op) {
    if (op <= .01) { el.style.opacity = 0; return; }
    proj.copy(p).project(camera);
    const x = (proj.x * .5 + .5) * stage.clientWidth, y = (-proj.y * .5 + .5) * stage.clientHeight;
    if (proj.z > 1 || y < $('hud').offsetHeight + 22 || y > stage.clientHeight + 40) { el.style.opacity = 0; return; }
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    el.style.opacity = op;
  }

  // start when the page is first shown; captions work even without 3D
  setupStory();
  const start = () => { if (!visible()) return; init(); caption(sOf(progress())); };
  addEventListener('hashchange', () => setTimeout(start, 0));
  new MutationObserver(() => setTimeout(start, 0)).observe(section, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('scroll', () => { if (visible() && !ok) caption(sOf(progress())); }, { passive: true });
  start();

  // other pages can open a story directly
  window.RSSim = { open(k) { location.hash = 'sim'; setTimeout(() => { start(); choose(k); }, 30); } };
})();
