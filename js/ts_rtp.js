// Training 4D · Return to performance (#train/rtp/<view>): a criteria-based return-to-play program for every condition.
// Two protocol sources, both the owner's own:
//   Playbook  - the owner's "Return to performance playbook" (34 conditions; data/rtp/playbook.json, built by
//               tools/rtp_build.py from the playbook's own script, values unchanged): five phases, A exit criteria with
//               their [source] tags, B execution (test, range, strength, control, conditioning, court), grades, combined
//               injuries, level and player modifiers, week split, help text for every item, evidence map.
//   Workbook  - the Training System's 52 condition pathways (Condition_Progression, 22 sub-phases x 8 components),
//               grouped into the same five phases, with the numeric Phase_Gates as exit criteria.
// Sport layer: Sport_Drills (23 sports x 6 levels), Sports_Demands (positions, KPIs, prehab), Clearance_Drills,
// Testing_Protocols, Phase_Metrics - all workbook tables. Test values become metrics by the workbook's own rule
// (tools/training_engine.py metric_value). Nothing here is generated; untagged playbook items are the owner's working
// drafts and are shown as such. Saved in this browser only (same format as the playbook, so its backups restore here).
import { esc, href, header, T, api } from './training.js';

const KEY = 'ts-rtp';
const VIEWS = [['plan', 'Program'], ['dossier', 'Dossier'], ['tests', 'Test lab'], ['load', 'Load & minutes'], ['weeks', 'Week plan'], ['decision', 'Decision & sign-off'], ['report', 'Report & backup'], ['library', 'Conditions & evidence']];
const BF = ['Test', 'Range', 'Strength', 'Control', 'Conditioning', 'Court'];
const GROUPS = [['1', '1A', '1B', '1C'], ['2A', '2B', '2C'], ['3A', '3B', '3C'], ['4A', '4B', '4C', '5A', '5B'], ['5C', '5D', '5E', '6A', '6B']];
const SUBORDER = GROUPS.flat().concat(['6C', '6D']);
const PCOL = ['#64e6a8', '#6fd3ff', '#8fa8ff', '#b49bff', '#ffc067'];
const NOTE = 'Working draft reference. Criteria need clinician review and the surgeon\'s protocol governs. Not medical advice.';
const CONCUSSION = { doi: 'https://doi.org/10.1136/bjsports-2023-106898', t: 'Consensus statement on concussion in sport: the 6th International Conference on Concussion in Sport, Amsterdam, October 2022 (Patricios et al., Br J Sports Med 2023;57:695-711)' };
// playbook sport groups (its own S table) for the workbook sports that match them
const SGROUP = { Basketball: 'Basketball', Volleyball: 'Volleyball or netball', Netball: 'Volleyball or netball', Handball: 'Handball or football', 'Football (soccer)': 'Handball or football', 'Field Hockey': 'Handball or football', 'Rugby (union/league)': 'Handball or football', 'American Football': 'Handball or football', Kabaddi: 'Handball or football' };
const EXTRA_SPORTS = ['Netball', 'Handball'];   // in the playbook's sport list, not in the workbook

let PB = null, R = null, A = null, WB = new Map(), INJ = null, EV = null;
const $ = (s, r = document) => r.querySelector(s);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

// ------------------------------------------------------------------ storage (playbook-compatible: {cur, list:{id:{name,t}}})
function loadR() {
  try { R = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { R = null; }
  if (!R || !R.list || !Object.keys(R.list).length) { const id = 'a' + Date.now(); R = { cur: id, list: { [id]: { name: '', t: {} } } }; }
  if (!R.list[R.cur]) R.cur = Object.keys(R.list)[0];
  A = R.list[R.cur];
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(R)); } catch (e) { console.warn(e); } };
const t = () => A.t;

// current case = condition opened for this athlete; settings per condition under "<cond>#rtp"
const curCond = () => t()['#cur'] || '';
const cfg = (n = curCond()) => (t()[n + '#rtp'] ||= { sport: 'Basketball', pos: '', level: 'Competitive or semi-pro', mods: [], grade: 0, comps: [], side: '', injury: '', surgery: '', target: '', base: {} });
const store = (n, k, d) => (t()[n + '#' + k] ||= d);

// ------------------------------------------------------------------ data
async function loadPB() {
  if (PB) return PB;
  const r = await fetch(new URL('../data/rtp/playbook.json', import.meta.url));
  PB = await r.json();
  PB.byName = Object.fromEntries(PB.conditions.map((c) => [c.name, c]));
  PB.desc = PB.DESC.map(([r, x]) => [new RegExp(r.re, r.flags), x]);
  return PB;
}
// evidence.json (tools/rtp_evidence_build.py): per condition PubMed counts, the newest guidelines / consensus statements
// and systematic reviews with citation + licence, verbatim abstract conclusions only from openly licensed papers, and
// an availability score. Fetched once per page load, never per view.
async function loadEvidence() {
  if (EV) return EV;
  try { EV = await (await fetch(new URL('../data/rtp/evidence.json', import.meta.url))).json(); }
  catch (e) { console.warn('evidence.json', e); EV = { conditions: {}, score_rule: null }; }
  return EV;
}
const evOf = (n) => (EV && EV.conditions ? EV.conditions[String(n || '').replace(/^WB·/, '')] : null) || null;
const bandCol = (s) => (s >= 75 ? '#64e6a8' : s >= 50 ? '#6fd3ff' : s >= 25 ? '#ffc067' : '#ff8fa3');
const scoreBadge = (n) => { const e = evOf(n); return e ? `<em class="rtp-score" style="--c:${bandCol(e.score)}" title="Evidence base ${e.score}/100 (${esc(e.band)}): availability of guidance, reviews and trials, not a quality grade">${e.score}</em>` : ''; };
const rows = (name) => T(name) || [];
function wbConditions() { return rows('Conditions_Meta').map((r) => ({ name: r.Condition, region: r.Region, tissue: r.Tissue, total: +r['Total days 1 → 6D'] || null, healing: r['Healing factor'] })); }
async function wbRows(name) {
  if (WB.has(name)) return WB.get(name);
  const cols = ['Phase', 'Phase name', 'Phase days (condition)', 'Component', 'PRIMARY exercise', 'Alt A — easier, same goal', 'Dose (phase template)', 'Condition precautions', 'Criteria to progress'];
  const j = await api('table', { t: 'Condition_Progression', f: { Condition: name }, lim: 400, cols });
  const out = j.rows.map((r) => Object.fromEntries(j.cols.map((c, i) => [c, r[i + 1]])));
  WB.set(name, out); return out;
}
function metrics() { return rows('Phase_Metrics').map((m) => ({ code: m.Code, name: m.Metric, dir: m.Direction, unit: m.Unit })); }
function metricValue(code, r1, r2, man) {   // tools/training_engine.py metric_value, same rule
  const n = (x) => (x === '' || x == null || isNaN(+x) ? null : +x);
  if (n(man) != null) return n(man);
  const a = n(r1), b = n(r2), rd = (x) => Math.round(x * 10) / 10;
  if (['PAIN', 'EFF', 'PROM', 'PSY', 'TIME'].includes(code)) return a;
  if (code === 'SPR') return a && b != null ? rd(b / a * 100) : null;
  if (code === 'COD') return a != null && b != null && Math.min(a, b) ? rd(Math.abs(a - b) / Math.min(a, b) * 100) : null;
  return a != null && b ? rd(a / b * 100) : null;
}

// ------------------------------------------------------------------ protocol (one shape for both sources)
const soft = (n) => /sprain|strain|tendinopathy|shin splints|low back|Neck|elbow|TFCC/i.test(n) && !/repair|reconstruction|surgery|arthroscopy|fixation|fracture|Latarjet/i.test(n);
function mgp(i, n) {   // playbook's management-principles text, unchanged
  const S = soft(n);
  return i === 0 ? (S ? 'PEACE for the first 1–3 days: Protect (unload or restrict movement 1–3 days, keep rest minimal), Elevate, Avoid anti-inflammatory drugs and modalities, Compress, Educate and avoid overtreatment [Dubois and Esculier 2020].' : 'Surgeon or protocol restrictions govern. PEACE and LOVE was written for soft-tissue injury; its education and optimism points still apply.')
    : i < 4 ? (S ? 'LOVE after the first days: Load as pain allows, Optimism with realistic expectations, Vascularisation through pain-free aerobic work, Exercise to restore mobility, strength and balance. Pain guides progression [Dubois and Esculier 2020].' : 'Follow the surgeon or protocol. Keep education, optimism and graded aerobic activity going.')
      : 'Return is a continuum (participation, sport, performance). Use shared decision-making and StARRT: health risk, activity risk, risk tolerance [Bern 2016, Shrier 2015]. PEACE and LOVE is an editorial, not a graded guideline.';
}
const splitTag = (x) => { const m = x.match(/^(.*?)\s*\[([^\]]+)\]\s*$/); return m ? [m[1], m[2]] : [x, '']; };
const gateText = (code, th, M) => { const m = M.find((x) => x.code === code); if (!m) return `${code} ${th}`; return `${m.name} ${m.dir === '<=' ? '≤' : '≥'} ${th}${m.unit === '%' ? '%' : m.unit === 'weeks' ? ' weeks' : m.unit ? ` (${m.unit})` : ''}`; };
// test-log hooks for playbook wording (suggestions only; a person ticks)
const HOOKS = [[/Pain\s*≤\s*(\d+)/, 'PAIN', '<='], [/[Hh]op[^;]*?(?:≥|>)\s*(\d+)%/, 'HOP', '>='], [/(?:CMJ|jump)[^;]*?(?:≥|>)\s*(\d+)%/, 'CMJ', '>='], [/[Ss]print[^;]*?≥\s*(\d+)%/, 'SPR', '>='],
  [/ACL-RSI[^;]*?(\d{2})/, 'PSY', '>='], [/Y-balance[^;]*?(\d{2})/, 'BAL', '>='], [/(?:[Ss]trength|Quad|ER\/IR|ER and IR|Calf|Grip|Hip|Adductor|Cuff|LSI)[^;]*?(?:≥|>)\s*(\d+)%/, 'STR', '>='], [/[Hh]eel raise[^;]*?(\d+)%/, 'END', '>=']];
function hookOf(text) { for (const [rx, code, dir] of HOOKS) { const m = text.match(rx); if (m) return { code, dir, th: +m[1] }; } return null; }

function playbookProtocol(n) {
  const c = PB.byName[n], C = cfg(n), g = (PB.G[n] || [])[C.grade], gr = g && g.split('|');
  const back = /back|Lumbar|Neck/.test(n);
  const phases = PB.P.map((p, i) => {
    const base = back ? p[1].replace('of other side', 'of baseline').replace('LSI ≥90%', '≥90% of baseline') : p[1];
    let s = base + ';' + c.A[i].join(';');
    (PB.SR[n] || []).forEach((r) => { if (r[0] === i) s += ';' + r[1]; });
    const gl = PB.GL[i].slice(); if (i === 0 && soft(n)) gl.push('Anti-inflammatory use reviewed with the clinician [PEACE: Avoid]');
    gl.push(PB.LV[C.level][i]); s += gl.map((x) => ';' + x).join('');
    if (gr) { const e = gr[2].split('~')[i]; if (e) s += ';' + e; }
    (C.comps || []).forEach((ci) => { const x = PB.C[ci]; if (x && +x[2] === i) s += ';' + x[0] + ': ' + x[3]; });
    s = s.replace(/ER\/IR (≥\d+%)/g, 'ER and IR strength $1 of other side');
    const A = s.split(';').filter(Boolean).map((x) => { const [txt, tag] = splitTag(x); return { k: n + i + x, t: x, txt, tag, hook: hookOf(x) }; });
    const Bsrc = (PB.B[n] ? PB.B[n][i] : PB.GB[i]).split('~');
    const B = Bsrc.map((x, j) => ({ k: `${n}B${i}-${j}`, f: BF[j], t: x }));
    return { i, title: p[0], goal: p[2], mp: mgp(i, n), A, B, generalB: !PB.B[n] };
  });
  const wk = PB.W[n + '#' + C.grade] || PB.W[n] || [2, 4, 8, 12, 16];
  return { n, name: n, source: 'Playbook', region: c.region, range: c.range, prog: c.prog, caution: c.caution, evidence: PB.EV[n] || 'Not checked against a source: clinical working draft.', grade: gr, grades: (PB.G[n] || []).map((x) => x.split('|')[0]), phases, weeks: wk, links: PB.link[n] || [] };
}

async function workbookProtocol(name) {
  const n = 'WB·' + name, rs = await wbRows(name), M = metrics(), gates = Object.fromEntries(rows('Phase_Gates').map((g) => [g.Phase, g]));
  const by = {}; rs.forEach((r) => { (by[r.Phase] ||= []).push(r); });
  const dayOf = (code) => +((by[code] || [])[0]?.['Phase days (condition)'] || 0);
  const cum = []; let acc = 0; GROUPS.forEach((g) => { acc += g.reduce((s, c) => s + dayOf(c), 0); cum.push(Math.max(1, Math.ceil(acc / 7))); });
  for (let i = 1; i < 5; i++) if (cum[i] <= cum[i - 1]) cum[i] = cum[i - 1] + 1;
  const comps = [...new Set(rs.map((r) => r.Component))];
  const phases = GROUPS.map((codes, i) => {
    const A = [], seen = new Set(), push = (x, extra = {}) => { if (seen.has(x)) return; seen.add(x); const [txt, tag] = splitTag(x); A.push({ k: n + i + x, t: x, txt, tag, ...extra }); };
    codes.forEach((code) => {
      const g = gates[code];
      if (g) M.forEach((m) => { const th = g[`${m.code} ${m.dir}`]; if (th !== '' && th != null && !isNaN(+th)) push(`${gateText(m.code, +th, M)} [Gate ${code}]`, { hook: { code: m.code, dir: m.dir, th: +th } }); });
      const crit = [...new Set((by[code] || []).map((r) => r['Criteria to progress']).filter(Boolean))];
      crit.forEach((x) => push(`${x} [Workbook ${code}]`));
    });
    const sub = codes.filter((c) => by[c]).map((code) => ({ code, name: by[code][0]['Phase name'], days: dayOf(code), rows: comps.map((cp) => by[code].find((r) => r.Component === cp)).filter(Boolean) }));
    return { i, title: PB.P[i][0], goal: PB.P[i][2], mp: mgp(i, name), A, B: [], sub, codes };
  });
  const prec = [...new Set(rs.map((r) => r['Condition precautions']).filter((x) => x && x !== '—'))];
  const meta = wbConditions().find((c) => c.name === name) || {};
  return { n, name, source: 'Workbook', region: meta.region || '', range: meta.total ? `about ${Math.round(meta.total / 7)} wk to phase 6D (workbook total ${meta.total} days)` : '', prog: '', caution: prec.join(' · '), evidence: 'Training System workbook pathway (owner-authored). Gate thresholds are the workbook\'s Phase_Gates; not checked against an external source here.', phases, weeks: cum, links: [], wb: true, sixCD: ['6C', '6D'].filter((c) => by[c]).map((code) => ({ code, name: by[code][0]['Phase name'], rows: by[code] })) };
}
async function protocol(n) {
  if (!n) return null;
  if (n.startsWith('WB·')) return workbookProtocol(n.slice(3));
  return PB.byName[n] ? playbookProtocol(n) : null;
}

