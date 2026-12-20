// Form check (video) -> stable tracking, angle boxes, diagonal chains, cues and the countermovement jump.
// 1 Clean   per landmark: left/right swaps repaired by frame-to-frame continuity; single-frame spikes removed (Hampel
//           filter, +-3 frames, 3 x MAD); gaps up to 0.35 s filled linearly; then a zero-lag Butterworth low-pass
//           (2nd order run forward and backward = 4th order, cut-off corrected for the two passes; 6 Hz by default,
//           editable). The jitter before and after (RMS frame-to-frame acceleration of the main joints, px) is reported.
//           Jump events (take-off, landing) are read from the de-spiked but unfiltered feet, so the filter cannot
//           blur them. Between tracked frames the overlay is interpolated.
// 2 Measure Front view (2D): trunk lean, pelvic drop, hip adduction, knee frontal-plane projection angle (valgus +),
//           knee-to-ankle separation ratio. Side view (2D): trunk, hip (signed), knee, shin, elbow, trunk-shin.
//           Oblique / turning camera: 3D flexion angles from the tracker's world landmarks. View is decided per frame.
//           The words (UPRIGHT, LEVEL, VALGUS ...) use this app's own thresholds, shown and editable.
// 3 Chains  Back and front functional lines (Wilke et al. 2016 review, data/anatomy_lab/tissue/chains.json) drawn
//           through tracked points; station positions on the body are approximate (drawn, not measured).
// 4 Jump    Flight time -> jump height H = t^2 x 1.22625 and take-off speed g t / 2 (quoted, PeerJ CC BY); RSImod =
//           jump height / time to take-off (quoted, Sports CC BY); phases unweighting, braking, propulsion from the hip.

const DEG = 57.29578, G = 9.81;
export const THR = { trunk: 5, pelvis: 3, hipAdd: 5, knee: 5, sideTrunk: 5 };
try { Object.assign(THR, JSON.parse(localStorage.getItem('fc-thr') || '{}')); } catch { /* blocked */ }
export const saveThr = () => { try { localStorage.setItem('fc-thr', JSON.stringify(THR)); } catch { /* blocked */ } };

