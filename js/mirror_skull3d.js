// Live Mirror 3D skull: the BodyParts3D skull (cranial and facial bones, all
// 28 permanent teeth) and, when the Brain layer is on, the BodyParts3D brain
// meshes, drawn as a glowing see-through "X-ray" over the camera image and
// turning with the head. Only these parts are read out of the shared atlas
// packs (HTTP byte ranges, about 6 MB; a server without range support sends the
// whole pack and the parts are cut from it). Nothing new is downloaded from
// anywhere else and nothing leaves the browser.
//
// Placement: a head frame is built from the face tracker (the two iris centres,
// forehead to chin, and the nose direction) and the skull's own frame (the two
// eye lenses, up, and front) is mapped onto it, scaled by the distance between
// the irises. It is ONE reference skull placed on your face, not your own bones.

import * as THREE from 'three';

const SKULL = /^(frontal bone|(left|right) parietal bone|occipital bone|(left|right) temporal bone|sphenoid bone|ethmoid|(left|right) nasal bone|(left|right) maxilla|(left|right) zygomatic bone|(left|right) lacrimal bone|(left|right) palatine bone|(left|right) inferior nasal concha|vomer|mandible|.* secondary .*tooth)$/;
const BRAIN = /^(white matter of (left|right) cerebral hemisphere|cerebellum|(left|right) occipital lobe|(left|right) superior parietal lobule|cardinal segment of brain|peduncle of midbrain|segment of hindbrain)$/;
const LENS = /^(left|right) lens$/;

// labels taken from the meshes themselves (bilateral bones: the side nearer the camera is labelled)
const LABELS = [
  { text: 'Frontal bone', parts: ['frontal bone'] },
  { text: 'Parietal bone', parts: ['left parietal bone', 'right parietal bone'] },
  { text: 'Temporal bone', parts: ['left temporal bone', 'right temporal bone'] },
  { text: 'Sphenoid (greater wing)', parts: ['sphenoid bone'], lateral: true },
  { text: 'Nasal bone', parts: ['left nasal bone', 'right nasal bone'] },
  { text: 'Zygomatic bone', parts: ['left zygomatic bone', 'right zygomatic bone'] },
  { text: 'Maxilla', parts: ['left maxilla', 'right maxilla'] },
  { text: 'Teeth', parts: ['right upper central secondary incisor tooth'] },
  { text: 'Mandible', parts: ['mandible'] },
  { text: 'Occipital bone', parts: ['occipital bone'], back: true },
];
const BRAIN_LABELS = [
  { text: 'Cerebrum (white matter)', parts: ['white matter of left cerebral hemisphere', 'white matter of right cerebral hemisphere'] },
  { text: 'Cerebellum', parts: ['cerebellum'] },
  { text: 'Brainstem', parts: ['segment of hindbrain'] },
];

export const LOOKS = {
  xray: { label: '3D X-ray', bone: [0.82, 0.92, 1.0], boneCore: [0.16, 0.24, 0.4], tooth: [1, 1, 1], brain: [0.55, 0.78, 1.0], brainCore: [0.1, 0.2, 0.42] },
  gold: { label: '3D gold', bone: [1.0, 0.86, 0.58], boneCore: [0.3, 0.18, 0.06], tooth: [1, 0.97, 0.88], brain: [1.0, 0.55, 0.72], brainCore: [0.4, 0.12, 0.2] },
  cyan: { label: '3D hologram', bone: [0.45, 1.0, 0.95], boneCore: [0.02, 0.22, 0.3], tooth: [0.85, 1, 1], brain: [0.95, 0.5, 1.0], brainCore: [0.2, 0.05, 0.35] },
};
const CFG_KEY = 'mx-skull3d';
export const S3 = (() => { const d = { look: 'xray', size: 100, lift: 0, glow: 100 }; try { return { ...d, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; } catch { return d; } })();
export function saveSkullCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(S3)); } catch { /* private window */ } }

const R = { state: 'idle', canvas: null, renderer: null, scene: null, cam: null, head: null, brain: null, mats: {}, model: null, anchors: [], err: null, sm: null };

export const skull3dReady = () => R.state === 'ready';
export const skull3dState = () => R.state;
export const skull3dError = () => R.err;

/** Start loading (once). Safe to call every frame. */
export function ensureSkull3d() {
  if (R.state !== 'idle') return;
  R.state = 'loading';
  load().then(() => { R.state = 'ready'; }).catch((e) => { R.state = 'failed'; R.err = e.message || String(e); console.warn('3D skull unavailable, using the 2D outline:', e); });
}

