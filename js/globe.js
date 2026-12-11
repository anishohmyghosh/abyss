/* Abyss globe: the whole GEBCO grid on a sphere. Drag to turn, scroll to zoom, click to dive. */
(function () {
  const AB = window.AB, clamp = AB.clamp, RAD = Math.PI / 180;
  const FS = `#version 300 es
  precision highp float; precision highp isampler2D; uniform isampler2D H; uniform sampler2D R; uniform vec2 size, c; uniform float rad, px; out vec4 o; const float PI=3.14159265;
  float h(ivec2 i){ ivec2 s=textureSize(H,0); return float(texelFetch(H,ivec2((i.x%s.x+s.x)%s.x,clamp(i.y,0,s.y-1)),0).r); }
  float at(vec2 p){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); return mix(mix(h(i),h(i+ivec2(1,0)),f.x),mix(h(i+ivec2(0,1)),h(i+ivec2(1,1)),f.x),f.y); }
  void main(){
    vec2 q=(gl_FragCoord.xy-size*.5)/rad; float d=length(q); vec3 bg=vec3(.016,.047,.07), glow=vec3(.12,.42,.5);
    if(d>1.){ o=vec4(bg+glow*.36*exp(-(d-1.)*14.)*step(1.,d),1.); return; }
    float z=sqrt(1.-d*d), la=asin(clamp(z*sin(c.x)+q.y*cos(c.x),-1.,1.)), lo=c.y+atan(q.x,z*cos(c.x)-q.y*sin(c.x));
    vec2 s=vec2(textureSize(H,0)), p=vec2(fract(lo/(2.*PI)+.5)*s.x-.5,(.5-la/PI)*s.y-.5); float v=at(p), e=1.;
    float dx=(at(p+vec2(e,0))-at(p-vec2(e,0)))/max(.25,cos(la)), dy=at(p+vec2(0,e))-at(p-vec2(0,e)); vec3 n=normalize(vec3(-dx/2600.,-dy/2600.,1.));
    float lit=.35+.85*max(0.,dot(n,normalize(vec3(-.55,-.6,.75))));
    vec3 k=texture(R,vec2(clamp((v+7200.)/9000.,0.,1.),.5)).rgb, land=mix(vec3(.11,.145,.15),vec3(.2,.235,.23),clamp(v/3500.,0.,1.)); k=mix(k,land,smoothstep(-20.,20.,v));
    float w=1.-smoothstep(.0,1.4,abs(v)/max(fwidth(v),1.)); k=mix(k*lit,vec3(.5,.75,.78),w*.35);
    vec2 g=abs(fract(vec2(la,lo)/PI*12.-.5)-.5)/fwidth(vec2(la,lo)/PI*12.); if(abs(la)<1.5) k+=glow*.22*(1.-min(1.,min(g.x,g.y)));
    k*=.45+.6*pow(z,.5); k+=glow*pow(1.-z,3.)*.5; o=vec4(mix(k,bg,smoothstep(1.-1.5/rad*px,1.,d)),1.);
  }`;
  AB.Globe = function (cv, ov, on) {
    const gl = cv.getContext('webgl2', { alpha: false }), me = { lat: 11, lon: 142, zoom: 1, dirty: true, hover: null }; let W = 1, H = 1, ready = false, pr, fly = null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, `#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.); }`)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr); const U = n => gl.getUniformLocation(pr, n);
    const tex = (u, f) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); };
    tex(1, gl.LINEAR); const r = new Uint8Array(1024); for (let i = 0; i < 256; i++) r.set([...AB.ramp(i / 255), 255], i * 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, r); gl.uniform1i(U('H'), 0); gl.uniform1i(U('R'), 1);
    me.load = w => { tex(0, gl.NEAREST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16I, w.w, w.h, 0, gl.RED_INTEGER, gl.SHORT, w.z); ready = me.dirty = true; };
    const rad = () => Math.min(W, H) * .45 * me.zoom;
    me.project = (lat, lon) => { const a = lat * RAD, b = (lon - me.lon) * RAD, c = me.lat * RAD, x = Math.cos(a) * Math.sin(b), y = Math.cos(c) * Math.sin(a) - Math.sin(c) * Math.cos(a) * Math.cos(b), z = Math.sin(c) * Math.sin(a) + Math.cos(c) * Math.cos(a) * Math.cos(b); return [W / 2 + x * rad(), H / 2 - y * rad(), z]; };
    me.pick = (px, py) => { const x = (px - W / 2) / rad(), y = (H / 2 - py) / rad(), d = x * x + y * y; if (d > 1) return null; const z = Math.sqrt(1 - d), c = me.lat * RAD; return [Math.asin(clamp(z * Math.sin(c) + y * Math.cos(c), -1, 1)) / RAD, ((me.lon + Math.atan2(x, z * Math.cos(c) - y * Math.sin(c)) / RAD + 540) % 360 + 360) % 360 - 180]; };
    me.setZoom = z => { me.zoom = clamp(z, .9, 12); fly = null; me.dirty = true; };
    me.flyTo = (lat, lon, zoom = me.zoom) => { const d = ((lon - me.lon + 540) % 360 + 360) % 360 - 180; if (matchMedia('(prefers-reduced-motion:reduce)').matches) { Object.assign(me, { lat, lon, zoom, dirty: true }); return; } fly = { t: performance.now(), a: [me.lat, me.lon, me.zoom], b: [lat, me.lon + d, zoom] }; };
    me.draw = overlay => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || !ready) return;
      if (w !== W || h !== H || cv.width !== Math.round(w * dpr)) { W = w; H = h; for (const c of [cv, ov]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } me.dirty = true; }
      if (fly) { const t = clamp((performance.now() - fly.t) / 900), e = 1 - Math.pow(1 - t, 3); [me.lat, me.lon, me.zoom] = fly.a.map((v, i) => v + (fly.b[i] - v) * e); if (t >= 1) fly = null; me.dirty = true; }
      if (!me.dirty) return; me.dirty = false; gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U('size'), cv.width, cv.height); gl.uniform2f(U('c'), me.lat * RAD, me.lon * RAD); gl.uniform1f(U('rad'), rad() * dpr); gl.uniform1f(U('px'), dpr); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const g = ov.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); overlay(g, W, H);
    };
    let grab = null; const pos = e => { const b = ov.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    ov.addEventListener('pointerdown', e => { ov.setPointerCapture(e.pointerId); grab = { p: pos(e), moved: 0 }; fly = null; });
    ov.addEventListener('pointermove', e => { const p = pos(e); if (!grab) { on.hover(p); return; } const dx = p[0] - grab.p[0], dy = p[1] - grab.p[1]; grab.p = p; grab.moved += Math.abs(dx) + Math.abs(dy); if (grab.moved < 5) return; const k = 1 / rad() / RAD; me.lon -= dx * k / Math.max(.3, Math.cos(me.lat * RAD)); me.lon = ((me.lon + 540) % 360 + 360) % 360 - 180; me.lat = clamp(me.lat + dy * k, -85, 85); me.dirty = true; });
    ov.addEventListener('pointerup', () => { const g = grab; grab = null; if (g && g.moved < 5) on.click(g.p); }); ov.addEventListener('pointercancel', () => { grab = null; });
    ov.addEventListener('wheel', e => { e.preventDefault(); me.setZoom(me.zoom * Math.exp(-e.deltaY * .0016)); }, { passive: false });
    ov.addEventListener('keydown', e => { const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (d) { e.preventDefault(); me.lat = clamp(me.lat + d[0] * 6 / me.zoom, -85, 85); me.lon += d[1] * 6 / me.zoom; me.dirty = true; } else if (e.key === '+' || e.key === '=') me.setZoom(me.zoom * 1.3); else if (e.key === '-') me.setZoom(me.zoom / 1.3); else if (e.key === 'Enter') on.click([W / 2, H / 2]); });
    return me;
  };
})();
