import * as THREE from 'three';

/* ---------- geography (1 unit = 1 km, x east, z south) ---------- */
const LON0 = 14.92, LAT0 = 55.14, KX = 63.6, KZ = 111.2;
const ll = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
const COAST = [[14.775,55.300],[14.795,55.290],[14.805,55.278],[14.830,55.262],[14.845,55.247],[14.880,55.236],[14.905,55.226],[14.945,55.215],[14.970,55.216],[14.990,55.205],[15.030,55.190],[15.070,55.172],[15.100,55.157],[15.135,55.143],[15.150,55.130],[15.153,55.110],[15.141,55.085],[15.131,55.062],[15.136,55.045],[15.121,55.030],[15.101,55.010],[15.085,54.990],[15.050,54.994],[15.000,55.004],[14.950,55.015],[14.900,55.028],[14.850,55.040],[14.800,55.050],[14.755,55.062],[14.715,55.080],[14.690,55.098],[14.687,55.120],[14.697,55.150],[14.707,55.180],[14.711,55.205],[14.724,55.225],[14.737,55.245],[14.752,55.268],[14.760,55.287]].map(p => ll(p[0], p[1]));
const ISLETS = [[...ll(15.186,55.320), .42],[...ll(15.193,55.326), .26],[...ll(15.178,55.330), .3]];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; let t = ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz);
  t = Math.max(0, Math.min(1, t)); const x = ax + t * dx - px, z = az + t * dz - pz; return Math.sqrt(x * x + z * z);
}
function polySd(x, z) {
  let d = 1e9, inside = false;
  for (let i = 0, j = COAST.length - 1; i < COAST.length; j = i++) {
    const [xi, zi] = COAST[i], [xj, zj] = COAST[j];
    d = Math.min(d, segDist(x, z, xi, zi, xj, zj));
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  let s = inside ? d : -d;
  for (const [ix, iz, r] of ISLETS) s = Math.max(s, r - Math.hypot(x - ix, z - iz));
  return s;
}
// value noise
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, o = 5) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * (vnoise(x * f, z * f) * 2 - 1); f *= 2.03; a *= .5; } return s; }
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x, z, cx, cz, rx, rz = rx) => Math.exp(-(((x - cx) ** 2) / (2 * rx * rx) + ((z - cz) ** 2) / (2 * rz * rz)));

const SIZE = 64, HALF = SIZE / 2, SDN = 256;
const sdGrid = new Float32Array(SDN * SDN);
for (let j = 0; j < SDN; j++) for (let i = 0; i < SDN; i++) {
  const x = -HALF + (i + .5) / SDN * SIZE, z = -HALF + (j + .5) / SDN * SIZE;
  sdGrid[j * SDN + i] = polySd(x, z);
}
function sdRaw(x, z) {
  const fx = (x + HALF) / SIZE * SDN - .5, fz = (z + HALF) / SIZE * SDN - .5;
  const i = Math.max(0, Math.min(SDN - 2, Math.floor(fx))), j = Math.max(0, Math.min(SDN - 2, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
  const a = sdGrid[j * SDN + i], b = sdGrid[j * SDN + i + 1], c = sdGrid[(j + 1) * SDN + i], d = sdGrid[(j + 1) * SDN + i + 1];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const sdN = (x, z) => sdRaw(x, z) + fbm(x * .45 + 3.1, z * .45 - 1.7, 4) * .5 + fbm(x * 1.7, z * 1.7, 3) * .14 + fbm(x * 5, z * 5, 2) * .03;

const [AX, AZ] = ll(14.905, 55.122);   // Almindingen / Rytterknægten
const [HKX, HKZ] = ll(14.772, 55.284); // Hammerknuden
function H(x, z) {
  const s = sdN(x, z);
  if (s < 0) return Math.max(-1.6, s * .55) - .04;
  const north = ss(-4, -12, z), south = ss(3, 13, z);
  let h = .035 + .32 * (1 - Math.exp(-s / 2.4));
  h += 1.0 * gauss(x, z, AX, AZ, 7.5, 5.8);
  h += .25 * gauss(x, z, -9, -6, 5, 7);
  const east = ss(-4, 5, x);
  h += north * .62 * (1 - .5 * east) * ss(0, .9 + 1.1 * east, s);                 // granite cliffs, softer to the east
  h += .55 * gauss(x, z, HKX, HKZ, 1.3) * ss(0, .5, s);
  h += (1 - south) * .5 * ss(0, .5, s) * ss(-1, -8, z) * .5;
  h *= 1 - .6 * south;
  h += fbm(x * .3, z * .3) * .15 * ss(0, 1.4, s) * (1 - .6 * south);
  h += (Math.abs(fbm(x * 1.6 + 9, z * 1.6)) * .13 + Math.abs(fbm(x * 4 + 2, z * 4)) * .025) * north * (1 - .5 * east) * ss(0, .5, s); // knobbly granite
  const dune = ss(8, 15, z) * ss(4, 7, x) * (1 - ss(0, 1.6, s) * .0);
  h += dune * (.05 * Math.sin(x * 9 + Math.sin(z * 3) * 2) * ss(1.6, .2, s));
  const ek = Math.abs((x - AX - 1.2) * .55 - (z - AZ + .6) * .83); h -= .22 * ss(.35, 0, ek) * gauss(x, z, AX + 1.2, AZ - .6, 2.2);
  h += Math.abs(fbm(x * .5 + 4, z * .5 - 7, 3)) * -.08 * ss(0, 2, s);
  const soft = .22 + .78 * ss(0, 1.5, s); const keep = north * (1 - .55 * east);
  h *= soft + (1 - soft) * keep;
  return (h * 1.35) * ss(-.02, .12, s) + .02;
}

/* =====================================================================
   Experience layer – relief model, water, light moods, scroll camera
   ===================================================================== */
const VSCALE = 0.62;                       // vertical exaggeration of the relief
function Hs(x, z, sIn) {
  const s = sIn === undefined ? sdN(x, z) : sIn;
  const sea = Math.max(-1.6, s * .35) - .02;
  if (s <= 0) return sea * VSCALE;
  const k = ss(0, .32, s);
  return (sea + (H(x, z) - sea) * k) * VSCALE;
}
const isMobile = matchMedia('(max-width: 760px)').matches;
const canvas = document.getElementById('scene');
const loaderFill = document.getElementById('loaderFill');
const setLoad = v => { loaderFill.style.width = (v * 100).toFixed(0) + '%'; };
const tick = () => new Promise(r => setTimeout(r, 0));

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xe6e4dc, 0.01);
const camera = new THREE.PerspectiveCamera(isMobile ? 46 : 34, innerWidth / innerHeight, 0.1, 900);

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0xdfe6ea, 0xb9a68a, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 160;
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);

/* ---------- sky dome ---------- */
const skyU = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; }',
  fragmentShader: 'uniform vec3 uTop,uHorizon,uSunDir,uSunCol; varying vec3 vDir; void main(){ vec3 d=normalize(vDir); float t=pow(clamp(d.y,0.,1.),.55); vec3 c=mix(uHorizon,uTop,t); float s=max(dot(d,normalize(uSunDir)),0.); c+=uSunCol*(pow(s,6.)*.18+pow(s,90.)*.35); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
scene.add(sky);

