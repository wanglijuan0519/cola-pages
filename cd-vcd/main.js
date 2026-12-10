import * as THREE from './three.module.min.js';
import {
  S, DISC, step, render, resize, projectToScreen, setView, bindPointer,
  ANCHORS, chainFor, setCutaway,
} from './scene.js';

/* ================= fit stage to viewport ================= */
const stage = document.getElementById('stage');
function fit() {
  const k = Math.min(window.innerWidth / 1600, window.innerHeight / 900);
  stage.style.transform = `scale(${k})`;
}
window.addEventListener('resize', fit);
fit();

/* ================= URL params (for stills) ================= */
const P = new URLSearchParams(location.search);
if (P.get('mode') === 'vcd') S.mode = 'vcd';
if (P.get('view')) S.view = P.get('view');
if (P.get('servo') === '1') S.servo = true;
const FIXED_T = P.has('t') ? parseFloat(P.get('t')) : null;
if (FIXED_T !== null) { S.playing = false; }

/* ================= mode / spec ================= */
const SPEC = {
  cd: [
    ['激光波长', '780', 'nm'],
    ['物镜数值孔径 NA', '0.45', ''],
    ['轨道间距', '1.6', 'µm'],
    ['最短坑长（3T）', '0.83', 'µm'],
    ['恒定线速度 CLV', '1.25', 'm/s'],
    ['主轴转速', 'RPM', 'rpm'],
    ['信道码率', '4.3218', 'Mb/s'],
    ['解码后码流', '1.4112', 'Mb/s'],
    ['扇区排布', 'CD-DA · 2352 B', ''],
    ['输出', '立体声 L/R', ''],
  ],
  vcd: [
    ['激光波长', '780', 'nm'],
    ['物镜数值孔径 NA', '0.45', ''],
    ['轨道间距', '1.6', 'µm'],
    ['恒定线速度 CLV', '1.25', 'm/s'],
    ['主轴转速', 'RPM', 'rpm'],
    ['扇区排布', 'XA Mode2 Form2 · 2324 B', ''],
    ['视频码率', '1.15', 'Mb/s'],
    ['画面', '352×240 · 29.97', ''],
    ['音频', 'Layer II · 224', 'kb/s'],
    ['输出', '复合视频 + 立体声', ''],
  ],
};
const NOTE = {
  cd: '盘上每一组坑就是声音本身。时钟跟着盘速走，中间几乎没有缓冲 —— 转速一抖，声音就破。',
  vcd: '同一张盘、同一套坑，被当成“数据包”重新解读。多出来的硬件是 MPEG‑1 解码器、帧缓冲，和一个视频编码器。',
};
const HOT = { cd: ['解码后码流'], vcd: ['视频码率', '扇区排布'] };

const specRows = document.getElementById('spec-rows');
const specNote = document.getElementById('spec-note');
function paintSpec() {
  const rows = SPEC[S.mode];
  specRows.innerHTML = rows.map(([k, v, u]) => {
    const isRpm = v === 'RPM';
    const hot = HOT[S.mode].includes(k) ? ' hot' : '';
    const val = isRpm ? Math.round(S.discRpm) : v;
    return `<div class="row"><span class="k">${k}</span>
      <span class="v${hot}" ${isRpm ? 'id="rpmv"' : ''}>${val}${u ? `<em>${u}</em>` : ''}</span></div>`;
  }).join('');
  specNote.textContent = NOTE[S.mode];
}

/* ================= chain ================= */
const DETAIL = {
  rf: '四象限光电二极管把反射光变成电流，四路相加得 RF，相减得聚焦误差。',
  efm: '八到十四调制：8 位数据映射成 14 位通道码，保证 0 的连续个数受控，坑长只有 3T–11T 这几种。',
  circ: '交叉交织里德‑所罗门码：把突发划伤打散成零星错字，再逐字纠正。CD 与 VCD 用的是同一套。',
  pcm: '解出来的就是 16 位线性 PCM，44.1 kHz 双声道 —— 直接送 DAC，没有第二层解码。',
  dac: '数模转换之后低通滤波，送到左右声道。到这里，CD 机的活儿就干完了。',
  xa: '同一串坑，按 CD‑ROM XA 的扇区头切开：Form2 每扇区塞 2324 字节视频数据，不做二级纠错，换来更大码率。',
  demux: '把交织在一起的视频包和音频包分开，各自进缓冲。MPEG‑1 是变码率，缓冲必须够大才不会卡。',
  vdec: '8×8 逆 DCT + 运动补偿，把 I / P / B 帧还原成像素。这一块芯片当年就是“VCD 机”的全部身价。',
  reorder: 'B 帧要等前后参考帧到齐才算得出来，所以解码顺序和显示顺序是两回事，必须重新排队。',
  osd: '菜单、章节、字幕叠在画面上 —— 就是 VCD 2.0 的播放控制（PBC）。',
  venc: '像素再编成 NTSC / PAL 的复合视频信号。CD 机完全不需要这一级。',
  adec: 'MPEG‑1 Layer II 音频解码，再走同一颗 DAC 出声。',
};
const SHARED = ['rf', 'efm', 'circ'];

