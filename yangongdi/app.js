import * as THREE from './vendor/three.module.min.js';

/* ------------------------------------------------------------------
   杭州 · 杨公堤 —— 一个秋日的下午，六桥烟水
   全部代码绘制；树、枝叶、栏杆柱全部走 InstancedMesh（实例化）
   ------------------------------------------------------------------ */

const params = new URLSearchParams(location.search);
const FROZEN = params.has('t') ? parseFloat(params.get('t')) : null;
if (params.get('clean') === '1') document.body.classList.add('clean');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261218);
const rand = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (x) => x * x * (3 - 2 * x);

/* ---------- 渲染器 ---------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG_COLOR = new THREE.Color(0xe6cda8);
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0023);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2600);

/* ---------- 光：秋日低斜阳，从湖西照过来 ---------- */
const SUN_DIR = new THREE.Vector3(-0.56, 0.22, -0.42).normalize();
const sun = new THREE.DirectionalLight(0xffc888, 2.95);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 320;
sun.shadow.camera.left = -70;
sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70;
sun.shadow.camera.bottom = -70;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const hemi = new THREE.HemisphereLight(0xbdd4ea, 0x6f5f46, 1.3);
scene.add(hemi);
const amb = new THREE.AmbientLight(0xffe6c2, 0.16);
scene.add(amb);

