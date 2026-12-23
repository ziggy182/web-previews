import * as THREE from 'three';
import { RoomEnvironment } from './three/addons/environments/RoomEnvironment.js';
import { Water } from './three/addons/Water.js';

/* ───────── utilities ───────── */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const col = (h) => new THREE.Color(h);

/* ───────── renderer ───────── */
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { document.documentElement.classList.add('no-webgl'); window.__chReady && window.__chReady(); throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = roomEnv;
scene.fog = new THREE.Fog(0xc7d3dc, 380, 2600);

const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 7000);

/* ───────── sky dome ───────── */
const skyU = { top: { value: col('#2c3e55') }, horizon: { value: col('#c7d3dc') }, bottom: { value: col('#5d6670') },
  sunDir: { value: new THREE.Vector3(0, 0.2, 1) }, sunCol: { value: col('#ffd9b0') }, sunAmt: { value: 0.5 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 top,horizon,bottom,sunDir,sunCol; uniform float sunAmt; varying vec3 vD;' +
    'void main(){ float y=vD.y; vec3 c = y>0. ? mix(horizon, top, pow(smoothstep(0.,.55,y),.75)) : mix(horizon,bottom,smoothstep(0.,.08,-y));' +
    'float s = max(dot(normalize(vD), normalize(sunDir)),0.); c += sunCol*(pow(s,18.)*.35 + pow(s,900.)*1.6)*sunAmt;' +
    'c += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;' +
    'gl_FragColor = vec4(c,1.);\n#include <colorspace_fragment>\n}'
}));
sky.renderOrder = -1; scene.add(sky);
const envScene = new THREE.Scene();
const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), sky.material); envScene.add(envSky);
const envGround = new THREE.Mesh(new THREE.CircleGeometry(50, 32), new THREE.MeshBasicMaterial({ color: 0x3c4240 })); envGround.rotation.x = -Math.PI / 2; envGround.position.y = -2; envScene.add(envGround);
let envRT = null, envDirty = true;
function refreshEnv() {
  envGround.material.color.set(0x8c928d).lerp(hemi.groundColor, 0.25).multiplyScalar(Math.max(0.35, hemi.intensity));
  const rt = pmrem.fromScene(envScene, 0.02); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; envDirty = false;
}

/* ───────── lights ───────── */
const hemi = new THREE.HemisphereLight(0xb9c8d6, 0x3a3f3a, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 900 });
scene.add(sun, sun.target);

/* ───────── building definition (1 unit = 1 m) ───────── */
const X0 = -100, XTOP = 85, H0 = 5, HTOP = 85;
const h = (x) => H0 + clamp((x - X0) / (XTOP - X0), 0, 1) * (HTOP - H0);

function roundedPolygon(corners, radii, seg = 14) {
  const out = []; const n = corners.length;
  for (let i = 0; i < n; i++) {
    const p = corners[i], a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], r = radii[i];
    const da = new THREE.Vector2().subVectors(a, p), db = new THREE.Vector2().subVectors(b, p);
    const ra = Math.min(r, da.length() * 0.45), rb = Math.min(r, db.length() * 0.45);
    const s = p.clone().add(da.normalize().multiplyScalar(ra)), e = p.clone().add(db.normalize().multiplyScalar(rb));
    if (r <= 0) { out.push(p.clone()); continue; }
    for (let k = 0; k <= seg; k++) { const t = k / seg, u = 1 - t;
      out.push(new THREE.Vector2(u * u * s.x + 2 * u * t * p.x + t * t * e.x, u * u * s.y + 2 * u * t * p.y + t * t * e.y)); }
  }
  return out;
}
const V2 = (x, y) => new THREE.Vector2(x, y);
// plan: x along the slope (low → high end), y = world z
const footprint = roundedPolygon([V2(-100, -47), V2(62, -47), V2(100, -16), V2(100, 16), V2(62, 44), V2(-100, 50)], [3, 30, 3, 3, 30, 3]);
const centroid = footprint.reduce((a, p) => a.add(p), V2(0, 0)).multiplyScalar(1 / footprint.length);

