import * as THREE from 'three';
import { OrbitControls } from './three/addons/OrbitControls.js';
import { mergeGeometries } from './three/addons/BufferGeometryUtils.js';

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

const SIZE = 64, HALF = SIZE / 2, SDN = 384;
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
  h += fbm(x * .3, z * .3) * .2 * ss(0, 1.4, s) * (1 - .6 * south);
  h += (Math.abs(fbm(x * 1.6 + 9, z * 1.6)) * .26 + Math.abs(fbm(x * 4 + 2, z * 4)) * .07) * north * (1 - .5 * east) * ss(0, .5, s); // knobbly granite
  const dune = ss(8, 15, z) * ss(4, 7, x) * (1 - ss(0, 1.6, s) * .0);
  h += dune * (.05 * Math.sin(x * 9 + Math.sin(z * 3) * 2) * ss(1.6, .2, s));
  const ek = Math.abs((x - AX - 1.2) * .55 - (z - AZ + .6) * .83); h -= .22 * ss(.35, 0, ek) * gauss(x, z, AX + 1.2, AZ - .6, 2.2);
  h += Math.abs(fbm(x * .5 + 4, z * .5 - 7, 3)) * -.08 * ss(0, 2, s);
  const soft = .22 + .78 * ss(0, 1.5, s); const keep = north * (1 - .55 * east);
  h *= soft + (1 - soft) * keep;
  return (h * 1.35) * ss(-.02, .12, s) + .02;
}
function forestMask(x, z) {
  const n = fbm(x * .55 + 20, z * .55, 4) * .9 + fbm(x * 2.2, z * 2.2, 2) * .25;
  let m = 0;
  m = Math.max(m, ss(1.0, .55, Math.hypot((x - AX) / 6.6, (z - AZ) / 3.9) + n * .35));
  m = Math.max(m, ss(1.0, .6, Math.hypot((x - (-3.6)) / 2.6, (z + 7.8) / 1.7) + n * .4)); // Rø plantage
  m = Math.max(m, ss(1.0, .6, Math.hypot((x - 9.2) / 2.2, (z - 5.4) / 1.8) + n * .4));    // Paradisbakkerne
  m = Math.max(m, ss(1.0, .55, Math.hypot((x - 9.6) / 3.2, (z - 14.6) / .9) + n * .3));   // Dueodde plantation
  m = Math.max(m, ss(1.0, .7, Math.hypot((x - (-10.6)) / 1.2, (z + 15.2) / 1.0) + n * .4)); // Hammeren heath woods
  m = Math.max(m, ss(.6, .74, vnoise(x * .7 + 50, z * .7 - 20) + fbm(x * 2, z * 2, 2) * .12) * .9);
  return m * ss(.3, 1.0, sdN(x, z));
}
function sandMask(x, z, s) { const south = ss(4, 12, z); return (1 - ss(-2, -8, z) * .85) * Math.max(ss(.28, .06, s), south * ss(1.1, .35, s) * (1 - ss(-6, -3, x) * .0), ss(14, 16.5, z) * ss(6, 8, x) * ss(1.8, .5, s)); }
function graniteMask(x, z, s) { const north = ss(0, -8, z); return Math.max(north * ss(.75, .15, s), gauss(x, z, HKX, HKZ, 1.2) * .9); }

/* ---------- land texture: r=sd, g=forest, b=sand, a=granite ---------- */
const TN = 512;
const landData = new Uint8Array(TN * TN * 4);
for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
  const x = -HALF + (i + .5) / TN * SIZE, z = -HALF + (j + .5) / TN * SIZE;
  const s = sdN(x, z), k = (j * TN + i) * 4;
  landData[k] = Math.round(Math.max(0, Math.min(1, (s + 6) / 12)) * 255);
  if (s > -.2) { landData[k + 1] = forestMask(x, z) * 255; landData[k + 2] = sandMask(x, z, s) * 255; landData[k + 3] = graniteMask(x, z, s) * 255; }
}
const landTex = new THREE.DataTexture(landData, TN, TN, THREE.RGBAFormat);
landTex.magFilter = THREE.LinearFilter; landTex.minFilter = THREE.LinearFilter; landTex.needsUpdate = true;

/* ---------- renderer ---------- */
const stage = document.getElementById('stage');
const isMobile = matchMedia('(max-width:760px)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 2 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(isMobile ? 46 : 32, innerWidth / innerHeight, .05, 900);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = .06; controls.minDistance = 1.2; controls.maxDistance = 95;
controls.maxPolarAngle = 1.36; controls.rotateSpeed = .55; controls.zoomSpeed = .8; controls.panSpeed = .7;
controls.screenSpacePanning = false;

const SUN = new THREE.Vector3();
const U = { uTime: { value: 0 }, uSunDir: { value: SUN }, uSunCol: { value: new THREE.Color() }, uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
  uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFogCol: { value: new THREE.Color() }, uFogDen: { value: .007 }, uLand: { value: landTex }, uSize: { value: SIZE }, uNight: { value: 0 } };

/* ---------- sky ---------- */
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
  fragmentShader: 'uniform vec3 uSkyTop,uSkyHor,uSunCol,uSunDir; uniform float uNight; varying vec3 vD; void main(){ float h = clamp(vD.y,-.2,1.); vec3 c = mix(uSkyHor, uSkyTop, pow(smoothstep(-.02,.75,h),.7)); float sd = max(dot(normalize(vD), normalize(uSunDir)),0.); c += uSunCol*(pow(sd,600.)*6. + pow(sd,12.)*.35 + pow(sd,3.)*.12)*(1.-uNight*.6); c = mix(c, uSkyHor*.92, smoothstep(.02,-.2,h)); gl_FragColor = vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }'
}));
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

