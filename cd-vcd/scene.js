/* ============================================================
   CD 机 / VCD 机 光学读取系统拆机模拟器
   world units: 1 = 1 cm
   ============================================================ */
import * as THREE from './three.module.min.js';

export const S = {
  t: 0,
  playing: true,
  mode: 'cd',            // 'cd' | 'vcd'
  view: 'overview',
  cut: false,
  servo: false,
  discRpm: 0,
  trackR: 3.0,
  focusErr: 0,
  coilUm: 0,
  chainStep: 0,
};

const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => x * x * (3 - 2 * x);

/* ---------------- renderer / scene ---------------- */
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#eef1f4');
scene.fog = new THREE.Fog('#eef1f4', 80, 170);

const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
camera.position.set(10, 12, 22);

/* ---------------- lights ---------------- */
scene.add(new THREE.HemisphereLight('#ffffff', '#c4ccd6', 1.5));

const key = new THREE.DirectionalLight('#ffffff', 2.2);
key.position.set(12, 22, 14);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -24;
key.shadow.camera.right = 24;
key.shadow.camera.top = 24;
key.shadow.camera.bottom = -18;
key.shadow.camera.near = 1;
key.shadow.camera.far = 80;
key.shadow.bias = -0.0008;
key.shadow.normalBias = 0.03;
scene.add(key);

const fill = new THREE.DirectionalLight('#dde7f4', 0.8);
fill.position.set(-16, 8, 8);
scene.add(fill);

const rim = new THREE.DirectionalLight('#ffffff', 0.75);
rim.position.set(-6, 7, -18);
scene.add(rim);

const bounce = new THREE.DirectionalLight('#eef4fb', 0.85);
bounce.position.set(7, -5, 12);
scene.add(bounce);

/* ---------------- materials ---------------- */
const M = {
  chassis: new THREE.MeshStandardMaterial({ color: '#5b636d', roughness: 0.72, metalness: 0.28 }),
  mech: new THREE.MeshStandardMaterial({ color: '#8e979f', roughness: 0.44, metalness: 0.86 }),
  metal: new THREE.MeshStandardMaterial({ color: '#bcc4cd', roughness: 0.3, metalness: 0.94 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: '#717a85', roughness: 0.4, metalness: 0.88 }),
  plastic: new THREE.MeshStandardMaterial({ color: '#2d323a', roughness: 0.58, metalness: 0.12 }),
  chip: new THREE.MeshStandardMaterial({ color: '#1c2027', roughness: 0.42, metalness: 0.34 }),
  pcb: new THREE.MeshStandardMaterial({ color: '#284a42', roughness: 0.76, metalness: 0.1 }),
  lens: new THREE.MeshPhysicalMaterial({
    color: '#e2f2ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.78,
    clearcoat: 1, clearcoatRoughness: 0.02,
  }),
  laserBody: new THREE.MeshStandardMaterial({ color: '#8f2e35', roughness: 0.4, metalness: 0.62 }),
};

const accentHex = '#ff2d46';
const beamMat = new THREE.MeshBasicMaterial({
  color: accentHex, transparent: true, opacity: 0.9,
  blending: THREE.AdditiveBlending, depthWrite: false,
});

