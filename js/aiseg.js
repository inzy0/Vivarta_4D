// AI segmentation lab (Imaging tab): MedSAM2, ScribblePrompt and MONAI Model Zoo bundles run on the bundled open
// TotalSegmentator MRI scans (CC BY 4.0), each outline scored against the experts' labels with MONAI metrics
// (tools/medseg_run.py, tools/medseg_monai_bundles.py -> /rt/imaging/aiseg/results.json).
// Local app only: "Try it yourself" sends clicks / a box for a bundled scan (by id, never an image) to
// POST /api/aiseg (anatomy_lab/aiseg_api.py -> tools/medseg_worker.py). The public site shows the stored results.
// Display: radiological (subject's right on the viewer's left), head / anterior up; pixels drawn at true mm aspect.

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f4 = (v) => (v == null || !isFinite(v) ? '—' : v.toFixed(4));
const f1 = (v) => (v == null || !isFinite(v) ? '—' : v.toFixed(1));
const nice = (s) => String(s).replace(/_/g, ' ');
// every model shown, with what it was given; `file` = 3D outline file (stored z,y,x grid, structure codes)
const MODS = [
  { k: 'medsam2', name: 'MedSAM2', prompt: 'one box → 3D', file: (s) => `pred_${s}`, d3: true },
  { k: 'sam2.1_tiny', name: 'SAM 2.1 tiny (general model)', prompt: 'same box → 3D', file: (s) => `pred_sam2.1_tiny_${s}`, d3: true },
  { k: 'nninteractive', name: 'nnInteractive v2.0', prompt: 'same box → 3D', file: (s) => `pred_nninteractive_${s}`, d3: true },
  { k: 'sam_med3d', name: 'SAM-Med3D-turbo', prompt: '1 click → 3D (its own protocol)', file: (s) => `pred_sam_med3d_${s}`, d3: true },
  { k: 'mrsegmentator', name: 'MRSegmentator', prompt: 'automatic, no prompt', file: (s) => `pred_mrsegmentator_${s}`, d3: true },
  { k: 'totalseg_mr', name: 'TotalSegmentator total_mr', prompt: 'automatic, no prompt', file: (s) => `pred_totalseg_mr_${s}`, d3: true, note: 'trained on this dataset (these scans are in its test split)' },
];
const COL = { expert: [61, 220, 132], ms2: [255, 149, 48], you: [56, 214, 255], bundle: [190, 120, 255] };

async function getJSON(u) { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? r.json() : null; } catch { return null; } }
async function getBytes(u) {
  const r = await fetch(u, { cache: 'force-cache' });
  if (!r.ok) throw new Error(`${u}: ${r.status}`);
  let b = new Uint8Array(await r.arrayBuffer());
  if (u.endsWith('.gz') && b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return b;
}
const unrle = (runs, n) => { const m = new Uint8Array(n); let p = 0, v = 0; for (const r of runs) { if (v) m.fill(1, p, p + r); p += r; v ^= 1; } return m; };
const quant = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };

// 2D slice of a stored z,y,x volume along `axis`, remaining axes in ascending order (same as the Python side)
function sliceOf(arr, shape, axis, idx) {
  const [D0, D1, D2] = shape, rest = [0, 1, 2].filter((a) => a !== axis), H = shape[rest[0]], W = shape[rest[1]], out = new Uint8Array(H * W);
  const st = [D1 * D2, D2, 1];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const p = [0, 0, 0]; p[axis] = idx; p[rest[0]] = r; p[rest[1]] = c;
    out[r * W + c] = arr[p[0] * st[0] + p[1] * st[1] + p[2]];
  }
  return { a: out, H, W, rest };
}

