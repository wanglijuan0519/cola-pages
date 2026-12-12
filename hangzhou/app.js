import * as THREE from './vendor/three.module.min.js';

/* ------------------------------------------------------------------
   杭州 · 十一月的街 —— 虎跑路，一个下午
   全部由代码绘制：没有视频，没有外部素材
   ------------------------------------------------------------------ */

const params = new URLSearchParams(location.search);
const FROZEN = params.has('t') ? parseFloat(params.get('t')) : null;
if (params.get('clean') === '1') document.body.classList.add('clean');

/* ---------- 定种子，每次进来是同一条路 ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261120);
const rand = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

/* ---------- 渲染器 / 场景 / 相机 ---------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG_COLOR = new THREE.Color(0xdfc9a4);
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0068);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);

/* ---------- 光：十一月低低的斜阳，从坡顶前方照下来 ---------- */
const sun = new THREE.DirectionalLight(0xffd39a, 2.35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 340;
sun.shadow.camera.left = -72;
sun.shadow.camera.right = 72;
sun.shadow.camera.top = 72;
sun.shadow.camera.bottom = -72;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.022;
scene.add(sun, sun.target);

const hemi = new THREE.HemisphereLight(0xc6d8ea, 0x7c6344, 1.32);
scene.add(hemi);

const bounce = new THREE.DirectionalLight(0xffc287, 0.38);
bounce.position.set(60, 16, 40);
scene.add(bounce);

const amb = new THREE.AmbientLight(0xffe6c2, 0.24);
scene.add(amb);

/* ---------- 天穹 ---------- */
{
  const skyGeo = new THREE.SphereGeometry(840, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x86a9c8) },
      mid: { value: new THREE.Color(0xe8d0ac) },
      bottom: { value: new THREE.Color(0xf8e3c1) },
      sunDir: { value: new THREE.Vector3(-0.34, 0.26, -0.9).normalize() },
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
        c += vec3(1.0, 0.86, 0.60) * pow(s, 26.0) * 0.44;
        c += vec3(1.0, 0.90, 0.70) * pow(s, 3.6) * 0.10;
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

/* 沥青路面，中间两道黄线（南山路、虎跑路都是这样） */
function roadTexture() {
  const w = 512, h = 512, c = cv(w, h), x = c.getContext('2d');
  x.fillStyle = '#7b7468'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    const g = 92 + Math.random() * 62;
    x.fillStyle = `rgba(${g},${g - 3},${g - 8},${0.26 + Math.random() * 0.24})`;
    x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  // 车辙与湿痕
  for (let i = 0; i < 22; i++) {
    const gx = Math.random() * w, gy = Math.random() * h;
    const grd = x.createRadialGradient(gx, gy, 2, gx, gy, 40 + Math.random() * 80);
    grd.addColorStop(0, 'rgba(30,27,24,0.22)');
    grd.addColorStop(1, 'rgba(30,27,24,0)');
    x.fillStyle = grd; x.beginPath(); x.arc(gx, gy, 130, 0, Math.PI * 2); x.fill();
  }
  // 双黄线
  const mid = w * 0.5;
  x.fillStyle = '#c9a145';
  x.fillRect(mid - 10, 0, 5, h);
  x.fillRect(mid + 5, 0, 5, h);
  // 两侧白边线
  x.fillStyle = 'rgba(222,214,196,0.6)';
  x.fillRect(30, 0, 4, h);
  x.fillRect(w - 34, 0, 4, h);
  return tex(c, 1, 1);
}

/* 人行道方砖 */
function pavingTexture() {
  const w = 512, h = 512, c = cv(w, h), x = c.getContext('2d');
  x.fillStyle = '#a49a8c'; x.fillRect(0, 0, w, h);
  const tile = 64;
  for (let gy = 0; gy < h / tile; gy++) {
    for (let gx = 0; gx < w / tile; gx++) {
      const shade = 150 + Math.random() * 24;
      x.fillStyle = `rgb(${shade},${shade - 6},${shade - 16})`;
      x.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      if (Math.random() < 0.12) {
        x.fillStyle = 'rgba(78,66,52,0.14)';
        x.fillRect(gx * tile + 1, gy * tile + 1, tile - 2, tile - 2);
      }
    }
  }
  speckle(x, w, h, 2600, 0.05);
  return tex(c, 1, 1);
}

/* 虎跑路边上那种毛石挡土墙 */
function stoneTexture() {
  const w = 512, h = 512, c = cv(w, h), x = c.getContext('2d');
  x.fillStyle = '#443f36'; x.fillRect(0, 0, w, h);
  let y = 0;
  while (y < h) {
    const rh = 30 + Math.random() * 22;
    let px = -Math.random() * 60;
    while (px < w) {
      const rw = 44 + Math.random() * 66;
      const g = 88 + Math.random() * 44;
      x.fillStyle = `rgb(${g},${g - 7},${g - 20})`;
      x.beginPath();
      const rr = 5;
      x.roundRect(px + 3, y + 3, rw - 6, rh - 6, rr);
      x.fill();
      x.strokeStyle = 'rgba(52,46,38,0.5)'; x.lineWidth = 2.4; x.stroke();
      // 苔痕
      if (Math.random() < 0.3) {
        x.fillStyle = 'rgba(96,116,72,0.22)';
        x.fillRect(px + 8, y + rh - 12, rw - 20, 6);
      }
      px += rw;
    }
    y += rh;
  }
  speckle(x, w, h, 2400, 0.06);
  return tex(c, 1, 1);
}

/* 小店的木招牌 */
function signTexture(chars, bg, fg) {
  const w = 96, h = 96 * Math.max(chars.length, 1), c = cv(w, h), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(0,0,0,0.32)'; x.lineWidth = 5; x.strokeRect(2, 2, w - 4, h - 4);
  x.fillStyle = fg;
  x.font = '500 52px "Songti SC", serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i++) x.fillText(chars[i], w / 2, 96 * i + 50);
  return tex(c, 1, 1);
}

/* ---------- 山路的中心线 ---------- */
const Z_START = 46, Z_END = -212;
const LEN_Z = Z_START - Z_END;

function pathX(u) {
  const t = clamp(u, 0, 1);
  return 11.5 * Math.sin(t * Math.PI * 1.72)
    + 3.6 * Math.sin(t * Math.PI * 3.6 + 0.8)
    + 1.7 * Math.sin(t * Math.PI * 6.2 + 2.1);
}
function pathY(u) {
  const t = clamp(u, 0, 1);
  const s = Math.sin(t * Math.PI);
  return 9.8 * Math.pow(s, 1.38) + 0.85 * Math.sin(t * Math.PI * 4.4 + 0.6) + 0.4;
}
function pathZ(u) { return Z_START - LEN_Z * clamp(u, 0, 1); }

const _v = new THREE.Vector3();
function pathPoint(u, out = new THREE.Vector3()) {
  return out.set(pathX(u), pathY(u), pathZ(u));
}
function pathTangent(u, out = new THREE.Vector3()) {
  const e = 0.0018;
  const a = pathPoint(clamp(u - e, 0, 1), _v).clone();
  const b = pathPoint(clamp(u + e, 0, 1), new THREE.Vector3());
  return out.copy(b).sub(a).normalize();
}
function pathLeft(u, out = new THREE.Vector3()) {
  const t = pathTangent(u, new THREE.Vector3());
  return out.set(-t.z, 0, t.x).normalize();
}

const ROAD_W = 6.6;      // 单幅路面全宽的一半
const WALK_W = 3.4;      // 人行道宽

/* ---------- 地形：路是削在山腰上的 ---------- */
function hash2(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c2 = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c2 * (1 - u) + d * u) * v;
}
function fbm(x, z, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, z * f); f *= 2.03; amp *= 0.5; }
  return s;
}