function resample(poly, step) {
  const out = []; const n = poly.length;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; const L = a.distanceTo(b); const k = Math.max(1, Math.round(L / step));
    for (let j = 0; j < k; j++) out.push(a.clone().lerp(b, j / k)); }
  return out;
}
function clipX(poly, x, keepLess) {
  const out = []; const n = poly.length; const inside = (p) => keepLess ? p.x <= x : p.x >= x;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; const ia = inside(a), ib = inside(b);
    if (ia) out.push(a.clone());
    if (ia !== ib) { const t = (x - a.x) / (b.x - a.x); out.push(V2(x, a.y + (b.y - a.y) * t)); } }
  return out;
}
function zRange(x) { // footprint width at x
  let lo = Infinity, hi = -Infinity; const n = footprint.length;
  for (let i = 0; i < n; i++) { const a = footprint[i], b = footprint[(i + 1) % n];
    if ((a.x - x) * (b.x - x) <= 0 && a.x !== b.x) { const z = a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x); lo = Math.min(lo, z); hi = Math.max(hi, z); } }
  return [lo, hi];
}
function insidePoly(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
  const a = poly[i], b = poly[j]; if ((a.y > z) !== (b.y > z) && x < (b.x - a.x) * (z - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }

/* ───────── materials ───────── */
const M = {
  alu: new THREE.MeshStandardMaterial({ color: 0xc3c8ce, metalness: 0.92, roughness: 0.3, envMapIntensity: 1.3 }),
  fascia: new THREE.MeshStandardMaterial({ color: 0xe3e6ea, metalness: 0.75, roughness: 0.22 }),
  core: new THREE.MeshStandardMaterial({ color: 0x1b2229, metalness: 0.6, roughness: 0.2, emissive: 0xffc890, emissiveIntensity: 0.02, side: THREE.DoubleSide }),
  roof: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, metalness: 0 }),
  plateau: new THREE.MeshStandardMaterial({ color: 0x8b8f8c, roughness: 0.8 }),
  ground: new THREE.MeshStandardMaterial({ color: 0x8a908b, roughness: 1, envMapIntensity: 1.4 }),
  city: new THREE.MeshStandardMaterial({ color: 0x6c7276, roughness: 0.95, metalness: 0.0 }),
  tree: new THREE.MeshStandardMaterial({ color: 0x55634a, roughness: 0.95 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f2f2, roughness: 0.4, metalness: 0.3 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd6e6, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.32, envMapIntensity: 1.6, depthWrite: false }),
  warm: new THREE.MeshStandardMaterial({ color: 0x2a2520, emissive: 0xffc58a, emissiveIntensity: 0.4, roughness: 0.6 }),
};

/* ───────── ground, water, contours ───────── */
const texLoader = new THREE.TextureLoader();
const waterN = texLoader.load('./assets/waternormals.jpg', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const water = new Water(new THREE.PlaneGeometry(14000, 14000), { textureWidth: 1024, textureHeight: 1024, waterNormals: waterN,
  sunDirection: new THREE.Vector3(0, 1, 0), sunColor: 0xffffff, waterColor: 0x1d2a35, distortionScale: 1.6, fog: true });
water.material.uniforms.size.value = 6;
water.material.color = water.material.uniforms.waterColor.value;
water.rotation.x = -Math.PI / 2; water.position.y = -0.8; scene.add(water);

const coast = new THREE.Shape(); coast.moveTo(-3000, 3000);
for (let z = -3000; z <= 3000; z += 60) { const x = 205 + Math.sin(z * 0.004) * 30 + Math.sin(z * 0.013) * 10 + (z > 400 ? (z - 400) * 0.35 : 0); coast.lineTo(x, -z); }
coast.lineTo(-3000, -3000); coast.lineTo(-3000, 3000);
const landGeo = new THREE.ShapeGeometry(coast, 1); landGeo.rotateX(-Math.PI / 2);
const land = new THREE.Mesh(landGeo, M.ground); land.receiveShadow = true; land.position.y = 0; scene.add(land);
// quay edge
const quayPts = []; for (let z = -3000; z <= 3000; z += 30) { const x = 205 + Math.sin(z * 0.004) * 30 + Math.sin(z * 0.013) * 10 + (z > 400 ? (z - 400) * 0.35 : 0); quayPts.push(new THREE.Vector3(x, 0.02, z)); }
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(quayPts), new THREE.LineBasicMaterial({ color: 0xd8dde2, transparent: true, opacity: 0.55 })));

const contourMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
for (let k = 1; k <= 9; k++) {
  const pts = []; const rr = 1 + k * 0.32;
  for (let a = 0; a <= Math.PI * 2 + 0.001; a += Math.PI / 90) {
    const w = 1 + 0.06 * Math.sin(a * 3 + k) + 0.04 * Math.sin(a * 5 - k * 0.7);
    let x = Math.cos(a) * 112 * rr * w, z = Math.sin(a) * 62 * rr * w; if (x > 196) x = 196; pts.push(new THREE.Vector3(x - 10, 0.06, z));
  }
  const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), contourMat); scene.add(ln);
}

{ const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 30, 128, 128, 128); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const tx = new THREE.CanvasTexture(cv);
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(270, 150), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0.8 }));
  ao.rotation.x = -Math.PI / 2; ao.position.set(0, 0.05, 1); scene.add(ao); }
