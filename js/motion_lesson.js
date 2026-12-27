// Motion Lab -> Movement lessons: pick a body part and a movement, scrub (or play) it through its range, and see, on the
// 3D twin, the joint angle, every muscle on the model that crosses the joint with its live moment arm, which side has
// to work against gravity at that angle and how hard, the path of the moving part, and a short check.
// Nothing here is authored per muscle; everything is computed from the 3D model and from physics:
//   - which muscles cross the joint: muscle vertices lying within 12 mm of a bone that moves in this movement AND of a
//     bone that does not (rest pose, BodyParts3D / Z-Anatomy geometry);
//   - limbs: the muscle's path across the joint wraps round a cylinder on the joint axis (obstacle-set method, Garner &
//     Pandy 2000) from its last hold on a still bone to its first hold on a moving bone (or its tendon's insertion); the
//     cylinder's side and radius come from where the muscle's own mesh passes the joint. Moment arm = -dL/dθ, the
//     tendon-excursion method (An et al. 1984), signed (+ = shortening pulls the movement on);
//   - trunk and neck: straight line between the two attachment clusters, perpendicular distance to the axis;
//   - joint moment needed: the weight of the moving segments (Zatsiorsky-Seluyanov adjusted by de Leva 1996, js/biomech.js)
//     plus any hand / ankle load, about the same axis, quasi-static and open chain (the moving part is free);
//   - "force if it worked alone" = moment needed / moment arm. Real muscles share the work; how they share it needs
//     muscle sizes (PCSA) and activation, which this lesson does not estimate.
import * as THREE from 'three';
import { labState, onLabFrame, labHooks, labDrive, commanded, labLandmarksFor, biomechState } from './motion_lab.js';
import { poseMatrices } from './rig.js';
import { segments, SOURCE as BSP_SOURCE } from './biomech.js';
import { initCombos } from './motion_combos.js';
import { initTriggerPoints } from './trigger_points.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = 9.81, N = 25;   // samples across the range
const AG = '#ff8a3d', AN = '#4cc9f0';

// p: commanded() key ('#' = side letter); range: [from, to] degrees; norm: rom_norms id (quoted ranges); seg: a segment the
// movement turns (axis is read from it); J: joint centre key; jl: Joint close-up id; dist: de Leva segments carried; load: where a load sits
const LESSONS = [
  { id: 'sh_flex', Rj: 0.1, region: 'Arm', name: 'Shoulder flexion / extension', p: '#ShFlex', range: [-50, 150], pos: 'flexion', neg: 'extension', seg: '#_humerus', J: '#_shoulder', dj: '#_elbow', jl: 'shoulder', dist: ['upperarm', 'forearm', 'hand'], load: 'hand' },
  { id: 'sh_abd', Rj: 0.1, region: 'Arm', name: 'Shoulder abduction', p: '#ShAbd', range: [0, 160], pos: 'abduction', neg: 'adduction', seg: '#_humerus', J: '#_shoulder', dj: '#_elbow', jl: 'shoulder', dist: ['upperarm', 'forearm', 'hand'], load: 'hand' },
  // base: the start position the movement is measured from ('#' = side): rotation at 90° abduction with the elbow bent
  // (the 90/90 position), horizontal abduction from 90° abduction (0 = arm out to the side, + = backward, - = across
  // the front); measuring it from the arm pointing forward put the posterior deltoid's insertion opposite its wrap side and
  // flipped its sign. comboOffset: combined movements drive this key from the arm pointing forward (lesson angle = value - 90)
  { id: 'sh_rot', Rj: 0.1, region: 'Arm', name: 'Shoulder internal / external rotation', p: '#ShRot', range: [-90, 70], base: { '#ShAbd': 90, '#Elbow': 90 }, pos: 'internal rotation', neg: 'external rotation', seg: '#_humerus', J: '#_shoulder', dj: '#_elbow', jl: 'shoulder', dist: ['upperarm', 'forearm', 'hand'], load: 'hand' },
  { id: 'sh_hz', Rj: 0.1, region: 'Arm', name: 'Shoulder horizontal abduction / adduction', p: '#ShHAbd', range: [-120, 30], base: { '#ShAbd': 90 }, comboOffset: -90, pos: 'horizontal abduction', neg: 'horizontal adduction', seg: '#_humerus', J: '#_shoulder', dj: '#_elbow', jl: 'shoulder', dist: ['upperarm', 'forearm', 'hand'], load: 'hand' },
  { id: 'elbow', Rj: 0.075, region: 'Arm', name: 'Elbow flexion', p: '#Elbow', range: [0, 130], norm: 'elbow_flex', pos: 'flexion', neg: 'extension', seg: '#_forearm', J: '#_elbow', pj: '#_shoulder', jl: 'elbow', dist: ['forearm', 'hand'], load: 'hand' },
  { id: 'wrist', Rj: 0.05, region: 'Arm', name: 'Wrist flexion / extension', p: '#Wrist', range: [-55, 65], norm: 'wrist_flex', pos: 'flexion', neg: 'extension', seg: '#_hand', J: '#_wrist', pj: '#_elbow', jl: 'wrist', dist: ['hand'], load: 'hand', forearmUp: true },
  { id: 'wrist_dev', Rj: 0.05, region: 'Arm', name: 'Wrist radial / ulnar deviation', p: '#WristDev', range: [-30, 15], norm: 'wrist_dev', pos: 'radial deviation', neg: 'ulnar deviation', seg: '#_hand', J: '#_wrist', pj: '#_elbow', jl: 'wrist', dist: ['hand'], load: 'hand' },
  { id: 'hip_flex', Rj: 0.11, R0: 0.56, region: 'Leg', name: 'Hip flexion', p: '#HipFlex', range: [-20, 90], pos: 'flexion', neg: 'extension', seg: '#_femur', J: '#_hip', dj: '#_knee', jl: 'hip', dist: ['thigh', 'shank', 'foot'], load: 'ankle' },
  { id: 'hip_abd', Rj: 0.11, R0: 0.56, region: 'Leg', name: 'Hip abduction / adduction', p: '#HipAbd', range: [-25, 40], pos: 'abduction', neg: 'adduction', seg: '#_femur', J: '#_hip', dj: '#_knee', jl: 'hip', dist: ['thigh', 'shank', 'foot'], load: 'ankle' },
  { id: 'hip_rot', Rj: 0.11, R0: 0.56, region: 'Leg', name: 'Hip internal / external rotation', p: '#HipRot', range: [-45, 40], base: { '#HipFlex': 90, '#Knee': 90 }, pos: 'internal rotation', neg: 'external rotation', seg: '#_femur', J: '#_hip', dj: '#_knee', jl: 'hip', dist: ['thigh', 'shank', 'foot'], load: 'ankle' },
  { id: 'knee', Rj: 0.09, R0: 0.56, region: 'Leg', name: 'Knee flexion', p: '#Knee', range: [0, 140], norm: 'knee_flex', pos: 'flexion', neg: 'extension', seg: '#_leg', J: '#_knee', pj: '#_hip', jl: 'knee', dist: ['shank', 'foot'], load: 'ankle' },
  { id: 'ankle', Rj: 0.08, R0: 0.5, region: 'Leg', name: 'Ankle dorsiflexion / plantarflexion', p: '#Ankle', range: [-45, 20], pos: 'dorsiflexion', neg: 'plantarflexion', seg: '#_foot', J: '#_ankle', pj: '#_knee', jl: 'ankle', dist: ['foot'], load: null },
  { id: 'trunk_flex', region: 'Spine', name: 'Trunk flexion / extension', p: 'trunkFlex', range: [-30, 90], norm: 'trunk_flex', pos: 'flexion', neg: 'extension', seg: 'ribs', root: 'v_L3', J: 'v_L3', jl: 'trunk', dist: ['trunk', 'head', 'upperarm', 'forearm', 'hand'], mid: true },
  { id: 'trunk_side', noArms: true, region: 'Spine', name: 'Trunk side bend', p: 'trunkSide', range: [-30, 30], norm: 'trunk_side', pos: 'one way', neg: 'the other way', seg: 'ribs', root: 'v_L3', J: 'v_L3', jl: 'trunk', dist: ['trunk', 'head', 'upperarm', 'forearm', 'hand'], mid: true },
  { id: 'trunk_rot', noArms: true, region: 'Spine', name: 'Trunk rotation', p: 'trunkRot', range: [-30, 30], norm: 'trunk_rot', pos: 'one way', neg: 'the other way', seg: 'ribs', root: 'v_L3', J: 'v_L3', jl: 'trunk', dist: ['trunk', 'head', 'upperarm', 'forearm', 'hand'], mid: true },
  { id: 'neck_flex', region: 'Spine', name: 'Neck flexion / extension', p: 'neckFlex', range: [-40, 40], pos: 'flexion', neg: 'extension', seg: 'head', root: 'v_C4', R0: 0.26, J: 'v_C4', jl: 'neck', dist: ['head'], mid: true },
  { id: 'neck_side', noArms: true, region: 'Spine', name: 'Neck side bend', p: 'neckSide', range: [-30, 30], pos: 'one way', neg: 'the other way', seg: 'head', root: 'v_C4', R0: 0.26, J: 'v_C4', jl: 'neck', dist: ['head'], mid: true },
  { id: 'neck_rot', noArms: true, region: 'Spine', name: 'Neck rotation', p: 'neckRot', range: [-60, 60], pos: 'one way', neg: 'the other way', seg: 'head', root: 'v_C4', R0: 0.26, J: 'v_C4', jl: 'neck', dist: ['head'], mid: true },
];
const CHAPTERS = [['all', 'Whole movement'], ['ag', 'Muscles that do it'], ['an', 'Muscles that oppose it'], ['force', 'Load & force'], ['path', 'Path'], ['quiz', 'Quick check']];