// ------------------------------------------------------------------ loading
async function load() {
  const res = await fetch('/Vivarta_4D/rt/atlas/index.json'); if (!res.ok) throw new Error('atlas index not found');
  const index = await res.json();
  const span = index.bbox_span, mn = index.bbox_min, up = span.indexOf(Math.max(...span)), center = [0, 1, 2].map((a) => mn[a] + span[a] / 2);
  const pick = (layer, rx) => index.parts.filter((p) => p.layer === layer && rx.test(p.name));
  const want = { skeleton: pick('skeleton', SKULL), nerves: pick('nerves', BRAIN), organs: pick('organs', LENS) };
  const files = Object.fromEntries(index.layers.map((L) => [L.key, L.file]));
  const out = new Map(); // part id -> { part, pos: Float32Array, idx: Uint32Array }
  await Promise.all(Object.entries(want).map(async ([layer, parts]) => {
    const bytes = await readRanges(`/Vivarta_4D/rt/atlas/${files[layer]}`, parts);
    for (const p of parts) {
      const q = new Uint16Array(bytes(p.vOff, p.vCount * 6)), pos = new Float32Array(q.length);
      for (let i = 0; i < q.length; i += 3) {
        const v0 = ((mn[0] + (q[i] / 65535) * span[0]) - center[0]) / 1000, v1 = ((mn[1] + (q[i + 1] / 65535) * span[1]) - center[1]) / 1000, v2 = ((mn[2] + (q[i + 2] / 65535) * span[2]) - center[2]) / 1000;
        if (up === 2) { pos[i] = v0; pos[i + 1] = v2; pos[i + 2] = -v1; } else if (up === 1) { pos[i] = v0; pos[i + 1] = v1; pos[i + 2] = v2; } else { pos[i] = v1; pos[i + 1] = v0; pos[i + 2] = v2; }
      }
      out.set(p.id, { part: p, pos, idx: new Uint32Array(bytes(p.iOff, p.iCount * 4)) });
    }
  }));
  build(out);
}

