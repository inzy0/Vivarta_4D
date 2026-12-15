// Brain map -> Brain atlas studio -> "Networks & loops".
// Brain areas (CerebrA CC0 / CIT168 CC BY 4.0 labels) linked by real white-matter tracts (HCP1065, Yeh 2022, CC BY-SA 4.0),
// all in one MNI space, so nothing is fitted. Each link shows the streamlines that actually have one end in each of the
// two areas (computed by tools/brain_net_build.py), animated in the direction the loop runs, with its support count,
// where the tract's fibres end, and one quoted sentence. Links too small for population tractography are drawn as relays
// and say so. Authored: only which areas form a network, the loop order and the candidate tracts.
// Education only, not for decisions about a patient.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BR = '/meridian-4D/rt/brain/';
const NODE_PAL = ['#ff5d8f', '#4cc9f0', '#ffd166', '#06d6a0', '#b388ff', '#f78c6b', '#80ffdb', '#e9ff70', '#ff9e00', '#70d6ff'];
const STATUS = { confirmed: ['#06d6a0', 'Confirmed by this atlas'], weak: ['#ffd166', 'Weak: 1-2 streamlines'], unconfirmed: ['#ff6b6b', 'Not confirmed by this atlas'], relay: ['#8aa0b8', 'Relay: too small for this atlas'] };
const KIND_ORDER = ['Loop', 'Network', 'Route'];

