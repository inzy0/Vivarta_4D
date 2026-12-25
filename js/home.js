// Meridian landing page (#home): moving sky (drawn on a canvas in the active theme's colours), large headline,
// whole-site search, quick links, live counts read from this build, and a feature carousel with back / forward
// arrows. Every number shown is a count of what the site actually contains (checked when written; see STATS).
// No photos, logos or claims borrowed from anyone; education and research only.
import './share_card.js'; // Share button (data-vv-share): share card, QR code, copy link, downloads
const $ = (s, r = document) => r.querySelector(s);
let started = false, raf = 0;

// counts from the site's own data (2026-12-14): genes_index.json 65,765 genes; search/index.json 5,338 entries;
// exercises/library.json 1,855; brain/tribe/clips.json 48 clips; program_rules.json 19 rules / 30 quotes; 19 tabs
const STATS = [
  ['65,765', 'human genes you can open, from DNA to the protein they make'],
  ['5,338', 'searchable entries across every tab, all from open sources'],
  ['1,855', 'exercises with their muscles, equipment and how-to'],
  ['48', 'video clips with a predicted brain response (TRIBE v2)'],
  ['30', 'quoted research sentences behind every generated training plan'],
];
const FEATURES = [
  { t: 'Program generator', d: 'Any level, goal and week layout: a full sheet with % 1RM, reps in reserve, tempo, rest, deloads and taper, built only from quoted research.', go: '#train/hp-gen', c: 'var(--accent)', icon: 'wave' },
  { t: 'Live Mirror', d: 'Your camera, tracked on this device: joint angles and range of motion in real time. No frame leaves the browser.', go: '#mirror', c: 'var(--accent2)', icon: 'body' },
  { t: '3D Atlas', d: 'Bones, muscles, nerves and vessels in 3D, each structure with its name, place and what it does.', go: '#atlas', c: 'var(--accent3)', icon: 'atlas' },
  { t: 'Brain map', d: 'Real MRI beside the 3D brain, the resting networks, and how the brain is predicted to respond to what you see and hear.', go: '#brain', c: 'var(--accent)', icon: 'brain' },
  { t: 'Training 4D', d: 'From your first session to elite: formats, annual planner, session architect, form check from your own video.', go: '#train', c: 'var(--accent2)', icon: 'bar' },
  { t: 'DNA → Protein', d: 'Every human gene, and the path from a single cell to a working human, week by week.', go: '#genome', c: 'var(--accent3)', icon: 'dna' },
];
const CHIPS = [['3D Atlas', '#atlas'], ['Training 4D', '#train'], ['Brain map', '#brain'], ['Nutrition', '#nutrition'], ['Clinical', '#clinical']];
const ICON = {
  wave: '<path d="M4 34 L14 22 L22 28 L32 12 L40 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="12" r="3" fill="currentColor"/>',
  body: '<circle cx="22" cy="8" r="4" fill="currentColor"/><path d="M22 13v14M22 17l-9 6M22 17l9-6M22 27l-6 12M22 27l7 12" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>',
  atlas: '<path d="M22 4 L38 13 V31 L22 40 L6 31 V13 Z M6 13 L22 22 L38 13 M22 22 V40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>',
  brain: '<path d="M15 8c-6 0-9 5-8 10-4 2-4 9 1 11 0 5 5 8 9 6 2 3 8 3 10 0 4 2 9-1 9-6 5-2 5-9 1-11 1-5-2-10-8-10-3-3-11-3-14 0z" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M22 8v30" stroke="currentColor" stroke-width="2" opacity=".6"/>',
  bar: '<path d="M4 22h36M8 14v16M12 16v12M32 16v12M36 14v16" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
  dna: '<path d="M12 4c0 12 20 12 20 24S12 40 12 40M32 4c0 12-20 12-20 24s20 12 20 12M14 12h16M14 32h16M17 22h10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
};

export function startHome() {
  const host = $('#mode-home');
  if (!started) { started = true; host.innerHTML = html(); wire(host); }
  sky(host);
}
export function stopHome() { cancelAnimationFrame(raf); raf = 0; }

