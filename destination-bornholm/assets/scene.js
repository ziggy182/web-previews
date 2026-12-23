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
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 160;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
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
const SX = isMobile ? 190 : 330, SZ = Math.round(SX * (TZ1 - TZ0) / (TX1 - TX0));
const [AX2, AZ2] = ll(14.905, 55.122);
function forest(x, z, s) {
  const n = fbm(x * .55 + 20, z * .55, 4) * .9 + fbm(x * 2.2, z * 2.2, 2) * .25;
  let m = ss(1.0, .55, Math.hypot((x - AX2) / 6.4, (z - AZ2) / 3.7) + n * .33);
  const blob = (cx, cz, r) => { m = Math.max(m, ss(1, .5, Math.hypot(x - cx, z - cz) / r + n * .3)); };
  blob(...ll(14.85, 55.19), 2.4);    // Rø Plantage
  blob(...ll(15.075, 55.085), 2.1);  // Paradisbakkerne
  blob(...ll(15.085, 55.005), 1.8);  // Dueodde klitplantage
  blob(...ll(14.79, 55.285), 1.2);   // Hammeren
  blob(...ll(14.99, 55.03), 1.6);    // Pedersker/Strandmarken woods
  return m * ss(.25, 1.1, s);
}
async function buildTerrain() {
  const geo = new THREE.PlaneGeometry(TX1 - TX0, TZ1 - TZ0, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((TX0 + TX1) / 2, 0, (TZ0 + TZ1) / 2);
  const pos = geo.attributes.position, n = pos.count;
  const fa = new Float32Array(n);
  const rowsPerChunk = Math.ceil((SZ + 1) / 14);
  for (let r0 = 0; r0 <= SZ; r0 += rowsPerChunk) {
    for (let r = r0; r < Math.min(SZ + 1, r0 + rowsPerChunk); r++) for (let c = 0; c <= SX; c++) {
      const i = r * (SX + 1) + c, x = pos.getX(i), z = pos.getZ(i);
      const s = sdN(x, z);
      let h = Hs(x, z, s);
      const f = s > 0 ? forest(x, z, s) : 0;
      if (f > 0) h += f * (.03 + .03 * vnoise(x * 11, z * 11));   // canopy reads as a fine raised texture
      pos.setY(i, h < 0 ? Math.max(h, -1.2) : h);
      fa[i] = f;
    }
    setLoad(.1 + .7 * r0 / SZ); await tick();
  }
  geo.setAttribute('aForest', new THREE.BufferAttribute(fa, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: .93, metalness: 0, color: 0xffffff });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aForest; varying float vForest; varying vec3 vWPos; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvForest = aForest; vWPos = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vForest; varying vec3 vWPos; varying vec3 vWN;\nfloat h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <color_fragment>', [
        'float hh = vWPos.y; vec3 Nw = normalize(vWN); float slope = 1. - Nw.y;',
        'vec3 sand = vec3(.90,.85,.75);',
        'vec3 stone = mix(vec3(.82,.76,.66), vec3(.72,.66,.58), smoothstep(.15,1.1,hh));',
        'vec3 col = mix(sand, stone, smoothstep(.01,.16,hh));',
        'float grain = h21(floor(vWPos.xz*55.)) - .5;',
        'col *= 1. + grain*.035;',
        'vec3 granite = mix(vec3(.56,.47,.43), vec3(.47,.43,.41), h21(floor(vWPos.xz*18.)));',
        'col = mix(col, granite, smoothstep(.22,.55,slope));',
        'float st = h21(floor(vWPos.xz*46.));',
        'float fn = h21(floor(vWPos.xz*90.)); vec3 fc = mix(vec3(.43,.49,.40), vec3(.31,.37,.31), st*.6+fn*.4);',
        'col = mix(col, fc, vForest*.9*(1.-smoothstep(.45,.75,slope)));',
        'vec2 q = vWPos.xz*1.35 + vec2(sin(vWPos.z*.6),cos(vWPos.x*.5))*.7;',
        'float fld = h21(floor(q));',
        'float fieldMask = (1.-vForest)*smoothstep(.05,.18,hh)*(1.-smoothstep(.25,.5,slope));',
        'col *= mix(1., .93 + .12*fld, fieldMask*.85);',
        'float cv = hh / .05; float fw = fwidth(cv); float dl = abs(fract(cv+.5)-.5);',
        'float ln = (1. - smoothstep(0., fw*1.25, dl)) * (1.-smoothstep(.35,.7,fw));',
        'float major = 1. - step(.5, mod(floor(cv+.5), 5.));',
        'col *= 1. - ln*(.13 + .17*major)*smoothstep(.008,.03,hh);',
        'col = mix(col*vec3(.80,.78,.74), col, smoothstep(-.02,.035,hh));',
        'diffuseColor.rgb = col;'
      ].join('\n'));
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
}