/* ---------- 天穹 ---------- */
{
  const skyGeo = new THREE.SphereGeometry(2200, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x7fa2c4) },
      mid: { value: new THREE.Color(0xe9d3ae) },
      bottom: { value: new THREE.Color(0xf9e6c8) },
      sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = mix(bottom, mid, smoothstep(0.34, 0.60, h));
        c = mix(c, top, smoothstep(0.56, 0.94, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += vec3(1.0, 0.86, 0.60) * pow(s, 28.0) * 0.42;
        c += vec3(1.0, 0.90, 0.70) * pow(s, 3.6) * 0.12;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
}

/* ---------- 画布贴图 ---------- */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(canvas, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function speckle(ctx, w, h, count, alpha, size = 1.8) {
  for (let i = 0; i < count; i++) {
    const g = Math.random() > 0.5 ? 240 : 12;
    ctx.fillStyle = `rgba(${g},${g - 6},${g - 18},${alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

function stonePavingTex() {
  const c = cv(512, 512), g = c.getContext('2d');
  g.fillStyle = '#8e8377'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 128) {
      const off = (y / 64) % 2 ? 64 : 0;
      g.fillStyle = `hsl(${28 + Math.random() * 10}, ${8 + Math.random() * 8}%, ${48 + Math.random() * 12}%)`;
      g.fillRect(x + off + 2, y + 2, 124, 60);
    }
  }
  speckle(g, 512, 512, 2600, .12);
  return c;
}
function grassTex() {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#6d7247'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = `hsla(${70 + Math.random() * 40}, ${25 + Math.random() * 25}%, ${24 + Math.random() * 26}%, .5)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 3 + Math.random() * 3);
  }
  return c;
}
function barkTex() {
  const c = cv(64, 128), g = c.getContext('2d');
  g.fillStyle = '#96856d'; g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(40,32,22,${.06 + Math.random() * .12})`;
    g.fillRect(Math.random() * 64, Math.random() * 128, 1 + Math.random() * 2, 8 + Math.random() * 24);
  }
  return c;
}
function signTexture(chars) {
  const c = cv(256, 96), g = c.getContext('2d');
  g.fillStyle = '#d9d2c2'; g.fillRect(0, 0, 256, 96);
  g.strokeStyle = '#5e533f'; g.lineWidth = 5; g.strokeRect(4, 4, 248, 88);
  g.fillStyle = '#3c3426';
  g.font = '600 52px "Songti SC","STSong",serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(chars, 128, 50);
  return c;
}

/* ---------- 长堤路径 ---------- */
const Z_START = 40;
const Z_END = -440;
const LEN = Z_START - Z_END; // 480 米
const BRIDGES = [
  { u: 0.10, name: '环璧桥' },
  { u: 0.235, name: '流金桥' },
  { u: 0.385, name: '卧龙桥' },
  { u: 0.545, name: '隐秀桥' },
  { u: 0.70, name: '景行桥' },
  { u: 0.87, name: '浚源桥' },
];
const BR_HALF = 12; // 每座桥半长（米）
const ROAD_HALF = 3.0;
const STRIP_OUT = 4.85;
const EDGE = 5.45;
const WATER_Y = -0.72;

function pathX(u) {
  const t = u * Math.PI * 2;
  return 11 * Math.sin(t * 1.05 + 0.35) + 4.2 * Math.sin(t * 2.7 + 1.3);
}
function pathZ(u) { return Z_START - LEN * clamp(u, 0, 1); }
function pathY(u) {
  let y = 0;
  const d0 = u * LEN;
  for (const b of BRIDGES) {
    const d = Math.abs(d0 - b.u * LEN);
    if (d < BR_HALF) {
      const k = Math.cos((d / BR_HALF) * Math.PI * 0.5);
      y += 2.05 * Math.pow(k, 1.35);
    }
  }
  return y;
}
function bridgeAt(u) {
  const d0 = u * LEN;
  for (const b of BRIDGES) if (Math.abs(d0 - b.u * LEN) < BR_HALF) return b;
  return null;
}
const _p = new THREE.Vector3();
function pathPoint(u, out = new THREE.Vector3()) {
  const uu = clamp(u, 0, 1);
  return out.set(pathX(uu), pathY(uu), pathZ(uu));
}
function pathTangent(u, out = new THREE.Vector3()) {
  const e = 0.0004;
  const u0 = clamp(u - e, 0, 1), u1 = clamp(u + e, 0, 1);
  out.set(pathX(u1) - pathX(u0), pathY(u1) - pathY(u0), pathZ(u1) - pathZ(u0));
  return out.normalize();
}
function pathLeft(u, out = new THREE.Vector3()) {
  const t = pathTangent(u, _p);
  return out.set(t.z, 0, -t.x).normalize();
}

/* ---------- 长堤几何（路面 / 草带 / 石驳岸）---------- */
const SEG = 480;
const roadMat = new THREE.MeshStandardMaterial({ map: tex(stonePavingTex()), roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide });
const grassMat = new THREE.MeshStandardMaterial({ map: tex(grassTex(), 1, 1), roughness: 0.96, side: THREE.DoubleSide });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa9a294, roughness: 0.92, side: THREE.DoubleSide });
const railMat = new THREE.MeshStandardMaterial({ color: 0xc9c4b6, roughness: 0.85, side: THREE.DoubleSide });
// 镜面渲染时要把这些「地面」藏起来：材质是双面的，从水底下看得见它们的背面，会把倒影挡住
const NO_REFLECT = [];
const tagNoReflect = (m) => { NO_REFLECT.push(m); return m; };

function buildStrips(inner, outer, yAdd, mat, uvW, uvL) {
  // 每段 4 个顶点：左外、左内、右外、右内
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const p = pathPoint(u), l = pathLeft(u);
    const v = (u * LEN) / uvL;
    const w = uvW / uvL;
    for (const s of [1, -1]) {
      for (const [r, uu] of [[outer, 0], [inner, w]]) {
        const lat = s * r;
        pos.push(p.x + l.x * lat, p.y + yAdd, p.z + l.z * lat);
        uv.push(uu, v);
      }
    }
  }
  for (let i = 0; i < SEG; i++) {
    const a = i * 4, b = (i + 1) * 4;
    idx.push(a, a + 1, b, a + 1, b + 1, b);             // 左带
    idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); // 右带
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return tagNoReflect(m);
}

function buildRoad() {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const p = pathPoint(u), l = pathLeft(u);
    const hw = ROAD_HALF;
    pos.push(p.x + l.x * hw, p.y + 0.07, p.z + l.z * hw);
    pos.push(p.x - l.x * hw, p.y + 0.07, p.z - l.z * hw);
    const v = u * LEN / 5;
    uv.push(0, v, (hw * 2) / 5, v);
  }
  for (let i = 0; i < SEG; i++) {
    const a = i * 2, b = a + 2;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, roadMat);
  m.receiveShadow = true;
  scene.add(tagNoReflect(m));
}

function buildBankWalls() {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const p = pathPoint(u), l = pathLeft(u);
    for (const s of [1, -1]) {
      const lat = s * EDGE;
      const latTop = s * STRIP_OUT;
      pos.push(p.x + l.x * latTop, p.y + 0.02, p.z + l.z * latTop);   // 顶
      pos.push(p.x + l.x * lat, WATER_Y - 0.5, p.z + l.z * lat);      // 底（水线下）
    }
    uv.push(u * LEN / 4, 1, u * LEN / 4, 0);
  }
  // 每段 4 点：左顶,左底,右顶,右底
  for (let i = 0; i < SEG; i++) {
    const a = i * 4, b = (i + 1) * 4;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
    idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
  }
  const uvArr = [];
  for (let i = 0; i <= SEG; i++) {
    const v = (i / SEG) * LEN / 4;
    uvArr.push(v, 1, v, 0, v, 1, v, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, stoneMat);
  m.receiveShadow = true;
  scene.add(tagNoReflect(m));
}

buildRoad();
scene.add(buildStrips(ROAD_HALF, STRIP_OUT, 0.04, grassMat, 1.85, 3.2));
buildBankWalls();

/* ---------- 湖水：平面反射的倒影（树、桥、天都映进去，跟着视角动） ---------- */
let waterMesh = null;
const mirrorCam = new THREE.PerspectiveCamera();
const reflRT = new THREE.WebGLRenderTarget(1024, 512, { depthBuffer: true });
reflRT.texture.minFilter = THREE.LinearFilter;
reflRT.texture.magFilter = THREE.LinearFilter;
const reflTexMatrix = new THREE.Matrix4();
const _camDir = new THREE.Vector3(), _lookAt = new THREE.Vector3();

{
  const geo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      sunDir: { value: SUN_DIR.clone() },
      fogColor: { value: FOG_COLOR.clone() },
      reflTex: { value: reflRT.texture },
      texMatrix: { value: reflTexMatrix },
    },
    vertexShader: `
      uniform mat4 texMatrix;
      varying vec3 vWorld;
      varying vec4 vRefl;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vRefl = texMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float time;
      uniform vec3 sunDir;
      uniform vec3 fogColor;
      uniform sampler2D reflTex;
      varying vec3 vWorld;
      varying vec4 vRefl;
      float wave(vec2 p, float t) {
        return sin(p.x * 0.31 + p.y * 0.12 + t * 0.7) * 0.6
             + sin(p.y * 0.47 - p.x * 0.21 - t * 0.55) * 0.4
             + sin(p.x * 0.83 + p.y * 0.61 + t * 1.1) * 0.22
             + sin(p.x * 1.7 - p.y * 1.31 - t * 0.9) * 0.1;
      }
      void main() {
        vec2 p = vWorld.xz;
        float e = 0.35;
        float h0 = wave(p, time);
        float hx = wave(p + vec2(e, 0.0), time);
        float hz = wave(p + vec2(0.0, e), time);
        vec3 N = normalize(vec3(-(hx - h0) / e * 0.15, 1.0, -(hz - h0) / e * 0.15));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);

        // 倒影：用镜面相机渲出来的那张图，按水面法线抖一点
        vec2 ruv = vRefl.xy / max(vRefl.w, 1e-4);
        ruv.x = 1.0 - ruv.x;
        ruv += vec2(N.x, N.z) * 0.055;
        ruv = clamp(ruv, 0.002, 0.998);
        vec3 refl = texture2D(reflTex, ruv).rgb;
        refl = pow(refl, vec3(0.4545)) * 0.86;   // 线性 → 屏幕色，倒影压暗一点

        vec3 R = reflect(-V, N);
        vec3 skyc = mix(vec3(0.92, 0.81, 0.63), vec3(0.46, 0.60, 0.73), clamp(R.y * 1.3 + 0.25, 0.0, 1.0));
        vec3 deep = vec3(0.11, 0.20, 0.20);
        vec3 mirrorCol = mix(skyc, refl, 0.86);
        vec3 col = mix(deep, mirrorCol, clamp(fres * 1.05 + 0.30 + h0 * 0.02, 0.0, 1.0));
        float spec = pow(max(dot(R, normalize(sunDir)), 0.0), 260.0);
        col += vec3(1.0, 0.88, 0.62) * spec * 1.3;
        float dist = length(vWorld - cameraPosition);
        float f = 1.0 - exp(-pow(dist * 0.00065, 2.0));
        col = mix(col, fogColor, clamp(f, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const water = new THREE.Mesh(geo, mat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_Y;
  scene.add(water);
  waterMesh = water;
  window.__waterMat = mat;
  window.__reflRT = reflRT; window.__renderer = renderer;
}

function updateMirrorCamera() {
  const y = WATER_Y;
  mirrorCam.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z);
  camera.getWorldDirection(_camDir);
  _lookAt.set(camera.position.x + _camDir.x, 2 * y - (camera.position.y + _camDir.y), camera.position.z + _camDir.z);
  mirrorCam.up.set(0, -1, 0);
  mirrorCam.fov = camera.fov; mirrorCam.aspect = camera.aspect;
  mirrorCam.near = camera.near; mirrorCam.far = camera.far;
  mirrorCam.lookAt(_lookAt);
  mirrorCam.updateProjectionMatrix();
  mirrorCam.updateMatrixWorld();
  mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert();
  reflTexMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  reflTexMatrix.multiply(mirrorCam.projectionMatrix);
  reflTexMatrix.multiply(mirrorCam.matrixWorldInverse);
}

function renderScene() {
  updateMirrorCamera();
  if (waterMesh) waterMesh.visible = false;
  for (const m of NO_REFLECT) m.visible = false;
  renderer.setRenderTarget(reflRT);
  renderer.render(scene, mirrorCam);
  renderer.setRenderTarget(null);
  for (const m of NO_REFLECT) m.visible = true;
  if (waterMesh) waterMesh.visible = true;
  renderer.render(scene, camera);
}

/* ---------- 远山与雷峰塔剪影 ---------- */
function buildHills(radius, baseH, seed, color, yBase = -1) {
  const N = 140;
  const pos = [], idx = [];
  const r = mulberry32(seed);
  const ph = [r() * 6, r() * 6, r() * 6];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const h = baseH * (0.55 + 0.25 * Math.sin(a * 3 + ph[0]) + 0.16 * Math.sin(a * 7 + ph[1]) + 0.09 * Math.sin(a * 13 + ph[2]) + 0.05 * Math.sin(a * 23 + ph[0]));
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    pos.push(x, yBase, z, x, Math.max(yBase + 4, h), z);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = a + 2;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false }));
  scene.add(m);
  return m;
}
// 由远及近：越远越淡、偏青灰；近山浓一点、带绿
buildHills(1150, 190, 53, 0xa7b6b8);
buildHills(900, 150, 7, 0x93a5a6);
buildHills(640, 96, 19, 0x7f9592);
buildHills(450, 54, 31, 0x69837c);

