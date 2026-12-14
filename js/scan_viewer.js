// Imaging -> Scan viewer: open DICOM series and NIfTI volumes (.nii / .nii.gz) and look at them in three planes and in 3D.
// Everything happens in this browser tab: files are read with the File API, never uploaded, never saved, never sent to
// any model, and nothing is analysed or diagnosed. Patient fields (DICOM group 0010: name, ID, birth date, sex) are not
// read into the page. A CC0 sample (the MNI-ICBM2009c brain template) is built in. Education and viewing only.
//
// Supported: NIfTI-1 / NIfTI-2 (uint8, int8, int16, uint16, int32, uint32, float32, float64; scl_slope/inter;
// sform/qform orientation to RAS by dominant axes), DICOM Part 10 files with uncompressed pixel data
// (implicit / explicit VR little endian), single-frame series or multi-frame files, rescale slope / intercept (CT in HU).
// Compressed DICOM (JPEG, JPEG 2000, RLE) is reported as not supported rather than guessed.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PRESETS = { auto: null, 'CT brain': [40, 80], 'CT soft tissue': [40, 400], 'CT lung': [-600, 1500], 'CT bone': [400, 1800], 'CT angio': [300, 600] };

// ------------------------------------------------------------------ readers
async function gunzipMaybe(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0x1f && b[1] === 0x8b) return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return buf;
}
function readNifti(buf, name) {
  const dv = new DataView(buf);
  let le = true, v2 = false;
  let hs = dv.getInt32(0, true);
  if (hs !== 348 && hs !== 540) { le = false; hs = dv.getInt32(0, false); }
  if (hs === 540) v2 = true; else if (hs !== 348) throw new Error('not a NIfTI file');
  const i16 = (o) => dv.getInt16(o, le), i32 = (o) => dv.getInt32(o, le), f32 = (o) => dv.getFloat32(o, le), f64 = (o) => dv.getFloat64(o, le), i64 = (o) => Number(dv.getBigInt64(o, le));
  let dim, dt, pix, off, slope, inter, qc, sc, quat, qoff, srow;
  if (!v2) {
    dim = [...Array(8)].map((_, i) => i16(40 + 2 * i)); dt = i16(70); pix = [...Array(8)].map((_, i) => f32(76 + 4 * i)); off = f32(108); slope = f32(112); inter = f32(116);
    qc = i16(252); sc = i16(254); quat = [f32(256), f32(260), f32(264)]; qoff = [f32(268), f32(272), f32(276)];
    srow = [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => f32(280 + 16 * r + 4 * c)));
  } else {
    dim = [...Array(8)].map((_, i) => i64(16 + 8 * i)); dt = i16(12); pix = [...Array(8)].map((_, i) => f64(104 + 8 * i)); off = i64(168); slope = f64(176); inter = f64(184);
    qc = i32(344); sc = i32(348); quat = [f64(352), f64(360), f64(368)]; qoff = [f64(376), f64(384), f64(392)];
    srow = [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => f64(400 + 32 * r + 8 * c)));
  }
  const [nx, ny, nz] = [dim[1], dim[2] || 1, dim[3] || 1], n = nx * ny * nz;
  const T = { 2: Uint8Array, 256: Int8Array, 4: Int16Array, 512: Uint16Array, 8: Int32Array, 768: Uint32Array, 16: Float32Array, 64: Float64Array }[dt];
  if (!T) throw new Error(`NIfTI data type ${dt} is not supported`);
  const raw = new T(buf.slice(off, off + n * T.BYTES_PER_ELEMENT));
  if (!le && T.BYTES_PER_ELEMENT > 1) { const dv2 = new DataView(raw.buffer); /* big-endian: swap */ const g = { 2: 'Int16', 4: 'Int32', 8: 'Float64' }; const nm = T === Float32Array ? 'Float32' : T === Uint16Array ? 'Uint16' : T === Uint32Array ? 'Uint32' : g[T.BYTES_PER_ELEMENT]; for (let i = 0; i < n; i++) raw[i] = dv2['get' + nm](i * T.BYTES_PER_ELEMENT, false); }
  const data = new Float32Array(n), sl = slope && isFinite(slope) ? slope : 1, ic = isFinite(inter) ? inter : 0;
  for (let i = 0; i < n; i++) data[i] = raw[i] * sl + ic;
  // voxel -> world (mm) matrix
  let M;
  if (sc > 0) M = srow;
  else if (qc > 0) {
    const [b, c, d] = quat, a = Math.sqrt(Math.max(0, 1 - b * b - c * c - d * d)), qf = pix[0] < 0 ? -1 : 1;
    const R = [[a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c)], [2 * (b * c + a * d), a * a + c * c - b * b - d * d, 2 * (c * d - a * b)], [2 * (b * d - a * c), 2 * (c * d + a * b), a * a + d * d - c * c - b * b]];
    const s = [Math.abs(pix[1]), Math.abs(pix[2]), Math.abs(pix[3]) * qf];
    M = R.map((r, i) => [r[0] * s[0], r[1] * s[1], r[2] * s[2], qoff[i]]);
  } else M = [[pix[1] || 1, 0, 0, 0], [0, pix[2] || 1, 0, 0], [0, 0, pix[3] || 1, 0]];
  return toRAS({ data, dims: [nx, ny, nz], M, info: { File: name, Format: v2 ? 'NIfTI-2' : 'NIfTI-1', 'Data type': T.name.replace('Array', ''), Dimensions: `${nx} × ${ny} × ${nz}${dim[0] > 3 ? ` (+${dim[4]} volumes; first shown)` : ''}`, 'Voxel size (mm)': [1, 2, 3].map((i) => Math.abs(pix[i]).toFixed(3)).join(' × '), Orientation: sc > 0 ? 'sform' : qc > 0 ? 'qform' : 'none (voxel order)', 'Scale': `slope ${sl}, intercept ${ic}` } });
}
// reorder axes so that i -> right, j -> anterior, k -> superior (dominant direction of each voxel axis)
function toRAS(v) {
  const [nx, ny, nz] = v.dims, M = v.M, ax = [0, 1, 2].map((c) => { const col = [M[0][c], M[1][c], M[2][c]]; const w = col.map(Math.abs).indexOf(Math.max(...col.map(Math.abs))); return { w, s: Math.sign(col[w]) || 1, len: Math.hypot(...col) || 1 }; });
  if (new Set(ax.map((a) => a.w)).size < 3) { v.spacing = ax.map((a) => a.len); v.info.Orientation += ' (axes not separable; shown in voxel order)'; return v; }
  const nd = [0, 0, 0], sp = [0, 0, 0]; ax.forEach((a, c) => { nd[a.w] = v.dims[c]; sp[a.w] = a.len; });
  const out = new Float32Array(v.data.length), src = v.data;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = [i, j, k], t = [0, 0, 0]; ax.forEach((a, q) => { t[a.w] = a.s > 0 ? c[q] : v.dims[q] - 1 - c[q]; });
    out[t[0] + nd[0] * (t[1] + nd[1] * t[2])] = src[i + nx * (j + ny * k)];
  }
  return { data: out, dims: nd, spacing: sp, info: v.info };
}

