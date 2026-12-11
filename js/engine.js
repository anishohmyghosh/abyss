/* Abyss engine. playVoice is the v0.1 voice, kept node for node, plus a terrain oscillator, fold, tilt, LFO and a direct
   sub path that are all silent or neutral at their defaults. test/abyss.test.mjs compares the factory presets with v0.1. */
(function () {
  const AB = window.AB;
  const ADD = { geo: .8, geoOct: 0, pos: .5, smooth: 0, fold: 0, fdec: .28, width: 0, lfo: 0, lfoRate: 4, direct: false, mode: 'poly', semi: 0, fine: 0 };   // neutral values for anything v0.1 did not have
  const B = { sub: .8, subWave: 'sine', subOct: 0, body: .5, bodyWave: 'sawtooth', uni: 1, det: 0, fm: 0, tex: 0, texF: 1500, cut: .4, res: 1, fenv: .5, drive: .2, slope: 24, a: .004, d: .6, s: .7, r: .18, pAmt: 0, pDec: .05, glide: 0, vol: .6, direct: true, mode: 'mono' };
  const full = o => ({ ...ADD, ...o });
  // the six v0.1 patches, values unchanged
  AB.FACTORY = {
    'Abyssal 808': { sub: .95, subWave: 'sine', subOct: 0, body: .12, bodyWave: 'triangle', uni: 1, det: 0, fm: 0, tex: .03, texF: 2200, cut: .38, res: 1, fenv: .4, drive: .25, slope: 24, a: .003, d: 1.4, s: .55, r: .6, pAmt: 12, pDec: .07, glide: 0, vol: .8 },
    'Pressure': { sub: .55, subWave: 'sine', subOct: 0, body: .75, bodyWave: 'sawtooth', uni: 3, det: 14, fm: 0, tex: .04, texF: 1800, cut: .42, res: 3, fenv: 1.2, drive: .55, slope: 24, a: .004, d: .5, s: .7, r: .25, pAmt: 5, pDec: .05, glide: .04, vol: .7 },
    'Pelagic': { sub: .6, subWave: 'triangle', subOct: 0, body: .5, bodyWave: 'square', uni: 2, det: 6, fm: 0, tex: .02, texF: 1500, cut: .3, res: 2, fenv: .6, drive: .15, slope: 12, a: .01, d: .8, s: .8, r: .5, pAmt: 3, pDec: .06, glide: .08, vol: .8 },
    'Hydrothermal': { sub: .4, subWave: 'sine', subOct: 0, body: .8, bodyWave: 'sawtooth', uni: 5, det: 26, fm: .55, tex: .1, texF: 3800, cut: .55, res: 7, fenv: 2.4, drive: .7, slope: 24, a: .003, d: .35, s: .6, r: .2, pAmt: 7, pDec: .04, glide: .02, vol: .62 },
    'Bathyal Glide': { sub: .85, subWave: 'sine', subOct: 0, body: .3, bodyWave: 'sawtooth', uni: 2, det: 8, fm: 0, tex: .02, texF: 1400, cut: .34, res: 2, fenv: .5, drive: .3, slope: 24, a: .005, d: 1.2, s: .8, r: .4, pAmt: 0, pDec: .05, glide: .22, vol: .8 },
    'Midnight Current': { sub: .5, subWave: 'triangle', subOct: 0, body: .45, bodyWave: 'triangle', uni: 4, det: 22, fm: .12, tex: .14, texF: 900, cut: .26, res: 1.5, fenv: .3, drive: .1, slope: 12, a: .45, d: 1.5, s: .85, r: 1.6, pAmt: 0, pDec: .05, glide: .3, vol: .75 }
  };
  const NEW = {
    '808': { sub: 1, body: .2, bodyWave: 'triangle', cut: .36, fenv: .8, drive: .3, d: 2.2, s: .12, r: .5, pAmt: 19, pDec: .06, glide: .09, mode: 'legato', tex: .02, texF: 2600 },
    'Analog': { sub: .55, body: .8, uni: 2, det: 7, cut: .4, res: 2.5, fenv: 1.6, drive: .45, d: .5, s: .65, r: .16 },
    'Reese': { sub: .6, body: .85, uni: 5, det: 28, cut: .42, res: 1.6, fenv: .3, drive: .4, a: .02, d: 1.2, s: .9, r: .25, width: .45, glide: .05 },
    'Acid': { sub: .5, body: .8, cut: .26, res: 13, fenv: 3, fdec: .2, drive: .55, d: .35, s: .35, r: .08, glide: .06, mode: 'legato', vol: .55 },
    'Neuro': { sub: .6, body: .75, uni: 3, det: 19, fm: .35, cut: .46, res: 6, fenv: 1.4, drive: .7, fold: .35, s: .85, r: .1, lfo: .35, lfoRate: 3, width: .35, vol: .52 },
    'Sub': { sub: 1, body: .06, bodyWave: 'triangle', cut: .24, fenv: .2, drive: .08, a: .008, d: 1, s: .95, r: .16, geo: .45 },
    'FM': { sub: .55, body: .7, bodyWave: 'triangle', fm: .75, cut: .55, fenv: 1.2, drive: .25, d: .45, s: .4, r: .2, slope: 12 },
    'Dub': { sub: .95, subWave: 'triangle', body: .3, bodyWave: 'square', cut: .24, res: 1.4, fenv: .5, drive: .18, a: .008, d: .9, s: .75, r: .3, width: .15, geo: .6 },
    'Pluck': { sub: .6, body: .7, bodyWave: 'square', cut: .3, res: 3.5, fenv: 3, fdec: .14, drive: .3, d: .28, s: .06, r: .14 },
    'Wobble': { sub: .7, body: .8, uni: 3, det: 12, cut: .32, res: 5, fenv: .2, drive: .5, s: 1, r: .12, lfo: .8, lfoRate: 2, width: .25, vol: .55 }
  };
  AB.SOUNDS = {}; for (const k in AB.FACTORY) AB.SOUNDS[k] = full(AB.FACTORY[k]); for (const k in NEW) AB.SOUNDS[k] = full({ ...B, ...NEW[k] });
  // LFO speeds as cycles per bar
  AB.RATES = [.5, 1, 2, 4, 6, 8, 12, 16]; AB.RATE_NAMES = ['2 bars', '1 bar', '1/2', '1/4', '1/4T', '1/8', '1/8T', '1/16'];

  const curves = {};
  const driveCurve = k => { k = Math.round(k * 100) / 100; if (curves[k]) return curves[k]; const n = 2048, c = new Float32Array(n), g = 1 + k * 12; for (let i = 0; i < n; i++) c[i] = Math.tanh((i / (n - 1) * 2 - 1) * g) / Math.tanh(g); return (curves[k] = c); };
  const foldCurve = Float32Array.from({ length: 4097 }, (_, i) => Math.sin((i / 2048 - 1) * 2.5 * Math.PI));
  function shaper(ctx, curve) { const w = ctx.createWaveShaper(); w.curve = curve; w.oversample = '2x'; return w; }
  function limiter(ctx) { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = Math.tanh((i / (n - 1) * 2 - 1) * 2.2) / Math.tanh(2.2) * .98; const w = ctx.createWaveShaper(); w.curve = c; w.oversample = '4x'; return w; }
  const noises = new WeakMap();
  function noiseBuf(ctx) { if (noises.has(ctx)) return noises.get(ctx); const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; } noises.set(ctx, b); return b; }

  // data: URL because a file:// page cannot load a blob: worklet
  const WORKLET = 'data:application/javascript;charset=utf-8,' + encodeURIComponent(`
    let T = null;
    class AbyssTerrain extends AudioWorkletProcessor {
      static get parameterDescriptors() { return [
        { name: 'frequency', defaultValue: 55, minValue: 0, maxValue: 20000, automationRate: 'a-rate' },
        { name: 'detune', defaultValue: 0, automationRate: 'k-rate' },
        { name: 'position', defaultValue: .5, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
        { name: 'smooth', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' } ]; }
      constructor(o) { super(); this.ph = 0; this.alive = true; this.t0 = (o.processorOptions || {}).t0 || 0; this.cur = null; this.old = null; this.x = 1; this.p = null;
        this.port.onmessage = e => { if (e.data.table) T = e.data.table; if (e.data.stop) this.alive = false; }; }
      read(t, lv, fp, x) { const N = t.N, f0 = fp | 0, f1 = Math.min(t.F - 1, f0 + 1), w = fp - f0, d = t.data, i0 = x | 0, i1 = (i0 + 1) % N, f = x - i0, a = (lv * t.F + f0) * N, b = (lv * t.F + f1) * N;
        const p = d[a + i0] + (d[a + i1] - d[a + i0]) * f, q = d[b + i0] + (d[b + i1] - d[b + i0]) * f; return p + (q - p) * w; }
      process(_, outs, p) {
        const o = outs[0][0]; if (!o || !T) return this.alive;
        if (T !== this.cur) { this.old = this.cur; this.cur = T; this.x = this.old ? 0 : 1; }      // 40 ms crossfade whenever the terrain changes
        const t = this.cur, fr = p.frequency, k = Math.pow(2, p.detune[0] / 1200), N = t.N, step = 1 / (.04 * sampleRate);
        const maxH = sampleRate / 2 / Math.max(1, fr[0] * k); let lv = 0; while (lv < t.L - 1 && (t.H >> lv) > maxH) lv++;
        lv = Math.min(t.L - 1, lv + Math.round(p.smooth[0] * 5));
        const to = p.position[0]; if (this.p === null) this.p = to; const dp = (to - this.p) / o.length;
        for (let i = 0; i < o.length; i++) {
          if (currentFrame + i < this.t0 * sampleRate) continue;
          this.p += dp; const fp = Math.max(0, Math.min(1, this.p)) * (t.F - 1), x = this.ph * N; let y = this.read(t, lv, fp, x);
          if (this.x < 1) { y = y * this.x + this.read(this.old, lv, fp, x) * (1 - this.x); this.x += step; }
          o[i] = y; this.ph += (fr.length > 1 ? fr[i] : fr[0]) * k / sampleRate; this.ph -= Math.floor(this.ph);
        }
        this.p = to; return this.alive;
      }
    }
    registerProcessor('abyss-terrain', AbyssTerrain);`);
  AB.addWorklet = ctx => ctx.audioWorklet.addModule(WORKLET).then(() => { ctx.abyssReady = true; });

  const bendOf = new WeakMap();                                 // one shared pitch-bend source per context, in cents
  const bend = ctx => { let b = bendOf.get(ctx); if (!b) { b = ctx.createConstantSource(); b.offset.value = 0; b.start(); bendOf.set(ctx, b); } return b; };
  AB.setBend = (ctx, c) => bend(ctx).offset.setTargetAtTime(c, ctx.currentTime, .01);

  // E = effective parameters (AB.effective). vel 0..1. Returns a voice; nothing stops until release(t).
  AB.playVoice = function (ctx, dest, E, midi, t, prevF, o = {}) {
    const hz = m => 440 * Math.pow(2, (m + E.semi + E.fine / 100 - 69) / 12), f = hz(midi), vel = o.vel ?? 1, bpm = o.bpm || 110, pitched = [], srcs = [], all = [], bn = bend(ctx);
    const gain = v => { const g = ctx.createGain(); g.gain.value = v; all.push(g); return g; };
    const amp = gain(0); amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(vel, t + E.a); amp.gain.setTargetAtTime(E.s * vel, t + E.a, E.d / 3);
    const mix = gain(1), shape = shaper(ctx, driveCurve(E.drive)), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(); all.push(f1, f2, shape);
    f1.type = f2.type = 'lowpass'; f1.Q.value = E.res; f2.Q.value = .5;
    const top = E.cut * Math.pow(2, E.fenv); for (const fl of [f1, f2]) { fl.frequency.setValueAtTime(Math.min(top, 18000), t); fl.frequency.exponentialRampToValueAtTime(Math.min(Math.max(E.cut, 30), 18000), t + E.fdec); }
    mix.connect(shape); shape.connect(f1); const last = E.slope === 24 ? f2 : f1; if (last === f2) f1.connect(f2); amp.connect(dest);
    // Direct: the sub owns the fundamental, so detuned or filtered upper voices are cut below it and cannot cancel it
    let low = null; if (E.direct) { low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = f * 1.8; low.Q.value = 0; all.push(low); last.connect(low); low.connect(amp); } else last.connect(amp);
    const pitch = (osc, base) => { const fb = f * base, q = osc.frequency; pitched.push([q, base]);
      if (prevF && E.glide > 0) { q.setValueAtTime(prevF * base, t); q.exponentialRampToValueAtTime(fb, t + E.glide); }
      else if (E.pAmt > 0) { q.setValueAtTime(fb * Math.pow(2, E.pAmt / 12), t); q.exponentialRampToValueAtTime(fb, t + E.pDec); } else q.setValueAtTime(fb, t); };
    const go = n => { n.start(t); srcs.push(n); return n; };
    const osc = (type, base) => { const n = ctx.createOscillator(); n.type = type; pitch(n, base); bn.connect(n.detune); return n; };
    // sub: through drive and filter like v0.1, or straight to the amp when Direct is on
    const sg = gain(E.sub * (E.direct ? .8 : 1)); go(osc(E.subWave, Math.pow(2, E.subOct))).connect(sg); sg.connect(E.direct ? amp : mix);
    // upper voices -> fold -> tilt -> mix
    const up = gain(1), dry = gain(1 - E.fold), pre = gain(.2 + .8 * E.fold), wet = gain(E.fold * .6), fold = shaper(ctx, foldCurve), tilt = ctx.createBiquadFilter(); all.push(fold, tilt);
    tilt.type = 'highshelf'; tilt.frequency.value = 500; tilt.gain.value = E.tilt; up.connect(dry); up.connect(pre); pre.connect(fold); fold.connect(wet); dry.connect(tilt); wet.connect(tilt); tilt.connect(mix);
    const bodyG = e => e.body * e.mixA / Math.sqrt(E.uni) * .55, geoG = e => e.geo * e.mixB * .7, bg = gain(bodyG(E)), gg = gain(geoG(E)), mods = []; bg.connect(up); gg.connect(up);
    if (E.body > 0) for (let i = 0; i < E.uni; i++) {
      const n = osc(E.bodyWave, 1); n.detune.value = E.uni > 1 ? (i / (E.uni - 1) * 2 - 1) * E.det : 0;
      if (E.fm > 0 || o.live) { const m = ctx.createOscillator(), mg = gain(E.fm * f * 1.5); m.frequency.value = f * 2; m.connect(mg); mg.connect(n.frequency); go(m); mods.push([m, mg]); }
      n.connect(bg); go(n);
    }
    let terr = null;
    if (ctx.abyssReady) { terr = new AudioWorkletNode(ctx, 'abyss-terrain', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { t0: t } }); all.push(terr); pitch(terr.parameters ? { frequency: terr.parameters.get('frequency') } : terr, Math.pow(2, E.geoOct)); bn.connect(terr.parameters.get('detune')); terr.parameters.get('position').value = E.pos; terr.parameters.get('smooth').value = E.smooth; terr.connect(gg); }
    if (E.tex > 0) { const ns = ctx.createBufferSource(); ns.buffer = noiseBuf(ctx); ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = E.texF; bp.Q.value = .8; const tg = gain(0); tg.gain.setValueAtTime(E.tex * .8, t); tg.gain.setTargetAtTime(0, t, .12); ns.connect(bp); bp.connect(tg); tg.connect(mix); go(ns); all.push(bp); }
    // filter LFO, restarted with each note so it stays on the beat
    const lfo = ctx.createOscillator(), lg = gain(E.lfo * 2400); lfo.frequency.value = AB.RATES[E.lfoRate] * bpm / 240; lfo.connect(lg); for (const fl of [f1, f2]) lg.connect(fl.detune); go(lfo);
    const cut0 = E.cut; let dead = false, dk = E.drive;
    const v = { midi, f, amp,
      glideTo(m, at) { const g = hz(m); for (const [q, base] of pitched) { q.cancelScheduledValues(at); q.setTargetAtTime(g * base, at, Math.max(.002, E.glide / 4)); } for (const [n, mg] of mods) { n.frequency.setTargetAtTime(g * 2, at, .01); } if (low) low.frequency.setTargetAtTime(g * 1.8, at, .02); v.midi = m; v.f = g; },
      // knobs, macros and the moving map all arrive here, about 30 times a second
      update(e, at) { if (dead) return; const s = (q, x) => q.setTargetAtTime(x, at, .03);
        s(sg.gain, e.sub * (E.direct ? .8 : 1)); s(bg.gain, bodyG(e)); s(gg.gain, geoG(e)); s(dry.gain, 1 - e.fold); s(pre.gain, .2 + .8 * e.fold); s(wet.gain, e.fold * .6); s(tilt.gain, e.tilt); s(f1.Q, e.res); s(lg.gain, e.lfo * 2400); s(lfo.frequency, AB.RATES[e.lfoRate] * (o.bpmNow ? o.bpmNow() : bpm) / 240);
        for (const fl of [f1, f2]) s(fl.detune, 1200 * Math.log2(e.cut / cut0)); for (const [, mg] of mods) s(mg.gain, e.fm * v.f * 1.5);
        if (terr) { s(terr.parameters.get('position'), e.pos); s(terr.parameters.get('smooth'), e.smooth); } if (Math.abs(e.drive - dk) > .01) { dk = e.drive; shape.curve = driveCurve(dk); } },
      release(at, fast) { if (dead) return; dead = true; const r = fast ? .02 : E.r, end = Math.max(at, t + (fast ? 0 : E.a));
        if (fast && amp.gain.cancelAndHoldAtTime) amp.gain.cancelAndHoldAtTime(end); else amp.gain.cancelScheduledValues(end);
        amp.gain.setTargetAtTime(0, end, r / 4); const stop = end + r * 1.5 + .2; srcs.forEach(n => n.stop(stop));
        lfo.onended = () => { if (terr) terr.port.postMessage({ stop: 1 }); all.forEach(n => n.disconnect()); srcs.forEach(n => { try { bn.disconnect(n.detune); } catch { } n.disconnect(); }); if (terr) try { bn.disconnect(terr.parameters.get('detune')); } catch { } v.gone = true; }; return stop; } };
    return v;
  };

  // master: voices -> output gain -> soft limiter, with a widener that only touches what is above 180 Hz
  AB.buildMaster = (ctx, out) => {
    const inp = ctx.createGain(), lm = limiter(ctx), hp = ctx.createBiquadFilter(), w = ctx.createGain(); hp.type = 'highpass'; hp.frequency.value = 180; w.gain.value = 0;
    inp.connect(lm); lm.connect(out); inp.connect(hp); hp.connect(w);
    [[.011, .41, -1], [.017, .53, 1]].forEach(([d, r, pan]) => { const dl = ctx.createDelay(.05), l = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); dl.delayTime.value = d; l.frequency.value = r; g.gain.value = .003; l.connect(g); g.connect(dl.delayTime); l.start(); p.pan.value = pan; w.connect(dl); dl.connect(p); p.connect(lm); });
    return { in: inp, width: w.gain, out: lm };
  };
  AB.sendTable = (ctx, table) => { if (!ctx.abyssReady) return; const n = ctx.abyssFeed || (ctx.abyssFeed = new AudioWorkletNode(ctx, 'abyss-terrain', { numberOfInputs: 0 })); n.port.postMessage({ table: { F: table.F, N: table.N, L: table.L, H: table.H, data: table.data } }); };

  // offline render with the same voice code, used by the tests
  AB.render = async (E, midi = 24, secs = 1.4, table) => {
    const sr = 44100, oc = new OfflineAudioContext(2, sr * secs, sr), m = AB.buildMaster(oc, oc.destination); m.in.gain.value = E.vol; m.width.value = E.width;
    if (table) { await AB.addWorklet(oc); AB.sendTable(oc, table); await new Promise(r => setTimeout(r, 60)); }
    AB.playVoice(oc, m.in, E, midi, 0, null).release(.9); return oc.startRendering();
  };
})();