/* ───────── building core + roof ───────── */
const perim = resample(footprint, 1.2);
const outward = perim.map((p, i) => { const a = perim[(i + perim.length - 1) % perim.length], b = perim[(i + 1) % perim.length];
  const t = V2(b.x - a.x, b.y - a.y).normalize(); let n = V2(t.y, -t.x); if (n.dot(V2(p.x - centroid.x, p.y - centroid.y)) < 0) n.negate(); return n; });
{
  const pos = [], idx = []; const N = perim.length;
  perim.forEach((p) => { pos.push(p.x, 0, p.y, p.x, h(p.x), p.y); });
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(2 * i, 2 * j, 2 * i + 1, 2 * j, 2 * j + 1, 2 * i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const core = new THREE.Mesh(g, M.core); core.receiveShadow = true; scene.add(core);
  // fascia band along roof edge
  const fp = [], fi = [];
  perim.forEach((p, i) => { const n = outward[i]; const x = p.x + n.x * 0.55, z = p.y + n.y * 0.55; const y = h(p.x); fp.push(x, y - 1.1, z, x, y + 0.7, z); });
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; fi.push(2 * i, 2 * j, 2 * i + 1, 2 * j, 2 * j + 1, 2 * i + 1); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi); fg.computeVertexNormals();
  const fascia = new THREE.Mesh(fg, M.fascia); fascia.material.side = THREE.DoubleSide; fascia.castShadow = true; scene.add(fascia);
}
function roofMesh(poly, mat, yOff = 0) {
  const shape = new THREE.Shape(poly.map((p) => V2(p.x, p.y)));
  const g = new THREE.ShapeGeometry(shape, 1); const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getY(i); a.setXYZ(i, x, h(x) + yOff, z); }
  g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; scene.add(m); return m;
}
function plantTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
  g.fillStyle = '#3f4a38'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { const v = 50 + Math.random() * 40; g.fillStyle = 'rgba(' + (v * 0.95 | 0) + ',' + (v * 1.12 | 0) + ',' + (v * 0.8 | 0) + ',.55)'; const r = 1 + Math.random() * 3; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, r, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(200,196,182,.28)'; g.lineWidth = 2;
  const R = 30; for (let y = -R; y < 512 + R; y += R * 1.5) for (let x = -R; x < 512 + R; x += R * Math.sqrt(3)) { const ox = (Math.round(y / (R * 1.5)) % 2) ? R * Math.sqrt(3) / 2 : 0;
    g.beginPath(); for (let k = 0; k <= 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; const px = x + ox + Math.cos(a) * R, py = y + Math.sin(a) * R; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
M.roof.map = plantTex();
const roofSlope = roofMesh(clipX(footprint, XTOP, true), M.roof);
{ const g = roofSlope.geometry, a = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < a.count; i++) uv.setXY(i, a.getX(i) / 16, a.getZ(i) / 16); uv.needsUpdate = true; }
roofMesh(clipX(footprint, XTOP, false), M.plateau, 0.02);

/* ───────── aluminium brick façade (instanced) ───────── */
{
  const BW = 3.6, BH = 1.3, PITCH = 1.62, SP = 3.85;
  // arc-length walk around perimeter
  const cum = [0]; for (let i = 1; i <= perim.length; i++) cum.push(cum[i - 1] + perim[i - 1].distanceTo(perim[i % perim.length]));
  const total = cum[cum.length - 1];
  const at = (s) => { s = ((s % total) + total) % total; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const i = lo % perim.length, j = (lo + 1) % perim.length; const t = (s - cum[lo]) / (cum[lo + 1] - cum[lo] || 1);
    const p = perim[i].clone().lerp(perim[j], t); const n = outward[i].clone().lerp(outward[j], t).normalize(); return { p, n }; };
  const mats = []; const cols = [];
  const dummy = new THREE.Object3D(); const c = new THREE.Color();
  const rows = Math.ceil(HTOP / PITCH);
  for (let r = 0; r < rows; r++) {
    const y = 1.1 + r * PITCH; const off = (r % 2) * SP * 0.5;
    for (let s = off; s < total - 0.1; s += SP) {
      const A = at(s - BW / 2), B = at(s + BW / 2), C = at(s);
      if (y + BH / 2 > Math.min(h(A.p.x), h(B.p.x)) - 0.9) continue;
      const winBand = false;
      if (winBand) continue;
      const pos = C.p.clone().add(C.n.clone().multiplyScalar(0.42));
      dummy.position.set(pos.x, y, pos.y);
      dummy.rotation.set(0, Math.atan2(-(B.p.y - A.p.y), B.p.x - A.p.x), 0);
      dummy.updateMatrix(); mats.push(dummy.matrix.clone());
      const v = 0.94 + rnd() * 0.06; cols.push(c.setRGB(v, v, v * 1.01).clone());
    }
  }
  const bs = new THREE.Shape(); const bw = BW / 2 - 0.06, bh = BH / 2 - 0.06, rr = 0.1;
  bs.moveTo(-bw + rr, -bh); bs.lineTo(bw - rr, -bh); bs.quadraticCurveTo(bw, -bh, bw, -bh + rr); bs.lineTo(bw, bh - rr); bs.quadraticCurveTo(bw, bh, bw - rr, bh);
  bs.lineTo(-bw + rr, bh); bs.quadraticCurveTo(-bw, bh, -bw, bh - rr); bs.lineTo(-bw, -bh + rr); bs.quadraticCurveTo(-bw, -bh, -bw + rr, -bh);
  const g = new THREE.ExtrudeGeometry(bs, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1, curveSegments: 2 }); g.translate(0, 0, -0.21);
  const im = new THREE.InstancedMesh(g, M.alu, mats.length);
  mats.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cols[i]); });
  im.castShadow = true; im.receiveShadow = true; scene.add(im);
  window.__bricks = mats.length;
}

