// Motion Lab -> Movement lessons, part 2: motions the measured lessons cannot cover, and movements of several joints at once.
//
//  Single motions (forearm rotation, shoulder blade, subtalar joint, toes, arch, grip, pelvic tilt, breathing): the twin
//  moves through the range (js/rig_extras.js and the pelvis of commanded()); the muscles shown are the textbook movers of
//  that motion (js/anatomy_maps.js MUSCLE_ACTIONS, grade shown), matched to the model's meshes by name.
//  Combined movements: several joints follow keyframes (or a cycle) together. For every joint that has a measured lesson,
//  the muscle roles come from that lesson's own geometry: a muscle whose moment arm at the joint's CURRENT angle has the
//  same sign as the joint's motion is shortening (moving it, orange); the opposite sign is lengthening (blue). The moment
//  arms are measured with that joint moved from its own lesson's start position, not inside the combined pose, and no
//  load sharing between muscles is estimated. Joints with no measured lesson use the textbook movers.
//  Keyframe angles are teaching values (rounded, typical), not measurements of a person.
import * as THREE from 'three';
import { labState, labDrive, labHooks, labClearExtras } from './motion_lab.js';
import { MUSCLE_ACTIONS } from './anatomy_maps.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ single motions (textbook movers)
// p: pose key ('#' = side); range in degrees, or 0..1 for unit '%'; act: [action when the value rises, when it falls]
export const SINGLES = [
  { id: 's_fore_rot', name: 'Forearm pronation / supination', p: '#ForeRot', range: [-80, 80], base: { '#Elbow': 90 }, pos: 'pronation', neg: 'supination', act: ['forearm_pronation', 'forearm_supination'] },
  { id: 's_scap_elev', name: 'Shoulder blade elevation / depression', p: '#ScapElev', range: [-10, 30], pos: 'elevation', neg: 'depression', act: ['scap_elevation', 'scap_depression'] },
  { id: 's_scap_prot', name: 'Shoulder blade protraction / retraction', p: '#ScapProt', range: [-15, 25], pos: 'protraction', neg: 'retraction', act: ['scap_protraction', 'scap_retraction'] },
  { id: 's_scap_up', name: 'Shoulder blade upward / downward rotation', p: '#ScapUp', range: [0, 50], pos: 'upward rotation', neg: 'downward rotation', act: ['scap_upward_rotation', 'scap_downward_rotation'] },
  { id: 's_foot_inv', name: 'Foot inversion / eversion', p: '#FootInv', range: [-15, 30], pos: 'inversion', neg: 'eversion', act: ['foot_inversion', 'foot_eversion'] },
  { id: 's_toes', name: 'Toe flexion / extension', p: '#Toe', range: [-40, 40], pos: 'flexion', neg: 'extension', act: ['toe_flexion', 'toe_extension'] },
  { id: 's_arch', name: 'Arch rise (short foot)', p: '#Arch', range: [0, 1], unit: '%', pos: 'arch rise', neg: 'arch lowering', act: ['arch_rise', null] },
  { id: 's_grip', name: 'Grip: fist / open hand', p: '#Grip', range: [0, 1], unit: '%', pos: 'closing', neg: 'opening', act: ['grip', 'finger_extension'] },
  { id: 's_pelvis_tilt', name: 'Pelvic tilt (anterior / posterior)', p: 'pelvisTilt', range: [-15, 20], mid: true, pos: 'anterior tilt', neg: 'posterior tilt', act: ['pelvis_anterior_tilt', 'pelvis_posterior_tilt'] },
  { id: 's_breath', name: 'Breathing: rib cage and diaphragm', p: 'breath', range: [0, 1], unit: '%', mid: true, pos: 'breathing in', neg: 'breathing out', act: ['inspiration', null] },
];