let L = null, NORMS = null;
const S = { on: null, side: 'r', th: 0, play: false, dir: 1, t0: 0, chap: 'all', load: 0, cache: new Map(), D: null, mats: null, path: null, quiz: null, prevLabels: null, idx: null, own: new Map() };

export function initMotionLessons() {
  L = labState();
  if (!document.querySelector('link[data-ml-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/motion_lesson.css', import.meta.url).href; l.dataset.mlCss = '1'; document.head.appendChild(l); }
  let host = $('#ml-card');
  if (!host) { const jl = $('#jl-card'); if (!jl) return; host = document.createElement('section'); host.className = 'card ml-card'; host.id = 'ml-card'; jl.parentElement.insertBefore(host, jl); }
  if (host.dataset.ok) return; host.dataset.ok = '1';
  const regions = [...new Set(LESSONS.map((x) => x.region))];
  host.innerHTML = `<div class="card-h"><h2>🎓 Movement lessons</h2><small>every joint · muscles that cross it · leverage · load</small></div>
    <p class="fine">Pick a movement: the twin moves through it, the joint angle and the muscles that cross the joint are labelled on the model, the side that has to work against gravity glows, and the charts show how hard. Computed from the 3D model and segment physics, not drawn by hand.</p>
    <div class="ml-row"><span class="jl-seg" role="group" aria-label="Side"><button data-mlside="l">Left</button><button data-mlside="r" class="on">Right</button></span>
      <label class="ml-load">Load in the hand / at the ankle <input type="range" id="ml-load" min="0" max="20" step="0.5" value="0"> <b id="ml-loadv">0 kg</b></label></div>
    ${regions.map((rg) => `<div class="ml-grp"><b>${rg}</b><div class="ml-grid">${LESSONS.filter((x) => x.region === rg).map((x) => `<button class="ml-tile" data-ml="${x.id}"><span>${esc(x.name)}</span><small>${x.range[0]}° → ${x.range[1]}°</small></button>`).join('')}</div></div>`).join('')}
    <div class="ml-grp"><b>Fingers &amp; forearm</b><p class="fine muted">Single finger joints (MCP / PIP / DIP) move with sliders in <a href="#lab/joint-r-index" data-mljl="index">Joint close-up → Index finger</a>; forearm rotation, the shoulder blade, the foot and the whole hand are below.</p></div>
    <div class="ml-grp"><b>Find a muscle</b><div class="ml-row"><input id="ml-q" list="ml-ql" placeholder="e.g. biceps, soleus, gluteus medius"><datalist id="ml-ql"></datalist><button class="ghost-btn" id="ml-find">Show its movements</button></div><div id="ml-found" class="fine"></div></div>
    <button class="ghost-btn" id="ml-exit" hidden>✕ End lesson</button>
    <p class="fine muted" id="ml-note"></p>`;
  host.querySelectorAll('[data-ml]').forEach((b) => (b.onclick = () => start(b.dataset.ml)));
  host.querySelectorAll('[data-mlside]').forEach((b) => (b.onclick = () => { S.side = b.dataset.mlside; host.querySelectorAll('[data-mlside]').forEach((x) => x.classList.toggle('on', x === b)); if (S.on) start(S.on.id, true); const C = window.__motionCombos; if (C?.P.on) C.start(C.P.on.id); }));
  $('#ml-load').oninput = (e) => { S.load = +e.target.value; $('#ml-loadv').textContent = `${S.load} kg`; if (S.D) { computeLoad(S.D); drawAll(); } };
  $('#ml-exit').onclick = () => stop();
  $('#ml-find').onclick = () => findMuscle($('#ml-q').value);
  $('#ml-q').onkeydown = (e) => { if (e.key === 'Enter') findMuscle(e.target.value); };
  host.querySelector('[data-mljl]').onclick = (e) => { e.preventDefault(); stop(); window.__jointLive?.J.setMode?.('one'); if (window.__jointLive) { window.__jointLive.J.side = S.side; window.__jointLive.focus('index'); } };
  // stage overlay: chapters, charts, scrubber
  const stage = $('#lab-canvas').parentElement;
  if (!$('#ml-ov')) {
    const ov = document.createElement('div'); ov.id = 'ml-ov'; ov.className = 'ml-ov'; ov.hidden = true; stage.parentElement.insertBefore(ov, stage.nextSibling);   // below the 3D view, never over it
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'ml-svg'; svg.setAttribute('class', 'ml-svg'); svg.style.display = 'none'; stage.appendChild(svg);
    const tags = document.createElement('div'); tags.id = 'ml-tags'; tags.className = 'ml-tags'; tags.style.display = 'none'; stage.appendChild(tags);
  }
  fetch('/Vivarta_4D/rt/biomech/rom_norms.json').then((r) => (r.ok ? r.json() : null)).then((d) => { NORMS = d?.norms || {}; }).catch(() => { NORMS = {}; });
  fillMuscleList();
  initCombos(host, { side: () => S.side, stopLesson: () => stop(), build: (Ls, k) => build(Ls, k),
    lessonFor: (key) => { const base = /^[lr][A-Z]/.test(key) ? '#' + key.slice(1) : key; return LESSONS.find((x) => x.p === base) || null; } });
  initTriggerPoints(host, { stopLesson: () => stop() });
  onLabFrame(frame);
  window.__motionLesson = { S, start, stop, lessons: LESSONS, build: (id, k) => build(LESSONS.find((x) => x.id === id), k) };
  const hm = location.hash.match(/^#lab\/lesson-([a-z_]+)(?:-([lr]))?/);
  if (hm && LESSONS.some((x) => x.id === hm[1])) { if (hm[2]) S.side = hm[2]; setTimeout(() => start(hm[1]), 600); }
  const mm = location.hash.match(/^#lab\/move-([a-z_]+)/); if (mm) setTimeout(() => window.__motionCombos?.start(mm[1]), 600);
}

const key = (s, k) => s.replace('#', k);
const rg = (a) => (a[0] === a[1] ? `${a[0]}°` : `${a[0]}–${a[1]}°`);
const pk = (Ls, k) => (Ls.p.startsWith('#') ? Ls.p.replace('#', k) : Ls.p);
function poseOf(Ls, k, th) {
  const p = {};
  for (const [kk, v] of Object.entries(Ls.base || {})) p[kk.replace('#', k)] = v;
  p[pk(Ls, k)] = th;
  if (Ls.forearmUp) p[`${k}Elbow`] = 90; // wrist lessons: forearm horizontal, palm up, so gravity loads the wrist
  return p;
}

// ------------------------------------------------------------------ geometry: which muscles cross, their attachments
function boneGrid(cells, tendons = false, h = 0.012) {   // spatial hash of rest-pose bone points, 12 mm cells
  const grid = new Map();
  for (const [seg, g] of L.groups) for (const m of g.children) {
    const part = m.userData.part; if (!part || part.layer !== 'skeleton' || (tendons ? !/tendon/.test(part.name) : /tendon|ligament|membrane/.test(part.name))) continue;
    const pa = m.geometry.attributes.position, st = Math.max(1, Math.floor(pa.count / (tendons ? 1500 : 2500)));
    for (let i = 0; i < pa.count; i += st) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const c = `${Math.floor(x / h)},${Math.floor(y / h)},${Math.floor(z / h)}`;
      if (cells && !cells(x, y, z)) continue;
      let a = grid.get(c); if (!a) grid.set(c, (a = [])); a.push(x, y, z, tendons ? `${seg}|${part.name}` : seg);
    }
  }
  return { h, grid };
}
function nearestSeg(B, x, y, z, max = 0.012) {
  const h = B.h, cx = Math.floor(x / h), cy = Math.floor(y / h), cz = Math.floor(z / h); let best = max * max, seg = null;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const a = B.grid.get(`${cx + i},${cy + j},${cz + k}`); if (!a) continue;
    for (let q = 0; q < a.length; q += 4) { const d = (a[q] - x) ** 2 + (a[q + 1] - y) ** 2 + (a[q + 2] - z) ** 2; if (d < best) { best = d; seg = a[q + 3]; } }
  }
  return seg;
}
// the muscle's own route as an ordered chain of slices (tendon-excursion method, An et al. 1984: arm = -dL/dθ).
// Slices are cut by distance along the muscle (geodesic over an 18 mm voxel graph) from the far part of its still
// attachment, so a path that bends round bone keeps its bend. Each slice rides the bone it lies against.
function musclePath(P, src, h = 0.018) {
  const vk = (x, y, z) => `${Math.floor(x / h)},${Math.floor(y / h)},${Math.floor(z / h)}`, vox = new Map();
  for (const q of P) { const c = vk(q[0], q[1], q[2]); let v = vox.get(c); if (!v) { const [i, j, k] = c.split(',').map(Number); vox.set(c, (v = { i, j, k, pts: [], d: Infinity })); } v.pts.push(q); }
  const qu = [];
  for (const q of src) { const v = vox.get(vk(q[0], q[1], q[2])); if (v && v.d) { v.d = 0; qu.push(v); } }
  if (!qu.length) return null;
  while (qu.length) {   // shortest path over the voxel graph (small graphs: a plain relaxation queue is enough)
    const v = qu.shift();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      if (!a && !b && !c) continue; const w = vox.get(`${v.i + a},${v.j + b},${v.k + c}`); if (!w) continue;
      const nd = v.d + h * Math.hypot(a, b, c); if (nd < w.d - 1e-9) { w.d = nd; qu.push(w); }
    }
  }
  const bins = new Map(), bw = 0.02;
  for (const v of vox.values()) { if (!isFinite(v.d)) continue; const b = Math.floor(v.d / bw); (bins.get(b) || bins.set(b, []).get(b)).push(...v.pts); }
  // a slice is held (a pulley or an attachment) when at least a quarter of its points lie on bone (12 mm); held slices
  // ride the bone most of those points touch. Free slices - belly or tendon clear of bone - slide, so the caller drops them.
  return [...bins.keys()].sort((a, b) => a - b).map((b) => {
    const pts = bins.get(b), c = [0, 0, 0], vote = new Map(); let held = 0;
    for (const q of pts) { c[0] += q[0]; c[1] += q[1]; c[2] += q[2]; if (q[4]) held++; }
    const isHeld = held >= pts.length * 0.25;
    for (const q of pts) if (!isHeld || q[4]) vote.set(q[3], (vote.get(q[3]) || 0) + 1);
    return [c[0] / pts.length, c[1] / pts.length, c[2] / pts.length, [...vote].sort((x, y) => y[1] - x[1])[0][0], isHeld];
  });
}
const prettyName = (n) => n.replace(/\b(left|right) /g, '').replace(/^(\w)/, (c) => c.toUpperCase());
const sideOK = (name, k, mid) => mid || !/\b(left|right)\b/.test(name) || (k === 'l' ? /\bleft\b/ : /\bright\b/).test(name);

