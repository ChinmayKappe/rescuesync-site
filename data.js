// Shared by the browser (plain script) and the Node.js server (CommonJS).
// Sample scenarios for the RescueSync demo. All names and numbers are made up.
// Map coordinates use a 1000 × 600 grid. Time `t` is minutes since the scenario started.

// Street names on the city grid (roads every 200 units). The outer ring is one road.
const STREETS = {
  x: { 0: 'Ring Road', 200: 'Lake Lane', 400: 'Main Street', 600: 'Temple Road', 800: 'College Road', 1000: 'Ring Road' },
  y: { 0: 'Ring Road', 200: 'Station Road', 400: 'Market Road', 600: 'Ring Road' },
  arterial: { x: [400], y: [200] },      // wider main roads, about 25% faster
};

// One map unit is about 5 m, so the map covers about 5 km × 3 km. Speeds are map units per simulated minute
// on an ordinary street: 80 is about 24 km/h, a realistic average for a fire engine crossing a city.
const KINDS = {
  fire:    { label: 'Fire',    short: 'F', speed: 80 },
  rescue:  { label: 'Rescue',  short: 'R', speed: 80 },
  medical: { label: 'Medical', short: 'M', speed: 95 },
  boat:    { label: 'Boat',    short: 'B', speed: 45 },
};

// Which team kind fights the hazard of each incident type
const HAZARD_KIND = { fire: 'fire', trapped: 'fire', collapse: 'rescue', flood: 'boat', accident: 'rescue', medical: null };
const TYPE_LABEL = { fire: 'Fire', trapped: 'People trapped', collapse: 'Collapse', flood: 'Flooding', accident: 'Accident', medical: 'Medical' };