/* ---------- relief terrain ---------- */
const TX0 = -17.5, TX1 = 19.5, TZ0 = -23, TZ1 = 19;
const SX = isMobile ? 160 : 220, SZ = Math.round(SX * (TZ1 - TZ0) / (TX1 - TX0));
const [AX2, AZ2] = ll(14.905, 55.122);
function forest(x, z, s) {
  const n = fbm(x * .55 + 20, z * .55, 4) * .9 + fbm(x * 2.2, z * 2.2, 2) * .25;
  let m = ss(1.0, .55, Math.hypot((x - AX2) / 6.4, (z - AZ2) / 3.7) + n * .33);
  const blob = (cx, cz, r) => { m = Math.max(m, ss(1, .5, Math.hypot(x - cx, z - cz) / r + n * .3)); };
  blob(...ll(14.85, 55.19), 2.4);    // Rø Plantage
  blob(...ll(15.075, 55.085), 2.1);  // Paradisbakkerne
  blob(...ll(15.075, 55.010), 1.5);  // Dueodde klitplantage
  blob(...ll(14.79, 55.285), 1.0);   // Hammeren
  blob(...ll(14.99, 55.03), 1.6);    // Pedersker/Strandmarken woods
  return m * ss(.25, 1.1, s);
}
// ridged granite jag along the north coast / Hammerknuden – sharper sea cliffs
function rockJag(x, z, s) {
  if (s <= 0) return 0;
  const north = ss(-4, -12, z), east = ss(-4, 5, x);
  const hk = gauss(x, z, HKX, HKZ - .2, 2.6, 4.2);
  const w = Math.max(north * (1 - .6 * east), hk);
  if (w < .01) return 0;
  const r1 = 1 - Math.abs(fbm(x * 3.1 + 7, z * 3.1 - 2, 3)); const r2 = 1 - Math.abs(fbm(x * 8.3 - 3, z * 8.3, 2));
  return w * (r1 * r1 * .06 + r2 * r2 * .025) * ss(0, .25, s) * VSCALE;
}
let gridH = null, gX0 = 0, gZ0 = 0, gDX = 1, gDZ = 1;
function mH(x, z) {        // height of the rendered terrain mesh (bilinear on the grid)
  const fx = (x - gX0) / gDX, fz = (z - gZ0) / gDZ;
  const i = Math.max(0, Math.min(SX - 1, Math.floor(fx))), j = Math.max(0, Math.min(SZ - 1, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), W = SX + 1;
  const a = gridH[j * W + i], b = gridH[j * W + i + 1], c = gridH[(j + 1) * W + i], d = gridH[(j + 1) * W + i + 1];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/* land-use overlay: roads, towns, runway – painted once from real coordinates */
function landTexture() {
  const W = isMobile ? 1024 : 2048, Hc = Math.round(W * (TZ1 - TZ0) / (TX1 - TX0));
  const c = document.createElement('canvas'); c.width = W; c.height = Hc; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, Hc);
  const px = (lo, la) => { const [x, z] = ll(lo, la); return [(x - TX0) / (TX1 - TX0) * W, (z - TZ0) / (TZ1 - TZ0) * Hc]; };
  const kpx = W / (TX1 - TX0);
  g.globalCompositeOperation = 'lighter';
  // towns (green channel): soft urban ground
  for (const [lo, la, r] of TOWN_DEF.map(t => [t[1], t[2], t[3]])) {
    const [cx, cy] = px(lo, la); const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r * kpx);
    gr.addColorStop(0, 'rgba(0,200,0,1)'); gr.addColorStop(.6, 'rgba(0,120,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r * kpx, 0, 7); g.fill();
  }
  // roads (red channel)
  g.strokeStyle = 'rgb(255,0,0)'; g.lineJoin = g.lineCap = 'round';
  const ROADS = [
    [[14.705,55.101],[14.716,55.14],[14.725,55.183],[14.745,55.23],[14.775,55.26],[14.802,55.276]],
    [[14.705,55.101],[14.80,55.115],[14.88,55.14],[14.93,55.17],[14.9717,55.2117]],
    [[14.705,55.101],[14.80,55.085],[14.919,55.071],[15.02,55.065],[15.124,55.061]],
    [[14.802,55.276],[14.86,55.245],[14.92,55.226],[14.9717,55.2117],[15.03,55.185],[15.09,55.155],[15.138,55.135],[15.133,55.10],[15.124,55.061]],
    [[15.124,55.061],[15.112,55.031],[15.095,55.003]],
    [[14.919,55.071],[14.92,55.12],[14.93,55.17]],
    [[14.705,55.101],[14.79,55.17],[14.80,55.23],[14.802,55.276]],
    [[14.75,55.068],[14.85,55.048],[14.96,55.03],[15.05,55.02],[15.112,55.031]],
    [[14.88,55.14],[14.96,55.12],[15.05,55.12],[15.138,55.135]],
    [[14.79,55.17],[14.86,55.20],[14.92,55.226]],
    [[14.93,55.17],[15.03,55.16],[15.09,55.155]]
  ];
  for (const [k, r] of ROADS.entries()) { g.lineWidth = Math.max(1.2, kpx * (k < 4 ? .03 : .022)); g.beginPath(); r.forEach((p, i) => { const [a, b] = px(...p); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); }
  // airport runway 11/29 + apron (blue channel)
  g.strokeStyle = 'rgb(0,0,255)'; g.lineWidth = kpx * .07; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(...px(14.738, 55.0675)); g.lineTo(...px(14.779, 55.0585)); g.stroke();
  g.lineWidth = kpx * .035; g.beginPath(); g.moveTo(...px(14.742, 55.0655)); g.lineTo(...px(14.775, 55.0578)); g.stroke();
  g.fillStyle = 'rgb(0,0,200)'; const [ax, ay] = px(14.753, 55.0662); g.fillRect(ax - kpx * .08, ay - kpx * .03, kpx * .16, kpx * .06);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.NoColorSpace;
  return t;
}

const TERRAIN_GLSL = String.raw`
varying float vForest; varying vec3 vWPos; varying vec3 vWN;
uniform sampler2D uLand; uniform vec4 uLandBox;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ return vec2(h21(p), h21(p+17.31)); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),u.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),u.x), u.y); }
vec3 voro(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 mg, mr; float md=8.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=h22(i+g)*.9; vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } }
  md=8.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(float(x),float(y)); vec2 o=h22(i+g)*.9; vec2 r=g+o-f; if(dot(mr-r,mr-r)>.00001) md=min(md, dot(.5*(mr+r), normalize(r-mr))); }
  return vec3(h21(i+mg), md, h21(i+mg+5.3)); }
float wor(vec2 p){ vec2 i=floor(p), f=fract(p); float d=1.5; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 r=g+h22(i+g)*.85-f; d=min(d,dot(r,r)); } return sqrt(d); }
vec3 sr(vec3 c){ return pow(c, vec3(2.2)); }
float detailH(vec2 p, float fo, float rk, float sa){
  float h = 0.;
  if(rk>.01){ float r0=1.-abs(vn(p*4.5+1.)*2.-1.); float r1=1.-abs(vn(p*13.)*2.-1.); float r2=1.-abs(vn(p*37.+3.)*2.-1.); h += rk*(r0*r0*.03 + r1*r1*.014 + r2*r2*.006 + smoothstep(.4,.6,vn(p*9.))*.006 + vn(p*95.)*.0016); }
  if(fo>.01){ float w=wor(p*36.); h += fo*((1.-w*w)*.011 + vn(p*6.)*.010); }
  if(sa>.01){ h += sa*(sin(p.x*48.+sin(p.y*11.)*2.5+vn(p*5.)*5.)*.0011 + vn(p*8.)*.005); }
  h += vn(p*24.)*.0012;
  return h;
}
`;
const TERRAIN_COLOR = 'float gRough; vec3 gN;\n{\n' + String.raw`
float hh = vWPos.y; vec3 Nw = normalize(vWN); float slope = 1. - Nw.y; vec2 p = vWPos.xz;
float dist = length(cameraPosition - vWPos);
vec4 land = texture2D(uLand, (p - uLandBox.xy) / uLandBox.zw);
float north = smoothstep(-4., -12., p.y), east = smoothstep(-4., 5., p.x);
vec2 dk = (p - vec2(HKX_, HKZ_)) / vec2(2.4, 3.6); float hk = exp(-dot(dk, dk) * .5);
float rock = smoothstep(.22, .5, slope + (vn(p*5.)-.5)*.12);
rock = max(rock, north*(1.-east*.7)*(1.-smoothstep(.03, .2, hh + (vn(p*3.)-.5)*.08)));
rock = max(rock, hk*smoothstep(.42, .62, vn(p*6.) + slope*.8));
rock = clamp(rock, 0., 1.);
float beach = 1. - smoothstep(.012, .04, hh + (vn(p*2.5)-.5)*.025);
float due = smoothstep(9., 14., p.y) * smoothstep(5., 8., p.x);
float duneZone = due * (1. - smoothstep(.05, .16, hh + (vn(p*4.)-.5)*.04));
float sandM = clamp(max(beach*(1.-rock), duneZone), 0., 1.) * (1. - smoothstep(.2, .6, vForest)*.85);
float fo = vForest * (1. - rock*.7) * (1. - sandM*.6);
// field patchwork + hedgerows
float ra = floor(vn(p*.25)*4.)*.8; mat2 RR = mat2(cos(ra), -sin(ra), sin(ra), cos(ra)); vec2 pr = RR*p;
vec3 vc = voro(pr*vec2(2.4, 4.2)); float ang = ra + (vc.z > .5 ? 0. : 1.5708); vec2 sd2 = vec2(cos(ang), sin(ang));
float strip = floor(dot(p, sd2)*9. + vc.x*7.); float ft = h21(vec2(vc.x*91., strip*.37 + vc.x*13.));
vec2 cell = vec2(vc.x*57., strip);
vec3 field = ft < .25 ? sr(vec3(.50,.57,.36)) : ft < .45 ? sr(vec3(.60,.62,.43)) : ft < .62 ? sr(vec3(.74,.69,.52)) : ft < .8 ? sr(vec3(.67,.63,.47)) : sr(vec3(.60,.53,.43));
field = mix(field, sr(vec3(.62,.61,.47)), .25 + .2*smoothstep(10., 40., dist));
field *= .94 + .1*vn(p*13. + cell*3.);
float edge = vc.y;
float hedge = (1. - smoothstep(.0, .035, edge)) * step(.6, fract(vc.x*7.31));
float bound = 1. - smoothstep(.0, .02, edge);
float stripLine = 1. - smoothstep(.0, .06, abs(fract(dot(p, sd2)*9. + vc.x*7.) - .5) - .44);

field *= 1. - stripLine*.05*(1.-smoothstep(8., 25., dist));
field *= 1. - bound*.06;
vec3 col = mix(field, sr(vec3(.36,.41,.28)), hedge*.45*(1.-smoothstep(16., 45., dist)*.6));
col = mix(col, sr(vec3(.50,.50,.37)), hk*.55);                         // heath on Hammerknuden
// forest canopy: conifer + beech, crown clusters
float wv = wor(p*36.); float spec = vn(p*2.3 + 11.);
vec3 fc = mix(sr(vec3(.24,.31,.23)), sr(vec3(.35,.42,.27)), smoothstep(.3, .7, spec)) * (.8 + .4*(1.-wv*wv)*(1.-smoothstep(15.,40.,dist)*.6)) * (.92 + .16*vn(p*9.));
col = mix(col, fc, smoothstep(.05, .75, fo + (vn(p*4.)-.5)*.25));
// weathered granite: grey with ochre/rose feldspar
float streak = vn(vec2((p.x+p.y)*38., hh*2.5));
vec3 gran = mix(sr(vec3(.47,.48,.49)), sr(vec3(.58,.54,.52)), vn(p*8.)*.6) * (.78 + .3*streak) * mix(.7, 1., smoothstep(.0, .06, hh)) * (.8 + .35*vn(p*55.)) * (.9 + .2*vn(vec2(p.x+p.y, hh*40.)));
gran = mix(gran, sr(vec3(.36,.40,.28)), smoothstep(.5,.75,vn(p*11.+4.))*smoothstep(.75,.35,slope)*.8);   // grass & heather on ledges  // lichen/moss on ledges
col = mix(col, gran, rock);
// sand: beaches + white Dueodde dunes with marram grass
vec3 sand = mix(sr(vec3(.86,.81,.70)), sr(vec3(.99,.98,.95)), due) * (.96 + .06*vn(p*40.));
col = mix(col, sand, sandM);
float mg = due * smoothstep(.035, .08, hh) * smoothstep(.42, .62, vn(p*10.)) * (1.-fo);
col = mix(col, sr(vec3(.64,.64,.47)), mg*.65);
col *= mix(1., .8, (1. - smoothstep(.0, .012, hh))*sandM);           // wet sand line
// towns, roads, runway
float bh = h21(floor(p*55.));
vec3 urban = mix(sr(vec3(.60,.58,.55)), sr(vec3(.55,.40,.33)), step(.55, bh));
col = mix(col, urban, land.g*.7);
col = mix(col, sr(vec3(.70,.68,.64)), land.r*.85);
col = mix(col, sr(vec3(.34,.34,.34)), land.b);
// faint survey contours – only from far away, they fade as you descend
float cv = hh / .05; float fw = fwidth(cv); float dl = abs(fract(cv+.5)-.5);
float ln = (1. - smoothstep(0., fw*1.25, dl)) * (1.-smoothstep(.35,.7,fw));
float major = 1. - step(.5, mod(floor(cv+.5), 5.));
col *= 1. - ln*(.05 + .07*major)*smoothstep(.008,.03,hh)*smoothstep(18., 40., dist);
col = mix(col*vec3(.80,.78,.74), col, smoothstep(-.02,.035,hh));
diffuseColor.rgb = col;
gRough = mix(.94, .97, fo); gRough = mix(gRough, .82, rock); gRough = mix(gRough, .55, (1.-smoothstep(.0,.012,hh))*sandM); gRough = mix(gRough, .7, land.b);
gN = Nw;
float df = 1. - smoothstep(14., 42., dist);
if (df > 0.) {
  float e = .0025;
  float h0 = detailH(p, fo, rock, sandM), hx = detailH(p+vec2(e,0.), fo, rock, sandM), hz = detailH(p+vec2(0.,e), fo, rock, sandM);
  gN = normalize(Nw - vec3((hx-h0)/e, 0., (hz-h0)/e) * df);
}

}`.replace('HKX_', HKX.toFixed(3)).replace('HKZ_', HKZ.toFixed(3));

const [HSX, HSZ] = ll(14.7605, 55.2711); const HSY = 1.0;
async function buildTerrain() {
  const geo = new THREE.PlaneGeometry(TX1 - TX0, TZ1 - TZ0, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((TX0 + TX1) / 2, 0, (TZ0 + TZ1) / 2);
  const pos = geo.attributes.position, n = pos.count;
  const fa = new Float32Array(n); gridH = new Float32Array(n);
  gX0 = pos.getX(0); gZ0 = pos.getZ(0); gDX = pos.getX(1) - gX0; gDZ = pos.getZ(SX + 1) - gZ0;
  const rowsPerChunk = Math.ceil((SZ + 1) / 16);
  for (let r0 = 0; r0 <= SZ; r0 += rowsPerChunk) {
    for (let r = r0; r < Math.min(SZ + 1, r0 + rowsPerChunk); r++) for (let c = 0; c <= SX; c++) {
      const i = r * (SX + 1) + c, x = pos.getX(i), z = pos.getZ(i);
      const s = sdN(x, z);
      let h = Hs(x, z, s) + rockJag(x, z, s);
      const f = s > 0 ? forest(x, z, s) : 0;
      if (f > 0) h += f * (.022 + .03 * vnoise(x * 13, z * 13) + .012 * vnoise(x * 31, z * 31));   // soft canopy relief
      { const dx = (x - HSX) / .42, dz = (z - HSZ) / .95; const w = Math.exp(-(dx * dx + dz * dz) * 1.6); if (w > .01 && s > .15) h = h + (HSY - h) * w * ss(.15, .45, s); }
      h = h < 0 ? Math.max(h, -1.2) : h;
      pos.setY(i, h); gridH[i] = h;
      fa[i] = f;
    }
    setLoad(.08 + .62 * r0 / SZ); await tick();
  }
  geo.setAttribute('aForest', new THREE.BufferAttribute(fa, 1));
  geo.computeVertexNormals();
  const landTex = landTexture();
  const mat = new THREE.MeshStandardMaterial({ roughness: .93, metalness: 0, color: 0xffffff });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uLand = { value: landTex }; sh.uniforms.uLandBox = { value: new THREE.Vector4(TX0, TZ0, TX1 - TX0, TZ1 - TZ0) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aForest; varying float vForest; varying vec3 vWPos; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvForest = aForest; vWPos = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + TERRAIN_GLSL)
      .replace('#include <color_fragment>', TERRAIN_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
}

/* ---------- towns, farms & landmarks (built on the rendered terrain) ---------- */
// [name, lon, lat, radius km, houses, roof palette]
const TOWN_DEF = [
  ['Rønne', 14.708, 55.100, .95, 560, 0], ['Hasle', 14.716, 55.183, .32, 80, 0], ['Allinge', 14.800, 55.274, .34, 95, 0], ['Sandvig', 14.778, 55.286, .2, 45, 0],
  ['Gudhjem', 14.9705, 55.2105, .26, 150, 1], ['Svaneke', 15.137, 55.135, .3, 90, 1], ['Nexø', 15.118, 55.062, .55, 210, 0], ['Aakirkeby', 14.919, 55.071, .36, 100, 0],
  ['Snogebæk', 15.108, 55.031, .24, 50, 1], ['Tejn', 14.836, 55.249, .17, 32, 0], ['Østerlars', 14.957, 55.176, .15, 22, 1], ['Klemensker', 14.80, 55.17, .2, 35, 0]
];
let rngS = 7; const rnd = () => { rngS = (rngS * 16807) % 2147483647; return (rngS - 1) / 2147483646; };
const WALLS = ['#efe9dc', '#f1e6c2', '#e8cc8a', '#e0b56e', '#cf7a58', '#f2ede2', '#ecdfc3', '#f0e2b0'].map(c => new THREE.Color(c));
const ROOFS = [['#8d4630', '#9a5236', '#7e3f2c', '#3d3d40', '#4a4642', '#a15b3c'], ['#8d4630', '#9a5236', '#a15b3c', '#7e3f2c', '#8a4a33', '#3d3d40']].map(a => a.map(c => new THREE.Color(c)));
const houses = [];   // {x,z,ry,len,wid,wallH,roofH,wc,rc}
function slopeAt(x, z) { const e = .02; return Math.hypot(mH(x + e, z) - mH(x - e, z), mH(x, z + e) - mH(x, z - e)) / (2 * e); }
function addHouse(x, z, ry, len, wid, wallH, roofH, wc, rc) { houses.push({ x, z, ry, len, wid, wallH, roofH, wc, rc }); }
function genTowns() {
  for (const [name, lo, la, R, N, pal] of TOWN_DEF) {
    const [cx, cz] = ll(lo, la); const ang = rnd() * Math.PI; const ca = Math.cos(ang), sa = Math.sin(ang);
    const used = new Set(); const sp = name === 'Gudhjem' ? .03 : .026; let tries = 0, made = 0;
    while (made < N * 1.8 && tries++ < N * 20) {
      const rr = R * Math.sqrt(-2 * Math.log(1 - rnd() * .95)) * .55, th = rnd() * 6.283;
      let lx = Math.cos(th) * rr, lz = Math.sin(th) * rr;
      const gi = Math.round(lx / sp), gj = Math.round(lz / (sp * 1.5)); const key = gi + ',' + gj; if (used.has(key)) continue;
      lx = gi * sp + (rnd() - .5) * .006; lz = gj * sp * 1.5 + (rnd() - .5) * .006;
      const x = cx + lx * ca - lz * sa, z = cz + lx * sa + lz * ca;
      if (sdN(x, z) < .045 || slopeAt(x, z) > 1.1) continue;
      used.add(key); made++;
      const big = rnd() < .12, gud = name === 'Gudhjem';
      addHouse(x, z, -ang + (rnd() < .5 ? 0 : Math.PI / 2) + (rnd() - .5) * .12, (big ? .034 : .022) + rnd() * .008, (big ? .016 : .012) + rnd() * .003,
        .0045 + rnd() * .002 + (big ? .002 : 0), .005 + rnd() * .002, WALLS[Math.floor(rnd() * WALLS.length)], ROOFS[pal][Math.floor(rnd() * ROOFS[pal].length)]);
    }
  }
  // Bornholm's four-winged farmsteads scattered over the farmland
  let farms = 0, tries = 0;
  while (farms < (isMobile ? 160 : 260) && tries++ < 6000) {
    const x = TX0 + rnd() * (TX1 - TX0), z = TZ0 + rnd() * (TZ1 - TZ0); const s = sdN(x, z);
    if (s < .5 || forest(x, z, s) > .15 || slopeAt(x, z) > .5) continue;
    if (TOWN_DEF.some(t => { const [tx, tz] = ll(t[1], t[2]); return Math.hypot(x - tx, z - tz) < t[3] * 1.1; })) continue;
    if (z > 10 && x > 6) continue;   // dunes
    const ry = rnd() * Math.PI, c = Math.cos(ry), sN = Math.sin(ry), L = .05 + rnd() * .015, wc = rnd() < .7 ? WALLS[0] : WALLS[2], rc = rnd() < .25 ? ROOFS[0][4] : ROOFS[0][Math.floor(rnd() * 3)];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, ox = Math.cos(a) * L * .5, oz = Math.sin(a) * L * .5;
      addHouse(x + ox * c - oz * sN, z + ox * sN + oz * c, -ry - a + Math.PI / 2, L * (k % 2 ? .9 : 1.05), .013, .0045, .0055, wc, rc);
    }
    farms++;
  }
}
function buildHouses() {
  const n = houses.length;
  const body = new THREE.BoxGeometry(1, 1, 1); body.translate(0, .5, 0);
  const rs = new THREE.Shape([new THREE.Vector2(-.56, 0), new THREE.Vector2(.56, 0), new THREE.Vector2(0, 1)]);
  const roof = new THREE.ExtrudeGeometry(rs, { depth: 1, bevelEnabled: false }); roof.translate(0, 0, -.5); roof.rotateY(Math.PI / 2);
  const wm = new THREE.MeshStandardMaterial({ roughness: .9, emissive: 0x3a352c }), rm = new THREE.MeshStandardMaterial({ roughness: .8, emissive: 0x24140e });
  const IW = new THREE.InstancedMesh(body, wm, n), IR = new THREE.InstancedMesh(roof, rm, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc3 = new THREE.Vector3(), p3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  houses.forEach((h, i) => {
    const c = Math.cos(h.ry), s = Math.sin(h.ry); let lo = 1e9, hi = -1e9;
    for (const [a, b] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { const y = mH(h.x + a * h.len * c + b * h.wid * s, h.z - a * h.len * s + b * h.wid * c); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const base = lo - .003, top = hi + h.wallH;
    q.setFromAxisAngle(Y, h.ry);
    m.compose(p3.set(h.x, base, h.z), q, sc3.set(h.len, top - base, h.wid)); IW.setMatrixAt(i, m); IW.setColorAt(i, h.wc);
    m.compose(p3.set(h.x, top, h.z), q, sc3.set(h.len * 1.04, h.roofH, h.wid * 1.08)); IR.setMatrixAt(i, m); IR.setColorAt(i, h.rc);
  });
  for (const I of [IW, IR]) { I.castShadow = false; I.receiveShadow = true; I.instanceMatrix.needsUpdate = true; scene.add(I); }
}

// shared materials for landmarks
function weatheredStone(hex) {
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: .96 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = (modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; float s21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat cr = floor(vSP.y*90.); float bk = s21(vec2(floor((vSP.x+vSP.z)*55. + s21(vec2(cr,1.))*3.), cr));\nfloat mort = smoothstep(.08,.0,abs(fract(vSP.y*90.)-.5)-.38)*.5;\ndiffuseColor.rgb *= (.82 + .3*bk) * (1. - mort*.18);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.33,.24), smoothstep(.6,.95,s21(floor(vSP.xz*400.)))*.35);');
  };
  return mat;
}
const MAT = {
  stone: weatheredStone(0xa49c90), pier: weatheredStone(0xb3ada3), white: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .8 }),
  slate: new THREE.MeshStandardMaterial({ color: 0x35343a, roughness: .7 }), tile: new THREE.MeshStandardMaterial({ color: 0x8f4a33, roughness: .8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: .5, metalness: .3 }), glass: new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: .15, metalness: .4, emissive: 0x332a1a }),
  hullBlue: new THREE.MeshStandardMaterial({ color: 0x1f3550, roughness: .6 })
};
const L3 = [];   // every landmark mesh, for shadows
function put(geo, mat, x, y, z, ry = 0) { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.y = ry; me.castShadow = me.receiveShadow = true; scene.add(me); L3.push(me); return me; }
function boxAt(x, z, w, h, d, mat, ry = 0, sink = .01) { const g = new THREE.BoxGeometry(w, h + sink, d); g.translate(0, (h + sink) / 2 - sink, 0); return put(g, mat, x, mH(x, z), z, ry); }
// wall slab with arched window openings and a broken (weathered) top edge
function ruinWall(w, h, th, windows, broken, gable) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, -.03); s.lineTo(w / 2, -.03);
  const steps = 9; const tops = [];
  for (let i = 0; i <= steps; i++) { const f = i / steps; let y = gable ? h + gable * (1 - Math.abs(f * 2 - 1)) : h; y *= 1 - broken * rnd() * (i % 3 ? .5 : 1); tops.push([w / 2 - f * w, y]); }
  tops.forEach(([x, y]) => s.lineTo(x, y)); s.lineTo(-w / 2, -.03);
  for (const [cx, cy, ww, hh] of windows) { const p = new THREE.Path(); p.moveTo(cx - ww / 2, cy); p.lineTo(cx + ww / 2, cy); p.lineTo(cx + ww / 2, cy + hh); p.absarc(cx, cy + hh, ww / 2, 0, Math.PI, false); p.lineTo(cx - ww / 2, cy); s.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -th / 2); return g;
}
function shoreFrame(lo, la) {   // walk from a town to the waterline; returns shore point, seaward normal n and tangent t
  let [x, z] = ll(lo, la); const e = .03;
  for (let k = 0; k < 400 && sdN(x, z) > 0; k++) { const gx = sdN(x + e, z) - sdN(x - e, z), gz = sdN(x, z + e) - sdN(x, z - e); const l = Math.hypot(gx, gz) || 1; x -= gx / l * .01; z -= gz / l * .01; }
  const gx = sdN(x + .15, z) - sdN(x - .15, z), gz = sdN(x, z + .15) - sdN(x, z - .15), l = Math.hypot(gx, gz) || 1;
  const n = [-gx / l, -gz / l]; return { x, z, n, t: [-n[1], n[0]] };
}
function pier(ax, az, bx, bz, w, mat = MAT.pier, top = .012) {
  const len = Math.hypot(bx - ax, bz - az), g = new THREE.BoxGeometry(len, top + .08, w); g.translate(0, (top - .08) / 2, 0);
  return put(g, mat, (ax + bx) / 2, 0, (az + bz) / 2, -Math.atan2(bz - az, bx - ax));
}
const F = (f, a, b) => [f.x + f.n[0] * a + f.t[0] * b, f.z + f.n[1] * a + f.t[1] * b];   // point a km seaward, b km along shore