/* ---------- terrain ---------- */
const SEG = isMobile ? 320 : 512;
const tGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); tGeo.rotateX(-Math.PI / 2);
const tp = tGeo.attributes.position;
for (let i = 0; i < tp.count; i++) tp.setY(i, H(tp.getX(i), tp.getZ(i)));
tGeo.computeVertexNormals();
const tMat = new THREE.MeshStandardMaterial({ roughness: .93, metalness: 0, color: 0xffffff });
tMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, { uLand: U.uLand, uSize: U.uSize, uNight: U.uNight });
  sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', [
   '#include <normal_fragment_maps>',
   'float rk = clamp(max(smoothstep(.3,.75,texture2D(uLand, vec2((vWP.x+uSize*.5)/uSize,(vWP.z+uSize*.5)/uSize)).a), 1.-smoothstep(.5,.85,vWN.y)),0.,1.);',
   'float hb = (vn(vWP.xz*22.)*.6 + vn(vWP.xz*55.+vWP.y*30.)*.3 + vn(vWP.xz*130.)*.1)*.03*rk + vn(vWP.xz*9.)*.004;',
   'vec2 dH = vec2(dFdx(hb), dFdy(hb)); vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);',
   'vec3 r1 = cross(sY, normal), r2 = cross(normal, sX); float fD = dot(sX, r1);',
   'normal = normalize(abs(fD)*normal - sign(fD)*(dH.x*r1 + dH.y*r2));'].join('\n'));
  sh.fragmentShader = 'uniform sampler2D uLand; uniform float uSize; uniform float uNight; varying vec3 vWP; varying vec3 vWN;\n' +
  'float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }\n' +
  'float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }\n' +
  sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', [
   'vec2 luv = vec2((vWP.x+uSize*.5)/uSize, (vWP.z+uSize*.5)/uSize);',
   'vec4 L = texture2D(uLand, luv); float sd = L.r*12.-6.;',
   'vec2 bc = floor(vWP.xz/2.6 + vec2(vn(vWP.xz*.4), vn(vWP.xz*.4+7.))*.8); float ang = (h21(bc)-.5)*1.4 + .35;',
'mat2 R = mat2(cos(ang),-sin(ang),sin(ang),cos(ang)); vec2 q = R*vWP.xz;',
'float sw = .2 + .22*h21(bc+3.); float row = floor(q.y/sw); float len = .45 + .7*h21(vec2(row, bc.x*3.+bc.y));',
'q.x += h21(vec2(row,9.)+bc)*len; vec2 cell = vec2(floor(q.x/len), row); float hv = h21(cell + bc*17.);',
'vec3 f1=vec3(.46,.57,.30), f2=vec3(.72,.66,.36), f3=vec3(.34,.49,.25), f4=vec3(.82,.75,.52), f5=vec3(.56,.61,.36), f6=vec3(.62,.52,.34);',
'vec3 fc = hv<.22?f1: hv<.38?f2: hv<.58?f3: hv<.74?f4: hv<.9?f5:f6;',
'fc *= .9 + .18*vn(vWP.xz*6.); fc = mix(fc, fc*vec3(.92,1.03,.9), vn(vWP.xz*.35)); fc *= .94+.12*vn(vec2(q.x*2., q.y*90.));',
'vec2 fq = fract(vec2(q.x/len, q.y/sw)); float edge = min(min(fq.x*len,(1.-fq.x)*len),min(fq.y*sw,(1.-fq.y)*sw));',
'float ew = mix(.003,.012, smoothstep(4.,40.,length(cameraPosition-vWP))); fc = mix(vec3(.26,.34,.19), fc, smoothstep(ew*.4,ew,edge));',
   'vec3 forest = vec3(.17,.27,.16)*(.75+.5*vn(vWP.xz*9.));',
   'vec3 sand = vec3(.93,.87,.74)*(.95+.08*vn(vWP.xz*14.));',
   'vec3 granite = mix(vec3(.27,.23,.22), vec3(.50,.41,.38), vn(vWP.xz*11.)) * (.8+.35*vn(vec2(vWP.x*30.+vWP.z*30., vWP.y*60.)));',
   'float steep = 1.-smoothstep(.55,.85,vWN.y);',
   'vec3 col = mix(fc, forest, smoothstep(.35,.65,L.g));',
   'col = mix(col, sand, smoothstep(.3,.7,L.b));',
   'col = mix(col, granite, clamp(max(smoothstep(.3,.75,L.a)*.9, steep*1.3),0.,1.)); col = mix(col, col*vec3(.75,.85,.7), smoothstep(.0,.5,L.a)*vn(vWP.xz*3.)*.6);',
   'col = mix(col, vec3(.62,.58,.50), smoothstep(.0,-.12,vWP.y)*.6);',
   'float cl = abs(fract(vWP.y/.12)-.5); col *= 1. - .07*smoothstep(.04,.0,cl)*smoothstep(.15,.4,vWP.y);',
   'vec4 diffuseColor = vec4( col, opacity );'].join('\n'));
};
const terrain = new THREE.Mesh(tGeo, tMat); terrain.receiveShadow = true; terrain.castShadow = true; scene.add(terrain);

/* ---------- Baltic water ---------- */
const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: U, transparent: false,
  vertexShader: 'varying vec3 vWP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vWP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: [
   'uniform float uTime,uSize,uFogDen,uNight; uniform vec3 uSunDir,uSunCol,uSkyTop,uSkyHor,uDeep,uShallow,uFogCol; uniform sampler2D uLand; varying vec3 vWP;',
   'float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }',
   'float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }',
   'float hw(vec2 p, float t){ float h = 0.; h += vn(p*1.1 + vec2(t*.10, t*.05))*.5; h += vn(p*2.3 - vec2(t*.13, -t*.08))*.25; h += vn(p*5.1 + vec2(-t*.2, t*.17))*.12; h += vn(p*11. + vec2(t*.33, t*.21))*.06; h += vn(p*23. - vec2(t*.4,t*.31))*.03; return h; }',
