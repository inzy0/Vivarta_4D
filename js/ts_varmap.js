// Training 4D -> Variation map: every way to change one exercise, drawn as a radial map.
// Centre: any movement pattern of the workbook's Exercise_Library (42,709 exercises, 264 categories), a search, or one of
// the workbook's 90 base movements. Spokes, in six divisions:
//   Position, Load & tools, Intent, Mind & context  <- Combo_Dimensions (the owner's rules: each base movement lists the
//     stances, equipment, gravity vectors, chains, planes and intents it allows; every option carries physiotherapy and
//     S&C rationale, a caution and depth points)
//   Dose, Progression ladder  <- Exercise_Library itself: the values the owner's exercises of this pattern actually use
//     (tempo, sets x reps, load, RPE, rest, frequency, loading strategy, regressions -> elite variations), with counts.
// Nothing here is generated text: every label is a workbook value. Pick one option per spoke to build a variation; its
// depth uses the generator's own formula (8D combination lab), and the library is searched for exercises that match.
import { S, T, api, esc, fmt, header, href, openStudio } from './training.js';

const $ = (s, r = document) => r.querySelector(s);
const list = (s) => String(s || '').split('|').filter(Boolean);
const DIVS = [
  { id: 'pos', name: 'Position', col: '#ffb347' },
  { id: 'tool', name: 'Load & tools', col: '#5aa9ff' },
  { id: 'int', name: 'Intent', col: '#2fd6b5' },
  { id: 'dose', name: 'Dose', col: '#ff7a6b' },
  { id: 'lad', name: 'Progression ladder', col: '#b98bff' },
  { id: 'mind', name: 'Mind & context', col: '#a6e36b' },
];
const DCOL = Object.fromEntries(DIVS.map((d) => [d.id, d.col]));
// workbook dimension -> spoke
const WB = [
  ['Stance / base', 'Stance & base', 'pos', 'Allowed stances / minds'], ['Plane', 'Plane', 'pos', 'Allowed planes'], ['Kinetic chain', 'Kinetic chain', 'pos', 'Allowed chains'],
  ['Lever', 'Lever', 'pos', null], ['Gravity / vector', 'Gravity & vector', 'pos', 'Allowed gravity'],
  ['Equipment', 'Equipment', 'tool', 'Allowed equipment'], ['Modifier', 'Modifier', 'tool', null],
  ['Intent-MOB', 'Mobility intent', 'int', 'Intents: MOB'], ['Intent-ACT', 'Activation intent', 'int', 'Intents: ACT'], ['Intent-STR', 'Strength intent', 'int', 'Intents: STR'],
  ['Intent-PWR', 'Power intent', 'int', 'Intents: PWR'], ['Intent-CON', 'Conditioning intent', 'int', 'Intents: CON'],
  ['Mindset / focus', 'Focus & mindset', 'mind', null], ['Skill type', 'Skill type', 'mind', null], ['Environment', 'Environment', 'mind', null],
];
// Exercise_Library column -> spoke
const LIB = [
  ['Position / Grip / Stance', 'Grip & stance used', 'pos'], ['Modality / Equipment', 'Modality used', 'tool'],
  ['Loading Strategy', 'Loading strategy', 'dose'], ['Tempo', 'Tempo', 'dose'], ['Sets × Reps', 'Sets × reps', 'dose'], ['Load / Intensity', 'Load & intensity', 'dose'],
  ['RPE', 'RPE', 'dose'], ['Rest', 'Rest', 'dose'], ['Frequency', 'Frequency', 'dose'],
  ['Regression (Easier)', 'Regressions', 'lad'], ['Standard Progression', 'Progressions', 'lad'], ['Advanced Progression', 'Advanced', 'lad'],
  ['Elite / Expertised Variation', 'Elite variations', 'lad'], ['Complex / Combination Progression', 'Complexes & combinations', 'lad'], ['Exercise Name', 'Named variations', 'lad'],
];
// a pattern / exercise name -> the workbook base movement whose compatibility rules apply (first match wins; shown on the page)
const PAT2BASE = [
  [/nordic|hamstring curl|hamstring eccentric/i, 'Hamstring curl / Nordic'], [/copenhagen|adduct/i, 'Copenhagen adductor plank'], [/glute bridge|hip thrust|hip extension/i, 'Glute bridge / hip thrust'],
  [/kettlebell swing|hardstyle ballistic/i, 'Kettlebell swing (hip-hinge ballistic)'], [/squat/i, 'Squat'], [/hinge|deadlift|\brdl\b|good morning/i, 'Hip hinge'], [/lunge|split/i, 'Split squat / lunge'],
  [/step-?up|single-leg/i, 'Step-up / step-down'], [/calf|plantarflex/i, 'Calf raise / ankle complex'], [/lateral bound|shuffle|agility — lateral/i, 'Lateral bound / shuffle'],
  [/jump|hop|plyometric|bound/i, 'Jump and land'], [/sprint|speed|acceleration|max velocity/i, 'Sprint (acceleration / max velocity)'], [/agility|change of direction|cutting|deceleration/i, 'Change of direction / cutting'],
  [/horizontal push|bench|push-?up|chest/i, 'Horizontal push'], [/vertical push|overhead press|press isometric|overhead/i, 'Vertical push'], [/horizontal pull|\brow\b|rows/i, 'Horizontal pull'],
  [/vertical pull|pull-?up|chin-?up|pulldown/i, 'Vertical pull'], [/anti-extension|ab wheel|rollout/i, 'Anti-extension'], [/anti-rotation/i, 'Anti-rotation'], [/lateral flexion/i, 'Anti-lateral flexion'],
  [/rotation|chop|rotational/i, 'Rotation / chop'], [/carry|farmer|suitcase/i, 'Loaded carry'], [/olympic|clean|snatch|high pull/i, 'Pull from floor (clean/high pull)'], [/jerk|push press/i, 'Push press / jerk (overhead drive)'],
  [/thruster/i, 'Squat-to-press (thruster)'], [/get-?up/i, 'Turkish get-up'], [/sled/i, 'Sled push / drag'], [/biceps|curl/i, 'Elbow flexion (curl / hammer)'], [/triceps/i, 'Elbow extension (triceps)'],
  [/rotator|cuff|external rotation/i, 'Rotator cuff ER/IR'], [/scap/i, 'Scapular control'], [/throw|medicine ball|slam/i, 'Throw / catch'], [/grip|forearm|climbing grip/i, 'Grip / forearm'],
  [/balance|propriocep|y-balance/i, 'Single-leg balance reach (Y-balance / star)'], [/breath/i, '360° diaphragmatic breathing'], [/neck/i, 'Neck 4-way strength'], [/crawl|locomotion|animal/i, 'Locomotion flow (animal flow)'],
  [/thoracic/i, 'Thoracic mobility drill'], [/foot intrinsic|short foot/i, 'Foot intrinsic / short foot'], [/tibialis/i, 'Tibialis raise / anterior shin'], [/hang|dead hang/i, 'Hang / support'],
  [/dip\b|dips/i, 'Dip / support press'], [/shrug/i, 'Shrug / scapular elevation'], [/deltoid|lateral raise/i, 'Y-T-W raise (lower trapezius)'], [/rope climb/i, 'Rope climb / climbing pull'], [/battle rope/i, 'Battle rope waves'],
  [/skip|jump rope/i, 'Skipping / jump rope'], [/knee extension/i, 'Knee extension'], [/back extension|prone extension/i, 'Back extension / spinal extensor endurance'], [/hollow/i, 'Hollow body / gymnastics core'],
];
const V = { pat: 'Squat Pattern', q: '', cat: '', base: null, baseAuto: true, divs: new Set(['pos', 'tool', 'int', 'dose', 'lad', 'mind']), top: 8, sel: {}, vb: null, facets: {}, total: 0 };
try { const s = JSON.parse(localStorage.getItem('vm-state') || '{}'); Object.assign(V, { pat: s.pat ?? V.pat, q: s.q ?? '', cat: s.cat ?? '', top: s.top || 8 }); if (s.divs) V.divs = new Set(s.divs); } catch { /* blocked */ }
const save = () => { try { localStorage.setItem('vm-state', JSON.stringify({ pat: V.pat, q: V.q, cat: V.cat, top: V.top, divs: [...V.divs] })); } catch { /* blocked */ } };

