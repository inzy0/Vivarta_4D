// Hands-free control — drive the whole site with hand gestures, no mouse required.
//
// Uses the same on-device MediaPipe HandLandmarker already vendored for the Live Mirror
// (/meridian-4D/rt/vendor/mediapipe + /rt/models/hand_landmarker.task, two hands, 21 landmarks each).
// Tracking runs in WebAssembly in this browser: no camera frames ever leave this machine.
// It works on every tab without per-tab wiring by SYNTHESISING real input events (pointer / mouse / click / wheel)
// at the cursor, so a 3D canvas, a button, a slider or a scroll area reacts exactly as it would to a mouse.
// Camera is OFF until the person clicks "✋ Hands-free" (or presses Alt+H) and grants permission.
//
// Two gesture schemes (Gesture Guide → Settings):
//   EASY finger shapes (default)          PINCH (original)
//   ☝  1 finger  → move cursor             👉 point        → move cursor
//   ✌  2 fingers → click                   🤏 pinch tap    → click
//   ✊  fist      → grab & drag (open=drop) 🤏 pinch hold   → drag
//   🤟 3 fingers → scroll (move up/down)   🖐 palm up/down → scroll
//   👍 / 👎      → scroll up / down         👍 / 👎         → scroll up / down
//   🖐 palm flick left/right → previous / next tab (both schemes)
//   🙌 two hands apart / together → zoom; two-hand ✌✌ (or 🤏🤏) box → select area; 🖐🖐 hold 1.5 s → turn off
//   Optional: hover-to-click (dwell) — hold the cursor still to click, no hand shape needed.
// A shape must be held ~100 ms before it acts (stops flicker), and the cursor follows the index knuckle by default
// (it does not jump when the hand changes shape). Hand actions are also broadcast as `gx:gesture` events (the Brain
// map's live Feel & move mode listens).

const LS = 'gx-settings';
const DEF = {
  on: false, scheme: 'easy', preview: true, skeleton: true, strip: true, mirror: true,
  hand: 'any',        // any | right | left  (which hand drives the cursor)
  anchor: 'knuckle',  // knuckle (steady) | tip (precise)
  smooth: 0.35,       // cursor responsiveness (lower = smoother)
  reach: 0.15,        // edge padding of the active box (higher = less hand travel)
  scroll: 1, invert: false,
  dwell: false, dwellMs: 900,
  sens: 1,
  g: { cursor: true, click: true, drag: true, scroll: true, thumbs: true, tabs: true, zoom: true, area: true, offgesture: true },
};
const load = () => { try { const j = JSON.parse(localStorage.getItem(LS) || 'null') || {}; return { ...DEF, ...j, g: { ...DEF.g, ...(j.g || {}) }, on: false }; } catch { return { ...DEF }; } };
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* storage blocked */ } };

// MediaPipe hand-landmark indices
const WRIST = 0, THUMB_MCP = 2, THUMB_IP = 3, THUMB_TIP = 4, INDEX_MCP = 5, INDEX_PIP = 6, INDEX_TIP = 8,
  MID_MCP = 9, MID_PIP = 10, MID_TIP = 12, RING_PIP = 14, RING_TIP = 16, PINKY_MCP = 17, PINKY_PIP = 18, PINKY_TIP = 20;
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const STABLE = 3; // frames a shape must persist before it acts (~100 ms at 30 fps)

let S = load();
let hl = null, video = null, stream = null, raf = 0, booting = false, lastDetect = 0;
const el = {};
let offHoldStart = 0;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const now = () => performance.now();
const emit = (kind) => { try { dispatchEvent(new CustomEvent('gx:gesture', { detail: { kind } })); } catch { /* ignore */ } };

// ---- what each shape is called and does (guide, strip, readout) --------------------------------------------------
const SHAPES = {
  easy: [
    ['one', '☝', '1 finger', 'move the cursor'], ['two', '✌', '2 fingers', 'click'], ['fist', '✊', 'fist', 'grab & drag — open hand to drop'],
    ['three', '🤟', '3 fingers', 'scroll: move hand up / down'], ['thumbup', '👍', 'thumb up', 'scroll up'], ['thumbdown', '👎', 'thumb down', 'scroll down'],
    ['palm', '🖐', 'open palm', 'rest · flick left / right = change tab'],
  ],
  pinch: [
    ['point', '👉', 'point', 'move the cursor'], ['pinch', '🤏', 'pinch', 'tap = click · hold & move = drag'], ['palm', '🖐', 'open palm', 'move up / down = scroll · flick = change tab'],
    ['thumbup', '👍', 'thumb up', 'scroll up'], ['thumbdown', '👎', 'thumb down', 'scroll down'], ['fist', '✊', 'fist', 'rest (nothing happens)'],
  ],
};
const TWO_HANDS = [['🙌↔', 'Two hands apart / together', 'zoom in / out (3D views and pages)'], ['🙌✌', 'Both hands ✌ (Pinch scheme: 🤏🤏), make a box', 'select / frame an area; a tiny box is a click'], ['🖐🖐', 'Both open palms, hold 1.5 s', 'turn Hands-free off']];
const shapeInfo = (k) => (SHAPES[S.scheme].find((x) => x[0] === k) || null);

