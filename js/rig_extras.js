// Rig extras for the Movement studio: motions the base rig (rig.js) does not carry, added on top of its segment
// matrices without changing the shared solver.
//  - Shoulder girdle: elevation / depression and protraction / retraction of clavicle + scapula about the
//    sternoclavicular joint, and scapular upward rotation: the scapula (its own segment) turns on the clavicle at the
//    acromioclavicular joint, about the normal of its own plane (Ludewig 2009, doi 10.2106/JBJS.G.01483: upward rotation
//    is measured relative to the clavicle), and carries the humeral head with its socket.
//    Optional scapulohumeral rhythm: beyond 30° of arm elevation, 2° at the glenohumeral joint for each 1° of scapular
//    upward rotation, i.e. a third of the elevation (Inman 1944, standard anatomy, grade U here). Until 2026-12-28 the
//    code took half (1:1) and turned the scapula about its medial border, so the socket left the humeral head (107 mm
//    at 170° flexion).
//  - Forearm rotation: the radius (its own segment) turns about the axis from the radial head to the ulnar head; the hand turns with it.
//  - Fingers and toes: each phalanx flexes about its own proximal joint (MCP / PIP / DIP; thumb MCP / IP; toes MTP / IP).
//  - Subtalar inversion / eversion: the foot turns about an axis inclined 42° up and 16° medial to the long axis of the
//    foot, through the talus (Inman 1976 average, grade U here).
//  - Short foot: the medial column (navicular, medial cuneiform, first metatarsal, big toe) turns about the first
//    metatarsal head so the arch rises.
//  - Breathing: rib cage widens side to side and front to back and the diaphragm descends. Pelvic floor: the pelvic
//    floor muscles lift. Both are schematic sizes, not measurements.
//  - Soft-tissue blending: muscles that cross a joint follow BOTH bones (per-vertex blend of the two segment
//    transforms near the joint), so long muscles bend with the knee, hip, elbow and shoulder instead of staying rigid.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rotAbout = (p, axis, deg) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationAxis(axis.clone().normalize(), THREE.MathUtils.degToRad(deg))).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
let X = null;
export function extrasState() { return X; }
const FINGER_ORDER = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'];

function meshPts(m, step = 3) { const pa = m.geometry.attributes.position, out = []; for (let i = 0; i < pa.count; i += step) out.push(V(pa.getX(i), pa.getY(i), pa.getZ(i))); return out; }
function extreme(P, d) { let b = null, bv = -Infinity; for (const p of P) { const v = p.dot(d); if (v > bv) { bv = v; b = p; } } return b?.clone(); }
const centroid = (P) => P.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / Math.max(1, P.length));

