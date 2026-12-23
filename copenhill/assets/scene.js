
import * as THREE from 'three';
import { OrbitControls } from './three/addons/OrbitControls.js';
import { Sky } from './three/addons/Sky.js';
import { Water } from './three/addons/Water.js';
import { mergeGeometries } from './three/addons/BufferGeometryUtils.js';

// ---------- deterministic random ----------
let _s = 1337; const rnd = () => (_s = (_s * 16807) % 2147483647) / 2147483647;
const lerp = (a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth = t => t*t*(3-2*t);

// ---------- Amager Bakke massing (metres) ----------
const X0 = -130, X1 = 60, XT = 92, W = 48;
function roofH(x){
  if (x <= X0) return 0;
  if (x < X1){ const t=(x-X0)/(X1-X0); return 80*(0.22*t+0.78*t*t); }
  return 80 + 5*smooth(clamp((x-X1)/(XT-X1),0,1));
}
const slopeC = x => 7*Math.sin((x-X0)/48);
const slopeHW = x => { const t=clamp((x-X0)/(X1-X0),0,1); return 12 + 7*(1-t); };
function terrain(x,z){
  const h = roofH(x);
  if (x > X1+2) return h;
  const d = Math.abs(z - slopeC(x)) - slopeHW(x);
  if (d < 1.5) return h;
  const k = Math.min(1,(d-1.5)/7) * Math.min(1, (W-Math.abs(z))/3 + 0.2) * Math.min(1,(x-X0)/12);
  return h + k*(1.4 + 1.1*Math.sin(x*0.11+z*0.23) + 0.7*Math.sin(x*0.047-z*0.31) + 0.35*Math.sin(x*0.6+z*0.4));
}

// ---------- renderer ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, innerWidth/innerHeight, 1, 14000);
camera.position.set(-330, 190, 360);
const controls = new OrbitControls(camera, canvas);
controls.target.set(-10, 30, 0);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.minDistance = 35; controls.maxDistance = 1100;
controls.maxPolarAngle = Math.PI*0.48;
controls.autoRotate = true; controls.autoRotateSpeed = 0.18;
controls.rotateSpeed = 0.55; controls.zoomSpeed = 0.8;

// ---------- sky, sun, environment ----------
const sky = new Sky(); sky.scale.setScalar(12000); scene.add(sky);
const sun = new THREE.Vector3();
const sunLight = new THREE.DirectionalLight(0xffffff, 3);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048,2048);
const sc = sunLight.shadow.camera; sc.left=-190; sc.right=190; sc.top=190; sc.bottom=-190; sc.near=10; sc.far=1200;
sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.35;
sunLight.target.position.set(-10,20,0);
scene.add(sunLight, sunLight.target);
const hemi = new THREE.HemisphereLight(0xdfeaf2, 0x4a5a3c, 0.35); scene.add(hemi);
const pmrem = new THREE.PMREMGenerator(renderer);
const skyScene = new THREE.Scene(); const skyForEnv = new Sky(); skyForEnv.scale.setScalar(1000); skyScene.add(skyForEnv);
let envRT = null;
scene.fog = new THREE.Fog(0xcfdbe3, 700, 5200);

// ---------- textures ----------
function canvasTex(w,h,draw,repeat){
  const c=document.createElement('canvas'); c.width=w; c.height=h; const g=c.getContext('2d'); draw(g,w,h);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if(repeat) t.repeat.set(...repeat); return t;
}
// Neveplast: interlocking green bristle cells
const neveTex = canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#2c8a4a'; g.fillRect(0,0,w,h);
  const s=32;
  for(let y=-1;y<h/s+1;y++) for(let x=-1;x<w/s+1;x++){
    const cx=x*s+(y%2?s/2:0), cy=y*s*0.86;
    g.beginPath();
    for(let i=0;i<6;i++){const a=Math.PI/3*i+Math.PI/6; g.lineTo(cx+Math.cos(a)*s*0.5, cy+Math.sin(a)*s*0.5);} g.closePath();
    g.fillStyle = 'rgba(70,170,96,'+(0.55+Math.random()*0.25)+')'; g.fill();
    g.lineWidth=3.2; g.strokeStyle='rgba(16,70,36,0.9)'; g.stroke();
    g.fillStyle='rgba(10,45,22,0.55)'; g.beginPath(); g.arc(cx,cy,s*0.17,0,7); g.fill();
  }
}, [1,1]);
const grassTex = canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#55704a'; g.fillRect(0,0,w,h);
  for(let i=0;i<5000;i++){ const v=Math.random(); g.fillStyle = v<.5?'rgba(40,66,38,.35)':(v<.85?'rgba(112,138,84,.3)':'rgba(150,140,110,.25)'); g.fillRect(Math.random()*w,Math.random()*h,2,2); }
},[1,1]);

// ---------- facade backing (dark glazing core) ----------
const prof = new THREE.Shape(); prof.moveTo(X0,0);
for(let x=X0;x<=XT;x+=2) prof.lineTo(x, Math.max(0,roofH(x)-0.6));
prof.lineTo(XT,0); prof.closePath();
const coreGeo = new THREE.ExtrudeGeometry(prof,{depth:W*2, bevelEnabled:false, steps:1});
coreGeo.translate(0,0,-W);
const coreMat = new THREE.MeshStandardMaterial({ color:0x33424c, metalness:0.9, roughness:0.12, envMapIntensity:1.4 });
const core = new THREE.Mesh(coreGeo, coreMat); core.receiveShadow = true; scene.add(core);

