// Motion Lab: the ROM tracker (js/rom_tracker.js, js/rom_panel.js) fed by the twin's landmarks, with the focused
// movement drawn on the twin in 3D: its anatomical plane (disc), the plane's axis, the zero direction (dashed), the
// moving segment and the swept angle. Camera input is measured with its visibility; Demo motion and the
// Biomechanics Studio drive the twin from exact angles, so their readings carry no camera error ("exact").

import * as THREE from 'three';
import { onLabFrame, labState, labExtras, labLandmarksFor } from './motion_lab.js';
import { RomEngine, computeAll, PLANES } from './rom_tracker.js';
import { RomPanel, offPlane } from './rom_panel.js';

let E = null, panel = null, lastT = null, G = null, tag = null;

export function initLabRom() {
  const host = document.getElementById('lab-rom-card'); if (!host || E) return;
  E = new RomEngine('rom-tare-lab');
  panel = new RomPanel(host, E, { source: 'lab', twinTest });
  onLabFrame(frame);
}

function frame(now) {
  const L = labState(); if (!L.W || !L.atlas) return;
  if (L.lastFrameT !== lastT) {
    lastT = L.lastFrameT;
    const exact = L.src !== 'camera', A = L.atlas.anchors;
    E.feed(L.W, exact ? null : L.vis, L.lastFrameT, { down: [0, -1, 0], view: exact ? null : [0, 0, -(A.anterior * (L.sz || 1))], camX: [1, 0, 0], exact });
  }
  panel.tick(now);
  draw3D(L);
}