const GROUPS = [[[11, 12], [23, 24]], [[13, 14], [15, 16], [17, 18], [19, 20], [21, 22]], [[25, 26], [27, 28], [29, 30], [31, 32]]];
const KEYJ = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const fin = (v) => Number.isFinite(v);
export const med = (a) => { const s = a.filter(fin).sort((x, y) => x - y); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ------------------------------------------------------------------ filters
function bw2(fc, fs) { const K = Math.tan(Math.PI * fc / fs), q = Math.SQRT2, n = 1 / (1 + q * K + K * K), b0 = K * K * n; return { b: [b0, 2 * b0, b0], a: [2 * (K * K - 1) * n, (1 - q * K + K * K) * n] }; }
function pass(x, c) { const y = new Float64Array(x.length); let x1 = x[0], x2 = x[0], y1 = x[0], y2 = x[0]; for (let i = 0; i < x.length; i++) { const v = c.b[0] * x[i] + c.b[1] * x1 + c.b[2] * x2 - c.a[0] * y1 - c.a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
export function filtfilt(x, fc, fs) { // zero-lag: forward + backward pass; 0.802 = two-pass cut-off correction for 2nd order
  const n = x.length; if (n < 6 || !(fc > 0)) return Float64Array.from(x);
  const fcc = Math.min(fc / 0.802, 0.45 * fs); if (fcc >= 0.45 * fs && fc >= 0.45 * fs) return Float64Array.from(x);
  const c = bw2(fcc, fs), pad = Math.min(n - 1, Math.max(3, Math.round(fs * 0.5))), e = new Float64Array(n + 2 * pad);
  for (let i = 0; i < pad; i++) { e[pad - 1 - i] = 2 * x[0] - x[i + 1]; e[n + pad + i] = 2 * x[n - 1] - x[n - 2 - i]; }
  for (let i = 0; i < n; i++) e[pad + i] = x[i];
  let y = pass(e, c); y.reverse(); y = pass(y, c); y.reverse(); return y.slice(pad, pad + n);
}
function hampel(x, k, floor) { // returns indices of spikes
  const out = [];
  for (let i = 0; i < x.length; i++) {
    if (!fin(x[i])) continue; const w = []; for (let j = i - k; j <= i + k; j++) if (j >= 0 && j < x.length && fin(x[j])) w.push(x[j]);
    if (w.length < 4) continue; const m = med(w), mad = 1.4826 * med(w.map((v) => Math.abs(v - m)));
    if (Math.abs(x[i] - m) > Math.max(3 * mad, floor)) out.push(i);
  }
  return out;
}
function fillGaps(x, maxGap) { let filled = 0; let i = 0; const n = x.length; while (i < n) { if (fin(x[i])) { i++; continue; } let j = i; while (j < n && !fin(x[j])) j++; if (i > 0 && j < n && j - i <= maxGap) { for (let k = i; k < j; k++) x[k] = x[i - 1] + (x[j] - x[i - 1]) * (k - i + 1) / (j - i + 1); filled += j - i; } i = j; } return filled; }
function smoothRuns(x, fc, fs) { const n = x.length, y = Float64Array.from(x); let i = 0; while (i < n) { if (!fin(x[i])) { i++; continue; } let j = i; while (j < n && fin(x[j])) j++; if (j - i >= 6) y.set(filtfilt(x.slice(i, j), fc, fs), i); i = j; } return y; }

// clean every landmark of every frame in place; f.raw = as tracked, f.q = de-spiked + gap-filled (events), f.p = filtered
export function cleanTrack(F, o) {
  const { fps, W, H } = o, fc = o.fc ?? 6, visMin = o.visMin ?? 0.15, maxGap = Math.round((o.gapS ?? 0.35) * fps), n = F.length;
  const st = { swaps: 0, spikes: 0, filled: 0, fc, frames: n, tracked: F.filter((f) => f.raw || f.p).length };
  for (const f of F) if (!f.raw) f.raw = f.p ? f.p.map((q) => [...q]) : null;
  const src = F.map((f) => (f.raw ? f.raw.map((q) => [...q]) : null)), wsrc = F.map((f) => (f.w0 ? f.w0.map((q) => [...q]) : null));
  // 1 left/right swap repair, by continuity with the previous frame (a group swapped in most frames is taken as right)
  const flags = GROUPS.map(() => new Uint8Array(n)); let prev = null;
  const px = (q) => [q[0] * W, q[1] * H], d = (a, b) => Math.hypot(...px(a).map((v, i) => v - px(b)[i]));
  for (let i = 0; i < n; i++) {
    const p = src[i]; if (!p) continue;
    if (prev) GROUPS.forEach((G, g) => { let same = 0, sw = 0; for (const [a, b] of G) { same += d(p[a], prev[a]) + d(p[b], prev[b]); sw += d(p[a], prev[b]) + d(p[b], prev[a]); } if (sw < 0.5 * same && same > 0.02 * H * G.length) { flags[g][i] = 1; for (const [a, b] of G) { [p[a], p[b]] = [p[b], p[a]]; if (wsrc[i]) [wsrc[i][a], wsrc[i][b]] = [wsrc[i][b], wsrc[i][a]]; } } });
    prev = p;
  }
  GROUPS.forEach((G, g) => { const c = flags[g].reduce((a, b) => a + b, 0); st.swaps += Math.min(c, n - c); });
  // 2-4 per landmark: visibility mask, spikes, gaps, filter
  const out = F.map(() => new Array(33)), q = F.map(() => new Array(33)), wout = F.map(() => new Array(33));
  for (let li = 0; li < 33; li++) {
    const xs = src.map((p) => (p && p[li][2] >= visMin ? p[li][0] * W : NaN)), ys = src.map((p) => (p && p[li][2] >= visMin ? p[li][1] * H : NaN));
    const spk = new Set([...hampel(xs, 3, 0.006 * H), ...hampel(ys, 3, 0.006 * H)]); if (KEYJ.includes(li)) st.spikes += spk.size;
    for (const i of spk) { xs[i] = NaN; ys[i] = NaN; }
    const f1 = fillGaps(xs, maxGap); fillGaps(ys, maxGap); if (KEYJ.includes(li)) st.filled += f1;
    const sx = smoothRuns(xs, fc, fps), sy = smoothRuns(ys, fc, fps);
    for (let i = 0; i < n; i++) { const v = src[i] ? src[i][li][2] : 0; q[i][li] = [xs[i] / W, ys[i] / H, v]; out[i][li] = [sx[i] / W, sy[i] / H, v]; }
    if (wsrc.some(Boolean)) for (let k = 0; k < 3; k++) { const a = wsrc.map((w, i) => (w && fin(xs[i]) ? w[li][k] : NaN)); fillGaps(a, maxGap); const s = smoothRuns(a, fc, fps); for (let i = 0; i < n; i++) (wout[i][li] ||= [])[k] = s[i]; }
  }
  for (let i = 0; i < n; i++) { const any = out[i].some((p) => fin(p[0])); F[i].p = any ? out[i] : null; F[i].q = any ? q[i] : null; F[i].w = wsrc.some(Boolean) && any ? wout[i] : null; }
  // jitter: RMS second difference of the main joints, px, raw vs cleaned
  const jit = (get) => { let s = 0, c = 0; for (let i = 1; i < n - 1; i++) for (const li of KEYJ) { const a = get(i - 1, li), b = get(i, li), e = get(i + 1, li); if (!a || !b || !e) continue; const ax = (a[0] - 2 * b[0] + e[0]) * W, ay = (a[1] - 2 * b[1] + e[1]) * H; if (fin(ax) && fin(ay)) { s += ax * ax + ay * ay; c++; } } return c ? Math.sqrt(s / c) : NaN; };
  st.jitterRaw = jit((i, li) => (F[i].raw && F[i].raw[li][2] >= visMin ? F[i].raw[li] : null));
  st.jitterClean = jit((i, li) => (F[i].p && fin(F[i].p[li][0]) && F[i].raw && F[i].raw[li][2] >= visMin ? F[i].p[li] : null));
  return st;
}

// ------------------------------------------------------------------ geometry
export const pt = (f, i, W, H, key = 'p') => { const p = f && f[key] && f[key][i]; return p && fin(p[0]) && fin(p[1]) ? [p[0] * W, p[1] * H] : null; };
const wpt = (f, i) => { const p = f && f.w && f.w[i]; return p && fin(p[0]) && fin(p[1]) && fin(p[2]) ? p : null; };
const mid = (a, b) => (a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null);
const lerp = (a, b, u) => (a && b ? [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u] : null);
export const ang2 = (a, b, c) => { if (!a || !b || !c) return NaN; const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]], dd = Math.hypot(...v1) * Math.hypot(...v2); return dd ? Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / dd))) * DEG : NaN; };
const ang3 = (a, b, c) => { if (!a || !b || !c) return NaN; const v1 = [0, 1, 2].map((k) => a[k] - b[k]), v2 = [0, 1, 2].map((k) => c[k] - b[k]), dd = Math.hypot(...v1) * Math.hypot(...v2); return dd ? Math.acos(Math.max(-1, Math.min(1, v1.reduce((s, v, k) => s + v * v2[k], 0) / dd))) * DEG : NaN; };
const unit = (v) => { const l = Math.hypot(v[0], v[1]); return l ? [v[0] / l, v[1] / l] : [0, 0]; };