export function initExtras(L) {
  if (X) return X;
  const A = L.atlas.anchors, up = V(0, 1, 0), down = V(0, -1, 0), ant = V(0, 0, A.anterior), left = V(A.leftX, 0, 0);
  const byName = new Map(); L.groups.forEach((g, key) => g.children.forEach((m) => { if (m.userData.part) byName.set(m.userData.part.name, { m, key }); }));
  const children = new Map(); L.rig.segs.forEach((s) => { if (s.parent) { if (!children.has(s.parent)) children.set(s.parent, []); children.get(s.parent).push(s.key); } });
  const desc = (k) => [k, ...(children.get(k) || []).flatMap(desc)];
  X = { L, byName, desc, side: {}, ribs: null, dia: [], pfloor: [], skin: null };
  for (const [side, k] of [['left', 'l'], ['right', 'r']]) {
    const lat = side === 'left' ? left.clone() : left.clone().negate(), med = lat.clone().negate(), o = (X.side[k] = { lat, med });
    const sca = byName.get(`${side} scapula`), rad = byName.get(`${side} radius`), uln = byName.get(`${side} ulna`);
    o.sc = L.rig.LM[`${k}_sternoclavicular`]?.p;
    const cla = byName.get(`${side} clavicle`);
    if (sca && cla) {
      const P = meshPts(sca.m), c = centroid(P.map((p) => p.clone()));
      // plane of the scapula: normal = least-variance direction of its points (power iteration for the two largest)
      const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const p of P) { const d = [p.x - c.x, p.y - c.y, p.z - c.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; }
      const mul = (v) => V(C[0][0] * v.x + C[0][1] * v.y + C[0][2] * v.z, C[1][0] * v.x + C[1][1] * v.y + C[1][2] * v.z, C[2][0] * v.x + C[2][1] * v.y + C[2][2] * v.z);
      let e1 = V(0.3, 1, 0.2).normalize(); for (let i = 0; i < 60; i++) e1 = mul(e1).normalize();
      let e2 = V(1, 0.1, 0.3); for (let i = 0; i < 60; i++) { e2 = mul(e2); e2.addScaledVector(e1, -e2.dot(e1)).normalize(); }
      const nrm = e1.clone().cross(e2).normalize(); if (nrm.dot(ant) < 0) nrm.negate();
      o.scap = sca.m; o.scapAxis = nrm; o.scapPivot = extreme(meshPts(cla.m), lat); // acromioclavicular joint: lateral end of the clavicle
    }
    if (rad && uln) { o.radius = rad.m; o.radHead = extreme(meshPts(rad.m), up); o.ulnHead = extreme(meshPts(uln.m), down); o.proAxis = o.ulnHead.clone().sub(o.radHead).normalize(); }
    // fingers and toes: [mesh, pivot (proximal end centre)] chains
    const chain = (names) => names.map((n) => byName.get(n)).filter(Boolean).map(({ m }) => { const P = meshPts(m, 2); return { m, top: P }; });
    o.fingers = ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'].map((f) => {
      const ph = chain((f === 'thumb' ? ['proximal', 'distal'] : ['proximal', 'middle', 'distal']).map((w) => `${w} phalanx of ${side} ${f}`));
      return { f, ph: ph.map(({ m, top }) => ({ m, pivot: centroid(top.filter((p) => p.y > Math.max(...top.map((q) => q.y)) - 0.004)) })) };
    }).filter((x) => x.ph.length);
    // flexion axis per finger, from the model itself: the long flexor tendon (FDP, or FPL for the thumb) lies on the palmar
    // side of the proximal phalanx; axis = finger direction x palmar direction, so + rotation curls the finger toward the palm
    const fdp = byName.get(`${side} flexor digitorum profundus`)?.m, fpl = byName.get(`${side} flexor pollicis longus`)?.m;
    for (const f of o.fingers) {
      const p0 = f.ph[0], nxt = f.ph[1] ? f.ph[1].pivot : f.ph[0].m.geometry.boundingSphere.center, d = nxt.clone().sub(p0.pivot).normalize();
      const mid = p0.pivot.clone().lerp(nxt, 0.5), tm = f.f === 'thumb' ? fpl : fdp; if (!tm) continue;
      const bone = centroid(meshPts(p0.m, 1).filter((q) => q.distanceTo(mid) < 0.008)), tp = meshPts(tm, 1).filter((q) => q.distanceTo(mid) < 0.011);
      if (tp.length < 5) continue;
      const pal = centroid(tp).sub(bone); pal.sub(d.clone().multiplyScalar(pal.dot(d)));
      if (pal.length() < 0.0015) continue;
      f.axis = d.clone().cross(pal.normalize()).normalize(); f.dir = d; f.palmar = pal;
    }
    o.toes = ['big toe', 'second toe', 'third toe', 'fourth toe', 'little toe'].map((t) => {
      const ph = chain((t === 'big toe' ? ['proximal', 'distal'] : ['proximal', 'middle', 'distal']).map((w) => `${w} phalanx of ${side} ${t}`));
      return { t, ph: ph.map(({ m, top }) => ({ m, pivot: centroid(top.filter((p) => p.dot(ant) < Math.min(...top.map((q) => q.dot(ant))) + 0.004)) })) };
    }).filter((x) => x.ph.length);
    const tal = byName.get(`${side} talus`); o.talus = tal ? centroid(meshPts(tal.m)) : L.rig.J[`${k}_ankle`]?.p;
    const ang42 = THREE.MathUtils.degToRad(42), ang16 = THREE.MathUtils.degToRad(16);
    o.stAxis = ant.clone().multiplyScalar(Math.cos(ang42) * Math.cos(ang16)).add(up.clone().multiplyScalar(Math.sin(ang42))).add(med.clone().multiplyScalar(Math.cos(ang42) * Math.sin(ang16))).normalize();
    o.arch = ['navicular bone of ' + side + ' foot', `${side} medial cuneiform bone`, `${side} first metatarsal bone`, `proximal phalanx of ${side} big toe`, `distal phalanx of ${side} big toe`].map((n) => byName.get(n)?.m).filter(Boolean);
    const mt1 = byName.get(`${side} first metatarsal bone`); o.mt1Head = mt1 ? extreme(meshPts(mt1.m), ant) : null;
    // sign conventions measured on the rig: + pronation, + finger / toe flexion, + inversion, + arch rise, + upward rotation
    o.sgn = {};
    if (o.radius) { const s0 = L.rig.LM[`${k}_radial_styloid`]?.p; const s1 = s0 && s0.clone().applyMatrix4(rotAbout(o.radHead, o.proAxis, 30)); o.sgn.pro = s1 && s1.clone().sub(s0).dot(med) > 0 ? 1 : -1; }
    const tipOf = (ph) => ph[ph.length - 1].m.geometry.boundingSphere.center;
    if (o.fingers[1]) { const t = tipOf(o.fingers[1].ph), t1 = t.clone().applyMatrix4(rotAbout(o.fingers[1].ph[0].pivot, lat.clone().cross(down), 20)); o.fAxis = lat.clone().cross(down).multiplyScalar(t1.sub(t).dot(ant) > 0 ? 1 : -1); }
    if (o.toes[0]) { const t = tipOf(o.toes[0].ph), t1 = t.clone().applyMatrix4(rotAbout(o.toes[0].ph[0].pivot, lat, 20)); o.tAxis = lat.clone().multiplyScalar(t1.sub(t).y < 0 ? 1 : -1); }
    const mt5 = L.rig.LM[`${k}_mt5_head`]?.p, mt1h = L.rig.LM[`${k}_mt1_head`]?.p;
    if (mt5 && mt1h) { const R = rotAbout(o.talus, o.stAxis, 15); o.sgn.inv = mt1h.clone().applyMatrix4(R).y - mt5.clone().applyMatrix4(R).y > mt1h.y - mt5.y ? 1 : -1; /* inversion lifts the medial border */ }
    if (o.arch[0] && o.mt1Head) { const c = o.arch[0].geometry.boundingSphere.center; o.sgn.arch = c.clone().applyMatrix4(rotAbout(o.mt1Head, lat, 5)).y > c.y ? 1 : -1; }
    const acr = L.rig.LM[`${k}_acromion`]?.p;
    if (o.sc && acr) { o.sgn.elev = acr.clone().applyMatrix4(rotAbout(o.sc, ant, 10)).y > acr.y ? 1 : -1; o.sgn.prot = acr.clone().applyMatrix4(rotAbout(o.sc, up, 10)).dot(ant) > acr.dot(ant) ? 1 : -1; }
    if (o.scapPivot) { const ia = L.rig.LM[`${k}_inferior_angle`]?.p; o.sgn.up = ia && ia.clone().applyMatrix4(rotAbout(o.scapPivot, o.scapAxis, 10)).dot(lat) > ia.dot(lat) ? 1 : -1; /* upward rotation swings the inferior angle laterally */ }
  }
  const rg = L.groups.get('ribs'); X.ribs = rg ? { g: rg, c: L.rig.J.v_T7?.p || V() } : null;
  X.dia = [...byName.entries()].filter(([n]) => /diaphragm/.test(n)).map(([, v]) => v.m);
  X.pfloor = [...byName.entries()].filter(([n]) => /pubococcygeus|iliococcygeus|puborectalis|coccygeus/.test(n)).map(([, v]) => v.m);
  X.up = up; X.ant = ant; X.left = left;
  return X;
}

const setLocal = (m, M) => { m.matrixAutoUpdate = false; m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; };

