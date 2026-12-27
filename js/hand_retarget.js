// Hand retargeting for the Motion Lab twin: the whole tracked hand is copied onto the twin's hand bones.
//
// The hand tracker gives 21 points per hand. Instead of reducing each finger to hinge angles (which cannot show
// spreading, or the thumb swinging across the palm), every bone of the twin is turned so it points the same way as the
// matching tracked bone, measured inside the palm. That carries flexion, extension, finger spread and thumb
// opposition at once. Bone lengths come from the twin, directions from the person, so hand size does not matter.
//
//  palm frame      wrist (point 0), index knuckle (5), little knuckle (17) on the tracker; wrist centre and the 2nd /
//                  5th metacarpal heads on the twin (the same anatomical points)
//  thumb chain     first metacarpal (tracker 1->2), proximal phalanx (2->3), distal phalanx (3->4): the metacarpal
//                  turns at the carpometacarpal joint, which is where opposition happens
//  finger chains   proximal (MCP->PIP), middle (PIP->DIP), distal (DIP->tip) phalanges
//
// Display is per screen frame: each bone glides toward its newest measured direction (fast when the finger moves,
// slow when it is still), so the hand moves continuously between detections instead of stepping.
import * as THREE from 'three';
import { restLandmarks } from './rig.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CHAIN = { thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], little: [17, 18, 19, 20] };
const NAME = { index: 'index finger', middle: 'middle finger', ring: 'ring finger', little: 'little finger' };
const MAX_BEND = THREE.MathUtils.degToRad(120); // between neighbouring bones: beyond this the reading is noise
let H = null;

function meshPts(m, step = 1) { const pa = m.geometry.attributes.position, out = []; for (let i = 0; i < pa.count; i += step) out.push(V(pa.getX(i), pa.getY(i), pa.getZ(i))); return out; }
const centroid = (P) => P.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / Math.max(1, P.length));
// orthonormal palm frame as a rotation matrix (columns: across the knuckles, along the palm, palm normal)
function palmFrame(o, a, b) {
  const x = a.clone().sub(b).normalize();
  const y0 = a.clone().add(b).multiplyScalar(0.5).sub(o);
  const z = x.clone().cross(y0).normalize(), y = z.clone().cross(x).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z);
}
const rotAboutQ = (p, q) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
const setLocal = (m, M) => { m.matrixAutoUpdate = false; m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; };

export function initHands(L) {
  if (H) return H;
  const byName = new Map(); L.groups.forEach((g) => g.children.forEach((m) => { if (m.userData.part) byName.set(m.userData.part.name, m); }));
  const rest = restLandmarks(L.rig);
  H = { side: {} };
  for (const [side, k] of [['left', 'l'], ['right', 'r']]) {
    const wrist = L.rig.J[`${k}_wrist`]?.p, mc2 = rest[k === 'l' ? 19 : 20], mc5 = rest[k === 'l' ? 17 : 18];
    if (!wrist || !mc2 || !mc5) continue;
    const S = { frame: null, fingers: {}, seenWall: -1e9, applied: false };
    for (const f of Object.keys(CHAIN)) {
      const names = f === 'thumb' ? [`${side} first metacarpal bone`, `proximal phalanx of ${side} thumb`, `distal phalanx of ${side} thumb`]
        : ['proximal', 'middle', 'distal'].map((w) => `${w} phalanx of ${side} ${NAME[f]}`);
      const meshes = names.map((n) => byName.get(n)); if (meshes.some((m) => !m)) continue;
      // proximal end of each bone: the top of the bone in the reference (anatomical) position, where the hand hangs down
      const P = meshes.map((m) => meshPts(m, 1));
      const pivots = P.map((pts) => { const yMax = Math.max(...pts.map((p) => p.y)); return centroid(pts.filter((p) => p.y > yMax - 0.004)); });
      // distal end of the last bone: the point farthest along the bone from its pivot
      const last = P[P.length - 1], piv = pivots[pivots.length - 1], d0 = centroid(last).sub(piv).normalize();
      const far = Math.max(...last.map((p) => p.clone().sub(piv).dot(d0)));
      const tip = centroid(last.filter((p) => p.clone().sub(piv).dot(d0) > far - 0.003));
      const ends = [...pivots.slice(1), tip];
      const bones = meshes.map((m, i) => ({ m, pivot: pivots[i], rest: ends[i].clone().sub(pivots[i]).normalize() }));
      S.fingers[f] = { bones, target: null, disp: bones.map((b) => b.rest.clone()) };
    }
    // palm frame on the same points the tracker uses: the index and little MCP joints (base of each proximal phalanx);
    // the metacarpal heads are the fallback when a phalanx is missing
    const mcp2 = S.fingers.index?.bones[0].pivot || mc2, mcp5 = S.fingers.little?.bones[0].pivot || mc5;
    S.frame = palmFrame(wrist, mcp2, mcp5);
    H.side[k] = S;
  }
  return H;
}