// 远处山上的塔影（法喜/雷峰意象，雾里只有个轮廓）
{
  const tower = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x63767a, fog: false });
  for (let i = 0; i < 5; i++) {
    const rr = 5.2 - i * 0.65, hh = 5.4;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.72, rr, hh, 8), mat);
    body.position.y = i * 5.6;
    tower.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(rr * 1.5, 2.6, 8), mat);
    roof.position.y = i * 5.6 + hh / 2 + 1.1;
    tower.add(roof);
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 7, 6), mat);
  spire.position.y = 5 * 5.6 + 3.2;
  tower.add(spire);
  tower.position.set(168, 36, -520);
  scene.add(tower);
}

/* ---------- 桥栏杆与桥名牌 ---------- */
const postGeo = new THREE.BoxGeometry(0.26, 1.05, 0.26);
postGeo.translate(0, 0.525, 0);
const postMatrices = [];
const dummy = new THREE.Object3D();

for (const b of BRIDGES) {
  const u0 = b.u - BR_HALF / LEN, u1 = b.u + BR_HALF / LEN;
  // 栏杆立柱（实例化）：沿桥两侧每 ~1.9 米一根
  const steps = 15;
  for (const side of [1, -1]) {
    for (let k = 0; k <= steps; k++) {
      const u = lerp(u0, u1, k / steps);
      const p = pathPoint(u), l = pathLeft(u), tg = pathTangent(u);
      const lat = side * (ROAD_HALF - 0.14);
      dummy.position.set(p.x + l.x * lat, p.y + 0.04, p.z + l.z * lat);
      dummy.rotation.set(0, Math.atan2(tg.x, tg.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMatrices.push(dummy.matrix.clone());
    }
  }
  // 石栏杆上下横梁（每座桥做 2 段 ribbon）
  for (const side of [1, -1]) {
    const railPts = [];
    for (let k = 0; k <= steps; k++) railPts.push(lerp(u0, u1, k / steps));
    for (const [yLo, yHi] of [[0.44, 0.56], [0.94, 1.06]]) {
      const pos = [], idx = [];
      railPts.forEach((u, k) => {
        const p = pathPoint(u), l = pathLeft(u);
        const lat = side * (ROAD_HALF - 0.14);
        pos.push(p.x + l.x * lat, p.y + yLo, p.z + l.z * lat);
        pos.push(p.x + l.x * lat, p.y + yHi, p.z + l.z * lat);
        if (k < railPts.length - 1) {
          const a = k * 2, bb = a + 2;
          idx.push(a, a + 1, bb, a + 1, bb + 1, bb);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, railMat);
      m.castShadow = true;
      scene.add(m);
    }
  }
  // 桥名牌：立在右侧栏杆上，迎面而来的人看得见
  {
    const p = pathPoint(b.u), l = pathLeft(b.u), tg = pathTangent(b.u);
    const lat = -(ROAD_HALF - 0.14);
    const mat = new THREE.MeshStandardMaterial({ map: tex(signTexture(b.name)), roughness: .9, side: THREE.DoubleSide });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.44), mat);
    plate.position.set(p.x + l.x * lat, p.y + 0.72, p.z + l.z * lat);
    plate.lookAt(plate.position.x - tg.x, plate.position.y, plate.position.z - tg.z);
    scene.add(plate);
  }
}
{
  const posts = new THREE.InstancedMesh(postGeo, railMat, postMatrices.length);
  postMatrices.forEach((m, i) => posts.setMatrixAt(i, m));
  posts.castShadow = true;
  posts.instanceMatrix.needsUpdate = true;
  scene.add(posts);
}

/* ---------- 路面标线：中心虚线 + 两边边线 ---------- */
{
  const mat = new THREE.MeshStandardMaterial({ color: 0xf1e6c8, roughness: .85, side: THREE.DoubleSide });
  const pos = [], idx = [];
  const addQuad = (u0, u1, lat0, lat1, yOff) => {
    const p0 = pathPoint(u0), l0 = pathLeft(u0), p1 = pathPoint(u1), l1 = pathLeft(u1);
    const k = pos.length / 3;
    pos.push(p0.x + l0.x * lat0, p0.y + yOff, p0.z + l0.z * lat0);
    pos.push(p0.x + l0.x * lat1, p0.y + yOff, p0.z + l0.z * lat1);
    pos.push(p1.x + l1.x * lat1, p1.y + yOff, p1.z + l1.z * lat1);
    pos.push(p1.x + l1.x * lat0, p1.y + yOff, p1.z + l1.z * lat0);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  for (let d = 0; d < LEN; d += 10) addQuad(d / LEN, (d + 4) / LEN, -0.075, 0.075, 0.086);
  for (let d = 0; d < LEN; d += 2) {
    addQuad(d / LEN, (d + 2) / LEN, ROAD_HALF - 0.56, ROAD_HALF - 0.44, 0.086);
    addQuad(d / LEN, (d + 2) / LEN, -(ROAD_HALF - 0.44), -(ROAD_HALF - 0.56), 0.086);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  scene.add(tagNoReflect(m));
}

/* ---------- 落叶：路缘和草带上撒一圈 ---------- */
{
  const leafGeo = new THREE.CircleGeometry(0.15, 5);
  leafGeo.rotateX(-Math.PI / 2);
  const matF = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, side: THREE.DoubleSide });
  const data = [];
  const cols = [0xd8a23f, 0xc98934, 0xe2b455, 0xb87a2f, 0xa9742e, 0x99a04a];
  for (let i = 0; i < 1700; i++) {
    const u = rnd();
    const p = pathPoint(u), l = pathLeft(u);
    const side = rnd() < 0.5 ? 1 : -1;
    const r = rnd();
    let lat;
    if (r < 0.55) lat = side * rand(ROAD_HALF - 1.2, ROAD_HALF - 0.05);
    else if (r < 0.86) lat = side * rand(ROAD_HALF + 0.05, STRIP_OUT);
    else lat = side * rand(0.4, ROAD_HALF - 1.2);
    const onRoad = Math.abs(lat) <= ROAD_HALF;
    dummy.position.set(p.x + l.x * lat, p.y + (onRoad ? 0.088 : 0.062), p.z + l.z * lat);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    const q = rand(0.6, 1.35);
    dummy.scale.set(q, 1, q * rand(0.6, 1.0));
    dummy.updateMatrix();
    data.push({ m: dummy.matrix.clone(), c: new THREE.Color(pick(cols)).multiplyScalar(rand(0.75, 1.02)) });
  }
  const inst = new THREE.InstancedMesh(leafGeo, matF, data.length);
  data.forEach((d, i) => { inst.setMatrixAt(i, d.m); inst.setColorAt(i, d.c); });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  scene.add(tagNoReflect(inst));
}

/* ---------- 路灯：沿堤每 26 米一盏，左右交替 ---------- */
{
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.075, 6.0, 6);
  poleGeo.translate(0, 3.0, 0);
  const headGeo = new THREE.SphereGeometry(0.2, 8, 6);
  const matP = new THREE.MeshStandardMaterial({ color: 0x2c312d, roughness: .55, metalness: .35 });
  const poles = [], heads = [];
  let k = 0;
  for (let d = 12; d < LEN - 6; d += 26, k++) {
    const u = d / LEN;
    if (bridgeAt(u)) continue;
    const p = pathPoint(u), l = pathLeft(u);
    const lat = (k % 2 ? 1 : -1) * (STRIP_OUT - 0.55);
    const x = p.x + l.x * lat, z = p.z + l.z * lat, y = p.y + 0.02;
    dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    poles.push(dummy.matrix.clone());
    dummy.position.set(x, y + 6.15, z); dummy.updateMatrix();
    heads.push(dummy.matrix.clone());
  }
  for (const [geo, arr] of [[poleGeo, poles], [headGeo, heads]]) {
    const inst = new THREE.InstancedMesh(geo, matP, arr.length);
    arr.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    scene.add(inst);
  }
}

/* ---------- 树木：全部实例化（共享几何 + 共享材质） ---------- */
const trees = [];
for (const side of [1, -1]) {
  let u = 0.006 + rnd() * 0.006;
  while (u < 0.995) {
    const step = rand(0.0085, 0.0135);
    u += step;
    if (u >= 0.995) break;
    if (bridgeAt(u)) continue;
    if (bridgeAt(u - 0.02) || bridgeAt(u + 0.02)) continue;
    if (rnd() < 0.08) continue;
    const t = rnd();
    let type;
    if (t < 0.52) type = 'plane';
    else if (t < 0.74) type = 'camphor';
    else if (t < 0.90) type = 'willow';
    else type = 'redwood';
    trees.push({
      u, side, lat: rand(3.55, 4.55), type,
      s: rand(0.85, 1.25), yaw: rnd() * Math.PI * 2,
      lean: rand(-0.05, 0.05),
    });
  }
}
const leafPalette = {
  willow: [0xb4bd63, 0xa7b158, 0xc4c573, 0x9daa55, 0xcdbd66],
  plane: [0xe4ae45, 0xdd9a3a, 0xf0c35a, 0xcf8f35, 0xe3aa4a, 0xf2cf72],
  camphor: [0x567a45, 0x648a50, 0x4e6f3f, 0x6f9258],
  redwood: [0xb15a33, 0x994826, 0xc06a3d],
};
const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 1, 7);
trunkGeo.translate(0, 0.5, 0);
// 叶团：二十面体顶点的位置随机推拉，破掉「气球」感
function lumpyGeo(seed, amt = 0.30) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  const r = mulberry32(seed);
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = x.toFixed(3) + ',' + y.toFixed(3) + ',' + z.toFixed(3);
    let k = seen.get(key);
    if (k === undefined) { k = 1 + (r() - 0.5) * amt * 2; seen.set(key, k); }
    p.setXYZ(i, x * k, y * k * 0.92, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const clumpGeo = lumpyGeo(11);
const strandGeo = new THREE.PlaneGeometry(0.14, 1);
strandGeo.translate(0, -0.5, 0);
const coneGeo = new THREE.ConeGeometry(1, 1, 8);
coneGeo.translate(0, 0.5, 0);
const branchGeo = new THREE.CylinderGeometry(0.05, 0.13, 1, 5);
branchGeo.translate(0, 0.5, 0);
const barkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex(barkTex()), roughness: .96, flatShading: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .88, flatShading: true });
const strandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide });
const washMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 });