/* ───────── piste (Neveplast) ───────── */
const zc = (x) => 6 * Math.sin(((x - X0) / (XTOP - X0)) * Math.PI * 1.35 + 0.4) - 2;
const halfW = (x) => lerp(15, 10, clamp((x - X0) / (XTOP - X0), 0, 1));
function nevePlastTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#3f6a32'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(190,220,140,.35)'; g.lineWidth = 2;
  for (let y = 0; y < 300; y += 22) for (let x = 0; x < 300; x += 26) { g.beginPath(); const ox = (y / 22) % 2 ? 13 : 0;
    for (let k = 0; k <= 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; const px = x + ox + Math.cos(a) * 9, py = y + Math.sin(a) * 9; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const pisteTex = nevePlastTex(); pisteTex.repeat.set(6, 40);
{
  const pos = [], uv = [], idx = []; const steps = 120;
  for (let i = 0; i <= steps; i++) { const x = lerp(X0 + 4, XTOP - 4, i / steps); const z = zc(x), w = halfW(x); const y = h(x) + 0.12;
    pos.push(x, y, z - w, x, y, z + w); uv.push(0, i / steps, 1, i / steps); }
  for (let i = 0; i < steps; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  const piste = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pisteTex, roughness: 0.75, metalness: 0 }));
  piste.receiveShadow = true; scene.add(piste);
}
// accent lines: piste edges + fall line
const accent = new THREE.MeshBasicMaterial({ color: 0xc6e08a, toneMapped: false, transparent: true, opacity: 0.95 });
function tube(pts, r, mat, seg = 160) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 5), mat); scene.add(m); return m; }
for (const side of [-1, 1]) { const pts = []; for (let i = 0; i <= 40; i++) { const x = lerp(X0 + 4, XTOP - 4, i / 40); pts.push(new THREE.Vector3(x, h(x) + 0.35, zc(x) + side * halfW(x))); } tube(pts, 0.22, accent); }

// contour lines across the roof every 5 m
{ const segs = []; for (let y = 10; y < HTOP; y += 5) { const x = X0 + (y - H0) / (HTOP - H0) * (XTOP - X0); const [lo, hi] = zRange(x); if (!isFinite(lo)) continue;
    segs.push(new THREE.Vector3(x, y + 0.08, lo + 1.2), new THREE.Vector3(x, y + 0.08, hi - 1.2)); }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 }))); }
// button lift
{ const lz = (x) => zc(x) + halfW(x) + 5; const pts = []; const posts = [];
  for (let x = X0 + 6; x <= XTOP - 6; x += 16) { const y = h(x); posts.push(new THREE.Vector3(x, y, lz(x))); }
  const pg = new THREE.CylinderGeometry(0.18, 0.25, 5, 6); const pm = new THREE.InstancedMesh(pg, M.white, posts.length); const d = new THREE.Object3D();
  posts.forEach((p, i) => { d.position.set(p.x, p.y + 2.5, p.z); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); pts.push(new THREE.Vector3(p.x, p.y + 5, p.z)); });
  pm.castShadow = true; scene.add(pm);
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe9ecef, transparent: true, opacity: 0.8 }))); }

/* ───────── planting + CopenHill Track ───────── */
{
  const tg = new THREE.IcosahedronGeometry(1, 2); const trees = []; const d = new THREE.Object3D();
  for (let i = 0; i < 3000 && trees.length < 420; i++) {
    const x = lerp(X0 + 3, XTOP - 3, rnd()); const [lo, hi] = zRange(x); const z = lerp(lo + 2.5, hi - 2.5, rnd());
    if (Math.abs(z - zc(x)) < halfW(x) + (z > zc(x) ? 9 : 3)) continue;
    if (rnd() < 0.35 && Math.abs(z) < 28) continue;
    const s = 0.55 + rnd() * 0.75; d.position.set(x, h(x) + s * 0.35, z); d.scale.set(s, s * 0.7, s); d.updateMatrix(); trees.push(d.matrix.clone());
  }
  // park south of the plant
  for (let i = 0; i < 900; i++) { const x = lerp(-200, 150, rnd()), z = lerp(-190, -80, rnd()); if (Math.sin(x * 0.05) + Math.cos(z * 0.07) < 0.3) continue; const s = 1.3 + rnd() * 1.5; d.position.set(x, s * 0.45, z); d.scale.set(s, s * 0.75, s); d.updateMatrix(); trees.push(d.matrix.clone()); }
  const tm = new THREE.InstancedMesh(tg, M.tree, trees.length); trees.forEach((m, i) => tm.setMatrixAt(i, m));
  const c = new THREE.Color(); for (let i = 0; i < trees.length; i++) { const v = 0.8 + rnd() * 0.3; tm.setColorAt(i, c.setRGB(v, v * (0.97 + rnd() * 0.06), v * 0.92)); }
  tm.castShadow = true; tm.receiveShadow = true; scene.add(tm);
  // zig-zag trail on the south flank
  const pts = []; let k = 0; for (let x = X0 + 6; x <= XTOP - 2; x += 9) { const [lo] = zRange(x); const z = lo + (k++ % 2 ? 5 : 13); pts.push(new THREE.Vector3(x, h(x) + 0.3, z)); }
  tube(pts, 0.24, new THREE.MeshStandardMaterial({ color: 0xb8b39e, roughness: 0.85 }), 240);
}

