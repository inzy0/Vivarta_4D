// Meridian backdrop + Theme picker.
// Layers behind the app: base gradient (#bg-base, 5 styles), soft aurora fields (#bg-aurora), a perspective floor for the
// tesseract scene (#bg-grid), one canvas (#bg-field) that draws the chosen moving scene, and a vignette. All colours come
// from the theme tokens in css/theme.css. Choices are saved per browser:
//   mx-theme  colour set     aurora(=Meridian) · prism · chroma · forest · ocean · ember · mono
//   mx-scene  moving scene   tesseract · prism · fluid · topo · dots · still
//   mx-grad   base gradient  glow · horizon · diagonal · mesh · flat
//   mx-motion                full · calm · off   (prefers-reduced-motion = still by default, until the visitor picks Calm or Full)
// The canvas runs at ~30 fps, pauses while the tab is hidden, and is pointer-events:none.
import './share_card.js'; // every page: clicking the Vivarta mark opens the share QR

const THEMES = [ // famous open colour schemes, each under its own licence (credited in About -> Credits)
  { id: 'aurora', label: 'Vivarta', scene: 'tesseract', grad: 'glow', sw: ['#03050d', '#5ee7ff', '#8b7bff', '#ff5ecf'] },
  { id: 'dracula', label: 'Dracula', scene: 'tesseract', grad: 'glow', sw: ['#282a36', '#bd93f9', '#ff79c6', '#8be9fd'] },
  { id: 'nord', label: 'Nord', scene: 'topo', grad: 'horizon', sw: ['#2e3440', '#88c0d0', '#81a1c1', '#b48ead'] },
  { id: 'catppuccin', label: 'Catppuccin', scene: 'fluid', grad: 'mesh', sw: ['#1e1e2e', '#cba6f7', '#89b4fa', '#f5c2e7'] },
  { id: 'tokyonight', label: 'Tokyo Night', scene: 'dots', grad: 'glow', sw: ['#1a1b26', '#7aa2f7', '#bb9af7', '#7dcfff'] },
  { id: 'gruvbox', label: 'Gruvbox', scene: 'topo', grad: 'diagonal', sw: ['#282828', '#fabd2f', '#fe8019', '#8ec07c'] },
  { id: 'solarized', label: 'Solarized', scene: 'dots', grad: 'flat', sw: ['#002b36', '#2aa198', '#268bd2', '#d33682'] },
  { id: 'rosepine', label: 'Rosé Pine', scene: 'fluid', grad: 'horizon', sw: ['#191724', '#c4a7e7', '#ebbcba', '#9ccfd8'] },
  { id: 'onedark', label: 'One Dark', scene: 'prism', grad: 'flat', sw: ['#282c34', '#61afef', '#c678dd', '#98c379'] },
  // light schemes (data-tone="light": 3D scenes, video and scan viewers keep a dark local palette)
  { id: 'latte', label: 'Catppuccin Latte', tone: 'light', scene: 'fluid', grad: 'mesh', sw: ['#eff1f5', '#8839ef', '#1e66f5', '#ea76cb'] },
  { id: 'solarlight', label: 'Solarized Light', tone: 'light', scene: 'dots', grad: 'flat', sw: ['#fdf6e3', '#268bd2', '#2aa198', '#d33682'] },
  { id: 'dawn', label: 'Rosé Pine Dawn', tone: 'light', scene: 'fluid', grad: 'horizon', sw: ['#faf4ed', '#907aa9', '#d7827e', '#286983'] },
  { id: 'gruvlight', label: 'Gruvbox Light', tone: 'light', scene: 'topo', grad: 'diagonal', sw: ['#fbf1c7', '#076678', '#af3a03', '#8f3f71'] },
  { id: 'ghlight', label: 'GitHub Light', tone: 'light', scene: 'still', grad: 'flat', sw: ['#ffffff', '#0969da', '#8250df', '#bf3989'] },
];
// open fonts (SIL OFL 1.1, bundled in /fonts); a font file downloads only when chosen
const FONTS = [['inter', 'Inter', 'Inter'], ['system', 'System', '"Segoe UI", system-ui'], ['plex', 'IBM Plex Sans', '"IBM Plex Sans"'],
  ['atkinson', 'Atkinson Hyperlegible', '"Atkinson Hyperlegible"'], ['lexend', 'Lexend', 'Lexend'], ['grotesk', 'Space Grotesk', '"Space Grotesk"'],
  ['outfit', 'Outfit', 'Outfit'], ['serif', 'Source Serif 4', '"Source Serif 4", serif'], ['mono', 'JetBrains Mono', '"JetBrains Mono", monospace']];