const ROAD_EDGE = ROAD_W + WALK_W + 0.4;

/* 找出（x,z）到中心线最近的点：先在 u 上粗搜，再二分细化 */
function nearestU(x, z) {
  let bestU = 0, bestD = Infinity;
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const dx = x - pathX(u), dz = z - pathZ(u);
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; bestU = u; }
  }
  let step = 1 / N;
  for (let it = 0; it < 14; it++) {
    step *= 0.5;
    for (let k = 0; k < 2; k++) {
      const u = clamp(bestU + (k ? step : -step), 0, 1);
      const dx = x - pathX(u), dz = z - pathZ(u);
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; bestU = u; }
    }
  }
  return { u: bestU, d: Math.sqrt(bestD) };
}

function terrainHeight(x, z) {
  const near = nearestU(x, z);
  const u = near.u, d = near.d;
  const px = pathX(u), py = pathY(u);
  if (d <= ROAD_EDGE) return py - 0.05;

  // 左（西）边是山体削开的上坡，右（东）边先缓降再抬成远山
  const tz = pathZ(clamp(u + 0.002, 0, 1)) - pathZ(clamp(u - 0.002, 0, 1));
  const tx = pathX(clamp(u + 0.002, 0, 1)) - pathX(clamp(u - 0.002, 0, 1));
  const leftX = -tz, leftZ = tx;
  const side = ((x - px) * leftX + (z - pathZ(u)) * leftZ) >= 0 ? 1 : -1;

  const t = d - ROAD_EDGE;
  let far;
  if (side > 0) {
    far = py + 0.92 * t + fbm(x * 0.017, z * 0.017) * 24 * Math.min(1, t / 30) - 1.1;
  } else {
    const dip = -0.42 * Math.min(t, 26);
    far = py + dip + Math.max(0, t - 26) * 0.42
      + fbm(x * 0.015 + 9.3, z * 0.015 + 3.1) * 18 * Math.min(1, t / 34) - 0.9;
  }
  const blend = THREE.MathUtils.smoothstep(d, ROAD_EDGE + 0.2, ROAD_EDGE + 11);
  return lerp(py - 0.05, far, blend);
}