async function gunzip(ab) {
  let b = new Uint8Array(ab); if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

// streamline shader: base glow + a comet that runs from the link's "from" area to its "to" area
const LINE_V = `attribute float u; attribute float lk; varying float vu; varying float vlk;
void main(){ vu = u; vlk = lk; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const LINE_F = `uniform vec3 col; uniform float t; uniform float flow; uniform float dim; uniform float faint; uniform float dash;
varying float vu; varying float vlk;
void main(){
  if (dash > 0.5 && fract(vu * 18.0) > 0.55) discard;
  float base = vlk > 0.5 ? 0.42 : faint;
  float ph = fract(t * 0.32 - vu * 2.0);
  float pulse = flow * vlk * smoothstep(0.0, 0.03, ph) * (1.0 - smoothstep(0.03, 0.26, ph));
  gl_FragColor = vec4(col * (1.0 + 1.4 * pulse), (base + 0.95 * pulse) * dim);
}`;
const GLASS_V = `varying vec3 vN; varying vec3 vV;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const GLASS_F = `uniform vec3 col; uniform float op; varying vec3 vN; varying vec3 vV;
void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4); gl_FragColor = vec4(col, op * (0.12 + 0.88 * f)); }`;

export async function netView(el, S) {
  if (el.dataset.ok) return; el.dataset.ok = '1';
  el.innerHTML = '<p class="muted">Loading networks, tracts and areas…</p>';
  const [D, TJ, bin, mb] = await Promise.all([
    fetch(BR + 'studio/net.json').then((r) => r.json()), fetch(BR + 'tracts.json').then((r) => r.json()),
    fetch(BR + 'tracts.bin').then((r) => r.arrayBuffer()), fetch(BR + 'studio/meshes.bin.gz').then((r) => r.arrayBuffer()).then(gunzip),
  ]);
  const TR = Object.fromEntries(TJ.tracts.map((t) => [t.id, t])), NP = TJ.n_pts;
  const byKey = S.byKey || Object.fromEntries(S.structures.map((x) => [x.key, x]));
  const nameOf = (k) => { const s = byKey[k]; return s ? `${s.name} (${s.side}${s.atlas === 'cit' ? ', CIT168' : ''})` : k; };
  const V = { net: null, side: 'left', flow: true, faint: true, glass: 0.16, sel: null, tour: 0, t0: performance.now() };

  const groups = KIND_ORDER.map((k) => [k, D.networks.filter((n) => n.kind === k)]).filter(([, a]) => a.length);
  el.innerHTML = `<div class="bn-grid">
    <aside class="bn-list">${groups.map(([k, a]) => `<h4>${k === 'Loop' ? 'Loops (feedback circuits)' : k === 'Route' ? 'Routes in and out' : 'Networks'}</h4>${a.map((n) => `<button class="bn-net" data-net="${n.id}"><span class="sw" style="background:${n.colour}"></span>${esc(n.name)}</button>`).join('')}`).join('')}
      <div class="bn-ctl">
        <div class="bn-seg" role="group" aria-label="Hemisphere"><button data-side="left" class="on">Left hemisphere</button><button data-side="right">Right</button></div>
        <label><input type="checkbox" id="bn-flow" checked> Show signal flow</label>
        <label><input type="checkbox" id="bn-faint" checked> Faint: rest of each tract</label>
        <label>Glass brain <input type="range" id="bn-glass" min="0" max="50" value="16"></label>
        <button class="ghost-btn" id="bn-tour">▶ Follow the loop</button>
      </div>
      <div class="bn-legend">${Object.entries(STATUS).map(([k, [c, t]]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>
    </aside>
    <div class="bn-3dwrap"><canvas class="bn-3d"></canvas><div class="bn-tags"></div><div class="bn-title"></div>
      <div class="bn-views">${[['L', 'left'], ['R', 'right'], ['Top', 'top'], ['Front', 'front'], ['Back', 'back'], ['Below', 'below']].map(([n, v]) => `<button data-view="${v}">${n}</button>`).join('')}</div></div>
    <aside class="bn-side"><div class="bn-def"></div><svg class="bn-svg" viewBox="0 0 340 300" aria-label="Loop diagram"></svg><div class="bn-card"><p class="fine muted">Click a link or an area in the diagram, a label in the 3D view, or an area in 3D.</p></div></aside>
  </div>
  <p class="fine bn-src"><b>How the links are checked:</b> ${esc(D.method)} ${esc(D.sources.space)}<br><b>Tracts:</b> ${esc(D.sources.tracts)} ${esc(D.sources.hcp)}<br><b>Areas:</b> ${esc(D.sources.areas)}. <b>Text:</b> ${esc(D.sources.quotes)}<br>${esc(D.rule)}</p>`;
  const $ = (s) => el.querySelector(s);

  // ---------------------------------------------------------------- 3D
  const cv = $('.bn-3d'), wrap = $('.bn-3dwrap');
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1a2a, 1.0));
  const dl = new THREE.DirectionalLight(0xffffff, 1.3); dl.position.set(120, -160, 220); scene.add(dl);
  const cam = new THREE.PerspectiveCamera(34, 1, 1, 3000); cam.up.set(0, 0, 1); cam.position.set(-320, 40, 90);
  const oc = new OrbitControls(cam, cv); oc.enableDamping = true; oc.target.set(0, -18, 8);
  const resize = () => { const r = wrap.getBoundingClientRect(); if (r.width < 2) return; ren.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(wrap); resize();

  // areas (all studio meshes); the cortex + deep grey matter also form the glass brain
  const meshes = {};
  for (const [key, [off, nv, nf, fb]] of Object.entries(S.mesh_index)) {
    const v = new Int16Array(mb.buffer, mb.byteOffset + off, nv * 3), pos = new Float32Array(nv * 3);
    for (let q = 0; q < v.length; q++) pos[q] = v[q] / 2;
    let fo = off + nv * 6; if (fo % 4) fo += 4 - (fo % 4);
    const f = fb === 2 ? new Uint16Array(mb.buffer, mb.byteOffset + fo, nf * 3) : new Uint32Array(mb.buffer, mb.byteOffset + fo, nf * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(fb === 2 ? new Uint16Array(f) : new Uint32Array(f), 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, null); m.userData.key = key; meshes[key] = m;
  }
  const glassMat = new THREE.ShaderMaterial({ vertexShader: GLASS_V, fragmentShader: GLASS_F, uniforms: { col: { value: new THREE.Color('#9fc3ff') }, op: { value: V.glass } }, transparent: true, depthWrite: false });
  const glass = new THREE.Group(); scene.add(glass);
  for (const [k, m] of Object.entries(meshes)) { const s = byKey[k]; if (s && s.atlas === 'cerebra' && !/Ventricle|fluid/i.test(s.group)) { const gm = new THREE.Mesh(m.geometry, glassMat); gm.renderOrder = 1; glass.add(gm); } }
  const nodeG = new THREE.Group(), lineG = new THREE.Group(); scene.add(nodeG, lineG);
  const centre = (keys) => { const c = new THREE.Vector3(); let w = 0; keys.forEach((k) => { const s = byKey[k]; if (!s) return; const vv = Math.max(0.05, s.volume_ml || 1); c.add(new THREE.Vector3(...s.centre_mni).multiplyScalar(vv)); w += vv; }); return w ? c.multiplyScalar(1 / w) : c; };

  let NODES = {}, EDGES = [];
  function clear() {
    nodeG.children.slice().forEach((m) => { nodeG.remove(m); m.material.dispose(); });
    lineG.children.slice().forEach((l) => { lineG.remove(l); l.geometry.dispose(); l.material.dispose(); });
    NODES = {}; EDGES = [];
  }
  const lineMat = (col, dash) => new THREE.ShaderMaterial({ vertexShader: LINE_V, fragmentShader: LINE_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { col: { value: new THREE.Color(col) }, t: { value: 0 }, flow: { value: 1 }, dim: { value: 1 }, faint: { value: 0.05 }, dash: { value: dash ? 1 : 0 } } });

  function build() {
    clear();
    const N = V.net, sd = N.sides[V.side] || N.sides.left;
    N.nodes.forEach((n, i) => {
      const col = NODE_PAL[i % NODE_PAL.length], keys = sd.nodes[n.id] || [];
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.22, roughness: 0.5, transparent: true, opacity: 0.62, depthWrite: false });
      keys.forEach((k) => { if (!meshes[k]) return; const m = new THREE.Mesh(meshes[k].geometry, mat); m.userData = { node: n.id }; m.renderOrder = 2; nodeG.add(m); });
      NODES[n.id] = { ...n, col, keys, mat, c: centre(keys) };
    });
    sd.edges.forEach((e, i) => {
      const st = STATUS[e.status][0], A = NODES[e.from], B = NODES[e.to], rec = { ...e, i, quote: N.edge_quotes[i], objs: [], mid: null };
      if (e.best) {
        const t = TR[e.best.tract], a = new Int16Array(bin, t.offset, t.lines * NP * 3), link = new Map(e.best.lines.map((l, j) => [l, e.best.flip[j] === '1']));
        const CA = NODES[(e.check || [e.from])[0]].c;
        const pos = new Float32Array(t.lines * (NP - 1) * 6), U = new Float32Array(t.lines * (NP - 1) * 2), LK = new Float32Array(t.lines * (NP - 1) * 2); let w = 0, q = 0;
        const mid = new THREE.Vector3(); let nm = 0;
        for (let l = 0; l < t.lines; l++) {
          const b0 = l * NP * 3, p0 = new THREE.Vector3(a[b0], a[b0 + 1], a[b0 + 2]).multiplyScalar(0.1), pe = new THREE.Vector3(a[b0 + (NP - 1) * 3], a[b0 + (NP - 1) * 3 + 1], a[b0 + (NP - 1) * 3 + 2]).multiplyScalar(0.1);
          const lk = link.has(l), flip = lk ? link.get(l) : p0.distanceTo(CA) > pe.distanceTo(CA);
          for (let p = 0; p < NP - 1; p++) {
            const b = b0 + p * 3;
            pos[w++] = a[b] / 10; pos[w++] = a[b + 1] / 10; pos[w++] = a[b + 2] / 10; pos[w++] = a[b + 3] / 10; pos[w++] = a[b + 4] / 10; pos[w++] = a[b + 5] / 10;
            const u0 = p / (NP - 1), u1 = (p + 1) / (NP - 1);
            U[q] = flip ? 1 - u0 : u0; U[q + 1] = flip ? 1 - u1 : u1; LK[q] = LK[q + 1] = lk ? 1 : 0; q += 2;
          }
          if (lk) { const k = (NP >> 1) * 3; mid.add(new THREE.Vector3(a[b0 + k], a[b0 + k + 1], a[b0 + k + 2]).multiplyScalar(0.1)); nm++; }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('u', new THREE.BufferAttribute(U, 1)); g.setAttribute('lk', new THREE.BufferAttribute(LK, 1));
        const L = new THREE.LineSegments(g, lineMat(e.status === 'unconfirmed' ? '#ff8a8a' : A.col)); L.renderOrder = 3; L.userData.edge = i; lineG.add(L); rec.objs.push(L);
        rec.mid = nm ? mid.multiplyScalar(1 / nm) : A.c.clone().lerp(B.c, 0.5);
      }
      if (!e.best || e.status === 'unconfirmed') { // relay (or an unconfirmed link): a dashed arc between the two areas, flowing the same way
        const a0 = A.c, b0 = B.c, m = a0.clone().lerp(b0, 0.5), lift = Math.max(8, a0.distanceTo(b0) * 0.35);
        const out = m.clone().sub(new THREE.Vector3(0, -18, 8)); out.z = Math.abs(out.z) + 1; const ctrl = m.clone().add(out.normalize().multiplyScalar(lift));
        const curve = new THREE.QuadraticBezierCurve3(a0, ctrl, b0), pts = curve.getPoints(48);
        const g = new THREE.BufferGeometry().setFromPoints(pts); g.setAttribute('u', new THREE.BufferAttribute(new Float32Array(pts.map((_, j) => j / 48)), 1)); g.setAttribute('lk', new THREE.BufferAttribute(new Float32Array(pts.length).fill(1), 1));
        const L = new THREE.Line(g, lineMat(st, true)); L.renderOrder = 3; L.userData.edge = i; lineG.add(L); rec.objs.push(L);
        if (!rec.mid) rec.mid = curve.getPoint(0.5);
      }
      EDGES.push(rec);
    });
    glass.visible = V.glass > 0;
    tags(); diagram(); def(); applyDim();
    $('.bn-title').innerHTML = `<b>${esc(N.name)}</b><small>${N.id === 'hemi' ? 'both hemispheres' : V.side + ' hemisphere'} · ${sd.edges.filter((e) => e.status === 'confirmed').length} of ${sd.edges.filter((e) => e.status !== 'relay').length} tract links confirmed by the atlas</small>`;
    frame();
  }
  function frame() {
    const box = new THREE.Box3(); nodeG.children.forEach((m) => box.expandByObject(m)); if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(48, box.getSize(new THREE.Vector3()).length() * 0.5);
    const dir = cam.position.clone().sub(oc.target).normalize(); oc.target.copy(c); cam.position.copy(c.clone().add(dir.multiplyScalar(r / Math.tan(THREE.MathUtils.degToRad(17)))));
  }
  const VIEWS = { left: [-1, 0, 0.12], right: [1, 0, 0.12], top: [0, -0.05, 1], front: [0, 1, 0.12], back: [0, -1, 0.12], below: [0, 0.05, -1] };
  el.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { const d = new THREE.Vector3(...VIEWS[b.dataset.view]).normalize(), r = cam.position.distanceTo(oc.target); cam.position.copy(oc.target.clone().add(d.multiplyScalar(r))); }));

  // ---------------------------------------------------------------- labels on the 3D view
  const tagHost = $('.bn-tags');
  function tags() {
    tagHost.innerHTML = Object.values(NODES).map((n) => `<button class="bn-tag" data-tn="${n.id}" style="--c:${n.col}">${esc(n.label)}</button>`).join('')
      + EDGES.map((e) => `<button class="bn-etag" data-te="${e.i}" style="--c:${STATUS[e.status][0]}">${esc(e.best ? e.best.tract.replace(/_/g, ' ') : e.label)}</button>`).join('');
    tagHost.querySelectorAll('[data-tn]').forEach((b) => (b.onclick = () => selNode(b.dataset.tn)));
    tagHost.querySelectorAll('[data-te]').forEach((b) => (b.onclick = () => selEdge(+b.dataset.te)));
  }
  const pv = new THREE.Vector3();
  function placeTags() {
    const r = wrap.getBoundingClientRect(), placed = [];
    const put = (b, p) => {
      pv.copy(p).project(cam); if (pv.z > 1) { b.style.display = 'none'; return; }
      b.style.display = ''; let x = ((pv.x + 1) / 2) * r.width, y = ((1 - pv.y) / 2) * r.height;
      const w = b.offsetWidth || 80, h = b.offsetHeight || 18; x -= w / 2;
      for (let n = 0; n < 24 && placed.some((q) => x < q[0] + q[2] && x + w > q[0] && y < q[1] + q[3] && y + h > q[1]); n++) y += h + 2;
      placed.push([x, y, w, h]); b.style.transform = `translate(${x}px, ${y}px)`;
    };
    tagHost.querySelectorAll('[data-tn]').forEach((b) => put(b, NODES[b.dataset.tn].c));
    tagHost.querySelectorAll('[data-te]').forEach((b) => put(b, EDGES[+b.dataset.te].mid));
  }

  // ---------------------------------------------------------------- loop diagram (SVG)
  function diagram() {
    const svg = $('.bn-svg'), N = V.net, ids = Object.keys(NODES), cx = 170, cy = 146, R = 108;
    const ring = N.ring && N.ring.every((x) => NODES[x]) ? N.ring : ids, inner = ids.filter((x) => !ring.includes(x));
    const P = {};
    ring.forEach((id, k) => { const a = -Math.PI / 2 + (2 * Math.PI * k) / ring.length; P[id] = [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
    inner.forEach((id, k) => { const a = -Math.PI / 2 + (2 * Math.PI * (k + 0.5)) / Math.max(1, inner.length); P[id] = [cx + R * 0.42 * Math.cos(a), cy + R * 0.42 * Math.sin(a)]; });
    const defs = Object.entries(STATUS).map(([k, [c]]) => `<marker id="bn-ar-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('');
    const seen = {};
    const arcs = EDGES.map((e) => {
      const [x1, y1] = P[e.from], [x2, y2] = P[e.to], key = [e.from, e.to].sort().join(), n = (seen[key] = (seen[key] || 0) + 1);
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, r0 = 15;
      const sx = x1 + ux * r0, sy = y1 + uy * r0, ex = x2 - ux * r0, ey = y2 - uy * r0;
      const bend = (N.loop ? 0.18 : 0.1) * L * (n % 2 ? 1 : -1) * (1 + (n > 2 ? 0.8 : 0)), mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend;
      const c = STATUS[e.status][0], dash = e.status === 'relay' ? '5 4' : e.status === 'unconfirmed' ? '2 4' : '';
      return `<g class="bn-arc" data-de="${e.i}"><path d="M${sx},${sy} Q${mx},${my} ${ex},${ey}" stroke="transparent" stroke-width="14" fill="none"/><path class="bn-arcp" d="M${sx},${sy} Q${mx},${my} ${ex},${ey}" stroke="${c}" stroke-width="2.2" fill="none" ${dash ? `stroke-dasharray="${dash}"` : ''} marker-end="url(#bn-ar-${e.status})"/>
        <text x="${(sx + 2 * mx + ex) / 4}" y="${(sy + 2 * my + ey) / 4 - 3}" class="bn-arct">${esc(e.best ? e.best.tract.replace(/_[LR]$/, '').replace(/_/g, ' ') : '')}</text></g>`;
    }).join('');
    const nodes = ids.map((id) => { const n = NODES[id], [x, y] = P[id], words = n.label.replace(/\s*\(.*\)$/, '').split(/[\s:,]+/), lines = []; let cur = '';
      for (const w of words) { if ((cur + ' ' + w).trim().length > 16 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } lines.push(cur);
      const below = y >= cy - 4, ty = below ? y + 25 : y - 18 - 11 * (lines.slice(0, 2).length - 1);
      return `<g class="bn-node" data-dn="${id}"><circle cx="${x}" cy="${y}" r="13" fill="${n.col}" fill-opacity=".85" stroke="#fff" stroke-opacity=".6"/><text x="${x}" y="${ty}" class="bn-nt">${lines.slice(0, 2).map((l, k) => `<tspan x="${x}" dy="${k ? 11 : 0}">${esc(l)}</tspan>`).join('')}</text></g>`; }).join('');
    svg.innerHTML = `<defs>${defs}</defs>${N.loop ? `<text x="${cx}" y="${cy + 4}" class="bn-loopmark">⟳ loop</text>` : ''}${arcs}${nodes}`;
    svg.querySelectorAll('[data-de]').forEach((g) => (g.onclick = () => selEdge(+g.dataset.de)));
    svg.querySelectorAll('[data-dn]').forEach((g) => (g.onclick = () => selNode(g.dataset.dn)));
  }
  function def() {
    const q = V.net.def;
    $('.bn-def').innerHTML = `<h4><span class="sw" style="background:${V.net.colour}"></span>${esc(V.net.name)}</h4>${q ? `<blockquote>“${esc(q.quote)}”</blockquote><p class="fine muted">${esc(q.src)}${q.section ? ' · ' + esc(q.section) : ''} · ${esc(q.licence)}</p>` : ''}`;
  }

  // ---------------------------------------------------------------- selection cards
  function applyDim() {
    const s = V.sel;
    EDGES.forEach((e) => e.objs.forEach((o) => { const u = o.material.uniforms; u.dim.value = !s ? 1 : (s.e === e.i || (s.n && (e.from === s.n || e.to === s.n))) ? 1.25 : 0.16; u.flow.value = V.flow ? 1 : 0; u.faint.value = V.faint ? 0.05 : 0; }));
    Object.values(NODES).forEach((n) => { const on = !s || s.n === n.id || (s.e != null && (EDGES[s.e].from === n.id || EDGES[s.e].to === n.id)); n.mat.opacity = on ? 0.66 : 0.12; n.mat.emissiveIntensity = s && on ? 0.45 : 0.22; });
    el.querySelectorAll('[data-de]').forEach((g) => g.classList.toggle('on', s?.e === +g.dataset.de));
    el.querySelectorAll('[data-dn]').forEach((g) => g.classList.toggle('on', s?.n === g.dataset.dn));
  }
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  function selEdge(i) {
    const e = EDGES[i]; V.sel = { e: i }; applyDim();
    const A = NODES[e.from], B = NODES[e.to], [sc, st] = STATUS[e.status], b = e.best, ends = b ? D.tract_ends[b.tract] : null;
    const [c1, c2] = e.check ? [NODES[e.check[0]].label, NODES[e.check[1]].label] : [A.label, B.label];
    $('.bn-card').innerHTML = `<h4>${esc(e.label)}</h4><p class="bn-route"><span style="color:${A.col}">${esc(A.label)}</span> → <span style="color:${B.col}">${esc(B.label)}</span></p>
      <p><span class="bn-badge" style="--c:${sc}">${st}</span></p>
      ${b ? `<p><b>${b.support} of ${b.of}</b> streamlines of <b>${esc(D.tract_names[b.tract] || b.tract)}</b> have one end in ${esc(c1)} and the other in ${esc(c2)}${e.check ? ' (this atlas bundle runs on past the middle station, so its two ends are checked)' : ''}. ${b.touch} of ${b.of} reach at least one of them.</p>
        <p class="fine"><b>Where this tract's fibres end</b> (computed, ${b.of * 2} ends): ${ends.top.slice(0, 6).map(([k, v]) => `${esc(nameOf(k))} ${pct(v)}`).join(' · ')}${ends.unlabelled > 0.001 ? ` · no area within 7 mm ${pct(ends.unlabelled)}` : ''}</p>
        ${e.tried.length > 1 ? `<p class="fine muted">Candidates checked: ${e.tried.map((t) => `${esc(t.tract)} ${t.support}/${t.of}`).join(' · ')} (the highest is drawn).</p>` : ''}` : ''}
      ${e.relay ? `<p class="fine">${esc(e.relay)}</p>` : ''}
      ${e.quote ? `<blockquote>“${esc(e.quote.quote)}”</blockquote><p class="fine muted">${esc(e.quote.src)}${e.quote.section ? ' · ' + esc(e.quote.section) : ''} · ${esc(e.quote.licence)}</p>` : '<p class="fine muted">No sentence about this bundle in the local open library; the tract is named and drawn from HCP1065.</p>'}`;
  }
  function selNode(id) {
    const n = NODES[id]; V.sel = { n: id }; applyDim();
    const q = n.quote || byKey[n.keys[0]]?.quote, vol = n.keys.reduce((a, k) => a + (byKey[k]?.volume_ml || 0), 0);
    const links = EDGES.filter((e) => e.from === id || e.to === id);
    $('.bn-card').innerHTML = `<h4><span class="sw" style="background:${n.col}"></span>${esc(n.label)}</h4>
      <p class="fine">${n.keys.map((k) => esc(nameOf(k))).join(' · ')} <span class="muted">(${vol.toFixed(1)} ml in total, from the label volumes)</span></p>
      ${n.approx ? `<p class="fine bn-approx">${esc(n.approx)}</p>` : ''}
      ${q ? `<blockquote>“${esc(q.quote || q.q)}”</blockquote><p class="fine muted">${esc(q.src)}${(q.section || q.sec) ? ' · ' + esc(q.section || q.sec) : ''} · ${esc(q.licence || q.lic)}</p>` : ''}
      <p class="fine"><b>Links here:</b> ${links.map((e) => `<a href="#" data-le="${e.i}">${esc(e.label)}</a> <span style="color:${STATUS[e.status][0]}">●</span>`).join(' · ')}</p>`;
    $('.bn-card').querySelectorAll('[data-le]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); selEdge(+a.dataset.le); }));
  }

  // ---------------------------------------------------------------- tour: step around the loop, one link at a time
  function stopTour() { if (V.tour) { clearInterval(V.tour); V.tour = 0; $('#bn-tour').textContent = '▶ Follow the loop'; } }
  $('#bn-tour').onclick = () => {
    if (V.tour) return stopTour();
    let k = 0; const order = EDGES.map((e) => e.i);
    const step = () => { selEdge(order[k % order.length]); k++; };
    step(); V.tour = setInterval(step, 3200); $('#bn-tour').textContent = '⏸ Stop';
  };

  // ---------------------------------------------------------------- controls
  const pick = (id) => {
    stopTour(); V.net = D.networks.find((n) => n.id === id) || D.networks[0]; V.sel = null;
    el.querySelectorAll('[data-net]').forEach((b) => b.classList.toggle('on', b.dataset.net === V.net.id));
    $('.bn-card').innerHTML = '<p class="fine muted">Click a link or an area in the diagram, a label in the 3D view, or an area in 3D.</p>';
    build();
    try { history.replaceState(null, '', `#brain/net-${V.net.id}`); } catch { /* ignore */ }
  };
  el.querySelectorAll('[data-net]').forEach((b) => (b.onclick = () => pick(b.dataset.net)));
  el.querySelectorAll('[data-side]').forEach((b) => (b.onclick = () => { V.side = b.dataset.side; el.querySelectorAll('[data-side]').forEach((x) => x.classList.toggle('on', x === b)); build(); }));
  $('#bn-flow').onchange = (e) => { V.flow = e.target.checked; applyDim(); };
  $('#bn-faint').onchange = (e) => { V.faint = e.target.checked; applyDim(); };
  $('#bn-glass').oninput = (e) => { V.glass = +e.target.value / 100; glassMat.uniforms.op.value = V.glass; glass.visible = V.glass > 0; };
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2(); let down = null;
  cv.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  cv.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = cv.getBoundingClientRect(); mp.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mp, cam);
    const hit = ray.intersectObjects(nodeG.children, false)[0]; if (hit) selNode(hit.object.userData.node);
  });

  const hm = location.hash.match(/^#brain\/net-([a-z]+)/);
  pick(hm ? hm[1] : 'papez');
  ren.setAnimationLoop(() => {
    if (!el.isConnected || el.offsetParent === null) return; // pane hidden: no work
    const t = (performance.now() - V.t0) / 1000;
    lineG.children.forEach((l) => { l.material.uniforms.t.value = t; });
    oc.update(); ren.render(scene, cam); placeTags();
  });
  window.__brainNet = { V, D, NODES: () => NODES, EDGES: () => EDGES, pick, selEdge, selNode, cam, oc };
}