// ------------------------------------------------------------------ combined movements
// keys: [[u, pose], ...] (u 0..1, smooth between keys, a missing key is 0) or fn(u) -> pose. '#' = chosen side, '%' = the
// other side, '±' = a trunk / pelvis / neck turn toward the chosen side for + values. loop: cycles; otherwise there and back.
const sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2;
const both = (o) => { const r = {}; for (const [k, v] of Object.entries(o)) { r[`#${k}`] = v; r[`%${k}`] = v; } return r; };
const per = (xs, ys, u) => { u = ((u % 1) + 1) % 1; for (let i = 0; i < xs.length - 1; i++) if (u <= xs[i + 1]) { const f = (u - xs[i]) / (xs[i + 1] - xs[i]); return ys[i] + (ys[i + 1] - ys[i]) * f; } return ys[ys.length - 1]; };
// typical sagittal-plane walking angles over one stride of the chosen leg (heel strike = 0), rounded teaching values
const GAIT = { u: [0, 0.12, 0.31, 0.5, 0.62, 0.75, 0.87, 1], hip: [30, 25, 5, -10, 0, 20, 30, 30], knee: [5, 18, 5, 5, 38, 60, 25, 5], ankle: [0, -7, 5, 10, -15, -5, 0, 0] };
const gait = (u) => {
  const h1 = per(GAIT.u, GAIT.hip, u), h2 = per(GAIT.u, GAIT.hip, u + 0.5), d = h1 - h2;
  return { '#HipFlex': h1, '#Knee': per(GAIT.u, GAIT.knee, u), '#Ankle': per(GAIT.u, GAIT.ankle, u), '%HipFlex': h2, '%Knee': per(GAIT.u, GAIT.knee, u + 0.5), '%Ankle': per(GAIT.u, GAIT.ankle, u + 0.5),
    '#ShFlex': 0.5 * (h2 - 10), '%ShFlex': 0.5 * (h1 - 10), '#Elbow': 20, '%Elbow': 20, '±pelvisRot': -0.12 * d, '±trunkRot': 0.2 * d };
};
export const COMBOS = [
  // upper limb
  { id: 'c_hand_head', grp: 'Upper limb', name: 'Hand behind head', keys: [[0, {}], [1, { '#ShAbd': 140, '#ShRot': -70, '#Elbow': 125, _rhythm: 1 }]], note: 'Abduction with external rotation and elbow flexion: the reach of the upper Apley scratch test.' },
  { id: 'c_hand_back', grp: 'Upper limb', name: 'Hand behind back', keys: [[0, {}], [1, { '#ShFlex': -45, '#ShAbd': 10, '#ShRot': 80, '#Elbow': 100, '#ScapProt': 10 }]], note: 'Extension with internal rotation and elbow flexion: the reach of the lower Apley scratch test.' },
  { id: 'c_overhead', grp: 'Upper limb', name: 'Overhead reach', keys: [[0, {}], [1, { '#ShFlex': 170, '#ShRot': -20, trunkFlex: -8, _rhythm: 1 }]], note: 'Full flexion with the shoulder blade rotating upward (2:1 scapulohumeral rhythm beyond 30°, Inman 1944, grade U) and a little trunk extension.' },
  { id: 'c_sh_circ', grp: 'Upper limb', name: 'Shoulder circumduction', loop: true, dur: 5, fn: (u) => ({ '#ShFlex': 20 + 45 * sin(TAU * u), '#ShAbd': 45 + 40 * cos(TAU * u), _rhythm: 1 }), note: 'The arm traces a cone: flexion, abduction, extension and adduction in sequence.' },
  { id: 'c_feed', grp: 'Upper limb', name: 'Hand to mouth', keys: [[0, {}], [1, { '#ShFlex': 45, '#ShAbd': 15, '#ShHAbd': -20, '#Elbow': 135, '#ForeRot': -40 }]], note: 'Shoulder flexion, elbow flexion and forearm supination together, the pattern of eating and drinking.' },
  { id: 'c_curl_sup', grp: 'Upper limb', name: 'Biceps curl with supination', keys: [[0, { '#ForeRot': 60 }], [1, { '#Elbow': 135, '#ForeRot': -80 }]], note: 'Elbow flexion with the forearm turning palm-up: biceps brachii both flexes the elbow and supinates.' },
  { id: 'c_press', grp: 'Upper limb', name: 'Chest press (standing, both arms)', keys: [[0, both({ ShFlex: 90, ShHAbd: 80, Elbow: 100 })], [1, both({ ShFlex: 90, ShHAbd: 0, Elbow: 0, ScapProt: 10 })]], note: 'Horizontal adduction with elbow extension and shoulder-blade protraction.' },
  { id: 'c_wrist_circ', grp: 'Upper limb', name: 'Wrist circles', loop: true, dur: 3, fn: (u) => ({ '#Elbow': 90, '#Wrist': 50 * sin(TAU * u), '#WristDev': -7 + 20 * cos(TAU * u) }), note: 'Flexion, radial deviation, extension and ulnar deviation in sequence.' },
  { id: 'c_pnf_d1', grp: 'Upper limb', name: 'PNF D1 flexion (upper limb)', keys: [[0, { '#ShFlex': -15, '#ShAbd': 45, '#ShRot': 40, '#ForeRot': 70, '#Wrist': -40, '#WristDev': -15 }], [1, { '#ShFlex': 140, '#ShHAbd': -25, '#ShRot': -40, '#ForeRot': -70, '#Wrist': 30, '#WristDev': 15, '#Grip': 0.8, _rhythm: 1 }]], note: 'From extension-abduction-internal rotation to flexion-adduction-external rotation, forearm supinating, wrist flexing toward the radial side, fingers closing.' },
  { id: 'c_pnf_d2', grp: 'Upper limb', name: 'PNF D2 flexion (upper limb)', keys: [[0, { '#ShFlex': 10, '#ShHAbd': -40, '#ShRot': 50, '#ForeRot': 70, '#Wrist': 30, '#WristDev': -20, '#Grip': 0.8 }], [1, { '#ShAbd': 150, '#ShRot': -60, '#ForeRot': -70, '#Wrist': -40, '#WristDev': 10, _rhythm: 1 }]], note: 'From extension-adduction-internal rotation (hand at the opposite hip) to flexion-abduction-external rotation, forearm supinating, wrist extending, fingers opening.' },
  // lower limb
  { id: 'c_squat', grp: 'Lower limb', name: 'Squat', keys: [[0, {}], [1, { ...both({ HipFlex: 95, Knee: 115, Ankle: 30, ShFlex: 80 }), trunkFlex: 40 }]], note: 'Hip, knee and ankle flex together while the trunk leans forward; the feet stay on the floor.' },
  { id: 'c_lunge', grp: 'Lower limb', name: 'Forward lunge', keys: [[0, {}], [1, { '#HipFlex': 85, '#Knee': 95, '#Ankle': 20, '%HipFlex': -15, '%Knee': 90, '%Ankle': -15, trunkFlex: 5 }]], note: 'Front leg: hip and knee flexion with dorsiflexion. Back leg: hip extension with knee flexion.' },
  { id: 'c_hinge', grp: 'Lower limb', name: 'Hip hinge (deadlift pattern)', keys: [[0, {}], [1, { ...both({ HipFlex: 80, Knee: 20, Ankle: 10 }), trunkFlex: 75 }]], note: 'Most of the motion at the hips, knees soft, trunk following the pelvis.' },
  { id: 'c_sts', grp: 'Lower limb', name: 'Sit to stand', keys: [[0, { ...both({ HipFlex: 90, Knee: 90 }), trunkFlex: 10 }], [0.4, { ...both({ HipFlex: 105, Knee: 90, Ankle: 15 }), trunkFlex: 45 }], [1, {}]], note: 'Trunk leans forward over the feet, then hips and knees extend together (no chair is drawn).' },
  { id: 'c_march', grp: 'Lower limb', name: 'Knee lift (march)', keys: [[0, {}], [1, { '#HipFlex': 90, '#Knee': 90, '#Ankle': 10, '%ShFlex': 40, '#ShFlex': -20 }]], note: 'Hip and knee flexion on one leg with the opposite arm swinging forward.' },
  { id: 'c_slr', grp: 'Lower limb', name: 'Straight leg raise', keys: [[0, {}], [1, { '#HipFlex': 70, '#Ankle': 15 }]], note: 'Hip flexion with the knee straight and the ankle dorsiflexed.' },
  { id: 'c_faber', grp: 'Lower limb', name: 'FABER position (flexion, abduction, external rotation)', keys: [[0, {}], [1, { '#HipFlex': 60, '#HipAbd': 40, '#HipRot': -45, '#Knee': 95 }]], note: 'The position of Patrick\'s test.' },
  { id: 'c_fadir', grp: 'Lower limb', name: 'FADIR position (flexion, adduction, internal rotation)', keys: [[0, {}], [1, { '#HipFlex': 90, '#HipAbd': -15, '#HipRot': 30, '#Knee': 90 }]], note: 'The position of the hip impingement test.' },
  { id: 'c_hip_circ', grp: 'Lower limb', name: 'Hip circles', loop: true, dur: 5, fn: (u) => ({ '#HipFlex': 15 + 30 * sin(TAU * u), '#HipAbd': 5 + 20 * cos(TAU * u), '#Knee': 10 }), note: 'The thigh traces a cone: flexion, abduction, extension and adduction in sequence.' },
  { id: 'c_ankle_circ', grp: 'Lower limb', name: 'Ankle circles', loop: true, dur: 3, fn: (u) => ({ '#HipFlex': 40, '#Knee': 40, '#Ankle': -10 + 25 * sin(TAU * u), '#FootInv': 7 + 20 * cos(TAU * u) }), note: 'Dorsiflexion, inversion, plantarflexion and eversion in sequence, leg lifted.' },
  { id: 'c_calf', grp: 'Lower limb', name: 'Rise onto the toes', keys: [[0, {}], [1, both({ Ankle: -30, Toe: -35 })]], note: 'Plantarflexion with the toes extending under the body, which rises onto the metatarsal heads.' },
  // spine and whole body
  { id: 'c_flexrot', grp: 'Spine & trunk', name: 'Bend and turn (reach to the floor beside you)', keys: [[0, {}], [1, { trunkFlex: 55, '±trunkRot': 30, ...both({ HipFlex: 30, Knee: 20 }), '#ShFlex': 70 }]], note: 'Trunk flexion combined with rotation toward the chosen side.' },
  { id: 'c_trunk_circ', grp: 'Spine & trunk', name: 'Trunk circles', loop: true, dur: 6, fn: (u) => ({ trunkFlex: 5 + 25 * sin(TAU * u), trunkSide: 20 * cos(TAU * u) }), note: 'Flexion, side bend, extension and side bend the other way in sequence.' },
  { id: 'c_neck_circ', grp: 'Spine & trunk', name: 'Head circles', loop: true, dur: 5, fn: (u) => ({ neckFlex: 30 * sin(TAU * u), neckSide: 25 * cos(TAU * u) }), note: 'Neck flexion, side bend, extension and side bend the other way.' },
  { id: 'c_look_over', grp: 'Spine & trunk', name: 'Look over the shoulder', keys: [[0, {}], [1, { '±neckRot': 55, '±trunkRot': 20, neckFlex: -5 }]], note: 'Neck rotation with trunk rotation toward the chosen side.' },
  // complex
  { id: 'c_gait', grp: 'Complex & functional', name: 'Walking (one stride)', loop: true, dur: 1.2, fn: gait, note: 'Hip, knee and ankle of both legs half a stride apart, arms swinging opposite to the legs, pelvis and trunk counter-rotating. Typical rounded sagittal angles, walking in place.' },
  { id: 'c_throw', grp: 'Complex & functional', name: 'Overhand throw (phases)', loop: true, dur: 2.4, keys: [[0, {}], [0.3, { '#ShAbd': 90, '#ShHAbd': 25, '#ShRot': -90, '#Elbow': 95, '±trunkRot': 30, '%ShAbd': 60, _rhythm: 1 }], [0.5, { '#ShAbd': 95, '#ShHAbd': 20, '#ShRot': -110, '#Elbow': 90, '±trunkRot': 15, '%ShAbd': 40, _rhythm: 1 }], [0.68, { '#ShAbd': 95, '#ShHAbd': -5, '#ShRot': -10, '#Elbow': 25, '±trunkRot': -20, trunkFlex: 15, _rhythm: 1 }], [0.85, { '#ShAbd': 50, '#ShHAbd': -50, '#ShRot': 40, '#Elbow': 40, '#ForeRot': 60, '±trunkRot': -35, trunkFlex: 35, ...both({ HipFlex: 20, Knee: 20 }) }], [1, {}]], note: 'Cocking (abduction with external rotation, elbow bent, trunk turned back), acceleration (internal rotation, elbow extension, trunk turning through) and follow-through (horizontal adduction, pronation, trunk flexion).' },
  { id: 'c_chop', grp: 'Complex & functional', name: 'Wood chop (high to low diagonal)', keys: [[0, { ...both({ ShFlex: 150 }), '±trunkRot': 30, trunkFlex: -10, _rhythm: 1 }], [1, { ...both({ ShFlex: 30, HipFlex: 45, Knee: 50, Ankle: 15 }), '±trunkRot': -35, trunkFlex: 45 }]], note: 'Arms travel from high on the chosen side to low on the other while the trunk rotates and flexes and the hips and knees bend.' },
  { id: 'c_ohsq', grp: 'Complex & functional', name: 'Overhead squat', keys: [[0, both({ ShFlex: 170, ShRot: -20 })], [1, { ...both({ ShFlex: 170, ShRot: -20, HipFlex: 90, Knee: 110, Ankle: 30 }), trunkFlex: 30, _rhythm: 1 }]], note: 'Squat with both arms held overhead: needs shoulder flexion, thoracic extension and ankle dorsiflexion together.' },
  { id: 'c_jack', grp: 'Complex & functional', name: 'Jumping jack', loop: true, dur: 1.2, fn: (u) => { const f = sin(Math.PI * u) ** 2; return { ...both({ ShAbd: 160 * f, HipAbd: 20 * f }), _rhythm: 1, _lift: 6 * sin(Math.PI * Math.min(1, u * 2)) ** 2 * (u < 0.5 ? 1 : 0) }; }, note: 'Shoulder and hip abduction on both sides together, with a small hop.' },
];