// ---- read a hand from 21 landmarks ---------------------------------------------------------------------------------
function readHand(lm, label) {
  const scale = d2(lm[WRIST], lm[MID_MCP]) || 1e-3;
  const ext = (tip, pip) => d2(lm[tip], lm[WRIST]) > d2(lm[pip], lm[WRIST]) * 1.08;
  const f = { index: ext(INDEX_TIP, INDEX_PIP), middle: ext(MID_TIP, MID_PIP), ring: ext(RING_TIP, RING_PIP), pinky: ext(PINKY_TIP, PINKY_PIP) };
  const thumb = d2(lm[THUMB_TIP], lm[INDEX_MCP]) > d2(lm[THUMB_IP], lm[INDEX_MCP]) * 1.15 && d2(lm[THUMB_TIP], lm[PINKY_MCP]) > scale * 0.9;
  const n4 = f.index + f.middle + f.ring + f.pinky;
  // a real pinch keeps the index tip out past its knuckle; in a fist the tip folds into the palm (else a fist reads as a pinch)
  const pinch = d2(lm[THUMB_TIP], lm[INDEX_TIP]) / scale < 0.45 && d2(lm[INDEX_TIP], lm[WRIST]) > d2(lm[INDEX_MCP], lm[WRIST]) * 1.05;
  const up = (lm[THUMB_MCP].y - lm[THUMB_TIP].y) / scale, thumbUp = thumb && n4 === 0 && up > 0.55, thumbDown = thumb && n4 === 0 && up < -0.55;
  let shape = 'rest';
  if (thumbUp) shape = 'thumbup';
  else if (thumbDown) shape = 'thumbdown';
  else if (S.scheme === 'pinch' && pinch && !f.middle) shape = 'pinch';
  else if (n4 === 0) shape = 'fist';
  else if (f.index && !f.middle && !f.ring && !f.pinky) shape = S.scheme === 'pinch' ? 'point' : 'one';
  else if (f.index && f.middle && !f.ring && !f.pinky) shape = S.scheme === 'pinch' ? 'rest' : 'two';
  else if (f.index && f.middle && f.ring && !f.pinky) shape = S.scheme === 'pinch' ? 'rest' : 'three';
  else if (n4 >= 4) shape = 'palm';
  const a = S.anchor === 'tip' ? lm[INDEX_TIP] : lm[INDEX_MCP];
  // MediaPipe labels handedness as if the image were mirrored; raw selfie frames come in un-mirrored → swap
  const side = label === 'Left' ? 'right' : label === 'Right' ? 'left' : 'any';
  return { shape, pinch, ax: a.x, ay: a.y, side, lm };
}

function toView(nx, ny) {
  const x = S.mirror ? 1 - nx : nx, pad = S.reach;
  return [clamp((x - pad) / (1 - 2 * pad), 0, 1) * innerWidth, clamp((ny - pad) / (1 - 2 * pad), 0, 1) * innerHeight];
}

// ---- synthesised input -----------------------------------------------------------------------------------------------
const elAt = (x, y) => document.elementFromPoint(x, y);
function fire(type, x, y, buttons = 0) {
  const t = elAt(x, y); if (!t) return null;
  const c = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: window, button: 0, buttons };
  t.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, ...c }));
  const twin = { pointermove: 'mousemove', pointerdown: 'mousedown', pointerup: 'mouseup' }[type];
  if (twin) t.dispatchEvent(new MouseEvent(twin, c));
  return t;
}
function wheel(x, y, dy, ctrl = false) { const t = elAt(x, y); if (t) t.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: dy, clientX: x, clientY: y, ctrlKey: ctrl })); }
function doClick(x, y) {
  const t = elAt(x, y); if (!t) return;
  const c = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: window, button: 0 };
  t.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 1, ...c }));
  t.dispatchEvent(new MouseEvent('mousedown', c));
  t.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 0, ...c }));
  t.dispatchEvent(new MouseEvent('mouseup', c));
  t.dispatchEvent(new MouseEvent('click', c));
  const f = t.closest?.('a,button,[tabindex],input,select,textarea,summary,label'); if (f?.focus) try { f.focus(); } catch { /* ignore */ }
  flash(x, y); emit('fine');
}