/* ---------- Baltic water ---------- */
const SDT = 256, sdBytes = new Uint8Array(SDT * SDT * 4);
for (let j = 0; j < SDT; j++) for (let i = 0; i < SDT; i++) {
  const x = -HALF + (i + .5) / SDT * SIZE, z = -HALF + (j + .5) / SDT * SIZE;
  const v = Math.max(0, Math.min(255, Math.round((sdN(x, z) + 5) / 10 * 255)));
  const k = (j * SDT + i) * 4; sdBytes[k] = v; sdBytes[k + 3] = 255;
}
const sdTex = new THREE.DataTexture(sdBytes, SDT, SDT, THREE.RGBAFormat);
sdTex.magFilter = THREE.LinearFilter; sdTex.minFilter = THREE.LinearFilter; sdTex.needsUpdate = true;
const waterU = {
  uTime: { value: 0 }, uSd: { value: sdTex }, uSunDir: skyU.uSunDir, uSunCol: { value: new THREE.Color() },
  uDeep: { value: new THREE.Color(0x3d5560) }, uShallow: { value: new THREE.Color(0x8fa8a6) }, uSky: { value: new THREE.Color() },
  uFog: { value: new THREE.Color() }, uFogD: { value: .01 }
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: waterU, fog: false,
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: [
    'uniform float uTime,uFogD; uniform sampler2D uSd; uniform vec3 uSunDir,uSunCol,uDeep,uShallow,uSky,uFog; varying vec3 vW;',
    'void main(){',
    ' vec2 uv = (vW.xz + 32.)/64.; float sd = -5.;',
    ' if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) sd = texture2D(uSd, uv).r*10.-5.;',
    ' vec2 p = vW.xz; float t = uTime;',
    ' float d = length(vW - cameraPosition); float calm = clamp(d/60.,0.,1.);',
    ' vec2 g = vec2(0.);',
    ' g += vec2(.9,.4)*cos(dot(p,vec2(.9,.4))*2.1 + t*1.1)*.05;',
    ' g += vec2(-.3,1.)*cos(dot(p,vec2(-.3,1.))*3.3 - t*1.4)*.035;',
    ' g += vec2(.6,-.8)*cos(dot(p,vec2(.6,-.8))*6.1 + t*1.9)*.02;',
    ' g += vec2(1.,.1)*cos(dot(p,vec2(1.,.1))*11.3 - t*2.3)*.012;',
    ' g *= 1. - calm*.7;',
    ' vec3 n = normalize(vec3(-g.x, 1., -g.y));',
    ' vec3 v = normalize(cameraPosition - vW);',
    ' float fr = .03 + .97*pow(1. - max(dot(n,v),0.), 5.);',
    ' float sh = smoothstep(-1.8, 0., sd);',
    ' vec3 base = mix(uDeep, uShallow, sh*sh);',
    ' vec3 col = mix(base, uSky, fr*.85);',
    ' vec3 r = reflect(-v, n); vec3 L = normalize(uSunDir);',
    ' col += uSunCol * (pow(max(dot(r,L),0.), 220.)*2.2 + pow(max(dot(r,L),0.), 18.)*.08);',
    ' float foam = smoothstep(-.22,-.03,sd) * (1. - smoothstep(-.03, .05, sd)) * (.6 + .4*sin(sd*40. - t*1.6));',
    ' col = mix(col, vec3(.95,.94,.90), foam*.45*(1.-calm*.6));',
    ' float f = 1. - exp(-d*d*uFogD*uFogD); col = mix(col, uFog, f);',
    ' gl_FragColor = vec4(col,1.);',
    ' #include <tonemapping_fragment>',
    ' #include <colorspace_fragment>',
    '}'].join('\n')
}));
water.position.y = 0;
water.receiveShadow = false;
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
  { id: 1, name: 'Hammershus', p: P(14.7598, 55.2711) },
  { id: 2, name: 'Gudhjem', p: P(14.9717, 55.2117) },
  { id: 3, name: 'Almindingen', p: P(14.925, 55.125) },
  { id: 4, name: 'Dueodde', p: P(15.093, 54.996) }
];
const TOWNS = [['Rønne', 14.705, 55.101], ['Allinge', 14.802, 55.276], ['Svaneke', 15.141, 55.135], ['Nexø', 15.124, 55.061], ['Aakirkeby', 14.919, 55.071], ['Hasle', 14.708, 55.183], ['Snogebæk', 15.112, 55.031], ['Christiansø', 15.187, 55.320]]
  .map(([n, lo, la]) => ({ n, p: P(lo, la) }));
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
const routeLL = [[14.7598, 55.2711], [14.775, 55.279], [14.80, 55.272], [14.83, 55.262], [14.88, 55.236], [14.93, 55.222], [14.9717, 55.2117], [14.955, 55.19], [14.94, 55.165], [14.925, 55.140], [14.925, 55.125], [14.92, 55.10], [14.919, 55.075], [14.96, 55.05], [15.02, 55.033], [15.07, 55.02], [15.093, 54.996]];
const routePts = [];
{ const base = new THREE.CatmullRomCurve3(routeLL.map(([a, b]) => P(a, b)), false, 'centripetal');
  for (let i = 0; i <= 400; i++) { const v = base.getPoint(i / 400); v.y = Math.max(Hs(v.x, v.z), .02) + .045; routePts.push(v); } }