'vec2 wgrad(vec2 p, float t){ float e = .03; float c0 = hw(p,t); return vec2(hw(p+vec2(e,0.),t)-c0, hw(p+vec2(0.,e),t)-c0)/e*.07; }',
'void main(){',
   ' vec2 luv = (vWP.xz + uSize*.5)/uSize; float sd = -6.;',
   ' if(luv.x>0.&&luv.x<1.&&luv.y>0.&&luv.y<1.) sd = texture2D(uLand,luv).r*12.-6.;',
   ' float depth = max(-sd,0.);',
   ' float dist = length(cameraPosition - vWP);',
   ' float fade = 1. - smoothstep(20.,140.,dist);',
   ' vec2 g = wgrad(vWP.xz, uTime) * (.25+.75*fade);',
   ' vec3 N = normalize(vec3(-g.x, 1., -g.y));',
   ' vec3 V = normalize(cameraPosition - vWP);',
   ' float fr = pow(1. - max(dot(N,V),0.), 5.)*.6 + .03;',
   ' vec3 R = reflect(-V, N); float rh = clamp(R.y,0.,1.);',
   ' vec3 skyc = mix(uSkyHor, uSkyTop, pow(rh,.6));',
   ' vec3 base = mix(uShallow, uDeep, smoothstep(.0,2.2,depth));',
   ' base = mix(base*1.08, base, smoothstep(.0,.3,depth)); base = mix(base, uDeep*.8, smoothstep(2.,12.,depth)*.5);',
   ' vec3 c = mix(base, skyc, fr);',
   ' vec3 S = normalize(uSunDir); float sp = pow(max(dot(R,S),0.), 220.)*5. + pow(max(dot(R,S),0.), 24.)*.25;',
   ' c += uSunCol*sp*(1.-uNight*.85);',
   ' float band = smoothstep(.14,.0,depth);',
   ' float ripple = .5+.5*sin(depth*55. - uTime*1.8 + vn(vWP.xz*4.)*5.);',
   ' float foam = band*(.35+.65*ripple)*smoothstep(.0,.03,depth) + smoothstep(.05,.0,depth)*.8;',
   ' foam *= .55 + .45*vn(vWP.xz*14. + uTime*.3);',
   ' c = mix(c, vec3(.97,.96,.93)*(1.-uNight*.55), clamp(foam,0.,1.)*.8);',
   ' float fogF = 1. - exp(-pow(uFogDen*dist,2.));',
   ' c = mix(c, uFogCol, fogF);',
   ' gl_FragColor = vec4(c,1.);',
   ' #include <tonemapping_fragment>',
   ' #include <colorspace_fragment>',
   '}'].join('\n')
}));
scene.add(water);

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0xffffff, 0x444433, .6); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 2048 : 4096, isMobile ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 160 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.FogExp2(0xffffff, .007);

/* ---------- materials ---------- */
const M = {
  stone: new THREE.MeshStandardMaterial({ color: 0xc4b9ad, roughness: .95 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0xa39689, roughness: .95 }),
  lime: new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: .85 }),
  slate: new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: .8 }),
  shingle: new THREE.MeshStandardMaterial({ color: 0x2c2826, roughness: .9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: .5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x223036, roughness: .15, metalness: .6, emissive: 0xffd28a, emissiveIntensity: 0 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb04a32, roughness: .8 }),
  hull: new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: .45 }),
  hullBand: new THREE.MeshStandardMaterial({ color: 0x2b3a44, roughness: .5 }),
  tree: new THREE.MeshStandardMaterial({ color: 0x2f4a2c, roughness: 1, flatShading: true }),
  tree2: new THREE.MeshStandardMaterial({ color: 0x3d5a31, roughness: 1, flatShading: true }),
  wall: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, emissive: 0xffb15e, emissiveIntensity: 0 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75 })
};
function cast(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; }
function at(lon, lat) { const [x, z] = ll(lon, lat); return new THREE.Vector3(x, H(x, z), z); }

/* ---------- forest ---------- */
{
  const g1 = new THREE.ConeGeometry(.032, .12, 6); g1.translate(0, .06, 0);
  const g2 = new THREE.IcosahedronGeometry(.04, 0); g2.scale(1, 1.1, 1); g2.translate(0, .045, 0);
  const N = isMobile ? 7000 : 11000; const NOGO = [[...ll(14.7605, 55.2715), .75], [...ll(14.9555, 55.1815), .75], [...ll(15.0895, 54.9985), .45], [...ll(14.905, 55.1175), .16], [...ll(14.972, 55.209), 1.1], [...ll(15.141, 55.135), .8], [...ll(14.705, 55.100), 1.3], [...ll(14.800, 55.272), .7], [...ll(15.127, 55.062), .9], [...ll(14.712, 55.183), .7], [...ll(15.115, 55.033), .5]];
  const conif = new THREE.InstancedMesh(g1, M.tree, N), decid = new THREE.InstancedMesh(g2, M.tree2, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let a = 0, b = 0, tries = 0; const rnd = mulberry(7);
  while ((a < N || b < N) && tries < 400000) {
    tries++;
    const x = (rnd() - .5) * 34, z = (rnd() - .5) * 38; const f = forestMask(x, z);
    if (f < .45 || rnd() > f * 1.1) continue;
    const y = H(x, z); if (y < .06) continue; if (NOGO.some(([nx, nz, nr]) => Math.hypot(nx - x, nz - z) < nr)) continue;
    const s = .7 + rnd() * .7; p.set(x, y - .01, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); sc.set(s, s * (.85 + rnd() * .4), s);
    m4.compose(p, q, sc);
    if (rnd() < .58) { if (a < N) conif.setMatrixAt(a++, m4); } else { if (b < N) decid.setMatrixAt(b++, m4); }
  }
  conif.count = a; decid.count = b;
  for (const im of [conif, decid]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }
}
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- houses (towns) ---------- */
const houseWall = new THREE.BoxGeometry(.05, .036, .1); houseWall.translate(0, .018, 0);
const rs = new THREE.Shape(); rs.moveTo(-.031, 0); rs.lineTo(.031, 0); rs.lineTo(0, .032); rs.closePath();
const houseRoof = new THREE.ExtrudeGeometry(rs, { depth: .108, bevelEnabled: false }); houseRoof.translate(0, .036, -.054);
const HOUSES = [];
function town(lon, lat, n, r, seed) {
  const [cx, cz] = ll(lon, lat); const rnd = mulberry(seed);
  // orientation follows the shoreline
  const e = .1, gx = sdN(cx + e, cz) - sdN(cx - e, cz), gz = sdN(cx, cz + e) - sdN(cx, cz - e); const ang = Math.atan2(gx, gz);
  let k = 0, t = 0;
  while (k < n && t < n * 40) {
    t++; const a = rnd() * 6.28, d = Math.min(r * 1.3, r * .55 * Math.sqrt(-2 * Math.log(rnd() + 1e-6))); const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const s = sdN(x, z); if (s < .07) continue;
    const y = H(x, z); let ok = true;
    for (const hh of HOUSES) if (Math.abs(hh.x - x) < .075 && Math.abs(hh.z - z) < .075) { ok = false; break; }
    if (!ok) continue;
    HOUSES.push({ x, y, z, r: ang + (rnd() < .5 ? 0 : Math.PI / 2) + (rnd() - .5) * .25 + (rnd() < .2 ? .5 : 0), s: .85 + rnd() * .5, w: rnd(), ro: rnd() }); k++;
  }
}
town(14.972, 55.209, 70, .42, 1);   // Gudhjem
town(15.141, 55.135, 70, .45, 2);   // Svaneke
town(14.705, 55.100, 120, 1.0, 3);    // Rønne
town(14.800, 55.272, 50, .4, 4);    // Allinge-Sandvig
town(15.127, 55.062, 90, .6, 5);    // Nexø
town(14.712, 55.183, 50, .4, 6);    // Hasle
town(14.988, 55.204, 14, .18, 9);   // Melsted
town(15.115, 55.033, 30, .3, 10);   // Snogebæk
town(14.935, 55.180, 12, .22, 11);  // Østerlars village
{
  const N = HOUSES.length;
  const W = new THREE.InstancedMesh(houseWall, M.wall, N), R = new THREE.InstancedMesh(houseRoof, M.roof, N);
  const wallC = [0xf6f1e6, 0xf1e2b8, 0xe9c97a, 0xf4ede0, 0xd9a86a, 0xefe7d8, 0xc9644a].map(c => new THREE.Color(c));
  const roofC = [0xa8432c, 0xb5573a, 0x9a3b28, 0x3b3633, 0xbd6644, 0xa8432c].map(c => new THREE.Color(c));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  HOUSES.forEach((h, i) => {
    q.setFromAxisAngle(up, h.r); m4.compose(new THREE.Vector3(h.x, h.y - .006, h.z), q, new THREE.Vector3(h.s, h.s, h.s));
    W.setMatrixAt(i, m4); R.setMatrixAt(i, m4);
    W.setColorAt(i, wallC[Math.floor(h.w * wallC.length)]); R.setColorAt(i, roofC[Math.floor(h.ro * roofC.length)]);
  });
  for (const im of [W, R]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }
}
function harbour(lon, lat, len = .45) {
  const [cx, cz] = ll(lon, lat); const e = .1;
  const gx = sdN(cx + e, cz) - sdN(cx - e, cz), gz = sdN(cx, cz + e) - sdN(cx, cz - e); const L = Math.hypot(gx, gz) || 1;
  const ox = -gx / L, oz = -gz / L; let x = cx, z = cz, i = 0; while (sdN(x, z) > -.02 && i++ < 60) { x += ox * .03; z += oz * .03; }
  const g = new THREE.Group(); const a = Math.atan2(ox, oz);
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(.035, .05, len), M.stone); p1.position.set(-.13, .0, len / 2 - .05);
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(.035, .05, len * .7), M.stone); p2.position.set(.13, .0, len * .35 - .05);
  const p3 = new THREE.Mesh(new THREE.BoxGeometry(.16, .05, .035), M.stone); p3.position.set(-.06, 0, len - .06);
  g.add(p1, p2, p3); g.position.set(x, 0, z); g.rotation.y = a; scene.add(cast(g));
  // little boats
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.02, .015, .055), k % 2 ? M.white : M.red); b.position.set(-.06 + k * .04, .01, .06 + (k % 2) * .05); g.add(b); }
  return new THREE.Vector3(x, 0, z);
}
harbour(14.972, 55.212); harbour(15.143, 55.136, .38); const RONNE_H = harbour(14.692, 55.101, .7); harbour(15.130, 55.058, .55); harbour(14.800, 55.276, .35); harbour(14.710, 55.183, .32);

