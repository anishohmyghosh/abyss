/* Abyss map: the region's height grid as a lit, contoured relief. The overlay projects through the same matrix, so what
   you draw lands on the ground the synth reads. Redraws only when something changed. */
(function () {
  const AB = window.AB, GW = AB.GW, GH = AB.GH, clamp = AB.clamp, HX = 1.5, HZ = 1;
  // depth ramp, deepest to shallowest in the region. The same stops draw the legend and thumbnails.
  const RAMP = AB.RAMP = [[0, 3, 10, 20], [.16, 6, 28, 56], [.34, 9, 62, 96], [.52, 18, 112, 132], [.68, 54, 158, 154], [.82, 128, 190, 160], [.92, 205, 186, 128], [1, 226, 158, 92]];
  const LAND = [74, 78, 74];
  AB.ramp = t => { t = clamp(t); let i = 1; while (i < RAMP.length - 1 && RAMP[i][0] < t) i++; const a = RAMP[i - 1], b = RAMP[i], f = (t - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * f); };

  const VS = `#version 300 es
  precision highp float; precision highp sampler2D; uniform sampler2D H; uniform mat4 M; uniform float ky, mid; layout(location=0) in float id; out vec2 uv; out float h;
  void main(){ int i=int(id); ivec2 c=ivec2(i%${GW},i/${GW}); h=texelFetch(H,c,0).r; uv=vec2(c)/vec2(${GW - 1}.,${GH - 1}.); gl_Position=M*vec4((uv.x-.5)*3.,(h-mid)*ky,(uv.y-.5)*2.,1.); }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2D; uniform sampler2D H, R; uniform float ky, lo, hi, step_; uniform vec3 bg; in vec2 uv; in float h; out vec4 o;
  vec2 tx(ivec2 c){ return texelFetch(H,clamp(c,ivec2(0),ivec2(${GW - 1},${GH - 1})),0).rg; }
  vec2 at(vec2 p){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); return mix(mix(tx(i),tx(i+ivec2(1,0)),f.x),mix(tx(i+ivec2(0,1)),tx(i+ivec2(1,1)),f.x),f.y); }
  float line(float v,float w){ float d=abs(fract(v-.5)-.5)/max(fwidth(v),1e-5); return 1.-smoothstep(w-.5,w+.5,d); }
  void main(){
    vec2 p=uv*vec2(${GW - 1}.,${GH - 1}.); vec2 q=at(p); float z=q.r, e=1.;
    float dx=at(p+vec2(e,0)).r-at(p-vec2(e,0)).r, dy=at(p+vec2(0,e)).r-at(p-vec2(0,e)).r;
    float s=${((GW - 1) / (2 * HX)).toFixed(3)}*ky/2.; vec3 n=normalize(vec3(-dx*s,1.,-dy*s));
    float sun=max(0.,dot(n,normalize(vec3(-.62,.62,-.48)))), fill=max(0.,dot(n,normalize(vec3(.7,.5,.35))));
    float cav=clamp((z-q.g)*ky*9.,-1.,1.);                              // height against a blurred copy: ridges lift, gullies sink
    float lim=min(hi,0.), t=clamp((z-lo)/max(1.,lim-lo),0.,1.);
    vec3 c=texture(R,vec2(t,.5)).rgb; if(z>0.) c=vec3(${LAND.map(v => (v / 255).toFixed(3))});
    float lit=.2+1.0*sun+.22*fill; c*=lit*(1.+.5*cav);
    c+=vec3(.05,.3,.34)*pow(max(0.,cav),1.4)*.5;
    float far=smoothstep(.6,2.2,fwidth(z/step_));
    c=mix(c,c*1.45+vec3(.02,.09,.1),line(z/step_,.35)*.42*(1.-far)); c=mix(c,c*1.5+vec3(.04,.13,.14),line(z/(step_*5.),.7)*.6);
    if(hi>0.&&lo<0.) c=mix(c,vec3(.86,.91,.93),line(z/20000.,.6)*.8);   // the shoreline
    vec2 b=min(uv,1.-uv); float edge=smoothstep(0.,.035,min(b.x*1.5,b.y)); o=vec4(mix(bg,c,edge),1.);
  }`;

  AB.Map = function (gl_, ov) {
    const gl = gl_.getContext('webgl2', { antialias: true, alpha: false }); if (!gl) throw new Error('This browser has no WebGL2, so the map cannot draw.');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const U = n => gl.getUniformLocation(pr, n), ids = Float32Array.from({ length: GW * GH }, (_, i) => i), ix = new Uint32Array((GW - 1) * (GH - 1) * 6); let k = 0;
    for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW - 1; x++) { const a = y * GW + x; ix.set([a, a + GW, a + 1, a + 1, a + GW, a + GW + 1], k); k += 6; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, ids, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.enable(gl.DEPTH_TEST);
    const tex = (unit, f) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); };
    tex(1, gl.LINEAR); const r = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) r.set([...AB.ramp(i / 255), 255], i * 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, r); tex(0, gl.NEAREST);
    gl.uniform1i(U('H'), 0); gl.uniform1i(U('R'), 1);

    const me = { R: null, cam: { yaw: 0, pitch: .8, dist: 2.9, x: 0, z: 0 }, exag: 1, step: 100, dirty: true };
    const START = { ...me.cam }; let M = null, eye = null, axes = null, W = 1, H = 1; const FOV = 2.1;                     // fitted to the width, so the ground fills the frame
    me.set = R => {
      const blur = AB.blur(R.z, 9), d = new Float32Array(GW * GH * 2); for (let i = 0; i < GW * GH; i++) { d[2 * i] = R.z[i]; d[2 * i + 1] = blur[i]; }
      gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, GW, GH, 0, gl.RG, gl.FLOAT, d);
      const unit = 2 * HX / (R.km * 1000), nat = (R.hi - R.lo) * unit; me.exag = Math.round(clamp(.62 / nat, 1, 12)); me.ky = unit * me.exag; me.mid = (R.hi + R.lo) / 2;   // capped, so a plain stays a plain
      me.step = [10, 20, 25, 50, 100, 200, 250, 500].find(s => (R.hi - R.lo) / s < 45) || 500; me.R = R; me.dirty = true;
    };
    me.home = pin => { Object.assign(me.cam, START); if (Array.isArray(pin)) me.cam.z = clamp((pin[1] - .5) * 2, -.26, .26); me.dirty = true; };
    const matrix = () => {
      const c = me.cam, cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
      const f = [-sy * cp, -sp, -cy * cp], rt = [cy, 0, -sy], u = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];   // right x forward
      eye = [c.x - f[0] * c.dist, -f[1] * c.dist, c.z - f[2] * c.dist]; axes = { f, rt, u };
      const sx = FOV, a = sx * W / H, n = .05, F = 20, d = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2], A = -(F + n) / (F - n), B = -2 * F * n / (F - n);
      me.fov = a; M = [];
      for (let i = 0; i < 3; i++) M.push(rt[i] * sx * 1, u[i] * a, f[i] * -A, f[i]); M.push(-d(rt) * sx, -d(u) * a, d(f) * A + B, -d(f)); return M;
    };
    me.project = (u, v) => { const p = [(u - .5) * 2 * HX, (AB.height(me.R, u, v) - me.mid) * me.ky, (v - .5) * 2 * HZ], m = M, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * W, (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * H]; };
    // screen -> ground: march the view ray until it dips under the relief, then bisect
    me.pick = (px, py) => {
      if (!me.R || !M) return null; const { f, rt, u } = axes, X = (px / W * 2 - 1) * W / H / me.fov, Y = (1 - py / H * 2) / me.fov, d = [0, 1, 2].map(i => f[i] + rt[i] * X + u[i] * Y);
      const gap = t => { const x = eye[0] + d[0] * t, y = eye[1] + d[1] * t, z = eye[2] + d[2] * t, U = x / (2 * HX) + .5, V = z / (2 * HZ) + .5; return [y - (AB.height(me.R, U, V) - me.mid) * me.ky, U, V]; };
      let a = 0, b = null; for (let t = .05; t < 9; t += .012) { if (gap(t)[0] < 0) { b = t; break; } a = t; } if (b === null) return null;
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (gap(m)[0] < 0) b = m; else a = m; }
      const g = gap(b); return g[1] < 0 || g[2] < 0 || g[1] > 1 || g[2] > 1 ? null : [g[1], g[2]];
    };
    me.draw = overlay => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = gl_.clientWidth, h = gl_.clientHeight; if (!w || !h) return;
      if (w !== W || h !== H || gl_.width !== Math.round(w * dpr)) { W = w; H = h; for (const c of [gl_, ov]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } me.dirty = true; }
      if (me.dirty && me.R) {
        me.dirty = false; const bg = [4, 12, 18].map(v => v / 255); gl.viewport(0, 0, gl_.width, gl_.height); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(U('M'), false, matrix()); gl.uniform1f(U('ky'), me.ky); gl.uniform1f(U('mid'), me.mid); gl.uniform1f(U('lo'), me.R.lo); gl.uniform1f(U('hi'), me.R.hi); gl.uniform1f(U('step_'), me.step); gl.uniform3f(U('bg'), ...bg);
        gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_INT, 0);
      }
      if (me.R && M) { const g = ov.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); overlay(g, W, H); }
    };
    return me;
  };

  // box blur run twice, clamped edges
  AB.blur = (z, r) => {
    let a = Float32Array.from(z);
    const pass = (src, n, m, at) => { const o = new Float32Array(src.length); for (let j = 0; j < m; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[at(Math.max(0, Math.min(n - 1, i)), j)]; for (let i = 0; i < n; i++) { o[at(i, j)] = s / (2 * r + 1); s += src[at(Math.min(n - 1, i + r + 1), j)] - src[at(Math.max(0, i - r), j)]; } } return o; };
    for (let k = 0; k < 2; k++) { a = pass(a, GW, GH, (i, j) => j * GW + i); a = pass(a, GH, GW, (i, j) => i * GW + j); } return a;
  };
  // flat shaded thumbnail of any height grid
  AB.paintGrid = (cv, z, w, h, lo, hi, top = Math.min(hi, 0)) => {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = Math.min(w - 2, x * w / W | 0), j = Math.min(h - 2, y * h / H | 0), v = z[j * w + i], s = clamp(1 + (v - z[(j + 1) * w + i + 1]) / Math.max(60, (hi - lo) / 14), .45, 1.6);
      const c = v > 0 ? [38, 46, 48] : AB.ramp((v - lo) / Math.max(1, top - lo)).map(q => q * s * .9), k = (y * W + x) * 4; im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255;
    } g.putImageData(im, 0, 0);
  };
})();
