// Training 4D -> Form check (video). Everything runs in this browser: the clip is never uploaded or stored.
// 1 Track   MediaPipe Pose (on-device) reads the clip frame by frame: shoulder, elbow, wrist, hip, knee, ankle, heel, toe.
// 2 Measure The bar is followed through a body point (wrist; shoulder for the back squat), so "bar" numbers are the
//           hand / shoulder path, not a tracked barbell. Pixels become centimetres only after a calibration the user
//           makes on a still frame (their height: click head top and heel; or a competition disc: click its top and
//           bottom, 450 mm per IPF/IWF, data/anatomy_lab/exercises/equipment.json). Without one, lengths and speeds stay hidden.
// 3 Score   Each rep is checked against competition rules of performance quoted unchanged from the IPF Technical
//           Rulebook 2026 and IWF TCRR 2024 (data/anatomy_lab/biomech/form_rules.json, tools/form_check_build.py).
//           The pass / fail tolerance for 2D video is this app's own setting (shown, editable). Score = checks passed
//           / checks that could be measured x 100. Velocity context (MVT, velocity-loss thresholds) is quoted from
//           CC BY articles and is not scored.
// 4 Video   Overlay: segments green where the rep passes the rule that segment carries, red where it fails; joint
//           angles; dotted bar path; side panel. "Ghost" = the user's own best rep of this clip (highest score, then
//           fastest), time-matched onto every rep; it is not an ideal model. Export MP4 where the browser can record
//           MP4, otherwise WebM. 5 Report: one printable page. Not a medical or coaching assessment.
import { esc, header } from './training.js';
import * as M from './fc_motion.js';

const $ = (s, r = document) => r.querySelector(s);
const L = { nose: 0, sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28], he: [29, 30], to: [31, 32] };
const S = { rules: null, ex: 'squat', file: null, url: '', W: 0, H: 0, dur: 0, fps: 30, frames: [], side: 0, mpp: 0, calib: null, reps: [], best: -1, tol: {}, model: 'full', busy: false, user: { name: '', brand: '' },
  fc: 6, view: 'auto', src: 'auto', boxes: true, chain: 'off', chainLab: true, cues: [], mem: {}, jumps: null, stats: null, chains: null, series: null, chartKeys: null };
// movements without a rule set: angles, chains and (jump) events only, no score
const EXTRA = [
  { id: 'cmj', name: 'Countermovement jump (CMJ)', view: 'front or side, whole body and the floor in frame, phone still (60 frames/s if the phone can)', checks: [] },
  { id: 'move', name: 'Any movement (lunge, split squat, step-up, landing, walk …)', view: 'any view; the camera may move or turn around the athlete', checks: [] },
];
let lm = null;

async function rules() {
  if (S.rules) return S.rules;
  const r = await fetch('/meridian-4D/rt/biomech/form_rules.json'); if (!r.ok) throw new Error('Form rules not built (tools/form_check_build.py)');
  S.rules = await r.json(); return S.rules;
}
const EX = () => S.rules.exercises.find((e) => e.id === S.ex) || EXTRA.find((e) => e.id === S.ex);
const FREE = () => S.ex === 'cmj' || S.ex === 'move';
const tolOf = (c) => ({ ...c.tol, ...(S.tol[`${S.ex}.${c.id}`] || {}) });

// ---------------------------------------------------------------- geometry
const P = (f, k) => { const i = Array.isArray(L[k]) ? L[k][S.side] : L[k]; const p = f && f.p && f.p[i]; return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0] * S.W, p[1] * S.H] : null; };
const ang = (a, b, c) => { if (!a || !b || !c) return NaN; const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]]; const d = Math.hypot(...v1) * Math.hypot(...v2); return d ? Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d))) * 57.29578 : NaN; };
const knee = (f) => ang(P(f, 'hip'), P(f, 'kn'), P(f, 'an'));
const elbow = (f) => ang(P(f, 'sh'), P(f, 'el'), P(f, 'wr'));
const hipA = (f) => ang(P(f, 'sh'), P(f, 'hip'), P(f, 'kn'));
const trunk = (f) => { const s = P(f, 'sh'), h = P(f, 'hip'); return s && h ? Math.abs(Math.atan2(s[0] - h[0], h[1] - s[1])) * 57.29578 : NaN; };
const barKey = () => (S.ex === 'squat' ? 'sh' : FREE() ? 'hip' : 'wr');
const bar = (f) => P(f, barKey());
const cm = (px) => (S.mpp ? px * S.mpp * 100 : NaN);

// ---------------------------------------------------------------- tracking
async function landmarker() {
  if (lm && lm.model === S.model) return lm.obj;
  const { FilesetResolver, PoseLandmarker } = await import('/meridian-4D/rt/vendor/mediapipe/vision_bundle.mjs');
  const fs = await FilesetResolver.forVisionTasks('/meridian-4D/rt/vendor/mediapipe/wasm');
  const mk = (delegate) => PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: `/meridian-4D/rt/models/pose_landmarker_${S.model}.task`, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  let obj; try { obj = await mk('GPU'); } catch { obj = await mk('CPU'); }
  lm = { model: S.model, obj }; return obj;
}
const seek = (v, t) => new Promise((res) => {
  if (Math.abs(v.currentTime - t) < 1e-4 && v.readyState >= 2) { res(); return; }
  let done = false; const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); clearTimeout(to); res(); };
  const to = setTimeout(fin, 3000); v.addEventListener('seeked', fin); v.currentTime = t;
});

async function track(onProg) {
  const v = $('#fc-video'), det = await landmarker(), n = Math.max(1, Math.floor(S.dur * S.fps));
  S.frames = []; let miss = 0;
  for (let i = 0; i < n; i++) {
    const t = Math.min(S.dur - 0.001, i / S.fps); await seek(v, t);
    const r = det.detectForVideo(v, Math.round(t * 1000) + 1);
    const lmk = r.landmarks && r.landmarks[0];
    const wl = r.worldLandmarks && r.worldLandmarks[0];
    if (lmk) S.frames.push({ t, p: lmk.map((q) => [q.x, q.y, q.visibility ?? 1]), w0: wl ? wl.map((q) => [q.x, q.y, q.z]) : null }); else { S.frames.push({ t, p: null }); miss++; }
    if (i % 5 === 0) onProg(i + 1, n);
  }
  onProg(n, n);
  // the side nearer the camera: higher mean visibility of shoulder, hip, knee, ankle
  const vis = [0, 1].map((s) => S.frames.reduce((a, f) => a + (f.p ? [L.sh, L.hip, L.kn, L.an].reduce((b, k) => b + f.p[k[s]][2], 0) : 0), 0));
  S.side = vis[1] > vis[0] ? 1 : 0;
  clean();
  return { n, miss };
}
// swaps repaired, spikes removed, gaps filled, zero-lag Butterworth at S.fc Hz (fc_motion.js); views per frame
function clean() {
  S.stats = M.cleanTrack(S.frames, { fps: S.fps, W: S.W, H: S.H, fc: S.fc });
  M.classifyViews(S.frames, S.W, S.H); S.mem = {};
}

// ---------------------------------------------------------------- reps
function findReps() {
  const F = S.frames.filter((f) => f.p), h = F.map((f) => -bar(f)[1]);
  if (F.length < 10) return [];
  const R = Math.max(...h) - Math.min(...h), th = Math.max(R * 0.3, 1);
  // alternating extrema with hysteresis
  // turning points with hysteresis: follow the running high and low; a turn is confirmed once the signal has moved
  // th away from it. The clip's first and last frames count as turning points too.
  const ext = []; let dir = 0, hi = 0, lo = 0;
  for (let i = 1; i < h.length; i++) {
    if (h[i] > h[hi]) hi = i; if (h[i] < h[lo]) lo = i;
    if (dir >= 0 && h[hi] - h[i] > th && (dir === 1 || hi > lo || h[hi] - h[lo] > th)) { if (dir === 0 && lo < hi) ext.push({ i: lo, top: false }); ext.push({ i: hi, top: true }); dir = -1; lo = i; }
    else if (dir <= 0 && h[i] - h[lo] > th && (dir === -1 || lo > hi || h[hi] - h[lo] > th)) { if (dir === 0 && hi < lo) ext.push({ i: hi, top: true }); ext.push({ i: lo, top: false }); dir = 1; hi = i; }
  }
  if (dir === 1) ext.push({ i: hi, top: true }); else if (dir === -1) ext.push({ i: lo, top: false });
  // keep only turning points at the ends of the movement (tops in the highest 35 % of the range, bottoms in the lowest
  // 35 %; the clip's first and last turning points always count): a drop half-way up (tracker glitch, re-grip) is not
  // a rep boundary. Then merge neighbours of the same kind.
  const h0 = Math.min(...h), ends = ext.filter((x, k) => k === 0 || k === ext.length - 1 || (x.top ? h[x.i] >= h0 + 0.65 * R : h[x.i] <= h0 + 0.35 * R)), merged = [];
  for (const x of ends) { const p = merged[merged.length - 1]; if (p && p.top === x.top) { if (x.top ? h[x.i] > h[p.i] : h[x.i] < h[p.i]) merged[merged.length - 1] = x; } else merged.push(x); }
  ext.length = 0; ext.push(...merged);
  const downFirst = S.ex === 'squat' || S.ex === 'bench' || FREE(); // eccentric first: top -> bottom -> top
  const reps = [];
  for (let e = 0; e + 2 < ext.length; e++) {
    const [a, b, c] = ext.slice(e, e + 3);
    if (downFirst ? (a.top && !b.top && c.top) : (!a.top && b.top && !c.top)) {
      reps.push(downFirst ? { s: a.i, bot: b.i, top: c.i, e: c.i, ecc: [a.i, b.i], con: [b.i, c.i] } : { s: a.i, bot: a.i, top: b.i, e: c.i, ecc: [b.i, c.i], con: [a.i, b.i] });
      e += 1;
    }
  }
  // drop partial or glitch reps: bar travel under half the median rep, or shorter than 0.5 s
  const rom = (r) => h[r.con[1]] - h[r.con[0]], med = reps.map(rom).sort((x, y) => x - y)[Math.floor(reps.length / 2)] || 0;
  // and a real rep reaches the working end of the movement: top in the upper 30 % of the clip's range (pulls, presses)
  // or bottom in the lower 30 % (squat, bench) — a tracker glitch half-way up does not
  const hmin = Math.min(...h), reach = (r) => (downFirst ? h[r.bot] <= hmin + 0.3 * R : h[r.top] >= hmin + 0.7 * R);
  const kept = reps.filter((r) => rom(r) >= 0.5 * med && (r.e - r.s) / S.fps >= 0.5 && reach(r));
  return kept.map((r, n) => measure(F, r, n));
}