{
  const CZ = (Z_START + Z_END) / 2;
  const W = 330, D = 460, SX = 220, SZ = 300;
  const geo = new THREE.PlaneGeometry(W, D, SX, SZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(0x4f6040);
  const cDry = new THREE.Color(0x6f6f45);
  const cTea = new THREE.Color(0x3d5a32);
  const cRock = new THREE.Color(0x4a5240);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + CZ;
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    pos.setZ(i, z);
    const slope = Math.abs(terrainHeight(x + 2.4, z) - h) + Math.abs(terrainHeight(x, z + 2.4) - h);
    tmp.copy(cBase).lerp(cTea, fbm(x * 0.05, z * 0.05, 3));
    tmp.lerp(cDry, clamp((h - 16) / 38, 0, 1) * 0.7);
    tmp.lerp(cRock, clamp(slope * 0.06, 0, 0.30));
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  scene.add(terrain);
}

/* ---------- 沿中心线铺出来的路面、人行道、路缘 ---------- */
const SEG = 360;

function ribbon(fromU, toU, offset, halfWidth, yOffset, material, uvScale) {
  const positions = [], uvs = [], indices = [];
  let dist = 0;
  let prev = null;
  for (let i = 0; i <= SEG; i++) {
    const u = lerp(fromU, toU, i / SEG);
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    if (prev) dist += p.distanceTo(prev);
    prev = p.clone();
    const cx = p.x + l.x * offset;
    const cz = p.z + l.z * offset;
    const cy = p.y + yOffset;
    positions.push(cx - l.x * halfWidth, cy, cz - l.z * halfWidth);
    positions.push(cx + l.x * halfWidth, cy, cz + l.z * halfWidth);
    const v = dist * (uvScale || 0.05);
    uvs.push(0, v, 1, v);
    if (i < SEG) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const nrm = new Float32Array(positions.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return new THREE.Mesh(geo, material);
}

const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide });
const road = ribbon(0, 1, 0, ROAD_W, 0.07, roadMat, 1 / 9);
road.receiveShadow = true;
scene.add(road);

const walkMat = new THREE.MeshStandardMaterial({ map: pavingTexture(), roughness: 0.94, side: THREE.DoubleSide });
const walkCurbMat = new THREE.MeshStandardMaterial({ color: 0x9d9484, roughness: 0.9 });

for (const side of [-1, 1]) {
  const walk = ribbon(0, 1, side * (ROAD_W + WALK_W / 2), WALK_W / 2, 0.26, walkMat, 1 / 3.6);
  walk.receiveShadow = true;
  scene.add(walk);

  // 缘石：沿路一条连续的矮条
  const curb = ribbon(0, 1, side * (ROAD_W - 0.16), 0.16, 0.35, walkCurbMat, 1 / 2);
  curb.castShadow = true; curb.receiveShadow = true;
  scene.add(curb);
}

/* ---------- 西侧山体的毛石挡土墙 ---------- */
{
  const wallTex = stoneTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const geo = new THREE.BoxGeometry(0.56, 1, 2.6);
  const n = 150;
  const wall = new THREE.InstancedMesh(geo, wallMat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const tg = pathTangent(u, new THREE.Vector3());
    const ang = Math.atan2(tg.x, tg.z);
    q.setFromEuler(new THREE.Euler(0, ang, 0));
    const hh = 1.15 + Math.sin(u * Math.PI * 3.1) * 0.45 + rand(-0.1, 0.25);
    const off = ROAD_W + WALK_W + 0.35;
    pv.set(p.x - l.x * off, p.y + hh / 2 - 0.05, p.z - l.z * off);
    sc.set(1, hh, 1);
    m.compose(pv, q, sc);
    wall.setMatrixAt(i, m);
  }
  wall.castShadow = true; wall.receiveShadow = true;
  scene.add(wall);
}

/* ---------- 行道树：路边成拱的梧桐 ---------- */
const trunkGeo = new THREE.CylinderGeometry(0.17, 0.34, 1, 7, 1);
const branchGeo = new THREE.CylinderGeometry(0.05, 0.12, 1, 5, 1);
const clumpGeo = new THREE.IcosahedronGeometry(1, 1);

const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b6152, roughness: 0.98, flatShading: true });
const leafMat = new THREE.MeshStandardMaterial({
  roughness: 0.94,
  metalness: 0.0,
  flatShading: true,
  emissive: new THREE.Color(0x5a3208),
  emissiveIntensity: 0.34,
});

const AUTUMN = [0xdcae3f, 0xc98f2c, 0xe6c25a, 0xb9762a, 0xa8562a, 0xd09a3a, 0xb8a44a];
const TEA_GREEN = [0x6f8f4c, 0x5d7d40, 0x7f9c55];