const SCENES = [
  ['tesseract', '4D cube', '<path d="M10 9h14v14H10zM16 5h14v14H16zM10 9l6-4M24 9l6-4M10 23l6-4M24 23l6-4" fill="none" stroke="currentColor" stroke-width="1.3"/>'],
  ['prism', 'Prism', '<path d="M4 26L30 4M8 28L34 10M2 18L26 2" stroke="currentColor" stroke-width="1.6" opacity=".9"/><circle cx="31" cy="25" r="1" fill="currentColor"/><circle cx="8" cy="6" r=".8" fill="currentColor"/>'],
  ['fluid', 'Fluid', '<circle cx="13" cy="14" r="9" fill="currentColor" opacity=".45"/><circle cx="23" cy="18" r="8" fill="currentColor" opacity=".7"/>'],
  ['topo', 'Contours', '<path d="M2 10c6-4 10 4 16 0s10-4 16 0M2 17c6-4 10 4 16 0s10-4 16 0M2 24c6-4 10 4 16 0s10-4 16 0" fill="none" stroke="currentColor" stroke-width="1.3"/>'],
  ['dots', 'Dot field', '<g fill="currentColor">' + [0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2, 3].map((j) => `<circle cx="${5 + i * 6.5}" cy="${6 + j * 6.5}" r="${(i + j) % 3 ? 0.9 : 1.6}"/>`)).join('') + '</g>'],
  ['still', 'Still', '<rect x="5" y="6" width="26" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 20l8-6 6 4 5-3 7 5" fill="none" stroke="currentColor" stroke-width="1.3"/>'],
];
const GRADS = [['glow', 'Glow'], ['horizon', 'Horizon'], ['diagonal', 'Diagonal'], ['mesh', 'Mesh'], ['flat', 'Flat']];
const WORDS = [['bold', 'Bold', 'Big Shoulders Display'], ['retro', 'Retro', 'Fraunces'], ['modern', 'Modern', 'Unbounded']];
const MOTIONS = [['full', 'Full'], ['calm', 'Calm'], ['off', 'Off']];
const TH = Object.fromEntries(THEMES.map((t) => [t.id, t]));

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };
const S = { theme: get('mx-theme'), font: FONTS.some((f) => f[0] === get('mx-font')) ? get('mx-font') : 'inter' };
if (!TH[S.theme]) S.theme = 'aurora';
S.word = WORDS.some((w) => w[0] === get('mx-word')) ? get('mx-word') : 'bold'; // VIVARTA wordmark style
S.scene = SCENES.some((s) => s[0] === get('mx-scene')) ? get('mx-scene') : TH[S.theme].scene;
S.grad = GRADS.some((g) => g[0] === get('mx-grad')) ? get('mx-grad') : TH[S.theme].grad;
// performance tier (set in index.html before paint): Lite = still background, solid panels, no blur, unless the visitor chose otherwise
const isLite = () => document.documentElement.dataset.perf === 'lite';
function tierDefaults() {
  S.motion = MOTIONS.some((m) => m[0] === get('mx-motion')) ? get('mx-motion') : isLite() ? 'off' : 'full';
  // surfaces: frosted glass (default) or solid panels; background blur in px; optional own palette
  S.surface = ['glass', 'solid'].includes(get('mx-surface')) ? get('mx-surface') : isLite() ? 'solid' : 'glass';
  S.blur = Math.max(0, Math.min(40, Number(get('mx-blur') || (isLite() ? 0 : 14)) || 0));
}
tierDefaults();
S.perf = ['lite', 'full'].includes(get('mx-perf')) ? get('mx-perf') : 'auto';
function setTier(t, why) {
  const r = document.documentElement; r.dataset.perf = t; window.__pxCap = t === 'lite' ? 1 : 2;
  tierDefaults(); apply(); kick();
  window.dispatchEvent(new CustomEvent('perf-tier', { detail: { tier: t, why } }));
}
// automatic tier: if the page draws slower than ~24 frames a second for 3 s, switch to Lite once and say so
function frameWatch() {
  if (S.perf !== 'auto' || isLite() || reduce) return;
  const gaps = []; let prev = 0, t0 = 0;
  const tick = (now) => {
    if (document.hidden) { prev = 0; requestAnimationFrame(tick); return; }
    if (!t0) t0 = now; if (prev) gaps.push(now - prev); prev = now;
    if (now - t0 < 3000) { requestAnimationFrame(tick); return; }
    const med = gaps.sort((a, b) => a - b)[gaps.length >> 1] || 16;
    if (med > 42) { setTier('lite', `drawing ran at ${(1000 / med).toFixed(0)} fps`); toast(`Switched to Lite for smoothness (page drew ${(1000 / med).toFixed(0)} fps). Theme → Performance to change.`); }
  };
  setTimeout(() => requestAnimationFrame(tick), 2500);
}
function autoTier() { // same test as the head script in index.html
  const n = navigator, c = n.connection || {}, m = n.deviceMemory || 0, k = n.hardwareConcurrency || 0, touch = matchMedia('(pointer:coarse)').matches;
  const low = !!c.saveData || /(^|-)2g$/.test(c.effectiveType || '') || (m && m <= 2) || (k && k <= 2) || (touch && ((m && m <= 4) || (k && k <= 4) || Math.min(screen.width, screen.height) < 400));
  return low ? 'lite' : 'full';
}
function toast(msg) {
  const d = document.createElement('div'); d.className = 'perf-toast'; d.setAttribute('role', 'status'); d.textContent = msg;
  document.body.appendChild(d); setTimeout(() => d.remove(), 7000);
}
const DEF_PAL = { accent: '#8de0c8', accent2: '#4fb3a5', accent3: '#ff8fc8', bg: '#05090c' };
let PAL = DEF_PAL; try { PAL = { ...DEF_PAL, ...JSON.parse(get('mx-pal') || '{}') }; } catch { /* bad value */ }
S.own = get('mx-own') === '1';
const sysReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let reduce = sysReduce && !get('mx-motion'); // system "reduce motion" is the default; a Motion choice in the picker overrides it
const root = document.documentElement;
const mixHex = (a, b, k) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v * (1 - k) + y[i] * k).toString(16).padStart(2, '0')).join(''); };
const OWN_VARS = ['--accent', '--accent2', '--accent3', '--bg', '--bg2', '--panel', '--panel-2', '--line', '--line-strong', '--aur1', '--aur2', '--aur3', '--on-accent'];
function apply() {
  root.dataset.theme = S.theme; root.dataset.font = S.font; root.dataset.word = S.word;
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
  root.dataset.tone = S.own ? (lum(PAL.bg) > 0.55 ? 'light' : 'dark') : (TH[S.theme].tone || 'dark'); root.dataset.scene = S.scene; root.dataset.grad = S.grad; root.dataset.motion = reduce ? 'off' : S.motion;
  root.dataset.surface = S.surface; root.style.setProperty('--bg-blur', `${S.blur}px`);
  if (S.own) {
    const { accent: a, accent2: b, accent3: c, bg } = PAL, bg2 = mixHex(bg, b, 0.16), al = (h, x) => `color-mix(in srgb, ${h} ${x}%, transparent)`;
    const v = { '--accent': a, '--accent2': b, '--accent3': c, '--bg': bg, '--bg2': bg2, '--panel': al(bg2, 72), '--panel-2': al(bg2, 60), '--line': al(a, 16), '--line-strong': al(a, 32), '--aur1': al(a, 20), '--aur2': al(b, 22), '--aur3': al(c, 14), '--on-accent': bg };
    for (const [k, x] of Object.entries(v)) root.style.setProperty(k, x);
  } else OWN_VARS.forEach((k) => root.style.removeProperty(k));
  if (typeof cgSchedule === 'function') cgSchedule(true);
}
apply();

