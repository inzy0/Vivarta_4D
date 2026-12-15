// Training 4D -> High performance: S&C programming from scratch to elite.
// Knowledge: data/anatomy_lab/performance/performance.json (tools/performance_build.py) - every sentence quoted unchanged
// from open-access reviews / position statements / meta-analyses (PMC OA, licence per article). Nothing model-written.
// Tools: Annual planner (yearly plan, phases, volume / intensity waves, deloads, tapers, group members) and Session
// architect (warm-up -> activation -> potentiation -> primary -> secondary -> accessory -> conditioning, exercises from the
// workbook library, pattern balance, micro / standard / mega doses across the week, group station rotation). Every
// number in the tools is the user's own setting: the shapes the models start from are drawn the way the quoted
// literature describes each model, in relative units, and are meant to be changed. Plans stay in this browser.
import { S, api, esc, fmt, go, href, header, bindTips, PAL } from './training.js';

const $ = (s, r = document) => r.querySelector(s);
let D = null;
async function data() {
  if (D) return D;
  const r = await fetch('/meridian-4D/rt/performance/performance.json'); if (!r.ok) throw new Error('High-performance data not built (tools/performance_build.py)');
  D = await r.json(); return D;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const LEVELS = [
  ['scratch', 'From scratch', 'No training history: movement literacy, habits, technique, first strength.'],
  ['beginner', 'Beginner', 'Learning the main patterns under load; most programmes work.'],
  ['intermediate', 'Intermediate', 'Progress slows; variation and planned overload matter.'],
  ['advanced', 'Advanced', 'Small gains, organised phases, monitored fatigue.'],
  ['elite', 'Elite', 'Competition calendar drives everything; peaking and maintenance.'],
  ['pro', 'Professional / world-class', 'Individual detail, staff team, data, decisions every day.'],
];
const LEVEL_NOTE = 'Level descriptions are navigation labels for this page, not quotes; open a chapter for what the literature says.';
const LV_CH = (lv) => (D.chapters.filter((c) => c.levels.includes(lv) || c.levels.includes('all') || (lv === 'pro' && (c.levels.includes('elite')))));
const CH_TOOL = { periodization: 'hp-plan', taper: 'hp-plan', inseason: 'hp-plan', monitoring: 'hp-plan', warmup: 'hp-session', patterns: 'hp-session', power: 'hp-session', hypertrophy: 'hp-session', variables: 'hp-session', conditioning: 'hp-session', speed: 'hp-session', individual: 'hp-session', autoreg: 'hp-session' };
const CH_METHODS = {
  periodization: /periodisation|fitness-fatigue|polarised/i, taper: /taper|Mujika/i, inseason: /microdos|integral|tactical|undulating/i, warmup: /post-activation|French|complex/i,
  power: /complex|French|triphasic|eccentric|cluster|Dietz|Cometti|Verkhoshansky/i, autoreg: /velocity|autoreg|González/i, monitoring: /acute|Gabbett|fitness-fatigue|Banister/i,
  ltad: /youth|Lloyd/i, variables: /cluster|autoreg|undulating/i, hypertrophy: /undulating|cluster|eccentric/i, speed: /velocity|complex/i, conditioning: /polarised|Seiler/i,
  levels: /Bompa|Zatsiorsky|Stone/i, patterns: /dynamic strength|eccentric/i, individual: /tactical|autoreg|dynamic strength/i, environment: /Bompa|Issurin|Matve/i,
};

export async function page(p, main, args) {
  try { await data(); } catch (e) { main.innerHTML = `<section class="card"><p class="muted">${esc(e.message)}</p></section>`; return; }
  if (p === 'hp') return guide(main, args);
  if (p === 'hp-learn') return chapter(main, args);
  if (p === 'hp-plan') return planner(main, args);
  if (p === 'hp-session') return architect(main, args);
  if (p === 'hp-methods') return methods(main, args);
  if (p === 'hp-people') return people(main, args);
  if (p === 'hp-sources') return sources(main);
}

const cite = (s) => `${esc((s.authors || []).slice(0, 3).join(', '))}${(s.authors || []).length > 3 ? ' et al.' : ''} (${esc(s.year)}). <i>${esc(s.title)}</i>. ${esc(s.journal)}. <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.pmcid)}</a> · ${esc(s.lic)}`;
const ref = (pid) => D.refs[pid] || { pmcid: pid, title: pid, url: `https://pmc.ncbi.nlm.nih.gov/articles/${pid}/`, lic: '', year: '', journal: '', authors: [] };
const quote = (t, src, sec) => `<blockquote class="hp-q">“${esc(t)}”<small>${sec ? `${esc(sec)} · ` : ''}${src}</small></blockquote>`;

// ================================================================= GUIDE
function guide(main) {
  const nQ = D.chapters.reduce((a, c) => a + c.sources.reduce((b, s) => b + s.abstract.length + s.points.length, 0), 0);
  const nM = D.methods.reduce((a, m) => a + m.quotes.length, 0);
  main.innerHTML = `${header('High performance: from scratch to elite', `How strength and conditioning programmes are built and progressed, for one athlete or a group, from a first session to a world-class season: ${D.chapters.length} chapters with ${fmt(nQ)} quoted sentences from ${new Set(D.chapters.flatMap((c) => c.sources.map((s) => s.pmcid))).size} open-access sources, ${D.methods.length} methods and names quoted from ${Object.keys(D.refs).length} articles in all, an annual planner and a session architect you can edit.`)}
    <section class="card"><h3>The ladder</h3><p class="muted fine">Pick a level to see the chapters that serve it. ${LEVEL_NOTE}</p>
      <div id="hp-ladder">${ladderSvg()}</div><div id="hp-lv"></div></section>
    <section class="card"><h3>How a programme is built</h3><p class="muted fine">The planning loop used across these pages. Each step opens the chapter or tool behind it.</p>${cycleSvg()}</section>
    <section class="card"><h3>Chapters</h3><div class="hp-grid">${D.chapters.map((c, i) => `<a class="hp-ch" href="${href('hp-learn', c.id)}" style="--c:${PAL[i % PAL.length]}"><b>${esc(c.title)}</b>
      <small>${c.sources.length} sources · ${c.sources.reduce((b, s) => b + s.abstract.length + s.points.length, 0)} quoted sentences</small><span>${c.levels.map((l) => esc((LEVELS.find((x) => x[0] === l) || [0, 'All levels'])[1])).join(' · ')}</span></a>`).join('')}</div></section>
    <section class="card"><h3>Tools</h3><div class="hp-grid">
      <a class="hp-ch" href="${href('hp-plan')}" style="--c:#6fd3ff"><b>Annual planner</b><small>Yearly plan, phases, competitions, volume / intensity waves, deloads, tapers, group members with individual adjustments. Drag the chart to edit.</small></a>
      <a class="hp-ch" href="${href('hp-gen')}" style="--c:#ff8fa3"><b>Program generator</b><small>Any level, goal, days a week and length: a full week-by-week sheet (A1/B1 order, % 1RM or reps in reserve, auto loads, tempo, rest, deloads, taper) built only from quoted rules. Download for Google Sheets / Excel.</small></a>
      <a class="hp-ch" href="${href('hp-session')}" style="--c:#64e6a8"><b>Session architect</b><small>Warm-up, primary / secondary / accessory activation, potentiation, main and accessory lifts, conditioning; exercises from your library; pattern balance; micro, standard and mega doses across the week; group station rotation.</small></a>
      <a class="hp-ch" href="${href('hp-methods')}" style="--c:#b49bff"><b>Methods and their makers</b><small>${D.methods.filter((m) => m.kind === 'method').length} methods and ${D.methods.filter((m) => m.kind === 'people').length} names, ${nM} quoted sentences from a pool of ${fmt(D.pool_size)} articles.</small></a>
      <a class="hp-ch" href="${href('hp-people')}" style="--c:#6fd3ff"><b>People and their methods</b><small>Sports science, performance, S&amp;C, sports medicine, physiotherapy and surgery: who is credited with which method, in quoted sentences.</small></a>
      <a class="hp-ch" href="${href('hp-sources')}" style="--c:#ffc067"><b>Sources and licences</b><small>Every article quoted, with its licence and link.</small></a></div></section>
    <section class="card"><p class="fine muted">${esc(D.note)} Methods credited to named coaches appear only where the open literature describes them: private systems, paid courses and books are not quoted here, so a coach's method is shown in the words of researchers who discuss it, or not at all. Built ${esc(D.built)}. Education and planning only, not medical advice.</p></section>`;
  const showLv = (lv) => {
    $('#hp-ladder').querySelectorAll('[data-lv]').forEach((g) => g.classList.toggle('on', g.dataset.lv === lv));
    const L = LEVELS.find((x) => x[0] === lv);
    $('#hp-lv').innerHTML = `<h4 style="margin:8px 0 4px">${esc(L[1])}</h4><p class="muted fine">${esc(L[2])}</p><div class="hp-chips">${LV_CH(lv).map((c) => `<a class="chip-btn" href="${href('hp-learn', c.id)}">${esc(c.title)}</a>`).join('')}</div>`;
    store.set('hp-lv', lv);
  };
  $('#hp-ladder').querySelectorAll('[data-lv]').forEach((g) => (g.onclick = () => showLv(g.dataset.lv)));
  showLv(store.get('hp-lv', 'scratch'));
}
function ladderSvg() {
  const W = 900, H = 230, n = LEVELS.length, sw = W / n;
  return `<svg class="chart hp-ladder" viewBox="0 0 ${W} ${H}" role="img" aria-label="Levels from scratch to professional">${LEVELS.map(([id, name], i) => {
    const h = 50 + i * 30, x = i * sw, y = H - h - 10;
    return `<g data-lv="${id}" class="hp-step"><rect x="${x + 4}" y="${y}" width="${sw - 8}" height="${h}" rx="8" fill="${PAL[i]}" opacity=".22" stroke="${PAL[i]}"/>
      <text x="${x + sw / 2}" y="${y + 22}" text-anchor="middle" class="hp-st">${esc(name)}</text><text x="${x + sw / 2}" y="${y + 40}" text-anchor="middle" class="t-muted">${LV_CH(id).length} chapters</text></g>`;
  }).join('')}<path d="M10 ${H - 4} L ${W - 10} ${H - 4}" stroke="currentColor" opacity=".3"/></svg>`;
}
function cycleSvg() {
  const steps = [['Needs analysis', 'hp-learn/environment'], ['Testing & profile', 'hp-learn/levels'], ['Goals', 'hp-learn/individual'], ['Yearly plan', 'hp-plan'], ['Phases (meso)', 'hp-learn/periodization'],
    ['Weeks (micro)', 'hp-learn/inseason'], ['Sessions', 'hp-session'], ['Monitor', 'hp-learn/monitoring'], ['Review & adjust', 'hp-learn/autoreg']];
  const W = 900, H = 330, cx = W / 2, cy = H / 2, R = 128, rx = 360;
  const pt = (i) => { const a = -Math.PI / 2 + (i / steps.length) * Math.PI * 2; return [cx + Math.cos(a) * rx * 0.62, cy + Math.sin(a) * R]; };
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Programme planning loop"><defs><marker id="hp-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor" opacity=".55"/></marker></defs>
    ${steps.map((_, i) => { const [x1, y1] = pt(i), [x2, y2] = pt((i + 1) % steps.length); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; return `<path d="M${x1} ${y1} Q ${mx + (mx - cx) * 0.12} ${my + (my - cy) * 0.12} ${x2} ${y2}" fill="none" stroke="currentColor" opacity=".3" marker-end="url(#hp-ar)"/>`; }).join('')}
    ${steps.map(([t, h], i) => { const [x, y] = pt(i); const [pg, ...a] = h.split('/'); return `<a href="${href(pg, ...a)}"><g class="hp-node"><rect x="${x - 78}" y="${y - 17}" width="156" height="34" rx="17" fill="${PAL[i % PAL.length]}" opacity=".9"/><text x="${x}" y="${y + 5}" text-anchor="middle" class="hp-nt" style="fill:#06101e">${i + 1}. ${esc(t)}</text></g></a>`; }).join('')}
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" class="hp-st">One athlete or a group</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" class="t-muted">the loop repeats every phase, week and day</text></svg>`;
}

// ================================================================= CHAPTER
function chapter(main, args) {
  const c = D.chapters.find((x) => x.id === args[0]) || D.chapters[0], i = D.chapters.indexOf(c);
  const rel = D.methods.filter((m) => CH_METHODS[c.id]?.test(m.name));
  const key = c.sources.flatMap((s) => s.points.slice(0, 2).map((p) => ({ ...p, s })));
  const tool = CH_TOOL[c.id];
  main.innerHTML = `${header(esc(c.title), `${c.sources.length} open-access sources · every sentence quoted unchanged.`, `<a href="${href('hp')}">High performance</a> › chapter ${i + 1} of ${D.chapters.length}`)}
    <div class="hp-nav">${i > 0 ? `<a class="ghost-btn" href="${href('hp-learn', D.chapters[i - 1].id)}">← ${esc(D.chapters[i - 1].title)}</a>` : '<span></span>'}
      ${tool ? `<a class="primary small" href="${href(tool)}" style="text-decoration:none">Open the ${tool === 'hp-plan' ? 'annual planner' : 'session architect'} →</a>` : ''}
      ${i < D.chapters.length - 1 ? `<a class="ghost-btn" href="${href('hp-learn', D.chapters[i + 1].id)}">${esc(D.chapters[i + 1].title)} →</a>` : '<span></span>'}</div>
    ${c.id === 'periodization' ? `<section class="card"><h3>The models, side by side</h3><p class="muted fine">Schematic shapes in relative units (not loads), drawn the way the quoted sentences describe each model. Open the planner to build your own.</p>${modelsSvg()}</section>` : ''}
    <section class="card"><h3>Key points</h3><p class="muted fine">From each source's practical-applications, conclusions and discussion sections (first two per source).</p>
      ${key.map((p) => quote(p.text, `${esc(p.s.authors?.[0] || '')}${p.s.authors?.length > 1 ? ' et al.' : ''} ${esc(p.s.year)}, <a href="${esc(p.s.url)}" target="_blank" rel="noopener">${esc(p.s.pmcid)}</a>`, p.sec)).join('')}</section>
    ${rel.length ? `<section class="card"><h3>Methods discussed in this chapter</h3><div class="hp-chips">${rel.map((m) => `<a class="chip-btn" href="${href('hp-methods', m.name)}">${esc(m.name)} <small>${m.quotes.length}</small></a>`).join('')}</div></section>` : ''}
    ${c.sources.map((s) => `<section class="card hp-src"><h3 style="text-transform:none">${esc(s.title)}</h3><p class="fine">${cite(s)}</p>
      ${s.points.length ? `<h4>What it says</h4>${s.points.map((p) => quote(p.text, '', p.sec)).join('')}` : ''}
      <details><summary>Abstract (${s.abstract.length} sentences)</summary>${s.abstract.map((t) => `<p class="hp-abs">${esc(t)}</p>`).join('')}</details></section>`).join('')}`;
}
function modelsSvg() {
  const W = 900, H = 260, n = 16, models = [['Traditional (linear)', lin(n)], ['Undulating', und(n)], ['Block', blk(n)], ['Reverse', rev(n)]];
  const cw = W / 4;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${models.map(([name, m], k) => {
    const x0 = k * cw + 14, w = cw - 28, y0 = 30, h = 170, px = (i) => x0 + (i + 0.5) * (w / n), py = (v) => y0 + h - (v / 100) * h;
    return `<g><text x="${x0}" y="18" class="hp-st">${esc(name)}</text><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="none" stroke="currentColor" opacity=".15"/>
      ${m.vol.map((v, i) => `<rect x="${px(i) - w / n / 2 + 1}" y="${py(v)}" width="${w / n - 2}" height="${y0 + h - py(v)}" fill="#6fd3ff" opacity=".5"/>`).join('')}
      <polyline points="${m.int.map((v, i) => `${px(i)},${py(v)}`).join(' ')}" fill="none" stroke="#ff8fa3" stroke-width="2.5"/></g>`;
  }).join('')}<g transform="translate(14 ${H - 26})"><rect width="12" height="10" fill="#6fd3ff" opacity=".5"/><text x="18" y="9" class="t-muted">volume (relative)</text><line x1="150" x2="170" y1="5" y2="5" stroke="#ff8fa3" stroke-width="2.5"/><text x="176" y="9" class="t-muted">intensity (relative)</text></g></svg>`;
}
// schematic model shapes (relative 0-100), the planner's starting points
function lin(n) { const vol = [], int = []; for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1); vol.push(90 - 55 * t); int.push(45 + 50 * t); } return { vol, int }; }
function und(n) { const vol = [], int = []; for (let i = 0; i < n; i++) { const hi = i % 2 === 0; vol.push(hi ? 55 : 80); int.push(hi ? 85 : 60); } return { vol, int }; }
function blk(n) { const vol = [], int = [], seq = [[90, 55], [65, 75], [40, 92]]; for (let i = 0; i < n; i++) { const b = seq[Math.floor((i % 9) / 3)]; vol.push(b[0]); int.push(b[1]); } return { vol, int }; }
function rev(n) { const vol = [], int = []; for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1); vol.push(40 + 50 * t); int.push(92 - 40 * t); } return { vol, int }; }
const MODELS = { linear: ['Traditional (linear)', lin, 'Traditional (linear) periodisation'], undulating: ['Undulating', und, 'Undulating periodisation'], block: ['Block', blk, 'Block periodisation'], reverse: ['Reverse', rev, 'Reverse periodisation'], flat: ['Flat (start from scratch)', (n) => ({ vol: Array(n).fill(60), int: Array(n).fill(60) }), null] };

