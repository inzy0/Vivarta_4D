// Motion Lab -> Joint close-up (live). Pick any joint: the camera flies in and follows it, the structures that sit at
// that joint (bones, muscles and their tendons, arteries, veins) are shown alone and labelled with leader lines, and
// the joint's angles are read live from the camera trackers (fingers: MCP / PIP / DIP from the hand tracker; wrist from
// the hand tracker's knuckles; elbow, shoulder, hip, knee, ankle, neck, trunk from the body tracker), smoothed with a
// One Euro filter and drawn as a 10 s trace.
// Tendon glide = moment arm x angle change (radians), summed over the joints a tendon crosses. Moment arms are measured
// on this 3D model: the distance from the joint's flexion axis to the centre of the muscle's cross-section at the joint.
// A teaching model, not a measuring device. Finger soft tissue (tendons, lumbricals, interossei, digital vessels) is
// skinned to the phalanges so it bends with the bones.
import * as THREE from 'three';
import { labState, onLabFrame, labHooks } from './motion_lab.js';
import { initExtras, extrasState, applyExtras } from './rig_extras.js';
import { relEuler } from './rig.js';
import { OneEuro } from './kinematics.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COLS = ['#ffd166', '#ff8fab', '#4cc9f0', '#06d6a0', '#c77dff', '#f8961e', '#90be6d', '#f94144', '#a0c4ff', '#e9c46a', '#43aa8b', '#ffadad'];
const col = (i) => COLS[i % COLS.length];
const FING = [['thumb', 'Thumb', 'first'], ['index', 'Index finger', 'second'], ['middle', 'Middle finger', 'third'], ['ring', 'Ring finger', 'fourth'], ['little', 'Little finger', 'fifth']];
const FNAME = { thumb: 'thumb', index: 'index finger', middle: 'middle finger', ring: 'ring finger', little: 'little finger' };
// tendons that run into each finger (standard anatomy); the moment arm is measured only where the mesh is present
const FTEND = {
  thumb: /flexor pollicis longus|extensor pollicis (longus|brevis)|abductor pollicis longus|adductor pollicis|flexor pollicis brevis/,
  index: /flexor digitorum (profundus|superficialis)|extensor digitorum$|extensor indicis|lumbrical|inteross/,
  middle: /flexor digitorum (profundus|superficialis)|extensor digitorum$|lumbrical|inteross/,
  ring: /flexor digitorum (profundus|superficialis)|extensor digitorum$|lumbrical|inteross/,
  little: /flexor digitorum (profundus|superficialis)|extensor digitorum$|extensor digiti minimi|lumbrical|inteross|digiti minimi/,
};
const HAND_SOFT = /digitorum|pollicis|indicis|digiti minimi|lumbrical|inteross|palmar|digital|carpi|palmaris|radial artery|ulnar artery|retinac|radialis indicis|princeps pollicis|dorsal venous network/;
// big joints: centre (rig joint key), proximal joint (sets the limb axis near the joint), side of + flexion, radius
const BIG = {
  wrist: { label: 'Wrist', c: (k) => `${k}_wrist`, p: (k) => `${k}_elbow`, flexSide: 1, R: 0.05, dist: 0.24, seg: 'hand',
    dofs: (k) => [['Flexion + / extension −', () => wristE(k)?.flex], ['Radial + / ulnar − deviation', () => wristE(k)?.side]] },
  elbow: { label: 'Elbow', c: (k) => `${k}_elbow`, p: (k) => `${k}_shoulder`, flexSide: 1, R: 0.075, dist: 0.42, seg: 'forearm', dofs: (k) => [['Flexion', (m) => m?.[`${k}_elbow`]]] },
  shoulder: { label: 'Shoulder', c: (k) => `${k}_shoulder`, p: (k) => `${k}_elbow`, flexSide: 1, R: 0.1, dist: 0.6, seg: 'humerus', front: true, prox: true,
    dofs: (k) => [['Elevation', (m) => m?.[`${k}_sh`]?.elev]] },
  hip: { label: 'Hip', c: (k) => `${k}_hip`, p: (k) => `${k}_knee`, flexSide: 1, R: 0.11, dist: 0.7, seg: 'femur', prox: true, dofs: (k) => [['Flexion', (m) => m?.[`${k}_hip`]?.flex], ['Abduction', (m) => m?.[`${k}_hip`]?.abd]] },
  knee: { label: 'Knee', c: (k) => `${k}_knee`, p: (k) => `${k}_hip`, flexSide: -1, R: 0.09, dist: 0.55, seg: 'leg', dofs: (k) => [['Flexion', (m) => m?.[`${k}_knee`]]] },
  ankle: { label: 'Ankle', c: (k) => `${k}_ankle`, p: (k) => `${k}_knee`, flexSide: 1, R: 0.08, dist: 0.45, seg: 'foot', dofs: (k) => [['Dorsiflexion + / plantarflexion −', (m) => m?.[`${k}_ankle`]]] },
  neck: { label: 'Neck', c: () => 'v_C4', p: () => 'v_T8', flexSide: 1, R: 0.08, dist: 0.5, seg: 'head', mid: true,
    dofs: () => [['Flexion', (m) => m?.neck?.flex], ['Rotation (L +)', (m) => m?.neck?.rotL], ['Side bend (L +)', (m) => m?.neck?.sideL]] },
  trunk: { label: 'Lower back', c: () => 'v_L3', p: () => 'v_T8', flexSide: 1, R: 0.13, dist: 0.9, seg: 'pelvis', mid: true,
    dofs: () => [['Flexion', (m) => m?.trunk?.flex], ['Side bend (L +)', (m) => m?.trunk?.sideL], ['Rotation (L +)', (m) => m?.trunk?.rotL]] },
};
let L = null, X = null;
let MAT = null;
// region mask: each focus structure carries a per-vertex 'jlKeep' (1 inside the joint's region, 0 outside); the focus
// materials discard what is outside, so long muscles and bones are cut to the part that crosses this joint
function clipMat(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float jlKeep;\nvarying float vKeep;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKeep = jlKeep;');
    sh.fragmentShader = 'varying float vKeep;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\nif (vKeep < 0.5) discard;');
  };
  m.customProgramCacheKey = () => 'jlclip'; return m;
}
const mats = () => (MAT ||= Object.fromEntries(Object.entries({
  skeleton: new THREE.MeshPhysicalMaterial({ color: 0xf2e8d2, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
  muscles: new THREE.MeshPhysicalMaterial({ color: 0xc8504c, roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color(0xffb0a0), transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
  tendon: new THREE.MeshPhysicalMaterial({ color: 0xffc2b8, emissive: 0xff5d8f, emissiveIntensity: 0.35, roughness: 0.3, clearcoat: 0.6, side: THREE.DoubleSide }),
  arteries: new THREE.MeshPhysicalMaterial({ color: 0xff2e48, emissive: 0x5a0010, roughness: 0.35, clearcoat: 0.5, side: THREE.DoubleSide }),
  veins: new THREE.MeshPhysicalMaterial({ color: 0x3f6dff, emissive: 0x0a1a55, roughness: 0.4, clearcoat: 0.4, side: THREE.DoubleSide }),
  nerves: new THREE.MeshPhysicalMaterial({ color: 0xffd84d, emissive: 0x4a3a00, roughness: 0.4, side: THREE.DoubleSide }),
  cross: new THREE.MeshPhysicalMaterial({ color: 0xd9b8ff, emissive: 0x8a3cff, emissiveIntensity: 0.45, roughness: 0.3, clearcoat: 0.6, side: THREE.DoubleSide }),
}).map(([k, m]) => [k, clipMat(m)])));
const J = { on: null, mode: 'one', sel: [], connect: true, side: 'r', follow: true, labels: true, skinOn: true, manual: null, hist: [], filt: [], cache: new Map(), last: null, skin: null, prevCam: null, hz: { n: 0, t0: 0, v: 0, lastT: 0 } };
function wristE(k) { const a = L.R?.[`${k}_forearm`], b = L.R?.[`${k}_hand`]; if (!a || !b) return null; const e = relEuler(a, b); const s = L.atlas.anchors.anterior; return { flex: -e.flex * s, side: e.side * (k === 'l' ? 1 : -1) * -L.atlas.anchors.leftX }; }

export function initJointLive() {
  L = labState();
  const host = $('#jl-card'); if (!host || host.dataset.ok) return; host.dataset.ok = '1';
  const chip = (id, label) => `<button class="jl-chip" data-jl="${id}">${label}</button>`;
  host.innerHTML = `<div class="card-h"><h2>🔍 Joint close-up · live</h2><small>any joint · camera-driven angles · tendons and vessels labelled</small></div>
    <p class="fine">Pick a joint: the view flies in and follows it, only the structures at that joint stay, each named with a line to it. With the camera on, the angles are read live from your own movement and traced for 10 seconds. <b>Tendon glide</b> = moment arm × angle change, with moment arms measured on this 3D model (a teaching model, not a measuring device).</p>
    <div class="jl-row"><span class="jl-seg" role="group" aria-label="Side"><button data-jside="l">Left</button><button data-jside="r" class="on">Right</button></span>
      <label><input type="checkbox" id="jl-follow" checked> Follow the joint</label><label><input type="checkbox" id="jl-lbl" checked> Labels</label><label><input type="checkbox" id="jl-skin" checked> Soft tissue follows the fingers</label>
      <button class="ghost-btn" id="jl-exit" hidden>✕ Whole body</button></div>
    <div class="jl-row"><span class="jl-seg" role="group" aria-label="How many joints"><button data-jmode="one" class="on">One joint</button><button data-jmode="multi">Combine joints</button></span>
      <label id="jl-conn-l" hidden><input type="checkbox" id="jl-connect" checked> Connect neighbouring joints (show the segment between them)</label></div>
    <div class="jl-grp" id="jl-presets" hidden><b>Two-joint and chain</b>${PRESETS.map(([ids, n]) => `<button class="jl-chip jl-pre" data-jpre="${ids}">${n}</button>`).join('')}</div>
    <p class="fine muted" id="jl-mhint" hidden>Combine: tap joints to add or remove them. Muscles that cross two or more of the chosen joints are marked <span class="jl-x2">2 joints</span> and coloured violet; their glide adds up over every joint they cross.</p>
    <div class="jl-grp"><b>Hand</b>${FING.map(([k, n]) => chip(k, n)).join('')}</div>
    <div class="jl-grp"><b>Arm</b>${['wrist', 'elbow', 'shoulder'].map((k) => chip(k, BIG[k].label)).join('')}<b>Leg</b>${['hip', 'knee', 'ankle'].map((k) => chip(k, BIG[k].label)).join('')}<b>Spine</b>${['neck', 'trunk'].map((k) => chip(k, BIG[k].label)).join('')}</div>
    <div id="jl-manual" class="jl-manual" hidden></div>
    <p class="fine muted" id="jl-note"></p>`;
  const stage = $('#lab-canvas').parentElement;
  for (const [id, cls] of [['jl-svg', 'jl-svg'], ['jl-lbls', 'jl-lbls'], ['jl-hud', 'jl-hud'], ['jl-glide', 'jl-glide']]) {
    if ($(`#${id}`)) continue;
    const el = id === 'jl-svg' ? document.createElementNS('http://www.w3.org/2000/svg', 'svg') : document.createElement('div');
    el.id = id; el.setAttribute('class', cls); el.style.display = 'none'; stage.appendChild(el);
  }
  host.querySelectorAll('[data-jl]').forEach((b) => (b.onclick = () => {
    const id = b.dataset.jl;
    if (J.mode !== 'multi') return focus(id);
    J.sel = J.sel.includes(id) ? J.sel.filter((x) => x !== id) : [...J.sel, id];
    focus(J.sel.length ? multiId(J.sel) : null);
  }));
  const setMode = (m) => { J.mode = m; host.querySelectorAll('[data-jmode]').forEach((x) => x.classList.toggle('on', x.dataset.jmode === m)); ['jl-presets', 'jl-mhint', 'jl-conn-l'].forEach((x) => ($(`#${x}`).hidden = m !== 'multi')); };
  J.setMode = setMode;
  host.querySelectorAll('[data-jmode]').forEach((b) => (b.onclick = () => { setMode(b.dataset.jmode); if (b.dataset.jmode === 'multi') J.sel = J.on ? J.on.split('+') : []; else if (J.on && J.on.includes('+')) focus(J.on.split('+')[0]); }));
  host.querySelectorAll('[data-jpre]').forEach((b) => (b.onclick = () => { setMode('multi'); J.sel = b.dataset.jpre.split('+'); focus(multiId(J.sel)); }));
  $('#jl-connect').onchange = (e) => { J.connect = e.target.checked; if (J.on && J.on.includes('+')) focus(J.on, true); };
  host.querySelectorAll('[data-jside]').forEach((b) => (b.onclick = () => { J.side = b.dataset.jside; host.querySelectorAll('[data-jside]').forEach((x) => x.classList.toggle('on', x === b)); if (J.on) focus(J.on, true); }));
  $('#jl-exit').onclick = () => focus(null);
  $('#jl-follow').onchange = (e) => (J.follow = e.target.checked);
  $('#jl-lbl').onchange = (e) => { J.labels = e.target.checked; };
  $('#jl-skin').onchange = (e) => { J.skinOn = e.target.checked; if (!J.skinOn) restoreSkin(); };
  onLabFrame(frame);
  window.__jointLive = { J, focus, setFingers: (k, arr) => { J.manual = { k, v: arr }; } };
  const hm = location.hash.match(/^#lab\/joint-([lr])-([\w+]+)/);
  if (hm) { J.side = hm[1]; host.querySelectorAll('[data-jside]').forEach((x) => x.classList.toggle('on', x.dataset.jside === J.side)); if (hm[2].includes('+')) { setMode('multi'); J.sel = hm[2].split('+'); } setTimeout(() => focus(hm[2]), 300); }
}

// ------------------------------------------------------------------ focus: choose the structures, fly in
const isFinger = (id) => !!FNAME[id];
function focus(id, keepCam) {
  X = initExtras(L);
  if (!id) {
    J.on = null; L.focus = null; L.focusLook = null; restoreSkin(); labHooks().applyLook();
    ['jl-svg', 'jl-lbls', 'jl-hud', 'jl-glide'].forEach((x) => ($(`#${x}`).style.display = 'none'));
    $('#jl-exit').hidden = true; $('#jl-manual').hidden = true; J.sel = []; document.querySelectorAll('[data-jl]').forEach((b) => b.classList.remove('on'));
    if (J.prevCam) { L.camera.position.copy(J.prevCam.p); L.controls.target.copy(J.prevCam.t); J.prevCam = null; }
    try { history.replaceState(null, '', '#lab'); } catch { /* ignore */ }
    return;
  }
  const k = J.side, key = `${k}:${id}${id.includes('+') ? (J.connect ? ':c' : ':n') : ''}`;
  if (!J.cache.has(key)) J.cache.set(key, id.includes('+') ? buildMulti(k, id.split('+')) : comp(k, id));
  const F = J.cache.get(key); if (!F) { $('#jl-note').textContent = 'That joint is not in this model.'; return; }
  if (J.on !== id || J.side !== F.k) restoreSkin();
  J.on = id; J.F = F; L.focus = F; F.masked = false; J.hist = []; J.filt = F.dofs.map(() => new OneEuro(1.2, 0.03)); J.last = null;
  L.focusLook = () => { // after the depth-class look: only this joint's structures, finger skin hidden
    const M = mats(), tset = new Set(F.tend.map((x) => x.m)), xset = new Set(F.tend.filter((x) => x.cross).map((x) => x.m)); keepMasks(F);
    L.groups.forEach((g) => g.children.forEach((m) => { if (!m.userData.part) return; m.visible = F.set.has(m); if (m.visible) m.material = xset.has(m) ? M.cross : tset.has(m) ? M.tendon : (M[m.userData.part.layer] || m.material); }));
    L.markers.forEach((m) => { m.visible = false; });
  };
  labHooks().applyLook();
  const parts = id.split('+'); document.querySelectorAll('[data-jl]').forEach((b) => b.classList.toggle('on', parts.includes(b.dataset.jl)));
  document.querySelectorAll('[data-jpre]').forEach((b) => b.classList.toggle('on', b.dataset.jpre === id));
  ['jl-svg', 'jl-lbls', 'jl-hud', 'jl-glide'].forEach((x) => ($(`#${x}`).style.display = ''));
  $('#jl-exit').hidden = false;
  $('#jl-note').innerHTML = F.multi ? `${F.set.size} structures across ${esc(F.title.toLowerCase())}${F.bridges.length ? `, with ${F.bridges.map((b) => esc(b.name)).join(', ')} connected` : ''}. ${F.nCross} muscle${F.nCross === 1 ? '' : 's'} on the model cross two or more of the chosen joints${F.nCross ? `: ${F.tend.filter((t) => t.cross).map((t) => `${esc(t.name)} (${t.joints.map(esc).join(' + ')})`).join('; ')}` : ''}.` : `${F.set.size} structures at the ${esc(F.title.toLowerCase())}. ${F.tend.length ? `Moment arms measured on the model for ${F.tend.length} tendon${F.tend.length > 1 ? 's' : ''}.` : 'No tendon crosses this joint close enough to measure a moment arm on the model.'} ${isFinger(id) ? 'Digital nerves are not in this 3D model.' : ''}`;
  manualUI(F);
  // camera: fly to the posed joint, viewed from the side that shows its main motion
  const c = F.centre();
  if (!J.prevCam) J.prevCam = { p: L.camera.position.clone(), t: L.controls.target.clone() };
  if (!keepCam || !J.lastC) {
    let dir = F.viewDir(); if (dir.dot(L.camera.position.clone().sub(L.controls.target)) < 0 && !F.fixedView) dir.negate();
    L.controls.target.copy(c); L.camera.position.copy(c.clone().add(dir.normalize().multiplyScalar(F.dist))); L.controls.update();
  }
  J.lastC = c.clone();
  try { history.replaceState(null, '', `#lab/joint-${k}-${id}`); } catch { /* ignore */ }
}

function meshesOf(re) { const out = []; L.groups.forEach((g, key) => g.children.forEach((m) => { const p = m.userData.part; if (p && re.test(p.name)) out.push({ m, key }); })); return out; }
function samples(m, step) { const pa = m.geometry.attributes.position, out = []; const st = step || Math.max(1, Math.floor(pa.count / 1500)); for (let i = 0; i < pa.count; i += st) out.push([V(pa.getX(i), pa.getY(i), pa.getZ(i)), i]); return out; }
const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
const sideRe = (k) => new RegExp(`\\b${k === 'l' ? 'left' : 'right'}\\b`);
function prettyName(n) {
  return n.replace(/\b(left|right) /g, '').replace(/ of (left|right) (hand|index finger|middle finger|ring finger|little finger|thumb|wrist|foot)$/, '')
    .replace(/ of (hand|index finger|middle finger|ring finger|little finger|thumb|foot)$/, '').replace(/^./, (c) => c.toUpperCase());
}

// fingers: bones of the ray + everything within 11 mm of the finger's axis
function buildFinger(k, fid) {
  const o = X.side[k]; const fi = Object.keys(FNAME).indexOf(fid), f = o?.fingers.find((x) => x.f === (fid === 'thumb' ? 'thumb' : FNAME[fid])); if (!f) return null;
  const side = k === 'l' ? 'left' : 'right', [, title, mcName] = FING[fi];
  const mc = meshesOf(new RegExp(`^${side} ${mcName} metacarpal bone$`))[0];
  const tipMesh = f.ph[f.ph.length - 1].m, tipPts = samples(tipMesh, 3).map((x) => x[0]);
  const piv = f.ph.map((p) => p.pivot.clone());
  const tip = (() => { const d = piv[piv.length - 1].clone().sub(piv[piv.length - 2] || (mc ? mc.m.geometry.boundingSphere.center : piv[0])).normalize(); let b = null, bv = -Infinity; for (const p of tipPts) { const v = p.dot(d); if (v > bv) { bv = v; b = p; } } return b; })();
  const mcBase = mc ? (() => { const d = piv[0].clone().sub(mc.m.geometry.boundingSphere.center).normalize(); let b = null, bv = Infinity; for (const [p] of samples(mc.m, 3)) { const v = p.dot(d); if (v < bv) { bv = v; b = p; } } return b; })() : piv[0];
  const axisPts = [mcBase, ...piv, tip];
  const near = (p) => { let d = Infinity; for (let i = 0; i < axisPts.length - 1; i++) d = Math.min(d, segDist(p, axisPts[i], axisPts[i + 1])); return d; };
  const set = new Set([...f.ph.map((p) => p.m), ...(mc ? [mc.m] : [])]), info = [];
  L.groups.forEach((g, key) => g.children.forEach((m) => {
    const part = m.userData.part; if (!part || set.has(m) || part.layer === 'skin' || !sideRe(k).test(part.name)) return;
    if (part.layer === 'skeleton' && !/metacarpal|phalanx/.test(part.name)) return;
    if (/phalanx/.test(part.name)) return; // other fingers' bones
    if (!['muscles', 'arteries', 'veins', 'nerves', 'skeleton'].includes(part.layer)) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox.clone().expandByScalar(0.012); if (!axisPts.some((p) => bb.containsPoint(p)) && !bb.intersectsBox(new THREE.Box3().setFromPoints(axisPts))) return;
    let n = 0; for (const [p] of samples(m)) if (near(p) < 0.011) n++;
    if (n >= 6) set.add(m);
  }));
  // joints of this finger: pivot, distal direction, flexion axis (calibrated in rig_extras: + rotation = flexion)
  const axis = (f.axis || (fid === 'thumb' ? X.ant.clone().multiplyScalar(o.med.dot(X.left) > 0 ? 1 : -1) : o.fAxis)).clone();
  const jn = fid === 'thumb' ? ['MCP', 'IP'] : ['MCP', 'PIP', 'DIP'];
  const joints = piv.map((p, i) => { const d = (piv[i + 1] || tip).clone().sub(p).normalize(); return { name: jn[i], p, d, n: axis.clone().cross(d).normalize() }; });
  // moment arms: centre of the tendon's cross-section within +-3.5 mm of each joint, within 11 mm of the finger axis
  const tend = [];
  for (const m of set) {
    const part = m.userData.part; if (part.layer !== 'muscles' || !FTEND[fid].test(part.name)) continue;
    const P = samples(m, 1).map((x) => x[0]);
    const r = joints.map((j) => { let c = V(), n = 0; for (const p of P) { const q = p.clone().sub(j.p); if (Math.abs(q.dot(j.d)) < 0.0035 && near(p) < 0.011) { c.add(p); n++; } } return n >= 4 ? c.multiplyScalar(1 / n).sub(j.p).dot(j.n) : null; });
    if (/^set of/.test(part.name)) continue; // one mesh for several lumbricals / interossei: no single moment arm
    if (r.some((x) => x != null && Math.abs(x) > 0.0008)) tend.push({ name: prettyName(part.name), r, m });
  }
  const arms = new Map(tend.map((t) => [t.m, t.r])), cross = new Set(tend.map((t) => t.m));
  tend.sort((a, b) => Math.abs(b.r.reduce((s, x) => s + (x || 0), 0)) - Math.abs(a.r.reduce((s, x) => s + (x || 0), 0)));
  const ph1 = f.ph[0].m, handKey = `${k}_hand`;
  return {
    k, id: fid, title: `${title} (${side})`, finger: true, fi, set, labels: pickLabels(set, joints[1]?.p || joints[0].p, tend),
    dofs: jn.map((n, i) => [n, () => (J.manual?.k === k ? J.manual.v[i] : L.fingers?.[k]?.[fi]?.[i])]),
    tend: balance(tend), dist: 0.2,
    centre: () => (joints[1] || joints[0]).p.clone().applyMatrix4((f.ph[1] || f.ph[0]).m.matrixWorld),
    viewDir: () => axis.clone().transformDirection(ph1.matrixWorld),
    handKey, ph: f.ph, inRegion: (p) => near(p) < 0.012, arms, cross, anchor: mcBase.clone(), R: 0.014, short: title.replace(' finger', ''),
  };
}

// ------------------------------------------------------------------ combined joints
// neighbours share a body segment (elbow-wrist = forearm, hip-knee = thigh ...); with "connect" on, the segment between
// two chosen neighbours is shown too (a capsule between their centres). Muscles that cross two or more chosen joints
// (crossing measured on the model: cross-section at the joint with parts on both sides) are the multi-joint muscles.
const NEAR = { shoulder: ['elbow', 'neck'], elbow: ['shoulder', 'wrist'], wrist: ['elbow', 'thumb', 'index', 'middle', 'ring', 'little'], hip: ['knee', 'trunk'], knee: ['hip', 'ankle'], ankle: ['knee'],
  neck: ['trunk', 'shoulder'], trunk: ['neck', 'hip'], thumb: ['wrist', 'index'], index: ['wrist', 'thumb', 'middle'], middle: ['wrist', 'index', 'ring'], ring: ['wrist', 'middle', 'little'], little: ['wrist', 'ring'] };
const SEGNAME = { 'elbow-shoulder': 'the upper arm', 'elbow-wrist': 'the forearm', 'hip-knee': 'the thigh', 'ankle-knee': 'the leg', 'hip-trunk': 'the pelvis', 'neck-trunk': 'the thoracic spine', 'neck-shoulder': 'the shoulder girdle' };
const ORDER = ['neck', 'shoulder', 'elbow', 'wrist', 'thumb', 'index', 'middle', 'ring', 'little', 'trunk', 'hip', 'knee', 'ankle'];
const PRESETS = [['shoulder+elbow', 'Shoulder + elbow'], ['elbow+wrist', 'Elbow + wrist'], ['wrist+index', 'Wrist + index finger'], ['shoulder+elbow+wrist', 'Whole arm'],
  ['hip+knee', 'Hip + knee'], ['knee+ankle', 'Knee + ankle'], ['hip+knee+ankle', 'Whole leg'], ['trunk+hip', 'Lower back + hip'], ['neck+shoulder', 'Neck + shoulder']];
const multiId = (ids) => [...new Set(ids)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('+');
function comp(k, id) { const key = `${k}:${id}`; if (!J.cache.has(key)) J.cache.set(key, isFinger(id) ? buildFinger(k, id) : buildBig(k, id)); return J.cache.get(key); }
function buildMulti(k, ids) {
  const C = ids.map((id) => comp(k, id)).filter(Boolean);
  if (C.length < 2) return C[0] || null;
  const bridges = [];
  if (J.connect) for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) if (NEAR[C[i].id]?.includes(C[j].id)) {
    const pair = [C[i].id, C[j].id].sort().join('-');
    bridges.push({ a: C[i].anchor, b: C[j].anchor, R: (C[i].R + C[j].R) / 2, name: SEGNAME[pair] || 'the palm between them' });
  }
  const set = new Set(C.flatMap((c) => [...c.set]));
  if (bridges.length) L.groups.forEach((g) => g.children.forEach((m) => {
    const part = m.userData.part; if (!part || set.has(m) || part.layer === 'skin' || part.layer === 'organs') return;
    if (/\b(left|right)\b/.test(part.name) && !sideRe(k).test(part.name)) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const bs = m.geometry.boundingSphere; if (!bridges.some((b) => segDist(bs.center, b.a, b.b) < bs.radius + b.R)) return;
    let n = 0, tot = 0; for (const [p] of samples(m)) { tot++; if (bridges.some((b) => segDist(p, b.a, b.b) < b.R)) n++; }
    if (n >= Math.max(8, tot * 0.04)) set.add(m);
  }));
  for (const c of C) if (c.G) for (const m of set) if (!c.cross.has(m) && m.userData.part.layer === 'muscles') {
    const x = attachTest(c.G, m); if (x) { c.cross.add(m); if (x.r != null) c.arms.set(m, [x.r]); }
  }
  // concatenated live angles; each muscle's moment arms placed under the joint they belong to
  const off = []; let o = 0; C.forEach((c) => { off.push(o); o += c.dofs.length; });
  const dofs = C.flatMap((c) => c.dofs.map(([n, f]) => [`${c.short} · ${n}`, f]));
  const expand = (m) => { const r = new Array(o).fill(null); C.forEach((c, ci) => { const a = c.arms.get(m); if (a) a.forEach((x, i) => (r[off[ci] + i] = x)); }); return r; };
  const segs = (m) => C.map((c) => ({ lab: c.short, r: c.arms.get(m) })).filter((x) => x.r);
  const muscles = new Set(C.flatMap((c) => [...c.cross]));
  const cross = [...muscles].map((m) => ({ m, cj: C.filter((c) => c.cross.has(m)) })).filter((x) => x.cj.length >= 2);
  const tot = (r) => r.reduce((a, x) => a + Math.abs(x || 0), 0);
  const seen = new Set(), tend = [];
  const nm = (m) => prettyName(m.userData.part.name);
  cross.map((x) => ({ ...x, r: expand(x.m) })).sort((a, b) => b.cj.length - a.cj.length || tot(b.r) - tot(a.r)).forEach((x) => {
    const name = nm(x.m); if (seen.has(name) || tend.length >= 7) return; seen.add(name);
    tend.push({ name, m: x.m, r: x.r, cross: true, joints: x.cj.map((c) => c.short), segs: segs(x.m) });
  });
  for (let round = 0; round < 4 && tend.length < 8; round++) for (const c of C) {
    const t = c.tend[round]; if (!t || tend.length >= 8) continue; const name = nm(t.m); if (seen.has(name)) continue; seen.add(name);
    tend.push({ name, m: t.m, r: expand(t.m), cross: false, joints: [c.short], segs: segs(t.m) });
  }
  // labels: the multi-joint muscles first (pinned halfway between the joints they cross), then each joint's own labels in turn
  const labels = [], lseen = new Set();
  for (const x of tend.filter((t) => t.cross)) {
    const cs = C.filter((c) => x.joints.includes(c.short)), mid = cs.reduce((a, c) => a.add(c.anchor), V()).multiplyScalar(1 / cs.length);
    let best = 0, bd = Infinity; for (const [p, i] of samples(x.m)) { const d = p.distanceTo(mid); if (d < bd) { bd = d; best = i; } }
    labels.push({ m: x.m, name: x.name, idx: best, layer: 'cross' }); lseen.add(x.name);
  }
  for (let i = 0; i < 14 && labels.length < 16; i++) for (const c of C) { const lb = c.labels[i]; if (lb && !lseen.has(lb.name) && labels.length < 16) { lseen.add(lb.name); labels.push(lb); } }
  let spread = 0; C.forEach((a) => C.forEach((b) => (spread = Math.max(spread, a.anchor.distanceTo(b.anchor)))));
  const lead = C.find((c) => c.big && !BIG[c.id].mid) || C[0], side = k === 'l' ? 'left' : 'right';
  const keepSide = C.some((c) => !(c.big && BIG[c.id].mid));
  return {
    k, id: C.map((c) => c.id).join('+'), multi: true, parts: C, bridges, nCross: cross.length,
    title: C.map((c) => c.short).join(' + ') + (keepSide ? ` (${side})` : ''), set, labels, dofs, tend,
    dist: Math.max(...C.map((c) => c.dist), spread * 2.4 + 0.25), fixedView: C.some((c) => c.fixedView),
    centre: () => C.reduce((a, c) => a.add(c.centre()), V()).multiplyScalar(1 / C.length),
    viewDir: () => lead.viewDir(),
    hasFinger: C.some((c) => c.finger), ph: C.find((c) => c.finger)?.ph,
    inRegion: (p) => C.some((c) => c.inRegion(p)) || bridges.some((b) => segDist(p, b.a, b.b) < b.R * 1.1),
  };
}

// bones on each side of a joint: a muscle that touches (within 12 mm on the model) a bone on both sides crosses it,
// even where it never cuts the plane through the joint centre (hamstrings start below the hip centre, on the ischium)
const CARP = 'capitate|hamate|lunate|pisiform|scaphoid|trapez|triquetr|metacarpal|phalanx';
const FOOT = 'talus|calcane|cuboid|cuneiform|navicular|metatarsal|phalanx';
const SIDES = {
  shoulder: [/scapula|clavicle|\brib\b|costal|sternum|vertebra|hip bone|sacrum/, new RegExp(`humerus|radius|ulna|${CARP}`)],
  elbow: [/scapula|clavicle|humerus/, new RegExp(`radius|ulna|${CARP}`)],
  wrist: [/humerus|radius|ulna/, new RegExp(CARP)],
  hip: [/hip bone|sacrum|coccyx|vertebra|\brib\b/, new RegExp(`femur|patella|tibia|fibula|${FOOT}`)],
  knee: [/hip bone|sacrum|femur/, new RegExp(`tibia|fibula|patella|${FOOT}`)],
  ankle: [/femur|tibia|fibula/, new RegExp(FOOT)],
};
function bonesOf(k) {
  const key = `bones:${k}`; if (J.cache.has(key)) return J.cache.get(key);
  const out = [];
  L.groups.forEach((g) => g.children.forEach((m) => {
    const p = m.userData.part; if (!p || (p.layer !== 'skeleton' && !/calcaneal tendon/.test(p.name))) return;
    if (/\b(left|right)\b/.test(p.name) && !sideRe(k).test(p.name)) return;
    const pts = samples(m, Math.max(1, Math.floor(m.geometry.attributes.position.count / 400))).map((x) => x[0]);
    out.push({ nm: p.name.replace(/\b(left|right) /g, ''), tendon: /calcaneal tendon/.test(p.name), pts, box: new THREE.Box3().setFromPoints(pts).expandByScalar(0.012) });
  }));
  J.cache.set(key, out); return out;
}
// muscle points within 12 mm of any bone matching re (empty if none)
function touching(P, box, bones, re) {
  const hit = []; hit.via = [];
  for (const b of bones) {
    if (!re.test(b.nm) || !b.box.intersectsBox(box)) continue;
    let n = 0; for (const p of P) { if (!b.box.containsPoint(p)) continue; for (const q of b.pts) if (q.distanceToSquared(p) < 0.000144) { hit.push(p); n++; break; } }
    if (n) hit.via.push(b);
  }
  return hit;
}
// where a tendon mesh ends distally (its insertion): mean of its most distal 10 % of points along d
function tendonEnd(b, d) { const s = [...b.pts].sort((x, y) => y.dot(d) - x.dot(d)), k = Math.max(3, Math.floor(s.length * 0.1)); return s.slice(0, k).reduce((a, p) => a.add(p), V()).multiplyScalar(1 / k); }

// does muscle m attach on both sides of joint G? -> { r } (line-of-pull moment arm, null if none) or null
function attachTest(G, m) {
  const SD = SIDES[G.id], part = m.userData.part;
  if (!SD || part.layer !== 'muscles' || /retinacul|aponeuros|fascia|ligament/.test(part.name)) return null;
  if (G.id === 'elbow' && /\b(ulnar|radial) head of\b/.test(part.name)) return null; // named for their origin on the forearm bone
  const bones = bonesOf(G.k), { c, d, n } = G;
  const P = samples(m, Math.max(1, Math.floor(m.geometry.attributes.position.count / 500))).map((x) => x[0]), box = new THREE.Box3().setFromPoints(P).expandByScalar(0.012);
  const a = touching(P, box, bones, SD[0]); if (a.length < 3) return null;
  const b = touching(P, box, bones, SD[1]); if (b.length < 3) return null;
  const P1 = a.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / a.length);
  const tv = b.via.find((x) => x.tendon); // through a separate tendon mesh (calcaneal tendon): the insertion is the tendon's end
  const P2 = tv ? tendonEnd(tv, d) : b.reduce((s, p) => s.add(p), V()).multiplyScalar(1 / b.length);
  // wrist, knee, ankle: the attachments must lie on opposite sides of the joint line (ball joints: the pelvis and
  // scapula wrap below the joint centre, so the bone test alone decides there)
  // (elbow: humerus to forearm / hand always crosses it; the epicondyle origins sit level with the joint centre)
  if (!['hip', 'shoulder', 'elbow'].includes(G.id)) { const m0 = 0.2 * G.R; if (!(P1.clone().sub(c).dot(d) < -m0 && P2.clone().sub(c).dot(d) > m0)) return null; }
  if (!G.armsOK) return { r: null };
  const u = P2.clone().sub(P1); if (u.lengthSq() < 1e-6) return { r: null }; u.normalize(); if (u.dot(d) < 0) u.negate();
  const r = P1.clone().sub(c).cross(u).dot(n.clone().cross(d).normalize());
  return { r: Math.abs(r) > 0.004 ? r : null };
}

// big joints: everything with vertices within R of the joint centre (rest pose)
function buildBig(k0, id) {
  const B = BIG[id], k = B.mid ? 'l' : k0, ck = B.c(k), pk = B.p(k), JC = L.rig.J[ck] || L.rig.LM[ck], JP = L.rig.J[pk] || L.rig.LM[pk];
  if (!JC || !JP) return null;
  const c = JC.p.clone(), A = L.atlas.anchors, ant = V(0, 0, A.anterior), d = (B.prox ? JP.p.clone().sub(c) : c.clone().sub(JP.p)).normalize();
  const set = new Set();
  L.groups.forEach((g) => g.children.forEach((m) => {
    const part = m.userData.part; if (!part || part.layer === 'skin' || part.layer === 'organs') return;
    if (!B.mid && /\b(left|right)\b/.test(part.name) && !sideRe(k).test(part.name)) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const bs = m.geometry.boundingSphere; if (bs.center.distanceTo(c) > bs.radius + B.R) return;
    let n = 0, tot = 0; for (const [p] of samples(m)) { tot++; if (p.distanceTo(c) < B.R) n++; }
    if (n >= Math.max(8, tot * 0.04)) set.add(m);
  }));
  // moment arms (flexion only): muscle cross-section centre within +-15 mm of the joint, along the limb axis
  const n0 = ant.clone().multiplyScalar(B.flexSide), n = n0.sub(d.clone().multiplyScalar(n0.dot(d))).normalize(), tend = [];
  const cross = new Set(), armsOK = !['neck', 'trunk', 'shoulder'].includes(id);
  for (const m of set) {
    const part = m.userData.part; if (part.layer !== 'muscles' || /retinacul|aponeuros|fascia|ligament/.test(part.name)) continue;
    if (id === 'elbow' && /\b(ulnar|radial) head of\b/.test(part.name)) continue; // named for their origin on a forearm bone
    let c2 = V(), cnt = 0, pro = 0, dis = 0;
    for (const [p] of samples(m)) { const q = p.clone().sub(c), ax = q.dot(d); if (ax < -0.02) pro++; if (ax > 0.02) dis++; if (Math.abs(ax) < 0.015 && q.clone().sub(d.clone().multiplyScalar(ax)).length() < B.R * 0.8) { c2.add(p); cnt++; } }
    if (id === 'shoulder' || cnt < 4 || pro < 4 || dis < 4) continue; // must cross the joint (shoulder: attachment test below)
    cross.add(m); if (!armsOK) continue;
    const r = c2.multiplyScalar(1 / cnt).sub(c).dot(n);
    if (Math.abs(r) > 0.004) tend.push({ name: prettyName(part.name), r: [r], m });
  }
  // attachment test for the muscles the slab missed; moment arm then from the line of pull (upper to lower attachment)
  const G = { id, k, c, d, n, R: B.R, armsOK };
  for (const m of set) if (!cross.has(m)) { const x = attachTest(G, m); if (x) { cross.add(m); if (x.r != null) tend.push({ name: prettyName(m.userData.part.name), r: [x.r], m, line: true }); } }
  tend.sort((a, b) => Math.abs(b.r[0]) - Math.abs(a.r[0]));
  const arms = new Map(tend.map((t) => [t.m, t.r]));
  const segKey = B.mid ? ck : `${k}_${B.seg}`;
  const side = B.mid ? '' : ` (${k === 'l' ? 'left' : 'right'})`;
  const lat = V(A.leftX * (k === 'l' ? 1 : -1), 0, 0);
  return {
    k, id, title: B.label + side, big: true, set, labels: pickLabels(set, c, tend),
    dofs: B.dofs(k).map(([nm, f]) => [nm, () => f(L.meas)]), tend: balance(tend), dist: B.dist, fixedView: !!B.front,
    centre: () => { const o = JC; return o.p.clone().applyMatrix4(L.M?.get(o.seg) || new THREE.Matrix4()); },
    viewDir: () => { const g = L.groups.get(o2seg(JC.seg)); const q = new THREE.Quaternion(); if (g) g.matrix.decompose(V(), q, V()); return (B.front ? ant.clone().add(lat.clone().multiplyScalar(0.35)) : lat.clone()).applyQuaternion(q); },
    segKey, inRegion: (p) => p.distanceTo(c) < B.R * 1.15, arms, cross, G, anchor: c.clone(), R: B.R, short: B.label,
  };
}
const o2seg = (s) => s;
// the two largest moment arms on each side of the joint (flexors +, extensors -), so both sides are shown
function balance(T) { const tot = (t) => t.r.reduce((a, x) => a + (x || 0), 0); const pos = T.filter((t) => tot(t) > 0).slice(0, 2), neg = T.filter((t) => tot(t) <= 0).slice(0, 2); return [...pos, ...neg]; }
function keepMasks(F) {
  if (F.masked) return; F.masked = true;
  const v = V();
  for (const m of F.set) {
    const geos = [m.geometry, m.userData.origGeo].filter(Boolean), pa = (m.userData.origGeo || m.geometry).attributes.position, keep = new Float32Array(pa.count);
    for (let i = 0; i < pa.count; i++) { v.set(pa.getX(i), pa.getY(i), pa.getZ(i)); keep[i] = F.inRegion(v) ? 1 : 0; }
    F.keep = F.keep || new Map(); F.keep.set(m, keep);
    geos.forEach((g) => g.setAttribute('jlKeep', new THREE.BufferAttribute(keep, 1)));
  }
}

function pickLabels(set, c, tend) {
  const pri = (m) => { const p = m.userData.part; if (tend.some((t) => t.m === m)) return 0; return { skeleton: 1, muscles: 2, arteries: 3, nerves: 3, veins: 4 }[p.layer] ?? 5; };
  const seen = new Set(), out = [];
  for (const m of [...set].sort((a, b) => pri(a) - pri(b))) {
    const nm = prettyName(m.userData.part.name); if (seen.has(nm)) continue; seen.add(nm);
    let best = 0, bd = Infinity; for (const [p, i] of samples(m)) { const dd = p.distanceTo(c); if (dd < bd) { bd = dd; best = i; } }
    out.push({ m, name: nm, idx: best, layer: m.userData.part.layer });
    if (out.length >= 14) break;
  }
  return out;
}

// ------------------------------------------------------------------ finger soft tissue: skinned to the phalanges
function buildSkin(F) {
  const k = F.k, hand = L.groups.get(`${k}_hand`), fore = L.groups.get(`${k}_forearm`); if (!hand) return null;
  const o = X.side[k], tgt = [];
  const pts = (ms, per) => ms.flatMap((m) => samples(m, Math.max(1, Math.floor(m.geometry.attributes.position.count / per))).map((x) => x[0]));
  const skel = (g, re) => (g ? g.children.filter((m) => m.userData.part?.layer === 'skeleton' && re.test(m.userData.part.name)) : []);
  if (fore) tgt.push({ kind: 'fore', P: pts(skel(fore, /radius|ulna/), 120) });
  tgt.push({ kind: 'hand', P: pts(skel(hand, /metacarpal|capitate|hamate|lunate|scaphoid|trapez|triquetr|pisiform/), 40) });
  o.fingers.forEach((f) => f.ph.forEach((ph) => tgt.push({ kind: 'ph', m: ph.m, P: pts([ph.m], 70) })));
  const list = []; let verts = 0;
  const hb = new THREE.Box3().setFromPoints(tgt.filter((t) => t.kind !== 'fore').flatMap((t) => t.P)).expandByScalar(0.03);
  for (const g of [hand, fore].filter(Boolean)) for (const m of g.children) {
    const part = m.userData.part; if (!part || part.layer === 'skeleton' || part.layer === 'skin' || !HAND_SOFT.test(part.name) || !sideRe(k).test(part.name)) continue;
    const pa = m.geometry.attributes.position, n = pa.count, rest = Float32Array.from(pa.array);
    const i1 = new Uint8Array(n), i2 = new Uint8Array(n), w = new Float32Array(n), v = V();
    let moving = 0;
    for (let i = 0; i < n; i++) {
      v.set(rest[3 * i], rest[3 * i + 1], rest[3 * i + 2]);
      if (!hb.containsPoint(v)) { i1[i] = i2[i] = g === hand ? 1 : 0; w[i] = 1; continue; }
      let a = 0, b = 0, da = Infinity, db = Infinity;
      for (let t = 0; t < tgt.length; t++) { let best = Infinity; for (const p of tgt[t].P) { const d = p.distanceToSquared(v); if (d < best) best = d; } if (best < da) { db = da; b = a; da = best; a = t; } else if (best < db) { db = best; b = t; } }
      da = Math.sqrt(da); db = Math.sqrt(db); const ea = Math.exp(-da / 0.003), eb = Math.exp(-db / 0.003);
      i1[i] = a; i2[i] = b; w[i] = ea + eb > 0 ? ea / (ea + eb) : 1; if (a > 1 || b > 1) moving++;
    }
    if (!moving && g === hand) continue;
    const geo = m.geometry.clone(); const kp = F.keep?.get(m); if (kp) geo.setAttribute('jlKeep', new THREE.BufferAttribute(kp, 1));
    list.push({ m, g, orig: m.geometry, geo, rest, i1, i2, w }); verts += n;
  }
  return { k, tgt, list, verts, tick: 0 };
}
function applySkin() {
  const S = J.skin; if (!S) return;
  const hand = L.groups.get(`${S.k}_hand`), fore = L.groups.get(`${S.k}_forearm`), Mh = hand.matrix, Mf = fore ? fore.matrix : Mh;
  const v = V(), a = V(), b = V();
  for (const d of S.list) {
    if (d.m.geometry !== d.geo) d.m.geometry = d.geo;
    const inv = d.g.matrix.clone().invert();
    const T = S.tgt.map((t) => (t.kind === 'fore' ? inv.clone().multiply(Mf) : t.kind === 'hand' ? inv.clone().multiply(Mh) : inv.clone().multiply(Mh).multiply(t.m.matrix)));
    const pos = d.geo.attributes.position.array, r = d.rest;
    for (let i = 0, n = d.w.length; i < n; i++) {
      v.set(r[3 * i], r[3 * i + 1], r[3 * i + 2]); a.copy(v).applyMatrix4(T[d.i1[i]]); b.copy(v).applyMatrix4(T[d.i2[i]]);
      const w = d.w[i]; pos[3 * i] = a.x * w + b.x * (1 - w); pos[3 * i + 1] = a.y * w + b.y * (1 - w); pos[3 * i + 2] = a.z * w + b.z * (1 - w);
    }
    d.geo.attributes.position.needsUpdate = true;
  }
  if (++S.tick % 4 === 0) S.list.forEach((d) => { d.geo.computeVertexNormals(); d.geo.computeBoundingSphere(); });
}
function restoreSkin() { if (J.skin) { J.skin.list.forEach((d) => { d.m.geometry = d.orig; }); J.skin = null; } }

// ------------------------------------------------------------------ manual sliders (no camera): move the finger yourself
function manualUI(F) {
  const el = $('#jl-manual');
  if (!F.finger) { el.hidden = true; J.manual = null; return; }
  el.hidden = false;
  const lim = F.id === 'thumb' ? [[-10, 60], [-10, 80]] : [[-20, 90], [0, 110], [-5, 80]];
  el.innerHTML = `<label><input type="checkbox" id="jl-man"> No camera: move the ${esc(F.title.replace(/ \(.*/, '').toLowerCase())} with sliders</label>
    ${F.dofs.map(([n], i) => `<label class="jl-sl">${n} <input type="range" data-jm="${i}" min="${lim[i][0]}" max="${lim[i][1]}" value="0" disabled><span>0°</span></label>`).join('')}`;
  const read = () => [...el.querySelectorAll('[data-jm]')].map((x) => +x.value);
  $('#jl-man').onchange = (e) => { el.querySelectorAll('[data-jm]').forEach((x) => (x.disabled = !e.target.checked)); J.manual = e.target.checked ? { k: F.k, v: read() } : null; };
  el.querySelectorAll('[data-jm]').forEach((x) => (x.oninput = () => { x.nextElementSibling.textContent = `${x.value}°`; if (J.manual) J.manual.v = read(); }));
}

// ------------------------------------------------------------------ every frame (before render)
const pv = V();
function frame(t) {
  const F = J.F; if (!J.on || !F || !L.M) return;
  // manual finger drive (no camera): same per-joint rotation the camera uses
  if (J.manual && F.finger && L.src !== 'camera') {
    const fj = { lFingers: null, rFingers: null }; const arr = Array.from({ length: 5 }, (_, i) => (i === F.fi ? J.manual.v : (F.id === 'thumb' && i === 0 ? [0, 0] : [0, 0, 0])));
    fj[`${F.k}Fingers`] = arr; applyExtras(L.M, fj, false);
  }
  if ((F.finger || F.hasFinger) && J.skinOn && !L.studio) { if (!J.skin || J.skin.k !== F.k) J.skin = buildSkin(F); applySkin(); }
  L.scene.updateMatrixWorld();
  if (J.follow) { const c = F.centre(); if (J.lastC) { const dlt = c.clone().sub(J.lastC); if (dlt.lengthSq() > 1e-10) { L.camera.position.add(dlt); L.controls.target.add(dlt); } } J.lastC = c; }
  // live values
  const vals = F.dofs.map(([, f], i) => { const x = f(); return x == null || !Number.isFinite(x) ? null : J.filt[i].filter(x, t); });
  if (F.finger) { const tt = L.fingers?.['t' + F.k]; if (tt && tt !== J.hz.lastT) { J.hz.lastT = tt; J.hz.n++; } }
  if (t - J.hz.t0 > 1) { J.hz.v = J.hz.n / (t - J.hz.t0); J.hz.n = 0; J.hz.t0 = t; }
  J.hist.push({ t, v: vals }); while (J.hist.length && t - J.hist[0].t > 10) J.hist.shift();
  hud(F, vals, t); glide(F, vals); labels(F);
}

function hud(F, vals, t) {
  const el = $('#jl-hud'); const live = F.finger ? (J.manual ? 'sliders' : L.fingers?.[F.k] && performance.now() - (L.fingers['w' + F.k] || 0) < 600 ? `camera · hand seen · ${J.hz.v.toFixed(0)} updates/s` : 'camera: hand not seen') : (L.src === 'camera' ? 'camera · body tracker' : L.src === 'demo' ? 'demo motion' : L.src === 'studio' ? 'studio' : 'no live input');
  if (!el.dataset.k || el.dataset.k !== F.id + F.k) {
    el.dataset.k = F.id + F.k;
    el.innerHTML = `<div class="jl-h">${esc(F.title)} <small>live</small></div><div class="jl-src"></div>
      <div class="jl-rows">${F.dofs.map(([n], i) => `<div class="jl-r"><i style="background:${col(i)}"></i><span>${esc(n)}</span><b data-jv="${i}">—</b></div>`).join('')}</div>
      <canvas class="jl-chart" width="560" height="170"></canvas><div class="jl-x"></div>`;
  }
  el.querySelector('.jl-src').textContent = live;
  vals.forEach((v, i) => { const b = el.querySelector(`[data-jv="${i}"]`); if (b) b.textContent = v == null ? '—' : `${v.toFixed(1)}°`; });
  // 10 s trace
  const cv = el.querySelector('.jl-chart'), g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
  const all = J.hist.flatMap((h) => h.v.filter((x) => x != null)); const lo = Math.min(-10, ...all), hi = Math.max(90, ...all);
  const y = (v) => H - 14 - ((v - lo) / (hi - lo)) * (H - 26), x = (tt) => W - ((t - tt) / 10) * W;
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.font = '18px system-ui'; g.fillStyle = 'rgba(255,255,255,.45)';
  for (const gv of [0, 45, 90].filter((q) => q >= lo && q <= hi)) { g.beginPath(); g.moveTo(0, y(gv)); g.lineTo(W, y(gv)); g.stroke(); g.fillText(`${gv}°`, 4, y(gv) - 3); }
  F.dofs.forEach((_, i) => { g.strokeStyle = col(i); g.lineWidth = 3; g.beginPath(); let st = false; for (const h of J.hist) { const v = h.v[i]; if (v == null) { st = false; continue; } if (!st) { g.moveTo(x(h.t), y(v)); st = true; } else g.lineTo(x(h.t), y(v)); } g.stroke(); });
  // finger: how much the DIP follows the PIP (slope through the origin, last 3 s, needs 20 deg of PIP range)
  const xe = el.querySelector('.jl-x');
  if (F.finger && F.dofs.length === 3) {
    const rec = J.hist.filter((h) => t - h.t < 3 && h.v[1] != null && h.v[2] != null), pr = rec.map((h) => h.v[1]);
    if (rec.length > 15 && Math.max(...pr) - Math.min(...pr) >= 20) { let sxy = 0, sxx = 0; rec.forEach((h) => { sxy += h.v[1] * h.v[2]; sxx += h.v[1] * h.v[1]; }); xe.innerHTML = `DIP follows PIP × <b>${(sxy / sxx).toFixed(2)}</b> <small>(last 3 s, ${rec.length} samples)</small>`; }
    else xe.innerHTML = '<small>Bend and straighten the finger to measure how the DIP follows the PIP.</small>';
  } else xe.innerHTML = '';
}

function glide(F, vals) {
  const el = $('#jl-glide');
  if (!F.tend.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
  el.style.display = '';
  const rows = F.tend.map((tn) => { let mm = 0, ok = false; tn.r.forEach((r, i) => { const a = vals[i]; if (r != null && a != null) { mm += r * 1000 * THREE.MathUtils.degToRad(a); ok = true; } }); return { tn, mm: ok ? mm : null }; });
  el.innerHTML = `<div class="jl-gh">Tendon glide <small>moment arm × angle</small></div>${rows.map(({ tn, mm }) => `<div class="jl-g"><b>${mm == null ? '—' : `${mm >= 0 ? '' : '−'}${Math.abs(mm).toFixed(1)}`}</b><small>mm</small><span>${esc(tn.name)}${tn.cross ? ` <i class="jl-x2">${tn.joints.length} joints</i>` : ''}</span><em>${F.multi ? (tn.segs.length ? tn.segs.map((sg) => `${esc(sg.lab)} ${sg.r.map((r) => (r == null ? '·' : `${r >= 0 ? '+' : '−'}${Math.abs(r * 1000).toFixed(1)}`)).join(' / ')}`).join(' · ') + ' mm' : `crosses ${tn.joints.map(esc).join(' + ')} (no flexion arm on the model there)`) : `arm ${tn.r.map((r) => (r == null ? '·' : `${(r * 1000).toFixed(1)}`)).join(' / ')} mm`}</em></div>`).join('')}
    <p class="jl-gn">${F.multi ? 'Violet = crosses two or more of the chosen joints: its glide is the sum over every joint it crosses, so motion at one joint can cancel or add to the other. ' : ''}+ = tendon pulled toward the body. Moment arms from this model's geometry at each joint (${F.dofs.map(([n]) => esc(n.split(' ')[0])).join(' / ')}). Teaching model, not a measuring device.</p>`;
}

function labels(F) {
  const svg = $('#jl-svg'), box = $('#jl-lbls');
  if (!J.labels) { svg.innerHTML = ''; box.innerHTML = ''; return; }
  const r = L.renderer.domElement.getBoundingClientRect(), cx = F.centre().project(L.camera);
  const jx = ((cx.x + 1) / 2) * r.width;
  const items = [];
  for (const lb of F.labels) {
    if (!lb.m.visible) continue;
    const pa = lb.m.geometry.attributes.position; pv.set(pa.getX(lb.idx), pa.getY(lb.idx), pa.getZ(lb.idx)).applyMatrix4(lb.m.matrixWorld).project(L.camera);
    if (pv.z > 1 || Math.abs(pv.x) > 1.2 || Math.abs(pv.y) > 1.2) continue;
    items.push({ lb, x: ((pv.x + 1) / 2) * r.width, y: ((1 - pv.y) / 2) * r.height });
  }
  if (box.dataset.k !== F.id + F.k) { box.dataset.k = F.id + F.k; box.innerHTML = F.labels.map((lb, i) => `<span class="jl-lb jl-${lb.layer}" data-li="${i}">${esc(lb.name)}</span>`).join(''); }
  const gl = $('#jl-glide'), glL = gl && gl.style.display !== 'none' && gl.offsetWidth ? gl.getBoundingClientRect().left - r.left - 10 : r.width - 12;
  const colX = { L: Math.max(12, r.width * 0.2), R: Math.min(glL - 150, r.width * 0.8) }, h = 19, top = 70, out = [];
  for (const side of ['L', 'R']) {
    const its = items.filter((it) => (side === 'L' ? it.x < jx : it.x >= jx)).sort((a, b) => a.y - b.y);
    let yy = top; const span = Math.max(its.length * h, 1), start = Math.max(top, Math.min(r.height - 30 - span, (its.reduce((s, it) => s + it.y, 0) / Math.max(1, its.length)) - span / 2));
    yy = start;
    for (const it of its) { const ly = Math.max(yy, Math.min(it.y, r.height - 30)); out.push({ ...it, side, ly }); yy = ly + h; }
  }
  const shown = new Set(out.map((o) => o.lb));
  box.querySelectorAll('[data-li]').forEach((s) => { const o = out.find((q) => q.lb === F.labels[+s.dataset.li]); if (!o) { s.style.display = 'none'; return; } s.style.display = ''; const w = s.offsetWidth;
    // right column: starts at colX.R, but never runs under the glide panel (shifted left so it ends before it)
    o.lx = o.side === 'L' ? colX.L - w : Math.min(r.width * 0.8, glL - w); s.style.transform = `translate(${o.lx}px, ${o.ly - 9}px)`; });
  svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  svg.innerHTML = out.map((o) => { const ex = o.side === 'L' ? colX.L + 4 : (o.lx ?? colX.R) - 4, ey = o.ly; return `<path d="M${o.x},${o.y} L${(o.x + ex) / 2 + (o.side === 'L' ? -8 : 8)},${ey} L${ex},${ey}" class="jl-ln jl-${o.lb.layer}"/><circle cx="${o.x}" cy="${o.y}" r="2.6" class="jl-dot jl-${o.lb.layer}"/>`; }).join('');
  void shown;
}