function layers() {
  const mk = (id, tag = 'div') => { const e = document.createElement(tag); e.id = id; e.className = 'bg-layer'; e.setAttribute('aria-hidden', 'true'); return e; };
  const base = mk('bg-base'), aur = mk('bg-aurora'), grid = mk('bg-grid'), field = mk('bg-field', 'canvas'), vig = mk('bg-vignette');
  aur.innerHTML = '<i></i><i></i><i></i>';
  document.body.prepend(base, aur, grid, field, vig);
  return field;
}

// ---------------------------------------------------------------- canvas scenes
let colors = null, kick = () => {};
const readColors = () => { const cs = getComputedStyle(root); return ['--accent', '--accent2', '--accent3', '--bg2'].map((k) => cs.getPropertyValue(k).trim() || '#8b7bff'); };
const hex = (c, a) => { const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return c; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

function field(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, mx = 0, my = 0, px = -1e4, py = -1e4, clock = 0, prev = 0, last = 0;
  const oc = document.createElement('canvas'), octx = oc.getContext('2d');
  const resize = () => { dpr = Math.min(isLite() ? 1 : 1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); oc.width = Math.max(8, Math.round(W / 8)); oc.height = Math.max(8, Math.round(H / 8)); kick(); };
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { mx = e.clientX / W - 0.5; my = e.clientY / H - 0.5; px = e.clientX; py = e.clientY; }, { passive: true });
  resize();
  const stars = Array.from({ length: 200 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(), s: Math.random(), p: Math.random() * 6.28 }));
  // tesseract: 16 vertices (±1)^4, 32 edges between vertices that differ in one coordinate
  const V = []; for (let i = 0; i < 16; i++) V.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
  const E = []; for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) { const j = i ^ (1 << b); if (j > i) E.push([i, j]); }
  colors = readColors();

  const starfield = (t, drift, amp) => {
    const [c1, c2, c3] = colors;
    for (const s of stars) {
      if (drift) { s.z -= drift; if (s.z <= 0.02) { s.z = 1; s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; } }
      const k = 0.35 / s.z, x = W / 2 + (s.x * W * k) / 2 - mx * 30 * (1 - s.z), y = H / 2 + (s.y * H * k) / 2 - my * 30 * (1 - s.z);
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const tw = 0.75 + 0.25 * Math.sin(t * 1.3 + s.p);
      ctx.fillStyle = hex(s.s > 0.66 ? c1 : s.s > 0.33 ? c2 : c3, amp * tw * (0.15 + 0.55 * (1 - s.z))); ctx.beginPath(); ctx.arc(x, y, 0.4 + 1.3 * (1 - s.z), 0, 6.283); ctx.fill();
    }
  };
  const scenes = {
    still() {},
    tesseract(t, spd) {
      starfield(t, 0.0009 * spd, 1);
      const [c1, c2, c3] = colors, a = t * 0.22, b = t * 0.15, c = t * 0.09;
      const R = Math.min(W, H) * 0.3, cx = W * 0.78, cy = H * 0.5;
      const P = V.map(([x, y, z, w]) => {
        let X = x * Math.cos(a) - w * Math.sin(a), Wd = x * Math.sin(a) + w * Math.cos(a); // XW
        let Z = z * Math.cos(b) - Wd * Math.sin(b); Wd = z * Math.sin(b) + Wd * Math.cos(b); // ZW
        const Y = y * Math.cos(c) - Z * Math.sin(c); Z = y * Math.sin(c) + Z * Math.cos(c);  // YZ
        const k4 = 1.9 / (3 - Wd), k3 = 1 / (3.2 - Z * k4);                                // 4D -> 3D -> 2D
        return [cx + X * k4 * k3 * R - mx * 18, cy + Y * k4 * k3 * R - my * 18, Wd];
      });
      const g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R); g.addColorStop(0, hex(c1, 0.5)); g.addColorStop(0.5, hex(c2, 0.45)); g.addColorStop(1, hex(c3, 0.4));
      ctx.strokeStyle = g; ctx.lineWidth = 1.1;
      for (const [i, j] of E) { ctx.globalAlpha = 0.2 + 0.3 * ((P[i][2] + P[j][2]) / 4 + 0.5); ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); ctx.stroke(); }
      ctx.globalAlpha = 1;
      for (const p of P) { ctx.fillStyle = hex(c1, 0.7); ctx.beginPath(); ctx.arc(p[0], p[1], 1.4 + (p[2] + 1), 0, 6.283); ctx.fill(); }
    },
    prism(t) {
      starfield(t, 0, 0.9);
      const [c1, c2, c3] = colors, fx = W * 0.7 - mx * 24, fy = H * 0.3 - my * 24, L = Math.hypot(W, H) * 0.9;
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(fx, fy, 0, fx, fy, Math.min(W, H) * 0.45); halo.addColorStop(0, hex(c3, 0.10)); halo.addColorStop(1, hex(c3, 0));
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) {
        const ang = 2.42 + (i - 4) * 0.075 + 0.05 * Math.sin(t * 0.18 + i * 1.7), wid = 0.012 + 0.03 * ((i * 37) % 7) / 7;
        const back = ang + Math.PI, l1 = L * (0.55 + 0.45 * (((i * 53) % 9) / 9)), l0 = L * 0.18 * (((i * 29) % 5) / 5);
        const ax = fx + Math.cos(back) * l0, ay = fy + Math.sin(back) * l0;
        const ex = fx + Math.cos(ang) * l1, ey = fy + Math.sin(ang) * l1;
        const col = [c3, c1, c2][i % 3], g = ctx.createLinearGradient(ax, ay, ex, ey);
        g.addColorStop(0, hex(col, 0)); g.addColorStop(0.35, hex(col, 0.16 + 0.06 * Math.sin(t * 0.6 + i))); g.addColorStop(1, hex(col, 0));
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ex + Math.cos(ang + 1.5708) * l1 * wid, ey + Math.sin(ang + 1.5708) * l1 * wid);
        ctx.lineTo(ex - Math.cos(ang + 1.5708) * l1 * wid * 0.3, ey - Math.sin(ang + 1.5708) * l1 * wid * 0.3);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    fluid(t) {
      const [c1, c2, c3, bg2] = colors, w = oc.width, h = oc.height, m = Math.min(w, h);
      octx.globalCompositeOperation = 'source-over'; octx.clearRect(0, 0, w, h); octx.globalCompositeOperation = 'lighter';
      const B = [[c1, 0.11, 0.07, 0, 0.55], [c2, 0.08, 0.12, 2.1, 0.6], [c3, 0.13, 0.09, 4.2, 0.5], [c2, 0.06, 0.1, 1.2, 0.42], [c1, 0.1, 0.05, 3.3, 0.38], [bg2, 0.05, 0.08, 5, 0.7]];
      B.forEach(([c, a, b, p, r], i) => {
        const x = w * (0.5 + 0.42 * Math.sin(t * a + p) + mx * 0.08 * (i % 2 ? 1 : -1)), y = h * (0.5 + 0.38 * Math.cos(t * b + p * 1.3) + my * 0.08), rr = m * r * (1 + 0.12 * Math.sin(t * 0.3 + i));
        const g = octx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, hex(c, 0.5)); g.addColorStop(1, hex(c, 0));
        octx.fillStyle = g; octx.fillRect(0, 0, w, h);
      });
      ctx.globalAlpha = 0.62; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(oc, 0, 0, W, H); ctx.globalAlpha = 1;
    },
    topo(t) {
      const [c1, c2] = colors, gap = 26, n = Math.ceil(H / gap) + 6;
      ctx.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const y0 = (i - 3) * gap; ctx.strokeStyle = hex(i % 5 === 0 ? c2 : c1, i % 5 === 0 ? 0.2 : 0.085); ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 16) {
          const dx = x - px, dy = y0 - py, bump = -46 * Math.exp(-(dx * dx + dy * dy) / 52000);
          const y = y0 + 16 * Math.sin(x * 0.0042 + t * 0.16 + i * 0.33) + 24 * Math.sin(x * 0.0016 - t * 0.09 + i * 0.11) + 7 * Math.sin((x + i * 47) * 0.011 + t * 0.27) + bump;
          x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    dots(t) {
      const [c1, c2] = colors, g = 26, cx = W * (0.5 + 0.3 * Math.sin(t * 0.07)), cy = H * (0.5 + 0.3 * Math.cos(t * 0.05));
      for (let y = g / 2; y < H; y += g) for (let x = g / 2; x < W; x += g) {
        const d = Math.hypot(x - cx, y - cy), wv = Math.max(0, Math.sin(d * 0.018 - t * 1.1)), pd = Math.hypot(x - px, y - py), near = pd < 160 ? 1 - pd / 160 : 0;
        const a = 0.06 + 0.28 * wv * wv * wv + 0.5 * near;
        ctx.fillStyle = hex(x / W + 0.25 * Math.sin(y * 0.004 + t * 0.2) > 0.55 ? c2 : c1, Math.min(0.85, a));
        ctx.beginPath(); ctx.arc(x, y, 0.8 + 1.1 * wv + 1.4 * near, 0, 6.283); ctx.fill();
      }
    },
  };
  const draw = (now) => {
    const spd = reduce || S.motion === 'off' ? 0 : S.motion === 'calm' ? 0.35 : 1;
    clock += Math.min(0.1, Math.max(0, (now - prev) / 1000)) * spd; prev = now;
    ctx.clearRect(0, 0, W, H);
    (scenes[S.scene] || scenes.still)(clock + 40, spd);
  };
  const still = () => reduce || S.motion === 'off' || S.scene === 'still';
  kick = () => { colors = readColors(); if (still()) { prev = performance.now(); draw(prev); } };
  const loop = (now) => {
    const step = S.motion === 'calm' ? 50 : 33;
    if (!document.hidden && !still() && now - last > step) { last = now; draw(now); }
    requestAnimationFrame(loop);
  };
  prev = performance.now(); draw(prev);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- picker