// ------------------------------------------------------------------ labels of pose keys
const NAME = { ShFlex: 'Shoulder flexion (+) / extension', ShAbd: 'Shoulder abduction', ShRot: 'Shoulder rotation (+ internal)', ShHAbd: 'Shoulder horizontal abduction', Elbow: 'Elbow flexion', Wrist: 'Wrist flexion (+) / extension', WristDev: 'Wrist radial (+) / ulnar deviation', ForeRot: 'Forearm pronation (+) / supination', Grip: 'Grip',
  HipFlex: 'Hip flexion (+) / extension', HipAbd: 'Hip abduction (+) / adduction', HipRot: 'Hip rotation (+ internal)', Knee: 'Knee flexion', Ankle: 'Ankle dorsiflexion (+) / plantarflexion', FootInv: 'Foot inversion (+) / eversion', Toe: 'Toe flexion (+) / extension', Arch: 'Arch rise',
  ScapElev: 'Shoulder blade elevation', ScapProt: 'Shoulder blade protraction', ScapUp: 'Shoulder blade upward rotation', trunkFlex: 'Trunk flexion (+) / extension', trunkSide: 'Trunk side bend', trunkRot: 'Trunk rotation', neckFlex: 'Neck flexion (+) / extension', neckSide: 'Neck side bend', neckRot: 'Neck rotation', pelvisRot: 'Pelvis rotation', pelvisTilt: 'Pelvic tilt (+ anterior)', breath: 'Breath' };