function measure(F, r, n) {
  const dt = 1 / S.fps, hy = (i) => -bar(F[i])[1];
  const vel = (i) => (i > 1 && i < F.length - 2 ? ((hy(i + 2) - hy(i - 2)) / (4 * dt)) : 0); // px/s over ±2 frames, up = +
  const [c0, c1] = r.con, rom = hy(c1) - hy(c0);
  let peak = 0; for (let i = c0; i <= c1; i++) peak = Math.max(peak, vel(i));
  const conT = (c1 - c0) * dt, eccT = (r.ecc[1] - r.ecc[0]) * dt;
  const xs = []; for (let i = r.s; i <= r.e; i++) xs.push(bar(F[i])[0]);
  const angles = (fn) => { let mn = 1e9, mx = -1e9; for (let i = r.s; i <= r.e; i++) { const a = fn(F[i]); if (a < mn) mn = a; if (a > mx) mx = a; } return [mn, mx]; };
  const m = {
    n: n + 1, t0: F[r.s].t, t1: F[r.e].t, tBot: F[r.bot].t, tTop: F[r.top].t, r, F,
    romPx: rom, peakPx: peak, meanPx: conT ? rom / conT : 0, conT, eccT, driftPx: Math.max(...xs) - Math.min(...xs),
    kneeBot: knee(F[r.bot]), kneeTop: knee(F[r.top]), elbowBot: elbow(F[r.bot]), elbowTop: elbow(F[r.top]), hipBot: hipA(F[r.bot]),
    trunkMax: angles(trunk)[1], kneeMin: angles(knee)[0],
  };
  m.checks = EX().checks.map((c) => ({ c, ...check(c, F, r, m) }));
  const done = m.checks.filter((x) => x.pass !== null);
  m.score = done.length ? (100 * done.filter((x) => x.pass).length) / done.length : null;
  return m;
}

function avg(F, i, fn, k = 1) { let s = 0, c = 0; for (let j = i - k; j <= i + k; j++) if (F[j]) { const v = fn(F[j]); if (!Number.isNaN(v)) { s += v; c++; } } return c ? s / c : NaN; }
function check(c, F, r, m) {
  const t = tolOf(c), need = () => ({ pass: null, val: 'needs calibration' });
  switch (c.measure) {
    case 'hip_below_knee': { const d = P(F[r.bot], 'hip')[1] - P(F[r.bot], 'kn')[1]; return { pass: d >= 0, val: S.mpp ? `hip ${cm(d).toFixed(1)} cm ${d >= 0 ? 'below' : 'above'} knee` : `hip ${d >= 0 ? 'below' : 'above'} knee (${d.toFixed(0)} px)` }; }
    case 'elbow_below_shoulder': { const d = P(F[r.bot], 'el')[1] - P(F[r.bot], 'sh')[1]; return { pass: d >= 0, val: S.mpp ? `elbow ${cm(Math.abs(d)).toFixed(1)} cm ${d >= 0 ? 'below' : 'above'} shoulder` : `elbow ${d >= 0 ? 'below' : 'above'} shoulder` }; }
    case 'knee_locked_end': { const a = avg(F, r.top, knee); return { pass: a >= t.deg, val: `knee ${a.toFixed(1)}° (≥ ${t.deg}°)` }; }
    case 'elbow_locked_end': { const a = avg(F, r.top, elbow); return { pass: a >= t.deg, val: `elbow ${a.toFixed(1)}° (≥ ${t.deg}°)` }; }
    case 'trunk_upright_end': { const a = avg(F, r.top, trunk); return { pass: a <= t.deg, val: `trunk ${a.toFixed(1)}° from vertical (≤ ${t.deg}°)` }; }
    case 'no_down_on_ascent': {
      if (!S.mpp) return need();
      let hi = -1e9, drop = 0; for (let i = r.con[0]; i <= r.con[1]; i++) { const h = -bar(F[i])[1]; hi = Math.max(hi, h); drop = Math.max(drop, hi - h); }
      return { pass: cm(drop) <= t.cm, val: `largest dip ${cm(drop).toFixed(1)} cm (≤ ${t.cm} cm)` };
    }
    case 'feet_still': {
      if (!S.mpp) return need();
      let mn = 1e9, mx = -1e9; for (let i = r.s; i <= r.e; i++) { const x = P(F[i], 'an')[0]; mn = Math.min(mn, x); mx = Math.max(mx, x); }
      return { pass: cm(mx - mn) <= t.cm, val: `ankle moved ${cm(mx - mn).toFixed(1)} cm (≤ ${t.cm} cm)` };
    }
    case 'hip_still': {
      if (!S.mpp) return need();
      const y0 = P(F[r.s], 'hip')[1]; let rise = 0; for (let i = r.s; i <= r.e; i++) rise = Math.max(rise, y0 - P(F[i], 'hip')[1]);
      return { pass: cm(rise) <= t.cm, val: `hip rose ${cm(rise).toFixed(1)} cm (≤ ${t.cm} cm)` };
    }
    case 'no_pause_press': {
      if (!S.mpp) return need();
      const [a, b] = r.con, h0 = -bar(F[a])[1], h1 = -bar(F[b])[1]; let run = 0, worst = 0;
      for (let i = a + 1; i < b; i++) {
        const h = -bar(F[i])[1], u = (h - h0) / (h1 - h0 || 1), v = ((-bar(F[i + 1])[1]) - (-bar(F[i - 1])[1])) * S.fps / 2 * S.mpp;
        if (u > 0.4 && u < 0.95 && v <= 0.02) { run += 1 / S.fps; worst = Math.max(worst, run); } else run = 0;
      }
      return { pass: worst < t.s, val: `longest stall ${worst.toFixed(2)} s while the arms extend (< ${t.s} s)` };
    }
    case 'hold_top': {
      if (!S.mpp) return need();
      let run = 0, best = 0; for (let i = r.top; i < Math.min(F.length - 1, r.e); i++) { const v = Math.hypot(bar(F[i + 1])[0] - bar(F[i])[0], bar(F[i + 1])[1] - bar(F[i])[1]) * S.fps * S.mpp; if (v < t.ms) { run += 1 / S.fps; best = Math.max(best, run); } else if (best) break; }
      return { pass: best >= t.s, val: `held still ${best.toFixed(2)} s (≥ ${t.s} s)` };
    }
    default: return { pass: null, val: 'not measured' };
  }
}

function analyse() {
  S.jumps = S.ex === 'cmj' ? M.findJumps(S.frames, { fps: S.fps, W: S.W, H: S.H }) : null;
  S.reps = S.ex === 'cmj' ? [] : findReps();
  S.series = seriesAll();
  const sc = (m) => [m.score ?? -1, m.meanPx];
  S.best = S.reps.length ? S.reps.reduce((b, m, i) => { const [a1, a2] = sc(m), [b1, b2] = sc(S.reps[b]); return a1 > b1 || (a1 === b1 && a2 > b2) ? i : b; }, 0) : -1;
  S.reps.forEach((m) => { m.gap = gapOf(m); });
}

// biggest gap between the rep and the ghost (best rep at the same fraction of the rep), per joint, in px
function ghostAt(m, t) {
  const b = S.reps[S.best]; if (!b) return null;
  const u = (t - m.t0) / (m.t1 - m.t0 || 1); if (u < 0 || u > 1) return null;
  const bt = b.t0 + u * (b.t1 - b.t0), F = b.F, k = F.findIndex((f) => f.t >= bt), i = k < 0 ? F.length - 1 : k;
  const cur = frameAt(t); if (!cur) return null;
  const a1 = P(F[i], 'an'), a2 = P(cur, 'an'); if (!a1 || !a2) return null;
  return { f: F[i], dx: a2[0] - a1[0], dy: a2[1] - a1[1] };
}
function gapOf(m) {
  if (S.best < 0 || m === S.reps[S.best]) return null;
  let best = { d: 0 };
  for (let i = m.r.s; i <= m.r.e; i++) {
    const f = m.F[i], g = ghostAt(m, f.t); if (!g) continue;
    for (const k of ['sh', 'el', 'wr', 'hip', 'kn']) { const a = P(f, k), b = P(g.f, k); if (!a || !b) continue; const d = Math.hypot(a[0] - b[0] - g.dx, a[1] - b[1] - g.dy); if (d > best.d) best = { d, t: f.t, k, x: a[0], y: a[1] }; }
  }
  return best.d ? best : null;
}
// between two tracked frames the points are interpolated, so the overlay moves with the video instead of stepping
const frameAt = (t) => {
  const F = S.frames; if (!F.length) return null; const x = Math.max(0, Math.min(F.length - 1, t * S.fps)), i = Math.floor(x), u = x - i, a = F[i], b = F[Math.min(F.length - 1, i + 1)];
  if (!a || !a.p) return b && b.p ? b : null; if (!b || !b.p || u < 1e-3 || b === a) return a;
  const mix = (A, B) => A.map((q, k) => { const r = B[k]; return r && Number.isFinite(r[0]) && Number.isFinite(q[0]) ? [q[0] + (r[0] - q[0]) * u, q[1] + (r[1] - q[1]) * u, ...(q.length > 2 ? [q.length === 3 && r.length === 3 && Number.isFinite(q[2]) && Number.isFinite(r[2]) && A === a.w ? q[2] + (r[2] - q[2]) * u : q[2]] : [])] : q; });
  return { t, p: mix(a.p, b.p), w: a.w && b.w ? mix(a.w, b.w) : a.w, raw: a.raw, view: u < 0.5 ? a.view : b.view };
};
const repAt = (t) => S.reps.find((m) => t >= m.t0 && t <= m.t1) || null;