// minimal DICOM Part 10 reader (uncompressed little endian)
const VR32 = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT', 'OV']);
const WANT = { '00020010': 'ts', '00080060': 'modality', '0008103E': 'seriesDesc', '0020000E': 'series', '00200013': 'instance', '00200032': 'pos', '00200037': 'orient', '00280002': 'spp',
  '00280008': 'frames', '00280010': 'rows', '00280011': 'cols', '00280030': 'spacing', '00180050': 'thick', '00280100': 'bits', '00280103': 'signed', '00281052': 'intercept', '00281053': 'slope',
  '00281050': 'wc', '00281051': 'ww', '00080070': 'maker', '00180087': 'field' };
function readDicom(buf, name) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let p = 0;
  if (buf.byteLength > 132 && String.fromCharCode(...u8.slice(128, 132)) === 'DICM') p = 132;
  const out = { name };
  let explicit = true, inMeta = true;
  const str = (o, l) => new TextDecoder('latin1').decode(u8.subarray(o, o + l)).replace(/[\0 ]+$/, '').trim();
  const skipSeq = (o) => { // undefined-length sequence: walk items until FFFE,E0DD
    while (o + 8 <= buf.byteLength) {
      const g = dv.getUint16(o, true), e = dv.getUint16(o + 2, true), len = dv.getUint32(o + 4, true); o += 8;
      if (g === 0xfffe && e === 0xe0dd) return o;
      if (g === 0xfffe && e === 0xe000) { if (len === 0xffffffff) o = skipItem(o); else o += len; }
    }
    return o;
  };
  const skipItem = (o) => { while (o + 8 <= buf.byteLength) { const g = dv.getUint16(o, true), e = dv.getUint16(o + 2, true); if (g === 0xfffe && e === 0xe00d) return o + 8; o = el(o, true).next; } return o; };
  function el(o, nested) {
    const g = dv.getUint16(o, true), e = dv.getUint16(o + 2, true);
    const exp = inMeta || g === 0x0002 ? true : explicit;
    let vr = '', len, h;
    if (g === 0xfffe) { len = dv.getUint32(o + 4, true); return { g, e, len, data: o + 8, next: o + 8 + (len === 0xffffffff ? 0 : len) }; }
    if (exp) { vr = String.fromCharCode(u8[o + 4], u8[o + 5]); if (VR32.has(vr)) { len = dv.getUint32(o + 8, true); h = 12; } else { len = dv.getUint16(o + 6, true); h = 8; } }
    else { len = dv.getUint32(o + 4, true); h = 8; }
    const data = o + h;
    let next = data + (len === 0xffffffff ? 0 : len);
    if (len === 0xffffffff) next = (vr === 'SQ' || !exp) && !(g === 0x7fe0 && e === 0x0010) ? skipSeq(data) : data;
    return { g, e, vr, len, data, next, nested };
  }
  while (p + 8 <= buf.byteLength) {
    const x = el(p);
    if (inMeta && x.g !== 0x0002) { inMeta = false; const ts = out.ts || '1.2.840.10008.1.2.1'; explicit = ts !== '1.2.840.10008.1.2'; if (!['1.2.840.10008.1.2', '1.2.840.10008.1.2.1'].includes(ts)) { out.unsupported = ts; return out; } continue; }
    if (x.g === 0x0010) { p = x.next; continue; } // patient group: never read
    const tag = (x.g.toString(16).padStart(4, '0') + x.e.toString(16).padStart(4, '0')).toUpperCase();
    if (x.g === 0x7fe0 && x.e === 0x0010) { if (x.len === 0xffffffff) { out.unsupported = 'encapsulated (compressed) pixel data'; return out; } out.pixOff = x.data; out.pixLen = x.len; break; }
    const k = WANT[tag];
    if (k) {
      if (['rows', 'cols', 'bits', 'signed', 'spp'].includes(k) && x.len === 2) out[k] = dv.getUint16(x.data, true);
      else out[k] = str(x.data, x.len);
    }
    if (x.next <= p) break;
    p = x.next;
  }
  return out;
}
function dicomVolume(files) {
  const ok = files.filter((f) => f.pixOff && f.rows && f.cols);
  if (!ok.length) { const u = files.find((f) => f.unsupported); throw new Error(u ? `This DICOM uses ${u}; only uncompressed little-endian DICOM opens here.` : 'No DICOM image data found in these files.'); }
  const bySeries = {}; ok.forEach((f) => (bySeries[f.series || '?'] ||= []).push(f));
  const series = Object.values(bySeries).sort((a, b) => b.length - a.length)[0];
  const f0 = series[0], R = f0.rows, C = f0.cols, frames = +f0.frames || 1;
  const o = (f0.orient || '1\\0\\0\\0\\1\\0').split('\\').map(Number), rc = o.slice(0, 3), cc = o.slice(3, 6), nrm = [rc[1] * cc[2] - rc[2] * cc[1], rc[2] * cc[0] - rc[0] * cc[2], rc[0] * cc[1] - rc[1] * cc[0]];
  const posAlong = (f) => { const q = (f.pos || '').split('\\').map(Number); return q.length === 3 ? q[0] * nrm[0] + q[1] * nrm[1] + q[2] * nrm[2] : +f.instance || 0; };
  series.sort((a, b) => posAlong(a) - posAlong(b));
  const nz = series.length === 1 ? frames : series.length, n = R * C * nz, data = new Float32Array(n);
  const bits = f0.bits || 16, signed = f0.signed === 1;
  let z = 0;
  for (const f of series) {
    const sl = +f.slope || 1, ic = +f.intercept || 0, bytes = bits / 8, cnt = Math.min(R * C * (series.length === 1 ? frames : 1), f.pixLen / bytes);
    const dv = new DataView(f.buf, f.pixOff, cnt * bytes);
    for (let q = 0; q < cnt; q++) { const raw = bits === 8 ? dv.getUint8(q) : bits === 32 ? (signed ? dv.getInt32(q * 4, true) : dv.getUint32(q * 4, true)) : signed ? dv.getInt16(q * 2, true) : dv.getUint16(q * 2, true); data[z * R * C + q] = raw * sl + ic; }
    z += series.length === 1 ? frames : 1;
  }
  const sp = (f0.spacing || '1\\1').split('\\').map(Number);
  const dz = series.length > 1 ? Math.abs(posAlong(series[1]) - posAlong(series[0])) || +f0.thick || 1 : +f0.thick || 1;
  // DICOM rows run along the column direction cosine: voxel (c, r, k) -> world = pos + c*rc*sx + r*cc*sy + k*nrm*dz
  const M = [0, 1, 2].map((i) => [rc[i] * sp[1], cc[i] * sp[0], nrm[i] * dz, 0]);
  const v = toRAS({ data, dims: [C, R, nz], M, info: {} });
  v.info = { Files: `${series.length} file${series.length > 1 ? 's' : ''}${Object.keys(bySeries).length > 1 ? ` (largest of ${Object.keys(bySeries).length} series)` : ''}`, Modality: f0.modality || '?', 'Series': f0.seriesDesc || '', Scanner: f0.maker || '',
    'Field strength (T)': f0.field || '', Dimensions: `${C} × ${R} × ${nz}`, 'Pixel spacing (mm)': `${sp[0]} × ${sp[1]}`, 'Slice step (mm)': dz.toFixed(3), 'Rescale': `slope ${f0.slope || 1}, intercept ${f0.intercept || 0}${f0.modality === 'CT' ? ' (values in Hounsfield units)' : ''}`,
    'Transfer syntax': f0.ts || '', 'Not read': 'patient name, ID, birth date and sex (DICOM group 0010)' };
  v.modality = f0.modality; v.wl = f0.wc && f0.ww ? [+String(f0.wc).split('\\')[0], +String(f0.ww).split('\\')[0]] : null;
  return v;
}