function buildLandmarks() {
  /* Hammershus – elongated ruin on the Hammerknuden ridge above the sea cliffs */
  {
    const [hx, hz] = ll(14.7598, 55.2711);
    const ring = [[-.09, -.37], [.05, -.35], [.11, -.17], [.13, .08], [.09, .29], [-.01, .37], [-.1, .26], [-.13, .02], [-.12, -.2]];
    const scl = 1.3;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const L = Math.hypot(bx - ax, bz - az) * scl, pieces = Math.max(3, Math.round(L / .022));
      for (let k = 0; k < pieces; k++) {
        if (rnd() < .05) continue;
        const f0 = k / pieces, f1 = (k + 1) / pieces, fm = (f0 + f1) / 2;
        const x = hx + (ax + (bx - ax) * fm) * scl, z = hz + (az + (bz - az) * fm) * scl;
        const hgt = .05 * (.35 + .65 * vnoise(i * 3.7 + fm * 2.2, 1.3)) * (.9 + .1 * rnd()) * (i === 0 || i === 1 ? 1.2 : 1);
        boxAt(x, z, L / pieces + .003, hgt, .018, MAT.stone, -Math.atan2(bz - az, bx - ax), .03);
      }
      // round flanking towers at some corners
      if (i % 3 === 1) { const g = new THREE.CylinderGeometry(.026, .03, .1, 16); g.translate(0, .02, 0); const x = hx + ax * scl, z = hz + az * scl; put(g, MAT.stone, x, mH(x, z), z); }
    }
    // Manteltårnet – tall square keep with window openings, one corner fallen
    const [mx, mz] = [hx - .005, hz - .27 * scl];
    const tw = .085, th = .19, mb = mH(mx, mz) - .03;
    const faces = [[0, -tw / 2, 0], [tw / 2, 0, Math.PI / 2], [0, tw / 2, Math.PI], [-tw / 2, 0, -Math.PI / 2]];
    faces.forEach(([ox, oz, r], k) => {
      const g = ruinWall(tw + .013, th * (k === 2 ? .7 : 1), .013, [[0, .075, .015, .02], [0, .135, .013, .014], [-.024, .035, .01, .014], [.022, .1, .01, .012]], k === 2 ? .35 : .12, 0);
      const me = put(g, MAT.stone, mx + ox, mb, mz + oz, r);
    });
    // gable walls of the great hall and chapel in the inner bailey
    [[.02, -.08, .4, .08], [-.035, .06, 1.75, .07], [.045, .14, .2, .06], [-.01, .22, 1.5, .05]].forEach(([ox, oz, r, w], k) => {
      const x = hx + ox * scl, z = hz + oz * scl;
      const g = ruinWall(w * 1.6, .06, .013, [[-w * .35, .02, .013, .02], [w * .35, .02, .013, .02], [0, .06, .011, .016]], .15, .04);
      put(g, MAT.stone, x, mH(x, z) - .015, z, r);
      // low foundation of the hall behind each gable
      boxAt(x + Math.sin(r) * .07, z + Math.cos(r) * .07, w * 1.6, .012, .13, MAT.stone, r, .02);
    });
    // gatehouse at the south end
    { const x = hx, z = hz + .35 * scl; const g = ruinWall(.075, .085, .05, [[0, 0, .026, .03]], .1, 0); put(g, MAT.stone, x, mH(x, z) - .02, z, .3); }
  }

  /* Gudhjem – stepped harbour piers, smokehouse chimneys */
  {
    const f = shoreFrame(14.9717, 55.2117);
    const seg = (a0, b0, a1, b1, w, top) => { const [ax, az] = F(f, a0, b0), [bx, bz] = F(f, a1, b1); pier(ax, az, bx, bz, w, MAT.pier, top); };
    seg(-.03, -.10, .15, -.10, .03, .014); seg(.14, -.10, .16, .02, .026, .014);      // west mole hooking east
    seg(-.03, .10, .12, .10, .026, .012);                                             // east mole
    seg(-.02, -.02, .06, -.02, .018, .007); seg(-.02, .03, .045, .03, .016, .005);    // stepped inner quays
    seg(-.03, -.07, -.03, .09, .03, .009);                                            // harbour front
    // smokehouse chimneys (røgeri) west of the harbour
    for (let k = 0; k < 4; k++) {
      const [x, z] = F(f, -.06 - (k % 2) * .02, -.22 - k * .02); const g = new THREE.CylinderGeometry(.0035, .007, .04, 8); g.translate(0, .02, 0);
      put(g, MAT.white, x, mH(x, z) + .008, z);
    }
    boxAt(...F(f, -.07, -.24), .05, .012, .022, MAT.white, -Math.atan2(f.t[1], f.t[0]));
  }

  /* Rønne – ferry harbour with long breakwaters, a docked ferry, Skt. Nicolai church */
  {
    const f = shoreFrame(14.708, 55.100);
    const seg = (a0, b0, a1, b1, w, top = .014) => { const [ax, az] = F(f, a0, b0), [bx, bz] = F(f, a1, b1); pier(ax, az, bx, bz, w, MAT.pier, top); };
    seg(-.04, .30, .42, .30, .04); seg(.41, .30, .48, .0, .035);           // north breakwater
    seg(-.04, -.38, .36, -.38, .04); seg(.35, -.38, .40, -.12, .035);      // south breakwater
    seg(-.04, .12, .26, .12, .05, .01); seg(-.04, -.08, .22, -.08, .05, .01); seg(-.04, -.24, .18, -.24, .045, .01);   // quays
    seg(-.05, -.36, -.05, .29, .06, .01);                                // harbour front
    // ferry (Bornholmslinjen) moored on the quay
    { const [x, z] = F(f, .13, .19); const r = -Math.atan2(f.n[1], f.n[0]); const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = r;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(.30, .03, .052), MAT.white); hull.position.y = .006;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(.302, .008, .054), MAT.hullBlue); stripe.position.y = -.004;
      const sup = new THREE.Mesh(new THREE.BoxGeometry(.19, .026, .046), MAT.white); sup.position.set(-.02, .034, 0);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(.03, .012, .05), MAT.glass); bridge.position.set(.06, .052, 0);
      const fun = new THREE.Mesh(new THREE.BoxGeometry(.022, .022, .016), MAT.hullBlue); fun.position.set(-.07, .058, 0);
      [hull, stripe, sup, bridge, fun].forEach(m => { m.castShadow = m.receiveShadow = true; grp.add(m); }); scene.add(grp); }
    // Skt. Nicolai church on the rise behind the harbour
    { const [x, z] = F(f, -.2, -.05); const r = -Math.atan2(f.t[1], f.t[0]);
      boxAt(x, z, .07, .026, .028, MAT.white, r, .02);
      const rf = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-.016, 0), new THREE.Vector2(.016, 0), new THREE.Vector2(0, .018)]), { depth: .07, bevelEnabled: false }); rf.translate(0, 0, -.035); rf.rotateY(Math.PI / 2);
      put(rf, MAT.tile, x, mH(x, z) + .026, z, r);
      const [tx, tz] = [x - Math.cos(r) * .045, z + Math.sin(r) * .045];
      boxAt(tx, tz, .022, .07, .022, MAT.white, r, .02);
      const sp = new THREE.ConeGeometry(.017, .05, 4); sp.rotateY(Math.PI / 4); put(sp, MAT.slate, tx, mH(tx, tz) + .07 + .025, tz, r);
    }
    // airport terminal
    { const [x, z] = ll(14.7535, 55.0672); boxAt(x, z, .09, .012, .03, MAT.white, .25, .01); }
  }

  /* Østerlars – white round church with its conical roof and buttresses */
  {
    const [x, z] = ll(14.9557, 55.1786); const y = mH(x, z) - .01;
    const g = new THREE.CylinderGeometry(.026, .028, .042, 28); g.translate(0, .021, 0); put(g, MAT.white, x, y, z);
    const cone = new THREE.ConeGeometry(.031, .038, 28); cone.translate(0, .061, 0); put(cone, MAT.slate, x, y, z);
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + .3; const b = new THREE.BoxGeometry(.012, .036, .01); b.translate(0, .018, 0); put(b, MAT.white, x + Math.cos(a) * .029, y, z + Math.sin(a) * .029, -a); }
    boxAt(x + .045, z, .04, .03, .03, MAT.white, 0, .02);   // nave to the east
    const rf = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-.018, 0), new THREE.Vector2(.018, 0), new THREE.Vector2(0, .016)]), { depth: .04, bevelEnabled: false }); rf.translate(0, 0, -.02); rf.rotateY(Math.PI / 2);
    put(rf, MAT.slate, x + .045, mH(x + .045, z) + .03, z);
    const ap = new THREE.CylinderGeometry(.013, .013, .024, 16, 1, false, 0, Math.PI); ap.translate(0, .012, 0); put(ap, MAT.white, x + .065, mH(x + .065, z) - .005, z, 0);
  }

  /* Dueodde Fyr – tall white cylindrical lighthouse in the dunes */
  {
    let [x, z] = ll(15.0911, 54.9944); x -= .62; z -= .1; for (let k = 0; k < 80 && sdN(x, z) < .45; k++) { x -= .004; z -= .012; }
    const y = mH(x, z) - .01, H = .32;
    const tower = new THREE.CylinderGeometry(.014, .018, H, 28); tower.translate(0, H / 2, 0); put(tower, MAT.white, x, y, z);
    const gal = new THREE.CylinderGeometry(.022, .022, .004, 24); gal.translate(0, H + .0015, 0); put(gal, MAT.dark, x, y, z);
    const lan = new THREE.CylinderGeometry(.011, .011, .018, 16); lan.translate(0, H + .013, 0); put(lan, MAT.glass, x, y, z);
    const cap = new THREE.ConeGeometry(.013, .012, 16); cap.translate(0, H + .028, 0); put(cap, MAT.dark, x, y, z);
    boxAt(x + .03, z + .01, .035, .01, .016, MAT.white, .4, .01);
    const rf = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-.009, 0), new THREE.Vector2(.009, 0), new THREE.Vector2(0, .008)]), { depth: .035, bevelEnabled: false }); rf.translate(0, 0, -.0175); rf.rotateY(Math.PI / 2);
    put(rf, MAT.tile, x + .03, mH(x + .03, z + .01) + .01, z + .01, .4);
    window.__fyr = [x, y + H, z];
  }
}

