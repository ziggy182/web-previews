import * as THREE from 'three';
import { OrbitControls } from './three/addons/OrbitControls.js';
import { Sky } from './three/addons/Sky.js';
import { Water } from './three/addons/Water.js';
import { mergeGeometries, mergeVertices } from './three/addons/BufferGeometryUtils.js';
import { EffectComposer } from './three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './three/addons/postprocessing/OutputPass.js';
import { UI, ZONES, recommend } from './content.js';

const Q = new URLSearchParams(location.search);
const MOBILE = matchMedia('(max-width:760px)').matches;
const bar = document.getElementById('bar');
const prog = p => bar.style.setProperty('--p', p);

// ---------- utils ----------
let SEED = 7;
const rnd = () => (SEED = (SEED * 16807) % 2147483647, (SEED - 1) / 2147483646);
const rr = (a, b) => a + (b - a) * rnd();
const fract = x => x - Math.floor(x);
const h3 = (x, y, z) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => h3(xi + i, yi + j, zi + k);
  return L(L(L(c(0,0,0), c(1,0,0), u), L(c(0,1,0), c(1,1,0), u), v), L(L(c(0,0,1), c(1,0,1), u), L(c(0,1,1), c(1,1,1), u), v), w);
}
function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function grain(g, w, h, n, a, light = '255,255,255', dark = '0,0,0') {
  for (let i = 0; i < n; i++) {
    g.fillStyle = 'rgba(' + (rnd() > .5 ? light : dark) + ',' + (rnd() * a).toFixed(3) + ')';
    const s = rnd() * 3 + 1; g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

// ---------- renderer / scene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const MAXANISO = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd8c4a4, 0.0011);
const camera = new THREE.PerspectiveCamera(MOBILE ? 52 : 38, innerWidth / innerHeight, 0.5, 9000);
camera.position.set(420, 260, 520);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.maxPolarAngle = 1.42; controls.minDistance = 14; controls.maxDistance = 760;
controls.target.set(10, 0, -15);
controls.autoRotateSpeed = 0.35;

// sky + env
const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
const envScene = new THREE.Scene(); const skyEnv = new Sky(); skyEnv.scale.setScalar(4500); envScene.add(skyEnv);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
const sun = new THREE.DirectionalLight(0xffd6a8, 3);
sun.castShadow = true;
const S = MOBILE ? 1024 : 2048;
sun.shadow.mapSize.set(S, S);
Object.assign(sun.shadow.camera, { left: -175, right: 175, top: 175, bottom: -175, near: 10, far: 1100 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.5;
sun.target.position.set(25, 0, -10);
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xc9dcef, 0x5d5236, 0.9); scene.add(hemi);
const sunDir = new THREE.Vector3();

// ---------- materials ----------
const plasterTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#efebe3'; g.fillRect(0, 0, w, h); grain(g, w, h, 2600, .06); }, { repeat: true });
const plasterMat = new THREE.MeshStandardMaterial({ map: plasterTex, color: 0xffffff, roughness: .93 });

const roofTex = (() => {
  const W = 256, H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = W; b.height = H; const gb = b.getContext('2d');
  gb.fillStyle = '#000'; gb.fillRect(0, 0, W, H);
  const rows = 8, rh = H / rows, cols = 9, cw = W / cols;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols + 1; k++) {
    const x = k * cw - (r % 2) * cw / 2, y = r * rh;
    const l = 47 + rnd() * 9, s = 62 + rnd() * 12, hue = 15 + rnd() * 6 + (rnd() < .08 ? -5 : 0);
    const grd = g.createLinearGradient(x, 0, x + cw, 0);
    grd.addColorStop(0, 'hsl(' + hue + ',' + s + '%,' + (l - 7) + '%)'); grd.addColorStop(.5, 'hsl(' + hue + ',' + s + '%,' + l + '%)'); grd.addColorStop(1, 'hsl(' + hue + ',' + s + '%,' + (l - 9) + '%)');
    g.fillStyle = grd; g.fillRect(x + 1, y, cw - 2, rh);
    const sh = g.createLinearGradient(0, y, 0, y + rh); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(.82, 'rgba(0,0,0,.05)'); sh.addColorStop(1, 'rgba(30,8,0,.42)');
    g.fillStyle = sh; g.fillRect(x + 1, y, cw - 2, rh);
    const gg = gb.createLinearGradient(0, y, 0, y + rh); gg.addColorStop(0, '#333'); gg.addColorStop(.85, '#ddd'); gg.addColorStop(1, '#111');
    gb.fillStyle = gg; gb.fillRect(x + 1, y, cw - 2, rh);
  }
  for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(' + (rnd() > .5 ? '70,72,40' : '30,20,10') + ',' + (rnd() * .12).toFixed(3) + ')'; g.beginPath(); g.arc(rnd() * W, rnd() * H, rnd() * 6 + 1, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANISO;
  const tb = new THREE.CanvasTexture(b); tb.wrapS = tb.wrapT = THREE.RepeatWrapping;
  return { t, tb };
})();
const roofMat = new THREE.MeshStandardMaterial({ map: roofTex.t, bumpMap: roofTex.tb, bumpScale: 2.2, roughness: .78, side: THREE.DoubleSide });
const roofDark = new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: .7, metalness: .1 });
const corniceMat = new THREE.MeshStandardMaterial({ color: 0xf3f0ea, roughness: .85 });
const capMat = new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: .8 });
const winMats = [];

// facade generator (canvas: albedo + roughness + emissive)
const PPM = MOBILE ? 18 : 24;
function facade(o) {
  const W = Math.max(32, Math.round(o.w * PPM)), H = Math.max(32, Math.round(o.h * PPM));
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [ce, ge] = mk(), [cr, gr] = mk();
  const Y = m => H - m * PPM, X = m => m * PPM;
  const base = o.color || '#efebe3';
  g.fillStyle = base; g.fillRect(0, 0, W, H); grain(g, W, H, W * H / 140, .025);
  // soft weathering near ground and under the eave
  let grd = g.createLinearGradient(0, Y(2.4), 0, H); grd.addColorStop(0, 'rgba(120,110,90,0)'); grd.addColorStop(1, 'rgba(120,110,90,.18)'); g.fillStyle = grd; g.fillRect(0, Y(2.4), W, H);
  grd = g.createLinearGradient(0, 0, 0, X(.9)); grd.addColorStop(0, 'rgba(60,50,40,.32)'); grd.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = grd; g.fillRect(0, 0, W, X(.9));
  gr.fillStyle = '#ececec'; gr.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const pl = o.plinth ?? .7;
  if (pl > 0) { g.fillStyle = o.plinthColor || '#a8a49b'; g.fillRect(0, Y(pl), W, X(pl)); grain(g, W, X(pl), 400, .1); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Y(pl), W, 2); }
  if (o.timber) { // bindingsværk
    g.strokeStyle = '#2e2520'; g.lineWidth = X(.2);
    const step = 1.6, top = o.h - .15; const rails = [pl + .1, (pl + top) / 2, top];
    rails.forEach(y => { g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); g.stroke(); });
    for (let x = .1; x < o.w; x += step) { g.beginPath(); g.moveTo(X(x), Y(pl)); g.lineTo(X(x), Y(top)); g.stroke(); }
    for (let x = .1; x + step < o.w; x += step * 4) { g.beginPath(); g.moveTo(X(x), Y(rails[1])); g.lineTo(X(x + step), Y(rails[0])); g.stroke(); }
  }
  const fl = o.floors ?? 2, margin = o.margin ?? 1.3, bays = o.bays;
  const fh = (o.h - pl - .4) / fl, bw = (o.w - 2 * margin) / bays;
  const ww = o.winW ?? Math.min(1.2, bw * .5), wh0 = o.winH ?? Math.min(2.0, fh * .58);
  for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) {
    const cx = margin + bw * (b + .5);
    if (o.skip && o.skip(f, b)) continue;
    const isDoor = f === 0 && o.door != null && (Array.isArray(o.door) ? o.door.includes(b) : o.door === b);
    if (isDoor) {
      const dw = o.doorW ?? 1.7, dh = Math.min(fh * .95, o.doorH ?? 2.9);
      const x0 = X(cx - dw / 2), y0 = Y(pl + dh);
      if (o.barn) { // large timber barn door
        g.fillStyle = '#5a3b2a'; g.fillRect(x0, y0, X(dw), X(dh));
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let k = 1; k < 10; k++) { g.beginPath(); g.moveTo(x0 + X(dw) * k / 10, y0); g.lineTo(x0 + X(dw) * k / 10, y0 + X(dh)); g.stroke(); }
        g.strokeStyle = '#3b271b'; g.lineWidth = X(.14); g.beginPath(); g.moveTo(x0, y0 + X(dh)); g.lineTo(x0 + X(dw / 2), y0); g.moveTo(x0 + X(dw), y0 + X(dh)); g.lineTo(x0 + X(dw / 2), y0); g.stroke();
        if (o.arch) { g.fillStyle = base; g.beginPath(); g.moveTo(x0 - 2, y0 - 2); g.lineTo(x0 + X(dw) + 2, y0 - 2); g.lineTo(x0 + X(dw) + 2, y0 + X(.9)); g.ellipse(x0 + X(dw / 2), y0 + X(.9), X(dw / 2), X(.9), 0, 0, Math.PI, true); g.closePath(); g.fill(); }
      } else {
        g.fillStyle = '#f6f4ee'; g.fillRect(x0 - X(.15), y0 - X(.15), X(dw + .3), X(dh + .15));
        g.fillStyle = o.doorColor || '#38473c'; g.fillRect(x0, y0 + X(.65), X(dw), X(dh - .65));
        g.fillStyle = '#2b3a3f'; g.fillRect(x0, y0, X(dw), X(.55));
        ge.fillStyle = '#ffb25a'; ge.fillRect(x0, y0, X(dw), X(.55));
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2; g.strokeRect(x0 + X(.12), y0 + X(.8), X(dw / 2 - .18), X(dh - 1)); g.strokeRect(x0 + X(dw / 2 + .06), y0 + X(.8), X(dw / 2 - .18), X(dh - 1));
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0, y0 + X(.65), X(.08), X(dh - .65));
      }
      continue;
    }
    const wh = f === fl - 1 && fl > 1 ? wh0 * .92 : wh0;
    const cy = pl + fh * f + fh * .53;
    const x0 = X(cx - ww / 2), y0 = Y(cy + wh / 2), pw = X(ww), ph = X(wh), fr = X(.09);
    g.fillStyle = '#fbfaf6'; g.fillRect(x0 - fr, y0 - fr, pw + 2 * fr, ph + 2 * fr);
    const gl = g.createLinearGradient(0, y0, 0, y0 + ph); gl.addColorStop(0, '#7d8e98'); gl.addColorStop(.45, '#38464d'); gl.addColorStop(1, '#222b2f');
    g.fillStyle = gl; g.fillRect(x0, y0, pw, ph);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0, y0, pw, X(.12)); g.fillRect(x0, y0, X(.08), ph);
    gr.fillStyle = '#1a1a1a'; gr.fillRect(x0, y0, pw, ph);
    const lit = rnd() < (o.lit ?? .72); if (lit) { const k = .55 + rnd() * .45; ge.fillStyle = 'rgba(255,' + Math.round(150 + 40 * k) + ',' + Math.round(70 + 30 * k) + ',' + k + ')'; ge.fillRect(x0, y0, pw, ph); }
    g.fillStyle = '#f4f2ec'; const bar = Math.max(1, X(.055));
    g.fillRect(x0 + pw / 2 - bar / 2, y0, bar, ph);
    const rows = o.panes ?? 3; for (let k = 1; k < rows; k++) g.fillRect(x0, y0 + ph * k / rows - bar / 2, pw, bar);
    ge.fillStyle = 'rgba(0,0,0,.6)'; ge.fillRect(x0 + pw / 2 - bar / 2, y0, bar, ph); for (let k = 1; k < rows; k++) ge.fillRect(x0, y0 + ph * k / rows - bar / 2, pw, bar);
    g.fillStyle = '#dcd8cf'; g.fillRect(x0 - fr * 1.6, y0 + ph + fr, pw + fr * 3.2, X(.1));
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x0 - fr * 1.6, y0 + ph + fr + X(.1), pw + fr * 3.2, X(.12));
  }
  if (o.text) { g.fillStyle = '#4a4741'; g.font = '600 ' + X(.42) + 'px Georgia, serif'; g.textAlign = 'center'; o.text.forEach(([s, x, y]) => g.fillText(s, X(x), Y(y))); }
  if (o.after) o.after(g, X, Y);
  const tx = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAXANISO; return t; };
  const m = new THREE.MeshStandardMaterial({ map: tx(c, true), roughnessMap: tx(cr, false), roughness: 1, metalness: 0, emissiveMap: tx(ce, true), emissive: 0xffc187, emissiveIntensity: 0 });
  winMats.push(m);
  return m;
}