/* ---------------- glow texture ---------------- */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.14, 'rgba(255,130,150,0.9)');
  grd.addColorStop(0.42, 'rgba(255,45,70,0.26)');
  grd.addColorStop(1, 'rgba(255,45,70,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = glowTexture();

/* ---------------- disc texture ---------------- */
export const DISC = { R_OUT: 6.0, R_HOLE: 0.75, R_IN: 2.30, R_DAT: 5.78, Y: 0.0 };

function discTexture(outerR) {
  const N = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const cx = N / 2, cy = N / 2;
  const px = (N / 2) / outerR;
  g.clearRect(0, 0, N, N);

  // polycarbonate body — light, cool, mostly even
  const body = g.createRadialGradient(cx, cy, 0, cx, cy, N / 2);
  body.addColorStop(0, 'rgba(223,236,246,0.42)');
  body.addColorStop(0.42, 'rgba(206,224,238,0.44)');
  body.addColorStop(0.92, 'rgba(190,212,230,0.50)');
  body.addColorStop(1, 'rgba(146,176,198,0.72)');
  g.fillStyle = body;
  g.beginPath(); g.arc(cx, cy, N / 2 - 1, 0, Math.PI * 2); g.fill();

  // hub rings
  g.strokeStyle = 'rgba(118,140,158,0.5)';
  g.lineWidth = 2;
  for (const rr of [0.75, 1.55]) {
    g.beginPath(); g.arc(cx, cy, rr * px, 0, Math.PI * 2); g.stroke();
  }

  // recorded area: fine, low-contrast concentric rings (a groove, not a rainbow)
  const r0 = DISC.R_IN * px, r1 = DISC.R_DAT * px;
  for (let r = r0; r < r1; r += 1.35) {
    const k = (r - r0) / (r1 - r0);
    const a = 0.20 + 0.10 * Math.sin(k * 260.0);
    g.strokeStyle = `rgba(96,126,148,${a})`;
    g.lineWidth = 0.9;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  }
  // faint spectral sheen, strongly localised
  for (let r = r0; r < r1; r += 6.0) {
    const k = (r - r0) / (r1 - r0);
    const hue = 190 + 40 * Math.sin(k * 9.0 + 1.2);
    g.strokeStyle = `hsla(${hue}, 42%, 64%, 0.075)`;
    g.lineWidth = 5;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  }
  const band = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
  band.addColorStop(0, 'rgba(66,96,118,0.10)');
  band.addColorStop(0.55, 'rgba(66,96,118,0.17)');
  band.addColorStop(1, 'rgba(66,96,118,0.09)');
  g.fillStyle = band;
  g.beginPath(); g.arc(cx, cy, r1, 0, Math.PI * 2);
  g.arc(cx, cy, r0, 0, Math.PI * 2, true); g.fill();

  // outer rim
  g.strokeStyle = 'rgba(132,162,184,0.9)';
  g.lineWidth = 4;
  g.beginPath(); g.arc(cx, cy, N / 2 - 3, 0, Math.PI * 2); g.stroke();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------------- floor + chassis ---------------- */
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240),
  new THREE.MeshStandardMaterial({ color: '#e7ebef', roughness: 0.96, metalness: 0 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -3.02;
floor.receiveShadow = true;
scene.add(floor);

const deck = new THREE.Group();
scene.add(deck);

// chassis tub
const chassis = new THREE.Group();
{
  const plate = new THREE.Mesh(new THREE.BoxGeometry(28, 0.7, 20), M.chassis);
  plate.position.set(1.0, -2.72, -0.5);
  plate.castShadow = true; plate.receiveShadow = true;
  chassis.add(plate);

  // low lip around the tub
  const lip = new THREE.Mesh(new THREE.BoxGeometry(28, 0.9, 0.45), M.chassis);
  lip.position.set(1.0, -2.62, 9.55); chassis.add(lip);
  const lipL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 20), M.chassis);
  lipL.position.set(-12.8, -2.62, -0.5); chassis.add(lipL);
  const lipR = lipL.clone(); lipR.position.x = 14.8; chassis.add(lipR);
}
deck.add(chassis);

// stamped mechanism plate
const mechPlate = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.32, 13), M.mech);
mechPlate.position.set(1.4, -2.22, -0.4);
mechPlate.castShadow = true; mechPlate.receiveShadow = true;
deck.add(mechPlate);

/* ---------------- spindle ---------------- */
const spindle = new THREE.Group();
spindle.position.set(-1.6, 0, 0);
{
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.24, 1.95, 44), M.darkMetal);
  motor.position.y = -1.22; motor.castShadow = true; spindle.add(motor);

  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.60, 0.26, 56), M.metal);
  turntable.position.y = -0.16; turntable.castShadow = true; turntable.receiveShadow = true;
  spindle.add(turntable);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.70, 0.42, 30), M.metal);
  hub.position.y = 0.10; hub.castShadow = true; spindle.add(hub);

  // magnets ring for a bit of mechanical detail
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.18), M.chip);
    m.position.set(Math.cos(a) * 1.34, -0.03, Math.sin(a) * 1.34);
    m.rotation.y = -a;
    spindle.add(m);
  }
}
deck.add(spindle);