// ---------------------------------------------------------------- drawing (live, stills, export)
const NAMES = { sh: 'shoulder', el: 'elbow', wr: 'wrist', hip: 'hip', kn: 'knee', an: 'ankle' };
const SEG_RULE = { // which check colours which segment
  squat: { 'hip-kn': 'depth', 'kn-an': 'lock', 'sh-hip': 'bounce', 'an-to': 'feet' },
  bench: { 'sh-el': 'depth', 'el-wr': 'lock', 'sh-hip': 'hips', 'hip-kn': 'hips' },
  deadlift: { 'hip-kn': 'lock', 'kn-an': 'lock', 'sh-hip': 'erect', 'an-to': 'feet' },
  overhead: { 'sh-el': 'arms', 'el-wr': 'arms', 'hip-kn': 'knees', 'kn-an': 'knees' },
};
function drawOverlay(ctx, t, box, opt = {}) {
  const f = frameAt(t); if (!f) return;
  const sx = box.w / S.W, sy = box.h / S.H, X = (p) => [box.x + p[0] * sx, box.y + p[1] * sy];
  const m = repAt(t), st = {}; if (m) for (const x of m.checks) st[x.c.id] = x.pass;
  const lw = Math.max(2, box.w / 260);
  // bar path (dotted) for the current rep or the whole clip
  ctx.save(); ctx.setLineDash([2, lw * 2.2]); ctx.lineCap = 'round'; ctx.lineWidth = lw * 1.1; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath();
  const F = S.frames, i0 = m ? Math.round(m.t0 * S.fps) : 0, i1 = Math.round(t * S.fps);
  for (let i = i0; i <= i1 && i < F.length; i++) { if (!F[i].p) continue; const q = X(bar(F[i])); i === i0 ? ctx.moveTo(...q) : ctx.lineTo(...q); }
  ctx.stroke(); ctx.restore();
  // ghost
  if (opt.ghost && m && S.best >= 0) {
    const g = ghostAt(m, t);
    if (g) {
      ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 1.6; ctx.lineCap = 'round';
      for (const [a, b] of [['sh', 'el'], ['el', 'wr'], ['sh', 'hip'], ['hip', 'kn'], ['kn', 'an']]) { const pa = P(g.f, a), pb = P(g.f, b); if (!pa || !pb) continue; ctx.beginPath(); ctx.moveTo(...X([pa[0] + g.dx, pa[1] + g.dy])); ctx.lineTo(...X([pb[0] + g.dx, pb[1] + g.dy])); ctx.stroke(); }
      ctx.restore();
      if (m.gap && Math.abs(t - m.gap.t) < 0.4) {
        const [cx, cy] = X([m.gap.x, m.gap.y]); ctx.save(); ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = lw * 1.4; ctx.beginPath(); ctx.arc(cx, cy, box.w / 22, 0, 6.283); ctx.stroke();
        ctx.font = `600 ${Math.round(box.w / 40)}px Inter, Segoe UI, sans-serif`; ctx.fillStyle = '#ff4d5e';
        ctx.fillText(`biggest gap: ${NAMES[m.gap.k]} ${S.mpp ? cm(m.gap.d).toFixed(1) + ' cm' : Math.round(m.gap.d) + ' px'}`, cx + box.w / 18, cy - 6); ctx.restore();
      }
    }
  }
  const sc = box.w / 1080, mem = opt.mem || S.mem;
  // full-body skeleton (both sides), then the diagonal chains, then the rule-coloured near side
  M.drawSkeleton(ctx, f, X, S.W, S.H, lw, FREE() ? 'rgba(70,140,255,.95)' : 'rgba(70,140,255,.55)');
  if (S.chain !== 'off') {
    const arms = S.chain === 'both' ? ['L', 'R'] : S.chain === 'auto' ? [autoArm(f, mem)] : [S.chain];
    for (const arm of arms) { const cp = M.chainPoints(f, S.W, S.H, arm); if (!cp) continue; if (S.chainLine !== 'ffl') M.drawChain(ctx, cp.bfl, X, sc, '#ff8a3d', S.chainLab, box); if (S.chainLine !== 'bfl') M.drawChain(ctx, cp.ffl, X, sc, '#c86bff', S.chainLab, box); }
  }
  if (S.boxes) {
    const { items, view } = M.measuresAt(f, { W: S.W, H: S.H, view: S.view, src: S.src, side: S.side });
    const xs = [], ys = []; for (const q of f.p) if (q && Number.isFinite(q[0])) { const c = X([q[0] * S.W, q[1] * S.H]); xs.push(c[0]); ys.push(c[1]); }
    M.drawCallouts(ctx, items, X, box, mem, { jump: opt.jump, bodyBox: xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null, cx: xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : undefined });
    tag(ctx, box, `${view.toUpperCase()} VIEW · ${items[0] && items[0].src === '3D' ? '3D ANGLES' : '2D ANGLES'}`, 0, '#7fd3ff');
  }
  if (S.cues.length) M.drawCues(ctx, S.cues, f, S.W, S.H, X, box, mem, { jump: opt.jump, boxes: S.boxes });
  if (S.ex === 'cmj' && S.jumps) { const ph = M.phaseAt(S.jumps.jumps, t); if (ph) tag(ctx, box, ph, 1, M.PHASE_COL[ph] || '#fff'); }
  if (FREE()) return;
  // skeleton
  const segs = [['sh', 'el'], ['el', 'wr'], ['sh', 'hip'], ['hip', 'kn'], ['kn', 'an'], ['an', 'he'], ['an', 'to'], ['he', 'to']];
  ctx.save(); ctx.lineCap = 'round';
  for (const [a, b] of segs) {
    const pa = P(f, a), pb = P(f, b); if (!pa || !pb) continue;
    const rule = (SEG_RULE[S.ex] || {})[`${a}-${b}`], s = rule ? st[rule] : undefined;
    ctx.strokeStyle = s === true ? '#4be37a' : s === false ? '#ff4d5e' : '#ffcc4d'; ctx.lineWidth = lw * 2;
    ctx.beginPath(); ctx.moveTo(...X(pa)); ctx.lineTo(...X(pb)); ctx.stroke();
  }
  const fs = Math.round(box.w / 46); ctx.font = `600 ${fs}px Inter, Segoe UI, sans-serif`;
  for (const [k, fn] of [['el', elbow], ['hip', hipA], ['kn', knee]]) {
    const p = P(f, k); if (!p || S.boxes) continue; const [x, y] = X(p);
    ctx.fillStyle = '#0b0f1a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, lw * 2.6, 0, 6.283); ctx.fill(); ctx.stroke();
    const a = fn(f); if (!Number.isNaN(a)) { const txt = `${Math.round(a)}°`; ctx.fillStyle = 'rgba(0,0,0,.6)'; const w = ctx.measureText(txt).width; ctx.fillRect(x + 10, y - fs, w + 8, fs + 6); ctx.fillStyle = '#fff'; ctx.fillText(txt, x + 14, y); }
  }
  for (const k of ['sh', 'wr', 'an']) { const p = P(f, k); if (!p) continue; const [x, y] = X(p); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, lw * 2, 0, 6.283); ctx.fill(); }
  ctx.restore();
}

function tag(ctx, box, text, row, col) {
  const sc = box.w / 1080, fs = Math.round(Math.max(11, 15 * sc)); ctx.save(); ctx.font = `800 ${fs}px Inter, Segoe UI, sans-serif`;
  const w = ctx.measureText(text).width + 20, x = box.x + 10, y = box.y + 10 + row * (fs + 16);
  ctx.fillStyle = 'rgba(9,12,22,.78)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, fs + 10, 6) : ctx.rect(x, y, w, fs + 10); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(x, y + 4, 3, fs + 2); ctx.fillText(text, x + 10, y + fs + 2); ctx.restore();
}
// the diagonal runs from the arm opposite the more bent knee (the loaded front leg); switches only past 12 degrees
function autoArm(f, mem) {
  const k = (h, kn, an) => { const a = P2(f, h), b = P2(f, kn), c = P2(f, an); return 180 - M.ang2(a, b, c); };
  const l = k(23, 25, 27), r = k(24, 26, 28); let arm = mem._arm || 'R';
  if (Number.isFinite(l) && Number.isFinite(r)) { if (l - r > 12) arm = 'R'; else if (r - l > 12) arm = 'L'; }
  mem._arm = arm; return arm;
}
const P2 = (f, i) => M.pt(f, i, S.W, S.H);
function speedAt(t) { // bar speed (m/s), vertical, signed: up +
  const i = Math.round(t * S.fps), F = S.frames; if (!S.mpp || i < 1 || i >= F.length - 1 || !F[i - 1].p || !F[i + 1].p) return NaN;
  return (-(bar(F[i + 1])[1]) + bar(F[i - 1])[1]) * S.fps / 2 * S.mpp;
}
function freePanel(ctx, t, x, y, w, h) {
  ctx.save(); ctx.fillStyle = 'rgba(8,10,18,.82)'; ctx.fillRect(x, y, w, h);
  const pad = w * 0.07, F = (s, wt = 600) => `${wt} ${Math.round(s)}px Inter, Segoe UI, sans-serif`; let cy = y + pad + w * 0.07;
  ctx.fillStyle = '#fff'; ctx.font = F(w * 0.08, 800); ctx.fillText(S.ex === 'cmj' ? 'JUMP' : 'MOVEMENT', x + pad, cy); cy += w * 0.08;
  if (S.ex === 'cmj') {
    const J = (S.jumps && S.jumps.jumps) || [], cur = J.find((j) => t >= j.tOn - 0.1 && t <= j.tLB + 0.5) || J[0];
    ctx.font = F(w * 0.045, 500); ctx.fillStyle = '#9aa3b8'; ctx.fillText(J.length ? `jump ${cur.n} of ${J.length}` : 'no jump found', x + pad, cy); cy += w * 0.2;
    if (cur) {
      ctx.fillStyle = '#fff'; ctx.font = F(w * 0.2, 800); ctx.fillText((cur.jh * 100).toFixed(1), x + pad, cy);
      ctx.font = F(w * 0.05, 600); ctx.fillStyle = '#5ee7ff'; ctx.fillText('cm jump height (flight time)', x + pad, cy + w * 0.07); cy += w * 0.18;
      const rows = [['Flight time', `${(cur.flight * 1000).toFixed(0)} ms`], ['Take-off speed', `${cur.vto.toFixed(2)} m/s`], ['Time to take-off', Number.isFinite(cur.ttt) ? `${(cur.ttt * 1000).toFixed(0)} ms` : 'start not in clip'], ['RSImod', Number.isFinite(cur.rsi) ? cur.rsi.toFixed(2) : '—'],
        ['Dip depth', S.mpp ? `${(cur.depthPx * S.mpp * 100).toFixed(1)} cm` : `${(cur.depthPx / S.jumps.leg * 100).toFixed(0)} % leg`]];
      ctx.font = F(w * 0.045, 500); for (const [k, v] of rows) { ctx.fillStyle = '#9aa3b8'; ctx.fillText(k, x + pad, cy); ctx.fillStyle = '#fff'; ctx.fillText(v, x + w * 0.58, cy); cy += w * 0.07; }
      const ph = M.phaseAt(J, t); if (ph) { cy += w * 0.04; ctx.fillStyle = M.PHASE_COL[ph] || '#fff'; ctx.font = F(w * 0.06, 800); ctx.fillText(ph, x + pad, cy); }
    }
  } else {
    const f = frameAt(t); ctx.font = F(w * 0.045, 500); ctx.fillStyle = '#9aa3b8'; ctx.fillText(f ? `${f.view || ''} view` : '', x + pad, cy); cy += w * 0.1;
    if (f) for (const it of M.measuresAt(f, { W: S.W, H: S.H, view: S.view, src: S.src, side: S.side }).items) { ctx.fillStyle = '#9aa3b8'; ctx.font = F(w * 0.042, 600); ctx.fillText(it.lab, x + pad, cy); ctx.fillStyle = it.warn ? '#ffb020' : '#fff'; ctx.font = F(w * 0.05, 800); ctx.fillText(it.unit === '°' ? `${Math.round(it.v)}°` : it.v.toFixed(2), x + w * 0.66, cy); cy += w * 0.075; if (cy > y + h - pad) break; }
  }
  ctx.restore();
}
function drawPanel(ctx, t, x, y, w, h) {
  if (FREE()) return freePanel(ctx, t, x, y, w, h);
  ctx.save(); ctx.fillStyle = 'rgba(8,10,18,.82)'; ctx.fillRect(x, y, w, h);
  const pad = w * 0.07, F = (s, wt = 600) => `${wt} ${Math.round(s)}px Inter, Segoe UI, sans-serif`; let cy = y + pad + w * 0.07;
  ctx.fillStyle = '#fff'; ctx.font = F(w * 0.085, 800); ctx.fillText(EX().name.split(' /')[0].toUpperCase(), x + pad, cy);
  const m = repAt(t); cy += w * 0.08; ctx.font = F(w * 0.045, 500); ctx.fillStyle = '#9aa3b8'; ctx.fillText(m ? `rep ${m.n} of ${S.reps.length}` : `${S.reps.length} reps`, x + pad, cy);
  // rep score chips
  cy += w * 0.06; const cw = (w - pad * 2 - 8 * 2) / Math.max(3, Math.min(6, S.reps.length));
  S.reps.slice(0, 6).forEach((r, i) => {
    const cx = x + pad + i * (cw + 8); ctx.strokeStyle = m === r ? '#5ee7ff' : 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.strokeRect(cx, cy, cw, w * 0.16);
    ctx.fillStyle = '#9aa3b8'; ctx.font = F(w * 0.035, 500); ctx.fillText(`rep ${r.n}`, cx + 6, cy + w * 0.05);
    ctx.fillStyle = '#fff'; ctx.font = F(w * 0.07, 800); ctx.fillText(r.score == null ? '—' : Math.round(r.score), cx + 6, cy + w * 0.13);
  });
  cy += w * 0.16 + w * 0.14;
  const v = speedAt(t); ctx.fillStyle = '#fff'; ctx.font = F(w * 0.2, 800); ctx.fillText(Number.isNaN(v) ? '—' : Math.abs(v).toFixed(2), x + pad, cy);
  ctx.font = F(w * 0.045, 500); ctx.fillStyle = '#5ee7ff'; ctx.fillText(Number.isNaN(v) ? 'calibrate for m/s' : `m/s ${v > 0.05 ? '▲ rising' : v < -0.05 ? '▼ lowering' : '• still'}`, x + pad, cy + w * 0.07);
  cy += w * 0.16;
  if (m) {
    ctx.fillStyle = '#9aa3b8'; ctx.font = F(w * 0.04, 500);
    const rows = [['Peak speed', S.mpp ? `${(m.peakPx * S.mpp).toFixed(2)} m/s` : '—'], ['Up time', `${m.conT.toFixed(2)} s`], ['Knee, bottom', `${m.kneeBot.toFixed(0)}°`], ['Elbow, top', `${m.elbowTop.toFixed(0)}°`]];
    for (const [k, val] of rows) { ctx.fillStyle = '#9aa3b8'; ctx.fillText(k, x + pad, cy); ctx.fillStyle = '#fff'; ctx.fillText(val, x + w * 0.58, cy); cy += w * 0.065; }
    cy += w * 0.03;
    for (const c of m.checks) { ctx.fillStyle = c.pass === true ? '#4be37a' : c.pass === false ? '#ff4d5e' : '#9aa3b8'; ctx.fillText(`${c.pass === true ? '✓' : c.pass === false ? '✗' : '·'} ${c.c.label}`, x + pad, cy); cy += w * 0.06; }
  }
  // tip: the rule label of the most-failed check
  const tipTxt = tip(); if (tipTxt) { ctx.fillStyle = '#ffcc4d'; ctx.font = F(w * 0.042, 600); wrap(ctx, `Fix: ${tipTxt}`, x + pad, y + h - pad - w * 0.12, w - pad * 2, w * 0.055); }
  ctx.restore();
}
function wrap(ctx, s, x, y, w, lh) { const words = s.split(' '); let line = ''; for (const wd of words) { const t = line ? `${line} ${wd}` : wd; if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y); y += lh; line = wd; } else line = t; } if (line) ctx.fillText(line, x, y); }
function tally() { const fails = {}, pass = {}; for (const m of S.reps) for (const c of m.checks) { if (c.pass === false) fails[c.c.id] = (fails[c.c.id] || 0) + 1; if (c.pass === true) pass[c.c.id] = (pass[c.c.id] || 0) + 1; } return { fails, pass }; }
function tip() { const { fails } = tally(), k = Object.keys(fails).sort((a, b) => fails[b] - fails[a])[0]; return k ? EX().checks.find((c) => c.id === k).label : ''; }