let API = null; // local server present?
async function probeApi() {
  if (API !== null) return API;
  try { const r = await fetch('/api/aiseg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"op":"ping"}' }); API = r.status === 400; } catch { API = false; }
  return API;
}
async function callApi(q) {
  const r = await fetch('/api/aiseg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
  return r.json();
}

export async function openAiSeg(opts = {}) {
  const R = await getJSON('/meridian-4D/rt/imaging/aiseg/results.json'), idx = await getJSON('/meridian-4D/rt/imaging/body_mri/index.json');
  if (!R || !R.rows?.length || !idx) { alert('AI segmentation results are not built yet (tools/medseg_run.py).'); return; }
  let host = $('#aiseg');
  if (!host) { host = document.createElement('div'); host.id = 'aiseg'; host.className = 'iv'; document.body.appendChild(host); }
  host.hidden = false;
  const sids = [...new Set(R.rows.map((r) => r.sid))];
  const live = await probeApi();
  host.innerHTML = `
    <div class="iv-top"><div class="iv-head"><b>AI segmentation lab</b> · MedSAM2 · ScribblePrompt · MONAI <span class="fine muted">— research models on open scans with expert labels; every outline is scored, nothing is diagnosed</span></div>
      <div class="iv-nav"><button class="ghost-btn" id="as-close">✕</button></div></div>
    <div class="iv-body as-body">
      <div class="as-stage"><canvas id="as-cv"></canvas><div class="as-hud" id="as-hud"></div>
        <div class="as-slice"><button class="ghost-btn" id="as-key" title="Back to the prompted slice">⌖ Key slice</button><input type="range" id="as-z" min="0" max="1" value="0"><span class="mono" id="as-zv"></span></div></div>
      <aside class="iv-side">
        <label class="fine">Scan <select id="as-sid">${sids.map((s) => `<option value="${s}">${s} · ${esc(idx.subjects[s].study.replace(/^mri /, ''))}</option>`).join('')}</select></label>
        <label class="fine">Structure <select id="as-st"></select></label>
        <label class="fine">Model outline (orange) <select id="as-mod"></select></label>
        <div class="as-layers">${[['expert', 'Expert label (outline)'], ['ms2', 'Model 3D outline'], ['prompt', 'Prompt: box + clicks'], ['bundle', 'MONAI bundle'], ['you', 'Your result'], ['all', 'All expert labels (faint)']].map(([k, v]) => `<label class="fine"><input type="checkbox" data-ly="${k}" ${k === 'all' ? '' : 'checked'}><i class="as-sw" style="background:${k === 'prompt' ? '#fff' : k === 'all' ? '#888' : `rgb(${COL[k]})`}"></i>${v}</label>`).join('')}</div>
        <label class="fine">Contrast <input id="as-ct" type="range" min="40" max="255" value="255"></label>
        <div id="as-score" class="as-card"></div>
        <details class="as-card" ${live ? 'open' : ''}><summary><b>Try it yourself</b> ${live ? '' : '<span class="fine muted">(local app only)</span>'}</summary>
          ${live ? `<div class="ms-tools">${[['pos', '＋ click'], ['neg', '－ click'], ['box', '▭ box']].map(([k, v]) => `<button class="ghost-btn ${k === 'pos' ? 'on' : ''}" data-tool="${k}">${v}</button>`).join('')}<button class="ghost-btn" id="as-clear">Clear</button></div>
          <p class="fine">Click inside the structure (＋), outside it (－), or drag a box. ScribblePrompt answers on this slice (CPU, about a second). <button class="ghost-btn" id="as-3d">Propagate the box in 3D (MedSAM2, GPU)</button> <button class="ghost-btn" id="as-nni">Clicks / box → 3D (nnInteractive, GPU)</button></p>
          <p class="fine" id="as-you"></p>` : '<p class="fine">On the public site the stored results are shown. In the local app you can click or draw a box on these bundled scans and the models answer live. They only ever run on these open scans, never on your own files.</p>'}
        </details>
        <details class="as-card" open><summary><b>All results</b> <span class="fine muted" id="as-n"></span></summary><div id="as-sum"></div>
          <label class="fine">Sort <select id="as-sort"><option value="mod">Selected model's Dice</option><option value="c3">ScribblePrompt 3 clicks</option><option value="name">Structure</option><option value="sid">Scan</option></select></label><div id="as-table" class="as-table"></div></details>
        <details class="as-card"><summary><b>Method, licences, limits</b></summary><div id="as-meth"></div></details>
      </aside>
    </div>`;
  const S = { R, idx, sid: opts.sid && sids.includes(opts.sid) ? opts.sid : sids.includes('s0175') ? 's0175' : sids[0], row: null, z: 0, vol: null, lab: null, pred: null, bundles: {}, ly: new Set(['expert', 'ms2', 'prompt', 'bundle', 'you']), model: 'medsam2', preds: {}, ct: 255, tool: 'pos', pts: [], labs: [], box: null, drag: null, you2d: null, you3d: null, youInfo: '' };
  const cv = $('#as-cv', host), ctx = cv.getContext('2d');
  $('#as-close', host).onclick = () => { host.hidden = true; };

  const res = (k, r) => (k === 'medsam2' ? r.medsam2 : R.more?.[k]?.rows?.[`${r.sid}:${r.code}`] || null);
  const avail = MODS.filter((m) => m.k === 'medsam2' || R.more?.[m.k]);
  $('#as-mod', host).innerHTML = avail.map((m) => `<option value="${m.k}">${esc(m.name)} — ${esc(m.prompt)}</option>`).join('');
  async function loadPred() {
    const key = `${S.sid}|${S.model}`, m = MODS.find((x) => x.k === S.model);
    if (!(key in S.preds)) { try { S.preds[key] = await getBytes(`/meridian-4D/rt/imaging/aiseg/${m.file(S.sid)}.u8.gz`); } catch { S.preds[key] = null; } }
    S.pred = S.preds[key];
  }
  const rowsOf = (sid) => R.rows.filter((r) => r.sid === sid).sort((a, b) => a.structure.localeCompare(b.structure));
  async function loadScan(sid) {
    S.sid = sid; const m = idx.subjects[sid];
    $('#as-hud', host).textContent = 'Loading scan…';
    const [v, l] = await Promise.all([getBytes(`/meridian-4D/rt/imaging/body_mri/${sid}.u8`), getBytes(`/meridian-4D/rt/imaging/body_mri/${sid}_labels.u8`)]);
    S.vol = v; S.lab = l; S.shape = m.shape_zyx; S.sp = m.spacing_mm_zyx;
    S.preds = {}; await loadPred();
    S.bundles = {};
    for (const b of (R.bundles || []).filter((x) => x.sid === sid)) { try { S.bundles[b.bundle] = { row: b, m: await getBytes(`/meridian-4D/rt/imaging/aiseg/bundle_${b.bundle === 'mindgrab' ? 'mindgrab' : 'prostate'}_${sid}.u8.gz`) }; } catch { /* missing file */ } }
    const rows = rowsOf(sid);
    $('#as-st', host).innerHTML = rows.map((r) => `<option value="${r.code}">${esc(nice(r.structure))}</option>`).join('');
    const want = opts.structure && rows.find((r) => r.structure === opts.structure); opts.structure = null;
    selRow(want || rows.find((r) => r.structure === 'liver') || rows[0]);
  }
  function selRow(r) {
    S.row = r; $('#as-st', host).value = r.code;
    const ax = r.frame_axis, n = S.shape[ax];
    $('#as-z', host).max = n - 1; S.z = r.key_slice; $('#as-z', host).value = S.z;
    clearYou(); score(); draw();
  }
  function clearYou() { S.pts = []; S.labs = []; S.box = null; S.you2d = null; S.you3d = null; S.youInfo = ''; const y = $('#as-you', host); if (y) y.textContent = ''; }

  function score() {
    const r = S.row, sp = r.scribbleprompt, bl = Object.values(S.bundles).find((b) => b.row.code === r.code), ss = res('sp_sam', r);
    const mrow = (m) => { const o = res(m.k, r); if (!o) return `<tr class="muted"><td>${esc(m.name)}</td><td colspan="3" class="fine">${m.k === 'mrsegmentator' ? 'no such class' : 'not run'}</td></tr>`;
      return `<tr class="${m.k === S.model ? 'on' : ''}"><td>${m.k === S.model ? `<i class="as-sw" style="background:rgb(${COL.ms2})"></i>` : ''}${esc(m.name)}<br><span class="fine muted">${esc(m.prompt)}${m.note ? ' · ' + esc(m.note) : ''}</span></td><td class="mono">${f4(o.dice3d)}</td><td class="mono">${f1(o.hd95_mm)}</td><td class="mono">${f4(o.dice_key2d)}</td></tr>`; };
    $('#as-score', host).innerHTML = `<b>${esc(nice(r.structure))}</b> <span class="fine muted">${r.voxels.toLocaleString()} expert voxels · ${r.expert_slices} slices · ${r.plane} slices, key slice ${r.key_slice}</span>
      <table class="as-kv"><tr><th>3D models</th><th>Dice</th><th>HD95 mm</th><th>key slice</th></tr>${avail.map(mrow).join('')}
      ${res('nninteractive', r)?.dice3d_point != null ? `<tr><td class="fine">nnInteractive, 1 point → 3D</td><td class="mono">${f4(res('nninteractive', r).dice3d_point)}</td><td></td><td></td></tr>` : ''}
      ${bl ? `<tr><td><i class="as-sw" style="background:rgb(${COL.bundle})"></i>MONAI ${esc(bl.row.bundle)}</td><td class="mono">${f4(bl.row.dice3d)}</td><td class="mono">${f1(bl.row.hd95_mm)}</td><td></td></tr>` : ''}</table>
      <table class="as-kv"><tr><th>2D on the key slice</th><th>box</th><th>1 click</th><th>3 clicks</th></tr>
      <tr><td>ScribblePrompt-UNet</td><td class="mono">${f4(sp.box)}</td><td class="mono">${f4(sp.click1)}</td><td class="mono">${f4(sp.click3)}</td></tr>
      ${ss ? `<tr><td>ScribblePrompt-SAM</td><td class="mono">${f4(ss.box)}</td><td class="mono">${f4(ss.click1)}</td><td class="mono">${f4(ss.click3)}</td></tr>` : ''}</table>
      <p class="fine muted">Dice 1 = identical to the expert outline, 0 = no overlap. HD95 = 95th-percentile surface distance (mm). Boxes and clicks were made from the expert label (a simulated user), as in the model papers. Click a row to show that model's outline.</p>`;
    $('#as-score', host).querySelectorAll('tr').forEach((tr, i) => { const m = avail[i - 1]; if (m && i <= avail.length && res(m.k, r)) tr.style.cursor = 'pointer', tr.onclick = () => setModel(m.k); });
  }
  async function setModel(k) { S.model = k; $('#as-mod', host).value = k; await loadPred(); score(); table(); draw(); }

  function fit() {
    const st = $('.as-stage', host), r = S.row; if (!r) return null;
    const rest = [0, 1, 2].filter((a) => a !== r.frame_axis), H = S.shape[rest[0]], W = S.shape[rest[1]];
    const mmH = H * S.sp[rest[0]], mmW = W * S.sp[rest[1]];
    const bw = st.clientWidth - 8, bh = st.clientHeight - 54, k = Math.min(bw / mmW, bh / mmH);
    const cw = Math.max(50, Math.round(mmW * k)), ch = Math.max(50, Math.round(mmH * k));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    return { H, W, rest, sx: cw / W, sy: ch / H };
  }
  const toImg = (g, x, y) => [g.W - 1 - Math.floor(x / g.sx), g.H - 1 - Math.floor(y / g.sy)]; // canvas -> slice (col,row)
  const toCv = (g, c, r) => [(g.W - 1 - c + 0.5) * g.sx, (g.H - 1 - r + 0.5) * g.sy];

  function draw() {
    const r = S.row; if (!r || !S.vol) return;
    const g = fit(), ax = r.frame_axis, z = S.z;
    $('#as-zv', host).textContent = `${z + 1} / ${S.shape[ax]}`;
    const img = sliceOf(S.vol, S.shape, ax, z).a, lab = sliceOf(S.lab, S.shape, ax, z).a, pr = S.pred ? sliceOf(S.pred, S.shape, ax, z).a : null;
    const { H, W } = g, id = new ImageData(W, H), d = id.data, ct = S.ct;
    const bl = Object.values(S.bundles).find((b) => b.row.code === r.code), bm = bl && S.ly.has('bundle') ? sliceOf(bl.m, S.shape, ax, z).a : null;
    const you = S.you3d ? S.you3d.subarray(z * H * W, (z + 1) * H * W) : (S.you2d && S.you2d.z === z ? S.you2d.m : null);
    const k = r.code, edge = (m, i, v) => { const y = (i / W) | 0, x = i - y * W; return (x > 0 && m[i - 1] !== v) || (x < W - 1 && m[i + 1] !== v) || (y > 0 && m[i - W] !== v) || (y < H - 1 && m[i + W] !== v); };
    const isK = (m) => (i) => m[i] === k, one = (m) => (i) => m[i] === 1;
    for (let rr = 0; rr < H; rr++) for (let c = 0; c < W; c++) {
      const i = rr * W + c, o = ((H - 1 - rr) * W + (W - 1 - c)) * 4; // flip both axes
      let v = Math.min(255, img[i] * 255 / ct), R0 = v, G0 = v, B0 = v;
      const mix = (col, a) => { R0 = R0 * (1 - a) + col[0] * a; G0 = G0 * (1 - a) + col[1] * a; B0 = B0 * (1 - a) + col[2] * a; };
      if (S.ly.has('all') && lab[i] && lab[i] !== k) mix([(lab[i] * 67) % 255, (lab[i] * 151) % 255, (lab[i] * 29 + 90) % 255], 0.22);
      if (S.ly.has('ms2') && pr && pr[i] === k) mix(COL.ms2, edge(pr, i, k) ? 0.95 : 0.33);
      if (bm && bm[i]) mix(COL.bundle, edge(bm, i, 1) ? 0.95 : 0.3);
      if (S.ly.has('you') && you && you[i]) mix(COL.you, edge(you, i, 1) ? 0.95 : 0.35);
      if (S.ly.has('expert') && lab[i] === k && edge(lab, i, k)) mix(COL.expert, 1);
      d[o] = R0; d[o + 1] = G0; d[o + 2] = B0; d[o + 3] = 255;
    }
    const off = new OffscreenCanvas(W, H); off.getContext('2d').putImageData(id, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(off, 0, 0, cv.width, cv.height);
    // prompts
    if (S.ly.has('prompt') && z === r.key_slice) {
      const b = r.box_xyxy, [x1, y1] = toCv(g, b[0], b[1]), [x2, y2] = toCv(g, b[2], b[3]);
      ctx.setLineDash([6, 4]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); ctx.setLineDash([]);
      r.clicks_xy.forEach(([cx, cy], j) => dot(g, cx, cy, r.click_labels[j], String(j + 1)));
    }
    if (S.box && S.box.z === z) { const [x1, y1] = toCv(g, S.box.b[0], S.box.b[1]), [x2, y2] = toCv(g, S.box.b[2], S.box.b[3]); ctx.strokeStyle = `rgb(${COL.you})`; ctx.lineWidth = 2; ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); }
    if (S.pts.length && S.ptsZ === z) S.pts.forEach(([cx, cy], j) => dot(g, cx, cy, S.labs[j], ''));
    if (S.drag) { ctx.strokeStyle = `rgb(${COL.you})`; ctx.setLineDash([4, 3]); ctx.strokeRect(S.drag.x0, S.drag.y0, S.drag.x1 - S.drag.x0, S.drag.y1 - S.drag.y0); ctx.setLineDash([]); }
    const near = z === r.key_slice ? 'prompted slice' : `${Math.abs(z - r.key_slice)} slices from the prompt`;
    $('#as-hud', host).innerHTML = `${esc(nice(r.structure))} · ${r.plane} slice ${z + 1} · ${near}<br><span class="fine">Radiological view: the subject's right is on your left. Scroll or use the slider to move through the scan.</span>`;
  }
  function dot(g, cx, cy, lb, t) {
    const [x, y] = toCv(g, cx, cy);
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fillStyle = lb ? '#29d17d' : '#ff5370'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui'; ctx.fillText(lb ? '+' : '−', x - 3.5, y + 4); if (t) ctx.fillText(t, x + 8, y - 6);
  }

  function summary() {
    const rows = R.rows;
    const line = (lab, a, note) => { a = a.filter((v) => v != null && isFinite(v)); return `<tr><td>${lab}</td><td class="mono">${f4(quant(a, 0.5))}</td><td class="mono">${f4(quant(a, 0.25))}–${f4(quant(a, 0.75))}</td><td class="mono">${a.filter((v) => v >= 0.8).length}/${a.length}</td><td class="fine">${note}</td></tr>`; };
    $('#as-n', host).textContent = `${rows.length} structures in ${sids.length} scans · ${avail.length + 2} models`;
    $('#as-sum', host).innerHTML = `<table class="as-kv"><tr><th>Model, prompt</th><th>Median Dice</th><th>IQR</th><th>≥ 0.8</th><th></th></tr>
      ${avail.map((m) => line(`${esc(m.name)}, ${esc(m.prompt)}`, rows.map((r) => res(m.k, r)?.dice3d), m.note ? `whole structure · ${esc(m.note)}` : 'whole structure')).join('')}
      ${R.more?.nninteractive ? line('nnInteractive, 1 point → 3D', rows.map((r) => res('nninteractive', r)?.dice3d_point), 'whole structure') : ''}
      ${line('ScribblePrompt-UNet, box', rows.map((r) => r.scribbleprompt.box), 'key slice')}${line('ScribblePrompt-UNet, 3 clicks', rows.map((r) => r.scribbleprompt.click3), 'key slice')}
      ${R.more?.sp_sam ? line('ScribblePrompt-SAM, box', rows.map((r) => res('sp_sam', r)?.box), 'key slice') + line('ScribblePrompt-SAM, 3 clicks', rows.map((r) => res('sp_sam', r)?.click3), 'key slice') : ''}</table>
      ${(R.bundles || []).length ? `<p class="fine"><b>MONAI Model Zoo bundles</b>: ${R.bundles.map((b) => `${esc(b.bundle)} on ${b.sid} (${esc(nice(b.structure))}): Dice ${f4(b.dice3d)}, HD95 ${f1(b.hd95_mm)} mm`).join(' · ')}</p>` : ''}
      <p class="fine muted">Automatic models are scored only on the classes they have (MRSegmentator: 39 of these structures). 3D and 2D numbers are not directly comparable: the 2D models are scored on one slice, the 3D ones on every slice of the structure.</p>`;
    table();
  }
  function table() {
    const k = $('#as-sort', host).value, rows = [...R.rows];
    rows.sort(k === 'name' ? (a, b) => a.structure.localeCompare(b.structure) : k === 'sid' ? (a, b) => a.sid.localeCompare(b.sid) || a.structure.localeCompare(b.structure) : k === 'c3' ? (a, b) => b.scribbleprompt.click3 - a.scribbleprompt.click3 : (a, b) => (res(S.model, b)?.dice3d ?? -1) - (res(S.model, a)?.dice3d ?? -1));
    $('#as-table', host).innerHTML = `<table class="as-kv"><tr><th>Structure</th><th>Scan</th><th>${esc(MODS.find((m) => m.k === S.model).name)}</th><th>SP 3 clicks</th></tr>${rows.map((r) => `<tr data-s="${r.sid}" data-c="${r.code}" class="${S.row && r.sid === S.row.sid && r.code === S.row.code ? 'on' : ''}"><td>${esc(nice(r.structure))}</td><td class="fine">${r.sid}</td><td class="mono">${f4(res(S.model, r)?.dice3d)}</td><td class="mono">${f4(r.scribbleprompt.click3)}</td></tr>`).join('')}</table>`;
    $('#as-table', host).querySelectorAll('tr[data-s]').forEach((tr) => tr.onclick = async () => {
      if (tr.dataset.s !== S.sid) { $('#as-sid', host).value = tr.dataset.s; await loadScan(tr.dataset.s); }
      selRow(R.rows.find((r) => r.sid === tr.dataset.s && r.code === +tr.dataset.c)); table();
    });
  }
  function methods() {
    const m = R.meta || {}, mo = m.models || {}, b = m.bundles;
    $('#as-meth', host).innerHTML = `<p class="fine"><b>Data</b>: ${esc(m.data || '')}</p>
      <p class="fine"><b>Protocol</b> (fixed before the first run):</p><pre class="as-pre">${esc(m.protocol || '')}</pre>
      ${Object.entries(mo).map(([k, v]) => `<p class="fine"><b>${esc(k)}</b> — ${esc(v.licence || '')}${v.weights ? ` · <span class="mono">${esc(v.weights)}</span> sha256 <span class="mono">${esc((v.sha256 || '').slice(0, 16))}…</span>` : ''}${v.use ? ` · ${esc(v.use)}` : ''} · <a href="${esc(v.code || v.source)}" target="_blank" rel="noopener">source</a></p>`).join('')}
      ${b ? `<p class="fine"><b>MONAI Model Zoo</b> (MONAI ${esc(b.monai)}): mindgrab — ${esc(b.mindgrab.licence)}; ${esc(b.mindgrab.note)}. prostate_mri_anatomy — ${esc(b.prostate_mri_anatomy.licence)}.</p><pre class="as-pre">${esc(b.protocol || '')}</pre>` : ''}
      ${m.more_protocol ? `<p class="fine"><b>More models</b> (${esc(m.split || '')}):</p><pre class="as-pre">${esc(m.more_protocol)}</pre>${Object.entries(m.more_weights || {}).map(([k, v]) => `<p class="fine"><b>${esc(k)}</b> — ${esc(v.licence || '')}${v.sha256 ? ` · sha256 <span class="mono">${esc(v.sha256.slice(0, 16))}…</span>` : ''}${v.model ? ` · ${esc(v.model)}` : ''}</p>`).join('')}` : ''}
      <p class="fine"><b>BiomedParse</b> (Microsoft; segments from typed text such as "liver" or "tumour"): code Apache-2.0, but the weights are <b>gated</b> on Hugging Face under <b>CC BY-NC-SA 4.0</b>, so they need the owner's own Hugging Face access. Not run here; listed in the AI directory.</p>
      <p class="fine"><b>Software</b>: ${esc(Object.entries(m.software || {}).map(([k, v]) => `${k} ${v}`).join(' · '))} · built ${esc(m.built || '')}</p>
      <p class="fine muted"><b>Limits.</b> 12 scans from one open dataset; prompts made from the expert labels (a real user's box or click would differ); where two expert masks overlapped, the later label won; MRI sequences vary between scans. Research models — not for diagnosis or treatment, and never run on your own scans.</p>`;
  }

  // ---- interaction
  $('#as-sid', host).onchange = (e) => loadScan(e.target.value);
  $('#as-st', host).onchange = (e) => { selRow(rowsOf(S.sid).find((r) => r.code === +e.target.value)); table(); };
  $('#as-z', host).oninput = (e) => { S.z = +e.target.value; draw(); };
  $('#as-key', host).onclick = () => { S.z = S.row.key_slice; $('#as-z', host).value = S.z; draw(); };
  $('#as-ct', host).oninput = (e) => { S.ct = +e.target.value; draw(); };
  $('#as-sort', host).onchange = table;
  $('#as-mod', host).onchange = (e) => setModel(e.target.value);
  host.querySelectorAll('[data-ly]').forEach((c) => c.onchange = () => { c.checked ? S.ly.add(c.dataset.ly) : S.ly.delete(c.dataset.ly); draw(); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const n = S.shape[S.row.frame_axis]; S.z = Math.max(0, Math.min(n - 1, S.z + (e.deltaY > 0 ? 1 : -1))); $('#as-z', host).value = S.z; draw(); }, { passive: false });
  if (live) {
    host.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => { S.tool = b.dataset.tool; host.querySelectorAll('[data-tool]').forEach((x) => x.classList.toggle('on', x === b)); });
    $('#as-clear', host).onclick = () => { clearYou(); draw(); };
    const xy = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height]; };
    cv.addEventListener('pointerdown', (e) => {
      const [x, y] = xy(e), g = fit();
      if (S.tool === 'box') { S.drag = { x0: x, y0: y, x1: x, y1: y }; cv.setPointerCapture(e.pointerId); return; }
      if (S.ptsZ !== S.z) { S.pts = []; S.labs = []; S.box = null; }
      S.ptsZ = S.z; S.pts.push(toImg(g, x, y)); S.labs.push(S.tool === 'pos' && !e.shiftKey ? 1 : 0); run2d();
    });
    cv.addEventListener('pointermove', (e) => { if (!S.drag) return; const [x, y] = xy(e); S.drag.x1 = x; S.drag.y1 = y; draw(); });
    cv.addEventListener('pointerup', (e) => {
      if (!S.drag) return; const g = fit(), [x, y] = xy(e), a = toImg(g, S.drag.x0, S.drag.y0), b = toImg(g, x, y); S.drag = null;
      if (Math.abs(a[0] - b[0]) < 3 || Math.abs(a[1] - b[1]) < 3) { draw(); return; }
      if (S.ptsZ !== S.z) { S.pts = []; S.labs = []; }
      S.ptsZ = S.z; S.box = { z: S.z, b: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] }; run2d();
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    $('#as-3d', host).onclick = async () => {
      if (!S.box || S.box.z !== S.z) { $('#as-you', host).textContent = 'Draw a box on this slice first (▭ box).'; return; }
      $('#as-you', host).textContent = 'MedSAM2 is following your box through the scan…';
      const q = { op: 'medsam2', sid: S.sid, axis: S.row.frame_axis, slice: S.z, box: S.box.b, structure: S.row.code };
      const r = await callApi(q).catch((e) => ({ ok: false, error: String(e) }));
      if (!r.ok) { $('#as-you', host).textContent = r.error; return; }
      const [D, H, W] = r.shape; S.you3d = unrle(r.rle, D * H * W); S.you2d = null;
      $('#as-you', host).innerHTML = `MedSAM2 3D from your box: ${r.slices} slices, ${r.vox.toLocaleString()} voxels, ${r.sec} s${r.dice != null ? ` · <b>Dice ${f4(r.dice)}</b>, HD95 ${f1(r.hd95_mm)} mm vs the expert ${esc(nice(S.row.structure))}` : ''}`;
      draw();
    };
    $('#as-nni', host).onclick = async () => {
      if (!(S.pts.length && S.ptsZ === S.z) && !(S.box && S.box.z === S.z)) { $('#as-you', host).textContent = 'Click or draw a box on this slice first.'; return; }
      $('#as-you', host).textContent = 'nnInteractive is building the 3D outline from your clicks… (loads the model each time, ~10-30 s)';
      const q = { op: 'nninteractive', sid: S.sid, axis: S.row.frame_axis, slice: S.z, points: S.ptsZ === S.z ? S.pts : [], labels: S.ptsZ === S.z ? S.labs : [], structure: S.row.code };
      if (S.box && S.box.z === S.z) q.box = S.box.b;
      const r = await callApi(q).catch((e) => ({ ok: false, error: String(e) }));
      if (!r.ok) { $('#as-you', host).textContent = r.error; return; }
      const [D, H, W] = r.shape; S.you3d = unrle(r.rle, D * H * W); S.you2d = null;
      $('#as-you', host).innerHTML = `nnInteractive 3D from your clicks: ${r.slices} slices, ${r.vox.toLocaleString()} voxels, ${r.sec} s${r.dice != null ? ` · <b>Dice ${f4(r.dice)}</b>, HD95 ${f1(r.hd95_mm)} mm vs the expert ${esc(nice(S.row.structure))}` : ''}`;
      draw();
    };
  }
  async function run2d() {
    draw();
    const q = { op: 'scribble', sid: S.sid, axis: S.row.frame_axis, slice: S.z, points: S.pts, labels: S.labs, structure: S.row.code };
    if (S.box && S.box.z === S.z) q.box = S.box.b;
    $('#as-you', host).textContent = 'ScribblePrompt…';
    const r = await callApi(q).catch((e) => ({ ok: false, error: String(e) }));
    if (!r.ok) { $('#as-you', host).textContent = r.error; return; }
    const [H, W] = r.shape; S.you2d = { z: S.z, m: unrle(r.rle, H * W) }; S.you3d = null;
    $('#as-you', host).innerHTML = `ScribblePrompt: ${r.px.toLocaleString()} px in ${r.sec} s${r.dice != null ? ` · <b>Dice ${f4(r.dice)}</b> vs the expert ${esc(nice(S.row.structure))} on this slice` : ' · the selected structure is not on this slice'}`;
    draw();
  }
  new ResizeObserver(() => draw()).observe($('.as-stage', host));
  summary(); methods();
  $('#as-sid', host).value = S.sid;
  await loadScan(S.sid);
  table();
}
