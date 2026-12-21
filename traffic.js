// Traffic on the routes. Three modes:
//   off      every road at its normal speed (used by the published experiments)
//   typical  a typical weekday in an Indian city: main roads slow down in the morning and evening rush,
//            side streets less so, and roads are clear at night. These hourly factors are an assumption of the
//            model, not measurements; with a live feed they are replaced road by road.
//   live     speeds from a traffic provider (current speed / free-flow speed for named roads); roads with no
//            live value use the typical profile.
// A jam the control room reports ("heavy traffic on Karve Road") counts in both typical and live modes.
// Emergency vehicles with sirens get through traffic faster than cars, so they lose only half of the delay.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSTraffic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  //            0     1     2     3     4     5     6     7     8     9    10    11    12    13    14    15    16    17    18    19    20    21    22    23
  const MAIN = [1.00, 1.00, 1.00, 1.00, 1.00, 0.95, 0.90, 0.80, 0.60, 0.55, 0.60, 0.70, 0.70, 0.72, 0.72, 0.70, 0.65, 0.55, 0.50, 0.52, 0.60, 0.75, 0.88, 0.95];
  const SIDE = [1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 0.95, 0.90, 0.80, 0.75, 0.80, 0.85, 0.85, 0.85, 0.85, 0.85, 0.82, 0.75, 0.72, 0.74, 0.80, 0.88, 0.95, 1.00];
  const SIREN = 0.5;                       // share of the delay an emergency vehicle still suffers
  const MODES = ['off', 'typical', 'live'];
  const hourOf = minutes => ((Math.floor(minutes / 60) % 24) + 24) % 24;
  const relief = ratio => 1 - (1 - Math.max(0.1, Math.min(1, ratio))) * SIREN;
  // speed multiplier for a road: main = motorway, trunk, primary or secondary (or a town arterial)
  function factor(state, main, name, minutes) {
    if (!state || state.mode === 'off' || !MODES.includes(state.mode)) return 1;
    if (name && state.live && state.live[name] != null) return relief(state.live[name].ratio ?? state.live[name]);   // a live speed or a reported jam
    return relief((main ? MAIN : SIDE)[hourOf(minutes)]);
  }
  // a short description for the screen
  function label(state, minutes) {
    if (!state || state.mode === 'off') return 'Traffic not counted';
    const h = hourOf(minutes), m = MAIN[h];
    const level = m >= 0.9 ? 'light' : m >= 0.7 ? 'moderate' : 'heavy';
    const live = Object.keys(state.live || {}).length;
    return `${level[0].toUpperCase() + level.slice(1)} traffic for ${String(h).padStart(2, '0')}:00${live ? `, ${live} road${live === 1 ? '' : 's'} with live or reported speeds` : ''}`;
  }
  // one key that changes whenever any road's speed may have changed, for the route caches
  const key = (state, minutes) => !state || state.mode === 'off' ? 'off' : state.mode + ':' + hourOf(minutes) + ':' + (state.rev || 0);
  return { MAIN, SIDE, SIREN, MODES, hourOf, relief, factor, label, key };
});