const strip = document.getElementById('strip');
const detail = document.getElementById('detail');
function paintChain() {
  const list = chainFor(S.mode);
  strip.innerHTML = list.map((b, i) => {
    const shared = SHARED.includes(b.k) && list.length > 5 ? ' shared' : '';
    return `<div class="blk${shared}" data-i="${i}">
      <div class="n">${String(i + 1).padStart(2, '0')}</div>
      <div class="t">${b.n}</div>
      <div class="s">${b.s}</div></div>`;
  }).join('');
  document.getElementById('insB').classList.toggle('show', S.mode === 'vcd');
}
function paintChainActive() {
  const list = chainFor(S.mode) || [];
  if (!list.length) return;
  const i = ((Math.floor(S.chainStep) % list.length) + list.length) % list.length;
  [...strip.children].forEach((el, k) => el.classList.toggle('on', k === i));
  const b = list[i] || list[0];
  detail.textContent = `${b.n} — ${DETAIL[b.k] || ''}`;
  document.querySelectorAll('#spec-rows .v.hot').forEach(() => {});
}

/* ================= labels ================= */
const LABELS = {
  disc: { a: 'disc', dx: -168, dy: -54, t: '盘片', i: '1.2 mm 聚碳酸酯' },
  lens: { a: 'lens', dx: 150, dy: -86, t: '物镜', i: '二维音圈驱动' },
  laser: { a: 'laser', dx: -158, dy: 62, t: '激光二极管', i: '780 nm' },
  detector: { a: 'detector', dx: 168, dy: 44, t: '四象限探测器', i: 'RF + 聚焦误差' },
  rail: { a: 'rail', dx: 46, dy: 56, t: '导轨 · 丝杠', i: '径向寻道' },
  board: { a: 'board', dx: -16, dy: -150, t: '后端解码板', i: 'CD 与 VCD 分道扬镳处' },
};
const VIS = {
  overview: ['disc', 'lens', 'laser'],
  pickup: ['lens', 'laser', 'detector'],
  disc: ['lens'],
  board: ['board'],
};
const svg = document.getElementById('leaders');
const labEls = {};
for (const k of Object.keys(LABELS)) {
  const d = LABELS[k];
  const el = document.createElement('div');
  el.className = 'lab';
  el.innerHTML = `<b>${d.t}</b>${d.i ? `<i>${d.i}</i>` : ''}`;
  stage.appendChild(el);
  labEls[k] = el;

  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('stroke', 'rgba(20,24,29,.28)');
  line.setAttribute('stroke-width', '1');
  line.setAttribute('stroke-dasharray', '2 3');
  svg.appendChild(line);

  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('r', '3');
  dot.setAttribute('fill', 'rgba(20,24,29,.45)');
  svg.appendChild(dot);
  labEls[k]._line = line;
  labEls[k]._dot = dot;
}
function paintLabels() {
  const vis = VIS[S.view] || [];
  for (const k of Object.keys(LABELS)) {
    const el = labEls[k];
    const on = vis.includes(k);
    el.classList.toggle('show', on);
    el._line.style.opacity = on ? 1 : 0;
    el._dot.style.opacity = on ? 1 : 0;
    if (!on) continue;
    const d = LABELS[k];
    const p = projectToScreen(ANCHORS[d.a]());
    let lx = p.x + d.dx, ly = p.y + d.dy;
    lx = Math.max(90, Math.min(1510, lx));
    ly = Math.max(30, Math.min(870, ly));
    el.style.left = lx + 'px';
    el.style.top = ly + 'px';
    el._line.setAttribute('x1', p.x); el._line.setAttribute('y1', p.y);
    el._line.setAttribute('x2', lx); el._line.setAttribute('y2', ly);
    el._dot.setAttribute('cx', p.x); el._dot.setAttribute('cy', p.y);
  }
}