/* ───────── summit: plateau, Rooftop Café pavilion, balustrade ───────── */
{
  const y = HTOP;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 22), new THREE.MeshStandardMaterial({ color: 0xa48a6c, roughness: 0.8 }));
  deck.position.set(92, y + 0.2, -1); deck.receiveShadow = true; scene.add(deck);
  const pav = new THREE.Group(); pav.position.set(90.5, y + 0.4, 6);
  const glassBox = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 11), M.glass); glassBox.position.y = 2.1; pav.add(glassBox);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.22, 11.8), M.fascia); roof.position.y = 4.35; roof.castShadow = true; pav.add(roof);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.2, 10.2), M.warm); inner.position.y = 0.15; pav.add(inner);
  const mull = new THREE.BoxGeometry(0.12, 4.2, 0.12);
  for (const [mx, mz] of [[-4.5, -5.5], [4.5, -5.5], [-4.5, 5.5], [4.5, 5.5], [4.5, 0], [-4.5, 0], [0, 5.5], [0, -5.5]]) { const m = new THREE.Mesh(mull, M.fascia); m.position.set(mx, 2.1, mz); pav.add(m); }
  scene.add(pav);
  // lift tower / stair core
  const coreT = new THREE.Mesh(new THREE.BoxGeometry(4, 5.5, 5), M.core); coreT.position.set(88, y + 2.75, -9); coreT.castShadow = true; scene.add(coreT);
  // glass balustrade around plateau
  const plat = clipX(footprint, XTOP, false); const bp = []; plat.forEach((p) => bp.push(new THREE.Vector3(p.x, y + 1.2, p.y))); bp.push(bp[0].clone());
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(bp), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })));
  // parasols-free terrace tables: tiny white discs
  const tg = new THREE.CylinderGeometry(0.6, 0.6, 0.08, 12); const tm = new THREE.InstancedMesh(tg, M.white, 10); const d = new THREE.Object3D();
  for (let i = 0; i < 10; i++) { d.position.set(94.5 + (i % 2) * 2.6, y + 1.2, -8 + Math.floor(i / 2) * 3.2); d.updateMatrix(); tm.setMatrixAt(i, d.matrix); } scene.add(tm);
}

/* ───────── chimney + steam ───────── */
const CH = new THREE.Vector3(64, 0, -30);
{
  const st = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 124, 40, 1), new THREE.MeshStandardMaterial({ color: 0xf3f4f4, metalness: 0.35, roughness: 0.35 }));
  st.position.set(CH.x, 62, CH.z); st.castShadow = true; scene.add(st);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 1.4, 40), M.alu); cap.position.set(CH.x, 123.5, CH.z); scene.add(cap);
  const st2 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 112, 24), new THREE.MeshStandardMaterial({ color: 0xe6e8e9, metalness: 0.35, roughness: 0.4 }));
  st2.position.set(CH.x - 8, 56, CH.z + 3); st2.castShadow = true; scene.add(st2);
}
function softTex() { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
const steamTex = softTex(); const steam = [];
for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0, fog: true })); s.userData.t = i / 14; scene.add(s); steam.push(s); }

/* ───────── climbing wall (high-end façade) ───────── */
{
  const holds = []; const d = new THREE.Object3D(); const colors = [col('#8dbfe7'), col('#bcc097'), col('#ffffff'), col('#283441'), col('#e8b48a')];
  const hg = new THREE.IcosahedronGeometry(0.42, 0); const im = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ roughness: 0.6 }), 340);
  for (let i = 0; i < 340; i++) { const z = lerp(-10, 10, rnd()), y = lerp(1.5, 83, Math.pow(rnd(), 0.9)); d.position.set(101.2, y, z); d.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    const s = 0.5 + rnd() * 0.6; d.scale.set(s, s, s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, colors[Math.floor(rnd() * colors.length)]); }
  im.castShadow = true; scene.add(im);
  const rope = []; for (const z of [-7, 0, 7]) rope.push(new THREE.Vector3(101.4, 85, z), new THREE.Vector3(101.4, 0.5, z));
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rope), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })));
}
// 85 m dimension line
const dimGroup = new THREE.Group(); scene.add(dimGroup);
{ const x = 112, z = -24; const pts = [new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 85, z)];
  for (let y = 0; y <= 85; y += 5) { const L = y % 25 === 0 || y === 85 ? 3 : 1.4; pts.push(new THREE.Vector3(x - L, y, z), new THREE.Vector3(x + L, y, z)); }
  const m = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }); dimGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), m)); dimGroup.userData.m = m; }

/* ───────── context city (massing model) ───────── */
{
  const boxes = []; const d = new THREE.Object3D();
  for (let gx = -1500; gx <= 200; gx += 64) for (let gz = -1500; gz <= 1500; gz += 64) {
    const x = gx + (rnd() - 0.5) * 18, z = gz + (rnd() - 0.5) * 18;
    const coastX = 205 + Math.sin(z * 0.004) * 30 + Math.sin(z * 0.013) * 10 + (z > 400 ? (z - 400) * 0.35 : 0);
    if (x > coastX - 40) continue; if (Math.hypot((x + 10) / 1.3, z) < 330) continue; if (rnd() < 0.3) continue;
    const w = 18 + rnd() * 26, dd = 16 + rnd() * 26, hh = 6 + Math.pow(rnd(), 2.4) * 26;
    d.position.set(x, hh / 2, z); d.scale.set(w, hh, dd); d.rotation.y = (rnd() - 0.5) * 0.08; d.updateMatrix(); boxes.push(d.matrix.clone());
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.city, boxes.length); boxes.forEach((m, i) => im.setMatrixAt(i, m));
  im.receiveShadow = true; im.castShadow = false; scene.add(im);
}