// ---------- staggered aluminium planter modules (instanced) ----------
const modGeo = new THREE.BoxGeometry(1,1,1);
const alu = new THREE.MeshStandardMaterial({ color:0xaab2b8, metalness:1.0, roughness:0.34, envMapIntensity:1.1 });
const mods = [];
const ROW=2.3, MH=1.55;
for(let r=0; r*ROW+MH < 86; r++){
  const y0 = r*ROW + 0.4;
  // long sides
  for (const side of [-1,1]){
    let x = X0 + 4 + (r%2)*3.9 + rnd()*1.5;
    while (x < XT-3){
      const L = 4.6 + rnd()*2.4;
      if (roofH(x-L/2) >= y0+MH+0.4 && x+L/2 < XT-0.8) mods.push([x, y0+MH/2, side*(W+0.35+rnd()*0.55), L, MH, 0.7, rnd()]);
      x += L + 0.45 + rnd()*0.5;
    }
  }
  // tall end facade (+x), leave the climbing wall strip free
  let z = -W + 1 + (r%2)*3.2;
  while (z < W-1){
    const L = 4.4 + rnd()*2.2;
    if (Math.abs(z+L/2) > 7.5 && Math.abs(z-L/2) > 7.5 && !(z-L/2 < -7.5 && z+L/2 > 7.5) && roofH(XT) >= y0+MH) mods.push([XT+0.35+rnd()*0.55, y0+MH/2, z+L/2, 0.7, MH, L, rnd()]);
    z += L + 0.45 + rnd()*0.5;
  }
}
const modMesh = new THREE.InstancedMesh(modGeo, alu, mods.length);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3=new THREE.Vector3(), s3=new THREE.Vector3(), col=new THREE.Color();
mods.forEach((m,i)=>{ m4.compose(v3.set(m[0],m[1],m[2]), q.identity(), s3.set(m[3],m[4],m[5])); modMesh.setMatrixAt(i,m4);
  const k=0.8+m[6]*0.22; modMesh.setColorAt(i, col.setRGB(k,k*1.01,k*1.04)); });
modMesh.castShadow = modMesh.receiveShadow = true; scene.add(modMesh);

// lit windows (twilight) between modules
const winMat = new THREE.MeshStandardMaterial({ color:0x111418, emissive:0xffc27a, emissiveIntensity:0, roughness:.4 });
const wins=[]; for(let i=0;i<260;i++){ const x=lerp(X0+30,XT-4,rnd()), side=rnd()<.5?-1:1; const r=Math.floor(rnd()*36); const y=r*ROW+0.4+MH+0.35; if(roofH(x-3)>y+2) wins.push([x,y,side*(W+0.05)]); }
const winMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4.0,0.5,0.2), winMat, wins.length);
wins.forEach((w,i)=>{ m4.compose(v3.set(...w), q.identity(), s3.set(1,1,1)); winMesh.setMatrixAt(i,m4); }); scene.add(winMesh);

// ---------- roof landscape ----------
{
  const nx=260, nz=110; const g=new THREE.PlaneGeometry(1,1,nx,nz); const p=g.attributes.position;
  const colors=[]; const cA=new THREE.Color('#5d7a4c'), cB=new THREE.Color('#3f5a36'), cR=new THREE.Color('#8a8578'), cD=new THREE.Color('#b9b3a6');
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+0.5, v=p.getY(i)+0.5; const x=lerp(X0,XT,u), z=lerp(-W,W,v);
    p.setXYZ(i, x, terrain(x,z)-0.02, z);
    const n = 0.5+0.5*Math.sin(x*0.09+z*0.17)*Math.sin(x*0.031-z*0.05);
    let c = cA.clone().lerp(cB, n);
    if (Math.sin(x*0.21+z*0.13)+Math.sin(z*0.4)>1.45) c.lerp(cR,0.55);
    if (x > X1+1) c = cD.clone().lerp(cR, 0.15*n);
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(g.index); g.computeVertexNormals();
  // fix winding (plane was in XY; we remapped to XZ)
  const idx=g.index.array; for(let i=0;i<idx.length;i+=3){ const t=idx[i+1]; idx[i+1]=idx[i+2]; idx[i+2]=t; } g.computeVertexNormals();
  grassTex.repeat.set(30,14);
  const uv=g.attributes.uv; 
  const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors:true, map:grassTex, roughness:0.95, metalness:0 }));
  land.receiveShadow = true; land.castShadow = true; scene.add(land);
}

