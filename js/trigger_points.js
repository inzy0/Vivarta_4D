// Motion Lab -> Pain locator: "where does it hurt?" -> the muscles that open-licensed sources link to pain there.
//
//  Pick a region (or a muscle). The twin stands still; each linked muscle on this model glows (colour = kind of link),
//  every region that muscle is linked to gets a pulsing marker, and a thin line joins muscle to region. The panel shows the
//  source's own words and the licence for every link, plus the sources' own caveats.
//  Data and its rules: js/trigger_point_data.js. Markers show roughly where a region is on this model, they are not
//  trigger-point coordinates or referral-zone outlines. This is teaching material, not a diagnosis.
import * as THREE from 'three';
import { labState, labDrive, labHooks, labClearExtras } from './motion_lab.js';
import { SOURCES, ZONES, LINKS, KIND, CAVEATS, EVIDENCE, TPOINTS, TP_KIND } from './trigger_point_data.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ZONE = new Map(ZONES.map((z) => [z.id, z]));
const COL = { belly: 0xff7a2e, attach: 0xffc23a, referred: 0xff3b6b, special: 0xc77dff, observed: 0x3ad1c8, driver: 0x7aa7ff, tpmus: 0xb48cff };
const TPCOL = 0xffffff;
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

let L = null, API = null;
const T = { on: null, side: 'r', own: new Map(), mats: {}, objs: [], lines: [], t0: 0, prevCam: null, prevLabels: null };

