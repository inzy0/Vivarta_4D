// Brain map -> comments in 3D / 4D space. Pin a comment anywhere on the 3D brain or inside it (click a structure, or
// one of the MRI slices that cut through the 3D view): the point is kept in MNI millimetres and the areas it sits in
// are read from the label volumes at that point (CerebrA structure, CIT168 deep nucleus, Yeo 2011 network). Comments
// add up per area (count badges in 3D, a list per area). Two comments can be linked; a link between two areas shows the
// real fibres of the HCP1065 atlas that join them (streamlines with one end in each area, the same rule as the
// Networks & loops view) or says that none of the drawn fibres does. Each comment also has a time step and the view it
// was written from: Play walks through them in time order, and the time slider shows them as they accumulate.
// Comments stay in this browser (localStorage); export / import as JSON. Nothing is sent anywhere.
import * as THREE from 'three';

const KEY = 'mx-brain-pins';
const COLS = ['#ffd166', '#ff6b9a', '#4cc9f0', '#06d6a0', '#c77dff', '#ff8f4c', '#e9f2ff'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const load = () => { try { return Object.assign({ pins: [], links: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return { pins: [], links: [] }; } };

export function attachPins(C) {
  // C: { wrap, cv, scene, cam, oc, meshes, planes, S, V, O, grid, select, frame, side (panel element), sideTab }
  const { wrap, cv, scene, cam, oc, S, V, O } = C, [nx, ny, nz] = C.grid;
  const D = load(); let mode = null, linkFrom = null, tShow = Infinity, play = null, fib = null, NET = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch { /* full */ } };
  const name = (k) => { const s = S.byKey[k]; return s ? `${s.name} (${s.side}${s.atlas === 'cit' ? ', CIT168' : ''})` : '—'; };

  // ---------- areas at a point (MNI mm): structure / deep nucleus / network; nearest label within 4 mm, else 7 mm
  const OFF = []; for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) for (let c = -7; c <= 7; c++) if (a * a + b * b + c * c <= 49) OFF.push([a, b, c, a * a + b * b + c * c]);
  OFF.sort((p, q) => p[3] - q[3]);
  const vi = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k));
  function areasAt(p) {
    const i0 = Math.round(p[0] - O[0]), j0 = Math.round(p[1] - O[1]), k0 = Math.round(p[2] - O[2]);
    const at = (vol, atlas) => { for (const [a, b, c, d2] of OFF) { const q = vi(i0 + a, j0 + b, k0 + c); if (q < 0) continue; const v = vol[q]; const s = v && S.byLabel[atlas][v]; if (s) return { key: s.key, mm: Math.sqrt(d2) }; } return null; };
    const q0 = vi(i0, j0, k0), y = q0 >= 0 ? V.yeo[q0] : 0;
    const cer = at(V.cer, 'cerebra'), cit = (() => { const q = q0 >= 0 ? V.cit[q0] : 0; const s = q && S.byLabel.cit[q]; return s ? { key: s.key, mm: 0 } : null; })();
    return { cer, cit, net: y ? S.networks[y - 1]?.name : null, area: (cit || cer)?.key || null };
  }

  // ---------- 3D objects: pins, links, area badges
  const G = new THREE.Group(); G.renderOrder = 10; scene.add(G);
  const pinGeo = new THREE.SphereGeometry(2.2, 18, 12);
  const overlay = document.createElement('div'); overlay.className = 'bp-ov'; wrap.appendChild(overlay);
  const bar = document.createElement('div'); bar.className = 'bp-bar';
  bar.innerHTML = `<button data-bm="pin" title="Click the brain or an MRI slice to pin a comment">📌 Comment</button><button data-bm="play" title="Walk through the comments in time order">▶ Play</button>
    <label class="bp-t" title="Time: show comments up to this step">t <input type="range" min="0" max="0" value="0" data-bt></label><span class="bp-hint" hidden></span>`;
  wrap.appendChild(bar);
  const hint = bar.querySelector('.bp-hint'), tIn = bar.querySelector('[data-bt]');
  const cap = document.createElement('div'); cap.className = 'bp-cap'; cap.hidden = true; wrap.appendChild(cap);
  const ed = document.createElement('div'); ed.className = 'bp-ed'; ed.hidden = true; wrap.appendChild(ed);
  let objs = [];
  function rebuild() {
    objs.forEach((o) => { G.remove(o); o.geometry?.dispose?.(); }); objs = [];
    const vis = D.pins.filter((p) => p.t <= tShow);
    for (const p of vis) { const m = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: p.col, depthTest: false, transparent: true, opacity: 0.95 })); m.position.fromArray(p.p); m.userData.pin = p.id; m.renderOrder = 11; G.add(m); objs.push(m); }
    for (const L of D.links) {
      const a = D.pins.find((p) => p.id === L.a), b = D.pins.find((p) => p.id === L.b); if (!a || !b || a.t > tShow || b.t > tShow) continue;
      const A = new THREE.Vector3().fromArray(a.p), B = new THREE.Vector3().fromArray(b.p), mid = A.clone().add(B).multiplyScalar(0.5), up = mid.clone().sub(new THREE.Vector3(0, -18, 10)).normalize().multiplyScalar(A.distanceTo(B) * 0.25 + 6);
      const pts = new THREE.QuadraticBezierCurve3(A, mid.add(up), B).getPoints(40);
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: L.n ? '#c9a5ff' : '#9fb0c4', dashSize: 3, gapSize: 2, depthTest: false, transparent: true, opacity: 0.9 }));
      ln.computeLineDistances(); ln.renderOrder = 10; G.add(ln); objs.push(ln);
      if (L.show && L.lines?.length && fib) { const f = fibres(L); if (f) { G.add(f); objs.push(f); } }
    }
    renderSide();
  }
  // HTML labels for pins and per-area count badges: elements made when the set changes, moved every frame
  const v3 = new THREE.Vector3(); let sig = '', els = [];
  function place() {
    if (!cv.offsetParent) return;
    const r = cv.getBoundingClientRect(), vis = D.pins.filter((p) => p.t <= tShow);
    const byArea = {}; vis.forEach((p) => { if (p.area) (byArea[p.area] ||= []).push(p); });
    const items = [...vis.map((p) => ({ kind: 'pin', p, at: p.p })), ...Object.entries(byArea).filter(([k]) => S.byKey[k]).map(([k, ps]) => ({ kind: 'area', k, n: ps.length, at: S.byKey[k].centre_mni }))];
    const s2 = items.map((it) => (it.kind === 'pin' ? `${it.p.id}:${it.p.text}:${it.p.col}` : `${it.k}:${it.n}`)).join('|');
    if (s2 !== sig) {
      sig = s2;
      overlay.innerHTML = items.map((it) => (it.kind === 'pin'
        ? `<span class="bp-lb" data-pid="${it.p.id}" style="--c:${it.p.col}"><b>${D.pins.indexOf(it.p) + 1}</b>${esc(it.p.text.slice(0, 38))}${it.p.text.length > 38 ? '…' : ''}</span>`
        : `<span class="bp-badge" data-area="${it.k}" style="--c:${S.byKey[it.k].colour}" title="${esc(name(it.k))}: ${it.n} comment${it.n > 1 ? 's' : ''}">${it.n}</span>`)).join('');
      els = [...overlay.children];
    }
    items.forEach((it, i) => { const el = els[i]; if (!el) return; v3.fromArray(it.at).project(cam); if (v3.z > 1) { el.style.display = 'none'; return; } el.style.display = '';
      const x = ((v3.x + 1) / 2) * r.width, y = ((1 - v3.y) / 2) * r.height; el.style.transform = it.kind === 'pin' ? `translate(${x + 8}px,${y - 10}px)` : `translate(${x - 11}px,${y - 11}px)`; });
  }
  overlay.addEventListener('click', (e) => { const b = e.target.closest('[data-area]'); if (b) { C.select([b.dataset.area]); C.sideTab('pins'); openArea(b.dataset.area); } const l = e.target.closest('[data-pid]'); if (l) flyTo(D.pins.find((p) => p.id === l.dataset.pid)); });

  // ---------- picking: structures and MRI slices (to pin inside the brain)
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2();
  function hit(e) {
    const b = cv.getBoundingClientRect(); mp.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mp, cam);
    const pinHit = ray.intersectObjects(objs.filter((o) => o.userData.pin), false)[0]; if (pinHit) return { pin: pinHit.object.userData.pin };
    const tg = [...Object.values(C.meshes).filter((m) => m.visible && m.material.opacity > 0.3), ...Object.values(C.planes).map((P) => P.mesh).filter((m) => m?.visible)];
    const h = ray.intersectObjects(tg, false)[0]; return h ? { p: h.point.toArray().map((x) => Math.round(x * 10) / 10), onSlice: !h.object.userData.key } : null;
  }
  let down = null;
  cv.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]), true);
  cv.addEventListener('pointerup', (e) => {
    if (!mode || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    e.stopImmediatePropagation();
    const h = hit(e); if (!h) return;
    if (mode === 'link') { if (h.pin && h.pin !== linkFrom) finishLink(h.pin); return; }
    if (h.pin) { flyTo(D.pins.find((p) => p.id === h.pin)); return; }
    editor({ p: h.p, onSlice: h.onSlice }, e);
  }, true);

  function editor(draft, e) {
    const A = areasAt(draft.p), b = cv.getBoundingClientRect();
    const nextT = D.pins.length ? Math.max(...D.pins.map((p) => p.t)) + 1 : 1;
    ed.hidden = false; ed.style.left = Math.min(b.width - 300, e.clientX - b.left + 14) + 'px'; ed.style.top = Math.min(b.height - 250, Math.max(8, e.clientY - b.top - 20)) + 'px';
    ed.innerHTML = `<div class="bp-where"><b>${A.area ? esc(name(A.area)) : 'No labelled area here'}</b>${A.cer && A.cer.mm ? ` <small>nearest label ${A.cer.mm.toFixed(1)} mm away</small>` : ''}
        ${A.cit && A.cer ? `<br><small>inside the deep nucleus; cortex/grey-matter label: ${esc(name(A.cer.key))}</small>` : ''}${A.net ? `<br><small>network: ${esc(A.net)} (Yeo 2011)</small>` : ''}
        <br><small class="muted">MNI ${draft.p.map((x) => x.toFixed(1)).join(', ')} mm${draft.onSlice ? ' · on the MRI slice (inside the brain)' : ' · on the surface'}</small></div>
      <textarea rows="3" placeholder="Your comment for this spot…"></textarea>
      <div class="bp-row">${COLS.map((c, i) => `<button class="bp-sw ${i ? '' : 'on'}" data-c="${c}" style="background:${c}"></button>`).join('')}<label>time step <input type="number" min="1" value="${nextT}" data-t></label></div>
      <div class="bp-row"><button class="primary small" data-ok>Pin</button><button class="ghost-btn" data-x>Cancel</button></div>`;
    let col = COLS[0]; ed.querySelectorAll('[data-c]').forEach((s) => (s.onclick = () => { col = s.dataset.c; ed.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === s)); }));
    const ta = ed.querySelector('textarea'); ta.focus();
    ed.querySelector('[data-x]').onclick = () => (ed.hidden = true);
    ed.querySelector('[data-ok]').onclick = () => {
      const text = ta.value.trim(); if (!text) { ta.focus(); return; }
      D.pins.push({ id: Math.random().toString(36).slice(2, 9), p: draft.p, text, col, t: Math.max(1, +ed.querySelector('[data-t]').value || nextT), area: A.area, cer: A.cer?.key || null, cit: A.cit?.key || null, net: A.net, onSlice: !!draft.onSlice,
        cam: { p: cam.position.toArray(), t: oc.target.toArray() }, created: new Date().toISOString() });
      save(); ed.hidden = true; syncT(); rebuild();
    };
  }

  // ---------- links between comments: real fibres between their areas (HCP1065 streamline ends)
  async function evidence() {
    if (!NET) NET = await fetch('/meridian-4D/rt/brain/studio/net.json').then((r) => r.json());
    return NET;
  }
  async function linkInfo(a, b) {
    const N = await evidence(); if (!N.line_ends || !a.area || !b.area) return { n: 0, by: [], note: !a.area || !b.area ? 'One of the comments is not in a labelled area.' : 'Fibre data not built.' };
    if (a.area === b.area) return { n: 0, by: [], same: true };
    const ia = N.line_keys.indexOf(a.area), ib = N.line_keys.indexOf(b.area), by = [], lines = [];
    for (const [tid, E] of Object.entries(N.line_ends)) {
      let n = 0; for (let i = 0; i < E.length; i += 2) { const x = E[i], y = E[i + 1]; if ((x === ia && y === ib) || (x === ib && y === ia)) { n++; lines.push([tid, i / 2, x === ib]); } }
      if (n) by.push({ tid, name: N.all_tract_names?.[tid] || N.tract_names?.[tid] || tid, n, of: E.length / 2 });
    }
    by.sort((p, q) => q.n - p.n);
    return { n: by.reduce((s, x) => s + x.n, 0), by, lines };
  }
  async function finishLink(bId) {
    const a = D.pins.find((p) => p.id === linkFrom), b = D.pins.find((p) => p.id === bId); setMode(null);
    if (!a || !b || D.links.some((L) => (L.a === a.id && L.b === b.id) || (L.a === b.id && L.b === a.id))) return;
    const I = await linkInfo(a, b);
    D.links.push({ a: a.id, b: b.id, n: I.n, by: I.by.slice(0, 6), same: !!I.same, lines: I.lines?.slice(0, 400) || [], show: I.n > 0 });
    save(); rebuild(); if (I.n) { await loadFibres(); rebuild(); }
  }
  async function loadFibres() {
    if (fib) return; const [TJ, bin] = await Promise.all([fetch('/meridian-4D/rt/brain/tracts.json').then((r) => r.json()), fetch('/meridian-4D/rt/brain/tracts.bin').then((r) => r.arrayBuffer())]);
    fib = { TR: Object.fromEntries(TJ.tracts.map((t) => [t.id, t])), NP: TJ.n_pts, bin };
  }
  function fibres(L) {
    const pos = []; for (const [tid, li] of L.lines) { const t = fib.TR[tid]; if (!t) continue; const a = new Int16Array(fib.bin, t.offset + li * fib.NP * 6, fib.NP * 3);
      for (let j = 0; j < fib.NP - 1; j++) pos.push(a[3 * j] / 10, a[3 * j + 1] / 10, a[3 * j + 2] / 10, a[3 * j + 3] / 10, a[3 * j + 4] / 10, a[3 * j + 5] / 10); }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#c9a5ff', transparent: true, opacity: 0.55, depthTest: false })); m.renderOrder = 9; return m;
  }

  // ---------- 4D: time steps, play, slider
  function syncT() { const mx = D.pins.length ? Math.max(...D.pins.map((p) => p.t)) : 0; tIn.max = mx; if (tShow === Infinity || tShow > mx) tIn.value = mx; }
  tIn.oninput = () => { tShow = +tIn.value >= +tIn.max ? Infinity : +tIn.value; rebuild(); };
  function flyTo(p, ms = 900) {
    if (!p) return; const p0 = cam.position.clone(), t0 = oc.target.clone(), p1 = new THREE.Vector3().fromArray(p.cam?.p || cam.position.toArray()), t1 = new THREE.Vector3().fromArray(p.p);
    if (!p.cam) p1.copy(t1.clone().add(cam.position.clone().sub(oc.target).normalize().multiplyScalar(160)));
    const st = performance.now(); (function step() { const k = Math.min(1, (performance.now() - st) / ms), e = k * k * (3 - 2 * k); cam.position.lerpVectors(p0, p1, e); oc.target.lerpVectors(t0, t1, e); if (k < 1) requestAnimationFrame(step); })();
    cap.hidden = false; cap.innerHTML = `<b style="color:${p.col}">${D.pins.indexOf(p) + 1} · t ${p.t}</b> ${esc(p.text)}<small>${esc(name(p.area))}${p.net ? ` · ${esc(p.net)}` : ''}</small>`;
    if (p.area) C.select([p.area]);
  }
  function playTour() {
    if (play) { clearTimeout(play); play = null; bar.querySelector('[data-bm=play]').textContent = '▶ Play'; return; }
    const seq = [...D.pins].sort((a, b) => a.t - b.t || a.created.localeCompare(b.created)); if (!seq.length) return;
    let i = 0; bar.querySelector('[data-bm=play]').textContent = '■ Stop';
    const next = () => { if (i >= seq.length) { play = null; bar.querySelector('[data-bm=play]').textContent = '▶ Play'; tShow = Infinity; syncT(); rebuild(); return; }
      const p = seq[i++]; tShow = p.t; tIn.value = p.t; rebuild(); flyTo(p, 1100); play = setTimeout(next, 3200); };
    next();
  }

  // ---------- side panel: by area, all comments, links, export / import
  const panel = C.side;
  let openA = null;
  function openArea(k) { openA = k; renderSide(); }
  function renderSide() {
    const by = {}; D.pins.forEach((p) => (by[p.area || '—'] ||= []).push(p));
    const areas = Object.entries(by).sort((a, b) => b[1].length - a[1].length);
    const nets = {}; D.pins.forEach((p) => { if (p.net) nets[p.net] = (nets[p.net] || 0) + 1; });
    const row = (p) => `<li style="--c:${p.col}"><b>${D.pins.indexOf(p) + 1}</b> <span>${esc(p.text)}</span><small>t ${p.t} · MNI ${p.p.map((x) => Math.round(x)).join(', ')}${p.onSlice ? ' · inside' : ''}</small>
      <span class="bp-acts"><button data-fly="${p.id}">Go</button><button data-link="${p.id}">Link</button><button data-del="${p.id}">✕</button></span></li>`;
    panel.innerHTML = `<p class="fine muted">Turn on <b>📌 Comment</b> above the 3D view, then click the brain or an MRI slice (to pin inside it). Each comment is tagged with the areas at that point from the label volumes. Kept in this browser only.</p>
      <div class="bp-tools"><button class="ghost-btn" data-exp>Export</button><label class="ghost-btn">Import<input type="file" accept=".json" data-imp hidden></label>${D.pins.length ? '<button class="ghost-btn" data-clr>Clear all</button>' : ''}</div>
      ${D.pins.length ? `<h4>By area <small class="muted">${areas.length} area${areas.length > 1 ? 's' : ''}, ${D.pins.length} comment${D.pins.length > 1 ? 's' : ''}</small></h4>
        <ul class="bp-areas">${areas.map(([k, ps]) => `<li class="${openA === k ? 'on' : ''}"><button data-area="${k}" style="--c:${S.byKey[k]?.colour || '#777'}"><i></i>${esc(k === '—' ? 'No labelled area' : name(k))}<b>${ps.length}</b></button>${openA === k ? `<ul class="bp-list">${ps.sort((a, b) => a.t - b.t).map(row).join('')}</ul>` : ''}</li>`).join('')}</ul>
        ${Object.keys(nets).length ? `<p class="fine">By network (Yeo 2011): ${Object.entries(nets).map(([n, c]) => `${esc(n)} <b>${c}</b>`).join(' · ')}</p>` : ''}
        <h4>Links <small class="muted">${D.links.length}</small></h4>${D.links.length ? `<ul class="bp-links">${D.links.map((L, i) => { const a = D.pins.find((p) => p.id === L.a), b = D.pins.find((p) => p.id === L.b); if (!a || !b) return '';
          return `<li><b>${D.pins.indexOf(a) + 1} ↔ ${D.pins.indexOf(b) + 1}</b> ${esc(name(a.area))} ↔ ${esc(name(b.area))}<br><small>${L.same ? 'Same area.' : L.n ? `HCP1065 atlas: <b>${L.n}</b> drawn streamline${L.n > 1 ? 's have' : ' has'} one end in each area: ${L.by.map((x) => `${esc(x.name)} ${x.n}/${x.of}`).join('; ')}.` : 'No drawn streamline of the 64 HCP1065 tracts (300 drawn per tract) has one end in each area: this link is yours, not a fibre in this atlas.'}</small>
            <span class="bp-acts">${L.n ? `<button data-show="${i}">${L.show ? 'Hide fibres' : 'Show fibres'}</button>` : ''}<button data-unlink="${i}">✕</button></span></li>`; }).join('')}</ul>` : '<p class="fine muted">Press <b>Link</b> on a comment, then click another comment in 3D or here.</p>'}
        <h4>All comments in time order</h4><ul class="bp-list">${[...D.pins].sort((a, b) => a.t - b.t).map(row).join('')}</ul>` : '<p class="muted">No comments yet.</p>'}
      <p class="fine muted">Areas: CerebrA and CIT168 labels on MNI-ICBM2009c (nearest label within 4 mm, else 7 mm, as in Networks & loops); networks: Yeo 2011. Fibres: HCP1065 population tractography (Yeh 2022, CC BY-SA 4.0), the 300 streamlines drawn per tract.</p>`;
    panel.querySelectorAll('[data-area]').forEach((b) => (b.onclick = () => { const k = b.dataset.area; openA = openA === k ? null : k; if (S.byKey[k]) C.select([k]); renderSide(); }));
    panel.querySelectorAll('[data-fly]').forEach((b) => (b.onclick = () => flyTo(D.pins.find((p) => p.id === b.dataset.fly))));
    panel.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { D.pins = D.pins.filter((p) => p.id !== b.dataset.del); D.links = D.links.filter((L) => L.a !== b.dataset.del && L.b !== b.dataset.del); save(); syncT(); rebuild(); }));
    panel.querySelectorAll('[data-link]').forEach((b) => (b.onclick = () => { if (mode === 'link' && linkFrom && linkFrom !== b.dataset.link) return finishLink(b.dataset.link); linkFrom = b.dataset.link; setMode('link'); }));
    panel.querySelectorAll('[data-unlink]').forEach((b) => (b.onclick = () => { D.links.splice(+b.dataset.unlink, 1); save(); rebuild(); }));
    panel.querySelectorAll('[data-show]').forEach((b) => (b.onclick = async () => { const L = D.links[+b.dataset.show]; L.show = !L.show; save(); if (L.show) await loadFibres(); rebuild(); }));
    panel.querySelector('[data-exp]').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: 'application/json' })); a.download = 'brain-comments.json'; a.click(); };
    panel.querySelector('[data-imp]').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const x = JSON.parse(await f.text()); if (Array.isArray(x.pins)) { const ids = new Set(D.pins.map((p) => p.id)); D.pins.push(...x.pins.filter((p) => !ids.has(p.id) && Array.isArray(p.p))); D.links.push(...(x.links || [])); save(); syncT(); rebuild(); } } catch { /* not a comments file */ } };
    const clr = panel.querySelector('[data-clr]'); if (clr) clr.onclick = () => { if (!confirm('Delete all brain comments in this browser?')) return; D.pins = []; D.links = []; save(); syncT(); rebuild(); };
  }

  function setMode(m) {
    mode = m; bar.querySelector('[data-bm=pin]').classList.toggle('on', m === 'pin'); cv.style.cursor = m ? 'crosshair' : '';
    hint.hidden = !m; hint.textContent = m === 'pin' ? 'Click the brain or an MRI slice to pin a comment' : m === 'link' ? 'Click the comment to link to (in 3D or in the list)' : '';
    if (m !== 'link') linkFrom = null;
  }
  bar.querySelector('[data-bm=pin]').onclick = () => setMode(mode === 'pin' ? null : 'pin');
  bar.querySelector('[data-bm=play]').onclick = playTour;
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setMode(null); ed.hidden = true; cap.hidden = true; } });
  (function loop() { requestAnimationFrame(loop); place(); })();
  syncT(); if (D.links.some((L) => L.show)) loadFibres().then(rebuild); else rebuild();
  window.__brainPins = { D, areasAt, linkInfo, setMode, rebuild, flyTo, playTour, loadFibres, get fib() { return fib; }, editor: (p) => editor({ p }, { clientX: cv.getBoundingClientRect().left + 100, clientY: cv.getBoundingClientRect().top + 100 }) };
}