/* ---------- Baltic water ---------- */
const SDT = 512, sdBytes = new Uint8Array(SDT * SDT * 4);
for (let j = 0; j < SDT; j++) for (let i = 0; i < SDT; i++) {
  const x = -HALF + (i + .5) / SDT * SIZE, z = -HALF + (j + .5) / SDT * SIZE;
  const s = sdN(x, z);
  const v = Math.max(0, Math.min(255, Math.round((s + 5) / 10 * 255)));
  const fine = Math.max(0, Math.min(255, Math.round((Math.max(-.6, Math.min(.4, s)) + .6) * 255)));   // high-precision band for the surf line
  const k = (j * SDT + i) * 4; sdBytes[k] = v; sdBytes[k + 1] = fine; sdBytes[k + 3] = 255;
}
const sdTex = new THREE.DataTexture(sdBytes, SDT, SDT, THREE.RGBAFormat);
sdTex.magFilter = THREE.LinearFilter; sdTex.minFilter = THREE.LinearFilter; sdTex.needsUpdate = true;
const waterU = {
  uTime: { value: 0 }, uSd: { value: sdTex }, uSunDir: skyU.uSunDir, uSunCol: { value: new THREE.Color() },
  uDeep: { value: new THREE.Color(0x3d5560) }, uShallow: { value: new THREE.Color(0x8fa8a6) }, uTurq: { value: new THREE.Color(0x5f9c98) },
  uTop: skyU.uTop, uHor: skyU.uHorizon, uFog: { value: new THREE.Color() }, uFogD: { value: .01 }
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: waterU, fog: false,
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: String.raw`
uniform float uTime,uFogD; uniform sampler2D uSd; uniform vec3 uSunDir,uSunCol,uDeep,uShallow,uTurq,uTop,uHor,uFog; varying vec3 vW;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),u.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),u.x), u.y); }
float wh(vec2 p, float t){
  return vn(p*1.7+vec2(t*.22,t*.08))*.5 + vn(p*4.6-vec2(t*.31,-t*.17))*.26 + vn(p*11.+vec2(-t*.55,t*.42))*.13 + vn(p*27.+vec2(t*.8,t*.3))*.06 + vn(p*63.-vec2(t,t*.7))*.03;
}
void main(){
  vec2 uv = (vW.xz + 32.)/64.; float sd = -5., sf = -.6;
  if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){ vec4 s4 = texture2D(uSd, uv); sd = s4.r*10.-5.; sf = s4.g - .6; }
  if(sd > -.55) sd = sf;
  vec2 p = vW.xz; float t = uTime;
  float d = length(vW - cameraPosition); float calm = clamp(d/70.,0.,1.);
  float e = .012; float h0 = wh(p,t);
  vec2 g = vec2(wh(p+vec2(e,0.),t)-h0, wh(p+vec2(0.,e),t)-h0)/e * .055;
  g += vec2(.9,.4)*cos(dot(p,vec2(.9,.4))*2.1 + t*1.1)*.03 + vec2(-.3,1.)*cos(dot(p,vec2(-.3,1.))*3.3 - t*1.4)*.02;
  g *= 1. - calm*.75;
  vec3 n = normalize(vec3(-g.x, 1., -g.y));
  vec3 v = normalize(cameraPosition - vW); vec3 L = normalize(uSunDir);
  float fr = .02 + .98*pow(1. - max(dot(n,v),0.), 5.);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 skyc = mix(uHor, uTop, pow(clamp(r.y,0.,1.),.55)) + uSunCol*pow(max(dot(normalize(r),L),0.),8.)*.12;
  float dep = clamp(-sd, 0., 5.);
  vec3 base = mix(uTurq, uShallow, smoothstep(.04, .5, dep));
  base = mix(base, uDeep, smoothstep(.45, 2.6, dep));
  base *= .82 + .18*max(dot(n, L), 0.) + .06*(h0-.5);
  vec3 col = mix(base, skyc, clamp(fr*.92, 0., 1.));
  col += uSunCol * (pow(max(dot(r,L),0.), 240.)*2.4 + pow(max(dot(r,L),0.), 22.)*.07);
  // surf: breaking lines along the shore, broken up by noise
  float nz = vn(p*22. + vec2(t*.25, -t*.1)); float nz2 = vn(p*7. - t*.05);
  float band = smoothstep(-.32, -.02, sd) * (1. - smoothstep(-.015, .02, sd));
  float lines = smoothstep(.62, .95, sin(sd*70. - t*1.7 + nz2*5.)*.5 + .5);
  float foam = band * lines * smoothstep(.35, .75, nz) + smoothstep(-.06, -.004, sd) * (1. - smoothstep(-.004, .03, sd)) * (.45 + .55*nz);
  col = mix(col, vec3(.92,.93,.91)*(.7+.3*uSunCol), clamp(foam,0.,1.)*.75*(1.-calm*.7));
  float f = 1. - exp(-d*d*uFogD*uFogD); col = mix(col, uFog, f);
  gl_FragColor = vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
}));
water.position.y = 0;
scene.add(water);

/* ---------- coastal mist ---------- */
function mistTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.45, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const mistTex = mistTexture(), mists = [];
const mistSpots = [[14.76, 55.29], [14.70, 55.20], [14.69, 55.11], [14.85, 55.05], [15.00, 55.0], [15.13, 55.03], [15.16, 55.12], [15.05, 55.19], [14.93, 55.23], [14.91, 55.12], [14.86, 55.14], [14.95, 55.10]];
mistSpots.forEach(([lo, la], i) => {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff }));
  const [x, z] = ll(lo, la); const inland = i >= 9;
  m.position.set(x, inland ? 1.1 : .55, z); m.scale.set(inland ? 9 : 12, inland ? 2.4 : 2.8, 1);
  m.userData = { x, z, ph: i * 1.7, inland }; scene.add(m); mists.push(m);
});

/* ---------- places, pins, route ---------- */
const P = (lon, lat) => { const [x, z] = ll(lon, lat); return new THREE.Vector3(x, Math.max(Hs(x, z), .02), z); };
const PLACES = [
  { id: 1, name: 'Rønne', p: P(14.708, 55.100) },
  { id: 2, name: 'Hammershus', p: P(14.7598, 55.2711) },
  { id: 3, name: 'Gudhjem', p: P(14.9717, 55.2117) },
  { id: 4, name: 'Almindingen', p: P(14.925, 55.125) },
  { id: 5, name: 'Dueodde', p: P(15.093, 54.996) }
];
const NP = PLACES.length;
// every town label jumps to the chapter it belongs to
const TOWNS = [['Allinge', 14.802, 55.276, 2], ['Svaneke', 15.141, 55.135, 3], ['Nexø', 15.124, 55.061, 5], ['Aakirkeby', 14.919, 55.071, 4], ['Hasle', 14.708, 55.183, 1], ['Snogebæk', 15.112, 55.031, 5], ['Østerlars', 14.9557, 55.1786, 3], ['Christiansø', 15.187, 55.320, 3]]
  .map(([n, lo, la, go]) => ({ n, go, p: P(lo, la) }));
const pinMat = new THREE.MeshBasicMaterial({ color: 0x2d332f, transparent: true, opacity: .85 });
const pinGeo = new THREE.CylinderGeometry(.007, .007, 1, 6); pinGeo.translate(0, .5, 0);
const baseGeo = new THREE.RingGeometry(.09, .13, 40); baseGeo.rotateX(-Math.PI / 2);
const baseMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, depthWrite: false });
const PIN_H = .72;
PLACES.forEach(pl => {
  const stem = new THREE.Mesh(pinGeo, pinMat); stem.scale.y = PIN_H; stem.position.copy(pl.p); scene.add(stem);
  const ring = new THREE.Mesh(baseGeo, baseMat.clone()); ring.position.copy(pl.p).y += .015; scene.add(ring); pl.ring = ring;
  pl.top = pl.p.clone(); pl.top.y += PIN_H;
});
const routeLL = [[14.708, 55.100], [14.716, 55.13], [14.722, 55.16], [14.726, 55.185], [14.742, 55.215], [14.755, 55.245], [14.7598, 55.2711], [14.775, 55.279], [14.80, 55.272], [14.83, 55.262], [14.88, 55.236], [14.93, 55.222], [14.9717, 55.2117], [14.955, 55.19], [14.94, 55.165], [14.925, 55.140], [14.925, 55.125], [14.92, 55.10], [14.919, 55.075], [14.96, 55.05], [15.02, 55.033], [15.07, 55.02], [15.093, 54.996]];
const routePts = [];
{ const base = new THREE.CatmullRomCurve3(routeLL.map(([a, b]) => P(a, b)), false, 'centripetal');
  for (let i = 0; i <= 500; i++) { const v = base.getPoint(i / 500); v.y = Math.max(Hs(v.x, v.z) + rockJag(v.x, v.z, sdN(v.x, v.z)), .02) + .05; routePts.push(v); } }
const routeCurve = new THREE.CatmullRomCurve3(routePts);
const RSEG = 900, RRAD = 5;
const routeGeo = new THREE.TubeGeometry(routeCurve, RSEG, .026, RRAD, false);
const route = new THREE.Mesh(routeGeo, new THREE.MeshBasicMaterial({ color: 0xbf2a1c }));
scene.add(route);
const ROUTE_STOPS = PLACES.map(() => 0);
PLACES.forEach((pl, k) => { let best = 1e9, bi = 0; routePts.forEach((v, i) => { const d = (v.x - pl.p.x) ** 2 + (v.z - pl.p.z) ** 2; if (d < best) { best = d; bi = i; } }); ROUTE_STOPS[k] = bi / 500; });

/* ---------- HTML labels (clickable – each jumps to its chapter) ---------- */
const labelsEl = document.getElementById('labels');
PLACES.forEach(pl => {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'pin dim'; el.setAttribute('aria-label', 'Gå til ' + pl.name);
  el.innerHTML = '<span class="tag"><b>' + pl.id + '</b>' + pl.name + '</span>'; labelsEl.appendChild(el); pl.el = el;
  el.addEventListener('click', () => goTo(pl.id));
});
TOWNS.forEach(t => { const el = document.createElement('button'); el.type = 'button'; el.className = 'town'; el.textContent = t.n; labelsEl.appendChild(el); t.el = el; el.addEventListener('click', () => goTo(t.go)); });

/* ---------- camera choreography ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hp = PLACES.map(p => p.p);
const KEYS = [
  { pos: V(10, 24, 44), look: V(-7.5, 0, 1) },                                                 // overview, island framed right of the hero copy
  { pos: hp[0].clone().add(V(-5.2, 2.7, 3.6)), look: hp[0].clone().add(V(-.75, .05, -1.05)) },    // Rønne harbour from the sea, sun behind us
  { pos: hp[1].clone().add(V(-2.9, 1.15, 2.4)), look: hp[1].clone().add(V(-.62, .5, -.42)) },   // Hammershus low over the sea, cliffs in raking light
  { pos: hp[2].clone().add(V(-.66, 2.3, -4.1)), look: hp[2].clone().add(V(-.2, .1, .85)) },      // Gudhjem from the sea off the north coast, Østerlars inland
  { pos: hp[3].clone().add(V(3.8, 5.0, 8.6)), look: hp[3].clone().add(V(-1.4, 0, -1.0)) },      // Almindingen over the woods
  { pos: hp[4].clone().add(V(-4.4, 2.2, 4.4)), look: hp[4].clone().add(V(-.85, .12, -.8)) },     // Dueodde lighthouse & dunes from the SW
  { pos: V(-8, 31, 47), look: V(-3.5, 0, 0) }                                                  // whole island at dusk
];
if (isMobile) { KEYS[0].pos = V(-1, 74, 50); KEYS[0].look = V(-1, 0, 13); KEYS[NP + 1].pos = V(-18, 44, 52); KEYS[NP + 1].look = V(1, 0, 8); KEYS.slice(1, NP + 1).forEach((k, i) => { const sub = hp[i]; k.look.lerp(sub, .75); k.look.y -= .9; k.pos.lerp(k.look, -.35); }); }
// Hammershus → Gudhjem: glide east along the north coast instead of swinging round the island
const NE_D = hp[2].clone().sub(hp[1]).setY(0).normalize(), NE_N = V(NE_D.z, 0, -NE_D.x);
const NE_MID = hp[1].clone().lerp(hp[2], .5).setY(0);
const midKey = { pos: NE_MID.clone().addScaledVector(NE_N, 3.0).add(V(0, 2.3, 0)), look: NE_MID.clone().addScaledVector(NE_D, 3.2).addScaledVector(NE_N, -.2).add(V(0, .2, 0)) };
if (isMobile) { midKey.look.lerp(NE_MID, .5); midKey.look.y -= .9; midKey.pos.lerp(midKey.look, -.35); }
KEYS.splice(3, 0, midKey);
const KI = [0, 1, 2, 4, 5, 6, 7];   // chapter index -> key index
const posCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.pos), false, 'centripetal', .5);
const lookCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.look), false, 'centripetal', .5);

const C = h => new THREE.Color(h);
const TURQ = C('#5c9c96');
const MOODS = [
  { sun: V(.62, .40, .45), sunC: C('#fff1de'), sunI: 2.6, hs: C('#e2e6e8'), hg: C('#b3a58e'), hI: .75, fog: C('#e4e3dd'), fogD: .0075, top: C('#adc0ce'), deep: C('#4a6470'), shal: C('#7f9a9c'), exp: 1.0, mist: .08 },
  { sun: V(-.62, .52, .42), sunC: C('#fff3e2'), sunI: 2.5, hs: C('#e0e5e8'), hg: C('#aea28c'), hI: .75, fog: C('#e3e4e0'), fogD: .011, top: C('#a9bfcf'), deep: C('#41606c'), shal: C('#7d9c9d'), exp: 1.0, mist: .06 },
  { sun: V(-.80, .40, .25), sunC: C('#ffeedd'), sunI: 2.5, hs: C('#dedad3'), hg: C('#a99a86'), hI: .7, fog: C('#e7ddd0'), fogD: .012, top: C('#a5b8c7'), deep: C('#425a65'), shal: C('#7d9596'), exp: 1.0, mist: .12 },
  { sun: V(.55, .45, .30), sunC: C('#fff4e4'), sunI: 2.2, hs: C('#dfe5e8'), hg: C('#b0a48f'), hI: .7, fog: C('#e1e6e7'), fogD: .011, top: C('#9dbcd2'), deep: C('#3d5b68'), shal: C('#7fa0a2'), exp: .98, mist: .06 },
  { sun: V(-.7, .42, -.25), sunC: C('#fbf3e6'), sunI: 2.3, hs: C('#d6ddd8'), hg: C('#99a08f'), hI: .75, fog: C('#dbe0dc'), fogD: .011, top: C('#b2c1bf'), deep: C('#44595c'), shal: C('#7e958f'), exp: 1.0, mist: .14 },
  { sun: V(-.62, .42, .55), sunC: C('#fff0e0'), sunI: 2.7, hs: C('#dad2cf'), hg: C('#a08b78'), hI: .65, fog: C('#ecd8ca'), fogD: .012, top: C('#9fafc6'), deep: C('#46566a'), shal: C('#8c97a0'), exp: 1.0, mist: .12 },
  { sun: V(-.80, .34, .35), sunC: C('#ffdcbc'), sunI: 2.5, hs: C('#cfd5dd'), hg: C('#a49686'), hI: .8, fog: C('#d9d8db'), fogD: .0072, top: C('#8ea3bb'), deep: C('#41536a'), shal: C('#7d8ca0'), exp: 1.0, mist: .08 }
];
const mood = { sun: V(0, 1, 0), sunC: C('#fff'), hs: C('#fff'), hg: C('#fff'), fog: C('#fff'), top: C('#fff'), deep: C('#fff'), shal: C('#fff') };
function applyMood(p) {
  const i = Math.min(MOODS.length - 2, Math.floor(p)), t = ss(0, 1, p - i), a = MOODS[i], b = MOODS[i + 1];
  mood.sun.copy(a.sun).lerp(b.sun, t).normalize();
  for (const k of ['sunC', 'hs', 'hg', 'fog', 'top', 'deep', 'shal']) mood[k].copy(a[k]).lerp(b[k], t);
  const L = (k) => a[k] + (b[k] - a[k]) * t;
  sun.color.copy(mood.sunC); sun.intensity = L('sunI');
  hemi.color.copy(mood.hs); hemi.groundColor.copy(mood.hg); hemi.intensity = L('hI');
  scene.fog.color.copy(mood.fog); scene.fog.density = L('fogD');
  skyU.uTop.value.copy(mood.top); skyU.uHorizon.value.copy(mood.fog); skyU.uSunDir.value.copy(mood.sun); skyU.uSunCol.value.copy(mood.sunC);
  waterU.uSunCol.value.copy(mood.sunC); waterU.uFog.value.copy(mood.fog); waterU.uFogD.value = L('fogD');
  waterU.uDeep.value.copy(mood.deep); waterU.uShallow.value.copy(mood.shal); waterU.uTurq.value.copy(mood.shal).lerp(TURQ, .6);
  renderer.toneMappingExposure = L('exp');
  return L('mist');
}

/* ---------- scroll → progress ---------- */
const sections = [...document.querySelectorAll('.chapter')];
const cards = [...document.querySelectorAll('.card')];
const railBtns = [...document.querySelectorAll('.rail button')];
const rail = document.querySelector('.rail');
const storyEl = document.getElementById('story');
let anchors = [];
function measure() {
  anchors = sections.map((s, i) => {
    const top = s.getBoundingClientRect().top + scrollY;
    return i === 0 ? 0 : top + s.offsetHeight / 2 - innerHeight / 2;
  });
}
function scrollProgress() {
  const y = scrollY;
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    if (y < anchors[i + 1]) {
      const f = (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
      // hold near each stop so the camera rests while the chapter text is read
      const e = Math.max(0, Math.min(1, (f - .12) / .76));
      return i + e * e * e * (e * (e * 6 - 15) + 10);
    }
  }
  return anchors.length - 1;
}
function goTo(i) { measure(); window.scrollTo({ top: anchors[i] + (i ? 2 : 0), behavior: 'smooth' }); }
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); goTo(+b.dataset.go); }));
/* mobile next / prev */
const mnav = document.querySelector('.mnav');
function chapterNow() { let k = 0; for (let i = 0; i < anchors.length; i++) if (scrollY >= anchors[i] - innerHeight * .3) k = i; return k; }
if (mnav) {
  mnav.querySelector('.mnav-next').addEventListener('click', () => { measure(); goTo(Math.min(chapterNow() + 1, anchors.length - 1)); });
  mnav.querySelector('.mnav-prev').addEventListener('click', () => { measure(); goTo(Math.max(chapterNow() - 1, 0)); });
  const sync = () => { const k = chapterNow(), past = scrollY > anchors[anchors.length - 1] + innerHeight * .6;
    mnav.classList.toggle('on', scrollY > innerHeight * .35 && !past); mnav.classList.toggle('last', k >= anchors.length - 1); };
  addEventListener('scroll', sync, { passive: true }); addEventListener('resize', sync); sync();
}

/* ---------- pointer parallax ---------- */
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

/* ---------- resize ---------- */
function onResize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); measure();
}
addEventListener('resize', onResize);

/* ---------- loop ---------- */
let cur = 0, last = performance.now(), started = false;
const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), proj = new THREE.Vector3();
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) e.target.classList.add('in'); }), { threshold: .25 });
cards.forEach(c => io.observe(c));
window.__snap = () => { cur = scrollProgress(); };
window.__dbg = () => ({ hp: hp.map(v => v.toArray().map(n => +n.toFixed(2))), cam: camera.position.toArray().map(n => +n.toFixed(2)), cur });
const ALM = 4;   // Almindingen chapter – inland mist

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const target = scrollProgress();
  cur += (target - cur) * (1 - Math.exp(-dt * 4.2));
  if (Math.abs(target - cur) < 1e-4) cur = target;
  const ci = Math.min(Math.floor(cur), KI.length - 2), cf = cur - ci;
  const u = (KI[ci] + cf * (KI[ci + 1] - KI[ci])) / (KEYS.length - 1);
  posCurve.getPoint(u, tmpP); lookCurve.getPoint(u, tmpL);
  mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 3)); mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 3));
  const dist = tmpP.distanceTo(tmpL);
  right.subVectors(tmpL, tmpP).cross(camera.up).normalize();
  tmpP.addScaledVector(right, mouse.sx * dist * .035).addScaledVector(camera.up, -mouse.sy * dist * .02);
  camera.position.copy(tmpP); camera.lookAt(tmpL);

  const mistA = applyMood(cur);
  sun.position.copy(tmpL).addScaledVector(mood.sun, 70); sun.target.position.copy(tmpL);
  sc.left = sc.bottom = -Math.min(26, dist * 1.3 + 3); sc.right = sc.top = -sc.left; sc.updateProjectionMatrix();

  const t = now / 1000; waterU.uTime.value = t;
  mists.forEach(m => { const d = m.userData; m.position.x = d.x + Math.sin(t * .05 + d.ph) * .8; m.material.opacity = mistA * (d.inland ? (cur > ALM - .7 && cur < ALM + .7 ? .8 : .3) : 1) * (.75 + .25 * Math.sin(t * .2 + d.ph)); });

  // route reveal: from Rønne (stop 1) to Dueodde (last stop)
  const rp = cur <= 1 ? 0 : cur >= NP ? 1 : (() => { const i = Math.floor(cur), f = cur - i; return ROUTE_STOPS[i - 1] + (ROUTE_STOPS[i] - ROUTE_STOPS[i - 1]) * f; })();
  const rpShow = cur > NP + .6 ? 1 : rp;
  routeGeo.setDrawRange(0, Math.floor(rpShow * RSEG) * RRAD * 6);
  route.visible = rpShow > .002;

  // labels
  const active = Math.round(cur);
  const W = innerWidth, Hh = innerHeight;
  const overview = cur < .6 || cur > NP + .4;
  PLACES.forEach((pl, k) => {
    proj.copy(pl.top).project(camera);
    const vis = proj.z < 1 && Math.abs(proj.x) < .92 && Math.abs(proj.y) < .9;
    pl.el.style.transform = 'translate(' + ((proj.x * .5 + .5) * W).toFixed(1) + 'px,' + ((-proj.y * .5 + .5) * Hh).toFixed(1) + 'px)';
    const on = active === pl.id && Math.abs(cur - active) < .35;
    pl.el.classList.toggle('on', on); pl.el.classList.toggle('dim', !on);
    const op = vis && (on || overview) ? 1 : 0;
    pl.el.style.opacity = op; pl.el.style.pointerEvents = op ? 'auto' : 'none';
    const s = 1 + (on ? .35 * (.5 + .5 * Math.sin(t * 2.2)) : 0); pl.ring.scale.set(s, 1, s);
  });
  const townOp = Math.max(ss(.7, .1, cur), ss(NP + .3, NP + .9, cur));
  TOWNS.forEach(tw => {
    proj.copy(tw.p).project(camera);
    tw.el.style.transform = 'translate(' + ((proj.x * .5 + .5) * W).toFixed(1) + 'px,' + ((-proj.y * .5 + .5) * Hh).toFixed(1) + 'px) translate(-50%,-140%)';
    const o = proj.z < 1 && Math.abs(proj.x) < .93 ? townOp : 0;
    tw.el.style.opacity = o; tw.el.style.pointerEvents = o > .5 ? 'auto' : 'none';
  });
  const pastStory = scrollY > anchors[anchors.length - 1] + innerHeight * .6;
  rail.classList.toggle('show', cur > .5 && !pastStory);
  railBtns.forEach((b, i) => b.classList.toggle('on', active === i + 1));

  if (!started || scrollY < storyEl.offsetTop + storyEl.offsetHeight) renderer.render(scene, camera);   // skip GPU work once the 3D is covered
  if (!started) { started = true; setLoad(1); setTimeout(() => { document.getElementById('loader').classList.add('done'); window.__ready = true; }, 250); }
  requestAnimationFrame(frame);
}

(async () => {
  setLoad(.04); await tick();
  await buildTerrain();
  setLoad(.74); await tick();
  genTowns(); setLoad(.82); await tick();
  buildHouses(); buildLandmarks(); setLoad(.9); await tick();
  measure(); onResize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  addEventListener('load', measure);
  requestAnimationFrame(frame);
})();