/* ───────── geography: Refshaleøen, Middelgrunden, distant skyline ─────────
   Scene axes: +x = east (Øresund), -z = north. Amager Bakke sits on the harbour edge;
   Refshaleøen's industrial island lies north across the water, Middelgrunden's 20-turbine
   arc stands offshore to the NE, and the old city's towers are far away to the west/north-west. */
const turbineRotors = [];
{
  // Refshaleøen: low industrial island with halls and cranes
  const isl = new THREE.Shape(); isl.moveTo(300, 620); isl.lineTo(980, 700); isl.lineTo(1120, 1180); isl.lineTo(860, 1560); isl.lineTo(380, 1500); isl.lineTo(260, 1050); isl.lineTo(300, 620);
  const ig = new THREE.ShapeGeometry(isl, 1); ig.rotateX(-Math.PI / 2); // shape y → -z after rotation
  const island = new THREE.Mesh(ig, M.ground); island.receiveShadow = true; scene.add(island);
  const d = new THREE.Object3D(); const halls = [];
  for (let i = 0; i < 26; i++) { const x = 380 + rnd() * 600, z = -(720 + rnd() * 760); if (x > 1000 && z < -1250) continue;
    const big = i < 3; const w = big ? 150 + rnd() * 60 : 30 + rnd() * 70, dd = big ? 46 : 18 + rnd() * 26, h = big ? 30 : 7 + rnd() * 12;
    d.position.set(x, h / 2, z); d.scale.set(w, h, dd); d.rotation.y = 0.08 + (rnd() - 0.5) * 0.05; d.updateMatrix(); halls.push(d.matrix.clone()); }
  const hm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.city, halls.length); halls.forEach((m, i) => hm.setMatrixAt(i, m)); hm.receiveShadow = true; scene.add(hm);
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.6, metalness: 0.5 });
  for (const [x, z, r] of [[420, -760, 0.4], [560, -700, 1.2], [900, -760, 2.1]]) { const c = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.BoxGeometry(3, 46, 3), steel); leg.position.y = 23; c.add(leg);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(62, 2.4, 2.4), steel); jib.position.set(18, 45, 0); c.add(jib);
    c.position.set(x, 0, z); c.rotation.y = r; scene.add(c); }
  // Middelgrunden: 20 turbines on a gentle arc, ~3 km offshore to the north-east
  const tw = new THREE.MeshStandardMaterial({ color: 0xe9ebec, roughness: 0.45, metalness: 0.1 });
  const towerG = new THREE.CylinderGeometry(1.1, 2.1, 64, 10); towerG.translate(0, 32, 0);
  const bladeG = new THREE.BoxGeometry(1.6, 38, 0.5); bladeG.translate(0, 19, 0);
  for (let i = 0; i < 20; i++) { const z = -3100 + i * 185; const k = (z + 1350) / 1750; const x = 1750 + 260 * (1 - k * k);
    const t = new THREE.Group(); t.add(new THREE.Mesh(towerG, tw));
    const nac = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 7), tw); nac.position.set(0, 64, 0); t.add(nac);
    const rotor = new THREE.Group(); rotor.position.set(0, 64, -4); for (let b = 0; b < 3; b++) { const bl = new THREE.Mesh(bladeG, tw); bl.rotation.z = b * Math.PI * 2 / 3; rotor.add(bl); }
    rotor.rotation.z = rnd() * 6; t.add(rotor); turbineRotors.push(rotor);
    t.position.set(x, -0.8, z); t.rotation.y = -0.55; scene.add(t); }
  // distant Copenhagen skyline far across the harbour (west / north-west), deliberately faint
  const far = new THREE.MeshStandardMaterial({ color: 0x7d8186, roughness: 0.95 });
  const towers = [[-2350, -1250, 90, 6], [-2650, -900, 106, 9], [-2900, -600, 105, 8], [-2550, -1750, 70, 18], [-3100, -1500, 60, 12], [-2200, -2300, 95, 7]];
  for (const [x, z, h, w] of towers) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.62, w), far); b.position.set(x, h * 0.31, z); scene.add(b);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(w * 0.45, h * 0.38, 8), far); sp.position.set(x, h * 0.62 + h * 0.19, z); scene.add(sp); }
  const strip = new THREE.Object3D(); const sb = [];
  for (let i = 0; i < 70; i++) { const x = -1900 - rnd() * 1400, z = -2600 + rnd() * 2600; const h = 10 + rnd() * 22; strip.position.set(x, h / 2, z); strip.scale.set(30 + rnd() * 50, h, 30 + rnd() * 40); strip.updateMatrix(); sb.push(strip.matrix.clone()); }
  const sm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), far, sb.length); sb.forEach((m, i) => sm.setMatrixAt(i, m)); scene.add(sm);
}