// ---- interaction state -------------------------------------------------------------------------------------------------
const I = {
  cx: innerWidth / 2, cy: innerHeight / 2, sx: null, sy: null,
  raw: null, rawN: 0, shape: 'none',
  dragging: false, clickT: 0,
  pinchT: 0, pinchX: 0, pinchY: 0, pinchMoved: 0,
  lastY: null, lastX: null, lastT: 0, swipeLock: 0,
  dwellX: 0, dwellY: 0, dwellT: 0, dwellArmed: true,
  twoBase: null, area: false, areaA: null, areaB: null, moveEmitT: 0,
};

function cursorFrom(h) {
  const [vx, vy] = toView(h.ax, h.ay);
  const a = clamp(S.smooth, 0.08, 0.9);
  if (I.sx == null) { I.sx = vx; I.sy = vy; }
  const nx = I.sx + (vx - I.sx) * a, ny = I.sy + (vy - I.sy) * a;
  if (Math.hypot(nx - I.sx, ny - I.sy) > 0.6) { I.sx = nx; I.sy = ny; } // tiny dead-zone kills shimmer
  I.cx = I.sx; I.cy = I.sy;
}

function enter(prev, next) {
  // leaving a drag
  if (I.dragging && next !== 'fist' && next !== 'pinch') { fire('pointerup', I.cx, I.cy, 0); I.dragging = false; hud('dropped'); }
  if (S.scheme === 'easy') {
    if (next === 'two' && S.g.click && now() - I.clickT > 450) { doClick(I.cx, I.cy); I.clickT = now(); hud('✌ click'); }
    if (next === 'fist' && S.g.drag) { fire('pointerdown', I.cx, I.cy, 1); I.dragging = true; hud('✊ grabbed — move, open hand to drop'); emit('grab'); }
  } else {
    if (next === 'pinch') { I.pinchT = now(); I.pinchX = I.cx; I.pinchY = I.cy; I.pinchMoved = 0; }
    if (prev === 'pinch' && !I.dragging && S.g.click && now() - I.pinchT < 450 && I.pinchMoved < 22) { doClick(I.pinchX, I.pinchY); hud('🤏 click'); }
  }
  I.lastY = null;
}

function handleOne(h) {
  cursorFrom(h);
  // shape debounce
  if (h.shape === I.raw) I.rawN++; else { I.raw = h.shape; I.rawN = 1; }
  if (I.rawN >= STABLE && I.shape !== I.raw) { const p = I.shape; I.shape = I.raw; enter(p, I.shape); }
  const sh = I.shape, x = I.cx, y = I.cy, t = now();
  moveCursor(x, y, sh);
  if (S.g.cursor) fire('pointermove', x, y, I.dragging ? 1 : 0);
  if (t - I.moveEmitT > 250 && (sh === 'one' || sh === 'point' || I.dragging)) { I.moveEmitT = t; emit(I.dragging ? 'grab' : 'move'); }

  // pinch scheme: pinch becomes a drag once held and moved
  if (S.scheme === 'pinch' && sh === 'pinch') {
    I.pinchMoved = Math.max(I.pinchMoved, Math.hypot(x - I.pinchX, y - I.pinchY));
    if (!I.dragging && S.g.drag && t - I.pinchT > 170 && I.pinchMoved > 12) { fire('pointerdown', I.pinchX, I.pinchY, 1); I.dragging = true; hud('🤏 drag'); emit('grab'); }
  }
  if (I.dragging) fire('pointermove', x, y, 1);

  // scroll: 3 fingers (easy) or palm (pinch) — move hand up/down
  const scrollShape = S.scheme === 'easy' ? 'three' : 'palm';
  if (S.g.scroll && sh === scrollShape && I.lastY != null && t - I.lastT < 140) {
    const dy = y - I.lastY; if (Math.abs(dy) > 1.5) { wheel(x, y, (S.invert ? dy : -dy) * 2.6 * S.scroll); hud('scroll'); emit('scroll'); }
  }
  // thumbs: continuous scroll
  if (S.g.thumbs && (sh === 'thumbup' || sh === 'thumbdown')) { wheel(x, y, (sh === 'thumbup' ? -1 : 1) * (S.invert ? -1 : 1) * 22 * S.scroll); hud(sh === 'thumbup' ? '👍 scroll up' : '👎 scroll down'); emit('scroll'); }
  // palm flick → change tab
  if (S.g.tabs && sh === 'palm' && I.lastX != null && t - I.lastT < 140) {
    const dx = x - I.lastX, dy = y - (I.lastY ?? y);
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && t - I.swipeLock > 700) { changeTab(dx > 0 ? 1 : -1); I.swipeLock = t; hud(dx > 0 ? 'next tab ▶' : '◀ previous tab'); }
  }
  I.lastY = y; I.lastX = x; I.lastT = t;

  // dwell click (hover still)
  if (S.dwell && S.g.click && (sh === 'one' || sh === 'point') && !I.dragging) {
    const dd = Math.hypot(x - I.dwellX, y - I.dwellY);
    if (!I.dwellArmed) { if (dd > 40) { I.dwellArmed = true; I.dwellX = x; I.dwellY = y; I.dwellT = t; } } // move away before the next dwell click
    else if (dd > 16) { I.dwellX = x; I.dwellY = y; I.dwellT = t; }                                      // moved: restart the timer
    const p = I.dwellArmed ? clamp((t - I.dwellT) / S.dwellMs, 0, 1) : 0;
    el.cursor.style.setProperty('--p', p.toFixed(3));
    if (p >= 1) { doClick(x, y); hud('⏱ dwell click'); I.dwellArmed = false; }
  } else el.cursor.style.setProperty('--p', 0);
  if (!I.dragging && sh !== 'none') { const inf = shapeInfo(sh); if (inf && !['two', 'pinch', 'thumbup', 'thumbdown', 'three'].includes(sh)) hudQuiet(`${inf[1]} ${inf[3]}`); }
}