function build(Ls, k0) {
  const k = Ls.mid ? 'l' : k0, ck = `${Ls.id}:${k}`;
  if (S.cache.has(ck)) return S.cache.get(ck);
  const t0 = performance.now();
  const J0 = L.rig.J[key(Ls.J, k)] || L.rig.LM[key(Ls.J, k)]; if (!J0) return null;
  const c0 = J0.p.clone();
  // the two sides of the joint come from the rig's own tree: the subtree below the joint moves, the rest holds
  const root = Ls.root || key(Ls.seg, k), kids = new Map(); for (const sg of L.rig.segs.values()) if (sg.parent) (kids.get(sg.parent) || kids.set(sg.parent, []).get(sg.parent)).push(sg.key);
  const moved = new Set(), walk = (x) => { moved.add(x); (kids.get(x) || []).forEach(walk); }; walk(root);
  const parentSeg = L.rig.segs.get(root)?.parent || 'pelvis';
  const jp = (x) => (x ? (L.rig.J[key(x, k)] || L.rig.LM[key(x, k)]) : null), PJ = jp(Ls.pj), DJ = jp(Ls.dj);
  const dAx = PJ ? c0.clone().sub(PJ.p).normalize() : DJ ? DJ.p.clone().sub(c0).normalize() : null;   // points from the still side to the moving side
  const R0 = Ls.R0 || 0.42, near = (x, y, z) => (x - c0.x) ** 2 + (y - c0.y) ** 2 + (z - c0.z) ** 2 < (R0 + 0.05) ** 2;
  const B = boneGrid(near), TG = boneGrid(near, true), Bc = boneGrid(near, false, 0.03), TGw = boneGrid(near, true, 0.025);
  // tendon insertion points: tendon vertices that touch a real bone of the moving side (e.g. calcaneal tendon on the calcaneus)
  const tIns = new Map();
  for (const arr of TG.grid.values()) for (let q = 0; q < arr.length; q += 4) { const [seg] = arr[q + 3].split('|'); if (!moved.has(seg)) continue; const bs = nearestSeg(B, arr[q], arr[q + 1], arr[q + 2]); if (bs && moved.has(bs)) { const kk = arr[q + 3]; (tIns.get(kk) || tIns.set(kk, []).get(kk)).push([arr[q], arr[q + 1], arr[q + 2], seg]); } }
  const tAll = new Map(); for (const arr of TG.grid.values()) for (let q = 0; q < arr.length; q += 4) { const kk = arr[q + 3]; (tAll.get(kk) || tAll.set(kk, []).get(kk)).push([arr[q], arr[q + 1], arr[q + 2], kk.split('|')[0]]); }
  const mus = [];
  for (const [, g] of L.groups) for (const m of g.children) {
    const part = m.userData.part; if (!part || part.layer !== 'muscles' || !sideOK(part.name, k0, Ls.mid) || /retinacul|aponeuros|fascia|ligament|sheath|bursa/.test(part.name)) continue;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const bs = m.geometry.boundingSphere; if (bs.center.distanceTo(c0) > bs.radius + 0.15 || bs.center.distanceTo(c0) > R0) continue;   // 15 cm: a belly that reaches the joint only through its tendon (gastrocnemius) still counts
    const pa = m.geometry.attributes.position, st = Math.max(1, Math.floor(pa.count / 1200));
    const A = [], D = [], Dt = [], usedT = new Set(), Pall = [], free = [];
    for (let i = 0; i < pa.count; i += st) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const s = nearestSeg(B, x, y, z);
      if (!s) {
        const tk = nearestSeg(TG, x, y, z); if (tk && moved.has(tk.split('|')[0])) usedT.add(tk);
        // a belly point off the bone rides the nearest bone within 45 mm (never the tendon, which in this model rides the foot whole)
        const sc = nearestSeg(Bc, x, y, z, 0.045) || (dAx && (x - c0.x) * dAx.x + (y - c0.y) * dAx.y + (z - c0.z) * dAx.z > 0 ? key(Ls.seg, k) : parentSeg);
        Pall.push([x, y, z, sc, false]); free.push([x, y, z]); continue;
      }
      (moved.has(s) ? D : A).push([x, y, z, s]); Pall.push([x, y, z, s, true]);
    }
    // a muscle with no hold on a moving bone whose end lies against a moving tendon (gastrocnemius into the calcaneal
    // tendon) joins it through a wider 25 mm contact
    if (D.length < 3 && !usedT.size) for (const [x, y, z] of free) { const tk = nearestSeg(TGw, x, y, z, 0.025); if (tk && moved.has(tk.split('|')[0]) && tIns.has(tk)) usedT.add(tk); }
    const tEnd = [];
    // a muscle that runs into a moving tendon pulls through it: the tendon's insertion joins the moving attachment
    for (const tk of usedT) { (tIns.get(tk) || []).forEach((q) => tEnd.push(q)); }
    for (const tk of usedT) { (tIns.get(tk) || []).forEach((q) => D.push(q)); (tAll.get(tk) || []).forEach((q) => { if ((q[0] - c0.x) ** 2 + (q[1] - c0.y) ** 2 + (q[2] - c0.z) ** 2 < (Ls.Rj || 0) ** 2) Dt.push(q); }); }
    if (A.length < 3 || D.length < 3) continue;   // must hold on to a moving bone and a still one
    const thin = (arr) => { const stp = Math.max(1, Math.floor(arr.length / 40)); return arr.filter((_, i) => i % stp === 0); };
    // via points (limbs): where the muscle passes the joint - its vertices within the joint radius on the still side,
    // carried by the still segment - so tendons that wrap round bone (behind the malleolus, over the knee) pull the right way.
    // Vertices close to a still bone count; vertices near no bone count only if they lie on the still side of the joint.
    let Vv = [];
    if (!Ls.mid && Ls.Rj) {
      for (let i = 0; i < pa.count; i += st) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        if ((x - c0.x) ** 2 + (y - c0.y) ** 2 + (z - c0.z) ** 2 > Ls.Rj * Ls.Rj) continue;
        const s = nearestSeg(B, x, y, z); if (s && moved.has(s)) continue;
        if (!s && dAx && (x - c0.x) * dAx.x + (y - c0.y) * dAx.y + (z - c0.z) * dAx.z > -0.005) continue;
        Vv.push([x, y, z, s || parentSeg]);
      }
      if (Vv.length < 4) Vv = [];
      else { const vc = Vv.reduce((a2, q) => a2.add(V(q[0], q[1], q[2])), V()).multiplyScalar(1 / Vv.length), dc = D.reduce((a2, q) => a2.add(V(q[0], q[1], q[2])), V()).multiplyScalar(1 / D.length); if (vc.distanceTo(dc) < 0.02) Vv = []; }
    }
    // where the muscle (or its tendon) enters the moving segment: moving-side points within the joint radius
    let Dn = Ls.mid || !Ls.Rj ? [] : D.filter((q) => (q[0] - c0.x) ** 2 + (q[1] - c0.y) ** 2 + (q[2] - c0.z) ** 2 < Ls.Rj * Ls.Rj).concat(Dt);
    if (Dn.length < 4) Dn = [];
    // limbs: the muscle's wrap across this joint (obstacle-set method, Garner & Pandy 2000). It runs straight from its
    // last hold on a still bone to its first hold on a moving bone (or its tendon's insertion) and, where that line would
    // cut through the joint, wraps round a cylinder on the joint axis - on the side, and at the radius, where the muscle's
    // own mesh passes the joint. Nothing is set per muscle.
    let wrap = null;
    if (!Ls.mid && Ls.Rj) {
      // the path starts at the part of the still attachment farthest from the moving attachment (the origin end), not
      // farthest from the joint centre - gastrocnemius's origin sits above the knee axis, its lower condyle wrap is farther
      const dc = D.reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]).map((v) => v / D.length);
      const dd = A.map((q) => (q[0] - dc[0]) ** 2 + (q[1] - dc[1]) ** 2 + (q[2] - dc[2]) ** 2), cut = dd.slice().sort((a, b) => a - b)[Math.floor(dd.length * 0.6)];
      let path = musclePath(Pall, A.filter((_, i) => dd[i] >= cut));
      if (path && path.length >= 2) {
        // a muscle crosses this joint once: the chain rides still bone up to one change point and moving bone after it,
        // put where the slices' own bone votes agree best (a mid-arm slice nearest a rib cannot flip it back)
        const n = path.length, mv = path.map((q) => (moved.has(q[3]) ? 1 : 0)), pre = [0]; mv.forEach((v, i) => pre.push(pre[i] + v));
        let best = -1, lo = 1, hi = 1;
        for (let s2 = 1; s2 < n; s2++) { const sc = (s2 - pre[s2]) + (pre[n] - pre[s2]); if (sc > best) { best = sc; lo = hi = s2; } else if (sc === best) hi = s2; }
        const cut2 = Math.round((lo + hi) / 2), mseg = key(Ls.seg, k);
        path = path.map((q, i) => (i < cut2 ? [q[0], q[1], q[2], mv[i] ? parentSeg : q[3], q[4], 0] : [q[0], q[1], q[2], mv[i] ? q[3] : mseg, q[4], 1]));
        const inJ = (q) => (q[0] - c0.x) ** 2 + (q[1] - c0.y) ** 2 + (q[2] - c0.z) ** 2 < Ls.Rj * Ls.Rj;
        const hS = path.filter((q) => !q[5] && q[4]), hM = path.filter((q) => q[5] && q[4]);
        const ins = tEnd.length ? (() => { const c = tEnd.reduce((s2, q) => [s2[0] + q[0], s2[1] + q[1], s2[2] + q[2]], [0, 0, 0]); return [c[0] / tEnd.length, c[1] / tEnd.length, c[2] / tEnd.length, tEnd[0][3]]; })() : null;
        // the two ends are the holds clear of the joint (nearest to it outside the joint radius, else the farthest hold);
        // the joint itself is the cylinder in between
        const d2 = (q) => (q[0] - c0.x) ** 2 + (q[1] - c0.y) ** 2 + (q[2] - c0.z) ** 2;
        // (with no hold clear of the joint: the origin - first hold along the muscle - or the insertion - last hold)
        const end = (arr, last) => { const out = arr.filter((q) => !inJ(q)); return out.length ? out.reduce((m2, q) => (d2(q) < d2(m2) ? q : m2)) : arr.length ? arr[last ? arr.length - 1 : 0] : null; };
        if (ins) hM.push(ins);
        const a = end(hS, false), b = end(hM, true);
        // where it passes the joint: its still-side slices inside the joint radius, else its tendon's points there
        let W = path.filter((q) => !q[5] && inJ(q)).map((q) => [q[0], q[1], q[2], q[3]]);
        if (!W.length) W = Dt.map((q) => [q[0], q[1], q[2], parentSeg]);
        // the muscle's side of the joint (front, back, inner, outer): the mean offset of those points with the
        // along-the-limb part taken out, fixed to the still bone
        const sd = V(); for (const q of W) { const v = V(q[0] - c0.x, q[1] - c0.y, q[2] - c0.z); if (PJ) v.addScaledVector(dAx, -v.dot(dAx)); sd.add(v); }   // only the still bone's own long axis (knee, elbow, wrist, ankle); at the shoulder and hip the still side has none
        const side = sd.lengthSq() > 1e-10 ? c0.clone().addScaledVector(sd.normalize(), 0.05) : null;
        if (a && b && moved.has(b[3]) && !moved.has(a[3])) wrap = { a: a.slice(0, 4), b: b.slice(0, 4), W: thin(W), o: [c0.x, c0.y, c0.z, parentSeg], s: side ? [side.x, side.y, side.z, parentSeg] : null };
      }
    }
    mus.push({ m, name: prettyName(part.name), full: part.name, A: thin(A), D: thin(D), V: thin(Vv), Dn: thin(Dn), paths: wrap ? [wrap] : [] });
  }
  // dedupe by display name (bilateral pieces split in several meshes): keep all meshes, one row
  const byName = new Map(); mus.forEach((x) => { const o = byName.get(x.name); if (o) { o.meshes.push(x.m); o.A.push(...x.A); o.D.push(...x.D); o.V.push(...x.V); o.Dn.push(...x.Dn); o.paths.push(...x.paths); } else byName.set(x.name, { ...x, meshes: [x.m] }); });
  const rows = [...byName.values()];
  // sweep the range
  const ths = Array.from({ length: N }, (_, i) => Ls.range[0] + ((Ls.range[1] - Ls.range[0]) * i) / (N - 1));
  // sample outward from the rest pose (θ nearest 0) both ways, so each wrap's angle is carried continuously from rest
  const sweep = new Array(N), i0 = ths.reduce((bi, t, i) => (Math.abs(t) < Math.abs(ths[bi]) ? i : bi), 0);
  let st = new Map(); sweep[i0] = sampleAt(Ls, k, ths[i0], rows, st); const st0 = new Map(st);
  for (let i = i0 + 1; i < N; i++) sweep[i] = sampleAt(Ls, k, ths[i], rows, st);
  st = st0; for (let i = i0 - 1; i >= 0; i--) sweep[i] = sampleAt(Ls, k, ths[i], rows, st);
  rows.forEach((r, i) => { r.arm = sweep.map((s) => s.arms[i]); const v = r.arm.filter((x) => x != null); r.mean = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; });
  const D = { Ls, k, k0, ths, sweep, rows: rows.filter((r) => r.arm.some((x) => x != null && Math.abs(x) > 0.002)), moved, ms: Math.round(performance.now() - t0) };
  D.rows.sort((a, b) => Math.abs(b.mean) - Math.abs(a.mean));
  if (Ls.noArms) { D.hidden = D.rows.length; D.rows = []; }
  computeLoad(D);
  S.cache.set(ck, D);
  return D;
}
// one pose: axis, joint centre, every muscle's signed moment arm, the moving part's end point, segment weights
function sampleAt(Ls, k, th, rows, st) {   // st: each wrap's last sweep angle, carried from the rest pose outward
  const p = poseOf(Ls, k, th), R = commanded(p), M = poseMatrices(L.rig, R), segK = key(Ls.seg, k);
  const q1 = new THREE.Quaternion().setFromRotationMatrix(M.get(segK)), M2 = poseMatrices(L.rig, commanded({ ...p, [pk(Ls, k)]: th + 0.5 }));
  const q2 = new THREE.Quaternion().setFromRotationMatrix(M2.get(segK)), dq = q2.multiply(q1.clone().invert());
  const ang = 2 * Math.acos(Math.min(1, Math.abs(dq.w))), ax = V(dq.x, dq.y, dq.z); if (dq.w < 0) ax.negate(); ax.normalize();
  const J0 = L.rig.J[key(Ls.J, k)] || L.rig.LM[key(Ls.J, k)], C = J0.p.clone().applyMatrix4(M.get(J0.seg));
  const cen = (arr) => { const v = V(); for (const [x, y, z, s] of arr) v.add(V(x, y, z).applyMatrix4(M.get(s))); return v.multiplyScalar(1 / arr.length); };
  const J0s = J0.seg, C2 = J0.p.clone().applyMatrix4(M2.get(J0s));
  // length of a wrap at one pose: straight if the line clears the joint cylinder on the muscle's side, else tangent-arc-tangent
  const TAU = Math.PI * 2, mod = (x) => ((x % TAU) + TAU) % TAU;
  // length of a wrap at one pose. The sweep from the still hold (A) round the joint to the moving hold (B) is an angle
  // that starts on the muscle's own side at rest (angle 0 = that side, so the cut sits opposite, where the muscle is not)
  // and is then carried continuously (ref) as the joint turns - a tendon cannot jump through the joint to the far side.
  // Straight while that sweep is small enough for the line to clear the cylinder, else tangent - arc - tangent.
  const wrapLen = (w, MM, CC, ref) => {
    const P = (q) => V(q[0], q[1], q[2]).applyMatrix4(MM.get(q[3])), a = P(w.a), b = P(w.b);
    const pp = (X) => { const d = X.clone().sub(CC); return d.sub(ax.clone().multiplyScalar(d.dot(ax))); };
    const dz = b.clone().sub(a).dot(ax), A2 = pp(a), B2 = pp(b), dA = A2.length(), dB = B2.length();
    if (!w.W.length || !w.s) return [a.distanceTo(b), null];
    let rw = Infinity; for (const q of w.W) rw = Math.min(rw, pp(P(q)).length());
    const sv = P(w.s).sub(P(w.o)); sv.addScaledVector(ax, -sv.dot(ax));
    const r = Math.min(rw, 0.95 * dA, 0.95 * dB); if (!(r > 0.002) || sv.lengthSq() < 1e-10) return [a.distanceTo(b), null];
    const e1 = sv.normalize(), e2 = ax.clone().cross(e1);
    const fA = Math.atan2(A2.dot(e2), A2.dot(e1)); let fB = Math.atan2(B2.dot(e2), B2.dot(e1));
    if (ref != null) fB += TAU * Math.round((ref - fB) / TAU);   // the turn of B closest to where it was a step ago
    const raw = Math.abs(fB - fA), arc = raw - Math.acos(r / dA) - Math.acos(r / dB);
    const L2 = arc <= 0 ? A2.distanceTo(B2) : Math.sqrt(dA * dA - r * r) + Math.sqrt(dB * dB - r * r) + r * arc;
    return [Math.sqrt(L2 * L2 + dz * dz), fB];
  };

  const arms = rows.map((r) => {
    // wrapped: arm = -dL/dθ (tendon excursion; shortening as the joint moves + gives +), averaged over the muscle's pieces
    if (r.paths?.length && ang > 1e-6) return r.paths.reduce((s2, w) => { const [l1, f1] = wrapLen(w, M, C, st?.get(w)); if (st && f1 != null) st.set(w, f1); return s2 - (wrapLen(w, M2, C2, f1)[0] - l1) / ang; }, 0) / r.paths.length;
    const P = cen(r.V.length ? r.V : r.A); let D = cen(r.Dn.length ? r.Dn : r.D); if (r.Dn.length && D.distanceTo(P) < 0.015) D = cen(r.D);
    const u = P.clone().sub(D); const len = u.length(); if (len < 0.01) return null; u.multiplyScalar(1 / len);
    return D.clone().sub(C).cross(u).dot(ax);   // + = shortening pulls the movement in the + direction
  });
  const W = labLandmarksFor(p);
  const tip = { '#_humerus': 'wrist', '#_forearm': 'wrist', '#_hand': 'hand', '#_femur': 'ankle', '#_leg': 'ankle', '#_foot': 'toe', ribs: 'head', head: 'nose' }[Ls.seg];
  const tipP = { wrist: () => W[k === 'l' ? 15 : 16], hand: () => W[k === 'l' ? 19 : 20], ankle: () => W[k === 'l' ? 27 : 28], toe: () => W[k === 'l' ? 31 : 32], head: () => W[0], nose: () => W[0] }[tip]();
  return { th, ax, C, arms, W, tip: tipP.clone(), M };
}
function computeLoad(D) {
  const B = biomechState(), mass = B.mass || 70, sex = B.sex || 'M', Ls = D.Ls, k = D.k;
  D.mass = mass;
  D.sweep.forEach((s) => {
    const segs = segments(s.W, sex).filter((g) => Ls.dist.includes(g.name) && (Ls.mid ? true : g.side === k || g.side == null && false));
    let tau = 0; const g = V(0, -G, 0);
    for (const sg of segs) tau += sg.cm.clone().sub(s.C).cross(g.clone().multiplyScalar(sg.mass * mass)).dot(s.ax);
    if (S.load && Ls.load) { const at = Ls.load === 'hand' ? s.W[k === 'l' ? 19 : 20].clone().lerp(s.W[k === 'l' ? 15 : 16], 0.5) : s.W[k === 'l' ? 27 : 28]; tau += at.clone().sub(s.C).cross(g.clone().multiplyScalar(S.load)).dot(s.ax); }
    s.need = -tau;   // muscles must make this moment (N m) about +axis to hold the pose
  });
}
const at = (D, th) => { const f = (th - D.ths[0]) / (D.ths[D.ths.length - 1] - D.ths[0]) * (N - 1); const i = Math.max(0, Math.min(N - 2, Math.floor(f))), w = Math.max(0, Math.min(1, f - i)); return { i, w, lerp: (a, b) => (a == null || b == null ? (w < 0.5 ? a : b) : a + (b - a) * w) }; };
const armAt = (D, r, th) => { const q = at(D, th); return q.lerp(r.arm[q.i], r.arm[q.i + 1]); };
const needAt = (D, th) => { const q = at(D, th); return q.lerp(D.sweep[q.i].need, D.sweep[q.i + 1].need); };