function html() {
  return `<section class="hm-hero">
    <canvas class="hm-sky" aria-hidden="true"></canvas>
    <div class="hm-main">
      <svg class="vv-mark vv-hmark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21.5" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 3.2" opacity=".8"/><circle class="vv-hdisc" cx="24" cy="24" r="19.2"/><defs><linearGradient id="vv-mgh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--accent)"/><stop offset=".55" style="stop-color:var(--accent2)"/><stop offset="1" style="stop-color:var(--accent3)"/></linearGradient></defs><rect class="vv-mbar" x="5" y="20.5" width="38" height="5.5" rx="1"/><path class="vv-mv2" d="M17.5 12 24 26 30.5 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path class="vv-mv" d="M10.5 11 24 38 37.5 11" fill="none" stroke="url(#vv-mgh)" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><circle class="vv-mnode" cx="10.5" cy="11" r="3"/><circle class="vv-mnode" cx="37.5" cy="11" r="3"/></svg>
      <div class="vv-hero" role="img" aria-label="Vivarta 4D"><span class="vv-bar" aria-hidden="true"></span><span class="vv-name" data-t="VIVARTA" aria-hidden="true">VIVARTA</span><span class="vv-4d" aria-hidden="true">4D</span></div>
      <p class="hm-kicker vv-tag">Body · Brain · Movement</p>
      <h2 class="hm-h"><span>See the body</span> <span>move, and learn</span> <span>how it works</span></h2>
      <form class="hm-search" role="search"><input id="hm-q" type="search" placeholder="Muscle, joint, gene, test, exercise or topic" aria-label="Search the whole site" autocomplete="off"><button aria-label="Search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16.5 16.5L21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></form>
      <div class="hm-chips">${CHIPS.map(([n, h]) => `<a href="${h}">${n}</a>`).join('')}</div>
      <button type="button" class="vv-share-btn" data-vv-share aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8 15.7 6.4M8.3 13.2l7.4 4.4"/></svg>Share Vivarta · QR code</button>
    </div>
    <aside class="hm-side">
      <div class="hm-stat" aria-live="polite"><b id="hm-num">${STATS[0][0]}</b><span id="hm-cap">${STATS[0][1]}</span><i class="hm-dots">${STATS.map((_, i) => `<button data-s="${i}" aria-label="Show count ${i + 1}" class="${i ? '' : 'on'}"></button>`).join('')}</i></div>
      <div class="hm-built"><small>Built on open sources</small><p>PubMed Central open access · BodyParts3D · OpenStax · StatPearls · FreeSurfer · wger · free-exercise-db</p><small class="hm-note">Education and research only, not a diagnostic device. Runs in your browser.</small></div>
    </aside>
    <div class="hm-card">
      <button class="hm-arr" data-d="-1" aria-label="Previous feature">←</button>
      <div class="hm-feat" id="hm-feat"></div>
      <button class="hm-arr" data-d="1" aria-label="Next feature">→</button>
      <div class="hm-fdots">${FEATURES.map((_, i) => `<button data-f="${i}" aria-label="${FEATURES[i].t}"></button>`).join('')}</div>
    </div>
  </section>
  <section class="hm-grid">${FEATURES.map((f) => `<a class="hm-tile" href="${f.go}" style="--c:${f.c}"><svg viewBox="0 0 44 44">${ICON[f.icon]}</svg><b>${f.t}</b><span>${f.d}</span></a>`).join('')}</section>`;
}

function wire(host) {
  // search -> the site-wide search dialog with the query filled in
  $('.hm-search', host).onsubmit = async (e) => {
    e.preventDefault(); const q = $('#hm-q', host).value.trim();
    $('#sq-open')?.click();
    for (let i = 0; i < 40 && !$('#sq-in'); i++) await new Promise((r) => setTimeout(r, 50));
    const inp = $('#sq-in'); if (inp) { inp.value = q; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); }
  };
  // rotating counts
  let si = 0, st = 0;
  const showStat = (i) => {
    si = (i + STATS.length) % STATS.length; const [n, c] = STATS[si];
    const el = $('#hm-num', host); el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
    countUp(el, n); $('#hm-cap', host).textContent = c;
    host.querySelectorAll('.hm-dots button').forEach((b, k) => b.classList.toggle('on', k === si));
  };
  host.querySelectorAll('.hm-dots button').forEach((b) => (b.onclick = () => { showStat(+b.dataset.s); clearInterval(st); st = setInterval(() => showStat(si + 1), 5000); }));
  st = setInterval(() => { if (!host.hidden) showStat(si + 1); }, 5000);
  // feature carousel with back / forward arrows, swipe and keys
  let fi = 0, ft = 0;
  const showFeat = (i, dir = 1) => {
    fi = (i + FEATURES.length) % FEATURES.length; const f = FEATURES[fi];
    const box = $('#hm-feat', host);
    box.style.setProperty('--dir', dir);
    box.innerHTML = `<div class="hm-fin" style="--c:${f.c}"><svg viewBox="0 0 44 44" class="hm-ficon">${ICON[f.icon]}</svg><div><h3>${f.t}</h3><p>${f.d}</p></div><a class="hm-open" href="${f.go}">Open <span>→</span></a></div>`;
    host.querySelectorAll('.hm-fdots button').forEach((b, k) => b.classList.toggle('on', k === fi));
  };
  const restart = () => { clearInterval(ft); ft = setInterval(() => { if (!host.hidden) showFeat(fi + 1); }, 7000); };
  host.querySelectorAll('.hm-arr').forEach((b) => (b.onclick = () => { showFeat(fi + +b.dataset.d, +b.dataset.d); restart(); }));
  host.querySelectorAll('.hm-fdots button').forEach((b) => (b.onclick = () => { showFeat(+b.dataset.f, +b.dataset.f >= fi ? 1 : -1); restart(); }));
  let x0 = null; const card = $('.hm-card', host);
  card.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  card.addEventListener('pointerup', (e) => { if (x0 != null && Math.abs(e.clientX - x0) > 50) { const d = e.clientX < x0 ? 1 : -1; showFeat(fi + d, d); restart(); } x0 = null; });
  card.tabIndex = 0; card.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const d = e.key === 'ArrowRight' ? 1 : -1; showFeat(fi + d, d); restart(); } });
  showFeat(0); restart();
}

