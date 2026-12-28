// Motion Lab → Biomechanics Studio 4D.
// Frame-based clips of the skeleton twin you can stop, draw on, edit and save:
//  - pose every joint with sliders, pick joints by clicking the bones, lock one or many joints (bone-to-bone) or
//    isolate them so only the chosen joints move;
//  - keyframe timeline (play / pause / step / scrub / speed / loop), add, update and delete keyframes;
//  - drawing on the 3D model: force arrows, oblique arrows with their horizontal + vertical parts, rotation (moment)
//    arrows, points, text, lever arms with torque, angles; anchored to the bone so they move with it;
//  - "auto" forces from the Biomechanics panel (inverse dynamics, js/biomech.js), and a button that turns them into
//    editable arrows;
//  - floor size / colour / grid, objects (box, ball, cylinder, step, wall, cone, bar) you can add, move, resize and
//    wrap with a box or sphere outline; base of support drawn under the feet;
//  - clips saved in this browser, exported / imported as JSON, recorded to a .webm video, snapshots to PNG;
//  - "From stationary to dynamic": steps whose every sentence is quoted from open textbooks
//    (data /rt/biomech/explain.json, tools/biomech_explain_build.py), each with a "Show me" clip.
// The built-in clips are illustrative keyframes (schematic joint angles), not measured motion. Forces shown 'auto'
// are estimates from the rig and population segment parameters, not force plates or EMG.

import * as THREE from 'three';
import { labState, labDrive, onLabFrame, onLabRender, biomechState, labApplyLook } from './motion_lab.js';
import { posedPoint } from './rig.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = 9.81;
const STORE = 'bs-clips-v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = (o) => JSON.parse(JSON.stringify(o));
const f = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(d));

// ---------------------------------------------------------------- joints of the pose model (motion_lab commanded())
const SIDE = { l: 'Left', r: 'Right' };
function jointsDef() {
  const J = [
    { id: 'pelvis', label: 'Whole body (pelvis on the floor)', group: 'Body', J: 'pelvis', keys: [['pelvisRot', 'Turn', -360, 360], ['pelvisObl', 'Side tilt', -20, 20]], prox: [], dist: ['pelvis'] },
    { id: 'trunk', label: 'Trunk (pelvis ↔ rib cage)', group: 'Body', J: 'v_L5', keys: [['trunkFlex', 'Bend forward (+) / back (−)', -30, 90], ['trunkSide', 'Side bend', -35, 35], ['trunkRot', 'Rotate', -45, 45]], prox: ['pelvis'], dist: ['ribs', '/^v_[TL]/'] },
    { id: 'neck', label: 'Neck (rib cage ↔ head)', group: 'Body', J: 'v_C1', keys: [['neckFlex', 'Nod forward (+) / back (−)', -60, 60], ['neckSide', 'Tilt', -45, 45], ['neckRot', 'Turn', -80, 80]], prox: ['ribs'], dist: ['head', '/^v_C/'] },
  ];
  for (const k of ['l', 'r']) {
    const S = SIDE[k];
    J.push(
      { id: `${k}_shoulder`, label: `${S} shoulder (rib cage ↔ humerus)`, group: S, J: `${k}_shoulder`, keys: [[`${k}ShFlex`, 'Raise forward (+) / back (−)', -60, 180], [`${k}ShAbd`, 'Raise out to the side', -20, 180]], prox: ['ribs', `${k}_girdle`, `${k}_scapula`], dist: [`${k}_humerus`] },
      { id: `${k}_elbow`, label: `${S} elbow (humerus ↔ forearm)`, group: S, J: `${k}_elbow`, keys: [[`${k}Elbow`, 'Bend', 0, 150]], prox: [`${k}_humerus`], dist: [`${k}_forearm`, `${k}_radius`, `${k}_hand`] },
      { id: `${k}_hip`, label: `${S} hip (pelvis ↔ femur)`, group: S, J: `${k}_hip`, keys: [[`${k}HipFlex`, 'Lift forward (+) / back (−)', -30, 130], [`${k}HipAbd`, 'Out to the side', -30, 50]], prox: ['pelvis'], dist: [`${k}_femur`] },
      { id: `${k}_knee`, label: `${S} knee (femur ↔ tibia)`, group: S, J: `${k}_knee`, keys: [[`${k}Knee`, 'Bend', 0, 150]], prox: [`${k}_femur`], dist: [`${k}_leg`, `${k}_patella`] },
      { id: `${k}_ankle`, label: `${S} ankle (tibia ↔ foot)`, group: S, J: `${k}_ankle`, keys: [[`${k}Ankle`, 'Toes up (+) / down (−)', -50, 30]], prox: [`${k}_leg`], dist: [`${k}_foot`] },
    );
  }
  return J;
}
const JOINTS = jointsDef();
const JBY = Object.fromEntries(JOINTS.map((j) => [j.id, j]));
const KEY2J = Object.fromEntries(JOINTS.flatMap((j) => j.keys.map(([k]) => [k, j.id])));
const LIMBS = { 'Left arm': ['l_shoulder', 'l_elbow'], 'Right arm': ['r_shoulder', 'r_elbow'], 'Left leg': ['l_hip', 'l_knee', 'l_ankle'], 'Right leg': ['r_hip', 'r_knee', 'r_ankle'], 'Spine & neck': ['trunk', 'neck'] };
function segJoint(seg) {
  if (/^v_C|^head$/.test(seg)) return 'neck';
  if (/^v_[TL]|^ribs$/.test(seg)) return 'trunk';
  if (seg === 'pelvis') return 'pelvis';
  const m = seg.match(/^([lr])_(girdle|humerus|forearm|hand|femur|leg|foot)$/); if (!m) return null;
  return `${m[1]}_${{ girdle: 'shoulder', humerus: 'shoulder', forearm: 'elbow', hand: 'elbow', femur: 'hip', leg: 'knee', foot: 'ankle' }[m[2]]}`;
}
function segsOf(list) {
  const all = [...labState().rig.segs.keys()];
  return list.flatMap((s) => (s.startsWith('/') ? all.filter((k) => new RegExp(s.slice(1, -1)).test(k)) : [s]));
}

// ---------------------------------------------------------------- built-in clips (illustrative keyframes)
const b = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [[`l${k}`, v], [`r${k}`, v]]));
const L_ = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`l${k}`, v]));
const R_ = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`r${k}`, v]));
const SQ = { ...b({ HipFlex: 85, Knee: 120, Ankle: 35 }), trunkFlex: 40 };
const GAIT_A = { ...R_({ HipFlex: 25, Knee: 5, Ankle: 0 }), ...L_({ HipFlex: -10, Knee: 35, Ankle: -15 }), lShFlex: 20, rShFlex: -15, pelvisRot: 5 };
const GAIT_B = { ...R_({ HipFlex: 5, Knee: 15, Ankle: 5 }), ...L_({ HipFlex: 25, Knee: 60, Ankle: 5 }) };
const mirror = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k.startsWith('l') ? `r${k.slice(1)}` : k.startsWith('r') ? `l${k.slice(1)}` : k, k === 'pelvisRot' ? -v : v]));
const A = (type, o) => ({ id: uid(), type, color: { force: '#39ff6a', oblique: '#ffd166', rot: '#ff8a1f', point: '#ffffff', text: '#ffffff', lever: '#b388ff', angle: '#4cc9f0' }[type], ...o });
const PRESETS = [
  { id: 'stance', name: 'Quiet standing (static)', desc: 'Nothing moves: body weight down, the floor pushes back up. Stationary starting point.',
    frames: [{ t: 0, p: {} }, { t: 3, p: {} }],
    ann: [A('force', { at: { com: 1 }, dirB: [0, -1, 0], bw: 1, label: 'Body weight (mg)', k: 'all' }),
      A('force', { at: { foot: 'l' }, dirB: [0, 1, 0], bw: 0.5, label: 'Ground reaction L', k: 'all' }), A('force', { at: { foot: 'r' }, dirB: [0, 1, 0], bw: 0.5, label: 'Ground reaction R', k: 'all' })] },
  { id: 'elbow_hold', name: 'Holding a load at the elbow', desc: 'A 2 kg ball in the hand: the forearm is a lever, the elbow the pivot.',
    frames: [{ t: 0, p: {} }, { t: 1.5, p: { lElbow: 90 } }, { t: 3, p: { lElbow: 90 } }, { t: 4.5, p: {} }],
    objects: [{ id: 'ball2', type: 'ball', size: [0.11, 0.11, 0.11], color: '#4cc9f0', mass: 2, follow: { J: 'l_wrist' } }], arrowScale: 6,
    ann: [A('force', { id: 'load', at: { J: 'l_wrist' }, dirB: [0, -1, 0], N: 19.62, label: 'Load 2 kg × 9.81 = 19.62 N', k: 'all' }),
      A('rot', { at: { J: 'l_elbow' }, axisB: 'left', sweep: 120, label: 'Elbow flexor moment (holds the forearm up)', k: 1 }),
      A('lever', { at: { J: 'l_elbow' }, force: 'load', label: '', k: 1 })] },
  { id: 'squat', name: 'Squat (down, hold, up)', desc: 'Down = knee and hip extensors lengthen under load; hold = isometric; up = they shorten.',
    frames: [{ t: 0, p: {} }, { t: 1.6, p: SQ, note: 'going down' }, { t: 2.4, p: SQ, note: 'bottom hold' }, { t: 4, p: {}, note: 'coming up' }],
    ann: [A('force', { id: 'grfL', at: { foot: 'l' }, dirB: [0, 1, 0], bw: 0.5, label: 'Ground reaction L', k: 2 }), A('force', { at: { foot: 'r' }, dirB: [0, 1, 0], bw: 0.5, label: 'Ground reaction R', k: 2 }),
      A('lever', { at: { J: 'l_knee' }, force: 'grfL', k: 2 }), A('rot', { at: { J: 'l_knee' }, axisB: 'left', sweep: -110, label: 'Knee extensor moment', k: 2 }),
      A('text', { at: { J: 'l_knee' }, label: 'Eccentric: quadriceps lengthen', k: 1 }), A('text', { at: { J: 'l_knee' }, label: 'Concentric: quadriceps shorten', k: 3 })] },
  { id: 'lunge', name: 'Forward lunge', desc: 'The front-foot push is oblique: an upward part and a horizontal (friction) part.',
    frames: [{ t: 0, p: {} }, { t: 1.6, p: { ...L_({ HipFlex: 80, Knee: 95, Ankle: 20 }), ...R_({ HipFlex: -20, Knee: 75, Ankle: 0 }) }, note: 'bottom: back toes on the floor' }, { t: 3.2, p: {} }],
    ann: [A('oblique', { at: { foot: 'l' }, dirB: [0, 0.94, -0.34], bw: 0.6, comps: true, label: 'Ground reaction (oblique)', k: 1 })] },
  { id: 'single_leg', name: 'Single-leg balance', desc: 'Base of support shrinks to one foot: the centre of mass must stay above it.',
    frames: [{ t: 0, p: {} }, { t: 1.2, p: { lHipFlex: 90, lKnee: 90, pelvisObl: 5 } }, { t: 3.4, p: { lHipFlex: 90, lKnee: 90, pelvisObl: 5 } }, { t: 4.6, p: {} }],
    ann: [A('force', { at: { com: 1 }, dirB: [0, -1, 0], bw: 1, label: 'Body weight', k: 'all' }), A('force', { at: { foot: 'r' }, dirB: [0, 1, 0], bw: 1, label: 'Ground reaction (one foot)', k: 1 })] },
  { id: 'walk', name: 'Walking in place (schematic gait)', desc: 'Four key positions of a step cycle on a treadmill (no forward travel). Schematic angles.',
    frames: [{ t: 0, p: GAIT_A, note: 'right heel strike' }, { t: 0.35, p: GAIT_B, note: 'right mid-stance' }, { t: 0.65, p: mirror(GAIT_A), note: 'left heel strike' }, { t: 1.0, p: mirror(GAIT_B), note: 'left mid-stance' }, { t: 1.3, p: GAIT_A }],
    loop: true, ann: [A('oblique', { at: { foot: 'r' }, dirB: [0, 0.95, -0.3], bw: 1, comps: true, label: 'Braking at heel strike', k: 0 })] },
  { id: 'jump', name: 'Countermovement jump & landing', desc: 'Dip, push, flight, land. Turn on "include acceleration" to see force rise above body weight.',
    frames: [{ t: 0, p: {} }, { t: 0.6, p: { ...b({ HipFlex: 60, Knee: 90, Ankle: 30, ShFlex: -40 }), trunkFlex: 35 }, note: 'dip' },
      { t: 0.9, p: { ...b({ HipFlex: 5, Knee: 10, Ankle: -30, ShFlex: 150 }) }, note: 'push-off' }, { t: 1.15, p: { ...b({ Ankle: -30, ShFlex: 160 }) }, lift: 25, note: 'flight' },
      { t: 1.45, p: { ...b({ HipFlex: 50, Knee: 70, Ankle: 25, ShFlex: 40 }), trunkFlex: 25 }, note: 'landing' }, { t: 2.3, p: {} }],
    ann: [A('force', { at: { foot: 'l' }, dirB: [0, 1, 0], bw: 1.2, label: 'Ground on foot (up)', k: 2 }), A('force', { at: { foot: 'r' }, dirB: [0, -1, 0], bw: 0.6, color: '#ff5d8f', label: 'Foot on ground (down): equal and opposite', k: 2 }),
      A('force', { at: { foot: 'l' }, dirB: [0, 1, 0], bw: 1.5, label: 'Landing force', k: 4 }), A('text', { at: { J: 'l_knee' }, label: 'Knees bend: force spread over a longer time', k: 4 })] },
  { id: 'spin', name: 'Turning: arms out → arms in', desc: 'The body turns about a vertical axis while the arms come in.',
    frames: [{ t: 0, p: b({ ShAbd: 90 }) }, { t: 1.2, p: { ...b({ ShAbd: 10 }), pelvisRot: 180 } }, { t: 2.4, p: { ...b({ ShAbd: 10 }), pelvisRot: 360 } }],
    ann: [A('rot', { at: { J: 'pelvis' }, axisB: 'up', sweep: 300, label: 'Spin about the vertical axis', k: 'all', r: 0.32 })] },
  { id: 'overhead', name: 'Overhead reach', desc: 'Both shoulders flex to overhead: watch the moment arm of the arm weight shrink at the top.',
    frames: [{ t: 0, p: {} }, { t: 1.4, p: b({ ShFlex: 90 }) }, { t: 2.6, p: b({ ShFlex: 170 }) }, { t: 4, p: {} }],
    ann: [A('rot', { at: { J: 'l_shoulder' }, axisB: 'left', sweep: 120, label: 'Shoulder flexor moment', k: 1 })] },
  { id: 'hinge', name: 'Hip hinge to pick up a box', desc: 'Trunk tips forward over the hips; the box sits in front on the floor.',
    frames: [{ t: 0, p: {} }, { t: 1.6, p: { ...b({ HipFlex: -5, Knee: 20, Ankle: 15 }), trunkFlex: 85 } }, { t: 3.2, p: {} }],
    objects: [{ id: 'box1', type: 'box', pos: [0, 0.42], size: [0.4, 0.28, 0.3], color: '#ffb703', mass: 10 }],
    ann: [A('force', { at: { com: 1 }, dirB: [0, -1, 0], bw: 1, label: 'Body weight', k: 'all' }), A('rot', { at: { J: 'v_L5' }, axisB: 'left', sweep: -100, label: 'Low-back extensor moment', k: 1 })] },
].map((c) => ({ dur: c.frames[c.frames.length - 1].t, objects: [], floor: { r: 0.9, color: '#0b1a30', grid: true, opacity: 0.75 }, builtin: true, ...c }));