const UNIT_PCT = /Grip$|Arch$|^breath$/;
// textbook action of a pose key moving up (+) / down (-), for keys without a measured lesson
const KEY_ACT = { ForeRot: ['forearm_pronation', 'forearm_supination'], ScapElev: ['scap_elevation', 'scap_depression'], ScapProt: ['scap_protraction', 'scap_retraction'], ScapUp: ['scap_upward_rotation', 'scap_downward_rotation'],
  FootInv: ['foot_inversion', 'foot_eversion'], Toe: ['toe_flexion', 'toe_extension'], Grip: ['grip', 'finger_extension'], Arch: ['arch_rise', null], pelvisTilt: ['pelvis_anterior_tilt', 'pelvis_posterior_tilt'], breath: ['inspiration', null] };

// ------------------------------------------------------------------ player
let L = null, API = null;
const P = { on: null, u: 0, play: true, dir: 1, t0: 0, speed: 1, own: new Map(), mats: null, comps: [], paintKey: '', paint: new Map(), lists: null, prevCam: null, lastUi: 0 };

export function initCombos(host, api) {
  L = labState(); API = api;
  const grp = (title, items, kind) => `<div class="ml-grp"><b>${esc(title)}</b><div class="ml-grid">${items.map((x) => `<button class="ml-tile" data-mc="${x.id}" data-mck="${kind}"><span>${esc(x.name)}</span><small>${kind === 's' ? (x.unit === '%' ? '0 → 100%' : `${x.range[0]}° → ${x.range[1]}°`) : x.loop ? 'cycle' : 'there and back'}</small></button>`).join('')}</div></div>`;
  const div = document.createElement('div'); div.className = 'mc-wrap';
  div.innerHTML = grp('Forearm, shoulder blade, foot, pelvis & breathing', SINGLES, 's') +
    `<div class="ml-grp"><b>Combined &amp; complex movements</b><p class="fine muted">Several joints move together. Muscles glow orange while they shorten (moving a joint now) and blue while they lengthen, from each joint's measured lesson; joints without one use the textbook movers.</p></div>` +
    [...new Set(COMBOS.map((c) => c.grp))].map((g) => grp(g, COMBOS.filter((c) => c.grp === g), 'c')).join('');
  const anchor = host.querySelector('#ml-q')?.closest('.ml-grp'); host.insertBefore(div, anchor || null);
  div.querySelectorAll('[data-mc]').forEach((b) => (b.onclick = () => start(b.dataset.mc)));
  window.__motionCombos = { P, start, stop, SINGLES, COMBOS, poseAt };
}