// ---------- geometry builders ----------
function roofGeo(L, W, h, ov = .55, hip = true) { // ridge along X, eave at y=0
  const a = L / 2 + ov, b = W / 2 + ov, r = hip ? Math.max(.01, a - b * .95) : a;
  const P = { sw: [-a, 0, b], se: [a, 0, b], ne: [a, 0, -b], nw: [-a, 0, -b], rw: [-r, h, 0], re: [r, h, 0] };
  const faces = [[P.sw, P.se, P.re, P.rw], [P.ne, P.nw, P.rw, P.re]];
  if (hip) faces.push([P.se, P.ne, P.re], [P.nw, P.sw, P.rw]);
  const pos = [], uv = [], T = 2;
  for (const f of faces) {
    const v0 = new THREE.Vector3(...f[0]), v1 = new THREE.Vector3(...f[1]);
    const e = v1.clone().sub(v0).normalize();
    const apex = new THREE.Vector3(...f[f.length - 1 === 3 ? 2 : 2]);
    const s = apex.clone().sub(v0); s.sub(e.clone().multiplyScalar(s.dot(e))).normalize();
    const tri = f.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
    for (const t of tri) for (const i of t) { const p = new THREE.Vector3(...f[i]); pos.push(p.x, p.y, p.z); const d = p.clone().sub(v0); uv.push(d.dot(e) / T, d.dot(s) / T); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
function gableGeo(W, h) { // triangle in XY, base on y=0, centered
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-W / 2, 0, 0, W / 2, 0, 0, 0, h, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2));
  g.computeVertexNormals(); return g;
}
const root = new THREE.Group(); scene.add(root);
function add(mesh, cast = true, recv = true) { mesh.castShadow = cast; mesh.receiveShadow = recv; root.add(mesh); return mesh; }
const blank = facadeBlank();
function facadeBlank() { return plasterMat; }

// generic building: box body + facades + roof (+gables)
function building(o) {
  const grp = new THREE.Group();
  const { L, W, eave } = o; // L along local X
  const fx = o.front || {}, bk = o.back || fx, ends = o.ends || { bays: Math.max(1, Math.round(W / 4)), door: null };
  const m = [
    o.noEndE ? plasterMat : facade({ w: W, h: eave, ...ends, ...(o.endE || {}), color: o.color, timber: o.timber, lit: o.lit }),
    o.noEndW ? plasterMat : facade({ w: W, h: eave, ...ends, ...(o.endW || {}), color: o.color, timber: o.timber, lit: o.lit }),
    plasterMat, plasterMat,
    facade({ w: L, h: eave, bays: Math.round(L / 3.4), ...fx, color: o.color, timber: o.timber, lit: o.lit }),
    facade({ w: L, h: eave, bays: Math.round(L / 3.4), ...bk, color: o.color, timber: o.timber, lit: o.lit }),
  ];
  const body = new THREE.Mesh(new THREE.BoxGeometry(L, eave, W), m); body.position.y = eave / 2; body.castShadow = body.receiveShadow = true; grp.add(body);
  const corn = new THREE.Mesh(new THREE.BoxGeometry(L + .32, .38, W + .32), corniceMat); corn.position.y = eave - .12; corn.castShadow = true; grp.add(corn);
  const roof = new THREE.Mesh(roofGeo(L + (o.roofExt || 0), W, o.roofH, .55, o.hip !== false), roofMat); roof.position.set((o.roofShift || 0), eave + .05, 0); roof.castShadow = roof.receiveShadow = true; grp.add(roof);
  if (o.hip === false) {
    for (const sgn of (o.gables || [1, -1])) {
      const gm = o.gableMat ? o.gableMat(sgn) : plasterMat;
      const ga = new THREE.Mesh(gableGeo(W + .2, o.roofH * (W + .2) / (W + 1.1)), gm);
      ga.position.set(sgn * L / 2, eave + .05, 0); ga.rotation.y = sgn * Math.PI / 2; ga.castShadow = true; ga.receiveShadow = true; grp.add(ga);
    }
  }
  (o.chimneys || []).forEach(cx => {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(.9, 2.2, 1.3), plasterMat); ch.position.set(cx, eave + o.roofH - .2, 0); ch.castShadow = true; grp.add(ch);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, .22, 1.5), capMat); cap.position.set(cx, eave + o.roofH + .95, 0); grp.add(cap);
  });
  grp.position.set(o.x, 0, o.z); grp.rotation.y = o.rot || 0;
  root.add(grp); return grp;
}

// ---------- terrain ----------
const MOAT_IN = [-34, -34, 34, 34], MOAT_OUT = [-46, -46, 46, 46];
const POND = { cx: -10, cz: -84, rx: 40, rz: 9 };
function rrect([x0, z0, x1, z1], r, n = 6) {
  const pts = [], cs = [[x1 - r, z1 - r, 0], [x1 - r, z0 + r, -Math.PI / 2], [x0 + r, z0 + r, Math.PI], [x0 + r, z1 - r, Math.PI / 2]];
  for (const [cx, cz, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 - i / n * Math.PI / 2; pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cz + Math.sin(a) * r)); }
  return pts; // (x,z)
}
function ellipse({ cx, cz, rx, rz }, n = 64, wob = 0) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const k = 1 + wob * Math.sin(a * 3 + 1) * .5; p.push(new THREE.Vector2(cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k)); } return p; }
const toShape = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)));
const toPath = pts => new THREE.Path(pts.map(p => new THREE.Vector2(p.x, -p.y)));
const moatIn = rrect(MOAT_IN, 4), moatOut = rrect(MOAT_OUT, 9), pond = ellipse(POND, 72, .18);