// ================================================================= ANNUAL PLANNER
const PH_DEF = [['General preparation', 12, '#64e6a8'], ['Specific preparation', 10, '#6fd3ff'], ['Pre-competition', 6, '#b49bff'], ['Competition', 18, '#ffc067'], ['Transition', 6, '#9fb6ff']];
function newPlan(name = 'My plan') {
  const weeks = PH_DEF.reduce((a, p) => a + p[1], 0);
  const p = { id: `p${Date.now().toString(36)}`, name, kind: 'individual', level: 'intermediate', goal: '', sport: '', start: new Date().toISOString().slice(0, 10), weeks, model: 'linear',
    phases: PH_DEF.map(([n, w, c]) => ({ name: n, weeks: w, color: c, focus: '' })), comps: [], deloadEvery: 4, deloadPct: 40, taperWeeks: 2, taperPct: 40, members: [], vol: [], int: [], notes: '' };
  regen(p); return p;
}
function regen(p) {
  // model shape per phase (each phase restarts the wave), then deloads and tapers on top; all relative and editable
  const f = MODELS[p.model]?.[1] || lin; p.vol = []; p.int = [];
  for (const ph of p.phases) { const m = f(ph.weeks); p.vol.push(...m.vol); p.int.push(...m.int); }
  p.weeks = p.vol.length;
  if (p.deloadEvery > 1) for (let w = p.deloadEvery - 1; w < p.weeks; w += p.deloadEvery) p.vol[w] = Math.round(p.vol[w] * (1 - p.deloadPct / 100));
  for (const c of p.comps) for (let k = 1; k <= p.taperWeeks; k++) { const w = c - k; if (w >= 0) p.vol[w] = Math.round(p.vol[w] * (1 - (p.taperPct / 100) * (1 - (k - 1) / Math.max(1, p.taperWeeks)))); }
  p.vol = p.vol.map((v) => Math.max(0, Math.min(100, Math.round(v)))); p.int = p.int.map((v) => Math.max(0, Math.min(100, Math.round(v))));
}
function planner(main, args) {
  const plans = store.get('hp-plans', {}); let cur = store.get('hp-plan-cur', null);
  if (!plans[cur]) { const p = newPlan(); plans[p.id] = p; cur = p.id; store.set('hp-plans', plans); store.set('hp-plan-cur', cur); }
  let P = plans[cur], member = '';
  const save = () => { plans[P.id] = P; store.set('hp-plans', plans); store.set('hp-plan-cur', P.id); };
  const mq = (name) => D.methods.find((m) => m.name === name);
  main.innerHTML = `${header('Annual planner', 'Your yearly plan: phases, competitions, weekly volume and intensity waves, deloads and tapers, for one athlete or a group. Drag on the chart to change a week; everything is yours to set. Each phase restarts the chosen model’s wave; deloads and tapers are laid on top.', `<a href="${href('hp')}">High performance</a> › planner`)}
    <section class="card"><div class="bar hp-bar"><select id="pl-sel" class="tr-sel"></select><button class="ghost-btn" id="pl-new">New plan</button><button class="ghost-btn" id="pl-dup">Duplicate</button><button class="ghost-btn" id="pl-del">Delete</button>
      <span style="flex:1"></span><button class="ghost-btn" id="pl-csv">CSV</button><button class="ghost-btn" id="pl-json">JSON</button><button class="ghost-btn" id="pl-svg">Chart image</button><label class="ghost-btn" style="cursor:pointer">Import JSON<input type="file" id="pl-imp" accept=".json" hidden></label></div>
      <div class="hp-form">
        <label>Name <input class="tr-in" id="pl-name"></label><label>Plan for <select class="tr-sel" id="pl-kind"><option value="individual">one athlete</option><option value="group">a group / squad</option></select></label>
        <label>Level <select class="tr-sel" id="pl-level">${LEVELS.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></label>
        <label>Sport <input class="tr-in" id="pl-sport" placeholder="e.g. football, sprinting"></label><label>Main goal <input class="tr-in" id="pl-goal" placeholder="e.g. peak for nationals in week 40"></label>
        <label>Start <input class="tr-in" type="date" id="pl-start"></label>
        <label>Model <select class="tr-sel" id="pl-model">${Object.entries(MODELS).map(([k, v]) => `<option value="${k}">${esc(v[0])}</option>`).join('')}</select></label>
        <label>Deload every <input class="tr-in" type="number" min="0" max="12" id="pl-dle" style="width:64px"> weeks, by <input class="tr-in" type="number" min="0" max="90" id="pl-dlp" style="width:64px">% volume</label>
        <label>Taper <input class="tr-in" type="number" min="0" max="6" id="pl-tw" style="width:64px"> weeks before each competition, by up to <input class="tr-in" type="number" min="0" max="90" id="pl-tp" style="width:64px">% volume</label>
        <button class="ghost-btn" id="pl-regen" title="Redraw the waves from the model, deloads and tapers (your hand edits to the waves are replaced)">Redraw waves</button></div>
      <div id="pl-model-q"></div></section>
    <section class="card"><div class="bar"><b>Plan chart</b><span class="muted fine">Click or drag: top half of a week sets intensity, bottom half sets volume. Click a week's label strip to mark or unmark a competition.</span><span style="flex:1"></span><span id="pl-member-wrap"></span></div>
      <div id="pl-chart"></div><div id="pl-sum" class="hp-sum"></div></section>
    <section class="card"><h3>Phases</h3><p class="muted fine">Phase names, lengths and focus are yours. Changing lengths redraws the waves.</p><table class="rom-trials hp-ph"><thead><tr><th>#</th><th>Phase</th><th>Weeks</th><th>Colour</th><th>Focus</th><th></th></tr></thead><tbody id="pl-ph"></tbody></table>
      <button class="ghost-btn" id="pl-ph-add">Add phase</button></section>
    <section class="card" id="pl-group"><h3>Group members and individual adjustments</h3><p class="muted fine">One plan for the squad; each member can carry a volume and intensity multiplier (e.g. a returning player at 70% volume) and a note. Pick a member above the chart to see their version.</p>
      <table class="rom-trials"><thead><tr><th>Member</th><th>Volume ×</th><th>Intensity ×</th><th>Note</th><th></th></tr></thead><tbody id="pl-mem"></tbody></table><button class="ghost-btn" id="pl-mem-add">Add member</button></section>
    <section class="card"><h3>Notes</h3><textarea id="pl-notes" class="tr-in" rows="4" style="width:100%" placeholder="Needs analysis, test results, constraints, decisions..."></textarea></section>
    <section class="card"><h3>What the literature says</h3><div class="hp-chips">${['periodization', 'taper', 'inseason', 'monitoring', 'individual'].map((id) => `<a class="chip-btn" href="${href('hp-learn', id)}">${esc(D.chapters.find((c) => c.id === id).title)}</a>`).join('')}</div>${['Tapering and peaking'].map((n) => { const m = mq(n); return m ? m.quotes.slice(0, 2).map((q) => quote(q.text, `<a href="${esc(ref(q.pmcid).url)}" target="_blank" rel="noopener">${esc(q.pmcid)}</a>`, q.sec)).join('') : ''; }).join('')}</section>`;
  const fill = () => {
    $('#pl-sel').innerHTML = Object.values(plans).map((x) => `<option value="${x.id}" ${x.id === P.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    $('#pl-name').value = P.name; $('#pl-kind').value = P.kind; $('#pl-level').value = P.level; $('#pl-sport').value = P.sport; $('#pl-goal').value = P.goal; $('#pl-start').value = P.start; $('#pl-model').value = P.model;
    $('#pl-dle').value = P.deloadEvery; $('#pl-dlp').value = P.deloadPct; $('#pl-tw').value = P.taperWeeks; $('#pl-tp').value = P.taperPct; $('#pl-notes').value = P.notes || '';
    $('#pl-group').hidden = P.kind !== 'group';
    const m = MODELS[P.model]; const mm = m?.[2] && mq(m[2]);
    $('#pl-model-q').innerHTML = mm ? `<details open><summary class="fine">How the literature describes ${esc(m[0].toLowerCase())} periodisation (${mm.quotes.length} of ${mm.n_sentences_found} sentences found)</summary>${mm.quotes.slice(0, 3).map((q) => quote(q.text, `<a href="${esc(ref(q.pmcid).url)}" target="_blank" rel="noopener">${esc(ref(q.pmcid).title)}</a> (${esc(ref(q.pmcid).year)})`, q.sec)).join('')}<a class="fine" href="${href('hp-methods', m[2])}">All quotes →</a></details>` : '<p class="fine muted">Flat start: draw your own waves on the chart.</p>';
    phases(); members(); chart();
  };
  const phases = () => {
    $('#pl-ph').innerHTML = P.phases.map((ph, i) => `<tr><td>${i + 1}</td><td><input class="tr-in" data-ph="${i}" data-k="name" value="${esc(ph.name)}"></td><td><input class="tr-in" type="number" min="1" max="52" style="width:64px" data-ph="${i}" data-k="weeks" value="${ph.weeks}"></td>
      <td><input type="color" data-ph="${i}" data-k="color" value="${esc(ph.color)}"></td><td><input class="tr-in" style="width:100%" data-ph="${i}" data-k="focus" value="${esc(ph.focus || '')}" placeholder="e.g. hypertrophy + aerobic base"></td>
      <td>${i > 0 ? `<button class="ghost-btn" data-up="${i}">↑</button>` : ''}<button class="ghost-btn" data-rm="${i}">✕</button></td></tr>`).join('');
    $('#pl-ph').querySelectorAll('[data-ph]').forEach((el) => (el.onchange = () => { const ph = P.phases[+el.dataset.ph], k = el.dataset.k; ph[k] = k === 'weeks' ? Math.max(1, Math.min(52, +el.value || 1)) : el.value; if (k === 'weeks') { P.comps = P.comps.filter((c) => c < P.phases.reduce((a, x) => a + x.weeks, 0)); regen(P); } save(); fill(); }));
    $('#pl-ph').querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { if (P.phases.length < 2) return; P.phases.splice(+b.dataset.rm, 1); regen(P); P.comps = P.comps.filter((c) => c < P.weeks); save(); fill(); }));
    $('#pl-ph').querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const i = +b.dataset.up; [P.phases[i - 1], P.phases[i]] = [P.phases[i], P.phases[i - 1]]; regen(P); save(); fill(); }));
  };
  const members = () => {
    $('#pl-mem').innerHTML = P.members.map((m, i) => `<tr><td><input class="tr-in" data-m="${i}" data-k="name" value="${esc(m.name)}"></td><td><input class="tr-in" type="number" step="0.05" min="0" max="2" style="width:70px" data-m="${i}" data-k="v" value="${m.v}"></td>
      <td><input class="tr-in" type="number" step="0.05" min="0" max="2" style="width:70px" data-m="${i}" data-k="i" value="${m.i}"></td><td><input class="tr-in" style="width:100%" data-m="${i}" data-k="note" value="${esc(m.note || '')}"></td><td><button class="ghost-btn" data-mrm="${i}">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No members yet.</td></tr>';
    $('#pl-mem').querySelectorAll('[data-m]').forEach((el) => (el.onchange = () => { const m = P.members[+el.dataset.m], k = el.dataset.k; m[k] = k === 'v' || k === 'i' ? Math.max(0, Math.min(2, +el.value || 0)) : el.value; save(); members(); chart(); }));
    $('#pl-mem').querySelectorAll('[data-mrm]').forEach((b) => (b.onclick = () => { P.members.splice(+b.dataset.mrm, 1); save(); members(); chart(); }));
    $('#pl-member-wrap').innerHTML = P.kind === 'group' && P.members.length ? `<select class="tr-sel" id="pl-member"><option value="">Whole group</option>${P.members.map((m, i) => `<option value="${i}" ${String(i) === member ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>` : '';
    const ms = $('#pl-member'); if (ms) ms.onchange = () => { member = ms.value; chart(); };
  };
  const chart = () => {
    const W = 980, H = 340, L0 = 44, T0 = 34, CH = 230, n = P.weeks, bw = (W - L0 - 10) / n;
    const mem = member !== '' ? P.members[+member] : null, mv = mem ? mem.v : 1, mi = mem ? mem.i : 1;
    const vol = P.vol.map((v) => Math.min(100, v * mv)), int = P.int.map((v) => Math.min(100, v * mi));
    const x = (i) => L0 + i * bw, y = (v) => T0 + CH - (v / 100) * CH, start = new Date(P.start);
    let acc = 0; const bands = P.phases.map((ph) => { const b = `<rect x="${x(acc)}" y="${T0 - 22}" width="${ph.weeks * bw}" height="18" fill="${esc(ph.color)}" opacity=".85"/><text x="${x(acc) + 4}" y="${T0 - 9}" class="hp-bt">${esc(ph.name)}${ph.focus ? ` · ${esc(ph.focus)}` : ''}</text>`; acc += ph.weeks; return b; }).join('');
    const months = []; for (let i = 0; i < n; i++) { const d = new Date(start.getTime() + i * 7 * 864e5); if (i === 0 || d.getDate() <= 7) months.push(`<text x="${x(i) + 2}" y="${T0 + CH + 30}" class="t-muted">${d.toLocaleString('en-GB', { month: 'short' })}</text>`); }
    $('#pl-chart').innerHTML = `<svg class="chart hp-plan" id="pl-svgel" viewBox="0 0 ${W} ${H}" role="img" aria-label="Annual plan chart">
      <rect width="${W}" height="${H}" fill="transparent"/>${bands}
      ${[0, 25, 50, 75, 100].map((v) => `<line x1="${L0}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".08"/><text x="${L0 - 6}" y="${y(v) + 4}" text-anchor="end" class="t-muted">${v}</text>`).join('')}
      ${vol.map((v, i) => `<rect x="${x(i) + 1}" y="${y(v)}" width="${Math.max(1, bw - 2)}" height="${T0 + CH - y(v)}" fill="#6fd3ff" opacity="${P.comps.includes(i) ? 0.95 : 0.5}" data-tip="Week ${i + 1}: volume ${Math.round(v)}, intensity ${Math.round(int[i])}${P.comps.includes(i) ? ' · competition' : ''}"/>`).join('')}
      <polyline points="${int.map((v, i) => `${x(i) + bw / 2},${y(v)}`).join(' ')}" fill="none" stroke="#ff8fa3" stroke-width="2.5"/>
      ${int.map((v, i) => `<circle cx="${x(i) + bw / 2}" cy="${y(v)}" r="2.6" fill="#ff8fa3"/>`).join('')}
      ${P.comps.map((c) => `<g><line x1="${x(c) + bw / 2}" x2="${x(c) + bw / 2}" y1="${T0}" y2="${T0 + CH}" stroke="#ffc067" stroke-dasharray="4 3"/><text x="${x(c) + bw / 2}" y="${T0 + 12}" text-anchor="middle" class="hp-bt">★</text></g>`).join('')}
      ${Array.from({ length: n }, (_, i) => `<rect class="pl-wk" data-w="${i}" x="${x(i)}" y="${T0 + CH + 2}" width="${bw}" height="14" fill="currentColor" opacity="${i % 2 ? 0.06 : 0.11}"/>${n <= 60 && (i % 4 === 0) ? `<text x="${x(i) + 1}" y="${T0 + CH + 13}" class="t-muted" style="pointer-events:none">${i + 1}</text>` : ''}`).join('')}
      ${months.join('')}
      <g transform="translate(${L0} ${H - 10})"><rect width="12" height="10" y="-9" fill="#6fd3ff" opacity=".5"/><text x="16" y="0" class="t-muted">volume (relative)</text><line x1="140" x2="160" y1="-4" y2="-4" stroke="#ff8fa3" stroke-width="2.5"/><text x="166" y="0" class="t-muted">intensity (relative)</text><text x="300" y="0" class="t-muted">★ competition · ${mem ? `showing ${esc(mem.name)} (volume ×${mv}, intensity ×${mi})` : 'whole plan'}</text></g></svg>`;
    bindTips($('#pl-chart'));
    const svg = $('#pl-svgel');
        // the chart is redrawn while dragging, so the drag is followed on the window, measured against the current chart
    const at2 = (e) => { const el = $('#pl-svgel'), r = el.getBoundingClientRect(), sx = (e.clientX - r.left) * (W / r.width), sy = (e.clientY - r.top) * (H / r.height); return { w: Math.floor((sx - L0) / bw), v: Math.round(Math.max(0, Math.min(100, ((T0 + CH - sy) / CH) * 100))), sy }; };
    svg.onpointerdown = (e) => {
      const a = at2(e); if (a.w < 0 || a.w >= n) return;
      if (e.target.classList.contains('pl-wk')) { const i = P.comps.indexOf(a.w); if (i >= 0) P.comps.splice(i, 1); else P.comps.push(a.w); P.comps.sort((p, q) => p - q); save(); chart(); return; }
      if (mem) return; // edits apply to the group plan, not to one member's view
      e.preventDefault();
      const key = a.sy < T0 + CH / 2 ? 'int' : 'vol';
      const edit = (b) => { if (b.w < 0 || b.w >= n) return; if (P[key][b.w] !== b.v) { P[key][b.w] = b.v; chart(); } };
      const mv = (ev) => edit(at2(ev));
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); save(); summary(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      edit(a);
    };
    summary();
  };
  const summary = () => {
    const avg = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
    let acc = 0; const rows = P.phases.map((ph) => { const v = P.vol.slice(acc, acc + ph.weeks), it = P.int.slice(acc, acc + ph.weeks); const r = `<tr><td><i class="hp-sw" style="background:${esc(ph.color)}"></i>${esc(ph.name)}</td><td class="mono">${acc + 1}–${acc + ph.weeks}</td><td class="mono">${avg(v).toFixed(0)}</td><td class="mono">${avg(it).toFixed(0)}</td><td class="mono">${P.comps.filter((c) => c >= acc && c < acc + ph.weeks).length}</td></tr>`; acc += ph.weeks; return r; });
    $('#pl-sum').innerHTML = `<table class="rom-trials"><thead><tr><th>Phase</th><th>Weeks</th><th>Mean volume</th><th>Mean intensity</th><th>Competitions</th></tr></thead><tbody>${rows.join('')}</tbody></table>
      <p class="fine muted">${P.weeks} weeks · ${P.comps.length} competitions marked · deload every ${P.deloadEvery || '—'} weeks (−${P.deloadPct}%) · taper ${P.taperWeeks} weeks (up to −${P.taperPct}%). Numbers are relative and yours; they are not loads or prescriptions.</p>`;
  };
  // controls
  $('#pl-sel').onchange = () => { P = plans[$('#pl-sel').value]; member = ''; save(); fill(); };
  $('#pl-new').onclick = () => { P = newPlan(`Plan ${Object.keys(plans).length + 1}`); plans[P.id] = P; save(); fill(); };
  $('#pl-dup').onclick = () => { P = JSON.parse(JSON.stringify(P)); P.id = `p${Date.now().toString(36)}`; P.name += ' (copy)'; plans[P.id] = P; save(); fill(); };
  $('#pl-del').onclick = () => { if (Object.keys(plans).length < 2 || !confirm(`Delete "${P.name}"?`)) return; delete plans[P.id]; P = Object.values(plans)[0]; save(); fill(); };
  const bind = (id, k, num, re) => { $(id).onchange = () => { P[k] = num ? Math.max(0, +$(id).value || 0) : $(id).value; if (re) regen(P); save(); fill(); }; };
  bind('#pl-name', 'name'); bind('#pl-kind', 'kind'); bind('#pl-level', 'level'); bind('#pl-sport', 'sport'); bind('#pl-goal', 'goal'); bind('#pl-start', 'start');
  bind('#pl-model', 'model', false, true); bind('#pl-dle', 'deloadEvery', true, true); bind('#pl-dlp', 'deloadPct', true, true); bind('#pl-tw', 'taperWeeks', true, true); bind('#pl-tp', 'taperPct', true, true);
  $('#pl-notes').onchange = () => { P.notes = $('#pl-notes').value; save(); };
  $('#pl-regen').onclick = () => { regen(P); save(); fill(); };
  $('#pl-ph-add').onclick = () => { P.phases.push({ name: 'New phase', weeks: 4, color: PAL[P.phases.length % PAL.length], focus: '' }); regen(P); save(); fill(); };
  $('#pl-mem-add').onclick = () => { P.members.push({ name: `Athlete ${P.members.length + 1}`, v: 1, i: 1, note: '' }); save(); members(); };
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const safe = () => P.name.replace(/[^\w-]+/g, '_');
  $('#pl-json').onclick = () => dl(`${safe()}.json`, JSON.stringify(P, null, 1), 'application/json');
  $('#pl-csv').onclick = () => { let acc = 0; const ph = []; P.phases.forEach((p) => { for (let i = 0; i < p.weeks; i++) ph.push(p.name); acc += p.weeks; });
    const rows = [['week', 'date', 'phase', 'volume_rel', 'intensity_rel', 'competition', ...P.members.flatMap((m) => [`${m.name}_volume`, `${m.name}_intensity`])]];
    for (let i = 0; i < P.weeks; i++) rows.push([i + 1, new Date(new Date(P.start).getTime() + i * 7 * 864e5).toISOString().slice(0, 10), ph[i] || '', P.vol[i], P.int[i], P.comps.includes(i) ? 'yes' : '', ...P.members.flatMap((m) => [Math.round(P.vol[i] * m.v), Math.round(P.int[i] * m.i)])]);
    dl(`${safe()}.csv`, rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); };
  $('#pl-svg').onclick = () => { const s = $('#pl-svgel').cloneNode(true); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('style', 'background:#0b1626;color:#dfe9f5;font:11px system-ui'); dl(`${safe()}.svg`, s.outerHTML, 'image/svg+xml'); };
  $('#pl-imp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const x = JSON.parse(await f.text()); if (!Array.isArray(x.phases) || !Array.isArray(x.vol)) throw new Error('not a plan file'); x.id = `p${Date.now().toString(36)}`; plans[x.id] = x; P = x; save(); fill(); } catch (err) { alert(`Could not import: ${err.message}`); } };
  fill();
}

// ================================================================= SESSION ARCHITECT
const PATTERN_GROUPS = [
  ['Squat', /squat/i], ['Hinge', /hinge|deadlift|hip extension|nordic|hamstring/i], ['Single leg / lunge', /single-leg|lunge|split|step-up/i], ['Horizontal push', /horizontal push|bench/i],
  ['Horizontal pull', /horizontal pull/i], ['Vertical push', /vertical push|overhead/i], ['Vertical pull', /vertical pull/i], ['Carry', /carry|drag|strongman/i],
  ['Trunk / anti-rotation', /anti-|rotation|core|trunk|prone|supine/i], ['Jump / plyometric', /jump|hop|plyo|ballistic|bound/i], ['Sprint / COD / agility', /sprint|speed|agility|change of direction|acceleration|velocity|footwork/i],
  ['Olympic / power', /olympic|clean|snatch|jerk|power|explosive|complex|contrast|PAP/i], ['Conditioning', /conditioning|aerobic|interval|HIIT|endurance|tempo run|row|bike/i], ['Mobility / activation', /mobility|FRC|CARs|activation|PAIL|RAIL|stretch|breath|isometric|iso/i],
];
const setsN = (x) => { const v = parseFloat(String(x ?? '').replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : 0; }; // "3-5" counts as 3
const groupOf = (pat, name = '') => (PATTERN_GROUPS.find(([, r]) => r.test(pat || '')) || PATTERN_GROUPS.find(([, r]) => r.test(name || '')) || ['Other'])[0];
const BLOCKS = [
  ['Raise', 'General warm-up: raise temperature and heart rate', 6], ['Primary activation', 'The muscles and patterns the main work depends on', 5], ['Secondary activation', 'Supporting muscles and stabilisers', 4],
  ['Mobilise', 'Range the session needs', 4], ['Counter-movement / potentiation', 'Jumps, throws or sprints before heavy or fast work (PAPE)', 6], ['Primary', 'Main lift or main quality of the day', 18],
  ['Secondary', 'Second compound movement, often the opposite pattern', 14], ['Accessory', 'Single-joint, unilateral, weak links, injury reduction', 12], ['Conditioning', 'Energy-system work for the sport', 12], ['Cool-down', 'Down-regulate, breathing, mobility', 5],
];
function newSession(name = 'Session A') {
  return { id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name, day: 1, dose: 'standard', blocks: BLOCKS.map(([n, d, m]) => ({ name: n, desc: d, min: m, items: [] })) };
}
function architect(main) {
  const st = store.get('hp-week', null) || { name: 'My week', sessions: [newSession()], microMax: 20, megaMin: 90, group: { athletes: 12, work: 40, rest: 20, rounds: 1 } };
  let cur = st.sessions[0].id;
  const save = () => store.set('hp-week', st);
  const S_ = () => st.sessions.find((s) => s.id === cur) || st.sessions[0];
  main.innerHTML = `${header('Session architect', 'Build each session block by block (warm-up, activation, potentiation, primary, secondary, accessory, conditioning), pick exercises from your library by movement pattern, see the pattern balance, and spread the work across the week as micro, standard or mega doses.', `<a href="${href('hp')}">High performance</a> › session architect`)}
    <section class="card"><div class="bar hp-bar"><b>Week</b><input class="tr-in" id="sa-wk" style="width:200px"><span style="flex:1"></span><button class="ghost-btn" id="sa-json">JSON</button><button class="ghost-btn" id="sa-csv">CSV</button><label class="ghost-btn" style="cursor:pointer">Import JSON<input type="file" id="sa-imp" accept=".json" hidden></label></div>
      <div id="sa-week"></div>
      <p class="fine muted">Dose labels from total minutes: micro ≤ <input class="tr-in" type="number" id="sa-micro" style="width:60px"> min, mega ≥ <input class="tr-in" type="number" id="sa-mega" style="width:60px"> min (your thresholds). The chart below counts working sets per pattern for the whole week.</p>
      <div id="sa-wchart"></div></section>
    <section class="card"><div class="bar hp-bar"><select class="tr-sel" id="sa-sel"></select><input class="tr-in" id="sa-name" style="width:160px"><label>Day <select class="tr-sel" id="sa-day">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `<option value="${i + 1}">${d}</option>`).join('')}</select></label>
      <button class="ghost-btn" id="sa-new">New session</button><button class="ghost-btn" id="sa-dup">Duplicate</button><button class="ghost-btn" id="sa-del">Delete</button><button class="ghost-btn" id="sa-micro-split" title="Copy this session's primary and secondary work into short sessions on other days">Split into micro-doses…</button></div>
      <div id="sa-time"></div><div id="sa-blocks"></div></section>
    <section class="card"><h3>Balance of this session</h3><div class="hp-two"><div id="sa-radar"></div><div id="sa-bi"></div></div></section>
    <section class="card"><h3>Group session: station rotation</h3><p class="muted fine">Turn the session's blocks (those with exercises) into stations; athletes split evenly across them and rotate.</p>
      <div class="hp-form"><label>Athletes <input class="tr-in" type="number" min="1" id="sa-ga" style="width:70px"></label><label>Work (s) <input class="tr-in" type="number" min="5" id="sa-gw" style="width:70px"></label><label>Change-over (s) <input class="tr-in" type="number" min="0" id="sa-gr" style="width:70px"></label><label>Rounds <input class="tr-in" type="number" min="1" id="sa-gn" style="width:70px"></label></div><div id="sa-rot"></div></section>
    <section class="card"><h3>What the literature says</h3><div class="hp-chips">${['warmup', 'variables', 'patterns', 'power', 'hypertrophy', 'speed', 'conditioning', 'autoreg', 'individual', 'inseason'].map((id) => `<a class="chip-btn" href="${href('hp-learn', id)}">${esc(D.chapters.find((c) => c.id === id).title)}</a>`).join('')}</div></section>
    <div id="sa-pick" class="hp-modal" hidden></div>`;
  const mins = (s) => s.blocks.reduce((a, b) => a + (+b.min || 0), 0);
  const doseOf = (s) => { const m = mins(s); return m <= st.microMax ? 'micro' : m >= st.megaMin ? 'mega' : 'standard'; };
  const week = () => {
    $('#sa-wk').value = st.name; $('#sa-micro').value = st.microMax; $('#sa-mega').value = st.megaMin;
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    $('#sa-week').innerHTML = `<div class="hp-week">${days.map((d, i) => `<div class="hp-day"><b>${d}</b>${st.sessions.filter((s) => +s.day === i + 1).map((s) => `<button class="hp-sess ${s.id === cur ? 'on' : ''} d-${doseOf(s)}" data-s="${s.id}">${esc(s.name)}<small>${mins(s)} min · ${doseOf(s)} · ${s.blocks.reduce((a, b) => a + b.items.reduce((p, it) => p + setsN(it.sets), 0), 0)} sets</small></button>`).join('') || '<small class="muted">rest</small>'}</div>`).join('')}</div>`;
    $('#sa-week').querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { cur = b.dataset.s; all(); }));
    // weekly sets per pattern group, stacked by day
    const per = {}; st.sessions.forEach((s) => s.blocks.forEach((b) => b.items.forEach((it) => { const g = groupOf(it.pattern, it.name); per[g] = per[g] || Array(7).fill(0); per[g][+s.day - 1] += setsN(it.sets); })));
    const gs = Object.keys(per).sort((a, b) => per[b].reduce((p, q) => p + q, 0) - per[a].reduce((p, q) => p + q, 0));
    if (!gs.length) { $('#sa-wchart').innerHTML = '<p class="muted fine">Add exercises to sessions to see the week\'s balance.</p>'; return; }
    const mx = Math.max(...gs.map((g) => per[g].reduce((p, q) => p + q, 0))), W = 900, rh = 22, H = gs.length * rh + 30, lw = 170;
    $('#sa-wchart').innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}">${gs.map((g, r) => { let x = lw; return `<text x="${lw - 6}" y="${r * rh + 15}" text-anchor="end">${esc(g)}</text>${per[g].map((v, d) => { if (!v) return ''; const w = ((W - lw - 60) * v) / mx; const el = `<rect x="${x}" y="${r * rh + 3}" width="${w}" height="${rh - 7}" fill="${PAL[d]}" opacity=".85" data-tip="${esc(g)} · ${days[d]}: ${v} sets"/>`; x += w; return el; }).join('')}<text x="${x + 5}" y="${r * rh + 15}" class="t-muted">${per[g].reduce((p, q) => p + q, 0)}</text>`; }).join('')}
      <g transform="translate(${lw} ${H - 10})">${days.map((d, i) => `<rect x="${i * 60}" y="-9" width="10" height="10" fill="${PAL[i]}"/><text x="${i * 60 + 14}" y="0" class="t-muted">${d}</text>`).join('')}</g></svg>`;
    bindTips($('#sa-wchart'));
  };
  const session = () => {
    const s = S_();
    $('#sa-sel').innerHTML = st.sessions.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    $('#sa-name').value = s.name; $('#sa-day').value = s.day;
    // timeline bar
    const tot = Math.max(1, mins(s)); let x = 0;
    $('#sa-time').innerHTML = `<svg class="chart" viewBox="0 0 900 46"><g>${s.blocks.map((b, i) => { const w = (880 * (+b.min || 0)) / tot; const el = w > 0 ? `<rect x="${10 + x}" y="6" width="${w}" height="20" fill="${PAL[i % PAL.length]}" opacity=".85" data-tip="${esc(b.name)}: ${b.min} min"/>${(() => { const fit = Math.floor((w - 6) / 6.2), t = b.name.length <= fit ? b.name : fit >= 4 ? `${b.name.slice(0, fit - 1)}…` : ''; return t ? `<text x="${12 + x}" y="20" class="hp-bt">${esc(t)}</text>` : ''; })()}` : ''; x += w; return el; }).join('')}</g><text x="10" y="42" class="t-muted">${mins(s)} min in total · ${doseOf(s)} dose</text></svg>`;
    bindTips($('#sa-time'));
    $('#sa-blocks').innerHTML = s.blocks.map((b, bi) => `<div class="hp-block" style="--c:${PAL[bi % PAL.length]}"><div class="hp-bh"><input class="tr-in hp-bn" data-b="${bi}" data-k="name" value="${esc(b.name)}"><input class="tr-in" type="number" min="0" style="width:60px" data-b="${bi}" data-k="min" value="${b.min}"> min
        <span class="muted fine">${esc(b.desc || '')}</span><span style="flex:1"></span>${bi > 0 ? `<button class="ghost-btn" data-bup="${bi}">↑</button>` : ''}<button class="ghost-btn" data-brm="${bi}">✕</button></div>
      ${b.items.length ? '' : '<p class="fine muted" style="margin:2px 0 6px">No exercises yet.</p>'}<table class="rom-trials hp-items" ${b.items.length ? '' : 'hidden'}><thead><tr><th>Exercise</th><th>Pattern</th><th>Side</th><th>Sets</th><th>Reps / time</th><th>Load (%1RM, RPE, RIR or m/s)</th><th>Tempo</th><th>Rest</th><th></th></tr></thead><tbody>
        ${b.items.map((it, ii) => `<tr><td><input class="tr-in" data-i="${bi}:${ii}" data-k="name" value="${esc(it.name)}"></td><td class="fine">${esc(groupOf(it.pattern, it.name))}</td>
          <td><select class="tr-sel" data-i="${bi}:${ii}" data-k="side"><option ${it.side === 'bilateral' ? 'selected' : ''}>bilateral</option><option ${it.side === 'unilateral' ? 'selected' : ''}>unilateral</option><option ${it.side === 'alternating' ? 'selected' : ''}>alternating</option></select></td>
          ${['sets', 'reps', 'load', 'tempo', 'rest'].map((k) => `<td><input class="tr-in" style="width:${k === 'load' ? 110 : 64}px" data-i="${bi}:${ii}" data-k="${k}" value="${esc(it[k] ?? '')}"></td>`).join('')}<td><button class="ghost-btn" data-irm="${bi}:${ii}">✕</button></td></tr>`).join('')}
      </tbody></table><button class="ghost-btn" data-add="${bi}">+ Exercise from library</button> <button class="ghost-btn" data-addf="${bi}">+ Free entry</button></div>`).join('') + '<button class="ghost-btn" id="sa-badd">Add block</button>';
    const B = $('#sa-blocks');
    B.querySelectorAll('[data-b]').forEach((el) => (el.onchange = () => { const b = s.blocks[+el.dataset.b]; b[el.dataset.k] = el.dataset.k === 'min' ? Math.max(0, +el.value || 0) : el.value; save(); all(); }));
    B.querySelectorAll('[data-i]').forEach((el) => (el.onchange = () => { const [bi, ii] = el.dataset.i.split(':').map(Number); s.blocks[bi].items[ii][el.dataset.k] = el.value; save(); week(); balance(); rotation(); }));
    B.querySelectorAll('[data-irm]').forEach((b) => (b.onclick = () => { const [bi, ii] = b.dataset.irm.split(':').map(Number); s.blocks[bi].items.splice(ii, 1); save(); all(); }));
    B.querySelectorAll('[data-brm]').forEach((b) => (b.onclick = () => { s.blocks.splice(+b.dataset.brm, 1); save(); all(); }));
    B.querySelectorAll('[data-bup]').forEach((b) => (b.onclick = () => { const i = +b.dataset.bup; [s.blocks[i - 1], s.blocks[i]] = [s.blocks[i], s.blocks[i - 1]]; save(); all(); }));
    B.querySelectorAll('[data-addf]').forEach((b) => (b.onclick = () => { s.blocks[+b.dataset.addf].items.push({ name: 'Exercise', pattern: '', side: 'bilateral', sets: 3, reps: '5', load: '', tempo: '', rest: '' }); save(); all(); }));
    B.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => pick(+b.dataset.add)));
    $('#sa-badd').onclick = () => { s.blocks.push({ name: 'New block', desc: '', min: 5, items: [] }); save(); all(); };
  };
  const balance = () => {
    const s = S_(), cnt = Object.fromEntries(PATTERN_GROUPS.map(([g]) => [g, 0])); let bi = 0, uni = 0;
    s.blocks.forEach((b) => b.items.forEach((it) => { const g = groupOf(it.pattern, it.name); cnt[g] = (cnt[g] || 0) + setsN(it.sets); if (it.side === 'bilateral') bi += setsN(it.sets); else uni += setsN(it.sets); }));
    const ks = PATTERN_GROUPS.map(([g]) => g), mx = Math.max(1, ...ks.map((k) => cnt[k])), cx = 200, cy = 190, R = 140;
    const pt = (i, v) => { const a = -Math.PI / 2 + (i / ks.length) * 2 * Math.PI; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
    $('#sa-radar').innerHTML = `<svg class="chart" viewBox="0 0 400 380" role="img" aria-label="Pattern balance">${[0.25, 0.5, 0.75, 1].map((r) => `<polygon points="${ks.map((_, i) => pt(i, r).join(',')).join(' ')}" fill="none" stroke="currentColor" opacity=".12"/>`).join('')}
      ${ks.map((k, i) => { const [x, y] = pt(i, 1.12); return `<line x1="${cx}" y1="${cy}" x2="${pt(i, 1)[0]}" y2="${pt(i, 1)[1]}" stroke="currentColor" opacity=".1"/><text x="${x}" y="${y}" text-anchor="middle" class="t-muted" style="font-size:9px">${esc(k)}</text>`; }).join('')}
      <polygon points="${ks.map((k, i) => pt(i, cnt[k] / mx).join(',')).join(' ')}" fill="#64e6a8" opacity=".35" stroke="#64e6a8" stroke-width="2"/>
      ${ks.map((k, i) => (cnt[k] ? `<circle cx="${pt(i, cnt[k] / mx)[0]}" cy="${pt(i, cnt[k] / mx)[1]}" r="3" fill="#64e6a8" data-tip="${esc(k)}: ${cnt[k]} sets"/>` : '')).join('')}</svg><p class="fine muted center">Working sets per pattern in this session.</p>`;
    const push = cnt['Horizontal push'] + cnt['Vertical push'], pull = cnt['Horizontal pull'] + cnt['Vertical pull'], kd = cnt.Squat + cnt['Single leg / lunge'], hd = cnt.Hinge;
    const bar = (l, a, b, la, lb) => { const t = a + b; return `<div class="hp-ratio"><b>${l}</b>${t ? ` <small class="muted">${a} : ${b}</small>` : ' <small class="muted">no sets yet</small>'}<div class="hp-rbar">${a ? `<span style="width:${(100 * a) / t}%;background:#6fd3ff">${la} ${a}</span>` : ''}${b ? `<span style="width:${(100 * b) / t}%;background:#ffc067">${lb} ${b}</span>` : ''}</div></div>`; };
    $('#sa-bi').innerHTML = `${bar('Bilateral : unilateral', bi, uni, 'bi', 'uni')}${bar('Push : pull', push, pull, 'push', 'pull')}${bar('Knee-dominant : hip-dominant', kd, hd, 'knee', 'hip')}${bar('Horizontal : vertical (upper)', cnt['Horizontal push'] + cnt['Horizontal pull'], cnt['Vertical push'] + cnt['Vertical pull'], 'horiz', 'vert')}
      <p class="fine muted">Counts of working sets. What ratio is right depends on the athlete and sport; the chapters on movement patterns and individual programming quote what the literature says.</p>`;
    bindTips($('#sa-radar'));
  };
  const rotation = () => {
    const s = S_(), g = st.group, stations = s.blocks.filter((b) => b.items.length);
    $('#sa-ga').value = g.athletes; $('#sa-gw').value = g.work; $('#sa-gr').value = g.rest; $('#sa-gn').value = g.rounds;
    if (!stations.length) { $('#sa-rot').innerHTML = '<p class="muted fine">Add exercises to make stations.</p>'; return; }
    const n = stations.length, per = Math.ceil(g.athletes / n), cycle = n * (g.work + g.rest), total = cycle * g.rounds;
    const groups = Array.from({ length: n }, (_, i) => `G${i + 1}`);
    $('#sa-rot').innerHTML = `<p class="fine">${n} stations · up to ${per} athletes each · one rotation ${Math.floor(cycle / 60)} min ${cycle % 60} s · ${g.rounds} round${g.rounds > 1 ? 's' : ''} = <b>${Math.floor(total / 60)} min ${total % 60} s</b></p>
      <div class="rom-tablewrap"><table class="rom-trials"><thead><tr><th>Slot</th>${stations.map((b) => `<th>${esc(b.name)}<br><small class="muted">${esc(b.items.map((i) => i.name).join(', ').slice(0, 60))}</small></th>`).join('')}</tr></thead><tbody>
      ${Array.from({ length: n }, (_, k) => `<tr><td class="mono">${Math.floor((k * (g.work + g.rest)) / 60)}:${String((k * (g.work + g.rest)) % 60).padStart(2, '0')}</td>${stations.map((_, j) => `<td>${groups[(j - k + n * 10) % n]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const pick = (bi) => {
    const box = $('#sa-pick'); box.hidden = false;
    const pats = (S.B.facets.Exercise_Library['Movement Pattern'] || []).slice(0, 80);
    box.innerHTML = `<div class="hp-mbox"><div class="bar"><b>Add to ${esc(S_().blocks[bi].name)}</b><span style="flex:1"></span><button class="ghost-btn" id="pk-x">Close</button></div>
      <div class="bar"><input class="tr-in" id="pk-q" placeholder="Search your library (e.g. trap bar, nordic, depth jump)" style="flex:1"><select class="tr-sel" id="pk-p"><option value="">Any pattern</option>${pats.map(([p, n]) => `<option>${esc(p)}</option>`).join('')}</select>
      <select class="tr-sel" id="pk-g"><option value="">Any goal</option>${(S.B.facets.Exercise_Library.Goal || []).map(([p]) => `<option>${esc(p)}</option>`).join('')}</select></div><div id="pk-r" class="hp-pk"><p class="muted">Type or pick a pattern.</p></div></div>`;
    const run = async () => {
      const f = {}; if ($('#pk-p').value) f['Movement Pattern'] = $('#pk-p').value; if ($('#pk-g').value) f.Goal = $('#pk-g').value;
      $('#pk-r').innerHTML = '<p class="muted">Searching…</p>';
      try {
        const r = await api('table', { t: 'Exercise_Library', q: $('#pk-q').value, f, lim: 40, cols: ['Exercise Name', 'Movement Pattern', 'Equipment Class', 'Goal', 'Sets × Reps'] });
        const rows = r.rows || r.data || [];
        $('#pk-r').innerHTML = rows.length ? rows.map((x, i) => { const o = Array.isArray(x) ? { 'Exercise Name': x[1], 'Movement Pattern': x[2], 'Equipment Class': x[3], Goal: x[4], 'Sets × Reps': x[5] } : x; return `<button class="hp-pki" data-k="${i}"><b>${esc(o['Exercise Name'])}</b><small>${esc(o['Movement Pattern'] || '')} · ${esc(o['Equipment Class'] || '')} · ${esc(o.Goal || '')} · ${esc(o['Sets × Reps'] || '')}</small></button>`; }).join('') : '<p class="muted">Nothing found.</p>';
        $('#pk-r').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
          const x = rows[+b.dataset.k], o = Array.isArray(x) ? { 'Exercise Name': x[1], 'Movement Pattern': x[2], 'Sets × Reps': x[5] } : x;
          const m = String(o['Sets × Reps'] || '').match(/^\s*([\d][\d\-–]*)\s*[×x]\s*(.+)$/);
          S_().blocks[bi].items.push({ name: o['Exercise Name'], pattern: o['Movement Pattern'] || '', side: /single|unilateral|split|lunge|step-up|1-arm|one-arm|single-arm|single-leg/i.test(`${o['Exercise Name']} ${o['Movement Pattern']}`) ? 'unilateral' : 'bilateral', sets: m ? m[1] : '3', reps: m ? m[2].trim() : '', load: '', tempo: '', rest: '' });
          save(); box.hidden = true; all();
        }));
      } catch (e) { $('#pk-r').innerHTML = `<p class="muted">Search failed: ${esc(e.message)}</p>`; }
    };
    let t = null; $('#pk-q').oninput = () => { clearTimeout(t); t = setTimeout(run, 300); }; $('#pk-p').onchange = run; $('#pk-g').onchange = run;
    $('#pk-x').onclick = () => { box.hidden = true; }; $('#pk-q').focus();
  };
  const all = () => { week(); session(); balance(); rotation(); };
  $('#sa-wk').onchange = () => { st.name = $('#sa-wk').value; save(); };
  $('#sa-micro').onchange = () => { st.microMax = Math.max(1, +$('#sa-micro').value || 20); save(); all(); };
  $('#sa-mega').onchange = () => { st.megaMin = Math.max(st.microMax + 1, +$('#sa-mega').value || 90); save(); all(); };
  $('#sa-sel').onchange = () => { cur = $('#sa-sel').value; all(); };
  $('#sa-name').onchange = () => { S_().name = $('#sa-name').value; save(); all(); };
  $('#sa-day').onchange = () => { S_().day = +$('#sa-day').value; save(); all(); };
  $('#sa-new').onclick = () => { const s = newSession(`Session ${String.fromCharCode(65 + st.sessions.length % 26)}`); s.day = Math.min(7, (S_().day || 1) + 1); st.sessions.push(s); cur = s.id; save(); all(); };
  $('#sa-dup').onclick = () => { const s = JSON.parse(JSON.stringify(S_())); s.id = `s${Date.now().toString(36)}`; s.name += ' (copy)'; st.sessions.push(s); cur = s.id; save(); all(); };
  $('#sa-del').onclick = () => { if (st.sessions.length < 2 || !confirm(`Delete "${S_().name}"?`)) return; st.sessions = st.sessions.filter((s) => s.id !== cur); cur = st.sessions[0].id; save(); all(); };
  $('#sa-micro-split').onclick = () => {
    const s = S_(), main_ = s.blocks.filter((b) => /primary|secondary/i.test(b.name) && b.items.length); if (!main_.length) { alert('Add exercises to the Primary or Secondary block first.'); return; }
    const n = +prompt('Split the primary and secondary work into how many short sessions across the week? (2–5)', '3'); if (!(n >= 2 && n <= 5)) return;
    const items = main_.flatMap((b) => b.items);
    for (let k = 0; k < n; k++) { const m = newSession(`${s.name} · micro ${k + 1}`); m.day = ((s.day - 1 + k * Math.round(7 / n)) % 7) + 1;
      m.blocks = [{ name: 'Raise', desc: 'Short warm-up', min: 4, items: [] }, { name: 'Primary', desc: `Share ${k + 1} of ${n} of ${s.name}'s main work`, min: 10, items: items.map((it) => ({ ...it, sets: Math.max(1, Math.round(setsN(it.sets) / n)) })) }];
      st.sessions.push(m); }
    save(); all();
  };
  ['ga', 'gw', 'gr', 'gn'].forEach((k) => { $(`#sa-${k}`).onchange = () => { const map = { ga: 'athletes', gw: 'work', gr: 'rest', gn: 'rounds' }; st.group[map[k]] = Math.max(k === 'gr' ? 0 : 1, +$(`#sa-${k}`).value || 0); save(); rotation(); }; });
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  $('#sa-json').onclick = () => dl('week.json', JSON.stringify(st, null, 1), 'application/json');
  $('#sa-csv').onclick = () => { const rows = [['day', 'session', 'dose', 'block', 'minutes', 'exercise', 'pattern', 'side', 'sets', 'reps', 'load', 'tempo', 'rest']];
    st.sessions.forEach((s) => s.blocks.forEach((b) => (b.items.length ? b.items : [{}]).forEach((it) => rows.push([s.day, s.name, doseOf(s), b.name, b.min, it.name || '', groupOf(it.pattern, it.name), it.side || '', it.sets || '', it.reps || '', it.load || '', it.tempo || '', it.rest || '']))));
    dl('week.csv', rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); };
  $('#sa-imp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const x = JSON.parse(await f.text()); if (!Array.isArray(x.sessions)) throw new Error('not a week file'); Object.assign(st, x); cur = st.sessions[0].id; save(); all(); } catch (err) { alert(`Could not import: ${err.message}`); } };
  all();
}

// ================================================================= METHODS
function methods(main, args) {
  const sel = args[0] || '', kind = store.get('hp-mk', 'method');
  const list = D.methods.filter((m) => m.kind === kind);
  const m = D.methods.find((x) => x.name === sel) || list[0];
  main.innerHTML = `${header('Methods and their makers', `Each method or name is shown only in sentences quoted from open-access articles that discuss it (searched in ${fmt(D.pool_size)} sport and training articles). Where little is found, little is shown.`, `<a href="${href('hp')}">High performance</a> › methods`)}
    <section class="card"><div class="rom-seg" style="margin-bottom:8px"><button data-k="method" class="${kind === 'method' ? 'on' : ''}">Methods</button><button data-k="people" class="${kind === 'people' ? 'on' : ''}">People</button></div>
      <div class="hp-chips">${list.map((x) => `<a class="chip-btn ${x === m ? 'on' : ''}" href="${href('hp-methods', x.name)}">${esc(x.name)} <small>${x.n_articles}</small></a>`).join('')}</div></section>
    <section class="card"><h3>${esc(m.name)}</h3><p class="fine muted">${m.kind === 'people' ? 'Sentences that cite this person' : 'Sentences that name this method'}: ${fmt(m.n_sentences_found)} found in ${fmt(m.n_articles)} articles; ${m.quotes.length} shown (introduction and discussion sections first, at most two per article).</p>
      ${m.quotes.map((q) => { const r = ref(q.pmcid); return quote(q.text, `${esc(r.title)} (${esc(r.journal)}, ${esc(r.year)}), <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(q.pmcid)}</a> · ${esc(r.lic)}`, q.sec); }).join('') || '<p class="muted">No sentence found in the open-access pool.</p>'}</section>`;
  main.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { store.set('hp-mk', b.dataset.k); go('hp-methods'); methods(main, []); }));
}