const trunkData = [], clumpData = [], strandData = [], coneData = [], branchData = [], washData = [];
const cLeaf = new THREE.Color();
const _dir = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function randLeaf(type, shade = 1) {
  const hex = pick(leafPalette[type]);
  return cLeaf.setHex(hex).clone().multiplyScalar(rand(0.86, 1.1) * shade);
}

for (const tr of trees) {
  const p = pathPoint(tr.u), l = pathLeft(tr.u);
  const bx = p.x + l.x * tr.side * tr.lat;
  const bz = p.z + l.z * tr.side * tr.lat;
  const by = p.y + 0.02;
  const sc = tr.s;

  if (tr.type === 'redwood') {
    // 水杉：高直细干 + 一座窄窄的锥形羽冠（秋里铁锈红），跟别的树一样用叶团堆
    const h = 8.6 * sc;
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, tr.yaw, 0);
    dummy.scale.set(0.62 * sc, h, 0.62 * sc);
    dummy.updateMatrix();
    trunkData.push({ m: dummy.matrix.clone(), c: new THREE.Color(0xc2a68c) });
    const crownBase = by + h * 0.34, crownTop = by + h + 5.4 * sc;
    const n = 30;
    for (let k = 0; k < n; k++) {
      const f = Math.pow(k / (n - 1), 0.85);       // 0 在冠底，1 在梢头
      const y = lerp(crownBase, crownTop, f);
      const rad = lerp(2.1, 0.35, f) * sc;
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * rad;
      dummy.position.set(bx + Math.cos(a) * rr, y, bz + Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      const q = lerp(0.95, 0.45, f) * sc * rand(0.85, 1.15);
      dummy.scale.set(q * rand(0.9, 1.15), q * rand(0.8, 1.0), q * rand(0.9, 1.15));
      dummy.updateMatrix();
      clumpData.push({ m: dummy.matrix.clone(), c: randLeaf('redwood', rand(0.85, 1.0)) });
    }
    continue;
  }

  const trunkH = (tr.type === 'willow' ? 3.4 : tr.type === 'plane' ? 6.2 : 4.9) * sc;
  const thick = (tr.type === 'willow' ? 0.85 : tr.type === 'plane' ? 1.28 : 1.45) * sc;
  dummy.position.set(bx, by, bz);
  dummy.rotation.set(tr.lean * 0.7, tr.yaw, tr.lean);
  dummy.scale.set(thick, trunkH, thick);
  dummy.updateMatrix();
  trunkData.push({ m: dummy.matrix.clone(), c: new THREE.Color(0xd8c9b0) });

  // 梧桐树干下 1.2 米刷白（杭州的规矩）
  if (tr.type === 'plane') {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(tr.lean * 0.7, tr.yaw, tr.lean);
    dummy.scale.set(thick * 1.03, 1.2, thick * 1.03);
    dummy.updateMatrix();
    washData.push({ m: dummy.matrix.clone(), c: new THREE.Color(0xe9e3d3) });
  }

  // 主枝：从树干顶上分出去，撑住树冠
  if (tr.type !== 'willow') {
    const nb = 4 + Math.floor(rnd() * 3);
    for (let k = 0; k < nb; k++) {
      const a = (k / nb) * Math.PI * 2 + rnd();
      const rr = rand(1.0, 2.8) * sc;
      const hh = rand(1.6, 3.8) * sc;
      _dir.set(Math.cos(a) * rr, hh, Math.sin(a) * rr).normalize();
      dummy.position.set(bx, by + trunkH * 0.93, bz);
      dummy.quaternion.setFromUnitVectors(_up, _dir);
      dummy.scale.set(sc, Math.hypot(rr, hh), sc);
      dummy.updateMatrix();
      branchData.push({ m: dummy.matrix.clone(), c: new THREE.Color(0xb8a88f) });
    }
  }

  // 树冠：一团团小叶团（几十团）堆出厚度
  if (tr.type === 'willow') {
    const n = 26;
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2, rr = Math.pow(rnd(), 0.45) * 1.9 * sc;
      dummy.position.set(bx + Math.cos(a) * rr, by + trunkH * 0.95 + rand(-0.3, 1.4) * sc, bz + Math.sin(a) * rr);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      const q = rand(0.75, 1.15) * sc;
      dummy.scale.set(q * rand(0.9, 1.2), q * rand(0.7, 0.95), q * rand(0.9, 1.2));
      dummy.updateMatrix();
      clumpData.push({ m: dummy.matrix.clone(), c: randLeaf('willow', rand(0.82, 1.0)) });
    }
    // 垂下的柳丝（实例化面片）
    const ns = 14;
    for (let k = 0; k < ns; k++) {
      const a = (k / ns) * Math.PI * 2 + rand(-0.2, 0.2);
      const rr = rand(1.5, 2.2) * sc;
      const len = rand(1.8, 2.7) * sc;
      dummy.position.set(bx + Math.cos(a) * rr, by + trunkH * 1.2 + rand(-0.15, 0.2), bz + Math.sin(a) * rr);
      dummy.rotation.set(rand(-0.08, 0.08), a + Math.PI / 2 + rand(-0.3, 0.3), rand(-0.06, 0.06));
      dummy.scale.set(rand(0.8, 1.3), len, 1);
      dummy.updateMatrix();
      strandData.push({ m: dummy.matrix.clone(), c: randLeaf('willow').multiplyScalar(0.95) });
    }
  } else {
    const isPlane = tr.type === 'plane';
    const n = isPlane ? 42 : 44;
    const rx = (isPlane ? rand(3.3, 4.3) : rand(3.5, 4.5)) * sc;
    const ry = (isPlane ? rand(3.5, 4.4) : rand(2.8, 3.5)) * sc;
    const cy = by + trunkH + ry * 0.55;
    for (let k = 0; k < n; k++) {
      const uu = rnd() * Math.PI * 2;
      const vv = Math.acos(2 * rnd() - 1);
      const rr = Math.pow(rnd(), 0.42);
      const ox = Math.sin(vv) * Math.cos(uu) * rx * rr;
      const oy = Math.cos(vv) * ry * rr;
      const oz = Math.sin(vv) * Math.sin(uu) * rx * rr;
      dummy.position.set(bx + ox, cy + oy, bz + oz);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      const q = rand(0.85, 1.4) * sc;
      dummy.scale.set(q * rand(0.9, 1.25), q * rand(0.75, 1.0), q * rand(0.9, 1.25));
      dummy.updateMatrix();
      const shade = 0.82 + 0.36 * (oy / ry * 0.5 + 0.5);  // 上头亮、底下暗
      clumpData.push({ m: dummy.matrix.clone(), c: randLeaf(tr.type, shade) });
    }
  }
}