const D = () => T('Combo_Dimensions');
const dim = (k) => D().filter((r) => r.Dimension === k);
const BASES = () => ['Lower', 'Upper', 'Core', 'Total'].flatMap((g) => dim(`Base-${g}`).map((r) => ({ ...r, group: g })));
const centreName = () => (V.q ? `“${V.q}”` : V.pat || (V.base && V.base.Option) || 'All exercises');
function baseFor(name) { for (const [re, b] of PAT2BASE) if (re.test(name)) { const r = BASES().find((x) => x.Option === b); if (r) return { r, re }; } return null; }

export async function page(p, main, args) {
  if (args && args[0]) { V.pat = decodeURIComponent(args[0]); V.q = ''; }
  const fac = S.B.facets.Exercise_Library, cats = fac.Category || [], pats = fac['Movement Pattern'] || [];
  main.innerHTML = `${header('Variation map', 'Every way to change one exercise, on one map. Pick a movement pattern from your library (or search, or a workbook base movement); the spokes show what your workbook allows for it and what your own exercises of that pattern actually use. Click one option per spoke to build a variation.', 'Library')}
    <section class="card vm-top">
      <div class="bar">
        <label>Category <select class="tr-sel" id="vm-cat"><option value="">all ${fmt(cats.length)}</option>${cats.map(([v, n]) => `<option value="${esc(v)}" ${V.cat === v ? 'selected' : ''}>${esc(v)} (${fmt(n)})</option>`).join('')}</select></label>
        <label>Movement pattern <select class="tr-sel" id="vm-pat"></select></label>
        <label>or search <input class="tr-in" id="vm-q" type="search" placeholder="e.g. nordic, landmine, sprint" value="${esc(V.q)}" style="width:170px"></label>
        <label>Workbook base <select class="tr-sel" id="vm-base"><option value="">auto from the pattern</option>${['Lower', 'Upper', 'Core', 'Total'].map((g) => `<optgroup label="${g}">${dim(`Base-${g}`).map((r) => `<option>${esc(r.Option)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      </div>
      <div class="bar" style="margin-top:6px">${DIVS.map((d) => `<button class="chip-btn vm-div ${V.divs.has(d.id) ? 'on' : ''}" data-d="${d.id}" style="--c:${d.col}"><i style="background:${d.col}"></i>${d.name}</button>`).join('')}
        <label class="mini">options per library spoke <input type="range" id="vm-top" min="3" max="20" value="${V.top}"> <b id="vm-topv">${V.top}</b></label></div>
      <p class="fine" id="vm-rule"></p>
    </section>
    <div class="vm-grid">
      <section class="card vm-stage"><div class="vm-head"><div><h2 class="vm-title" id="vm-title"></h2><p class="vm-sub" id="vm-sub"></p></div>
        <div class="vm-zoom"><button class="ghost-btn" data-z="1.25">+</button><button class="ghost-btn" data-z="0.8">−</button><button class="ghost-btn" data-z="0">Fit</button><button class="ghost-btn" id="vm-full">⛶</button></div></div>
        <div class="vm-svgbox" id="vm-box"><p class="muted">Loading…</p></div><p class="fine">Scroll or pinch to zoom, drag to move. Hover an option for its rationale; click to pick it.</p></section>
      <section class="card sticky vm-side" id="vm-side"></section>
    </div>`;
  fillPats(pats);
  $('#vm-cat').onchange = async (e) => { V.cat = e.target.value; const r = V.cat ? (await api('facet', { t: 'Exercise_Library', col: 'Movement Pattern', f: { Category: V.cat } })).values : pats; fillPats(r, true); };
  $('#vm-pat').onchange = (e) => { V.pat = e.target.value; V.q = ''; $('#vm-q').value = ''; V.sel = {}; load(); };
  let qt = 0; $('#vm-q').oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { V.q = e.target.value.trim(); V.sel = {}; load(); }, 450); };
  $('#vm-base').onchange = (e) => { V.baseAuto = !e.target.value; V.base = e.target.value ? BASES().find((b) => b.Option === e.target.value) : null; V.sel = {}; load(); };
  main.querySelectorAll('.vm-div').forEach((b) => { b.onclick = () => { V.divs.has(b.dataset.d) ? V.divs.delete(b.dataset.d) : V.divs.add(b.dataset.d); b.classList.toggle('on'); draw(); }; });
  $('#vm-top').oninput = (e) => { V.top = +e.target.value; $('#vm-topv').textContent = V.top; draw(); };
  main.querySelectorAll('[data-z]').forEach((b) => { b.onclick = () => zoom(+b.dataset.z); });
  $('#vm-full').onclick = () => { const st = main.querySelector('.vm-stage'); st.classList.toggle('vm-fs'); };
  if (V.cat) $('#vm-cat').onchange({ target: $('#vm-cat') });
  await load();
}
function fillPats(arr, pickFirst) {
  const sel = $('#vm-pat'); sel.innerHTML = arr.slice(0, 600).map(([v, n]) => `<option value="${esc(v)}" ${v === V.pat ? 'selected' : ''}>${esc(v)} (${fmt(n)})</option>`).join('');
  if (pickFirst && !arr.some(([v]) => v === V.pat) && arr[0]) { V.pat = arr[0][0]; sel.value = V.pat; V.sel = {}; load(); }
}