/* ================= inset A : track microscope ================= */
const cvA = document.getElementById('cvA');
const gA = cvA.getContext('2d');
const TRACKS = 5;
const PITCH = 46;      // backing px per 1.6 µm
const PX_PER_UM = PITCH / 1.6;
const BAND_H = 34;

// deterministic pit layout per track
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PITS = [];
for (let i = 0; i < TRACKS; i++) {
  const rnd = mulberry(1000 + i * 37);
  const arr = [];
  let x = 0;
  while (x < 2400) {
    const tlen = 3 + Math.floor(rnd() * 9);          // 3T..11T
    const pitLen = tlen * 0.29 * PX_PER_UM;          // 0.29 µm per T ≈ 0.87 µm at 3T
    const gap = (3 + Math.floor(rnd() * 5)) * 0.29 * PX_PER_UM;
    arr.push([x, pitLen]);
    x += pitLen + gap;
  }
  PITS.push(arr);
}

function drawA(t) {
  const W = cvA.width, H = cvA.height;
  gA.clearRect(0, 0, W, H);
  gA.fillStyle = '#f8fafc';
  gA.fillRect(0, 0, W, H);

  const top = 46;
  const scroll = (t * 30) % 2400;

  // tracks (top-down)
  for (let i = 0; i < TRACKS; i++) {
    const y = top + i * PITCH;
    gA.fillStyle = i === 2 ? '#eef3f8' : '#e9eff5';
    gA.fillRect(0, y, W, BAND_H);
    gA.fillStyle = '#39424c';
    for (const [px, len] of PITS[i]) {
      const x = px - scroll;
      if (x > W || x + len < 0) continue;
      const r = Math.min(5, len / 2);
      gA.beginPath();
      gA.roundRect(x, y + 3, len, BAND_H - 6, r);
      gA.fill();
    }
    // track edge
    gA.strokeStyle = 'rgba(20,24,29,.06)';
    gA.lineWidth = 1;
    gA.beginPath(); gA.moveTo(0, y + BAND_H + 0.5); gA.lineTo(W, y + BAND_H + 0.5); gA.stroke();
  }

  // beam spot on the middle track
  const beamY = top + 2 * PITCH + BAND_H / 2;
  const beamX = 96;
  const grd = gA.createRadialGradient(beamX, beamY, 0, beamX, beamY, 46);
  grd.addColorStop(0, 'rgba(255,45,70,.90)');
  grd.addColorStop(0.30, 'rgba(255,45,70,.38)');
  grd.addColorStop(1, 'rgba(255,45,70,0)');
  gA.fillStyle = grd;
  gA.beginPath(); gA.ellipse(beamX, beamY, 46, 36, 0, 0, Math.PI * 2); gA.fill();
  gA.strokeStyle = 'rgba(216,32,47,.85)'; gA.lineWidth = 1.6;
  gA.beginPath(); gA.ellipse(beamX, beamY, 21, 17, 0, 0, Math.PI * 2); gA.stroke();

  // annotations above the track field
  gA.fillStyle = '#6b7684';
  gA.font = '500 19px "PingFang SC",sans-serif';
  gA.fillText('1.6 µm 一轨', 4, 26);
  gA.textAlign = 'right';
  gA.fillText('扫描方向 →', W - 4, 26);
  gA.textAlign = 'left';

  // divider
  gA.strokeStyle = 'rgba(20,24,29,.12)';
  gA.lineWidth = 1;
  gA.beginPath(); gA.moveTo(0, 288); gA.lineTo(W, 288); gA.stroke();

  // RF waveform
  const base = 396, amp = 42;
  gA.fillStyle = '#6b7684';
  gA.font = '500 19px "PingFang SC",sans-serif';
  gA.fillText('RF 信号', 4, 330);

  const pat = PITS[2];
  const sig = (x) => {
    const xx = x + scroll;
    for (const [px, len] of pat) {
      if (xx >= px && xx <= px + len) return 0;
      if (px > xx) break;
    }
    return 1;
  };
  gA.beginPath();
  const steps = 420;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * W;
    let v = 0;
    for (let k = -2; k <= 2; k++) v += sig(x + k * 2.4);
    v /= 5;
    const y = base - v * amp;
    if (i === 0) gA.moveTo(x, y); else gA.lineTo(x, y);
  }
  gA.strokeStyle = '#d8202f';
  gA.lineWidth = 2.6;
  gA.globalAlpha = 0.92;
  gA.stroke();
  gA.globalAlpha = 1;

  // baseline + cursor
  gA.strokeStyle = 'rgba(20,24,29,.14)';
  gA.lineWidth = 1;
  gA.beginPath(); gA.moveTo(0, base - amp); gA.lineTo(W, base - amp); gA.stroke();
  gA.beginPath(); gA.moveTo(0, base + 2); gA.lineTo(W, base + 2); gA.stroke();
  gA.strokeStyle = 'rgba(216,32,47,.28)';
  gA.setLineDash([4, 5]);
  gA.beginPath(); gA.moveTo(beamX, top); gA.lineTo(beamX, 442); gA.stroke();
  gA.setLineDash([]);

  // scale bar
  gA.strokeStyle = '#7c8794'; gA.lineWidth = 2;
  const sbx = W - 20 - 48, sby = H - 14;
  gA.beginPath(); gA.moveTo(sbx, sby); gA.lineTo(sbx + 48, sby); gA.stroke();
  gA.fillStyle = '#7c8794';
  gA.font = '600 18px "SF Mono",Menlo,monospace';
  gA.textAlign = 'center';
  gA.fillText('1.6 µm', sbx + 24, sby - 7);
  gA.textAlign = 'left';
}