function makeInstanced(geo, mat, data, uniformColor = null) {
  const mesh = new THREE.InstancedMesh(geo, mat, data.length);
  data.forEach((d, i) => {
    mesh.setMatrixAt(i, d.m);
    if (d.c) mesh.setColorAt(i, d.c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  scene.add(mesh);
  return mesh;
}
makeInstanced(trunkGeo, barkMat, trunkData);
makeInstanced(clumpGeo, leafMat, clumpData);
makeInstanced(strandGeo, strandMat, strandData);
if (coneData.length) makeInstanced(coneGeo, leafMat, coneData);
makeInstanced(branchGeo, barkMat, branchData);
makeInstanced(trunkGeo, washMat, washData);
window.__stats = {
  trees: trees.length,
  trunks: trunkData.length,
  canopyClumps: clumpData.length,
  willowStrands: strandData.length,
  redwoods: coneData.length,
  branches: branchData.length,
  whitewash: washData.length,
  railPosts: postMatrices.length,
  pathLengthM: LEN,
  bridges: BRIDGES.map((b) => b.name),
};

/* ---------- 湖上的小船 ---------- */
const boat = new THREE.Group();
{
  const wood = new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: .85 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x2d3a36, roughness: .9 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 1.35), wood);
  hull.position.y = 0.28;
  boat.add(hull);
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.66, 1.5, 4), wood);
  prow.rotation.set(0, Math.PI / 4, -Math.PI / 2);
  prow.position.set(2.5, 0.34, 0);
  boat.add(prow);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.15), cloth);
  roof.position.set(-0.2, 1.35, 0);
  boat.add(roof);
  for (const dx of [-0.95, 0.55]) for (const dz of [-0.5, 0.5]) {
    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), wood);
    stick.position.set(dx + (dx < 0 ? 0.75 : -0.75) * 0, 0.85, dz);
    stick.position.x = dx;
    boat.add(stick);
  }
  boat.position.set(24, WATER_Y, -150);
  boat.scale.setScalar(1.0);
  scene.add(boat);
}