async function load() {
  save();
  const f = V.q ? {} : { 'Movement Pattern': V.pat }, q = V.q;
  if (V.baseAuto) { const m = baseFor(V.q || V.pat); V.base = m ? m.r : null; V.baseRe = m ? m.re : null; }
  $('#vm-box').innerHTML = '<p class="muted">Reading your library…</p>';
  const tok = (V.tok = (V.tok || 0) + 1);
  const res = await Promise.all(LIB.map(([c]) => api('facet', { t: 'Exercise_Library', col: c, f, q }).catch(() => ({ values: [], total: 0 }))));
  if (tok !== V.tok) return; // a newer choice is loading
  V.facets = Object.fromEntries(LIB.map(([c], i) => [c, res[i].values.filter(([v]) => v && v !== '-' && String(v).trim())]));
  V.total = res[0] ? res[0].total : 0;
  const b = V.base;
  $('#vm-rule').innerHTML = b ? `Workbook rules from base movement <b>${esc(b.Option)}</b> (${esc(b.group)}) ${V.baseAuto && V.baseRe ? `· matched by <code>${esc(String(V.baseRe.source))}</code> in “${esc(V.q || V.pat)}”` : '· chosen by you'}. Components it allows: ${list(b['Extra (|components| / class / sets x reps)']).join(', ') || '—'}.` : 'No workbook base movement matches this pattern, so every workbook option is shown without its compatibility filter. Choose a base above to apply one.';
  draw();
}