function handleTwo(hands) {
  const a = toView(hands[0].ax, hands[0].ay), b = toView(hands[1].ax, hands[1].ay);
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  I.cx = mx; I.cy = my; I.sx = mx; I.sy = my;
  moveCursor(mx, my, 'two-hands');
  if (I.dragging) { fire('pointerup', mx, my, 0); I.dragging = false; }
  const span = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const boxShape = S.scheme === 'easy' ? 'two' : 'pinch';
  const bothBox = hands[0].shape === boxShape && hands[1].shape === boxShape;
  const bothPalm = hands[0].shape === 'palm' && hands[1].shape === 'palm';
  if (S.g.offgesture && bothPalm) {
    if (!offHoldStart) offHoldStart = now();
    const p = (now() - offHoldStart) / 1500; hud(`🖐🖐 hold to turn off · ${Math.min(100, Math.round(p * 100))}%`);
    if (p >= 1) { offHoldStart = 0; stop(); return; }
    I.twoBase = null; return;
  }
  offHoldStart = 0;
  if (S.g.area && bothBox) { I.area = true; I.areaA = a; I.areaB = b; showBox(a[0], a[1], b[0], b[1]); hud('select area — release to zoom'); I.twoBase = null; return; }
  if (I.area) { commitBox(I.areaA, I.areaB); I.area = false; }
  if (S.g.zoom) {
    if (I.twoBase == null) I.twoBase = span;
    const dz = span - I.twoBase;
    if (Math.abs(dz) > 6) { wheel(mx, my, -dz * 1.8 * S.sens, true); pageZoom(dz > 0 ? 1 : -1, mx, my); I.twoBase = span; hud(dz > 0 ? '🔍 zoom in' : '🔍 zoom out'); emit('two'); }
  }
}

let pz = 1;
function pageZoom(dir, x, y) {
  if (elAt(x, y)?.closest?.('canvas')) return; // canvases zoom with the wheel event
  pz = clamp(pz + dir * 0.04 * S.sens, 1, 2.2);
  const main = document.querySelector('main.mode:not([hidden])') || document.body;
  main.style.transformOrigin = `${x}px ${y}px`; main.style.transform = pz > 1.01 ? `scale(${pz.toFixed(3)})` : '';
}
function changeTab(dir) {
  const tabs = [...document.querySelectorAll('.tabs button[data-mode], .tg-menu button[data-mode]')].filter((b) => getComputedStyle(b).display !== 'none')
    .sort((a, b) => (+a.dataset.ord || 0) - (+b.dataset.ord || 0)); // grouped tabs live in dropdown menus (nav_groups.js)
  const i = tabs.findIndex((b) => b.getAttribute('aria-selected') === 'true');
  const n = tabs[clamp((i < 0 ? 0 : i) + dir, 0, tabs.length - 1)]; if (n) n.click();
}