/** Apply the extras to segment matrices M (Map, posed world) and to mesh-local matrices. p = joint parameters. */
export function applyExtras(M, p, rhythm = true) {
  if (!X) return M;
  const { L } = X;
  for (const k of ['l', 'r']) {
    const o = X.side[k]; if (!o) continue;
    const thor = M.get('v_T1') || M.get('pelvis'), rq = new THREE.Quaternion().setFromRotationMatrix(thor);
    // girdle about the SC joint (clavicle + scapula + whole arm)
    const elevArm = Math.max(Math.abs(p[`${k}ShFlex`] || 0), p[`${k}ShAbd`] || 0);
    const rhythmUp = rhythm ? Math.max(0, elevArm - 30) / 3 : 0; // 2:1 (glenohumeral : scapulothoracic) beyond 30°: a third of the extra elevation
    const up = (p[`${k}ScapUp`] || 0) + rhythmUp, elev = (p[`${k}ScapElev`] || 0) + rhythmUp * 0.35, prot = p[`${k}ScapProt`] || 0;
    if (o.sc && (elev || prot)) {
      const sc = o.sc.clone().applyMatrix4(thor), antW = X.ant.clone().applyQuaternion(rq), upW = X.up.clone().applyQuaternion(rq);
      const G = rotAbout(sc, antW, (o.sgn.elev || 1) * elev).multiply(rotAbout(sc, upW, (o.sgn.prot || 1) * prot)); // signs measured on the rig: + raises / moves the acromion forward
      const g = M.get(`${k}_girdle`); if (g) g.premultiply(G);
      // the arm keeps its own orientation: it is carried by the moved shoulder joint, not turned with the girdle
      const sh = L.rig.J[`${k}_shoulder`]?.p, hm = M.get(`${k}_humerus`);
      if (sh && hm) { const p0 = sh.clone().applyMatrix4(hm), p1 = p0.clone().applyMatrix4(G), T = new THREE.Matrix4().makeTranslation(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z); X.desc(`${k}_humerus`).forEach((s) => { const m = M.get(s); if (m) m.premultiply(T); }); }
    }
    // scapula: upward rotation on the clavicle at the AC joint; the humeral head goes with the glenoid (arm orientation kept)
    const mg = M.get(`${k}_girdle`);
    if (o.scap && mg) {
      setLocal(o.scap, new THREE.Matrix4());
      const Rs = o.scapPivot && up ? rotAbout(o.scapPivot, o.scapAxis, o.sgn.up * up) : new THREE.Matrix4();
      M.set(`${k}_scapula`, mg.clone().multiply(Rs));
      const sh = L.rig.J[`${k}_shoulder`]?.p;
      if (sh && up) { const p0 = sh.clone().applyMatrix4(mg), p1 = sh.clone().applyMatrix4(Rs).applyMatrix4(mg), T = new THREE.Matrix4().makeTranslation(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z); X.desc(`${k}_humerus`).forEach((s) => { const m = M.get(s); if (m) m.premultiply(T); }); }
    }
    // forearm rotation: radius (in the forearm group) and the hand group turn about the radio-ulnar axis
    const pro = p[`${k}ForeRot`] || 0;
    if (o.radius) {
      const Rr = rotAbout(o.radHead, o.proAxis, o.sgn.pro * pro); setLocal(o.radius, new THREE.Matrix4());
      const mf = M.get(`${k}_forearm`), mh = M.get(`${k}_hand`);
      if (mf) M.set(`${k}_radius`, mf.clone().multiply(Rr));
      if (mf && mh && pro) { const W = mf.clone().multiply(Rr).multiply(mf.clone().invert()); X.desc(`${k}_hand`).forEach((s) => { const m = M.get(s); if (m) m.premultiply(W); }); }
    }
    // fingers (grip 0..1): MCP 80°, PIP 100°, DIP 70°; thumb MCP 50°, IP 70°
    // or measured per joint: p.lFingers / p.rFingers = [[MCP, IP] thumb, [MCP, PIP, DIP] x 4] in degrees (camera hand tracker)
    const grip = p[`${k}Grip`] || 0, fj = p[`${k}Fingers`];
    for (const f of o.fingers) {
      const angs = f.f === 'thumb' ? [50, 70] : [80, 100, 70], axis = f.axis || (f.f === 'thumb' ? X.ant.clone().multiplyScalar(o.med.dot(X.left) > 0 ? 1 : -1) : o.fAxis);
      const meas = fj && fj[FINGER_ORDER.indexOf(f.f)];
      let C = new THREE.Matrix4();
      f.ph.forEach((ph, i) => { const piv = ph.pivot.clone().applyMatrix4(C); C = rotAbout(piv, axis, meas ? (meas[i] || 0) : grip * angs[i]).multiply(C); setLocal(ph.m, C); });
    }
    // toes: + flexion (curl), - extension
    const toe = p[`${k}Toe`] || 0;
    for (const t of o.toes) { let C = new THREE.Matrix4(); t.ph.forEach((ph, i) => { const piv = ph.pivot.clone().applyMatrix4(C); C = rotAbout(piv, o.tAxis, toe * (i === 0 ? 1 : 0.8)).multiply(C); setLocal(ph.m, C); }); }
    // subtalar inversion (+) / eversion (-): whole foot about the subtalar axis through the talus
    const inv = p[`${k}FootInv`] || 0, ml = M.get(`${k}_leg`), mfoot = M.get(`${k}_foot`);
    if (inv && ml && mfoot && o.talus) {
      const footQ = new THREE.Quaternion().setFromRotationMatrix(mfoot), piv = o.talus.clone().applyMatrix4(mfoot), ax = o.stAxis.clone().applyQuaternion(footQ);
      const G = rotAbout(piv, ax, o.sgn.inv * inv); X.desc(`${k}_foot`).forEach((s) => { const m = M.get(s); if (m) m.premultiply(G); });
    }
    // short foot: medial column about the 1st MT head
    const arch = p[`${k}Arch`] || 0;
    o.arch.forEach((m) => { if (!/phalanx/.test(m.userData.part.name)) setLocal(m, arch && o.mt1Head ? rotAbout(o.mt1Head, o.lat, o.sgn.arch * 6 * arch) : new THREE.Matrix4()); });
  }
  // breathing: rib cage (ribs 1-10) widens 6 % side to side and 5 % front to back; diaphragm descends 2.5 cm (schematic)
  const br = p.breath || 0;
  let S = null;
  if (X.ribs) { const c = X.ribs.c; S = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeScale(1 + 0.06 * br, 1, 1 + 0.05 * br)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)); X.ribs.g.children.forEach((m) => { if (m.userData.part) setLocal(m, S); }); }
  X.dia.forEach((m) => setLocal(m, new THREE.Matrix4().makeTranslation(0, -0.025 * br, 0)));
  // for the blended skin (applySkin): the rib bones' breathing scale, and the diaphragm's descent. A blended muscle then
  // widens only where it holds the ribs and the diaphragm's dome descends while its rim stays on the costal margin
  // (moving the whole mesh took the pectoralis's arm end 10 mm and the diaphragm's rim 26 mm off their bones)
  X.breathS = br ? S : null; X.breathDy = -0.025 * br;
  X.pfloor.forEach((m) => setLocal(m, new THREE.Matrix4().makeTranslation(0, 0.012 * (p.pelvicFloor || 0), 0)));
  return M;
}