function spokes() {
  const b = V.base, out = [];
  for (const [d, label, div, allowCol] of WB) {
    if (!V.divs.has(div)) continue;
    let rows = dim(d);
    if (b) {
      if (d.startsWith('Intent-')) { const comp = d.slice(7); if (!list(b['Extra (|components| / class / sets x reps)']).includes(comp)) continue; const al = list(b[allowCol]); if (al.length) rows = rows.filter((r) => al.some((a) => r.Option === a || r.Option.startsWith(a.split(' (')[0]))); }
      else if (d === 'Lever' && b['Lever applies (Y/N)'] === 'N') rows = rows.filter((r) => r.Option === 'Medium lever');
      else if (allowCol) { const al = list(b[allowCol]); if (al.length) rows = rows.filter((r) => al.includes(r.Option)); }
    }
    if (rows.length) out.push({ key: d, label, div, opts: rows.map((r) => ({ v: r.Option, row: r })) });
  }
  for (const [c, label, div] of LIB) {
    if (!V.divs.has(div)) continue; const vals = (V.facets[c] || []).slice(0, V.top);
    if (vals.length) out.push({ key: c, label, div, lib: true, opts: vals.map(([v, n]) => ({ v: String(v), n })) });
  }
  const order = DIVS.map((d) => d.id); return out.map((x, i) => [x, i]).sort((a, b) => order.indexOf(a[0].div) - order.indexOf(b[0].div) || a[1] - b[1]).map((x) => x[0]);
}