const GROUND_GLSL = /* glsl */`
varying vec3 vWP;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=.5;} return s; }
vec3 groundCol(vec3 w){
  vec2 p=w.xz;
  float n=fbm(p*0.07), n2=fbm(p*0.7);
  vec3 lawn=mix(vec3(0.115,0.19,0.05), vec3(0.24,0.31,0.085), n)*(0.88+0.24*n2);
  float isl = step(abs(p.x),34.)*step(abs(p.y),34.);
  float park = (1.-isl)*step(length((p-vec2(-10.,-70.))/vec2(85.,60.)),1.);
  float stripe = step(0.5, fract(p.x/5.0));
  lawn *= 1.0 + 0.07*(stripe-0.5)*(isl+park*.6);
  vec2 q = p + vec2(fbm(p*0.004), fbm(p*0.004+7.))*140.;
  vec2 sz=vec2(170.,115.);
  vec2 cell=floor(q/sz); float h=h21(cell);
  vec3 fc = h<.22? vec3(.52,.40,.17) : h<.45? vec3(.33,.38,.12) : h<.66? vec3(.17,.26,.07) : h<.84? vec3(.58,.48,.25): vec3(.30,.21,.13);
  float dir = h21(cell+3.)>.5?q.x:q.y;
  fc *= 0.9+0.1*sin(dir*1.7);
  fc *= 0.82+0.34*fbm(p*0.04);
  vec2 cf = fract(q/sz); float edge = min(min(cf.x,1.-cf.x)*sz.x, min(cf.y,1.-cf.y)*sz.y);
  fc = mix(vec3(.10,.15,.05), fc, smoothstep(2.,6.,edge));
  float r=length((p - vec2(-10.,-20.))*vec2(1.,.85));
  vec3 col = mix(lawn, fc, smoothstep(290.,420.,r));
  float fA = smoothstep(-70.,-90.,p.x)*smoothstep(-440.,-420.,p.x)*smoothstep(-430.,-410.,p.y)*smoothstep(180.,160.,p.y);
  float fB = smoothstep(-140.,-160.,p.y)*smoothstep(-440.,-420.,p.y)*smoothstep(-90.,-70.,p.x)*smoothstep(310.,290.,p.x);
  float forest = clamp(fA+fB,0.,1.) * smoothstep(.25,.6,fbm(p*.05)+.35);
  vec3 floorC = mix(vec3(.12,.11,.05), vec3(.22,.2,.1), fbm(p*.3)) * (0.85+0.3*n2);
  return mix(col, floorC, forest*.8);
}`;
const groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .96 });
groundMat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GROUND_GLSL).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = groundCol(vWP);');
};
{
  const outer = new THREE.Shape([new THREE.Vector2(-3000, -3000), new THREE.Vector2(3000, -3000), new THREE.Vector2(3000, 3000), new THREE.Vector2(-3000, 3000)]);
  outer.holes.push(toPath(moatOut), toPath(pond));
  const g = new THREE.ShapeGeometry(outer); g.rotateX(-Math.PI / 2);
  add(new THREE.Mesh(g, groundMat), false, true);
  const ig = new THREE.ShapeGeometry(toShape(moatIn)); ig.rotateX(-Math.PI / 2);
  add(new THREE.Mesh(ig, groundMat), false, true);
  // banks
  const bankMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const bank = (pts, inward) => {
    const pos = [], col = [], n = pts.length;
    const cx = pts.reduce((s, p) => s + p.x, 0) / n, cz = pts.reduce((s, p) => s + p.y, 0) / n;
    const top = [], bot = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], p = pts[i];
      let nx = -(b.y - a.y), nz = b.x - a.x; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
      const toC = (cx - p.x) * nx + (cz - p.y) * nz; if ((toC > 0) !== inward) { nx = -nx; nz = -nz; }
      top.push([p.x, .02, p.y]); bot.push([p.x + nx * 1.8, -2.1, p.y + nz * 1.8]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; const q = [top[i], top[j], bot[j], top[i], bot[j], bot[i]];
      q.forEach((v, k) => { pos.push(...v); const t = v[1] > -1 ? 1 : 0; const r = .8 + .2 * rnd(); col.push((t ? .16 : .1) * r, (t ? .22 : .11) * r, (t ? .07 : .06) * r); });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    add(new THREE.Mesh(g, bankMat), false, true);
  };
  bank(moatOut, true); bank(moatIn, false); bank(pond, true);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(260, 300), new THREE.MeshStandardMaterial({ color: 0x14180f, roughness: 1 })); bed.rotation.x = -Math.PI / 2; bed.position.set(-5, -2.1, -40); root.add(bed);
}
// water
const waterNormals = new THREE.TextureLoader().load('./assets/waternormals.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const ring = toShape(moatOut); ring.holes.push(toPath(moatIn));
const water = new Water(new THREE.ShapeGeometry([ring, toShape(pond)]), {
  textureWidth: MOBILE ? 512 : 1024, textureHeight: MOBILE ? 512 : 1024, waterNormals, sunDirection: new THREE.Vector3(), sunColor: 0xffe2b8,
  waterColor: 0x0c2219, distortionScale: .7, fog: true,
});
water.rotation.x = -Math.PI / 2; water.position.y = -.75; water.material.uniforms.size.value = 4.5; scene.add(water);

// gravel / paving
const gravelTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#cbb894'; g.fillRect(0, 0, w, h); grain(g, w, h, 9000, .28, '255,246,225', '92,74,48'); }, { repeat: true });
const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: .97, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const cobbleTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6f6a60'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 8; x < w; x += 16) { const l = 52 + rnd() * 18; g.fillStyle = 'hsl(' + (30 + rnd() * 15) + ',8%,' + l + '%)'; g.beginPath(); g.ellipse(x + 8, y + 8, 7, 6.5, rnd(), 0, 7); g.fill(); }
}, { repeat: true });
const cobbleMat = new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
function patch(x0, z0, x1, z1, mat, rep = 6, y = .03) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / rep, uv.getY(i) * (z1 - z0) / rep);
  const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; root.add(m); return m;
}
function strip(pts, w, mat, y = .04) { // path ribbon through xz points
  const pos = [], uv = []; let d = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]; let nx = -(bz - az), nz = bx - ax; const l = Math.hypot(nx, nz); nx *= w / 2 / l; nz *= w / 2 / l;
    const q = [[ax + nx, az + nz, 0, d], [bx + nx, bz + nz, 0, d + l], [bx - nx, bz - nz, 1, d + l], [ax - nx, az - nz, 1, d]];
    [0, 1, 2, 0, 2, 3].forEach(k => { pos.push(q[k][0], y, q[k][1]); uv.push(q[k][2] * w / 5, q[k][3] / 5); }); d += l;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m); return m;
}
patch(-12, -6, 12, 32, gravelMat, 5);          // courtyard
patch(-3.2, 30, 3.2, 50, cobbleMat, 3);         // bridge approach
patch(-22, 49, 22, 68, gravelMat, 6);           // forecourt
patch(-3.5, 68, 3.5, 900, gravelMat, 6);        // linden avenue road
strip([[20, 58], [40, 60], [56, 50], [62, 40]], 6, gravelMat);
patch(80, 8, 132, 36, gravelMat, 7); patch(62, 30, 152, 36, gravelMat, 7); patch(124, -30, 132, 30, gravelMat, 6);  // farmyard
patch(-15, -33, 15, -19, cobbleMat, 3);         // garden terrace
{ const pts = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2; pts.push([POND.cx + Math.cos(a) * (POND.rx + 9), POND.cz + Math.sin(a) * (POND.rz + 8)]); } strip(pts, 2.4, gravelMat); }
strip([[-52, -60], [-70, -40], [-95, -30], [-112, -28]], 2.6, gravelMat);