/** New tracked hand for side k ('l' / 'r'): pts = 21 points already in the twin's world axes (any scale, any origin). */
export function setHandTarget(k, pts) {
  const S = H?.side[k]; if (!S) return;
  const Ft = palmFrame(pts[0], pts[5], pts[17]);
  const toRest = S.frame.clone().multiply(Ft.clone().transpose()); // tracker palm frame -> twin palm frame (reference pose)
  for (const [f, F] of Object.entries(S.fingers)) {
    const c = CHAIN[f];
    F.target = F.bones.map((_, i) => pts[c[i + 1]].clone().sub(pts[c[i]]).transformDirection(toRest));
  }
  S.seenWall = performance.now();
}

/** Per screen frame: glide each bone toward its target and pose the chains. dt in seconds. */
export function displayHands(dt) {
  if (!H) return;
  const now = performance.now(), q = new THREE.Quaternion(), I = new THREE.Quaternion();
  for (const S of Object.values(H.side)) {
    const age = now - S.seenWall;
    if (age > 4000) { if (S.applied) resetSide(S); continue; } // long gone: back to the reference pose, then idle
    const relax = age > 400; // hand out of view: fingers ease back to straight
    for (const F of Object.values(S.fingers)) {
      let C = new THREE.Matrix4(), parentDir = null;
      F.bones.forEach((b, i) => {
        const goal = relax || !F.target ? b.rest : F.target[i], cur = F.disp[i];
        const gap = cur.angleTo(goal);
        const tau = relax ? 0.35 : 0.012 + 0.045 * Math.exp(-gap / 0.12); // big change: follow at once; small (jitter): smooth
        cur.lerp(goal, 1 - Math.exp(-dt / tau)).normalize();
        const piv = b.pivot.clone().applyMatrix4(C), now0 = b.rest.clone().transformDirection(C);
        let want = cur.clone();
        if (parentDir) { const a = parentDir.angleTo(want); if (a > MAX_BEND) { q.setFromUnitVectors(parentDir, want); want = parentDir.clone().applyQuaternion(I.clone().slerp(q, MAX_BEND / a)); } }
        q.setFromUnitVectors(now0, want);
        C = rotAboutQ(piv, q).multiply(C);
        setLocal(b.m, C);
        parentDir = want;
      });
    }
    S.applied = true;
  }
}

function resetSide(S) {
  for (const F of Object.values(S.fingers)) { F.bones.forEach((b, i) => { setLocal(b.m, new THREE.Matrix4()); F.disp[i].copy(b.rest); }); F.target = null; }
  S.applied = false;
}
/** Back to the reference pose (camera off, studio / demo takes over). */
export function clearHands() { if (H) Object.values(H.side).forEach((S) => { resetSide(S); S.seenWall = -1e9; }); }
export const handsActive = () => !!H && Object.values(H.side).some((S) => performance.now() - S.seenWall < 4000);
export function handsState() { return H; }
