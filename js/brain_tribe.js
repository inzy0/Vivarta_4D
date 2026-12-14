// Brain map -> "Predicted brain response (TRIBE v2)". Data: data/anatomy_lab/brain/tribe (tools/tribe_brain_build.py).
// TRIBE v2 (Meta FAIR, CC BY-NC 4.0) predicts the fMRI response of an "average" brain to video, sound and words, second by
// second, on the fsaverage5 cortical surface (20,484 points). Run on this machine with all three of its encoders (V-JEPA 2,
// w2v-BERT 2.0, Llama 3.2 3B + WhisperX word timing) for open-licence clips. MODEL PREDICTIONS, not anyone's measured brain.
// Surface + Destrieux labels: FreeSurfer fsaverage5 (FreeSurfer Software License). Networks: Yeo 2011 (CBIG, MIT).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const B = '/meridian-4D/rt/brain/tribe/';
const NETCOL = ['#781286', '#4682b4', '#00760e', '#c43afa', '#dcf8a4', '#e69422', '#cd3e4e']; // Yeo 2011 network colours (CBIG colour table)
const GROUPS = { speech: 'With speech', sound: 'Sound, no speech (video + sound)', text: 'Text only (words → Llama)', silent: 'Silent video (microscopy and embryology)' };
const destName = (s) => String(s || '').replace(/^G_and_S_/, 'gyrus and sulcus: ').replace(/^G_/, 'gyrus: ').replace(/^S_/, 'sulcus: ').replace(/^Lat_Fis/, 'lateral fissure').replace(/^Pole_/, 'pole: ').replace(/_/g, ' ');

async function bytes(url) { // .gz files are served as-is (no Content-Encoding) by GitHub Pages and the local server
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return buf;
}