// ---------------------------------------------------------------- state
const S = {
  on: false, clip: null, t: 0, playing: false, speed: 1, loop: true, simT: 0, lastNow: null, dirty: true,
  pose: {}, sel: new Set(), multi: true, locks: new Map(), isolate: false, isoBase: {},
  tool: 'orbit', annSel: null, objSel: null, auto: false, bos: true, wraps: [], drag: null, pend: [],
  rec: null, videos: [], undo: [], explain: null, labels: [],
};
let L = null, root = null, annGroup = null, objGroup = null, bosGroup = null, wrapGroup = null;

export async function initBioStudio() {
  L = labState();
  const card = $('#bs-card'); if (!card) return;
  annGroup = new THREE.Group(); objGroup = new THREE.Group(); bosGroup = new THREE.Group(); wrapGroup = new THREE.Group();
  [annGroup, objGroup, bosGroup, wrapGroup].forEach((g) => { g.visible = false; L.scene.add(g); });
  buildCard(card); buildStageUI();
  onLabFrame(frame); onLabRender(afterRender);
  fetch('/Vivarta_4D/rt/biomech/explain.json').then((r) => r.json()).then((d) => { S.explain = d; renderExplain(); }).catch(() => { $('#bs-explain').innerHTML = '<p class="muted">Explanation data not found.</p>'; });
  const m = location.hash.match(/^#lab\/studio(?:-([a-z_0-9]+))?/); if (m) setTimeout(() => { start(); loadClip(m[1] || 'squat'); }, 300);
}

// ---------------------------------------------------------------- start / stop
function start() {
  if (S.on) return;
  if (L.studio && L.studio.stop) L.studio.stop(); // the Movement studio cleans up its bed / bar / skin
  S.on = true; L.studio = { step, stop: () => stop(), bio: true };
  [annGroup, objGroup, bosGroup, wrapGroup].forEach((g) => { g.visible = true; });
  root.hidden = false; $('#bs-timeline').hidden = false; $('#bs-start').textContent = '■ Close studio'; $('#bs-body').hidden = false;
  const lb = $('#lab-show-labels'); S.labWas = lb?.checked; if (lb?.checked) { lb.checked = false; lb.dispatchEvent(new Event('change')); }
  if (!S.clip) loadClip('squat'); else S.dirty = true;
  setAuto(S.auto);
}
function stop() {
  if (!S.on) return;
  S.on = false; S.playing = false; if (L.studio?.bio) L.studio = null;
  [annGroup, objGroup, bosGroup, wrapGroup].forEach((g) => { g.visible = false; });
  root.hidden = true; $('#bs-timeline').hidden = true; $('#bs-start').textContent = '▶ Open studio'; $('#bs-body').hidden = true;
  const lb = $('#lab-show-labels'); if (lb && S.labWas && !lb.checked) { lb.checked = true; lb.dispatchEvent(new Event('change')); }
  L.segTint = null; labApplyLook(); applyFloor(PRESETS[0].floor); setTool('orbit');
}

// ---------------------------------------------------------------- clips
function userClips() { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } }
function saveUserClips(list) { try { localStorage.setItem(STORE, JSON.stringify(list)); return true; } catch (e) { toast(`Could not save in this browser: ${e.message}`); return false; } }
function allClips() { return [...PRESETS, ...userClips()]; }
function loadClip(id) {
  const c = allClips().find((x) => x.id === id); if (!c) return;
  S.clip = clone(c); S.clip.objects = S.clip.objects || []; S.clip.ann = S.clip.ann || []; S.clip.floor = S.clip.floor || clone(PRESETS[0].floor);
  S.t = 0; S.playing = false; S.loop = c.loop ?? true; S.annSel = null; S.objSel = null; S.undo = []; S.wraps = [];
  S.locks.clear(); S.isolate = false; S.sel.clear(); S.arrowScale = S.clip.arrowScale || 1; const as = $('#bs-ascale'); if (as) { as.value = S.arrowScale; $('#bs-ascale-v').textContent = `${S.arrowScale}×`; }
  rebuildObjects(); applyFloor(S.clip.floor); rebuildAnn(); renderAll(); S.dirty = true;
  $('#bs-clip').value = id;
}
function snapshot() { S.undo.push(JSON.stringify({ frames: S.clip.frames, ann: S.clip.ann, objects: S.clip.objects, floor: S.clip.floor, dur: S.clip.dur })); if (S.undo.length > 60) S.undo.shift(); }
function undo() { const u = S.undo.pop(); if (!u) return toast('Nothing to undo.'); Object.assign(S.clip, JSON.parse(u)); rebuildObjects(); applyFloor(S.clip.floor); rebuildAnn(); renderAll(); S.dirty = true; }

// keyframe index active at time t (the last keyframe at or before t)
function keyAt(t) { const F = S.clip.frames; let i = 0; for (let j = 0; j < F.length; j++) if (F[j].t <= t + 1e-6) i = j; return i; }
function exactKey(t) { return S.clip.frames.findIndex((fr) => Math.abs(fr.t - t) < 0.005); }
const ease = (u) => u * u * (3 - 2 * u);
function interp(t) {
  const F = S.clip.frames; if (!F.length) return { p: {}, lift: 0 };
  if (t <= F[0].t) return { p: { ...F[0].p }, lift: F[0].lift || 0 };
  for (let i = 0; i < F.length - 1; i++) {
    const a = F[i], c = F[i + 1];
    if (t <= c.t) {
      const u = ease((t - a.t) / Math.max(1e-6, c.t - a.t)), p = {};
      new Set([...Object.keys(a.p), ...Object.keys(c.p)]).forEach((k) => { const x = a.p[k] ?? 0, y = c.p[k] ?? 0; p[k] = x + (y - x) * u; });
      return { p, lift: (a.lift || 0) + ((c.lift || 0) - (a.lift || 0)) * u };
    }
  }
  const z = F[F.length - 1]; return { p: { ...z.p }, lift: z.lift || 0 };
}
function effective(p) {
  const q = { ...p };
  if (S.isolate) { const keep = new Set([...S.sel].flatMap((j) => JBY[j].keys.map(([k]) => k))); Object.keys(KEY2J).forEach((k) => { if (!keep.has(k)) q[k] = S.isoBase[k] ?? 0; }); }
  S.locks.forEach((v, k) => { q[k] = v; });
  return q;
}

// ---------------------------------------------------------------- per-frame drive (called by motion_lab tick)
function step(tNow) {
  if (!S.clip) return;
  const dt = S.lastNow == null ? 0 : Math.min(0.25, tNow - S.lastNow); S.lastNow = tNow;
  if (S.playing) {
    S.t += dt * S.speed; S.simT += dt * S.speed;
    if (S.t > S.clip.dur) { if (S.loop && !S.rec?.once) S.t = S.t % Math.max(0.01, S.clip.dur); else { S.t = S.clip.dur; S.playing = false; if (S.rec?.once) stopRecording(); syncPlay(); } }
    S.dirty = true;
  }
  if (!S.dirty) return;
  S.dirty = false;
  const { p, lift } = interp(S.t);
  if (S.work && !S.playing && Math.abs(S.work.t - S.t) < 0.005) Object.assign(p, S.work.p); else S.work = null;
  S.pose = effective(p);
  labDrive(S.pose, S.simT, lift);
  syncTimeline();
  if (!S.playing || Math.random() < 0.15) syncSliders();
}

// ---------------------------------------------------------------- anchors and geometry
function axes() { const a = L.atlas.anchors; return { left: V(a.leftX, 0, 0), up: V(0, 1, 0), ant: V(0, 0, a.anterior) }; }
function bodyRotQ() { const r = THREE.MathUtils.degToRad(S.pose.pelvisRot || 0); return new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r); }
function fromBody(v3) { const a = axes(); return a.left.clone().multiplyScalar(v3[0]).addScaledVector(a.up, v3[1]).addScaledVector(a.ant, v3[2]).applyQuaternion(bodyRotQ()).normalize(); }
function floorY() { return L.floor?.y ?? L.atlas.box.min.y; }
function footCentre(k) {
  const P = (n) => posedPoint(L.rig, L.M, 'LM', n);
  const h = P(`${k}_heel`), t = P(`${k}_toe_tip`); if (!h || !t) return null;
  const c = h.clone().lerp(t, 0.45); c.y = Math.max(floorY(), Math.min(h.y, t.y)); return c;
}
function comTwin() {
  const P = (k) => posedPoint(L.rig, L.M, 'LM', k), J = (k) => posedPoint(L.rig, L.M, 'J', k);
  try {
    const midS = J('l_shoulder').clone().add(J('r_shoulder')).multiplyScalar(0.5), midH = J('l_hip').clone().add(J('r_hip')).multiplyScalar(0.5);
    const segs = [[0.4346, midS.clone().lerp(midH, 0.431)], [0.0694, P('l_ear').clone().add(P('r_ear')).multiplyScalar(0.5)]];
    for (const k of ['l', 'r']) segs.push([0.0271, J(`${k}_shoulder`).clone().lerp(J(`${k}_elbow`), 0.5772)], [0.0162, J(`${k}_elbow`).clone().lerp(J(`${k}_wrist`), 0.4574)], [0.0061, J(`${k}_wrist`)],
      [0.1416, J(`${k}_hip`).clone().lerp(J(`${k}_knee`), 0.4095)], [0.0433, J(`${k}_knee`).clone().lerp(J(`${k}_ankle`), 0.4395)], [0.0137, P(`${k}_heel`).clone().lerp(P(`${k}_toe_tip`), 0.4415)]);
    return segs.reduce((a, [m, p]) => a.addScaledVector(p, m), V()).multiplyScalar(1 / segs.reduce((s, [m]) => s + m, 0));
  } catch { return null; }
}
function anchorPos(at) {
  if (!at) return null;
  if (at.J) return posedPoint(L.rig, L.M, 'J', at.J);
  if (at.LM) return posedPoint(L.rig, L.M, 'LM', at.LM);
  if (at.com) return comTwin();
  if (at.foot) return footCentre(at.foot);
  if (at.seg) { const m = L.M.get(at.seg); return m ? V(...at.p).applyMatrix4(m) : null; }
  if (at.obj) { const o = objGroup.children.find((c) => c.userData.id === at.obj); return o ? V(...at.p).applyMatrix4(o.matrixWorld) : null; }
  if (at.w) return V(...at.w);
  return null;
}
function annDir(a) {
  if (a.dirB) return fromBody(a.dirB);
  if (a.follow && a.segDir && a.at?.seg) { const m = L.M.get(a.at.seg); if (m) return V(...a.segDir).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(m)).normalize(); }
  return V(...(a.dir || [0, 1, 0])).normalize();
}
function annAxis(a) {
  const ax = a.axisB || 'left';
  if (ax === 'view') return a.axisW ? V(...a.axisW).normalize() : L.camera.getWorldDirection(V()).negate();
  return fromBody(ax === 'left' ? [1, 0, 0] : ax === 'up' ? [0, 1, 0] : [0, 0, 1]);
}
const bw = () => (biomechState().mass || 70) * G;
const annN = (a) => (a.N != null ? a.N : (a.bw ?? 0.5) * bw());
const arrowLen = (N) => Math.max(0.05, Math.min(2.5, (N / bw()) * 0.9 * (S.arrowScale || 1)));