// ---------- the manor (Hovedbygningen) ----------
prog(.25);
const CW = 44, CD = 12, CE = 9.2, WW = 10, WL = 30, WE = 8.2;
// centre wing (midterhuset)
building({ x: 0, z: -12, L: CW, W: CD, eave: CE, roofH: 6.4, front: { bays: 13, door: 6, margin: 1.6 }, back: { bays: 13, door: 6, margin: 1.6 }, ends: { bays: 3 }, chimneys: [-15, -6, 6, 15] });
// frontispiece with segmental pediment (courtyard side)
{
  const fm = facade({ w: 10, h: CE, bays: 3, door: 1, margin: 1.2, doorW: 1.8, doorH: 3.1 });
  const fr = new THREE.Mesh(new THREE.BoxGeometry(10, CE, .6), [plasterMat, plasterMat, plasterMat, plasterMat, fm, plasterMat]);
  fr.position.set(0, CE / 2, -6 + .3); add(fr);
  const sh = new THREE.Shape(); const hw = 5.25, yb = 2.0, sag = 1.5, R = (hw * hw + sag * sag) / (2 * sag), yc = yb + sag - R;
  const a0 = Math.atan2(yb - yc, hw);
  sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(hw, yb); sh.absarc(0, yc, R, a0, Math.PI - a0, false); sh.lineTo(-hw, 0);
  const pg = new THREE.ExtrudeGeometry(sh, { depth: 3.6, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2, curveSegments: 40 });
  const ped = new THREE.Mesh(pg, plasterMat); ped.position.set(0, CE - .1, -9.0); add(ped);
  const rim = new THREE.Shape(); rim.absarc(0, yc, R + .28, a0 - .012, Math.PI - a0 + .012, false); rim.absarc(0, yc, R - .02, Math.PI - a0, a0, true);
  const rimM = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, { depth: 3.75, bevelEnabled: false, curveSegments: 40 }), new THREE.MeshStandardMaterial({ color: 0x8e8b85, roughness: .6, metalness: .25 }));
  rimM.position.set(0, CE - .1, -9.05); add(rimM);
  const ocu = new THREE.Mesh(new THREE.CircleGeometry(.55, 32), new THREE.MeshStandardMaterial({ color: 0x232a2c, roughness: .2, emissive: 0xffb46a, emissiveIntensity: 0 })); winMats.push(ocu.material);
  ocu.position.set(0, CE - .1 + 2.05, -5.3); root.add(ocu);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(.62, .09, 8, 32), corniceMat); ring2.position.copy(ocu.position); root.add(ring2);
  // stone stairs
  for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(4.2 - i * .35, .17, 1.9 - i * .4), new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: .85 })); st.position.set(0, .085 + i * .17, -6 + 1.2 - i * .2); add(st); }
}
// side wings with dated gables (AD SN 1840 / 1838)
const gableTex = (year) => (sgn) => sgn > 0 ? facade({ w: WW + .2, h: 5.2, bays: 2, floors: 1, plinth: 0, margin: 2.6, winW: .75, winH: 1.1, panes: 2, color: '#efebe3', text: [['AD SN', (WW + .2) / 2, 2.3], [year, (WW + .2) / 2, 1.75]], skip: () => false, after: () => {} }) : plasterMat;
for (const sgn of [-1, 1]) {
  const year = sgn < 0 ? '1840' : '1838';
  building({ x: sgn * (CW / 2 - WW / 2), z: -6 + WL / 2, rot: Math.PI / 2, L: WL, W: WW, eave: WE, roofH: 5.4, hip: false, roofExt: 7, roofShift: 3.5,
    front: { bays: 9, door: sgn < 0 ? 4 : null }, back: { bays: 9, door: sgn > 0 ? 4 : null },
    ends: { bays: 2, margin: 2.4 }, noEndE: true, gables: [-1], gableMat: () => gableTex(year)(1), chimneys: [-2, 8],
    endW: { bays: 2, margin: 2.4 } });
}
// courtyard lamps + lilacs later; garden balustrade
{
  const balMat = new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: .85 });
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .13, .75, 8), balMat, 60); let k = 0;
  for (let x = -15; x <= 15.01; x += 1.0) { if (Math.abs(x) < 2) continue; posts.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(x, .4, -33)); }
  posts.count = k; posts.castShadow = true; root.add(posts);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(30.4, .14, .36), balMat); rail.position.set(0, .82, -33); add(rail);
}

// ---------- bridge over the moat ----------
function archBridge({ z0, z1, x = 0, width = 6.4, deck = .45, arches = 2, base = -2.4, rise = 1.2, mat = plasterMat, parapet = 1.05, coping = true }) {
  const len = z1 - z0, sh = new THREE.Shape();
  sh.moveTo(0, base); sh.lineTo(len, base); sh.lineTo(len, deck); sh.lineTo(0, deck); sh.lineTo(0, base);
  const span = len * .62 / arches;
  for (let i = 0; i < arches; i++) {
    const c = len * .19 + span * (i + .5), rx = span * .4, ry = rise, ys = deck - .5 - ry, hole = new THREE.Path();
    hole.moveTo(c - rx, base + .1); hole.lineTo(c + rx, base + .1); hole.lineTo(c + rx, ys); hole.absellipse(c, ys, rx, ry, 0, Math.PI, false); hole.lineTo(c - rx, base + .1);
    sh.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: false, curveSegments: 24 });
  const m = new THREE.Mesh(g, mat); m.rotation.y = -Math.PI / 2; m.position.set(x + width / 2, 0, z0); add(m);
  // note: rotation maps shape X -> world +z ... verify
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(.5, parapet, len + .6), mat); wall.position.set(x + s * (width / 2 - .25), deck + parapet / 2, (z0 + z1) / 2); add(wall);
    if (coping) { const cp = new THREE.Mesh(roofGeo(len + .4, .42, .2, .1, false), roofMat); cp.rotation.y = Math.PI / 2; cp.position.set(x + s * (width / 2 - .25), deck + parapet, (z0 + z1) / 2); add(cp); }
  }
  return m;
}
archBridge({ z0: 30.5, z1: 49.5, rise: 1.25 });
const deckB = new THREE.Mesh(new THREE.BoxGeometry(5.4, .1, 19), cobbleMat); deckB.position.set(0, .46, 40); deckB.receiveShadow = true; root.add(deckB);

// ---------- farm buildings (avlsbygninger) ----------
prog(.4);
building({ x: 106, z: -6, L: 52, W: 16, eave: 6.2, roofH: 7.6, timber: true, color: '#f1ede4', front: { bays: 12, floors: 1, door: [3, 8], barn: true, doorW: 4.2, doorH: 4.6, winH: 1.6 }, back: { bays: 12, floors: 1 }, ends: { bays: 3, floors: 1 }, lit: .9 }); // Kviestalden
building({ x: 94, z: 44, L: 38, W: 12.5, eave: 5.6, roofH: 6.2, front: { bays: 9, floors: 1, door: [2, 4, 6], barn: true, arch: true, doorW: 3.4, doorH: 4.1 }, back: { bays: 9, floors: 1 }, ends: { bays: 2, floors: 1 } }); // Vognporten
building({ x: 68, z: -24, rot: Math.PI / 2, L: 34, W: 11, eave: 6.4, roofH: 5.6, front: { bays: 10, door: 5 }, back: { bays: 10 }, ends: { bays: 2 }, chimneys: [-8, 8] }); // Herskabsstalden
building({ x: 138, z: 42, L: 24, W: 10, eave: 6, roofH: 5, front: { bays: 7, door: 3 }, ends: { bays: 2 }, chimneys: [5] }); // Mejeriet
building({ x: 74, z: 24, rot: Math.PI / 2, L: 19, W: 10, eave: 6.4, roofH: 5.4, color: '#ecdcae', front: { bays: 5, door: 2 }, ends: { bays: 2 }, chimneys: [-4, 4] }); // Forvalterboligen
building({ x: 134, z: -38, L: 18, W: 9, eave: 5.6, roofH: 4.8, front: { bays: 5, door: 2 }, ends: { bays: 2 }, chimneys: [0] }); // Fodermesterboligen
// Skovhytten in the forest – tarred timber hut
{
  const timberTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#26221f'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(255,255,255,' + (rnd() * .05) + ')'; g.fillRect(x, 0, 14, h); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x + 14, 0, 2, h); } }, { repeat: true });
  const tm = new THREE.MeshStandardMaterial({ map: timberTex, roughness: .85 });
  const hut = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(20, 4.2, 9), tm); b.position.y = 2.1; b.castShadow = b.receiveShadow = true; hut.add(b);
  const r = new THREE.Mesh(roofGeo(20, 9, 3.6, .9, false), new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: .9, side: THREE.DoubleSide })); r.position.y = 4.2; r.castShadow = true; hut.add(r);
  for (const s of [-1, 1]) { const ga = new THREE.Mesh(gableGeo(9, 3.6 * 9 / 10.8), tm); ga.position.set(s * 10, 4.2, 0); ga.rotation.y = s * Math.PI / 2; hut.add(ga); }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.4), new THREE.MeshStandardMaterial({ color: 0x1d2629, roughness: .1, emissive: 0xffb06a, emissiveIntensity: 0 })); winMats.push(glass.material); glass.position.set(0, 1.9, 4.52); hut.add(glass);
  hut.position.set(-96, 0, -2); hut.rotation.y = .35; root.add(hut);
}