const sideSign = () => { const A = L.atlas.anchors; return Math.sign(A.anterior * A.leftX) * (API.side() === 'l' ? 1 : -1); }; // + turn = toward the chosen side
function resolve(raw) {
  const k = API.side(), o = k === 'l' ? 'r' : 'l', p = {};
  for (const [key, v] of Object.entries(raw)) {
    if (key.startsWith('#')) p[k + key.slice(1)] = v; else if (key.startsWith('%')) p[o + key.slice(1)] = v;
    else if (key.startsWith('±')) p[key.slice(1)] = v * sideSign(); else p[key] = v;
  }
  return p;
}
const smooth = (f) => f * f * (3 - 2 * f);
export function poseAt(def, u) {
  if (def.kind === 's') { const [a, b] = def.range, base = def.base || {}; return resolve({ ...base, [def.p]: a + (b - a) * u }); }
  if (def.fn) return resolve(def.fn(u));
  const K = def.keys; let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
  const [u0, A] = K[i], [u1, B] = K[i + 1], f = smooth(Math.max(0, Math.min(1, (u - u0) / (u1 - u0 || 1)))), raw = {};
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) raw[key] = (A[key] || 0) + ((B[key] || 0) - (A[key] || 0)) * f;
  return resolve(raw);
}
const findDef = (id) => { const s = SINGLES.find((x) => x.id === id); if (s) return { ...s, kind: 's' }; const c = COMBOS.find((x) => x.id === id); return c ? { ...c, kind: 'c' } : null; };