/* ---------------- disc ---------------- */
const discGroup = new THREE.Group();
discGroup.position.set(-1.6, DISC.Y, 0);
deck.add(discGroup);

const discMesh = new THREE.Mesh(
  new THREE.CircleGeometry(DISC.R_OUT, 160),
  new THREE.MeshPhysicalMaterial({
    map: discTexture(DISC.R_OUT),
    transparent: true, opacity: 0.92, roughness: 0.13, metalness: 0.14,
    side: THREE.DoubleSide, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: 0.04,
  })
);
discMesh.rotation.x = -Math.PI / 2;
discMesh.renderOrder = 6;
discGroup.add(discMesh);

// crisp outer rim
const rimRing = new THREE.Mesh(
  new THREE.TorusGeometry(DISC.R_OUT - 0.04, 0.05, 8, 180),
  new THREE.MeshStandardMaterial({ color: '#a6c4d8', roughness: 0.2, metalness: 0.6 })
);
rimRing.rotation.x = Math.PI / 2;
rimRing.renderOrder = 7;
discGroup.add(rimRing);

// the track currently being read
const trackRing = new THREE.Mesh(
  new THREE.TorusGeometry(1, 0.006, 6, 220),
  new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.28 })
);
trackRing.rotation.x = Math.PI / 2;
trackRing.position.y = 0.012;
trackRing.renderOrder = 8;
discGroup.add(trackRing);

/* ---------------- rails + lead screw ---------------- */
{
  const railGeo = new THREE.CylinderGeometry(0.145, 0.145, 16.2, 16);
  for (const z of [-3.05, 3.05]) {
    const r = new THREE.Mesh(railGeo, M.metal);
    r.rotation.z = Math.PI / 2;
    r.position.set(2.2, -1.98, z);
    r.castShadow = true;
    deck.add(r);
    // rail posts
    for (const x of [-3.4, 7.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5), M.darkMetal);
      post.position.set(x, -2.14, z);
      deck.add(post);
    }
  }
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 15.4, 22), M.darkMetal);
  screw.rotation.z = Math.PI / 2;
  screw.position.set(1.8, -2.16, 0);
  screw.castShadow = true;
  deck.add(screw);

  const smotor = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.95, 26), M.darkMetal);
  smotor.rotation.z = Math.PI / 2;
  smotor.position.set(-5.4, -2.16, 0);
  smotor.castShadow = true;
  deck.add(smotor);
}

/* ---------------- sled + pickup ---------------- */
const sled = new THREE.Group();
sled.position.set(-1.6, 0, 0);
deck.add(sled);

{
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 4.6), M.plastic);
  body.position.y = -1.48;
  body.castShadow = true; body.receiveShadow = true;
  sled.add(body);

  // brass bushings riding the rails
  for (const z of [-3.05, 3.05]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.95, 22), M.metal);
    b.rotation.x = Math.PI / 2;
    b.position.set(0, -1.98, z);
    b.castShadow = true;
    sled.add(b);
  }
  // lead-screw nut
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.7), M.metal);
  nut.position.set(0, -2.10, 0.85);
  sled.add(nut);

  // laser diode (emits up out of the sled)
  const diode = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.70, 22), M.laserBody);
  diode.position.set(0, -1.52, -1.32);
  diode.castShadow = true;
  sled.add(diode);
  const diodeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 20),
    new THREE.MeshStandardMaterial({ color: '#3a3f47', roughness: 0.3, metalness: 0.8 }));
  diodeCap.position.set(0, -1.16, -1.32);
  sled.add(diodeCap);

  // beamsplitter prism between diode and objective
  const prism = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.4), M.lens);
  prism.position.set(0, -0.86, 0);
  prism.rotation.y = Math.PI / 4;
  sled.add(prism);

  // 4-quadrant photodetector
  const det = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.66), M.chip);
  det.position.set(0, -0.98, 1.30);
  det.castShadow = true;
  sled.add(det);
  for (let i = 0; i < 4; i++) {
    const q = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.02, 0.26),
      new THREE.MeshStandardMaterial({
        color: '#31465a', roughness: 0.28, metalness: 0.55,
        emissive: new THREE.Color('#15384f'), emissiveIntensity: 0.7,
      })
    );
    q.position.set((i % 2 ? 0.14 : -0.14), -0.91, 1.30 + (i < 2 ? -0.14 : 0.14));
    sled.add(q);
  }

  // 2-axis voice coil actuator
  const actBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.5), M.darkMetal);
  actBase.position.set(0, -0.96, 0);
  actBase.castShadow = true;
  sled.add(actBase);
  for (const [x, z] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]]) {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 14), M.metal);
    coil.position.set(x, -0.78, z);
    coil.castShadow = true;
    sled.add(coil);
  }
}