// ---------- Neveplast ski slope ribbon ----------
function ribbon(x0,x1,fnC,fnHW,lift,segX,segZ){
  const pos=[],uvs=[],ind=[]; let acc=0, prev=null;
  for(let i=0;i<=segX;i++){
    const x=lerp(x0,x1,i/segX); const c=fnC(x), hw=fnHW(x); const y=roofH(x)+lift;
    if(prev){ acc += Math.hypot(x-prev[0], y-prev[1]); } prev=[x,y];
    for(let j=0;j<=segZ;j++){ const z=c+lerp(-hw,hw,j/segZ); pos.push(x,y,z); uvs.push(acc/9, (z+40)/9); }
  }
  for(let i=0;i<segX;i++) for(let j=0;j<segZ;j++){ const a=i*(segZ+1)+j, b=a+segZ+1; ind.push(a,a+1,b, b,a+1,b+1); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2)); g.setIndex(ind); g.computeVertexNormals(); return g;
}
const slopeMat = new THREE.MeshStandardMaterial({ map:neveTex, color:0xffffff, roughness:0.62, metalness:0.0 });
const slope = new THREE.Mesh(ribbon(X0+0.5, X1+1, slopeC, slopeHW, 0.12, 240, 24), slopeMat);
slope.receiveShadow = true; scene.add(slope);
// slope edge nets
const netMat = new THREE.MeshStandardMaterial({ color:0xf3f1ea, roughness:.6 });
for (const s of [-1,1]){
  const pts=[]; for(let x=X0+2;x<=X1;x+=2){ pts.push(new THREE.Vector3(x, roofH(x)+1.1, slopeC(x)+s*(slopeHW(x)+0.6))); }
  const tube=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),200,0.09,5), netMat); tube.castShadow=true; scene.add(tube);
}
// plate lift: slim pylons + cable on the steep upper section
{
  const pts=[]; const z0 = x=> slopeC(x)-slopeHW(x)+2.2; const grp=new THREE.Group();
  for(let x=-8;x<=X1+2;x+=0.5) pts.push(new THREE.Vector3(x, roofH(x)+4.6, z0(x)));
  grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),160,0.07,4), new THREE.MeshStandardMaterial({color:0x2b2f33, metalness:.8, roughness:.4})));
  const pyl=new THREE.MeshStandardMaterial({color:0xe9ecef, metalness:.6, roughness:.35});
  for(let x=-6;x<=X1;x+=11){ const m=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.3,4.8,10), pyl); m.position.set(x, roofH(x)+2.4, z0(x)); m.castShadow=true; grp.add(m);
    const arm=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.2,1.6), pyl); arm.position.set(x, roofH(x)+4.7, z0(x)); grp.add(arm); }
  scene.add(grp);
}

// ---------- piste lines: carved light trails ----------
const PISTES = {
  black:{ c:'#16181b', glow:'#ffffff', x0:22, x1:X1-1, A:6.5, k:0.21, ph:0.3 },
  red:  { c:'#d63a32', glow:'#ff5a4e', x0:-12, x1:X1-2, A:9, k:0.15, ph:1.7 },
  blue: { c:'#2f6fd6', glow:'#4f8dff', x0:-78, x1:8, A:9.5, k:0.12, ph:2.6 },
  green:{ c:'#3fbf6a', glow:'#7dffa6', x0:X0+3, x1:-46, A:8, k:0.1, ph:0.9 },
};
const pisteObjs = {};
const trailVS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const trailFS = 'uniform float uTime; uniform vec3 uColor; uniform float uOn; uniform float uSpeed; varying vec2 vUv;' +
 'void main(){ float s=vUv.x; float head=fract(s*3.0 - uTime*uSpeed); float tail=pow(head,7.0); float core=0.22+0.78*tail; ' +
 'float edge=1.0-abs(vUv.y-0.5)*2.0; edge=smoothstep(0.0,0.9,edge); float a=core*edge*uOn; gl_FragColor=vec4(uColor*(0.6+1.8*tail), a); }';
for (const [k,p] of Object.entries(PISTES)){
  const pts=[]; for(let x=p.x1; x>=p.x0; x-=0.6){ const z = slopeC(x) + p.A*Math.sin(p.k*(x-X0)+p.ph)*Math.min(1, slopeHW(x)/14); pts.push(new THREE.Vector3(x, roofH(x)+0.32, z)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const base = new THREE.Mesh(new THREE.TubeGeometry(curve, 500, 0.16, 6), new THREE.MeshStandardMaterial({ color:p.c, roughness:.4, emissive:p.c, emissiveIntensity:0.25 }));
  const glowMat = new THREE.ShaderMaterial({ vertexShader:trailVS, fragmentShader:trailFS, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{ uTime:{value:0}, uColor:{value:new THREE.Color(p.glow)}, uOn:{value:0.85}, uSpeed:{value:0.22+Math.random()*0.05} } });
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 500, 0.75, 8), glowMat);
  scene.add(base, glow); pisteObjs[k]={ base, glow, mat:glowMat, target:0.85 };
}
function setPiste(which){
  for (const [k,o] of Object.entries(pisteObjs)){ o.target = (which==='all'||which===k) ? 1.0 : 0.08; o.base.visible = (which==='all'||which===k); }
}