function start(id) {
  const def = findDef(id); if (!def || !L?.rig) return;
  API.stopLesson(); if (P.on) stop(true);
  if (L.studio) L.studio.stop?.();
  labHooks().stopExercise?.(); labHooks().stopDemo?.();
  window.__jointLive?.J.on && window.__jointLive.focus(null);
  Object.assign(P, { on: def, u: 0, play: true, dir: 1, t0: 0, paintKey: '', comps: [], lists: null });
  L.studio = { step, stop: () => stop(true), combo: true };
  if (P.prevLabels == null) P.prevLabels = !!L.showLabels; L.showLabels = false;
  frameView();
  // pose keys that change over the movement, and the measured lesson of each (if any)
  const S0 = poseAt(def, 0), keysUsed = new Set();
  for (let i = 0; i <= 20; i++) { const p = poseAt(def, i / 20); for (const [k, v] of Object.entries(p)) if (!k.startsWith('_') && Math.abs(v - (S0[k] || 0)) > 0.5 / (UNIT_PCT.test(k) ? 100 : 1)) keysUsed.add(k); }
  if (def.kind === 's') keysUsed.add(Object.keys(poseAt(def, 1)).find((k) => k.endsWith(def.p.replace('#', '')) || k === def.p));
  P.keys = [...keysUsed].filter(Boolean);
  P.comps = P.keys.map((k) => ({ key: k, side: /^[lr][A-Z]/.test(k) ? k[0] : null, base: /^[lr][A-Z]/.test(k) ? k.slice(1) : k, Ls: API.lessonFor(k), D: null }));
  document.querySelectorAll('[data-mc]').forEach((b) => b.classList.toggle('on', b.dataset.mc === id));
  overlay();
  // measured lessons take a moment each: build them one by one off the frame
  const todo = P.comps.filter((c) => c.Ls);
  const next = () => { const c = todo.shift(); if (!c || P.on !== def) { P.paintKey = ''; return; } try { c.D = API.build(c.Ls, c.side || API.side()); } catch (e) { console.error('lesson build', e); } setTimeout(next, 0); };
  setTimeout(next, 30);
  try { history.replaceState(null, '', `#lab/move-${id}`); } catch { /* ignore */ }
}

function stop(silent) {
  if (!P.on) return;
  P.on = null;
  if (L.studio?.combo) L.studio = null;
  labClearExtras();
  restorePaint(); L.focusLook = null; labHooks().applyLook?.();
  if (P.prevLabels != null) { L.showLabels = P.prevLabels; P.prevLabels = null; }
  if (P.prevCam) { L.camera.position.copy(P.prevCam.p); L.controls.target.copy(P.prevCam.t); L.controls.update(); P.prevCam = null; }
  const ov = $('#ml-ov'); if (ov && ov.dataset.mc) { ov.hidden = true; ov.innerHTML = ''; delete ov.dataset.mc; }
  $('#lab-canvas').parentElement.classList.remove('ml-on');
  document.querySelectorAll('[data-mc]').forEach((b) => b.classList.remove('on'));
  if (!silent && location.hash.startsWith('#lab/move-')) try { history.replaceState(null, '', '#lab'); } catch { /* ignore */ }
}

function frameView() {
  P.prevCam ??= { p: L.camera.position.clone(), t: L.controls.target.clone() };
  const box = L.atlas.box, c = box.getCenter(V()), h = box.getSize(V()).y, A = L.atlas.anchors, s = API.side() === 'l' ? 1 : -1;
  const d = V(0.55 * A.leftX * s, 0.12, A.anterior).normalize(), fov = (L.camera.fov || 30) * Math.PI / 180;
  L.controls.target.copy(c); L.camera.position.copy(c.clone().addScaledVector(d, (h * 0.62) / Math.tan(fov / 2))); L.controls.update();
}