export async function startTribe(host) {
  host.innerHTML = '<p class="muted">Loading predicted brain responses…</p>';
  let D; try { D = await (await fetch(B + 'clips.json')).json(); } catch { host.innerHTML = '<p class="muted">TRIBE v2 predictions are not built on this machine (tools/tribe_queue.py, tools/tribe_brain_build.py).</p>'; return; }
  const [meshBuf, atl] = await Promise.all([fetch(B + 'mesh.bin').then((r) => r.arrayBuffer()), bytes(B + 'atlas.bin').catch(() => null)]);
  const M = D.model, V = D.vertices, chk = M.fp16_check;
  const byGroup = Object.keys(GROUPS).map((g) => [g, D.clips.map((c, i) => [c, i]).filter(([c]) => c.group === g)]).filter(([, l]) => l.length);
  host.innerHTML = `<div class="card-h"><h2>Predicted brain response · TRIBE v2</h2></div>
  <p class="muted">${esc(M.maker)}'s <b>TRIBE v2</b> predicts how an average human cortex responds to what is seen, heard and said, second by second. It was run on this computer with its encoders: ${M.encoders.map((e) => `<b>${esc(e.input)}</b> ${esc(e.model)} (${esc(e.licence)}${e.note ? `; ${esc(e.note)}` : ''})`).join(', ')}. Each clip shows which inputs the model actually received. <b>These are model predictions, not measurements of any person's brain, and not a diagnosis.</b> The model's README: “${esc(D.readme_quote)}”</p>
  <div class="tb-grid">
    <div class="tb-side">
      <label class="muted">Clip (${D.clips.length}) <select id="tb-clip">${byGroup.map(([g, l]) => `<optgroup label="${esc(GROUPS[g])} · ${l.length}">${l.map(([c, i]) => `<option value="${i}">${esc(c.title.slice(0, 90))}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <div class="tb-inputs" id="tb-inputs"></div>
      <video id="tb-video" controls playsinline preload="metadata"></video>
      <div class="tb-text" id="tb-text" hidden></div>
      <div class="tb-row"><button class="ghost-btn" id="tb-play">▶ Play</button><input id="tb-sec-r" type="range" min="0" max="1" value="0" step="1" style="flex:1"><span class="muted"><b id="tb-sec">0</b> / <span id="tb-T"></span> s</span></div>
      <div class="tb-words" id="tb-words"></div>
      <p class="muted tb-credit" id="tb-credit"></p>
      <div class="tb-row"><label>Surface <select id="tb-surf"><option value="infl">inflated (see inside the folds)</option><option value="pial">pial (natural folds)</option></select></label>
        <label>View <select id="tb-view"><option value="lat">side (lateral)</option><option value="med">inside (medial)</option><option value="top">top</option><option value="back">back</option></select></label></div>
      <div class="tb-row"><label>Show values above <input id="tb-thr" type="range" min="0" max="90" value="30"> <span id="tb-thrv">30%</span></label>
        <label><input type="checkbox" id="tb-netcol"> Network colours</label></div>
      <div class="tb-row"><span class="tb-scale"><i></i></span><small class="muted">below average ← → above average predicted response</small></div>
    </div>
    <div class="tb-stage"><canvas id="tb-canvas"></canvas><div class="tb-tip" id="tb-tip" hidden></div></div>
  </div>
  <div class="tb-grid2">
    <div><h3 class="tb-h">Seven brain networks over time</h3><div id="tb-chart"></div><p class="muted"><small>Mean predicted response of each Yeo 2011 resting-state network (CBIG, MIT; networks found in 1,000 people, Yeo et al. J Neurophysiol 2011). Click the chart to jump to that second.</small></p></div>
    <div><h3 class="tb-h">Responding most at this second</h3><ol class="tb-top" id="tb-top"></ol><p class="muted"><small>Network parts with the highest mean predicted response. Hover the brain for the gyrus or sulcus (Destrieux atlas, FreeSurfer) under the pointer.</small></p></div>
  </div>
  <p class="muted"><small>Colour = predicted BOLD signal relative to the clip's own range (scaled to the 99.5th percentile of |value| for that clip and stored in ±31 steps, so colours compare within a clip, not between clips). Video and text encoders ran in half precision to fit an 8 GB GPU${chk ? `; checked against TRIBE's full-precision path on one clip: correlation ${chk.r.toFixed(7)}, largest difference ${chk.max_abs_diff.toPrecision(3)} (mean |value| ${chk.mean_abs.toPrecision(3)}), ${chk.display_steps_off_by_more_than_1} of ${chk.n.toLocaleString()} displayed values off by more than one colour step` : ''}. Model: <a href="${esc(M.card)}" target="_blank" rel="noopener">model card</a> · <a href="${esc(M.code)}" target="_blank" rel="noopener">code</a> · <a href="${esc(M.paper)}" target="_blank" rel="noopener">paper</a> · <a href="${esc(M.demo)}" target="_blank" rel="noopener">Meta's demo</a> · licence ${esc(M.licence)} (non-commercial). ${D.clips.some((c) => c.inputs.words_modelled) ? 'Built with Llama. ' : ''}Surface: FreeSurfer fsaverage5, <a href="${B}LICENSE-FreeSurfer.txt" target="_blank">licence</a>; networks <a href="${B}LICENSE-Yeo2011-CBIG.txt" target="_blank">licence</a>.</small></p>`;

  // ---- geometry: per hemisphere infl, pial (n*3 f32), faces (F*3 u16), sulc (n f32)
  let off = 0; const hemis = {};
  const f32 = (n) => { const a = new Float32Array(meshBuf.slice(off, off + n * 4)); off += n * 4; return a; };
  const u16 = (n) => { const a = new Uint16Array(meshBuf.slice(off, off + n * 2)); off += n * 2; return a; };
  for (const h of ['left', 'right']) { const { n, faces } = D.mesh[h]; hemis[h] = { n, infl: f32(n * 3), pial: f32(n * 3), faces: u16(faces * 3), sulc: f32(n) }; }
  const NL = hemis.left.n;

  const canvas = $('#tb-canvas', host), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  // fsaverage space: x = left->right, y = back->front, z = down->up. The camera always sits behind (-y) with z up;
  // views are made by turning the hemispheres, so OrbitControls keeps one fixed "up".
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 4000); cam.up.set(0, 0, 1); cam.position.set(0, -500, 0);
  const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1)); const dl = new THREE.DirectionalLight(0xffffff, 0.9); dl.position.set(0, 0, 1); cam.add(dl); scene.add(cam);
  const grp = new THREE.Group(); scene.add(grp);
  const objs = {};
  for (const h of ['left', 'right']) {
    const g = new THREE.BufferGeometry(), H = hemis[h];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(H.n * 3), 3)); g.setIndex(new THREE.BufferAttribute(H.faces, 1));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(H.n * 3), 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.userData.hemi = h; grp.add(m); objs[h] = m;
  }
  let surf = 'infl', clip = null, data = null, sec = 0, view = 'lat', tTimer = 0;
  const size3 = {};
  const layout = () => { // copy the chosen surface, centre each hemisphere on its own box, then turn/place it for the view
    for (const h of ['left', 'right']) {
      const g = objs[h].geometry, p = g.attributes.position.array; p.set(hemis[h][surf]);
      g.attributes.position.needsUpdate = true; g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox.getCenter(c);
      g.translate(-c.x, -c.y, -c.z); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); size3[h] = g.boundingBox.getSize(new THREE.Vector3());
    }
    const gap = surf === 'infl' ? 14 : 6, L = objs.left, R = objs.right;
    // lateral: left seen from the left (front to the left), right seen from the right; medial: the inner faces
    const rz = { lat: [Math.PI / 2, -Math.PI / 2], med: [-Math.PI / 2, Math.PI / 2], top: [0, 0], back: [0, 0] }[view];
    L.rotation.set(0, 0, rz[0]); R.rotation.set(0, 0, rz[1]);
    grp.rotation.set(view === 'top' ? Math.PI / 2 : 0, 0, 0); // top: tip the brain so its crown faces the camera, front up
    const wl = view === 'lat' || view === 'med' ? size3.left.y : size3.left.x, wr = view === 'lat' || view === 'med' ? size3.right.y : size3.right.x;
    L.position.set(-(wl / 2 + gap / 2), 0, 0); R.position.set(wr / 2 + gap / 2, 0, 0);
    const hh = view === 'top' ? Math.max(size3.left.y, size3.right.y) : Math.max(size3.left.z, size3.right.z);
    return { w: wl + wr + gap, h: hh };
  };
  const setView = () => {
    const { w, h } = layout(), t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), asp = cam.aspect || 1;
    const d = (view === 'back' ? 1.35 : 1.12) * Math.max(h / 2 / t, w / 2 / t / asp); // back: deep hemispheres look bigger up close
    ctl.target.set(0, 0, 0); cam.position.set(0, -d, 0); cam.lookAt(0, 0, 0); ctl.update();
  };
  const hex = (c) => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
  const NETRGB = NETCOL.map(hex);
  let LV = 127;
  const paint = () => {
    const thr = +$('#tb-thr', host).value / 100, netc = $('#tb-netcol', host).checked; let base = 0;
    for (const h of ['left', 'right']) {
      const H = hemis[h], col = objs[h].geometry.attributes.color.array;
      for (let i = 0; i < H.n; i++) {
        const g = H.sulc[i] > 0 ? 0.32 : 0.52; let r = g, gg = g, b = g;
        if (netc && atl) { const k = atl[(base + i) * 3]; if (k) { const c = NETRGB[k - 1]; r = g * 0.35 + c[0] * 0.65; gg = g * 0.35 + c[1] * 0.65; b = g * 0.35 + c[2] * 0.65; } }
        if (data) {
          const v = data[sec * V + base + i] / LV, a = Math.abs(v);
          if (a > thr) { const k = Math.min(1, (a - thr) / (1 - thr + 1e-6)); let cr, cg, cb; if (v > 0) { cr = 0.85 + 0.15 * k; cg = 0.25 + 0.7 * k; cb = 0.1; } else { cr = 0.1; cg = 0.35 + 0.45 * k; cb = 0.85 + 0.15 * k; } const m = 0.35 + 0.65 * k; r += (cr - r) * m; gg += (cg - gg) * m; b += (cb - b) * m; }
        }
        col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
      }
      objs[h].geometry.attributes.color.needsUpdate = true; base += H.n;
    }
    $('#tb-sec', host).textContent = String(sec); $('#tb-sec-r', host).value = String(sec);
    if (clip) {
      $('#tb-top', host).innerHTML = (clip.top[sec] || []).map((j) => { const p = D.parts[j]; return `<li><i style="background:${NETCOL[p.net - 1]}"></i>${esc(p.name)}</li>`; }).join('');
      const cur = $('#tb-chart .cur', host); if (cur) { const x = +cur.dataset.x0 + sec * +cur.dataset.dx; cur.setAttribute('x1', x); cur.setAttribute('x2', x); }
      const ws = $('#tb-words', host); ws.querySelectorAll('span.on').forEach((e) => e.classList.remove('on'));
      ws.querySelectorAll(`span[data-s="${sec}"]`).forEach((e) => e.classList.add('on'));
    }
  };
  const chart = () => {
    const W = 560, Hh = 200, padL = 34, padB = 22, T = clip.T, dx = (W - padL - 8) / Math.max(1, T - 1);
    const all = clip.nets.flat(), lo = Math.min(...all, 0), hi = Math.max(...all, 0), y = (v) => 8 + (Hh - padB - 8) * (1 - (v - lo) / (hi - lo || 1));
    const lines = clip.nets.map((s, k) => `<polyline fill="none" stroke="${NETCOL[k]}" stroke-width="2" points="${s.map((v, t) => `${(padL + t * dx).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"><title>${esc(D.networks[k])}</title></polyline>`).join('');
    const n = Math.min(T, 8), ticks = Array.from({ length: n }, (_, i) => Math.round(i * (T - 1) / Math.max(1, n - 1)));
    $('#tb-chart', host).innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" class="tb-svg"><line x1="${padL}" x2="${W - 8}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="3 3"/>
      ${ticks.map((t) => `<text x="${padL + t * dx}" y="${Hh - 6}" font-size="10" fill="currentColor" text-anchor="middle">${t}s</text>`).join('')}
      <text x="2" y="${y(hi) + 4}" font-size="10" fill="currentColor">${hi.toFixed(2)}</text><text x="2" y="${y(lo)}" font-size="10" fill="currentColor">${lo.toFixed(2)}</text>
      ${lines}<line class="cur" data-x0="${padL}" data-dx="${dx}" x1="${padL}" x2="${padL}" y1="6" y2="${Hh - padB}" stroke="currentColor" stroke-width="1.5"/>
      <rect x="${padL}" y="0" width="${W - padL - 8}" height="${Hh - padB}" fill="transparent" style="cursor:pointer"/></svg>
      <div class="tb-legend">${D.networks.map((nm, k) => `<span><i style="background:${NETCOL[k]}"></i>${esc(nm)}</span>`).join('')}</div>`;
    $('#tb-chart rect', host).onclick = (e) => { const r = e.target.getBoundingClientRect(); goSec(Math.round((e.clientX - r.left) / r.width * (T - 1))); };
  };
  const v = $('#tb-video', host);
  const goSec = (s) => { if (!clip) return; sec = Math.max(0, Math.min(clip.T - 1, s)); paint(); if (clip.video && v.readyState >= 1 && Math.abs(v.currentTime - sec) > 0.6) v.currentTime = sec + 0.01; };
  function stop() { clearInterval(tTimer); tTimer = 0; if (!v.paused) v.pause(); $('#tb-play', host).textContent = '▶ Play'; }
  const load = async (i) => {
    stop(); clip = D.clips[i]; data = null; sec = 0; LV = clip.levels || 127;
    const tx = $('#tb-text', host);
    v.hidden = !clip.video; tx.hidden = !!clip.video;
    if (clip.video) v.src = clip.video; else { v.removeAttribute('src'); v.load(); tx.innerHTML = `<p>${esc(clip.text || '')}</p>`; }
    $('#tb-T', host).textContent = String(clip.T); $('#tb-sec-r', host).max = String(clip.T - 1);
    const I = clip.inputs, wLab = I.words_modelled ? `words (${I.words})` : (I.words_shown ? `words transcribed, not modelled` : 'words');
    $('#tb-inputs', host).innerHTML = [['video', I.video], ['sound', I.audio], [wLab, !!I.words_modelled]].map(([nm, on]) => `<span class="tb-chip${on ? ' on' : ''}">${on ? '✓' : '–'} ${esc(nm)}</span>`).join('') + `<span class="tb-chip">${esc(clip.precision)}</span>`;
    $('#tb-words', host).innerHTML = clip.words.length ? clip.words.map((w) => `<span data-s="${Math.floor(w.t)}" title="${w.t.toFixed(2)} s">${esc(w.w)}</span>`).join(' ') : '';
    $('#tb-credit', host).innerHTML = `${esc(clip.title)}${clip.author ? ` · ${esc(clip.author)}` : ''} · ${esc(clip.licence)}${clip.source ? ` · <a href="${esc(clip.source)}" target="_blank" rel="noopener">source</a>` : ''}${clip.note ? `<br>${esc(clip.note)}` : ''}`;
    chart(); paint();
    const raw = new Int8Array((await bytes(`${B}${clip.id}.i8.gz`)).buffer);
    if (clip.delta) for (let k = V; k < raw.length; k++) raw[k] += raw[k - V]; // stored as change from the previous second
    data = raw;
    paint();
  };
  // playback: the video drives the second; text-only items run on a 1 s timer (the generated speech is not shown)
  // the video sets the second only while it plays or after a seek (so the slider and chart keep their own choice)
  const fromVideo = () => { if (!clip) return; const s = Math.max(0, Math.min(clip.T - 1, Math.floor(v.currentTime))); if (s !== sec) { sec = s; paint(); } };
  v.addEventListener('timeupdate', () => { if (!v.paused) fromVideo(); });
  v.addEventListener('seeked', fromVideo);
  v.addEventListener('play', () => { $('#tb-play', host).textContent = '❚❚ Pause'; });
  v.addEventListener('pause', () => { $('#tb-play', host).textContent = '▶ Play'; });
  $('#tb-play', host).onclick = () => {
    if (!clip) return;
    if (clip.video) { if (v.paused) v.play().catch(() => {}); else v.pause(); return; }
    if (tTimer) { stop(); return; }
    if (sec >= clip.T - 1) sec = 0; $('#tb-play', host).textContent = '❚❚ Pause';
    tTimer = setInterval(() => { if (sec >= clip.T - 1) { stop(); return; } sec += 1; paint(); }, 1000);
  };
  $('#tb-sec-r', host).oninput = (e) => goSec(+e.target.value);
  $('#tb-clip', host).onchange = (e) => load(+e.target.value);
  $('#tb-surf', host).onchange = (e) => { surf = e.target.value; setView(); };
  $('#tb-view', host).onchange = (e) => { view = e.target.value; setView(); };
  $('#tb-thr', host).oninput = (e) => { $('#tb-thrv', host).textContent = `${e.target.value}%`; paint(); };
  $('#tb-netcol', host).onchange = paint;
  // hover: which network part / gyrus is under the pointer, and its value now
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), tip = $('#tb-tip', host);
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam); const hit = ray.intersectObjects([objs.left, objs.right])[0];
    if (!hit || !atl) { tip.hidden = true; return; }
    const f = hit.face, h = hit.object.userData.hemi, geo = hit.object.geometry.attributes.position, loc = hit.object.worldToLocal(hit.point.clone());
    let best = f.a, bd = Infinity; for (const k of [f.a, f.b, f.c]) { const d = loc.distanceToSquared(new THREE.Vector3().fromBufferAttribute(geo, k)); if (d < bd) { bd = d; best = k; } }
    const gi = (h === 'right' ? NL : 0) + best, part = D.parts[atl[gi * 3 + 1]], dn = D.destrieux[atl[gi * 3 + 2]];
    const val = data ? (data[sec * V + gi] / LV * clip.scale) : null;
    tip.innerHTML = `<b>${h === 'left' ? 'Left' : 'Right'}</b> · ${esc(part ? part.name : '')}${dn && atl[gi * 3 + 2] ? `<br>${esc(destName(dn))}` : ''}${val != null ? `<br>predicted response ${val >= 0 ? '+' : ''}${val.toFixed(3)} at ${sec} s` : ''}`;
    tip.hidden = false; tip.style.left = `${e.clientX - r.left + 14}px`; tip.style.top = `${e.clientY - r.top + 10}px`;
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && canvas.width !== Math.round(w * renderer.getPixelRatio())) { const first = !cam.userData.sized; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.userData.sized = true; if (first) setView(); } };
  let vis = true; new IntersectionObserver((es) => { vis = es.some((x) => x.isIntersecting); }).observe(canvas);
  const loop = () => { if (vis && !document.hidden) { size(); ctl.update(); renderer.render(scene, cam); } requestAnimationFrame(loop); };
  setView();
  const first = Math.max(0, D.clips.findIndex((c) => c.group === 'speech')); $('#tb-clip', host).value = String(first);
  await load(first); loop();
}