/** Reset all mesh-local changes (when the studio stops). */
export function clearExtras() {
  if (!X) return;
  for (const o of Object.values(X.side)) {
    [o.scap, o.radius, ...o.arch, ...o.fingers.flatMap((f) => f.ph.map((x) => x.m)), ...o.toes.flatMap((t) => t.ph.map((x) => x.m))].filter(Boolean).forEach((m) => setLocal(m, new THREE.Matrix4()));
  }
  X.ribs?.g.children.forEach((m) => { if (m.userData.part) setLocal(m, new THREE.Matrix4()); });
  [...X.dia, ...X.pfloor].forEach((m) => setLocal(m, new THREE.Matrix4()));
  if (X.skin) for (const d of X.skin.list) { d.m.geometry = d.orig; }
}

// ---------------------------------------------------------------- soft-tissue blending across joints
// Shoulder and hip muscles: blended between the bones they attach to (standard anatomy,
// grade U here), by distance to each bone's surface, so the origin stays on its bone while the arm moves.
// Segments: 'girdle' = clavicle, 'scapula', 'humerus', 'forearm' = ulna (+ interosseous membrane), 'radius', 'hand'.
//  pectoralis major: sternum, costal cartilages (ribs segment) and medial clavicle -> humerus
//  pectoralis minor: ribs 3-5 -> coracoid; serratus anterior: ribs 1-9 -> medial border; subclavius: rib 1 -> clavicle
//  deltoid: clavicle, acromion, scapular spine -> deltoid tuberosity; rotator cuff, teres major, coracobrachialis: scapula -> humerus
//  trapezius: occiput, nuchal ligament, C7-T12 spinous processes -> lateral clavicle, acromion, scapular spine
//  rhomboids: C7-T5 spinous processes -> medial border; levator scapulae: C1-C4 transverse processes -> superior angle
const VR = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `v_${p}${a + i}`); // vertebra segments, e.g. VR('C', 2, 7)
const ATTACH = [
  // Neck and back (standard anatomy, grade U here). Vertebra segments v_C1..v_L5; 'head' = skull and mandible;
  // 'ribs' = ribs 1-10 and costal cartilages (ribs 11-12 ride v_T11 / v_T12; the atlas has no sternum, so sternal
  // ends blend to the first ribs and cartilages); hyoid bone and larynx ride v_C4. Muscles along many vertebrae list
  // them all: each vertex follows its 4 nearest bones, so a long muscle bends with the spine.
  [/sternocleidomastoid/, ['ribs', 'girdle', 'head', ...VR('C', 1, 7)], 2],
  [/scalenus (anterior|medius)/, [...VR('C', 2, 7), 'ribs'], 2],
  [/scalenus posterior/, [...VR('C', 4, 7), 'ribs'], 2],
  [/splenius capitis/, ['head', ...VR('C', 1, 7), ...VR('T', 1, 4)], 2],
  [/splenius cervicis/, [...VR('C', 1, 7), ...VR('T', 1, 6)], 2],
  [/semispinalis capitis/, ['head', ...VR('C', 1, 7), ...VR('T', 1, 6)], 2],
  [/semispinalis cervicis/, [...VR('C', 2, 7), ...VR('T', 1, 6)], 2],
  [/semispinalis thoracis/, [...VR('C', 6, 7), ...VR('T', 1, 10)], 2],
  [/longissimus capitis/, ['head', ...VR('C', 1, 7), ...VR('T', 1, 5)], 2],
  [/longissimus cervicis/, [...VR('C', 2, 7), ...VR('T', 1, 6)], 2],
  [/longissimus thoracis/, ['pelvis', ...VR('L', 1, 5), ...VR('T', 1, 12), 'ribs'], 2],
  [/iliocostalis lumborum/, ['pelvis', ...VR('L', 1, 5), 'v_T11', 'v_T12', 'ribs'], 2],
  [/iliocostalis thoracis/, ['ribs', 'v_T11', 'v_T12'], 2],
  [/iliocostalis cervicis/, ['ribs', ...VR('C', 4, 7), 'v_T1'], 2],
  [/interspinales cervicis|cervical intertransversarii/, [...VR('C', 1, 7), 'v_T1'], 2],
  [/interspinalis thoracis/, VR('T', 1, 12), 2],
  [/interspinales lumborum|lumbar intertransversarius/, ['v_T12', ...VR('L', 1, 5), 'pelvis'], 2],
  [/^spinalis$|spinalis thoracis/, ['head', ...VR('C', 1, 7), ...VR('T', 1, 12), 'v_L1', 'v_L2'], 2],
  [/longus colli/, [...VR('C', 1, 7), ...VR('T', 1, 3)], 2],
  [/longus capitis/, ['head', ...VR('C', 1, 6)], 2],
  [/rectus capitis (anterior|lateralis|posterior minor)|obliquus capitis superior/, ['head', 'v_C1'], 2],
  [/rectus capitis posterior major/, ['head', 'v_C1', 'v_C2'], 2],
  [/obliquus capitis inferior/, ['v_C1', 'v_C2'], 2],
  [/serratus posterior superior/, ['v_C7', ...VR('T', 1, 3), 'ribs'], 2],
  [/serratus posterior inferior/, ['v_T11', 'v_T12', 'v_L1', 'v_L2', 'ribs'], 2],
  [/levatores costarum/, ['v_C7', ...VR('T', 1, 12), 'ribs'], 2],
  [/quadratus lumborum/, ['pelvis', ...VR('L', 1, 5), 'v_T12'], 2],
  // transversospinales (Z-Anatomy meshes): multifidus spans 2-4 segments from transverse/mammillary processes (and the
  // sacrum) to spinous processes; rotatores, 1-2 segments, laminae -> transverse processes, C2 to the sacrum
  [/multifidus cervicis/, [...VR('C', 2, 7), ...VR('T', 1, 4)], 2],
  [/multifidus thoracis/, ['v_C7', ...VR('T', 1, 12), 'v_L1'], 2],
  [/multifidus lumborum/, ['v_T12', ...VR('L', 1, 5), 'pelvis'], 2],
  [/rotatores/, [...VR('C', 2, 7), ...VR('T', 1, 12), ...VR('L', 1, 5), 'pelvis'], 2],
  [/rectus abdominis/, ['pelvis', 'ribs', ...VR('L', 1, 5)], 2],
  // abdominal wall: external oblique (ribs 5-12 -> iliac crest, pubis, linea alba), internal oblique (thoracolumbar
  // fascia, iliac crest, inguinal ligament -> ribs 10-12, linea alba), transversus abdominis (costal cartilages 7-12,
  // thoracolumbar fascia, iliac crest -> linea alba); ribs 11 and 12 ride v_T11 / v_T12. Pyramidalis and the linea alba:
  // pubis -> linea alba / xiphoid
  [/^(left|right) (external|internal) oblique$|transversus abdominis/, ['ribs', 'v_T11', 'v_T12', ...VR('L', 1, 5), 'pelvis'], 2],
  [/pyramidalis|^linea alba$/, ['pelvis', 'ribs', ...VR('L', 1, 5)], 2],
  // diaphragm: xiphoid and costal margin (ribs 7-12) and the crura on L1-L3; it also descends with breathing (setLocal)
  [/^diaphragm$/, ['ribs', 'v_T11', 'v_T12', 'v_L1', 'v_L2', 'v_L3'], 2],
  // hyoid muscles: mandible / mastoid / styloid (head) -> hyoid (v_C4); infrahyoids: first rib, clavicle, scapula -> hyoid / thyroid cartilage
  [/digastric|geniohyoid|mylohyoid|stylohyoid/, ['head', 'v_C4'], 2],
  [/sternohyoid|sternothyroid/, ['ribs', 'girdle', 'v_C4', 'v_C5', 'v_C6', 'v_C7'], 2],
  [/omohyoid/, ['scapula', 'girdle', 'v_C4'], 2],
  // platysma: a skin muscle, mandible -> fascia over the upper chest; blended along the neck
  [/platysma/, ['head', ...VR('C', 3, 7), 'ribs', 'girdle'], 2],
  [/pectoralis major/, ['ribs', 'girdle', 'humerus'], 2],
  [/pectoralis minor|serratus anterior/, ['ribs', 'scapula'], 2],
  [/subclavius/, ['ribs', 'girdle'], 2],
  [/deltoid/, ['girdle', 'scapula', 'humerus'], 2],
  [/teres major|teres minor|subscapularis|supraspinatus|infraspinatus|coracobrachialis/, ['scapula', 'humerus'], 2],
  [/descending part of (left|right) trapezius/, ['head', 'v_C1', 'v_C2', 'v_C3', 'v_C4', 'v_C5', 'v_C6', 'v_C7', 'girdle', 'scapula'], 2],
  [/transverse part of (left|right) trapezius/, ['v_C7', 'v_T1', 'v_T2', 'v_T3', 'girdle', 'scapula'], 2],
  [/ascending part of (left|right) trapezius/, ['v_T4', 'v_T5', 'v_T6', 'v_T7', 'v_T8', 'v_T9', 'v_T10', 'v_T11', 'v_T12', 'scapula'], 2],
  [/rhomboid (major|minor)/, ['v_C7', 'v_T1', 'v_T2', 'v_T3', 'v_T4', 'v_T5', 'scapula'], 2],
  [/levator scapulae/, ['v_C1', 'v_C2', 'v_C3', 'v_C4', 'scapula'], 2],
  // latissimus dorsi (Z-Anatomy mesh): T7-L5 spinous processes via the thoracolumbar fascia, sacrum, iliac crest, ribs 9-12,
  // often the inferior angle -> floor of the intertubercular groove of the humerus
  [/latissimus dorsi/, ['v_T7', 'v_T8', 'v_T9', 'v_T10', 'v_T11', 'v_T12', 'v_L1', 'v_L2', 'v_L3', 'v_L4', 'v_L5', 'pelvis', 'ribs', 'scapula', 'humerus'], 2],
  // Arm. Biceps: supraglenoid tubercle / coracoid -> radial tuberosity (along the humerus); triceps long head:
  // infraglenoid tubercle -> olecranon, lateral and medial heads: humerus -> olecranon; brachialis: humerus -> ulna
  // (coronoid); anconeus: lateral epicondyle -> olecranon.
  [/biceps brachii/, ['scapula', 'humerus', 'radius'], 2],
  [/long head of (left|right) triceps brachii/, ['scapula', 'humerus', 'forearm'], 2],
  [/(lateral|medial) head of (left|right) triceps brachii|brachialis|anconeus/, ['humerus', 'forearm'], 2],
  // Forearm (standard anatomy, grade U here). 'forearm' = ulna. Distal tendons run to the carpus and digits ('hand').
  //  brachioradialis: lateral supracondylar ridge -> radial styloid; pronator teres: medial epicondyle + coronoid -> mid radius;
  //  supinator: lateral epicondyle + supinator crest of ulna -> proximal radius; pronator quadratus: distal ulna -> distal radius
  //  superficial flexors (FCR, palmaris longus, FDS, FCU) from the medial epicondyle; extensors (ECRL, ECRB, ED, EDM, ECU)
  //  from the lateral epicondyle; FDP: ulna; FPL, EPB: radius; APL, EPL, extensor indicis: ulna / radius / membrane.
  [/brachioradialis/, ['humerus', 'radius'], 2],
  [/pronator teres|supinator/, ['humerus', 'forearm', 'radius'], 2],
  [/pronator quadratus/, ['forearm', 'radius'], 2],
  [/flexor carpi radialis|palmaris longus|flexor digitorum superficialis|extensor carpi radialis (longus|brevis)|extensor digitorum$|extensor digiti minimi$/, ['humerus', 'forearm', 'radius', 'hand'], 2],
  [/flexor carpi ulnaris|extensor carpi ulnaris/, ['humerus', 'forearm', 'hand'], 2],
  [/flexor digitorum profundus/, ['forearm', 'hand'], 2],
  [/flexor pollicis longus|extensor pollicis brevis/, ['radius', 'hand'], 2],
  [/abductor pollicis longus|extensor pollicis longus|extensor indicis/, ['forearm', 'radius', 'hand'], 2],
  // Hip: pelvis (hip bone, sacrum) -> femur. Gluteus maximus also inserts into the iliotibial tract and tensor fasciae
  // latae only into it; both are blended pelvis -> femur here (the tract is not on the model).
  // Third value: weight power (1 = the shoulder default). 2 keeps the large muscles' ends on their bones through a big
  // range; the short rotators use 1.5, because 2 creases their middle (edges stretched up to 5x at 120 deg flexion).
  [/gluteus (maximus|medius|minimus)|tensor fasciae latae|iliacus/, ['pelvis', 'femur'], 2],
  [/piriformis|gemellus (superior|inferior)|obturator (internus|externus)|quadratus femoris/, ['pelvis', 'femur'], 1.5],
  // Thigh. Hamstrings (biceps femoris long head, semitendinosus, semimembranosus) and gracilis: ischial tuberosity / pubis
  // -> tibia or fibula, lying along the femur, so they blend pelvis -> femur -> leg (each vertex follows its two nearest).
  // Biceps femoris short head: femur (linea aspera) -> fibular head. Adductors and pectineus: pubis / ischium -> femur.
  [/long head of (left|right) biceps femoris|semitendinosus|semimembranosus|gracilis/, ['pelvis', 'femur', 'leg'], 2],
  [/short head of (left|right) biceps femoris/, ['femur', 'leg'], 2],
  [/adductor (brevis|longus|magnus|minimus)|pectineus/, ['pelvis', 'femur'], 2],
  // Knee and calf. Rectus femoris: anterior inferior iliac spine -> patella (its own segment, js/rig.js patellaMatrix)
  // -> tibial tuberosity; vasti: femur -> patella; popliteus: femur -> tibia; gastrocnemius and plantaris: femoral condyles ->
  // calcaneus (via the calcaneal tendon); soleus: tibia and fibula -> calcaneus. The calcaneal tendon itself (stored on
  // the skeleton layer) blends leg -> foot so the calf stays joined to it.
  [/rectus femoris/, ['pelvis', 'femur', 'patella', 'leg'], 2],
  [/vastus (lateralis|medialis|intermedius)/, ['femur', 'patella', 'leg'], 2],
  [/popliteus/, ['femur', 'leg'], 2],
  [/gastrocnemius|plantaris/, ['femur', 'leg', 'foot'], 2],
  [/soleus|calcaneal tendon/, ['leg', 'foot'], 2],
  // psoas major: T12-L4 bodies and the L1-L5 transverse processes -> lesser trochanter (it crosses the pelvic brim)
  [/psoas major/, ['v_T12', 'v_L1', 'v_L2', 'v_L3', 'v_L4', 'v_L5', 'pelvis', 'femur'], 2],
];
const UNSIDED = (s) => s === 'ribs' || s === 'pelvis' || s === 'head' || s.startsWith('v_');
// The build is a generator that pauses after each mesh, so the page can spread it over frames (buildSkinAsync); with the
// neck and back muscles it takes ~2.6 s of work (measured 2026-12-28, headless), which in one piece froze the page.
export function buildSkin(L) { initExtras(L); if (X.skin) return X.skin; const it = skinSteps(L); while (!it.next().done); return X.skin; }
let skinJob = null;
export function buildSkinAsync(L, onDone, slice = 12) {
  initExtras(L); if (X.skin) { onDone?.(X.skin); return; }
  if (!skinJob) { const it = skinSteps(L), cbs = []; skinJob = { cbs };
    const run = () => { if (X.skin) { skinJob = null; cbs.forEach((f) => f(X.skin)); return; } const t = performance.now(); while (performance.now() - t < slice) if (it.next().done) break; setTimeout(run, 0); };
    setTimeout(run, 0); }
  if (onDone) skinJob.cbs.push(onDone);
}
function* skinSteps(L) {
  if (X.skin) return;
  const segs = L.rig.segs, kids = (k) => [...segs.values()].filter((s) => s.parent === k).map((s) => s.key);
  const below = (k, d) => (d ? kids(k).flatMap((c) => [c, ...below(c, d - 1)]) : []);
  const near = (k) => [k, segs.get(k)?.parent, ...below(k, 3)].filter((x, i, a) => x && segs.has(x) && a.indexOf(x) === i); // own segment, parent, and down the limb chain
  const axisDist = (p, s) => { const ab = s.end.clone().sub(s.pivot), L2 = ab.lengthSq(), t = L2 ? Math.max(0, Math.min(1, p.clone().sub(s.pivot).dot(ab) / L2)) : 0; return p.distanceTo(s.pivot.clone().addScaledVector(ab, t)); };
  const list = []; let verts = 0;
  // bone-surface points of each segment (rest pose), for muscles blended by their real attachments
  const boneCache = new Map();
  const bonePts = (k) => { // ~1500 surface points per bone mesh (the dense tier needs ~5 mm spacing near the muscle)
    if (boneCache.has(k)) return boneCache.get(k);
    const P = []; (L.groups.get(k)?.children || []).forEach((bm) => { if (bm.userData.part?.layer !== 'skeleton' || /calcaneal tendon|tooth/.test(bm.userData.part.name)) return; /* the tendon is blended, not a bone */ const pa = bm.geometry.attributes.position, st = Math.max(1, Math.floor(pa.count / 1500)); for (let i = 0; i < pa.count; i += st) P.push(V(pa.getX(i), pa.getY(i), pa.getZ(i))); });
    boneCache.set(k, P); return P;
  };
  for (const k of segs.keys()) { bonePts(k); yield; } // fill the bone-point cache one segment per step
  for (const [key, g] of [...L.groups]) {
    for (const m of g.children) {
      const part = m.userData.part; if (!part || (part.layer !== 'muscles' && !/calcaneal tendon|trapezius$|^linea alba$/.test(part.name))) continue; // the atlas files the upper and lower trapezius and the linea alba under 'organs'
      const att = ATTACH.find(([re]) => re.test(part.name)); if (!att) continue;
      const side = /\bleft\b/.test(part.name) ? 'l' : /\bright\b/.test(part.name) ? 'r' : null; if (!side && !att[1].every(UNSIDED)) continue; // midline muscles (interspinales, spinalis) need no side
      let keys = att[1].map((s) => (UNSIDED(s) ? s : `${side}_${s}`)).filter((k) => segs.has(k)); if (keys.length < 2) continue;
      const pa = m.geometry.attributes.position, n = pa.count, rest = Float32Array.from(pa.array);
      const box = new THREE.Box3().setFromBufferAttribute(pa).expandByScalar(0.12), nearBox = new THREE.Box3().setFromBufferAttribute(pa).expandByScalar(0.03);
      const thin = (P, cap) => (P.length <= cap ? P : P.filter((_, i) => i % Math.ceil(P.length / cap) === 0));
      // two tiers: dense within 3 cm of the muscle (up to 1000 points: the ends must find their bone exactly; a 600-point cap
      // over the whole skull left the mandible ~2 cm apart and the jaw muscles drifted 20-54 mm), sparse out to 12 cm (150)
      const flat = (P) => { const F = new Float32Array(P.length * 3); P.forEach((p, i) => { F[3 * i] = p.x; F[3 * i + 1] = p.y; F[3 * i + 2] = p.z; }); return F; };
      const pts0 = keys.map((k) => { const B = bonePts(k), near = thin(B.filter((p) => nearBox.containsPoint(p)), 1000), far = thin(B.filter((p) => box.containsPoint(p) && !nearBox.containsPoint(p)), 150);
        // search structure: a coarse set (far points + every 10th near point) gives an upper bound, then the near points,
        // sorted by x, are scanned only within that bound of the vertex's x (exact nearest, most points skipped)
        const all = [...near, ...far], bb = new THREE.Box3().setFromPoints(all.length ? all : [V()]);
        return { n: all.length, S: flat([...far, ...near.filter((_, i) => i % 10 === 0)]), D: flat([...near].sort((a, b) => a.x - b.x)), lo: bb.min, hi: bb.max }; });
      // a bone with no surface within 12 cm of the muscle (gastrocnemius -> calcaneus: joined only by the tendon) is dropped
      const keep = pts0.map((P, j) => (P.n ? j : -1)).filter((j) => j >= 0); if (keep.length < 2) continue;
      const pts = keep.map((j) => pts0[j]); keys = keep.map((j) => keys[j]);
      const nearest2 = (T, x, y, z) => {
        let b = Infinity; const S = T.S, D = T.D;
        for (let q = 0; q < S.length; q += 3) { const dx = S[q] - x, dy = S[q + 1] - y, dz = S[q + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < b) b = d; }
        let lo = 0, hi = D.length / 3; while (lo < hi) { const mid = (lo + hi) >> 1; if (D[3 * mid] < x) lo = mid + 1; else hi = mid; }
        for (let i = lo; i < D.length / 3; i++) { const dx = D[3 * i] - x; if (dx * dx >= b) break; const dy = D[3 * i + 1] - y, dz = D[3 * i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < b) b = d; }
        for (let i = lo - 1; i >= 0; i--) { const dx = D[3 * i] - x; if (dx * dx >= b) break; const dy = D[3 * i + 1] - y, dz = D[3 * i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < b) b = d; }
        return b;
      };
      // weights over ALL the muscle's bones (inverse distance to the power pw, normalised; the 4 largest kept): with only the
      // two nearest, a muscle along three bones (hamstrings: pelvis, femur, leg) tore where its second-nearest bone switched.
      // With two bones this equals the old d2 / (d1 + d2) form (pw 1). pw 2: the ends hold their bone through a large range.
      const K = Math.min(4, keys.length), ki = new Uint8Array(n * K), kw = new Float32Array(n * K), pw = att[2] || 1, nc = pts.length, wb = new Float64Array(nc), used = new Uint8Array(nc), bd = new Float64Array(nc), ord = Array.from({ length: nc }, (_, j) => j), dk = new Float64Array(K);
      // weights at the nodes of a 3 mm grid aligned to world axes, trilinearly interpolated to each vertex: a smooth field
      // (one weight shared per 3 mm cell jumped at the cell borders: edges stretched up to 139x and the calf came 12 mm off
      // its tendon) at a fraction of the cost of one search per vertex; a muscle and its tendon read the same nodes
      const H = 0.003, nodes = new Map(), acc = new Float64Array(nc), tj = new Int16Array(8 * K + 1);
      const weightAt = (x, y, z) => {
        const w = new Float64Array(nc);
        // bones in order of their box distance; one whose box is farther than the K-th nearest found so far cannot be among
        // the K largest weights, so it is skipped (weight 0)
        for (let j = 0; j < nc; j++) { const T = pts[j], ex = Math.max(T.lo.x - x, 0, x - T.hi.x), ey = Math.max(T.lo.y - y, 0, y - T.hi.y), ez = Math.max(T.lo.z - z, 0, z - T.hi.z); bd[j] = ex * ex + ey * ey + ez * ez; ord[j] = j; }
        ord.sort((a, b) => bd[a] - bd[b]); dk.fill(Infinity);
        for (const j of ord) { if (bd[j] >= dk[K - 1]) break; const d = nearest2(pts[j], x, y, z); w[j] = Math.max(d, 1e-10) ** (-pw / 2); for (let k = 0; k < K; k++) if (d < dk[k]) { dk.copyWithin(k + 1, k, K - 1); dk[k] = d; break; } }
        const r = { i: new Uint8Array(K), w: new Float64Array(K) }; let s = 0; // keep the K largest, normalised (sparse)
        for (let k = 0; k < K; k++) { let bj = 0; for (let j = 1; j < nc; j++) if (w[j] > w[bj]) bj = j; r.i[k] = bj; r.w[k] = w[bj]; s += w[bj]; w[bj] = -1; }
        for (let k = 0; k < K; k++) r.w[k] /= s;
        return r;
      };
      const nodeW = (ix, iy, iz) => {
        const kk = (ix + 1024) + (iy + 1024) * 2048 + (iz + 1024) * 4194304; let r = nodes.get(kk); if (r) return r;
        r = weightAt(ix * H, iy * H, iz * H); nodes.set(kk, r); return r;
      };
      for (let i = 0; i < n; i++) {
        if ((i & 1023) === 1023) yield; // large muscles: pause every 1024 vertices
        const gx = rest[3 * i] / H, gy = rest[3 * i + 1] / H, gz = rest[3 * i + 2] / H, ix = Math.floor(gx), iy = Math.floor(gy), iz = Math.floor(gz), fx = gx - ix, fy = gy - iy, fz = gz - iz;
        let nt = 0; // touched bones (at most 8 K)
        for (let c = 0; c < 8; c++) { const ax = c & 1, ay = (c >> 1) & 1, az = c >> 2, t = (ax ? fx : 1 - fx) * (ay ? fy : 1 - fy) * (az ? fz : 1 - fz); if (!t) continue; const r = nodeW(ix + ax, iy + ay, iz + az); for (let k = 0; k < K; k++) { const j = r.i[k]; if (!used[j]) { used[j] = 1; tj[nt++] = j; acc[j] = 0; } acc[j] += t * r.w[k]; } }
        let s = 0;
        for (let k = 0; k < K; k++) { let bq = -1; for (let q = 0; q < nt; q++) if (tj[q] >= 0 && (bq < 0 || acc[tj[q]] > acc[tj[bq]])) bq = q; const bj = bq < 0 ? ki[i * K] : tj[bq]; if (bq >= 0) tj[bq] = -1 - tj[bq]; ki[i * K + k] = bj; kw[i * K + k] = bq < 0 ? 0 : acc[bj]; s += kw[i * K + k]; }
        for (let q = 0; q < nt; q++) used[tj[q] < 0 ? -1 - tj[q] : tj[q]] = 0;
        for (let k = 0; k < K; k++) kw[i * K + k] /= s;
      }
      // diaphragm: how far each vertex takes part in the breathing descent, 0 on its bony attachments (within 5 mm of
      // bone) rising smoothly to 1 at 4 cm, so the dome descends and the rim stays on the ribs and the crura
      let lift = null;
      if (/^diaphragm$/.test(part.name)) {
        lift = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          if ((i & 1023) === 1023) yield;
          let b = Infinity; for (const T of pts) b = Math.min(b, nearest2(T, rest[3 * i], rest[3 * i + 1], rest[3 * i + 2]));
          const t = Math.min(1, Math.max(0, (Math.sqrt(b) - 0.005) / 0.035)); lift[i] = t * t * (3 - 2 * t);
        }
      }
      list.push({ m, key, orig: m.geometry, geo: m.geometry.clone(), rest, K, ki, kw, cand: keys, attach: true, lift }); verts += n;
      yield;
    }
  }
  const done = new Set(list.map((d) => d.m));
  for (const [key, g] of [...L.groups]) {
    if (key.startsWith('v_') || key === 'head' || key === 'ribs') continue;
    const cand = near(key).filter((k) => !k.startsWith('v_') && !/_(patella|scapula|radius)$/.test(k)).map((k) => segs.get(k)); // bone-only segments (point or duplicate axes)
    if (cand.length < 2) continue;
    for (const m of g.children) {
      const part = m.userData.part; if (!part || done.has(m) || !['muscles', 'arteries', 'veins', 'nerves'].includes(part.layer)) continue;
      const pa = m.geometry.attributes.position, n = pa.count; let other = 0, tot = 0; const v = V();
      for (let i = 0; i < n; i += 25) { v.set(pa.getX(i), pa.getY(i), pa.getZ(i)); const ds = cand.map((s) => axisDist(v, s)); const best = ds.indexOf(Math.min(...ds)); if (cand[best].key !== key && ds[best] + 0.01 < ds[0]) other++; tot++; }
      if (!tot || other / tot < 0.12) continue;
      const geo = m.geometry.clone(), rest = Float32Array.from(pa.array), i1 = new Uint8Array(n), i2 = new Uint8Array(n), w = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        if ((i & 1023) === 1023) yield; // long vessels and nerves: pause every 1024 vertices too
        v.set(rest[3 * i], rest[3 * i + 1], rest[3 * i + 2]);
        const ds = cand.map((s) => axisDist(v, s)), ord = ds.map((d, j) => [d, j]).sort((a, b) => a[0] - b[0]);
        const [d1, a] = ord[0], [d2, b] = ord[1] || ord[0], e1 = Math.exp(-d1 / 0.012), e2 = Math.exp(-d2 / 0.012);
        i1[i] = a; i2[i] = b; w[i] = e1 + e2 > 0 ? e1 / (e1 + e2) : 1;
      }
      list.push({ m, key, orig: m.geometry, geo, rest, i1, i2, w, cand: cand.map((s) => s.key) }); verts += n;
      yield;
    }
  }
  if (!X.skin) X.skin = { list, verts };
}
let skinTick = 0; const I4 = new THREE.Matrix4();
// Cost control (measured 2026-12-27: 144 meshes, 460k vertices, 13-38 ms per call plus a 157 ms spike when every normal
// was recomputed at once): hidden meshes are skipped and marked stale (re-blended the moment they show), and normals
// are recomputed round-robin, a sixth of the blended meshes per call, so no single frame pays for all of them.
export function applySkin(M) {
  if (!X?.skin) return;
  const v = V(), a = V(), b = V(), done = [];
  for (const d of X.skin.list) {
    const gm = M.get(d.key); if (!gm) continue;
    if (!d.m.visible) { d.stale = true; continue; }
    if (d.m.geometry !== d.geo) d.m.geometry = d.geo;
    const inv = gm.clone().invert(), Sb = X.breathS, rel = d.cand.map((k) => { const R = inv.clone().multiply(M.get(k) || gm); return k === 'ribs' && Sb ? R.multiply(Sb) : R; }), pos = d.geo.attributes.position.array, r = d.rest;
    if (d.key === 'ribs' || d.lift) setLocal(d.m, I4); // breathing comes through the blend (rel above, lift below)
    if (d.K) { // attachment blend: up to K bones per vertex
      const K = d.K, ki = d.ki, kw = d.kw;
      for (let i = 0, n = r.length / 3; i < n; i++) {
        v.set(r[3 * i], r[3 * i + 1], r[3 * i + 2]); let x = 0, y = 0, z = 0;
        for (let k = 0; k < K; k++) { const w = kw[i * K + k]; if (!w) continue; a.copy(v).applyMatrix4(rel[ki[i * K + k]]); x += a.x * w; y += a.y * w; z += a.z * w; }
        pos[3 * i] = x; pos[3 * i + 1] = y; pos[3 * i + 2] = z;
      }
      if (d.lift && X.breathDy) for (let i = 0, n = r.length / 3; i < n; i++) pos[3 * i + 1] += X.breathDy * d.lift[i];
    } else for (let i = 0, n = d.w.length; i < n; i++) {
      v.set(r[3 * i], r[3 * i + 1], r[3 * i + 2]);
      a.copy(v).applyMatrix4(rel[d.i1[i]]); b.copy(v).applyMatrix4(rel[d.i2[i]]);
      const w = d.w[i]; pos[3 * i] = a.x * w + b.x * (1 - w); pos[3 * i + 1] = a.y * w + b.y * (1 - w); pos[3 * i + 2] = a.z * w + b.z * (1 - w);
    }
    d.geo.attributes.position.needsUpdate = true;
    if (d.stale) { d.stale = false; d.geo.computeVertexNormals(); d.geo.computeBoundingSphere(); } // just became visible: full refresh now
    else done.push(d);
  }
  const k = ++skinTick % 6; done.forEach((d, i) => { if (i % 6 === k) { d.geo.computeVertexNormals(); d.geo.computeBoundingSphere(); } });
}