// ---------------------------------------------------------------- 3D annotation objects (built once, posed per frame)
function mat(color, opacity = 0.95) { return new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity }); }
function makeArrow(color, thick = 1) {
  const g = new THREE.Group(), m = mat(color);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011 * thick, 0.011 * thick, 1, 12), m); shaft.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.032 * thick, 0.075 * thick, 16), m);
  g.add(shaft, head); g.userData.set = (from, dir, len) => {
    const hl = Math.min(0.075 * thick, len * 0.45), sl = Math.max(0.001, len - hl);
    shaft.scale.y = sl; shaft.position.y = sl / 2; head.position.y = sl + hl / 2; head.scale.setScalar(hl / (0.075 * thick));
    g.position.copy(from); g.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
  };
  g.traverse((o) => { o.renderOrder = 1000; }); return g;
}
function makeArc(color, sweepDeg, r = 0.13) {
  const g = new THREE.Group(), s = THREE.MathUtils.degToRad(sweepDeg), n = 40, pts = [];
  for (let i = 0; i <= n; i++) { const a = (s * i) / n; pts.push(V(Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.008, 8, false), mat(color));
  const end = pts[n], tan = V(-Math.sin(s), Math.cos(s), 0).multiplyScalar(Math.sign(s) || 1);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.06, 14), mat(color)); head.position.copy(end); head.quaternion.setFromUnitVectors(V(0, 1, 0), tan);
  g.add(tube, head); g.traverse((o) => { o.renderOrder = 1000; }); return g;
}
function dashLine(color) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V(0, 0.01, 0)]), new THREE.LineDashedMaterial({ color, dashSize: 0.02, gapSize: 0.012, depthTest: false, transparent: true })); l.renderOrder = 1000; return l; }
function setLine(l, a, c) { l.geometry.setFromPoints([a, c]); l.computeLineDistances(); }
function dot(color, r = 0.014) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(color)); m.renderOrder = 1001; return m; }

function rebuildAnn() {
  annGroup.children.slice().forEach((c) => { annGroup.remove(c); c.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); });
  for (const a of S.clip.ann) {
    const g = new THREE.Group(); g.userData.annId = a.id; g.userData.a = a;
    const col = new THREE.Color(a.color || '#ffffff');
    if (a.type === 'force' || a.type === 'oblique') {
      g.userData.arrow = makeArrow(col); g.add(g.userData.arrow);
      if (a.comps || a.type === 'oblique') { g.userData.h = makeArrow(col.clone().multiplyScalar(0.7), 0.6); g.userData.v = makeArrow(col.clone().multiplyScalar(0.7), 0.6); g.add(g.userData.h, g.userData.v); }
      g.userData.pick = dot(col, 0.02); g.add(g.userData.pick);
    } else if (a.type === 'rot') { g.userData.arc = makeArc(col, a.sweep ?? 120, a.r ?? 0.13); g.add(g.userData.arc); g.userData.pick = dot(col, 0.016); g.add(g.userData.pick); }
    else if (a.type === 'point' || a.type === 'text') { g.userData.pick = dot(col, a.type === 'point' ? 0.016 : 0.008); g.add(g.userData.pick); }
    else if (a.type === 'lever') { g.userData.line = dashLine(col); g.userData.perp = dot(col, 0.01); g.userData.pick = dot(col, 0.012); g.add(g.userData.line, g.userData.perp, g.userData.pick); }
    else if (a.type === 'angle') { g.userData.l1 = dashLine(col); g.userData.l2 = dashLine(col); g.userData.pick = dot(col, 0.014); g.add(g.userData.l1, g.userData.l2, g.userData.pick); }
    g.userData.pick.userData.annId = a.id;
    annGroup.add(g);
  }
  S.dirty = true;
}
function annVisible(a) { if (a.k === 'all' || a.k == null) return true; return keyAt(S.t) === a.k; }

// update every annotation for the current pose; collects HTML labels
function poseAnn() {
  S.labels = [];
  for (const g of annGroup.children) {
    const a = g.userData.a, vis = annVisible(a) && !(S.rec && a.hideInVideo); g.visible = vis; if (!vis) continue;
    const P = anchorPos(a.at); if (!P) { g.visible = false; continue; }
    const sel = S.annSel === a.id;
    if (a.type === 'force' || a.type === 'oblique') {
      const d = annDir(a), N = annN(a), len = arrowLen(N);
      const from = a.tip ? P.clone().addScaledVector(d, -len) : P; // tip: the arrow ends at the point (a push onto it)
      g.userData.arrow.userData.set(from, d, len); g.userData.pick.position.copy(from);
      let extra = '';
      if (g.userData.h) {
        const dh = V(d.x, 0, d.z), lh = dh.length(), dv = V(0, Math.sign(d.y) || 1, 0);
        g.userData.h.visible = lh > 0.02; g.userData.v.visible = Math.abs(d.y) > 0.02;
        if (lh > 0.02) g.userData.h.userData.set(from, dh.normalize(), Math.max(0.03, len * lh));
        if (Math.abs(d.y) > 0.02) g.userData.v.userData.set(from, dv, Math.max(0.03, len * Math.abs(d.y)));
        const ang = THREE.MathUtils.radToDeg(Math.atan2(Math.abs(d.y), lh));
        extra = `<br><small>horizontal ${f(N * lh, 1)} N · vertical ${f(N * Math.abs(d.y), 1)} N · ${f(ang, 1)}° from horizontal</small>`;
      }
      S.labels.push({ p: from.clone().addScaledVector(d, len + 0.03), html: `${esc(a.label || 'Force')} <b>${f(N, 1)} N</b>${extra}`, color: a.color, sel, text: `${a.label || 'Force'} ${f(N, 1)} N` });
    } else if (a.type === 'rot') {
      const ax = annAxis(a); g.userData.arc.position.copy(P); g.userData.arc.quaternion.setFromUnitVectors(V(0, 0, 1), ax); g.userData.pick.position.copy(P);
      S.labels.push({ p: P.clone().add(V(0, (a.r ?? 0.13) + 0.04, 0)), html: `⟳ ${esc(a.label || 'Moment')}${a.Nm != null ? ` <b>${f(a.Nm, 1)} N·m</b>` : ''}`, color: a.color, sel, text: `${a.label || 'Moment'}${a.Nm != null ? ` ${f(a.Nm, 1)} N·m` : ''}` });
    } else if (a.type === 'point' || a.type === 'text') {
      g.userData.pick.position.copy(P);
      S.labels.push({ p: P.clone().add(V(0, 0.03, 0)), html: esc(a.label || (a.type === 'point' ? 'Point' : 'Text')), color: a.color, sel, text: a.label || '' });
    } else if (a.type === 'lever') {
      const F = S.clip.ann.find((x) => x.id === a.force); const fg = F && annGroup.children.find((c) => c.userData.annId === F.id);
      const FP = F && anchorPos(F.at); if (!FP || !fg?.visible) { g.visible = false; continue; }
      const d = annDir(F), N = annN(F), foot = FP.clone().addScaledVector(d, P.clone().sub(FP).dot(d)), r = P.distanceTo(foot);
      setLine(g.userData.line, P, foot); g.userData.perp.position.copy(foot); g.userData.pick.position.copy(P);
      a.calc = { r, tau: N * r };
      S.labels.push({ p: P.clone().lerp(foot, 0.5).add(V(0, 0.02, 0)), html: `lever arm <b>${f(r, 3)} m</b> · torque = ${f(N, 1)} N × ${f(r, 3)} m = <b>${f(N * r, 1)} N·m</b>`, color: a.color, sel, text: `lever ${f(r, 3)} m, torque ${f(N * r, 1)} N·m` });
    } else if (a.type === 'angle') {
      const B = anchorPos(a.b), C = anchorPos(a.c); if (!B || !C) { g.visible = false; continue; }
      setLine(g.userData.l1, P, B); setLine(g.userData.l2, P, C); g.userData.pick.position.copy(P);
      const deg = THREE.MathUtils.radToDeg(B.clone().sub(P).angleTo(C.clone().sub(P)));
      S.labels.push({ p: P.clone().add(V(0, 0.04, 0)), html: `∠ <b>${f(deg, 1)}°</b>${a.label ? ` ${esc(a.label)}` : ''}`, color: a.color, sel, text: `angle ${f(deg, 1)}°` });
    }
  }
}

// ---------------------------------------------------------------- objects and floor
const OBJ_TYPES = { box: 'Box', ball: 'Ball', cylinder: 'Cylinder', step: 'Step / platform', wall: 'Wall', cone: 'Cone', bar: 'Bar' };
const OBJ_DEF = { box: [0.4, 0.3, 0.3], ball: [0.22, 0.22, 0.22], cylinder: [0.25, 0.5, 0.25], step: [0.6, 0.2, 0.4], wall: [1.4, 1.2, 0.08], cone: [0.25, 0.4, 0.25], bar: [1.6, 0.03, 0.03] };
function objGeo(type) {
  if (type === 'ball') return new THREE.SphereGeometry(0.5, 32, 20);
  if (type === 'cylinder') return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
  if (type === 'cone') return new THREE.ConeGeometry(0.5, 1, 32);
  if (type === 'bar') { const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 20); g.rotateZ(Math.PI / 2); return g; }
  return new THREE.BoxGeometry(1, 1, 1);
}
function rebuildObjects() {
  objGroup.children.slice().forEach((c) => { objGroup.remove(c); c.geometry?.dispose(); c.material?.dispose(); });
  for (const o of S.clip.objects) {
    const m = new THREE.Mesh(objGeo(o.type), new THREE.MeshStandardMaterial({ color: o.color || '#8fa8c8', roughness: 0.55, metalness: 0.1, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1 }));
    m.userData.id = o.id; m.userData.o = o; objGroup.add(m);
  }
  poseObjects();
}
function poseObjects() {
  for (const m of objGroup.children) {
    const o = m.userData.o, sz = o.size || OBJ_DEF[o.type];
    if (o.type === 'bar') m.scale.set(sz[0], sz[1], sz[2]); else m.scale.set(sz[0], sz[1], sz[2]);
    if (o.follow) { const p = anchorPos(o.follow); if (p) m.position.copy(p); }
    else {
      const a = axes(), pos = o.pos || [0, 0.5];
      const c = L.atlas.box.getCenter(V());
      m.position.set(c.x, floorY() + (o.elev || 0) + sz[1] / 2, c.z).addScaledVector(a.left, pos[0]).addScaledVector(a.ant, pos[1]);
    }
    m.rotation.set(0, THREE.MathUtils.degToRad(o.rotY || 0), 0);
    m.updateMatrixWorld();
    const sel = S.objSel === o.id; m.material.emissive?.set(sel ? 0x335577 : 0x000000);
  }
}
function applyFloor(fl) {
  if (!L.floor) return;
  const r = fl.r ?? 0.9, s = r / 0.9;
  L.floor.disc.scale.set(s, s, 1); L.floor.grid.scale.set(s, 1, s);
  L.floor.disc.material.color.set(fl.color || '#0b1a30'); L.floor.disc.material.opacity = fl.opacity ?? 0.75; L.floor.grid.visible = fl.grid !== false;
  L.floor.disc.visible = fl.visible !== false;
}

// base of support: convex hull of the foot points touching the floor, plus the centre-of-mass drop point
function hull(pts) {
  const p = pts.slice().sort((a, c) => a.x - c.x || a.y - c.y); if (p.length < 3) return p;
  const cr = (o, a, c) => (a.x - o.x) * (c.y - o.y) - (a.y - o.y) * (c.x - o.x), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function inPoly(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], d = poly[j]; if ((a.y > pt.y) !== (d.y > pt.y) && pt.x < ((d.x - a.x) * (pt.y - a.y)) / (d.y - a.y) + a.x) c = !c; } return c; }
function poseBos() {
  bosGroup.children.slice().forEach((c) => { bosGroup.remove(c); c.geometry?.dispose(); c.material?.dispose(); });
  if (!S.bos) return;
  const y0 = floorY(), pts = [];
  for (const k of ['l', 'r']) for (const n of ['heel', 'toe_tip', 'mt1_head', 'mt5_head']) {
    const p = posedPoint(L.rig, L.M, 'LM', `${k}_${n}`); if (p && p.y < y0 + 0.045) pts.push(new THREE.Vector2(p.x, p.z));
  }
  const h = hull(pts), com = comTwin(); if (!com) return;
  const inside = h.length >= 3 && inPoly(new THREE.Vector2(com.x, com.z), h);
  if (h.length >= 3) {
    const shape = new THREE.Shape(h.map((p) => new THREE.Vector2(p.x, -p.y)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: inside ? 0x64e6a8 : 0xff6b6b, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.y = y0 + 0.002; bosGroup.add(m);
    const ol = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(h.map((p) => V(p.x, y0 + 0.003, p.y))), new THREE.LineBasicMaterial({ color: inside ? 0x64e6a8 : 0xff6b6b }));
    bosGroup.add(ol);
  }
  const d = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.022, 24), new THREE.MeshBasicMaterial({ color: inside ? 0x64e6a8 : 0xff6b6b, side: THREE.DoubleSide, depthTest: false }));
  d.rotation.x = -Math.PI / 2; d.position.set(com.x, y0 + 0.004, com.z); d.renderOrder = 1000; bosGroup.add(d);
  S.bosInside = h.length >= 3 ? inside : null;
}