// ================================================================= SOURCES
function sources(main) {
  const rows = Object.values(D.refs).sort((a, b) => (b.year || 0) - (a.year || 0));
  const lic = {}; rows.forEach((r) => { lic[r.lic] = (lic[r.lic] || 0) + 1; });
  main.innerHTML = `${header('Sources and licences', `${rows.length} open-access articles quoted on these pages (PMC Open Access Subset). Licences: ${Object.entries(lic).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}.`, `<a href="${href('hp')}">High performance</a> › sources`)}
    <section class="card"><div class="rom-tablewrap"><table class="rom-trials"><thead><tr><th>Year</th><th>Article</th><th>Journal</th><th>Licence</th><th>Used in</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td class="mono">${esc(r.year)}</td><td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a><br><small class="muted">${esc((r.authors || []).join(', '))}</small></td><td>${esc(r.journal)}</td><td>${esc(r.lic)}</td>
      <td class="fine">${D.chapters.filter((c) => c.sources.some((s) => s.pmcid === r.pmcid)).map((c) => `<a href="${href('hp-learn', c.id)}">${esc(c.title.split(':')[0])}</a>`).join(', ')}${D.methods.filter((m) => m.quotes.some((q) => q.pmcid === r.pmcid)).map((m) => ` <a href="${href('hp-methods', m.name)}">${esc(m.name)}</a>`).join(',')}</td></tr>`).join('')}</tbody></table></div></section>`;
}

// ================================================================= PEOPLE AND THEIR METHODS (tools/people_build.py -> people.json)
let PD = null;
const FIELD_C = { 'Sports science and exercise physiology': '#6fd3ff', 'Sports nutrition': '#ffd166', 'Sports performance and coaching science': '#b49bff', 'Strength and conditioning': '#ff8f6b',
  'Sports medicine and injury prevention': '#06d6a0', 'Sports physiotherapy and rehabilitation': '#f78fb3', 'Orthopaedic and sports surgery': '#ffc067' };
// search links built from the display name (each person in "A and B" separately): surname + first initial
function who(name) { return name.split(/ and /).map((n) => { const t = n.trim().split(/\s+/); const sur = t[t.length - 1], ini = (t[0] || '').replace(/[^A-Za-zÀ-ž]/g, '').charAt(0); return { full: n.trim(), sur, ini }; }); }
function links(p) {
  return who(p.name).map((w) => `<span class="pp-links"><b>${esc(w.full)}</b>
    <a href="https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(`${w.sur} ${w.ini}[au]`)}" target="_blank" rel="noopener">PubMed</a>
    <a href="https://europepmc.org/search?query=${encodeURIComponent(`AUTH:"${w.sur} ${w.ini}"`)}" target="_blank" rel="noopener">Europe PMC</a>
    <a href="https://orcid.org/orcid-search/search?searchQuery=${encodeURIComponent(w.full.replace(/\./g, ''))}" target="_blank" rel="noopener">ORCID</a>
    <a href="https://scholar.google.com/scholar?q=${encodeURIComponent(`author:"${w.full.replace(/\./g, '')}"`)}" target="_blank" rel="noopener">Scholar</a></span>`).join('');
}
async function people(main, args) {
  if (!PD) { const r = await fetch('/meridian-4D/rt/performance/people.json'); if (!r.ok) { main.innerHTML = '<section class="card"><p class="muted">People data not built (tools/people_build.py).</p></section>'; return; } PD = await r.json(); }
  const sel = args[0] || '', field = store.get('pp-field', ''), q = store.get('pp-q', '');
  const nQ = PD.people.reduce((a, p) => a + p.methods.reduce((b, m) => b + m.quotes.length, 0), 0);
  const per = Object.fromEntries(PD.fields.map((f) => [f, PD.people.filter((p) => p.field === f).length]));
  const max = Math.max(1, ...Object.values(per));
  const match = (p) => (!field || p.field === field) && (!q || `${p.name} ${p.methods.map((m) => m.label).join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  const list = PD.people.filter(match);
  const cur = PD.people.find((p) => p.id === sel);
  const refq = (x) => { const r = PD.refs[x.pmcid] || {}; return quote(x.text, `${esc(r.title || x.pmcid)} (${esc(r.journal || '')}, ${esc(r.year || '')}), <a href="${esc(r.url || `https://pmc.ncbi.nlm.nih.gov/articles/${x.pmcid}/`)}" target="_blank" rel="noopener">${esc(x.pmcid)}</a> · ${esc(r.lic || '')}`, x.sec); };
  const card = (p) => `<a class="pp-card ${p === cur ? 'on' : ''}" href="${href('hp-people', p.id)}" style="--c:${FIELD_C[p.field] || '#9fb0c4'}">
      <b>${esc(p.name)}</b><small class="pp-field">${esc(p.field)}</small>
      <ul>${p.methods.filter((m) => m.quotes.length).map((m) => `<li>${esc(m.label)} <em>${m.n_articles} article${m.n_articles === 1 ? '' : 's'}</em></li>`).join('')}</ul></a>`;
  main.innerHTML = `${header('People and their methods', `${PD.people.length} people across sports science, sports nutrition, sports performance, strength and conditioning, sports medicine, sports physiotherapy and orthopaedic / sports surgery, each shown with the methods the open-access literature credits to them: ${fmt(nQ)} quoted sentences from ${fmt(Object.keys(PD.refs).length)} articles (searched ${fmt(PD.pool)} articles).`, `<a href="${href('hp')}">High performance</a> › people`)}
    <section class="card"><p class="fine muted">A person and a method are linked here only where an open-access article has a sentence that names both, quoted unchanged with its article and licence. The field is the field of the method, not a statement of the person's profession. Another author with the same surname can be cited, so check the linked article; the PubMed / Europe PMC / ORCID / Scholar links search their own publications.</p>
      <div class="pp-bars">${PD.fields.map((f) => `<button class="pp-bar ${f === field ? 'on' : ''}" data-f="${esc(f)}" style="--c:${FIELD_C[f]}"><span>${esc(f)}</span><i style="width:${(per[f] / max) * 100}%"></i><b>${per[f]}</b></button>`).join('')}</div>
      <div class="pp-tools"><input id="pp-q" type="search" placeholder="Find a person or method (e.g. Nordic, tendon, VO2max, ACL)" value="${esc(q)}"><button class="ghost-btn" id="pp-all" ${field || q ? '' : 'hidden'}>Show all</button><span class="fine muted">${list.length} shown</span></div></section>
    ${cur ? `<section class="card pp-detail" style="--c:${FIELD_C[cur.field]}"><h3>${esc(cur.name)} <small class="pp-field">${esc(cur.field)}</small></h3><div class="pp-linkrow">${links(cur)}</div>
      ${cur.methods.map((m) => `<h4>${esc(m.label)} <small class="muted">${m.quotes.length ? `${fmt(m.n_sentences)} sentence${m.n_sentences === 1 ? '' : 's'} in ${fmt(m.n_articles)} article${m.n_articles === 1 ? '' : 's'} name both; ${m.quotes.length} shown` : 'searched: no open-access sentence names both'}</small></h4>${m.quotes.map(refq).join('')}`).join('')}</section>` : ''}
    ${PD.fields.filter((f) => !field || f === field).map((f) => { const ps = list.filter((p) => p.field === f); return ps.length ? `<section class="card"><h3 style="color:${FIELD_C[f]}">${esc(f)} <small class="muted">${ps.length}</small></h3><div class="pp-grid">${ps.map(card).join('')}</div></section>` : ''; }).join('')}
    ${PD.not_found.length ? `<section class="card"><details><summary class="fine">Searched, no open-access sentence found (${PD.not_found.length}) - listed without any claim</summary><p class="fine muted">${PD.not_found.map((x) => `${esc(x.name)} <small>(searched with: ${x.searched_with.map(esc).join('; ')})</small>`).join(' · ')}</p></details></section>` : ''}`;
  main.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { store.set('pp-field', b.dataset.f === field ? '' : b.dataset.f); people(main, args); }));
  const qi = $('#pp-q', main); let tq = 0; qi.oninput = () => { clearTimeout(tq); tq = setTimeout(() => { store.set('pp-q', qi.value.trim()); people(main, args); const n = $('#pp-q', main); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $('#pp-all', main).onclick = () => { store.set('pp-field', ''); store.set('pp-q', ''); people(main, []); };
  if (cur) main.querySelector('.pp-detail')?.scrollIntoView({ block: 'start' });
}