function compose(ctx, W, H, t, opt) { // 1080 x 1350 style frame: video cover-fit, overlay, right panel
  const v = $('#fc-video'); ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, W, H);
  const pw = opt.panel ? Math.round(W * 0.3) : 0, aw = W - pw, s = Math.min(aw / S.W, H / S.H), w = S.W * s, h = S.H * s, box = { x: (aw - w) / 2, y: (H - h) / 2, w, h };
  ctx.drawImage(v, box.x, box.y, w, h); drawOverlay(ctx, t, box, opt);
  if (opt.panel) drawPanel(ctx, t, aw, 0, pw, H);
}

// ---------------------------------------------------------------- UI
export async function page(p, main) {
  await rules();
  main.innerHTML = `${header('Form check & motion analysis (video)', 'Upload a phone clip. Joints are tracked in this browser, cleaned for a steady overlay, and measured: angle boxes tied to each joint, jump height and phases, diagonal chains, your own cues. The four competition lifts are also scored against quoted rules. Nothing is uploaded.')}
  <div class="fc-grid">
    <section class="card fc-steps">
      <h2>1 · Clip</h2>
      <div class="fc-row"><label>Exercise <select id="fc-ex"><optgroup label="Scored against competition rules">${S.rules.exercises.map((e) => `<option value="${e.id}"${e.id === S.ex ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup><optgroup label="Measured, not scored">${EXTRA.map((e) => `<option value="${e.id}"${e.id === S.ex ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup></select></label>
        <label>Tracker <select id="fc-model"><option value="lite">fast</option><option value="full" selected>balanced</option><option value="heavy">most accurate (slow)</option></select></label>
        <label>Frames / s <select id="fc-fps"><option>15</option><option selected>30</option><option value="60">60 (60 fps clips)</option></select></label>
        <label title="Zero-lag Butterworth low-pass after spike removal; lower = steadier, higher = follows faster moves">Steadiness <input id="fc-cut" type="number" min="2" max="14" step="0.5" value="${S.fc}" style="width:56px"> Hz</label></div>
      <p class="muted fc-view" id="fc-viewtxt"></p>
      <label class="fc-drop" id="fc-drop"><input type="file" id="fc-file" accept="video/*" hidden><b>Choose a video</b><span>or drop it here · side view, whole body in frame · ideally 5–30 s</span></label>
      <h2>2 · Calibrate <small class="muted">(for cm and m/s)</small></h2>
      <div class="fc-row"><label>Your height <input id="fc-height" type="number" min="100" max="230" step="0.1" placeholder="cm" style="width:84px"></label><button class="ghost-btn" id="fc-cal-h" disabled>Click head top, then heel</button><button class="ghost-btn" id="fc-cal-p" disabled title="Competition discs are 450 mm across (IPF / IWF rule, Equipment 4D)">Click a disc's top, then bottom (450 mm)</button></div>
      <p class="muted" id="fc-caltxt">Not calibrated: angles and scores that do not need a length still work.</p>
      <h2>3 · Track and measure</h2>
      <div class="fc-row"><button class="primary" id="fc-run" disabled>Track every frame</button><span id="fc-prog" class="muted"></span></div>
    </section>
    <section class="card fc-stage">
      <video id="fc-video" playsinline muted preload="auto" hidden></video>
      <canvas id="fc-canvas" width="1080" height="1350"></canvas>
      <div class="fc-row fc-ctl"><button class="ghost-btn" id="fc-play" disabled>▶ Play</button><input type="range" id="fc-seek" min="0" max="1000" value="0" disabled style="flex:1">
        <label><input type="checkbox" id="fc-ghost" checked> Ghost (your best rep)</label><label><input type="checkbox" id="fc-panel" checked> Panel</label></div>
      <div class="fc-row fc-ctl2">
        <label><input type="checkbox" id="fc-boxes" checked> Angle boxes</label>
        <label>View <select id="fc-view"><option value="auto">auto, per frame</option><option value="front">front</option><option value="side">side</option></select></label>
        <label>Angles <select id="fc-src"><option value="auto">auto (2D; 3D when oblique)</option><option value="2d">2D image</option><option value="3d">3D model</option></select></label>
        <label>Chain <select id="fc-chain"><option value="off">off</option><option value="auto">auto (arm opposite the front leg)</option><option value="L">left arm → right leg</option><option value="R">right arm → left leg</option><option value="both">both diagonals</option></select></label>
        <label>Line <select id="fc-chline"><option value="bfl">back functional line</option><option value="ffl">front functional line</option><option value="both">both</option></select></label>
        <label><input type="checkbox" id="fc-chlab" checked> Station names</label>
      </div>
      <div class="fc-row fc-cuebar"><label>Cue <input id="fc-cue" maxlength="40" placeholder="your coaching cue" style="width:170px"></label><label>at <select id="fc-cueat">${Object.keys(M.CUE_AT).map((k) => `<option>${k}</option>`).join('')}</select></label><button class="ghost-btn" id="fc-cueadd">Pin cue</button><span id="fc-cues"></span></div>
    </section>
  </div>
  <div id="fc-out"></div>
  <section class="card"><h2>Rules, sources and settings</h2><div id="fc-rules"></div></section>`;
  bind(main); renderRules(); viewTxt();
}
function viewTxt() { $('#fc-viewtxt').textContent = FREE() ? `Film: ${EX().view}.` : `Film: ${EX().view}. Bar position is followed through the ${S.ex === 'squat' ? 'shoulder (bar on the back)' : 'wrist'}.`; }
// sources for the measures, editable thresholds for the words, and the evidence for the chain lines
async function methodsHtml() {
  const Q = M.QUOTES, T = M.THR, q = (k, what) => `<li><b>${what}</b>: “${esc(Q[k].q)}” <small><a href="${esc(Q[k].url)}" target="_blank" rel="noopener">${esc(Q[k].cite)}</a>, ${esc(Q[k].lic)}</small></li>`;
  S.chains ||= await fetch('/meridian-4D/rt/tissue/chains.json').then((r) => r.json()).catch(() => null);
  const ch = S.chains ? S.chains.chains.filter((c) => c.id === 'bfl' || c.id === 'ffl') : [];
  const thr = [['trunk', 'Trunk lean (front): UPRIGHT up to'], ['pelvis', 'Pelvic drop: LEVEL up to'], ['hipAdd', 'Hip adduction / abduction: NEUTRAL within ±'], ['knee', 'Knee frontal-plane angle: NEUTRAL within ±'], ['sideTrunk', 'Trunk (side): UPRIGHT up to']];
  return `<h3>How each number is made</h3><ul class="fc-q">${q('filt', 'Steadiness filter (precedent for 6 Hz)')}${q('jh', 'Jump height from flight time')}${q('vto', 'Take-off speed')}${q('rsi', 'RSImod')}${q('mt', 'Time to take-off')}${q('prop', 'Propulsion phase')}${q('kasr', 'Knee valgus from 2D video: use the ratio, read the angle with care')}${q('ksd', 'Knee separation distance')}</ul>
    <p class="muted">Unweighting = movement onset (hip 2 % of leg length below standing) to the fastest hip descent; braking = fastest descent to the lowest hip point (hip speed zero); propulsion = lowest point to take-off. Take-off and landing: the lowest foot point crosses 1.2 % of leg length above the floor, found between frames.</p>
    <h3>Words on the boxes <small class="muted">(this app's own thresholds, not from a study; edit, saved in this browser)</small></h3>
    <div class="fc-row">${thr.map(([k, l]) => `<label>${l} <input class="fc-thr" data-k="${k}" type="number" step="0.5" value="${T[k]}" style="width:56px">°</label>`).join('')}</div>
    ${ch.length ? `<h3>The diagonal lines <small class="muted">Wilke et al. 2016 review of dissection studies, via 3D Atlas · fascial chains</small></h3><ul class="fc-q">${ch.map((c) => `<li><b>${esc(c.name)}</b> (${esc(c.anatomy)}): ${c.nodes.map((nd) => esc(nd[0])).join(' → ')}<br>${c.links.map((l) => `<small>${esc(l[1])}</small>`).join('<br>')}</li>`).join('')}</ul><p class="muted">On the video the stations sit on tracked points by anatomy (upper arm, lumbar fascia, opposite hip and thigh); they are drawn, not measured. Fascial continuity is shown by dissection; how much force it carries in a lunge is not measured here.</p>` : ''}`;
}
function bindThr() { document.querySelectorAll('.fc-thr').forEach((i) => { i.onchange = () => { M.THR[i.dataset.k] = +i.value; M.saveThr(); S.mem = {}; if (S.frames.length) { S.series = seriesAll(); results(); } S.paint && S.paint(); }; }); }
async function renderRules() {
  const R = S.rules, ex = EX();
  if (FREE()) { $('#fc-rules').innerHTML = `<p class="muted">${esc(ex.name)} is measured, not scored: there is no rule book of a clean rep for it here.</p>${await methodsHtml()}`; bindThr(); return; }
  $('#fc-rules').innerHTML = `<p class="muted">Quoted unchanged; the tolerance is this app's setting for judging 2D video (edit it here, saved in this browser). ${esc(R.note)}</p>
  <table class="fc-tab"><thead><tr><th>Check</th><th>Rule, quoted</th><th>Source</th><th>Tolerance</th></tr></thead><tbody>${ex.checks.map((c) => `<tr><td>${esc(c.label)}</td><td>“${esc(c.quote)}”</td><td><a href="${esc(R.books[c.src].url)}" target="_blank" rel="noopener">${esc(R.books[c.src].title)}</a>, ${esc(c.where)}, p. ${c.page}</td><td>${Object.entries(tolOf(c)).map(([k, v]) => `<input class="fc-tol" data-k="${c.id}.${k}" type="number" step="any" value="${v}" style="width:64px"> ${k === 'deg' ? '°' : k === 'ms' ? 'm/s' : k}`).join(' ') || '—'}</td></tr>`).join('')}</tbody></table>
  <h3>Velocity context (not scored)</h3><ul class="fc-q">${R.velocity.map((v) => { const r = R.refs[v.pmcid]; return `<li>“${esc(v.quote)}” <small><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>, ${esc(r.journal)} ${r.year}, ${esc(r.lic)}</small></li>`; }).join('')}</ul>`;
  $('#fc-rules').insertAdjacentHTML('beforeend', await methodsHtml()); bindThr();
  $('#fc-rules').querySelectorAll('.fc-tol').forEach((i) => { i.onchange = () => { const [ex, id, k] = [S.ex, ...i.dataset.k.split('.')]; const key = `${ex}.${id}`; S.tol[key] = { ...(S.tol[key] || {}), [k]: +i.value }; try { localStorage.setItem('fc-tol', JSON.stringify(S.tol)); } catch { /* blocked */ } if (S.frames.length) { analyse(); results(); } }; });
}

let raf = 0;
function bind(root) {
  try { S.tol = JSON.parse(localStorage.getItem('fc-tol') || '{}'); } catch { S.tol = {}; }
  const v = $('#fc-video'), cv = $('#fc-canvas'), ctx = cv.getContext('2d');
  const opt = () => ({ ghost: $('#fc-ghost').checked, panel: $('#fc-panel').checked });
  const paint = (tm) => { if (!S.W) return; const t = typeof tm === 'number' ? tm : v.currentTime; compose(ctx, cv.width, cv.height, t, S.frames.length ? { ...opt(), jump: v.paused } : { panel: false }); cursor(t); };
  $('#fc-ex').onchange = (e) => { S.ex = e.target.value; viewTxt(); renderRules(); if (S.frames.length) { analyse(); results(); paint(); } };
  $('#fc-model').onchange = (e) => { S.model = e.target.value; };
  $('#fc-fps').onchange = (e) => { S.fps = +e.target.value; };
  $('#fc-cut').onchange = (e) => { S.fc = Math.max(2, Math.min(14, +e.target.value || 6)); if (S.frames.length) { clean(); analyse(); results(); paint(); } };
  try { S.cues = JSON.parse(localStorage.getItem('fc-cues') || '[]'); } catch { S.cues = []; }
  const cueList = () => { $('#fc-cues').innerHTML = S.cues.map((c) => `<span class="fc-chip">${esc(c.text)} <small>${esc(c.at)}</small> <button data-id="${c.id}" title="remove">×</button></span>`).join(''); $('#fc-cues').querySelectorAll('button').forEach((b) => { b.onclick = () => { S.cues = S.cues.filter((c) => String(c.id) !== b.dataset.id); saveCues(); cueList(); paint(); }; }); };
  const saveCues = () => { try { localStorage.setItem('fc-cues', JSON.stringify(S.cues)); } catch { /* blocked */ } };
  $('#fc-cueadd').onclick = () => { const t = $('#fc-cue').value.trim(); if (!t) return; S.cues.push({ id: Date.now(), text: t, at: $('#fc-cueat').value }); $('#fc-cue').value = ''; saveCues(); cueList(); paint(); }; cueList();
  const sel = (id, key, fn) => { const el = $(id); el.value = String(S[key]); el.onchange = () => { S[key] = el.type === 'checkbox' ? el.checked : el.value; S.mem = {}; if (fn) fn(); paint(); }; if (el.type === 'checkbox') el.checked = !!S[key]; };
  S.chainLine ||= 'bfl';
  sel('#fc-boxes', 'boxes'); sel('#fc-view', 'view', () => { if (S.frames.length) { S.series = seriesAll(); results(); } }); sel('#fc-src', 'src', () => { if (S.frames.length) { S.series = seriesAll(); results(); } }); sel('#fc-chain', 'chain'); sel('#fc-chline', 'chainLine'); sel('#fc-chlab', 'chainLab');
  const load = (file) => {
    if (!file || !/^video\//.test(file.type || 'video/')) return;
    if (S.url) URL.revokeObjectURL(S.url); S.file = file; S.url = URL.createObjectURL(file); S.frames = []; S.reps = []; S.mpp = 0; $('#fc-out').innerHTML = '';
    v.src = S.url; v.onloadedmetadata = async () => {
      S.W = v.videoWidth; S.H = v.videoHeight; S.dur = v.duration; cv.width = 1080; cv.height = S.H >= S.W ? 1350 : 1080;
      await seek(v, 0.05); paint(); ['#fc-run', '#fc-play', '#fc-seek', '#fc-cal-h', '#fc-cal-p'].forEach((s) => { $(s).disabled = false; });
      $('#fc-prog').textContent = `${file.name} · ${S.W}×${S.H} · ${S.dur.toFixed(2)} s`;
    };
  };
  S.loadUrl = async (url, name = 'clip.mp4') => { const b = await (await fetch(url)).blob(); load(new File([b], name, { type: b.type || 'video/mp4' })); };
  window.__formcheck = S;
  $('#fc-file').onchange = (e) => load(e.target.files[0]);
  const drop = $('#fc-drop'); drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); load(e.dataTransfer.files[0]); };
  // calibration: two clicks on the canvas, in video pixel coordinates
  const toVid = (e) => { const r = cv.getBoundingClientRect(), cx = (e.clientX - r.left) * cv.width / r.width, cy = (e.clientY - r.top) * cv.height / r.height; const pw = S.frames.length && $('#fc-panel').checked ? Math.round(cv.width * 0.3) : 0, aw = cv.width - pw, s = Math.min(aw / S.W, cv.height / S.H), bx = (aw - S.W * s) / 2, by = (cv.height - S.H * s) / 2; return [(cx - bx) / s, (cy - by) / s]; };
  const calib = (kind) => {
    const hcm = +$('#fc-height').value; if (kind === 'h' && !(hcm >= 100 && hcm <= 230)) { $('#fc-caltxt').textContent = 'Enter your height in cm first.'; return; }
    v.pause(); const pts = []; $('#fc-caltxt').textContent = kind === 'h' ? 'Click the top of the head…' : 'Click the top edge of the disc…'; cv.style.cursor = 'crosshair';
    cv.onclick = (e) => {
      pts.push(toVid(e)); if (pts.length === 1) { $('#fc-caltxt').textContent = kind === 'h' ? '…now the heel (floor contact).' : '…now the bottom edge of the disc.'; return; }
      cv.onclick = null; cv.style.cursor = ''; const px = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const m = kind === 'h' ? hcm / 100 : S.rules.plate_mm / 1000; S.mpp = m / px; S.calib = { kind, px, m };
      $('#fc-caltxt').textContent = `Calibrated: ${px.toFixed(0)} px = ${(m * 100).toFixed(1)} cm (${kind === 'h' ? 'your height, on this frame' : 'disc diameter 450 mm'}) → 1 px = ${(S.mpp * 1000).toFixed(2)} mm. Valid for things at the same distance from the camera.`;
      if (S.frames.length) { analyse(); results(); paint(); }
    };
  };
  $('#fc-cal-h').onclick = () => calib('h'); $('#fc-cal-p').onclick = () => calib('p');
  $('#fc-run').onclick = async () => {
    if (S.busy) return; S.busy = true; $('#fc-run').disabled = true; v.pause();
    try {
      const t0 = performance.now();
      const r = await track((i, n) => { $('#fc-prog').textContent = `tracking frame ${i} / ${n}…`; });
      analyse(); await seek(v, 0); paint(); results();
      $('#fc-prog').textContent = `Tracked ${r.n - r.miss} of ${r.n} frames (${r.miss} without a body found) in ${((performance.now() - t0) / 1000).toFixed(1)} s · ${S.ex === 'cmj' ? `${S.jumps.jumps.length} jumps` : `${S.reps.length} reps`} · ${S.side ? 'right' : 'left'} side nearer the camera`;
    } catch (e) { $('#fc-prog').textContent = `Tracking failed: ${e.message || e}`; }
    S.busy = false; $('#fc-run').disabled = false;
  };
  // the overlay is drawn for the frame the browser is actually showing (requestVideoFrameCallback), so it stays locked to the picture
  const rvfc = typeof v.requestVideoFrameCallback === 'function';
  const loop = (now, md) => { paint(md && Number.isFinite(md.mediaTime) ? md.mediaTime : undefined); $('#fc-seek').value = String(Math.round((v.currentTime / (S.dur || 1)) * 1000)); if (!v.paused && !v.ended) { if (rvfc) v.requestVideoFrameCallback(loop); else raf = requestAnimationFrame(loop); } else { $('#fc-play').textContent = '▶ Play'; paint(); } };
  $('#fc-play').onclick = () => { if (v.paused) { v.play(); $('#fc-play').textContent = '❚❚ Pause'; cancelAnimationFrame(raf); if (rvfc) v.requestVideoFrameCallback(loop); else raf = requestAnimationFrame(loop); } else v.pause(); };
  S.seekTo = async (t) => { v.pause(); await seek(v, Math.max(0, Math.min(S.dur - 0.001, t))); S.mem = {}; paint(); $('#fc-seek').value = String(Math.round((v.currentTime / (S.dur || 1)) * 1000)); };
  $('#fc-seek').oninput = async (e) => { v.pause(); await seek(v, (+e.target.value / 1000) * S.dur); paint(); };
  ['#fc-ghost', '#fc-panel'].forEach((s) => { $(s).onchange = paint; });
  S.paint = paint;
  S.reanalyse = () => { clean(); analyse(); results(); paint(); }; // also used after loading saved tracks in tests
}

const n2 = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—');
function results() {
  if (FREE()) return freeResults();
  const out = $('#fc-out'); if (!S.reps.length) { out.innerHTML = `<section class="card"><h2>Reps</h2><p>No complete rep found. Check the exercise choice and that the whole movement is in the clip.</p></section>`; return; }
  const ms = (px) => (S.mpp ? px * S.mpp : NaN), first = S.reps[0], last = S.reps[S.reps.length - 1], fastest = Math.max(...S.reps.map((m) => m.meanPx));
  const vl = S.mpp ? (1 - last.meanPx / first.meanPx) * 100 : NaN, vlf = S.mpp ? (1 - last.meanPx / fastest) * 100 : NaN;
  const { fails, pass } = tally(), N = S.reps.length;
  const strong = EX().checks.filter((c) => pass[c.id] === N).slice(0, 2), fixId = Object.keys(fails).sort((a, b) => fails[b] - fails[a])[0], fix = fixId && EX().checks.find((c) => c.id === fixId);
  const scores = S.reps.map((m) => m.score).filter((x) => x != null), avgScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  out.innerHTML = `<section class="card"><h2>Reps · ${N}</h2>${stabilityLine()}
    <div class="fc-kpis"><div><b>${avgScore == null ? '—' : avgScore.toFixed(1)}</b><span>average score / 100</span></div><div><b>${n2(ms(first.meanPx))}</b><span>rep 1 mean up speed, m/s</span></div><div><b>${n2(vl, 1)}%</b><span>speed lost, rep 1 → rep ${N}</span></div><div><b>${S.reps[S.best] ? S.reps[S.best].n : '—'}</b><span>best rep (ghost)</span></div></div>
    <div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Rep</th><th>Time</th><th>Bar travel, cm</th><th>Peak up, m/s</th><th>Mean up, m/s</th><th>Up, s</th><th>Down, s</th><th>Knee bottom → top</th><th>Elbow bottom → top</th><th>Trunk lean max</th><th>Bar drift, cm</th><th>Score</th><th>Checks</th></tr></thead><tbody>
    ${S.reps.map((m) => `<tr><td>${m.n}</td><td>${m.t0.toFixed(2)}–${m.t1.toFixed(2)} s</td><td>${n2(cm(m.romPx), 1)}</td><td>${n2(ms(m.peakPx))}</td><td>${n2(ms(m.meanPx))}</td><td>${m.conT.toFixed(2)}</td><td>${m.eccT.toFixed(2)}</td><td>${n2(m.kneeBot, 0)}° → ${n2(m.kneeTop, 0)}°</td><td>${n2(m.elbowBot, 0)}° → ${n2(m.elbowTop, 0)}°</td><td>${n2(m.trunkMax, 0)}°</td><td>${n2(cm(m.driftPx), 1)}</td><td><b>${m.score == null ? '—' : m.score.toFixed(0)}</b></td>
      <td class="fc-cks">${m.checks.map((c) => `<span class="${c.pass === true ? 'ok' : c.pass === false ? 'bad' : 'na'}" title="${esc(c.val)}">${c.pass === true ? '✓' : c.pass === false ? '✗' : '·'} ${esc(c.c.label)}<small>${esc(c.val)}</small></span>`).join('')}</td></tr>`).join('')}
    <tr class="fc-last"><td colspan="4">Speed lost, first → last rep (mean up speed)</td><td>${n2(vl, 1)}%</td><td colspan="8">from the fastest rep: ${n2(vlf, 1)}%${S.ex === 'overhead' ? ` · dip depth (lowest knee angle) per rep: ${S.reps.map((m) => n2(m.kneeMin, 0) + '°').join(', ')}` : ''}</td></tr></tbody></table></div>
    ${S.mpp ? '' : '<p class="muted">Calibrate (step 2) to see lengths, speeds and the checks that need centimetres.</p>'}
    <div class="fc-two"><div><h3>Bar height over time</h3>${heightChart()}</div><div><h3>Mean up speed per rep</h3>${speedChart()}</div></div>
    <div class="fc-two"><div><h3>Holding up</h3><ul>${strong.length ? strong.map((c) => `<li><b>${esc(c.label)}</b>: passed on all ${N} reps.</li>`).join('') : '<li>No check passed on every rep.</li>'}</ul></div>
    <div><h3>One fix</h3>${fix ? `<p><b>${esc(fix.label)}</b>: missed on ${fails[fixId]} of ${N} reps. The rule: “${esc(fix.quote)}” <small>(${esc(S.rules.books[fix.src].title)}, p. ${fix.page})</small></p>` : '<p>Every measured check passed.</p>'}</div></div>
    ${angleBlock()}
    <h3>Check frames</h3><div class="fc-stills" id="fc-stills"></div>
    <div class="fc-row"><button class="primary" id="fc-export">Export coach video</button><button class="ghost-btn" id="fc-report">One-page report (print / PDF)</button><button class="ghost-btn" id="fc-csv">CSV</button><button class="ghost-btn" id="fc-json">JSON</button><span id="fc-exptxt" class="muted"></span></div>
    <p class="muted">Ghost = your own best rep in this clip, time-matched onto each rep; the red circle marks where a rep is furthest from it. Scores check rules of a clean competition lift from 2D video; they are not a coaching, injury or medical assessment.</p></section>`;
  bindCharts(); stills(); $('#fc-export').onclick = exportVideo; $('#fc-report').onclick = report; $('#fc-csv').onclick = () => dl(csv(), 'form_check.csv', 'text/csv'); $('#fc-json').onclick = () => dl(JSON.stringify(summary(), null, 1), 'form_check.json', 'application/json');
}
// ---------------------------------------------------------------- time series (every measure, every frame) and charts
function seriesAll() {
  const out = {}, lab = {}, F = S.frames;
  F.forEach((f, i) => { if (!f.p) return; for (const it of M.measuresAt(f, { W: S.W, H: S.H, view: S.view, src: S.src, side: S.side }).items) { (out[it.k] ||= new Float32Array(F.length).fill(NaN))[i] = it.v; lab[it.k] = { lab: it.lab, unit: it.unit, src: it.src }; } });
  const views = { front: 0, side: 0, oblique: 0 }; F.forEach((f) => { if (f.p && f.view) views[f.view]++; });
  return { v: out, lab, views };
}
const CH_COL = ['#5ee7ff', '#ffb020', '#ff6b9a', '#4be37a', '#b57bff', '#ff8a3d'];
const CW = 720, CH = 210, X0 = 40, X1 = CW - 12, tx = (t) => X0 + (t / (S.dur || 1)) * (X1 - X0);
function angleBlock() {
  const se = S.series; if (!se || !Object.keys(se.v).length) return '';
  const keys = Object.keys(se.v), pref = ['Lknee', 'Rknee', 'Lskn', 'Rskn', 'Lkn3', 'Rkn3', 'Lshp', 'Rshp', 'trunk', 'strunk', 'pelvis'];
  if (!S.chartKeys || !S.chartKeys.every((k) => keys.includes(k))) S.chartKeys = pref.filter((k) => keys.includes(k)).slice(0, 3); if (!S.chartKeys.length) S.chartKeys = keys.slice(0, 2);
  return `<h3>Angles over time <small class="muted">click the chart to jump the video to that moment</small></h3>
    <div class="fc-keys">${keys.map((k) => `<button class="fc-key${S.chartKeys.includes(k) ? ' on' : ''}" data-k="${k}" style="--c:${CH_COL[S.chartKeys.indexOf(k)] || '#9aa3b8'}">${esc(se.lab[k].lab)}${se.lab[k].src === '3D' ? ' · 3D' : ''}</button>`).join('')}</div>
    <div id="fc-angchart">${angleChart()}</div>
    <p class="muted">Frames by view: front ${se.views.front}, side ${se.views.side}, oblique ${se.views.oblique}. A measure is drawn only in frames whose view it belongs to.</p>`;
}
function angleChart() {
  const se = S.series, ks = S.chartKeys || []; let mn = 1e9, mx = -1e9;
  for (const k of ks) for (const v of se.v[k]) if (Number.isFinite(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  if (mn > mx) return '<p class="muted">Nothing to draw for this choice.</p>';
  const pad = (mx - mn) * 0.08 || 1; mn -= pad; mx += pad; const ty = (v) => CH - 22 - ((v - mn) / (mx - mn)) * (CH - 40);
  const paths = ks.map((k, j) => { let d = '', pen = false; se.v[k].forEach((v, i) => { if (!Number.isFinite(v)) { pen = false; return; } const t = S.frames[i].t; d += `${pen ? 'L' : 'M'}${tx(t).toFixed(1)},${ty(v).toFixed(1)}`; pen = true; }); return `<path d="${d}" fill="none" stroke="${CH_COL[j]}" stroke-width="2"/>`; }).join('');
  const grid = [0, 0.25, 0.5, 0.75, 1].map((u) => { const v = mn + u * (mx - mn); return `<line x1="${X0}" x2="${X1}" y1="${ty(v)}" y2="${ty(v)}" stroke="currentColor" stroke-opacity=".12"/><text x="${X0 - 4}" y="${ty(v) + 3}" font-size="10" text-anchor="end" fill="currentColor">${v.toFixed(Math.abs(mx - mn) < 5 ? 2 : 0)}</text>`; }).join('');
  return `<svg viewBox="0 0 ${CW} ${CH}" class="fc-svg fc-seekable">${grid}${jumpBands()}${paths}<line class="fc-cur" x1="${X0}" x2="${X0}" y1="8" y2="${CH - 20}" stroke="#fff" stroke-width="1.5"/><text x="${X0}" y="${CH - 4}" font-size="10" fill="currentColor">0 s</text><text x="${X1}" y="${CH - 4}" font-size="10" text-anchor="end" fill="currentColor">${S.dur.toFixed(2)} s</text></svg>`;
}
function jumpBands() {
  if (!S.jumps) return ''; let out = '';
  for (const j of S.jumps.jumps) for (const [a, b, ph] of [[j.tOn, j.tV, 'UNWEIGHTING'], [j.tV, j.tB, 'BRAKING'], [j.tB, j.tTO, 'PROPULSION'], [j.tTO, j.tL, 'FLIGHT'], [j.tL, j.tLB, 'LANDING']]) if (b > a) out += `<rect x="${tx(a)}" y="8" width="${Math.max(1, tx(b) - tx(a))}" height="${CH - 28}" fill="${M.PHASE_COL[ph]}" fill-opacity=".16"><title>${ph} ${a.toFixed(3)}–${b.toFixed(3)} s</title></rect>`;
  return out;
}
function jumpChart() {
  const J = S.jumps; if (!J || !J.hipY) return ''; const F = S.frames, u = S.mpp ? S.mpp * 100 : 100 / J.leg, unit = S.mpp ? 'cm' : '% leg length';
  const base = J.jumps.length ? J.jumps[0].base : M.med(J.hipY), hv = J.hipY.map((y) => (Number.isFinite(y) ? (base - y) * u : NaN)), fv = J.foot.map((y) => (Number.isFinite(y) ? (J.ground - y) * u : NaN));
  let mn = Math.min(0, ...hv.filter(Number.isFinite), ...fv.filter(Number.isFinite)), mx = Math.max(1, ...hv.filter(Number.isFinite), ...fv.filter(Number.isFinite)); const pd = (mx - mn) * 0.08; mn -= pd; mx += pd;
  const ty = (v) => CH - 22 - ((v - mn) / (mx - mn)) * (CH - 40), line = (arr, col, w) => { let d = '', pen = false; arr.forEach((v, i) => { if (!Number.isFinite(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${tx(F[i].t).toFixed(1)},${ty(v).toFixed(1)}`; pen = true; }); return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`; };
  const marks = J.jumps.map((j) => `<line x1="${tx(j.tTO)}" x2="${tx(j.tTO)}" y1="8" y2="${CH - 20}" stroke="#4be37a" stroke-dasharray="3 3"/><line x1="${tx(j.tL)}" x2="${tx(j.tL)}" y1="8" y2="${CH - 20}" stroke="#ff6b9a" stroke-dasharray="3 3"/><text x="${(tx(j.tTO) + tx(j.tL)) / 2}" y="20" font-size="11" text-anchor="middle" fill="#fff" font-weight="700">${(j.jh * 100).toFixed(1)} cm</text>`).join('');
  return `<svg viewBox="0 0 ${CW} ${CH}" class="fc-svg fc-seekable">${jumpBands()}<line x1="${X0}" x2="${X1}" y1="${ty(0)}" y2="${ty(0)}" stroke="currentColor" stroke-opacity=".3"/>${line(hv, '#5ee7ff', 2.2)}${line(fv, '#ffb020', 1.4)}${marks}<line class="fc-cur" x1="${X0}" x2="${X0}" y1="8" y2="${CH - 20}" stroke="#fff" stroke-width="1.5"/><text x="${X0}" y="${CH - 4}" font-size="10" fill="currentColor">0 s</text><text x="${X1}" y="${CH - 4}" font-size="10" text-anchor="end" fill="currentColor">${S.dur.toFixed(2)} s · hip (blue) and lowest foot point (amber), ${unit}, up = +</text></svg>`;
}
function bindCharts() {
  document.querySelectorAll('.fc-key').forEach((b) => { b.onclick = () => { const k = b.dataset.k; S.chartKeys = S.chartKeys.includes(k) ? S.chartKeys.filter((x) => x !== k) : [...S.chartKeys, k].slice(-6); const host = $('#fc-angchart').parentElement; $('#fc-angchart').outerHTML = `<div id="fc-angchart">${angleChart()}</div>`; document.querySelectorAll('.fc-key').forEach((x) => { const i = S.chartKeys.indexOf(x.dataset.k); x.classList.toggle('on', i >= 0); x.style.setProperty('--c', CH_COL[i] || '#9aa3b8'); }); bindSeek(host); }; });
  bindSeek(document);
}
function bindSeek(root) { root.querySelectorAll('.fc-seekable').forEach((svg) => { svg.onclick = (e) => { const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * CW; S.seekTo && S.seekTo(((x - X0) / (X1 - X0)) * S.dur); }; }); }
function cursor(t) { const x = tx(t).toFixed(1); document.querySelectorAll('.fc-cur').forEach((l) => { l.setAttribute('x1', x); l.setAttribute('x2', x); }); }

function stabilityLine() {
  const st = S.stats; if (!st) return '';
  return `<p class="fc-stab"><b>Tracking steadiness</b> · jitter ${st.jitterRaw.toFixed(2)} px → <b>${st.jitterClean.toFixed(2)} px</b> per frame (RMS frame-to-frame acceleration of 12 main joints) · ${st.spikes} spike points removed · ${st.filled} gap points filled · ${st.swaps} left/right swaps repaired · zero-lag Butterworth ${st.fc} Hz.</p>`;
}
function freeResults() {
  const out = $('#fc-out'), Q = M.QUOTES, n2c = (px) => (S.mpp ? `${(px * S.mpp * 100).toFixed(1)} cm` : `${(px / ((S.jumps && S.jumps.leg) || 1) * 100).toFixed(1)} % leg`);
  let body = '';
  if (S.ex === 'cmj') {
    const J = S.jumps.jumps;
    if (!J.length) body = '<p>No flight found: both feet must leave the floor and the floor must be in the picture. Check the whole body and feet are in frame.</p>';
    else {
      const avg = (k) => { const v = J.map((j) => j[k]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; }, best = J.reduce((b, j) => (j.jh > b.jh ? j : b), J[0]);
      const at = (j, key) => { const s = S.series.v[key]; const i = Math.round(j.tB * S.fps); return s && Number.isFinite(s[i]) ? `${s[i].toFixed(1)}°` : '—'; };
      const land = (j, key) => { const s = S.series.v[key]; const i = Math.round(j.tLB * S.fps); return s && Number.isFinite(s[i]) ? (key === 'kasr' ? s[i].toFixed(2) : `${s[i].toFixed(1)}°`) : '—'; };
      const ksd = (j) => { const a = M.pt(S.frames[j.iL], 25, S.W, S.H), b = M.pt(S.frames[j.iL], 26, S.W, S.H), c = M.pt(S.frames[j.iLB], 25, S.W, S.H), d = M.pt(S.frames[j.iLB], 26, S.W, S.H); return a && b && c && d && S.frames[j.iL].view === 'front' ? n2c(Math.abs(c[0] - d[0]) - Math.abs(a[0] - b[0])) : '—'; };
      const k2 = (k) => (S.series.v[`L${k}`] ? `L${k}` : `R${k}`);
      body = `<div class="fc-kpis"><div><b>${(best.jh * 100).toFixed(1)}</b><span>best jump height, cm (flight time)</span></div><div><b>${best.vto.toFixed(2)}</b><span>take-off speed, m/s</span></div><div><b>${n2(avg('rsi'))}</b><span>mean RSImod, m/s</span></div><div><b>${n2(avg('ttt') * 1000, 0)}</b><span>mean time to take-off, ms</span></div></div>
      <div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Jump</th><th>Flight, ms</th><th>Height, cm</th><th>± 1 frame</th><th>Take-off, m/s</th><th>Time to take-off, ms</th><th>RSImod</th><th>Unweighting / braking / propulsion, ms</th><th>Dip depth</th><th>Hip rise at apex</th><th>At the dip: knee · hip · trunk–shin</th><th>Landing: L / R knee FPPA · KASR · KSD</th></tr></thead><tbody>
      ${J.map((j) => `<tr><td>${j.n}</td><td>${(j.flight * 1000).toFixed(0)}</td><td><b>${(j.jh * 100).toFixed(1)}</b></td><td>± ${M.jhResolution(j.flight, S.fps).toFixed(1)} cm</td><td>${j.vto.toFixed(2)}</td><td>${Number.isFinite(j.ttt) ? (j.ttt * 1000).toFixed(0) : 'start not in clip'}</td><td>${Number.isFinite(j.rsi) ? j.rsi.toFixed(2) : '—'}</td><td>${((j.tV - j.tOn) * 1000).toFixed(0)} / ${((j.tB - j.tV) * 1000).toFixed(0)} / ${((j.tTO - j.tB) * 1000).toFixed(0)}</td><td>${n2c(j.depthPx)}</td><td>${n2c(j.risePx)}${S.mpp ? ` (flight-time height ${(j.jh * 100).toFixed(1)} cm)` : ''}</td>
        <td>${at(j, k2('skn'))} · ${at(j, k2('shp'))} · ${at(j, 'tsh')}</td><td>${land(j, 'Lknee')} / ${land(j, 'Rknee')} · ${land(j, 'kasr')} · ${ksd(j)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted">Jump height and take-off speed come from flight time only, so they need no calibration; at ${S.fps} frames/s one frame of flight time is worth the “± 1 frame” column (take-off and landing are found between frames, so the real error is usually smaller). The hip-rise column is a second, independent estimate from the hip path: ${S.mpp ? 'it is calibrated, and it also includes the hip rising as the ankles extend before take-off, so it reads higher.' : 'calibrate (step 2) to see it in cm.'} Dip-phase angles need a side view; landing knee measures need a front view.</p>
      <h3>Hip and foot over time <small class="muted">phases shaded; click to jump the video</small></h3>${jumpChart()}`;
    }
  } else {
    const reps = S.reps, se = S.series, keys = Object.keys(se.v);
    body = `<p>${reps.length ? `${reps.length} repetitions found from the hip path (down, then up).` : 'No repetition found from the hip path; the angles below still cover the whole clip.'}</p>
      <div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Measure</th><th>Least</th><th>Most</th><th>Range</th>${reps.map((m) => `<th>Rep ${m.n} · ${m.t0.toFixed(1)}–${m.t1.toFixed(1)} s</th>`).join('')}</tr></thead><tbody>
      ${keys.map((k) => { const v = Array.from(se.v[k]).filter(Number.isFinite); if (!v.length) return ''; const u = se.lab[k].unit, f = (x) => (u === '°' ? `${x.toFixed(1)}°` : x.toFixed(2)), mn = Math.min(...v), mx = Math.max(...v);
        const rep = (m) => { const r = []; for (let i = m.r.s; i <= m.r.e; i++) if (Number.isFinite(se.v[k][i])) r.push(se.v[k][i]); return r.length ? `${f(Math.min(...r))} → ${f(Math.max(...r))}` : '—'; };
        return `<tr><td>${esc(se.lab[k].lab)}${se.lab[k].src === '3D' ? ' · 3D' : ''}</td><td>${f(mn)}</td><td>${f(mx)}</td><td>${f(mx - mn)}</td>${reps.map(rep).join('')}</tr>`; }).join('')}</tbody></table></div>`;
  }
  out.innerHTML = `<section class="card"><h2>${esc(EX().name)}</h2>${stabilityLine()}${body}${angleBlock()}
    <h3>Frames</h3><div class="fc-stills" id="fc-stills"></div>
    <div class="fc-row"><button class="primary" id="fc-export">Export coach video</button><button class="ghost-btn" id="fc-csv">CSV (every frame)</button><span id="fc-exptxt" class="muted"></span></div>
    <p class="muted">Measured from 2D video by an on-device tracker; not a medical, injury or coaching diagnosis. ${S.chain !== 'off' ? 'Chain stations are placed on tracked points by anatomy, not measured.' : ''}</p></section>`;
  bindCharts(); $('#fc-export').onclick = exportVideo; $('#fc-csv').onclick = () => dl(frameCsv(), `motion_${S.ex}.csv`, 'text/csv');
  const J = S.jumps && S.jumps.jumps, picks = S.ex === 'cmj' && J && J.length ? [['bottom of the dip', J[0].tB], ['take-off', J[0].tTO], ['deepest landing', J[0].tLB]] : (S.reps[0] ? [['start', S.reps[0].t0], ['lowest point', S.reps[0].tBot], ['end', S.reps[0].t1]] : [['start', 0.05], ['middle', S.dur / 2], ['end', S.dur - 0.1]]);
  freeStills(picks);
}
async function freeStills(picks) {
  const host = $('#fc-stills'), v = $('#fc-video'); S.stills = [];
  for (const [lab, t] of picks) {
    await seek(v, t); const c = document.createElement('canvas'); c.width = 540; c.height = Math.round(540 * S.H / S.W);
    const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, c.width, c.height); drawOverlay(ctx, t, { x: 0, y: 0, w: c.width, h: c.height }, { ghost: false, jump: true, mem: {} });
    const url = c.toDataURL('image/jpeg', 0.85); S.stills.push({ lab, t, url }); host.insertAdjacentHTML('beforeend', `<figure><img src="${url}" alt="${esc(lab)}"><figcaption>${esc(lab)} · ${t.toFixed(2)} s</figcaption></figure>`);
  }
  S.paint && S.paint();
}
function frameCsv() { const se = S.series, keys = Object.keys(se.v); return [['t_s', 'view', ...keys.map((k) => se.lab[k].lab.replace(/,/g, ''))].join(','), ...S.frames.map((f, i) => [f.t.toFixed(4), f.view || '', ...keys.map((k) => (Number.isFinite(se.v[k][i]) ? +se.v[k][i].toFixed(3) : ''))].join(','))].join('\n'); }

function heightChart() {
  const F = S.frames.filter((f) => f.p); if (!F.length) return ''; const W = 520, H = 160, hs = F.map((f) => -bar(f)[1]), mn = Math.min(...hs), mx = Math.max(...hs), X = (t) => 30 + (t / S.dur) * (W - 40), Y = (h) => H - 20 - ((h - mn) / (mx - mn || 1)) * (H - 40);
  return `<svg viewBox="0 0 ${W} ${H}" class="fc-svg">${S.reps.map((m) => `<rect x="${X(m.t0)}" y="10" width="${X(m.t1) - X(m.t0)}" height="${H - 30}" fill="${m.score == null ? '#8888' : m.score >= 75 ? '#4be37a22' : '#ff4d5e22'}"/><text x="${X(m.t0) + 3}" y="22" font-size="10" fill="currentColor">rep ${m.n}</text>`).join('')}
  <polyline fill="none" stroke="#5ee7ff" stroke-width="2" points="${F.map((f, i) => `${X(f.t).toFixed(1)},${Y(hs[i]).toFixed(1)}`).join(' ')}"/><text x="30" y="${H - 4}" font-size="10" fill="currentColor">0 s</text><text x="${W - 40}" y="${H - 4}" font-size="10" fill="currentColor">${S.dur.toFixed(1)} s</text></svg>`;
}
function speedChart() {
  if (!S.mpp) return '<p class="muted">Calibrate to see m/s.</p>';
  const W = 520, H = 160, vs = S.reps.map((m) => m.meanPx * S.mpp), mx = Math.max(...vs, 0.01), bw = (W - 40) / vs.length;
  return `<svg viewBox="0 0 ${W} ${H}" class="fc-svg">${vs.map((v, i) => `<rect x="${30 + i * bw + 4}" y="${H - 20 - (v / mx) * (H - 40)}" width="${bw - 8}" height="${(v / mx) * (H - 40)}" fill="#8b7bff"/><text x="${30 + i * bw + bw / 2}" y="${H - 24 - (v / mx) * (H - 40)}" font-size="11" text-anchor="middle" fill="currentColor">${v.toFixed(2)}</text><text x="${30 + i * bw + bw / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="currentColor">rep ${i + 1}</text>`).join('')}</svg>`;
}
async function stills() {
  const host = $('#fc-stills'), v = $('#fc-video'), m = S.reps[0], picks = [['bottom of rep 1', m.tBot], ['top of rep 1', m.tTop], [`bottom of rep ${S.reps.length}`, S.reps[S.reps.length - 1].tBot]];
  S.stills = [];
  for (const [lab, t] of picks) {
    await seek(v, t); const c = document.createElement('canvas'); c.width = 540; c.height = Math.round(540 * S.H / S.W);
    const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, c.width, c.height); drawOverlay(ctx, t, { x: 0, y: 0, w: c.width, h: c.height }, { ghost: false, jump: true, mem: {} });
    const url = c.toDataURL('image/jpeg', 0.85); S.stills.push({ lab, t, url });
    host.insertAdjacentHTML('beforeend', `<figure><img src="${url}" alt="${esc(lab)}"><figcaption>${esc(lab)} · ${t.toFixed(2)} s</figcaption></figure>`);
  }
  S.paint && S.paint();
}
function summary() {
  return { exercise: EX().name, file: S.file && S.file.name, duration_s: S.dur, fps_tracked: S.fps, side_near_camera: S.side ? 'right' : 'left', calibration: S.calib, frames: S.frames.length,
    reps: S.reps.map((m) => ({ rep: m.n, t0: m.t0, t1: m.t1, bar_travel_cm: cm(m.romPx), peak_up_ms: S.mpp ? m.peakPx * S.mpp : null, mean_up_ms: S.mpp ? m.meanPx * S.mpp : null, up_s: m.conT, down_s: m.eccT, knee_bottom_deg: m.kneeBot, knee_top_deg: m.kneeTop, elbow_bottom_deg: m.elbowBot, elbow_top_deg: m.elbowTop, trunk_lean_max_deg: m.trunkMax, bar_drift_cm: cm(m.driftPx), score: m.score, checks: m.checks.map((c) => ({ id: c.c.id, rule: c.c.label, pass: c.pass, value: c.val, source: `${c.c.src} ${c.c.where}, p. ${c.c.page}` })) })) };
}
function csv() { const s = summary(), head = ['rep', 't0', 't1', 'bar_travel_cm', 'peak_up_ms', 'mean_up_ms', 'up_s', 'down_s', 'knee_bottom_deg', 'knee_top_deg', 'elbow_bottom_deg', 'elbow_top_deg', 'trunk_lean_max_deg', 'bar_drift_cm', 'score']; return [head.join(','), ...s.reps.map((r) => head.map((k) => (r[k] == null || Number.isNaN(r[k]) ? '' : typeof r[k] === 'number' ? +r[k].toFixed(4) : r[k])).join(','))].join('\n'); }
function dl(text, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

async function exportVideo() {
  const v = $('#fc-video'), txt = $('#fc-exptxt'); if (!window.MediaRecorder) { txt.textContent = 'This browser cannot record video.'; return; }
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const ctx = c.getContext('2d');
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(c.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : {}), chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((res) => { rec.onstop = res; });
  await seek(v, 0); compose(ctx, 1080, 1350, 0, { ghost: $('#fc-ghost').checked, panel: true }); const wasMuted = v.muted; v.muted = true; rec.start(250);
  try { await Promise.race([v.play(), new Promise((_, no) => setTimeout(() => no(new Error('playback did not start within 6 s')), 6000))]); } catch (e) { v.pause(); rec.stop(); await done; v.muted = wasMuted; txt.textContent = `Could not play the clip to record it (${e.message}).`; return; }
  txt.textContent = `Recording ${S.dur.toFixed(1)} s…`;
  let stalled = false;
  await new Promise((res) => { let last = -1, lastT = performance.now(); const step = () => { compose(ctx, 1080, 1350, v.currentTime, { ghost: $('#fc-ghost').checked, panel: true });
    if (v.currentTime !== last) { last = v.currentTime; lastT = performance.now(); } else if (performance.now() - lastT > 5000) { stalled = true; return res(); }
    if (v.ended || v.currentTime >= S.dur - 0.02) res(); else requestAnimationFrame(step); }; requestAnimationFrame(step); });
  rec.stop(); await done; v.pause(); v.muted = wasMuted;
  if (stalled) { txt.textContent = 'Recording stopped: the clip stopped playing for 5 s. Try again.'; return; }
  const ext = (rec.mimeType || type).includes('mp4') ? 'mp4' : 'webm', blob = new Blob(chunks, { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `form_check_${S.ex}.${ext}`; a.click();
  txt.textContent = `Saved ${a.download} (${(blob.size / 1e6).toFixed(2)} MB, 1080×1350${ext === 'webm' ? '; this browser records WebM, not MP4' : ''}).`;
}

function report() {
  const s = summary(), N = s.reps.length, sc = s.reps.map((r) => r.score).filter((x) => x != null), avgScore = sc.length ? (sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1) : '—';
  const { fails, pass } = tally(), strong = EX().checks.filter((c) => pass[c.id] === N).slice(0, 2), fixId = Object.keys(fails).sort((a, b) => fails[b] - fails[a])[0], fix = fixId && EX().checks.find((c) => c.id === fixId);
  const name = prompt('Name on the report (leave empty for none):', S.user.name) ?? ''; const brand = prompt('Footer / brand name (optional):', S.user.brand) ?? ''; S.user = { name, brand };
  const w = window.open('', '_blank'); if (!w) return;
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Form check report</title><style>
  @page{size:A4;margin:12mm}body{margin:0;background:#0b0e16;color:#f2f4fa;font:12px/1.45 Inter,Segoe UI,system-ui,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .pg{padding:18px 22px}h1{margin:0;font-size:22px;letter-spacing:.06em;text-transform:uppercase}.acc{color:#5ee7ff}.big{font-size:54px;font-weight:800;line-height:1}.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #5ee7ff;padding-bottom:10px;margin-bottom:12px}
  table{width:100%;border-collapse:collapse;font-size:11px}th,td{padding:4px 6px;border-bottom:1px solid #2a3042;text-align:left}th{color:#9aa3b8;font-weight:600}
  .row{display:flex;gap:10px;margin:12px 0}.row img{width:32%;border-radius:6px}.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}h3{margin:10px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.1em;color:#5ee7ff}
  svg{width:100%;height:auto;color:#9aa3b8}.foot{margin-top:12px;border-top:1px solid #2a3042;padding-top:8px;color:#9aa3b8;font-size:10px;display:flex;justify-content:space-between}
  </style><div class="pg"><div class="top"><div><h1>${esc(EX().name)}</h1><div>${esc(name || '')}${name ? ' · ' : ''}${new Date().toISOString().slice(0, 10)} · ${N} reps · ${esc(s.file || '')}</div></div><div style="text-align:right"><div class="big acc">${avgScore}</div><div>average score / 100</div></div></div>
  <table><thead><tr><th>Rep</th><th>Mean up m/s</th><th>Peak up m/s</th><th>Up s</th><th>Knee bottom</th><th>Elbow top</th><th>Score</th><th>Missed</th></tr></thead><tbody>${s.reps.map((r) => `<tr><td>${r.rep}</td><td>${r.mean_up_ms == null ? '—' : r.mean_up_ms.toFixed(2)}</td><td>${r.peak_up_ms == null ? '—' : r.peak_up_ms.toFixed(2)}</td><td>${r.up_s.toFixed(2)}</td><td>${r.knee_bottom_deg.toFixed(0)}°</td><td>${r.elbow_top_deg.toFixed(0)}°</td><td><b>${r.score == null ? '—' : r.score.toFixed(0)}</b></td><td>${esc(r.checks.filter((c) => c.pass === false).map((c) => c.rule).join(', ') || '—')}</td></tr>`).join('')}</tbody></table>
  <div class="cols"><div><h3>Mean up speed per rep</h3>${speedChart()}</div><div><h3>Bar height over time</h3>${heightChart()}</div></div>
  <div class="row">${(S.stills || []).map((x) => `<img src="${x.url}" alt="${esc(x.lab)}">`).join('')}</div>
  <div class="cols"><div><h3>Strong points</h3>${strong.length ? strong.map((c) => `<p><b>${esc(c.label)}</b>: passed on all ${N} reps.</p>`).join('') : '<p>No check passed on every rep.</p>'}</div>
  <div><h3>Main fix</h3>${fix ? `<p><b>${esc(fix.label)}</b> (missed on ${fails[fixId]} of ${N} reps). Rule: “${esc(fix.quote)}” (${esc(S.rules.books[fix.src].title)}, p. ${fix.page})</p>` : '<p>Every measured check passed.</p>'}
  <h3>Next week's drills</h3><p contenteditable="true" style="border:1px dashed #2a3042;padding:6px;min-height:40px">Click to type the drills, sets and reps you choose.</p></div></div>
  <div class="foot"><span>${esc(brand || '')}</span><span>Measured from 2D video against quoted competition rules; not a medical, injury or coaching diagnosis.</span></div></div><script>setTimeout(()=>print(),400)<\/script>`);
  w.document.close();
}