// ------------------------------------------------------------------ viewer
let V = null, VS = null;
export function scanViewerHtml() {
  return `<section class="card sv-card" id="scan-viewer"><div class="card-h"><h2>🩻 Scan viewer: DICOM and NIfTI, in 3 planes and 3D</h2><small>opens in this browser only · nothing is uploaded</small></div>
    <p class="fine">Open a DICOM series (pick all the files, or a folder) or a NIfTI volume (.nii, .nii.gz). The files are read inside this browser tab: they are <b>not uploaded, not saved and not analysed</b>, and patient name, ID, birth date and sex are not read. For learning and looking only, not for diagnosis. Remove identifying details before you share a screenshot. No file to hand? Open the built-in sample, the MNI-ICBM2009c brain template (CC0).</p>
    <div class="sv-drop" tabindex="0"><b>Drop files or a folder here</b><span class="fine">or</span>
      <label class="ghost-btn">Choose files<input type="file" multiple hidden data-f></label><label class="ghost-btn">Choose a DICOM folder<input type="file" webkitdirectory multiple hidden data-d></label>
      <button class="primary small" data-sample>Open the sample brain MRI</button><span class="fine sv-status"></span></div>
    <div class="sv-main" hidden></div></section>`;
}
export function bindScanViewer(root) {
  const host = root.querySelector('#scan-viewer'); if (!host) return;
  const status = host.querySelector('.sv-status');
  const load = async (files) => {
    try {
      status.textContent = `Reading ${files.length} file${files.length > 1 ? 's' : ''}…`;
      const nii = files.find((f) => /\.nii(\.gz)?$/i.test(f.name));
      let vol;
      if (nii) vol = readNifti(await gunzipMaybe(await nii.arrayBuffer()), nii.name);
      else {
        const parsed = [];
        for (const f of files) { const buf = await f.arrayBuffer(); const d = readDicom(buf, f.name); d.buf = buf; parsed.push(d); }
        vol = dicomVolume(parsed);
      }
      status.textContent = ''; show(host, vol);
    } catch (e) { status.textContent = '⚠ ' + e.message; console.error(e); }
  };
  host.querySelector('[data-f]').onchange = (e) => load([...e.target.files]);
  host.querySelector('[data-d]').onchange = (e) => load([...e.target.files]);
  host.querySelector('[data-sample]').onclick = async () => { try {
    status.textContent = 'Loading the sample…';
    const [S, raw] = await Promise.all([fetch('/meridian-4D/rt/brain/studio/studio.json').then((r) => r.json()), fetch('/meridian-4D/rt/brain/studio/t1.u8.gz').then((r) => r.arrayBuffer()).then(gunzipMaybe)]);
    const u = new Uint8Array(raw), data = Float32Array.from(u);
    status.textContent = '';
    show(host, { data, dims: S.grid, spacing: [1, 1, 1], info: { File: 'MNI-ICBM2009c nonlinear symmetric T1 template (sample)', Licence: 'CC0 (distributed with CerebrA, Manera et al. 2020)', Dimensions: S.grid.join(' × '), 'Voxel size (mm)': '1 × 1 × 1', Note: 'an average of many MRI scans; intensities rescaled to 0–252' } });
  } catch (e) { status.textContent = '⚠ ' + e.message; console.error(e); } };
  const drop = host.querySelector('.sv-drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); };
  drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = async (e) => {
    e.preventDefault(); drop.classList.remove('on');
    const items = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), out = [];
    const walk = async (en) => { if (en.isFile) out.push(await new Promise((r) => en.file(r))); else if (en.isDirectory) { const rd = en.createReader(); let batch; do { batch = await new Promise((r) => rd.readEntries(r)); for (const b of batch) await walk(b); } while (batch.length); } };
    if (items.length) { for (const it of items) await walk(it); load(out); } else load([...e.dataTransfer.files]);
  };
}