const lensAssy = new THREE.Group();
sled.add(lensAssy);
{
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.58, 30), M.chip);
  barrel.position.y = -0.45;
  barrel.castShadow = true;
  lensAssy.add(barrel);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.32, 26, 18, 0, Math.PI * 2, 0, Math.PI / 2), M.lens);
  lens.position.y = -0.20;
  lens.rotation.x = Math.PI;
  lensAssy.add(lens);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 10, 30), M.metal);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.22;
  lensAssy.add(ring);
}

/* ---------------- beams ---------------- */
const beamSegs = [];
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), beamMat.clone());
  m.material.opacity = [0.50, 0.70, 0.85, 0.50, 0.50][i];
  m.renderOrder = 12;
  deck.add(m);
  beamSegs.push(m);
}

const spot = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
}));
spot.scale.set(2.2, 2.2, 1);
spot.renderOrder = 13;
deck.add(spot);

function setSegment(mesh, a, b, r) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length() || 0.0001;
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.scale.set(r, len, r);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
}

/* ---------------- back-end board ---------------- */
const board = new THREE.Group();
board.position.set(17.0, 2.0, -2.6);
board.rotation.y = -0.7;
board.scale.setScalar(1.0);
board.visible = false; // prop only; the back end is told by the signal chain
scene.add(board);
{
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(19, 10.5, 0.32), M.pcb);
  pcb.castShadow = true; pcb.receiveShadow = true;
  board.add(pcb);

  const back = new THREE.Mesh(new THREE.BoxGeometry(19.4, 10.9, 0.16), M.chassis);
  back.position.z = -0.3;
  board.add(back);

  for (let i = 0; i < 5; i++) {
    const w = 1.7 + (i % 3) * 0.45, h = 1.2 + (i % 2) * 0.45;
    const chip = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.42), M.chip);
    chip.position.set(-6.6 + i * 3.3, 2.2 - (i % 2 ? 0.9 : 0), 0.4);
    chip.castShadow = true;
    board.add(chip);
    const pins = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, h + 0.5, 0.12), M.metal);
    pins.position.copy(chip.position); pins.position.z = 0.2;
    board.add(pins);
  }
  for (let i = 0; i < 4; i++) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 18), M.metal);
    cap.position.set(-7.2 + i * 4.6, -3.4, 0.6);
    cap.rotation.x = Math.PI / 2;
    cap.castShadow = true;
    board.add(cap);
  }
  for (let i = 0; i < 2; i++) {
    const conn = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.9, 0.7), M.plastic);
    conn.position.set(-5.6 + i * 11.2, -4.6, 0.4);
    board.add(conn);
  }
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.2, 3.2), M.chassis);
  stand.position.set(0, -6.4, -1.2);
  board.add(stand);
}

/* ---------------- dust ---------------- */
const dustCount = 140;
const dustGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(dustCount * 3);
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < dustCount; i++) {
    pos[i * 3] = (rnd() - 0.5) * 36;
    pos[i * 3 + 1] = rnd() * 13 - 2;
    pos[i * 3 + 2] = (rnd() - 0.5) * 28 - 2;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
}
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: '#a4aeb9', size: 0.055, transparent: true, opacity: 0.4,
  depthWrite: false, sizeAttenuation: true,
}));
scene.add(dust);

/* ---------------- cameras ---------------- */
const VIEWS = {
  overview: { pos: new THREE.Vector3(11.0, 13.0, 23.0), tgt: new THREE.Vector3(0.2, -0.4, -0.6), fov: 30 },
  pickup:   { pos: new THREE.Vector3(1.8, 3.1, 6.6), tgt: new THREE.Vector3(-1.85, -1.05, 0), fov: 28 },
  board:    { pos: new THREE.Vector3(11.0, 9.0, 23.0), tgt: new THREE.Vector3(5.5, 0.6, -3.0), fov: 34 },
  disc:     { pos: new THREE.Vector3(-1.6, 15.0, 6.6), tgt: new THREE.Vector3(-1.6, 0.0, -0.3), fov: 30 },
};

