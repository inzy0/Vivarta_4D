// Brain map → "Feel & move: what lights up".
// Pick a feeling (fear, reward, stress …) or a kind of movement (plan, start, balance, fine finger work …) and the
// brain areas the quoted sources tie to it glow and pulse on the 3D model, with the sentence shown for each area.
// Data: /rt/brain/glow.json (tools/brain_glow_build.py; every link backed by one StatPearls sentence, unchanged).
// Live mode: with Hands-free on (gesture.js), your hand actions pick the movement state — an illustration of what
// the sources say, never a reading of anyone's brain.

import * as THREE from 'three';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAL = { feeling: ['#ff5d8f', '#ffb703', '#ff8fab', '#f78c6b', '#ffd166'], movement: ['#4cc9f0', '#06d6a0', '#80ffdb', '#b388ff', '#90e0ef'] };
const LIVE_MAP = { move: 'start', fine: 'fine', grab: 'start', scroll: 'start', two: 'fine' };

let G = null;
const HALO_V = 'uniform float thick; void main() { vec3 p = position + normal * thick; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }';
const HALO_F = 'uniform vec3 color; uniform float alpha; void main() { gl_FragColor = vec4(color, alpha); }';
function addHalo(m, col) {
  if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
  const r = m.geometry.boundingSphere?.radius || 0.01;
  const mat = new THREE.ShaderMaterial({ vertexShader: HALO_V, fragmentShader: HALO_F, uniforms: { color: { value: col.clone() }, alpha: { value: 0.3 }, thick: { value: Math.min(0.004, Math.max(0.0012, r * 0.12)) } },
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
  const h = new THREE.Mesh(m.geometry, mat); h.userData.halo = true; h.raycast = () => {}; m.add(h); return h;
}

export async function glowPanel(B, hooks) {
  const el = $('#br-glow'); if (!el) return;
  let D; try { D = await (await fetch('/Vivarta_4D/rt/brain/glow.json')).json(); } catch { el.innerHTML = '<p class="muted">Feel &amp; move data not found.</p>'; return; }
  G = { B, D, hooks, state: null, tour: 0, live: false, liveT: 0, halos: [] };
  B.glow = new Map();
  B.glowTick = (t) => { // pulse: called from the render loop
    if (!B.glow.size) return;
    const k = 0.55 + 0.45 * Math.sin(t * 0.004);
    B.glow.forEach((c, m) => { m.material.emissive.copy(c); m.material.emissiveIntensity = 0.35 + 0.9 * k; });
    G.halos.forEach((h) => { h.material.uniforms.alpha.value = 0.12 + 0.38 * k; });
  };
  const btns = (grp) => D.states.filter((s) => s.group === grp).map((s) => `<button class="gl-chip" data-gl="${s.id}">${s.icon} ${esc(s.label)}</button>`).join('');
  el.innerHTML = `<p class="fine">Pick a feeling or a movement: the areas the sources tie to it <b>glow</b> on the model, each with the sentence that says so. ${esc(D.note)}</p>
    <h4 class="gl-h">Feelings</h4><div class="gl-row">${btns('feeling')}</div>
    <h4 class="gl-h">Movements</h4><div class="gl-row">${btns('movement')}</div>
    <div class="gl-tools">
      <button id="gl-tour" class="ghost-btn">▶ Play all</button>
      <button id="gl-clear" class="ghost-btn">Clear</button>
      <label title="Needs Hands-free on (✋ in the header)"><input type="checkbox" id="gl-live"> Live from my hand movements</label>
    </div>
    <div id="gl-live-note" class="fine muted" hidden></div>
    <div id="gl-cards"></div>
    <p class="fine muted">${esc(D.sources)}</p>`;
  el.querySelectorAll('[data-gl]').forEach((b) => (b.onclick = () => { stopTour(); show(b.dataset.gl); }));
  $('#gl-clear').onclick = () => { stopTour(); show(null); };
  $('#gl-tour').onclick = () => (G.tour ? stopTour() : startTour());
  $('#gl-live').onchange = (e) => {
    G.live = e.target.checked; stopTour();
    const n = $('#gl-live-note'); n.hidden = !G.live;
    n.innerHTML = G.live ? 'Move your hand with Hands-free on: moving lights <b>Start a voluntary movement</b>; a click shape (✌ or pinch) lights <b>Fine hand &amp; finger movement</b>. This shows what the quoted sources say about those movements; it does not read your brain.' : '';
    if (G.live && !document.querySelector('#gx-open.active')) n.innerHTML += ' <b>Turn on ✋ Hands-free first.</b>';
  };
  addEventListener('gx:gesture', (e) => {
    if (!G.live || document.querySelector('#mode-brain')?.hidden) return;
    const id = LIVE_MAP[e.detail?.kind]; if (!id) return;
    G.liveT = performance.now();
    if (G.state !== id) show(id, { fly: false });
  });
  setInterval(() => { if (G.live && G.state && performance.now() - G.liveT > 2500) show(null); }, 800);
  // a stage tag so the lit state is named on the 3D view too
  const hm = location.hash.match(/^#brain\/feel-([a-z]+)/); if (hm) setTimeout(() => show(hm[1]), 400); // deep link #brain/feel-<state>
  const stage = $('#brain-canvas')?.parentElement; if (stage && !$('#gl-tag')) { const t = document.createElement('div'); t.id = 'gl-tag'; t.hidden = true; stage.appendChild(t); }
}

function startTour() {
  const ids = G.D.states.map((s) => s.id); let i = 0;
  const step = () => { show(ids[i % ids.length]); i++; };
  step(); G.tour = setInterval(step, 6000); $('#gl-tour').textContent = '⏸ Stop tour';
}
function stopTour() { if (G?.tour) { clearInterval(G.tour); G.tour = 0; $('#gl-tour').textContent = '▶ Play all'; } }

function meshesFor(show) {
  const rx = show.map((r) => new RegExp(r, 'i'));
  return G.B.meshes.filter((m) => m.userData.kind === 'brain' && m.userData.part?.name && rx.some((r) => r.test(m.userData.part.name)));
}

export function show(id, opt = {}) {
  const { B, D, hooks } = G;
  B.glow.forEach((c, m) => { m.material.emissiveIntensity = 0; });
  B.glow.clear();
  G.halos.forEach((h) => { h.parent?.remove(h); h.material.dispose(); }); G.halos = [];
  document.querySelectorAll('[data-gl]').forEach((b) => b.classList.toggle('on', b.dataset.gl === id));
  const tag = $('#gl-tag');
  G.state = id;
  if (B.spinalG) { // the spinal-segment schematic (bands + roots) is not a brain mesh: hide it while a state glows, restore after
    if (id && G.spWas == null) G.spWas = B.spinalG.visible;
    B.spinalG.visible = id ? false : (G.spWas ?? B.spinalG.visible);
    if (!id) G.spWas = null;
  }
  if (!G.live && !G.tour) try { history.replaceState(null, '', id ? `#brain/feel-${id}` : '#brain'); } catch { /* ignore */ }
  if (!id) { $('#gl-cards').innerHTML = ''; if (tag) tag.hidden = true; hooks.apply(); return; }
  const s = D.states.find((x) => x.id === id); if (!s) return;
  const pal = PAL[s.group] || PAL.feeling, box = new THREE.Box3(); let found = 0;
  const cards = s.links.map((l, i) => {
    const col = new THREE.Color(pal[i % pal.length]), ms = meshesFor(l.show);
    ms.forEach((m) => { if (!B.glow.has(m)) { B.glow.set(m, col); G.halos.push(addHalo(m, col)); } box.expandByObject(m); }); found += ms.length;
    return `<div class="gl-card" data-li="${i}"><div class="gl-ch"><span class="sw" style="background:${pal[i % pal.length]}"></span><b>${esc(l.area)}</b> <small>${ms.length ? `${ms.length} structure${ms.length > 1 ? 's' : ''} lit` : 'not in this model'}</small></div>
      <blockquote>“${esc(l.quote)}”</blockquote><p class="fine muted">${esc(l.src)}${l.section ? ` · ${esc(l.section)}` : ''} · ${esc(l.licence)}</p>${l.approx ? `<p class="fine gl-approx">Shown approximately: ${esc(l.approx)}</p>` : ''}</div>`;
  }).join('');
  $('#gl-cards').innerHTML = `<h4 class="gl-h">${s.icon} ${esc(s.label)}</h4>${cards}`;
  $('#gl-cards').querySelectorAll('[data-li]').forEach((c) => (c.onclick = () => { // fly to one area
    const ms = meshesFor(s.links[+c.dataset.li].show); if (!ms.length) return; const b = new THREE.Box3(); ms.forEach((m) => b.expandByObject(m));
    B.pc.flyTo(b.getCenter(new THREE.Vector3()), Math.max(0.08, b.getSize(new THREE.Vector3()).length() * 2.4));
  }));
  if (tag) { tag.hidden = false; tag.innerHTML = `${s.icon} ${esc(s.label)}<small>${s.links.length} area${s.links.length > 1 ? 's' : ''} · quoted sources · not a brain reading</small>`; }
  hooks.prepare(); hooks.apply();
  if (found && opt.fly !== false) {
    const brain = new THREE.Box3(); B.meshes.filter((m) => m.userData.kind === 'brain' && m.userData.group !== 'Cortical networks (Yeo 2011)').forEach((m) => brain.expandByObject(m));
    const dist = Math.max(box.getSize(new THREE.Vector3()).length() * 2.6, brain.getSize(new THREE.Vector3()).length() * 1.15);
    B.pc.flyTo(box.getCenter(new THREE.Vector3()), dist);
  }
}