export function initTriggerPoints(host, api) {
  L = labState(); API = api;
  const areas = [...new Set(ZONES.map((z) => z.area))];
  const used = new Set(LINKS.flatMap((l) => l.zones));
  const mus = [...new Set(LINKS.map((l) => l.base || l.mus))].sort();
  const div = document.createElement('div'); div.className = 'ml-grp tp-wrap';
  div.innerHTML = `<b>Pain locator: trigger points &amp; referred pain</b>
    <p class="fine muted">Where does it hurt? Pick a region to see which muscles open-licensed sources link to pain there. The muscle glows on the twin and a marker shows the region. Every link shows the source's own words. This is for learning, not a diagnosis.</p>
    <div class="tp-side"><span class="fine">Side</span> <button class="ghost-btn" data-tps="l">Left</button><button class="ghost-btn on" data-tps="r">Right</button></div>
    ${areas.map((a) => `<div class="tp-area"><small>${esc(a)}</small><div class="tp-chips">${ZONES.filter((z) => z.area === a && used.has(z.id)).map((z) => `<button class="tp-chip" data-tpz="${z.id}">${esc(z.name)}</button>`).join('')}</div></div>`).join('')}
    <div class="tp-area"><small>Trigger-point locations</small><div class="tp-chips"><button class="tp-chip" data-tpall="1">Show every location an open source gives (${TPOINTS.filter((t) => t.at).length} drawn, ${TPOINTS.length} listed)</button></div></div>
    <details class="tp-bymus"><summary class="fine">Or start from a muscle</summary><div class="tp-chips">${mus.map((m) => `<button class="tp-chip" data-tpm="${esc(m)}">${esc(m)}</button>`).join('')}</div></details>
    <p class="fine muted">Sources: ${Object.values(SOURCES).map((s) => `${esc(s.short)} (${esc(s.licence)})`).join(' · ')}. Not used: Travell &amp; Simons' Trigger Point Manual or any closed chart.</p>`;
  host.appendChild(div);
  div.querySelectorAll('[data-tpz]').forEach((b) => (b.onclick = () => start({ zone: b.dataset.tpz })));
  div.querySelectorAll('[data-tpm]').forEach((b) => (b.onclick = () => start({ mus: b.dataset.tpm })));
  div.querySelector('[data-tpall]').onclick = () => start({ all: true });
  div.querySelectorAll('[data-tps]').forEach((b) => (b.onclick = () => {
    T.side = b.dataset.tps; div.querySelectorAll('[data-tps]').forEach((x) => x.classList.toggle('on', x === b));
    if (T.on) start(T.on.q);
  }));
  window.__triggerPoints = { T, start, stop, ZONES, LINKS, SOURCES, TPOINTS, zonePoint, linksFor };
  const hm = location.hash.match(/^#lab\/pain-([a-z_]+)(?:-([lr]))?/);
  if (hm && ZONE.has(hm[1])) { if (hm[2]) T.side = hm[2]; setTimeout(() => start({ zone: hm[1] }), 700); }
}

export function linksFor(q) {
  if (q.all) return [];
  if (q.zone) return LINKS.filter((l) => l.zones.includes(q.zone));
  return LINKS.filter((l) => (l.base || l.mus) === q.mus);
}

// ------------------------------------------------------------------ model lookups
const meshCache = new Map();
function meshes(re, side, layer) {
  if (!re) return [];
  const key = re.source + side + (layer || ''); if (meshCache.has(key)) return meshCache.get(key);
  const out = [], sideRe = side === 'l' ? /\bleft\b/ : /\bright\b/;
  L.groups.forEach((g) => g.children.forEach((m) => {
    const n = m.userData.part?.name, ly = m.userData.part?.layer;
    // the atlas files some muscles (e.g. descending/ascending trapezius) under 'organs': accept those for muscle lookups
    if (!n || (layer && ly !== layer && !(layer === 'muscles' && ly === 'organs'))) return;
    if (re.test(n) && (!/\b(left|right)\b/.test(n) || sideRe.test(n))) out.push(m);
  }));
  meshCache.set(key, out); return out;
}
function meshNamed(name) {
  for (const g of L.groups.values()) for (const m of g.children) if (m.userData.part?.name === name) return m;
  return null;
}
// rest-pose point for one anchor, in the coordinates of the mesh's segment group (so it moves with the twin)
export function zonePoint(a, side) {
  const name = a.m.replace('{s}', side === 'l' ? 'left' : 'right'), m = meshNamed(name); if (!m) return null;
  const g = m.geometry; g.boundingBox || g.computeBoundingBox(); const b = g.boundingBox, A = L.atlas.anchors;
  const latDir = (side === 'l' ? 1 : -1) * Math.sign(A.leftX || 1), antDir = Math.sign(A.anterior || 1);
  const lat = a.lat ?? 0.5, up = a.up ?? 0.5, ant = a.ant ?? 0.5;
  let x;
  if (a.mid) x = (b.min.x + b.max.x) / 2 + latDir * lat * (b.max.x - b.min.x) / 2;
  else x = latDir > 0 ? b.min.x + lat * (b.max.x - b.min.x) : b.max.x - lat * (b.max.x - b.min.x);
  let y = b.min.y + up * (b.max.y - b.min.y);
  if (a.yRef) { const r = zonePoint(a.yRef, side); if (r) y = r.p.y + (a.dy || 0); } // measured distance below a landmark
  const z = antDir > 0 ? b.min.z + ant * (b.max.z - b.min.z) : b.max.z - ant * (b.max.z - b.min.z);
  return { group: m.parent, p: V(x, y, z) };
}

// ------------------------------------------------------------------ start / stop
function start(q) {
  if (!L?.rig) return;
  window.__motionCombos?.stop?.(true); API.stopLesson?.();
  if (L.studio && !L.studio.tp) L.studio.stop?.();
  labHooks().stopExercise?.(); labHooks().stopDemo?.();
  window.__jointLive?.J.on && window.__jointLive.focus(null);
  clear3d();
  const links = linksFor(q); if (!links.length && !q.all) return;
  T.on = { q, links }; T.t0 = 0;
  L.studio = { step, stop: () => stop(true), tp: true };
  if (T.prevLabels == null) T.prevLabels = !!L.showLabels; L.showLabels = false;
  labClearExtras();
  T.t0 = performance.now() / 1000; labDrive({}, T.t0, 0); // neutral standing pose, posed once (it does not move)
  build3d(links, q);
  frameView(q);
  document.querySelectorAll('[data-tpz],[data-tpm],[data-tpall]').forEach((b) => b.classList.toggle('on', b.dataset.tpz === q.zone || b.dataset.tpm === q.mus || (!!q.all && !!b.dataset.tpall)));
  overlay();
  try { history.replaceState(null, '', q.zone ? `#lab/pain-${q.zone}-${T.side}` : '#lab'); } catch { /* ignore */ }
}

function stop(silent) {
  if (!T.on) return;
  T.on = null;
  if (L.studio?.tp) L.studio = null;
  clear3d(); L.focusLook = null; labHooks().applyLook?.();
  if (T.prevLabels != null) { L.showLabels = T.prevLabels; T.prevLabels = null; }
  if (T.prevCam) { L.camera.position.copy(T.prevCam.p); L.controls.target.copy(T.prevCam.t); L.controls.update(); T.prevCam = null; }
  const ov = $('#ml-ov'); if (ov && ov.dataset.tp) { ov.hidden = true; ov.innerHTML = ''; delete ov.dataset.tp; }
  $('#lab-canvas')?.parentElement.classList.remove('ml-on');
  document.querySelectorAll('[data-tpz],[data-tpm],[data-tpall]').forEach((b) => b.classList.remove('on'));
  if (!silent && location.hash.startsWith('#lab/pain-')) try { history.replaceState(null, '', '#lab'); } catch { /* ignore */ }
}

function mat(kind) {
  return (T.mats[kind] ||= new THREE.MeshPhysicalMaterial({ color: COL[kind], emissive: COL[kind], emissiveIntensity: 0.45, roughness: 0.45, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
}
const RANK = { referred: 6, special: 5, belly: 4, attach: 3, observed: 2, driver: 1 };

function build3d(links, q) {
  const h = L.atlas.box.getSize(V()).y, side = T.side;
  // muscles: one colour per mesh (strongest kind wins)
  const paint = new Map();
  for (const l of links) for (const m of meshes(l.re, side, 'muscles')) { const k = paint.get(m); if (!k || RANK[l.kind] > RANK[k]) paint.set(m, l.kind); }
  // regions: the asked one, or every region the chosen muscle is linked to
  const zoneIds = q.zone ? [q.zone] : [...new Set(links.flatMap((l) => l.zones))];
  const zoneObjs = new Map();
  for (const id of zoneIds) {
    const z = ZONE.get(id), pts = [];
    for (const a of z.at) {
      const zp = zonePoint(a, side); if (!zp) continue;
      const s = new THREE.Mesh(new THREE.SphereGeometry(z.r * h, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.38, depthTest: false, depthWrite: false }));
      const core = new THREE.Mesh(new THREE.SphereGeometry(z.r * h * 0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe0e6, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }));
      s.position.copy(zp.p); core.position.copy(zp.p); s.renderOrder = core.renderOrder = 999; s.userData.tpPulse = true;
      zp.group.add(s); zp.group.add(core); T.objs.push(s, core); pts.push(s);
    }
    zoneObjs.set(id, pts);
  }
  // trigger-point locations that open sources give, for the muscles shown (or all of them)
  T.tps = tpointsFor(q, paint);
  if (q.all) for (const tp of T.tps) for (const m of meshes(tp.re, side, 'muscles')) if (!paint.has(m)) paint.set(m, 'tpmus');
  for (const tp of T.tps) {
    if (!tp.at) continue; const zp = zonePoint(tp.at, side); if (!zp) continue;
    const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.0075 * h), new THREE.MeshBasicMaterial({ color: TPCOL, depthTest: false, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.012 * h, 16, 12), new THREE.MeshBasicMaterial({ color: tp.kind === 'measured' ? 0x2ee6a6 : 0xb48cff, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false }));
    g.position.copy(zp.p); ring.position.copy(zp.p); g.renderOrder = 1001; ring.renderOrder = 1000; g.userData.tpMark = tp;
    zp.group.add(ring); zp.group.add(g); T.objs.push(ring, g);
  }
  // lines muscle centre -> region marker (updated every frame: the two ends can sit on different segments)
  for (const l of links) {
    const ms = meshes(l.re, side, 'muscles'); if (!ms.length) continue;
    const m = ms.reduce((a, b) => ((b.geometry.attributes.position?.count || 0) > (a.geometry.attributes.position?.count || 0) ? b : a));
    m.geometry.boundingBox || m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(V());
    for (const id of l.zones) for (const s of zoneObjs.get(id) || []) {
      const geo = new THREE.BufferGeometry().setFromPoints([V(), V()]);
      const ln = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: COL[l.kind], dashSize: 0.012 * h, gapSize: 0.008 * h, transparent: true, opacity: 0.85, depthTest: false }));
      ln.renderOrder = 998; ln.frustumCulled = false; L.scene.add(ln); T.lines.push({ ln, a: { g: m.parent, p: c }, b: s });
    }
  }
  L.focusLook = function tpLook() {
    (L.markers || []).forEach((m) => (m.visible = false));
    L.groups.forEach((g) => g.children.forEach((m) => { if (m.userData.part?.layer === 'muscles' && !paint.has(m)) m.visible = false; })); // only the linked muscles
    for (const [m, k] of paint) { if (!T.own.has(m)) T.own.set(m, m.material); m.material = mat(k); m.visible = true; }
  };
  labHooks().applyLook();
  T.paint = paint;
}
function tpointsFor(q, paint) {
  if (q.all) return TPOINTS;
  const shown = new Set(paint.keys());
  return TPOINTS.filter((tp) => meshes(tp.re, T.side, 'muscles').some((m) => shown.has(m)) || (q.mus && !tp.re && tp.mus === q.mus));
}
function clear3d() {
  for (const [m, mt] of T.own) m.material = mt; T.own.clear();
  for (const o of T.objs) { o.parent?.remove(o); o.geometry.dispose(); o.material.dispose(); } T.objs = [];
  for (const { ln } of T.lines) { L.scene.remove(ln); ln.geometry.dispose(); ln.material.dispose(); } T.lines = [];
}