// ---------------------------------------------------------------- radial layout (own design: sectors sized by option count)
const SZ = 2000, CX = SZ / 2, CY = SZ / 2, R0 = 150, R1 = 300, R2 = 470, RMAX = 950, FS = 16;
const tw = (s) => s.length * FS * 0.53 + 6;
const short = (s, n = 38) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
function layout(SP) {
  const weight = SP.map((s) => Math.max(7, s.opts.length + 2.5)), tot = weight.reduce((a, b) => a + b, 0); let a0 = -Math.PI / 2;
  const boxes = [], items = [];
  SP.forEach((s, si) => {
    const span = (weight[si] / tot) * Math.PI * 2, mid = a0 + span / 2; s.ang = mid;
    let rs = R1 + (si % 2) * 70, sb; for (let k = 0; k < 12; k++) { sb = lbox(CX + rs * Math.cos(mid), CY + rs * Math.sin(mid), s.label.toUpperCase(), Math.cos(mid), 1.25); if (!boxes.some((q) => hit(q, sb))) break; rs += 26; }
    s.x = CX + rs * Math.cos(mid); s.y = CY + rs * Math.sin(mid); s.r = rs; boxes.push(sb);
    const n = s.opts.length;
    s.opts.forEach((o, i) => {
      const phi = a0 + span * (0.08 + 0.84 * (n === 1 ? 0.5 : i / (n - 1))), c = Math.cos(phi), sn = Math.sin(phi), txt = short(o.v) + (o.n ? `  ${fmt(o.n)}` : '');
      let r = Math.max(R2, s.r + 90) + (i % 3) * 40, bx;
      for (let k = 0; k < 40; k++) { bx = lbox(CX + r * c, CY + r * sn, txt, c, 1); if (!boxes.some((q) => hit(q, bx)) || r > RMAX) break; r += 22; }
      const x = CX + r * c, room = bx.anchor === 'start' ? SZ - 10 - x : bx.anchor === 'end' ? x - 10 : Math.min(x, SZ - x) * 2 - 20, extra = o.n ? String(o.n).length + 2 : 0;
      const fitN = Math.max(8, Math.floor(room / (FS * 0.53)) - extra), label = short(o.v, Math.min(38, fitN));
      if (label.length < short(o.v).length) bx = lbox(x, CY + r * sn, label + (o.n ? `  ${o.n}` : ''), c, 1);
      boxes.push(bx); items.push({ s, o, x, y: CY + r * sn, c, txt, label, anchor: bx.anchor });
    });
    a0 += span;
  });
  return items;
}
function lbox(x, y, txt, c, k) { const w = tw(txt) * k, h = FS * 1.5 * k, anchor = c > 0.18 ? 'start' : c < -0.18 ? 'end' : 'middle'; const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2; return { x0, y0: y - h * 0.7, x1: x0 + w, y1: y - h * 0.7 + h, anchor }; }
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function draw() {
  const SP = spokes(), items = layout(SP), n = items.length, divsOn = new Set(SP.map((s) => s.div));
  $('#vm-title').textContent = short(centreName(), 60);
  $('#vm-sub').innerHTML = `<b>${fmt(n)}</b> ways to change it · <b>${SP.length}</b> variables in <b>${divsOn.size}</b> divisions · ${fmt(V.total)} of your exercises ${V.q ? 'match the search' : 'use this pattern'}`;
  const words = centreName().replace(/[“”]/g, '').split(/\s+/), lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > 12 && cur) { lines.push(cur); cur = w; } else cur = `${cur} ${w}`.trim(); } if (cur) lines.push(cur);
  const L3 = lines.slice(0, 4), fsC = L3.length > 3 ? 30 : 38;
  const svg = `<svg viewBox="${V.vb ? V.vb.join(' ') : `0 0 ${SZ} ${SZ}`}" class="vm-svg" id="vm-svg">
    ${items.map((it) => `<path d="M${it.s.x.toFixed(1)},${it.s.y.toFixed(1)} L${it.x.toFixed(1)},${(it.y - 5).toFixed(1)}" class="vm-ln" stroke="${DCOL[it.s.div]}"/>`).join('')}
    ${SP.map((s) => `<line x1="${(CX + (R0 + 8) * Math.cos(s.ang)).toFixed(1)}" y1="${(CY + (R0 + 8) * Math.sin(s.ang)).toFixed(1)}" x2="${s.x.toFixed(1)}" y2="${s.y.toFixed(1)}" stroke="${DCOL[s.div]}" stroke-width="3"/>`).join('')}
    <circle cx="${CX}" cy="${CY}" r="${R0 + 14}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="2"/><circle cx="${CX}" cy="${CY}" r="${R0}" fill="#f4f1ea"/>
    ${L3.map((l, i) => `<text x="${CX}" y="${CY + (i - (L3.length - 1) / 2) * fsC * 1.05 + fsC * 0.35}" text-anchor="middle" class="vm-ctr" font-size="${fsC}">${esc(l.toUpperCase())}</text>`).join('')}
    ${SP.map((s) => { const c = Math.cos(s.ang), a = c > 0.18 ? 'start' : c < -0.18 ? 'end' : 'middle'; return `<text x="${s.x.toFixed(1)}" y="${s.y.toFixed(1)}" text-anchor="${a}" class="vm-spk" fill="${DCOL[s.div]}" dx="${a === 'start' ? 6 : a === 'end' ? -6 : 0}">${esc(s.label.toUpperCase())}</text>`; }).join('')}
    ${items.map((it, i) => { const on = V.sel[it.s.key] === it.o.v; return `<text x="${it.x.toFixed(1)}" y="${it.y.toFixed(1)}" text-anchor="${it.anchor}" class="vm-opt${on ? ' on' : ''}${it.o.n ? ' lib' : ''}" data-i="${i}">${esc(it.label)}${it.o.n ? `<tspan class="vm-n" dx="6">${fmt(it.o.n)}</tspan>` : ''}</text>`; }).join('')}
  </svg>`;
  $('#vm-box').innerHTML = svg; V.items = items;
  const el = $('#vm-svg');
  el.querySelectorAll('.vm-opt').forEach((t) => {
    const it = items[+t.dataset.i];
    t.onmouseenter = (e) => tipShow(e, it); t.onmousemove = (e) => tipShow(e, it); t.onmouseleave = () => tipShow(null);
    t.onclick = () => { if (V.drag && V.drag.moved) return; V.sel[it.s.key] === it.o.v ? delete V.sel[it.s.key] : (V.sel[it.s.key] = it.o.v); t.classList.toggle('on'); el.querySelectorAll('.vm-opt').forEach((x) => { const j = items[+x.dataset.i]; x.classList.toggle('on', V.sel[j.s.key] === j.o.v); }); side(); };
  });
  panzoom(el); side();
}