const trees = [];
{
  // 路边第一排：间距 9~12 米，树冠向路心探出去，把路拱成金黄隧道
  for (let u = 0.004; u < 0.998;) {
    for (const side of [-1, 1]) {
      trees.push({
        u: u + rand(-0.004, 0.004),
        side,
        off: ROAD_W + WALK_W - rand(0.2, 1.2),
        h: rand(7.6, 10.8),
        r: rand(4.2, 5.6),
        over: rand(2.6, 4.8),
        gold: rnd() < 0.9,
      });
    }
    u += rand(8.5, 11.5) / LEN_Z;
  }
  // 山坡上散着的第二排
  for (let u = 0.01; u < 1;) {
    for (const side of [-1, 1]) {
      trees.push({
        u: u + rand(-0.006, 0.006),
        side,
        off: ROAD_W + WALK_W + rand(6, 22),
        h: rand(6.8, 11.5),
        r: rand(3.2, 4.8),
        over: rand(-1.2, 1.2),
        gold: rnd() < 0.82,
      });
    }
    u += rand(14, 23) / LEN_Z;
  }
}

const CLUMPS = 14;
const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, trees.length);
const branches = new THREE.InstancedMesh(branchGeo, barkMat, trees.length * 3);
const clumps = new THREE.InstancedMesh(clumpGeo, leafMat, trees.length * CLUMPS);
trunks.castShadow = true; branches.castShadow = true;
clumps.castShadow = true; clumps.receiveShadow = true;

{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const col = new THREE.Color();
  let bi = 0, ci = 0;
  trees.forEach((t, i) => {
    const u = clamp(t.u, 0, 1);
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const baseX = p.x + l.x * t.side * t.off;
    const baseZ = p.z + l.z * t.side * t.off;
    const baseY = terrainHeight(baseX, baseZ) - 0.1;
    const towardRoadX = -l.x * t.side;
    const towardRoadY = -l.z * t.side;

    q.setFromEuler(new THREE.Euler(0, rand(0, Math.PI * 2), 0));
    m.compose(pv.set(baseX, baseY + t.h / 2, baseZ), q, sv.set(1, t.h, 1));
    trunks.setMatrixAt(i, m);

    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + rand(-0.4, 0.4);
      const len = rand(1.3, 2.0);
      q.setFromEuler(new THREE.Euler(rand(0.6, 1.0) * Math.cos(ang), rand(0, Math.PI * 2), rand(0.6, 1.0) * Math.sin(ang)));
      pv.set(baseX + Math.cos(ang) * len * 0.34 + towardRoadX * (t.over * 0.35),
        baseY + t.h * 0.86,
        baseZ + Math.sin(ang) * len * 0.34 + towardRoadY * (t.over * 0.35));
      m.compose(pv, q, sv.set(1, len, 1));
      branches.setMatrixAt(bi++, m);
    }

    for (let c = 0; c < CLUMPS; c++) {
      const ang = rand(0, Math.PI * 2);
      const rad = Math.pow(rnd(), 0.55) * t.r;
      const reach = t.over * (0.3 + 0.7 * (0.5 + 0.5 * Math.cos(ang)));
      const cx = baseX + Math.cos(ang) * rad + towardRoadX * reach;
      const cz = baseZ + Math.sin(ang) * rad * 0.92 + towardRoadY * reach;
      const cy = baseY + t.h * 0.96 + rand(-0.7, 1.7) - rad * 0.26;
      const scale = rand(0.95, 1.75) * (1 - rad / (t.r * 3.0));
      q.setFromEuler(new THREE.Euler(rand(0, 3.1), rand(0, 3.1), rand(0, 3.1)));
      m.compose(pv.set(cx, cy, cz), q, sv.set(scale * 1.26, scale * 0.78, scale * 1.26));
      clumps.setMatrixAt(ci, m);
      if (t.gold) {
        col.setHex(pick(AUTUMN));
      } else {
        col.setHex(pick(TEA_GREEN)).lerp(new THREE.Color(0xdcae3f), rand(0.15, 0.5));
      }
      col.offsetHSL(rand(-0.015, 0.015), rand(-0.05, 0.05), rand(-0.05, 0.06));
      clumps.setColorAt(ci, col);
      ci++;
    }
  });
  trunks.instanceMatrix.needsUpdate = true;
  branches.instanceMatrix.needsUpdate = true;
  clumps.instanceMatrix.needsUpdate = true;
  if (clumps.instanceColor) clumps.instanceColor.needsUpdate = true;
}
scene.add(trunks, branches, clumps);

