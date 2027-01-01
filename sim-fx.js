// RescueSync 3D effects: ridged fractal terrain, a sky dome, a CPU particle simulation drawn with GPU point sprites,
// and a post-processing chain with screen-space reflections and an anamorphic lens (streaks, bloom, chromatic
// aberration, vignette, grain and letterbox). Used by sim3d.js. Plain three.js r128, no other libraries.
(function () {
  const FX = {};

  // ---------------------------------------------------------------------------------------------
  // noise: 2D Perlin gradient noise, fractal Brownian motion and Musgrave's ridged multifractal
  // ---------------------------------------------------------------------------------------------
  FX.makeNoise = seed => {
    let s = (seed * 9301 + 49297) % 233280 || 1;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const p = new Uint8Array(512), perm = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
    const grad = (h, x, y) => { const g = G[h & 7]; return g[0] * x + g[1] * y; };
    function perlin(x, y) {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
      const u = fade(x), v = fade(y), a = p[X] + Y, b = p[X + 1] + Y;
      return lerp(lerp(grad(p[a], x, y), grad(p[b], x - 1, y), u), lerp(grad(p[a + 1], x, y - 1), grad(p[b + 1], x - 1, y - 1), u), v) * 1.42;
    }
    function fbm(x, y, oct = 5) { let sum = 0, amp = .5, f = 1, norm = 0; for (let i = 0; i < oct; i++) { sum += perlin(x * f, y * f) * amp; norm += amp; amp *= .5; f *= 2.03; } return sum / norm; }
    // ridged multifractal: sharp crests where the noise crosses zero, each octave weighted by the one before
    function ridged(x, y, oct = 6, lac = 2.07, gain = 2.1, offset = 1) {
      let sum = 0, f = 1, w = 1, amp = 1, norm = 0;
      for (let i = 0; i < oct; i++) {
        let n = offset - Math.abs(perlin(x * f, y * f)); n *= n; n *= w;
        w = Math.min(1, Math.max(0, n * gain));
        sum += n * amp; norm += amp; amp *= .5; f *= lac;
      }
      return sum / norm;
    }
    return { perlin, fbm, ridged };
  };

  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------------------------------------------------------------------------------------------
  // ridged fractal terrain: flat under the city, mountains rising beyond it
  // ---------------------------------------------------------------------------------------------
  FX.terrain = (THREE, o) => {
    const N = FX.makeNoise(o.seed || 7), seg = o.segments || 220, size = o.size || 1200;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, n = pos.count, col = new Float32Array(n * 3), hts = new Float32Array(n);
    const [hx, hz] = o.flat || [96, 86];
    // height of the land at (x, z): zero under the city, ridged mountains beyond it
    const heightAt = (x, z) => {
      const qx = Math.max(0, Math.abs(x) - hx), qz = Math.max(0, Math.abs(z) - hz), d = Math.hypot(qx, qz);
      let m = sstep(6, 150, d);
      if (o.valley) m *= sstep(7, 80, Math.abs(z));                      // a river valley along z = 0
      if (m <= 0) return 0;
      const r = N.ridged(x / 210 + 3.1, z / 210 - 1.7), b = N.fbm(x / 90, z / 90, 3);
      return m * Math.max(.6, Math.pow(r, 1.35) * (o.height || 78) + b * 7 + 3);
    };
    for (let i = 0; i < n; i++) { const h = heightAt(pos.getX(i), pos.getZ(i)); pos.setY(i, h); hts[i] = h; }
    geo.computeVertexNormals();
    const nor = geo.attributes.normal, C = (h) => new THREE.Color(h);
    const P = o.palette, base = C(P.ground), low = C(P.low), mid = C(P.mid), rock = C(P.rock), crest = C(P.crest), tmp = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const h = hts[i], slope = 1 - nor.getY(i), x = pos.getX(i), z = pos.getZ(i);
      const qx = Math.max(0, Math.abs(x) - hx), qz = Math.max(0, Math.abs(z) - hz), d = Math.hypot(qx, qz);
      tmp.copy(base).lerp(low, sstep(4, 40, d));
      tmp.lerp(mid, sstep(6, 30, h));
      tmp.lerp(rock, Math.min(1, sstep(.18, .45, slope) + sstep(30, 60, h) * .6));
      tmp.lerp(crest, sstep(48, 80, h) * .85);
      const j = .93 + .14 * N.perlin(x / 7, z / 7);                    // a little mottling so slopes are not flat colour
      col[i * 3] = tmp.r * j; col[i * 3 + 1] = tmp.g * j; col[i * 3 + 2] = tmp.b * j;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0, flatShading: true }));
    mesh.receiveShadow = true; mesh.userData.noOcc = true; mesh.userData.terrain = true; mesh.userData.heightAt = heightAt;
    return mesh;
  };

  // a gradient sky dome with a soft glow at the horizon
  FX.sky = (THREE, top, horizon, glow) => {
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(top).convertSRGBToLinear() }, hor: { value: new THREE.Color(horizon).convertSRGBToLinear() }, glow: { value: new THREE.Color(glow).convertSRGBToLinear() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top, hor, glow; varying vec3 vP; void main(){ float y = max(vP.y, 0.0); vec3 c = mix(hor, top, pow(smoothstep(0.0, 0.55, y), 0.7)); c += glow * pow(1.0 - y, 8.0) * 0.55; gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}',
    });
    const s = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m); s.userData.noOcc = true; s.userData.noGB = true; s.renderOrder = -10;
    return s;
  };

  // ---------------------------------------------------------------------------------------------
  // particle simulation: positions, velocities and lifetimes integrated on the CPU every frame,
  // drawn as soft round point sprites (one additive layer for embers and spray, one normal layer)
  // ---------------------------------------------------------------------------------------------
  const KINDS = {
    //            add  size     life        drag  buoy  grav  turb   col0                 col1                 a0   a1
    ember:  { add: 1, s: [.14, .32], l: [1.2, 2.6], drag: .6, buoy: 4.2, grav: 0, turb: 2.4, c0: [1, .85, .45], c1: [1, .25, .05], a: [1, 0] },
    spark:  { add: 1, s: [.08, .16], l: [.4, .9], drag: .2, buoy: 0, grav: 9, turb: .4, c0: [1, .95, .7], c1: [1, .5, .1], a: [1, 0] },
    smoke:  { add: 0, s: [1.6, 3.4], l: [3.5, 6], drag: .9, buoy: 1.6, grav: 0, turb: 1.1, c0: [.32, .3, .34], c1: [.16, .15, .18], a: [.42, 0], grow: 2.4 },
    spray:  { add: 0, s: [.07, .13], l: [.9, 1.3], drag: .05, buoy: 0, grav: 9.8, turb: .2, c0: [.78, .88, .96], c1: [.62, .76, .9], a: [.75, .15] },
    mist:   { add: 0, s: [.8, 1.6], l: [.8, 1.4], drag: 1.6, buoy: .4, grav: 0, turb: .8, c0: [.85, .9, .95], c1: [.85, .9, .95], a: [.25, 0], grow: 1.6 },
    rain:   { add: 0, s: [.09, .14], l: [1.4, 1.8], drag: 0, buoy: 0, grav: 0, turb: 0, c0: [.75, .82, .9], c1: [.75, .82, .9], a: [.55, .55] },
    splash: { add: 0, s: [.12, .2], l: [.25, .45], drag: .5, buoy: 0, grav: 9.8, turb: 0, c0: [.8, .87, .95], c1: [.8, .87, .95], a: [.6, 0] },
    dust:   { add: 0, s: [1.4, 3.2], l: [3, 5.5], drag: 1.2, buoy: .7, grav: 0, turb: 1.4, c0: [.66, .6, .52], c1: [.58, .54, .48], a: [.5, 0], grow: 2 },
    debris: { add: 0, s: [.18, .34], l: [1.6, 2.6], drag: .1, buoy: 0, grav: 12, turb: 0, c0: [.35, .32, .3], c1: [.35, .32, .3], a: [1, 1], bounce: true },
  };
  FX.Particles = function (THREE, max = 7000) {
    const P = { max, n: 0, kinds: KINDS, enabled: true };
    const pos = new Float32Array(max * 3), vel = new Float32Array(max * 3), life = new Float32Array(max), maxL = new Float32Array(max), size = new Float32Array(max), kind = new Array(max);
    const layer = add => {
      const g = new THREE.BufferGeometry(), p = new Float32Array(max * 3), c = new Float32Array(max * 4), s = new Float32Array(max);
      g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aColor', new THREE.BufferAttribute(c, 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize', new THREE.BufferAttribute(s, 1).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uScale: { value: 400 }, uGain: { value: 1 } },
        vertexShader: 'attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC; void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 0.0, 220.0); gl_Position = projectionMatrix * mv; }',
        fragmentShader: `uniform float uGain; varying vec4 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); float a = ${add ? 'pow(max(0.0, 1.0 - d * 2.0), 1.6)' : 'smoothstep(0.5, 0.05, d)'}; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * uGain, vC.a * a);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`,
      });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.userData.noGB = true; pts.userData.noOcc = true; pts.renderOrder = add ? 5 : 4;
      return { pts, p, c, s, g };
    };
    P.add = layer(true); P.norm = layer(false);
    P.objects = [P.add.pts, P.norm.pts];
    P.setGain = g => { P.add.pts.material.uniforms.uGain.value = g; };
    // rain: short line streaks recycled in a box that follows what the camera looks at
    const RN = 1600, rp = new Float32Array(RN * 6), rv = new Float32Array(RN), rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage));
    const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb8c6d6, transparent: true, opacity: .38, depthWrite: false }));
    rain.frustumCulled = false; rain.userData.noGB = true; rain.userData.noOcc = true; rain.visible = false;
    P.objects.push(rain);
    P.rain = { on: 0, c: [0, 0, 0], n: RN, mesh: rain, wind: [3, 0, 1.2] };
    for (let i = 0; i < RN; i++) { rp[i * 6 + 1] = -99; rv[i] = 20 + Math.random() * 8; }
    function rainUpdate(dt) {
      const R = P.rain, want = Math.floor(RN * Math.min(1, R.on)); rain.visible = want > 0;
      if (!want) return;
      const [cx, cy, cz] = R.c, [wx, , wz] = R.wind, L = .9;
      for (let i = 0; i < want; i++) {
        let x = rp[i * 6], y = rp[i * 6 + 1], z = rp[i * 6 + 2];
        const g = P.ground(x, z);
        if (y < g || Math.abs(x - cx) > 45 || Math.abs(z - cz) > 45) {
          if (y < g && y > -50 && Math.random() < .08) P.emit('splash', [x, g + .03, z], 2, { vel: [0, 2, 0], jitter: [1, .7, 1] });
          x = cx + (Math.random() - .5) * 90; z = cz + (Math.random() - .5) * 90; y = cy + 6 + Math.random() * 30;
        }
        const v = rv[i]; x += wx * dt; z += wz * dt; y -= v * dt;
        rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z;
        rp[i * 6 + 3] = x - wx / v * L; rp[i * 6 + 4] = y + L; rp[i * 6 + 5] = z - wz / v * L;
      }
      rg.setDrawRange(0, want * 2); rg.attributes.position.needsUpdate = true;
    }
    const r = (a, b) => a + Math.random() * (b - a);
    // emit n particles of a kind at p (with a random spread and an initial velocity)
    P.emit = (k, p, n, o = {}) => {
      if (!P.enabled) return;
      const K = KINDS[k], sp = o.spread || [0, 0, 0], v = o.vel || [0, 0, 0], jv = o.jitter || [0, 0, 0];
      for (let i = 0; i < n && P.n < max; i++) {
        const j = P.n++;
        pos[j * 3] = p[0] + r(-sp[0], sp[0]); pos[j * 3 + 1] = p[1] + r(-sp[1], sp[1]); pos[j * 3 + 2] = p[2] + r(-sp[2], sp[2]);
        vel[j * 3] = v[0] + r(-jv[0], jv[0]); vel[j * 3 + 1] = v[1] + r(-jv[1], jv[1]); vel[j * 3 + 2] = v[2] + r(-jv[2], jv[2]);
        maxL[j] = r(K.l[0], K.l[1]) * (o.life || 1); life[j] = 0; size[j] = r(K.s[0], K.s[1]) * (o.size || 1); kind[j] = k;
      }
    };
    // a fractional emission rate: emits on average rate × dt particles per frame
    const acc = {};
    P.rate = (id, k, p, rate, dt, o) => { acc[id] = (acc[id] || 0) + rate * dt; const n = Math.floor(acc[id]); if (n > 0) { acc[id] -= n; P.emit(k, p, n, o); } };
    P.clear = () => { P.n = 0; for (const k in acc) delete acc[k]; };
    P.ground = () => 0;           // height of the surface below a point (water level in the flood)
    P.update = (dt, time, wind = [1.2, 0, .4]) => {
      rainUpdate(dt);
      let i = 0;
      while (i < P.n) {
        life[i] += dt;
        if (life[i] >= maxL[i]) {            // swap the last particle into this slot
          const L = --P.n;
          pos[i * 3] = pos[L * 3]; pos[i * 3 + 1] = pos[L * 3 + 1]; pos[i * 3 + 2] = pos[L * 3 + 2];
          vel[i * 3] = vel[L * 3]; vel[i * 3 + 1] = vel[L * 3 + 1]; vel[i * 3 + 2] = vel[L * 3 + 2];
          life[i] = life[L]; maxL[i] = maxL[L]; size[i] = size[L]; kind[i] = kind[L];
          continue;
        }
        const K = KINDS[kind[i]], x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        // forces: buoyancy, gravity, wind, a cheap divergence-free swirl for turbulence, and drag
        const t = time * .9, sw = K.turb;
        const tx = Math.sin(y * .7 + t + z * .3) - Math.cos(z * .6 - t * .8), tz = Math.cos(x * .6 + t * 1.1) - Math.sin(y * .5 - t);
        vel[i * 3] += (tx * sw + wind[0] * K.drag) * dt;
        vel[i * 3 + 1] += (K.buoy - K.grav) * dt;
        vel[i * 3 + 2] += (tz * sw + wind[2] * K.drag) * dt;
        const d = Math.exp(-K.drag * dt); vel[i * 3] *= d; vel[i * 3 + 2] *= d; if (K.buoy) vel[i * 3 + 1] *= d;
        pos[i * 3] = x + vel[i * 3] * dt; pos[i * 3 + 1] = y + vel[i * 3 + 1] * dt; pos[i * 3 + 2] = z + vel[i * 3 + 2] * dt;
        const g = P.ground(pos[i * 3], pos[i * 3 + 2]);
        if (pos[i * 3 + 1] < g) {
          if (K.bounce && vel[i * 3 + 1] < -1.5) { pos[i * 3 + 1] = g; vel[i * 3 + 1] *= -.32; vel[i * 3] *= .6; vel[i * 3 + 2] *= .6; }
          else if (kind[i] === 'rain' || kind[i] === 'spray') { if (Math.random() < (kind[i] === 'rain' ? .12 : .3)) P.emit('splash', [pos[i * 3], g + .05, pos[i * 3 + 2]], 2, { vel: [0, 2.2, 0], jitter: [1, .8, 1] }); life[i] = maxL[i]; }
          else { pos[i * 3 + 1] = g; vel[i * 3 + 1] = 0; }
        }
        i++;
      }
      // write both draw layers
      let na = 0, nn = 0;
      for (let j = 0; j < P.n; j++) {
        const K = KINDS[kind[j]], u = life[j] / maxL[j], L = K.add ? P.add : P.norm, o = K.add ? na++ : nn++;
        L.p[o * 3] = pos[j * 3]; L.p[o * 3 + 1] = pos[j * 3 + 1]; L.p[o * 3 + 2] = pos[j * 3 + 2];
        const fadeIn = Math.min(1, u * 8);
        L.c[o * 4] = K.c0[0] + (K.c1[0] - K.c0[0]) * u; L.c[o * 4 + 1] = K.c0[1] + (K.c1[1] - K.c0[1]) * u; L.c[o * 4 + 2] = K.c0[2] + (K.c1[2] - K.c0[2]) * u;
        L.c[o * 4 + 3] = (K.a[0] + (K.a[1] - K.a[0]) * u) * fadeIn;
        L.s[o] = size[j] * (1 + (K.grow || 0) * u);
      }
      for (const [L, c] of [[P.add, na], [P.norm, nn]]) {
        L.g.setDrawRange(0, c);
        for (const k of ['position', 'aColor', 'aSize']) L.g.attributes[k].needsUpdate = true;
      }
    };
    // point size in pixels = world size × (buffer height / 2) / (tan(fov / 2) × distance)
    P.setScale = (h, fov) => { P.add.pts.material.uniforms.uScale.value = P.norm.pts.material.uniforms.uScale.value = h / 2 / Math.tan(fov * Math.PI / 360); };
    return P;
  };

  // ---------------------------------------------------------------------------------------------
  // post-processing. HDR when the GPU can render to half-float targets: the scene is drawn in linear light,
  // then one composite pass adds screen-space reflections, an anamorphic lens (horizontal streaks, bloom,
  // chromatic fringing, vignette, grain, letterbox) and applies ACES tone mapping and sRGB output.
  // Without half-float targets the scene is tone-mapped as usual and the same effects run on display colours.
  // ---------------------------------------------------------------------------------------------
  const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  FX.Post = function (THREE, renderer, opts = {}) {
    const gl2 = renderer.capabilities.isWebGL2;
    const hdr = gl2 && opts.hdr !== false && renderer.extensions.has('EXT_color_buffer_float');
    const P = { ssr: gl2, lens: true, hdr, w: 1, h: 1 };
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = (o = {}) => { const t = new THREE.WebGLRenderTarget(1, 1, Object.assign({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, type }, o)); t.texture.generateMipmaps = false; return t; };
    let color;
    if (gl2) { color = new THREE.WebGLMultisampleRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type }); color.samples = 4; }
    else color = rt({ depthBuffer: true });
    if (!hdr) color.texture.encoding = THREE.sRGBEncoding;       // display colours in 8 bits
    let gbuf = null;
    if (P.ssr) {
      gbuf = rt({ depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType });
      gbuf.depthTexture = new THREE.DepthTexture(1, 1); gbuf.depthTexture.type = THREE.UnsignedIntType;
    }
    const ssr = rt(), bright = rt(), st = [rt(), rt()], bl = [rt(), rt()];

    const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
    const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };
    const SM = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: QUAD_V, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false });

    // G-buffer: view-space normal in rgb, reflectivity in alpha (flat wet ground, or a fixed value such as water)
    const gbMat = fixed => new THREE.ShaderMaterial({
      uniforms: { uFixed: { value: fixed }, uGround: { value: .5 } },
      vertexShader: `#include <common>
        varying vec3 vN; varying float vY; varying float vNY;
        void main(){
          #include <beginnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <project_vertex>
          vN = normalize(transformedNormal);
          vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          wp = modelMatrix * wp; vY = wp.y;
          vNY = (vec4(vN, 0.0) * viewMatrix).y;
        }`,
      fragmentShader: `uniform float uFixed, uGround; varying vec3 vN; varying float vY; varying float vNY;
        void main(){
          float s = uFixed >= 0.0 ? uFixed : uGround * step(0.9, vNY) * step(vY, 0.2);
          gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, s);
        }`,
    });
    const gbAuto = gbMat(-1), gbCache = {};
    const gbFor = v => v == null ? gbAuto : (gbCache[v] ||= gbMat(v));

    const ssrMat = SM({ tDepth: { value: gbuf && gbuf.depthTexture }, tNormal: { value: gbuf && gbuf.texture }, tColor: { value: color.texture }, uProj: { value: new THREE.Matrix4() }, uInv: { value: new THREE.Matrix4() }, uMax: { value: 70 }, uThick: { value: 1.2 }, uTime: { value: 0 }, uSky: { value: new THREE.Color() } },
      `uniform sampler2D tDepth, tNormal, tColor; uniform mat4 uProj, uInv; uniform float uMax, uThick, uTime; uniform vec3 uSky; varying vec2 vUv;
      vec3 vpos(vec2 uv, float d){ vec4 v = uInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec4 ns = texture2D(tNormal, vUv); float str = ns.a;
        float d = texture2D(tDepth, vUv).x;
        if (str < 0.01 || d >= 1.0) { gl_FragColor = vec4(0.0); return; }
        vec3 P = vpos(vUv, d), N = normalize(ns.xyz * 2.0 - 1.0), V = normalize(P), R = normalize(reflect(V, N));
        float fres = 0.18 + 0.82 * pow(1.0 - max(dot(-V, N), 0.0), 4.0);
        float stepL = uMax / 64.0; vec3 pos = P + N * 0.03 + R * stepL * (0.5 + 0.5 * hash(gl_FragCoord.xy));
        vec2 huv = vec2(-1.0); vec3 hp = pos;
        for (int i = 0; i < 40; i++) {
          vec3 prev = pos; pos += R * stepL; stepL *= 1.07;
          vec4 c = uProj * vec4(pos, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || c.w < 0.0) break;
          float sd = texture2D(tDepth, uv).x; if (sd >= 1.0) continue;
          float dz = vpos(uv, sd).z - pos.z;
          if (dz > 0.0 && dz < uThick + stepL * 1.5) {
            vec3 a = prev, b = pos;
            for (int j = 0; j < 5; j++) { vec3 m = (a + b) * 0.5; vec4 cm = uProj * vec4(m, 1.0); vec2 um = cm.xy / cm.w * 0.5 + 0.5; float smd = texture2D(tDepth, um).x; if (vpos(um, smd).z - m.z > 0.0) b = m; else a = m; }
            vec4 cb = uProj * vec4(b, 1.0); huv = cb.xy / cb.w * 0.5 + 0.5; hp = b; break;
          }
        }
        // a ray that leaves the screen or reaches the sky reflects the sky colour
        if (huv.x < 0.0) { gl_FragColor = vec4(uSky, str * fres * 0.6); return; }
        float edge = smoothstep(0.0, 0.12, min(min(huv.x, 1.0 - huv.x), min(huv.y, 1.0 - huv.y)));
        float fadeD = 1.0 - smoothstep(0.5 * uMax, uMax, length(hp - P));
        vec3 hit = texture2D(tColor, huv).rgb;
        gl_FragColor = vec4(mix(uSky, hit, edge * fadeD), str * fres);
      }`);

    const brightMat = SM({ tColor: { value: color.texture }, uTh: { value: 1 }, uHDR: { value: hdr ? 1 : 0 } },
      `uniform sampler2D tColor; uniform float uTh, uHDR; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tColor, vUv).rgb;
        float l = max(c.r, max(c.g, c.b));                 // by the brightest channel, so saturated red sirens count
        float k = uHDR > 0.5 ? smoothstep(uTh, uTh * 1.8, l) : smoothstep(uTh, 1.0, l);
        gl_FragColor = vec4(min(c * k, vec3(24.0)), 1.0); }`);
    // separable 5-tap blur, offsets in texels. Widening horizontal passes over a squashed target make the streak.
    const blurMat = SM({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
      `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
      void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 0.227;
        s += (texture2D(tSrc, vUv + uDir * 1.38).rgb + texture2D(tSrc, vUv - uDir * 1.38).rgb) * 0.316;
        s += (texture2D(tSrc, vUv + uDir * 3.23).rgb + texture2D(tSrc, vUv - uDir * 3.23).rgb) * 0.070;
        gl_FragColor = vec4(s, 1.0); }`);
    const compMat = SM({
      tColor: { value: color.texture }, tSSR: { value: ssr.texture }, tStreak: { value: st[0].texture }, tBloom: { value: bl[0].texture },
      uSSR: { value: 1 }, uStreak: { value: 1 }, uBloom: { value: .5 }, uCA: { value: .0012 }, uVig: { value: .36 }, uGrain: { value: .01 }, uBars: { value: 0 },
      uTime: { value: 0 }, uTint: { value: new THREE.Color(.42, .66, 1.4) }, uLens: { value: 1 }, uHDR: { value: hdr ? 1 : 0 }, uExposure: { value: 1.1 },
    }, `uniform sampler2D tColor, tSSR, tStreak, tBloom; uniform float uSSR, uStreak, uBloom, uCA, uVig, uGrain, uBars, uTime, uLens, uHDR, uExposure; uniform vec3 uTint; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 rsFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 rsACES(vec3 c){
        const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
        const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
        c *= uExposure / 0.6; c = O * rsFit(I * c); return clamp(c, 0.0, 1.0); }
      vec3 rsSRGB(vec3 v){ return mix(pow(v, vec3(0.41666)) * 1.055 - 0.055, v * 12.92, vec3(lessThanEqual(v, vec3(0.0031308)))); }
      void main(){
        vec2 d = vUv - 0.5; float r2 = dot(d, d);
        vec2 off = d * uCA * r2 * 4.0 * uLens;
        vec3 c = vec3(texture2D(tColor, vUv + off).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv - off).b);
        vec4 r = texture2D(tSSR, vUv) * uSSR; float ra = clamp(r.a, 0.0, 1.0);
        c = c * (1.0 - ra * 0.4) + r.rgb * ra;
        c += texture2D(tBloom, vUv).rgb * uBloom * uLens;
        c += texture2D(tStreak, vUv).rgb * uTint * uStreak * uLens;
        if (uHDR > 0.5) c = rsSRGB(rsACES(c));
        float v = smoothstep(0.95, 0.3, length(d * vec2(0.85, 1.15))); c *= mix(1.0, v, uVig * uLens);
        c += (hash(vUv * 731.0 + uTime) - 0.5) * uGrain * uLens;
        c = mix(c, vec3(0.0), step(0.5 - uBars, abs(vUv.y - 0.5)));
        gl_FragColor = vec4(c, 1.0);
      }`);
    P.comp = compMat.uniforms; P.ssrU = ssrMat.uniforms; P.brightU = brightMat.uniforms;

    P.setSize = (w, h) => {
      P.w = w; P.h = h;
      color.setSize(w, h);
      const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
      if (gbuf) gbuf.setSize(hw, hh);
      ssr.setSize(hw, hh);
      const sw = Math.max(1, w >> 1), sh = Math.max(1, h >> 2), bw = Math.max(1, w >> 2), bh = Math.max(1, h >> 2);
      bright.setSize(sw, sh); st[0].setSize(sw, sh); st[1].setSize(sw, sh); bl[0].setSize(bw, bh); bl[1].setSize(bw, bh);
    };

    // render the scene once more with every mesh swapped to the G-buffer material; particles, lines and see-through things are left out
    const swapped = [], hidden = [];
    function gbufferPass(scene, camera, ground) {
      gbAuto.uniforms.uGround.value = ground;
      scene.traverse(m => {
        if (!m.visible) return;
        if (m.userData.noGB || m.isPoints || m.isSprite || m.isLine) { m.visible = false; hidden.push(m); return; }
        if (!m.isMesh) return;
        const mat = m.material;
        if (Array.isArray(mat) || mat.isShaderMaterial || mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.opacity < .45 && m.userData.ssr == null)) { m.visible = false; hidden.push(m); return; }
        swapped.push(m, mat); m.material = gbFor(m.userData.ssr);
      });
      const bg = scene.background, fog = scene.fog; scene.background = null; scene.fog = null;
      const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
      renderer.setClearColor(0x808080, 0); renderer.setRenderTarget(gbuf); renderer.clear(); renderer.render(scene, camera);
      renderer.setClearColor(cc, ca);
      renderer.shadowMap.autoUpdate = au; scene.background = bg; scene.fog = fog;
      for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
      for (const m of hidden) m.visible = true;
      swapped.length = 0; hidden.length = 0;
    }

    // o: { ground (reflectivity of flat ground), sky (colour for rays that miss), threshold, streak, bloom, exposure, bars, time }
    P.render = (scene, camera, o) => {
      const t = o.time || 0;
      renderer.setRenderTarget(color); renderer.render(scene, camera);
      const useSSR = P.ssr && o.ground > 0;
      if (useSSR) {
        gbufferPass(scene, camera, o.ground);
        P.ssrU.uProj.value.copy(camera.projectionMatrix); P.ssrU.uInv.value.copy(camera.projectionMatrixInverse); P.ssrU.uTime.value = t % 10;
        P.ssrU.uSky.value.copy(o.sky || new THREE.Color(0));
        pass(ssrMat, ssr);
      }
      compMat.uniforms.uSSR.value = useSSR ? 1 : 0;
      if (P.lens) {
        P.brightU.uTh.value = o.threshold ?? (hdr ? 2.1 : .93);
        pass(brightMat, bright);
        let src = bright; const sw = st[0].width;
        [1, 2.5, 6, 14, 30].forEach((k, i) => { blurMat.uniforms.tSrc.value = src.texture; blurMat.uniforms.uDir.value.set(k / sw, 0); const dst = st[i % 2]; pass(blurMat, dst); src = dst; });
        compMat.uniforms.tStreak.value = src.texture;
        let b = bright;
        for (let r = 0; r < 2; r++) {
          blurMat.uniforms.tSrc.value = b.texture; blurMat.uniforms.uDir.value.set((1 + r * 1.5) / bl[0].width, 0); pass(blurMat, bl[1]);
          blurMat.uniforms.tSrc.value = bl[1].texture; blurMat.uniforms.uDir.value.set(0, (1 + r * 1.5) / bl[0].height); pass(blurMat, bl[0]); b = bl[0];
        }
      }
      const u = compMat.uniforms;
      u.uLens.value = P.lens ? 1 : 0; u.uTime.value = t % 10; u.uExposure.value = o.exposure ?? 1.1;
      u.uStreak.value = o.streak ?? 1; u.uBloom.value = o.bloom ?? .5; u.uBars.value = o.bars ?? 0; u.uGrain.value = o.grain ?? .01;
      pass(compMat, null);
    };
    return P;
  };

  window.RSFX = FX;
})();