// ------------------------------------------------------------------ Injuries reference (Anatomy Lab #injuries)
// Links each return-to-performance condition to the cited diagnostic decision rules / special tests for that
// injury. Data is the single source of truth: /rt/clinical/injuries.json (tools/injuries_build.py) - every figure
// is quoted exactly as its source reports it, nothing duplicated or re-typed here. The static export rewrites the
// '/meridian-4D/rt/' path to '/<base>/rt/', so this works on the local server and the public site alike.
async function loadInjuries() {
  if (INJ !== null) return INJ;
  try { INJ = await (await fetch('/meridian-4D/rt/clinical/injuries.json')).json(); }
  catch (e) { console.warn('injuries.json', e); INJ = { items: [], sources: {}, regions: [] }; }
  return INJ;
}
// condition name -> injury item ids (diagnosis tests/rules that apply to that injury). No match -> no block.
const INJ_MATCH = [
  [/ACL|anterior cruciate/i, ['lachman', 'anterior-drawer-knee', 'pivot-shift', 'lever-sign']],
  [/meniscus|meniscal/i, ['mcmurray', 'joint-line-tenderness', 'thessaly']],
  [/concussion|head injur/i, ['concussion-amsterdam-2022', 'canadian-ct-head', 'pecarn-head']],
  [/cervical|(^|[^a-z])neck([^a-z]|$)/i, ['canadian-c-spine', 'nexus', 'spurling']],
  [/radiculopath|sciatica|disc herniation|low back|lumbar/i, ['straight-leg-raise', 'crossed-slr']],
  [/shoulder|rotator cuff|impingement|subacromial|\bcuff\b/i, ['neer-test', 'hawkins-kennedy', 'painful-arc']],
  [/hip|femoroacetabular|\bFAI\b|labral|groin/i, ['fadir']],
  [/ankle|syndesmosis|lateral ligament/i, ['ottawa-ankle']],
  [/patell\w*\s*fractur|tibial plateau|knee\w*\s*fractur|fractur\w*\s*knee/i, ['ottawa-knee', 'pittsburgh-knee']],
];
function injIdsFor(name) {
  const ids = [];
  INJ_MATCH.forEach(([rx, xs]) => { if (rx.test(name || '')) xs.forEach((x) => { if (!ids.includes(x)) ids.push(x); }); });
  return ids;
}
const INJ_KINDL = { rule: 'Decision rule', test: 'Special test', guideline: 'Guideline' };
const injCol = (k) => (k === 'rule' ? '#6fd3ff' : k === 'test' ? '#64e6a8' : '#ffc067');
function injCite(s) {
  if (!s) return '';
  const au = (s.authors || '').split(',')[0].trim();
  return `${au}${/,/.test(s.authors || '') ? ' et al.' : ''}, ${esc(s.journal || '')} ${s.year || ''}`.replace(/,\s*$/, '').trim();
}
function injFigures(it) {
  if (it.metrics && it.metrics.length) return it.metrics.slice(0, 2).map((m) => `${esc(m.label)}: <b>${esc(m.value)}</b>${m.ci ? ` <span class="mini">(95% CI ${esc(m.ci)})</span>` : ''}`).join('<br>');
  return esc(it.bottomLine || '');
}
function injCard(it) {
  const s = (INJ.sources || {})[it.source];
  return `<a class="rtp-injcard" href="#injuries/${esc(it.id)}" style="--c:${injCol(it.kind)}"><span class="rtp-injtop"><b>${esc(it.name)}</b><em class="pill">${esc(INJ_KINDL[it.kind] || it.kind)}</em></span><span class="rtp-injfig">${injFigures(it)}</span><small class="mini">${injCite(s)}${s && s.oa ? ' · open access' : ''} · tap for the full citation &amp; live evidence</small></a>`;
}
function injBlock(name) {   // per-condition evidence panel for the Program view
  if (!INJ || !INJ.items || !INJ.items.length) return '';
  const items = injIdsFor(name).map((id) => INJ.items.find((i) => i.id === id)).filter(Boolean);
  if (!items.length) return '';
  return `<section class="card rtp-inj"><div class="card-h"><h2>Diagnosis &amp; evidence for this condition</h2><a class="ghost-btn" href="#injuries/${esc(items[0].id)}">Open in Injuries reference →</a></div>
    <p class="muted">Validated clinical decision rules and special tests for this injury, each figure quoted exactly as its cited primary source reports it (sensitivity, specificity and likelihood ratios with the source's 95% CIs). From the Anatomy Lab <b>Injuries</b> reference. Education and research only — a diagnostic test is not a return-to-play criterion; the phases below are the return-to-performance criteria.</p>
    <div class="rtp-injgrid">${items.map(injCard).join('')}</div></section>`;
}
function injLibrarySection() {   // whole reference, grouped by region, for the Conditions & evidence view
  if (!INJ || !INJ.items || !INJ.items.length) return '';
  const rname = Object.fromEntries((INJ.regions || []).map((r) => [r.id, r.name]));
  const by = {}; INJ.items.forEach((it) => { (by[it.region] ||= []).push(it); });
  return `<section class="card"><div class="card-h"><h2>Injury diagnosis evidence (${INJ.items.length})</h2><a class="ghost-btn" href="#injuries">Open Injuries tab →</a></div>
    <p class="muted">Clinical decision rules and special tests with validated diagnostic accuracy — quoted exactly from the cited source, with 95% CIs and PMID/DOI, plus live Europe PMC updates on each item. This is diagnosis evidence that sits alongside the return-to-performance criteria; it is not itself a return-to-play rule.</p>
    ${Object.entries(by).map(([rid, xs]) => `<h3>${esc(rname[rid] || rid)}</h3><div class="rtp-injgrid">${xs.map(injCard).join('')}</div>`).join('')}</section>`;
}

// ------------------------------------------------------------------ status helpers
const isStruck = (k) => !!t()[k + '|s'];
const isB = (it, isBItem) => { const mo = t()[it.k + '|m']; return mo === 'B' ? true : mo === 'A' ? false : isBItem; };
function phaseAll(P, i) {   // every item of a phase with its default side (A exit criterion or B execution)
  const n = P.n, u = t()[n + '#u'] || [], ph = P.phases[i];
  return ph.A.map((x) => ({ ...x, dB: false })).concat(ph.B.map((x) => ({ ...x, dB: true })), u.filter((m) => m.p === i).map((m) => ({ k: n + '#' + m.id, t: m.x, txt: m.x, tag: '', custom: true, dB: !m.a })));
}
function phaseItems(P, i) {   // A side (after any moves), struck items left out of the tally
  const all = phaseAll(P, i), A = all.filter((x) => !isB(x, x.dB)), act = A.filter((x) => !isStruck(x.k));
  return { all: A, Bside: all.filter((x) => isB(x, x.dB)), active: act, met: act.filter((x) => t()[x.k]) };
}
function progress(P) {
  let cur = 0, met = 0, tot = 0; const per = P.phases.map((p, i) => { const s = phaseItems(P, i); met += s.met.length; tot += s.active.length; if (s.met.length === s.active.length && cur === i) cur++; return s; });
  return { cur, met, tot, per };
}
function latest(n) { const L = {}; (t()[n + '#tests'] || []).slice().sort((a, b) => a.d < b.d ? -1 : 1).forEach((e) => { if (e.v != null) L[e.code] = e; }); return L; }
function hookStatus(n, h) {
  if (!h) return null; const e = latest(n)[h.code]; if (!e) return { none: true };
  return { e, ok: h.dir === '<=' ? e.v <= h.th : e.v >= h.th };
}

// ------------------------------------------------------------------ page
export async function page(p, main, args) {
  await Promise.all([loadPB(), loadEvidence()]); loadR();
  const view = VIEWS.some((v) => v[0] === args[0]) ? args[0] : 'plan';
  const n = curCond(), P = await protocol(n);
  main.innerHTML = `${header('Return to performance', 'Criteria-based return to play for every condition: five phases with exit criteria, execution, sport-specific drills, a test lab that turns raw values into the gates, load and minutes, a week plan, the phase-5 decision with sign-offs, and a full report. Time frames are guides; a phase is passed only when every criterion is met.', '<a href="' + href('pathway') + '">Pathway</a> › Return to performance')}
    ${athleteBar(n, P)}
    <nav class="rtp-tabs">${VIEWS.map(([k, l]) => `<a class="chip-btn ${k === view ? 'on' : ''}" href="${href('rtp', k)}" style="text-decoration:none">${l}</a>`).join('')}</nav>
    <div id="rtp-body"></div>
    <p class="fine rtp-note">${esc(NOTE)} Surgeon restrictions and tissue healing override every number here. Saved in this browser only; back up from Report &amp; backup.</p>`;
  bindAthlete(main);
  const body = $('#rtp-body', main);
  if (view === 'library') return library(body);
  if (view === 'report') return reportView(body, P);
  if (!P) { body.innerHTML = pickCondition(); bindPick(body); return; }
  if (view === 'plan') return planView(body, P);
  if (view === 'dossier') return dossierView(body, P);
  if (view === 'tests') return testsView(body, P);
  if (view === 'load') return loadView(body, P);
  if (view === 'weeks') return weeksView(body, P);
  if (view === 'decision') return decisionView(body, P);
}
function refresh() { const m = location.hash.replace(/^#train\/?/, '').split('/'); return page('rtp', document.querySelector('#tr-main'), m.slice(1).filter(Boolean)); }

// ------------------------------------------------------------------ athlete + case bar
function condOptions(sel) {
  const pb = {}; PB.conditions.forEach((c) => { (pb[c.region] ||= []).push(c.name); });
  const linked = new Set(Object.values(PB.link).flat());
  const wb = {}; wbConditions().filter((c) => !linked.has(c.name)).forEach((c) => { (wb[c.region] ||= []).push(c.name); });
  return `<option value="">Choose a condition…</option>${Object.entries(pb).map(([g, xs]) => `<optgroup label="Playbook · ${esc(g)}">${xs.map((x) => `<option value="${esc(x)}" ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>`).join('')}
    ${Object.entries(wb).map(([g, xs]) => `<optgroup label="Workbook pathway · ${esc(g)}">${xs.map((x) => `<option value="WB·${esc(x)}" ${'WB·' + x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>`).join('')}`;
}
function athleteBar(n, P) {
  const cases = t()['#cases'] || [], pr = P ? progress(P) : null, C = n ? cfg(n) : null;
  const since = C && (C.surgery || C.injury) ? days(C.surgery || C.injury, today()) : null;
  return `<section class="card rtp-bar">
    <div class="rtp-row"><label>Athlete <select id="rtp-ath">${Object.entries(R.list).map(([id, a]) => `<option value="${id}" ${id === R.cur ? 'selected' : ''}>${esc(a.name || 'Unnamed athlete')}</option>`).join('')}</select></label>
      <label>Name <input id="rtp-name" value="${esc(A.name || '')}" placeholder="Player name"></label>
      <button class="ghost-btn" id="rtp-new">New athlete</button><button class="ghost-btn" id="rtp-del">Delete athlete</button></div>
    <div class="rtp-row"><label class="grow">Condition <select id="rtp-cond">${condOptions(n)}</select></label>
      ${cases.length > 1 ? `<label>Open cases <select id="rtp-case">${cases.map((c) => `<option ${c === n ? 'selected' : ''} value="${esc(c)}">${esc(c.replace('WB·', ''))}</option>`).join('')}</select></label>` : ''}</div>
    ${P ? `<div class="kpis rtp-kpis">
      <div class="kpi" style="--c:${PCOL[Math.min(pr.cur, 4)]}"><b>${pr.cur > 4 ? 'All met' : 'Phase ' + (pr.cur + 1)}</b><span>${pr.cur > 4 ? 'every phase cleared' : esc(P.phases[pr.cur].title.replace(/^Phase \d: /, ''))}</span></div>
      <div class="kpi" style="--c:#6fd3ff"><b>${pr.met}/${pr.tot}</b><span>exit criteria met</span></div>
      <div class="kpi" style="--c:#b49bff"><b>${since == null ? '—' : 'Wk ' + (Math.floor(since / 7) + 1)}</b><span>${since == null ? 'set injury or surgery date' : `${since} days since ${C.surgery ? 'surgery' : 'injury'}`}</span></div>
      <div class="kpi" style="--c:#ffc067"><b>${C.target ? days(today(), C.target) + ' d' : '—'}</b><span>${C.target ? 'to target ' + esc(C.target) : 'no target date'}</span></div>
      <div class="kpi" style="--c:#64e6a8"><b>${esc(P.source)}</b><span>${esc(P.range || '')}</span></div></div>
      <div class="rtp-steps">${P.phases.map((ph, i) => { const s = pr.per[i]; const w = s.active.length ? s.met.length / s.active.length : 0; return `<a href="${href('rtp', 'plan')}" data-jump="${i}" class="rtp-step ${i === pr.cur ? 'cur' : ''} ${i < pr.cur ? 'done' : ''}" style="--c:${PCOL[i]}"><i style="width:${Math.round(w * 100)}%"></i><b>P${i + 1}</b><span>${esc(ph.title.replace(/^Phase \d: /, ''))}</span><em>${s.met.length}/${s.active.length}</em></a>`; }).join('')}</div>` : ''}
  </section>`;
}
function bindAthlete(main) {
  const on = (id, ev, fn) => { const e = $('#' + id, main); if (e) e.addEventListener(ev, fn); };
  on('rtp-ath', 'change', (e) => { R.cur = e.target.value; save(); refresh(); });
  on('rtp-name', 'input', (e) => { A.name = e.target.value; save(); const o = $('#rtp-ath option:checked', main); if (o) o.textContent = A.name || 'Unnamed athlete'; });
  on('rtp-new', 'click', () => { const id = 'a' + Date.now(); R.list[id] = { name: '', t: {} }; R.cur = id; save(); refresh(); });
  on('rtp-del', 'click', (e) => { const b = e.target; if (!b.dataset.go) { b.dataset.go = 1; b.textContent = 'Click again to delete'; return; } delete R.list[R.cur]; R.cur = Object.keys(R.list)[0] || ''; save(); refresh(); });
  const openCase = (v) => { if (!v) return; const cs = t()['#cases'] ||= []; if (!cs.includes(v)) cs.push(v); t()['#cur'] = v; save(); refresh(); };
  on('rtp-cond', 'change', (e) => openCase(e.target.value));
  on('rtp-case', 'change', (e) => openCase(e.target.value));
  main.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); sessionStorage.setItem('rtp-open', a.dataset.jump); location.hash = href('rtp', 'plan'); refresh(); }));
}
function pickCondition() {
  const wb = wbConditions(), linked = new Set(Object.values(PB.link).flat());
  return `<section class="card"><div class="card-h"><h2>Choose a condition</h2></div><p class="muted">Pick from the bar above, or from the list: ${PB.conditions.length} playbook protocols (exit criteria with sources, execution, grades, complications) and ${wb.filter((c) => !linked.has(c.name)).length} more workbook pathways (gates and per-component exercises). ${Object.keys(PB.link).length} playbook protocols also open their workbook pathway.</p>
    <div class="rtp-grid">${PB.conditions.map((c) => `<button class="rtp-cbtn" data-c="${esc(c.name)}">${scoreBadge(c.name)}<b>${esc(c.name)}</b><span>${esc(c.region)} · ${esc(c.range)}</span><em class="pill acc">Playbook</em></button>`).join('')}
    ${wb.filter((c) => !linked.has(c.name)).map((c) => `<button class="rtp-cbtn" data-c="WB·${esc(c.name)}">${scoreBadge(c.name)}<b>${esc(c.name)}</b><span>${esc(c.region)} · ${esc(c.tissue)}</span><em class="pill">Workbook</em></button>`).join('')}</div></section>`;
}
function bindPick(body) { body.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { const v = b.dataset.c, cs = t()['#cases'] ||= []; if (!cs.includes(v)) cs.push(v); t()['#cur'] = v; save(); refresh(); })); }