// fetch only the byte ranges the parts need (near ranges merged); fall back to the whole file if ranges are not served
async function readRanges(url, parts) {
  const iv = parts.flatMap((p) => [[p.vOff, p.vOff + p.vCount * 6], [p.iOff, p.iOff + p.iCount * 4]]).sort((a, b) => a[0] - b[0]);
  const cl = [];
  for (const [a, b] of iv) { const last = cl[cl.length - 1]; if (last && a - last[1] < 200000) last[1] = Math.max(last[1], b); else cl.push([a, b]); }
  const got = []; // { a, b, buf, base }
  const one = async ([a, b]) => { const r = await fetch(url, { headers: { Range: `bytes=${a}-${b - 1}` } }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return { r, buf: await r.arrayBuffer(), a, b }; };
  const first = await one(cl[0]);
  if (first.r.status !== 206) got.push({ a: 0, b: Infinity, buf: first.buf, base: 0 }); // whole file came back
  else {
    got.push({ a: first.a, b: first.b, buf: first.buf, base: first.a });
    (await Promise.all(cl.slice(1).map(one))).forEach((x) => got.push({ a: x.a, b: x.b, buf: x.buf, base: x.a }));
  }
  return (off, len) => { const g = got.find((x) => off >= x.a && off + len <= x.b); if (!g) throw new Error('range missing'); return g.buf.slice(off - g.base, off - g.base + len); };
}

function shader(base, core, power, gain) {
  return new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(...base) }, uCore: { value: new THREE.Color(...core) }, uPow: { value: power }, uGain: { value: gain } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // see-through X-ray: edges seen side-on glow, faces seen straight on stay faint; layers add up like film density
    fragmentShader: 'uniform vec3 uRim; uniform vec3 uCore; uniform float uPow; uniform float uGain; varying vec3 vN; void main(){ float f = pow(1.0 - abs(normalize(vN).z), uPow); vec3 c = mix(uCore, uRim, f) * (0.18 + 1.05 * f) * uGain; gl_FragColor = vec4(c, 1.0); }',
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

function build(out) {
  const stage = document.querySelector('#overlay');
  R.canvas = document.createElement('canvas'); R.canvas.id = 'skull3d'; R.canvas.setAttribute('aria-hidden', 'true');
  R.canvas.style.pointerEvents = 'none';
  stage.parentNode.insertBefore(R.canvas, stage); // under the 2D labels, over the video
  R.renderer = new THREE.WebGLRenderer({ canvas: R.canvas, antialias: true, alpha: true, premultipliedAlpha: false });
  R.renderer.setPixelRatio(1); R.renderer.setClearColor(0x000000, 0);
  R.scene = new THREE.Scene();
  R.cam = new THREE.Camera(); R.cam.matrixAutoUpdate = false;
  R.head = new THREE.Group(); R.head.matrixAutoUpdate = false; R.scene.add(R.head);
  R.brain = new THREE.Group(); R.head.add(R.brain); R.skullG = new THREE.Group(); R.head.add(R.skullG);
  R.mats = { bone: shader([1, 1, 1], [0, 0, 0], 2.2, 0.55), tooth: shader([1, 1, 1], [0, 0, 0], 1.6, 0.8), brain: shader([1, 1, 1], [0, 0, 0], 1.8, 0.45) };
  const byName = new Map();
  for (const { part, pos, idx } of out.values()) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingBox();
    const entry = { part, pos, g }; (byName.get(part.name) || byName.set(part.name, []).get(part.name)).push(entry);
    if (LENS.test(part.name)) continue; // lenses only anchor the eyes
    const isBrain = part.layer === 'nerves', isTooth = /tooth$/.test(part.name);
    const m = new THREE.Mesh(g, isBrain ? R.mats.brain : isTooth ? R.mats.tooth : R.mats.bone); m.frustumCulled = false;
    (isBrain ? R.brain : R.skullG).add(m);
  }
  const centroid = (name) => { const e = byName.get(name); if (!e) return null; const c = new THREE.Vector3(); let n = 0; for (const { pos } of e) for (let i = 0; i < pos.length; i += 3) { c.x += pos[i]; c.y += pos[i + 1]; c.z += pos[i + 2]; n++; } return c.divideScalar(n || 1); };
  const lensL = centroid('left lens'), lensR = centroid('right lens'), nasal = centroid('left nasal bone')?.add(centroid('right nasal bone')).multiplyScalar(0.5), occ = centroid('occipital bone');
  if (!lensL || !lensR || !nasal || !occ) throw new Error('skull reference parts missing');
  // skull frame: r = toward the subject's left, u = up, f = toward the front
  const u = new THREE.Vector3(0, 1, 0);
  const r = lensL.clone().sub(lensR); r.addScaledVector(u, -r.dot(u)).normalize();
  const f = nasal.clone().sub(occ); f.addScaledVector(u, -f.dot(u)).addScaledVector(r, -f.dot(r)).normalize();
  const eyeMid = lensL.clone().add(lensR).multiplyScalar(0.5);
  // skull height (eye level to the lowest point of the mandible) for the vertical "lift" setting
  const mand = byName.get('mandible')?.[0]?.g.boundingBox;
  R.model = { r, u, f, eyeMid, ipd: lensL.distanceTo(lensR), drop: mand ? eyeMid.y - mand.min.y : 0.1 };
  // label anchors: the outermost vertex of each bone in the direction of its centroid from the skull centre
  const skullBox = new THREE.Box3(); R.skullG.children.forEach((m) => skullBox.union(m.geometry.boundingBox));
  const sc = skullBox.getCenter(new THREE.Vector3());
  const anchorOf = (name) => {
    const e = byName.get(name)?.[0]; if (!e) return null; const c = centroid(name), d = c.clone().sub(sc).normalize(); let best = -Infinity, bp = c;
    for (let i = 0; i < e.pos.length; i += 3) { const v = new THREE.Vector3(e.pos[i], e.pos[i + 1], e.pos[i + 2]), k = v.clone().sub(sc).dot(d); if (k > best) { best = k; bp = v; } }
    return bp;
  };
  // a bone that straddles the midline (sphenoid): its outermost point to each side and a little forward (the greater wings)
  const lateralOf = (name) => { const e = byName.get(name)?.[0]; if (!e) return []; return [1, -1].map((sg) => { const d = r.clone().multiplyScalar(sg).addScaledVector(f, 0.35); let best = -Infinity, bp = null; for (let i = 0; i < e.pos.length; i += 3) { const v = new THREE.Vector3(e.pos[i], e.pos[i + 1], e.pos[i + 2]), k = v.dot(d); if (k > best) { best = k; bp = v; } } return bp; }).filter(Boolean); };
  const mk = (L, group) => ({ ...L, group, pts: L.lateral ? L.parts.flatMap(lateralOf) : L.parts.map(anchorOf).filter(Boolean) });
  R.anchors = [...LABELS.map((L) => mk(L, 'skull')), ...BRAIN_LABELS.map((L) => mk(L, 'brain'))];
  R.box = skullBox;
  applyLook();
}

export function applyLook() {
  if (!R.mats.bone) return;
  const L = LOOKS[S3.look] || LOOKS.xray, g = (S3.glow || 100) / 100;
  const set = (m, rim, core, gain) => { m.uniforms.uRim.value.setRGB(...rim); m.uniforms.uCore.value.setRGB(...core); m.uniforms.uGain.value = gain * g; };
  set(R.mats.bone, L.bone, L.boneCore, 0.55); set(R.mats.tooth, L.tooth, L.boneCore, 0.85); set(R.mats.brain, L.brain, L.brainCore, 0.5);
}

// ------------------------------------------------------------------ per frame
const v3 = (p, W) => new THREE.Vector3(p.x, p.y, (p.z || 0) * W);