/* ---------- 西坡上的茶园丛 ---------- */
{
  const bushGeo = new THREE.IcosahedronGeometry(1, 1);
  const bushMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, emissive: new THREE.Color(0x14260f), emissiveIntensity: 0.4 });
  const n = 620;
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = rand(0.01, 0.99);
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const off = ROAD_W + WALK_W + rand(2.2, 30);
    const x = p.x - l.x * off, z = p.z - l.z * off;
    const y = terrainHeight(x, z);
    const s = rand(0.7, 1.5);
    q.setFromEuler(new THREE.Euler(0, rand(0, 3.1), 0));
    m.compose(pv.set(x, y + s * 0.42, z), q, sv.set(s * 1.25, s * 0.8, s * 1.25));
    bushes.setMatrixAt(i, m);
    col.setHex(pick([0x456b38, 0x3d6031, 0x527a44]));
    col.offsetHSL(rand(-0.02, 0.02), 0, rand(-0.05, 0.06));
    bushes.setColorAt(i, col);
  }
  bushes.castShadow = true; bushes.receiveShadow = true;
  bushes.instanceMatrix.needsUpdate = true;
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  scene.add(bushes);
}

/* ---------- 铺在地上的落叶 ---------- */
{
  const geo = new THREE.PlaneGeometry(0.16, 0.11);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
  const n = 2600;
  const inst = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = rand(0, 1);
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const side = rnd() < 0.5 ? -1 : 1;
    const off = side * rand(ROAD_W * 0.35, ROAD_W + WALK_W * 0.85);
    const x = p.x + l.x * off, z = p.z + l.z * off;
    const y = Math.abs(off) < ROAD_W ? p.y + 0.09 : p.y + 0.28;
    q.setFromEuler(new THREE.Euler(-Math.PI / 2 + rand(-0.1, 0.1), rand(0, Math.PI * 2), 0));
    m.compose(pv.set(x, y, z), q, sv);
    inst.setMatrixAt(i, m);
    col.setHex(pick(AUTUMN)).offsetHSL(0, 0, rand(-0.1, 0.08));
    inst.setColorAt(i, col);
  }
  inst.receiveShadow = true;
  scene.add(inst);
}

/* ---------- 路灯与电线杆 ---------- */
const poleMat = new THREE.MeshStandardMaterial({ color: 0x33362f, roughness: 0.62, metalness: 0.35 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffcb8c, emissiveIntensity: 1.0, roughness: 0.4 });
for (let u = 0.04; u < 0.98; u += 0.075) {
  for (const side of [-1, 1]) {
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const tg = pathTangent(u, new THREE.Vector3());
    const x = p.x + l.x * side * (ROAD_W + 0.7);
    const z = p.z + l.z * side * (ROAD_W + 0.7);
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 7.6, 8), poleMat);
    pole.position.y = 3.8; pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.7, 6), poleMat);
    arm.position.set(-side * 0.85, 7.2, 0); arm.rotation.z = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lampMat);
    head.position.set(-side * 1.7, 7.05, 0);
    g.add(pole, arm, head);
    g.position.set(x, p.y + 0.26, z);
    g.rotation.y = Math.atan2(tg.x, tg.z);
    scene.add(g);
  }
}

/* ---------- 远处层叠的山脊与雾 ---------- */
{
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x69755f, roughness: 1, flatShading: true });
  const farMat = new THREE.MeshStandardMaterial({ color: 0x7e8a76, roughness: 1, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const g = new THREE.ConeGeometry(rand(80, 170), rand(46, 96), 6, 1);
    const h = new THREE.Mesh(g, i % 2 ? farMat : ridgeMat);
    h.position.set(rand(-330, 330), rand(-6, 10), Z_END - rand(20, 200));
    h.rotation.y = rand(0, 3);
    scene.add(h);
  }
  for (let i = 0; i < 8; i++) {
    const g = new THREE.ConeGeometry(rand(70, 140), rand(40, 80), 5, 1);
    const h = new THREE.Mesh(g, ridgeMat);
    h.position.set(rand(-260, 260), rand(-4, 8), Z_START + rand(60, 190));
    h.rotation.y = rand(0, 3);
    scene.add(h);
  }
  // 山坳里的水塘（虎跑一带的那点水）
  const pond = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 90),
    new THREE.MeshStandardMaterial({ color: 0xb9c7c2, roughness: 0.16, metalness: 0.45 })
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(88, -3.4, -120);
  scene.add(pond);
}

/* ---------- 路上的人 ---------- */
const people = [];
{
  const coats = [0x6e6152, 0x45494c, 0x32404d, 0x8a7c67, 0x5b4d43, 0x777263, 0x9a5744];
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8b093, roughness: 0.8 });
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const coat = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.23, 0.62, 4, 8),
      new THREE.MeshStandardMaterial({ color: pick(coats), roughness: 0.9 })
    );
    coat.position.y = 1.12; coat.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), skin);
    head.position.y = 1.62; head.castShadow = true;
    const legMat = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.9 });
    const legA = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.5, 3, 6), legMat);
    const legB = legA.clone();
    legA.position.set(-0.11, 0.42, 0); legB.position.set(0.11, 0.42, 0);
    legA.castShadow = legB.castShadow = true;
    g.add(coat, head, legA, legB);
    scene.add(g);
    people.push({
      g, legA, legB,
      u: rand(0.02, 0.96),
      side: rnd() < 0.5 ? -1 : 1,
      dir: rnd() < 0.5 ? 1 : -1,
      speed: rand(0.00009, 0.00018),
      phase: rand(0, 6.28),
    });
  }
}