function frameView(q) {
  T.prevCam ??= { p: L.camera.position.clone(), t: L.controls.target.clone() };
  L.scene.updateMatrixWorld(true);
  const pts = T.objs.filter((o) => o.userData.tpPulse || o.userData.tpMark).map((o) => o.getWorldPosition(V()));
  for (const [m] of (q.all ? [] : T.paint || [])) { m.geometry.boundingBox || m.geometry.computeBoundingBox(); pts.push(m.geometry.boundingBox.getCenter(V()).applyMatrix4(m.parent.matrixWorld)); }
  const box = L.atlas.box, h = box.getSize(V()).y, A = L.atlas.anchors, s = T.side === 'l' ? 1 : -1;
  const c = pts.length ? pts.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / pts.length) : box.getCenter(V());
  const rad = Math.max(h * 0.16, ...pts.map((p) => p.distanceTo(c)));
  // look from the side most regions face: regions behind the body's mid-plane -> view from behind
  const cz = box.getCenter(V()).z, zs = T.objs.filter((o) => o.userData.tpPulse).map((o) => Math.sign((o.getWorldPosition(V()).z - cz) * A.anterior));
  const fromBack = zs.length && zs.reduce((a, b) => a + b, 0) < 0 && !q.zone?.startsWith('teeth');
  if (q.all) { const bb = L.atlas.box; c.copy(bb.getCenter(V())); }
  const d = V(0.5 * A.leftX * s, 0.12, A.anterior * (fromBack ? -1 : 1)).normalize(), fov = (L.camera.fov || 30) * Math.PI / 180;
  const R = q.all ? h * 0.62 : rad * 1.35;
  L.controls.target.copy(c); L.camera.position.copy(c.clone().addScaledVector(d, R / Math.tan(fov / 2))); L.controls.update();
}