/* ---------- 湖上：画舫 · 手划船 · 三潭印月石塔 ---------- */
const matHull = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: .88 });
const matHullWarm = new THREE.MeshStandardMaterial({ color: 0x6b452b, roughness: .86 });
const matShed = new THREE.MeshStandardMaterial({ color: 0x9a8a5e, roughness: .95 });      // 乌篷竹席
const matClothBoat = new THREE.MeshStandardMaterial({ color: 0x2f3a3c, roughness: .95 });
const matLacquer = new THREE.MeshStandardMaterial({ color: 0x8e2d22, roughness: .7 });
const matWallCream = new THREE.MeshStandardMaterial({ color: 0xe3d8bd, roughness: .9 });
const matLanternRed = new THREE.MeshStandardMaterial({ color: 0xd0402c, emissive: 0x8c2112, emissiveIntensity: .9, roughness: .6 });
const matStonePale = new THREE.MeshStandardMaterial({ color: 0xd9d3c5, roughness: .95 });
const matTile = new THREE.MeshStandardMaterial({ color: 0x3f3a35, roughness: .85 });   // 画舫瓦顶

function lakePoint(u, side, dist) {
  const p = pathPoint(u), l = pathLeft(u);
  return new THREE.Vector3(p.x + l.x * side * dist, WATER_Y, p.z + l.z * side * dist);
}

// 手划船：一条木船、一顶乌篷、一个戴斗笠的船夫支着桨
function makeRowboat() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.5, 1.2), matHull);
  hull.position.y = 0.14; g.add(hull);
  for (const s of [1, -1]) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.3, 4), matHull);
    tip.rotation.set(0, Math.PI / 4, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    tip.position.set(s * 2.62, 0.18, 0);
    g.add(tip);
  }
  // 乌篷
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.66, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), matShed);
  canopy.scale.set(1.35, 0.82, 0.95);
  canopy.position.set(-0.72, 0.40, 0);
  g.add(canopy);
  // 船夫
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 8), matClothBoat);
  body.position.set(1.28, 0.62, 0); g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), matShed);
  head.position.set(1.28, 1.0, 0); g.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.15, 10), matShed);
  hat.position.set(1.28, 1.1, 0); g.add(hat);
  // 桨
  const oar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.9), matHullWarm);
  oar.position.set(1.15, 0.42, -0.78); oar.rotation.x = 0.55; g.add(oar);
  return g;
}

