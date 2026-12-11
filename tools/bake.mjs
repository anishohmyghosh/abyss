// Bakes the offline data snapshots. Run: node tools/bake.mjs [places|world|woa]   (no dependencies)
//   places, world: GEBCO_2020 (15 arc-second) via NOAA CoastWatch ERDDAP
//   woa: World Ocean Atlas 2023 annual climatology, 1 degree, averaged to 2 degrees
import { writeFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import vm from 'node:vm';
const root = new URL('..', import.meta.url), want = process.argv[2];
const ctx = { window: {} }; vm.runInNewContext(readFileSync(new URL('js/places.js', root), 'utf8'), ctx);
const { PLACES, GW, GH, WOA_LEVELS } = ctx.window.AB;
const ERD = 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/GEBCO_2020.csv0?elevation';
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
async function get(url) {
  for (let i = 0; i < 4; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(280000) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); console.log('retry', r.status); } catch (e) { console.log('retry', e.message); } await new Promise(r => setTimeout(r, 4000)); }
  throw new Error('failed ' + url);
}
async function gebco(s, n, w, e, stride) {
  const q = `%5B(${s}):${stride}:(${n})%5D%5B(${w}):${stride}:(${e})%5D`;
  const rows = (await get(ERD + q)).toString().trim().split('\n').map(l => l.split(',').map(Number));
  const lats = [...new Set(rows.map(r => r[0]))], lons = [...new Set(rows.map(r => r[1]))], nx = lons.length;
  if (rows.length !== lats.length * nx) throw new Error('ragged grid');
  return (lat, lon) => {
    const y = Math.max(0, Math.min(lats.length - 1.001, (lat - lats[0]) / (lats[1] - lats[0]))), x = Math.max(0, Math.min(nx - 1.001, (lon - lons[0]) / (lons[1] - lons[0])));
    const j = y | 0, i = x | 0, fy = y - j, fx = x - i, at = (a, b) => rows[a * nx + b][2];
    return (at(j, i) * (1 - fx) + at(j, i + 1) * fx) * (1 - fy) + (at(j + 1, i) * (1 - fx) + at(j + 1, i + 1) * fx) * fy;
  };
}
if (!want || want === 'places') for (const p of PLACES) {
  const b = ctx.window.AB.box(p.lat, p.lon, p.km), pad = .02;
  const f = await gebco(b.s - pad, b.n + pad, b.w - pad, b.e + pad, p.km > 260 ? 2 : 1), z = new Int16Array(GW * GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) z[y * GW + x] = Math.round(f(b.n + (b.s - b.n) * y / (GH - 1), b.w + (b.e - b.w) * x / (GW - 1)));
  writeFileSync(new URL(`data/places/${p.id}.js`, root), `AB.gotPlace(${JSON.stringify(p.id)},"${b64(z)}");\n`);
  console.log(p.id.padEnd(12), 'min', z.reduce((a, v) => Math.min(a, v)), 'max', z.reduce((a, v) => Math.max(a, v)));
}
if (!want || want === 'world') {
  const f = await gebco(-89.9, 89.9, -179.9, 179.9, 60), W = 1440, H = 720, z = new Int16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) z[y * W + x] = Math.round(f(90 - (y + .5) * 180 / H, -180 + (x + .5) * 360 / W));
  writeFileSync(new URL('data/world.js', root), `AB.gotWorld(${W},${H},"${b64(z)}");\n`); console.log('world ok');
}
if (!want || want === 'woa') {
  const base = 'https://www.ncei.noaa.gov/data/oceans/woa/WOA23/DATA/', out = {};
  for (const [k, path, scale] of [['t', 'temperature/csv/decav91C0/1.00/woa23_decav91C0_t00an01.csv.gz', 100], ['s', 'salinity/csv/decav91C0/1.00/woa23_decav91C0_s00an01.csv.gz', 100], ['o', 'oxygen/csv/all/1.00/woa23_all_o00an01.csv.gz', 10]]) {
    const lines = gunzipSync(await get(base + path)).toString().trim().split('\n'), hdr = lines.find(l => /DEPTHS/.test(l));
    const depths = hdr.split(':').pop().split(',').map(Number), col = WOA_LEVELS.map(d => depths.indexOf(d));
    if (col.includes(-1)) throw new Error('level missing');
    const n = 180 * 90 * WOA_LEVELS.length, sum = new Float64Array(n), cnt = new Uint8Array(n), a = new Int16Array(n).fill(-32768);
    for (const l of lines) { if (l[0] === '#') continue; const c = l.split(','), la = +c[0], lo = +c[1], cell = Math.floor((la + 90) / 2) * 180 + Math.floor((lo + 180) / 2);
      col.forEach((ci, L) => { const v = c[2 + ci]; if (v !== undefined && v.trim() !== '') { const i = cell * WOA_LEVELS.length + L; sum[i] += +v; cnt[i]++; } }); }
    for (let i = 0; i < n; i++) if (cnt[i]) a[i] = Math.round(sum[i] / cnt[i] * scale);
    out[k] = b64(a); console.log(k, 'cells', cnt.reduce((q, v) => q + (v > 0), 0), hdr.slice(0, 80));
  }
  writeFileSync(new URL('data/woa.js', root), `AB.gotWoa(${JSON.stringify(out)});\n`);
}
