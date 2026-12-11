/* Abyss data: raw measurement -> features -> normalised value -> synth destination.
   Everything drawn on the map and everything heard comes from the one grid returned by AB.loadRegion. */
(function () {
  const AB = window.AB, GW = AB.GW, GH = AB.GH;
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
  const clamp = AB.clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = AB.lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- loading ---------- */
  const waiting = {}, raw = {};
  const script = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('missing ' + src)); document.head.appendChild(s); });
  AB.gotPlace = (id, b) => { raw[id] = Float32Array.from(new Int16Array(bytes(b))); };
  AB.gotWorld = (w, h, b) => { AB.world = { w, h, z: new Int16Array(bytes(b)) }; };
  AB.gotWoa = o => { AB.woa = { t: new Int16Array(bytes(o.t)), s: new Int16Array(bytes(o.s)), o: new Int16Array(bytes(o.o)) }; };
  AB.loadAtlas = () => Promise.all([script('data/world.js'), script('data/woa.js')]);

  const NOAA = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage';
  async function cached(url) {                                   // regions you have visited stay playable offline
    const box = window.caches && location.protocol !== 'file:' ? await caches.open('abyss-regions').catch(() => null) : null;
    const hit = box && await box.match(url); if (hit) return hit.arrayBuffer();
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('NOAA answered ' + r.status);
    if (box) box.put(url, r.clone()).catch(() => {});
    return r.arrayBuffer();
  }
  // place: {id} for a bundled region or {lat, lon, km} for anywhere else
  AB.loadRegion = async place => {
    const p = AB.PLACES.find(q => q.id === place.id) || place, b = AB.box(p.lat, p.lon, p.km);
    let z, source;
    if (p.id) {
      if (!raw[p.id]) await (waiting[p.id] = waiting[p.id] || script(`data/places/${p.id}.js`).catch(e => { delete waiting[p.id]; throw e; }));
      z = raw[p.id]; source = 'GEBCO_2020 grid, 15 arc-second, bundled';
    } else {
      const q = `?bbox=${b.w},${b.s},${b.e},${b.n}&bboxSR=4326&imageSR=4326&size=${GW},${GH}&format=bsq&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image`;
      const buf = await cached(NOAA + q); if (buf.byteLength < GW * GH * 4) throw new Error('NOAA sent no grid for this box');
      z = new Float32Array(buf.slice(0, GW * GH * 4)); source = 'NOAA NCEI DEM Global Mosaic, fetched';
      if (!z.every(v => v > -12000 && v < 9000)) throw new Error('The grid has gaps here');
    }
    let lo = Infinity, hi = -Infinity; for (const v of z) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return { ...p, box: b, z, lo, hi, mpx: p.km * 1000 / (GW - 1), source };
  };
  // height in metres at unit coords (u east, v south)
  const height = AB.height = (R, u, v) => {
    const x = clamp(u) * (GW - 1), y = clamp(v) * (GH - 1), i = Math.min(GW - 2, x | 0), j = Math.min(GH - 2, y | 0), fx = x - i, fy = y - j, k = j * GW + i, z = R.z;
    return (z[k] * (1 - fx) + z[k + 1] * fx) * (1 - fy) + (z[k + GW] * (1 - fx) + z[k + GW + 1] * fx) * fy;
  };
  AB.toLatLon = (R, u, v) => [lerp(R.box.n, R.box.s, v), ((lerp(R.box.w, R.box.e, u) + 540) % 360) - 180];

  /* ---------- climatology: World Ocean Atlas 2023, annual mean, 2 degree cells ---------- */
  AB.climate = (lat, lon, depth) => {
    const out = { t: null, s: null, o: null, strat: null, level: null }; if (!AB.woa || depth <= 0) return out;
    const L = AB.WOA_LEVELS, n = L.length, cell = (Math.min(89, Math.floor((lat + 90) / 2)) * 180 + Math.floor((((lon + 180) % 360 + 360) % 360) / 2)) * n;
    const at = (k, i) => { const v = AB.woa[k][cell + i]; return v === -32768 ? null : v / (k === 'o' ? 10 : 100); };
    let i = n - 1; while (i > 0 && L[i] > depth) i--;
    if (at('t', i) === null) i = Math.max(0, i - 1);              // one level up at most: surface water must not stand in for the deep
    if (at('t', i) === null) return out;
    out.t = at('t', i); out.s = at('s', i); out.o = at('o', i); if (out.t !== null) out.level = L[i];
    const top = [at('t', 0), at('s', 0)], d = Math.min(i, 5), bot = [at('t', d), at('s', d)];
    if (d > 0 && ![...top, ...bot].includes(null)) out.strat = Math.max(0, rho(...bot) - rho(...top));
    return out;
  };
  // surface-pressure density of seawater, kg/m3 (UNESCO EOS-80 at p = 0, without the S^2 term)
  const rho = (t, s) => 999.842594 + 6.793952e-2 * t - 9.09529e-3 * t * t + 1.001685e-4 * t ** 3 + s * (0.824493 - 4.0899e-3 * t + 7.6438e-5 * t * t) + Math.pow(s, 1.5) * (-5.72466e-3 + 1.0227e-4 * t);

  /* ---------- features at one point ---------- */
  // Windows are fixed in kilometres so places compare fairly: 3 km for slope, curvature and roughness, 12 km for relief.
  AB.featuresAt = (R, u, v) => {
    const h0 = height(R, u, v), depth = -h0, kx = 1000 / R.mpx / (GW - 1), ky = 1000 / R.mpx / (GH - 1);
    const at = (dx, dy) => height(R, u + dx * kx, v + dy * ky), s = 3;
    const gx = (at(s, 0) - at(-s, 0)) / (2 * s * 1000), gy = (at(0, s) - at(0, -s)) / (2 * s * 1000);
    const slope = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI;
    const curv = Math.abs(at(s, 0) + at(-s, 0) + at(0, s) + at(0, -s) - 4 * h0) / (s * s);      // m per km^2
    let lo = h0, hi = h0, sq = 0, n = 0;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const w = at(i * 3, j * 3); if (w < lo) lo = w; if (w > hi) hi = w;
      const a = at(i, j), mean = (at(i - 1.5, j) + at(i + 1.5, j) + at(i, j - 1.5) + at(i, j + 1.5)) / 4; sq += (a - mean) ** 2; n++;   // what a smooth surface would not predict
    }
    const [lat, lon] = AB.toLatLon(R, u, v);
    const base = { lat, lon, h: h0, land: depth <= 0 };
    if (depth <= 0) return { ...base, depth: null, slope: null, relief: null, rough: null, curv: null, temp: null, salt: null, strat: null, oxy: null, level: null };
    const c = AB.climate(lat, lon, depth);
    return { ...base, depth, slope, relief: hi - lo, rough: Math.sqrt(sq / n), curv, temp: c.t, salt: c.s, strat: c.strat, oxy: c.o, level: c.level };
  };

  /* ---------- mapping registry, version 1: one datum, one parameter ---------- */
  const G = 'the bathymetry grid', W = 'World Ocean Atlas 2023, annual mean, 2° cells';
  AB.MAPS = [
    { id: 'depth', name: 'Water depth', to: 'Upper tilt', unit: 'm', dp: 0, col: 'bathy', lo: 0, hi: 11000, on: 1, amt: .7, src: G, gives: 'up to −14 dB above 500 Hz', why: 'Light and detail fall away with depth, so deeper places darken the upper voices. The fundamental is untouched.' },
    { id: 'relief', name: 'Relief', to: 'Terrain level', unit: 'm', dp: 0, col: 'bathy', lo: 0, hi: 3500, on: 1, amt: .6, src: G + ', highest minus lowest within 12 km', gives: 'terrain oscillator from quiet to full', why: 'More vertical ground gives the terrain oscillator more presence.' },
    { id: 'slope', name: 'Slope', to: 'Filter env', unit: '°', dp: 1, col: 'geo', lo: 0, hi: 30, on: 1, amt: .7, src: G + ', steepness over 6 km', gives: 'up to +3 oct of envelope', why: 'A sudden descent makes a more pronounced filter contour.' },
    { id: 'rough', name: 'Roughness', to: 'Wavefold', unit: 'm', dp: 0, col: 'geo', lo: 0, hi: 160, on: 1, amt: .6, src: G + ', height a smooth surface would not predict, RMS within 4 km', gives: 'up to 80% fold', why: 'Irregular ground folds the wave into irregular harmonics.' },
    { id: 'curv', name: 'Curvature', to: 'Filter decay', unit: 'm/km²', dp: 0, col: 'geo', lo: 0, hi: 250, on: 1, amt: .6, src: G + ', bend over 6 km', gives: 'decay down to a quarter', why: 'Sharp forms give short transients, broad ones give long ones.' },
    { id: 'temp', name: 'Temperature', to: 'Cutoff', unit: '°C', dp: 1, col: 'heat', lo: -2, hi: 30, on: 1, amt: .5, src: W, gives: 'up to +3 oct', why: 'Warmer water opens the filter.' },
    { id: 'salt', name: 'Salinity', to: 'FM index', unit: 'g/kg', dp: 1, col: 'chem', lo: 32, hi: 41, on: 0, amt: .5, src: W, gives: 'up to +50% FM', why: 'An artistic pairing with dissolved material, not a physical one. Off until you ask for it.' },
    { id: 'strat', name: 'Layering', to: 'Width', unit: 'kg/m³', dp: 1, col: 'water', lo: 0, hi: 6, on: 0, amt: .5, src: W + ', density difference from the surface to 700 m', gives: 'up to +80% width', why: 'Layered water spreads the upper voices into layers. Lows stay mono.' },
    { id: 'oxy', name: 'Oxygen', to: 'Noise', unit: 'µmol/kg', dp: 0, col: 'chem', lo: 0, hi: 400, on: 0, amt: .4, src: W, gives: 'up to +30% noise', why: 'An artistic pairing with aeration. Off until you ask for it.' }
  ];
  AB.defaultMap = () => Object.fromEntries(AB.MAPS.map(m => [m.id, { on: !!m.on, amt: m.amt, inv: false, curve: 1, sm: .12 }]));
  // 0..1 position of a raw reading inside its fixed reference range, after inversion and curve; null = no data
  AB.normal = (m, c, raw) => { if (raw === null || raw === undefined || !c.on) return null; let x = clamp((raw - m.lo) / (m.hi - m.lo)); if (c.inv) x = 1 - x; return Math.pow(x, c.curve); };

  // patch + macros + smoothed map values -> the parameters the voices actually use
  AB.effective = (P, M, map, x) => {
    const T = M.terrain, k = id => x[id] === null || x[id] === undefined ? 0 : x[id] * map[id].amt * T;
    const w = (M.weight - .5) * 2, c = (M.character - .5) * 2, E = { ...P };
    const rel = x.relief === null || x.relief === undefined ? 1 : 1 - map.relief.amt * (1 - x.relief);
    E.mixA = Math.cos(T * Math.PI / 2); E.mixB = Math.sin(T * Math.PI / 2);              // equal-power, conventional to terrain
    E.sub = P.sub * Math.pow(2, w * .8); E.body = P.body * Math.pow(2, -w * .6);
    E.geo = P.geo * rel * Math.pow(2, -w * .6);
    E.tilt = -14 * k('depth');
    E.cut = AB.cutHz(P.cut) * Math.pow(2, c * 1.2 + 3 * k('temp'));
    E.fenv = P.fenv + 3 * k('slope');
    E.fdec = P.fdec * Math.pow(2, -2 * k('curv'));
    E.fold = clamp(P.fold + .8 * k('rough') + Math.max(0, c) * .25);
    E.drive = clamp(P.drive + c * .35);
    E.fm = P.fm + .5 * k('salt'); E.width = clamp(P.width + .8 * k('strat')); E.tex = clamp(P.tex + .3 * k('oxy'));
    return E;
  };
  AB.cutHz = v => 40 * Math.pow(2, v * Math.log2(400));          // 0..1 -> 40 Hz..16 kHz

  /* ---------- terrain wavetable ----------
     64 frames of 256 samples, band-limited into 7 levels (the Geoizer table). Each frame is the seabed under one path.
     New for bass: every frame is rotated so its fundamental starts in sine phase. That changes where the loop is read
     from, not its shape, and it keeps the terrain from cancelling the sub. */
  const F = 64, N = 256, HMAX = 128, LV = 7, COS = new Float32Array(N), SIN = new Float32Array(N);
  for (let i = 0; i < N; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N); }
  const FLOOR = 60;                                             // metres: ground flatter than this stays quiet instead of being amplified
  AB.WT = { F, N };
  AB.buildTable = (R, frames) => {
    const data = new Float32Array(LV * F * N), profiles = [], peaks = [];
    frames.forEach((path, fi) => {
      const p = new Float32Array(N), n = path.length - 1; let mean = 0, pk = 0;
      for (let i = 0; i < N; i++) { const x = i / N * n, k = Math.min(n - 1, x | 0), f = x - k; p[i] = height(R, lerp(path[k][0], path[k + 1][0], f), lerp(path[k][1], path[k + 1][1], f)); }
      profiles.push(p.slice());
      const a = p[0], e = height(R, ...path[n]);
      for (let i = 0; i < N; i++) { p[i] -= a + (e - a) * i / N; mean += p[i] / N; }       // level the ends so the loop has no step
      for (let i = 0; i < N; i++) { p[i] -= mean; pk = Math.max(pk, Math.abs(p[i])); }
      peaks.push(pk);
      const g = 1 / Math.max(pk, FLOOR), re = new Float32Array(HMAX + 1), im = new Float32Array(HMAX + 1);
      for (let h = 1; h < HMAX; h++) { let r = 0, s = 0; for (let i = 0; i < N; i++) { const j = (h * i) % N; r += p[i] * COS[j]; s += p[i] * SIN[j]; } re[h] = r * g * 2 / N; im[h] = s * g * 2 / N; }
      const sh = Math.atan2(re[1], im[1]);                      // a cos + b sin = A sin(x + sh): shift every harmonic by -h*sh
      for (let h = 1; h < HMAX; h++) { const c = Math.cos(h * sh), s = Math.sin(h * sh), r = re[h], q = im[h]; re[h] = r * c - q * s; im[h] = r * s + q * c; }
      let norm = 1;
      for (let L = 0; L < LV; L++) {
        const maxH = Math.min(HMAX - 1, HMAX >> L), o = (L * F + fi) * N; let m = 0;
        for (let h = 1; h <= maxH; h++) { const r = re[h], q = im[h]; if (Math.abs(r) + Math.abs(q) < 1e-5) continue; for (let i = 0; i < N; i++) { const j = (h * i) % N; data[o + i] += r * COS[j] + q * SIN[j]; } }
        if (!L) { for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(data[o + i])); norm = m > 1 ? 1 / m : 1; }
        for (let i = 0; i < N; i++) data[o + i] *= norm;
      }
    });
    return { F, N, L: LV, H: HMAX, data, profiles, peaks };
  };

  /* ---------- paths ---------- */
  const ASP = GW / GH;                                          // v units are this much longer than u units
  // the read shape (a line or a closed loop, as offsets from its centre) placed at 64 positions
  AB.frames = (shape, pin, path) => {
    const out = [], o = shape.pts, a = o[0], b = o[o.length - 1], dx = (b[0] - a[0]) * ASP, dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < F; i++) {
      const t = i / (F - 1) * 2 - 1;
      if (path) { const c = AB.along(path, i / (F - 1)); out.push(o.map(q => [c[0] + q[0], c[1] + q[1]])); }
      else if (shape.type === 'loop') { const s = Math.pow(2, t * 1.5); out.push(o.map(q => [pin[0] + q[0] * s, pin[1] + q[1] * s])); }
      else { const ox = dy / len * t * .3 * len / ASP, oy = -dx / len * t * .3 * len; out.push(o.map(q => [pin[0] + q[0] + ox, pin[1] + q[1] + oy])); }
    }
    return out;
  };
  // position at fraction t of a polyline, by distance
  AB.measure = pts => { const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * ASP, pts[i][1] - pts[i - 1][1])); return s; };
  AB.along = (pts, t) => {
    const s = pts.s || (pts.s = AB.measure(pts)), d = clamp(t) * s[s.length - 1]; let i = 1; while (i < pts.length - 1 && s[i] < d) i++;
    const f = clamp((d - s[i - 1]) / Math.max(1e-9, s[i] - s[i - 1])); return [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)];
  };
  const inside = p => [clamp(p[0], .02, .98), clamp(p[1], .02, .98)];
  const ring = (c, r, n = 72) => Array.from({ length: n + 1 }, (_, i) => inside([c[0] + r / ASP * Math.cos(i / n * 2 * Math.PI), c[1] + r * Math.sin(i / n * 2 * Math.PI)]));
  // follow the ground from the pin: sign -1 runs downhill, +1 runs uphill, keeping some heading so it crosses small pits
  const walk = (R, pin, sign) => {
    let [u, v] = pin, hu = 0, hv = 0; const pts = [[u, v]], e = 1.2 / GH;
    for (let i = 0; i < 260; i++) {
      const gx = (height(R, u + e, v) - height(R, u - e, v)) * ASP, gy = height(R, u, v + e) - height(R, u, v - e), m = Math.hypot(gx, gy) || 1;
      hu = hu * .86 + sign * gx / m * .14; hv = hv * .86 + sign * gy / m * .14; const q = Math.hypot(hu, hv); if (q < 1e-3) break;
      u += hu / q * .006 / ASP; v += hv / q * .006; if (u < .02 || v < .02 || u > .98 || v > .98) break;
      if (i % 4 === 3) pts.push([u, v]);
    }
    return pts.length > 3 ? pts : ring(pin, .05);
  };
  AB.MOTIONS = {
    'Stationary': { bars: 4, dir: 'loop', steps: 0, path: () => null },
    'Slow Drift': { bars: 16, dir: 'loop', steps: 0, path: (R, c) => Array.from({ length: 121 }, (_, i) => { const a = i / 120 * 2 * Math.PI; return inside([c[0] + .17 * Math.sin(a), c[1] + .13 * Math.sin(a * 2)]); }) },
    'Circular Orbit': { bars: 4, dir: 'loop', steps: 0, path: (R, c) => ring(c, .2) },
    'Trench Descent': { bars: 8, dir: 'loop', steps: 0, path: (R, c) => walk(R, c, -1) },
    'Ridge Traverse': { bars: 8, dir: 'pingpong', steps: 0, path: (R, c) => walk(R, c, 1) },
    'Pulsed Scan': { bars: 2, dir: 'loop', steps: 16, path: (R, c) => [inside([c[0] - .3, c[1]]), inside([c[0] + .3, c[1]])] },
    'Rhythmic Route': { bars: 1, dir: 'pingpong', steps: 8, path: (R, c) => [[-.22, .1], [-.1, -.12], [0, 0], [.08, .16], [.2, -.08]].map(o => inside([c[0] + o[0], c[1] + o[1]])) },
    'Drawn Route': { bars: 4, dir: 'loop', steps: 0, path: (R, c, drawn) => drawn || null }
  };
  // transport time in bars -> 0..1 along the route
  AB.progress = (mo, bars) => {
    let x = bars / mo.bars, t;
    if (mo.dir === 'once') t = clamp(x); else if (mo.dir === 'pingpong') { x = x / 1 % 2; t = x > 1 ? 2 - x : x; } else t = x - Math.floor(x);
    if (mo.dir === 'reverse') t = 1 - t;
    return mo.steps ? Math.floor(Math.min(.9999, t) * mo.steps) / Math.max(1, mo.steps - 1) : t;
  };
})();