// 画舫：两层舱、挑檐、红柱、红灯笼
function makeHuafang() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(10, 0.9, 3.1), matHull);
  hull.position.y = 0.3; g.add(hull);
  for (const s of [1, -1]) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.4, 4), matHull);
    tip.rotation.set(0, Math.PI / 4, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    tip.position.set(s * 6.1, 0.3, 0);
    tip.scale.set(1, 1, 0.72);
    g.add(tip);
  }
  // 一层舱
  const cabin1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.6, 2.45), matWallCream);
  cabin1.position.set(-0.5, 1.5, 0); g.add(cabin1);
  // 红柱
  for (const x of [-3.5, -1.7, 0.3, 2.3]) for (const z of [-1.25, 1.25]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.62, 0.2), matLacquer);
    col.position.set(x, 1.5, z); g.add(col);
  }
  // 一层檐
  const eave1 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.05, 4), matTile);
  eave1.rotation.y = Math.PI / 4; eave1.scale.set(2.15, 1, 1.2);
  eave1.position.set(-0.5, 2.9, 0); g.add(eave1);
  // 二层舱
  const cabin2 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.1, 1.65), matWallCream);
  cabin2.position.set(-0.5, 3.8, 0); g.add(cabin2);
  const eave2 = new THREE.Mesh(new THREE.ConeGeometry(1.95, 0.92, 4), matTile);
  eave2.rotation.y = Math.PI / 4; eave2.scale.set(1.85, 1, 1.0);
  eave2.position.set(-0.5, 4.8, 0); g.add(eave2);
  // 红灯笼
  for (const [lx, lz] of [[3.3, -1.36], [3.3, 1.36], [-4.3, -1.36], [-4.3, 1.36]]) {
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), matLanternRed);
    lan.scale.y = 1.25; lan.position.set(lx, 2.1, lz); g.add(lan);
  }
  return g;
}

// 三潭印月的那三座石塔
function makeStonePagoda() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 12), matStonePale);
  base.position.y = 0.12; g.add(base);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 10), matStonePale);
  belly.scale.set(1, 0.95, 1); belly.position.y = 0.72; g.add(belly);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.16, 12), matStonePale);
  neck.position.y = 1.2; g.add(neck);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.4, 14), matStonePale);
  cap.position.y = 1.46; g.add(cap);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matStonePale);
  knob.position.y = 1.74; g.add(knob);
  return g;
}

const lakeMovers = [];
function addLakeMover(obj, base, dir, span, speed, phase) {
  const d = dir.clone().normalize();
  obj.position.copy(base);
  obj.rotation.y = Math.atan2(-d.z, d.x);
  scene.add(obj);
  // 石塔不动
  if (span > 0) lakeMovers.push({ obj, base: base.clone(), dir: d, span, speed, phase, yaw: obj.rotation.y });
}

{
  // 画舫：走在前面那片水上，慢慢来去
  addLakeMover(makeHuafang(), lakePoint(0.46, -1, 44), new THREE.Vector3(0.95, 0, 0.3), 20, 0.030, 0.4);
  // 手划船：沿路撒开，一左一右，走一段总能看见一两条
  const rob = (u, side, dist, span, speed, phase) =>
    addLakeMover(makeRowboat(), lakePoint(u, side, dist), new THREE.Vector3(0.8, 0, 0.6), span, speed, phase);
  rob(0.10, 1, 19, 6, 0.06, 1.2);
  rob(0.33, -1, 22, 7, 0.05, 2.6);
  rob(0.52, 1, 20, 6, 0.07, 0.2);
  rob(0.72, -1, 24, 7, 0.055, 3.4);
  rob(0.88, 1, 21, 6, 0.065, 4.1);
  // 三潭印月：三座石塔，成个三角立在水上
  const c = lakePoint(0.60, -1, 38);
  const offs = [[-6, -8], [16, -12], [4, 14]];
  for (const [dx, dz] of offs) {
    const st = makeStonePagoda();
    st.position.set(c.x + dx, WATER_Y, c.z + dz);
    st.rotation.y = rnd() * 3;
    scene.add(st);
    window.__stoneObjs = (window.__stoneObjs || []).concat([st]);
  }
}
window.__lakeObjs = lakeMovers.map((m) => m.obj);
window.__camera = camera;
window.__scene = scene;

function updateLake(t) {
  for (const m of lakeMovers) {
    const k = Math.sin(t * m.speed + m.phase) * m.span;
    m.obj.position.set(m.base.x + m.dir.x * k, WATER_Y + Math.sin(t * 0.8 + m.phase) * 0.035, m.base.z + m.dir.z * k);
    m.obj.rotation.y = m.yaw + Math.sin(t * m.speed * 0.6 + m.phase) * 0.09;
    m.obj.rotation.z = Math.sin(t * 0.72 + m.phase) * 0.02;
  }
}

/* ---------- 相机与行走 ---------- */
const keys = {};
const state = {
  u: 0.008,
  lat: 0,
  lookYaw: 0,
  lookPitch: 0.01,
  tgtYaw: 0,
  tgtPitch: 0.01,
  auto: 0,
  speed: 0,
  bob: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  idle: 0,
};
let pace = 0.64;           // 当前步速，m/s。右下角滑块可调
const PACE_MIN = 0.08, PACE_MAX = 2.6;