// front / side / oblique per frame, with hysteresis: (shoulder width + hip width) / 2 over torso length
export function classifyViews(F, W, H) {
  let v = null; const r = [];
  for (const f of F) {
    const ls = pt(f, 11, W, H), rs = pt(f, 12, W, H), lh = pt(f, 23, W, H), rh = pt(f, 24, W, H);
    const x = ls && rs && lh && rh ? ((Math.abs(ls[0] - rs[0]) + Math.abs(lh[0] - rh[0])) / 2) / (Math.hypot(...[0, 1].map((k) => mid(ls, rs)[k] - mid(lh, rh)[k])) || 1) : NaN;
    r.push(x);
    if (fin(x)) {
      if (v === null) v = x >= 0.42 ? 'front' : x <= 0.24 ? 'side' : 'oblique';
      else if (v === 'front' && x < 0.36) v = x <= 0.24 ? 'side' : 'oblique';
      else if (v === 'side' && x > 0.3) v = x >= 0.42 ? 'front' : 'oblique';
      else if (v === 'oblique') v = x >= 0.42 ? 'front' : x <= 0.24 ? 'side' : 'oblique';
    }
    f.view = v || 'side'; f.vr = x;
  }
  return r;
}

// every measure for one frame -> [{k, lab, v, unit, st, warn, a:[x,y] video px, src}]
export function measuresAt(f, o) {
  const { W, H } = o, view = o.view && o.view !== 'auto' ? o.view : f.view || 'side', out = [];
  const P = (i) => pt(f, i, W, H), add = (k, lab, v, unit, st, a, warn = false, src = '2D') => { if (fin(v) && a) out.push({ k, lab, v, unit, st, a, warn, src }); };
  const ls = P(11), rs = P(12), lh = P(23), rh = P(24), mS = mid(ls, rs), mH = mid(lh, rh);
  const use3d = o.src === '3d' || (o.src !== '2d' && view === 'oblique');
  if (use3d && f.w) {
    const w = (i) => wpt(f, i);
    for (const [s, sh, el, wr, hp, kn, an] of [['L', 11, 13, 15, 23, 25, 27], ['R', 12, 14, 16, 24, 26, 28]]) {
      add(`${s}hip3`, `${s} HIP FLEX`, 180 - ang3(w(sh), w(hp), w(kn)), '°', 'FLEXION', P(hp), false, '3D');
      add(`${s}kn3`, `${s} KNEE FLEX`, 180 - ang3(w(hp), w(kn), w(an)), '°', 'FLEXION', P(kn), false, '3D');
      add(`${s}el3`, `${s} ELBOW FLEX`, 180 - ang3(w(sh), w(el), w(wr)), '°', 'FLEXION', P(el), false, '3D');
    }
    const ws = [0, 1, 2].map((k) => (w(11) && w(12) ? (w(11)[k] + w(12)[k]) / 2 : NaN)), wh = [0, 1, 2].map((k) => (w(23) && w(24) ? (w(23)[k] + w(24)[k]) / 2 : NaN));
    const tv = ws.map((v, k) => v - wh[k]), tl = Math.hypot(...tv); // world y points down
    if (tl) add('trunk3', 'TRUNK FROM VERTICAL', Math.acos(Math.max(-1, Math.min(1, -tv[1] / tl))) * DEG, '°', '', lerp(mH, mS, 0.7), false, '3D');
    return { view, items: out };
  }
  if (view === 'front') {
    if (mS && mH) {
      const t = Math.atan2(mS[0] - mH[0], mH[1] - mS[1]) * DEG, imgRight = ls[0] > rs[0] ? 'L' : 'R', toward = t > 0 ? imgRight : imgRight === 'L' ? 'R' : 'L';
      add('trunk', 'TRUNK LEAN', Math.abs(t), '°', Math.abs(t) <= THR.trunk ? 'UPRIGHT' : `LEAN ${toward}`, lerp(mH, mS, 0.75), Math.abs(t) > THR.trunk);
    }
    if (lh && rh) { const dr = Math.atan2(Math.abs(lh[1] - rh[1]), Math.abs(lh[0] - rh[0])) * DEG, low = lh[1] > rh[1] ? 'L' : 'R'; add('pelvis', 'PELVIC DROP', dr, '°', dr <= THR.pelvis ? 'LEVEL' : `${low} DROP`, mH, dr > THR.pelvis); }
    // frontal-plane measures only while the segment hangs downward in the picture (within 55 deg of straight down);
    // a thigh or shin pointing at / away from the camera (split stance, kneeling) projects to a meaningless angle
    // and while it is not seen end-on: its picture length must be at least 0.55 x torso length (thigh ~0.8-0.9 x torso, shin similar)
    const tor = mS && mH ? Math.hypot(mS[0] - mH[0], mS[1] - mH[1]) : 0;
    const hangs = (a, b) => a && b && Math.abs(Math.atan2(b[0] - a[0], b[1] - a[1])) * DEG < 55 && (!tor || Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.55 * tor);
    for (const [s, hp, ot, kn, an] of [['L', lh, rh, P(25), P(27)], ['R', rh, lh, P(26), P(28)]]) {
      if (!hp || !ot || !kn || !an || !hangs(hp, kn) || !hangs(kn, an)) continue; // whole leg must hang (rear leg of a split stance is skipped)
      const u = unit([ot[0] - hp[0], ot[1] - hp[1]]); let dn = [-u[1], u[0]]; if (dn[1] < 0) dn = [u[1], -u[0]];
      const fv = unit([kn[0] - hp[0], kn[1] - hp[1]]), ad = Math.atan2(fv[0] * u[0] + fv[1] * u[1], fv[0] * dn[0] + fv[1] * dn[1]) * DEG;
      add(`${s}hipadd`, `${s} HIP ADD`, ad, '°', ad > THR.hipAdd ? 'ADDUCTION' : ad < -THR.hipAdd ? 'ABDUCTION' : 'NEUTRAL', hp, Math.abs(ad) > THR.hipAdd);
      {
        const fl = 180 - ang2(hp, kn, an), ha = [an[0] - hp[0], an[1] - hp[1]], L2 = ha[0] ** 2 + ha[1] ** 2, tt = L2 ? ((kn[0] - hp[0]) * ha[0] + (kn[1] - hp[1]) * ha[1]) / L2 : 0;
        const pr = [hp[0] + ha[0] * tt, hp[1] + ha[1] * tt], m = (kn[0] - pr[0]) * u[0] + (kn[1] - pr[1]) * u[1], v = m > 0 ? fl : -fl;
        add(`${s}knee`, `${s} KNEE VAL`, v, '°', v > THR.knee ? 'VALGUS' : v < -THR.knee ? 'VARUS' : 'NEUTRAL', kn, Math.abs(v) > THR.knee);
      }
    }
    const lk = P(25), rk = P(26), la = P(27), ra = P(28);
    if (lk && rk && la && ra && hangs(lk, la) && hangs(rk, ra) && Math.abs(la[0] - ra[0]) > 2) add('kasr', 'KNEE / ANKLE WIDTH', Math.abs(lk[0] - rk[0]) / Math.abs(la[0] - ra[0]), '', 'KASR', mid(lk, rk));
    return { view, items: out };
  }
  // side view
  const nose = P(0), ear = mid(P(7), P(8)) || P(7) || P(8);
  let face = nose && ear ? Math.sign(nose[0] - ear[0]) : 0;
  if (!face) { const he = P(o.side ? 30 : 29), to = P(o.side ? 32 : 31); face = he && to ? Math.sign(to[0] - he[0]) : 1; }
  let trunk = NaN;
  if (mS && mH) { trunk = Math.atan2(mS[0] - mH[0], mH[1] - mS[1]) * DEG * face; add('strunk', 'TRUNK', Math.abs(trunk), '°', Math.abs(trunk) <= THR.sideTrunk ? 'UPRIGHT' : trunk > 0 ? 'FORWARD' : 'BACKWARD', lerp(mH, mS, 0.75)); }
  const legs = [['L', 11, 23, 25, 27], ['R', 12, 24, 26, 28]];
  const near = o.side ? 'R' : 'L', shins = [];
  for (const [s, sh, hp, kn, an] of legs) {
    const vis = f.raw && f.raw[kn] ? f.raw[kn][2] : 1; if (s !== near && vis < 0.35) continue;
    const S1 = P(sh), Hp = P(hp), K = P(kn), A = P(an);
    if (Hp && K && (mS || S1)) {
      const up = unit([(mS || S1)[0] - Hp[0], (mS || S1)[1] - Hp[1]]), dn = [-up[0], -up[1]], th = unit([K[0] - Hp[0], K[1] - Hp[1]]);
      const sgn = Math.atan2(dn[0] * th[1] - dn[1] * th[0], dn[0] * th[0] + dn[1] * th[1]) * DEG * -face; // forward = flexion
      add(`${s}shp`, `${s} HIP`, sgn, '°', sgn > 5 ? 'FLEXION' : sgn < -5 ? 'EXTENSION' : 'NEUTRAL', Hp);
    }
    add(`${s}skn`, `${s} KNEE`, 180 - ang2(Hp, K, A), '°', 'FLEXION', K);
    if (K && A) { const sh2 = Math.atan2(K[0] - A[0], A[1] - K[1]) * DEG * face; add(`${s}shin`, `${s} SHIN`, sh2, '°', sh2 > 0 ? 'FORWARD' : 'BACK', A); shins.push([Math.abs(sh2), sh2, Hp, K]); }
  }
  // trunk-shin alignment on the more upright shin (the standing / front leg), only while that shin is within 50 deg of vertical
  shins.sort((p, q) => p[0] - q[0]);
  if (shins[0] && shins[0][0] < 50 && fin(trunk)) { const [, sh2, Hp, K] = shins[0]; add('tsh', 'TRUNK – SHIN', trunk - sh2, '°', Math.abs(trunk - sh2) <= 5 ? 'PARALLEL' : trunk > sh2 ? 'TRUNK AHEAD' : 'SHIN AHEAD', lerp(Hp, K, 0.5)); }
  const sh = near === 'L' ? 11 : 12; add(`${near}sel`, `${near} ELBOW`, 180 - ang2(P(sh), P(sh + 2), P(sh + 4)), '°', 'FLEXION', P(sh + 2));
  return { view, items: out };
}