const camState = {
  pos: VIEWS.overview.pos.clone(),
  tgt: VIEWS.overview.tgt.clone(),
  fov: VIEWS.overview.fov,
  userYaw: 0, userPitch: 0, userZoom: 1,
};

export function setView(name) {
  S.view = name;
  camState.userYaw = 0; camState.userPitch = 0; camState.userZoom = 1;
}

let dragging = false, lastX = 0, lastY = 0;
export function bindPointer(el) {
  el.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
  });
  el.addEventListener('pointerup', (e) => {
    dragging = false;
    try { el.releasePointerCapture(e.pointerId); } catch (_) {}
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    camState.userYaw += (e.clientX - lastX) * 0.005;
    camState.userPitch = Math.max(-0.45, Math.min(0.85, camState.userPitch + (e.clientY - lastY) * 0.0028));
    lastX = e.clientX; lastY = e.clientY;
  });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    camState.userZoom = Math.max(0.55, Math.min(2.2, camState.userZoom * (1 + Math.sign(e.deltaY) * 0.08)));
  }, { passive: false });
}

/* ---------------- label anchors ---------------- */
export const ANCHORS = {
  spindle: () => new THREE.Vector3(-1.6, -1.2, 1.2),
  disc: () => new THREE.Vector3(-1.6, DISC.Y, -4.6),
  lens: () => new THREE.Vector3(sled.position.x + lensAssy.position.x, -0.30, 0),
  laser: () => new THREE.Vector3(sled.position.x, -1.38, -1.32),
  detector: () => new THREE.Vector3(sled.position.x, -1.00, 1.10),
  rail: () => new THREE.Vector3(8.2, -1.98, -3.05),
  board: () => new THREE.Vector3(17.0, 3.2, -2.6),
};

/* ---------------- simulation ---------------- */
const R_IN = 2.55, R_OUT = 5.72;
let sweep = 0;
let sweepDir = 1;

const CHAIN = {
  cd: [
    { k: 'rf', n: 'RF 放大', s: '光电流 → 电压' },
    { k: 'efm', n: 'EFM 解调', s: '14→8 bit' },
    { k: 'circ', n: 'CIRC 纠错', s: '里德-所罗门' },
    { k: 'pcm', n: 'PCM 串行', s: '16bit / 44.1kHz' },
    { k: 'dac', n: 'DAC', s: '→ 左/右声道' },
  ],
  vcd: [
    { k: 'rf', n: 'RF 放大', s: '光电流 → 电压' },
    { k: 'efm', n: 'EFM 解调', s: '14→8 bit' },
    { k: 'circ', n: 'CIRC 纠错', s: '里德-所罗门' },
    { k: 'xa', n: 'XA 扇区', s: 'Mode2 Form2 2324B' },
    { k: 'demux', n: '系统解复用', s: 'MPEG-1 PES' },
    { k: 'vdec', n: '视频解码', s: 'DCT / 运动补偿' },
    { k: 'reorder', n: '帧重排', s: 'B 帧缓冲' },
    { k: 'osd', n: 'OSD 叠加', s: '菜单 / 字幕' },
    { k: 'venc', n: '视频编码', s: 'NTSC / PAL' },
    { k: 'adec', n: '音频解码', s: 'Layer II → DAC' },
  ],
};
export function chainFor(mode) { return CHAIN[mode]; }