/* ---------- landmarks ---------- */
// Hammershus: ruin on the granite ridge
const HAM = at(14.7625, 55.2712);
{
  const g = new THREE.Group();
  const ring = [[-.34,-.55],[.05,-.62],[.30,-.42],[.32,-.05],[.22,.35],[.02,.62],[-.22,.52],[-.33,.12]];
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az), h = .09 + ((i * 37) % 5) * .012;
    const w = new THREE.Mesh(new THREE.BoxGeometry(.035, h + .5, len + .03), i % 3 ? M.stone : M.stoneDark);
    w.position.set((ax + bx) / 2, h / 2 - .25, (az + bz) / 2); w.rotation.y = Math.atan2(bx - ax, bz - az); g.add(w);
    // broken crenellation
    for (let c = 0; c < Math.floor(len / .07); c++) if ((c + i) % 2 === 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(.04, .025, .035), M.stone); const t = (c + .5) / Math.floor(len / .07); m.position.set(ax + (bx - ax) * t, h + .012, az + (bz - az) * t); m.rotation.y = w.rotation.y; g.add(m); }
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, h + .55, 10), M.stoneDark); tw.position.set(ax, (h + .05) / 2 - .25, az); g.add(tw);
  }
  // Mantel tower: tall square keep with open top
  const keep = new THREE.Group();
  const kH = .36, kW = .16, t = .025;
  for (const [x, z, w, d] of [[0, -kW / 2, kW, t], [0, kW / 2, kW, t], [-kW / 2, 0, t, kW], [kW / 2, 0, t, kW]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, kH, d), M.stone); m.position.set(x, kH / 2, z); keep.add(m); }
  for (let i = 0; i < 4; i++) { const win = new THREE.Mesh(new THREE.BoxGeometry(.03, .05, .03), M.slate); win.position.set(0, .22 + (i % 2) * .08, i < 2 ? -kW / 2 : kW / 2); keep.add(win); }
  keep.position.set(.02, 0, -.1); g.add(keep);
  const hall = new THREE.Mesh(new THREE.BoxGeometry(.22, .12, .1), M.stoneDark); hall.position.set(-.08, .06, .22); g.add(hall);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(.1, .16, .1), M.stone); gate.position.set(.02, .08, .58); g.add(gate);
  // granite plinth
  
  g.position.copy(HAM); g.rotation.y = .35; g.scale.setScalar(1.15); scene.add(cast(g));
}
// Østerlars round church
const OST = at(14.9555, 55.1815);
{
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.2, .215, .22, 40), M.lime); body.position.y = .11; g.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(.235, .2, 40), M.shingle); roof.position.y = .22 + .1; g.add(roof);
  const top = new THREE.Mesh(new THREE.ConeGeometry(.025, .07, 12), M.shingle); top.position.y = .45; g.add(top);
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + .2; if (Math.abs(a - 4.7) < .5) continue; const b = new THREE.Mesh(new THREE.BoxGeometry(.055, .2, .09), M.lime); b.geometry.translate(0, .1, 0); b.position.set(Math.cos(a) * .23, 0, Math.sin(a) * .23); b.rotation.y = -a; b.rotation.z = 0; b.scale.set(1, 1, 1); const bt = new THREE.Mesh(new THREE.CylinderGeometry(.0, .045, .06, 4, 1), M.lime); bt.position.set(Math.cos(a) * .232, .225, Math.sin(a) * .232); bt.rotation.y = -a + Math.PI / 4; g.add(b, bt); }
  const nave = new THREE.Mesh(new THREE.BoxGeometry(.2, .16, .22), M.lime); nave.position.set(0, .08, -.29); g.add(nave);
  const ns = new THREE.Shape(); ns.moveTo(-.115, 0); ns.lineTo(.115, 0); ns.lineTo(0, .1); ns.closePath();
  const nr = new THREE.Mesh(new THREE.ExtrudeGeometry(ns, { depth: .24, bevelEnabled: false }), M.slate); nr.position.set(0, .16, -.41); g.add(nr);
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .12, 24, 1, false, 0, Math.PI), M.lime); apse.position.set(0, .06, -.4); apse.rotation.y = Math.PI / 2; g.add(apse);
  const porch = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .08), M.lime); porch.position.set(.0, .05, .24); g.add(porch);
  const pr = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-.06, 0); s.lineTo(.06, 0); s.lineTo(0, .05); s.closePath(); return s; })(), { depth: .09, bevelEnabled: false }), M.shingle); pr.position.set(0, .1, .2); g.add(pr);
  
  
  g.position.copy(OST); g.rotation.y = 1.4; g.scale.setScalar(1.2); scene.add(cast(g));
}
// Dueodde lighthouse
const DUE = at(15.0895, 54.9985);
let beam;
{
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.05, .068, .95, 32), M.white); shaft.position.y = .475; g.add(shaft);
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .018, 32), M.slate); gal.position.y = .96; g.add(gal);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(.083, .004, 6, 40), M.slate); rail.rotation.x = Math.PI / 2; rail.position.y = .995; g.add(rail);
  const lan = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .07, 24), M.glass); lan.position.y = 1.005; g.add(lan);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.05, 24, 12, 0, 6.28, 0, Math.PI / 2), M.slate); cap.position.y = 1.04; g.add(cap);
  const bh = new THREE.Mesh(new THREE.BoxGeometry(.16, .06, .1), M.white); bh.position.set(.14, .03, .05); g.add(bh);
  const bhr = new THREE.Mesh(new THREE.BoxGeometry(.17, .025, .11), M.red); bhr.position.set(.14, .07, .05); g.add(bhr);
  g.position.copy(DUE); g.scale.setScalar(.72); scene.add(cast(g));
  const bg = new THREE.ConeGeometry(.6, 7, 32, 1, true); bg.translate(0, -3.5, 0); bg.rotateZ(Math.PI / 2);
  beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uO: { value: 0 } },
    vertexShader: 'varying float vX; void main(){ vX = position.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float uO; varying float vX; void main(){ gl_FragColor = vec4(vec3(1.,.86,.6)*uO*smoothstep(7.,0.,vX)*.35, 1.); }' }));
  beam.position.copy(DUE).add(new THREE.Vector3(0, .725, 0)); beam.visible = false; scene.add(beam);
}
// Kongemindet on Rytterknægten
const ALM = at(14.905, 55.1175);
{
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, .22, 8), M.stone); t.position.y = .11; g.add(t);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(.055, .045, .03, 8), M.stoneDark); c.position.y = .235; g.add(c);
  g.position.copy(ALM); scene.add(cast(g));
}
const GUD = at(14.9725, 55.2095);