// ---------- trees ----------
prog(.55);
const windU = { value: 0 };
const leafTex = canvasTex(256, 256, (g, w, h) => {
  for (let i = 0; i < 150; i++) {
    const x = 20 + rnd() * (w - 40), y = 20 + rnd() * (h - 40), a = rnd() * 7, s = 7 + rnd() * 9;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'hsl(' + (78 + rnd() * 30) + ',' + (34 + rnd() * 22) + '%,' + (22 + rnd() * 24) + '%)';
    g.beginPath(); g.ellipse(0, 0, s, s * .55, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore();
  }
});
function windPatch(mat, flipFix) {
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = windU;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]);
      #else
      vec3 ip = vec3(0.);
      #endif
      float hh = max(0., position.y-3.);
      transformed.x += sin(uTime*1.2 + ip.x*.21 + position.y*.35 + position.z*.2)*0.035*hh;
      transformed.z += cos(uTime*.9 + ip.z*.19 + position.x*.3)*0.03*hh;`);
    if (flipFix) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
  };
}
const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: .45, side: THREE.DoubleSide, vertexColors: true, roughness: .82 });
windPatch(leafMat, true);
const barkMat = new THREE.MeshStandardMaterial({ color: 0x5a5046, roughness: .95 });
const blobMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }); windPatch(blobMat, false);

function cardCrown({ cy, rx, ry, rz, n, size }) {
  const pos = [], nor = [], uv = [], col = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < n; i++) {
    let d = new THREE.Vector3(rr(-1, 1), rr(-.7, 1), rr(-1, 1)); if (d.lengthSq() < .01) d.set(0, 1, 0); d.normalize();
    const r = Math.pow(rnd(), .3) * (1 + .18 * (noise3(d.x * 2, d.y * 2, d.z * 2) - .5) * 2);
    const c = new THREE.Vector3(d.x * rx * r, cy + d.y * ry * r, d.z * rz * r);
    e.set(rr(0, 6.28), rr(0, 6.28), rr(0, 6.28)); q.setFromEuler(e);
    const s = size * rr(.75, 1.2), shade = (.62 + .38 * (d.y * .5 + .5)) * (.55 + .45 * r) * rr(.85, 1.1);
    const vs = corners.map(([a, b]) => new THREE.Vector3(a * s / 2, b * s / 2, 0).applyQuaternion(q).add(c));
    [0, 1, 2, 0, 2, 3].forEach(k => {
      const v = vs[k]; pos.push(v.x, v.y, v.z);
      const nn = new THREE.Vector3(v.x / rx, (v.y - cy) / ry + .25, v.z / rz).normalize(); nor.push(nn.x, nn.y, nn.z);
      uv.push((corners[k][0] + 1) / 2, (corners[k][1] + 1) / 2); col.push(shade, shade, shade);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const ni = g => g.index ? g.toNonIndexed() : g;
function trunkGeo(h, r, branches, spread) {
  const parts = []; const t = new THREE.CylinderGeometry(r * .55, r, h, 9); t.translate(0, h / 2, 0); parts.push(t);
  for (let i = 0; i < branches; i++) {
    const L = spread * rr(.6, 1), b = new THREE.CylinderGeometry(r * .18, r * .42, L, 6); b.translate(0, L / 2, 0);
    b.rotateZ(rr(.5, 1.0)); b.rotateY(i / branches * 6.28 + rr(-.3, .3)); b.translate(0, h * rr(.75, .95), 0); parts.push(b);
  }
  parts.forEach(p => { p.deleteAttribute('uv'); });
  return mergeGeometries(parts.map(ni));
}
function blobGeo({ cy, rx, ry, lobes, color, trunkH, conifer }) {
  const parts = [];
  if (conifer) {
    for (let i = 0; i < 4; i++) { const c = new THREE.ConeGeometry(rx * (1 - i * .2), ry * .45, 9, 2); c.translate(0, cy - ry * .3 + i * ry * .27, 0); parts.push(c); }
  } else for (let i = 0; i < lobes; i++) {
    const s = new THREE.IcosahedronGeometry(1, 2); const a = i / lobes * 6.28, rad = i === 0 ? 0 : .45;
    s.scale(rx * rr(.62, .8), ry * rr(.6, .78), rx * rr(.62, .8)); s.translate(Math.cos(a) * rx * rad, cy + (i === 0 ? ry * .15 : rr(-.25, .2) * ry), Math.sin(a) * rx * rad); parts.push(s);
  }
  let g = mergeGeometries(parts.map(p => { p.deleteAttribute('uv'); p.deleteAttribute('normal'); return ni(p); }));
  g = mergeVertices(g, .01);
  const p = g.attributes.position, colArr = [];
  const base = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = conifer ? .12 : .55;
    const nd = (noise3(x * .55, y * .55, z * .55) - .5) * k * rx;
    const dir = new THREE.Vector3(x, (y - cy) * .6, z).normalize();
    p.setXYZ(i, x + dir.x * nd, y + dir.y * nd, z + dir.z * nd);
    const sh = (.55 + .5 * THREE.MathUtils.clamp((y - (cy - ry)) / (2 * ry), 0, 1)) * (.85 + .3 * noise3(x * 1.3, y * 1.3, z * 1.3));
    colArr.push(base.r * sh, base.g * sh, base.b * sh);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3)); g.computeVertexNormals();
  const tr = new THREE.CylinderGeometry(.22, .4, trunkH + 1, 6); tr.translate(0, (trunkH + 1) / 2, 0); tr.deleteAttribute('uv');
  const trc = new Float32Array(tr.toNonIndexed().attributes.position.count * 3).fill(.07);
  const trn = tr.toNonIndexed(); trn.setAttribute('color', new THREE.BufferAttribute(trc, 3));
  g = g.toNonIndexed(); g.computeVertexNormals();
  trn.computeVertexNormals();
  return mergeGeometries([g, trn]);
}
const TREE = {
  beech: { cy: 12, rx: 7.5, ry: 6.2, rz: 7.5, n: 340, size: 3.0, trunk: [8.5, .55, 4, 6] },
  oak: { cy: 10, rx: 8.5, ry: 5.6, rz: 8.5, n: 360, size: 3.1, trunk: [7, .65, 5, 7] },
  linden: { cy: 10.5, rx: 3.9, ry: 6.4, rz: 3.9, n: 200, size: 2.4, trunk: [6.5, .4, 3, 4] },
  tall: { cy: 17, rx: 6, ry: 5.2, rz: 6, n: 260, size: 2.8, trunk: [14, .5, 3, 5] },
};
const placements = { beech: [], oak: [], linden: [], tall: [] };
const dec = [], con = [];
const occupied = [];
const free = (x, z, d) => occupied.every(([a, b, r]) => Math.hypot(x - a, z - b) > Math.max(r, d));
const blocked = (x, z) => (Math.abs(x) < 52 && Math.abs(z) < 52) || (x > 54 && x < 158 && z > -52 && z < 70) || (Math.abs(x) < 10 && z > 44) || (((x - POND.cx) / (POND.rx + 8)) ** 2 + ((z - POND.cz) / (POND.rz + 9)) ** 2 < 1) || (x > -24 && x < 24 && z > 46 && z < 70);
const segD = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
const SIGHT = [[0, 104, 0, 40, 9], [-66, -142, -6, -56, 14], [-70, -150, -6, -62, 14], [62, 66, 22, 10, 12], [56, 56, 22, 10, 12], [88, 92, 0, 0, 10]];
const inSight = (x, z) => SIGHT.some(([ax, az, bx, bz, w]) => segD(x, z, ax, az, bx, bz) < w);
function placeTree(kind, x, z, s = rr(.85, 1.2)) { placements[kind].push([x, z, s, rr(0, 6.28)]); occupied.push([x, z, 6 * s]); }
// linden avenue
for (let z = 76; z < 420; z += 13) { placeTree('linden', -8.5, z, rr(.95, 1.08)); placeTree('linden', 8.5, z, rr(.95, 1.08)); }
// big park trees framing the manor
[[-40, 56], [36, 60], [-30, -40], [28, -40], [-58, 18], [-62, -18], [58, -58], [-52, -104], [30, -110], [-75, -95], [16, -128], [-38, -128], [60, -100], [-78, 40], [-24, 86], [24, 92]].filter(([x, z]) => !inSight(x, z)).forEach(([x, z], i) => placeTree(i % 3 === 0 ? 'oak' : 'beech', x, z, rr(.95, 1.25)));
for (let i = 0; i < 400 && placements.beech.length + placements.oak.length < 46; i++) {
  const x = rr(-90, 60), z = rr(-150, 100);
  if (blocked(x, z) || inSight(x, z) || !free(x, z, 13)) continue; placeTree(rnd() < .4 ? 'oak' : 'beech', x, z);
}
// Go High grove
const GOHIGH = new THREE.Vector3(-122, 0, -30);
const ghTrees = [[-108, -18], [-118, -10], [-131, -16], [-136, -30], [-128, -42], [-114, -44], [-104, -33], [-120, -28]];
ghTrees.forEach(([x, z]) => placeTree('tall', x, z, rr(.95, 1.1)));
// forests (cheaper instanced crowns)
const inForest = (x, z) => (x < -78 && x > -430 && z > -420 && z < 170) || (z < -150 && z > -430 && x > -78 && x < 300);
for (let i = 0; i < 9000 && dec.length + con.length < (MOBILE ? 650 : 1000); i++) {
  const x = rr(-430, 300), z = rr(-430, 170);
  if (!inForest(x, z) || Math.hypot(x - GOHIGH.x, z - GOHIGH.z) < 30 || Math.hypot(x + 96, z + 2) < 16) continue;
  if (!free(x, z, 5.2)) continue;
  if (segD(x, z, -82, 14, -118, -26) < 10) continue;
  occupied.push([x, z, 5.2]);
  if (Math.hypot(x + 100, z + 5) < 120) { placements[rnd() < .5 ? 'beech' : 'tall'].push([x, z, rr(.75, 1.05), rr(0, 6.28)]); continue; }
  (noise3(x * .012, 0, z * .012) > .72 ? con : dec).push([x, z, rr(.8, 1.3), rr(0, 6.28)]);
}
const dummy = new THREE.Object3D();
function instance(geo, mat, list, cast = true, colorJitter) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, z, s, r], i) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (colorJitter) m.setColorAt(i, colorJitter(i)); });
  m.castShadow = cast; m.receiveShadow = true; root.add(m); return m;
}
const tint = () => new THREE.Color().setHSL(rr(.2, .27), rr(.25, .45), rr(.36, .52)).multiplyScalar(1.6);
for (const k of Object.keys(TREE)) {
  const T = TREE[k]; if (!placements[k].length) continue;
  instance(cardCrown(T), leafMat, placements[k], true, () => new THREE.Color().setHSL(rr(.19, .26), rr(.35, .6), rr(.42, .58)).multiplyScalar(1.5));
  const core = new THREE.SphereGeometry(1, 12, 9); core.scale(T.rx * .5, T.ry * .5, T.rz * .5); core.translate(0, T.cy, 0);
  instance(core, new THREE.MeshStandardMaterial({ color: 0x2a3f1a, roughness: 1 }), placements[k], false);
  instance(trunkGeo(...T.trunk.slice(0, 2), T.trunk[2], T.trunk[3]).translate(0, 0, 0), barkMat, placements[k], true);
}
instance(blobGeo({ cy: 11, rx: 6, ry: 5.6, lobes: 4, color: 0x3d5a1c, trunkH: 8 }), blobMat, dec, true);
instance(blobGeo({ cy: 11, rx: 3.4, ry: 15, color: 0x1f3518, trunkH: 4, conifer: true }), blobMat, con, true);
// lilac bushes (syren) at the courtyard and bridge, as in the photographs
{
  const lil = []; [[-10, 30], [10, 30], [-6, 51], [6, 51], [-11, 26], [11, 25], [-16, -30], [16, -30], [-28, 8], [27, -8]].forEach(([x, z]) => lil.push([x, z, rr(.8, 1.1), rr(0, 6)]));
  const blossomTex = canvasTex(256, 256, (g, w, h) => {
    for (let k = 0; k < 9; k++) { const cx = 30 + rnd() * 196, cy = 40 + rnd() * 170, L = 26 + rnd() * 26, Wd = 12 + rnd() * 8;
      for (let i = 0; i < 70; i++) { const t = rnd(), x = cx + (rnd() - .5) * Wd * (1 - t), y = cy - t * L; g.fillStyle = 'hsl(' + (270 + rnd() * 25) + ',' + (30 + rnd() * 25) + '%,' + (52 + rnd() * 22) + '%)'; g.beginPath(); g.arc(x, y, 2 + rnd() * 2.2, 0, 7); g.fill(); } }
  });
  const blossomMat = new THREE.MeshStandardMaterial({ map: blossomTex, alphaTest: .4, side: THREE.DoubleSide, vertexColors: true, roughness: .8 }); windPatch(blossomMat, true);
  const green = cardCrown({ cy: 1.7, rx: 2.3, ry: 1.7, rz: 2.3, n: 120, size: 1.3 });
  const bloomG = cardCrown({ cy: 1.9, rx: 2.4, ry: 1.7, rz: 2.4, n: 70, size: 1.25 });
  instance(green, leafMat, lil, true, () => new THREE.Color(.95, 1.05, .8));
  instance(bloomG, blossomMat, lil, false, () => new THREE.Color(1.25, 1.25, 1.25));
  const lc = new THREE.SphereGeometry(1, 10, 8); lc.scale(1.7, 1.2, 1.7); lc.translate(0, 1.5, 0);
  instance(lc, new THREE.MeshStandardMaterial({ color: 0x24341a, roughness: 1 }), lil, false);
  const hedge = []; for (let x = -13; x <= 13; x += 2.2) { if (Math.abs(x) < 3) continue; hedge.push([x, -21, .55, 0]); }
  instance(blobGeo({ cy: .9, rx: 1.4, ry: 1.1, lobes: 2, color: 0x2f4a1b, trunkH: 0 }), blobMat, hedge, true);
}

// ---------- footbridge (den hvide gangbro) over the pond ----------
{
  const span = 2 * POND.rz + 8, z0 = POND.cz - span / 2, rise = 1.8, n = 28;
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(POND.cx, .2 + Math.sin(t * Math.PI) * rise, z0 + t * span)); }
  const deckShape = new THREE.Shape(); deckShape.moveTo(-1.2, 0); deckShape.lineTo(1.2, 0); deckShape.lineTo(1.2, -.25); deckShape.lineTo(-1.2, -.25);
  const curve = new THREE.CatmullRomCurve3(pts);
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: .6 });
  const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(deckShape, { steps: 60, extrudePath: curve, bevelEnabled: false }), white); add(deck);
  for (const s of [-1.1, 1.1]) {
    const rp = pts.map(p => new THREE.Vector3(p.x + s, p.y + 1.05, p.z));
    add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), 60, .07, 6), white));
    const bal = new THREE.InstancedMesh(new THREE.CylinderGeometry(.04, .04, 1.05, 5), white, 60); let k = 0;
    for (let t = 0; t <= 1.0001; t += 1 / 40) { const p = curve.getPoint(t); bal.setMatrixAt(k++, new THREE.Matrix4().makeTranslation(p.x + s, p.y + .52, p.z)); }
    bal.count = k; bal.castShadow = true; root.add(bal);
  }
}
// fountain in the pond
const FOUNT = new THREE.Vector3(POND.cx - 22, -.7, POND.cz + 1);
const fN = 700, fGeo = new THREE.BufferGeometry(), fPos = new Float32Array(fN * 3), fSeed = new Float32Array(fN * 3);
for (let i = 0; i < fN; i++) { fSeed[i * 3] = rnd(); fSeed[i * 3 + 1] = rr(0, 6.28); fSeed[i * 3 + 2] = rr(.7, 1.15); }
fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
const fountain = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xf2f6f8, size: .18, transparent: true, opacity: .75, depthWrite: false }));
fountain.frustumCulled = false; scene.add(fountain);

// ---------- Go High: platforms, rope bridges, zip line ----------
{
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: .9 });
  const rope = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: .9 });
  const netTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#e8e0c8'; g.lineWidth = 3; for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } }, { repeat: true });
  const netMat = new THREE.MeshStandardMaterial({ map: netTex, alphaTest: .3, side: THREE.DoubleSide, roughness: .9 });
  const hs = [7, 9.5, 12, 10, 8, 11, 13.5, 9];
  const plat = ghTrees.map(([x, z], i) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, .25, 16), wood); p.position.set(x, hs[i], z); add(p); return p.position; });
  const link = (a, b, net) => {
    const mid = a.clone().add(b).multiplyScalar(.5); mid.y -= .9;
    const c = new THREE.QuadraticBezierCurve3(a.clone().setY(a.y + .1), mid, b.clone().setY(b.y + .1));
    add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, .06, 5), rope), false);
    const top = new THREE.QuadraticBezierCurve3(a.clone().setY(a.y + 1.3), mid.clone().setY(mid.y + 1.6), b.clone().setY(b.y + 1.3));
    add(new THREE.Mesh(new THREE.TubeGeometry(top, 20, .035, 5), rope), false);
    if (net) {
      const len = a.distanceTo(b), n = new THREE.Mesh(new THREE.PlaneGeometry(len - 3.6, 1.2), netMat);
      n.position.copy(mid).setY(mid.y + .8); n.lookAt(b.x, n.position.y, b.z); n.rotateY(Math.PI / 2); n.material.map.repeat.set((len - 3.6) / 1.2, 1); root.add(n);
    }
  };
  for (let i = 0; i < plat.length - 1; i++) link(plat[i], plat[i + 1], i % 2 === 0);
  link(plat[plat.length - 1], plat[0], true);
  const zip = new THREE.LineCurve3(plat[6].clone().setY(plat[6].y + 2.4), new THREE.Vector3(-80, 1.5, 6));
  add(new THREE.Mesh(new THREE.TubeGeometry(zip, 2, .045, 5), new THREE.MeshStandardMaterial({ color: 0x6d6d6d, metalness: .7, roughness: .4 })), false);
}

// ---------- the six wind turbines (Kragerup Energipark) ----------
const rotors = [];
{
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: .45, metalness: .1 });
  const blade = new THREE.CylinderGeometry(.25, 1.1, 38, 6); blade.translate(0, 19.5, 0); blade.scale(1, 1, .3);
  for (let i = 0; i < 6; i++) {
    const x = -1450 + i * 150 + rr(-20, 20), z = -1050 + i * 40 + rr(-30, 30);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.6, 85, 16), white); tower.position.set(x, 42.5, z); add(tower, true, false);
    const nac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 9), white); nac.position.set(x, 86, z + 1.5); add(nac, true, false);
    const rot = new THREE.Group(); rot.position.set(x, 86, z + 6.3);
    for (let b = 0; b < 3; b++) { const m = new THREE.Mesh(blade, white); m.rotation.z = b * Math.PI * 2 / 3; m.castShadow = true; rot.add(m); }
    rot.add(new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), white)); rot.rotation.z = rnd() * 6; root.add(rot); rotors.push(rot);
  }
}

// ---------- evening lanterns ----------
const lanterns = [];
{
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xffc27a, emissiveIntensity: 0 }); winMats.push(lampMat);
  const post = new THREE.MeshStandardMaterial({ color: 0x232323, roughness: .5, metalness: .6 });
  [[-2.95, 30.6, 1.0], [2.95, 30.6, 1.0], [-2.95, 49.4, 1.0], [2.95, 49.4, 1.0], [-3.2, -5.3, 3.6], [3.2, -5.3, 3.6], [-9.6, -33, .9], [9.6, -33, .9]].forEach(([x, z, h], i) => {
    if (h < 2) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, h + .6, 6), post); p.position.set(x, .45 + (h + .6) / 2, z); root.add(p); }
    const l = new THREE.Mesh(new THREE.BoxGeometry(.38, .52, .38), lampMat); l.position.set(x, h + 1.3, z); root.add(l);
    if (i % 2 === 0 || i >= 4) { const pl = new THREE.PointLight(0xffb36b, 0, 26, 2); pl.position.set(x, h + 1.2, z); scene.add(pl); lanterns.push(pl); }
  });
}

// ---------- lighting moods ----------
const MODES = {
  day: { elev: 44, azim: 205, turb: 2.4, ray: 1.1, mie: .004, g: .8, exp: .5, sun: 0xfff3e0, sunI: 3.1, hemiS: 0xcfe2f5, hemiG: 0x6a6a45, hemiI: 1.0, fog: 0xc6d4dc, fogD: .0009, win: 0, lamp: 0, bloom: .18, water: 0x0d2a22 },
  golden: { elev: 8, azim: 236, turb: 4.5, ray: 1.8, mie: .0035, g: .78, exp: .52, sun: 0xffc690, sunI: 3.6, hemiS: 0xbcc9d6, hemiG: 0x6b5638, hemiI: .82, fog: 0xd6bf9c, fogD: .00085, win: 0, lamp: 0, bloom: .14, water: 0x0d241c },
  evening: { elev: -2.2, azim: 248, turb: 8, ray: 3.2, mie: .008, g: .9, exp: .95, sun: 0xff9c6a, sunI: .25, hemiS: 0x63749a, hemiG: 0x2e2c2c, hemiI: .72, fog: 0x4a5266, fogD: .0012, win: 2.6, lamp: 3, bloom: .75, water: 0x0a1a1c },
};
let mode = Q.get('mode') in MODES ? Q.get('mode') : 'golden';
const cur = structuredClone(MODES[mode]);
let modeAnim = null;
const C1 = new THREE.Color(), C2 = new THREE.Color();
function applyMode(p, rebuildEnv) {
  const phi = THREE.MathUtils.degToRad(90 - p.elev), th = THREE.MathUtils.degToRad(p.azim);
  sunDir.setFromSphericalCoords(1, phi, th);
  for (const s of [sky, skyEnv]) { const u = s.material.uniforms; u.turbidity.value = p.turb; u.rayleigh.value = p.ray; u.mieCoefficient.value = p.mie; u.mieDirectionalG.value = p.g; u.sunPosition.value.copy(sunDir); }
  const lightDir = sunDir.clone(); if (lightDir.y < .12) lightDir.y = .12; lightDir.normalize();
  sun.position.copy(sun.target.position).addScaledVector(lightDir, 500);
  sun.color.set(p.sun); sun.intensity = p.sunI;
  hemi.color.set(p.hemiS); hemi.groundColor.set(p.hemiG); hemi.intensity = p.hemiI;
  scene.fog.color.set(p.fog); scene.fog.density = p.fogD;
  renderer.toneMappingExposure = p.exp;
  water.material.uniforms.sunDirection.value.copy(sunDir); water.material.uniforms.waterColor.value.set(p.water); water.material.uniforms.sunColor.value.set(p.sun);
  winMats.forEach(m => m.emissiveIntensity = p.win);
  lanterns.forEach(l => l.intensity = p.lamp * 14);
  if (bloom) bloom.strength = p.bloom;
  if (rebuildEnv) { if (envRT) envRT.dispose(); envRT = pmrem.fromScene(envScene); scene.environment = envRT.texture; scene.environmentIntensity = mode === 'evening' ? .35 : .55; }
}
function setMode(m) {
  if (!(m in MODES)) return; mode = m;
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  modeAnim = { from: structuredClone(cur), to: MODES[m], t: 0 };
}
function lerpMode(a, b, t) {
  for (const k in b) {
    if (typeof b[k] !== 'number') continue;
    if (['sun', 'hemiS', 'hemiG', 'fog', 'water'].includes(k)) { C1.set(a[k]); C2.set(b[k]); cur[k] = C1.lerp(C2, t).getHex(); }
    else cur[k] = a[k] + (b[k] - a[k]) * t;
  }
}

// ---------- post ----------
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4 }));
composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .2, .5, .93); composer.addPass(bloom);
composer.addPass(new OutputPass());
applyMode(cur, true);
document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
prog(.85);

// ---------- views & fly-throughs ----------
const V = (p, t) => ({ p: new THREE.Vector3(...p), t: new THREE.Vector3(...t) });
const VIEWS = {
  0: V([76, 74, 148], [-8, 0, -8]),
  1: V([0, 7.2, 92], [0, 7.4, -4]),
  2: V([-66, 21, -142], [-6, 4, -56]),
  3: V([66, 36, 112], [104, 1, 8]),
  4: V([62, 15, 66], [16, 6, 2]),
  5: V([-82, 17, 14], [-122, 9, -30]),
};
if (MOBILE) { VIEWS[0] = V([70, 76, 122], [-2, 0, -4]); VIEWS[1] = V([0, 11, 96], [0, 6, -2]); VIEWS[4] = V([58, 16, 64], [16, 6, 2]); VIEWS[3] = V([70, 48, 140], [104, 1, 8]); VIEWS[2] = V([-70, 20, -150], [-6, 3, -62]); VIEWS[5] = V([-74, 22, 30], [-122, 9, -30]); }
let fly = null;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function flyTo(v, dur = 3.0) {
  const p0 = camera.position.clone(), d = p0.distanceTo(v.p);
  const mid = p0.clone().lerp(v.p, .5); mid.y += Math.min(70, d * .22);
  fly = { p0, mid, p1: v.p.clone(), t0: controls.target.clone(), t1: v.t.clone(), t: 0, dur: Math.max(1.6, Math.min(dur, .9 + d / 90)) };
  controls.enabled = false; controls.autoRotate = false;
}
function jump(v) { camera.position.copy(v.p); controls.target.copy(v.t); controls.update(); }

// ---------- HUD ----------
let LANG = Q.get('lang') === 'en' ? 'en' : 'da';
let active = 0, planState = { type: 'stay', n: 2, season: 'summer' };
const $ = s => document.querySelector(s);
const PINS = { 1: [0, 18.5, -8], 2: [POND.cx, 6, POND.cz], 3: [106, 17, -6], 4: [CW / 2 - WW / 2, 16, 10], 5: [-120, 24, -28] };
const SUBS = [
  [1, [0, 3.2, 40], 'Den hvide bro', 'The white bridge'], [1, [-9, 12, -5.5], 'Restaurant Blixen', 'Restaurant Blixen'], [1, [-17, 15.5, 23], 'Sidefløj · 1840', 'Side wing · 1840'], [1, [17, 15.5, 23], 'Sidefløj · 1838', 'Side wing · 1838'],
  [2, [0, 4, -33], 'Terrassen', 'The terrace'], [2, [FOUNT.x, 4, FOUNT.z], 'Springvandet', 'The fountain'], [2, [0, 17, -18], 'Hovedbygningen', 'The manor house'],
  [3, [94, 12, 50], 'Vognporten', 'Vognporten'], [3, [86, 12.5, -6], 'Kviestalden', 'Kviestalden'], [3, [138, 13, 42], 'Mejeriet', 'Mejeriet'], [3, [68, 14, -24], 'Herskabsstalden', 'Herskabsstalden'], [3, [-12, 22, -12], 'Kornmagasinet · hovedbygningen', 'Kornmagasinet · manor house'],
  [4, [68, 14, -24], 'Herskabsstalden · superior', 'Herskabsstalden · superior'], [4, [74, 13, 24], 'Forvalterboligen', 'Forvalterboligen'], [4, [0, 19, -12], 'Deluxe · hovedbygningen', 'Deluxe · manor house'],
  [5, [-96, 9, -2], 'Skovhytten', 'Skovhytten'], [5, [-1080, 120, -950], 'De seks vindmøller', 'The six wind turbines'], [5, [-80, 6, 6], 'Svævebane', 'Zip line'],
];
const pinsEl = $('#pins');
const pinEls = Object.entries(PINS).map(([id, p]) => {
  const b = document.createElement('button'); b.className = 'pin'; b.innerHTML = '<span class="dot">' + id + '</span><span class="lbl"></span>';
  b.onclick = () => openZone(+id); pinsEl.appendChild(b); return { id: +id, el: b, v: new THREE.Vector3(...p) };
});
const subEls = SUBS.map(([z, p, da, en]) => { const d = document.createElement('div'); d.className = 'sub'; pinsEl.appendChild(d); return { z, el: d, v: new THREE.Vector3(...p), da, en }; });

function t(k) { return UI[LANG][k]; }
function renderStatic() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-t]').forEach(el => { const v = t(el.dataset.t); if (el.hasAttribute('data-html')) el.innerHTML = v; else el.textContent = v; });
  document.querySelectorAll('#langs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === LANG));
  $('#dock').innerHTML = ZONES.map(z => '<button data-z="' + z.id + '"' + (active === z.id ? ' aria-current="true"' : '') + '><i>' + z.id + '</i>' + z[LANG].name + '</button>').join('');
  $('#dock').querySelectorAll('button').forEach(b => b.onclick = () => openZone(+b.dataset.z));
  pinEls.forEach(p => p.el.querySelector('.lbl').textContent = ZONES[p.id - 1][LANG].name);
  subEls.forEach(s => s.el.textContent = s[LANG]);
  $('#prev').textContent = t('prev'); $('#next').textContent = t('next'); $('#close').setAttribute('aria-label', t('close'));
  if (active) renderDrawer();
}
function renderDrawer() {
  const z = ZONES[active - 1], c = z[LANG];
  const types = Object.entries(t('types')).map(([k, v]) => '<button data-type="' + k + '" aria-pressed="' + (planState.type === k) + '">' + v + '</button>').join('');
  const seasons = Object.entries(t('seasons')).map(([k, v]) => '<button data-season="' + k + '" aria-pressed="' + (planState.season === k) + '">' + v + '</button>').join('');
  $('#dscroll').innerHTML =
    '<figure><img src="./assets/img/' + z.img + '" alt="' + c.title + '"><figcaption>' + t('photo') + '</figcaption></figure>' +
    '<div class="db"><p class="kick">' + String(z.id).padStart(2, '0') + ' / 05</p><h2>' + c.title + '</h2><p class="lead">' + c.lead + '</p>' +
    '<ul class="facts">' + c.facts.map(([a, b]) => '<li><span>' + a + '</span><span>' + b + '</span></li>').join('') + '</ul>' +
    (c.quote ? '<blockquote>“' + c.quote[0] + '”<cite>' + c.quote[1] + '</cite></blockquote>' : '') +
    '<section class="plan"><h3>' + t('plan') + '</h3><label>' + t('type') + '</label><div class="chips" id="ptype">' + types + '</div>' +
    '<label>' + t('guests') + '</label><div class="range"><input type="range" id="pn" min="1" max="260" value="' + planState.n + '"><output id="pno">' + planState.n + '</output></div>' +
    '<label>' + t('season') + '</label><div class="chips" id="pseason">' + seasons + '</div><div class="rec" id="rec"></div></section></div>' +
    '<p class="contact">' + t('contact') + '</p>';
  $('#ptype').querySelectorAll('button').forEach(b => b.onclick = () => { planState.type = b.dataset.type; const d = { stay: 2, wedding: 80, conf: 40, gohigh: 12 }; planState.n = d[planState.type]; renderDrawer(); });
  $('#pseason').querySelectorAll('button').forEach(b => b.onclick = () => { planState.season = b.dataset.season; $('#pseason').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderRec(); });
  $('#pn').oninput = e => { planState.n = +e.target.value; $('#pno').textContent = planState.n; renderRec(); };
  renderRec();
  const i = active; $('#prev').onclick = () => openZone(i === 1 ? 5 : i - 1); $('#next').onclick = () => openZone(i === 5 ? 1 : i + 1);
}
function renderRec() {
  const r = recommend(planState.type, planState.n, planState.season, LANG);
  $('#rec').innerHTML = '<small>' + t('ours') + '</small><h4>' + r.title + '</h4><p>' + r.text + '</p><div class="row">' +
    (r.zone !== active ? '<button class="btn ghost" id="go3d">' + t('show3d') + '</button>' : '') + '<a class="btn dark" href="' + r.mail + '">' + t('ask') + '</a></div>';
  const g = $('#go3d'); if (g) g.onclick = () => { const keep = { ...planState }; openZone(r.zone); planState = keep; renderDrawer(); };
}
function openZone(id) {
  active = id; planState = { ...planState, type: ZONES[id - 1].plan, n: { stay: 2, wedding: 80, conf: 40, gohigh: 12 }[ZONES[id - 1].plan] };
  flyTo(VIEWS[id]);
  $('#intro').classList.add('hide'); $('#hint').style.opacity = 0;
  renderStatic();
  $('#dscroll').scrollTop = 0;
  $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false');
}
function closeDrawer() {
  active = 0; $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true');
  flyTo(VIEWS[0]); $('#intro').classList.remove('hide'); renderStatic();
}
$('#close').onclick = closeDrawer;
$('#start').onclick = () => openZone(1);
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
document.querySelectorAll('#langs button').forEach(b => b.onclick = () => { LANG = b.dataset.lang; renderStatic(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && active) closeDrawer(); if (active && e.key === 'ArrowRight') openZone(active === 5 ? 1 : active + 1); if (active && e.key === 'ArrowLeft') openZone(active === 1 ? 5 : active - 1); });
let idle = 0; ['pointerdown', 'wheel', 'touchstart'].forEach(ev => canvas.addEventListener(ev, () => { idle = 0; controls.autoRotate = false; }, { passive: true }));
renderStatic();

// ---------- loop ----------
const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function project(v, el, show, m = 1.05) {
  tmp.copy(v).project(camera);
  const vis = show && tmp.z < 1 && Math.abs(tmp.x) < m && Math.abs(tmp.y) < m;
  el.style.opacity = vis ? '' : 0; el.style.pointerEvents = vis ? '' : 'none';
  if (vis) el.style.transform = 'translate(' + ((tmp.x + 1) / 2 * innerWidth - 15).toFixed(1) + 'px,' + ((1 - tmp.y) / 2 * innerHeight - 15).toFixed(1) + 'px)';
}
const offs = { x: 0, y: 0 };
function updateOffset(dt) {
  const w = innerWidth, h = innerHeight;
  let tx = 0, ty = 0;
  if (MOBILE) ty = active ? h * .27 : h * .2;
  else tx = active ? 215 : -170;
  const k = 1 - Math.exp(-dt * 3.2);
  offs.x += (tx - offs.x) * k; offs.y += (ty - offs.y) * k;
  camera.zoom = Math.min(w / (w + 2 * Math.abs(offs.x)), h / (h + 2 * Math.abs(offs.y)));
  camera.setViewOffset(w + 2 * Math.abs(offs.x), h + 2 * Math.abs(offs.y), offs.x > 0 ? 2 * offs.x : 0, offs.y > 0 ? 2 * offs.y : 0, w, h);
}
function frame(dt) {
  const el = clock.elapsedTime;
  windU.value = el;
  water.material.uniforms.time.value += dt * .35;
  rotors.forEach((r, i) => r.rotation.z -= dt * (.55 + i * .03));
  // fountain
  for (let i = 0; i < fN; i++) {
    const life = fract(el * .55 * fSeed[i * 3 + 2] + fSeed[i * 3]), a = fSeed[i * 3 + 1], v0 = 6.2 * fSeed[i * 3 + 2], sp = .55 + .35 * fSeed[i * 3 + 2];
    const tt = life * 1.35; fPos[i * 3] = FOUNT.x + Math.cos(a) * sp * tt; fPos[i * 3 + 1] = FOUNT.y + v0 * tt - 4.9 * tt * tt * .9; fPos[i * 3 + 2] = FOUNT.z + Math.sin(a) * sp * tt;
    if (fPos[i * 3 + 1] < FOUNT.y) fPos[i * 3 + 1] = FOUNT.y;
  }
  fGeo.attributes.position.needsUpdate = true;
  if (modeAnim) { modeAnim.t = Math.min(1, modeAnim.t + dt / 1.4); lerpMode(modeAnim.from, modeAnim.to, ease(modeAnim.t)); applyMode(cur, modeAnim.t >= 1); if (modeAnim.t >= 1) modeAnim = null; }
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / fly.dur); const k = ease(fly.t), u = 1 - k;
    camera.position.set(0, 0, 0).addScaledVector(fly.p0, u * u).addScaledVector(fly.mid, 2 * u * k).addScaledVector(fly.p1, k * k);
    controls.target.lerpVectors(fly.t0, fly.t1, k);
    if (fly.t >= 1) { fly = null; controls.enabled = true; }
  }
  idle += dt; if (!active && !fly && idle > 7) controls.autoRotate = true;
  controls.update();
  updateOffset(STILL ? 10 : dt);
  pinEls.forEach(p => { project(p.v, p.el, (!fly || fly.t > .85) && (!active || p.id === active)); p.el.classList.toggle('on', p.id === active); });
  subEls.forEach(s => { project(s.v, s.el, s.z === active && !fly, .82); s.el.classList.toggle('on', s.z === active && !fly); });
  composer.render(dt);
}
let last = performance.now();
const STILL = Q.has('still'); let frames = 0;
renderer.setAnimationLoop(() => { const now = performance.now(); const dt = STILL ? 1 / 30 : Math.min(.1, (now - last) / 1000); last = now; clock.getDelta(); frames++; frame(dt); if (STILL && frames === 3) window.__ready = true; if (STILL && frames >= 4) renderer.setAnimationLoop(null); });

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight);
});

// start
const z0 = +Q.get('zone');
if (z0 >= 1 && z0 <= 5) { jump(VIEWS[z0]); openZone(z0); fly = null; jump(VIEWS[z0]); controls.enabled = true; }
else if (Q.has('nointro')) jump(VIEWS[0]);
else { jump(V([480, 300, 620], [8, 0, -18])); setTimeout(() => flyTo(VIEWS[0], 4.2), 500); }
prog(1);
requestAnimationFrame(() => requestAnimationFrame(() => { $('#loader').classList.add('done'); if (!STILL) window.__ready = true; }));