let tipEl = null;
function tipShow(e, it) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip vm-tip'; document.body.appendChild(tipEl); }
  if (!e) { tipEl.hidden = true; return; }
  const r = it.o.row, div = DIVS.find((d) => d.id === it.s.div);
  tipEl.innerHTML = `<b style="color:${div.col}">${esc(it.s.label)}</b><br><b>${esc(it.o.v)}</b>${it.o.n ? `<br>${fmt(it.o.n)} of ${fmt(V.total)} of your exercises here use it` : ''}
    ${r ? `${r['Physiotherapy rationale'] ? `<br><i>Physio</i>: ${esc(r['Physiotherapy rationale'])}` : ''}${r['S&C rationale'] ? `<br><i>S&amp;C</i>: ${esc(r['S&C rationale'])}` : ''}${r.Caution ? `<br><span style="color:#ffb020">⚠ ${esc(r.Caution)}</span>` : ''}${r['Points (depth +/-; base depth for Intent)'] !== '' && r['Points (depth +/-; base depth for Intent)'] != null ? `<br><small>depth points ${esc(r['Points (depth +/-; base depth for Intent)'])}</small>` : ''}` : ''}`;
  tipEl.hidden = false; const x = Math.min(innerWidth - 340, e.clientX + 14), y = Math.min(innerHeight - tipEl.offsetHeight - 8, e.clientY + 14); tipEl.style.left = `${x}px`; tipEl.style.top = `${y}px`;
}

