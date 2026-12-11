/* Abyss UI: state, presets (Sound x Place x Motion), transport, map tools, knobs. */
(function () {
  const AB = window.AB, $ = id => document.getElementById(id), clamp = AB.clamp, lerp = AB.lerp, clone = o => JSON.parse(JSON.stringify(o));
  const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], MAP = Object.fromEntries(AB.MAPS.map(m => [m.id, m]));
  const pct = v => Math.round(v * 100) + '%', ms = v => v < 1 ? Math.round(v * 1000) + ' ms' : (+v).toFixed(2) + ' s', hz = v => v < 1000 ? Math.round(v) + ' Hz' : (v / 1000).toFixed(1) + ' kHz', sgn = v => (v > 0 ? '+' : '') + v;

  /* ---------- presets ---------- */
  const M0 = { weight: .5, character: .5, terrain: 0, motion: 1 };
  const LINE = { type: 'line', pts: [[-.18, 0], [.18, 0]] };
  const combo = (sound, place, motion, terrain, pat, map = {}) => ({ sound, place: { id: place }, motion, M: { ...M0, terrain }, pat, map });
  const DEPTH = {
    'Hadal 808': combo('808', 'mariana', 'Slow Drift', .45, '808'),
    'Rift Reese': combo('Reese', 'midatlantic', 'Ridge Traverse', .5, 'Long'),
    'Canyon Neuro': combo('Neuro', 'monterey', 'Trench Descent', .55, 'Sixteenths'),
    'Basalt Saw': combo('Analog', 'hawaii', 'Circular Orbit', .5, 'Riff'),
    'Sargasso Dub': combo('Dub', 'sargasso', 'Slow Drift', .4, 'Dub'),
    'Cryo FM': combo('FM', 'molloy', 'Slow Drift', .45, 'Riff', { salt: { on: true } }),
    'Subduction Acid': combo('Acid', 'kermadec', 'Rhythmic Route', .45, 'Acid'),
    'Brine Wobble': combo('Wobble', 'redsea', 'Pulsed Scan', .5, 'Long', { strat: { on: true } }),
    'Vent Pluck': combo('Pluck', 'axial', 'Circular Orbit', .5, 'Sixteenths'),
    'Blue Hole Sub': combo('Sub', 'bahama', 'Stationary', .35, 'Dub')
  };
  // step patterns: [sixteenth, semitones above the root, length in sixteenths]
  const PATS = {
    'No line': { len: 16, n: [] },
    'Riff': { len: 16, n: [[0, 0, 2], [2, 0, 2], [4, 3, 2], [6, 0, 1], [7, 7, 3], [10, 5, 2], [12, 3, 1], [13, 0, 3]] },
    '808': { len: 32, n: [[0, 0, 6], [7, 0, 3], [10, 3, 6], [16, 0, 5], [22, -2, 4], [26, 0, 2], [28, 5, 4]] },
    'Sixteenths': { len: 16, n: [0, 0, 12, 0, 0, 3, 0, 12, 0, 0, 10, 0, 0, 7, 0, 3].map((s, i) => [i, s, 1]) },
    'Acid': { len: 16, n: [[0, 0, 1], [1, 12, 2], [3, 0, 1], [4, 3, 2], [6, 0, 1], [8, 0, 1], [9, 10, 2], [11, 12, 1], [12, 0, 1], [14, 7, 2]] },
    'Dub': { len: 32, n: [[0, 0, 5], [6, 0, 2], [11, 3, 3], [16, 0, 4], [22, -5, 3], [27, -2, 4]] },
    'Long': { len: 32, n: [[0, 0, 15], [16, 3, 8], [24, -2, 8]] },
    'From the seabed': { len: 16, n: [] }                                    // written by the ground: see seabed()
  };
  const SCALES = { 'Minor pentatonic': [0, 3, 5, 7, 10], 'Minor': [0, 2, 3, 5, 7, 8, 10], 'Dorian': [0, 2, 3, 5, 7, 9, 10], 'Phrygian': [0, 1, 3, 5, 7, 8, 10], 'Major pentatonic': [0, 2, 4, 7, 9] };
  const store = { get: () => { try { return JSON.parse(localStorage.getItem('abyss.v2')) || {}; } catch { return {}; } }, set: o => { try { localStorage.setItem('abyss.v2', JSON.stringify(o)); return true; } catch { return false; } } };
  const saved = { user: {}, last: null, ...store.get() };

  let S = null, R = null, path = null, feats = [], table = null, x = {}, E = null, sel = 'depth', tool = 'Pin', drawing = null;
  const locks = { sound: false, place: false, motion: false };
  const setSound = n => { S.sound = n; S.P = clone(AB.SOUNDS[n]); };
  const setMotion = n => { const m = AB.MOTIONS[n]; S.motion = { name: n, bars: m.bars, dir: m.dir, steps: m.steps, retrig: false, drawn: S.motion && S.motion.drawn || null }; };

  /* ---------- knobs ---------- */
  // key: [label, min, max, format, scale, mapping that moves it]
  const K = {
    sub: ['Level', 0, 1, pct], subOct: ['Octave', -1, 0, v => v, 'int'], body: ['Level', 0, 1, pct], uni: ['Unison', 1, 5, v => v, 'int'], det: ['Detune', 0, 40, v => Math.round(v) + ' ct'], fm: ['FM', 0, 1, pct, '', 'salt'],
    geo: ['Level', 0, 1, pct, '', 'relief'], pos: ['Position', 0, 1, pct], geoOct: ['Octave', -1, 2, v => sgn(v), 'int'], smooth: ['Smooth', 0, 1, pct], fold: ['Fold', 0, 1, pct, '', 'rough'],
    cut: ['Cutoff', 0, 1, v => hz(AB.cutHz(v)), '', 'temp'], res: ['Reso', .2, 14, v => (+v).toFixed(1)], fenv: ['Env', 0, 4, v => (+v).toFixed(1) + ' oct', '', 'slope'], fdec: ['Decay', .03, 2, ms, 'log', 'curv'],
    a: ['Attack', .002, 1, ms, 'log'], d: ['Decay', .05, 3, ms, 'log'], s: ['Sustain', 0, 1, pct], r: ['Release', .02, 3, ms, 'log'],
    pAmt: ['Drop', 0, 36, v => v + ' st', 'int'], pDec: ['Time', .01, .6, ms, 'log'], glide: ['Glide', 0, .6, ms], semi: ['Tune', -12, 12, v => sgn(v) + ' st', 'int'], fine: ['Fine', -50, 50, v => sgn(Math.round(v)) + ' ct'],
    drive: ['Drive', 0, 1, pct], tex: ['Noise', 0, 1, pct, '', 'oxy'], texF: ['Colour', 100, 6000, hz, 'log'], width: ['Width', 0, 1, pct, '', 'strat'],
    lfo: ['Wobble', 0, 1, pct], lfoRate: ['Rate', 0, 7, v => AB.RATE_NAMES[v], 'int'], vol: ['Output', 0, 1, pct],
    weight: ['Weight', 0, 1, pct], character: ['Character', 0, 1, pct], terrain: ['Terrain', 0, 1, pct], motion: ['Motion', 0, 1, pct]
  };
  const MACRO = ['weight', 'character', 'terrain', 'motion'], knobs = {};
  const toN = (k, v) => { const [, a, b, , sc] = K[k]; return clamp(sc === 'log' ? Math.log(Math.max(a, v) / a) / Math.log(b / a) : (v - a) / (b - a)); };
  const toV = (k, n) => { const [, a, b, , sc] = K[k]; n = clamp(n); return sc === 'log' ? a * Math.pow(b / a, n) : sc === 'int' ? Math.round(lerp(a, b, n)) : lerp(a, b, n); };
  const arc = (a, b, r = 16) => { if (b < a) [a, b] = [b, a]; const p = t => { const q = (t * 270 - 225) * Math.PI / 180; return (20 + r * Math.cos(q)).toFixed(2) + ' ' + (20 + r * Math.sin(q)).toFixed(2); }; return b - a < .004 ? '' : `M${p(a)}A${r} ${r} 0 ${(b - a) * 270 > 180 ? 1 : 0} 1 ${p(b)}`; };
  function knob(k, color) {
    const el = document.createElement('div'), obj = () => MACRO.includes(k) ? S.M : S.P, [label, , , fmt, , mapId] = K[k]; el.className = 'knob'; el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', label); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100);
    if (color) el.style.setProperty('--k', `var(--${color})`); if (mapId) el.style.setProperty('--m', `var(--${MAP[mapId].col})`);
    el.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="tr" d="${arc(0, 1)}"/><path class="vl"/><path class="md"/><circle cx="20" cy="20" r="11.500"/><line/></svg><span>${label}</span><output></output>`;
    const [, vl, md] = el.querySelectorAll('path'), ln = el.querySelector('line'), out = el.querySelector('output'), bip = K[k][1] < 0 && K[k][2] === -K[k][1] || k === 'weight' || k === 'character';
    let last = '', frac = 0, y0 = null;
    const set = v => { obj()[k] = v; el.paint(); changed(k); };
    el.paint = mod => {
      const v = obj()[k], n = toN(k, v), m = mod === undefined ? n : clamp(mod), key = n.toFixed(3) + m.toFixed(3); if (key === last) return; last = key; const q = (n * 270 - 225) * Math.PI / 180;
      vl.setAttribute('d', arc(bip ? .5 : 0, n)); md.setAttribute('d', Math.abs(m - n) < .008 ? '' : arc(n, m, 19)); ln.setAttribute('x1', 20 + 4 * Math.cos(q)); ln.setAttribute('y1', 20 + 4 * Math.sin(q)); ln.setAttribute('x2', 20 + 10 * Math.cos(q)); ln.setAttribute('y2', 20 + 10 * Math.sin(q));
      out.textContent = fmt(v); el.setAttribute('aria-valuenow', Math.round(n * 100)); el.setAttribute('aria-valuetext', fmt(v));
    };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); y0 = e.clientY; frac = toN(k, obj()[k]); });
    el.addEventListener('pointermove', e => { if (y0 === null) return; frac = clamp(frac + (y0 - e.clientY) / (e.shiftKey ? 900 : 170)); y0 = e.clientY; set(toV(k, frac)); });
    const up = () => { if (y0 !== null) { y0 = null; commit(); } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('dblclick', () => { set(MACRO.includes(k) ? M0[k] : AB.SOUNDS[S.sound][k]); commit(); });
    let wt; el.addEventListener('wheel', e => { e.preventDefault(); const v = obj()[k]; if (K[k][4] === 'int') set(clamp(v - Math.sign(e.deltaY), K[k][1], K[k][2])); else set(toV(k, toN(k, v) - e.deltaY / 1400)); clearTimeout(wt); wt = setTimeout(commit, 400); }, { passive: false });
    el.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const v = obj()[k]; set(K[k][4] === 'int' ? clamp(v + d, K[k][1], K[k][2]) : toV(k, toN(k, v) + d * .02)); commit(); });
    el.mapId = mapId; return (knobs[k] = el);
  }


  const svg = d => `<svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = { depth: 'M2 6c3-3 5-2 8 0s5 3 8 0M10 9v8m-3-3 3 3 3-3', relief: 'M1 16 7 6l4 6 3-4 5 8z', slope: 'M2 5c5 0 5 11 16 11', rough: 'M1 12l3-5 2 7 3-9 3 10 2-6 2 4 3-3', curv: 'M2 4c0 16 16 16 16 0', temp: 'M10 2a2 2 0 0 1 2 2v7a4 4 0 1 1-4 0V4a2 2 0 0 1 2-2zM10 8v6', salt: 'M10 2 17 6v8l-7 4-7-4V6zM10 2v16M3 6l14 8M17 6 3 14', strat: 'M2 6l8-4 8 4-8 4zM2 10l8 4 8-4M2 14l8 4 8-4', oxy: 'M7 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM14 17a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5zM15 7a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3z', wave: 'M1 10c3-9 6-9 9 0s6 9 9 0', sub: 'M1 12c4-6 7-6 9-2s5 4 9-2M10 14v3', filter: 'M2 4h16l-6 7v6l-4-2v-4z', env: 'M2 17 6 4l4 6h4l4 7', drive: 'M2 16c8 0 8-12 16-12' };

  /* ---------- rack: a picture you can drag and two knobs on the front, the rest behind the dots ---------- */
  const seg = (key, opts) => `<span class="seg" role="group">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}">${l}</button>`).join('')}</span>`;
  const RACK = [
    ['Sub', 'sub', '', ['sub'], seg('subWave', [['sine', 'Sine'], ['triangle', 'Tri']]) + '<button data-k="direct" title="Send the sub straight to the output, past the drive and filter">Clean path</button>', ['subOct']],
    ['Oscillator', 'wave', 'cA', ['body', 'det'], seg('bodyWave', [['sawtooth', 'Saw'], ['square', 'Square'], ['triangle', 'Tri']]), ['uni', 'fm']],
    ['Terrain wave', 'relief', 'cB', ['geo', 'fold'], '', ['pos', 'geoOct', 'smooth'], 'geo'],
    ['Filter', 'filter', 'cF', ['cut', 'fenv'], seg('slope', [[12, '12 dB'], [24, '24 dB']]), ['res', 'fdec']],
    ['Envelope', 'env', 'cE', ['d', 'r'], seg('mode', [['poly', 'Poly'], ['mono', 'Mono'], ['legato', 'Legato']]), ['a', 's', 'pAmt', 'pDec', 'glide', 'semi', 'fine']],
    ['Drive', 'drive', 'cS', ['drive', 'lfo'], '', ['lfoRate', 'width', 'tex', 'texF'], 'heat']
  ];
  for (const [title, ic, cv, front, segs, back, col] of RACK) {
    const m = document.createElement('section'); m.className = 'panel mod m-' + ic; m.innerHTML = `<div class="ph">${svg(ICON[ic])}<h2>${title}</h2><button class="dots" aria-pressed="false" aria-label="More ${title.toLowerCase()} controls">⋯</button></div><div class="face">${cv ? `<canvas id="${cv}"></canvas>` : ''}<div class="knobs${cv ? '' : ' big'}"></div></div><div class="back" hidden>${segs}<div class="knobs"></div></div>`;
    const [f, b] = [m.querySelector('.face'), m.querySelector('.back')]; front.forEach(k => f.lastChild.appendChild(knob(k, col))); back.forEach(k => b.lastChild.appendChild(knob(k, col)));
    m.querySelector('.dots').onclick = e => { const on = f.hidden = !f.hidden; b.hidden = !on; e.currentTarget.setAttribute('aria-pressed', on); if (!on) paintStatic(); }; $('rack').appendChild(m);
  }
  [['weight'], ['character', 'heat'], ['terrain', 'geo'], ['motion', 'water'], ['vol']].forEach(([k, c]) => $('macros').appendChild(knob(k, c)));
  $('rack').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b) return; const k = b.dataset.k; S.P[k] = k === 'direct' ? !S.P.direct : k === 'slope' ? +b.dataset.v : b.dataset.v; if (k === 'mode') allOff(); paintSegs(); commit(); });
  const paintSegs = () => document.querySelectorAll('#rack button[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === 'direct' ? !!S.P.direct : String(S.P[b.dataset.k]) === b.dataset.v));

  // envelope graph: each stage has its own stretch of the width, so a handle stays under the pointer
  const EW = { a: .22, d: .42, hold: .1, r: .26 }, envX = () => { const a = toN('a', S.P.a) * EW.a, d = a + .04 + toN('d', S.P.d) * EW.d; return { a, d, h: d + EW.hold, r: d + EW.hold + .02 + toN('r', S.P.r) * (EW.r - .06) }; };
  const DRAG = {
    cF: (u, v) => { S.P.cut = clamp(Math.log(20 * Math.pow(1000, u) / 40) / Math.log(400)); S.P.res = toV('res', 1 - v); },
    cE: (u, v, st) => { const x = envX(); st.h = st.h || [['a', x.a], ['d', x.d], ['r', x.r]].sort((p, q) => Math.abs(p[1] - u) - Math.abs(q[1] - u))[0][0]; if (st.h === 'a') S.P.a = toV('a', u / EW.a); else if (st.h === 'd') { S.P.d = toV('d', (u - x.a - .04) / EW.d); S.P.s = clamp((.94 - v) / .82); } else S.P.r = toV('r', (u - x.h - .02) / (EW.r - .06)); },
    cB: (u, v) => { if (!path) S.P.pos = clamp((v - .12) / .76); }, cS: (u, v) => { S.P.drive = 1 - v; }, cA: (u, v) => { S.P.body = 1 - v; S.P.det = u * 40; if (S.P.uni < 2 && u > .05) S.P.uni = 3; }
  };
  for (const id in DRAG) { const c = $(id); let st = null; const mv = e => { const b = c.getBoundingClientRect(); DRAG[id](clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height), st); tick(); paintStatic(); }; c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); st = {}; mv(e); }); c.addEventListener('pointermove', e => { if (st) mv(e); }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { if (st) { st = null; commit(); } }); }
  const showTab = n => { const snd = n === 'sound'; $('rack').hidden = !snd; $('perform').hidden = snd; $('tSound').setAttribute('aria-selected', snd); $('tPerform').setAttribute('aria-selected', !snd); $('tSound').tabIndex = snd ? 0 : -1; $('tPerform').tabIndex = snd ? -1 : 0; paintStatic(); };
  $('tPerform').onclick = () => showTab('perform'); $('tSound').onclick = () => showTab('sound'); document.querySelector('.tabs').addEventListener('keydown', e => { if (!/Arrow(Left|Right)/.test(e.key)) return; const to = $('rack').hidden ? 'sound' : 'perform'; showTab(to); $(to === 'sound' ? 'tSound' : 'tPerform').focus(); });

  /* ---------- audio ---------- */
  let AC, master, an, starting; const voices = new Set(), held = new Map(), stack = []; let solo = null;
  function audio() {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); an = AC.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = .75; master = AB.buildMaster(AC, an); an.connect(AC.destination);
      starting = AB.addWorklet(AC).then(() => { if (table) AB.sendTable(AC, table); }).catch(e => say('The terrain oscillator could not start: ' + e.message, true)); AC.onstatechange = audioState;
    }
    if (AC.state !== 'running') AC.resume(); return AC;
  }
  const audioState = () => { $('audioState').textContent = AC && AC.state === 'running' ? `Audio running at ${AC.sampleRate / 1000} kHz.` : 'Audio starts with your first note.'; };
  const spawn = (m, t, prev, vel) => { const v = AB.playVoice(AC, master.in, E, m, t, prev, { vel, live: true, bpm: S.bpm, bpmNow: () => S.bpm }); voices.add(v); if (S.motion.retrig) seek(0, t); return v; };
  let lastF = null, lastEnd = 0; const prevF = t => S.P.glide > 0 && t < lastEnd ? lastF : null, mark = (v, end) => { lastF = v.f; lastEnd = end; };
  function noteOn(m, vel = 1) {
    if (playing && S.pat !== 'No line') { root = m; return; }                       // while a line plays, keys move its root
    audio(); const t = AC.currentTime + .005; if (held.has(m)) noteOff(m);
    if (S.P.mode === 'poly') { const v = spawn(m, t, prevF(t), vel); held.set(m, v); mark(v, Infinity); return; }
    stack.push(m); if (S.P.mode === 'legato' && solo) { solo.glideTo(m, t); return; }
    const p = solo ? solo.f : prevF(t); if (solo) solo.release(t, true); solo = spawn(m, t, p, vel);
  }
  function noteOff(m) {
    if (!AC) return; const t = AC.currentTime + .005, v = held.get(m); if (v) { held.delete(m); v.release(t); mark(v, t + S.P.r); }
    const i = stack.lastIndexOf(m); if (i < 0) return; const top = i === stack.length - 1; stack.splice(i, 1); if (!solo || !top) return;
    if (stack.length) solo.glideTo(stack[stack.length - 1], t); else { solo.release(t); mark(solo, t + S.P.r); solo = null; }
  }
  function allOff() { if (!AC) return; const t = AC.currentTime; held.forEach(v => v.release(t)); held.clear(); stack.length = 0; if (solo) solo.release(t); solo = null; if (line.v) line.v.release(t); line.v = null; }

  /* ---------- transport: the line is scheduled ahead on the audio clock, the route follows the same clock ---------- */
  let playing = false, root = 36, t0 = 0, held0 = 0, frozen = false; const line = { v: null, step: 0, at: 0, off: 0, next: 0 };
  const six = () => 15 / S.bpm, clock = () => AC ? AC.currentTime : 0;
  const bars = () => frozen || !AC || AC.state !== 'running' ? held0 : (held0 = Math.max(0, (clock() - t0) * S.bpm / 240));
  const seek = (b, t = clock()) => { held0 = b; t0 = t - b * 240 / S.bpm; };
  function schedule() {
    if (!playing || AC.state !== 'running') return; const ahead = document.hidden ? 1.6 : .13, pat = PATS[S.pat];
    if (line.at < clock() - .3) line.at = clock() + .03;                             // woke from sleep: skip what was missed
    while (line.at < clock() + ahead) {
      const s = line.step % pat.len, t = line.at, n = S.pat === 'From the seabed' ? seabed(t, line.step) : pat.n.find(q => q[0] === s);
      if (n && n.hold) { if (line.v) line.off = line.step + 1; }
      else if (n) { const m = root + n[1], live = line.v && line.step < line.off + 1; if (live && S.P.mode === 'legato') line.v.glideTo(m, t); else { const p = line.v ? line.v.f : null; if (line.v) line.v.release(t, S.P.mode !== 'poly'); line.v = spawn(m, t, S.P.glide ? p : null, n[0] % 4 ? .85 : 1); } line.off = line.step + n[2]; }
      else if (line.v && line.step >= line.off) { line.v.release(t); line.v = null; }
      line.step++; line.at += six();
    }
  }
  async function togglePlay(on = !playing) {
    audio(); if (on) { await Promise.all([AC.resume(), starting]); allOff(); Object.assign(line, { v: null, step: 0, off: 0, at: AC.currentTime + .06 }); if (!frozen) seek(0, line.at); } playing = on; if (!on) allOff();
    $('play').textContent = on ? 'Stop' : 'Play'; $('play').setAttribute('aria-pressed', on);
  }
  setInterval(schedule, 25);

  /* ---------- the moving reading: route position -> features -> mapped values -> voices ---------- */
  const along = () => path ? clamp(AB.progress(S.motion, bars()) * S.M.motion) : 0;
  const here = () => path ? AB.along(path, along()) : S.pin;
  const read = id => { const key = id; if (!path) return feats[0] ? feats[0][key] : null; const q = along() * 63, i = Math.min(62, q | 0), a = feats[i][key], b = feats[i + 1][key]; return a === null ? b : b === null ? a : lerp(a, b, q - i); };
  let lastTick = performance.now();
  function tick() {
    if (!S || !R) return; const now = performance.now(), dt = Math.min(.2, (now - lastTick) / 1000); lastTick = now;
    for (const m of AB.MAPS) { const c = S.map[m.id], to = AB.normal(m, c, read(m.id)); x[m.id] = to === null ? null : x[m.id] === null || x[m.id] === undefined ? to : x[m.id] + (to - x[m.id]) * (1 - Math.exp(-dt / Math.max(.001, c.sm))); }
    E = AB.effective(S.P, S.M, S.map, x); if (path) E.pos = along();
    if (AC) { const t = AC.currentTime; master.in.gain.setTargetAtTime(E.vol, t, .02); master.width.setTargetAtTime(E.width, t, .03); for (const v of voices) v.gone ? voices.delete(v) : v.update(E, t); }
  }
  setInterval(tick, 33);

  /* ---------- terrain: one rebuild for pin, shape, route or place ---------- */
  let timer; const reshape = () => { if (!R) return; clearTimeout(timer); timer = setTimeout(() => {
    path = AB.MOTIONS[S.motion.name].path(R, S.pin, S.motion.drawn); table = AB.buildTable(R, AB.frames(S.shape, S.pin, path));
    feats = path ? Array.from({ length: 64 }, (_, i) => AB.featuresAt(R, ...AB.along(path, i / 63))) : [AB.featuresAt(R, ...S.pin)]; if (AC) AB.sendTable(AC, table); tick(); paintStatic(); }, 30); };
  /* ---------- From the seabed: the route writes the line ----------
     Where the ground is steeper than the chosen slope, a note sounds; flat ground rests. Pitch follows depth, deepest lowest,
     spread over this route's own depth range and snapped to the scale. The same route always gives the same line. */
  const tour = () => path || (S.shape.type === 'loop' ? S.shape.pts : S.shape.pts).map(q => [clamp(S.pin[0] + q[0]), clamp(S.pin[1] + q[1])]);
  function seabedAt(p) {
    const q = AB.along(tour(), p), f = AB.featuresAt(R, ...q); if (f.depth === null || f.slope < S.busy) return null;
    const d = feats.length > 1 ? feats.map(k => k.depth).filter(v => v !== null) : [R.lo, R.hi].map(v => -v), lo = Math.min(...d), hi = Math.max(...d), sc = SCALES[S.scale], span = sc.length + 3;
    const k = Math.round(clamp((hi - f.depth) / Math.max(1, hi - lo)) * span); return Math.floor(k / sc.length) * 12 + sc[k % sc.length] - 12;
  }
  function seabed(t, step) {
    const b = frozen ? held0 : Math.max(0, (t - t0) * S.bpm / 240), p = path ? clamp(AB.progress(S.motion, b) * S.M.motion) : (step % 16) / 16, n = seabedAt(p);
    if (n === null) { seabed.last = null; return null; } if (n === seabed.last && step % 16) return { hold: true };   // steady ground holds the note
    seabed.last = n; return [step % 16, n, 1];
  }
  let sayT; const say = (s, err) => { const p = $('pMsg'); p.textContent = s; p.hidden = !s; p.classList.toggle('err', !!err); clearTimeout(sayT); sayT = setTimeout(() => { p.hidden = true; }, err ? 9000 : 4000); }, busy = on => { $('load').hidden = !on; };
  function homePin(r) {
    if (Array.isArray(r.pin)) return [clamp((r.pin[1] - r.box.w) / (r.box.e - r.box.w)), clamp((r.box.n - r.pin[0]) / (r.box.n - r.box.s))];
    let best = r.pin === 'deep' ? Infinity : -Infinity, at = [.5, .5]; if (r.pin) for (let j = 20; j < AB.GH - 20; j++) for (let i = 30; i < AB.GW - 30; i++) { const v = r.z[j * AB.GW + i]; if (r.pin === 'deep' ? v < best : v > best && v < 0) { best = v; at = [i / (AB.GW - 1), j / (AB.GH - 1)]; } } return at;
  }
  let token = 0;
  async function goPlace(place, pin) {
    const my = ++token, name = (AB.PLACES.find(p => p.id === place.id) || place).name; busy(true); const at = AB.PLACES.find(p => p.id === place.id) || place; globe.flyTo(at.lat, at.lon, Math.max(1, Math.min(globe.zoom, 4)));
    try {
      const r = await AB.loadRegion(place); if (my !== token) return false; R = r; S.place = clone(place); S.pin = pin || homePin(r); x = {}; map.set(r); map.home(S.pin); busy(false); $('pMsg').hidden = true; earth(false);
      AB.paintLegend(); reshape(); paintPlace(); return true;
    } catch (e) { if (my === token) { busy(false); say(`Could not load ${name}: ${e.message}. ${R ? 'Still playing ' + R.name + '.' : ''}`, true); paintPlace(); } return false; }
  }

  /* ---------- complete presets ---------- */
  const entry = name => name.startsWith('u:') ? saved.user[name.slice(2)] : name.startsWith('f:') ? { sound: name.slice(2), M: M0 } : DEPTH[name.slice(2)];
  async function loadPreset(id) {
    const c = entry(id); if (!c) return; const full = id.startsWith('u:'); S.preset = id;
    if (!locks.sound) { if (full) { S.sound = c.sound; S.P = { ...AB.SOUNDS[c.sound], ...clone(c.P) }; } else setSound(c.sound); }
    S.M = { ...clone(c.M), motion: locks.motion ? S.M.motion : c.M.motion };
    if (c.map) { S.map = AB.defaultMap(); for (const k in c.map) if (S.map[k]) Object.assign(S.map[k], c.map[k]); }
    if (!locks.motion && c.motion) { if (full) S.motion = clone(c.motion); else setMotion(c.motion); }
    if (full) { S.bpm = c.bpm; S.shape = clone(c.shape); } else if (c.place) S.shape = clone(LINE); if (c.pat && !playing || full) S.pat = c.pat;
    if (c.place && !locks.place) await goPlace(c.place, full ? c.pin : null); paintAll(); reshape(); commit();
  }
  const lists = () => {
    const o = (v, l) => `<option value="${v.replace(/"/g, '&quot;')}">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</option>`, u = Object.keys(saved.user);
    $('preset').innerHTML = (u.length ? `<optgroup label="Yours">${u.map(n => o('u:' + n, n)).join('')}</optgroup>` : '') + `<optgroup label="Depth collection">${Object.keys(DEPTH).map(n => o('d:' + n, n)).join('')}</optgroup><optgroup label="Original Factory">${Object.keys(AB.FACTORY).map(n => o('f:' + n, n)).join('')}</optgroup>`;
    $('dSound').innerHTML = `<optgroup label="Bass">${Object.keys(AB.SOUNDS).filter(n => !AB.FACTORY[n]).map(n => o(n, n)).join('')}</optgroup><optgroup label="Original Factory">${Object.keys(AB.FACTORY).map(n => o(n, n)).join('')}</optgroup>`;
    $('dPlace').innerHTML = AB.PLACES.map(p => o(p.id, p.name)).join('') + '<option value="" hidden></option>'; $('dMotion').innerHTML = Object.keys(AB.MOTIONS).map(n => o(n, n)).join('');
  };
  const stepPreset = d => { const op = [...$('preset').options].map(q => q.value), i = op.indexOf(S.preset); loadPreset(op[(i + d + op.length) % op.length]); };
  const pick = (a, not) => { const b = a.filter(q => q !== not); return b[Math.random() * b.length | 0]; };
  async function explore() {
    if (!locks.sound) setSound(pick(Object.keys(AB.SOUNDS), S.sound)); if (!locks.motion) setMotion(pick(Object.keys(AB.MOTIONS).filter(n => n !== 'Drawn Route'), S.motion.name)); if (S.M.terrain < .3) S.M.terrain = .5;
    if (!locks.place) await goPlace({ id: pick(AB.PLACES.map(p => p.id), S.place.id) }); paintAll(); reshape(); commit();
  }

  /* ---------- history ---------- */
  let past = [], future = [], cur = '';
  function commit() { const j = JSON.stringify(S); if (j === cur) return; if (cur) { past.push(cur); if (past.length > 80) past.shift(); } future = []; cur = j; saved.last = S; store.set(saved); hist(); }
  const hist = () => { $('undo').disabled = !past.length; $('redo').disabled = !future.length; };
  async function travel(from, to) { if (!from.length) return; to.push(cur); cur = from.pop(); const n = JSON.parse(cur), same = JSON.stringify(n.place) === JSON.stringify(S.place); S = n; if (!same) await goPlace(n.place, n.pin); saved.last = S; store.set(saved); paintAll(); reshape(); hist(); }
  const changed = k => { if (k === 'motion') map.dirty = true; tick(); paintRack(); };

  /* ---------- drawing ---------- */
  let css = {}; const readCss = () => { const c = getComputedStyle(document.body); for (const k of ['bg', 'panel', 'line', 'ink', 'mut', 'bathy', 'geo', 'water', 'heat', 'chem', 'head', 'knob']) css[k] = c.getPropertyValue('--' + k).trim(); };
  const ctxOf = id => { const c = $(id), d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };
  const trace = (g, n, f) => { g.beginPath(); for (let i = 0; i < n; i++) { const [a, b] = f(i / (n - 1), i); i ? g.lineTo(a, b) : g.moveTo(a, b); } };
  const area = (g, w, h, col) => { g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); g.lineTo(w, h); g.lineTo(0, h); const q = g.createLinearGradient(0, 0, 0, h || 1); q.addColorStop(0, col); q.addColorStop(1, 'transparent'); g.globalAlpha = .55; g.fillStyle = q; g.fill(); g.globalAlpha = 1; };
  const grid = (g, w, h) => { g.strokeStyle = css.line; g.lineWidth = 1; g.globalAlpha = .45; g.beginPath(); for (let i = 1; i < 8; i++) { g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); } for (let i = 1; i < 4; i++) { g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); } g.stroke(); g.globalAlpha = 1; };
  const dot = (g, x, y, col) => { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = css.panel; g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); };
  const wave = (g, w, h, col, f) => { g.strokeStyle = col; g.lineWidth = 1.6; trace(g, 160, t => [4 + t * (w - 8), h / 2 - f(t) * h * .38]); g.stroke(); };
  const bq = new OfflineAudioContext(1, 1, 44100).createBiquadFilter(); bq.type = 'lowpass'; const FR = Float32Array.from({ length: 140 }, (_, i) => 20 * Math.pow(1000, i / 139)), MG = new Float32Array(140), PH = new Float32Array(140);
  function paintRack() {
    if (!E) return;
    if (!$('rack').hidden) {
      let [g, w, h] = ctxOf('cA'); grid(g, w, h); const n = S.P.uni, sh = { sawtooth: t => 2 * ((t + .5) % 1) - 1, square: t => t % 1 < .5 ? 1 : -1, triangle: t => 1 - 4 * Math.abs(((t + .25) % 1) - .5) }[S.P.bodyWave];
      for (let i = 0; i < n; i++) { const mid = i === (n >> 1), o = n > 1 ? (i / (n - 1) * 2 - 1) * S.P.det / 200 : 0; g.globalAlpha = mid ? 1 : .4; wave(g, w, h, mid ? css.bathy : css.water, t => sh((t * 2 + o + 4) % 1) * (.2 + .8 * S.P.body)); } g.globalAlpha = 1;
      [g, w, h] = ctxOf('cF'); grid(g, w, h); const top = h * .4; for (const [cut, live] of [[AB.cutHz(S.P.cut), false], [E.cut, true]]) { if (!live && Math.abs(Math.log2(E.cut / cut)) < .03) continue; bq.frequency.value = Math.min(18000, cut); bq.Q.value = E.res; bq.getFrequencyResponse(FR, MG, PH); trace(g, 140, (t, i) => [t * w, top - 20 * Math.log10(MG[i] + 1e-6) * (S.P.slope === 24 ? 1.6 : 1) * h / 80]); if (live) area(g, w, h, css.bathy); else { g.setLineDash([3, 4]); g.strokeStyle = css.mut; g.lineWidth = 1; g.stroke(); g.setLineDash([]); } } const cx = Math.log(AB.cutHz(S.P.cut) / 20) / Math.log(1000) * w; bq.frequency.value = AB.cutHz(S.P.cut); const m1 = new Float32Array(1); bq.getFrequencyResponse(Float32Array.of(AB.cutHz(S.P.cut)), m1, new Float32Array(1)); dot(g, clamp(cx, 6, w - 6), clamp(top - 20 * Math.log10(m1[0] + 1e-6) * h / 80, 7, h - 7), css.bathy);
      [g, w, h] = ctxOf('cE'); grid(g, w, h); const ev = envX(), Y = v => h * (.94 - v * .82), sus = S.P.s; trace(g, 200, t => { const v = t < ev.a ? t / Math.max(.001, ev.a) : t < ev.d ? sus + (1 - sus) * Math.exp(-4 * (t - ev.a) / (ev.d - ev.a)) : t < ev.h ? sus : sus * Math.exp(-4 * (t - ev.h) / (ev.r - ev.h)); return [t * w, Y(v)]; }); area(g, w, h, css.bathy); dot(g, Math.max(6, ev.a * w), Y(1), css.bathy); dot(g, ev.d * w, Y(sus), css.bathy); dot(g, ev.r * w, Y(0) - 1, css.bathy);
      [g, w, h] = ctxOf('cS'); grid(g, w, h); const dr = 1 + E.drive * 12; for (let k = 0; k < 9; k++) { const z = 1 - k / 10; g.globalAlpha = k ? .28 : 1; g.strokeStyle = css.heat; g.lineWidth = k ? 1 : 2; trace(g, 120, t => { const q = Math.sin(t * 4 * Math.PI) * z, f = q * (1 - E.fold) + Math.sin(q * (.2 + .8 * E.fold) * 2.5 * Math.PI) * E.fold * .6; return [t * w, h / 2 - Math.tanh(f * dr) / Math.tanh(dr) * h * .4]; }); g.stroke(); } g.globalAlpha = 1;
    }
    for (const k in knobs) { const id = knobs[k].mapId, live = MACRO.includes(k) ? S.M[k] : E[k]; knobs[k].paint(MACRO.includes(k) || k === 'pos' && !path || !(id || ['drive', 'fold', 'sub', 'body', 'pos'].includes(k)) ? undefined : k === 'cut' ? Math.log(E.cut / 40) / Math.log(400) : toN(k, live)); }
  }
  const mix = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t)))})`; };
  // the wavetable as stacked ground, back to front, with the slice being played picked out
  function paintB() {
    if (!table || $('rack').hidden) return; const [g, w, h] = ctxOf('cB'); if (!w) return; const f = Math.round((E ? E.pos : .5) * 63), p = table.profiles[f]; let lo = Infinity, hi = -Infinity; for (const v of p) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const row = (i, on) => { const d = table.data.subarray(i * 256, i * 256 + 256), z = i / 63, y = h * (.26 + .56 * z), a = h * .2, ins = (1 - z) * w * .08; trace(g, 128, t => [ins + t * (w - 2 * ins), y - d[Math.min(255, t * 256 | 0)] * a]); g.strokeStyle = on ? css.head : mix(css.bathy, css.geo, z); g.globalAlpha = on ? 1 : .3 + .5 * z; g.lineWidth = on ? 2.4 : 1; g.stroke(); if (!on) { g.lineTo(w - ins, y + a); g.lineTo(ins, y + a); g.globalAlpha = .55; g.fillStyle = css.knob; g.fill(); } g.globalAlpha = 1; };
    for (let i = 0; i < 64; i += 3) row(i, false); row(f, true); g.fillStyle = css.mut; g.font = '12px Hanken'; g.fillText(`${Math.round(hi - lo).toLocaleString()} m of real ground`, 6, 14);
  }
  function paintSeq() {
    if ($('perform').hidden) return; const [g, w, h] = ctxOf('seq'), m = MAP[sel], c = S.map[sel], col = css[m.col], n = 64, bw = w / n; g.font = '12px Hanken';
    if (!path && S.pat === 'From the seabed') { g.fillStyle = css.mut; g.fillText('Standing still: the line plays across your slice of seabed, one bar, again and again.', 2, 14); const ns = Array.from({ length: 16 }, (_, i) => seabedAt(i / 16)), bw = w / 16; let last = null; g.fillStyle = css.head; ns.forEach((v, i) => { if (v === null) { last = null; return; } const hold = v === last; last = v; g.globalAlpha = hold ? .5 : 1; g.fillRect(i * bw + (hold ? -2 : 2), h - 12 - (v + 14) / 28 * (h - 34), bw - (hold ? 0 : 4), 5); }); g.globalAlpha = 1; return; }
    if (!path) { g.fillStyle = css.mut; g.fillText(S.motion.name === 'Drawn Route' ? 'No route yet. Pick the Route tool and draw one on the map.' : 'Standing still. Choose a motion, or draw a route on the map, to turn the journey into modulation.', 2, 18); return; }
    g.strokeStyle = css.line; g.lineWidth = 1; for (let b = 0; b <= S.motion.bars * 4 && S.motion.bars <= 16; b++) { const X = b / (S.motion.bars * 4) * w; g.globalAlpha = b % 4 ? .4 : 1; g.beginPath(); g.moveTo(X, 0); g.lineTo(X, h); g.stroke(); } g.globalAlpha = 1;
    const fill = g.createLinearGradient(0, 0, 0, h || 1); fill.addColorStop(0, col); fill.addColorStop(1, css.panel); const at = along(), val = i => AB.normal(m, { ...c, on: true }, feats[i][m.id]); for (let i = 0; i < n; i++) { const raw = feats[i][m.id]; if (raw === null) { g.fillStyle = css.line; g.fillRect(i * bw + 1, h - 3, bw - 2, 3); continue; } const q = clamp((raw - m.lo) / (m.hi - m.lo)); g.globalAlpha = c.on ? (i / 63 <= S.M.motion ? .8 : .3) : .25; g.fillStyle = fill; g.fillRect(i * bw + 1, h - Math.max(2, q * (h - 16)), bw - 2, Math.max(2, q * (h - 16))); } g.globalAlpha = 1;
    if (c.on) { g.strokeStyle = css.ink; g.lineWidth = 1.4; g.beginPath(); let pen = false; for (let i = 0; i < n; i++) { const v = val(i); if (v === null) { pen = false; continue; } const Y = h - v * c.amt * (h - 16); pen ? g.lineTo((i + .5) * bw, Y) : g.moveTo((i + .5) * bw, Y); pen = true; } g.stroke(); }
    if (S.pat === 'From the seabed') { const key = [S.busy, S.scale, S.M.motion, JSON.stringify(path && path[0])].join(); if (paintSeq.key !== key) { paintSeq.key = key; paintSeq.notes = Array.from({ length: n }, (_, i) => seabedAt(i / (n - 1))).map((v, i, a) => v !== null && v === a[i - 1] ? 'hold' : v); } const ns = paintSeq.notes; g.fillStyle = css.head; let last = null; ns.forEach((v, i) => { if (v === null) { last = null; return; } if (v !== 'hold') last = v; g.fillRect(i * bw + (v === 'hold' ? -1 : 1), 22 + (12 - last) * 1.6, bw - (v === 'hold' ? 0 : 2), 3); }); }
    g.strokeStyle = css.head; g.lineWidth = 2; g.beginPath(); g.moveTo(at * (w - 2) + 1, 0); g.lineTo(at * (w - 2) + 1, h); g.stroke(); const label = S.pat === 'From the seabed' ? `Notes from the ground: steeper than ${S.busy}° plays, flat ground rests, deeper is lower` : `${m.name} along the route${c.on ? ', line is what reaches ' + m.to.toLowerCase() : ', switched off'}`; g.fillStyle = css.panel; g.fillRect(0, 0, g.measureText(label).width + 6, 15); g.fillStyle = css.mut; g.fillText(label, 2, 11);
  }
  const FD = new Float32Array(2048), TD = new Float32Array(4096);
  function paintScope() {
    if ($('perform').hidden) return; const [g, w, h] = ctxOf('scope'), half = w * .48; g.strokeStyle = css.line; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(half, h / 2); g.stroke(); if (!an) { g.fillStyle = css.mut; g.font = '12px Hanken'; g.fillText('Play the keys, or press Play', 8, h / 2 - 6); return; }
    an.getFloatTimeDomainData(TD); let z = 0; while (z < 1500 && !(TD[z] <= 0 && TD[z + 1] > 0)) z++; trace(g, 300, (t, i) => [t * half, h / 2 - TD[z + i * 8 | 0] * h * .46]); g.strokeStyle = css.bathy; g.lineWidth = 1.5; g.stroke();
    an.getFloatFrequencyData(FD); const x0 = w * .52, W = w - x0; trace(g, 130, t => { const f = 25 * Math.pow(400, t), i = f / (AC.sampleRate / 4096), k = i | 0, db = lerp(FD[k], FD[k + 1], i - k); return [x0 + t * W, h - clamp((db + 92) / 80) * (h - 4)]; }); g.strokeStyle = css.water; g.stroke(); g.lineTo(w, h); g.lineTo(x0, h); g.globalAlpha = .18; g.fillStyle = css.water; g.fill(); g.globalAlpha = 1;
  }

  /* ---------- map overlay and tools ---------- */
  const map = new AB.Map($('gl'), $('ov'));
  const TOOLS = { Pin: 'Click to move the pin. Drag to tilt and turn.', Slice: 'Drag a line across the seabed. Its profile becomes the waveform.', Orbit: 'Draw a loop. The ground under it becomes the waveform.', Route: 'Draw a journey. The sound travels it in time with the music.', Drift: 'Click a spot to wander slowly around it.' };
  for (const t in TOOLS) { const b = document.createElement('button'); b.textContent = t; b.title = TOOLS[t]; b.onclick = () => { tool = t; paintTools(); hint(TOOLS[t]); }; $('tools').appendChild(b); }
  const paintTools = () => { [...$('tools').children].forEach(b => b.setAttribute('aria-pressed', b.textContent === tool)); $('capn').textContent = R ? `${R.km} km across, height ×${map.exag}` : ''; };
  let hintT; const hint = t => { const h = $('hint'); h.textContent = t; h.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('on'), 4200); };
  function overlay(g) {
    const poly = (pts, col, lw, dash = []) => { g.setLineDash(dash); g.beginPath(); let p = null; pts.forEach((q, i) => { const n = p ? 6 : 1; for (let k = 1; k <= n; k++) { const s = p ? map.project(lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)) : map.project(...q); i ? g.lineTo(...s) : g.moveTo(...s); } p = q; }); g.strokeStyle = 'rgba(3,10,16,.75)'; g.lineWidth = lw + 2.5; g.stroke(); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); g.setLineDash([]); };
    const inb = q => [clamp(q[0]), clamp(q[1])], c = here(); g.lineJoin = g.lineCap = 'round';
    if (drawing) { poly(drawing.pts.length > 1 ? drawing.pts : [drawing.pts[0], drawing.pts[0]], '#ffd08a', 2); return; }
    const fr = !path && S.M.terrain > 0 ? AB.frames(S.shape, S.pin, null) : null; if (fr) for (const i of [0, 63]) poly(fr[i].map(inb), 'rgba(196,154,101,.55)', 1, [3, 5]);
    if (path) { poly(path, '#bff3f4', 1.8); const s = path.s || (path.s = AB.measure(path)); for (let i = 0; i <= 8; i++) { const [a, b] = map.project(...AB.along(path, i / 8)); g.beginPath(); g.arc(a, b, 3.6, 0, 7); g.fillStyle = '#071219'; g.fill(); g.strokeStyle = '#bff3f4'; g.lineWidth = 1.6; g.stroke(); } }
    const now = path ? S.shape.pts.map(q => inb([c[0] + q[0], c[1] + q[1]])) : AB.frames(S.shape, S.pin, null)[Math.round((E ? E.pos : .5) * 63)].map(inb); poly(now, '#e0a860', 2.4);
    const [a, b] = map.project(...c); g.beginPath(); g.arc(a, b, 11, 0, 7); g.strokeStyle = '#ffd08a'; g.lineWidth = 1.5; g.stroke(); g.beginPath(); g.arc(a, b, 5, 0, 7); g.fillStyle = '#ffd08a'; g.fill();
    if (path) { const [p, q] = map.project(...S.pin); g.strokeStyle = '#ffd08a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p - 5, q); g.lineTo(p + 5, q); g.moveTo(p, q - 5); g.lineTo(p, q + 5); g.stroke(); }
  }
  const ov = $('ov'); let cam = null; const pos = e => { const b = ov.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  ov.addEventListener('contextmenu', e => e.preventDefault());
  ov.addEventListener('pointerdown', e => { if (!R) return; ov.setPointerCapture(e.pointerId); const p = pos(e); if (e.button === 2 || e.shiftKey || tool === 'Pin' || tool === 'Drift') cam = { p, moved: 0, pan: e.shiftKey, look: e.button === 2 }; else { const q = map.pick(...p); if (q) drawing = { pts: [q] }; } });
  ov.addEventListener('pointermove', e => {
    const p = pos(e); if (cam) { const dx = p[0] - cam.p[0], dy = p[1] - cam.p[1]; cam.moved += Math.abs(dx) + Math.abs(dy); cam.p = p; if (cam.moved < 5) return; const c = map.cam, k = c.dist / 700; if (cam.pan) { c.x = clamp(c.x - (dx * Math.cos(c.yaw) + dy * Math.sin(c.yaw)) * k, -1.5, 1.5); c.z = clamp(c.z - (dy * Math.cos(c.yaw) - dx * Math.sin(c.yaw)) * k, -1, 1); } else { c.yaw -= dx * .005; c.pitch = clamp(c.pitch + dy * .005, .3, 1.55); } map.dirty = true; return; }
    if (drawing) { const q = map.pick(...p); if (!q) return; if (tool === 'Slice') drawing.pts = [drawing.pts[0], q]; else { const l = drawing.pts[drawing.pts.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .008) drawing.pts.push(q); } }
  });
  const done = () => {
    if (cam) { const c = cam; cam = null; if (c.moved < 5 && !c.look && !c.pan) { const q = map.pick(...c.p); if (q) { S.pin = q; if (tool === 'Drift') setMotion('Slow Drift'); paintAll(); reshape(); commit(); } } return; }
    if (!drawing) return; const p = drawing.pts; drawing = null; const len = p.length > 1 ? AB.measure(p).pop() : 0; if (len < .04) { hint('Too short to read. Drag a longer one.'); return; }
    if (tool === 'Route') { S.pin = p[0]; setMotion('Drawn Route'); S.motion.drawn = p; }
    else { const xs = p.map(q => q[0]), ys = p.map(q => q[1]), c = tool === 'Slice' ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], o = p.map(q => [q[0] - c[0], q[1] - c[1]]); if (tool === 'Orbit') o.push(o[0].slice()); S.pin = c; S.shape = { type: tool === 'Orbit' ? 'loop' : 'line', pts: o }; S.P.pos = .5; }
    if (S.M.terrain < .15) S.M.terrain = .5;                                      // drawing on a silent terrain should be heard
    paintAll(); reshape(); commit();
  };
  ov.addEventListener('pointerup', done); ov.addEventListener('pointercancel', () => { cam = drawing = null; });
  const zoom = k => { const d = map.cam.dist * k; if (d > 5.4) { earth(true); return; } map.cam.dist = clamp(d, .7, 5.4); map.dirty = true; };   // keep zooming out and you surface to the whole Earth
  ov.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false }); $('zin').onclick = () => zoom(.8); $('zout').onclick = () => zoom(1.25); $('zhome').onclick = () => map.home(S.pin);
  ov.addEventListener('keydown', e => { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) return; e.preventDefault(); S.pin = [clamp(S.pin[0] + d[0] * .015), clamp(S.pin[1] + d[1] * .015)]; reshape(); commit(); });

  /* ---------- side panels ---------- */
  const fv = (m, v) => v === null || v === undefined ? 'no data' : (m.dp ? v.toFixed(m.dp) : Math.round(v).toLocaleString()) + (m.unit === '°' ? '' : ' ') + m.unit;
  $('rows').innerHTML = AB.MAPS.map(m => `<div class="row" data-id="${m.id}" style="--c:var(--${m.col})">${svg(ICON[m.id])}<button class="nm">${m.name}<span>${m.to}</span></button><canvas></canvas><input type="checkbox" class="sw" role="switch" aria-label="${m.name} on"><div class="bar" title="Drag to set the amount"><i></i><u></u></div></div>`).join('');
  const rowEls = Object.fromEntries([...$('rows').children].map(r => [r.dataset.id, { r, box: r.querySelector('input'), cv: r.querySelector('canvas'), i: r.querySelector('i'), u: r.querySelector('u') }])); let all = false;
  $('more').onclick = () => { all = !all; $('more').setAttribute('aria-expanded', all); $('more').textContent = all ? 'Less' : 'More data'; paintStatic(); };
  // what this reading does along the route, with the dot where you are
  function paintRow(m) { const c = rowEls[m.id].cv, d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const col = S.map[m.id].on ? css[m.col] : css.mut, n = feats.length, y = v => h - 4 - clamp((v - m.lo) / (m.hi - m.lo)) * (h - 9), at = along(), now = read(m.id);
    if (now === null || now === undefined) { g.fillStyle = css.mut; g.font = '12px Hanken'; g.fillText('no data', 0, h / 2 + 4); return; } if (n > 1) { let pen = false; g.beginPath(); feats.forEach((f, i) => { if (f[m.id] === null) { pen = false; return; } const X = 3 + i / (n - 1) * (w - 6); pen ? g.lineTo(X, y(f[m.id])) : g.moveTo(X, y(f[m.id])); pen = true; }); } else { g.beginPath(); g.moveTo(3, y(now)); g.lineTo(w - 3, y(now)); } g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); g.beginPath(); g.arc(3 + (n > 1 ? at : .5) * (w - 6), y(now), 3, 0, 7); g.fillStyle = css.head; g.fill(); }
  $('rows').addEventListener('change', e => { const id = e.target.closest('.row').dataset.id; S.map[id].on = e.target.checked; x[id] = null; tick(); paintStatic(); commit(); });
  $('rows').addEventListener('click', e => { const r = e.target.closest('.row'); if (!r || e.target.closest('input,.bar')) return; const same = sel === r.dataset.id && !$('inspect').hidden; sel = r.dataset.id; $('inspect').hidden = same; inspector(); paintStatic(); });
  $('rows').addEventListener('pointerdown', e => { const b = e.target.closest('.bar'); if (!b) return; const id = b.parentNode.dataset.id, mv = v => { const q = b.getBoundingClientRect(); S.map[id].amt = clamp((v.clientX - q.left) / q.width); tick(); paintStatic(); }; b.setPointerCapture(e.pointerId); mv(e); b.onpointermove = mv; b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; inspector(); commit(); }; });
  // where each mapping lands: the knob value and what the sea has made of it
  const LAND = { depth: () => ['0 dB', E.tilt.toFixed(1) + ' dB'], relief: () => [pct(S.P.geo), pct(E.geo)], slope: () => [S.P.fenv.toFixed(1) + ' oct', E.fenv.toFixed(1) + ' oct'], rough: () => [pct(S.P.fold), pct(E.fold)], curv: () => [ms(S.P.fdec), ms(E.fdec)], temp: () => [hz(AB.cutHz(S.P.cut)), hz(E.cut)], salt: () => [pct(S.P.fm), pct(E.fm)], strat: () => [pct(S.P.width), pct(E.width)], oxy: () => [pct(S.P.tex), pct(E.tex)] };
  function inspector() {
    const el = $('inspect'); if (el.hidden) return; const m = MAP[sel], c = S.map[sel];
    el.innerHTML = `<h3 style="color:var(--${m.col})">${m.name} → ${m.to}<button id="ix" aria-label="Close">×</button></h3><p>${m.why}</p><dl><dt>Reading</dt><dd id="iRaw"></dd><dt>Range</dt><dd>${m.lo} to ${m.hi.toLocaleString()} ${m.unit}, the same everywhere</dd><dt>In range</dt><dd id="iN"></dd><dt>Effect</dt><dd id="iE"></dd><dt>At full</dt><dd>${m.gives}</dd><dt>Source</dt><dd id="iS"></dd></dl>
      <label>Amount <input type="range" id="iA" min="0" max="1" step=".01" value="${c.amt}"><output>${pct(c.amt)}</output></label><label>Smoothing <input type="range" id="iM" min="0" max="2" step=".02" value="${c.sm}"><output>${ms(c.sm)}</output></label>
      <label>Curve <select id="iC"><option value=".5">Early</option><option value="1">Straight</option><option value="2">Late</option></select></label><label>Invert <input type="checkbox" id="iI" style="justify-self:start" ${c.inv ? 'checked' : ''}></label><button id="iR">Reset this mapping</button>`;
    $('iC').value = c.curve; $('ix').onclick = () => { el.hidden = true; }; $('iA').oninput = e => { c.amt = +e.target.value; e.target.nextElementSibling.textContent = pct(c.amt); tick(); paintStatic(); }; $('iM').oninput = e => { c.sm = +e.target.value; e.target.nextElementSibling.textContent = ms(c.sm); };
    $('iA').onchange = $('iM').onchange = commit; $('iC').onchange = e => { c.curve = +e.target.value; commit(); }; $('iI').onchange = e => { c.inv = e.target.checked; commit(); }; $('iR').onclick = () => { S.map[sel] = AB.defaultMap()[sel]; tick(); inspector(); paintStatic(); commit(); };
    paintInspect();
  }
  const paintInspect = () => { if ($('inspect').hidden || !E) return; const m = MAP[sel], v = read(sel), n = x[sel], [a, b] = LAND[sel](), lvl = feats[0] && feats[0].level; $('iRaw').textContent = fv(m, v); $('iN').textContent = n === null || n === undefined ? (S.map[sel].on ? 'nothing to map' : 'switched off') : pct(n); $('iE').textContent = `${a} on the knob, ${b} now`; $('iS').textContent = m.src.replace('the bathymetry grid', R.source) + (/Atlas/.test(m.src) && lvl !== null ? `, read at the atlas level nearest above the seabed (${lvl.toLocaleString()} m at the route start)` : ''); };
  AB.paintLegend = () => { const g = $('leg').getContext('2d'); for (let y = 0; y < 120; y++) { g.fillStyle = `rgb(${AB.ramp(1 - y / 119).map(Math.round)})`; g.fillRect(0, y, 10, 1); } const dn = v => (v < -.5 ? '−' : '') + Math.round(Math.abs(v)).toLocaleString() + ' m'; $('legHi').textContent = dn(Math.min(0, R.hi)); $('legLo').textContent = dn(R.lo); };
  const near = p => { let best = null, d = 14; for (const q of AB.PLACES) { const [a, b, z] = globe.project(q.lat, q.lon), k = Math.hypot(a - p[0], b - p[1]); if (z > 0 && k < d) { d = k; best = q; } } return best; };
  const globe = new AB.Globe($('globe'), $('gov'), { click: p => { const q = near(p); if (q) { goPlace({ id: q.id }).then(ok => ok && commit()); return; } const c = globe.pick(...p); if (c) dive(...c); }, hover: p => { const q = near(p); $('gov').style.cursor = q ? 'pointer' : 'grab'; if (q !== globe.hover) { globe.hover = q; globe.dirty = true; } } });
  function marks(g) {
    g.font = '600 12px Hanken'; g.lineJoin = 'round'; const big = document.body.classList.contains('earthy');
    if (R) { const b = R.box, ring = [[b.n, b.w], [b.n, (b.w + b.e) / 2], [b.n, b.e], [b.s, b.e], [b.s, (b.w + b.e) / 2], [b.s, b.w], [b.n, b.w]].map(q => globe.project(...q)); if (ring.every(q => q[2] > 0)) { g.beginPath(); ring.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.strokeStyle = '#ffd08a'; g.lineWidth = 1.4; g.stroke(); } }
    for (const q of AB.PLACES) { const [x, y, z] = globe.project(q.lat, q.lon); if (z < .08) continue; const here = R && S.place.id === q.id; g.beginPath(); g.arc(x, y, here ? 5 : 3.5, 0, 7); g.fillStyle = '#ffd08a'; g.fill(); if (here) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.strokeStyle = '#ffd08a'; g.lineWidth = 1.5; g.stroke(); } if (globe.hover === q || big) { const wd = g.measureText(q.name).width, lx = x + 14 + wd > g.canvas.clientWidth ? x - 14 - wd : x + 14; g.lineWidth = 3.5; g.strokeStyle = 'rgba(4,12,18,.9)'; g.strokeText(q.name, lx, y + 4); g.fillStyle = '#dbe9ed'; g.fillText(q.name, lx, y + 4); } }
    if (R && !S.place.id) { const [x, y, z] = globe.project(R.lat, R.lon); if (z > 0) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#ffd08a'; g.fill(); } }
  }
  const earth = on => { if (on === document.body.classList.contains('earthy')) return; document.body.classList.toggle('earthy', on); $('big').setAttribute('aria-pressed', on); $('big').textContent = on ? 'Back to the seafloor' : 'Full Earth'; globe.setZoom(1); globe.dirty = map.dirty = true; if (R) globe.flyTo(R.lat, R.lon, 1); };
  $('big').onclick = () => earth(!document.body.classList.contains('earthy')); $('gin').onclick = () => globe.setZoom(globe.zoom * 1.5); $('gout').onclick = () => globe.setZoom(globe.zoom / 1.5);
  function paintPlace() { if (!R) return; $('pName').textContent = R.name; $('pSea').textContent = R.sea || ''; const o = $('dPlace').querySelector('[hidden]'); if (!S.place.id) o.textContent = R.name; $('dPlace').value = S.place.id || ''; globe.dirty = true; paintTools(); }
  const deg = (v, a, b) => `${Math.abs(v).toFixed(2)}° ${v < 0 ? b : a}`, spot = (lat, lon) => ({ name: `${deg(lat, 'N', 'S')}, ${deg(lon, 'E', 'W')}`, sea: 'Picked on the map', lat, lon, km: 200 });
  async function dive(lat, lon) {
    if (Math.abs(lat) > 85) return say('The map stops at 85° north and south.', true); const w = AB.world, z = w && w.z[Math.min(w.h - 1, (90 - lat) / 180 * w.h | 0) * w.w + Math.min(w.w - 1, (lon + 180) / 360 * w.w | 0)]; if (z > 0) return say('That is land. Abyss only reads the seabed. Try the blue.', true);
    const b = AB.box(lat, lon, 200); if (b.w < -180 || b.e > 180) lon = clamp(lon, -180 + (b.e - b.w) / 2, 180 - (b.e - b.w) / 2); if (await goPlace(spot(+lat.toFixed(3), +lon.toFixed(3)))) commit();
  }
  $('find').onsubmit = async e => { e.preventDefault(); const q = $('q').value.trim(), c = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/); if (!q) return; if (c) { if (Math.abs(+c[1]) > 90 || Math.abs(+c[2]) > 180) return say('Latitude runs −90 to 90, longitude −180 to 180.', true); return dive(+c[1], +c[2]); } const p = AB.PLACES.find(k => (k.name + ' ' + k.sea).toLowerCase().includes(q.toLowerCase())); if (!p) return say('Not one of the saved places. Try coordinates, like 11.35, 142.2.', true); if (await goPlace({ id: p.id })) commit(); };

  function paintStatic() {
    if (!S || !R) return; for (const m of AB.MAPS) { const q = rowEls[m.id], c = S.map[m.id]; q.box.checked = c.on; q.r.classList.toggle('off', !c.on); q.r.classList.toggle('sel', m.id === sel); q.i.style.width = pct(c.amt); q.r.hidden = !all && !c.on && !m.on; }
    paintRack(); paintB();
  }
  function paintLive() {
    const c = here(), [la, lo] = AB.toLatLon(R, ...c), h = AB.height(R, ...c); $('rDepth').textContent = h >= 0 ? `${Math.round(h).toLocaleString()} m above sea` : '−' + Math.round(-h).toLocaleString() + ' m'; $('rPos').textContent = `${deg(la, 'N', 'S')}  ${deg(lo, 'E', 'W')}` + (h >= 0 ? '. Land, so no ocean data' : '');
    for (const m of AB.MAPS) { const q = rowEls[m.id]; if (!q.r.hidden) paintRow(m); q.u.style.width = x[m.id] === null || x[m.id] === undefined ? '0' : pct(x[m.id] * S.map[m.id].amt); }
  }
  function paintAll() {
    $('preset').value = S.preset; $('dSound').value = S.sound; $('dMotion').value = S.motion.name; $('pat').value = S.pat; $('seabed').hidden = S.pat !== 'From the seabed'; $('scale').value = S.scale; $('busy').value = S.busy; $('bpm').value = S.bpm; $('bars').value = S.motion.bars; $('dir').value = S.motion.dir; $('steps').value = S.motion.steps; $('retrig').setAttribute('aria-pressed', S.motion.retrig); $('del').disabled = !S.preset.startsWith('u:');
    paintSegs(); tick(); paintStatic(); paintPlace(); inspector();
  }
  let n = 0; function frame() { requestAnimationFrame(frame); if (!S || !R) return; globe.draw(marks); if (!document.body.classList.contains('earthy')) map.draw(overlay); paintScope(); if (n++ % 3 === 0) { paintSeq(); paintLive(); paintInspect(); if (path) { paintB(); paintRack(); } } }

  /* ---------- controls ---------- */
  $('prev').onclick = () => stepPreset(-1); $('next').onclick = () => stepPreset(1); $('preset').onchange = e => loadPreset(e.target.value); $('explore').onclick = explore; $('undo').onclick = () => travel(past, future); $('redo').onclick = () => travel(future, past);
  $('dSound').onchange = e => { setSound(e.target.value); allOff(); paintAll(); commit(); }; $('dMotion').onchange = e => { setMotion(e.target.value); if (e.target.value === 'Drawn Route' && !S.motion.drawn) tool = 'Route'; paintAll(); reshape(); commit(); }; $('dPlace').onchange = async e => { if (await goPlace({ id: e.target.value })) commit(); };
  document.querySelectorAll('.lock').forEach(b => { b.innerHTML = '<svg viewBox="0 0 14 16"><path class="open" d="M2 8h10v6H2zM4.500 8V4.500a2.500 2.500 0 0 1 4.800-1"/><path class="shut" d="M2 8h10v6H2zM4.500 8V5a2.500 2.500 0 0 1 5 0v3"/></svg>'; b.title = 'Keep this while you browse the rest'; b.onclick = () => { const d = b.dataset.d; locks[d] = !locks[d]; b.setAttribute('aria-pressed', locks[d]); }; });
  $('save').onclick = () => { const b = `${S.sound} / ${R.name} / ${S.motion.name}`; let name = b, i = 2; while (saved.user[name]) name = `${b} ${i++}`; S.preset = 'u:' + name; saved.user[name] = clone(S); const ok = store.set(saved); lists(); paintAll(); commit(); say(ok ? `Saved as “${name}”, in this browser.` : 'This browser would not store the preset. It will be gone when you close the tab.', !ok); };
  $('del').onclick = () => { if (!S.preset.startsWith('u:')) return; const name = S.preset.slice(2); delete saved.user[name]; S.preset = 'd:Hadal 808'; store.set(saved); lists(); paintAll(); commit(); say(`Deleted “${name}”. The sound is still loaded, so Save brings it back.`); };
  $('look').onclick = () => { const on = document.body.classList.toggle('expedition'); $('look').setAttribute('aria-pressed', on); saved.look = on; store.set(saved); readCss(); paintStatic(); };
  $('play').onclick = () => togglePlay(); $('pat').innerHTML = Object.keys(PATS).map(p => `<option>${p}</option>`).join(''); $('scale').innerHTML = Object.keys(SCALES).map(k => `<option>${k}</option>`).join(''); $('scale').onchange = e => { S.scale = e.target.value; commit(); }; $('busy').onchange = e => { S.busy = +e.target.value; commit(); };
  $('pat').onchange = e => { S.pat = e.target.value; $('seabed').hidden = S.pat !== 'From the seabed'; if (line.v) { line.v.release(clock()); line.v = null; } commit(); };
  $('bpm').onchange = e => { const b = bars(); S.bpm = clamp(Math.round(+e.target.value) || 110, 50, 200); e.target.value = S.bpm; seek(b); commit(); };
  $('bars').innerHTML = [1, 2, 4, 8, 16, 32, 64].map(b => `<option value="${b}">${b} bar${b > 1 ? 's' : ''}</option>`).join('');
  for (const k of ['bars', 'steps']) $(k).onchange = e => { S.motion[k] = +e.target.value; commit(); }; $('dir').onchange = e => { S.motion.dir = e.target.value; seek(0); commit(); };
  $('retrig').onclick = e => { S.motion.retrig = !S.motion.retrig; e.target.setAttribute('aria-pressed', S.motion.retrig); commit(); }; $('freeze').onclick = e => { if (!frozen) bars(); frozen = !frozen; if (!frozen) seek(held0); e.target.setAttribute('aria-pressed', frozen); };
  const scrub = e => { if (!path) return; const b = $('seq').getBoundingClientRect(), q = clamp((e.clientX - b.left) / b.width) / Math.max(.01, S.M.motion); seek(clamp(S.motion.dir === 'reverse' ? 1 - q : q, 0, .9999) * S.motion.bars); }; $('seq').addEventListener('pointerdown', e => { $('seq').setPointerCapture(e.pointerId); scrub(e); }); $('seq').addEventListener('pointermove', e => { if (e.buttons) scrub(e); });

  /* ---------- keyboard, mouse keys, MIDI ---------- */
  const keys = {}; for (let m = 24; m <= 60; m++) { const b = document.createElement('button'); b.className = 'key' + (NOTE[m % 12].includes('#') ? ' blk' : ''); b.dataset.m = m; b.tabIndex = -1; b.setAttribute('aria-label', NOTE[m % 12] + (Math.floor(m / 12) - 1)); if (m % 12 === 0) b.textContent = 'C' + (m / 12 - 1); $('keys').appendChild(b); keys[m] = b; }
  const on = (m, v) => { noteOn(m, v); keys[m] && keys[m].classList.add('down'); }, off = m => { noteOff(m); keys[m] && keys[m].classList.remove('down'); };
  let mouse = null; const under = e => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.key'); return b ? +b.dataset.m : null; };
  $('keys').addEventListener('pointerdown', e => { const m = under(e); if (m === null) return; $('keys').setPointerCapture(e.pointerId); mouse = m; on(m); }); $('keys').addEventListener('pointermove', e => { if (mouse === null) return; const m = under(e); if (m !== null && m !== mouse) { const o = mouse; mouse = m; on(m); off(o); } }); for (const t of ['pointerup', 'pointercancel']) $('keys').addEventListener(t, () => { if (mouse !== null) off(mouse); mouse = null; });
  let base = 36; const down = {}, typing = e => e.target.closest('input:not([type=checkbox]):not([type=range]),select');
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) { if (e.key === 'z' && !typing(e)) { e.preventDefault(); e.shiftKey ? travel(future, past) : travel(past, future); } return; } if (e.repeat || e.altKey || typing(e)) return; const k = e.key.toLowerCase(), i = 'awsedftgyhujk'.indexOf(k); if (i >= 0 && k.length === 1) { down[k] = base + i; on(base + i); } else if (k === 'z') base = Math.max(24, base - 12); else if (k === 'x') base = Math.min(48, base + 12); else if (k === ' ' && !e.target.closest('button,summary,input')) { e.preventDefault(); togglePlay(); } });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (down[k] !== undefined) { off(down[k]); delete down[k]; } });
  addEventListener('blur', () => { for (const k in down) { off(down[k]); delete down[k]; } }); document.addEventListener('pointerdown', e => { for (const id of ['menu', 'rmore']) if (!e.target.closest('#' + id)) $(id).open = false; });
  $('midi').onclick = async () => { try { const a = await navigator.requestMIDIAccess(); const hook = () => { const l = [...a.inputs.values()]; l.forEach(i => { i.onmidimessage = ({ data: [s, d, v] }) => { const c = s & 0xf0; if (c === 0x90 && v) on(d, .35 + .65 * v / 127); else if (c === 0x80 || c === 0x90) off(d); else if (c === 0xe0 && AC) AB.setBend(AC, ((v << 7 | d) - 8192) / 8192 * 200); }; }); $('midi').textContent = l.length ? 'MIDI: ' + l.map(i => i.name).join(', ') : 'MIDI is on, no keyboard found'; }; a.onstatechange = hook; hook(); } catch { $('midi').textContent = 'This browser did not allow MIDI'; } };

  /* ---------- start ---------- */
  (async () => {
    if (saved.look) document.body.classList.add('expedition'); $('look').setAttribute('aria-pressed', !!saved.look); readCss(); lists(); hist(); new ResizeObserver(() => { map.dirty = globe.dirty = true; if (S && R) paintStatic(); }).observe(document.body);
    S = { v: 2, preset: 'd:Hadal 808', sound: '808', P: null, place: { id: 'mariana' }, pin: [.5, .5], shape: clone(LINE), motion: null, M: clone(M0), map: AB.defaultMap(), bpm: 110, pat: '808', scale: 'Minor pentatonic', busy: 2 }; setSound('808'); setMotion('Slow Drift');
    AB.loadAtlas().then(() => { globe.load(AB.world); reshape(); }).catch(e => say('The ocean atlas did not load, so water readings are missing: ' + e.message, true));
    const L = saved.last; requestAnimationFrame(frame);
    if (L && L.v === 2 && AB.SOUNDS[L.sound] && AB.MOTIONS[L.motion?.name]) { S = { ...S, ...clone(L), P: { ...AB.SOUNDS[L.sound], ...L.P }, map: { ...AB.defaultMap(), ...L.map } }; if (!PATS[S.pat]) S.pat = 'Riff'; if (!SCALES[S.scale]) S.scale = 'Minor pentatonic'; if (!(S.busy > 0)) S.busy = 2; if (await goPlace(S.place, S.pin)) { paintAll(); commit(); return; } }
    await loadPreset('d:Hadal 808'); past = []; hist();
  })();
  AB.debug = { get S() { return S; }, get E() { return E; }, get R() { return R; }, get feats() { return feats; }, get table() { return table; }, get AC() { return AC; }, get an() { return an; }, get voices() { return voices; }, map, globe, DEPTH, seabedAt, loadPreset, goPlace, dive };   // used by test/
})();