/* ---------- ferry ---------- */
let ferry, wake;
{
  const g = new THREE.Group();
  const hs = new THREE.Shape(); hs.moveTo(-.07, -.3); hs.lineTo(.07, -.3); hs.lineTo(.07, .18); hs.quadraticCurveTo(.06, .3, 0, .36); hs.quadraticCurveTo(-.06, .3, -.07, .18); hs.closePath();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: .05, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 }), M.hull);
  hull.rotation.x = -Math.PI / 2; hull.position.y = .0; g.add(hull);
  const band = new THREE.Mesh(new THREE.BoxGeometry(.142, .016, .55), M.hullBand); band.position.set(0, .018, -.03); g.add(band);
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(.12, .045, .32), M.hull); s1.position.set(0, .08, -.04); g.add(s1);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(.1, .035, .14), M.hull); s2.position.set(0, .12, .02); g.add(s2);
  const win = new THREE.Mesh(new THREE.BoxGeometry(.123, .012, .3), M.glass); win.position.set(0, .085, -.04); g.add(win);
  const fun = new THREE.Mesh(new THREE.BoxGeometry(.04, .05, .05), M.hullBand); fun.position.set(0, .16, -.1); g.add(fun);
  ferry = cast(g); scene.add(ferry);
  const wg = new THREE.PlaneGeometry(.5, 3.2, 1, 16).rotateX(-Math.PI / 2); wg.translate(0, .006, -1.85);
  wake = new THREE.Mesh(wg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: U.uTime, uN: U.uNight },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float uT,uN; varying vec2 vU; void main(){ float along = vU.y; float w = mix(.12,.5,1.-along); float x = abs(vU.x-.5)*2.; float a = smoothstep(w,w*.4,x)*along*along*.55; a *= .7+.3*sin((1.-along)*60.-uT*6.); gl_FragColor = vec4(vec3(1.)*(1.-uN*.5), a); }' }));
  ferry.add(wake);
}
const FERRY_A = new THREE.Vector3(RONNE_H.x - .85, 0, RONNE_H.z - .1), FERRY_B = new THREE.Vector3(-44, 0, -14);