const routeCurve = new THREE.CatmullRomCurve3(routePts);
const RSEG = 700, RRAD = 5;
const routeGeo = new THREE.TubeGeometry(routeCurve, RSEG, .028, RRAD, false);
const route = new THREE.Mesh(routeGeo, new THREE.MeshBasicMaterial({ color: 0xbf2a1c }));
scene.add(route);
const ROUTE_STOPS = [0, .32, .6, 1];   // fraction of route at each place
{ // compute actual fractions by nearest point
  PLACES.forEach((pl, k) => { let best = 1e9, bi = 0; routePts.forEach((v, i) => { const d = v.distanceToSquared(pl.p); if (d < best) { best = d; bi = i; } }); ROUTE_STOPS[k] = bi / 400; });
}

/* ---------- HTML labels ---------- */
const labelsEl = document.getElementById('labels');
PLACES.forEach(pl => {
  const el = document.createElement('div'); el.className = 'pin dim';
  el.innerHTML = '<div class="tag"><b>' + pl.id + '</b>' + pl.name + '</div>'; labelsEl.appendChild(el); pl.el = el;
});
TOWNS.forEach(t => { const el = document.createElement('div'); el.className = 'town'; el.textContent = t.n; labelsEl.appendChild(el); t.el = el; });

/* ---------- camera choreography ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hp = PLACES.map(p => p.p);
const KEYS = [
  { pos: V(10, 24, 44), look: V(-7.5, 0, 1) },                                  // overview, island framed right of the hero copy
  { pos: hp[0].clone().add(V(7.5, 5.2, 7.8)), look: hp[0].clone().add(V(-1.8, 0, -.6)) }, // Hammershus from the SE, sea beyond
  { pos: hp[1].clone().add(V(6.5, 4.4, 6.8)), look: hp[1].clone().add(V(-2.0, 0, -.2)) },   // Gudhjem from the sea
  { pos: hp[2].clone().add(V(4.5, 6.2, 10.5)), look: hp[2].clone().add(V(-1.6, 0, -1.2)) },  // Almindingen over the woods
  { pos: hp[3].clone().add(V(-7.5, 4.2, 7.2)), look: hp[3].clone().add(V(-1.4, 0, -1.6)) },   // Dueodde from the SW
  { pos: V(-8, 31, 47), look: V(-3.5, 0, 0) }                                  // whole island at dusk
];
if (isMobile) { KEYS[0].pos = V(6, 46, 52); KEYS[0].look = V(1, 0, 6); KEYS[5].pos = V(-18, 44, 52); KEYS[5].look = V(1, 0, 8); KEYS.slice(1, 5).forEach(k => { k.look.y -= 1.2; }); KEYS.slice(1, 5).forEach(k => k.pos.lerp(k.look, -.22)); }
const posCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.pos), false, 'centripetal', .5);
const lookCurve = new THREE.CatmullRomCurve3(KEYS.map(k => k.look), false, 'centripetal', .5);

const C = h => new THREE.Color(h);
const MOODS_OLD = [
  { sun: V(.45, .62, .55), sunC: C('#fff0da'), sunI: 2.5, hs: C('#e3e7e8'), hg: C('#bba98d'), hI: 1.0, fog: C('#e7e4dc'), fogD: .0085, top: C('#b4c6d3'), deep: C('#46606a'), shal: C('#97b0ad'), exp: 1.0, mist: .16 },
  { sun: V(-.85, .30, .15), sunC: C('#ffcf9c'), sunI: 3.0, hs: C('#dcd6cc'), hg: C('#a8927a'), hI: .85, fog: C('#ecdcc7'), fogD: .016, top: C('#a6b9c8'), deep: C('#3f5661'), shal: C('#8ea4a2'), exp: 1.02, mist: .22 },
  { sun: V(.35, .72, .45), sunC: C('#fff6e8'), sunI: 2.9, hs: C('#e2e8ea'), hg: C('#b8a98f'), hI: 1.0, fog: C('#e3e8e8'), fogD: .015, top: C('#9dbcd2'), deep: C('#3b5966'), shal: C('#8fb1b1'), exp: 1.0, mist: .10 },
  { sun: V(.15, .88, -.35), sunC: C('#eef2ec'), sunI: 1.7, hs: C('#d4ddd6'), hg: C('#9ca18e'), hI: 1.35, fog: C('#d6ddd7'), fogD: .028, top: C('#b5c3c0'), deep: C('#44595c'), shal: C('#90a5a0'), exp: 1.0, mist: .42 },
  { sun: V(-.72, .16, .62), sunC: C('#ffb27e'), sunI: 3.0, hs: C('#d9cfcd'), hg: C('#a38a74'), hI: .8, fog: C('#f0d6c3'), fogD: .016, top: C('#9aabc4'), deep: C('#46566a'), shal: C('#a2aab0'), exp: 1.03, mist: .2 },
  { sun: V(-.92, .12, .25), sunC: C('#ffa874'), sunI: 2.0, hs: C('#aeb8c9'), hg: C('#8d7f74'), hI: 1.0, fog: C('#ccced6'), fogD: .0085, top: C('#7e92ae'), deep: C('#3c4a5e'), shal: C('#8592a0'), exp: .96, mist: .14 }
];
const MOODS = [
  { sun: V(.62, .40, .45), sunC: C('#fff1de'), sunI: 2.6, hs: C('#e2e6e8'), hg: C('#b3a58e'), hI: .75, fog: C('#e4e3dd'), fogD: .0075, top: C('#adc0ce'), deep: C('#4a6470'), shal: C('#7f9a9c'), exp: 1.0, mist: .08 },
  { sun: V(-.80, .36, .25), sunC: C('#ffe0c0'), sunI: 2.5, hs: C('#dedad3'), hg: C('#a99a86'), hI: .7, fog: C('#e7ddd0'), fogD: .012, top: C('#a5b8c7'), deep: C('#425a65'), shal: C('#7d9596'), exp: 1.0, mist: .12 },
  { sun: V(.55, .45, .30), sunC: C('#fff4e4'), sunI: 2.2, hs: C('#dfe5e8'), hg: C('#b0a48f'), hI: .7, fog: C('#e1e6e7'), fogD: .011, top: C('#9dbcd2'), deep: C('#3d5b68'), shal: C('#7fa0a2'), exp: .98, mist: .06 },
  { sun: V(-.7, .42, -.25), sunC: C('#fbf3e6'), sunI: 2.3, hs: C('#d6ddd8'), hg: C('#99a08f'), hI: .75, fog: C('#dbe0dc'), fogD: .011, top: C('#b2c1bf'), deep: C('#44595c'), shal: C('#7e958f'), exp: 1.0, mist: .14 },
  { sun: V(-.75, .24, .55), sunC: C('#ffd0ad'), sunI: 2.5, hs: C('#dad2cf'), hg: C('#a08b78'), hI: .65, fog: C('#ecd8ca'), fogD: .012, top: C('#9fafc6'), deep: C('#46566a'), shal: C('#8c97a0'), exp: 1.0, mist: .12 },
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
  waterU.uSunCol.value.copy(mood.sunC); waterU.uSky.value.copy(mood.fog).lerp(mood.top, .35); waterU.uFog.value.copy(mood.fog); waterU.uFogD.value = L('fogD');
  waterU.uDeep.value.copy(mood.deep); waterU.uShallow.value.copy(mood.shal);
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

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const target = scrollProgress();
  cur += (target - cur) * (1 - Math.exp(-dt * 4.2));
  if (Math.abs(target - cur) < 1e-4) cur = target;
  const u = cur / (KEYS.length - 1);
  posCurve.getPoint(u, tmpP); lookCurve.getPoint(u, tmpL);
  mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 3)); mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 3));
  const dist = tmpP.distanceTo(tmpL);
  right.subVectors(tmpL, tmpP).cross(camera.up).normalize();
  tmpP.addScaledVector(right, mouse.sx * dist * .035).addScaledVector(camera.up, -mouse.sy * dist * .02);
  camera.position.copy(tmpP); camera.lookAt(tmpL);

  const mistA = applyMood(cur);
  sun.position.copy(tmpL).addScaledVector(mood.sun, 70); sun.target.position.copy(tmpL);
  sc.left = sc.bottom = -Math.min(26, dist * 1.3 + 4); sc.right = sc.top = -sc.left; sc.updateProjectionMatrix();

  const t = now / 1000; waterU.uTime.value = t;
  mists.forEach(m => { const d = m.userData; m.position.x = d.x + Math.sin(t * .05 + d.ph) * .8; m.material.opacity = mistA * (d.inland ? (cur > 2.3 && cur < 3.7 ? .8 : .3) : 1) * (.75 + .25 * Math.sin(t * .2 + d.ph)); });

  // route reveal: from Hammershus (stop 1) to Dueodde (stop 4)
  const rp = cur <= 1 ? 0 : cur >= 4 ? 1 : (() => { const i = Math.floor(cur), f = cur - i; return ROUTE_STOPS[i - 1] + (ROUTE_STOPS[i] - ROUTE_STOPS[i - 1]) * f; })();
  const rpShow = cur > 4.6 ? 1 : rp;
  routeGeo.setDrawRange(0, Math.floor(rpShow * RSEG) * RRAD * 6);
  route.visible = rpShow > .002;

  // labels
  const active = Math.round(cur);
  const W = innerWidth, Hh = innerHeight;
  PLACES.forEach((pl, k) => {
    proj.copy(pl.top).project(camera);
    const vis = proj.z < 1 && Math.abs(proj.x) < .92 && Math.abs(proj.y) < .9;
    pl.el.style.transform = 'translate(' + ((proj.x * .5 + .5) * W).toFixed(1) + 'px,' + ((-proj.y * .5 + .5) * Hh).toFixed(1) + 'px)';
    const on = active === pl.id && Math.abs(cur - active) < .35;
    pl.el.classList.toggle('on', on); pl.el.classList.toggle('dim', !on);
    const overview = cur < .6 || cur > 4.4;
    pl.el.style.opacity = vis ? (on || overview ? 1 : (Math.abs(cur - pl.id) < 1.2 ? .0 : 0)) : 0;
    const s = 1 + (on ? .35 * (.5 + .5 * Math.sin(t * 2.2)) : 0); pl.ring.scale.set(s, 1, s);
  });
  const townOp = Math.max(ss(.7, .1, cur), ss(4.3, 4.9, cur));
  TOWNS.forEach(tw => {
    proj.copy(tw.p).project(camera);
    tw.el.style.transform = 'translate(' + ((proj.x * .5 + .5) * W).toFixed(1) + 'px,' + ((-proj.y * .5 + .5) * Hh).toFixed(1) + 'px) translate(-50%,-140%)';
    tw.el.style.opacity = proj.z < 1 && Math.abs(proj.x) < .93 ? townOp : 0;
  });
  const pastStory = scrollY > anchors[anchors.length - 1] + innerHeight * .6;
  rail.classList.toggle('show', cur > .5 && !pastStory);
  railBtns.forEach((b, i) => b.classList.toggle('on', active === i + 1));

  if (!started || scrollY < storyEl.offsetTop + storyEl.offsetHeight) renderer.render(scene, camera);   // skip GPU work once the 3D is covered
  if (!started) { started = true; setLoad(1); setTimeout(() => document.getElementById('loader').classList.add('done'), 250); }
  requestAnimationFrame(frame);
}

(async () => {
  setLoad(.05); await tick();
  await buildTerrain();
  setLoad(.9); await tick();
  measure(); onResize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  addEventListener('load', measure);
  requestAnimationFrame(frame);
})();