// ------------------------------------------------------------------ 3D overlay
function ensure(L) {
  if (G) return;
  G = new THREE.Group(); G.renderOrder = 10; L.scene.add(G);
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
  G.userData = {
    disc: new THREE.Mesh(new THREE.CircleGeometry(0.13, 64), mat(0xffffff, 0.16)),
    rim: new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })),
    axis: new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })),
    ref: new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.015, gapSize: 0.01, depthTest: false, transparent: true })),
    cur: new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })),
    fan: new THREE.Mesh(new THREE.BufferGeometry(), mat(0xffffff, 0.45)),
  };
  Object.values(G.userData).forEach((o) => { o.renderOrder = 10; o.frustumCulled = false; G.add(o); });
  tag = document.createElement('div'); tag.className = 'rom-tag3d'; tag.hidden = true;
  document.querySelector('.lab-stage')?.appendChild(tag);
}
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function draw3D(L) {
  ensure(L);
  const t = panel.focusTrack(), raw = E.last?.raw[t?.key];
  const show = panel.overlay && t && raw && Number.isFinite(raw.v) && panel.isFresh(t) && !$('#mode-lab')?.hidden && !window.__motionLesson?.S?.on && !L.studio?.combo && !L.studio?.tp; // a Movement lesson draws its own angle arc; combined movements and the pain locator have their own overlays
  G.visible = !!show; tag.hidden = !show; if (!show) return;
  const m = t.m, col = new THREE.Color(PLANES[m.plane].colour), U = G.userData;
  // the twin is grounded / centred after solving: carry the landmark positions over by the hip-centre offset
  const { posedPoint } = labExtras();
  let off = new THREE.Vector3();
  try { const hl = posedPoint(L.rig, L.M, 'J', 'l_hip'), hr = posedPoint(L.rig, L.M, 'J', 'r_hip'); off = hl.clone().add(hr).multiplyScalar(0.5).sub(L.W[23].clone().add(L.W[24]).multiplyScalar(0.5)); } catch { /* rig not ready */ }
  const at = V(raw.at).add(off), n = V(raw.axis).normalize();
  const e0 = V(raw.ref).projectOnPlane(n).normalize(); let c = V(raw.cur).projectOnPlane(n);
  if (e0.lengthSq() < 1e-9 || c.lengthSq() < 1e-9) { G.visible = false; tag.hidden = true; return; }
  c.normalize(); const e1 = n.clone().cross(e0).normalize(); let ang = Math.atan2(c.dot(e1), c.dot(e0));
  const R = 0.13;
  U.disc.position.copy(at); U.disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); U.disc.material.color.copy(col);
  const ring = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2; ring.push(at.clone().addScaledVector(e0, Math.cos(a) * R).addScaledVector(e1, Math.sin(a) * R)); }
  U.rim.geometry.setFromPoints(ring); U.rim.material.color.copy(col);
  U.axis.geometry.setFromPoints([at.clone().addScaledVector(n, -0.2), at.clone().addScaledVector(n, 0.2)]); U.axis.material.color.copy(col);
  U.ref.geometry.setFromPoints([at, at.clone().addScaledVector(e0, R * 1.5)]); U.ref.computeLineDistances();
  U.cur.geometry.setFromPoints([at, at.clone().addScaledVector(c, R * 1.5)]); U.cur.material.color.copy(col);
  const fan = [at.clone()]; const N = 40; for (let i = 0; i <= N; i++) { const a = (i / N) * ang; fan.push(at.clone().addScaledVector(e0, Math.cos(a) * R * 0.85).addScaledVector(e1, Math.sin(a) * R * 0.85)); }
  const pos = []; for (let i = 1; i < fan.length - 1; i++) pos.push(...fan[0].toArray(), ...fan[i].toArray(), ...fan[i + 1].toArray());
  U.fan.geometry.dispose(); U.fan.geometry = new THREE.BufferGeometry(); U.fan.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); U.fan.material.color.copy(col);
  // label
  const canvas = L.renderer.domElement, r = canvas.getBoundingClientRect(), p = at.clone().project(L.camera);
  const sr = canvas.parentElement.getBoundingClientRect();
  tag.style.left = `${r.left - sr.left + (p.x + 1) / 2 * r.width + 14}px`; tag.style.top = `${r.top - sr.top + (1 - p.y) / 2 * r.height - 30}px`;
  const u = m.unit === '°' ? '°' : ' cm', held = t.v >= 0 ? t.heldP : t.heldN;
  tag.style.borderColor = t.ok ? PLANES[m.plane].colour : '#ffb347';
  tag.innerHTML = `<b>${t.k ? t.k.toUpperCase() + ' ' : ''}${m.label.split(' / ')[0].split(' (')[0]}</b> ${offPlane(t) ? 'off plane' : `${Math.abs(t.v).toFixed(1)}${u} ${t.v >= 0 ? m.pos : m.neg}`}<br><small>${PLANES[m.plane].name} plane · ${PLANES[m.plane].axis} · held ${Number.isFinite(held) ? Math.abs(held).toFixed(1) + u : '—'}${t.ok ? '' : ' · not counted'}</small>`;
}
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ twin test: the rig's own commanded poses
// Commanded joint angles -> the twin's landmarks -> tracker, against the neutral twin. Checks that the tracker reads
// the angles the twin was posed with (the rig's joint axes are anatomical, not the tracker's landmark frames, so
// small differences are expected where a segment is not exactly in the plane at rest).
const TWIN = [
  ['sh_flex_r', { rShFlex: 90 }, 90], ['sh_flex_r', { rShFlex: 150 }, 150], ['sh_abd_l', { lShAbd: 90 }, 90], ['sh_abd_l', { lShAbd: 160 }, 160],
  ['elbow_flex_l', { lElbow: 130 }, 130], ['elbow_flex_r', { rElbow: 90 }, 90], ['hip_flex_r', { rHipFlex: 80 }, 80], ['hip_abd_r', { rHipAbd: 35 }, 35],
  ['knee_flex_l', { lKnee: 110 }, 110], ['ankle_df_l', { lAnkle: 20 }, 20], ['ankle_df_r', { rAnkle: -30 }, -30],
  ['trunk_rot', { trunkRot: 30 }, 30, true], ['neck_rot', { neckRot: 60 }, 60, true], ['neck_flex', { neckFlex: 40 }, 40, true], ['neck_side', { neckSide: 25 }, 25, true],
  ['pelvis_obl', { pelvisObl: 5 }, 5, true],
];
const OBLIQUE = /^(elbow_flex|knee_flex|ankle_df)_/;
function twinTest() {
  const opt = { down: [0, -1, 0], camX: [1, 0, 0], exact: true };
  let base; try { base = computeAll(labLandmarksFor({}), opt).raw; } catch (e) { return `<p class="fine">Twin test not available: ${e.message}</p>`; }
  const rows = TWIN.map(([key, p, exp, unsigned]) => {
    const r = computeAll(labLandmarksFor(p), opt).raw[key]; let v = r.v - base[key].v; if (unsigned) { v = Math.abs(v); exp = Math.abs(exp); }
    return { key, exp, v, err: Math.abs(v - exp), cond: r.cond, oblique: OBLIQUE.test(key) };
  });
  const sq = rows.filter((r) => !r.oblique), ob = rows.filter((r) => r.oblique);
  const worst = Math.max(...sq.map((r) => r.err)), worstOb = ob.length ? Math.max(...ob.map((r) => r.err)) : 0;
  return `<div class="rom-test ${worst < 1 ? 'ok' : 'bad'}"><b>Twin test ${worst < 1 ? 'pass' : 'over 1°'}</b>: ${sq.length} poses of the 3D twin set by joint angle about an axis square to the bones, read back by the tracker (zeroed on the twin's neutral pose). Worst difference <b class="mono">${worst.toFixed(2)}°</b>.
    ${ob.length ? `<br>Elbow, knee and ankle (${ob.length} poses): the twin bends these about their anatomical axis, which is not square to the bones (the elbow's carrying angle, the knee's and ankle's oblique axes); the tracker reads the angle between the bone lines, as a goniometer laid on the bones does, so the two differ by up to <b class="mono">${worstOb.toFixed(2)}°</b> here. This is a difference of definition, not a tracker error.` : ''}
    <details><summary class="fine">Each pose</summary><table class="rom-trials"><thead><tr><th>Movement</th><th>Set</th><th>Read</th><th>Diff.</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.key}${r.oblique ? ' <small class="muted">(oblique axis)</small>' : ''}</td><td class="mono">${r.exp}°</td><td class="mono">${r.v.toFixed(2)}°</td><td class="mono">${r.err.toFixed(2)}°</td></tr>`).join('')}</tbody></table>
    <p class="fine">Rotations (trunk, neck, pelvis) are compared by size: the twin's commands name an amount, not a side.</p></details></div>`;
}