// ---------- hiking trail (switchbacks) ----------
const trailPts=[];
for(let i=0;i<=900;i++){ const s=i/900; const x=lerp(X0+4, X1+4, s); const z = 37 + 6.5*Math.sin(s*Math.PI*9); trailPts.push(new THREE.Vector3(x, terrain(x,z)+0.18, z)); }
const trailCurve = new THREE.CatmullRomCurve3(trailPts);
{
  const g=ribbonAlong(trailCurve, 1.3, 600);
  const m=new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color:0xcbbfa6, roughness:.95 })); m.receiveShadow=true; scene.add(m);
}
function ribbonAlong(curve, hw, n){
  const pos=[],ind=[]; const up=new THREE.Vector3(0,1,0);
  for(let i=0;i<=n;i++){ const t=i/n; const p=curve.getPointAt(t); const tg=curve.getTangentAt(t); const side=new THREE.Vector3().crossVectors(tg,up).normalize();
    pos.push(p.x+side.x*hw, p.y, p.z+side.z*hw, p.x-side.x*hw, p.y, p.z-side.z*hw); }
  for(let i=0;i<n;i++){ const a=i*2; ind.push(a,a+2,a+1, a+1,a+2,a+3); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setIndex(ind); g.computeVertexNormals();
  if (g.attributes.normal.getY(0)<0){ for(let i=0;i<ind.length;i+=3){const t=ind[i+1];ind[i+1]=ind[i+2];ind[i+2]=t;} g.setIndex(ind); g.computeVertexNormals(); }
  return g;
}
const trailGlowMat = new THREE.ShaderMaterial({ vertexShader:trailVS, fragmentShader:trailFS, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  uniforms:{ uTime:{value:0}, uColor:{value:new THREE.Color('#ffd27a')}, uOn:{value:0}, uSpeed:{value:-0.05} } });
scene.add(new THREE.Mesh(new THREE.TubeGeometry(trailCurve, 900, 0.5, 6), trailGlowMat));

// ---------- Nordic pine clusters (instanced, merged geometry) ----------
function pineGeo(){
  const parts=[]; const trunk=new THREE.CylinderGeometry(0.12,0.18,1.4,6); trunk.translate(0,0.7,0);
  const tiers=[[1.6,2.6,1.6],[1.25,2.2,2.9],[0.85,1.9,4.0],[0.45,1.4,5.0]];
  for(const [r,h,y] of tiers){ const c=new THREE.ConeGeometry(r,h,9,1); c.translate(0,y,0); parts.push(c); }
  const foliage=mergeGeometries(parts); return { trunk, foliage };
}
const pg = pineGeo();
const trees=[];
for(let i=0;i<1400 && trees.length<620;i++){
  const x=lerp(X0+6, X1-2, Math.pow(rnd(),0.85)), z=lerp(-W+2,W-2,rnd());
  const d=Math.abs(z-slopeC(x))-slopeHW(x); if(d<3) continue;
  const cl = Math.sin(x*0.08)+Math.sin(z*0.21+x*0.03); if (cl < 0.1 && rnd()<0.75) continue;
  if (Math.abs(z-(37+6.5*Math.sin(((x-X0-4)/(X1-X0))*Math.PI*9)))<2.2) continue;
  trees.push([x, terrain(x,z), z, 0.75+rnd()*0.7, rnd()*6.28]);
}
const folMat = new THREE.MeshStandardMaterial({ color:0x2f4a33, roughness:.92, flatShading:true });
const trkMat = new THREE.MeshStandardMaterial({ color:0x5a4636, roughness:.9 });
const folI = new THREE.InstancedMesh(pg.foliage, folMat, trees.length), trkI = new THREE.InstancedMesh(pg.trunk, trkMat, trees.length);
trees.forEach((t,i)=>{ m4.compose(v3.set(t[0],t[1],t[2]), q.setFromAxisAngle(new THREE.Vector3(0,1,0),t[4]), s3.setScalar(t[3])); folI.setMatrixAt(i,m4); trkI.setMatrixAt(i,m4);
  const g=0.85+rnd()*0.3; folI.setColorAt(i, col.setRGB(0.9*g,g,0.9*g)); });
folI.castShadow=folI.receiveShadow=true; trkI.castShadow=true; scene.add(folI,trkI);

// ---------- summit: Rooftop Café pavilion, deck, glass balustrade ----------
{
  const deck = new THREE.Mesh(new THREE.BoxGeometry(28,0.4,60), new THREE.MeshStandardMaterial({ color:0x9c7a58, roughness:.8 }));
  deck.position.set(XT-15, roofH(XT-15)+0.05, 6); deck.receiveShadow=true; scene.add(deck);
  const y0 = 85.2;
  const glass = new THREE.MeshPhysicalMaterial({ color:0xbfd6de, metalness:0, roughness:0.04, transparent:true, opacity:0.32, envMapIntensity:2.2, clearcoat:1, side:THREE.DoubleSide });
  const cafe = new THREE.Mesh(new THREE.BoxGeometry(18,4.6,22), glass); cafe.position.set(XT-12, y0+2.3, -22); scene.add(cafe);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(20.5,0.5,24.5), new THREE.MeshStandardMaterial({ color:0xf2f0eb, roughness:.5 })); slab.position.set(XT-12, y0+4.85, -22); slab.castShadow=true; scene.add(slab);
  const interior = new THREE.Mesh(new THREE.BoxGeometry(17.4,0.1,21.4), new THREE.MeshStandardMaterial({ color:0x6d5541, roughness:.7 })); interior.position.set(XT-12,y0+0.06,-22); scene.add(interior);
  const warm = new THREE.PointLight(0xffb36b, 0, 60, 1.6); warm.position.set(XT-12, y0+3.2, -22); scene.add(warm); window.__cafeLight = warm;
  const mull = new THREE.MeshStandardMaterial({ color:0x2a2e31, metalness:.8, roughness:.35 });
  const mg=[]; for(let i=0;i<=9;i++){ for(const zz of [-33,-11]) { const b=new THREE.BoxGeometry(0.14,4.6,0.14); b.translate(XT-21+i*2, y0+2.3, zz); mg.push(b);} }
  for(let i=0;i<=11;i++){ for(const xx of [XT-21,XT-3]) { const b=new THREE.BoxGeometry(0.14,4.6,0.14); b.translate(xx, y0+2.3, -33+i*2); mg.push(b);} }
  scene.add(new THREE.Mesh(mergeGeometries(mg), mull));
  // glass balustrade around summit edge
  const bal = new THREE.MeshPhysicalMaterial({ color:0xdbe8ec, roughness:0.05, transparent:true, opacity:0.22, side:THREE.DoubleSide, envMapIntensity:2 });
  const b1 = new THREE.Mesh(new THREE.PlaneGeometry(2*W-2,1.15), bal); b1.rotation.y=Math.PI/2; b1.position.set(XT-0.3, 85.6, 0); scene.add(b1);
  for (const s of [-1,1]){ const b=new THREE.Mesh(new THREE.PlaneGeometry(XT-X1,1.15), bal); b.position.set((XT+X1)/2, 85, s*(W-0.3)); scene.add(b); }
  // urban fitness racks on the terrace
  const rack = new THREE.MeshStandardMaterial({ color:0x1d6f42, metalness:.5, roughness:.4 });
  for(let i=0;i<4;i++){ const g=new THREE.Group(); for(const dz of [-1.2,1.2]){ const p=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.08,2.6,8),rack); p.position.set(0,1.3,dz); g.add(p);} const bar=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,2.4,8),rack); bar.rotation.x=Math.PI/2; bar.position.y=2.6; g.add(bar); g.position.set(XT-22+i*4, 85, 26); g.traverse(o=>o.castShadow=true); scene.add(g); }
}

