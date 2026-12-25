// Brain map -> Brain atlas studio. One real MRI (MNI-ICBM2009c, CC0) with its labelled structures outlined on the slices
// and the same structures in 3D beside it; click anything for its card (computed volume, position and neighbours on six
// sides + one sentence quoted from StatPearls); one-key shortcuts (C in context, Z frame, I isolate, A show all);
// guided journeys; a naming quiz; and real human cortical cells from H01 (CC BY 4.0).
// Data: /rt/brain/studio/* (tools/brain_studio_build.py, tools/ext_atlases_build.py). Shapes and numbers come from the
// atlases; sentences are quoted; nothing is written by a model. Education only, not for decisions about a patient.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { atlasCards } from './atlases.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = '/meridian-4D/rt/brain/studio/';
const hue = (n) => `hsl(${(n * 137.508) % 360} 70% 60%)`;
let S = null, V = {}, ST = null;

async function u8(url) {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b; // already decoded by the server
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const hex2rgb = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };

export async function startStudio(host) {
  if (!host || host.dataset.ok) return; host.dataset.ok = '1';
  host.innerHTML = `<div class="card-h"><h2>🧠 Brain atlas studio: real MRI beside the 3D</h2><small>click anything · keys C Z I A · journeys · quiz · down to single cells</small></div>
    <p class="fine">One real brain template (MNI-ICBM2009c, an average of many MRI scans) with ${'<b>'}134 labelled structures${'</b>'} outlined on its slices, and the same structures in 3D beside it: cortex regions and deep grey matter (CerebrA), small deep nuclei (CIT168) and the 7 resting-state networks (Yeo 2011). Click a slice or a 3D part to see what it is, how big it is, where it sits and what borders it, with one sentence quoted from StatPearls. Below: guided journeys, a naming quiz, real human cortical cells (H01), and the atlases these features follow.</p>
    <div class="bs-tabs">${[['view', 'MRI + 3D'], ['net', 'Networks & loops'], ['cells', 'Cortex to cells (H01)'], ['syn', 'Synapse to ions'], ['about', 'Where these ideas come from']].map(([k, n], i) => `<button class="${i ? '' : 'on'}" data-bt="${k}">${n}</button>`).join('')}</div>
    <div class="bs-pane" data-bp="view"><p class="muted">Loading the MRI and the structures (about 5 MB)…</p></div>
    <div class="bs-pane" data-bp="net" hidden></div><div class="bs-pane" data-bp="cells" hidden></div><div class="bs-pane" data-bp="syn" hidden></div><div class="bs-pane" data-bp="about" hidden></div>`;
  const made = {};
  const tab = (k) => {
    host.querySelectorAll('[data-bt]').forEach((b) => b.classList.toggle('on', b.dataset.bt === k));
    host.querySelectorAll('.bs-pane').forEach((p) => (p.hidden = p.dataset.bp !== k));
    if (!made[k]) { made[k] = 1; if (k === 'cells') cellsView(host.querySelector('[data-bp=cells]')); if (k === 'syn') import('./brain_synapse.js').then((m) => { window.__synapse = m.synapseView(host.querySelector('[data-bp=syn]'), { tab }); }); if (k === 'net') S ? import('./brain_net.js').then((m) => m.netView(host.querySelector('[data-bp=net]'), S)) : (made[k] = 0); if (k === 'about') atlasCards(host.querySelector('[data-bp=about]')); }
  };
  host.querySelectorAll('[data-bt]').forEach((b) => (b.onclick = () => tab(b.dataset.bt)));
  const [s, t1, cer, cit, yeo] = await Promise.all([fetch(R + 'studio.json').then((r) => r.json()), u8(R + 't1.u8.gz'), u8(R + 'cerebra.u8.gz'), u8(R + 'cit.u8.gz'), u8(R + 'yeo.u8.gz')]);
  S = s; V = { t1, cer, cit, yeo };
  S.byKey = Object.fromEntries(S.structures.map((x) => [x.key, x]));
  S.byLabel = { cerebra: {}, cit: {} }; S.structures.forEach((x) => (S.byLabel[x.atlas][x.label] = x));
  S.byFull = {}; S.structures.forEach((x) => (S.byFull[`${x.name} (${x.side}${x.atlas === 'cit' ? ', CIT168' : ''})`] = x));
  viewer(host.querySelector('[data-bp=view]'));
  if (/^#brain\/syn/.test(location.hash)) { tab('syn'); host.scrollIntoView({ block: 'start' }); } // deep link #brain/syn
  if (/^#brain\/net-/.test(location.hash)) { tab('net'); host.scrollIntoView({ block: 'start' }); } // deep link #brain/net-<id>
  window.__studio = { S, V, get st() { return ST; }, tab };
}

// ------------------------------------------------------------------ MRI + 3D
function viewer(el) {
  const [nx, ny, nz] = S.grid, A = S.affine, O = [A[0][3], A[1][3], A[2][3]];
  const idx = (i, j, k) => i + nx * (j + ny * k);
  ST = { cur: [Math.round(nx / 2), Math.round(ny / 2), Math.round(nz / 2)], mode: 'lobes', style: 'fill', alpha: 0.45, sel: new Set(), view: 'all', groups: new Set(Object.keys(S.groups)), planes: true };
  ST.groups.delete('Subcortical nuclei (CIT168)'); // shown on demand (they overlap CerebrA's deep grey matter)
  el.innerHTML = `<div class="bs-grid">
      <div class="bs-slices">${['axial', 'coronal', 'sagittal'].map((p) => `<figure class="bs-sl"><canvas data-pl="${p}"></canvas><figcaption><b>${p}</b><input type="range" data-sr="${p}"><span data-sv="${p}"></span></figcaption><div class="bs-tip" data-tp="${p}" hidden></div></figure>`).join('')}</div>
      <div class="bs-3dwrap"><canvas class="bs-3d" tabindex="0"></canvas><div class="bs-keys"><span><kbd>C</kbd> in context</span><span><kbd>Z</kbd> frame</span><span><kbd>I</kbd> isolate</span><span><kbd>A</kbd> show all</span><span><kbd>Esc</kbd> clear</span></div><div class="bs-tip3" hidden></div></div>
      <aside class="bs-side"><div class="bs-stabs">${[['card', 'Structure'], ['pins', 'Comments'], ['jour', 'Journeys'], ['quiz', 'Name it'], ['layers', 'Layers']].map(([k, n], i) => `<button class="${i ? '' : 'on'}" data-st="${k}">${n}</button>`).join('')}</div>
        <div data-sp="card"><p class="fine muted">Click a slice or a 3D structure.</p></div><div data-sp="pins" hidden></div><div data-sp="jour" hidden></div><div data-sp="quiz" hidden></div><div data-sp="layers" hidden></div></aside>
    </div>
    <p class="fine">Sources: ${esc(S.sources.template)}; ${esc(S.sources.cerebra)}; ${esc(S.sources.cit168)}; ${esc(S.sources.yeo)}; ${esc(S.sources.quotes)}. ${esc(S.sources.note)} Volumes, centres (MNI millimetres) and neighbours are computed from the label volumes. Arterial territories are not included: the open arterial-territory atlas needs a NITRC login to download.</p>`;
  const side = el.querySelector('.bs-side');
  side.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => sideTab(b.dataset.st)));
  function sideTab(k) { side.querySelectorAll('[data-st]').forEach((b) => b.classList.toggle('on', b.dataset.st === k)); side.querySelectorAll('[data-sp]').forEach((p) => (p.hidden = p.dataset.sp !== k)); }
  ST.sideTab = sideTab;

  // ---------- slices
  const planes = {
    axial: { w: nx, h: ny, at: (x, y, c) => [x, ny - 1 - y, c[2]], fix: 2, n: nz },
    coronal: { w: nx, h: nz, at: (x, y, c) => [x, c[1], nz - 1 - y], fix: 1, n: ny },
    sagittal: { w: ny, h: nz, at: (x, y, c) => [c[0], ny - 1 - x, nz - 1 - y], fix: 0, n: nx },
  };
  for (const [p, P] of Object.entries(planes)) {
    P.cv = el.querySelector(`[data-pl=${p}]`); P.cv.width = P.w; P.cv.height = P.h; P.ctx = P.cv.getContext('2d'); P.img = P.ctx.createImageData(P.w, P.h);
    const r = el.querySelector(`[data-sr=${p}]`); r.min = 0; r.max = P.n - 1; r.value = ST.cur[P.fix];
    r.oninput = () => { ST.cur[P.fix] = +r.value; drawAll(); };
    const toVox = (e) => { const b = P.cv.getBoundingClientRect(); const x = Math.floor(((e.clientX - b.left) / b.width) * P.w), y = Math.floor(((e.clientY - b.top) / b.height) * P.h); return P.at(x, y, ST.cur); };
    P.cv.onclick = (e) => { const v = toVox(e); ST.cur = v; const s = structAt(v); if (s) select([s.key], true); drawAll(); };
    const tip = el.querySelector(`[data-tp=${p}]`);
    P.cv.onmousemove = (e) => { const v = toVox(e), s = structAt(v), n = netAt(v); tip.hidden = !s && !n; tip.textContent = [s ? `${s.name} (${s.side})` : '', n ? `network: ${n.name}` : ''].filter(Boolean).join(' · '); const b = P.cv.getBoundingClientRect(); tip.style.left = (e.clientX - b.left + 10) + 'px'; tip.style.top = (e.clientY - b.top + 10) + 'px'; };
    P.cv.onmouseleave = () => (tip.hidden = true);
  }
  function structAt([i, j, k]) {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return null;
    const n = V.cit[idx(i, j, k)]; if (n && (ST.mode === 'nuclei' || ST.groups.has('Subcortical nuclei (CIT168)'))) return S.byLabel.cit[n];
    const c = V.cer[idx(i, j, k)]; return c ? S.byLabel.cerebra[c] : (n ? S.byLabel.cit[n] : null);
  }
  function netAt([i, j, k]) { const y = V.yeo[idx(i, j, k)]; return y ? S.networks[y - 1] : null; }
  const colOf = (key) => { const s = S.byKey[key]; return ST.mode === 'regions' ? hue(s.label + (s.atlas === 'cit' ? 300 : 0)) : s.colour; };
  const rgbCache = {};
  const rgb = (k) => (rgbCache[k + ST.mode] ||= hex2rgb(colOf(k)));
  function labelAt(i, j, k) {
    const id = idx(i, j, k);
    if (ST.mode === 'networks') { const y = V.yeo[id]; return y ? 'y' + y : null; }
    if (ST.mode === 'nuclei') { const n = V.cit[id]; return n ? 'n' + n : null; }
    if (ST.mode === 'none') return null;
    const c = V.cer[id]; return c ? 'c' + c : null;
  }
  const netRGB = S.networks.map((n) => hex2rgb(n.colour));
  function drawPlane(p) {
    const P = planes[p], d = P.img.data;
    const lab = new Array(P.w * P.h);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const [i, j, k] = P.at(x, y, ST.cur); lab[y * P.w + x] = labelAt(i, j, k); }
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const o = (y * P.w + x) * 4, [i, j, k] = P.at(x, y, ST.cur), g = V.t1[idx(i, j, k)];
      let r = g, gg = g, b = g;
      const L = lab[y * P.w + x];
      if (L) {
        const c = L[0] === 'y' ? netRGB[+L.slice(1) - 1] : rgb(L);
        const edge = (x > 0 && lab[y * P.w + x - 1] !== L) || (x < P.w - 1 && lab[y * P.w + x + 1] !== L) || (y > 0 && lab[(y - 1) * P.w + x] !== L) || (y < P.h - 1 && lab[(y + 1) * P.w + x] !== L);
        const selp = ST.sel.has(L);
        const a = selp ? 0.75 : ST.style === 'outline' ? (edge ? 0.9 : 0) : edge ? Math.min(1, ST.alpha + 0.35) : ST.alpha;
        if (selp && edge) { r = 255; gg = 255; b = 255; } else { r = g * (1 - a) + c[0] * a; gg = g * (1 - a) + c[1] * a; b = g * (1 - a) + c[2] * a; }
      }
      d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
    }
    P.ctx.putImageData(P.img, 0, 0);
    // crosshair
    P.ctx.strokeStyle = 'rgba(255,209,102,.8)'; P.ctx.lineWidth = 1;
    const cx = p === 'sagittal' ? ny - 1 - ST.cur[1] : ST.cur[0], cy = p === 'axial' ? ny - 1 - ST.cur[1] : nz - 1 - ST.cur[2];
    P.ctx.beginPath(); P.ctx.moveTo(cx + 0.5, 0); P.ctx.lineTo(cx + 0.5, P.h); P.ctx.moveTo(0, cy + 0.5); P.ctx.lineTo(P.w, cy + 0.5); P.ctx.stroke();
    P.ctx.fillStyle = 'rgba(255,255,255,.8)'; P.ctx.font = '10px system-ui';
    if (p !== 'sagittal') { P.ctx.fillText('L', 3, 12); P.ctx.fillText('R', P.w - 9, 12); } else { P.ctx.fillText('A', 3, 12); P.ctx.fillText('P', P.w - 9, 12); }
    el.querySelector(`[data-sr=${p}]`).value = ST.cur[P.fix];
    const mm = (O[P.fix] + ST.cur[P.fix]).toFixed(0);
    el.querySelector(`[data-sv=${p}]`).textContent = `${['x', 'y', 'z'][P.fix]} = ${mm} mm`;
    if (P.tex) P.tex.needsUpdate = true;
  }
  function drawAll() { ['axial', 'coronal', 'sagittal'].forEach(drawPlane); placePlanes(); }
  ST.drawAll = drawAll;

  // ---------- 3D
  const cv = el.querySelector('.bs-3d');
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x202030, 1.1));
  const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(120, -160, 200); scene.add(dl);
  const dl2 = new THREE.DirectionalLight(0x9ecbff, 0.5); dl2.position.set(-150, 150, -60); scene.add(dl2);
  const cam = new THREE.PerspectiveCamera(35, 1, 1, 3000); cam.up.set(0, 0, 1); cam.position.set(-330, -260, 160);
  const oc = new OrbitControls(cam, cv); oc.enableDamping = true; oc.target.set(0, -18, 10);
  const meshes = {};
  fetch(R + 'meshes.bin.gz').then((r) => r.arrayBuffer()).then(async (ab) => {
    let b = new Uint8Array(ab); if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    for (const [key, [off, nv, nf, fb]] of Object.entries(S.mesh_index)) {
      const v = new Int16Array(b.buffer, b.byteOffset + off, nv * 3), pos = new Float32Array(nv * 3);
      for (let q = 0; q < v.length; q++) pos[q] = v[q] / 2;
      let fo = off + nv * 6; if (fo % 4) fo += 4 - (fo % 4);
      const f = fb === 2 ? new Uint16Array(b.buffer, b.byteOffset + fo, nf * 3) : new Uint32Array(b.buffer, b.byteOffset + fo, nf * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(fb === 2 ? new Uint16Array(f) : new Uint32Array(f), 1)); g.computeVertexNormals(); g.computeBoundingSphere();
      const s = S.byKey[key];
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: s.colour, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 1 }));
      m.userData.key = key; meshes[key] = m; scene.add(m);
    }
    applyVis(); frame([...Object.keys(meshes)]);
  });
  // MRI planes inside the 3D view
  const mkPlane = (p) => { const P = planes[p]; P.tex = new THREE.CanvasTexture(P.cv); P.tex.colorSpace = THREE.SRGBColorSpace; P.tex.magFilter = THREE.NearestFilter;
    const geo = new THREE.PlaneGeometry(P.w, P.h);
    if (p === 'coronal') geo.rotateX(Math.PI / 2);
    if (p === 'sagittal') { geo.rotateX(Math.PI / 2); geo.rotateZ(-Math.PI / 2); }
    P.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: P.tex, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false })); scene.add(P.mesh); };
  ['axial', 'coronal', 'sagittal'].forEach(mkPlane);
  function placePlanes() {
    const [i, j, k] = ST.cur;
    planes.axial.mesh.position.set(O[0] + nx / 2, O[1] + ny / 2, O[2] + k);
    planes.coronal.mesh.position.set(O[0] + nx / 2, O[1] + j, O[2] + nz / 2);
    planes.sagittal.mesh.position.set(O[0] + i, O[1] + ny / 2, O[2] + nz / 2);
    Object.values(planes).forEach((P) => (P.mesh.visible = ST.planes));
  }
  function applyVis() {
    for (const [k, m] of Object.entries(meshes)) {
      const s = S.byKey[k], inSel = ST.sel.has(k), grpOn = ST.groups.has(s.group);
      m.material.color.set(inSel ? '#ffffff' : colOf(k)); m.material.emissive = new THREE.Color(inSel ? s.colour : '#000'); m.material.emissiveIntensity = inSel ? 0.45 : 0;
      if (ST.view === 'isolate') { m.visible = inSel; m.material.opacity = 1; }
      else if (ST.view === 'context') { m.visible = grpOn || inSel; m.material.opacity = inSel ? 1 : 0.12; m.material.depthWrite = inSel; }
      else { m.visible = grpOn || inSel; m.material.opacity = 1; m.material.depthWrite = true; }
    }
  }
  ST.applyVis = applyVis;
  function frame(keys) {
    const box = new THREE.Box3(); keys.forEach((k) => meshes[k] && box.expandByObject(meshes[k])); if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    const dir = cam.position.clone().sub(oc.target).normalize(); oc.target.copy(c); cam.position.copy(c.clone().add(dir.multiplyScalar(Math.max(240, r * 3))));
  }
  function select(keys, fromSlice) {
    ST.sel = new Set(keys);
    if (keys.length && ST.view === 'all') ST.view = 'context'; // the rest goes see-through so the picked part is visible inside the brain
    if (keys.length === 1) { card(S.byKey[keys[0]]); ST.sideTab('card'); }
    if (!fromSlice && keys[0]) { const c = S.byKey[keys[0]].centre_mni; ST.cur = [Math.round(c[0] - O[0]), Math.round(c[1] - O[1]), Math.round(c[2] - O[2])]; }
    applyVis(); drawAll();
  }
  ST.select = select; ST.frame = frame;
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2(), tip3 = el.querySelector('.bs-tip3');
  const pick = (e) => { const b = cv.getBoundingClientRect(); mp.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mp, cam);
    return ray.intersectObjects(Object.values(meshes).filter((m) => m.visible && m.material.opacity > 0.3), false)[0]; };
  let down = null;
  cv.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  cv.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const h = pick(e); if (h) select([h.object.userData.key]); });
  cv.addEventListener('pointermove', (e) => { const h = pick(e); tip3.hidden = !h; if (h) { const s = S.byKey[h.object.userData.key]; tip3.textContent = `${s.name} (${s.side})`; const b = cv.getBoundingClientRect(); tip3.style.left = (e.clientX - b.left + 12) + 'px'; tip3.style.top = (e.clientY - b.top + 12) + 'px'; } });
  cv.addEventListener('pointerleave', () => (tip3.hidden = true));
  // comments pinned in 3D / 4D space (js/brain_pins.js): area-tagged, added up per area, linked by real fibres, played in time
  import('./brain_pins.js').then((m) => m.attachPins({ wrap: el.querySelector('.bs-3dwrap'), cv, scene, cam, oc, meshes, planes, S, V, O, grid: S.grid, select, frame, side: side.querySelector('[data-sp=pins]'), sideTab: ST.sideTab })).catch((e) => console.error('brain comments', e));
  const keyh = (e) => {
    if (e.target.closest('input, textarea, select') || !el.offsetParent) return;
    const k = e.key.toLowerCase(), sel = [...ST.sel];
    if (k === 'c') ST.view = 'context'; else if (k === 'i') ST.view = sel.length ? 'isolate' : 'all'; else if (k === 'a') ST.view = 'all';
    else if (k === 'z') { frame(sel.length ? sel : Object.keys(meshes)); return; } else if (k === 'escape') { ST.sel = new Set(); ST.view = 'all'; } else return;
    e.preventDefault(); applyVis(); drawAll();
  };
  el.addEventListener('keydown', keyh); cv.addEventListener('pointerenter', () => cv.focus({ preventScroll: true }));
  const size = () => { const w = cv.clientWidth, h = cv.clientHeight; if (w && h) { ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
  new ResizeObserver(size).observe(cv); size();
  (function loop() { requestAnimationFrame(loop); if (!cv.offsetParent) return; oc.update(); ren.render(scene, cam); })();

  // ---------- side panels
  function card(s) {
    const nb = Object.entries(s.neighbours || {});
    side.querySelector('[data-sp=card]').innerHTML = `<h3>${esc(s.name)} <small>${esc(s.side)}${s.abbr ? ' · ' + esc(s.abbr) : ''}</small></h3>
      <p><span class="ga-k" style="--c:${s.colour}">${esc(s.group)}</span></p>
      <div class="bs-facts"><span><b>${s.volume_ml}</b> mL</span><span><b>${s.centre_mni.join(', ')}</b> centre (MNI mm)</span></div>
      ${s.quote ? `<blockquote class="life-q">“${esc(s.quote.q)}”<cite>${esc(s.quote.src)} · ${esc(s.quote.sec)} · ${esc(s.quote.lic)}</cite></blockquote>` : '<p class="fine muted">No sentence in the library names this structure closely enough to quote.</p>'}
      ${nb.length ? `<h4>What borders it</h4><p class="fine">The structure most often found just beyond it on each side (computed from the label volume).</p><ul class="bs-nb">${nb.map(([d, n]) => `<li><b>${esc(d)}</b> <a href="#" data-nb="${esc(n)}">${esc(n)}</a></li>`).join('')}</ul>` : ''}
      <p class="btnrow"><button class="ghost-btn tiny" data-k="c">C in context</button><button class="ghost-btn tiny" data-k="z">Z frame</button><button class="ghost-btn tiny" data-k="i">I isolate</button><button class="ghost-btn tiny" data-k="a">A show all</button></p>
      <p class="fine">Source: ${esc(s.source)}.</p>`;
    side.querySelectorAll('[data-nb]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const t = S.byFull[a.dataset.nb]; if (t) select([t.key]); }));
    side.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => keyh({ key: b.dataset.k, target: b, preventDefault() {} })));
    window.__noteCtx = { hash: 'brain', id: s.key, label: `${s.name} (${s.side})` };
  }
  // journeys
  const J = side.querySelector('[data-sp=jour]');
  const jList = () => { J.innerHTML = `<p class="fine">Step-by-step chapters through systems and pathways; each step lights up its structures on the slices and in 3D and quotes one sentence.</p>${S.journeys.map((j, i) => `<button class="bs-jb" data-j="${i}"><b>${esc(j.title)}</b><small>${j.steps.length} steps</small></button>`).join('')}`;
    J.querySelectorAll('[data-j]').forEach((b) => (b.onclick = () => jStep(+b.dataset.j, 0))); };
  const jStep = (ji, si) => { const j = S.journeys[ji], st = j.steps[si];
    ST.view = 'context'; select(st.keys); frame(st.keys);
    J.innerHTML = `<p class="fine"><a href="#" data-back>‹ all journeys</a> · ${esc(j.title)}</p><h3>${si + 1}. ${esc(st.title)}</h3>
      ${st.quote ? `<blockquote class="life-q">“${esc(st.quote.q)}”<cite>${esc(st.quote.src)} · ${esc(st.quote.sec)} · ${esc(st.quote.lic)}</cite></blockquote>` : '<p class="fine muted">No sentence found for this step.</p>'}
      <div class="e4-chips">${st.keys.map((k) => `<button class="e4-dchip" data-sk="${k}">${esc(S.byKey[k].name)} (${esc(S.byKey[k].side)}${S.byKey[k].atlas === 'cit' ? ', CIT168' : ''})</button>`).join('')}</div>
      <p class="btnrow"><button class="ghost-btn" data-prev ${si ? '' : 'disabled'}>‹ Back</button><span class="fine">step ${si + 1} of ${j.steps.length}</span><button class="primary small" data-next>${si + 1 < j.steps.length ? 'Next step ›' : 'Finish'}</button></p>`;
    J.querySelector('[data-back]').onclick = (e) => { e.preventDefault(); jList(); };
    J.querySelector('[data-prev]').onclick = () => jStep(ji, si - 1);
    J.querySelector('[data-next]').onclick = () => (si + 1 < j.steps.length ? jStep(ji, si + 1) : jList());
    J.querySelectorAll('[data-sk]').forEach((b) => (b.onclick = () => { ST.view = 'context'; select([b.dataset.sk]); })); };
  jList();
  // quiz
  const Qz = side.querySelector('[data-sp=quiz]'); let score = [0, 0];
  const pool = S.structures.filter((s) => s.volume_ml >= 0.3 && s.mesh !== false && S.mesh_index[s.key]);
  const ask = () => {
    const t = pool[Math.floor(Math.random() * pool.length)], same = pool.filter((s) => s.group === t.group && s.name !== t.name), other = pool.filter((s) => s.name !== t.name);
    const opts = new Set([t.name]); const src = same.length >= 3 ? same : other; while (opts.size < 4) opts.add(src[Math.floor(Math.random() * src.length)].name);
    ST.view = 'context'; select([t.key]); frame([t.key]); ST.sideTab('quiz');
    Qz.innerHTML = `<p class="fine">Score ${score[0]} / ${score[1]}</p><h3>Which structure is lit up?</h3><p class="fine">Look at the slices and the 3D view (${esc(t.side)} side).</p>
      <div class="bs-opts">${[...opts].sort(() => Math.random() - 0.5).map((o) => `<button class="ghost-btn" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div><div class="bs-res"></div>`;
    Qz.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => { const ok = b.dataset.o === t.name; score = [score[0] + ok, score[1] + 1];
      Qz.querySelectorAll('[data-o]').forEach((x) => { x.disabled = true; if (x.dataset.o === t.name) x.classList.add('ok'); else if (x === b) x.classList.add('bad'); });
      Qz.querySelector('.bs-res').innerHTML = `<p>${ok ? '✓ Correct' : `✗ It is the <b>${esc(t.name)}</b>`}.</p>${t.quote ? `<blockquote class="life-q">“${esc(t.quote.q)}”<cite>${esc(t.quote.src)} · ${esc(t.quote.lic)}</cite></blockquote>` : ''}<button class="primary small" data-nextq>Next question</button>`;
      Qz.querySelector('[data-nextq]').onclick = ask; }));
  };
  Qz.innerHTML = `<p class="fine">"Name it": a structure lights up on the slices and in 3D; pick its name from four. Distractors come from the same group, so it gets harder in the cortex.</p><button class="primary small" data-start>Start the quiz</button>`;
  Qz.querySelector('[data-start]').onclick = ask;
  // layers
  const Ly = side.querySelector('[data-sp=layers]');
  Ly.innerHTML = `<label class="fine">Colour on the slices <select data-m><option value="lobes">by lobe / group</option><option value="regions">every region its own colour</option><option value="nuclei">small deep nuclei (CIT168)</option><option value="networks">resting-state networks (Yeo)</option><option value="none">MRI only</option></select></label>
    <label class="fine">Style <select data-sty><option value="fill">filled</option><option value="outline">outlines only</option></select></label>
    <label class="fine">Fill strength <input type="range" min="10" max="90" value="45" data-al></label>
    <label class="fine"><input type="checkbox" data-pln checked> MRI planes inside the 3D view</label>
    <h4>Shown in 3D</h4>${Object.entries(S.groups).map(([g, c]) => `<label class="fine bs-gl"><input type="checkbox" data-g="${esc(g)}" ${ST.groups.has(g) ? 'checked' : ''}><span class="ga-k" style="--c:${c}">${esc(g)}</span></label>`).join('')}
    <h4>Networks (Yeo 2011)</h4><div class="e4-chips">${S.networks.map((n) => `<span class="ga-k" style="--c:${n.colour}">${esc(n.name)}</span>`).join('')}</div>`;
  Ly.querySelector('[data-m]').onchange = (e) => { ST.mode = e.target.value; drawAll(); applyVis(); };
  Ly.querySelector('[data-sty]').onchange = (e) => { ST.style = e.target.value; drawAll(); };
  Ly.querySelector('[data-al]').oninput = (e) => { ST.alpha = +e.target.value / 100; drawAll(); };
  Ly.querySelector('[data-pln]').onchange = (e) => { ST.planes = e.target.checked; placePlanes(); };
  Ly.querySelectorAll('[data-g]').forEach((c) => (c.onchange = () => { c.checked ? ST.groups.add(c.dataset.g) : ST.groups.delete(c.dataset.g); applyVis(); drawAll(); }));
  drawAll();
}

// ------------------------------------------------------------------ Cortex to cells (H01)
const TYPE_COL = { pyramidal: '#ff8fab', interneuron: '#4cc9f0', 'spiny-stellate': '#ffd166', astrocyte: '#06d6a0', oligodendrocyte: '#b388ff', 'microglia/opc': '#f78c6b', 'unclassified-neuron': '#c9d4e5', 'unknown-type': '#7f8ba0', neuron: '#c9d4e5' };
const LAYERS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'WM', 'layer-unclassified'];
const LAYER_COL = { L1: '#ffadad', L2: '#ffd6a5', L3: '#fdffb6', L4: '#caffbf', L5: '#9bf6ff', L6: '#a0c4ff', WM: '#bdb2ff', 'layer-unclassified': '#999' };
async function cellsView(el) {
  el.innerHTML = '<p class="muted">Loading 104 real human cortical cells (about 4.5 MB)…</p>';
  const [H, bin] = await Promise.all([fetch(R + 'h01.json').then((r) => r.json()), u8(R + 'h01.bin.gz')]);
  const types = [...new Set(H.cells.map((c) => c.type))];
  const count = (f) => H.cells.filter(f).length;
  el.innerHTML = `<p class="fine">Every cell here is a real cell from about one cubic millimetre of human temporal cortex, imaged by electron microscopy and traced by hand (H01, Harvard and Google; data CC BY 4.0). Each was tagged with its cortical layer and type, and its synapses were counted. Colour by type or by layer, filter, and click a cell for its numbers. Skeletons are simplified for the web; positions and lengths are in micrometres.</p>
    <div class="bs-cells"><div class="bs-3dwrap"><canvas class="bs-c3d"></canvas><div class="bs-tip3" hidden></div><div class="bs-scale"></div></div>
    <aside class="bs-side"><label class="fine">Colour by <select data-cb><option value="type">cell type</option><option value="layer">cortical layer</option></select></label>
      <h4>Layer</h4><div class="bs-filt">${LAYERS.filter((l) => count((c) => c.layer === l)).map((l) => `<label class="fine"><input type="checkbox" data-l="${l}" checked><span class="ga-k" style="--c:${LAYER_COL[l]}">${l}</span> ${count((c) => c.layer === l)}</label>`).join('')}</div>
      <h4>Type</h4><div class="bs-filt">${types.map((t) => `<label class="fine"><input type="checkbox" data-t="${esc(t)}" checked><span class="ga-k" style="--c:${TYPE_COL[t] || '#aaa'}">${esc(t)}</span> ${count((c) => c.type === t)}</label>`).join('')}</div>
      <div class="bs-ccard"><p class="fine muted">Click a cell.</p></div></aside></div>
    <p class="fine">${esc(H.source)}. ${esc(H.units)}. Layer and type are the dataset's own tags; counts (synapses, spines, myelin) are the dataset's measured properties.</p>`;
  const cv = el.querySelector('.bs-c3d');
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 1, 20000); cam.up.set(0, 1, 0);
  const oc = new OrbitControls(cam, cv); oc.enableDamping = true;
  const lines = [], box = new THREE.Box3();
  for (const c of H.cells) {
    const [off, np, ns, sb] = c.bin;
    const p = new Uint16Array(bin.buffer, bin.byteOffset + off, np * 3); let so = off + np * 6; if (so % 4) so += 4 - (so % 4);
    const sg = sb === 2 ? new Uint16Array(bin.buffer, bin.byteOffset + so, ns * 2) : new Uint32Array(bin.buffer, bin.byteOffset + so, ns * 2);
    const pos = new Float32Array(np * 3); for (let q = 0; q < p.length; q++) pos[q] = p[q] / 10;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(sb === 2 ? new Uint16Array(sg) : new Uint32Array(sg), 1)); g.computeBoundingBox();
    const ln = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: TYPE_COL[c.type] || '#aaa', transparent: true, opacity: 0.85 })); ln.userData.cell = c; lines.push(ln); scene.add(ln); box.union(g.boundingBox);
  }
  const ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  lines.forEach((l) => l.position.sub(ctr));
  cam.position.set(0, -Math.max(sz.x, sz.y) * 0.35, Math.max(sz.x, sz.y) * 1.15); oc.target.set(0, 0, 0); // looking down on the block, slightly tilted
  el.querySelector('.bs-scale').textContent = `Shown block ≈ ${Math.round(sz.x)} × ${Math.round(sz.y)} × ${Math.round(sz.z)} µm (where these cells reach)`;
  const apply = () => { const by = el.querySelector('[data-cb]').value, L = new Set([...el.querySelectorAll('[data-l]:checked')].map((x) => x.dataset.l)), T = new Set([...el.querySelectorAll('[data-t]:checked')].map((x) => x.dataset.t));
    lines.forEach((l) => { const c = l.userData.cell; l.visible = L.has(c.layer) && T.has(c.type); l.material.color.set(by === 'layer' ? LAYER_COL[c.layer] : TYPE_COL[c.type] || '#aaa'); }); };
  el.querySelectorAll('[data-cb], [data-l], [data-t]').forEach((x) => (x.onchange = apply));
  const ray = new THREE.Raycaster(); ray.params.Line.threshold = 6; const mp = new THREE.Vector2(), tip = el.querySelector('.bs-tip3');
  const pick = (e) => { const b = cv.getBoundingClientRect(); mp.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mp, cam); return ray.intersectObjects(lines.filter((l) => l.visible), false)[0]; };
  let sel = null, down = null;
  cv.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  cv.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const h = pick(e); if (!h) return;
    if (sel) sel.material.opacity = 0.85; sel = h.object; sel.material.opacity = 1; lines.forEach((l) => (l.material.opacity = l === sel ? 1 : 0.25));
    const c = sel.userData.cell;
    el.querySelector('.bs-ccard').innerHTML = `<h3>Cell ${esc(c.id)}</h3><p><span class="ga-k" style="--c:${LAYER_COL[c.layer]}">${esc(c.layer)}</span> <span class="ga-k" style="--c:${TYPE_COL[c.type] || '#aaa'}">${esc(c.type)}</span></p>
      <p class="fine">Tags: ${c.tags.map(esc).join(', ')}</p>
      <div class="bs-facts"><span><b>${c.syn_in.toLocaleString()}</b> synapses in (${c.syn_in_exc.toLocaleString()} excitatory, ${c.syn_in_inh.toLocaleString()} inhibitory)</span><span><b>${c.syn_out.toLocaleString()}</b> synapses out</span>
        <span><b>${c.spines.toLocaleString()}</b> spine nodes</span><span><b>${c.myelin_nodes.toLocaleString()}</b> myelinated axon nodes</span><span><b>${c.volume_um3.toLocaleString()}</b> µm³ volume</span><span><b>${c.skeleton_um.toLocaleString()}</b> µm traced skeleton</span></div>
      <p class="fine"><a href="https://h01-release.storage.googleapis.com/explore.html" target="_blank" rel="noopener noreferrer">Open H01 in Neuroglancer ↗</a></p>`; });
  cv.addEventListener('pointermove', (e) => { const h = pick(e); tip.hidden = !h; if (h) { const c = h.object.userData.cell; tip.textContent = `${c.layer} · ${c.type} · cell ${c.id}`; const b = cv.getBoundingClientRect(); tip.style.left = (e.clientX - b.left + 12) + 'px'; tip.style.top = (e.clientY - b.top + 12) + 'px'; } });
  const size = () => { const w = cv.clientWidth, h = cv.clientHeight; if (w && h) { ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
  new ResizeObserver(size).observe(cv); size();
  (function loop() { requestAnimationFrame(loop); if (!cv.offsetParent) return; oc.update(); ren.render(scene, cam); })();
}