/* ───────── moods (lighting per chapter) ───────── */
const MOODS = [
  // golden hour: warm low key light, cool blue fill — matched to the hero film's grade
  { top: '#3f5d82', hor: '#dccab6', bot: '#4b5056', sunE: 9, sunA: 215, sunC: '#ffc27f', sunI: 3.4, sunAmt: 0.95, hS: '#b4c3d3', hG: '#363a3a', hI: 0.9, exp: 1.02, glow: 0.18, steam: 0.55, water: '#1c2a37', fogN: 900, fogF: 4300 },
  { top: '#43648b', hor: '#ded6ca', bot: '#565b60', sunE: 16, sunA: 205, sunC: '#ffd09a', sunI: 3.5, sunAmt: 0.8, hS: '#bccad8', hG: '#3c403d', hI: 1.0, exp: 1.0, glow: 0.04, steam: 0.45, water: '#203142', fogN: 900, fogF: 4300 },
  { top: '#46678d', hor: '#dcd2c4', bot: '#585b5d', sunE: 14, sunA: 185, sunC: '#ffcb92', sunI: 3.4, sunAmt: 0.8, hS: '#bac8d6', hG: '#3d403c', hI: 0.98, exp: 1.0, glow: 0.04, steam: 0.45, water: '#203142', fogN: 900, fogF: 4300 },
  { top: '#3e5b80', hor: '#dbc9b5', bot: '#55575a', sunE: 11, sunA: 120, sunC: '#ffc488', sunI: 3.6, sunAmt: 0.85, hS: '#b2c0cf', hG: '#3a3c3a', hI: 0.92, exp: 1.02, glow: 0.1, steam: 0.5, water: '#1e2d3c', fogN: 900, fogF: 4300 },
  { top: '#384f72', hor: '#e0bf9f', bot: '#504c4a', sunE: 5, sunA: 250, sunC: '#ffb06c', sunI: 3.2, sunAmt: 1.0, hS: '#b8b9c2', hG: '#363331', hI: 0.82, exp: 1.04, glow: 0.45, steam: 0.6, water: '#1d2836', fogN: 800, fogF: 4000 },
  { top: '#1f2c40', hor: '#a98470', bot: '#25272c', sunE: 1.5, sunA: 255, sunC: '#ff9a5c', sunI: 1.4, sunAmt: 0.7, hS: '#8790a3', hG: '#222220', hI: 0.55, exp: 1.06, glow: 1.1, steam: 0.45, water: '#17202c', fogN: 600, fogF: 3500 },
];
const cA = new THREE.Color(), cB = new THREE.Color();
const lc = (a, b, t, out) => out.copy(cA.set(a)).lerp(cB.set(b), t);
function applyMood(i, t) {
  const a = MOODS[i], b = MOODS[Math.min(i + 1, MOODS.length - 1)];
  lc(a.top, b.top, t, skyU.top.value); lc(a.hor, b.hor, t, skyU.horizon.value); lc(a.bot, b.bot, t, skyU.bottom.value);
  scene.fog.color.copy(skyU.horizon.value); scene.fog.near = lerp(a.fogN, b.fogN, t); scene.fog.far = lerp(a.fogF, b.fogF, t);
  const e = THREE.MathUtils.degToRad(lerp(a.sunE, b.sunE, t)), az = THREE.MathUtils.degToRad(lerp(a.sunA, b.sunA, t));
  const dir = new THREE.Vector3(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az));
  sun.position.copy(dir).multiplyScalar(420); sun.target.position.set(0, 20, 0);
  lc(a.sunC, b.sunC, t, sun.color); sun.intensity = lerp(a.sunI, b.sunI, t);
  skyU.sunDir.value.copy(dir); skyU.sunCol.value.copy(sun.color);
  water.material.uniforms.sunDirection.value.copy(dir); water.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar(Math.min(1, sun.intensity / 2.5));
  envDirty = true; skyU.sunAmt.value = lerp(a.sunAmt, b.sunAmt, t);
  lc(a.hS, b.hS, t, hemi.color); lc(a.hG, b.hG, t, hemi.groundColor); hemi.intensity = lerp(a.hI, b.hI, t);
  renderer.toneMappingExposure = lerp(a.exp, b.exp, t);
  const g = lerp(a.glow, b.glow, t); M.core.emissiveIntensity = 0.01 + g * g * 0.8; M.warm.emissiveIntensity = 0.3 + g * 1.6;
  lc(a.water, b.water, t, water.material.color);
  steamAmt = lerp(a.steam, b.steam, t);
  renderer.shadowMap.needsUpdate = true;
}
let steamAmt = 0.5;

/* ───────── camera choreography ───────── */
const KEYS = [
  { p: [-215, 118, -205], t: [10, 34, 0], sh: -0.24, my: -0.17 },     // overview
  { p: [-168, 26, 14], t: [30, 60, -2], sh: -0.17 },     // ski the roof
  { p: [-40, 70, -185], t: [5, 40, -30], sh: 0.17 },     // trail
  { p: [250, 36, -70], t: [100, 46, 0], sh: -0.17 },     // climbing wall
  { p: [-15, 138, 80], t: [175, 86, -40], sh: 0.14 },      // rooftop café → water
  { p: [-150, 300, 330], t: [25, 25, 0], sh: 0, my: 0 },        // night overview
];
const pCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.p)), false, 'centripetal');
const tCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.t)), false, 'centripetal');

const sections = [...document.querySelectorAll('[data-chapter]')];
let anchors = [];
function measure() {
  anchors = sections.map((s, i) => { const top = s.getBoundingClientRect().top + scrollY;
    return i === sections.length - 1 ? top - innerHeight * 0.55 : top + s.offsetHeight / 2 - innerHeight / 2; });
  anchors[0] = Math.max(0, anchors[0]);
}
function scrollToS() {
  const y = scrollY; if (y <= anchors[0]) return 0; const n = anchors.length - 1; if (y >= anchors[n]) return n;
  for (let i = 0; i < n; i++) if (y < anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
  return n;
}
let sSmooth = 0, mx = 0, my = 0, pmx = 0, pmy = 0;
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; } }, { passive: true });