/* ---------- 车 ---------- */
const glassMat = new THREE.MeshStandardMaterial({ color: 0x2b3d43, roughness: 0.22, metalness: 0.55 });

function makeBus() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.9, 10.6),
    new THREE.MeshStandardMaterial({ color: 0x2f6f52, roughness: 0.5, metalness: 0.25 }));
  body.position.y = 1.85; body.castShadow = true; body.receiveShadow = true;
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.95, 9.2), glassMat);
  win.position.y = 2.45;
  const winLow = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.7, 9.2), glassMat);
  winLow.position.y = 1.5;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.2, 10.4),
    new THREE.MeshStandardMaterial({ color: 0xd9d5c6, roughness: 0.7 }));
  roof.position.y = 3.35;
  g.add(body, win, winLow, roof);
  const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9 });
  for (const wz of [-3.4, 3.4]) for (const wx of [-1.25, 1.25]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(wx, 0.5, wz);
    g.add(w);
  }
  return g;
}

const bus = makeBus();
scene.add(bus);
const busState = { u: 0.16, speed: 0.00028 };

const carColors = [0xd9d6cb, 0x2c2f33, 0x7c8b93, 0xa33d33, 0x4a5a4a];
const cars = [];
for (let i = 0; i < 5; i++) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: pick(carColors), roughness: 0.32, metalness: 0.55 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.75, 4.3), mat);
  body.position.y = 0.62; body.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.62, 2.3), glassMat);
  cabin.position.set(0, 1.22, -0.15);
  g.add(body, cabin);
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 10);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 });
  for (const wz of [-1.35, 1.35]) for (const wx of [-0.9, 0.9]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(wx, 0.34, wz);
    g.add(w);
  }
  scene.add(g);
  cars.push({ g, u: rand(0.02, 0.98), dir: rnd() < 0.5 ? -1 : 1, speed: rand(0.00007, 0.00013) });
}

/* ---------- 路边停的电动车 ---------- */
{
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3e4a55, roughness: 0.5, metalness: 0.4 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x232323, roughness: 0.85 });
  const wheelGeo = new THREE.TorusGeometry(0.26, 0.07, 6, 12);
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 1.5), bodyMat);
    body.position.y = 0.55;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.6), seatMat);
    seat.position.set(0, 0.78, 0.22);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 6), bodyMat);
    stem.position.set(0, 0.95, -0.62); stem.rotation.x = 0.2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 6), bodyMat);
    bar.position.set(0, 1.32, -0.7); bar.rotation.z = Math.PI / 2;
    for (const wz of [-0.62, 0.62]) {
      const w = new THREE.Mesh(wheelGeo, seatMat);
      w.rotation.y = Math.PI / 2; w.position.set(0, 0.27, wz);
      g.add(w);
    }
    g.add(body, seat, stem, bar);
    const u = rand(0.03, 0.97);
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const tg = pathTangent(u, new THREE.Vector3());
    const side = rnd() < 0.5 ? -1 : 1;
    g.position.set(p.x + l.x * side * (ROAD_W + 0.55), p.y + 0.27, p.z + l.z * side * (ROAD_W + 0.55));
    g.rotation.y = Math.atan2(tg.x, tg.z) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + rand(-0.25, 0.25);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
  }
}

/* ---------- 飘落的梧桐叶 ---------- */
const FALL_N = 300;
const falling = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(0.2, 0.13),
  new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, emissive: new THREE.Color(0x4a2a06), emissiveIntensity: 0.3 }),
  FALL_N
);
const fallSeed = [];
{
  const col = new THREE.Color();
  for (let i = 0; i < FALL_N; i++) {
    const u = rand(0, 1);
    const p = pathPoint(u, new THREE.Vector3());
    const l = pathLeft(u, new THREE.Vector3());
    const off = rand(-ROAD_W - 1, ROAD_W + 1);
    fallSeed.push({
      x: p.x + l.x * off,
      z: p.z + l.z * off,
      y0: rand(3, 11),
      base: p.y,
      speed: rand(0.4, 1.0),
      sway: rand(0.35, 1.2),
      phase: rand(0, 6.28),
      spin: rand(-1.5, 1.5),
    });
    col.setHex(pick(AUTUMN)).offsetHSL(0, 0, rand(-0.05, 0.08));
    falling.setColorAt(i, col);
  }
}
scene.add(falling);

function updateLeaves(t) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  for (let i = 0; i < FALL_N; i++) {
    const f = fallSeed[i];
    const span = f.y0;
    const y = f.base + f.y0 - ((t * f.speed + f.phase * 2) % span);
    const x = f.x + Math.sin(t * f.sway + f.phase) * 0.9;
    const z = f.z + Math.cos(t * f.sway * 0.7 + f.phase) * 0.5;
    q.setFromEuler(new THREE.Euler(t * f.spin + f.phase, t * f.spin * 0.7, t * f.spin * 0.4));
    m.compose(p.set(x, y, z), q, s);
    falling.setMatrixAt(i, m);
  }
  falling.instanceMatrix.needsUpdate = true;
}