// ---- overlay ---------------------------------------------------------------------------------------------------------
function moveCursor(x, y, g) { el.cursor.style.transform = `translate(${x}px,${y}px)`; el.cursor.dataset.g = I.dragging ? 'drag' : g; el.cursor.classList.toggle('two', g === 'two-hands'); markStrip(g); }
function flash(x, y) { const r = document.createElement('div'); r.className = 'gx-ripple'; r.style.left = `${x}px`; r.style.top = `${y}px`; el.root.appendChild(r); setTimeout(() => r.remove(), 450); }
let hudT = 0, hudLoud = 0;
function hud(txt) { el.hud.textContent = txt; el.hud.classList.add('on'); hudLoud = now(); clearTimeout(hudT); hudT = setTimeout(() => el.hud.classList.remove('on'), 1000); }
function hudQuiet(txt) { if (now() - hudLoud < 1100) return; el.readout && (el.readout.textContent = txt); }
function showBox(x0, y0, x1, y1) { const b = el.box; b.hidden = false; Object.assign(b.style, { left: `${Math.min(x0, x1)}px`, top: `${Math.min(y0, y1)}px`, width: `${Math.abs(x1 - x0)}px`, height: `${Math.abs(y1 - y0)}px` }); }
function commitBox(a, b) {
  el.box.hidden = true; if (!a || !b) return;
  const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
  if (w < 24 && h < 24) { doClick(x, y); return; }
  const canvas = elAt(x, y)?.closest?.('canvas');
  if (canvas) { for (let i = 0; i < 6; i++) canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -40, clientX: x, clientY: y })); return; }
  pz = clamp(1 + (420 / Math.max(120, Math.max(w, h))) * 0.22, 1, 2.4);
  const main = document.querySelector('main.mode:not([hidden])') || document.body;
  main.style.transformOrigin = `${x}px ${y}px`; main.style.transform = `scale(${pz.toFixed(3)})`;
}
function drawSkeleton(hands) {
  const c = el.skel; if (!c) return; const ctx = c.getContext('2d');
  const W = (c.width = c.clientWidth || 200), H = (c.height = c.clientHeight || 150);
  ctx.clearRect(0, 0, W, H); if (!S.skeleton) return;
  hands.forEach((h, k) => {
    const P = (p) => [(S.mirror ? 1 - p.x : p.x) * W, p.y * H];
    ctx.strokeStyle = k ? '#b49bff' : '#6fd3ff'; ctx.lineWidth = 2;
    BONES.forEach(([i, j]) => { const [x1, y1] = P(h.lm[i]), [x2, y2] = P(h.lm[j]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); });
    ctx.fillStyle = '#ffc067'; [4, 8, 12, 16, 20].forEach((i) => { const [x, y] = P(h.lm[i]); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); });
  });
}
function markStrip(g) { if (!el.strip) return; el.strip.querySelectorAll('[data-s]').forEach((s) => s.classList.toggle('on', s.dataset.s === g || (g === 'two-hands' && s.dataset.s === 'twohands'))); }
function renderStrip() {
  if (!el.strip) return;
  el.strip.hidden = !(S.strip && S.on);
  el.strip.innerHTML = SHAPES[S.scheme].map(([k, i, n, d]) => `<span data-s="${k}" title="${esc(n)}: ${esc(d)}"><b>${i}</b> ${esc(d.split(' — ')[0].split(' · ')[0])}</span>`).join('') + '<span data-s="twohands"><b>🙌</b> zoom</span>' + (S.dwell ? '<span><b>⏱</b> hover = click</span>' : '');
}

// ---- main loop ---------------------------------------------------------------------------------------------------------
function tick() {
  if (!S.on) return;
  raf = requestAnimationFrame(tick);
  if (!video || video.readyState < 2) return;
  const t = now(); if (t - lastDetect < 33) return; lastDetect = t;
  let res; try { res = hl.detectForVideo(video, t); } catch { return; }
  let hands = (res?.landmarks || []).map((lm, i) => readHand(lm, res.handedness?.[i]?.[0]?.categoryName));
  drawSkeleton(hands);
  if (hands.length >= 2) { handleTwo(hands); setReadout(hands, true); return; }
  if (I.area) { commitBox(I.areaA, I.areaB); I.area = false; }
  I.twoBase = null; offHoldStart = 0;
  if (S.hand !== 'any') hands = hands.filter((h) => h.side === S.hand || h.side === 'any');
  if (hands.length === 1) { handleOne(hands[0]); setReadout(hands, false); }
  else {
    if (I.dragging) { fire('pointerup', I.cx, I.cy, 0); I.dragging = false; }
    I.shape = 'none'; I.raw = null; markStrip('none');
    if (el.readout) el.readout.textContent = S.hand === 'any' ? 'show a hand' : `show your ${S.hand} hand`;
  }
}
function setReadout(hands, two) {
  if (!el.readout || now() - hudLoud < 1100) return;
  if (two) { el.readout.textContent = `🙌 two hands: ${hands.map((h) => (shapeInfo(h.shape)?.[1] || '·')).join(' + ')}`; return; }
  const inf = shapeInfo(I.shape); el.readout.textContent = inf ? `${inf[1]} ${inf[2]} → ${inf[3]}` : 'relax your hand, then show a shape';
}