/* ---------- light presets ---------- */
const PRESETS = {
  golden:   { sun: [-.8, .26, .38], sunCol: 0xffc690, sunI: 4.2, hemiS: 0xe9d9c4, hemiG: 0x4d4a3c, hemiI: .55, top: 0x7ea7c9, hor: 0xf4cfa2, deep: 0x22586e, shallow: 0x58a8a2, fog: .0062, exp: 1.0, night: 0 },
  midsummer:{ sun: [.35, .88, .38], sunCol: 0xfff4e2, sunI: 3.3, hemiS: 0xd4e6f5, hemiG: 0x5d6a4c, hemiI: .9, top: 0x4f90cc, hor: 0xd6e8f2, deep: 0x175a78, shallow: 0x5cbcba, fog: .0055, exp: .92, night: 0 },
  twilight: { sun: [-.88, .1, -.3], sunCol: 0xff9a78, sunI: 1.1, hemiS: 0x8f9ccc, hemiG: 0x3a3448, hemiI: 1.1, top: 0x1c2a52, hor: 0xe2a58f, deep: 0x1a2c4c, shallow: 0x3f6a84, fog: .0052, exp: 1.25, night: 1 }
};
const cur = { sun: new THREE.Vector3(...PRESETS.golden.sun).normalize(), sunCol: new THREE.Color(), hemiS: new THREE.Color(), hemiG: new THREE.Color(), top: new THREE.Color(), hor: new THREE.Color(), deep: new THREE.Color(), shallow: new THREE.Color(), sunI: 0, hemiI: 0, fog: 0, exp: 1, night: 0 };
let from = null, to = PRESETS.golden, lt = 1;
function snap(p) { return { sun: new THREE.Vector3(...p.sun).normalize(), sunCol: new THREE.Color(p.sunCol), hemiS: new THREE.Color(p.hemiS), hemiG: new THREE.Color(p.hemiG), top: new THREE.Color(p.top), hor: new THREE.Color(p.hor), deep: new THREE.Color(p.deep), shallow: new THREE.Color(p.shallow), sunI: p.sunI, hemiI: p.hemiI, fog: p.fog, exp: p.exp, night: p.night }; }
let A = snap(PRESETS.golden), B = A;
function setLight(name) { A = { sun: cur.sun.clone(), sunCol: cur.sunCol.clone(), hemiS: cur.hemiS.clone(), hemiG: cur.hemiG.clone(), top: cur.top.clone(), hor: cur.hor.clone(), deep: cur.deep.clone(), shallow: cur.shallow.clone(), sunI: cur.sunI, hemiI: cur.hemiI, fog: cur.fog, exp: cur.exp, night: cur.night }; B = snap(PRESETS[name]); lt = 0; document.body.classList.toggle('tw', name === 'twilight'); }
function applyLight(t) {
  const e = t * t * (3 - 2 * t);
  cur.sun.copy(A.sun).lerp(B.sun, e).normalize();
  for (const k of ['sunCol', 'hemiS', 'hemiG', 'top', 'hor', 'deep', 'shallow']) cur[k].copy(A[k]).lerp(B[k], e);
  for (const k of ['sunI', 'hemiI', 'fog', 'exp', 'night']) cur[k] = A[k] + (B[k] - A[k]) * e;
  SUN.copy(cur.sun); sun.color.copy(cur.sunCol); sun.intensity = cur.sunI;
  sun.position.copy(cur.sun).multiplyScalar(70); sun.target.position.set(0, 0, 0);
  hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hemiI;
  U.uSunCol.value.copy(cur.sunCol); U.uSkyTop.value.copy(cur.top); U.uSkyHor.value.copy(cur.hor);
  U.uDeep.value.copy(cur.deep); U.uShallow.value.copy(cur.shallow); U.uFogCol.value.copy(cur.hor).lerp(cur.top, .15); U.uFogDen.value = cur.fog; U.uNight.value = cur.night;
  scene.fog.color.copy(U.uFogCol.value); scene.fog.density = cur.fog; renderer.toneMappingExposure = cur.exp;
  M.wall.emissiveIntensity = cur.night * .55; M.glass.emissiveIntensity = cur.night * 2.5;
  beam.visible = cur.night > .3; beam.material.uniforms.uO.value = Math.max(0, cur.night - .3) / .7;
}
applyLight(1); A = B;

/* ---------- places ---------- */
const PLACES = [
  { id: 'hammershus', n: 1, name: 'Hammershus', sub: 'North coast', pos: HAM, look: [-2.6, 1.5, 2.4], dist: 5.2,
    area: 'Hammerknuden · the northern tip', lede: 'Castle ruins high on the granite above the sea, with cliff paths running round Hammerknuden to Sandvig and Allinge.',
    facts: [['What it is', 'Northern Europe\u2019s largest medieval castle ruin, on the cliffs of the island\u2019s north-west corner.'], ['From the sea', 'Bornholms Bådfart runs boat tours along the coast to Hammershus and Helligdommen.'], ['In summer', 'At Opal Lake nearby you can soar down Denmark\u2019s longest zipline.']] },
  { id: 'gudhjem', n: 2, name: 'Gudhjem', sub: 'Harbour town', pos: GUD, look: [2.6, 1.0, -0.6], dist: 4.6,
    area: 'North-east coast', lede: 'Steep lanes of low, colour-washed houses tumbling down to a small granite harbour.',
    facts: [['Eat', 'Gudhjem Røgeri is the place for \u201cSol over Gudhjem\u201d: smoked herring on rye with a raw egg yolk.'], ['Every June', 'The harbour hosts Sol over Gudhjem, Denmark\u2019s largest cooking competition.'], ['Further out', 'Christiansøfarten sails to Christiansø, the world\u2019s earliest naval base and fortress.']] },
  { id: 'osterlars', n: 3, name: 'Østerlars', sub: 'Round church', pos: OST, look: [-1.4, 1.3, 2.6], dist: 3.6,
    area: 'Inland from Gudhjem', lede: 'The largest of Bornholm\u2019s four medieval round churches: whitewashed walls, heavy buttresses and a dark conical roof.',
    facts: [['Built', 'In the 12th century, as a church and a place of refuge.'], ['Next door', 'The Bornholm Medieval Centre in Østerlars brings the period to life.'], ['Getting there', 'A short drive or bike ride up from Gudhjem.']] },
  { id: 'almindingen', n: 4, name: 'Almindingen', sub: 'Forest', pos: ALM, look: [-3.2, 2.2, 3.6], dist: 8.5,
    area: 'The heart of the island', lede: 'Ancient woods in the middle of Bornholm, around the island\u2019s highest ground at Rytterknægten.',
    facts: [['Wildlife', 'You might meet a bison in its natural habitat.'], ['Walk', 'The steep rock walls of Ekkodalen, the Echo Valley.'], ['Ride', 'Mountain bike trails through the forest.']] },
  { id: 'dueodde', n: 5, name: 'Dueodde', sub: 'Southern beach', pos: DUE, look: [-2.6, 1.0, 2.8], dist: 5.0,
    area: 'The southern tip', lede: 'White sand and dunes on the south coast, with the lighthouse standing over the pines.',
    facts: [['The beach', 'Fine white sand that runs for kilometres along the south coast.'], ['Lighthouse', 'Dueodde Fyr, Denmark\u2019s tallest lighthouse.'], ['Nearby', 'Snogebæk Røgeri, a smokehouse and shop, a few minutes up the coast.']] }
];
const ARRIVE = { id: 'arrive', name: 'Getting here', pos: RONNE_H.clone(), look: [-6.5, 5.2, 5.5], dist: 12,
  area: 'Rønne · the ferry and airport town', lede: 'Getting here means flying or taking a ferry, and the holiday starts the moment you see the Baltic.',
  facts: [['Via Ystad', 'Bornholmslinjen fast ferry, about 1 h 20 min. Copenhagen to the island in under three hours, over the Øresund Bridge.'], ['From Køge', 'Overnight ferry to Rønne, about 5\u00bd hours. Cabins available.'], ['From Germany', 'Sassnitz to Rønne, around 3 h 20 min, April to December.'], ['By air', 'DAT flies year-round from Copenhagen to Rønne, about 35 minutes.'], ['Car-free', 'Kombardo Express buses, or DSB tickets that include the ferry.']] };