// wrap a shape (box or sphere outline) around an object or the bones of a joint
function poseWraps() {
  wrapGroup.children.slice().forEach((c) => { wrapGroup.remove(c); c.geometry?.dispose(); c.material?.dispose(); });
  for (const w of S.wraps) {
    const box = new THREE.Box3();
    if (w.obj) { const m = objGroup.children.find((c) => c.userData.id === w.obj); if (!m) continue; box.expandByObject(m); }
    else if (w.joint) { for (const s of segsOf(JBY[w.joint].dist)) { const g = L.groups.get(s); g?.children.forEach((m) => { if (m.visible && m.isMesh) box.expandByObject(m); }); } }
    if (box.isEmpty()) continue;
    const pad = w.pad ?? 0.02; box.expandByScalar(pad);
    const col = new THREE.Color(w.color || '#ffd166');
    if (w.shape === 'sphere') { const s = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(new THREE.SphereGeometry(s.radius, 24, 16), new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.45 })); m.position.copy(s.center); wrapGroup.add(m); }
    else wrapGroup.add(new THREE.Box3Helper(box, col));
  }
}

// ---------------------------------------------------------------- per-frame (onLabFrame) and post-render (video)
function frame() {
  if (!S.on || !S.clip || !L.M) return;
  if (L.studio && !L.studio.bio) { stop(); return; } // the Movement studio or the camera took over
  poseObjects(); poseAnn(); poseBos(); poseWraps(); tint();
  drawLabels();
}
function tint() {
  const t = new Map();
  for (const j of S.sel) { for (const s of segsOf(JBY[j].dist)) t.set(s, '#4cc9f0'); }
  const lockedJ = new Set([...S.locks.keys()].map((k) => KEY2J[k]));
  for (const j of lockedJ) { const d = JBY[j]; for (const s of segsOf([...d.prox, ...d.dist])) t.set(s, '#ffd166'); }
  const key = [...t].map((x) => x.join(':')).join('|');
  if (key !== S.tintKey) { S.tintKey = key; L.segTint = t.size ? t : null; labApplyLook(); }
  S.lockMarks = [...lockedJ].map((j) => ({ p: posedPoint(L.rig, L.M, 'J', JBY[j].J), j }));
}
function drawLabels() {
  const host = $('#bs-labels'); if (!host) return;
  const cv = L.renderer.domElement, cr = cv.getBoundingClientRect(), hr = host.getBoundingClientRect();
  const items = [...S.labels, ...(S.lockMarks || []).filter((m) => m.p).map((m) => ({ p: m.p, html: '🔒', color: '#ffd166', lock: true, text: '🔒' }))];
  while (host.children.length < items.length) host.appendChild(document.createElement('div'));
  [...host.children].forEach((el, i) => {
    const it = items[i]; if (!it) { el.hidden = true; return; }
    const v = it.p.clone().project(L.camera); if (v.z > 1) { el.hidden = true; return; }
    const x = (v.x * 0.5 + 0.5) * cr.width + cr.left - hr.left, y = (-v.y * 0.5 + 0.5) * cr.height + cr.top - hr.top;
    el.hidden = false; el.className = `bs-lab${it.sel ? ' sel' : ''}${it.lock ? ' lock' : ''}`; el.style.transform = `translate(${x}px, ${y}px)`; el.style.borderColor = it.color || '#fff';
    if (el._h !== it.html) { el.innerHTML = it.html; el._h = it.html; }
    it.sx = (v.x * 0.5 + 0.5) * cr.width; it.sy = (-v.y * 0.5 + 0.5) * cr.height;
  });
  // de-overlap: walk labels top to bottom and push any that collide with an earlier one below it
  const placed = [];
  [...host.children].map((el, i) => ({ el, it: items[i] })).filter((x) => x.it && !x.el.hidden && !x.it.lock)
    .sort((a, c) => a.it.sy - c.it.sy).forEach(({ el, it }) => {
      const w = el.offsetWidth || 80, h = (el.offsetHeight || 20) + 2; let x = it.sx + cr.left - hr.left + 8, y = it.sy + cr.top - hr.top - 12;
      for (let n = 0; n < 30; n++) { const hit = placed.find((r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y); if (!hit) break; y = hit.y + hit.h; }
      placed.push({ x, y, w, h }); el.style.transform = `translate(${x}px, ${y}px)`; el.style.margin = '0';
      it.ly = y - (cr.top - hr.top) + 12; // where the label ended up (used by the video overlay)
    });
  S.screenLabels = items;
  if (S.statusT == null || performance.now() - S.statusT > 250) { S.statusT = performance.now(); renderLive(); }
}
function afterRender() {
  if (!S.rec) return;
  const { ctx, cv } = S.rec, src = L.renderer.domElement;
  ctx.fillStyle = '#050a14'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(src, 0, 0, cv.width, cv.height);
  const sx = cv.width / src.getBoundingClientRect().width, sy = cv.height / src.getBoundingClientRect().height;
  ctx.font = `${Math.round(13 * sx)}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
  for (const it of S.screenLabels || []) {
    if (it.sx == null || !it.text) continue;
    const x = it.sx * sx + 8, y = (it.ly ?? it.sy) * sy, w = ctx.measureText(it.text).width + 12;
    ctx.fillStyle = 'rgba(5,10,20,0.78)'; ctx.fillRect(x - 6, y - 11 * sx, w, 22 * sx); ctx.strokeStyle = it.color || '#fff'; ctx.strokeRect(x - 6, y - 11 * sx, w, 22 * sx);
    ctx.fillStyle = '#e8f2ff'; ctx.fillText(it.text, x, y);
  }
  const k = keyAt(S.t), note = S.clip.frames[k]?.note;
  ctx.fillStyle = 'rgba(5,10,20,0.75)'; ctx.fillRect(0, 0, cv.width, 30 * sx);
  ctx.fillStyle = '#6fd3ff'; ctx.fillText(`${S.clip.name} · ${S.t.toFixed(2)} s · key ${k + 1}/${S.clip.frames.length}${note ? ` · ${note}` : ''}`, 10 * sx, 15 * sx);
  ctx.fillStyle = 'rgba(220,236,255,0.7)'; ctx.font = `${Math.round(11 * sx)}px system-ui, sans-serif`;
  ctx.fillText('Vivarta 4D · Biomechanics Studio · illustrative keyframes; forces are estimates', 10 * sx, cv.height - 12 * sx);
}

// ---------------------------------------------------------------- stage UI: tool bar, timeline, drawing input
const TOOLS = [
  ['orbit', '🖐', 'Orbit / zoom the view'], ['joint', '🦴', 'Pick joints: click a bone'], ['lock', '🔒', 'Lock / unlock a joint: click a bone'],
  ['force', '➜', 'Force arrow: press on the body or floor, drag the direction and size'], ['oblique', '↗', 'Oblique force: an arrow with its horizontal and vertical parts'],
  ['rot', '⟳', 'Rotation (moment) arrow: press on a joint, drag round'], ['point', '•', 'Point marker'], ['text', 'T', 'Text label'],
  ['lever', '⊥', 'Lever arm: select a force first, then click a joint'], ['angle', '∠', 'Angle: click the vertex, then two more points'],
  ['move', '✥', 'Move an object: drag it on the floor'], ['select', '➚', 'Select an arrow or object to edit it'], ['erase', '⌫', 'Erase: click an arrow or object'],
];
function buildStageUI() {
  const stage = $('#lab-canvas').parentElement;
  root = document.createElement('div'); root.id = 'bs-stage'; root.hidden = true;
  root.innerHTML = `<div id="bs-tools" class="bs-tools">${TOOLS.map(([id, ic, tip]) => `<button data-tool="${id}" title="${esc(tip)}" aria-label="${esc(tip)}">${ic}</button>`).join('')}
      <span class="bs-sep"></span><button id="bs-undo" title="Undo">↶</button><button id="bs-snap" title="Save a PNG snapshot">📷</button></div>
    <div id="bs-labels" class="bs-labels"></div><div id="bs-hint" class="bs-hint"></div>`;
  stage.appendChild(root);
  const tl = document.createElement('div'); tl.id = 'bs-timeline'; tl.className = 'bs-timeline'; tl.hidden = true;
  tl.innerHTML = `<button id="bs-play" title="Play / pause (space)">▶</button><button id="bs-prevk" title="Previous keyframe">⏮</button><button id="bs-fb" title="Back one frame (1/30 s)">◀︎</button><button id="bs-ff" title="Forward one frame (1/30 s)">▶︎</button><button id="bs-nextk" title="Next keyframe">⏭</button>
    <div class="bs-scrub"><input id="bs-scrub" type="range" min="0" max="1000" value="0" aria-label="Time"><div id="bs-keys" class="bs-keys"></div></div>
    <span id="bs-time" class="mono">0.00 s</span>
    <select id="bs-speed" aria-label="Speed"><option value="0.1">0.1×</option><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
    <label><input id="bs-loop" type="checkbox" checked> Loop</label>
    <button id="bs-addk" class="ghost-btn" title="Add a keyframe at this time from the current pose">+ Key</button><button id="bs-updk" class="ghost-btn" title="Save the current pose into this keyframe">Update key</button><button id="bs-delk" class="ghost-btn" title="Delete this keyframe">Delete key</button>
    <button id="bs-rec" class="ghost-btn" title="Record the clip once from the start to a .webm video">● Record clip</button><button id="bs-reclive" class="ghost-btn" title="Record whatever you do until you press Stop">● Record live</button>`;
  stage.parentElement.insertBefore(tl, stage.nextSibling);
  root.querySelectorAll('[data-tool]').forEach((bt) => (bt.onclick = () => setTool(bt.dataset.tool)));
  $('#bs-undo').onclick = undo; $('#bs-snap').onclick = snapshotPng;
  $('#bs-play').onclick = () => { S.playing = !S.playing; if (S.playing && S.t >= S.clip.dur - 1e-3) S.t = 0; syncPlay(); };
  $('#bs-prevk').onclick = () => { const i = keyAt(S.t - 0.006); seek(S.clip.frames[Math.max(0, exactKey(S.t) >= 0 ? exactKey(S.t) - 1 : i)].t); };
  $('#bs-nextk').onclick = () => { const i = S.clip.frames.findIndex((fr) => fr.t > S.t + 0.005); if (i >= 0) seek(S.clip.frames[i].t); };
  $('#bs-fb').onclick = () => seek(Math.max(0, S.t - 1 / 30)); $('#bs-ff').onclick = () => seek(Math.min(S.clip.dur, S.t + 1 / 30));
  $('#bs-scrub').oninput = (e) => seek((+e.target.value / 1000) * S.clip.dur);
  $('#bs-speed').onchange = (e) => { S.speed = +e.target.value; };
  $('#bs-loop').onchange = (e) => { S.loop = e.target.checked; };
  $('#bs-addk').onclick = addKey; $('#bs-updk').onclick = updateKey; $('#bs-delk').onclick = delKey;
  $('#bs-rec').onclick = () => (S.rec ? stopRecording() : startRecording(true)); $('#bs-reclive').onclick = () => (S.rec ? stopRecording() : startRecording(false));
  addEventListener('keydown', (e) => { if (!S.on || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#mode-lab').hidden) return; if (e.code === 'Space') { e.preventDefault(); $('#bs-play').click(); } if (e.key === 'Delete' && S.annSel) delAnn(S.annSel); if ((e.ctrlKey || e.metaKey) && e.key === 'z') undo(); });
  stage.addEventListener('pointerdown', onDown, true); addEventListener('pointermove', onMove, true); addEventListener('pointerup', onUp, true);
}
function setTool(t) {
  S.tool = t; S.pend = []; S.drag = null;
  root?.querySelectorAll('[data-tool]').forEach((bt) => bt.classList.toggle('on', bt.dataset.tool === t));
  const tip = TOOLS.find((x) => x[0] === t)?.[2] || ''; const h = $('#bs-hint'); if (h) { h.textContent = t === 'orbit' ? '' : tip; h.hidden = t === 'orbit'; }
}
function seek(t) { S.t = Math.max(0, Math.min(S.clip.dur, t)); S.playing = false; S.work = null; S.dirty = true; syncPlay(); }
function syncPlay() { const bt = $('#bs-play'); if (bt) bt.textContent = S.playing ? '⏸' : '▶'; }
function syncTimeline() {
  const sc = $('#bs-scrub'); if (!sc || !S.clip) return;
  sc.value = Math.round((S.t / Math.max(0.001, S.clip.dur)) * 1000);
  const k = keyAt(S.t), ex = exactKey(S.t);
  $('#bs-time').textContent = `${S.t.toFixed(2)} / ${S.clip.dur.toFixed(2)} s · key ${k + 1}/${S.clip.frames.length}${ex >= 0 ? ' ◆' : ''}`;
  const keysEl = $('#bs-keys'), sig = S.clip.frames.map((fr) => fr.t).join(',') + '|' + k;
  if (keysEl._sig !== sig) {
    keysEl._sig = sig;
    keysEl.innerHTML = S.clip.frames.map((fr, i) => `<button class="bs-key${i === k ? ' on' : ''}" data-k="${i}" style="left:${(fr.t / Math.max(0.001, S.clip.dur)) * 100}%" title="Key ${i + 1} · ${fr.t.toFixed(2)} s${fr.note ? ' · ' + esc(fr.note) : ''}">◆</button>`).join('');
    keysEl.querySelectorAll('[data-k]').forEach((bt) => (bt.onclick = () => seek(S.clip.frames[+bt.dataset.k].t)));
  }
}

// raycasting
const ray = new THREE.Raycaster();
function ndc(e) { const r = L.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
function castAt(e) {
  ray.setFromCamera(ndc(e), L.camera);
  const ann = ray.intersectObjects(annGroup.children.filter((g) => g.visible).map((g) => g.userData.pick).filter(Boolean), false)[0];
  const obj = ray.intersectObjects(objGroup.children, false)[0];
  const twin = ray.intersectObjects([...L.groups.values()].flatMap((g) => g.children.filter((c) => c.visible && c.isMesh)), false)[0];
  const fl = L.floor?.disc ? ray.intersectObject(L.floor.disc, false)[0] : null;
  return { ann, obj, twin, fl };
}
function anchorFromHit(h) {
  if (h.obj && (!h.twin || h.obj.distance < h.twin.distance)) { const m = h.obj.object; return { at: { obj: m.userData.id, p: m.worldToLocal(h.obj.point.clone()).toArray() }, p: h.obj.point.clone() }; }
  if (h.twin) { const seg = h.twin.object.userData.seg, M = L.M.get(seg); return { at: { seg, p: h.twin.point.clone().applyMatrix4(M.clone().invert()).toArray() }, p: h.twin.point.clone(), seg }; }
  if (h.fl) return { at: { w: h.fl.point.toArray() }, p: h.fl.point.clone() };
  return null;
}
function planePoint(e, through) {
  ray.setFromCamera(ndc(e), L.camera);
  const n = L.camera.getWorldDirection(V()), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, through), out = V();
  return ray.ray.intersectPlane(pl, out) ? out : null;
}
function nearestJoint(e) {
  const r = L.renderer.domElement.getBoundingClientRect(); let best = null, bd = 1e9;
  for (const j of JOINTS) { const p = posedPoint(L.rig, L.M, 'J', j.J); if (!p) continue; const v = p.clone().project(L.camera); const x = (v.x * 0.5 + 0.5) * r.width + r.left, y = (-v.y * 0.5 + 0.5) * r.height + r.top; const d = Math.hypot(x - e.clientX, y - e.clientY); if (d < bd) { bd = d; best = j; } }
  return bd < 60 ? best : null;
}
function onDown(e) {
  if (!S.on || S.tool === 'orbit' || e.button > 0) return;
  if (!e.target.closest('canvas') || e.target.id !== 'lab-canvas') return;
  const h = castAt(e), t = S.tool;
  const consume = () => { e.stopPropagation(); e.preventDefault(); };
  if (t === 'select' || t === 'erase') {
    if (h.ann && (!h.obj || h.ann.distance <= h.obj.distance)) { consume(); return t === 'erase' ? delAnn(h.ann.object.userData.annId) : selectAnn(h.ann.object.userData.annId); }
    if (h.obj) { consume(); return t === 'erase' ? delObj(h.obj.object.userData.id) : selectObj(h.obj.object.userData.id); }
    if (h.twin && t === 'select') { consume(); return pickJoint(segJoint(h.twin.object.userData.seg)); }
    return;
  }
  if (t === 'joint' || t === 'lock') {
    if (!h.twin) return; consume();
    const j = segJoint(h.twin.object.userData.seg); if (!j) return;
    if (t === 'joint') pickJoint(j); else toggleLockJoint(j);
    return;
  }
  if (t === 'move') { if (!h.obj) return; consume(); selectObj(h.obj.object.userData.id); snapshot(); S.drag = { kind: 'move', id: h.obj.object.userData.id }; return; }
  if (t === 'lever') {
    consume(); const F = S.clip.ann.find((a) => a.id === S.annSel && (a.type === 'force' || a.type === 'oblique'));
    if (!F) return toast('Select a force arrow first (➚ tool), then pick the lever tool and click a joint.');
    const j = nearestJoint(e); if (!j) return toast('Click closer to a joint centre.');
    snapshot(); const a = A('lever', { at: { J: j.J }, force: F.id, k: F.k ?? keyAt(S.t) }); S.clip.ann.push(a); rebuildAnn(); selectAnn(a.id); return;
  }
  const an = anchorFromHit(h); consume();
  if (t === 'rot') {
    const j = nearestJoint(e); const at = j ? { J: j.J } : an?.at; const P = j ? posedPoint(L.rig, L.M, 'J', j.J) : an?.p; if (!P) return;
    S.drag = { kind: 'rot', at, P, start: e }; return;
  }
  if (!an) return;
  if (t === 'point' || t === 'text') { snapshot(); const a = A(t, { at: an.at, label: t === 'text' ? 'Label' : '', k: keyAt(S.t) }); S.clip.ann.push(a); rebuildAnn(); selectAnn(a.id); if (t === 'text') setTimeout(() => $('#bs-ann-label')?.select(), 50); return; }
  if (t === 'angle') { S.pend.push(an.at); if (S.pend.length === 3) { snapshot(); const a = A('angle', { at: S.pend[0], b: S.pend[1], c: S.pend[2], k: keyAt(S.t) }); S.pend = []; S.clip.ann.push(a); rebuildAnn(); selectAnn(a.id); } else toast(`Angle: point ${S.pend.length} of 3 set (the first is the vertex).`); return; }
  if (t === 'force' || t === 'oblique') {
    const prev = makeArrow(new THREE.Color(t === 'force' ? '#39ff6a' : '#ffd166')); annGroup.add(prev);
    S.drag = { kind: 'arrow', type: t, an, prev };
  }
}
function onMove(e) {
  if (!S.drag) return;
  e.stopPropagation();
  const d = S.drag;
  if (d.kind === 'arrow') { const E = planePoint(e, d.an.p); if (!E) return; const v = E.clone().sub(d.an.p); if (v.length() < 0.005) return; d.end = E; d.prev.userData.set(d.an.p, v.normalize(), E.distanceTo(d.an.p)); }
  else if (d.kind === 'rot') { d.cur = e; }
  else if (d.kind === 'move') {
    ray.setFromCamera(ndc(e), L.camera); const pl = new THREE.Plane(V(0, 1, 0), -floorY()), out = V(); if (!ray.ray.intersectPlane(pl, out)) return;
    const o = S.clip.objects.find((x) => x.id === d.id); if (!o || o.follow) return;
    const c = L.atlas.box.getCenter(V()), a = axes(), rel = out.sub(c); o.pos = [rel.dot(a.left), rel.dot(a.ant)]; renderObjEditor();
  }
}
function onUp(e) {
  const d = S.drag; if (!d) return; S.drag = null; e.stopPropagation();
  if (d.kind === 'arrow') {
    annGroup.remove(d.prev); if (!d.end) return toast('Drag from the point to set the arrow direction and size.');
    const v = d.end.clone().sub(d.an.p), len = v.length(), N = Math.round((len / 0.9) * bw());
    snapshot();
    const a = A(d.type, { at: d.an.at, dir: v.normalize().toArray(), N, label: d.type === 'oblique' ? 'Oblique force' : 'Force', comps: d.type === 'oblique', k: keyAt(S.t) });
    S.clip.ann.push(a); rebuildAnn(); selectAnn(a.id);
  } else if (d.kind === 'rot') {
    const e2 = d.cur || e, r = L.renderer.domElement.getBoundingClientRect(), v = d.P.clone().project(L.camera);
    const cx = (v.x * 0.5 + 0.5) * r.width + r.left, cy = (-v.y * 0.5 + 0.5) * r.height + r.top;
    const a0 = Math.atan2(-(d.start.clientY - cy), d.start.clientX - cx), a1 = Math.atan2(-(e2.clientY - cy), e2.clientX - cx);
    let sw = THREE.MathUtils.radToDeg(a1 - a0); if (sw > 180) sw -= 360; if (sw < -180) sw += 360; if (Math.abs(sw) < 20) sw = sw < 0 ? -120 : 120;
    snapshot();
    const a = A('rot', { at: d.at, axisB: 'view', axisW: L.camera.getWorldDirection(V()).negate().toArray(), sweep: Math.round(sw), label: 'Moment', k: keyAt(S.t) });
    S.clip.ann.push(a); rebuildAnn(); selectAnn(a.id);
  } else if (d.kind === 'move') renderObjList();
}

// ---------------------------------------------------------------- keyframes
function curPoseFull() { const p = {}; Object.keys(KEY2J).forEach((k) => { p[k] = +(S.pose[k] ?? 0).toFixed(2); }); return p; }
function addKey() {
  snapshot(); const t = +S.t.toFixed(3); const i = exactKey(t), fr = { t, p: curPoseFull(), lift: interp(t).lift };
  if (i >= 0) S.clip.frames[i] = { ...S.clip.frames[i], ...fr }; else { S.clip.frames.push(fr); S.clip.frames.sort((a, c) => a.t - c.t); }
  if (t > S.clip.dur) S.clip.dur = t;
  S.work = null; S.dirty = true; renderKeyEditor(); toast(`Keyframe at ${t.toFixed(2)} s saved.`);
}
function updateKey() { const i = exactKey(S.t); if (i < 0) return toast('Move to a keyframe (◆) first, or use + Key.'); snapshot(); S.clip.frames[i].p = curPoseFull(); S.work = null; S.dirty = true; toast(`Key ${i + 1} updated.`); }
function delKey() {
  const i = exactKey(S.t); if (i < 0) return toast('Move to a keyframe (◆) first.'); if (S.clip.frames.length <= 1) return toast('A clip needs at least one keyframe.');
  snapshot(); S.clip.frames.splice(i, 1); S.clip.ann.forEach((a) => { if (typeof a.k === 'number') { if (a.k === i) a.k = Math.max(0, i - 1); else if (a.k > i) a.k--; } });
  S.clip.dur = Math.max(0.1, S.clip.frames[S.clip.frames.length - 1].t); S.dirty = true; rebuildAnn(); renderKeyEditor();
}

// ---------------------------------------------------------------- joints: selection, locks, isolate, sliders
function pickJoint(j) {
  if (!j) return;
  if (S.multi) { if (S.sel.has(j)) S.sel.delete(j); else S.sel.add(j); } else { S.sel.clear(); S.sel.add(j); }
  renderJoints(); S.dirty = true;
}
function toggleLockJoint(j) {
  const keys = JBY[j].keys.map(([k]) => k), all = keys.every((k) => S.locks.has(k));
  keys.forEach((k) => (all ? S.locks.delete(k) : S.locks.set(k, +(S.pose[k] ?? 0).toFixed(2))));
  renderJoints(); S.dirty = true; toast(all ? `${JBY[j].label}: unlocked.` : `${JBY[j].label}: locked at its current angle (the two bones move as one).`);
}
function renderJoints() {
  const host = $('#bs-joints'); if (!host) return;
  const groups = [...new Set(JOINTS.map((j) => j.group))];
  const lockedJ = (j) => JBY[j].keys.every(([k]) => S.locks.has(k)) ? 'all' : JBY[j].keys.some(([k]) => S.locks.has(k)) ? 'some' : '';
  host.innerHTML = groups.map((g) => `<div class="bs-jg"><b>${g}</b>${JOINTS.filter((j) => j.group === g).map((j) => `<button class="bs-jc${S.sel.has(j.id) ? ' on' : ''}${lockedJ(j.id) ? ' locked' : ''}" data-j="${j.id}" title="${esc(j.label)}">${lockedJ(j.id) ? '🔒 ' : ''}${esc(j.label.split(' (')[0].replace(/^(Left|Right) /, ''))}</button>`).join('')}</div>`).join('')
    + `<div class="bs-row"><label><input type="checkbox" id="bs-multi" ${S.multi ? 'checked' : ''}> Pick several</label>
       <button class="ghost-btn" id="bs-lock-sel">🔒 Lock picked</button><button class="ghost-btn" id="bs-unlock-all">Unlock all</button>
       <label title="Only the picked joints move; every other joint holds its first-keyframe angle"><input type="checkbox" id="bs-iso" ${S.isolate ? 'checked' : ''}> Isolate picked</label></div>
     <div class="bs-row">${Object.keys(LIMBS).map((n) => `<button class="ghost-btn bs-limb" data-limb="${n}">🔒 ${n}</button>`).join('')}</div>
     <div id="bs-sliders"></div>`;
  host.querySelectorAll('[data-j]').forEach((bt) => (bt.onclick = () => pickJoint(bt.dataset.j)));
  $('#bs-multi').onchange = (e) => { S.multi = e.target.checked; };
  $('#bs-lock-sel').onclick = () => { if (!S.sel.size) return toast('Pick joints first (click bones with 🦴 or the chips above).'); [...S.sel].forEach((j) => JBY[j].keys.forEach(([k]) => S.locks.set(k, +(S.pose[k] ?? 0).toFixed(2)))); renderJoints(); S.dirty = true; };
  $('#bs-unlock-all').onclick = () => { S.locks.clear(); renderJoints(); S.dirty = true; };
  $('#bs-iso').onchange = (e) => { S.isolate = e.target.checked; S.isoBase = { ...(S.clip.frames[0]?.p || {}) }; if (S.isolate && !S.sel.size) toast('Pick the joints that should move.'); S.dirty = true; };
  host.querySelectorAll('[data-limb]').forEach((bt) => (bt.onclick = () => { const js = LIMBS[bt.dataset.limb]; const all = js.every((j) => JBY[j].keys.every(([k]) => S.locks.has(k))); js.forEach((j) => JBY[j].keys.forEach(([k]) => (all ? S.locks.delete(k) : S.locks.set(k, +(S.pose[k] ?? 0).toFixed(2))))); renderJoints(); S.dirty = true; }));
  renderSliders();
}
function renderSliders() {
  const host = $('#bs-sliders'); if (!host) return;
  const js = S.sel.size ? [...S.sel] : [];
  if (!js.length) { host.innerHTML = '<p class="fine muted">Pick a joint (chips above, or 🦴 then click a bone) to pose it with sliders.</p>'; return; }
  host.innerHTML = js.map((id) => { const j = JBY[id]; return `<div class="bs-jed"><b>${esc(j.label)}</b>${j.keys.map(([k, lab, lo, hi]) => `<div class="bs-sl"><span>${esc(lab)}</span>
    <input type="range" min="${lo}" max="${hi}" step="1" data-k="${k}" value="${Math.round(S.pose[k] ?? 0)}"><span class="bs-num"><input type="number" class="mono" data-kn="${k}" value="${Math.round(S.pose[k] ?? 0)}" min="${lo}" max="${hi}">°</span>
    <button class="bs-lk${S.locks.has(k) ? ' on' : ''}" data-lk="${k}" title="Lock this axis">${S.locks.has(k) ? '🔒' : '🔓'}</button></div>`).join('')}</div>`; }).join('')
    + '<p class="fine muted">Editing at a keyframe (◆) changes that keyframe. Between keyframes, press <b>+ Key</b> to keep the pose.</p>';
  const set = (k, v) => {
    if (S.locks.has(k)) S.locks.set(k, v);
    const i = exactKey(S.t);
    if (i >= 0 && !S.playing) { if (!S._editSnap) { snapshot(); S._editSnap = true; setTimeout(() => { S._editSnap = false; }, 800); } S.clip.frames[i].p[k] = v; }
    else { S.work = S.work && Math.abs(S.work.t - S.t) < 0.005 ? S.work : { t: S.t, p: {} }; S.work.p[k] = v; S.playing = false; syncPlay(); }
    S.dirty = true;
  };
  host.querySelectorAll('[data-k]').forEach((r) => (r.oninput = () => { set(r.dataset.k, +r.value); const n = host.querySelector(`[data-kn="${r.dataset.k}"]`); if (n) n.value = r.value; }));
  host.querySelectorAll('[data-kn]').forEach((r) => (r.onchange = () => { set(r.dataset.kn, +r.value); const s = host.querySelector(`[data-k="${r.dataset.kn}"]`); if (s) s.value = r.value; }));
  host.querySelectorAll('[data-lk]').forEach((bt) => (bt.onclick = () => { const k = bt.dataset.lk; if (S.locks.has(k)) S.locks.delete(k); else S.locks.set(k, +(S.pose[k] ?? 0).toFixed(2)); renderJoints(); S.dirty = true; }));
}
function syncSliders() {
  const host = $('#bs-sliders'); if (!host || host.contains(document.activeElement)) return;
  host.querySelectorAll('[data-k]').forEach((r) => { r.value = Math.round(S.pose[r.dataset.k] ?? 0); });
  host.querySelectorAll('[data-kn]').forEach((r) => { r.value = Math.round(S.pose[r.dataset.kn] ?? 0); });
}

// ---------------------------------------------------------------- annotations: select / edit / delete / auto copy
function selectAnn(id) { S.annSel = id; S.objSel = null; renderAnnEditor(); renderObjEditor(); }
function delAnn(id) { snapshot(); S.clip.ann = S.clip.ann.filter((a) => a.id !== id && a.force !== id); if (S.annSel === id) S.annSel = null; rebuildAnn(); renderAnnEditor(); }
function renderAnnEditor() {
  const host = $('#bs-ann'); if (!host) return;
  const list = S.clip.ann;
  const name = (a) => `${{ force: '➜', oblique: '↗', rot: '⟳', point: '•', text: 'T', lever: '⊥', angle: '∠' }[a.type]} ${esc(a.label || a.type)}`;
  const kSel = (a) => `<select id="bs-ann-k"><option value="all" ${a.k === 'all' ? 'selected' : ''}>All frames</option>${S.clip.frames.map((fr, i) => `<option value="${i}" ${a.k === i ? 'selected' : ''}>Key ${i + 1} (${fr.t.toFixed(2)} s)${fr.note ? ' ' + esc(fr.note) : ''}</option>`).join('')}</select>`;
  const a = list.find((x) => x.id === S.annSel);
  let ed = '';
  if (a) {
    const N = annN(a);
    ed = `<div class="bs-aed"><div class="bs-row"><b>${name(a)}</b><button class="ghost-btn" id="bs-ann-del">Delete</button></div>
      <label>Label <input id="bs-ann-label" value="${esc(a.label || '')}"></label>
      <div class="bs-row"><label>Shown on ${kSel(a)}</label><label>Colour <input type="color" id="bs-ann-col" value="${a.color || '#ffffff'}"></label></div>
      ${a.type === 'force' || a.type === 'oblique' ? `<div class="bs-row"><label>Size <input type="number" id="bs-ann-N" value="${f(N, 1)}" step="1" min="0" class="mono"> N</label><small>= ${f(N / bw(), 2)} × body weight (${f(biomechState().mass, 0)} kg)</small></div>
        <div class="bs-row"><label><input type="checkbox" id="bs-ann-comps" ${a.comps || a.type === 'oblique' ? 'checked' : ''}> Show horizontal + vertical parts</label><label><input type="checkbox" id="bs-ann-tip" ${a.tip ? 'checked' : ''}> Arrow ends at the point (push)</label>
          ${a.at?.seg ? `<label title="On: the arrow turns with the bone it is drawn on (a muscle pull). Off: it keeps its direction in space (gravity, the floor)."><input type="checkbox" id="bs-ann-follow" ${a.follow ? 'checked' : ''}> Turns with the bone</label>` : ''}</div>
        <div class="bs-row">Direction: <button class="ghost-btn" data-dir="0,1,0">↑ up</button><button class="ghost-btn" data-dir="0,-1,0">↓ down</button><button class="ghost-btn" data-dir="0,0,1">forward</button><button class="ghost-btn" data-dir="0,0,-1">back</button><button class="ghost-btn" data-dir="1,0,0">left</button><button class="ghost-btn" data-dir="-1,0,0">right</button></div>
        <div class="bs-row"><label>Tilt from vertical <input type="number" id="bs-ann-tilt" value="${f(THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, annDir(a).y)))), 0)}" class="mono" step="5">°</label><small>forward/back plane</small></div>` : ''}
      ${a.type === 'rot' ? `<div class="bs-row"><label>Turn <input type="number" id="bs-ann-sweep" value="${a.sweep ?? 120}" class="mono" step="10">°</label><label>Axis <select id="bs-ann-axis">${[['left', 'side-to-side (sagittal plane)'], ['ant', 'front-to-back (frontal plane)'], ['up', 'vertical (transverse plane)'], ['view', 'as drawn on screen']].map(([v, l]) => `<option value="${v}" ${(a.axisB || 'left') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <div class="bs-row"><label>Size <input type="number" id="bs-ann-r" value="${a.r ?? 0.13}" step="0.01" class="mono"> m</label><label>Moment <input type="number" id="bs-ann-Nm" value="${a.Nm ?? ''}" step="1" class="mono" placeholder="optional"> N·m</label></div>` : ''}
      ${a.type === 'lever' && a.calc ? `<p class="fine">Lever arm <b class="mono">${f(a.calc.r, 3)} m</b>, torque <b class="mono">${f(a.calc.tau, 1)} N·m</b> (force × perpendicular distance from the joint centre to the force line).</p>` : ''}
    </div>`;
  }
  host.innerHTML = `${ed}<div class="bs-alist">${list.length ? list.map((x) => `<button class="bs-ai${x.id === S.annSel ? ' on' : ''}" data-ai="${x.id}">${name(x)} <small>${x.k === 'all' ? 'all' : `key ${x.k + 1}`}</small></button>`).join('') : '<p class="fine muted">No drawings yet. Pick a drawing tool on the stage (➜ ↗ ⟳ • T ⊥ ∠).</p>'}</div>
    <div class="bs-row"><button class="ghost-btn" id="bs-auto-copy" title="Copy the estimated ground reaction, body weight and joint moments of this frame as arrows you can edit">⇩ Make auto forces editable (this frame)</button><button class="ghost-btn" id="bs-ann-clear">Clear this frame</button></div>`;
  host.querySelectorAll('[data-ai]').forEach((bt) => (bt.onclick = () => selectAnn(bt.dataset.ai)));
  $('#bs-auto-copy').onclick = autoCopy;
  $('#bs-ann-clear').onclick = () => { const k = keyAt(S.t); snapshot(); S.clip.ann = S.clip.ann.filter((x) => x.k !== k); rebuildAnn(); renderAnnEditor(); };
  if (!a) return;
  const upd = (fn, rebuild = false) => { if (!S._annSnap) { snapshot(); S._annSnap = true; setTimeout(() => { S._annSnap = false; }, 800); } fn(); if (rebuild) rebuildAnn(); S.dirty = true; };
  $('#bs-ann-del').onclick = () => delAnn(a.id);
  $('#bs-ann-label').oninput = (e) => upd(() => { a.label = e.target.value; });
  $('#bs-ann-label').onchange = () => renderAnnEditor();
  $('#bs-ann-col').oninput = (e) => upd(() => { a.color = e.target.value; }, true);
  $('#bs-ann-k').onchange = (e) => upd(() => { a.k = e.target.value === 'all' ? 'all' : +e.target.value; });
  const n = $('#bs-ann-N'); if (n) n.onchange = (e) => upd(() => { a.N = Math.max(0, +e.target.value); delete a.bw; });
  const c = $('#bs-ann-comps'); if (c) c.onchange = (e) => upd(() => { a.comps = e.target.checked; if (!a.comps && a.type === 'oblique') a.type = 'force'; }, true);
  const tp = $('#bs-ann-tip'); if (tp) tp.onchange = (e) => upd(() => { a.tip = e.target.checked; });
  const fo = $('#bs-ann-follow'); if (fo) fo.onchange = (e) => upd(() => { const d = annDir(a); a.follow = e.target.checked; if (a.follow) { a.segDir = d.clone().applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(L.M.get(a.at.seg)).invert()).toArray(); } else { a.dir = d.toArray(); } delete a.dirB; });
  host.querySelectorAll('[data-dir]').forEach((bt) => (bt.onclick = () => upd(() => { a.dirB = bt.dataset.dir.split(',').map(Number); delete a.dir; a.follow = false; })));
  const tl = $('#bs-ann-tilt'); if (tl) tl.onchange = (e) => upd(() => { const th = THREE.MathUtils.degToRad(+e.target.value); const d = annDir(a); const fw = d.z * L.atlas.anchors.anterior >= 0 ? 1 : -1; a.dirB = [0, Math.cos(th), Math.sin(th) * fw]; delete a.dir; a.follow = false; });
  const sw = $('#bs-ann-sweep'); if (sw) sw.onchange = (e) => upd(() => { a.sweep = +e.target.value; }, true);
  const ax = $('#bs-ann-axis'); if (ax) ax.onchange = (e) => upd(() => { a.axisB = e.target.value; if (a.axisB === 'view') a.axisW = L.camera.getWorldDirection(V()).negate().toArray(); });
  const rr = $('#bs-ann-r'); if (rr) rr.onchange = (e) => upd(() => { a.r = Math.max(0.03, +e.target.value); }, true);
  const nm = $('#bs-ann-Nm'); if (nm) nm.onchange = (e) => upd(() => { a.Nm = e.target.value === '' ? null : +e.target.value; });
}
function autoCopy() {
  const B = biomechState(); if (!B.on || !B.last || B.last.blocked) { setAuto(true); return toast('Auto forces were off; turned on. Press again once the arrows appear.'); }
  const r = B.last, k = keyAt(S.t); snapshot();
  S.clip.ann = S.clip.ann.filter((a) => !(a.k === k && /\(auto\)$/.test(a.label || '')));
  for (const s of ['l', 'r']) { const F = r.grf[s]; if (F.length() / r.bodyWeightN < 0.02) continue; S.clip.ann.push(A('force', { at: { foot: s }, dir: F.clone().normalize().applyQuaternion(groundQ()).toArray(), N: +F.length().toFixed(1), label: `Ground reaction ${s.toUpperCase()} (auto)`, comps: true, k })); }
  S.clip.ann.push(A('force', { at: { com: 1 }, dirB: [0, -1, 0], N: +r.bodyWeightN.toFixed(1), label: 'Body weight (auto)', k }));
  const JN = { lumbar: 'v_L5' };
  for (const row of r.rows || []) {
    const p = row.parts.find((x) => x.plane === 'sagittal'); if (!p || Math.abs(p.moment) / B.mass < 0.05) continue;
    const ext = /extensor|plantar|abductor/.test(p.agonist);
    S.clip.ann.push(A('rot', { at: { J: JN[row.id] || row.id }, axisB: 'left', sweep: ext ? -110 : 110, Nm: +Math.abs(p.moment).toFixed(1), color: ext ? '#ff8a1f' : '#29d9ff', label: `${row.id.replace('_', ' ')} moment (auto)`, k }));
  }
  rebuildAnn(); renderAnnEditor(); toast('Auto forces of this frame copied as editable arrows.');
}
function groundQ() { return new THREE.Quaternion(); } // analyse() works in the same world axes as the twin
function setAuto(on) {
  S.auto = on; const cb = $('#bio-on'), sh = $('#bio-show');
  if (cb && cb.checked !== on) { cb.checked = on; cb.dispatchEvent(new Event('change')); }
  if (on && sh && !sh.checked) { sh.checked = true; sh.dispatchEvent(new Event('change')); }
  const me = $('#bs-auto'); if (me) me.checked = on; S.dirty = true;
}

// ---------------------------------------------------------------- objects UI
function selectObj(id) { S.objSel = id; S.annSel = null; renderObjEditor(); renderAnnEditor(); poseObjects(); }
function delObj(id) { snapshot(); S.clip.objects = S.clip.objects.filter((o) => o.id !== id); S.wraps = S.wraps.filter((w) => w.obj !== id); if (S.objSel === id) S.objSel = null; rebuildObjects(); renderObjList(); renderObjEditor(); }
function addObj(type) { snapshot(); const o = { id: uid(), type, pos: [0.25, 0.5], size: [...OBJ_DEF[type]], color: '#8fa8c8', mass: 5, rotY: 0, elev: 0 }; S.clip.objects.push(o); rebuildObjects(); selectObj(o.id); renderObjList(); }
function renderObjList() {
  const host = $('#bs-objlist'); if (!host) return;
  host.innerHTML = S.clip.objects.length ? S.clip.objects.map((o) => `<button class="bs-ai${o.id === S.objSel ? ' on' : ''}" data-oi="${o.id}">${esc(OBJ_TYPES[o.type])}${o.follow ? ' <small>(in hand)</small>' : ''}</button>`).join('') : '<p class="fine muted">No objects.</p>';
  host.querySelectorAll('[data-oi]').forEach((bt) => (bt.onclick = () => selectObj(bt.dataset.oi)));
}
function renderObjEditor() {
  const host = $('#bs-objed'); if (!host) return;
  const o = S.clip.objects.find((x) => x.id === S.objSel);
  if (!o) { host.innerHTML = ''; return; }
  const sz = o.size || OBJ_DEF[o.type], pos = o.pos || [0, 0];
  host.innerHTML = `<div class="bs-aed"><div class="bs-row"><b>${esc(OBJ_TYPES[o.type])}</b><button class="ghost-btn" id="bs-o-big">＋ bigger</button><button class="ghost-btn" id="bs-o-small">－ smaller</button><button class="ghost-btn" id="bs-o-del">Delete</button></div>
    <div class="bs-grid3"><label>Width <input type="number" step="0.01" min="0.01" data-sz="0" value="${sz[0]}" class="mono"> m</label><label>Height <input type="number" step="0.01" min="0.01" data-sz="1" value="${sz[1]}" class="mono"> m</label><label>Depth <input type="number" step="0.01" min="0.01" data-sz="2" value="${sz[2]}" class="mono"> m</label></div>
    ${o.follow ? '<p class="fine muted">Held in the hand: moves with the wrist.</p>' : `<div class="bs-grid3"><label>Side <input type="number" step="0.05" id="bs-o-x" value="${f(pos[0], 2)}" class="mono"> m</label><label>Front <input type="number" step="0.05" id="bs-o-z" value="${f(pos[1], 2)}" class="mono"> m</label><label>Raise <input type="number" step="0.05" id="bs-o-e" value="${o.elev || 0}" class="mono"> m</label></div>
    <div class="bs-row"><label>Turn <input type="range" min="-180" max="180" id="bs-o-r" value="${o.rotY || 0}"></label></div>`}
    <div class="bs-row"><label>Colour <input type="color" id="bs-o-c" value="${o.color || '#8fa8c8'}"></label><label>Opacity <input type="range" min="0.15" max="1" step="0.05" id="bs-o-op" value="${o.opacity ?? 1}"></label><label>Mass <input type="number" id="bs-o-m" value="${o.mass ?? 5}" class="mono" step="0.5"> kg</label></div>
    <div class="bs-row">Shape around it: <button class="ghost-btn" data-wrap="box">▢ box</button><button class="ghost-btn" data-wrap="sphere">◯ sphere</button><button class="ghost-btn" data-wrap="none">none</button>
      <button class="ghost-btn" id="bs-o-w" title="Add a weight arrow (mass × 9.81) at this object">⇩ weight arrow</button></div></div>`;
  const upd = (fn) => { if (!S._objSnap) { snapshot(); S._objSnap = true; setTimeout(() => { S._objSnap = false; }, 800); } fn(); poseObjects(); };
  host.querySelectorAll('[data-sz]').forEach((i) => (i.onchange = () => upd(() => { o.size = [...sz]; o.size[+i.dataset.sz] = Math.max(0.01, +i.value); })));
  $('#bs-o-big').onclick = () => { upd(() => { o.size = sz.map((x) => +(x * 1.2).toFixed(3)); }); renderObjEditor(); };
  $('#bs-o-small').onclick = () => { upd(() => { o.size = sz.map((x) => +(x / 1.2).toFixed(3)); }); renderObjEditor(); };
  $('#bs-o-del').onclick = () => delObj(o.id);
  const x = $('#bs-o-x'); if (x) { x.onchange = () => upd(() => { o.pos = [+x.value, pos[1]]; }); $('#bs-o-z').onchange = (e) => upd(() => { o.pos = [pos[0], +e.target.value]; }); $('#bs-o-e').onchange = (e) => upd(() => { o.elev = +e.target.value; }); $('#bs-o-r').oninput = (e) => upd(() => { o.rotY = +e.target.value; }); }
  $('#bs-o-c').oninput = (e) => upd(() => { o.color = e.target.value; objGroup.children.find((c) => c.userData.id === o.id)?.material.color.set(o.color); });
  $('#bs-o-op').oninput = (e) => upd(() => { o.opacity = +e.target.value; const m = objGroup.children.find((c) => c.userData.id === o.id)?.material; if (m) { m.opacity = o.opacity; m.transparent = o.opacity < 1; m.needsUpdate = true; } });
  $('#bs-o-m').onchange = (e) => upd(() => { o.mass = Math.max(0, +e.target.value); });
  host.querySelectorAll('[data-wrap]').forEach((bt) => (bt.onclick = () => { S.wraps = S.wraps.filter((w) => w.obj !== o.id); if (bt.dataset.wrap !== 'none') S.wraps.push({ obj: o.id, shape: bt.dataset.wrap }); }));
  $('#bs-o-w').onclick = () => { snapshot(); const m = o.mass ?? 5; S.clip.ann.push(A('force', { at: { obj: o.id, p: [0, 0, 0] }, dirB: [0, -1, 0], N: +(m * G).toFixed(2), label: `Weight ${m} kg × 9.81`, k: 'all' })); rebuildAnn(); renderAnnEditor(); };
}

// ---------------------------------------------------------------- card UI
function buildCard(card) {
  card.innerHTML = `<div class="card-h"><h2>Biomechanics Studio 4D</h2><button id="bs-start" class="ghost-btn">▶ Open studio</button></div>
    <p class="fine">Stop any frame, lock joints bone-to-bone, draw forces, turning moments and lever arms on the skeleton, add objects, and save or record the clip. Built-in clips are <b>illustrative keyframes</b> (schematic angles, not measured motion).</p>
    <div id="bs-body" hidden>
      <div class="bs-row"><label>Clip <select id="bs-clip"></select></label><button class="ghost-btn" id="bs-new">New</button></div>
      <p id="bs-desc" class="fine muted"></p>
      <div class="bs-row"><label><input type="checkbox" id="bs-auto"> Auto forces (estimated)</label><label><input type="checkbox" id="bs-dyn"> Include acceleration (dynamic)</label><label><input type="checkbox" id="bs-bos" checked> Base of support</label></div>
      <div id="bs-live" class="fine mono"></div>
      <div class="bs-tabs" role="tablist">${[['joints', 'Joints & locks'], ['draw', 'Drawings'], ['scene', 'Floor & objects'], ['keys', 'Keyframes'], ['save', 'Save & video'], ['learn', 'Static → dynamic']].map(([id, l], i) => `<button data-tab="${id}" class="${i ? '' : 'on'}" role="tab">${l}</button>`).join('')}</div>
      <section data-pane="joints"><div id="bs-joints"></div></section>
      <section data-pane="draw" hidden><div id="bs-ann"></div><div class="bs-row"><label>Arrow scale <input type="range" id="bs-ascale" min="0.5" max="8" step="0.5" value="1"></label><span id="bs-ascale-v" class="mono">1×</span></div><p class="fine muted">Drawing tools are on the stage (top left). Arrows drawn on a bone move with that bone. Arrow length = size ÷ body weight × 0.9 m × arrow scale.</p></section>
      <section data-pane="scene" hidden>
        <h4 class="gl-h">Floor</h4><div class="bs-grid3"><label>Size <input type="range" id="bs-fl-r" min="0.5" max="4" step="0.1"></label><label>Colour <input type="color" id="bs-fl-c"></label><label>Opacity <input type="range" id="bs-fl-o" min="0" max="1" step="0.05"></label></div>
        <div class="bs-row"><label><input type="checkbox" id="bs-fl-g"> Grid</label><label><input type="checkbox" id="bs-fl-v"> Floor visible</label></div>
        <h4 class="gl-h">Objects</h4><div class="bs-row">${Object.entries(OBJ_TYPES).map(([k, l]) => `<button class="ghost-btn" data-add="${k}">＋ ${l}</button>`).join('')}</div>
        <div id="bs-objlist" class="bs-alist"></div><div id="bs-objed"></div>
        <h4 class="gl-h">Shape around bones</h4><div class="bs-row"><button class="ghost-btn" id="bs-wrap-j">▢ Box around picked joints' bones</button><button class="ghost-btn" id="bs-wrap-js">◯ Sphere</button><button class="ghost-btn" id="bs-wrap-clear">Clear shapes</button></div>
      </section>
      <section data-pane="keys" hidden><div id="bs-keyed"></div></section>
      <section data-pane="save" hidden>
        <div class="bs-row"><label>Name <input id="bs-name"></label><button class="ghost-btn" id="bs-save">💾 Save in this browser</button></div>
        <div class="bs-row"><button class="ghost-btn" id="bs-export">⇩ Export clip (.json)</button><label class="ghost-btn">⇧ Import clip<input type="file" id="bs-import" accept=".json,application/json" hidden></label><button class="ghost-btn" id="bs-delclip">Delete saved clip</button></div>
        <div class="bs-row"><button class="ghost-btn" id="bs-rec2">● Record clip to video</button><button class="ghost-btn" id="bs-snap2">📷 Snapshot PNG</button></div>
        <div id="bs-videos"></div>
        <p class="fine muted">Clips are kept in this browser only (localStorage) until you export them. Videos are made in the browser (WebM) and never uploaded.</p>
      </section>
      <section data-pane="learn" hidden><div id="bs-explain"><p class="muted">Loading…</p></div></section>
    </div>`;
  $('#bs-start').onclick = () => (S.on ? stop() : start());
  card.querySelectorAll('[data-tab]').forEach((bt) => (bt.onclick = () => { card.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === bt)); card.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== bt.dataset.tab; }); }));
  $('#bs-clip').onchange = (e) => loadClip(e.target.value);
  $('#bs-new').onclick = () => { const c = { id: `u_${uid()}`, name: 'My clip', desc: 'Your own clip.', frames: [{ t: 0, p: {} }, { t: 2, p: {} }], dur: 2, ann: [], objects: [], floor: clone(PRESETS[0].floor) }; const list = userClips(); list.push(c); if (saveUserClips(list)) { fillClipSelect(); loadClip(c.id); } };
  $('#bs-auto').onchange = (e) => setAuto(e.target.checked);
  $('#bs-dyn').onchange = (e) => { const d = $('#bio-dyn'); if (d) { d.checked = e.target.checked; d.dispatchEvent(new Event('change')); } };
  $('#bs-bos').onchange = (e) => { S.bos = e.target.checked; };
  $('#bs-ascale').oninput = (e) => { S.arrowScale = +e.target.value; $('#bs-ascale-v').textContent = `${S.arrowScale}×`; if (S.clip) S.clip.arrowScale = S.arrowScale; };
  const fl = (fn) => { if (!S._flSnap) { snapshot(); S._flSnap = true; setTimeout(() => { S._flSnap = false; }, 800); } fn(S.clip.floor); applyFloor(S.clip.floor); };
  $('#bs-fl-r').oninput = (e) => fl((x) => { x.r = +e.target.value; }); $('#bs-fl-c').oninput = (e) => fl((x) => { x.color = e.target.value; });
  $('#bs-fl-o').oninput = (e) => fl((x) => { x.opacity = +e.target.value; }); $('#bs-fl-g').onchange = (e) => fl((x) => { x.grid = e.target.checked; }); $('#bs-fl-v').onchange = (e) => fl((x) => { x.visible = e.target.checked; });
  card.querySelectorAll('[data-add]').forEach((bt) => (bt.onclick = () => addObj(bt.dataset.add)));
  const wrapJ = (shape) => { if (!S.sel.size) return toast('Pick joints first (Joints & locks tab).'); [...S.sel].forEach((j) => S.wraps.push({ joint: j, shape, color: '#4cc9f0' })); };
  $('#bs-wrap-j').onclick = () => wrapJ('box'); $('#bs-wrap-js').onclick = () => wrapJ('sphere'); $('#bs-wrap-clear').onclick = () => { S.wraps = []; };
  $('#bs-save').onclick = saveClip; $('#bs-export').onclick = exportClip; $('#bs-import').onchange = importClip; $('#bs-delclip').onclick = deleteClip;
  $('#bs-rec2').onclick = () => (S.rec ? stopRecording() : startRecording(true)); $('#bs-snap2').onclick = snapshotPng;
  fillClipSelect();
}
function fillClipSelect() {
  const u = userClips();
  $('#bs-clip').innerHTML = `<optgroup label="Built-in (illustrative)">${PRESETS.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>${u.length ? `<optgroup label="Saved in this browser">${u.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>` : ''}`;
  if (S.clip) $('#bs-clip').value = S.clip.id;
}
function renderAll() {
  $('#bs-desc').textContent = `${S.clip.desc || ''}${S.clip.builtin ? ' Built-in: edits are kept when you save a copy.' : ''}`;
  $('#bs-name').value = S.clip.builtin ? `${S.clip.name} (my copy)` : S.clip.name;
  const fl = S.clip.floor; $('#bs-fl-r').value = fl.r ?? 0.9; $('#bs-fl-c').value = fl.color || '#0b1a30'; $('#bs-fl-o').value = fl.opacity ?? 0.75; $('#bs-fl-g').checked = fl.grid !== false; $('#bs-fl-v').checked = fl.visible !== false;
  $('#bs-loop').checked = S.loop; renderJoints(); renderAnnEditor(); renderObjList(); renderObjEditor(); renderKeyEditor(); syncPlay();
}
function renderKeyEditor() {
  const host = $('#bs-keyed'); if (!host) return;
  host.innerHTML = `<table class="bs-ktable"><thead><tr><th>#</th><th>Time s</th><th>Note</th><th>Lift cm</th><th></th></tr></thead><tbody>${S.clip.frames.map((fr, i) => `<tr><td>${i + 1}</td><td><input type="number" step="0.05" min="0" data-kt="${i}" value="${fr.t}" class="mono"></td><td><input data-kn2="${i}" value="${esc(fr.note || '')}" placeholder="e.g. push-off"></td><td><input type="number" step="1" min="0" data-kl="${i}" value="${fr.lift || 0}" class="mono" title="Raise the body off the floor (flight phase)"></td><td><button class="ghost-btn" data-kg="${i}">Go</button></td></tr>`).join('')}</tbody></table>
    <div class="bs-row"><label>Clip length <input type="number" id="bs-dur" step="0.1" min="0.1" value="${S.clip.dur}" class="mono"> s</label><button class="ghost-btn" id="bs-even">Space keys evenly</button></div>
    <p class="fine muted">Between keyframes the pose eases smoothly. Locks and Isolate apply on top of the keyframes while playing.</p>`;
  const upd = (fn) => { snapshot(); fn(); S.dirty = true; };
  host.querySelectorAll('[data-kt]').forEach((i) => (i.onchange = () => upd(() => { S.clip.frames[+i.dataset.kt].t = Math.max(0, +i.value); S.clip.frames.sort((a, c) => a.t - c.t); S.clip.dur = Math.max(S.clip.dur, S.clip.frames[S.clip.frames.length - 1].t); renderKeyEditor(); })));
  host.querySelectorAll('[data-kn2]').forEach((i) => (i.onchange = () => upd(() => { S.clip.frames[+i.dataset.kn2].note = i.value; })));
  host.querySelectorAll('[data-kl]').forEach((i) => (i.onchange = () => upd(() => { S.clip.frames[+i.dataset.kl].lift = Math.max(0, +i.value); })));
  host.querySelectorAll('[data-kg]').forEach((bt) => (bt.onclick = () => seek(S.clip.frames[+bt.dataset.kg].t)));
  $('#bs-dur').onchange = (e) => upd(() => { const d = Math.max(0.1, +e.target.value), s = d / Math.max(0.001, S.clip.dur); S.clip.frames.forEach((fr) => { fr.t = +(fr.t * s).toFixed(3); }); S.clip.dur = d; renderKeyEditor(); });
  $('#bs-even').onclick = () => upd(() => { const n = S.clip.frames.length; S.clip.frames.forEach((fr, i) => { fr.t = n > 1 ? +((S.clip.dur * i) / (n - 1)).toFixed(3) : 0; }); renderKeyEditor(); });
}
function renderLive() {
  const el = $('#bs-live'); if (!el || !S.on) return;
  const B = biomechState(), r = B.last, k = keyAt(S.t), note = S.clip.frames[k]?.note;
  const locks = [...new Set([...S.locks.keys()].map((x) => KEY2J[x]))];
  el.innerHTML = `${S.playing ? '▶ moving' : '⏸ stopped'} · key ${k + 1}${note ? ` (${esc(note)})` : ''}${S.bosInside == null ? '' : ` · centre of mass <b class="${S.bosInside ? 'good' : 'poor'}">${S.bosInside ? 'over' : 'outside'}</b> base of support`}
    ${B.on && r && !r.blocked ? `<br>ground reaction L <b>${f(r.grf.l.length(), 0)} N</b> · R <b>${f(r.grf.r.length(), 0)} N</b> · body weight ${f(r.bodyWeightN, 0)} N ${B.dyn && S.playing ? '(dynamic)' : '(quasi-static)'}` : ''}
    ${locks.length ? `<br>🔒 ${locks.map((j) => esc(JBY[j].label.split(' (')[0])).join(', ')}` : ''}${S.isolate ? ' · isolate on' : ''}`;
}

// ---------------------------------------------------------------- save / export / import / delete
function saveClip() {
  const name = ($('#bs-name').value || 'My clip').trim().slice(0, 80);
  const list = userClips(); const c = clone({ ...S.clip, name, builtin: false });
  if (S.clip.builtin || !list.some((x) => x.id === S.clip.id)) c.id = `u_${uid()}`;
  const i = list.findIndex((x) => x.id === c.id); if (i >= 0) list[i] = c; else list.push(c);
  if (saveUserClips(list)) { S.clip = c; fillClipSelect(); renderAll(); toast(`Saved "${name}" in this browser.`); }
}
function exportClip() {
  const blob = new Blob([JSON.stringify({ kind: 'meridian-biomech-clip', version: 1, clip: S.clip }, null, 1)], { type: 'application/json' });
  download(blob, `${(S.clip.name || 'clip').replace(/[^\w-]+/g, '_')}.json`);
}
function importClip(e) {
  const file = e.target.files?.[0]; if (!file) return;
  file.text().then((t) => {
    const d = JSON.parse(t), c = d.clip || d;
    if (!Array.isArray(c.frames) || !c.frames.length) throw new Error('no keyframes in that file');
    c.id = `u_${uid()}`; c.builtin = false; c.ann = c.ann || []; c.objects = c.objects || []; c.dur = c.dur || c.frames[c.frames.length - 1].t;
    const list = userClips(); list.push(c); if (saveUserClips(list)) { fillClipSelect(); loadClip(c.id); toast(`Imported "${c.name || 'clip'}".`); }
  }).catch((err) => toast(`Could not import: ${err.message}`)).finally(() => { e.target.value = ''; });
}
function deleteClip() {
  if (S.clip.builtin) return toast('Built-in clips cannot be deleted.');
  const list = userClips().filter((x) => x.id !== S.clip.id); if (saveUserClips(list)) { fillClipSelect(); loadClip('squat'); toast('Saved clip deleted.'); }
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }

// ---------------------------------------------------------------- video + snapshot
function startRecording(once) {
  if (!window.MediaRecorder) return toast('This browser cannot record video (MediaRecorder missing).');
  const src = L.renderer.domElement, r = src.getBoundingClientRect(), sc = Math.min(2, 1280 / Math.max(1, r.width));
  const cv = document.createElement('canvas'); cv.width = Math.round(r.width * sc / 2) * 2; cv.height = Math.round(r.height * sc / 2) * 2;
  const ctx = cv.getContext('2d'), stream = cv.captureStream(30);
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : {}), chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    const blob = new Blob(chunks, { type: 'video/webm' }), url = URL.createObjectURL(blob), name = `${(S.clip.name || 'clip').replace(/[^\w-]+/g, '_')}_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.webm`;
    S.videos.unshift({ url, name, size: blob.size }); renderVideos(); toast(`Video ready: ${name} (${(blob.size / 1e6).toFixed(2)} MB).`);
  };
  S.rec = { rec, cv, ctx, once };
  if (once) { S.t = 0; S.simT += 1; S.playing = true; syncPlay(); }
  rec.start(250);
  ['#bs-rec', '#bs-rec2', '#bs-reclive'].forEach((s) => { const bt = $(s); if (bt) { bt.textContent = '■ Stop recording'; bt.classList.add('rec'); } });
}
function stopRecording() {
  if (!S.rec) return; const { rec } = S.rec; S.rec = null;
  try { rec.stop(); } catch { /* already stopped */ }
  $('#bs-rec').textContent = '● Record clip'; $('#bs-rec2').textContent = '● Record clip to video'; $('#bs-reclive').textContent = '● Record live';
  ['#bs-rec', '#bs-rec2', '#bs-reclive'].forEach((s) => $(s)?.classList.remove('rec'));
}
function renderVideos() {
  const host = $('#bs-videos'); if (!host) return;
  host.innerHTML = S.videos.length ? `<h4 class="gl-h">Videos made this session</h4>${S.videos.map((v, i) => `<div class="bs-vid"><video src="${v.url}" controls playsinline muted></video><a class="ghost-btn" href="${v.url}" download="${esc(v.name)}">⇩ ${esc(v.name)}</a> <small>${(v.size / 1e6).toFixed(2)} MB</small> <button class="ghost-btn" data-vdel="${i}">✕</button></div>`).join('')}` : '';
  host.querySelectorAll('[data-vdel]').forEach((bt) => (bt.onclick = () => { const v = S.videos.splice(+bt.dataset.vdel, 1)[0]; URL.revokeObjectURL(v.url); renderVideos(); }));
}
function snapshotPng() {
  const src = L.renderer.domElement, r = src.getBoundingClientRect();
  const cv = document.createElement('canvas'); cv.width = Math.round(r.width); cv.height = Math.round(r.height);
  S.rec = { cv, ctx: cv.getContext('2d'), snap: true };
  L.renderer.render(L.scene, L.camera); afterRender(); S.rec = null;
  cv.toBlob((bl) => bl && download(bl, `${(S.clip.name || 'frame').replace(/[^\w-]+/g, '_')}_${S.t.toFixed(2)}s.png`));
}