// ---------------------------------------------------------------- your variation
function side() {
  const host = $('#vm-side'), picks = Object.entries(V.sel); const SPk = Object.fromEntries((spokes()).map((s) => [s.key, s]));
  if (!picks.length) { host.innerHTML = `<h3>Your variation</h3><p class="muted">Click one option on any spoke to start. Each spoke holds one choice; click again to clear it.</p>${saved()}`; bindSaved(); return; }
  const rowOf = (k, v) => D().find((r) => r.Dimension === k && r.Option === v);
  const wb = picks.map(([k, v]) => [k, v, rowOf(k, v)]).filter((x) => x[2]);
  const intent = wb.find(([k]) => k.startsWith('Intent-')), pts = (r) => +r['Points (depth +/-; base depth for Intent)'] || 0;
  const depth = intent ? Math.max(1, Math.min(6, Math.round(pts(intent[2]) + wb.filter((x) => x !== intent).reduce((a, x) => a + pts(x[2]), 0)))) : null;
  const fits = depth ? T('Phase_System').filter((p) => depth >= +p['Depth Min'] && depth <= +p['Depth Max']).map((p) => p.Code) : [];
  const name = `${centreName()} — ${picks.map(([, v]) => v).join(' · ')}`;
  const cautions = wb.map((x) => x[2].Caution).filter(Boolean);
  host.innerHTML = `<h3>Your variation</h3><p class="vm-name">${esc(name)}</p>
    <div class="links-row">${depth ? `<span class="pill acc">depth L${depth}</span>` : '<span class="pill">pick an intent for a depth</span>'}${V.base ? `<span class="pill">${esc(V.base.Option)}</span>` : ''}</div>
    ${depth ? `<p class="mini">Depth uses the generator's formula (intent base points + every other workbook choice's points, clamped 1–6). Phases whose depth band holds L${depth}: ${fits.map((p) => `<a class="lk" href="${href('phases', p)}">${p}</a>`).join(' ') || 'none'}.</p>` : ''}
    <table class="tt vm-pick"><tbody>${picks.map(([k, v]) => { const s = SPk[k]; return `<tr><td class="mini" style="color:${s ? DCOL[s.div] : '#9aa3b8'}">${esc(s ? s.label : k)}</td><td>${esc(v)}</td><td><button class="ghost-btn vm-x" data-k="${esc(k)}">×</button></td></tr>`; }).join('')}</tbody></table>
    ${wb.length ? `<details open><summary class="mini">Why, from your workbook</summary>${wb.map(([k, v, r]) => `<p class="mini"><b>${esc(v)}</b>${r['Physiotherapy rationale'] ? ` · <i>Physio</i>: ${esc(r['Physiotherapy rationale'])}` : ''}${r['S&C rationale'] ? ` · <i>S&amp;C</i>: ${esc(r['S&C rationale'])}` : ''}</p>`).join('')}</details>` : ''}
    ${cautions.length ? `<p class="mini" style="color:var(--warn,#ffb020)">⚠ ${esc(cautions.join('; '))}</p>` : ''}
    <div class="bar"><button class="primary small" id="vm-find">Find in my library</button><button class="ghost-btn" id="vm-save">Save</button><button class="ghost-btn" id="vm-copy">Copy</button>${V.base ? `<button class="ghost-btn" id="vm-anim">▶ Animate base</button>` : ''}</div>
    <div id="vm-found"></div>${saved()}`;
  host.querySelectorAll('.vm-x').forEach((b) => { b.onclick = () => { delete V.sel[b.dataset.k]; draw(); }; });
  $('#vm-copy').onclick = () => navigator.clipboard && navigator.clipboard.writeText(name);
  $('#vm-save').onclick = () => { const L = savedList(); L.unshift({ name, at: new Date().toISOString().slice(0, 10), pat: V.pat, q: V.q, sel: V.sel, depth }); try { localStorage.setItem('vm-saved', JSON.stringify(L.slice(0, 60))); } catch { /* blocked */ } side(); };
  if ($('#vm-anim')) $('#vm-anim').onclick = () => openStudio(V.base.Option);
  $('#vm-find').onclick = async () => {
    const f = V.q ? {} : { 'Movement Pattern': V.pat }; for (const [k, v] of picks) if (LIB.some(([c]) => c === k) && k !== 'Exercise Name') f[k] = v;
    const named = V.sel['Exercise Name'];
    const r = await api('table', { t: 'Exercise_Library', f, q: named || V.q, lim: 40, cols: ['Exercise Name', 'Loading Strategy', 'Tempo', 'Sets × Reps', 'Rest', 'Depth (1-6)'] });
    $('#vm-found').innerHTML = `<p class="mini">${fmt(r.total)} of your exercises match the library choices (${Object.keys(f).length} filters${named || V.q ? ' + search' : ''}); workbook choices are not columns of the library, so they do not filter.</p><div class="tt-wrap" style="max-height:300px"><table class="tt"><thead><tr>${r.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((x) => `<tr>${x.slice(1).map((v) => `<td class="mini">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  bindSaved();
}
const savedList = () => { try { return JSON.parse(localStorage.getItem('vm-saved') || '[]'); } catch { return []; } };
function saved() { const L = savedList(); return L.length ? `<details class="vm-saved"><summary class="mini">Saved variations (${L.length}, this browser)</summary>${L.map((x, i) => `<div class="mini vm-sv"><a href="#" data-sv="${i}">${esc(x.name)}</a> <small>${esc(x.at)}${x.depth ? ` · L${x.depth}` : ''}</small> <button class="ghost-btn" data-del="${i}">×</button></div>`).join('')}</details>` : ''; }
function bindSaved() {
  document.querySelectorAll('[data-sv]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const x = savedList()[+a.dataset.sv]; V.pat = x.pat; V.q = x.q || ''; V.sel = { ...x.sel }; $('#vm-q').value = V.q; const ps = $('#vm-pat'); if ([...ps.options].some((o) => o.value === V.pat)) ps.value = V.pat; load(); }; });
  document.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { const L = savedList(); L.splice(+b.dataset.del, 1); try { localStorage.setItem('vm-saved', JSON.stringify(L)); } catch { /* blocked */ } side(); }; });
}

// ---------------------------------------------------------------- zoom and pan (wheel, drag, pinch)
function setVB(el, vb) { V.vb = vb; el.setAttribute('viewBox', vb.map((v) => v.toFixed(1)).join(' ')); }
function zoom(k, cx, cy) {
  const el = $('#vm-svg'); if (!el) return; if (!k) { V.vb = null; el.setAttribute('viewBox', `0 0 ${SZ} ${SZ}`); return; }
  const vb = V.vb || [0, 0, SZ, SZ], w = Math.max(240, Math.min(SZ * 1.2, vb[2] / k)), px = cx ?? vb[0] + vb[2] / 2, py = cy ?? vb[1] + vb[3] / 2;
  setVB(el, [px - (px - vb[0]) * (w / vb[2]), py - (py - vb[1]) * (w / vb[3]), w, w]);
}
function panzoom(el) {
  const toSvg = (e) => { const r = el.getBoundingClientRect(), vb = V.vb || [0, 0, SZ, SZ], s = Math.max(vb[2] / r.width, vb[3] / r.height); const ox = (r.width * s - vb[2]) / 2, oy = (r.height * s - vb[3]) / 2; return [vb[0] + (e.clientX - r.left) * s - ox, vb[1] + (e.clientY - r.top) * s - oy, s]; };
  el.onwheel = (e) => { e.preventDefault(); const [x, y] = toSvg(e); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, x, y); };
  const pts = new Map();
  el.onpointerdown = (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) V.drag = { x: e.clientX, y: e.clientY, vb: (V.vb || [0, 0, SZ, SZ]).slice(), moved: false }; else { const [a, b] = [...pts.values()]; V.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; } };
  el.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && V.pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); const [x, y] = toSvg({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }); zoom(d / V.pinch.d, x, y); V.pinch.d = d; if (V.drag) V.drag.moved = true; return; }
    if (!V.drag) return; const dx = e.clientX - V.drag.x, dy = e.clientY - V.drag.y; if (Math.hypot(dx, dy) > 4) { V.drag.moved = true; el.setPointerCapture(e.pointerId); }
    if (V.drag.moved) { const s = toSvg(e)[2]; setVB(el, [V.drag.vb[0] - dx * s, V.drag.vb[1] - dy * s, V.drag.vb[2], V.drag.vb[3]]); }
  };
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) V.pinch = null; if (!pts.size) setTimeout(() => { V.drag = null; }, 0); };
  el.onpointerup = up; el.onpointercancel = up;
}