function countUp(el, txt) {
  const target = +txt.replace(/,/g, ''); const t0 = performance.now(); const dur = 900;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = txt; return; }
  const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// moving sky: theme-coloured gradient, drifting light, three ridge layers in parallax, a few rising particles
function sky(host) {
  const cv = $('.hm-sky', host); if (!cv) return; const ctx = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const col = (v, d) => (css.getPropertyValue(v).trim() || d);
  const A = col('--accent', '#5ee7ff'), B = col('--accent2', '#8b7bff'), C = col('--accent3', '#ff5ecf'), BG = col('--bg', '#050a14');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  const spd = document.documentElement.dataset.motion === 'calm' ? 0.4 : 1;
  const ridge = (seed, amp, base, freq) => (x, t) => base + amp * (Math.sin(x * freq + seed + t * 0.00004) * 0.55 + Math.sin(x * freq * 2.3 + seed * 1.7 - t * 0.00003) * 0.3 + Math.sin(x * freq * 5.1 + seed * 2.9) * 0.15);
  const R = [ridge(1.3, 0.07, 0.70, 0.004), ridge(4.1, 0.06, 0.80, 0.006), ridge(7.7, 0.05, 0.90, 0.009)];
  const lite = document.documentElement.dataset.perf === 'lite';
  const P = Array.from({ length: lite ? 12 : 36 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.00002 + Math.random() * 0.00005, p: i }));
  cancelAnimationFrame(raf); let lastDraw = -1e9;
  const draw = (t) => {
    if (host.hidden) { raf = 0; return; }
    if (t - lastDraw < (lite ? 66 : 33)) { raf = requestAnimationFrame(draw); return; } lastDraw = t; // background sky: 30 fps (Lite 15) is plenty
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(lite ? 1 : 1.5, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tt = t * spd;
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, mix(B, BG, 0.35)); g.addColorStop(0.55, mix(A, B, 0.5 + 0.2 * Math.sin(tt * 0.0002))); g.addColorStop(1, mix(A, '#ffffff', 0.25));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) { // drifting light
      const cx = w * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(tt * 0.00012 + i * 2.1))), cy = h * (0.25 + 0.15 * Math.cos(tt * 0.0001 + i)), rr = Math.max(w, h) * 0.45;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr); rg.addColorStop(0, hexA([A, C, B][i], 0.35)); rg.addColorStop(1, hexA([A, C, B][i], 0));
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const p of P) { const y = ((p.y - tt * p.v) % 1 + 1) % 1; ctx.globalAlpha = 0.25 + 0.5 * Math.sin(tt * 0.001 + p.p) ** 2; ctx.beginPath(); ctx.arc(p.x * w, y * h * 0.75, p.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    R.forEach((f, i) => { // ridges, far to near
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * f(x + tt * 0.004 * (i + 1), tt));
      ctx.lineTo(w, h); ctx.closePath();
      ctx.fillStyle = mix([B, A, B][i], BG, [0.45, 0.62, 0.8][i]); ctx.globalAlpha = [0.55, 0.75, 0.95][i]; ctx.fill(); ctx.globalAlpha = 1;
    });
    if (!still) raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}
function rgb(c) { const d = document.createElement('div'); d.style.color = c; document.body.appendChild(d); const m = getComputedStyle(d).color.match(/[\d.]+/g).map(Number); d.remove(); return m; }
const cache = new Map();
function toRgb(c) { if (!cache.has(c)) cache.set(c, rgb(c)); return cache.get(c); }
function mix(a, b, k) { const x = toRgb(a), y = toRgb(b); return `rgb(${x.map((v, i) => Math.round(v * (1 - k) + y[i] * k)).slice(0, 3).join(',')})`; }
function hexA(c, a) { const x = toRgb(c); return `rgba(${x[0]},${x[1]},${x[2]},${a})`; }