function step(t) {
  const def = P.on; if (!def) return;
  const dur = (def.dur || (def.kind === 's' ? 4 : 3)) / P.speed, dt = P.t0 ? Math.min(0.1, t - P.t0) : 0; P.t0 = t;
  if (P.play) {
    if (def.loop) P.u = (P.u + dt / dur) % 1;
    else { P.u += P.dir * dt / dur; if (P.u >= 1) { P.u = 1; P.dir = -1; } if (P.u <= 0) { P.u = 0; P.dir = 1; } }
  }
  const p = poseAt(def, P.u);
  labDrive(p, t, p._lift || 0);
  // roles: direction of each key now (finite difference along the playing direction)
  const du = 0.01, dir = def.loop ? 1 : P.dir, p2 = poseAt(def, def.loop ? (P.u + du) % 1 : Math.max(0, Math.min(1, P.u + dir * du)));
  const paint = new Map(), lists = [];
  for (const c of P.comps) {
    const v = p[c.key] || 0, dv = (p2[c.key] || 0) - v, moving = Math.abs(dv) > (UNIT_PCT.test(c.key) ? 0.0005 : 0.02), sg = Math.sign(dv);
    const row = { c, v, moving, sg, short: [], long: [] };
    if (moving && c.D) {
      const D = c.D, th = v + (c.Ls.comboOffset || 0), ths = D.ths, f = Math.max(0, Math.min(ths.length - 1.001, (th - ths[0]) / (ths[ths.length - 1] - ths[0]) * (ths.length - 1))), i = Math.floor(f), w = f - i;
      for (const r of D.rows) {
        const a0 = r.arm[i], a1 = r.arm[i + 1]; const a = a0 == null ? a1 : a1 == null ? a0 : a0 + (a1 - a0) * w;
        if (a == null || Math.abs(a) < 0.002) continue;
        (Math.sign(a) === sg ? row.short : row.long).push({ name: r.name, a: Math.abs(a), meshes: r.meshes });
      }
      row.short.sort((x, y) => y.a - x.a); row.long.sort((x, y) => y.a - x.a);
    } else if (moving) {
      const act = KEY_ACT[c.base]; const A1 = act && MUSCLE_ACTIONS[act[sg > 0 ? 0 : 1]], A2 = act && MUSCLE_ACTIONS[act[sg > 0 ? 1 : 0]];
      const meshesOf = (m) => (m.re ? meshByName(m.re, c.side) : []);
      if (A1) row.short = A1.muscles.map((m) => ({ name: m.m, grade: m.grade, meshes: meshesOf(m) }));
      if (A2) row.long = A2.muscles.map((m) => ({ name: m.m, grade: m.grade, meshes: meshesOf(m) }));
      row.textbook = true;
    }
    row.short.slice(0, 6).forEach((x) => x.meshes.forEach((m) => paint.set(m, 'ag')));
    row.long.slice(0, 6).forEach((x) => x.meshes.forEach((m) => { if (!paint.has(m)) paint.set(m, 'an'); }));
    lists.push(row);
  }
  P.lists = lists;
  const pk = [...paint.entries()].map(([m, r]) => m.id + r).join();
  if (pk !== P.paintKey) { P.paintKey = pk; P.paint = paint; applyPaint(); }
  if (t - P.lastUi > 0.15) { P.lastUi = t; ui(); }
}