/* ---------- planner ---------- */
const IT = {
  food: [['gudhjem', 'Smokehouse lunch in Gudhjem', 'Sol over Gudhjem at the harbour, then the coast path to Melsted.'], ['osterlars', 'Farm shops inland', 'Local cheese, rapeseed, mustard and berries from the island\u2019s farms.'], ['dueodde', 'Snogebæk and the south', 'Smoked fish at Snogebæk Røgeri, then sunset on the dunes.']],
  nature: [['hammershus', 'Cliffs at Hammerknuden', 'Walk from Hammershus along the granite coast to Sandvig.'], ['almindingen', 'Almindingen\u2019s old woods', 'Look for the bison, then walk the rock walls of Ekkodalen.'], ['gudhjem', 'The north-east coast', 'Helligdommen\u2019s cliffs by boat, and dinner in Gudhjem.']],
  beaches: [['dueodde', 'Dueodde\u2019s white sand', 'A long morning on the dunes below the lighthouse.'], ['dueodde', 'Snogebæk and Balka', 'Shallow water, sandy bays and a smokehouse lunch.'], ['gudhjem', 'Harbour baths up north', 'A dip from a harbour bath and the rocks at Melsted.']],
  culture: [['osterlars', 'The round church', 'Østerlars Church and the Bornholm Medieval Centre.'], ['hammershus', 'Hammershus', 'The castle ruins and the cliffs they guard.'], ['gudhjem', 'Out to Christiansø', 'The ferry from Gudhjem to the old naval fortress.']]
};
const SEASON = {
  spring: { note: 'Spring is quiet and green. Book ferries early for Easter and Whitsun.', tweak: null },
  summer: { note: 'High season: book ferry or flight well in advance.', tweak: { food: [0, 'In June, Sol over Gudhjem fills the harbour.'], nature: [0, 'Add Denmark\u2019s longest zipline at Opal Lake.'], culture: [2, 'In August, Wonderfestiwall is the island\u2019s biggest festival.'] } },
  autumn: { note: 'Autumn means empty beaches, bright woods and cosy harbour towns.', tweak: null },
  winter: { note: 'Winter is for calm walks and warm kitchens. Check opening hours before you go.', tweak: { beaches: [2, 'A winter dip from a harbour bath, then warm up indoors.'] } }
};
let season = 'summer', interest = 'food';
const $ = (id) => document.getElementById(id);
function renderItin() {
  const days = IT[interest].map(d => d.slice()); const tw = SEASON[season].tweak?.[interest];
  if (tw) days[tw[0]][2] = days[tw[0]][2] + ' ' + tw[1];
  $('itin').innerHTML = days.map((d, i) => '<li data-go="' + d[0] + '"><span class="day">Day ' + (i + 1) + '</span><div><b>' + d[1] + '</b><span>' + d[2] + '</span></div></li>').join('');
  $('itinNote').textContent = SEASON[season].note;
}
$('season').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; season = b.dataset.s; [...$('season').children].forEach(x => x.classList.toggle('on', x === b)); renderItin(); });
$('interest').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; interest = b.dataset.i; [...$('interest').children].forEach(x => x.classList.toggle('on', x === b)); renderItin(); });
$('itin').addEventListener('click', e => { const li = e.target.closest('li'); if (li) go(li.dataset.go); });
renderItin();

/* ---------- dock, pins, labels ---------- */
const dock = $('dock');
dock.innerHTML = PLACES.map(p => '<button data-go="' + p.id + '"><span class="n">' + p.n + '</span><span class="t">' + p.name + '<span class="s">' + p.sub + '</span></span></button>').join('');
dock.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.go); });
const labelsEl = $('labels');
const PINS = PLACES.map(p => { const el = document.createElement('div'); el.className = 'pin'; el.innerHTML = '<span class="dot">' + p.n + '</span><span class="nm">' + p.name + '</span>'; el.onclick = () => go(p.id); if (p.id === 'osterlars') el.classList.add('left'); labelsEl.appendChild(el); return { el, v: p.pos.clone().add(new THREE.Vector3(0, p.id === 'dueodde' ? .95 : p.id === 'hammershus' ? .55 : p.id === 'osterlars' ? .62 : .22, 0)), id: p.id }; });
const LABELS = [
  ['Østersøen \u00b7 Baltic Sea', 'big', [-4, 0, 26]], ['Christiansø', 'small', [...[ll(15.186, 55.320)].map(a => [a[0], .25, a[1]])[0]]], ['Rønne', 'small', [RONNE_H.x + .9, .35, RONNE_H.z + .1]],
  ['Svaneke', 'small', [ll(15.141, 55.135)[0] - .3, .4, ll(15.141, 55.135)[1]]], ['Nexø', 'small', [ll(15.127, 55.062)[0] - .4, .3, ll(15.127, 55.062)[1]]], ['Allinge', 'small', [ll(14.80, 55.272)[0] + .5, .5, ll(14.80, 55.272)[1]]],
  ['to Ystad \u00b7 1 h 20 min by fast ferry', 'small', [-30, .1, -9.6]]
].map(([t, c, p]) => { const el = document.createElement('div'); el.className = 'maplabel ' + c; el.textContent = t; labelsEl.appendChild(el); return { el, v: new THREE.Vector3(...p), onlyArrive: t.startsWith('to Ystad') }; });
const tmp = new THREE.Vector3();
function placeEl(o, offX = 0, center = false) {
  if (o.onlyArrive && active !== 'arrive') { o.el.style.opacity = 0; return; }
  tmp.copy(o.v).project(camera);
  const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.15;
  if (!vis) { o.el.style.opacity = 0; return; }
  const x = (tmp.x * .5 + .5) * innerWidth, y = (-tmp.y * .5 + .5) * innerHeight;
  o.el.style.transform = 'translate(' + (x + offX) + 'px,' + y + 'px)' + (center ? ' translate(-50%,-50%)' : '');
  o.el.style.opacity = '';
}