// ---------- 85 m climbing wall (+x facade) ----------
{
  const segW=24, segH=170; const g=new THREE.PlaneGeometry(12, 85, segW, segH); const p=g.attributes.position;
  for(let i=0;i<p.count;i++){ const z=p.getX(i), y=p.getY(i)+42.5; let d = 0.35*Math.sin(y*0.9+z*1.3)+0.25*Math.sin(y*2.3-z*0.7)+0.4*Math.sin(y*0.21+z*0.4);
    d += 2.4*Math.exp(-Math.pow((y-58)/4,2))*Math.max(0,1-Math.abs(z)/6) + 1.6*Math.exp(-Math.pow((y-31)/3,2)) + 1.1*Math.exp(-Math.pow((y-74)/2.5,2));
    if (Math.abs(z)>5.6) d*=0.2;
    p.setXYZ(i, z, y, d+1.6); }
  g.computeVertexNormals();
  const rock = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color:0x9a9890, roughness:.96, flatShading:true }));
  rock.rotation.y = Math.PI/2; rock.position.set(XT, 0, 0); rock.castShadow=rock.receiveShadow=true; scene.add(rock);
  const hold = new THREE.DodecahedronGeometry(0.28,0); const pal=['#f04e98','#ffcc29','#18b6c9','#ff7a1a','#7c4dff','#f6f6f2'];
  const H=[]; for(let route=0;route<6;route++){ const zc=-4.5+route*1.8; for(let y=1.2;y<84;y+=0.9+rnd()*0.8){ H.push([zc+(rnd()-.5)*1.4, y, route]); } }
  const hi = new THREE.InstancedMesh(hold, new THREE.MeshStandardMaterial({ roughness:.55 }), H.length);
  H.forEach((h,i)=>{ const y=h[1], z=h[0]; let d = 0.35*Math.sin(y*0.9+z*1.3)+0.25*Math.sin(y*2.3-z*0.7)+0.4*Math.sin(y*0.21+z*0.4) + 2.4*Math.exp(-Math.pow((y-58)/4,2))*Math.max(0,1-Math.abs(z)/6) + 1.6*Math.exp(-Math.pow((y-31)/3,2)) + 1.1*Math.exp(-Math.pow((y-74)/2.5,2));
    m4.compose(v3.set(XT+d+1.75, y, z), q.setFromEuler(new THREE.Euler(rnd()*3,rnd()*3,rnd()*3)), s3.setScalar(0.7+rnd()*0.9)); hi.setMatrixAt(i,m4); hi.setColorAt(i, col.set(pal[h[2]])); });
  hi.castShadow=true; scene.add(hi);
  // a single belay rope line glowing faintly
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,85,6), new THREE.MeshStandardMaterial({ color:0xff6a3d, emissive:0xff6a3d, emissiveIntensity:0.3 }));
  rope.position.set(XT+3.4, 42.5, 1.0); scene.add(rope);
}