// ------------------------------------------------------------------ PROGRAM view
function sportBlock(P, i) {
  const C = cfg(P.n), sp = C.sport, out = [];
  const g = SGROUP[sp]; if (g && i > 2 && PB.S[g]) out.push(`<p><b>${esc(g)} (playbook):</b> ${esc(PB.S[g][i - 3])}</p>`);
  const sd = rows('Sport_Drills').filter((r) => r.Sport === sp), lv = sd.filter((r) => levelInPhase(r['Typical phases'], i));
  if (lv.length) out.push(`<div class="rtp-sd">${lv.map((r) => `<div><b>${esc(r['Level name'])}</b> <span class="mini">(${esc(r['Typical phases'])})</span><br>${esc(r['PRIMARY drill'])}<span class="mini"><br>Easier: ${esc(r['Alt A — easier, same goal'] || '—')} · Other set-up: ${esc(r['Alt B — different set-up, same demand'] || '—')} · Perceptual: ${esc(r['Alt C — variation / perceptual'] || '—')}</span></div>`).join('')}</div><p class="mini">Sport drills: Training System workbook (Sport_Drills, ${esc(sp)}).</p>`);
  return out.join('');
}
function levelInPhase(range, i) {   // "1C-2C" overlaps phase i's sub-phases?
  const m = String(range || '').match(/(\w+)\s*-\s*(\w+)/); if (!m) return false;
  const a = SUBORDER.indexOf(m[1]), b = SUBORDER.indexOf(m[2]); if (a < 0 || b < 0) return false;
  return GROUPS[i].some((c) => { const x = SUBORDER.indexOf(c); return x >= a && x <= b; });
}
function modifiers(P) {
  const C = cfg(P.n), out = [];
  (C.mods || []).forEach((m) => { if (PB.V[m]) out.push(`<li><b>${esc(m)}:</b> ${esc(PB.V[m])}</li>`); });
  const d = rows('Sports_Demands').find((r) => r.Sport === C.sport);
  if (C.pos && d) out.push(`<li><b>Position ${esc(C.pos)} (${esc(C.sport)}):</b> key movements ${esc(d['Key Movements'])}; qualities ${esc(d['Key Physical Qualities'])} <span class="mini">[workbook Sports_Demands]</span></li>`);
  return out.length ? `<ul class="rtp-mods">${out.join('')}</ul>` : '';
}
function itemRow(P, it, i, isBItem) {
  const T0 = t(), k = it.k, struck = T0[k + '|s'], ov = T0[k + '|e'], txt = ov || it.t, [main, tag] = splitTag(txt), d = T0[k + '|d'], notes = T0[k + '|n'] || [];
  const hs = hookStatus(P.n, it.hook), help = PB.desc.find(([rx]) => rx.test(it.t));
  const hsChip = hs ? (hs.none ? `<span class="rtp-hk" title="No ${it.hook.code} test logged yet">${it.hook.code}: no test</span>` : `<span class="rtp-hk ${hs.ok ? 'ok' : 'no'}" title="Latest ${it.hook.code} on ${hs.e.d}">${it.hook.code} ${hs.e.v}${it.hook.code === 'PAIN' ? '/10' : it.hook.code === 'TIME' ? ' wk' : '%'} ${hs.ok ? '✓ meets' : '✗ below'} ${it.hook.dir === '<=' ? '≤' : '≥'}${it.hook.th}</span>`) : '';
  return `<div class="rtp-item ${struck ? 'struck' : ''} ${T0[k] ? 'ok' : ''}" data-k="${esc(k)}" data-p="${i}" data-isb="${isBItem ? 1 : 0}">
    <label><input type="checkbox" ${T0[k] ? 'checked' : ''} ${struck ? 'disabled' : ''}><span>${isBItem ? `<b>${esc(it.f || '')}${it.f ? ':' : ''}</b> ` : ''}${esc(main)}${tag ? ` <em class="rtp-tag" title="Source tag as written in the playbook or workbook">${esc(tag)}</em>` : ''}${!tag && !isBItem && !it.custom && P.source === 'Playbook' ? ' <em class="rtp-tag draft" title="Untagged: the playbook\'s clinical working draft">draft</em>' : ''}${it.custom ? ' <em class="rtp-tag own">own item</em>' : ''}</span></label>
    ${hsChip}
    <button class="ghost-btn tiny rtp-more" data-a="more" aria-label="Item actions" aria-expanded="false">⋯</button><span class="rtp-acts">${help ? '<button class="ghost-btn tiny" data-a="help">?</button>' : ''}<button class="ghost-btn tiny" data-a="note">Date & note</button><button class="ghost-btn tiny" data-a="edit">Edit</button><button class="ghost-btn tiny" data-a="strike">${struck ? 'Restore' : 'Strike'}</button>${!struck && i < 4 && !isBItem ? `<button class="ghost-btn tiny" data-a="move">→P${i + 2}</button>` : ''}<button class="ghost-btn tiny" data-a="ab">${isBItem ? '→A' : '→B'}</button>${it.custom ? '<button class="ghost-btn tiny" data-a="delc">Delete</button>' : ''}</span>
    ${d || notes.length ? `<div class="mini rtp-meta">${d ? 'Passed: ' + esc(d) : ''}${notes.length ? ` · ${notes.length} note${notes.length > 1 ? 's' : ''}, latest ${esc(notes[notes.length - 1].d)}: ${esc(notes[notes.length - 1].c)}` : ''}${struck ? ` · ${esc(struck)}` : ''}</div>` : struck ? `<div class="mini rtp-meta">${esc(struck)}</div>` : ''}
    ${help ? `<p class="mini rtp-help" hidden>${esc(help[1])}</p>` : ''}</div>`;
}
function wbTableOf(ph) {   // workbook execution table: components x sub-phases of one phase
  return ph.sub ? `<div class="rtp-wb"><p><b>B · Execution by component</b> <span class="mini">(workbook Condition_Progression; each sub-phase of this phase)</span></p><div class="tbl-wrap"><table class="tt"><thead><tr><th>Component</th>${ph.sub.map((s2) => `<th>${esc(s2.code)} ${esc(s2.name)}<br><span class="mini">${s2.days} d</span></th>`).join('')}</tr></thead><tbody>${[...new Set(ph.sub.flatMap((s2) => s2.rows.map((r) => r.Component)))].map((cp) => `<tr><td><b>${esc(cp)}</b></td>${ph.sub.map((s2) => { const r = s2.rows.find((x) => x.Component === cp); return `<td>${r ? `${esc(r['PRIMARY exercise'])}<br><span class="mini">${esc(r['Dose (phase template)'] || '')}${r['Alt A — easier, same goal'] ? ' · easier: ' + esc(r['Alt A — easier, same goal']) : ''}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>` : '';
}
function phaseCard(P, i, open, pr) {
  const ph = P.phases[i], n = P.n, u = t()[n + '#u'] || [], s = pr.per[i];
  const Aitems = s.all, Bitems = s.Bside;
  const rec = (t()[n + '#ph' + i] ||= { tests: [] });
  const wbTable = wbTableOf(ph);
  return `<details class="card rtp-ph" data-ph="${i}" ${open ? 'open' : ''} style="--c:${PCOL[i]}">
    <summary><b>${esc(ph.title)}</b> <span class="pill ${s.met.length === s.active.length && s.active.length ? 'ok' : ''}">${s.met.length}/${s.active.length}</span> ${rec.cleared ? `<span class="pill ok">cleared ${esc(rec.cleared)}</span>` : ''}</summary>
    <p class="muted">${esc(ph.goal)}</p><p class="rtp-mp"><b>Management principles:</b> ${esc(ph.mp)}</p>
    ${sportBlock(P, i)}
    <h4>A · Exit criteria</h4>${Aitems.map((it) => itemRow(P, it, i, false)).join('')}
    ${Bitems.length ? `<h4>B · Execution checklist${ph.generalB ? ' <span class="mini">(general template, tailor it)</span>' : ''}</h4>${Bitems.map((it) => itemRow(P, it, i, true)).join('')}` : ''}
    ${wbTable}
    <div class="rtp-add"><input data-add="${i}" placeholder="Add your own item to phase ${i + 1}"><select data-addto="${i}"><option value="A">to A exit criteria</option><option value="B">to B execution</option></select><button class="ghost-btn" data-addbtn="${i}">Add</button>${i < 4 ? `<button class="ghost-btn" data-carry="${i}">Carry unticked to P${i + 2}</button>` : ''}</div>
    <div class="rtp-rec"><b>Phase record</b>
      <label>From <input type="date" data-rec="from" value="${esc(rec.from || '')}"></label><label>To <input type="date" data-rec="to" value="${esc(rec.to || '')}"></label><label>Cleared on <input type="date" data-rec="cleared" value="${esc(rec.cleared || '')}"></label>
      <label class="grow">Description <textarea data-rec="desc">${esc(rec.desc || '')}</textarea></label><label class="grow">Comments <textarea data-rec="com">${esc(rec.com || '')}</textarea></label>
      <div class="rtp-log">${(rec.log || []).map((e, j) => `<div class="mini">${esc(e.d)}: ${esc(e.c)} <button class="ghost-btn tiny" data-logdel="${j}">Remove</button></div>`).join('')}<input type="date" data-logd value="${today()}"><input data-logc placeholder="New dated log entry"><button class="ghost-btn tiny" data-logadd>Add log entry</button></div></div>
  </details>`;
}
async function planView(body, P) {
  await loadInjuries();
  const C = cfg(P.n), pr = progress(P), open = +(sessionStorage.getItem('rtp-open') ?? Math.min(pr.cur, 4));
  const sports = [...new Set(rows('Sport_Drills').map((r) => r.Sport))].concat(EXTRA_SPORTS);
  const dem = rows('Sports_Demands').find((r) => r.Sport === C.sport);
  const pos = dem ? dem['Positions / Roles'].split(/\s*\/\s*|,\s*/).filter(Boolean) : [];
  const comps = PB.C.map((c, i) => [c, i]).filter(([c]) => c[1] === P.region || c[1] === 'Any' || (P.wb && regionMatch(c[1], P.region)));
  body.innerHTML = `
  <section class="card rtp-setup"><div class="card-h"><h2>${esc(P.name)} <span class="pill ${P.source === 'Playbook' ? 'acc' : ''}">${esc(P.source)}</span> ${scoreBadge(P.name)}</h2><span class="bar"><a class="ghost-btn" href="${href('rtp', 'dossier')}">Full dossier →</a><button class="ghost-btn" id="rtp-close">Close this case</button></span></div>
    <p class="muted">${P.range ? 'Usual range: ' + esc(P.range) + ' · ' : ''}<b>Evidence:</b> ${esc(P.evidence)}</p>
    ${P.name === 'Sport-related concussion' ? `<p class="rtp-warn"><b>Concussion:</b> follow the graduated return-to-sport strategy of the current international consensus under medical supervision: <a href="${CONCUSSION.doi}" target="_blank" rel="noopener">${esc(CONCUSSION.t)}</a>. The steps below are the workbook pathway, not that strategy.</p>` : ''}
    <div class="rtp-form">
      ${P.grades && P.grades.length ? `<label>Grade or type <select data-cfg="grade">${P.grades.map((g, i) => `<option value="${i}" ${+C.grade === i ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>` : ''}
      <label>Sport <select data-cfg="sport">${sports.map((s) => `<option ${s === C.sport ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label>Position or role <select data-cfg="pos"><option value="">—</option>${pos.map((s) => `<option ${s === C.pos ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label>Level <select data-cfg="level">${Object.keys(PB.LV).map((s) => `<option ${s === C.level ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label>Side <select data-cfg="side">${['', 'Left', 'Right', 'Both', 'Not sided'].map((s) => `<option ${s === C.side ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label>Injury date <input type="date" data-cfg="injury" value="${esc(C.injury)}"></label><label>Surgery date <input type="date" data-cfg="surgery" value="${esc(C.surgery)}"></label><label>Target return <input type="date" data-cfg="target" value="${esc(C.target)}"></label>
    </div>
    ${P.grade ? `<p><b>${esc(P.grade[0])}:</b> ${esc(P.grade[1])}</p>` : ''}
    <div class="rtp-chks"><b>Modifiers</b> ${Object.keys(PB.V).filter((m) => m !== 'No modifier').map((m) => `<label><input type="checkbox" data-mod="${esc(m)}" ${(C.mods || []).includes(m) ? 'checked' : ''}> ${esc(m)}</label>`).join('')}</div>
    ${comps.length ? `<div class="rtp-chks"><b>Combined injuries and complications</b> ${comps.map(([c, i]) => `<label title="${esc(c[3])}"><input type="checkbox" data-comp="${i}" ${(C.comps || []).includes(i) ? 'checked' : ''}> ${esc(c[0])}</label>`).join('')}</div>` : ''}
    ${modifiers(P)}
    ${dem ? `<details class="rtp-sport"><summary><b>${esc(C.sport)} demands</b> <span class="mini">(workbook Sports_Demands)</span></summary><dl class="rtp-dl">${['Type', 'Energy Systems (approx.)', 'Key Movements', 'Key Physical Qualities', 'Common Injuries', 'Elite KPI / Test Targets', 'Prehab Priorities', 'Season Structure'].map((k) => `<dt>${esc(k)}</dt><dd>${esc(dem[k] || '—')}</dd>`).join('')}</dl></details>` : ''}
    ${P.links.length ? `<p class="mini">Workbook pathway for this condition: ${P.links.map((l) => `<a href="#" data-openwb="${esc(l)}">${esc(l)}</a>`).join(' · ')} · <a href="${href('pathway')}">Pathway 4D</a></p>` : ''}
  </section>
  ${injBlock(P.name)}
  ${P.phases.map((_, i) => phaseCard(P, i, i === open, pr)).join('')}
  ${P.sixCD && P.sixCD.length ? `<section class="card"><div class="card-h"><h2>After return: maintenance (workbook ${P.sixCD.map((x) => esc(x.code)).join(', ')})</h2></div>${P.sixCD.map((x) => `<p><b>${esc(x.code)} ${esc(x.name)}:</b> ${x.rows.map((r) => `${esc(r.Component)}: ${esc(r['PRIMARY exercise'])}`).join(' · ')}</p>`).join('')}</section>` : ''}
  ${P.prog || P.caution ? `<section class="card">${P.prog ? `<p><b>Progression and options:</b> ${esc(P.prog)}</p>` : ''}${P.caution ? `<p><b>Stop or reassess:</b> ${esc(P.caution)}</p>` : ''}</section>` : ''}`;
  sessionStorage.removeItem('rtp-open');
  bindPlan(body, P);
}
const regionMatch = (pbRegion, wbRegion) => ({ Knee: /Knee/, Ankle: /Ankle/, 'Hip and thigh': /Hip/ }[pbRegion] || /^$/).test(wbRegion || '');
function bindPlan(body, P) {
  const n = P.n, C = cfg(n), T0 = t();
  const redraw = () => { const open = [...body.querySelectorAll('details.rtp-ph')].findIndex((d) => d.open); if (open >= 0) sessionStorage.setItem('rtp-open', open); save(); refresh(); };
  body.querySelectorAll('[data-cfg]').forEach((e) => e.addEventListener('change', () => { C[e.dataset.cfg] = e.dataset.cfg === 'grade' ? +e.value : e.value; if (e.dataset.cfg === 'sport') C.pos = ''; redraw(); }));
  body.querySelectorAll('[data-mod]').forEach((e) => e.addEventListener('change', () => { C.mods = [...body.querySelectorAll('[data-mod]:checked')].map((x) => x.dataset.mod); redraw(); }));
  body.querySelectorAll('[data-comp]').forEach((e) => e.addEventListener('change', () => { C.comps = [...body.querySelectorAll('[data-comp]:checked')].map((x) => +x.dataset.comp); redraw(); }));
  $('#rtp-close', body)?.addEventListener('click', () => { T0['#cases'] = (T0['#cases'] || []).filter((x) => x !== n); T0['#cur'] = T0['#cases'][0] || ''; save(); refresh(); });
  body.querySelectorAll('[data-openwb]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const v = 'WB·' + a.dataset.openwb, cs = T0['#cases'] ||= []; if (!cs.includes(v)) cs.push(v); T0['#cur'] = v; save(); refresh(); }));
  body.addEventListener('change', (e) => {
    const row = e.target.closest('.rtp-item');
    if (row && e.target.type === 'checkbox') { const k = row.dataset.k; T0[k] = e.target.checked; if (e.target.checked && !T0[k + '|d']) T0[k + '|d'] = today(); if (!e.target.checked) delete T0[k]; redraw(); return; }
    const rec = e.target.dataset.rec; if (rec) { const i = +e.target.closest('[data-ph]').dataset.ph, r = (T0[n + '#ph' + i] ||= { tests: [] }); r[rec] = e.target.value; if (rec === 'to' && e.target.value && i < 4) { const nx = (T0[n + '#ph' + (i + 1)] ||= { tests: [] }); if (!nx.from) nx.from = e.target.value; } save(); }
  });
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const row = b.closest('.rtp-item'), a = b.dataset.a;
    if (row && a) {
      const k = row.dataset.k, i = +row.dataset.p, u = (T0[n + '#u'] ||= []);
      if (a === 'more') { const o = row.classList.toggle('acts'); b.setAttribute('aria-expanded', o); return; }
      if (a === 'help') { const h = $('.rtp-help', row); h.hidden = !h.hidden; return; }
      if (a === 'strike') { if (T0[k + '|s']) delete T0[k + '|s']; else { const why = prompt('Reason for striking this item (kept in the report):', 'not relevant for this athlete'); if (why === null) return; T0[k + '|s'] = 'struck: ' + (why || 'no reason given'); } return redraw(); }
      if (a === 'move') { const txt = $('label span', row).textContent.trim(); u.push({ id: uid(), p: i + 1, x: txt, a: true }); T0[k + '|s'] = 'moved to P' + (i + 2); return redraw(); }
      if (a === 'ab') { T0[k + '|m'] = row.dataset.isb === '1' ? 'A' : 'B'; return redraw(); }
      if (a === 'delc') { const id = k.split('#').pop(), j = u.findIndex((m) => m.id === id); if (j >= 0) u.splice(j, 1); return redraw(); }
      if (a === 'edit') { const cur = T0[k + '|e'] || $('label span', row).textContent.trim(); const v = prompt('Edit item text (empty = back to the original):', cur); if (v === null) return; if (v.trim()) T0[k + '|e'] = v.trim(); else delete T0[k + '|e']; return redraw(); }
      if (a === 'note') { const dd = prompt('Date passed (YYYY-MM-DD, empty to clear):', T0[k + '|d'] || today()); if (dd === null) return; if (dd.trim()) T0[k + '|d'] = dd.trim(); else delete T0[k + '|d']; const c = prompt('New note, result or test value (optional):', ''); if (c && c.trim()) (T0[k + '|n'] ||= []).push({ d: today(), c: c.trim() }); return redraw(); }
    }
    if (b.dataset.addbtn != null) { const i = +b.dataset.addbtn, inp = $(`[data-add="${i}"]`, body), v = inp.value.trim(); if (!v) return; (T0[n + '#u'] ||= []).push({ id: uid(), p: i, x: v, a: $(`[data-addto="${i}"]`, body).value === 'A' }); return redraw(); }
    if (b.dataset.carry != null) { const i = +b.dataset.carry, P2 = progress(P).per[i], u = (T0[n + '#u'] ||= []); P2.active.filter((x) => !T0[x.k]).forEach((x) => { u.push({ id: uid(), p: i + 1, x: T0[x.k + '|e'] || x.t, a: true }); T0[x.k + '|s'] = 'moved to P' + (i + 2); }); return redraw(); }
    if (b.dataset.logadd != null) { const box = b.closest('.rtp-rec'), i = +b.closest('[data-ph]').dataset.ph, c = $('[data-logc]', box).value.trim(); if (!c) return; ((T0[n + '#ph' + i] ||= { tests: [] }).log ||= []).push({ d: $('[data-logd]', box).value || today(), c }); return redraw(); }
    if (b.dataset.logdel != null) { const i = +b.closest('[data-ph]').dataset.ph; T0[n + '#ph' + i].log.splice(+b.dataset.logdel, 1); return redraw(); }
  });
}

// ------------------------------------------------------------------ TEST LAB
function testsView(body, P) {
  const n = P.n, M = metrics(), L = latest(n), log = (t()[n + '#tests'] ||= []), TP = rows('Testing_Protocols'), CL = rows('Clearance_Drills');
  const pr = progress(P), ph = P.phases[Math.min(pr.cur, 4)];
  const gateFor = (code) => ph.A.find((x) => x.hook && x.hook.code === code);
  const radar = radarSvg(M.filter((m) => m.unit === '%' && m.code !== 'COD'), L);
  body.innerHTML = `
  <section class="card"><div class="card-h"><h2>Log a test</h2></div>
    <p class="muted">Enter the raw values; the metric is worked out with the workbook's own rule (involved ÷ uninvolved × 100; sprint = baseline ÷ current × 100; change of direction = asymmetry %; pain, swelling, questionnaires and weeks as entered). Badges on the exit criteria then show whether the latest value meets each threshold. Nothing is ticked for you.</p>
    <div class="rtp-form" id="rtp-tf">
      <label>Metric <select id="tf-code">${M.map((m) => `<option value="${m.code}">${m.code} · ${esc(m.name)}</option>`).join('')}</select></label>
      <label>Test <select id="tf-test"></select></label>
      <label>Date <input type="date" id="tf-d" value="${today()}"></label>
      <label><span id="tf-l1">Involved / current</span> <input id="tf-r1" inputmode="decimal"></label>
      <label><span id="tf-l2">Uninvolved / baseline</span> <input id="tf-r2" inputmode="decimal"></label>
      <label>Or final value <input id="tf-man" inputmode="decimal" placeholder="optional"></label>
      <label class="grow">Note <input id="tf-note" placeholder="conditions, equipment, video link"></label>
      <button class="primary small" id="tf-add">Add result</button></div>
    <p class="mini" id="tf-preview"></p>
  </section>
  <div class="rtp-2col">
    <section class="card"><div class="card-h"><h2>Readiness profile</h2></div>${radar}<p class="mini">Latest value of each % metric; the dashed ring is 90%, the outer ring 100%. Gaps show which quality is holding the return back.</p></section>
    <section class="card"><div class="card-h"><h2>Latest against phase ${Math.min(pr.cur, 4) + 1}</h2></div><div class="tbl-wrap"><table class="tt"><thead><tr><th>Metric</th><th>Latest</th><th>Date</th><th>This phase needs</th><th></th></tr></thead><tbody>
      ${M.map((m) => { const e = L[m.code], g = gateFor(m.code), ok = g && e ? (g.hook.dir === '<=' ? e.v <= g.hook.th : e.v >= g.hook.th) : null; return `<tr><td>${esc(m.name)}</td><td><b>${e ? e.v + (m.unit === '%' ? '%' : '') : '—'}</b></td><td class="mini">${e ? esc(e.d) : ''}</td><td>${g ? (g.hook.dir === '<=' ? '≤' : '≥') + g.hook.th : '<span class="mini">—</span>'}</td><td>${ok == null ? '' : ok ? '<span class="pill ok">meets</span>' : '<span class="pill warn">below</span>'}</td></tr>`; }).join('')}
    </tbody></table></div></section></div>
  <section class="card"><div class="card-h"><h2>Results log (${log.length})</h2></div>${trendSvg(log, M)}
    <div class="tbl-wrap"><table class="tt"><thead><tr><th>Date</th><th>Metric</th><th>Test</th><th>Raw</th><th>Value</th><th>Note</th><th></th></tr></thead><tbody>
    ${log.slice().sort((a, b) => (a.d < b.d ? 1 : -1)).map((e) => `<tr><td>${esc(e.d)}</td><td>${esc(e.code)}</td><td>${esc(e.test || '')}</td><td class="mini">${esc([e.r1, e.r2].filter((x) => x !== '' && x != null).join(' / '))}${e.man ? ' (final ' + esc(e.man) + ')' : ''}</td><td><b>${e.v ?? '—'}</b></td><td class="mini">${esc(e.note || '')}</td><td><button class="ghost-btn tiny" data-tdel="${esc(e.id)}">Remove</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted">No results yet.</td></tr>'}
    </tbody></table></div></section>
  <section class="card"><div class="card-h"><h2>Test options (playbook)</h2></div><div class="tbl-wrap"><table class="tt"><thead><tr>${PB.static.tests[0].map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${PB.static.tests.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
  <details class="card"><summary><b>Testing protocols (workbook, ${TP.length})</b></summary><div class="tbl-wrap"><table class="tt"><thead><tr><th>ID</th><th>Test</th><th>Metric</th><th>Protocol</th><th>Scoring</th><th>Threshold</th><th>Phases</th></tr></thead><tbody>${TP.map((r) => `<tr><td>${esc(r.ID)}</td><td><b>${esc(r.Test)}</b><br><span class="mini">${esc(r.Equipment || '')}</span></td><td>${esc(r['Feeds Metric'])}</td><td class="mini">${esc(r['Protocol (step by step)'])}</td><td class="mini">${esc(r['Scoring / Calculation'])}</td><td>${esc(r['Threshold / Norm'])}</td><td class="mini">${esc(r['Phases Used'])}</td></tr>`).join('')}</tbody></table></div></details>
  <details class="card"><summary><b>Clearance drills (workbook, ${CL.length})</b></summary><div class="tbl-wrap"><table class="tt"><thead><tr><th>Region</th><th>Drill or test</th><th>How</th><th>Pass</th><th>Re-test</th><th>Red flag</th><th>Sports</th></tr></thead><tbody>${CL.map((r) => `<tr><td>${esc(r['Region / quality'])}</td><td><b>${esc(r['Clearance drill / test'])}</b></td><td class="mini">${esc(r['How to do it'])}</td><td>${esc(r['Pass criterion'])}</td><td class="mini">${esc(r['When to re-test'])}</td><td class="mini">${esc(r['Red flag'])}</td><td class="mini">${esc(r['Main sports'])}</td></tr>`).join('')}</tbody></table></div></details>`;
  const code = $('#tf-code', body), test = $('#tf-test', body);
  const fillTests = () => { const c = code.value, ts = TP.filter((r) => r['Feeds Metric'] === c); test.innerHTML = ts.map((r) => `<option>${esc(r.ID + ' ' + r.Test)}</option>`).join('') + '<option value="">Other / field test</option>';
    const one = ['PAIN', 'EFF', 'PROM', 'PSY', 'TIME'].includes(c); $('#tf-l1', body).textContent = one ? 'Value' : c === 'SPR' ? 'Current time (s)' : c === 'COD' ? 'Left time (s)' : 'Involved / current'; $('#tf-l2', body).textContent = one ? '(not used)' : c === 'SPR' ? 'Baseline time (s)' : c === 'COD' ? 'Right time (s)' : 'Uninvolved / baseline'; $('#tf-r2', body).disabled = one; prev(); };
  const prev = () => { const v = metricValue(code.value, $('#tf-r1', body).value, $('#tf-r2', body).value, $('#tf-man', body).value); $('#tf-preview', body).textContent = v == null ? '' : `Metric value: ${v}${metrics().find((m) => m.code === code.value)?.unit === '%' ? '%' : ''}`; };
  code.addEventListener('change', fillTests); ['#tf-r1', '#tf-r2', '#tf-man'].forEach((s) => $(s, body).addEventListener('input', prev)); fillTests();
  $('#tf-add', body).addEventListener('click', () => { const e = { id: uid(), d: $('#tf-d', body).value || today(), code: code.value, test: test.value, r1: $('#tf-r1', body).value, r2: $('#tf-r2', body).value, man: $('#tf-man', body).value, note: $('#tf-note', body).value }; e.v = metricValue(e.code, e.r1, e.r2, e.man); if (e.v == null) { $('#tf-preview', body).textContent = 'Enter the values the metric needs.'; return; } log.push(e); save(); refresh(); });
  body.querySelectorAll('[data-tdel]').forEach((b) => b.addEventListener('click', () => { const j = log.findIndex((x) => x.id === b.dataset.tdel); if (j >= 0) log.splice(j, 1); save(); refresh(); }));
}
function radarSvg(ms, L) {
  const W = 320, c = W / 2, r = 120, k = ms.length, pt = (i, v) => { const a = -Math.PI / 2 + (i / k) * 2 * Math.PI, rr = r * Math.min(1.1, Math.max(0, v / 100)); return [c + rr * Math.cos(a), c + rr * Math.sin(a)]; };
  const ring = (v, dash) => `<polygon points="${ms.map((_, i) => pt(i, v).join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-opacity="${dash ? 0.5 : 0.25}" ${dash ? 'stroke-dasharray="4 3"' : ''}/>`;
  const vals = ms.map((m) => L[m.code]?.v ?? 0), has = vals.some((v) => v > 0);
  return `<svg viewBox="0 0 ${W} ${W}" class="rtp-radar" role="img" aria-label="Readiness profile">${ring(100)}${ring(90, true)}${ring(50)}
    ${ms.map((m, i) => { const [x, y] = pt(i, 112); return `<line x1="${c}" y1="${c}" x2="${pt(i, 100)[0]}" y2="${pt(i, 100)[1]}" stroke="currentColor" stroke-opacity=".15"/><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="11" fill="currentColor">${m.code}</text>`; }).join('')}
    ${has ? `<polygon points="${vals.map((v, i) => pt(i, v).join(',')).join(' ')}" fill="var(--accent)" fill-opacity=".25" stroke="var(--accent)" stroke-width="2"/>${vals.map((v, i) => (v ? `<circle cx="${pt(i, v)[0]}" cy="${pt(i, v)[1]}" r="3" fill="var(--accent)"><title>${ms[i].name}: ${v}%</title></circle>` : '')).join('')}` : `<text x="${c}" y="${c}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".7">Log tests to fill the profile</text>`}</svg>`;
}
// chart width follows the space available (phones get a narrower viewBox and larger labels, so text stays readable)
const CW = () => Math.round(Math.min(760, Math.max(360, (document.querySelector('#rtp-body')?.clientWidth || 760) - 40)));
const FS = () => (CW() < 600 ? 13 : 10);
function trendSvg(log, M) {
  const pct = log.filter((e) => e.v != null && M.find((m) => m.code === e.code)?.unit === '%' && e.code !== 'COD');
  if (pct.length < 2) return '';
  const ds = [...new Set(pct.map((e) => e.d))].sort(), W = CW(), H = 200, x = (d) => 40 + (ds.length === 1 ? 0 : (ds.indexOf(d) / (ds.length - 1)) * (W - 60)), lo = Math.min(50, ...pct.map((e) => e.v)), hi = Math.max(110, ...pct.map((e) => e.v)), y = (v) => H - 24 - ((v - lo) / (hi - lo)) * (H - 40);
  const codes = [...new Set(pct.map((e) => e.code))], col = ['#6fd3ff', '#b49bff', '#64e6a8', '#ffc067', '#ff8fa3', '#7cf0e0', '#f5e663', '#9fb6ff', '#ffa36b', '#d39bff', '#8ee07a', '#ff6bb5'];
  return `<svg viewBox="0 0 ${W} ${H}" class="rtp-trend" role="img" aria-label="Test trend"><line x1="40" x2="${W - 20}" y1="${y(90)}" y2="${y(90)}" stroke="currentColor" stroke-dasharray="4 3" stroke-opacity=".5"/><text x="4" y="${y(90) + 4}" font-size="${FS()}" fill="currentColor">90%</text><line x1="40" x2="${W - 20}" y1="${y(100)}" y2="${y(100)}" stroke="currentColor" stroke-opacity=".2"/><text x="4" y="${y(100) + 4}" font-size="${FS()}" fill="currentColor">100%</text>
    ${codes.map((c, j) => { const es = pct.filter((e) => e.code === c).sort((a, b) => (a.d < b.d ? -1 : 1)); return `<polyline class="s" style="--c:${col[j % col.length]}" fill="none" stroke="${col[j % col.length]}" stroke-width="2" points="${es.map((e) => `${x(e.d)},${y(e.v)}`).join(' ')}"/>${es.map((e) => `<circle class="s" style="--c:${col[j % col.length]}" cx="${x(e.d)}" cy="${y(e.v)}" r="3" fill="${col[j % col.length]}"><title>${c} ${e.v}% on ${e.d}</title></circle>`).join('')}<text x="${x(es[es.length - 1].d) + 6}" y="${y(es[es.length - 1].v)}" font-size="${FS()}" class="s" style="--c:${col[j % col.length]}" fill="${col[j % col.length]}">${c}</text>`; }).join('')}
    ${ds.map((d) => `<text x="${x(d)}" y="${H - 6}" font-size="${FS() - 1}" text-anchor="middle" fill="currentColor" opacity=".7">${d.slice(5)}</text>`).join('')}</svg>`;
}

// ------------------------------------------------------------------ LOAD & MINUTES
function loadView(body, P) {
  const n = P.n, C = cfg(n), W = (t()[n + '#load'] ||= []), G = (t()[n + '#games'] ||= []);
  const base = +C.base.load || 0, wk = W.slice().sort((a, b) => (a.d < b.d ? -1 : 1));
  const chart = wk.length ? (() => { const Wd = CW(), H = 180, mx = Math.max(base * 1.3, ...wk.map((e) => e.au)), bw = Math.min(46, (Wd - 60) / wk.length - 6); return `<svg viewBox="0 0 ${Wd} ${H}" class="rtp-trend">${base ? `<line x1="40" x2="${Wd - 10}" y1="${H - 20 - (base / mx) * (H - 40)}" y2="${H - 20 - (base / mx) * (H - 40)}" stroke="var(--ok)" stroke-dasharray="5 3"/><text x="42" y="${H - 24 - (base / mx) * (H - 40)}" font-size="${FS()}" fill="currentColor">pre-injury ${base} AU</text>` : ''}${wk.map((e, i) => { const h = (e.au / mx) * (H - 40), xx = 46 + i * (bw + 6); return `<rect x="${xx}" y="${H - 20 - h}" width="${bw}" height="${h}" rx="3" fill="var(--accent)" fill-opacity=".7"><title>${e.d}: ${e.au} AU${base ? ` (${Math.round(e.au / base * 100)}%)` : ''}</title></rect><text x="${xx + bw / 2}" y="${H - 6}" font-size="${FS() - 1}" text-anchor="middle" fill="currentColor">${e.d.slice(5)}</text>${base ? `<text x="${xx + bw / 2}" y="${H - 24 - h}" font-size="${FS() - 1}" text-anchor="middle" fill="currentColor">${Math.round(e.au / base * 100)}%</text>` : ''}`; }).join('')}</svg>`; })() : '';
  const atBase = base ? wk.slice(-4).filter((e) => e.au >= base).length : 0;
  body.innerHTML = `
  <section class="card"><div class="card-h"><h2>Weekly load</h2></div>
    <p class="muted">Session RPE × minutes summed per week (arbitrary units), with jump count and high-speed running if you track them. Playbook phase 5: weekly load matches pre-injury for 2–4 weeks.</p>
    <div class="rtp-form"><label>Pre-injury weekly load (AU) <input id="ld-base" inputmode="decimal" value="${esc(C.base.load || '')}"></label><label>Pre-injury jumps / week <input id="ld-bj" inputmode="decimal" value="${esc(C.base.jumps || '')}"></label><label>Pre-injury high-speed m / week <input id="ld-bh" inputmode="decimal" value="${esc(C.base.hsr || '')}"></label></div>
    <div class="rtp-form"><label>Week starting <input type="date" id="ld-d" value="${today()}"></label><label>Load (AU) <input id="ld-au" inputmode="decimal" placeholder="sum of sRPE × min"></label><label>Jumps <input id="ld-j" inputmode="decimal"></label><label>High-speed m <input id="ld-h" inputmode="decimal"></label><label>Pain after (0–10) <input id="ld-p" inputmode="decimal"></label><label class="grow">Note <input id="ld-n"></label><button class="primary small" id="ld-add">Add week</button></div>
    ${chart}${base ? `<p><b>${atBase}</b> of the last ${Math.min(4, wk.length)} logged weeks at or above pre-injury load.</p>` : '<p class="mini">Set the pre-injury load to see each week as a percentage.</p>'}
    <div class="tbl-wrap"><table class="tt"><thead><tr><th>Week</th><th>Load</th><th>% pre-injury</th><th>Jumps</th><th>High-speed m</th><th>Pain after</th><th>Note</th><th></th></tr></thead><tbody>${wk.slice().reverse().map((e) => `<tr><td>${esc(e.d)}</td><td>${e.au}</td><td>${base ? Math.round(e.au / base * 100) + '%' : '—'}</td><td>${esc(e.j ?? '')}${C.base.jumps && e.j ? ` <span class="mini">(${Math.round(e.j / C.base.jumps * 100)}%)</span>` : ''}</td><td>${esc(e.h ?? '')}${C.base.hsr && e.h ? ` <span class="mini">(${Math.round(e.h / C.base.hsr * 100)}%)</span>` : ''}</td><td>${esc(e.p ?? '')}</td><td class="mini">${esc(e.n || '')}</td><td><button class="ghost-btn tiny" data-wdel="${esc(e.id)}">Remove</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">No weeks yet.</td></tr>'}</tbody></table></div></section>
  <section class="card"><div class="card-h"><h2>Match minutes</h2></div><p class="muted">Playbook phase 5 goal: minutes build, for example 10–15, then 20–25, then full. Log each game.</p>
    <div class="rtp-form"><label>Date <input type="date" id="gm-d" value="${today()}"></label><label>Minutes <input id="gm-m" inputmode="decimal"></label><label>Full game minutes <input id="gm-f" inputmode="decimal" value="${esc(C.base.full || '')}"></label><label>Response next day <select id="gm-r"><option>No flare</option><option>Mild, settled in 24 h</option><option>Flare, reduce</option></select></label><label class="grow">Note <input id="gm-n" placeholder="role, stats reviewed with coach"></label><button class="primary small" id="gm-add">Add game</button></div>
    <div class="rtp-ladder">${G.slice().sort((a, b) => (a.d < b.d ? -1 : 1)).map((g) => { const f = +g.f || +C.base.full || 0, p = f ? Math.min(100, Math.round(g.m / f * 100)) : 0; return `<div class="rtp-game ${/Flare/.test(g.r) ? 'bad' : ''}"><span>${esc(g.d)}</span><i style="width:${p}%"></i><b>${g.m} min${f ? ` (${p}%)` : ''}</b><em>${esc(g.r)}</em> <button class="ghost-btn tiny" data-gdel="${esc(g.id)}">×</button></div>`; }).join('') || '<p class="muted">No games yet.</p>'}</div></section>`;
  const num = (s) => { const v = $(s, body).value; return v === '' ? null : +v; };
  ['#ld-base', '#ld-bj', '#ld-bh'].forEach((s, i) => $(s, body).addEventListener('change', (e) => { C.base[['load', 'jumps', 'hsr'][i]] = e.target.value; save(); refresh(); }));
  $('#ld-add', body).addEventListener('click', () => { const au = num('#ld-au'); if (au == null) return; W.push({ id: uid(), d: $('#ld-d', body).value || today(), au, j: num('#ld-j'), h: num('#ld-h'), p: num('#ld-p'), n: $('#ld-n', body).value }); save(); refresh(); });
  $('#gm-add', body).addEventListener('click', () => { const m = num('#gm-m'); if (m == null) return; if ($('#gm-f', body).value) C.base.full = $('#gm-f', body).value; G.push({ id: uid(), d: $('#gm-d', body).value || today(), m, f: $('#gm-f', body).value, r: $('#gm-r', body).value, n: $('#gm-n', body).value }); save(); refresh(); });
  body.querySelectorAll('[data-wdel]').forEach((b) => b.addEventListener('click', () => { const j = W.findIndex((x) => x.id === b.dataset.wdel); W.splice(j, 1); save(); refresh(); }));
  body.querySelectorAll('[data-gdel]').forEach((b) => b.addEventListener('click', () => { const j = G.findIndex((x) => x.id === b.dataset.gdel); G.splice(j, 1); save(); refresh(); }));
}

// ------------------------------------------------------------------ WEEK PLAN (playbook keys: <n>#ends<g>, <n>#wk<g>-<w>-<i>)
function weeksView(body, P) {
  const n = P.n, C = cfg(n), g = +C.grade || 0, key = n + '#ends' + g, ends = t()[key] || P.weeks, start = C.surgery || C.injury;
  if (n === 'Hamstring strain' && g === 3) { body.innerHTML = '<section class="card"><p>Complete tear: set the timeline with the surgeon.</p></section>'; return; }
  const total = ends[4], nowW = start ? Math.floor(days(start, today()) / 7) + 1 : null, tgtW = start && C.target ? Math.floor(days(start, C.target) / 7) + 1 : null, Wd = CW(), sx = (w) => 20 + ((w - 1) / Math.max(total, nowW || 0, tgtW || 0, 1)) * (Wd - 40);
  const recs = P.phases.map((_, i) => t()[n + '#ph' + i] || {});
  const gantt = `<svg viewBox="0 0 ${Wd} 150" class="rtp-gantt" role="img" aria-label="Phase timeline">${ends.map((e, i) => { const s = i ? ends[i - 1] + 1 : 1; return `<rect x="${sx(s)}" y="${14 + i * 22}" width="${Math.max(6, sx(e + 1) - sx(s))}" height="16" rx="4" class="gb" style="--c:${PCOL[i]}" fill="${PCOL[i]}" fill-opacity=".75"><title>Phase ${i + 1}: week ${s}–${e}</title></rect>${(() => { const lb = `P${i + 1} · wk ${s}–${e}`, bw = Math.max(6, sx(e + 1) - sx(s)), lw = lb.length * FS() * 0.58, fit = lw + 8 <= bw, after = sx(s) + bw + 4 + lw <= Wd, lx = fit ? sx(s) + 4 : after ? sx(s) + bw + 4 : sx(s) - 4; return `<text x="${lx}" text-anchor="${fit || after ? 'start' : 'end'}" y="${26 + i * 22}" font-size="${FS()}" fill="${fit ? '#0b1020' : 'currentColor'}">${lb}</text>`; })()}${start && recs[i].from ? (() => { const a = Math.floor(days(start, recs[i].from) / 7) + 1, b = recs[i].cleared ? Math.floor(days(start, recs[i].cleared) / 7) + 1 : nowW; return `<line x1="${sx(a)}" x2="${sx((b || a) + 1)}" y1="${32 + i * 22}" y2="${32 + i * 22}" stroke="currentColor" stroke-width="3"><title>Actual: from ${recs[i].from}${recs[i].cleared ? ' cleared ' + recs[i].cleared : ''}</title></line>`; })() : ''}`; }).join('')}
    ${nowW ? `<line x1="${sx(nowW)}" x2="${sx(nowW)}" y1="6" y2="128" stroke="var(--accent)" stroke-width="2"/><text x="${sx(nowW) + 3}" y="140" font-size="${FS()}" fill="currentColor">today, wk ${nowW}</text>` : ''}${tgtW ? `<line x1="${sx(tgtW)}" x2="${sx(tgtW)}" y1="6" y2="128" stroke="var(--warn)" stroke-dasharray="4 3"/><text x="${sx(tgtW) + 3}" y="12" font-size="${FS()}" fill="currentColor">target wk ${tgtW}</text>` : ''}</svg>`;
  body.innerHTML = `<section class="card"><div class="card-h"><h2>Week-by-week plan</h2><button class="ghost-btn" id="wk-reset">Reset weeks to suggested</button></div>
    <p class="muted">Suggested starting split for this condition${P.grade ? ' and grade' : ''} (${esc(P.source === 'Playbook' ? 'playbook week table' : 'workbook phase days')}). Change the end week of any phase and add your own plan per week. Weeks never override exit criteria.${start ? ` Week 1 starts on ${esc(start)}.` : ' Set the injury or surgery date on Program to place today on the plan.'} The thin line under each bar is the actual phase from its phase record.</p>${gantt}
    ${ends.map((e, i) => { const s = Math.min(i ? ends[i - 1] + 1 : 1, e); return `<details class="rtp-wk" ${nowW >= s && nowW <= e ? 'open' : ''} style="--c:${PCOL[i]}"><summary><b>Phase ${i + 1}</b> weeks ${s}–${e}${start ? ` <span class="mini">(${addDays(start, (s - 1) * 7)} to ${addDays(start, e * 7 - 1)})</span>` : ''}</summary><label>End week <input type="number" min="1" max="104" data-end="${i}" value="${e}"></label>
      ${Array.from({ length: e - s + 1 }, (_, j) => { const w = s + j, k = `${n}#wk${g}-${w}-${i}`; return `<label class="rtp-wkrow ${w === nowW ? 'now' : ''}">Week ${w} <input data-wk="${esc(k)}" value="${esc(t()[k] || '')}" placeholder="Week ${w} plan: load, drills, tests"></label>`; }).join('')}</details>`; }).join('')}</section>`;
  body.querySelectorAll('[data-end]').forEach((inp) => inp.addEventListener('change', () => { const i = +inp.dataset.end, cur = (t()[key] || ends).slice(); cur[i] = Math.min(104, Math.max(i ? cur[i - 1] : 1, Math.round(+inp.value || cur[i]))); for (let j = i + 1; j < 5; j++) if (cur[j] < cur[j - 1]) cur[j] = cur[j - 1]; t()[key] = cur; save(); refresh(); }));
  body.querySelectorAll('[data-wk]').forEach((inp) => inp.addEventListener('change', () => { if (inp.value.trim()) t()[inp.dataset.wk] = inp.value; else delete t()[inp.dataset.wk]; save(); }));
  $('#wk-reset', body).addEventListener('click', () => { delete t()[key]; save(); refresh(); });
}

// ------------------------------------------------------------------ DECISION & SIGN-OFF
function decisionView(body, P) {
  const n = P.n, D = (t()[n + '#dec'] ||= {}), SO = (t()[n + '#so'] ||= {}), pr = progress(P), L = latest(n), C = cfg(n);
  const auto = Object.entries(L).map(([c, e]) => `${c} ${e.v} (${e.d})`).join(' · ') || 'no tests logged';
  const ret = SO.sport?.d || SO.part?.d;
  const field = (k, label, ph) => `<label class="grow">${label}<textarea data-dec="${k}" placeholder="${esc(ph)}">${esc(D[k] || '')}</textarea></label>`;
  const sign = (k, label) => `<div class="rtp-sign ${SO[k]?.d ? 'ok' : ''}"><b>${label}</b><label>By <input data-so="${k}.by" value="${esc(SO[k]?.by || '')}" placeholder="name"></label><label>Role <select data-so="${k}.role">${['', 'Athlete', 'Team doctor', 'Surgeon', 'Physiotherapist', 'S&C coach', 'Head coach', 'Psychologist', 'Parent or guardian'].map((r) => `<option ${SO[k]?.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label><label>Date <input type="date" data-so="${k}.d" value="${esc(SO[k]?.d || '')}"></label><label class="grow">Conditions <input data-so="${k}.c" value="${esc(SO[k]?.c || '')}" placeholder="e.g. minutes cap, brace, review date"></label></div>`;
  body.innerHTML = `<section class="card"><div class="card-h"><h2>Decision at phase 5</h2></div><p>${esc(PB.static.decision)}</p>
    <p class="mini">Criteria: <b>${pr.met}/${pr.tot}</b> met; ${pr.cur > 4 ? 'all five phases cleared' : `working in phase ${pr.cur + 1}`}. Latest tests: ${esc(auto)}.</p>
    ${pr.cur <= 4 ? `<p class="rtp-warn">Not every exit criterion is met. A return now is a decision against the criteria; if it is made, record the accepted risk and the reason below (playbook: in-season pressure keeps the criteria, restricts minutes and reviews after each exposure).</p>` : ''}
    <div class="rtp-form">${field('health', 'Health risk (tissue health, symptoms, test results)', 'What do the tissue, symptoms and tests say?')}${field('activity', 'Activity risk (sport, position, level, protection)', `${C.sport}${C.pos ? ', ' + C.pos : ''}, ${C.level}`)}${field('tolerance', 'Risk tolerance (timing, game importance, pressures, consequences of re-injury)', 'Who accepts what risk, and why?')}</div>
    <div class="rtp-form">${field('psych', 'Psychological readiness', 'confidence score, fear of re-injury, athlete\'s own view')}${field('consent', 'Informed consent to residual risk', 'what was explained, to whom, how recorded (check local rules)')}${field('against', 'If returning against criteria: reason and accepted risk', 'leave empty if all criteria are met')}</div></section>
  <section class="card"><div class="card-h"><h2>Three sign-offs</h2></div><p class="muted">Return to participation, return to sport and return to performance are separate sign-offs (playbook, Bern 2016).</p>
    ${sign('part', 'Return to participation')}${sign('sport', 'Return to sport')}${sign('perf', 'Return to performance')}</section>
  <section class="card"><div class="card-h"><h2>After return</h2></div><p>Retest 4–8 weeks after return and keep 2 maintenance sessions a week (playbook).</p>
    ${ret ? `<p>Return date ${esc(ret)} → retest window <b>${addDays(ret, 28)}</b> to <b>${addDays(ret, 56)}</b> ${days(today(), addDays(ret, 28)) <= 0 && days(today(), addDays(ret, 56)) >= 0 ? '<span class="pill warn">due now</span>' : ''}</p>` : '<p class="mini">Sign off a return to see the retest window.</p>'}
    <label class="grow">Maintenance plan <textarea data-dec="maint" placeholder="2 sessions a week: strength and power, prevention warm-up every session">${esc(D.maint || '')}</textarea></label></section>`;
  body.querySelectorAll('[data-dec]').forEach((e) => e.addEventListener('change', () => { D[e.dataset.dec] = e.value; save(); }));
  body.querySelectorAll('[data-so]').forEach((e) => e.addEventListener('change', () => { const [k, f] = e.dataset.so.split('.'); (SO[k] ||= {})[f] = e.value; save(); if (f === 'd') refresh(); }));
}

// ------------------------------------------------------------------ REPORT & BACKUP
async function reportHtml(P) {
  const n = P.n, C = cfg(n), pr = progress(P), T0 = t(), st = (k) => (T0[k + '|s'] ? '☒' : T0[k] ? '☑' : '☐');
  const it = (x) => `<li>${st(x.k)} ${esc(T0[x.k + '|e'] || x.t)}${T0[x.k + '|d'] ? ` <i>passed ${esc(T0[x.k + '|d'])}</i>` : ''}${T0[x.k + '|s'] ? ` <i>(${esc(T0[x.k + '|s'])})</i>` : ''}${(T0[x.k + '|n'] || []).map((z) => `<br><small>${esc(z.d)}: ${esc(z.c)}</small>`).join('')}</li>`;
  const ph = P.phases.map((p, i) => { const r = T0[n + '#ph' + i] || {}, s = pr.per[i]; return `<h2>${esc(p.title)} (${s.met.length}/${s.active.length})</h2><p><b>Dates:</b> ${esc(r.from || 'not set')} to ${esc(r.to || 'not set')} · <b>Cleared:</b> ${esc(r.cleared || 'not cleared')}</p>${r.desc ? `<p>${esc(r.desc)}</p>` : ''}<h3>A · Exit criteria</h3><ul>${s.all.map(it).join('')}</ul>${p.B.length ? `<h3>B · Execution</h3><ul>${p.B.map(it).join('')}</ul>` : ''}${(r.log || []).length ? `<h3>Log</h3><ul>${r.log.map((e) => `<li>${esc(e.d)}: ${esc(e.c)}</li>`).join('')}</ul>` : ''}${r.com ? `<p><b>Comments:</b> ${esc(r.com)}</p>` : ''}`; }).join('');
  const tests = (T0[n + '#tests'] || []).slice().sort((a, b) => (a.d < b.d ? -1 : 1)), D = T0[n + '#dec'] || {}, SO = T0[n + '#so'] || {};
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(A.name || 'Athlete')} · ${esc(P.name)}</title><style>body{font:13px/1.5 system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#111}h1{font-size:22px;margin:0}h2{font-size:16px;border-bottom:2px solid #ccc;margin-top:22px}h3{font-size:13px;margin:10px 0 4px}ul{padding-left:18px;margin:4px 0}li{margin:2px 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4px 6px;text-align:left;font-size:12px}small,i{color:#555}.note{border:1px solid #c80;padding:8px;background:#fff8e6}</style>
  <h1>${esc(A.name || 'Unnamed athlete')} · ${esc(P.name)}</h1><p>${esc(P.source)} protocol${P.grade ? ' · ' + esc(P.grade[0]) : ''} · ${esc(C.sport)}${C.pos ? ' (' + esc(C.pos) + ')' : ''} · ${esc(C.level)}${C.side ? ' · ' + esc(C.side) : ''}<br>Injury ${esc(C.injury || '—')} · Surgery ${esc(C.surgery || '—')} · Target ${esc(C.target || '—')} · Report ${today()}<br>Modifiers: ${esc((C.mods || []).join(', ') || 'none')} · Complications: ${esc((C.comps || []).map((i) => PB.C[i]?.[0]).filter(Boolean).join(', ') || 'none')}<br><b>Status:</b> ${pr.met}/${pr.tot} criteria met, ${pr.cur > 4 ? 'all phases cleared' : 'working in phase ' + (pr.cur + 1)}</p>
  <p class="note">${esc(NOTE)}</p>${ph}
  <h2>Tests</h2>${tests.length ? `<table><tr><th>Date</th><th>Metric</th><th>Test</th><th>Raw</th><th>Value</th><th>Note</th></tr>${tests.map((e) => `<tr><td>${esc(e.d)}</td><td>${esc(e.code)}</td><td>${esc(e.test || '')}</td><td>${esc([e.r1, e.r2].filter(Boolean).join(' / '))}</td><td>${e.v ?? ''}</td><td>${esc(e.note || '')}</td></tr>`).join('')}</table>` : '<p>None logged.</p>'}
  <h2>Decision</h2>${['health', 'activity', 'tolerance', 'psych', 'consent', 'against', 'maint'].filter((k) => D[k]).map((k) => `<p><b>${k}:</b> ${esc(D[k])}</p>`).join('') || '<p>Not recorded.</p>'}
  <h2>Sign-offs</h2><table><tr><th>Stage</th><th>By</th><th>Role</th><th>Date</th><th>Conditions</th></tr>${[['part', 'Return to participation'], ['sport', 'Return to sport'], ['perf', 'Return to performance']].map(([k, l]) => `<tr><td>${l}</td><td>${esc(SO[k]?.by || '')}</td><td>${esc(SO[k]?.role || '')}</td><td>${esc(SO[k]?.d || '')}</td><td>${esc(SO[k]?.c || '')}</td></tr>`).join('')}</table>
  <p><small>Training 4D · Return to performance. Protocol source: ${esc(P.source === 'Playbook' ? 'the owner\'s Return to performance playbook' : 'the Training System workbook pathway')}. ${esc(P.evidence)}</small></p></html>`;
}
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function reportView(body, P) {
  const nm = (A.name || 'player').replace(/[\\/:*?"<>|]+/g, '-');
  body.innerHTML = `<section class="card"><div class="card-h"><h2>Report</h2></div>${P ? `<p class="muted">The whole case: every phase with ticks, dates, notes and struck items, tests, the decision and sign-offs. The player name, ticks and notes appear in downloaded files.</p>
      <div class="bar"><button class="primary small" id="rp-print">Open printable report (save as PDF)</button><button class="ghost-btn" id="rp-html">Download HTML</button><button class="ghost-btn" id="rp-doc">Download Word (.doc)</button></div>` : '<p class="muted">Open a condition to make a report.</p>'}</section>
    <section class="card"><div class="card-h"><h2>Backup</h2></div><p class="muted">Data is saved in this browser. Clearing browser data erases it, so back up regularly. The backup holds every athlete; backups from the stand-alone playbook restore here too (same format).</p>
      <div class="bar"><button class="ghost-btn" id="bk-save">Back up all athletes</button><label class="ghost-btn">Restore from file <input type="file" id="bk-load" accept=".json,application/json" hidden></label></div><p class="mini" id="bk-msg"></p></section>`;
  if (P) {
    $('#rp-print', body).addEventListener('click', async () => { const w = window.open('', '_blank'); if (!w) return; w.document.write(await reportHtml(P)); w.document.close(); setTimeout(() => w.print(), 400); });
    $('#rp-html', body).addEventListener('click', async () => download(`${nm}-${P.name}.html`.replace(/[\\/:*?"<>|·]+/g, '-'), await reportHtml(P), 'text/html'));
    $('#rp-doc', body).addEventListener('click', async () => download(`${nm}-${P.name}.doc`.replace(/[\\/:*?"<>|·]+/g, '-'), await reportHtml(P), 'application/msword'));
  }
  $('#bk-save', body).addEventListener('click', () => { download(`rtp-athletes-backup-${today()}.json`, JSON.stringify(R), 'application/json'); $('#bk-msg', body).textContent = 'Backup downloaded.'; });
  $('#bk-load', body).addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); if (!j || typeof j.list !== 'object') throw new Error('not a backup'); let k = 0; for (const id in j.list) { const a = j.list[id]; if (a && typeof a.t === 'object' && typeof a.name === 'string') { R.list[id] = { name: a.name, t: a.t }; if (!a.t['#cases'] && a.t['#meta']?.c) { a.t['#cases'] = [a.t['#meta'].c]; a.t['#cur'] = a.t['#meta'].c; } k++; } } if (R.list[j.cur]) R.cur = j.cur; save(); $('#bk-msg', body).textContent = `Restored ${k} athlete${k === 1 ? '' : 's'}.`; setTimeout(refresh, 600); } catch (err) { $('#bk-msg', body).textContent = 'Could not read that file: ' + err.message; } });
}

// ------------------------------------------------------------------ DOSSIER: everything for one condition on one page
// Rendered once from data already in memory (playbook, workbook tables, injuries.json, evidence.json); no per-section
// fetches or re-renders. Read-only: ticks show the athlete's current state; changes are made in Program.
function scorePanel(e) {
  if (!e) return '<p class="muted">No evidence record for this condition yet.</p>';
  const SR = EV.score_rule || {}, mx = SR.parts_max || { guidance: 40, reviews: 30, trials: 20, currency: 10 };
  const parts = [['guidance', 'Guidelines & consensus', e.counts.guidance], ['reviews', 'Systematic reviews & meta-analyses', e.counts.reviews], ['trials', 'Randomised trials', e.counts.rcts], ['currency', 'Currency', e.newest ? 'newest ' + e.newest : '—']];
  return `<div class="rtp-ev" style="--c:${bandCol(e.score)}"><div class="rtp-ev-dial" role="img" aria-label="Evidence base ${e.score} of 100"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" stroke-opacity=".15" stroke-width="12"/><circle class="arc" cx="60" cy="60" r="50" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(e.score / 100 * 314.16).toFixed(1)} 314.16" transform="rotate(-90 60 60)"/></svg><b>${e.score}</b><span>${esc(e.band)}</span></div>
    <div class="rtp-ev-parts">${parts.map(([k, l, n]) => `<div class="rtp-ev-part"><span>${l} <em class="mini">${typeof n === 'number' ? n.toLocaleString() + ' in PubMed' : esc(n)}</em></span><i><s style="width:${Math.round((e.parts[k] || 0) / mx[k] * 100)}%"></s></i><b>${e.parts[k] ?? 0}<small>/${mx[k]}</small></b></div>`).join('')}
      <p class="mini">${(e.counts.all || 0).toLocaleString()} rehabilitation / return-to-sport records in all · <a href="${esc(e.pubmed)}" target="_blank" rel="noopener">run the exact search in PubMed ↗</a> · built ${esc(EV.built || '')}</p></div></div>
    <details class="rtp-ev-how"><summary>How this score is made</summary><p class="mini">${esc(SR.what || '')}</p><p class="mini"><b>Formula:</b> ${esc(SR.formula || '')}. <b>Bands:</b> ${(SR.bands || []).map(([v, l]) => `${esc(l)} ≥ ${v}`).join(' · ')}.</p><p class="mini">${esc(EV.note || '')}</p><p class="mini"><b>Search:</b> <code>${esc(e.query)}</code></p></details>`;
}
function citeRow(x) {
  const au = (x.authors || '').split(',').map((s) => s.trim()).filter(Boolean), auS = au.slice(0, 3).join(', ') + (au.length > 3 ? ' et al.' : '');
  const types = (x.types || []).filter((y) => !/^(Journal Article|research-article|review-article|Review)$/i.test(y));
  return `<li class="rtp-cite"><a class="t" href="https://pubmed.ncbi.nlm.nih.gov/${esc(x.pmid)}/" target="_blank" rel="noopener">${esc(x.title)}</a>
    <span class="mini">${esc(auS)} · <i>${esc(x.journal || '')}</i> ${esc(x.year || '')}</span>
    <span class="rtp-cite-tags">${types.map((y) => `<em class="pill">${esc(y)}</em>`).join('')}${x.licence ? `<em class="pill ok">${esc(x.licence)}</em>` : '<em class="pill">licence not open · citation only</em>'}${x.free && !x.licence ? '<em class="pill">free to read</em>' : ''}
      <a href="https://pubmed.ncbi.nlm.nih.gov/${esc(x.pmid)}/" target="_blank" rel="noopener">PubMed</a>${x.doi ? `<a href="https://doi.org/${esc(x.doi)}" target="_blank" rel="noopener">DOI</a>` : ''}${x.pmcid ? `<a href="https://pmc.ncbi.nlm.nih.gov/articles/${esc(x.pmcid)}/" target="_blank" rel="noopener">Full text (PMC)</a>` : ''}</span>
    ${x.quote ? `<blockquote class="rtp-quote">${esc(x.quote)}<cite>Authors' conclusion, verbatim from the abstract · ${esc(x.licence)}</cite></blockquote>` : ''}</li>`;
}
function dossierPhase(P, i) {
  const ph = P.phases[i], T0 = t(), all = phaseAll(P, i), A1 = all.filter((x) => !isB(x, x.dB)), B1 = all.filter((x) => isB(x, x.dB));
  const mark = (x) => (isStruck(x.k) ? '<i class="st s">struck</i>' : T0[x.k] ? '<i class="st ok">✓</i>' : '<i class="st">○</i>');
  const li = (x, b) => { const [m, tag] = splitTag(T0[x.k + '|e'] || x.t); return `<li class="${isStruck(x.k) ? 'struck' : ''}">${mark(x)} ${b && x.f ? `<b>${esc(x.f)}:</b> ` : ''}${esc(m)}${tag ? ` <em class="rtp-tag">${esc(tag)}</em>` : !b && !x.custom && P.source === 'Playbook' ? ' <em class="rtp-tag draft">draft</em>' : ''}${x.custom ? ' <em class="rtp-tag own">own item</em>' : ''}${T0[x.k + '|d'] ? ` <span class="mini">passed ${esc(T0[x.k + '|d'])}</span>` : ''}</li>`; };
  const tagged = A1.filter((x) => splitTag(x.t)[1]).length;
  const s = i ? P.weeks[i - 1] + 1 : 1, e = P.weeks[i];
  return `<section class="card rtp-dph" style="--c:${PCOL[i]}"><div class="card-h"><h3>${esc(ph.title)}</h3><span class="mini">suggested weeks ${s}–${e} · ${tagged}/${A1.length} exit criteria carry a source tag</span></div>
    <p class="muted">${esc(ph.goal)}</p><p class="rtp-mp"><b>Management principles:</b> ${esc(ph.mp)}</p>
    <div class="rtp-2col"><div><h4>A · Exit criteria (all must be met)</h4><ul class="rtp-dl2">${A1.map((x) => li(x, false)).join('')}</ul></div>
    <div>${B1.length ? `<h4>B · Execution checklist${ph.generalB ? ' <span class="mini">(general template)</span>' : ''}</h4><ul class="rtp-dl2">${B1.map((x) => li(x, true)).join('')}</ul>` : ''}${sportBlock(P, i) ? `<h4>Sport protocol in this phase</h4>${sportBlock(P, i)}` : ''}</div></div>
    ${wbTableOf(ph)}</section>`;
}
async function dossierView(body, P) {
  await loadInjuries();
  const n = P.n, C = cfg(n), e = evOf(P.name), pr = progress(P), M = metrics(), L = latest(n), D = t()[n + '#dec'] || {}, SO = t()[n + '#so'] || {};
  // tests and thresholds: every criterion with a test hook, by metric, phase by phase
  const hooks = {}; P.phases.forEach((ph, i) => ph.A.forEach((x) => { if (x.hook) ((hooks[x.hook.code] ||= [])[i] ||= []).push(x.hook); }));
  const codes = Object.keys(hooks), TP = rows('Testing_Protocols').filter((r) => codes.includes(r['Feeds Metric']));
  const sk = C.sport.split(/[ (]/)[0].toLowerCase(), CL = rows('Clearance_Drills').filter((r) => (r['Main sports'] || '').toLowerCase().includes(sk) || /all|any/i.test(r['Main sports'] || ''));
  const dem = rows('Sports_Demands').find((r) => r.Sport === C.sport), SD = rows('Sport_Drills').filter((r) => r.Sport === C.sport);
  const grades = (PB.G[n] || []).map((g) => g.split('|'));
  const comps = PB.C.filter((c) => c[1] === P.region || c[1] === 'Any' || (P.wb && regionMatch(c[1], P.region)));
  const sec = (id, title, inner, note = '') => `<section class="card rtp-dsec" id="ds-${id}"><div class="card-h"><h2>${title}</h2>${note}</div>${inner}</section>`;
  const toc = [['score', 'Evidence score'], ['guide', 'Guidelines & statements'], ['rev', 'Systematic reviews'], ['dx', 'Diagnosis'], ['risk', 'Risk assessment'], ['phases', 'Phase checklists'], ['tests', 'Tests & thresholds'], ['sport', 'Sport protocol'], ['decide', 'Decision & sign-off']];
  body.innerHTML = `
  <section class="card rtp-dhead"><div class="card-h"><h2>${esc(P.name)} · dossier <span class="pill ${P.source === 'Playbook' ? 'acc' : ''}">${esc(P.source)}</span> ${scoreBadge(P.name)}</h2><span class="bar"><button class="primary small" id="ds-print">Print / save PDF</button><a class="ghost-btn" href="${href('rtp', 'plan')}">Work the program →</a></span></div>
    <p class="muted">Every guideline, consensus statement, checklist, test, sport protocol and risk item for this condition, on one page. ${P.range ? 'Usual range: ' + esc(P.range) + '. ' : ''}<b>Protocol evidence note:</b> ${esc(P.evidence)}</p>
    <p class="mini">Athlete: <b>${esc(A.name || 'Unnamed athlete')}</b> · ${esc(C.sport)}${C.pos ? ', ' + esc(C.pos) : ''} · ${esc(C.level)} · ${pr.met}/${pr.tot} exit criteria met · ${pr.cur > 4 ? 'all phases cleared' : 'working in phase ' + (pr.cur + 1)}</p>
    <nav class="rtp-toc">${toc.map(([k, l]) => `<a href="#" data-to="ds-${k}">${l}</a>`).join('')}</nav></section>
  ${sec('score', 'Evidence base score', scorePanel(e), '<span class="mini">availability, not a quality grade</span>')}
  ${P.name === 'Sport-related concussion' ? `<p class="rtp-warn"><b>Concussion:</b> the graduated return-to-sport strategy must follow the current consensus under medical supervision: <a href="${CONCUSSION.doi}" target="_blank" rel="noopener">${esc(CONCUSSION.t)}</a>.</p>` : ''}
  ${sec('guide', `Guidelines, consensus &amp; position statements${e ? ` (newest ${e.guidance.length} of ${e.counts.guidance.toLocaleString()})` : ''}`, e && e.guidance.length ? `<ol class="rtp-cites">${e.guidance.map(citeRow).join('')}</ol>` : '<p class="muted">PubMed indexes no guideline or consensus statement for this search. See the reviews below and the playbook evidence map in Conditions &amp; evidence.</p>', e ? `<a class="ghost-btn" href="${esc(e.pubmed)}" target="_blank" rel="noopener">All in PubMed ↗</a>` : '')}
  ${sec('rev', `Systematic reviews &amp; meta-analyses${e ? ` (newest ${e.reviews.length} of ${e.counts.reviews.toLocaleString()})` : ''}`, e && e.reviews.length ? `<ol class="rtp-cites">${e.reviews.map(citeRow).join('')}</ol>` : '<p class="muted">None found for this search.</p>')}
  <p class="fine">Lists are the newest records the search returns, not a curated selection; some may be off-topic. Quotes are the authors' own conclusions, word for word, shown only where the paper's licence allows reuse.</p>
  <div id="ds-dx">${injBlock(P.name) || sec('dx0', 'Diagnosis &amp; evidence', '<p class="muted">No decision rule or special test in the Injuries reference is linked to this condition yet.</p>')}</div>
  ${sec('risk', 'Risk assessment (StARRT: health risk · activity risk · risk tolerance)', `<div class="rtp-risk">
    <div><h4>1 · Health risk</h4>${grades.length ? `<p class="mini"><b>Grades / types${P.grade ? ` (selected: ${esc(P.grade[0])})` : ''}:</b></p><ul>${grades.map((g) => `<li><b>${esc(g[0])}:</b> ${esc(g[1] || '')}</li>`).join('')}</ul>` : ''}
      ${P.caution ? `<p><b>Stop or reassess:</b> ${esc(P.caution)}</p>` : ''}
      ${comps.length ? `<p class="mini"><b>Combined injuries and complications to screen</b>${(C.comps || []).length ? ' (✓ = flagged for this athlete)' : ''}:</p><ul>${comps.map((c) => `<li>${(C.comps || []).includes(PB.C.indexOf(c)) ? '✓ ' : ''}<b>${esc(c[0])}</b> <span class="mini">(adds to phase ${+c[2] + 1})</span>: ${esc(c[3])}</li>`).join('')}</ul>` : ''}
      ${D.health ? `<p class="rtp-rec-q"><b>Recorded:</b> ${esc(D.health)}</p>` : ''}</div>
    <div><h4>2 · Activity risk</h4><p><b>${esc(C.sport)}${C.pos ? ' · ' + esc(C.pos) : ''} · ${esc(C.level)}</b></p>
      ${dem ? `<dl class="rtp-dl">${['Type', 'Key Movements', 'Common Injuries', 'Key Physical Qualities'].map((k) => `<dt>${esc(k)}</dt><dd>${esc(dem[k] || '—')}</dd>`).join('')}</dl><p class="mini">Workbook Sports_Demands.</p>` : ''}
      ${PB.LV[C.level] ? `<p class="mini"><b>Level rules by phase (playbook):</b></p><ol class="mini">${PB.LV[C.level].map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      ${D.activity ? `<p class="rtp-rec-q"><b>Recorded:</b> ${esc(D.activity)}</p>` : ''}</div>
    <div><h4>3 · Risk tolerance &amp; modifiers</h4><ul>${Object.entries(PB.V).filter(([m]) => m !== 'No modifier').map(([m, x]) => `<li>${(C.mods || []).includes(m) ? '✓ ' : ''}<b>${esc(m)}:</b> ${esc(x)}</li>`).join('')}</ul>
      ${['tolerance', 'psych', 'consent'].filter((k) => D[k]).map((k) => `<p class="rtp-rec-q"><b>Recorded ${k}:</b> ${esc(D[k])}</p>`).join('')}</div></div>`, '<span class="mini">Bern 2016 · Shrier 2015, as used by the playbook</span>')}
  <div id="ds-phases">${P.phases.map((_, i) => dossierPhase(P, i)).join('')}</div>
  ${P.sixCD && P.sixCD.length ? sec('maint', `After return: maintenance (workbook ${P.sixCD.map((x) => esc(x.code)).join(', ')})`, P.sixCD.map((x) => `<p><b>${esc(x.code)} ${esc(x.name)}:</b> ${x.rows.map((r) => `${esc(r.Component)}: ${esc(r['PRIMARY exercise'])}`).join(' · ')}</p>`).join('')) : ''}
  ${P.prog ? sec('prog', 'Progression and options', `<p>${esc(P.prog)}</p>`) : ''}
  ${sec('tests', 'Tests &amp; thresholds', `${codes.length ? `<div class="tbl-wrap"><table class="tt"><thead><tr><th>Metric</th>${P.phases.map((_, i) => `<th>P${i + 1}</th>`).join('')}<th>Latest</th></tr></thead><tbody>${codes.map((c) => { const m = M.find((x) => x.code === c); return `<tr><td><b>${esc(m ? m.name : c)}</b> <span class="mini">${c}</span></td>${P.phases.map((_, i) => `<td>${(hooks[c][i] || []).map((h) => (h.dir === '<=' ? '≤' : '≥') + h.th).filter((v, j, a) => a.indexOf(v) === j).join(', ') || '<span class="mini">—</span>'}</td>`).join('')}<td>${L[c] ? `<b>${L[c].v}</b> <span class="mini">${esc(L[c].d)}</span>` : '<span class="mini">not logged</span>'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted">No numeric thresholds detected in the exit criteria.</p>'}
    ${TP.length ? `<h4>How to run them (workbook Testing_Protocols, ${TP.length})</h4><div class="tbl-wrap"><table class="tt"><thead><tr><th>Test</th><th>Metric</th><th>Protocol</th><th>Scoring</th><th>Threshold</th></tr></thead><tbody>${TP.map((r) => `<tr><td><b>${esc(r.Test)}</b><br><span class="mini">${esc(r.Equipment || '')}</span></td><td>${esc(r['Feeds Metric'])}</td><td class="mini">${esc(r['Protocol (step by step)'])}</td><td class="mini">${esc(r['Scoring / Calculation'])}</td><td>${esc(r['Threshold / Norm'])}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <h4>Test options (playbook)</h4><div class="tbl-wrap"><table class="tt"><thead><tr>${PB.static.tests[0].map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${PB.static.tests.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)}
  ${sec('sport', `Sport protocol · ${esc(C.sport)}`, `${dem ? `<dl class="rtp-dl">${['Energy Systems (approx.)', 'Elite KPI / Test Targets', 'Prehab Priorities', 'Season Structure', 'Positions / Roles'].map((k) => `<dt>${esc(k)}</dt><dd>${esc(dem[k] || '—')}</dd>`).join('')}</dl>` : ''}
    ${SD.length ? `<h4>Return-to-sport drill ladder (workbook Sport_Drills, ${SD.length} levels)</h4><div class="tbl-wrap"><table class="tt"><thead><tr><th>Level</th><th>Phases</th><th>Primary drill</th><th>Easier</th><th>Other set-up</th><th>Perceptual</th></tr></thead><tbody>${SD.map((r) => `<tr><td><b>${esc(r['Level name'])}</b></td><td>${esc(r['Typical phases'])}</td><td>${esc(r['PRIMARY drill'])}</td><td class="mini">${esc(r['Alt A — easier, same goal'] || '—')}</td><td class="mini">${esc(r['Alt B — different set-up, same demand'] || '—')}</td><td class="mini">${esc(r['Alt C — variation / perceptual'] || '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${SGROUP[C.sport] && PB.S[SGROUP[C.sport]] ? `<h4>${esc(SGROUP[C.sport])} lines (playbook, phases 4–5)</h4><ul>${PB.S[SGROUP[C.sport]].map((x, j) => `<li><b>P${j + 4}:</b> ${esc(x)}</li>`).join('')}</ul>` : ''}
    ${CL.length ? `<h4>Clearance drills for ${esc(C.sport)} (workbook, ${CL.length})</h4><div class="tbl-wrap"><table class="tt"><thead><tr><th>Region</th><th>Drill or test</th><th>Pass</th><th>Re-test</th><th>Red flag</th></tr></thead><tbody>${CL.map((r) => `<tr><td>${esc(r['Region / quality'])}</td><td><b>${esc(r['Clearance drill / test'])}</b><br><span class="mini">${esc(r['How to do it'])}</span></td><td>${esc(r['Pass criterion'])}</td><td class="mini">${esc(r['When to re-test'])}</td><td class="mini">${esc(r['Red flag'])}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <p class="mini">Change the sport, position or level on Program; this page follows.</p>`)}
  ${sec('decide', 'Decision &amp; sign-off', `<p>${esc(PB.static.decision)}</p>
    <div class="tbl-wrap"><table class="tt"><thead><tr><th>Sign-off</th><th>By</th><th>Role</th><th>Date</th><th>Conditions</th></tr></thead><tbody>${[['part', 'Return to participation'], ['sport', 'Return to sport'], ['perf', 'Return to performance']].map(([k, l]) => `<tr><td><b>${l}</b></td><td>${esc(SO[k]?.by || '—')}</td><td>${esc(SO[k]?.role || '')}</td><td>${esc(SO[k]?.d || '')}</td><td>${esc(SO[k]?.c || '')}</td></tr>`).join('')}</tbody></table></div>
    <p>After return: retest 4–8 weeks after return and keep 2 maintenance sessions a week (playbook).</p>`, `<a class="ghost-btn" href="${href('rtp', 'decision')}">Record decision →</a>`)}`;
  body.querySelectorAll('[data-to]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); document.getElementById(a.dataset.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  $('#ds-print', body).addEventListener('click', () => {
    const w = window.open('', '_blank'); if (!w) return;
    const html = body.cloneNode(true); html.querySelectorAll('.rtp-toc,.bar,.card-h > .ghost-btn').forEach((x) => x.remove());
    w.document.write(`<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(P.name)} · RTP dossier</title><style>body{font:12px/1.5 system-ui,sans-serif;max-width:900px;margin:20px auto;padding:0 14px;color:#111}h2{font-size:16px;border-bottom:2px solid #ccc;margin:18px 0 6px}h3{font-size:14px;margin:12px 0 4px}h4{margin:8px 0 3px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:3px 5px;text-align:left;vertical-align:top}.mini,.muted,.fine{color:#555;font-size:11px}.pill,.rtp-tag,.rtp-score{border:1px solid #999;border-radius:8px;padding:0 5px;margin-right:3px;font-style:normal;font-size:10px}blockquote{border-left:3px solid #888;margin:4px 0;padding:2px 8px;color:#222}cite{display:block;font-size:10px;color:#555}.rtp-ev-dial svg,.rtp-injgrid svg{display:none}.rtp-ev-part i{display:none}a{color:#124}.rtp-cite span{display:block}.struck{text-decoration:line-through;color:#777}details>*{display:block}</style><body>${html.innerHTML}<p class="fine">${esc(NOTE)}</p></body></html>`);
    w.document.close(); setTimeout(() => { w.document.querySelectorAll('details').forEach((d) => { d.open = true; }); w.print(); }, 400);
  });
}

// ------------------------------------------------------------------ LIBRARY (all conditions, sources)
async function library(body) {
  await loadInjuries();
  const wb = wbConditions(), linked = new Set(Object.values(PB.link).flat()), reg = {};
  PB.conditions.forEach((c) => { (reg[c.region] ||= []).push({ n: c.name, s: 'Playbook', r: c.range, l: PB.link[c.name] || [] }); });
  wb.filter((c) => !linked.has(c.name)).forEach((c) => { (reg['Workbook · ' + c.region] ||= []).push({ n: 'WB·' + c.name, s: 'Workbook', r: `${c.tissue}${c.total ? ` · ${c.total} days to 6D` : ''}`, l: [] }); });
  body.innerHTML = `<section class="card"><div class="card-h"><h2>All conditions (${PB.conditions.length + wb.filter((c) => !linked.has(c.name)).length})</h2></div>
    <p class="muted">${PB.conditions.length} playbook protocols (${Object.keys(PB.link).length} of them also open their workbook pathway) and ${wb.filter((c) => !linked.has(c.name)).length} workbook-only pathways, ${wb.length} workbook pathways in all. Open one to start a case for the current athlete.</p>
    <p class="mini">The coloured number on each condition is its evidence base score (0–100; see the table below). Opening a condition shows its full dossier.</p>
    ${Object.entries(reg).map(([g, xs]) => `<h3>${esc(g)}</h3><div class="rtp-grid">${xs.map((x) => `<button class="rtp-cbtn" data-c="${esc(x.n)}">${scoreBadge(x.n)}<b>${esc(x.n.replace('WB·', ''))}</b><span>${esc(x.r)}</span><em class="pill ${x.s === 'Playbook' ? 'acc' : ''}">${x.s}${x.l.length ? ' + workbook' : ''}</em></button>`).join('')}</div>`).join('')}
    <p class="rtp-warn"><b>Sport-related concussion</b> is a workbook pathway here. Its return-to-sport steps must follow the current consensus under medical supervision: <a href="${CONCUSSION.doi}" target="_blank" rel="noopener">${esc(CONCUSSION.t)}</a>.</p></section>
  ${evidenceTable(reg)}
  ${injLibrarySection()}
  <section class="card"><div class="card-h"><h2>Reading and evidence map (playbook)</h2></div><p class="muted">${esc(PB.static.intro)}</p><div class="tbl-wrap"><table class="tt"><thead><tr><th>Source</th><th>Checked</th><th>Used for</th></tr></thead><tbody>
    ${PB.static.evidence.map((r) => `<tr><td>${r.sources.map((s) => `<a href="${esc(s.href)}" target="_blank" rel="noopener">${esc(s.t)}</a>`).join('<br>')}</td><td>${esc(r.checked)}</td><td>${esc(r.used)}</td></tr>`).join('')}</tbody></table></div>
    <p class="mini">Tags in square brackets on each criterion name its source as recorded in the playbook. Items without a tag, and the numbers in them, are the playbook's clinical working drafts. Workbook items are tagged with their gate or sub-phase code.</p></section>
  <section class="card"><div class="card-h"><h2>How the two sources fit</h2></div><ul>
    <li><b>Phases:</b> both use the playbook's five phases. Workbook sub-phases are grouped: P1 = 1, 1A–1C · P2 = 2A–2C · P3 = 3A–3C · P4 = 4A–4C, 5A–5B · P5 = 5C–5E, 6A–6B; 6C–6D appear as after-return maintenance.</li>
    <li><b>Exit criteria:</b> playbook text with its tags, or the workbook's Phase_Gates thresholds plus each sub-phase's "Criteria to progress".</li>
    <li><b>Sport:</b> the playbook's court-sport lines in phases 4–5 where the sport matches, plus the workbook's Sport_Drills level whose typical phases overlap the phase, and Sports_Demands for positions and demands.</li>
    <li><b>Tests:</b> 16 workbook metrics, 19 testing protocols and 28 clearance drills; values computed by the workbook engine's rule.</li></ul></section>`;
  body.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', (ev) => { ev.preventDefault(); const v = b.dataset.c, cs = t()['#cases'] ||= []; if (!cs.includes(v)) cs.push(v); t()['#cur'] = v; save(); location.hash = href('rtp', 'dossier'); }));
  const sortT = $('#ev-sort', body); if (sortT) sortT.addEventListener('change', () => { const tb = $('#ev-tb', body), trs = [...tb.rows], k = sortT.value; trs.sort((a, b) => (k === 'name' ? a.dataset.n.localeCompare(b.dataset.n) : (+b.dataset[k]) - (+a.dataset[k]))).forEach((r) => tb.appendChild(r)); });
}
function evidenceTable(reg) {   // every condition's evidence score in one sortable table
  if (!EV || !EV.conditions) return '';
  const xs = Object.values(reg).flat().map((x) => ({ x, e: evOf(x.n) })).filter((r) => r.e).sort((a, b) => b.e.score - a.e.score);
  const mx = (EV.score_rule || {}).parts_max || { guidance: 40, reviews: 30, trials: 20, currency: 10 }, PC = { guidance: '#64e6a8', reviews: '#6fd3ff', trials: '#b49bff', currency: '#ffc067' };
  const bands = {}; xs.forEach((r) => { bands[r.e.band] = (bands[r.e.band] || 0) + 1; });
  return `<section class="card" id="ev-table"><div class="card-h"><h2>Evidence base by condition (${xs.length})</h2><label class="mini">Sort <select id="ev-sort"><option value="s">score</option><option value="g">guidelines</option><option value="r">reviews</option><option value="t">trials</option><option value="name">name</option></select></label></div>
    <p class="muted">How much published guidance and high-level evidence PubMed indexes on rehabilitation and return to sport for each condition, built ${esc(EV.built || '')}. ${Object.entries(bands).map(([b, c]) => `${c} ${esc(b.toLowerCase())}`).join(' · ')}. It measures availability, not quality: no risk-of-bias or GRADE appraisal was done, and search results include some off-topic records. <span class="rtp-legend">${Object.entries(PC).map(([k, c]) => `<i style="--c:${c}"></i>${k} (max ${mx[k]})`).join(' ')}</span></p>
    <div class="tbl-wrap"><table class="tt rtp-evt"><thead><tr><th>Condition</th><th>Score</th><th>Make-up</th><th>Guidelines</th><th>Reviews</th><th>Trials</th><th>Quotes</th><th>Newest</th></tr></thead><tbody id="ev-tb">
    ${xs.map(({ x, e }) => `<tr data-n="${esc(x.n.replace('WB·', ''))}" data-s="${e.score}" data-g="${e.counts.guidance}" data-r="${e.counts.reviews}" data-t="${e.counts.rcts}"><td><a href="#" data-c="${esc(x.n)}">${esc(x.n.replace('WB·', ''))}</a></td><td>${scoreBadge(x.n)} <span class="mini">${esc(e.band.replace(' base', ''))}</span></td>
      <td><span class="rtp-stack">${Object.keys(PC).map((k) => `<i style="--c:${PC[k]};width:${e.parts[k] || 0}%" title="${k} ${e.parts[k] || 0}/${mx[k]}"></i>`).join('')}</span></td><td>${e.counts.guidance.toLocaleString()}</td><td>${e.counts.reviews.toLocaleString()}</td><td>${e.counts.rcts.toLocaleString()}</td><td>${[...e.guidance, ...e.reviews].filter((y) => y.quote).length}</td><td>${esc(e.newest || '—')}</td></tr>`).join('')}</tbody></table></div></section>`;
}