/* ---------- 相机：从坡脚一路走上去，翻过坡顶再顺着弯道下来 ---------- */
const TOUR = { duration: 108, fromU: 0.006, toU: 0.985 };
const tourPos = new THREE.Vector3();
const tourLook = new THREE.Vector3();

function tourAt(tIn) {
  const t = ((tIn % TOUR.duration) + TOUR.duration) % TOUR.duration;
  const lin = t / TOUR.duration;
  // 起步和落尾都缓一点
  const e = lin < 0.06 ? lin * lin / 0.12 + lin * 0.5 : (lin > 0.94 ? 1 - Math.pow(1 - lin, 2) / 0.12 + (lin - 1) * 0.5 : lin);
  const u = lerp(TOUR.fromU, TOUR.toU, clamp(e, 0, 1));
  const p = pathPoint(u, new THREE.Vector3());
  const sway = Math.sin(t * 0.21) * 0.42;
  tourPos.set(p.x + sway, p.y + 1.72 + Math.sin(t * 0.9) * 0.016, p.z);

  const aheadU = clamp(u + 0.03, 0, 1);
  const a = pathPoint(aheadU, new THREE.Vector3());
  // 快到坡顶时，稍稍朝山谷那边偏一下视线
  const crestGlance = THREE.MathUtils.smoothstep(u, 0.36, 0.5) * (1 - THREE.MathUtils.smoothstep(u, 0.56, 0.68));
  tourLook.set(
    lerp(a.x, p.x + 6, crestGlance * 0.22),
    lerp(a.y + 1.95, p.y + 2.2, crestGlance * 0.2),
    lerp(a.z, p.z - 20, crestGlance * 0.2)
  );
}

/* ---------- 拖动看两边、WASD 走一走，闲下来回到路上 ---------- */
const state = {
  mode: FROZEN === null ? 'tour' : 'frozen',
  yaw: 0, pitch: 0,
  pos: new THREE.Vector3(),
  resume: 1,
};
let dragging = false, lastX = 0, lastY = 0, idleTimer = 0;

function toFree() {
  if (state.mode === 'free') return;
  state.mode = 'free';
  state.pos.copy(camera.position);
  const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  state.yaw = e.y; state.pitch = e.x;
  idleTimer = 0;
  const hint = document.getElementById('hint');
  if (hint) hint.classList.remove('on');
}

stage.addEventListener('pointerdown', (ev) => {
  if (state.mode === 'frozen') return;
  dragging = true; lastX = ev.clientX; lastY = ev.clientY; toFree();
  try { stage.setPointerCapture(ev.pointerId); } catch (_) {}
});
stage.addEventListener('pointermove', (ev) => {
  if (!dragging) return;
  const dx = ev.clientX - lastX, dy = ev.clientY - lastY;
  lastX = ev.clientX; lastY = ev.clientY;
  state.yaw -= dx * 0.0026;
  state.pitch = clamp(state.pitch - dy * 0.0022, -0.9, 0.9);
  idleTimer = 0;
});
stage.addEventListener('pointerup', () => { dragging = false; });
stage.addEventListener('pointercancel', () => { dragging = false; });

const keys = {};
window.addEventListener('keydown', (ev) => {
  if (state.mode === 'frozen') return;
  const k = ev.key.toLowerCase();
  keys[k] = true;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    toFree(); idleTimer = 0;
  }
});
window.addEventListener('keyup', (ev) => { keys[ev.key.toLowerCase()] = false; });

/* ---------- 主循环 ---------- */
const clock = new THREE.Clock();
let elapsed = 0;
const tmpLook = new THREE.Vector3();

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
}
window.addEventListener('resize', resize);

function applyCamera(t) {
  tourAt(t);
  if (state.mode === 'free') {
    camera.position.copy(state.pos);
    camera.quaternion.setFromEuler(new THREE.Euler(state.pitch, state.yaw, 0, 'YXZ'));
  } else if (state.resume < 1) {
    state.resume = Math.min(1, state.resume + 0.012);
    const k = state.resume * state.resume * (3 - 2 * state.resume);
    camera.position.copy(state.pos).lerp(tourPos, k);
    tmpLook.copy(tourLook);
    camera.lookAt(tmpLook);
    if (state.resume >= 1) state.mode = 'tour';
  } else {
    camera.position.copy(tourPos);
    camera.lookAt(tourLook);
  }
}