// ---------- smokestack + steam rings ----------
const STACK = new THREE.Vector3(44, 0, -40), STACK_H = 124;
{
  const st = new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.6,STACK_H,48,1,false), new THREE.MeshStandardMaterial({ color:0xc9ced2, metalness:.85, roughness:.28 }));
  st.position.set(STACK.x, STACK_H/2, STACK.z); st.castShadow=true; scene.add(st);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(3.35,3.35,1.2,48), new THREE.MeshStandardMaterial({ color:0x1d6f42, metalness:.4, roughness:.4 }));
  band.position.set(STACK.x, STACK_H-4, STACK.z); scene.add(band);
}
const ringVS = 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';
const ringFS = 'uniform float uA; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f=abs(dot(vN,vV)); float a=pow(f,1.6)*uA; gl_FragColor=vec4(uCol*(0.85+0.25*f), a); }';
const rings=[]; const ringGeo = new THREE.TorusGeometry(4.2, 1.9, 24, 64);
for(let i=0;i<5;i++){ const m=new THREE.ShaderMaterial({ vertexShader:ringVS, fragmentShader:ringFS, transparent:true, depthWrite:false, uniforms:{ uA:{value:0}, uCol:{value:new THREE.Color(0xffffff)} } });
  const r=new THREE.Mesh(ringGeo, m); r.rotation.x=Math.PI/2; scene.add(r); rings.push({ mesh:r, t:i/5 }); }
// soft vapour
const puffTex = canvasTex(64,64,(g)=>{ const gr=g.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,64,64); });
const PUFFS=60; const puffGeo=new THREE.BufferGeometry(); const puffPos=new Float32Array(PUFFS*3); const puffSeed=[];
for(let i=0;i<PUFFS;i++){ puffSeed.push(rnd()); } puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos,3));
const puffs = new THREE.Points(puffGeo, new THREE.PointsMaterial({ map:puffTex, size:14, transparent:true, opacity:0.16, depthWrite:false, sizeAttenuation:true }));
scene.add(puffs);

// ---------- ground, quay, Ski Centre ----------
{
  const shape = new THREE.Shape(); shape.moveTo(-4000,-4000); shape.lineTo(260,-4000); shape.lineTo(260,-600); shape.lineTo(330,-560); shape.lineTo(330,-180); shape.lineTo(240,-160); shape.lineTo(250,160); shape.lineTo(420,190); shape.lineTo(430,520); shape.lineTo(220,560); shape.lineTo(140,4000); shape.lineTo(-4000,4000); shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 8); g.rotateX(-Math.PI/2);
  const asphaltTex = canvasTex(256,256,(c,w,h)=>{ c.fillStyle='#a7a59f'; c.fillRect(0,0,w,h); for(let i=0;i<6000;i++){ const v=Math.random(); c.fillStyle=v<.5?'rgba(90,90,88,.18)':'rgba(220,218,210,.18)'; c.fillRect(Math.random()*w,Math.random()*h,1.5,1.5);} },[1,1]);
  asphaltTex.repeat.set(0.02,0.02);
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map:asphaltTex, color:0xe4e0d7, roughness:.95 })); ground.receiveShadow=true; scene.add(ground);
  // park lawn around the base
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(1,64), new THREE.MeshStandardMaterial({ color:0x6f8a58, roughness:1 }));
  lawn.rotation.x=-Math.PI/2; lawn.scale.set(70,40,1); lawn.position.set(-175,0.05,30); lawn.receiveShadow=true; lawn.material.color.set(0x8a9a72);
  // quay edge
  const quay = new THREE.Mesh(new THREE.BoxGeometry(6,3,780), new THREE.MeshStandardMaterial({ color:0x8c8a84, roughness:.9 })); quay.position.set(247,-0.8,-200); scene.add(quay);
  // Ski Centre pavilion at the foot of the slope
  const sc = new THREE.Mesh(new THREE.BoxGeometry(26,5,16), new THREE.MeshPhysicalMaterial({ color:0xbfd6de, roughness:.06, transparent:true, opacity:.5, envMapIntensity:2 }));
  sc.position.set(X0-24, 2.5, -24); scene.add(sc);
  const scr = new THREE.Mesh(new THREE.BoxGeometry(28,0.6,18), new THREE.MeshStandardMaterial({ color:0xf1efe9, roughness:.5 })); scr.position.set(X0-24,5.3,-24); scr.castShadow=true; scene.add(scr);
  // sledding hill in front of Ski Café
  const sled = new THREE.Mesh(new THREE.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI/2), new THREE.MeshStandardMaterial({ color:0x3f9a5c, roughness:.7 })); sled.scale.set(16,2.2,8); sled.position.set(X0-28, 0, 12); sled.receiveShadow=true;
}
// waterfront industrial neighbours + distant Copenhagen (instanced, fogged)
{
  const B=[]; for(let i=0;i<1400;i++){ const x=lerp(-3200,180,rnd()), z=lerp(-3200,3200,rnd()); if (x>-330 && x<200 && z>-200 && z<220) continue; if (Math.hypot(x+60,z)<420) continue;
    const far = Math.hypot(x,z); const h = (far>900? 12+rnd()*16 : 7+rnd()*10) * (rnd()<0.03?2.6:1); B.push([x,h,z, 16+rnd()*30, 14+rnd()*28]); }
  const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshStandardMaterial({ roughness:.85, metalness:.05 }), B.length);
  const pal=['#f1eee8','#ebe7df','#e4dfd5','#f5f3ee'];
  B.forEach((b,i)=>{ m4.compose(v3.set(b[0],b[1]/2,b[2]), q.identity(), s3.set(b[3],b[1],b[4])); bm.setMatrixAt(i,m4); bm.setColorAt(i,col.set(pal[i%pal.length])); });
  bm.receiveShadow=true; scene.add(bm); window.__city = bm;
}