function applyCamera(t) {
  const u = clamp(state.u, 0, 1);
  const p = pathPoint(u);
  const l = pathLeft(u);
  const tg = pathTangent(u);
  const camY = 1.62;
  camera.position.set(p.x + l.x * state.lat, p.y + camY, p.z + l.z * state.lat);
  // 默认朝前，可加用户偏转
  const baseYaw = Math.atan2(-tg.x, -tg.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = baseYaw + state.lookYaw;
  camera.rotation.x = state.lookPitch;
  camera.rotation.z = 0;
}

const sunOff = new THREE.Vector3();
function updateSun() {
  sunOff.copy(SUN_DIR).multiplyScalar(90);
  sun.position.set(camera.position.x + sunOff.x, camera.position.y + sunOff.y + 12, camera.position.z + sunOff.z);
  sun.target.position.set(camera.position.x, camera.position.y - 2, camera.position.z);
  sun.target.updateMatrixWorld();
}

function step(dt) {
  // 按住 W 才走，松开就停；空格 = 自己慢慢散步
  let target = 0;
  if (keys['w'] || keys['arrowup']) target = keys['shift'] ? Math.min(pace * 2.2, PACE_MAX) : pace;
  else if (keys['s'] || keys['arrowdown']) target = -pace * 0.7;
  else if (state.auto) target = pace * 0.85;
  // 起步、停下都有一点缓劲，不像推土机
  state.speed += (target - state.speed) * (1 - Math.exp(-dt * 3.4));
  if (Math.abs(state.speed) > 0.002) {
    state.u += (state.speed * dt) / LEN;
  }
  // pathLeft 指向行进方向的左手边，所以 A/← 是 lat 增大（向左）
  const side = Math.min(pace * 1.4, 1.4);
  if (keys['a'] || keys['arrowleft']) state.lat += side * dt;
  if (keys['d'] || keys['arrowright']) state.lat -= side * dt;
  state.lat = clamp(state.lat, -2.45, 2.45);
  if (state.u > 1) state.u = 0.004;

  // 视线：鼠标给的目标角度 → 实际角度跟上去（阻尼一点的，手抖不会晃）
  const k = 1 - Math.exp(-dt * 16);
  state.lookYaw += (state.tgtYaw - state.lookYaw) * k;
  state.lookPitch += (state.tgtPitch - state.lookPitch) * k;
}

/* ---------- 交互 ---------- */
const el = renderer.domElement;
el.style.touchAction = 'none';
el.addEventListener('pointerdown', (e) => {
  state.dragging = true; state.lastX = e.clientX; state.lastY = e.clientY;
  el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointermove', (e) => {
  if (!state.dragging) return;
  const dx = e.clientX - state.lastX, dy = e.clientY - state.lastY;
  state.lastX = e.clientX; state.lastY = e.clientY;
  state.tgtYaw -= dx * 0.0012;
  state.tgtPitch = clamp(state.tgtPitch - dy * 0.0010, -0.55, 0.55);
});
el.addEventListener('pointerup', (e) => { state.dragging = false; try { el.releasePointerCapture(e.pointerId); } catch (_) {} });
el.addEventListener('pointercancel', () => { state.dragging = false; });

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === ' ') { state.auto = state.auto ? 0 : 1; e.preventDefault(); }
  if (k.startsWith('arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

// 步速滑块：拖到哪儿就是多少米每秒
const paceEl = document.getElementById('paceSlider');
const paceVal = document.getElementById('paceVal');
if (paceEl) {
  const syncPace = () => {
    const v = parseFloat(paceEl.value);
    if (isFinite(v)) pace = clamp(v, PACE_MIN, PACE_MAX);
    if (paceVal) paceVal.textContent = pace.toFixed(2);
  };
  paceEl.addEventListener('input', syncPace);
  syncPace();
}
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ---------- 主循环 ---------- */
const clock = new THREE.Clock();
let elapsedTime = 0;
let waterMat = window.__waterMat;

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
}
window.addEventListener('resize', resize);

function tick() {
  const raw = clock.getDelta();
  const dt = Math.max(0, Math.min(raw, 0.05));
  elapsedTime += dt;
  step(dt);
  applyCamera(elapsedTime);
  updateSun();
  if (waterMat) waterMat.uniforms.time.value = elapsedTime;
  window.__state = state; window.__pace = pace;

  // 小船
  boat.position.x = -66 + ((elapsedTime * 0.9) % 92);
  boat.position.y = WATER_Y + Math.sin(elapsedTime * 0.9) * 0.035;
  boat.rotation.z = Math.sin(elapsedTime * 0.7) * 0.02;
  boat.rotation.y = -0.12;
  updateLake(elapsedTime);

  renderScene();
  requestAnimationFrame(tick);
}

/* ---------- 启动 ---------- */
if (FROZEN !== null) {
  state.u = 0.008 + FROZEN * 0.011;
  if (params.has('lat')) state.lat = parseFloat(params.get('lat'));
  if (params.has('yaw')) { state.lookYaw = parseFloat(params.get('yaw')); state.tgtYaw = state.lookYaw; }
  if (params.has('pitch')) { state.lookPitch = parseFloat(params.get('pitch')); state.tgtPitch = state.lookPitch; }
  applyCamera(FROZEN);
  updateSun();
  if (waterMat) waterMat.uniforms.time.value = FROZEN;
  boat.position.x = -66 + ((FROZEN * 0.9) % 92);
  updateLake(FROZEN);
  renderScene();
  const gl = renderer.getContext();
  const px = new Uint8Array(4 * 200 * 200);
  gl.readPixels(0, 0, 200, 200, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
  window.__sum = sum;
  document.title = 'sum:' + sum;
  window.__ready = true;
  if (params.has('shot')) {
    const name = params.get('shot') || ('t' + FROZEN);
    fetch('/shot?name=' + encodeURIComponent(name), { method: 'POST', body: renderer.domElement.toDataURL('image/png') })
      .then(() => { document.title = 'saved:' + name; })
      .catch((e) => { document.title = 'err:' + e; });
  }
} else {
  applyCamera(0);
  updateSun();
  const hint = document.getElementById('hint');
  if (hint) {
    setTimeout(() => hint.classList.add('on'), 2600);
    setTimeout(() => hint.classList.remove('on'), 11000);
  }
  renderScene();
  window.__ready = true;
  if (params.has('probe')) setTimeout(() => { document.title = 'live:' + ((window.__errs || []).length) + ':' + Math.round(elapsedTime); }, 3000);
  tick();
}