function stepFree(dt) {
  const speed = (keys['shift'] ? 5.6 : 2.6) * dt;
  const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
  const move = new THREE.Vector3();
  if (keys['w'] || keys['arrowup']) move.add(forward);
  if (keys['s'] || keys['arrowdown']) move.sub(forward);
  if (keys['d'] || keys['arrowright']) move.add(right);
  if (keys['a'] || keys['arrowleft']) move.sub(right);
  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(speed);
    state.pos.add(move);
    const groundH = terrainHeight(state.pos.x, state.pos.z);
    state.pos.y = groundH + 1.7;
    idleTimer = 0;
  }
}

function placeOnPath(obj, u, dir, lane) {
  const p = pathPoint(clamp(u, 0, 1), new THREE.Vector3());
  const l = pathLeft(clamp(u, 0, 1), new THREE.Vector3());
  const tg = pathTangent(clamp(u, 0, 1), new THREE.Vector3());
  const side = dir > 0 ? -1 : 1;
  const off = lane != null ? lane : 2.4;
  obj.position.set(p.x + l.x * side * off, p.y + 0.1, p.z + l.z * side * off);
  const ang = Math.atan2(tg.x, tg.z);
  obj.rotation.y = ang + (dir > 0 ? 0 : Math.PI);
}

function tick() {
  const raw = clock.getDelta();
  const dt = Math.max(0, Math.min(raw, 0.05));
  elapsed += dt;

  if (state.mode === 'free') { stepFree(dt); applyCamera(elapsed); }
  else if (state.mode === 'tour') applyCamera(elapsed);
  else if (state.resume < 1) applyCamera(elapsed);

  idleTimer += dt;
  if (state.mode === 'free' && idleTimer > 18) { state.resume = 0; state.mode = 'tour'; }

  sun.position.set(camera.position.x - 58, 44 + camera.position.y * 0.4, camera.position.z - 118);
  sun.target.position.set(camera.position.x, camera.position.y - 6, camera.position.z - 34);
  sun.target.updateMatrixWorld();

  updateLeaves(elapsed);

  for (const p of people) {
    p.u += p.dir * p.speed * dt * 60;
    if (p.u > 0.99) p.u = 0.01;
    if (p.u < 0.01) p.u = 0.99;
    const pt = pathPoint(p.u, new THREE.Vector3());
    const l = pathLeft(p.u, new THREE.Vector3());
    const tg = pathTangent(p.u, new THREE.Vector3());
    p.g.position.set(pt.x + l.x * p.side * (ROAD_W + 2.1), pt.y + 0.28, pt.z + l.z * p.side * (ROAD_W + 2.1));
    p.g.rotation.y = Math.atan2(tg.x, tg.z) + (p.dir > 0 ? 0 : Math.PI);
    const swing = Math.sin(elapsed * 4.6 + p.phase) * 0.5;
    p.legA.rotation.x = swing;
    p.legB.rotation.x = -swing;
    p.g.position.y += Math.abs(Math.sin(elapsed * 4.6 + p.phase)) * 0.02;
  }

  busState.u += busState.speed * dt * 60;
  if (busState.u > 1) busState.u = 0;
  placeOnPath(bus, busState.u, 1, 2.2);
  bus.position.y += 0.02;

  for (const c of cars) {
    c.u += c.dir * c.speed * dt * 60;
    if (c.u > 1) c.u = 0;
    if (c.u < 0) c.u = 1;
    placeOnPath(c.g, c.u, c.dir, 2.6);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

/* ---------- 启动 ---------- */
updateLeaves(FROZEN ?? 0);
if (FROZEN !== null) {
  applyCamera(FROZEN);
  for (const p of people) {
    const pt = pathPoint(p.u, new THREE.Vector3());
    const l = pathLeft(p.u, new THREE.Vector3());
    const tg = pathTangent(p.u, new THREE.Vector3());
    p.g.position.set(pt.x + l.x * p.side * (ROAD_W + 2.1), pt.y + 0.28, pt.z + l.z * p.side * (ROAD_W + 2.1));
    p.g.rotation.y = Math.atan2(tg.x, tg.z) + (p.dir > 0 ? 0 : Math.PI);
    const swing = Math.sin(FROZEN * 4.6 + p.phase) * 0.5;
    p.legA.rotation.x = swing; p.legB.rotation.x = -swing;
  }
  placeOnPath(bus, busState.u, 1, 2.2);
  for (const c of cars) placeOnPath(c.g, c.u, c.dir, 2.6);
  sun.position.set(camera.position.x - 58, 44 + camera.position.y * 0.4, camera.position.z - 118);
  sun.target.position.set(camera.position.x, camera.position.y - 6, camera.position.z - 34);
  sun.target.updateMatrixWorld();
  renderer.render(scene, camera);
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
  const hint = document.getElementById('hint');
  if (hint) {
    setTimeout(() => hint.classList.add('on'), 2600);
    setTimeout(() => hint.classList.remove('on'), 11000);
  }
  renderer.render(scene, camera);
  window.__ready = true;
  if (params.has('probe')) setTimeout(() => { document.title = 'live:' + ((window.__errs || []).length) + ':' + Math.round(elapsed); }, 3000);
  tick();
}