const wa = V(), wb = V();
function step(t) {
  if (!T.on) return;
  const pulse = 1 + 0.18 * Math.sin(t * 4);
  for (const o of T.objs) if (o.userData.tpPulse) { o.scale.setScalar(pulse); o.material.opacity = 0.3 + 0.12 * Math.sin(t * 4); }
  for (const { ln, a, b } of T.lines) {
    a.g.updateMatrixWorld(); wa.copy(a.p).applyMatrix4(a.g.matrixWorld); b.getWorldPosition(wb);
    const pos = ln.geometry.attributes.position; pos.setXYZ(0, wa.x, wa.y, wa.z); pos.setXYZ(1, wb.x, wb.y, wb.z); pos.needsUpdate = true; ln.computeLineDistances();
  }
}

// ------------------------------------------------------------------ panel under the 3D view
const srcRef = (id) => { const s = SOURCES[id]; const href = s.doi ? `https://doi.org/${s.doi}` : s.url; return `<a href="${href}" target="_blank" rel="noopener">${esc(s.short)}</a> <small>(${esc(s.licence)})</small>`; };
function overlay() {
  const ov = $('#ml-ov'); if (!ov || !T.on) return;
  const { q, links } = T.on, side = T.side === 'l' ? 'left' : 'right';
  ov.hidden = false; ov.dataset.tp = '1'; $('#lab-canvas').parentElement.classList.add('ml-on');
  const title = q.all ? 'Trigger-point locations from open sources' : q.zone ? `Pain: ${ZONE.get(q.zone).name}` : q.mus;
  const tps = T.tps || [];
  const tpRows = tps.length ? `<div class="tp-tps"><b>Trigger-point locations${q.all ? '' : ' in these muscles'}</b> <small class="fine">(white diamonds; green halo = measured or a named landmark, purple = described / mid-muscle)</small>
    <table class="tp-tab"><tbody>${tps.map((tp) => `<tr><td><b>${esc(tp.mus)}</b>${tp.re && !meshes(tp.re, T.side, 'muscles').length ? ' <small>(not on model)</small>' : ''}</td><td>${esc(tp.where)}${tp.count ? ` <small>· found in ${esc(tp.count)} of 30 (left / right)</small>` : ''}${tp.note ? `<div class="fine muted">${esc(tp.note)}</div>` : ''}</td><td class="fine">${tp.at ? esc(TP_KIND[tp.kind]) : 'not drawn'}</td><td class="fine">${srcRef(tp.src)}</td></tr>`).join('')}</tbody></table></div>` : '';
  const rows = links.map((l) => {
    const on = meshes(l.re, T.side, 'muscles').length;
    const zs = l.zones.map((z) => ZONE.get(z)?.name).filter(Boolean).join(', ');
    return `<div class="tp-row"><div><span class="tp-dot" style="background:${hex(COL[l.kind])}"></span><b>${esc(l.mus)}</b> <small>· ${esc(KIND[l.kind])}${on ? '' : ' · not on this model'}</small></div>
      ${q.zone ? '' : `<div class="fine">Regions: ${esc(zs)}</div>`}${l.pop ? `<div class="fine muted">Studied in ${esc(l.pop)}.</div>` : ''}
      <blockquote class="tp-q">“${esc(l.q)}”</blockquote><div class="fine">${srcRef(l.src)}${l.mech ? ` · ${esc(l.mech)}` : ''}</div>${l.note ? `<div class="fine muted">${esc(l.note)}</div>` : ''}</div>`;
  }).join('');
  ov.innerHTML = `<div class="ml-top"><b>${esc(title)}</b> <small>${side} side · twin standing still</small> <button class="ghost-btn" id="tp-exit">✕ Close</button></div>
    <div class="tp-legend fine">${Object.entries(KIND).filter(([k]) => links.some((l) => l.kind === k)).map(([k, v]) => `<span><span class="tp-dot" style="background:${hex(COL[k])}"></span>${esc(v)}</span>`).join(' ')} ${q.all ? '' : '<span><span class="tp-dot" style="background:#ff2d55"></span>region marker (approximate place on this model)</span>'} <span><span class="tp-dot" style="background:#fff"></span>trigger-point location given by a source</span></div>
    ${rows ? `<div class="tp-list">${rows}</div>` : ''}${tpRows}
    <details class="tp-cav" open><summary><b>Read before using this</b></summary>
      <ul>${CAVEATS.map((c) => `<li>“${esc(c.q)}” <span class="fine">${srcRef(c.src)}</span></li>`).join('')}
      <li>A trigger point is diagnosed by an examiner palpating a person, which this app cannot do; the camera cannot detect one. The markers show roughly where a region is on this model, not a mapped trigger point or the outline of a referral zone. Pain that is severe, new, follows an injury, or comes with chest pain, breathlessness, weakness, numbness, fever or weight loss needs a clinician.</li></ul></details>
    <details class="tp-ev"><summary><b>What has been tested</b></summary><p class="fine">${esc(EVIDENCE.text)} ${srcRef(EVIDENCE.src)}</p></details>
    <details class="tp-refs"><summary class="fine">References</summary><ol class="fine">${Object.values(SOURCES).map((s) => `<li>${esc(s.cite)} ${s.doi ? `<a href="https://doi.org/${s.doi}" target="_blank" rel="noopener">doi:${esc(s.doi)}</a>` : `<a href="${s.url}" target="_blank" rel="noopener">NCBI Bookshelf</a>`} · ${esc(s.licence)}</li>`).join('')}</ol></details>`;
  $('#tp-exit').onclick = () => stop();
}