const meshCache = new Map();
function meshByName(re, side) {
  const key = re.source + (side || ''); if (meshCache.has(key)) return meshCache.get(key);
  const out = []; L.groups.forEach((g) => g.children.forEach((m) => { const n = m.userData.part?.name; if (n && m.userData.part.layer === 'muscles' && re.test(n) && (!side || !/\b(left|right)\b/.test(n) || (side === 'l' ? /\bleft\b/ : /\bright\b/).test(n))) out.push(m); }));
  meshCache.set(key, out); return out;
}
function applyPaint() {
  const mats = (P.mats ||= { ag: new THREE.MeshPhysicalMaterial({ color: 0xff7a2e, emissive: 0xff4d00, emissiveIntensity: 0.55, roughness: 0.4, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    an: new THREE.MeshPhysicalMaterial({ color: 0x3aa8ff, emissive: 0x0a4a9a, emissiveIntensity: 0.45, roughness: 0.45, transparent: true, opacity: 0.8, side: THREE.DoubleSide }) });
  restorePaint();
  L.focusLook = function comboLook() {
    (L.markers || []).forEach((m) => (m.visible = false));
    for (const [m, r] of P.paint) { if (!P.own.has(m)) P.own.set(m, m.material); m.material = mats[r]; m.visible = true; }
  };
  labHooks().applyLook();
}
function restorePaint() { for (const [m, mat] of P.own) m.material = mat; P.own.clear(); }

const fmtV = (k, v) => (UNIT_PCT.test(k) ? `${Math.round(v * 100)}%` : `${v >= 0 ? '' : '−'}${Math.abs(v).toFixed(0)}°`);
const label = (c) => `${c.side ? (c.side === 'l' ? 'L ' : 'R ') : ''}${NAME[c.base] || c.base}`;
function overlay() {
  const def = P.on, ov = $('#ml-ov'); if (!ov) return;
  ov.hidden = false; ov.dataset.mc = def.id; $('#lab-canvas').parentElement.classList.add('ml-on');
  ov.innerHTML = `<div class="ml-top"><b>${esc(def.name)}</b>${def.mid ? '' : ` <small>${API.side() === 'l' ? 'left' : 'right'} side</small>`} <button class="ghost-btn" id="mc-exit">✕ End</button></div>
    <div class="ml-body"><div class="mc-angles" id="mc-angles"></div><div class="ml-side" id="mc-side"></div></div>
    <div class="ml-scrub"><button class="ghost-btn" id="mc-play">⏸</button><span class="mono">0%</span><input type="range" id="mc-u" min="0" max="1" step="0.005" value="0"><span class="mono">100%</span>
      <label class="fine">Speed <input type="range" id="mc-speed" min="0.25" max="2" step="0.05" value="${P.speed}"></label></div>
    <p class="ml-fine">${esc(def.note || '')} ${def.kind === 's' ? 'Muscles: textbook movers of this motion (grade shown; U = standard anatomy not yet checked against a source in this build), matched to the model by name.' : 'Angles are rounded teaching values, not a recording. Muscle roles at measured joints come from each joint\'s own lesson geometry (moment arm sign at the current angle vs the direction of motion), measured with that joint moved alone; no load sharing is estimated. Other joints use textbook movers.'}</p>`;
  $('#mc-exit').onclick = () => stop();
  $('#mc-play').onclick = () => { P.play = !P.play; P.t0 = 0; $('#mc-play').textContent = P.play ? '⏸' : '▶'; };
  $('#mc-u').oninput = (e) => { P.u = +e.target.value; P.play = false; $('#mc-play').textContent = '▶'; };
  $('#mc-speed').oninput = (e) => { P.speed = +e.target.value; };
}
function ui() {
  const a = $('#mc-angles'), sd = $('#mc-side'), def = P.on; if (!a || !sd || !P.lists) return;
  const u = $('#mc-u'); if (u && P.play) u.value = P.u;
  a.innerHTML = `<table class="mc-tab"><tbody>${P.lists.map((r) => `<tr class="${r.moving ? 'mv' : ''}"><td>${esc(label(r.c))}</td><td class="mono">${fmtV(r.c.key, r.v)}</td><td>${r.moving ? (r.sg > 0 ? '▲' : '▼') : '·'}</td></tr>`).join('')}</tbody></table>`;
  const pending = P.comps.some((c) => c.Ls && !c.D);
  const rows = P.lists.filter((r) => r.moving && (r.short.length || r.long.length));
  sd.innerHTML = (pending ? '<p class="fine muted">Measuring the muscles that cross each joint…</p>' : '') + (rows.length ? rows.map((r) => `<div class="mc-j"><b>${esc(label(r.c))}</b> ${r.sg > 0 ? 'increasing' : 'decreasing'}${r.textbook ? ' <small>(textbook)</small>' : ''}
      <div class="mc-l"><span class="ml-k ag"></span> ${r.short.slice(0, 4).map((x) => `${esc(x.name)}${x.grade ? ` <span class="grade g${x.grade}">${x.grade}</span>` : ''}${x.meshes && !x.meshes.length ? ' <small>(not on the model)</small>' : ''}`).join(', ') || '—'}</div>
      <div class="mc-l"><span class="ml-k an"></span> ${r.long.slice(0, 4).map((x) => `${esc(x.name)}${x.grade ? ` <span class="grade g${x.grade}">${x.grade}</span>` : ''}`).join(', ') || '—'}</div></div>`).join('') : '<p class="fine muted">Holding: no joint is moving at this instant.</p>');
  void def;
}