const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), tmp = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
let lastMoodKey = '';
function updateCamera(s) {
  const n = KEYS.length - 1; const i = Math.min(Math.floor(s), n - 1); const f = s - i;
  const fe = smooth(0.18, 0.88, f); const u = (i + fe) / n;
  pCurve.getPoint(u, camPos); tCurve.getPoint(u, camTgt);
  // portrait screens: pull back
  const aspect = innerWidth / innerHeight; if (aspect < 1) { tmp.subVectors(camPos, camTgt).multiplyScalar(lerp(1.0, 1.55, smooth(1, 0.45, aspect))); camPos.copy(camTgt).add(tmp); }
  // gentle parallax
  pmx += (mx - pmx) * 0.05; pmy += (my - pmy) * 0.05;
  tmp.subVectors(camTgt, camPos).normalize(); right.crossVectors(tmp, THREE.Object3D.DEFAULT_UP).normalize(); up.crossVectors(right, tmp).normalize();
  const dist = camPos.distanceTo(camTgt); const amt = dist * 0.035;
  camPos.addScaledVector(right, pmx * amt).addScaledVector(up, -pmy * amt * 0.6);
  camera.position.copy(camPos); camera.lookAt(camTgt);
  const a0 = KEYS[i].sh, a1 = KEYS[Math.min(i + 1, n)].sh; const sh = innerWidth > 900 ? lerp(a0, a1, fe) : 0;
  const m0 = KEYS[i].my ?? 0.14, m1 = KEYS[Math.min(i + 1, n)].my ?? 0.14; const shy = innerWidth <= 900 && aspect < 1 ? lerp(m0, m1, fe) : 0;
  camera.setViewOffset(innerWidth, innerHeight, sh * innerWidth, shy * innerHeight, innerWidth, innerHeight);
  const key = i + ':' + fe.toFixed(3); if (key !== lastMoodKey) { lastMoodKey = key; applyMood(i, fe); }
  return { i, fe };
}

/* ───────── HTML labels anchored to 3D points ───────── */
const labels = [...document.querySelectorAll('[data-anchor]')].map((el) => ({ el, p: new THREE.Vector3(...el.dataset.anchor.split(',').map(Number)), ch: +el.dataset.show }));
const pv = new THREE.Vector3();
function updateLabels(s) {
  const overview = innerWidth > 900 ? 1 - smooth(0.15, 0.55, s) : 0;
  for (const L of labels) { const vis = Math.max(1 - smooth(0.12, 0.42, Math.abs(s - L.ch)), overview);
    pv.copy(L.p).project(camera); const off = pv.z > 1 || Math.abs(pv.x) > 1.1 || Math.abs(pv.y) > 1.1;
    L.el.style.opacity = off ? 0 : vis.toFixed(3); L.el.classList.toggle('live', !off && vis > 0.2);
    L.el.style.transform = 'translate(' + ((pv.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px,' + ((-pv.y * 0.5 + 0.5) * innerHeight).toFixed(1) + 'px)'; }
  dimGroup.userData.m.opacity = 0.85 * (1 - smooth(0.15, 0.5, Math.abs(s - 3)));
}

/* ───────── UI sync ───────── */
const rail = [...document.querySelectorAll('.rail a')];
const veil = document.querySelector('.veil');
let activeIdx = -1;
function updateUI(s) {
  const a = Math.round(s); if (a !== activeIdx) { activeIdx = a; rail.forEach((r, i) => r.classList.toggle('on', i === a)); }
  if (veil) veil.style.opacity = (smooth(4.2, 5, s) * 0.0).toFixed(3);
}

/* ───────── loop ───────── */
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 46 : 34; camera.updateProjectionMatrix(); measure(); }
addEventListener('resize', resize); resize();
const clock = new THREE.Clock(); let first = true;
function frame() {
  const rawDt = clock.getDelta(), dt = Math.min(rawDt, 0.05), t = clock.elapsedTime;
  const target = scrollToS(); sSmooth += (target - sSmooth) * (1 - Math.pow(0.0009, Math.min(rawDt, 0.5))); if (Math.abs(target - sSmooth) < 1e-4) sSmooth = target;
  updateCamera(sSmooth); updateLabels(sSmooth); updateUI(sSmooth);
  water.material.uniforms.time.value = t * 0.35;
  for (const r of turbineRotors) r.rotation.z -= dt * 1.1;
  for (const sp of steam) { const k = (sp.userData.t + t * 0.025) % 1; sp.position.set(CH.x + k * 26, 126 + k * 55, CH.z - k * 10);
    const sc = 8 + k * 34; sp.scale.set(sc, sc, 1); sp.material.opacity = steamAmt * Math.sin(k * Math.PI) * 0.55; }
  if (envDirty && (Math.abs(target - sSmooth) < 0.002 || first)) refreshEnv();
  if (first || !window.__heroCover) renderer.render(scene, camera);
  if (first) { first = false; window.__chReady && window.__chReady(); }
  requestAnimationFrame(frame);
}
renderer.shadowMap.needsUpdate = true;
requestAnimationFrame(frame);
window.__ch = { renderer, scene, camera };