/* ================= inset B : GOP order ================= */
const cvB = document.getElementById('cvB');
const gB = cvB.getContext('2d');
const DISPLAY = ['I0', 'B1', 'B2', 'P3', 'B4', 'B5', 'P6'];
const DECODE = ['I0', 'P3', 'B1', 'B2', 'P6', 'B4', 'B5'];

function drawB(t) {
  const W = cvB.width, H = cvB.height;
  gB.clearRect(0, 0, W, H);
  gB.fillStyle = '#f7f9fb'; gB.fillRect(0, 0, W, H);

  const bw = 74, bh = 52, gap = (W - 20 - bw * 7) / 6;
  const yTop = 40, yBot = 168;
  const phase = Math.floor((t * 1.6) % 7);

  gB.font = '600 19px "PingFang SC",sans-serif';
  gB.fillStyle = '#6b7684';
  gB.fillText('解码顺序', 4, 22);
  gB.fillText('显示顺序', 4, 150);

  const box = (x, y, label, kind, hot) => {
    const col = kind === 'I' ? '#1b2430' : kind === 'P' ? '#2f6f5c' : '#8a6a2f';
    gB.beginPath();
    gB.roundRect(x, y, bw, bh, 9);
    gB.fillStyle = hot ? '#d8202f' : '#ffffff';
    gB.fill();
    gB.lineWidth = hot ? 2 : 1.4;
    gB.strokeStyle = hot ? '#d8202f' : col;
    gB.stroke();
    gB.fillStyle = hot ? '#ffffff' : col;
    gB.font = '700 22px "SF Mono",Menlo,monospace';
    gB.textAlign = 'center';
    gB.fillText(label, x + bw / 2, y + 33);
    gB.textAlign = 'left';
  };

  const pos = (i, y) => 10 + i * (bw + gap);

  // arrows: decode -> display placement
  gB.strokeStyle = 'rgba(20,24,29,.22)'; gB.lineWidth = 1.6;
  for (let i = 0; i < 7; i++) {
    const lbl = DECODE[i];
    const di = DISPLAY.indexOf(lbl);
    const x1 = pos(i, 0) + bw / 2, x2 = pos(di, 0) + bw / 2;
    gB.beginPath();
    gB.moveTo(x1, yTop + bh);
    gB.bezierCurveTo(x1, yTop + bh + 24, x2, yBot - 24, x2, yBot);
    gB.stroke();
  }

  DECODE.forEach((l, i) => box(pos(i, 0), yTop, l, l[0], i === phase));
  DISPLAY.forEach((l, i) => {
    const di = DECODE.indexOf(l);
    box(pos(i, 0), yBot, l, l[0], di === phase);
  });
}

/* ================= controls ================= */
const tabs = document.querySelectorAll('#tabs button');
const viewBtns = document.querySelectorAll('#viewbtns button');
const btnPlay = document.getElementById('btnPlay');
const btnServo = document.getElementById('btnServo');
const btnCut = document.getElementById('btnCut');