function picker() {
  const host = document.querySelector('header .chips'); if (!host) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.id = 'theme-btn';
  b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.title = 'Theme, background, gradient and motion';
  b.innerHTML = '<span class="sw" aria-hidden="true"></span><span class="tl">Theme</span>';
  host.prepend(b);
  const sep = document.createElement('span'); sep.className = 'tool-sep'; sep.setAttribute('aria-hidden', 'true');
  const anchor = host.querySelector('#acct-btn') || host.querySelector('.author'); if (anchor) host.insertBefore(sep, anchor);

  const pop = document.createElement('div'); pop.className = 'mx-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Theme');
  const sw = (t) => `<span class="mx-sw" style="background:linear-gradient(135deg,${t.sw[0]} 0%,${t.sw[0]} 30%,${t.sw[1]} 55%,${t.sw[2]} 78%,${t.sw[3]} 100%)"></span>`;
  const gradPreview = {
    glow: 'radial-gradient(120% 90% at 50% -20%, var(--bg2), var(--bg) 70%)',
    horizon: 'radial-gradient(140% 70% at 50% 118%, color-mix(in srgb, var(--accent2) 45%, var(--bg2)), var(--bg2) 30%, var(--bg) 70%)',
    diagonal: 'linear-gradient(145deg, var(--bg2), var(--bg))',
    mesh: 'radial-gradient(60% 60% at 15% 20%, color-mix(in srgb, var(--accent) 40%, transparent), transparent), radial-gradient(60% 60% at 85% 25%, color-mix(in srgb, var(--accent2) 40%, transparent), transparent), radial-gradient(60% 60% at 60% 95%, color-mix(in srgb, var(--accent3) 35%, transparent), transparent), var(--bg)',
    flat: 'var(--bg)',
  };
  const render = () => {
    pop.innerHTML = `
      <h4>Colour theme</h4>
      <div class="mx-sub">Dark</div>
      <div class="mx-grid g3">${THEMES.filter((t) => !t.tone).map((t) => `<button type="button" class="mx-opt" data-k="theme" data-v="${t.id}" aria-pressed="${S.theme === t.id}">${sw(t)}${t.label}</button>`).join('')}</div>
      <div class="mx-sub">Light</div>
      <div class="mx-grid g3">${THEMES.filter((t) => t.tone === 'light').map((t) => `<button type="button" class="mx-opt" data-k="theme" data-v="${t.id}" aria-pressed="${S.theme === t.id}">${sw(t)}${t.label}</button>`).join('')}</div>
      <h4>Font</h4>
      <div class="mx-grid g3 mx-fonts">${FONTS.map(([id, l, fam]) => `<button type="button" class="mx-opt mx-font" data-k="font" data-v="${id}" aria-pressed="${S.font === id}"><b style="font-family:${fam.replace(/"/g, '&quot;')}">Aa</b><span>${l}</span></button>`).join('')}</div>
      <h4>Wordmark</h4>
      <div class="mx-grid g3 mx-words">${WORDS.map(([id, l]) => `<button type="button" class="mx-opt mx-word" data-k="word" data-v="${id}" aria-pressed="${S.word === id}"><b class="mx-wb mx-wb-${id}">VIVARTA</b><span>${l}</span></button>`).join('')}</div>
      <h4>Moving background</h4>
      <div class="mx-grid g3">${SCENES.map(([id, l, svg]) => `<button type="button" class="mx-opt" data-k="scene" data-v="${id}" aria-pressed="${S.scene === id}"><svg class="mx-ic" viewBox="0 0 36 32" aria-hidden="true">${svg}</svg>${l}</button>`).join('')}</div>
      <h4>Gradient</h4>
      <div class="mx-grid g5">${GRADS.map(([id, l]) => `<button type="button" class="mx-opt" data-k="grad" data-v="${id}" aria-pressed="${S.grad === id}"><span class="mx-sw" style="background:${gradPreview[id]}"></span>${l}</button>`).join('')}</div>
      <h4>Surfaces</h4>
      <div class="mx-seg" role="group" aria-label="Surfaces"><button type="button" data-k="surface" data-v="glass" aria-pressed="${S.surface === 'glass'}">Glass</button><button type="button" data-k="surface" data-v="solid" aria-pressed="${S.surface === 'solid'}">Solid</button></div>
      <label class="mx-range">Background blur <input type="range" min="0" max="40" step="1" value="${S.blur}" data-blur> <b>${S.blur}px</b></label>
      <h4>Your palette</h4>
      <div class="mx-pal">${[['accent', 'Main'], ['accent2', 'Second'], ['accent3', 'Highlight'], ['bg', 'Background']].map(([k, l]) => `<label><input type="color" value="${PAL[k]}" data-pal="${k}"><span>${l}</span></label>`).join('')}
        <button type="button" class="mx-own" data-own aria-pressed="${S.own}">${S.own ? 'Using my palette ✓' : 'Use my palette'}</button></div>
      <h4>Performance</h4>
      <div class="mx-seg" role="group" aria-label="Performance">${[['auto', 'Auto'], ['lite', 'Lite'], ['full', 'Full']].map(([id, l]) => `<button type="button" data-perf="${id}" aria-pressed="${S.perf === id}">${l}</button>`).join('')}</div>
      <p class="fine mx-note">${S.perf === 'auto' ? `Auto picked <b>${isLite() ? 'Lite' : 'Full'}</b> for this device.` : ''} Lite: still background, solid panels, no blur, lighter 3D (1× pixels, no vessels, nerves or organs until you ask), lighter camera models. Reload to apply fully.</p>
      <h4>Motion</h4>
      <div class="mx-seg" role="group" aria-label="Motion">${MOTIONS.map(([id, l]) => `<button type="button" data-k="motion" data-v="${id}" aria-pressed="${(reduce ? 'off' : S.motion) === id}">${l}</button>`).join('')}</div>
      <div class="mx-foot"><span>${reduce ? 'Your system asks for reduced motion, so the background starts still. Pick Calm or Full above to let it move.' : S.motion === 'off' && S.scene !== 'still' ? 'Motion is Off, so the background is a still frame. Pick Calm or Full to let it move.' : 'A theme brings its own background; change it after.'}</span><button type="button" data-reset>Reset</button></div>`;
  };
  const place = () => { // under the button, kept fully on screen (on phones the button sits at the left of the tools panel)
    const r = b.getBoundingClientRect(), w = Math.min(400, innerWidth - 24);
    const left = Math.max(12, Math.min(innerWidth - w - 12, Math.round(r.right - w)));
    pop.style.top = `${Math.round(Math.min(r.bottom + 8, innerHeight - 160))}px`; pop.style.left = `${left}px`; pop.style.right = 'auto';
    pop.style.maxHeight = `${Math.max(240, Math.round(innerHeight - parseFloat(pop.style.top) - 12))}px`; };
  const open = (on) => { pop.hidden = !on; b.setAttribute('aria-expanded', String(on)); if (on) { render(); place(); pop.querySelector('[aria-pressed="true"]')?.focus(); } };
  b.onclick = (e) => { e.stopPropagation(); open(pop.hidden); };
  pop.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('input')) return;
    const pf = e.target.closest('button[data-perf]'); // the <html> element carries data-perf too: only the picker's own buttons count
    if (pf) { S.perf = pf.dataset.perf; put('mx-perf', S.perf === 'auto' ? '' : S.perf); document.documentElement.dataset.perfAuto = S.perf === 'auto' ? '1' : '0'; setTier(S.perf === 'auto' ? autoTier() : S.perf, 'chosen'); render(); return; }
    if (e.target.closest('[data-own]')) { S.own = !S.own; put('mx-own', S.own ? '1' : '0'); apply(); kick(); render(); return; }
    if (e.target.closest('[data-reset]')) { Object.assign(S, { theme: 'aurora', scene: 'tesseract', grad: 'glow', font: 'inter', word: 'bold', own: false }); ['mx-theme', 'mx-font', 'mx-word', 'mx-scene', 'mx-grad', 'mx-motion', 'mx-surface', 'mx-blur', 'mx-own'].forEach((k) => put(k, '')); tierDefaults(); reduce = sysReduce; }
    else {
      const o = e.target.closest('[data-k]'); if (!o) return;
      const k = o.dataset.k, v = o.dataset.v; S[k] = v; put(`mx-${k}`, v);
      if (k === 'motion') reduce = false;
      if (k === 'scene' && v !== 'still' && (reduce || S.motion === 'off') && !get('mx-motion')) { reduce = false; S.motion = isLite() ? 'calm' : 'full'; put('mx-motion', S.motion); }
      if (k === 'theme') { S.scene = TH[v].scene; S.grad = TH[v].grad; put('mx-scene', S.scene); put('mx-grad', S.grad); }
    }
    apply(); kick(); render();
    pop.querySelector(`[data-k="${e.target.closest('[data-k]')?.dataset.k}"][aria-pressed="true"]`)?.focus();
  });
  pop.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-blur]')) { S.blur = +t.value; put('mx-blur', String(S.blur)); t.nextElementSibling.textContent = `${S.blur}px`; apply(); }
    if (t.matches('[data-pal]')) { PAL = { ...PAL, [t.dataset.pal]: t.value }; put('mx-pal', JSON.stringify(PAL)); if (!S.own) { S.own = true; put('mx-own', '1'); const ob = pop.querySelector('[data-own]'); if (ob) { ob.setAttribute('aria-pressed', 'true'); ob.textContent = 'Using my palette ✓'; } } apply(); kick(); }
  });
  document.addEventListener('click', () => { if (!pop.hidden) open(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { open(false); b.focus(); } });
  addEventListener('resize', () => { if (!pop.hidden) place(); });
  document.body.appendChild(pop);
}

// ---------------------------------------------------------------- tab bar: faded edges, wheel scrolls sideways, keep the open tab in view
function tabbar() {
  const t = document.querySelector('.hdr > .tabs'); if (!t) return;
  const upd = () => { const over = t.scrollWidth > t.clientWidth + 2; t.classList.toggle('ov-l', over && t.scrollLeft > 2); t.classList.toggle('ov-r', over && t.scrollLeft + t.clientWidth < t.scrollWidth - 2); };
  t.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd);
  t.addEventListener('wheel', (e) => { if (t.scrollWidth <= t.clientWidth + 2 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); t.scrollLeft += e.deltaY; }, { passive: false });
  const show = () => { const s = t.querySelector('[aria-selected="true"]'); if (!s) return; const l = s.offsetLeft - t.offsetLeft, r = l + s.offsetWidth; if (l < t.scrollLeft + 40 || r > t.scrollLeft + t.clientWidth - 40) t.scrollLeft = l - (t.clientWidth - s.offsetWidth) / 2; upd(); };
  new MutationObserver(show).observe(t, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
  setTimeout(show, 300); upd();
}

// ---------------------------------------------------------------- site-wide motion: cards rise into view, buttons ripple on press
function effects() {
  const still = () => reduce || root.dataset.motion === 'off';
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('fx-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' }) : null;
  const SEL = '.card, .hp-ch, .hm-tile, .gen-rule, .img-card, .ask-card, .plan, .hp-tcard';
  const watch = (el) => { if (!io || still() || el.dataset.fx) return; el.dataset.fx = '1'; const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) { el.classList.add('fx-in'); return; } el.classList.add('fx-rv'); io.observe(el); };
  const scan = (n) => { if (n.nodeType !== 1) return; if (n.matches?.(SEL)) watch(n); n.querySelectorAll?.(SEL).forEach(watch); };
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
  document.addEventListener('pointerdown', (e) => {
    if (still()) return;
    const b = e.target.closest('button, .chip, .chip-btn, .ghost-btn, .btn, .primary, a.hm-open'); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = document.createElement('span');
    s.className = 'fx-ripple'; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.classList.add('fx-rh'); b.appendChild(s); setTimeout(() => s.remove(), 650);
  }, { passive: true });
}

// ---------------------------------------------------------------- floating header: locks at the top, slims down once the page scrolls; phones get a tools menu
function floatHeader() {
  const h = document.querySelector('header.hdr'); if (!h) return;
  let on = false;
  const upd = () => { const y = Math.max(scrollY, document.scrollingElement?.scrollTop || 0); const f = y > 24; if (f !== on) { on = f; h.classList.toggle('is-floating', f); } };
  addEventListener('scroll', upd, { passive: true }); upd();
  const btn = document.getElementById('hdr-menu'), chips = document.getElementById('hdr-chips');
  if (btn && chips) {
    const set = (o) => { h.classList.toggle('menu-open', o); btn.setAttribute('aria-expanded', String(o)); btn.textContent = o ? '✕' : '☰'; };
    btn.addEventListener('click', (e) => { e.stopPropagation(); set(!h.classList.contains('menu-open')); });
    chips.addEventListener('click', (e) => { if (e.target.closest('button, a') && !e.target.closest('#theme-btn')) set(false); });
    document.addEventListener('click', (e) => { if (!h.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  }
}
/* ---- Light-tone contrast guard. Many panels and JS-built lists set bright text colours chosen for a dark page. With a light
   scheme, after each change this measures visible text against the background actually behind it (background colours and
   gradients composited down to the page) and darkens only text under 3.6:1, toward the scheme's own text colour. Inline colours
   it sets are marked data-cg and removed again when a dark scheme is picked. Text over images, video or 3D is left alone. */
const CG_MIN = 3, CG_SKIP = 'svg, canvas, video, .hm-hero, .hm-main, .mx-pop, .author-txt';
var cgT, cgFull, cgMO, cgSeen = new WeakSet();   // var: apply() runs at load, before this line
function cgRGB(c) { const m = c && c.match(/[\d.]+/g); if (!m) return null; let v = m.map(Number); if (c.startsWith('color(')) v = [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; return [v[0], v[1], v[2], v[3] ?? 1]; }
function cgLum([r, g, b]) { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
function cgRatio(a, b) { const x = cgLum(a), y = cgLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function cgHex(h) { h = h.trim(); if (/^#[0-9a-f]{6}$/i.test(h)) return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 1]; return cgRGB(h); }
function cgBack(e, memo) {           // composited background colours behind e (several = gradient stops, judged worst case); null over an image
  if (memo.has(e)) return memo.get(e);
  let res;
  if (!e || e === document.documentElement) res = [cgHex(getComputedStyle(root).getPropertyValue('--bg')) || [255, 255, 255]];
  else {
    const cs = getComputedStyle(e), body = e === document.body || e.tagName === 'MAIN';
    if (/url\(/.test(cs.backgroundImage) && !body) res = null;
    else {
      const c = cgRGB(cs.backgroundColor);
      const ownBg = cs.getPropertyValue('--bg').trim(), parBg = e.parentElement ? getComputedStyle(e.parentElement).getPropertyValue('--bg').trim() : ownBg;
      if (c && c[3] >= 0.99 && cs.backgroundImage === 'none') res = [c.slice(0, 3)];
      else {
        const up = ownBg !== parBg ? [cgHex(ownBg) || [13, 17, 23]] : cgBack(e.parentElement, memo);   // a dark 3D/video area starts here
        if (!up) res = null;
        else {
          const over = (arr, [r, g, b, a]) => arr.map((u) => [r * a + u[0] * (1 - a), g * a + u[1] * (1 - a), b * a + u[2] * (1 - a)]);
          let next = up;
          if (c && c[3] > 0) next = over(next, c);
          if (!body && /gradient/.test(cs.backgroundImage) && !/border-box/.test(cs.backgroundImage)) {
            let stops = (cs.backgroundImage.match(/(rgba?\([^)]*\)|color\([^)]*\))/g) || []).map(cgRGB).filter(Boolean);
            if (stops.some((st) => st[3] >= 0.9)) stops = stops.filter((st) => st[3] >= 0.9);   // a solid fill is there: see-through shine/sheen stops sit on top of it, not on the page
            if (stops.length) next = stops.flatMap((st) => over(next, st));
          }
          res = next.length > 6 ? next.slice(0, 6) : next;
        }
      }
    }
  }
  memo.set(e, res); return res;
}
function cgClear() { document.querySelectorAll('[data-cg]').forEach((e) => { e.style.removeProperty('color'); delete e.dataset.cg; }); }
function cgRun() {
  cgT = 0;
  if (root.dataset.tone !== 'light') { cgClear(); return; }
  if (cgFull) { cgFull = false; cgClear(); cgSeen = new WeakSet(); }
  const memo = new Map(), ink = cgHex(getComputedStyle(root).getPropertyValue('--text')) || [30, 30, 40], H = innerHeight;
  const tops = [...document.querySelectorAll('header, main.mode:not([hidden]), body > :not(main):not(header):not(script):not(style):not(canvas)')];
  for (const top of tops) {
    if (!top.getClientRects().length) continue;
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 3) });
    for (let n = walker.nextNode(), last = null; n; n = walker.nextNode()) {
      const e = n.parentElement; if (!e || e === last) continue; last = e;
      if (cgSeen.has(e) || e.dataset.cg) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (r.bottom < -H || r.top > 4 * H) continue;            // checked later, when scrolled near
      cgSeen.add(e);
      if (e.closest(CG_SKIP)) continue;
      const cs = getComputedStyle(e), fg = cgRGB(cs.color); if (!fg || fg[3] < 0.3 || cs.visibility === 'hidden') continue;
      const bg = cgBack(e, memo); if (!bg) continue;
      if (Math.min(...bg.map((b) => cgRatio(fg, b))) >= CG_MIN) continue;
      const dark = bg.reduce((s, b) => s + cgLum(b), 0) / bg.length < 0.18, target = dark ? [245, 247, 250] : ink;
      let col = target;
      for (const t of [0.35, 0.55, 0.75, 0.9]) {
        const m = fg.slice(0, 3).map((v, i) => Math.round(v + (target[i] - v) * t));
        if (Math.min(...bg.map((b) => cgRatio(m, b))) >= CG_MIN + 0.4) { col = m; break; }
      }
      e.style.setProperty('color', `rgb(${col.join(',')})`, 'important'); e.dataset.cg = '1';
    }
  }
}
window.__mxcg = { run: () => { cgFull = true; cgRun(); }, back: (e) => cgBack(e, new Map()), rgb: cgRGB };   // for the site's own contrast tests
function cgSchedule(full) {
  if (full) cgFull = true;
  if (root.dataset.tone !== 'light' && !document.querySelector('[data-cg]')) return;
  if (!cgMO && root.dataset.tone === 'light') {
    const forget = (el) => { if (el.dataset.cg) { el.style.removeProperty('color'); delete el.dataset.cg; } cgSeen.delete(el); };
    cgMO = new MutationObserver((list) => {
      let any = false;
      for (const m of list) {
        if (m.type === 'childList') { any = true; continue; }
        const t = m.target; if (t === document.body || t === root) { cgFull = true; any = true; continue; }
        forget(t); t.querySelectorAll('*').forEach(forget); any = true;
      }
      if (any) cgSchedule();
    });
    cgMO.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open', 'class'] });
    addEventListener('hashchange', () => cgSchedule());
    addEventListener('scroll', () => cgSchedule(), { passive: true, capture: true });
  }
  if (cgT) return; cgT = setTimeout(() => (window.requestIdleCallback || setTimeout)(cgRun, { timeout: 600 }), 260);   // throttled, never starved by constant changes
}
function init() { const c = layers(); picker(); tabbar(); field(c); effects(); frameWatch(); floatHeader(); cgSchedule(true); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