// ---- start / stop ------------------------------------------------------------------------------------------------------
async function start() {
  if (booting || S.on) return; booting = true; setChip('starting');
  try {
    if (!hl) {
      const { FilesetResolver, HandLandmarker } = await import('/meridian-4D/rt/vendor/mediapipe/vision_bundle.mjs');
      const fs = await FilesetResolver.forVisionTasks('/meridian-4D/rt/vendor/mediapipe/wasm');
      hl = await HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: '/meridian-4D/rt/models/hand_landmarker.task', delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6 });
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
    video = el.video; video.srcObject = stream; await video.play();
    S.on = true; el.root.classList.add('on'); el.preview.hidden = !S.preview; renderStrip(); setChip('on');
    lastDetect = 0; raf = requestAnimationFrame(tick);
    hud(S.scheme === 'easy' ? '☝ 1 finger moves · ✌ clicks · ✊ drags' : '👉 point moves · 🤏 pinch clicks');
  } catch (e) {
    setChip('off'); el.root.classList.remove('on');
    alert(`Hands-free needs camera access in this browser.\n\n${e?.message || e}\n\nNothing leaves your device — tracking runs on-device in WebAssembly.`);
  } finally { booting = false; }
}
window.addEventListener('cameras-off-all', () => { if (S.on || stream) stop(); });
function stop() {
  S.on = false; cancelAnimationFrame(raf); raf = 0;
  if (I.dragging) { fire('pointerup', I.cx, I.cy, 0); I.dragging = false; }
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  if (video) video.srcObject = null;
  el.root.classList.remove('on'); el.box.hidden = true; el.preview.hidden = true; if (el.strip) el.strip.hidden = true;
  document.querySelectorAll('main.mode').forEach((m) => { m.style.transform = ''; }); pz = 1;
  setChip('off');
}
function setChip(state) {
  document.body.classList.toggle('gx-cam', state === 'on'); // shows the header 'Camera off' chip
  const b = $('#gx-open'); if (!b) return;
  let off = $('#gx-off');
  if (!off) { off = document.createElement('button'); off.id = 'gx-off'; off.className = 'chip mp-btn gx-off'; off.title = 'Turn Hands-free off (stops its camera)'; off.textContent = '■ Off'; off.onclick = () => stop(); b.after(off); }
  off.hidden = state !== 'on';
  b.classList.toggle('active', state === 'on');
  b.innerHTML = `✋ <span class="tl">Hands-free</span>${state === 'on' ? ' <span class="gx-live">● live</span>' : state === 'starting' ? ' …' : ''}`;
}