// ---------------------------------------------------------------- static → dynamic explainer
function renderExplain() {
  const host = $('#bs-explain'); if (!host || !S.explain) return;
  const ST = { stationary: 'Stationary', moving: 'Slow movement', dynamic: 'Dynamic' };
  host.innerHTML = `<p class="fine">${esc(S.explain.note)}</p>${['stationary', 'moving', 'dynamic'].map((st) => `<h4 class="gl-h">${ST[st]}</h4>${S.explain.steps.filter((s) => s.stage === st).map((s, i) => `
    <details class="bs-step"><summary><b>${esc(s.title)}</b></summary>
      ${s.quotes.map((q) => `<blockquote>“${esc(q.quote)}”</blockquote><p class="fine muted">${esc(q.src)}${q.section ? ` · ${esc(q.section)}` : ''} · ${esc(q.licence)}</p>`).join('')}
      <p class="fine"><b>On the model:</b> ${esc(s.look)}</p><button class="ghost-btn" data-show="${s.id}">▶ Show me</button></details>`).join('')}`).join('')}
    <p class="fine muted">${esc(S.explain.sources)}</p>`;
  host.querySelectorAll('[data-show]').forEach((bt) => (bt.onclick = () => {
    const s = S.explain.steps.find((x) => x.id === bt.dataset.show); start(); loadClip(s.demo);
    const fr = S.clip.frames[Math.min(s.key, S.clip.frames.length - 1)]; seek(fr.t); setAuto(true);
    if (s.stage === 'dynamic') { const d = $('#bs-dyn'); if (d && !d.checked) { d.checked = true; d.dispatchEvent(new Event('change')); } }
    toast(`${s.title}: ${s.look}`);
  }));
}

// ---------------------------------------------------------------- small helpers
let toastT = 0;
function toast(msg) {
  let el = $('#bs-toast'); if (!el) { el = document.createElement('div'); el.id = 'bs-toast'; el.className = 'bs-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3800);
}
if (typeof window !== 'undefined') window.__bioStudio = { S, PRESETS, JOINTS, loadClip, start, stop, seek };