// ------------------------------------------------------------------ start / stop
function start(id, keep) {
  const Ls = LESSONS.find((x) => x.id === id); if (!Ls || !L?.rig) return;
  $('#ml-note').textContent = 'Measuring the muscles that cross this joint…';
  setTimeout(() => {
    const D = build(Ls, S.side); if (!D) { $('#ml-note').textContent = 'That joint is not in this model.'; return; }
    if (L.studio && !L.studio.lesson) L.studio.stop?.();
    labHooks().stopExercise?.(); labHooks().stopDemo?.();
    if (!keep) restoreOwn();
    S.on = Ls; S.D = D; if (!keep) { S.th = defaultTh(Ls); S.chap = 'all'; S.play = true; S.dir = 1; S.t0 = 0; }
    L.studio = { step, stop: () => stop(true), lesson: true };
    const JL = window.__jointLive;
    // the whole body stays in view: no joint close-up (it hides everything outside the joint); the lesson only recolours
    // the muscles that cross the joint, over the normal look
    if (JL && JL.J.on) JL.focus(null);
    // the lab's own landmark dots and name tags would cover the movement: off for the lesson, back on exit
    if (S.prevLabels == null) S.prevLabels = !!L.showLabels; L.showLabels = false;
    L.focus = null; L.focusLook = function lessonBase() { (L.markers || []).forEach((m) => (m.visible = false)); };
    frameBody(D);
    const stage = $('#lab-canvas').parentElement; stage.classList.add('ml-on');
    ['ml-svg', 'ml-tags'].forEach((x) => ($(`#${x}`).style.display = '')); $('#ml-ov').hidden = false; $('#ml-exit').hidden = false;
    document.querySelectorAll('[data-ml]').forEach((b) => b.classList.toggle('on', b.dataset.ml === id));
    paintLook(); drawPath(); S.quiz = null; renderOverlay();
    $('#ml-note').innerHTML = `${D.hidden != null ? D.hidden : D.rows.length} muscle${(D.hidden ?? D.rows.length) === 1 ? '' : 's'} on the model cross this joint (measured in ${D.ms} ms). Body mass ${D.mass} kg (change it in Biomechanics). Segment weights: ${esc(BSP_SOURCE)}.`;
    try { history.replaceState(null, '', `#lab/lesson-${id}${Ls.mid ? '' : '-' + S.side}`); } catch { /* ignore */ }
  }, 30);
}
// camera for a lesson: the whole body, looking along the joint's own axis so the movement plays flat in view
// (from the lesson's side for flexion-type axes, from the front for abduction-type, front-above for a vertical axis)
function frameBody(D) {
  if (!L.camera || !L.controls) return;
  S.prevCam ??= { p: L.camera.position.clone(), t: L.controls.target.clone() };
  const mid = D.sweep[Math.floor(D.sweep.length / 2)], W = mid.W, box = new THREE.Box3();
  D.sweep.forEach((q) => { box.expandByPoint(q.tip); Object.values(q.W).forEach((w) => w && w.isVector3 && box.expandByPoint(w)); });
  const right = W[12].clone().sub(W[11]).setY(0).normalize(), front = V(0, 0, L.atlas?.anchors?.anterior || 1);
  let d = mid.ax.clone();
  if (Math.abs(d.y) > 0.8) d = front.clone().multiplyScalar(1).add(V(0, 0.55, 0));   // turning about a vertical axis
  else {
    d.y = 0; d.normalize();
    if (Math.abs(d.dot(right)) >= Math.abs(d.dot(front))) { if (d.dot(right) * (D.k === 'l' && !D.Ls.mid ? -1 : 1) < 0) d.negate(); }
    else if (d.dot(front) < 0) d.negate();
    d.add(V(0, 0.12, 0));
  }
  d.normalize();
  const c = box.getCenter(V()), sz = box.getSize(V()), el = L.renderer?.domElement, asp = el && el.clientHeight ? el.clientWidth / el.clientHeight : 1.6;
  const fov = (L.camera.fov || 30) * Math.PI / 180, h = Math.max(sz.y, Math.max(sz.x, sz.z) / asp) * 1.12 + 0.15;
  L.controls.target.copy(c); L.camera.position.copy(c.clone().addScaledVector(d, (h / 2) / Math.tan(fov / 2))); L.controls.update();
}
// each recoloured muscle gets its own material back when the lesson changes or ends
function restoreOwn() { for (const [m, mat] of S.own) m.material = mat; S.own.clear(); }
function defaultTh(Ls) { const [a, b] = Ls.range; return a <= 0 && b >= 0 ? Math.round((b) * 0.5) : Math.round((a + b) / 2); }
function stop(fromLab) {
  if (!S.on) return;
  S.on = null; S.D = null; S.play = false;
  if (L.studio?.lesson && !fromLab) L.studio = null; else if (L.studio?.lesson) L.studio = null;
  L.focusLookML = null;
  if (S.prevLabels != null) { L.showLabels = S.prevLabels; S.prevLabels = null; }
  restoreOwn(); L.focusLook = null; labHooks().applyLook?.();
  if (S.prevCam) { L.camera.position.copy(S.prevCam.p); L.controls.target.copy(S.prevCam.t); L.controls.update(); S.prevCam = null; }
  const stage = $('#lab-canvas').parentElement; stage.classList.remove('ml-on');
  ['ml-svg', 'ml-tags'].forEach((x) => ($(`#${x}`).style.display = 'none')); $('#ml-ov').hidden = true; $('#ml-exit').hidden = true;
  if (S.path) { L.scene.remove(S.path); S.path = null; }
  document.querySelectorAll('[data-ml]').forEach((b) => b.classList.remove('on'));
  $('#ml-note').textContent = '';
  if (location.hash.startsWith('#lab/lesson-')) try { history.replaceState(null, '', '#lab'); } catch { /* ignore */ }
}