// ---------- Øresund water (GLSL water shader with sun specular) ----------
const waterNormals = new THREE.TextureLoader().load('./assets/waternormals.jpg', t=>{ t.wrapS=t.wrapT=THREE.RepeatWrapping; });
const water = new Water(new THREE.PlaneGeometry(16000,16000), { textureWidth:512, textureHeight:512, waterNormals, sunDirection:new THREE.Vector3(), sunColor:0xffffff, waterColor:0x1b4e60, distortionScale:1.8, fog:true });
water.rotation.x = -Math.PI/2; water.position.y = -0.8; scene.add(water);

// ---------- Middelgrunden offshore wind farm (20 turbines in an arc) ----------
const rotors=[];
{
  const towerMat = new THREE.MeshStandardMaterial({ color:0xf4f5f6, roughness:.45, metalness:.1 });
  const bladeGeo = new THREE.BoxGeometry(0.9, 38, 0.35); bladeGeo.translate(0,19,0);
  const blades = mergeGeometries([0,1,2].map(i=>{ const g=bladeGeo.clone(); g.rotateZ(i*Math.PI*2/3); return g; }));
  for(let i=0;i<20;i++){
    const a = -0.55 + i*0.058; const R=2600; const cx=-900, cz=-300;
    const x = cx + Math.cos(a)*R, z = cz + Math.sin(a)*R;
    const g=new THREE.Group(); g.position.set(x, 0, z);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2,2.1,64,12), towerMat); tower.position.y=32; g.add(tower);
    const nac = new THREE.Mesh(new THREE.BoxGeometry(7,3,3), towerMat); nac.position.set(1.5,65,0); g.add(nac);
    const rot = new THREE.Mesh(blades, towerMat); rot.position.set(-2.2,65,0); rot.rotation.y = Math.PI/2; rot.rotation.z = rnd()*6; g.add(rot); rotors.push(rot);
    g.rotation.y = Math.PI + Math.atan2(z, x) * 0; scene.add(g);
  }
}

// ---------- lighting moods ----------
const MOODS = {
  day:     { elev:24, azi:212, turb:2.2, ray:1.7, mie:0.003, exp:0.52, sun:3.8, sunCol:0xfff4e6, hemi:0.3, fog:0xc4d6e4, win:0, cafe:0, city:0 },
  golden:  { elev:5.5, azi:235, turb:7,  ray:2.4, mie:0.006, exp:0.58, sun:2.6, sunCol:0xffb26b, hemi:0.3, fog:0xe0b892, win:0.4, cafe:2, city:0 },
  twilight:{ elev:0.6, azi:250, turb:6, ray:3.2, mie:0.005, exp:0.95, sun:0.6, sunCol:0xffa27a, hemi:0.7, fog:0x56607e, win:2.2, cafe:9, city:1 },
};
let mood = 'day';
function applyMood(name){
  const m = MOODS[name]; mood=name;
  for (const s of [sky, skyForEnv]){ const u=s.material.uniforms; u.turbidity.value=m.turb; u.rayleigh.value=m.ray; u.mieCoefficient.value=m.mie; u.mieDirectionalG.value=0.8; }
  const phi = THREE.MathUtils.degToRad(90-m.elev), theta = THREE.MathUtils.degToRad(m.azi);
  sun.setFromSphericalCoords(1, phi, theta);
  sky.material.uniforms.sunPosition.value.copy(sun); skyForEnv.material.uniforms.sunPosition.value.copy(sun);
  water.material.uniforms.sunDirection.value.copy(sun).normalize();
  sunLight.position.copy(sun).multiplyScalar(600).add(sunLight.target.position);
  if (sunLight.position.y < 40) sunLight.position.y = 40;
  sunLight.color.set(m.sunCol); sunLight.intensity = m.sun; hemi.intensity = m.hemi;
  water.material.uniforms.sunColor.value.set(m.sunCol);
  renderer.toneMappingExposure = m.exp; scene.fog.color.set(m.fog);
  winMat.emissiveIntensity = m.win; window.__cafeLight.intensity = m.cafe;
  if (envRT) envRT.dispose(); envRT = pmrem.fromScene(skyScene); scene.environment = envRT.texture;
  scene.environmentIntensity = name==='twilight'?1.4:1; hemi.color.set(name==='twilight'?0x8fa2d6:0xdfeaf2);
  document.querySelectorAll('.moods [data-mood]').forEach(b=>b.classList.toggle('on', b.dataset.mood===name));
  document.body.dataset.mood = name;
}