// ---- guide + settings -------------------------------------------------------------------------------------------------
function cards(list) { return list.map(([, i, n, d]) => `<div class="gx-card"><div class="gx-ic">${i}</div><div><b>${esc(n)}</b><p class="fine">${esc(d)}</p></div></div>`).join(''); }
function guideHtml() {
  const tog = (k, label) => `<label class="gx-row"><span>${label}</span><input type="checkbox" data-g="${k}"></label>`;
  return `<div class="gx-guide-in">
    <div class="gx-guide-hd"><h2>✋ Hands-free — gesture guide</h2><button class="gx-x" id="gx-guide-x" aria-label="Close">✕</button></div>
    <p class="fine">Drive the whole site with your hands — no mouse. Tracking runs on-device; <b>no camera frames ever leave this machine</b>. Keyboard: <kbd>Alt</kbd>+<kbd>H</kbd> turns it on / off.</p>
    <div class="gx-tabs"><button data-sch="easy" class="${S.scheme === 'easy' ? 'on' : ''}">Easy finger shapes</button><button data-sch="pinch" class="${S.scheme === 'pinch' ? 'on' : ''}">Pinch</button></div>
    <h3>One hand <small class="muted">(${S.scheme === 'easy' ? 'easy finger shapes' : 'pinch'} scheme)</small></h3>
    <div class="gx-cards">${cards(SHAPES[S.scheme])}</div>
    <h3>Two hands</h3>
    <div class="gx-cards">${TWO_HANDS.map(([i, n, d]) => `<div class="gx-card"><div class="gx-ic">${i}</div><div><b>${esc(n)}</b><p class="fine">${esc(d)}</p></div></div>`).join('')}</div>
    <h3>Tips for easy use</h3>
    <ul class="fine gx-tips">
      <li>Sit about an arm's length from the camera with your hand clearly lit; keep your palm facing the camera.</li>
      <li>Change shape <b>deliberately</b> — a shape must be held for a moment before it acts, so quick flickers are ignored.</li>
      <li>Combos: <b>☝ move → ✌ click</b> to press a button · <b>☝ aim → ✊ grab → move → 🖐 open</b> to rotate a 3D model · <b>🤟</b> or <b>👍/👎</b> to read down a page · <b>🖐 flick</b> to hop tabs · <b>🙌</b> to zoom a model.</li>
      <li>Hard to click? Turn on <b>hover to click</b> below: just hold the cursor still.</li>
      <li>Arm getting tired? Raise <b>Reach</b> so small hand moves cover the whole screen.</li>
    </ul>
    <div class="gx-set">
      <h3>Settings — switch anything on or off</h3>
      <div class="gx-grid">
        <label class="gx-row"><span>Hands-free (camera)</span><input type="checkbox" id="gx-on"></label>
        <label class="gx-row"><span>Camera preview</span><input type="checkbox" id="gx-prev"></label>
        <label class="gx-row"><span>Hand skeleton on preview</span><input type="checkbox" id="gx-skel"></label>
        <label class="gx-row"><span>Gesture cheat strip</span><input type="checkbox" id="gx-strip"></label>
        <label class="gx-row"><span>Mirror the camera</span><input type="checkbox" id="gx-mir"></label>
        <label class="gx-row"><span>Hover to click (dwell)</span><input type="checkbox" id="gx-dwell"></label>
        <label class="gx-row"><span>Dwell time <b id="gx-dwv"></b></span><input type="range" id="gx-dwms" min="400" max="2000" step="100"></label>
        <label class="gx-row"><span>Driving hand</span><select id="gx-hand"><option value="any">Either</option><option value="right">Right</option><option value="left">Left</option></select></label>
        <label class="gx-row"><span>Cursor follows</span><select id="gx-anchor"><option value="knuckle">Knuckle (steady)</option><option value="tip">Fingertip (precise)</option></select></label>
        <label class="gx-row"><span>Smoothness ↔ speed</span><input type="range" id="gx-smooth" min="0.1" max="0.8" step="0.05"></label>
        <label class="gx-row"><span>Reach (less arm travel)</span><input type="range" id="gx-reach" min="0.05" max="0.3" step="0.01"></label>
        <label class="gx-row"><span>Scroll speed</span><input type="range" id="gx-scroll" min="0.3" max="3" step="0.1"></label>
        <label class="gx-row"><span>Invert scroll</span><input type="checkbox" id="gx-inv"></label>
        <label class="gx-row"><span>Zoom sensitivity</span><input type="range" id="gx-sens" min="0.4" max="2" step="0.1"></label>
      </div>
      <h3>Gestures on / off</h3>
      <div class="gx-grid">${tog('cursor', 'Move cursor')}${tog('click', 'Click')}${tog('drag', 'Grab / drag')}${tog('scroll', 'Scroll by moving')}${tog('thumbs', '👍/👎 scroll')}${tog('tabs', 'Palm flick → change tab')}${tog('zoom', 'Two hands → zoom')}${tog('area', 'Two-hand box → select')}${tog('offgesture', 'Both palms → turn off')}</div>
      <p class="btnrow"><button class="ghost-btn" id="gx-reset">Reset to defaults</button></p>
    </div>
  </div>`;
}
function openGuide() {
  el.guide.innerHTML = guideHtml(); el.guide.hidden = false;
  const v = (id) => $(id);
  v('#gx-on').checked = S.on; v('#gx-prev').checked = S.preview; v('#gx-skel').checked = S.skeleton; v('#gx-strip').checked = S.strip; v('#gx-mir').checked = S.mirror;
  v('#gx-dwell').checked = S.dwell; v('#gx-dwms').value = S.dwellMs; v('#gx-dwv').textContent = `${(S.dwellMs / 1000).toFixed(1)} s`;
  v('#gx-hand').value = S.hand; v('#gx-anchor').value = S.anchor; v('#gx-smooth').value = S.smooth; v('#gx-reach').value = S.reach;
  v('#gx-scroll').value = S.scroll; v('#gx-inv').checked = S.invert; v('#gx-sens').value = S.sens;
  el.guide.querySelectorAll('[data-g]').forEach((c) => { c.checked = !!S.g[c.dataset.g]; c.onchange = () => { S.g[c.dataset.g] = c.checked; save(); }; });
  el.guide.querySelectorAll('[data-sch]').forEach((b) => (b.onclick = () => { S.scheme = b.dataset.sch; I.shape = 'none'; I.raw = null; save(); renderStrip(); openGuide(); }));
  $('#gx-guide-x').onclick = () => { el.guide.hidden = true; };
  el.guide.onclick = (e) => { if (e.target === el.guide) el.guide.hidden = true; };
  const bind = (id, key, conv = (x) => x, after) => { v(id).oninput = v(id).onchange = (e) => { S[key] = conv(e.target.type === 'checkbox' ? e.target.checked : e.target.value); save(); after?.(); }; };
  v('#gx-on').onchange = (e) => (e.target.checked ? start() : stop());
  bind('#gx-prev', 'preview', Boolean, () => { el.preview.hidden = !(S.preview && S.on); });
  bind('#gx-skel', 'skeleton', Boolean); bind('#gx-strip', 'strip', Boolean, renderStrip);
  bind('#gx-mir', 'mirror', Boolean, () => { el.video.style.transform = S.mirror ? 'scaleX(-1)' : ''; });
  bind('#gx-dwell', 'dwell', Boolean, renderStrip); bind('#gx-dwms', 'dwellMs', Number, () => { v('#gx-dwv').textContent = `${(S.dwellMs / 1000).toFixed(1)} s`; });
  bind('#gx-hand', 'hand'); bind('#gx-anchor', 'anchor', String, () => { I.sx = null; });
  bind('#gx-smooth', 'smooth', Number); bind('#gx-reach', 'reach', Number); bind('#gx-scroll', 'scroll', Number); bind('#gx-inv', 'invert', Boolean); bind('#gx-sens', 'sens', Number);
  $('#gx-reset').onclick = () => { const on = S.on; S = { ...DEF, g: { ...DEF.g }, on }; save(); renderStrip(); openGuide(); };
}