export function step(dt) {
  S.t += dt;

  sweep += dt * 0.05 * sweepDir;
  if (sweep > 1) { sweep = 1; sweepDir = -1; }
  if (sweep < 0) { sweep = 0; sweepDir = 1; }
  S.trackR = lerp(R_IN, R_OUT, ease(sweep));
  sled.position.x = -1.6 + S.trackR;

  const v = 1.25;
  const omega = (v * 100) / S.trackR;
  S.discRpm = (omega * 60) / (Math.PI * 2);
  discGroup.rotation.y -= omega * dt * 0.05;

  const warp = S.servo ? Math.sin(S.t * 2.1) * 0.075 : 0;
  discGroup.position.y = DISC.Y + warp;
  lensAssy.position.y = S.servo ? -warp * 0.9 : 0;
  lensAssy.position.x = S.servo ? Math.sin(S.t * 1.35) * 0.09 : 0;
  S.focusErr = S.servo ? (warp + lensAssy.position.y) * 1000 : 0;
  S.coilUm = -lensAssy.position.y * 1000;

  trackRing.scale.setScalar(S.trackR);

  const sx = sled.position.x + lensAssy.position.x;
  const diodeT = new THREE.Vector3(sled.position.x, -1.13, -1.32);
  const prismC = new THREE.Vector3(sled.position.x, -0.86, 0);
  const lensTop = new THREE.Vector3(sx, lensAssy.position.y - 0.22, 0);
  const focus = new THREE.Vector3(sx, DISC.Y + warp + 0.02, 0);
  const backIn = new THREE.Vector3(sled.position.x + 0.12, -0.86, 0.20);
  const detT = new THREE.Vector3(sled.position.x, -0.90, 1.30);

  setSegment(beamSegs[0], diodeT, prismC, 0.010);
  setSegment(beamSegs[1], prismC, lensTop, 0.010);
  setSegment(beamSegs[2], lensTop, focus, 0.008);
  setSegment(beamSegs[3], new THREE.Vector3(sx + 0.06, DISC.Y + warp + 0.02, 0.03), backIn, 0.007);
  setSegment(beamSegs[4], backIn, detT, 0.008);
  spot.position.copy(focus);
  const camDist = camera.position.distanceTo(focus);
  spot.scale.setScalar(camDist * 0.075 * (1 + Math.sin(S.t * 9) * 0.05));

  dust.position.y = Math.sin(S.t * 0.18) * 0.5;
  dust.rotation.y = S.t * 0.006;

  const chainLen = (chainFor(S.mode) || []).length || 1;
  S.chainStep = Math.max(0, Math.floor((Math.max(0, S.t) * 1.15) % chainLen));

  const V = VIEWS[S.view] || VIEWS.overview;
  let targetPos = V.pos.clone();
  let targetTgt = V.tgt.clone();
  if (S.view === 'pickup') {
    targetTgt = new THREE.Vector3(sled.position.x - 0.25, -1.05, 0);
    targetPos = new THREE.Vector3(sled.position.x + 3.1, 3.1, 6.6);
  }
  // x-ray the platter when we go in close, otherwise the mechanism is hidden
  const wantFade = (S.view === 'pickup') ? 0.14 : 0.92;
  discMesh.material.opacity = lerp(discMesh.material.opacity, wantFade, 1 - Math.pow(0.01, dt));
  rimRing.material.opacity = lerp(rimRing.material.opacity, S.view === 'pickup' ? 0.25 : 1, 1 - Math.pow(0.01, dt));
  rimRing.material.transparent = true;

  const off = targetPos.clone().sub(targetTgt);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta += camState.userYaw;
  sph.phi = Math.max(0.16, Math.min(1.45, sph.phi + camState.userPitch));
  sph.radius *= camState.userZoom;
  off.setFromSpherical(sph);

  camState.pos.lerp(targetTgt.clone().add(off), 1 - Math.pow(0.0025, dt));
  camState.tgt.lerp(targetTgt, 1 - Math.pow(0.0025, dt));
  camState.fov = lerp(camState.fov, V.fov, 1 - Math.pow(0.005, dt));
  camera.fov = camState.fov;
  camera.position.copy(camState.pos);
  camera.lookAt(camState.tgt);
  camera.updateProjectionMatrix();
}

export function render() { renderer.render(scene, camera); }

export function resize(w, h) {
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

export function projectToScreen(v) {
  const p = v.clone().project(camera);
  return {
    x: (p.x * 0.5 + 0.5) * 1600,
    y: (-p.y * 0.5 + 0.5) * 900,
    visible: p.z < 1,
  };
}

export function setCutaway(on) {
  S.cut = on;
  chassis.visible = !on;
  mechPlate.visible = !on;
}

renderer.setSize(1600, 900, false);
