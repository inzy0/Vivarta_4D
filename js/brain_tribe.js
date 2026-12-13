// Brain map -> "Predicted brain response (TRIBE v2)". Data: data/anatomy_lab/brain/tribe (tools/tribe_brain_build.py).
// TRIBE v2 (Meta FAIR, CC BY-NC 4.0) predicts the fMRI response of an "average" brain to a video, second by second, on
// the fsaverage5 cortical surface (20,484 points). The predictions were made on this machine for a few open-licence
// clips and are shown beside the clip. They are MODEL PREDICTIONS, not anyone's measured brain, not a diagnosis.
// Surface: FreeSurfer fsaverage5 (FreeSurfer Software License, text shipped as LICENSE-FreeSurfer.txt).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const B = '/meridian-4D/rt/brain/tribe/';

export async function startTribe(host) {
  host.innerHTML = '<p class="muted">Loading predicted brain responses…</p>';
  let D; try { D = await (await fetch(B + 'clips.json')).json(); } catch { host.innerHTML = '<p class="muted">TRIBE v2 predictions are not built on this machine (tools/tribe_predict.py, tools/tribe_brain_build.py).</p>'; return; }
  const mesh = new DataView(await (await fetch(B + 'mesh.bin')).arrayBuffer());
  const M = D.model;
  host.innerHTML = `<div class="card-h"><h2>Predicted brain response · TRIBE v2</h2></div>
  <p class="muted">${esc(M.maker)}'s <b>TRIBE v2</b> predicts how an average human cortex responds to what is seen and heard, second by second. Below, its predictions for open-licence clips, run on this computer. <b>These are model predictions, not measurements of any person's brain.</b> The model's README: “${esc(D.readme_quote)}”</p>
  <div class="tb-grid">
    <div class="tb-side">
      <label class="muted">Clip <select id="tb-clip">${D.clips.map((c, i) => `<option value="${i}">${esc(c.title)}</option>`).join('')}</select></label>
      <video id="tb-video" controls muted playsinline preload="metadata"></video>
      <p class="muted tb-credit" id="tb-credit"></p>
      <div class="tb-row"><label>Surface <select id="tb-surf"><option value="infl">inflated (see inside the folds)</option><option value="pial">pial (natural folds)</option></select></label>
        <label>View <select id="tb-view"><option value="lat">side (lateral)</option><option value="med">inside (medial)</option><option value="top">top</option><option value="back">back</option></select></label></div>
      <div class="tb-row"><label>Show values above <input id="tb-thr" type="range" min="0" max="90" value="30"> <span id="tb-thrv">30%</span></label></div>
      <div class="tb-row"><span class="tb-scale"><i></i></span><small class="muted">below average ← → above average predicted response</small></div>
      <p class="muted"><small>Second <b id="tb-sec">0</b> of <span id="tb-T"></span>. Colour = predicted BOLD signal relative to the clip's own range (scaled to the 99.5th percentile of |value| for this clip, so colours compare within a clip, not between clips).</small></p>
      <p class="muted"><small>Model: <a href="${esc(M.card)}" target="_blank" rel="noopener">model card</a> · <a href="${esc(M.code)}" target="_blank" rel="noopener">code</a> · <a href="${esc(M.paper)}" target="_blank" rel="noopener">paper</a> · <a href="${esc(M.demo)}" target="_blank" rel="noopener">Meta's demo</a> · licence ${esc(M.licence)} (non-commercial). Surface: FreeSurfer fsaverage5, <a href="${B}LICENSE-FreeSurfer.txt" target="_blank">licence</a>.</small></p>
    </div>
    <div class="tb-stage"><canvas id="tb-canvas"></canvas></div>
  </div>`;

  // ---- geometry: per hemisphere infl, pial (n*3 f32), faces (F*3 u16), sulc (n f32)
  let off = 0; const hemis = {};
  const f32 = (n) => { const a = new Float32Array(mesh.buffer.slice(off, off + n * 4)); off += n * 4; return a; };
  const u16 = (n) => { const a = new Uint16Array(mesh.buffer.slice(off, off + n * 2)); off += n * 2; return a; };
  for (const h of ['left', 'right']) { const { n, faces } = D.mesh[h]; hemis[h] = { n, infl: f32(n * 3), pial: f32(n * 3), faces: u16(faces * 3), sulc: f32(n) }; }

  const canvas = $('#tb-canvas', host), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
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
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); grp.add(m); objs[h] = m;
  }
  let surf = 'infl', clip = null, data = null, sec = 0, view = 'lat';
  const size3 = {};
  const layout = () => { // copy the chosen surface, centre each hemisphere on its own box, then turn/place it for the view
    for (const h of ['left', 'right']) {
      const g = objs[h].geometry, p = g.attributes.position.array; p.set(hemis[h][surf]);
      g.attributes.position.needsUpdate = true; g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox.getCenter(c);
      g.translate(-c.x, -c.y, -c.z); g.computeVertexNormals(); g.computeBoundingBox(); size3[h] = g.boundingBox.getSize(new THREE.Vector3());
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
  const paint = () => {
    const thr = +$('#tb-thr', host).value / 100; let base = 0;
    for (const h of ['left', 'right']) {
      const H = hemis[h], col = objs[h].geometry.attributes.color.array;
      for (let i = 0; i < H.n; i++) {
        const g = H.sulc[i] > 0 ? 0.32 : 0.52; let r = g, gg = g, b = g;
        if (data) {
          const v = data[sec * D.vertices + base + i] / 127, a = Math.abs(v);
          if (a > thr) { const k = Math.min(1, (a - thr) / (1 - thr + 1e-6)); if (v > 0) { r = 0.85 + 0.15 * k; gg = 0.25 + 0.7 * k; b = 0.1; } else { r = 0.1; gg = 0.35 + 0.45 * k; b = 0.85 + 0.15 * k; } const m = 0.35 + 0.65 * k; r = g + (r - g) * m; gg = g + (gg - g) * m; b = g + (b - g) * m; }
        }
        col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b;
      }
      objs[h].geometry.attributes.color.needsUpdate = true; base += H.n;
    }
    $('#tb-sec', host).textContent = String(sec);
  };
  const load = async (i) => {
    clip = D.clips[i]; data = null; paint();
    data = new Int8Array(await (await fetch(`${B}${clip.id}.bin`)).arrayBuffer());
    const v = $('#tb-video', host); v.src = clip.video; $('#tb-T', host).textContent = String(clip.T);
    $('#tb-credit', host).innerHTML = `${esc(clip.title)} · ${esc(clip.author || '')} · ${esc(clip.licence)}${clip.source ? ` · <a href="${esc(clip.source)}" target="_blank" rel="noopener">source</a>` : ''}`;
    sec = 0; paint();
  };
  const v = $('#tb-video', host);
  v.addEventListener('timeupdate', () => { if (!clip) return; const s = Math.max(0, Math.min(clip.T - 1, Math.floor(v.currentTime))); if (s !== sec) { sec = s; paint(); } });
  $('#tb-clip', host).onchange = (e) => load(+e.target.value);
  $('#tb-surf', host).onchange = (e) => { surf = e.target.value; setView(); };
  $('#tb-view', host).onchange = (e) => { view = e.target.value; setView(); };
  $('#tb-thr', host).oninput = (e) => { $('#tb-thrv', host).textContent = `${e.target.value}%`; paint(); };
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && canvas.width !== Math.round(w * renderer.getPixelRatio())) { const first = !cam.userData.sized; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.userData.sized = true; if (first) setView(); } };
  let vis = true; new IntersectionObserver((es) => { vis = es.some((x) => x.isIntersecting); }).observe(canvas);
  const loop = () => { if (vis && !document.hidden) { size(); ctl.update(); renderer.render(scene, cam); } requestAnimationFrame(loop); };
  setView(); await load(0); loop();
}