function show(host, vol) {
  V = vol;
  const [nx, ny, nz] = vol.dims, sp = vol.spacing, N = vol.data.length;
  const sorted = Float32Array.from(vol.data.filter((_, i) => i % Math.max(1, Math.floor(N / 200000)) === 0)).sort();
  const pct = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const auto = vol.wl || [(pct(0.01) + pct(0.995)) / 2, Math.max(1e-6, pct(0.995) - pct(0.01))];
  VS = { cur: [nx >> 1, ny >> 1, nz >> 1], wl: [...auto], inv: false, meas: null, mode: 'mip', iso: 0.35 };
  const main = host.querySelector('.sv-main'); main.hidden = false;
  main.innerHTML = `<div class="sv-ctl"><label class="fine">Window <select data-pre>${Object.keys(PRESETS).map((k) => `<option>${k}</option>`).join('')}</select></label>
      <label class="fine">Level <input type="number" data-wc value="${auto[0].toFixed(1)}" step="1"></label><label class="fine">Width <input type="number" data-ww value="${auto[1].toFixed(1)}" step="1"></label>
      <label class="fine"><input type="checkbox" data-inv> Invert</label><button class="ghost-btn tiny" data-measure>📏 Measure</button><span class="fine sv-read"></span></div>
    <div class="sv-grid"><div class="sv-planes">${['axial', 'coronal', 'sagittal'].map((p) => `<figure class="bs-sl"><canvas data-pl="${p}"></canvas><figcaption><b>${p}</b><input type="range" data-sr="${p}"><span data-sv="${p}"></span></figcaption></figure>`).join('')}</div>
      <div class="bs-3dwrap"><canvas class="sv-3d"></canvas><div class="sv-3dctl"><label class="fine">3D <select data-mode><option value="mip">maximum intensity (MIP)</option><option value="iso">surface at a threshold</option><option value="dvr">see-through (composite)</option></select></label>
        <label class="fine">Threshold <input type="range" min="2" max="95" value="35" data-iso></label></div></div>
      <aside class="bs-side"><h4>About this scan</h4><table class="e4-table sv-info">${Object.entries(vol.info).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
        <p class="fine">Shown with the right side of the body on the screen's right (L / R / A / P marked on each view), reoriented by the file's own orientation fields. Values at the cursor are the stored values${vol.modality === 'CT' ? ' in Hounsfield units' : ''}.</p></aside></div>`;
  const planes = {
    axial: { w: nx, h: ny, at: (x, y, c) => [x, ny - 1 - y, c[2]], fix: 2, n: nz, sx: sp[0], sy: sp[1] },
    coronal: { w: nx, h: nz, at: (x, y, c) => [x, c[1], nz - 1 - y], fix: 1, n: ny, sx: sp[0], sy: sp[2] },
    sagittal: { w: ny, h: nz, at: (x, y, c) => [c[0], ny - 1 - x, nz - 1 - y], fix: 0, n: nx, sx: sp[1], sy: sp[2] },
  };
  const val = (i, j, k) => vol.data[i + nx * (j + ny * k)];
  const draw = (p) => {
    const P = planes[p], d = P.img.data, [wc, ww] = VS.wl, lo = wc - ww / 2;
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const [i, j, k] = P.at(x, y, VS.cur); let g = ((val(i, j, k) - lo) / ww) * 255; g = g < 0 ? 0 : g > 255 ? 255 : g; if (VS.inv) g = 255 - g; const o = (y * P.w + x) * 4; d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = 255; }
    P.ctx.putImageData(P.img, 0, 0);
    const cx = p === 'sagittal' ? ny - 1 - VS.cur[1] : VS.cur[0], cy = p === 'axial' ? ny - 1 - VS.cur[1] : nz - 1 - VS.cur[2];
    P.ctx.strokeStyle = 'rgba(255,209,102,.7)'; P.ctx.beginPath(); P.ctx.moveTo(cx + 0.5, 0); P.ctx.lineTo(cx + 0.5, P.h); P.ctx.moveTo(0, cy + 0.5); P.ctx.lineTo(P.w, cy + 0.5); P.ctx.stroke();
    P.ctx.fillStyle = 'rgba(255,255,255,.85)'; P.ctx.font = `${Math.max(9, P.w / 22)}px system-ui`;
    if (p !== 'sagittal') { P.ctx.fillText('L', 3, 14); P.ctx.fillText('R', P.w - 12, 14); } else { P.ctx.fillText('A', 3, 14); P.ctx.fillText('P', P.w - 12, 14); }
    if (VS.meas && VS.meas.p === p && VS.meas.a) { const m = VS.meas; P.ctx.strokeStyle = '#ff6b81'; P.ctx.lineWidth = Math.max(1, P.w / 250); P.ctx.beginPath(); P.ctx.moveTo(m.a[0], m.a[1]); P.ctx.lineTo((m.b || m.a)[0], (m.b || m.a)[1]); P.ctx.stroke(); }
    main.querySelector(`[data-sr=${p}]`).value = VS.cur[P.fix]; main.querySelector(`[data-sv=${p}]`).textContent = `${VS.cur[P.fix] + 1} / ${P.n}`;
  };
  const drawAll = () => ['axial', 'coronal', 'sagittal'].forEach(draw);
  for (const [p, P] of Object.entries(planes)) {
    P.cv = main.querySelector(`[data-pl=${p}]`); P.cv.width = P.w; P.cv.height = P.h; P.cv.style.aspectRatio = `${P.w * P.sx} / ${P.h * P.sy}`; P.ctx = P.cv.getContext('2d'); P.img = P.ctx.createImageData(P.w, P.h);
    const r = main.querySelector(`[data-sr=${p}]`); r.min = 0; r.max = P.n - 1; r.oninput = () => { VS.cur[P.fix] = +r.value; drawAll(); };
    const xy = (e) => { const b = P.cv.getBoundingClientRect(); return [Math.floor(((e.clientX - b.left) / b.width) * P.w), Math.floor(((e.clientY - b.top) / b.height) * P.h)]; };
    P.cv.onclick = (e) => {
      const [x, y] = xy(e);
      if (VS.measuring) {
        if (!VS.meas || VS.meas.b || VS.meas.p !== p) VS.meas = { p, a: [x, y] };
        else { VS.meas.b = [x, y]; const dx = (VS.meas.b[0] - VS.meas.a[0]) * P.sx, dy = (VS.meas.b[1] - VS.meas.a[1]) * P.sy; main.querySelector('.sv-read').textContent = `Distance ${Math.hypot(dx, dy).toFixed(1)} mm on the ${p} view`; }
        draw(p); return;
      }
      VS.cur = P.at(x, y, VS.cur); drawAll(); place3D();
    };
    P.cv.onmousemove = (e) => { const [x, y] = xy(e), [i, j, k] = P.at(x, y, VS.cur); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && !VS.measuring) main.querySelector('.sv-read').textContent = `voxel (${i}, ${j}, ${k}) · value ${val(i, j, k).toFixed(1)}`; };
    P.cv.onwheel = (e) => { e.preventDefault(); VS.cur[P.fix] = Math.max(0, Math.min(P.n - 1, VS.cur[P.fix] + Math.sign(e.deltaY))); drawAll(); place3D(); };
  }
  const setWL = () => { VS.wl = [+main.querySelector('[data-wc]').value, Math.max(1e-6, +main.querySelector('[data-ww]').value)]; drawAll(); upload3D(); };
  main.querySelector('[data-pre]').onchange = (e) => { const v = PRESETS[e.target.value] || auto; main.querySelector('[data-wc]').value = v[0]; main.querySelector('[data-ww]').value = v[1]; setWL(); };
  main.querySelector('[data-wc]').onchange = setWL; main.querySelector('[data-ww]').onchange = setWL;
  main.querySelector('[data-inv]').onchange = (e) => { VS.inv = e.target.checked; drawAll(); };
  main.querySelector('[data-measure]').onclick = (e) => { VS.measuring = !VS.measuring; VS.meas = null; e.target.classList.toggle('on', VS.measuring); main.querySelector('.sv-read').textContent = VS.measuring ? 'Click two points on one view' : ''; drawAll(); };

  // ---------- 3D volume rendering (ray marching, WebGL2)
  const cv = main.querySelector('.sv-3d');
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100); cam.up.set(0, 0, 1);
  const oc = new OrbitControls(cam, cv); oc.enableDamping = true;
  const step = Math.max(1, Math.ceil(Math.max(nx, ny, nz) / 256)), dx = Math.ceil(nx / step), dy = Math.ceil(ny / step), dz = Math.ceil(nz / step);
  const tex = new THREE.Data3DTexture(new Uint8Array(dx * dy * dz), dx, dy, dz); tex.format = THREE.RedFormat; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1;
  const ext = new THREE.Vector3(nx * sp[0], ny * sp[1], nz * sp[2]), sc = 1 / Math.max(ext.x, ext.y, ext.z);
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, side: THREE.BackSide, uniforms: { vol: { value: tex }, mode: { value: 0 }, iso: { value: 0.35 }, camLocal: { value: new THREE.Vector3() } },
    vertexShader: `out vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `precision highp float; precision highp sampler3D; in vec3 vPos; out vec4 col; uniform sampler3D vol; uniform int mode; uniform float iso; uniform vec3 camLocal;
      vec2 box(vec3 o, vec3 d){ vec3 t0=(vec3(-0.5)-o)/d, t1=(vec3(0.5)-o)/d; vec3 a=min(t0,t1), b=max(t0,t1); return vec2(max(max(a.x,a.y),a.z), min(min(b.x,b.y),b.z)); }
      void main(){ vec3 d = normalize(vPos - camLocal); vec2 t = box(camLocal, d); t.x = max(t.x, 0.0); if (t.x > t.y) discard;
        float dt = 1.0/400.0; vec3 p = camLocal + d*t.x; float m = 0.0; vec4 acc = vec4(0.0);
        for (float s = t.x; s < t.y; s += dt) { float v = texture(vol, p + 0.5).r;
          if (mode == 0) m = max(m, v);
          else if (mode == 1) { if (v > iso) { vec3 e = vec3(0.004,0.0,0.0); vec3 n = normalize(vec3(texture(vol,p+0.5+e.xyy).r-texture(vol,p+0.5-e.xyy).r, texture(vol,p+0.5+e.yxy).r-texture(vol,p+0.5-e.yxy).r, texture(vol,p+0.5+e.yyx).r-texture(vol,p+0.5-e.yyx).r));
              float l = 0.25 + 0.75*abs(dot(n, normalize(vec3(0.4,-0.6,0.7)))); col = vec4(vec3(0.95,0.88,0.80)*l, 1.0); return; } }
          else { float a = smoothstep(iso, 1.0, v) * 0.08; acc.rgb += (1.0-acc.a) * a * vec3(v, v*0.95, v*0.9); acc.a += (1.0-acc.a) * a; if (acc.a > 0.97) break; }
          p += d*dt; }
        if (mode == 0) { if (m < 0.02) discard; col = vec4(vec3(m), 1.0); } else if (mode == 1) discard; else { if (acc.a < 0.01) discard; col = acc; } }` });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); cube.scale.set(ext.x * sc, ext.y * sc, ext.z * sc); scene.add(cube);
  const plane3 = new THREE.Group(); scene.add(plane3);
  const lineMat = new THREE.LineBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.6 });
  function place3D() {
    plane3.clear();
    const [i, j, k] = VS.cur, S = cube.scale, fx = i / nx - 0.5, fy = j / ny - 0.5, fz = k / nz - 0.5;
    const sq = (pts) => new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((q) => new THREE.Vector3(q[0] * S.x, q[1] * S.y, q[2] * S.z))), lineMat);
    plane3.add(sq([[-0.5, -0.5, fz], [0.5, -0.5, fz], [0.5, 0.5, fz], [-0.5, 0.5, fz]]), sq([[-0.5, fy, -0.5], [0.5, fy, -0.5], [0.5, fy, 0.5], [-0.5, fy, 0.5]]), sq([[fx, -0.5, -0.5], [fx, 0.5, -0.5], [fx, 0.5, 0.5], [fx, -0.5, 0.5]]));
  }
  function upload3D() {
    const [wc, ww] = VS.wl, lo = wc - ww / 2, t = tex.image.data;
    for (let k = 0; k < dz; k++) for (let j = 0; j < dy; j++) for (let i = 0; i < dx; i++) { let g = (val(Math.min(nx - 1, i * step), Math.min(ny - 1, j * step), Math.min(nz - 1, k * step)) - lo) / ww; t[i + dx * (j + dy * k)] = g < 0 ? 0 : g > 1 ? 255 : g * 255; }
    tex.needsUpdate = true;
  }
  main.querySelector('[data-mode]').onchange = (e) => (mat.uniforms.mode.value = { mip: 0, iso: 1, dvr: 2 }[e.target.value]);
  main.querySelector('[data-iso]').oninput = (e) => (mat.uniforms.iso.value = +e.target.value / 100);
  cam.position.set(-1.9, -2.2, 1.2); oc.target.set(0, 0, 0);
  const size = () => { const w = cv.clientWidth, h = cv.clientHeight; if (w && h) { ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } };
  new ResizeObserver(size).observe(cv); size();
  (function loop() { if (V !== vol) return; requestAnimationFrame(loop); if (!cv.offsetParent) return; oc.update(); cube.updateMatrixWorld(); mat.uniforms.camLocal.value.copy(cube.worldToLocal(cam.position.clone())); ren.render(scene, cam); })();
  upload3D(); place3D(); drawAll();
  window.__scan = { V: vol, VS };
}