// ------------------------------------------------------------------ drawing
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];
export function drawSkeleton(ctx, f, X, W, H, lw, col = 'rgba(70,140,255,.95)') {
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = lw * 1.25;
  for (const [a, b] of BONES) { const pa = pt(f, a, W, H), pb = pt(f, b, W, H); if (!pa || !pb) continue; ctx.beginPath(); ctx.moveTo(...X(pa)); ctx.lineTo(...X(pb)); ctx.stroke(); }
  const ls = pt(f, 11, W, H), rs = pt(f, 12, W, H), nose = pt(f, 0, W, H);
  if (ls && rs && nose) { const m = X(mid(ls, rs)), nn = X(nose); ctx.beginPath(); ctx.moveTo(...m); ctx.lineTo(nn[0], nn[1] + (m[1] - nn[1]) * 0.35); ctx.stroke(); }
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { const p = pt(f, i, W, H); if (!p) continue; const [x, y] = X(p); ctx.fillStyle = '#0b1020'; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.arc(x, y, lw * 1.9, 0, 6.283); ctx.fill(); ctx.stroke(); }
  ctx.restore();
}

// boxes in two columns beside the body, each tied to its joint by a leader line; positions eased between paints
export function drawCallouts(ctx, items, X, box, mem, o = {}) {
  if (!items.length) return;
  const bw = Math.max(132, Math.min(270, 0.27 * box.w)), u = bw / 200, bh = 64 * u, gap = 7 * u;
  const A = items.map((it) => ({ ...it, c: X(it.a) })), xs = A.map((a) => a.c[0]), cx = o.cx ?? (Math.min(...xs) + Math.max(...xs)) / 2;
  const bx0 = o.bodyBox ? o.bodyBox[0] : Math.min(...xs), bx1 = o.bodyBox ? o.bodyBox[2] : Math.max(...xs);
  const colL = Math.max(box.x + 8, bx0 - 30 * u - bw), colR = Math.min(box.x + box.w - 8 - bw, bx1 + 30 * u);
  const cols = { L: A.filter((a) => a.c[0] < cx), R: A.filter((a) => a.c[0] >= cx) };
  // keep the columns balanced: the boxes whose joints sit nearest the middle move to the shorter column
  while (Math.abs(cols.L.length - cols.R.length) > 1) { const [from, to] = cols.L.length > cols.R.length ? ['L', 'R'] : ['R', 'L']; cols[from].sort((p, q) => Math.abs(q.c[0] - cx) - Math.abs(p.c[0] - cx)); cols[to].push(cols[from].pop()); }
  for (const [side, list] of Object.entries(cols)) {
    list.sort((a, b) => a.c[1] - b.c[1]); let y = box.y + 8;
    for (const a of list) { a.ty = Math.max(a.c[1] - bh / 2, y); y = a.ty + bh + gap; }
    let lim = box.y + box.h - 8; for (let i = list.length - 1; i >= 0; i--) { list[i].ty = Math.min(list[i].ty, lim - bh); lim = list[i].ty - gap; }
    for (const a of list) a.tx = side === 'L' ? colL : colR;
  }
  const k = o.jump ? 1 : o.ease ?? 0.3;
  ctx.save(); const fs = (s, w = 600) => `${w} ${Math.round(s)}px Inter, Segoe UI, system-ui, sans-serif`;
  for (const a of A) {
    const m = mem[a.k] || (mem[a.k] = { x: a.tx, y: a.ty }); m.x += (a.tx - m.x) * k; m.y += (a.ty - m.y) * k;
    const left = m.x + bw / 2 < a.c[0], ex = left ? m.x + bw : m.x, ey = m.y + bh / 2;
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = Math.max(1, 1.4 * u); ctx.setLineDash([4 * u, 4 * u]);
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(a.c[0], a.c[1]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(a.c[0], a.c[1], 3.6 * u, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(9,12,22,.80)'; rr(ctx, m.x, m.y, bw, bh, 7 * u + 2); ctx.fill();
    ctx.strokeStyle = a.warn ? 'rgba(255,176,32,.95)' : 'rgba(255,255,255,.22)'; ctx.lineWidth = a.warn ? 2 : 1; ctx.stroke();
    ctx.fillStyle = a.warn ? '#ffb020' : '#7fd3ff'; ctx.fillRect(m.x, m.y + 6, 3, bh - 12);
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgba(220,228,245,.86)'; ctx.font = fs(14 * u, 700);
    ctx.fillText(a.lab + (a.src === '3D' ? ' · 3D' : ''), m.x + 10, m.y + bh * 0.34);
    const r0 = Math.round(a.v), val = a.unit === '°' ? `${r0 < 0 ? '−' : ''}${Math.abs(r0)}°` : a.v.toFixed(2);
    ctx.fillStyle = '#fff'; ctx.font = fs(30 * u, 800); ctx.fillText(val, m.x + 10, m.y + bh * 0.86);
    if (a.st) { ctx.font = fs(12.5 * u, 800); ctx.fillStyle = a.warn ? '#ffb020' : '#8fe3b0'; const w = ctx.measureText(a.st).width; ctx.fillText(a.st, m.x + bw - w - 8, m.y + bh * 0.84); }
  }
  ctx.restore();
}

// diagonal chains drawn through tracked points
export function chainPoints(f, W, H, arm) { // arm 'L' or 'R' = the side the line starts on; ends on the opposite leg
  const P = (i) => pt(f, i, W, H), sa = arm === 'L' ? 11 : 12, ea = sa + 2, hb = arm === 'L' ? 24 : 23, kb = hb + 2;
  const S1 = P(sa), E1 = P(ea), Hb = P(hb), Kb = P(kb), mS = mid(P(11), P(12)), mH = mid(P(23), P(24));
  if (!S1 || !Hb || !Kb || !mS || !mH) return null;
  const hum = E1 ? lerp(S1, E1, 0.2) : S1;
  return {
    bfl: [[hum, 'Latissimus dorsi'], [lerp(mH, mS, 0.22), 'Thoracolumbar fascia'], [Hb, `Gluteus maximus (${arm === 'L' ? 'R' : 'L'})`], [lerp(Hb, Kb, 0.92), `Vastus lateralis (${arm === 'L' ? 'R' : 'L'})`]],
    ffl: [[hum, 'Pectoralis major'], [lerp(mH, mS, 0.42), 'Rectus sheath'], [lerp(mH, Hb, 0.35), ''], [lerp(Hb, Kb, 0.45), `Adductor longus (${arm === 'L' ? 'R' : 'L'})`]],
  };
}
export function drawChain(ctx, pts, X, sc0, col, labels, box) {
  if (!pts) return; const C = pts.map(([p]) => X(p)), sc = box ? Math.max(0.66, Math.min(1.35, (0.27 * box.w) / 200)) : sc0;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = col; ctx.shadowBlur = 14 * sc; ctx.strokeStyle = col; ctx.lineWidth = 5 * sc + 1.5; ctx.globalAlpha = 0.9;
  ctx.beginPath(); C.forEach((c, i) => (i ? ctx.lineTo(...c) : ctx.moveTo(...c))); ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2 * sc + 0.5; ctx.beginPath(); C.forEach((c, i) => (i ? ctx.lineTo(...c) : ctx.moveTo(...c))); ctx.stroke();
  const fs = Math.round(15 * sc);
  pts.forEach(([, name], i) => {
    const [x, y] = C[i]; ctx.fillStyle = '#0b1020'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6 * sc + 2, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 2.6 * sc + 1, 0, 6.283); ctx.fill();
    if (labels && name) { ctx.font = `700 ${fs}px Inter, Segoe UI, sans-serif`; const w = ctx.measureText(name).width + 12, lx = x + 12 * sc + 4, ly = y - fs; ctx.fillStyle = 'rgba(255,255,255,.93)'; rr(ctx, lx, ly, w, fs + 8, 6); ctx.fill(); ctx.fillStyle = '#121826'; ctx.fillText(name, lx + 6, ly + fs + 1); }
  });
  ctx.restore();
}

// user cues: white pills tied to a joint
export const CUE_AT = { head: [0], chest: [11, 12], pelvis: [23, 24], 'L shoulder': [11], 'R shoulder': [12], 'L elbow': [13], 'R elbow': [14], 'L wrist': [15], 'R wrist': [16], 'L hip': [23], 'R hip': [24], 'L knee': [25], 'R knee': [26], 'L ankle': [27], 'R ankle': [28], 'L foot': [31], 'R foot': [32] };
export function cueAnchor(f, W, H, at) { const ids = CUE_AT[at] || [0], ps = ids.map((i) => pt(f, i, W, H)).filter(Boolean); if (!ps.length) return null; return [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length]; }
export function drawCues(ctx, cues, f, W, H, X, box, mem, o = {}) {
  const sc = Math.max(0.66, Math.min(1.35, (0.27 * box.w) / 200)), fs = Math.round(16 * sc); ctx.save(); ctx.font = `700 ${fs}px Inter, Segoe UI, sans-serif`;
  const A = cues.map((c) => { const a = cueAnchor(f, W, H, c.at); return a && { c, a: X(a), w: ctx.measureText(c.text).width + 16 }; }).filter(Boolean);
  const cx = o.cx ?? box.x + box.w / 2, k = o.jump ? 1 : 0.3;
  for (const side of ['L', 'R']) {
    const list = A.filter((x) => (side === 'L' ? x.a[0] < cx : x.a[0] >= cx)).sort((p, q) => p.a[1] - q.a[1]); let y = box.y + 6;
    for (const x of list) { x.ty = Math.max(x.a[1] - fs * 1.6, y); y = x.ty + fs + 14; x.tx = side === 'L' ? Math.max(box.x + 6, x.a[0] - 70 * sc - x.w) : Math.min(box.x + box.w - 6 - x.w, x.a[0] + 70 * sc); }
  }
  if (o.boxes) { // the side columns belong to the angle boxes: cues sit just above their joint, stacked upward if they meet
    const placed = []; for (const x of [...A].sort((p, q) => q.a[1] - p.a[1])) { x.tx = Math.max(box.x + 4, Math.min(box.x + box.w - 4 - x.w, x.a[0] - x.w / 2)); x.ty = x.a[1] - fs * 3; for (const p of placed) if (x.tx < p.tx + p.w && p.tx < x.tx + x.w && x.ty < p.ty + fs + 10 && p.ty < x.ty + fs + 10) x.ty = p.ty - fs - 14; placed.push(x); }
  }
  for (const x of A) {
    const m = mem[`cue${x.c.id}`] || (mem[`cue${x.c.id}`] = { x: x.tx, y: x.ty }); m.x += (x.tx - m.x) * k; m.y += (x.ty - m.y) * k;
    const left = m.x + x.w / 2 < x.a[0], ex = left ? m.x + x.w : m.x, ey = m.y + (fs + 8) / 2;
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(...x.a); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x.a[0], x.a[1], 3.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(ctx, m.x, m.y, x.w, fs + 8, (fs + 8) / 2); ctx.fill(); ctx.fillStyle = '#111827'; ctx.fillText(x.c.text, m.x + 8, m.y + fs + 1);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ countermovement jump
// events from the de-spiked unfiltered feet (f.q); hip trace from the filtered points (f.p)
export function findJumps(F, o) {
  const { fps, W, H } = o, n = F.length, dt = 1 / fps;
  const hipY = F.map((f) => { const m = mid(pt(f, 23, W, H), pt(f, 24, W, H)); return m ? m[1] : NaN; });
  const foot = F.map((f) => { const ys = [27, 28, 29, 30, 31, 32].map((i) => pt(f, i, W, H, 'q')).filter(Boolean).map((p) => p[1]); return ys.length >= 4 ? Math.max(...ys) : NaN; });
  const leg = med(F.map((f) => { const h = pt(f, 23, W, H), a = pt(f, 27, W, H); return h && a ? Math.hypot(h[0] - a[0], h[1] - a[1]) : NaN; }));
  const ground = med(foot), th = 0.035 * leg, eps = 0.012 * leg;
  if (!fin(ground) || !fin(leg)) return { jumps: [], ground, leg, hipY, foot };
  const air = foot.map((y) => fin(y) && y < ground - th), runs = [];
  for (let i = 0; i < n;) { if (!air[i]) { i++; continue; } let j = i; while (j + 1 < n && (air[j + 1] || (air[j + 2] && j + 2 < n))) j++; if ((j - i + 1) * dt >= 0.1) runs.push([i, j]); i = j + 1; }
  const cross = (i, dir) => { // time where height above ground crosses eps, between frames i and i+dir
    for (let k = i; k >= 1 && k < n - 1; k -= dir) { const h1 = ground - foot[k], h0 = ground - foot[k - dir]; if (fin(h0) && fin(h1) && h0 <= eps && h1 > eps) return (k - dir + (eps - h0) / (h1 - h0) * dir) * dt; }
    return i * dt;
  };
  const jumps = []; let lastLand = 0;
  for (const [i0, i1] of runs) {
    if (i0 <= 1 || i1 >= n - 2) continue; // take-off or landing outside the clip: flight time unknown
    const tTO = cross(i0, 1), tL = cross(i1, -1), flight = tL - tTO; if (!(flight > 0.08 && flight < 1.2)) continue; // a person's jump flight; longer = a cut or the feet leaving the picture
    const iTO = Math.round(tTO * fps), iL = Math.min(n - 1, Math.round(tL * fps));
    let iB = -1; for (let i = Math.max(Math.round(lastLand * fps), iTO - Math.round(1.6 * fps)); i < iTO; i++) if (fin(hipY[i]) && (iB < 0 || hipY[i] > hipY[iB])) iB = i;
    const w0 = Math.max(lastLand > 0 ? Math.round(lastLand * fps) + Math.round(0.4 * fps) : 0, iB - Math.round(1.6 * fps)), w1 = Math.max(w0 + 1, iB - Math.round(0.45 * fps));
    let base = med(hipY.slice(w0, w1)); if (!fin(base)) base = med(hipY.slice(0, Math.round(0.3 * fps)));
    let iOn = iB; while (iOn > w0 && fin(hipY[iOn]) && hipY[iOn] > base + 0.02 * leg) iOn--;
    let iV = iOn, vmax = -1e9; for (let i = Math.max(1, iOn); i < iB; i++) { const v = (hipY[i + 1] - hipY[i - 1]) / (2 * dt); if (v > vmax) { vmax = v; iV = i; } }
    let iApex = iTO; for (let i = iTO; i <= iL; i++) if (hipY[i] < hipY[iApex]) iApex = i;
    let iLB = iL; for (let i = iL; i < Math.min(n, iL + Math.round(0.8 * fps)); i++) if (hipY[i] > hipY[iLB]) iLB = i;
    if (!(base - hipY[iApex] > 0.03 * leg)) continue; // the hip must rise above standing while the feet are off the floor
    const partial = iOn <= w0 || iB <= 0, jh = 1.22625 * flight * flight, ttt = partial ? NaN : tTO - iOn * dt;
    jumps.push({ n: jumps.length + 1, tOn: iOn * dt, tV: iV * dt, tB: iB * dt, tTO, tApex: iApex * dt, tL, tLB: iLB * dt, flight, jh, vto: G * flight / 2, ttt, rsi: ttt > 0 ? jh / ttt : NaN,
      depthPx: hipY[iB] - base, risePx: base - hipY[iApex], base, iB, iLB, iL, iTO, partial });
    lastLand = iLB * dt;
  }
  return { jumps, ground, leg, hipY, foot, th };
}
export const phaseAt = (J, t) => { for (const j of J) { if (t < j.tOn - 0.05 || t > j.tLB + 0.3) continue; if (t < j.tOn) return ''; if (t < j.tV) return 'UNWEIGHTING'; if (t < j.tB) return 'BRAKING'; if (t < j.tTO) return 'PROPULSION'; if (t < j.tL) return 'FLIGHT'; if (t <= j.tLB) return 'LANDING'; return 'STABILISING'; } return ''; };
export const PHASE_COL = { UNWEIGHTING: '#7aa2ff', BRAKING: '#ffb020', PROPULSION: '#4be37a', FLIGHT: '#5ee7ff', LANDING: '#ff6b9a' };

// frame-rate resolution of flight-time jump height: +-1 frame of flight time
export const jhResolution = (flight, fps) => 1.22625 * (2 * flight * (1 / fps)) * 100; // cm

export const QUOTES = {
  jh: { q: 'Subsequently, the formula H = t2 * 1.22625 is used to calculate the height of the jump.', cite: 'Reliability and validity of "My Jump 2" application for countermovement jump free arm and interlimb jump symmetry …, PeerJ 2024', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11244033/', lic: 'CC BY 4.0' },
  vto: { q: 'The takeoff speed is estimated from the flight time (t) and the gravity acceleration (g) using the equation (gt/2) (Balsalobre-Fernández, Glaister & Lockey, 2015).', cite: 'Validity and reliability of My Jump 2® app to measure the vertical jump on elite women beach volleyball players, PeerJ 2024', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11104343/', lic: 'CC BY 4.0' },
  rsi: { q: 'A modified reactive strength index (RSImod) was calculated as the jump height divided by movement time [23].', cite: 'McMahon, Rej, Comfort. Sex Differences in Countermovement Jump Phase Characteristics, Sports 2017', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5969005/', lic: 'CC BY' },
  mt: { q: 'TTT = movement duration, which includes the entire countermovement unweighting phase, braking, and propulsive phase of the CMJ jump', cite: 'Vieira & Tufano. Reactive strength index-modified: reliability …, Biology of Sport 2021', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8329976/', lic: 'CC BY-NC 3.0' },
  prop: { q: 'The propulsive phase of each jump began at the end of the braking phase, when the jumper’s velocity was closest to zero (3), and ended with take-off.', cite: 'Smith, Lamont, Barefoot. Comparison of Different Take-off Thresholds When Assessing Vertical Jump Performance, Int J Exerc Sci 2024', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11166131/', lic: 'CC BY-ND 4.0' },
  kasr: { q: 'KASR and KSD showed excellent correlation (ICC: 0.96; 95% CI: 0.82–0.98 and ICC: 0.94; 95% CI: 0.90–0.96, respectively) with the 3D system, while both methods of frontal plane projection angle showed poor to moderate correlation (ICC: 0–0.57) with the 3D system.', cite: 'Ortiz et al. Reliability and concurrent validity between two-dimensional and three-dimensional evaluations of knee valgus during drop jumps, Open Access J Sports Med 2016', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4890697/', lic: 'CC BY-NC 3.0' },
  ksd: { q: 'Finally, the KSD was expressed as the difference between lateral femoral epicondyles during peak knee flexion (d2) and initial contact (d1) (KSD = d2 – d1).', cite: 'Ortiz et al. 2016, Open Access J Sports Med', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4890697/', lic: 'CC BY-NC 3.0' },
  filt: { q: 'The obtained marker position data were subjected to a 6-Hz low-pass filter (Butterworth fourth-order filter).', cite: 'Reliability and validity of knee valgus angle calculation at single-leg drop landing by posture estimation using machine learning, Heliyon 2024', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11399566/', lic: 'CC BY-NC-ND 4.0' },
};