// ------------------------------------------------------------------ every frame: drive the twin, label it
function step(t) {
  const Ls = S.on; if (!Ls) return;
  if (S.play) {
    const [a, b] = Ls.range, sp = (b - a) / 4;  // whole range in ~4 s
    const dt = S.t0 ? Math.min(0.1, t - S.t0) : 0; S.th += S.dir * sp * dt;
    if (S.th >= b) { S.th = b; S.dir = -1; } if (S.th <= a) { S.th = a; S.dir = 1; }
    const sl = $('#ml-th'); if (sl) sl.value = S.th;
  }
  S.t0 = t;
  labDrive(poseOf(Ls, S.D.k, S.th), t);
}
function frame() {
  if (!S.on || !S.D || !L.M) return;
  L.scene.updateMatrixWorld();
  const role = roleKey(); if (role !== S.lastRole) { S.lastRole = role; paintLook(); }
  tags(); liveNumbers();
}
// muscles that must work now = moment arm with the same sign as the moment needed
function roleKey() { const n = needAt(S.D, S.th); return `${S.chap}:${Math.sign(Math.round(n * 20))}`; }
function roles() {
  const D = S.D, need = needAt(D, S.th), sgn = Math.abs(need) < 0.05 ? 0 : Math.sign(need);
  return D.rows.map((r) => { const a = armAt(D, r, S.th); const mov = a == null ? 0 : Math.sign(a); return { r, a, mov, work: sgn && mov === sgn, force: sgn && mov === sgn && Math.abs(a) > 0.002 ? Math.abs(need / a) : null }; });
}
function paintLook() {
  const JL = window.__jointLive; if (!JL || !S.D) return;
  const mats = (S.mats ||= { ag: new THREE.MeshPhysicalMaterial({ color: 0xff7a2e, emissive: 0xff4d00, emissiveIntensity: 0.55, roughness: 0.4, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    an: new THREE.MeshPhysicalMaterial({ color: 0x3aa8ff, emissive: 0x0a4a9a, emissiveIntensity: 0.45, roughness: 0.45, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    dim: new THREE.MeshPhysicalMaterial({ color: 0x9a6a66, roughness: 0.6, transparent: true, opacity: 0.25, side: THREE.DoubleSide }) });
  const R = roles(), mov = new Map(); R.forEach((x) => x.r.meshes.forEach((m) => mov.set(m, x)));
  const base = L.focusLook;
  if (!base) return;
  const wrap = () => {
    base.__orig ? base.__orig() : base();
    for (const [m, x] of mov) {
      m.visible = true; if (!S.own.has(m)) S.own.set(m, m.material);
      const own = S.own.get(m);
      const show = S.chap === 'ag' ? x.mov > 0 : S.chap === 'an' ? x.mov < 0 : true;
      m.material = !show ? mats.dim : S.chap === 'all' || S.chap === 'path' || S.chap === 'quiz' ? (x.work ? mats.ag : own) : S.chap === 'force' ? (x.work ? mats.ag : mats.dim) : x.mov > 0 ? mats.ag : mats.an;
    }
  };
  wrap.__orig = base.__orig || base;
  L.focusLook = wrap; labHooks().applyLook();
}
const proj = (v) => { const r = L.renderer.domElement.getBoundingClientRect(), p = v.clone().project(L.camera); return { x: ((p.x + 1) / 2) * r.width, y: ((1 - p.y) / 2) * r.height, ok: p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15, W: r.width, H: r.height }; };
function tags() {
  const D = S.D, Ls = S.on, box = $('#ml-tags'), svg = $('#ml-svg');
  const J0 = L.rig.J[key(Ls.J, D.k)] || L.rig.LM[key(Ls.J, D.k)], C = J0.p.clone().applyMatrix4(L.M.get(J0.seg) || new THREE.Matrix4());
  const pc = proj(C), R = roles();
  const want = S.chap === 'ag' ? R.filter((x) => x.mov > 0) : S.chap === 'an' ? R.filter((x) => x.mov < 0) : S.chap === 'force' ? R.filter((x) => x.work) : R;
  const list = want.filter((x) => x.a != null).sort((a, b) => Math.abs(b.a) - Math.abs(a.a)).slice(0, 7);
  const items = list.map((x) => { const r = x.r, cen = (arr) => { const v = V(); arr.forEach(([a, b, c, s]) => v.add(V(a, b, c).applyMatrix4(L.M.get(s)))); return v.multiplyScalar(1 / arr.length); }; const mid = cen(r.D).lerp(cen(r.A), 0.35); return { x, p: proj(mid) }; }).filter((o) => o.p.ok);
  // two columns either side of the joint, stacked without overlap
  const colL = [], colR = [], h = 22; items.forEach((o) => (o.p.x < pc.x ? colL : colR).push(o));
  const out = [];
  for (const [col, side] of [[colL, 'L'], [colR, 'R']]) { col.sort((a, b) => a.p.y - b.p.y); let y = Math.max(60, pc.y - (col.length * h) / 2); col.forEach((o) => { out.push({ ...o, side, ly: y }); y += h; }); }
  const sig = out.map((o) => o.x.r.name).join('|') + S.chap;   // in on-screen order: a name never shows another muscle's number
  if (box.dataset.k !== sig) {
    box.dataset.k = sig;
    box.innerHTML = `<span class="ml-ang" id="ml-ang"></span>${out.map((o, i) => `<span class="ml-tag ${o.x.mov > 0 ? 'ag' : 'an'}${o.x.work ? ' work' : ''}" data-ti="${i}"><b>${esc(o.x.r.name)}</b> <em></em></span>`).join('')}`;
  }
  const W = pc.W, gx = { L: Math.max(10, pc.x - W * 0.26), R: Math.min(W - 10, pc.x + W * 0.26) };
  box.querySelectorAll('[data-ti]').forEach((s) => { const o = out[+s.dataset.ti]; if (!o) { s.style.display = 'none'; return; } s.style.display = ''; const w = s.offsetWidth; o.lx = o.side === 'L' ? Math.max(4, gx.L - w) : Math.min(W - w - 4, gx.R); s.style.transform = `translate(${o.lx}px,${o.ly - 10}px)`; s.querySelector('em').textContent = `${o.x.a >= 0 ? '+' : '−'}${Math.abs(o.x.a * 1000).toFixed(1)} mm${o.x.force ? ` · ${Math.round(o.x.force)} N alone` : ''}`; });
  const ang = $('#ml-ang'); if (ang && pc.ok) { ang.textContent = `${Ls.name.split(' ')[0]} ${S.th.toFixed(1)}°`; ang.style.transform = `translate(${pc.x + 14}px,${pc.y - 34}px)`; }
  svg.setAttribute('viewBox', `0 0 ${W} ${pc.H}`);
  svg.innerHTML = (pc.ok ? `<circle cx="${pc.x}" cy="${pc.y}" r="6" class="ml-jc"/>` : '') + out.map((o) => { const ex = o.side === 'L' ? (o.lx ?? gx.L) + (box.querySelector(`[data-ti="${out.indexOf(o)}"]`)?.offsetWidth || 0) + 2 : (o.lx ?? gx.R) - 2; return `<path d="M${o.p.x},${o.p.y} L${ex},${o.ly}" class="ml-ln ${o.x.mov > 0 ? 'ag' : 'an'}"/><circle cx="${o.p.x}" cy="${o.p.y}" r="2.8" class="ml-dot ${o.x.mov > 0 ? 'ag' : 'an'}"/>`; }).join('');
}

// ------------------------------------------------------------------ overlay: chapters, charts, scrubber
function renderOverlay() {
  const Ls = S.on, D = S.D, ov = $('#ml-ov'); if (!Ls) return;
  const norm = Ls.norm && NORMS?.[Ls.norm]?.[0];
  ov.innerHTML = `<div class="ml-top"><b>${esc(Ls.name)}</b>${Ls.mid ? '' : ` <small>${D.k0 === 'l' ? 'left' : 'right'}</small>`}
      <nav class="ml-chaps">${CHAPTERS.map(([k, l], i) => `<button data-chap="${k}" class="${S.chap === k ? 'on' : ''}"><i>0${i + 1}</i>${l}</button>`).join('')}</nav></div>
    <div class="ml-body"><div class="ml-charts"><div class="ml-ch"><span>Joint moment needed <small>N·m · + = toward ${esc(Ls.pos)}</small></span><canvas id="ml-c1" width="520" height="120"></canvas></div>
      <div class="ml-ch"><span>Moment arm of each muscle <small>mm · + = pulls toward ${esc(Ls.pos)}</small></span><canvas id="ml-c2" width="520" height="120"></canvas></div></div>
      <div class="ml-side" id="ml-side"></div></div>
    <div class="ml-scrub"><button class="ghost-btn" id="ml-play">${S.play ? '⏸' : '▶'}</button><span class="mono">${Ls.range[0]}°</span><input type="range" id="ml-th" min="${Ls.range[0]}" max="${Ls.range[1]}" step="0.5" value="${S.th}"><span class="mono">${Ls.range[1]}°</span><b class="mono" id="ml-thv"></b></div>
    <p class="ml-fine">${norm ? `Range: quoted normal ${norm.neg ? `${rg(norm.neg)} ${esc(Ls.neg)}, ` : ''}${rg(norm.pos)} ${esc(Ls.pos)} (${esc(norm.src)}, ${esc(norm.lic)}); lesson sweep ${Ls.range[0]}° to ${Ls.range[1]}°.` : `Lesson sweep ${Ls.range[0]}° to ${Ls.range[1]}°: a teaching range, no normal range is quoted for this movement here.`}${Ls.mid ? ' Straight-line muscles on a teaching model' : ' Limb muscles wrap round the joint (obstacle-set wrap, Garner &amp; Pandy 2000; moment arm from tendon excursion, An et al. 1984) on a teaching model'}; open chain, quasi-static.${Ls.forearmUp ? ' Forearm held horizontal, palm up.' : ''}</p>`;
  ov.querySelectorAll('[data-chap]').forEach((b) => (b.onclick = () => { S.chap = b.dataset.chap; S.lastRole = null; ov.querySelectorAll('[data-chap]').forEach((x) => x.classList.toggle('on', x === b)); if (S.path) S.path.visible = S.chap === 'path' || S.chap === 'all'; sideText(); paintLook(); }));
  $('#ml-th').oninput = (e) => { S.th = +e.target.value; S.play = false; $('#ml-play').textContent = '▶'; };
  $('#ml-play').onclick = () => { S.play = !S.play; S.t0 = 0; $('#ml-play').textContent = S.play ? '⏸' : '▶'; };
  drawAll();
}
function drawAll() { drawCharts(); sideText(); }
function liveNumbers() {
  const v = $('#ml-thv'); if (v) v.textContent = `${S.th.toFixed(1)}°`;
  if (!S._lt || performance.now() - S._lt > 120) { S._lt = performance.now(); drawCharts(); if (S.chap !== 'quiz') sideText(); }
}
function chart(cv, series, unit, th, D) {
  if (!cv) return; const g = cv.getContext('2d'), Wd = cv.width, H = cv.height; g.clearRect(0, 0, Wd, H);
  const vals = series.flatMap((s) => s.v.filter((x) => x != null)); let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); if (hi - lo < 1e-6) hi = lo + 1;
  const x = (t) => 34 + ((t - D.ths[0]) / (D.ths[N - 1] - D.ths[0])) * (Wd - 44), y = (v) => H - 16 - ((v - lo) / (hi - lo)) * (H - 26);
  g.font = '11px system-ui'; g.fillStyle = 'rgba(255,255,255,.55)'; g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(34, y(0)); g.lineTo(Wd - 10, y(0)); g.stroke(); g.fillText('0', 4, y(0) + 4); g.fillText(`${hi.toFixed(hi < 10 ? 1 : 0)}`, 4, 12); g.fillText(`${lo.toFixed(Math.abs(lo) < 10 ? 1 : 0)}`, 4, H - 16);
  g.fillText(`${D.ths[0]}°`, 34, H - 3); g.fillText(`${D.ths[N - 1]}°`, Wd - 34, H - 3);
  series.forEach((s) => { g.strokeStyle = s.c; g.lineWidth = s.w || 2; g.beginPath(); let st = false; s.v.forEach((v, i) => { if (v == null) { st = false; return; } const X = x(D.ths[i]), Y = y(v); if (!st) { g.moveTo(X, Y); st = true; } else g.lineTo(X, Y); }); g.stroke(); });
  g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(x(th), 4); g.lineTo(x(th), H - 14); g.stroke(); g.setLineDash([]);
  void unit;
}
function drawCharts() {
  const D = S.D; if (!D) return;
  chart($('#ml-c1'), [{ v: D.sweep.map((s) => s.need), c: '#ffd166', w: 3 }], 'Nm', S.th, D);
  const top = D.rows.slice(0, 8);
  chart($('#ml-c2'), top.map((r) => ({ v: r.arm.map((a) => (a == null ? null : a * 1000)), c: (r.mean > 0 ? AG : AN), w: 1.6 })), 'mm', S.th, D);
}
function sideText() {
  const D = S.D, Ls = S.on, el = $('#ml-side'); if (!el || !D) return;
  if (S.chap === 'quiz') return quizUI(el);
  if (Ls.noArms) { el.innerHTML = `<p class="ml-need"><b class="mono">${Math.abs(needAt(D, S.th)).toFixed(1)} N·m</b> from gravity at ${S.th.toFixed(0)}°.</p><p class="ml-fine">${D.hidden} muscles cross here on the model, but ${esc(Ls.name.toLowerCase())} comes from the slant of their fibres, which a single straight line per muscle cannot represent, so no muscle numbers are shown for this movement. The structures are still shown and named in 3D.</p>`; return; }
  const need = needAt(D, S.th), R = roles(), work = R.filter((x) => x.work).sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
  const dirWord = need > 0.05 ? Ls.pos : need < -0.05 ? Ls.neg : null;
  const peak = D.sweep.reduce((a, s) => (Math.abs(s.need) > Math.abs(a.need) ? s : a), D.sweep[0]);
  const rowsOf = (xs) => xs.slice(0, 8).map((x) => `<li class="${x.mov > 0 ? 'ag' : 'an'}"><b>${esc(x.r.name)}</b><span>${x.a == null ? '—' : `${x.a >= 0 ? '+' : '−'}${Math.abs(x.a * 1000).toFixed(1)} mm`}</span>${x.force ? `<em>${Math.round(x.force)} N</em>` : '<em></em>'}</li>`).join('');
  const head = `<p class="ml-need"><b class="mono">${Math.abs(need).toFixed(1)} N·m</b> ${dirWord ? `needed toward <b>${esc(dirWord)}</b> to hold ${S.th.toFixed(0)}°` : 'gravity barely loads this angle'}${S.load && Ls.load ? ` (with ${S.load} kg ${Ls.load === 'hand' ? 'in the hand' : 'at the ankle'})` : ''}. Peak in the range ${Math.abs(peak.need).toFixed(1)} N·m at ${peak.th.toFixed(0)}°.</p>`;
  let body = '';
  if (S.chap === 'ag') body = `<ul class="ml-list">${rowsOf(R.filter((x) => x.mov > 0).sort((a, b) => b.a - a.a))}</ul><p class="ml-fine">Positive moment arm at this angle: shortening pulls the joint toward ${esc(Ls.pos)}.</p>`;
  else if (S.chap === 'an') body = `<ul class="ml-list">${rowsOf(R.filter((x) => x.mov < 0).sort((a, b) => a.a - b.a))}</ul><p class="ml-fine">Negative moment arm: shortening pulls toward ${esc(Ls.neg)}; they lengthen as this movement goes on.</p>`;
  else if (S.chap === 'force') body = `${work.length ? `<ul class="ml-list">${rowsOf(work)}</ul><p class="ml-fine">N = force each muscle would need if it held the joint alone (moment ÷ moment arm). Longer arm, less force. Real muscles share the load by size and activation, not estimated here.</p>` : '<p class="ml-fine">No muscle has to hold against gravity at this angle.</p>'}`;
  else if (S.chap === 'path') body = '<p class="ml-fine">The dashed line in 3D is the path of the moving end (hand, foot or head) over the whole range.</p>';
  else body = `<ul class="ml-list">${rowsOf(R.sort((a, b) => Math.abs(b.a ?? 0) - Math.abs(a.a ?? 0)))}</ul><p class="ml-fine"><span class="ml-k ag"></span> pulls toward ${esc(Ls.pos)} · <span class="ml-k an"></span> toward ${esc(Ls.neg)} · glowing = working against gravity now. ${D.rows.length} crossing muscles in all.</p>`;
  el.innerHTML = head + body;
}
function drawPath() {
  if (S.path) { L.scene.remove(S.path); S.path = null; }
  const D = S.D; if (!D) return;
  // the twin is grounded each frame; offset the path to the current ground by matching the joint centre
  const pts = D.sweep.map((s) => s.tip);
  const geo = new THREE.BufferGeometry().setFromPoints(pts), line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.02, gapSize: 0.012, depthTest: false, transparent: true }));
  line.computeLineDistances(); line.renderOrder = 997; line.userData.mlPath = true; S.path = line; L.scene.add(line);
  line.onBeforeRender = () => { const s0 = D.sweep[0], J0 = L.rig.J[key(D.Ls.J, D.k)] || L.rig.LM[key(D.Ls.J, D.k)]; const now = J0.p.clone().applyMatrix4(L.M.get(J0.seg)); const off = now.sub(s0.C); line.position.copy(off); line.updateMatrixWorld(); };
}