/**
 * Draw the skull for one frame. `lm` = smoothed face landmarks (normalised x, y, z, camera image not mirrored);
 * the screen is mirrored, so x becomes (1 - x). Returns { labels, box } in canvas pixels, or null when not ready.
 */
export function skull3dFrame(lm, W, H, { brain = false, skull = true } = {}) {
  if (R.state !== 'ready') { ensureSkull3d(); return null; }
  if (R.canvas.width !== W || R.canvas.height !== H) R.renderer.setSize(W, H, false);
  R.canvas.hidden = false;
  const P = (i) => { const p = lm[i]; return new THREE.Vector3((1 - p.x) * W, p.y * H, (p.z || 0) * W); };
  const irisR = lm.length > 473 ? P(468) : P(33).add(P(133)).multiplyScalar(0.5), irisL = lm.length > 473 ? P(473) : P(263).add(P(362)).multiplyScalar(0.5);
  // face frame in screen pixels (x right, y down, z away from the camera)
  let r = irisL.clone().sub(irisR); const ipdPx = r.length(); r.normalize();
  const u = P(10).sub(P(152)); u.addScaledVector(r, -u.dot(r)).normalize();
  const f = P(1).sub(P(234).add(P(454)).multiplyScalar(0.5)); f.addScaledVector(r, -f.dot(r)).addScaledVector(u, -f.dot(u)).normalize();
  const M = R.model;
  let s = (ipdPx / M.ipd) * (S3.size / 100);
  R.sm = R.sm ? { s: R.sm.s + 0.35 * (s - R.sm.s) } : { s }; s = R.sm.s; // scale is the noisiest term: smooth it a little more
  const eyes = irisR.clone().add(irisL).multiplyScalar(0.5).addScaledVector(u, (S3.lift / 100) * M.drop * s);
  // linear part maps the skull frame (r, u, f) onto the face frame; may include a reflection (mirrored screen)
  const A = new THREE.Matrix3().set(r.x, u.x, f.x, r.y, u.y, f.y, r.z, u.z, f.z);
  const B = new THREE.Matrix3().set(M.r.x, M.u.x, M.f.x, M.r.y, M.u.y, M.f.y, M.r.z, M.u.z, M.f.z).transpose();
  const L3 = A.multiply(B).multiplyScalar(s), e = L3.elements;
  const t = eyes.clone().sub(M.eyeMid.clone().applyMatrix3(L3));
  const T = new THREE.Matrix4().set(e[0], e[3], e[6], t.x, e[1], e[4], e[7], t.y, e[2], e[5], e[8], t.z, 0, 0, 0, 1);
  R.head.matrix.copy(T); R.head.matrixWorldNeedsUpdate = true;
  R.brain.visible = !!brain; R.skullG.visible = !!skull;
  // pixels -> clip space (orthographic; nearer = smaller z)
  R.cam.projectionMatrix.set(2 / W, 0, 0, -1, 0, -2 / H, 0, 1, 0, 0, 1 / (4 * W), 0, 0, 0, 0, 1);
  R.cam.projectionMatrixInverse.copy(R.cam.projectionMatrix).invert();
  R.renderer.render(R.scene, R.cam);
  // projected labels and the skull's screen box (for laying labels out beside it)
  const proj = (p) => p.clone().applyMatrix4(T);
  const labels = [];
  for (const a of R.anchors) {
    if (a.group === 'brain' ? !brain : !skull) continue;
    if (!a.pts.length) continue;
    // nearer side of a bilateral bone; keeps the current side until the other is clearly nearer (~6 mm), so labels do not flicker
    const qs = a.pts.map(proj); let k = a.k ?? 0; if (k >= qs.length) k = 0;
    qs.forEach((qq, i) => { if (qq.z < qs[k].z - 0.006 * s) k = i; }); a.k = k; const q = qs[k];
    if (a.back && q.z < t.z) continue; // occipital: only when the back of the head is towards the camera
    if (q.x < 0 || q.x > W || q.y < 0 || q.y > H) continue;
    labels.push({ text: a.text, x: q.x, y: q.y, group: 'face' });
  }
  const bx = R.box, corners = [];
  for (const X of [bx.min.x, bx.max.x]) for (const Y of [bx.min.y, bx.max.y]) for (const Z of [bx.min.z, bx.max.z]) corners.push(proj(new THREE.Vector3(X, Y, Z)));
  // the box corners overshoot a rounded skull; shrink a little toward the centre
  const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, hw = (Math.max(...xs) - Math.min(...xs)) / 2 * 0.9;
  return { labels, box: { x0: cx - hw, x1: cx + hw, y0: Math.min(...ys), y1: Math.max(...ys) } };
}

export function skull3dClear() {
  if (R.state !== 'ready') return;
  R.renderer.clear(); R.canvas.hidden = true;
}