function setMode(m) {
  S.mode = m;
  tabs.forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  paintSpec(); paintChain();
}
tabs.forEach((b) => b.addEventListener('click', () => { setMode(b.dataset.mode); touch(); }));
viewBtns.forEach((b) => b.addEventListener('click', () => {
  setView(b.dataset.view);
  viewBtns.forEach((x) => x.classList.toggle('on', x === b));
  touch();
}));
btnPlay.addEventListener('click', () => {
  S.playing = !S.playing;
  btnPlay.textContent = S.playing ? '暂停' : '播放';
  btnPlay.classList.toggle('on', S.playing);
  touch();
});
btnServo.addEventListener('click', () => {
  S.servo = !S.servo;
  btnServo.classList.toggle('on', S.servo);
  setCutaway(S.cut);
  touch();
});
btnCut.addEventListener('click', () => {
  S.cut = !S.cut;
  btnCut.classList.toggle('on', S.cut);
  setCutaway(S.cut);
  touch();
});

const VIEW_ORDER = ['overview', 'pickup', 'disc'];
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); btnPlay.click(); }
  if (e.key === 'm' || e.key === 'M') setMode(S.mode === 'cd' ? 'vcd' : 'cd');
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 3) viewBtns[n - 1].click();
});

/* ================= auto tour ================= */
let lastInput = performance.now();
function touch() { lastInput = performance.now(); }
window.addEventListener('pointerdown', touch, true);
window.addEventListener('wheel', touch, true);
bindPointer(document.getElementById('gl'));

/* ================= loop ================= */
paintSpec(); paintChain();
setMode(S.mode);
setView(S.view);

let prev = performance.now();
let acc = 0;
let tourStage = 0;

function frame(now) {
  // the first rAF timestamp can precede the performance.now() captured above, and a
  // negative dt used to drive S.t below zero -> chainStep -1 -> whole loop dies.
  const raw = (now - prev) / 1000;
  const dt = Math.max(0, Math.min(0.05, raw));
  prev = now;

  if (S.playing) step(dt);
  else step(0.0001);   // keep camera / layout settling

  paintChainActive();
  paintLabels();
  drawA(S.t);
  if (S.mode === 'vcd') drawB(S.t);

  const rpm = document.getElementById('rpmv');
  if (rpm) rpm.innerHTML = Math.round(S.discRpm) + '<em>rpm</em>';
  document.getElementById('trkR').textContent = S.trackR.toFixed(2) + ' cm';
  const fe = document.getElementById('focE');
  if (fe) fe.textContent = S.servo ? (S.coilUm >= 0 ? '+' : '') + S.coilUm.toFixed(0) + ' µm' : '静止';

  // idle auto tour
  if (S.playing && now - lastInput > 24000) {
    const beat = Math.floor((now - lastInput) / 11000);
    if (beat !== tourStage) {
      tourStage = beat;
      const v = VIEW_ORDER[(beat) % VIEW_ORDER.length];
      setView(v);
      viewBtns.forEach((x) => x.classList.toggle('on', x.dataset.view === v));
      if (beat % 2 === 0) setMode(S.mode === 'cd' ? 'vcd' : 'cd');
    }
  }

  try {
    render();
  } catch (err) {
    console.error('render failed', err);
  }
  requestAnimationFrame(frame);
}

if (FIXED_T !== null) {
  // deterministic still: advance a fixed number of steps then draw once
  const steps = Math.round(FIXED_T * 60);
  for (let i = 0; i < steps; i++) step(1 / 60);
  paintChainActive();
  paintLabels();
  drawA(S.t);
  if (S.mode === 'vcd') drawB(S.t);
  const rpm = document.getElementById('rpmv');
  if (rpm) rpm.innerHTML = Math.round(S.discRpm) + '<em>rpm</em>';
  document.getElementById('trkR').textContent = S.trackR.toFixed(2) + ' cm';
  const fe2 = document.getElementById('focE');
  if (fe2) fe2.textContent = S.servo ? (S.coilUm >= 0 ? '+' : '') + S.coilUm.toFixed(0) + ' µm' : '静止';
  setView(S.view);
  // settle camera fully
  for (let i = 0; i < 200; i++) step(0.0001);
  paintLabels();
  render();
  document.body.dataset.ready = '1';
} else {
  requestAnimationFrame(frame);
}