/* ---------- camera flights ---------- */
const OVER = isMobile ? { t: new THREE.Vector3(1.5, 0, 1), p: new THREE.Vector3(1.5 + 29.5 * 1.18, 50 * 1.18, 1 + 42 * 1.18) } : { t: new THREE.Vector3(-6.5, 0, -.5), p: new THREE.Vector3(-2, 31, 49) };
let fly = null, active = null; const vo = new THREE.Vector2(0, isMobile ? .11 : 0), voT = vo.clone();
function flyTo(target, pos, dur = 2.6) {
  fly = { t0: performance.now(), dur: dur * 1000, ft: controls.target.clone(), fp: camera.position.clone(), tt: target.clone(), tp: pos.clone() };
  controls.enabled = false; controls.autoRotate = false;
}
function go(id) {
  const p = id === 'arrive' ? ARRIVE : PLACES.find(x => x.id === id); if (!p) return;
  active = id; voT.set(isMobile ? 0 : 205, isMobile ? .25 : 0);
  const tgt = p.pos.clone().add(new THREE.Vector3(0, id === 'dueodde' ? .32 : .12, 0));
  const off = new THREE.Vector3(...p.look).normalize().multiplyScalar(p.dist * (isMobile ? 1.5 : 1));
  flyTo(tgt, tgt.clone().add(off));
  $('cArea').textContent = p.area; $('cTitle').textContent = p.name; $('cLede').textContent = p.lede;
  $('cFacts').innerHTML = p.facts.map(f => '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>').join('');
  $('planner').style.display = id === 'arrive' ? 'none' : '';
  if (id !== 'arrive' && IT[interest].every(d => d[0] !== id)) { const best = Object.keys(IT).find(k => IT[k][0][0] === id) || Object.keys(IT).find(k => IT[k].some(d => d[0] === id)); if (best) { interest = best; [...$('interest').children].forEach(x => x.classList.toggle('on', x.dataset.i === best)); renderItin(); } }
  const card = $('card'); card.hidden = false; requestAnimationFrame(() => card.classList.add('show')); card.querySelector('.card-scroll').scrollTop = 0;
  $('intro').classList.add('away');
  [...dock.children].forEach(b => b.classList.toggle('on', b.dataset.go === id));
  PINS.forEach(pn => pn.el.classList.toggle('on', pn.id === id));
}
function home() {
  active = null; voT.set(0, isMobile ? .11 : 0); flyTo(OVER.t, OVER.p, 2.4);
  $('card').classList.remove('show'); $('intro').classList.remove('away');
  [...dock.children].forEach(b => b.classList.remove('on')); PINS.forEach(pn => pn.el.classList.remove('on'));
}
$('cardClose').onclick = home; $('home').onclick = (e) => { e.preventDefault(); home(); };
$('startTour').onclick = () => go('hammershus'); $('getHere').onclick = () => go('arrive');
document.querySelectorAll('.light button').forEach(b => b.onclick = () => { document.querySelectorAll('.light button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); setLight(b.dataset.light); });
addEventListener('keydown', e => { if (e.key === 'Escape') home(); const n = +e.key; if (n >= 1 && n <= 5) go(PLACES[n - 1].id); });
controls.addEventListener('start', () => { controls.autoRotate = false; });

// opening shot
camera.position.set(OVER.p.x - 30, OVER.p.y + 40, OVER.p.z + 30); controls.target.copy(OVER.t);
flyTo(OVER.t, OVER.p, 3.6);

/* ---------- loop ---------- */
const clock = new THREE.Clock(); let frames = 0;
const scaleBar = $('scaleBar'), scaleTxt = $('scaleTxt'), compass = document.querySelector('#compass svg');
function tick(fixed) {
  const dt = fixed ? .016 : Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  U.uTime.value = t;
  if (lt < 1) { lt = Math.min(1, lt + dt / 1.4); applyLight(lt); }
  if (fly) {
    let k = Math.min(1, (performance.now() - fly.t0) / fly.dur); const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    controls.target.lerpVectors(fly.ft, fly.tt, e);
    camera.position.lerpVectors(fly.fp, fly.tp, e);
    const lift = Math.sin(Math.PI * e) * Math.min(14, fly.fp.distanceTo(fly.tp) * .22); camera.position.y += lift;
    if (k >= 1) { fly = null; controls.enabled = true; if (!active) { controls.autoRotate = true; controls.autoRotateSpeed = .22; } }
  }
  vo.lerp(voT, fixed ? 1 : Math.min(1, dt * 2.2));
  if (vo.lengthSq() > 1e-6) camera.setViewOffset(innerWidth, innerHeight, vo.x, vo.y * innerHeight, innerWidth, innerHeight); else camera.clearViewOffset();
  controls.update();
  // ferry shuttles between Rønne and Ystad
  const per = 90, ph = (t % per) / per; const leg = ph < .5 ? ph * 2 : 2 - ph * 2; const ease = leg * leg * (3 - 2 * leg);
  ferry.position.lerpVectors(FERRY_A, FERRY_B, ease); ferry.position.y = .01 + Math.sin(t * 1.3) * .004;
  const dir = ph < .5 ? FERRY_B.clone().sub(FERRY_A) : FERRY_A.clone().sub(FERRY_B); ferry.rotation.y = Math.atan2(dir.x, dir.z); ferry.scale.setScalar(1.25);
  wake.visible = leg > .01 && leg < .99;
  beam.rotation.y = t * .8;
  renderer.render(scene, camera);
  PINS.forEach(p => placeEl(p)); LABELS.forEach(l => placeEl(l, 0, true));
  // scale bar & compass
  const d = camera.position.distanceTo(controls.target), px = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360) * d);
  let km = 10; for (const c of [.2, .5, 1, 2, 5, 10, 20]) if (c * px >= 60) { km = c; break; }
  scaleBar.style.width = Math.round(km * px) + 'px'; scaleTxt.textContent = (km < 1 ? km * 1000 + ' m' : km + ' km');
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z); compass.style.transform = 'rotate(' + (az * 180 / Math.PI) + 'deg)';
  if (++frames === 3) { document.getElementById('veil').classList.add('gone'); window.__ready = true; }
}
function frame() { if (!window.__hold) tick(); requestAnimationFrame(frame); }
window.__snap = (n = 2) => { if (fly) fly.t0 = -1e9; if (lt < 1) { lt = 1; applyLight(1); } for (let i = 0; i < n; i++) tick(true); };
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
window.__go = go; window.__home = home; window.__setLight = (n) => document.querySelector('.light button[data-light="' + n + '"]').click();
window.__skip = () => { if (fly) { fly.t0 = -1e9; } };
frame();