// ---------- camera choreography ----------
const SHOTS = {
  overview: { p:[-330,190,360], t:[-10,30,0] },
  ski:      { p:[74,99,10],  t:[-100,-6,-4] },
  climb:    { p:[238,26,96],    t:[92,50,0] },
  cafe:     { p:[34,104,-78],   t:[86,86,-14] },
  trail:    { p:[-150,52,128],  t:[-30,30,36] },
  book:     { p:[-250,120,-300], t:[-10,32,0] },
};
let flight=null;
const ease = t => t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
const MOB = () => innerWidth < 820;
function shot(name){ const s=SHOTS[name]; const p=new THREE.Vector3(...s.p), t=new THREE.Vector3(...s.t); if(MOB()){ const k = name==='overview'||name==='book' ? 1.75 : 1.35; p.sub(t).multiplyScalar(k).add(t); if(name==='overview'||name==='book'){ t.y += 55; } else { const d=p.clone().sub(t); t.y -= 28; p.copy(t).add(d); } } return {p,t}; }
function flyTo(name, dur=2600){
  const s=shot(name); controls.autoRotate=false;
  flight = { t0:performance.now(), dur, p0:camera.position.clone(), t0v:controls.target.clone(), p1:s.p, t1:s.t };
  const dist = flight.p0.distanceTo(flight.p1); flight.lift = Math.min(140, dist*0.22);
}
function updateFlight(now){
  if(!flight) return; let t=clamp((now-flight.t0)/flight.dur,0,1); const e=ease(t);
  camera.position.lerpVectors(flight.p0, flight.p1, e); camera.position.y += Math.sin(Math.PI*e)*flight.lift;
  controls.target.lerpVectors(flight.t0v, flight.t1, ease(clamp(t*1.15,0,1)));
  if(t>=1){ flight=null; document.body.classList.remove('flying'); }
}

// ---------- HTML pins ----------
const PINS = [
  { id:'ski',   n:'01', label:'Ski slope',     pos:new THREE.Vector3(10, roofH(10)+6, slopeC(10)) },
  { id:'climb', n:'02', label:'Climbing wall', pos:new THREE.Vector3(XT+4, 52, 0) },
  { id:'cafe',  n:'03', label:'Rooftop Café',  pos:new THREE.Vector3(XT-12, 93, -22) },
  { id:'trail', n:'04', label:'Hiking trail',  pos:new THREE.Vector3(-40, roofH(-40)+7, 38) },
  { id:'book',  n:'05', label:'Ski Centre',    pos:new THREE.Vector3(X0-24, 10, -24) },
];
const pinLayer = document.getElementById('pins');
PINS.forEach(p=>{ const el=document.createElement('button'); el.className='pin'; el.dataset.zone=p.id; el.innerHTML='<span class="dot"></span><span class="pl"><b>'+p.n+'</b>'+p.label+'</span>'; el.addEventListener('click',()=>window.openZone(p.id)); pinLayer.appendChild(el); p.el=el; });
const pv=new THREE.Vector3();
function updatePins(){
  for(const p of PINS){ pv.copy(p.pos).project(camera); const vis = pv.z<1 && Math.abs(pv.x)<1.05 && Math.abs(pv.y)<1.05;
    p.el.style.opacity = vis?1:0; p.el.style.pointerEvents = vis?'auto':'none';
    p.el.style.transform='translate('+((pv.x*.5+.5)*innerWidth)+'px,'+((-pv.y*.5+.5)*innerHeight)+'px)'; }
}

// ---------- loop ----------
const clock = new THREE.Clock(); let frames=0;
function tick(){
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, now=performance.now();
  updateFlight(now); controls.update();
  water.material.uniforms.time.value += dt*0.6;
  for (const o of Object.values(pisteObjs)){ o.mat.uniforms.uTime.value = t; o.mat.uniforms.uOn.value += (o.target - o.mat.uniforms.uOn.value)*0.08; }
  trailGlowMat.uniforms.uTime.value = t; trailGlowMat.uniforms.uOn.value += ((window.__trailOn?1:0) - trailGlowMat.uniforms.uOn.value)*0.06;
  rotors.forEach((r,i)=> r.rotation.x += dt*(0.9+0.05*(i%3)));
  for (const r of rings){ r.t = (r.t + dt*0.045) % 1; const k=r.t; r.mesh.position.set(STACK.x + k*26, STACK_H + 4 + k*95, STACK.z + k*10); const s=1+k*3.2; r.mesh.scale.set(s,s,s*(1-k*0.45));
    r.mesh.material.uniforms.uA.value = Math.sin(Math.PI*Math.min(1,k*1.25))*0.42*(1-k*0.6); }
  for(let i=0;i<PUFFS;i++){ const k=(puffSeed[i]+t*0.03)%1; puffPos[i*3]=STACK.x+k*40+Math.sin(i+t*0.3)*3*k; puffPos[i*3+1]=STACK_H+2+k*60; puffPos[i*3+2]=STACK.z+Math.cos(i*1.7)*6*k+k*12; }
  puffGeo.attributes.position.needsUpdate = true;
  renderer.render(scene, camera); updatePins();
  if (++frames===3){ document.body.classList.add('ready'); window.__ready = true; }
  requestAnimationFrame(tick);
}
applyMood('day'); setPiste('all'); { const s=shot('overview'); camera.position.copy(s.p); controls.target.copy(s.t); } tick();

addEventListener('resize', ()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });
controls.addEventListener('start', ()=>{ controls.autoRotate=false; flight=null; });

window.__copenhill = { flyTo, setPiste, applyMood };