// ------------------------------------------------------------------ quick check: questions computed from the lesson's own numbers
function makeQuiz() {
  const D = S.D, Ls = S.on, qs = [], pick = (arr, n) => arr.slice().sort(() => Math.random() - 0.5).slice(0, n);
  const mid = D.ths[Math.floor(N / 2)], im = Math.floor(N / 2);
  const ag = D.rows.filter((r) => r.arm[im] != null && r.arm[im] > 0).sort((a, b) => b.arm[im] - a.arm[im]);
  if (ag.length >= 2) { const others = pick(D.rows.filter((r) => r !== ag[0]), 3); qs.push({ q: `At ${mid.toFixed(0)}°, which muscle on the model has the longest moment arm toward ${Ls.pos}?`, opts: pick([ag[0], ...others], 4).map((r) => r.name), a: ag[0].name, why: `${ag[0].name}: ${(ag[0].arm[im] * 1000).toFixed(1)} mm${ag[1] ? `; next ${ag[1].name} ${(ag[1].arm[im] * 1000).toFixed(1)} mm` : ''}.` }); }
  const pk = D.sweep.reduce((a, s) => (Math.abs(s.need) > Math.abs(a.need) ? s : a), D.sweep[0]);
  const third = (th) => { const f = (th - D.ths[0]) / (D.ths[N - 1] - D.ths[0]); return f < 1 / 3 ? 'Near the start' : f < 2 / 3 ? 'In the middle' : 'Near the end'; };
  if (Math.abs(pk.need) > 0.2) qs.push({ q: `Where in the range does gravity load the joint most${S.load && Ls.load ? ` (with ${S.load} kg)` : ''}?`, opts: ['Near the start', 'In the middle', 'Near the end'], a: third(pk.th), why: `Peak ${Math.abs(pk.need).toFixed(1)} N·m at ${pk.th.toFixed(0)}° (range ${D.ths[0]}° to ${D.ths[N - 1]}°).` });
  const th = D.ths[Math.round((N - 1) * 0.75)], need = needAt(D, th);
  if (Math.abs(need) > 0.2) qs.push({ q: `Holding ${th.toFixed(0)}°, which side has to work against gravity?`, opts: [`The muscles that pull toward ${Ls.pos}`, `The muscles that pull toward ${Ls.neg}`], a: need > 0 ? `The muscles that pull toward ${Ls.pos}` : `The muscles that pull toward ${Ls.neg}`, why: `Moment needed ${need.toFixed(1)} N·m (+ = toward ${Ls.pos}).${need < 0 ? ' Lowering into this movement is controlled by the opposite side, lengthening.' : ''}` });
  return { qs, i: 0, score: 0, done: false, picked: null };
}
function quizUI(el) {
  const Q = (S.quiz ||= makeQuiz());
  if (!Q.qs.length) { el.innerHTML = '<p class="ml-fine">Not enough measured on this movement to ask a question.</p>'; return; }
  if (Q.i >= Q.qs.length) { el.innerHTML = `<p class="ml-need"><b>${Q.score}/${Q.qs.length}</b> correct.</p><button class="ghost-btn" id="ml-qr">Again</button>`; $('#ml-qr').onclick = () => { S.quiz = null; sideText(); }; return; }
  const q = Q.qs[Q.i];
  el.innerHTML = `<p class="ml-q"><small>Question ${Q.i + 1} of ${Q.qs.length}</small><br>${esc(q.q)}</p><div class="ml-opts">${q.opts.map((o) => `<button class="ml-opt ${Q.picked ? (o === q.a ? 'ok' : o === Q.picked ? 'no' : '') : ''}" data-o="${esc(o)}" ${Q.picked ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
    ${Q.picked ? `<p class="ml-fine">${Q.picked === q.a ? 'Correct.' : `Answer: ${esc(q.a)}.`} ${esc(q.why)}</p><button class="ghost-btn" id="ml-qn">Next</button>` : ''}`;
  el.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => { Q.picked = b.dataset.o; if (Q.picked === q.a) Q.score++; quizUI(el); }));
  $('#ml-qn')?.addEventListener('click', () => { Q.i++; Q.picked = null; quizUI(el); });
}

// ------------------------------------------------------------------ find a muscle: every lesson it crosses, its role and arm
function fillMuscleList() {
  const fill = () => { if (!L?.atlas) return setTimeout(fill, 1500); const names = [...new Set(L.atlas.parts.map((x) => x.part).filter((p) => p.layer === 'muscles').map((p) => prettyName(p.name).replace(/ of (hand|foot)$/, '')))].sort(); $('#ml-ql').innerHTML = names.slice(0, 2000).map((n) => `<option value="${esc(n)}">`).join(''); };
  fill();
}
function findMuscle(q) {
  const el = $('#ml-found'); q = (q || '').trim().toLowerCase(); if (!q || !L?.rig) return;
  el.textContent = 'Measuring every movement…';
  setTimeout(() => {
    const hits = [];
    for (const Ls of LESSONS) {
      const D = build(Ls, S.side); if (!D) continue;
      D.rows.filter((r) => r.name.toLowerCase().includes(q)).forEach((r) => { const v = r.arm.filter((x) => x != null); hits.push({ Ls, r, lo: Math.min(...v), hi: Math.max(...v) }); });
    }
    el.innerHTML = hits.length ? `<ul class="ml-hits">${hits.map((h) => `<li><a href="#" data-mlgo="${h.Ls.id}">${esc(h.Ls.name)}</a> · <b>${esc(h.r.name)}</b> moment arm ${(h.lo * 1000).toFixed(1)} to ${(h.hi * 1000).toFixed(1)} mm <span class="${h.r.mean > 0 ? 'ag' : 'an'}">(${h.r.mean > 0 ? 'mostly ' + esc(h.Ls.pos) : 'mostly ' + esc(h.Ls.neg)})</span></li>`).join('')}</ul><p class="fine muted">Straight-line moment arms on the model across each lesson's sweep, ${S.side === 'l' ? 'left' : 'right'} side.</p>` : `No muscle matching “${esc(q)}” crosses a lesson joint on the model.`;
    el.querySelectorAll('[data-mlgo]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); start(a.dataset.mlgo); }));
  }, 30);
}