// ---- build UI ----------------------------------------------------------------------------------------------------------
function build() {
  const chips = document.querySelector('header .chips');
  if (chips && !$('#gx-open')) {
    const b = document.createElement('button');
    b.className = 'chip mp-btn'; b.id = 'gx-open'; b.title = 'Hands-free: drive the site with hand gestures (camera, on-device). Alt+H. Double-click for the gesture guide.';
    b.innerHTML = '✋ <span class="tl">Hands-free</span>';
    b.onclick = () => (S.on ? openGuide() : start());
    b.ondblclick = openGuide; b.oncontextmenu = (e) => { e.preventDefault(); openGuide(); };
    const sq = document.querySelector('header .chips .sq-btn'); chips.insertBefore(b, sq ? sq.nextSibling : chips.firstChild);
  }
  const root = document.createElement('div'); root.id = 'gx-root'; root.innerHTML = `
    <div id="gx-cursor"><svg viewBox="0 0 40 40"><circle class="gx-ring" cx="20" cy="20" r="13"/><circle class="gx-dw" cx="20" cy="20" r="17" pathLength="1"/><circle class="gx-dot" cx="20" cy="20" r="2.5"/></svg></div>
    <div id="gx-box" hidden></div>
    <div id="gx-hud"></div>
    <div id="gx-strip" hidden></div>
    <div id="gx-preview" hidden>
      <video id="gx-video" playsinline muted></video><canvas id="gx-skel"></canvas>
      <div id="gx-readout">show a hand</div>
      <div class="gx-ptitle">on-device · no frames leave this device</div>
      <button id="gx-guidebtn" title="Gesture guide and settings">?</button>
      <button id="gx-stop" title="Turn hands-free off">✕</button>
    </div>
    <div id="gx-guide" hidden></div>`;
  document.body.appendChild(root);
  Object.assign(el, { root, cursor: $('#gx-cursor'), box: $('#gx-box'), hud: $('#gx-hud'), strip: $('#gx-strip'), preview: $('#gx-preview'), video: $('#gx-video'), skel: $('#gx-skel'), readout: $('#gx-readout'), guide: $('#gx-guide') });
  el.video.style.transform = S.mirror ? 'scaleX(-1)' : '';
  $('#gx-guidebtn').onclick = openGuide; $('#gx-stop').onclick = stop;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.guide.hidden) el.guide.hidden = true;
    if (e.altKey && (e.key === 'h' || e.key === 'H')) { e.preventDefault(); S.on ? stop() : start(); }
  });
  try { if (!localStorage.getItem('gx-seen')) { $('#gx-open')?.classList.add('gx-pulse'); localStorage.setItem('gx-seen', '1'); } } catch { /* ignore */ }
}

export function initGestures() {
  if (window.__gxInit) return; window.__gxInit = true;
  const go = () => build(); // never auto-starts the camera
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', go); else go();
}