const SCENARIOS = {
  hotel: {
    name: 'Hotel fire, 2:00 AM',
    start: 120,
    landmarks: [
      { x: 330, y: 150, w: 340, h: 300, label: 'Hotel Meridian, 9 floors', main: true },
      { x: 632, y: 216, w: 144, h: 96, label: 'Car park' },
      { x: 216, y: 416, w: 168, h: 80, label: 'Bus depot' },
    ],
    hospitals: [
      { name: 'City General', x: 110, y: 90, beds: 12 },
      { name: "St. Mary's", x: 900, y: 520, beds: 8 },
    ],
    teams: [
      { id: 'E1', name: 'Engine 1', kind: 'fire', x: 100, y: 200 },
      { id: 'E2', name: 'Engine 2', kind: 'fire', x: 900, y: 400 },
      { id: 'L1', name: 'Ladder 1', kind: 'rescue', x: 200, y: 520 },
      { id: 'R1', name: 'Rescue squad', kind: 'rescue', x: 800, y: 100 },
      { id: 'A1', name: 'Ambulance 1', kind: 'medical', x: 300, y: 580 },
      { id: 'A2', name: 'Ambulance 2', kind: 'medical', x: 700, y: 20 },
      { id: 'A3', name: 'Ambulance 3', kind: 'medical', x: 20, y: 300 },
    ],
    incidents: [
      { id: 'I1', title: 'Kitchen fire, ground floor east wing', type: 'fire', x: 600, y: 390, hazard: 72, people: 0, injured: 2, trend: 1, src: 'Fire alarm' },
      { id: 'I2', title: 'Guests trapped on 6th floor balconies', type: 'trapped', x: 420, y: 220, hazard: 45, people: 9, injured: 0, trend: 1, src: 'Phone call' },
      { id: 'I3', title: 'Smoke in north stairwell, 4th floor', type: 'trapped', x: 400, y: 340, hazard: 50, people: 4, injured: 1, trend: 0, src: 'Phone call' },
      { id: 'I4', title: 'Lobby: guests with smoke inhalation', type: 'medical', x: 500, y: 410, hazard: 0, people: 0, injured: 6, trend: 0, src: 'Night manager' },
    ],
    closures: [
      { id: 'site', label: 'Hotel Meridian grounds', x: 330, y: 150, w: 340, h: 300, site: true },
    ],
    sms: [
      { t: 1, from: '+919822041137', name: 'Riya Deshpande', loc: { x: 426, y: 226 }, text: 'pls help we r stuck on the balcony 6th floor hotel meridian, smoke is coming under the door. 3 of us + my mom' },
      { t: 2, from: '+919763318204', name: 'Arjun', text: 'theres a fire at the meridian hotel kitchen side, can see flames from the road. is someone coming??' },
      { t: 4, from: '+918805526719', name: 'Priya Nair', loc: { x: 504, y: 404 }, text: 'hello?? my father cant breathe properly, we are in the lobby near reception. lots of people coughing here' },
      { t: 7, from: '+917030092286', name: 'Sameer', text: 'smoke on 4th floor stairs cant go down. what do we do' },
      { t: 9, from: '+917030092286', name: 'Sameer', text: 'hotel meridian, north stairs. me and my friend, 2 people' },
      { t: 13, from: '+919822041137', name: 'Riya Deshpande', loc: { x: 426, y: 226 }, text: 'smoke getting thicker, my mom is coughing a lot. please hurry' },
    ],
    events: [
      { t: 4, add: { title: 'Fire spreading to 7th floor corridor', type: 'fire', x: 600, y: 230, hazard: 58, people: 6, injured: 0, trend: 1, src: 'Field team' } },
      { t: 6, add: { title: 'More guests seen on 6th floor balconies', type: 'trapped', x: 432, y: 214, hazard: 45, people: 3, injured: 0, trend: 1, src: 'Social media' } },
      { t: 11, id: 'I3', d: { hazard: -10 }, trend: 0, note: 'Stairwell smoke venting through roof hatch' },
      { t: 14, id: 'I1', d: { hazard: 22, injured: 1 }, trend: 1, note: 'Gas cylinder store next to kitchen is heating up' },
      { t: 20, add: { title: 'Elderly guest unwell in car park', type: 'medical', x: 790, y: 270, hazard: 0, people: 0, injured: 1, trend: 0, src: 'Phone call' } },
    ],
  },

  quake: {
    name: 'Earthquake, city centre',
    start: 700,
    landmarks: [
      { x: 216, y: 216, w: 168, h: 168, label: 'Sunrise Apartments', main: true },
      { x: 616, y: 16, w: 168, h: 168, label: 'Public school' },
      { x: 616, y: 416, w: 168, h: 168, label: 'Old market' },
      { x: 416, y: 216, w: 168, h: 168, label: 'Office park' },
    ],
    hospitals: [
      { name: 'District Hospital', x: 80, y: 540, beds: 15 },
      { name: 'Trauma Centre', x: 930, y: 80, beds: 10 },
    ],
    teams: [
      { id: 'U1', name: 'USAR team 1', kind: 'rescue', x: 60, y: 60 },
      { id: 'U2', name: 'USAR team 2', kind: 'rescue', x: 950, y: 300 },
      { id: 'U3', name: 'Army rescue', kind: 'rescue', x: 500, y: 590 },
      { id: 'E1', name: 'Engine 1', kind: 'fire', x: 400, y: 20 },
      { id: 'E2', name: 'Engine 2', kind: 'fire', x: 980, y: 580 },
      { id: 'A1', name: 'Ambulance 1', kind: 'medical', x: 100, y: 500 },
      { id: 'A2', name: 'Ambulance 2', kind: 'medical', x: 900, y: 120 },
      { id: 'A3', name: 'Ambulance 3', kind: 'medical', x: 300, y: 590 },
    ],
    incidents: [
      { id: 'I1', title: 'Apartment block partly collapsed', type: 'collapse', x: 300, y: 300, hazard: 62, people: 14, injured: 5, trend: 0, src: 'Phone call', heard: ['Earthquake alert (USGS feed)', 'Phone call'] },
      { id: 'I2', title: 'School wall collapsed onto playground', type: 'collapse', x: 690, y: 110, hazard: 40, people: 6, injured: 8, trend: 0, src: 'Teacher' },
      { id: 'I3', title: 'Gas leak fire in old market', type: 'fire', x: 700, y: 500, hazard: 66, people: 3, injured: 2, trend: 1, src: 'Sensor / alarm' },
      { id: 'I4', title: 'Bus overturned at junction', type: 'accident', x: 400, y: 400, hazard: 20, people: 2, injured: 9, trend: 0, src: 'Traffic police' },
    ],
    closures: [
      { id: 'debris', label: 'Debris on Lake Lane', x: 186, y: 236, w: 28, h: 128 },
    ],
    sms: [
      { t: 1, from: '+919890217745', name: 'Neha Joshi', loc: { x: 306, y: 292 }, text: 'building collapsed!! sunrise apartments B wing. my neighbours are under the rubble i can hear them shouting. pls send help fast' },
      { t: 2, from: '+919422154408', name: 'Mr. Kulkarni', loc: { x: 684, y: 118 }, text: 'This is the PE teacher at the public school. The wall fell on the playground, around 8 kids hurt, some bleeding. We have moved the others to the ground.' },
      { t: 4, from: '+918087713352', name: 'Imran', text: 'aag lagi hai purane market me gas cylinder ki dukaan ke paas. jaldi bhejo' },
      { t: 11, from: '+917709940061', name: 'Rohit', text: 'office park building has big cracks, people still on the 3rd floor, the lift is stuck with 4 inside' },
      { t: 12, from: '+919890217745', name: 'Neha Joshi', loc: { x: 306, y: 292 }, text: 'aftershock just now and more of the building came down. there were 2 more people on the stairs' },
      { t: 20, from: '+919545510273', name: 'Kavita', loc: { x: 895, y: 205 }, text: 'flyover near the trauma centre has cracked, 2 cars stuck on it and one man has a head injury' },
    ],
    events: [
      { t: 5, add: { title: 'Children still inside school east wing', type: 'collapse', x: 700, y: 100, hazard: 40, people: 4, injured: 0, trend: 0, src: 'Social media' } },
      { t: 10, id: 'I1', d: { hazard: 15, people: 2 }, trend: 1, note: 'Aftershock, magnitude 4.8. Apartment block unstable' },
      { t: 10, add: { title: 'Office building cracked, 20 inside', type: 'collapse', x: 500, y: 290, hazard: 50, people: 20, injured: 2, trend: 1, src: 'Field team' } },
      { t: 18, add: { title: 'Bridge approach cracked, cars stuck', type: 'accident', x: 900, y: 200, hazard: 30, people: 5, injured: 1, trend: 0, src: 'Traffic police' } },
      { t: 18, close: { id: 'flyover', label: 'Station Road flyover closed', x: 836, y: 186, w: 128, h: 28 }, note: 'Traffic police closed Station Road at the cracked flyover' },
      { t: 26, open: 'debris', note: 'Lake Lane reopened after the army cleared the debris' },
    ],
  },

  flood: {
    name: 'River flood, east bank',
    start: 960,
    river: true,
    landmarks: [
      { x: 616, y: 416, w: 168, h: 168, label: 'Riverside colony', main: true },
      { x: 216, y: 416, w: 168, h: 168, label: 'Relief camp (school)' },
    ],
    hospitals: [
      { name: 'Civil Hospital', x: 120, y: 80, beds: 14 },
      { name: 'East Clinic', x: 880, y: 540, beds: 4 },
    ],
    teams: [
      { id: 'B1', name: 'Boat 1', kind: 'boat', x: 100, y: 300 },
      { id: 'B2', name: 'Boat 2', kind: 'boat', x: 900, y: 300 },
      { id: 'B3', name: 'NDRF boat', kind: 'boat', x: 500, y: 300 },
      { id: 'R1', name: 'Rope rescue', kind: 'rescue', x: 300, y: 100 },
      { id: 'F1', name: 'Pump unit', kind: 'fire', x: 700, y: 60 },
      { id: 'A1', name: 'Ambulance 1', kind: 'medical', x: 150, y: 120 },
      { id: 'A2', name: 'Ambulance 2', kind: 'medical', x: 820, y: 560 },
    ],
    incidents: [
      { id: 'I1', title: 'Families on rooftops, Riverside colony', type: 'flood', x: 690, y: 470, hazard: 60, people: 18, injured: 2, trend: 1, src: 'Phone call', heard: ['Flood warning (official alert)', 'Phone call'] },
      { id: 'I2', title: 'Car swept off low bridge', type: 'flood', x: 420, y: 330, hazard: 70, people: 3, injured: 1, trend: 1, src: 'Field team' },
      { id: 'I3', title: 'Water entering East Clinic ground floor', type: 'flood', x: 860, y: 500, hazard: 40, people: 8, injured: 4, trend: 1, src: 'Clinic staff' },
      { id: 'I4', title: 'Electric shock near flooded substation', type: 'accident', x: 260, y: 230, hazard: 35, people: 0, injured: 2, trend: 0, src: 'Phone call' },
    ],
    closures: [
      { id: 'lowbridge', label: 'Main Street bridge under water', x: 386, y: 238, w: 28, h: 146, water: true },
      { id: 'w0', label: 'No bridge', x: -14, y: 238, w: 28, h: 146, water: true, hidden: true },
      { id: 'w1', label: 'No bridge', x: 986, y: 238, w: 28, h: 146, water: true, hidden: true },
    ],
    sms: [
      { t: 1, from: '+919850332190', name: 'Sunita Pawar', loc: { x: 686, y: 474 }, text: 'water is till the first floor now. we are on the terrace, 6 people including 2 small kids and my mother in law. phone battery 12%' },
      { t: 3, from: '+919158847301', name: 'Rahul', text: 'a car got washed off the small bridge on main street, i can see someone holding on to a tree' },
      { t: 5, from: '+917276650418', name: 'Dr. Mehta', loc: { x: 858, y: 506 }, text: 'East Clinic: ground floor flooded, shifting patients upstairs. 4 patients on oxygen cant be moved easily. Need a boat and an ambulance.' },
      { t: 8, from: '+918999124576', name: 'Ganesh', text: 'paani ghar me aa gaya hai bachao, 4 log hai' },
      { t: 11, from: '+918999124576', name: 'Ganesh', text: 'riverside colony lane 3 behind the temple' },
      { t: 16, from: '+919850332190', name: 'Sunita Pawar', loc: { x: 686, y: 474 }, text: 'water still rising, kids are scared. please hurry' },
    ],
    events: [
      { t: 6, id: 'I1', d: { hazard: 12, people: 4 }, trend: 1, note: 'Upstream dam releases water, level rising 30 cm/hour' },
      { t: 9, add: { title: 'Elderly couple on first floor, Riverside colony', type: 'flood', x: 700, y: 460, hazard: 55, people: 2, injured: 0, trend: 1, src: 'Social media' } },
      { t: 7, close: { id: 'templebridge', label: 'Temple Road bridge closed, water over the deck', x: 586, y: 238, w: 28, h: 146, water: true }, note: 'Water is over the Temple Road bridge, closed to vehicles' },
      { t: 14, add: { title: 'Bus stranded on highway underpass', type: 'flood', x: 150, y: 330, hazard: 50, people: 22, injured: 0, trend: 1, src: 'Traffic police' } },
    ],
  },
};

if (typeof module === 'object' && module.exports) module.exports = { STREETS, KINDS, HAZARD_KIND, TYPE_LABEL, SCENARIOS };
