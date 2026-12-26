// Training 4D · Performance: sport biomechanics, sport-to-sport transfer, player development, training-to-training,
// interpretation and development programs, squad learning. Data: /api/ath/sci/* (anatomy_lab/sport_science.py).
// Rule-based: every finding shows its rule and its source (workbook table or named formula); no generated text.
import { esc, fmt, go, href, header, STAGE_COL } from './training.js';

const $ = (s, r = document) => r.querySelector(s);
const sci = async (route, params = {}) => { const u = new URL(`/api/ath/sci/${route}`, location.origin); Object.entries(params).forEach(([k, v]) => v != null && v !== '' && u.searchParams.set(k, v)); const r = await fetch(u); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.statusText); return j; };
const roster = async () => { const r = await fetch(new URL('/api/ath/list', location.origin)); const j = await r.json(); return j.athletes || []; };
const LV = { act: ['bad', 'Act'], watch: ['warn', 'Watch'], info: ['', 'Info'] };
const src = (t) => `<span class="mini" title="Source">⟶ ${esc(t)}</span>`;
const today = () => new Date().toISOString().slice(0, 10);
const ago = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

export async function page(p, main, args) {
  try {
    if (p === 'sportbio') return await sportBio(main, args);
    if (p === 'transfer') return await transfer(main, args);
    if (p === 'player') return await player(main, args);
    if (p === 'trainings') return await trainings(main, args);
    if (p === 'insights') return await insights(main, args);
    if (p === 'squad') return await squad(main, args);
  } catch (e) { main.innerHTML = `<section class="card"><p class="muted">${esc(e.message)}</p></section>`; }
}

async function sportSelect(id, cur) {
  const S = await sci('sports');
  const fams = [...new Set(S.map((s) => s.family))];
  return `<select class="tr-sel" id="${id}">${fams.map((f) => `<optgroup label="${esc(f)}">${S.filter((s) => s.family === f).map((s) => `<option ${s.sport === cur ? 'selected' : ''}>${esc(s.sport)}</option>`).join('')}</optgroup>`).join('')}</select>`;
}
async function athleteSelect(id, cur) {
  const L = await roster();
  if (!L.length) return { html: '<p class="muted">No athletes yet. Add one in Team → Athletes &amp; groups.</p>', first: null };
  const pick = cur && L.some((a) => String(a.id) === String(cur)) ? cur : L[0].id;
  return { html: `<select class="tr-sel" id="${id}">${L.map((a) => `<option value="${a.id}" ${String(a.id) === String(pick) ? 'selected' : ''}>${esc(a.name)}${a.sport ? ` · ${esc(a.sport)}` : ''}</option>`).join('')}</select>`, first: pick };
}

// ================================================================= SPORT BIOMECHANICS
// Every explanation is a workbook row; the page only groups and orders them (helpers shared with the transfer page below).
function bioBody(x) {
  return `<p class="mini">Found in the sport's text as “${esc(x.matched)}”${x['Region group'] ? ` · Anatomy_Map region group “${esc(x['Region group'])}”` : ''}.</p>
    <dl class="tf-dl">${ANAT.map(([k, l]) => (x[k] ? `<dt>${l}</dt><dd>${esc(x[k])}</dd>` : '')).join('')}${x['Muscles involved (approx., per side)'] ? `<dt>Muscles involved</dt><dd>${/^\d+$/.test(String(x['Muscles involved (approx., per side)']).trim()) ? `about ${esc(x['Muscles involved (approx., per side)'])} muscles per side` : esc(x['Muscles involved (approx., per side)'])}</dd>` : ''}</dl>
    <button class="ghost-btn" data-ms="${esc(x.base)}">Play in Motion Lab</button> <a class="mini" href="${href('anatomy', x.base)}">Anatomy map →</a>`;
}
const bioItems = (B, open) => B.map((x, i) => `<details class="tf-it" id="sb-mv-${i}" ${open && i === 0 ? 'open' : ''}><summary><span class="pill">${esc(x.base)}</span><span class="mini">${esc(x['Region group'] || '')} · from “${esc(x.matched)}”</span></summary>${bioBody(x)}</details>`).join('') || '<p class="mini">No movement words matched.</p>';

async function sportBio(main, args) {
  const s = args[0] || 'Basketball', P = await sci('sport', { s }), d = P.demands, E = P.explain, I = P.items;
  const list = (kind) => itemList(kind, I[kind], E, s, s);
  const atlasCards = (k) => P.atlas.flatMap((a) => a[k + '_cards'] || []);
  const steps = [
    ['screen', `Screen and baseline`, `Measure the athlete against ${esc(s)}'s targets first, so training starts from a number and progress can be checked.`,
      `<p><b>Elite test targets</b> ${src('Sports_Demands · Elite KPI / Test Targets')}</p>
       ${P.kpis.map((k) => `<details class="tf-it"><summary><span class="pill ${k.code ? 'acc' : ''}">${esc(k.target)}</span><span class="mini">${k.code ? `feeds gate metric ${esc(k.code)}${k.protocol ? ' · protocol inside' : ''}` : 'no matching gate metric'}</span></summary>${k.protocol ? tfCard(k.protocol) : '<p class="mini">No Testing_Protocols row feeds this target.</p>'}</details>`).join('') || '<p class="mini">—</p>'}
       ${P.atlas.map((a) => `<p class="mini"><b>Key tests (${esc(a.name)}, knowledge atlas):</b> ${esc(a.tests)}</p>`).join('')}`],
    ['risk', `Know the injury risks`, `The sport's common injuries: how each happens, how it is assessed, and the program and clearance test the workbook links to it.`,
      `${list('injuries')}${atlasCards('injury_topics').length ? `<h4>Injury topics for ${esc(s)} in the knowledge atlas</h4>${atlasCards('injury_topics').map(tfCard).join('')}` : ''}`],
    ['prehab', `Protect the tissues (prehab)`, `The sport's prehab priorities, each with its program, progression, when to advance or stop, and the evidence.`,
      `${list('prehab')}${atlasCards('rehab_topics').length ? `<h4>Rehab &amp; prevention topics</h4>${atlasCards('rehab_topics').map(tfCard).join('')}` : ''}`],
    ['build', `Build the physical qualities`, `What each quality is, how it adapts, the evidence-based dose, its program and its test; then the elite methods listed for ${esc(s)}.`,
      `${list('qualities')}${atlasCards('performance_topics').length ? `<h4>Performance topics</h4>${atlasCards('performance_topics').map(tfCard).join('')}` : ''}
       ${P.methods.length ? `<h4>Elite methods for ${esc(s)}</h4>${src('Elite_Methods · Best Sports')}${P.methods.map((m) => `<details class="tf-it"><summary><span class="pill">${esc(m.Method)}</span><span class="mini">${esc(m.Category)} · ${esc(m.Dose)} · evidence ${esc(m.Evidence)}</span></summary><dl class="tf-dl">${['Protocol', 'Dose', 'Mechanism', 'Readiness Criteria', 'Best Phases', 'Risks / Precautions'].map((k) => (m[k] ? `<dt>${k}</dt><dd>${esc(m[k])}</dd>` : '')).join('')}</dl></details>`).join('')}` : ''}`],
    ['move', `Groove the key movements`, `The base movements ${esc(s)} is built on, each broken down to the muscles, tendons, ligaments, joint angles and line of force it loads.`,
      bioItems(P.biomechanics, false)],
    ['ladder', `Climb the sport drill ladder`, `From skill retention up to elite play, level by level. Each level has easier and alternative versions and the physio and S&C reason for it.`,
      `${src('Sport_Drills')}<ol class="tf-ladder">${P.drills.map((r) => `<li style="--c:${STAGE_COL[String(r.Level)] || 'var(--accent)'}"><div class="tf-lv">L${esc(r.Level)}</div><div><b>${esc(r['PRIMARY drill'])}</b><div class="mini">${esc(r['Level name'])} · typical phases ${esc(r['Typical phases'] || '—')}</div>
         <dl class="tf-dl"><dt>Easier, same goal</dt><dd>${esc(r['Alt A — easier, same goal'])}</dd><dt>Different set-up</dt><dd>${esc(r['Alt B — different set-up, same demand'])}</dd><dt>Variation / perceptual</dt><dd>${esc(r['Alt C — variation / perceptual'])}</dd><dt>Physio reason</dt><dd>${esc(r['Physio justification'])}</dd><dt>S&amp;C reason</dt><dd>${esc(r['S&C justification'])}</dd></dl></div></li>`).join('') || '<li>No ladder for this sport.</li>'}</ol>`],
    ['week', `Shape the week`, `The weekly load template for a ${esc(P.schedule || '—')}, day by day with the reason for each day, then the 10-minute warm-up at full training.`,
      `<p class="mini">Season: ${esc(d['Season Structure'] || '—')}.</p>${weekTable({ schedule: P.schedule, days: P.load_template, total_au: P.week_total_au }, s)}
       <h4>10-minute warm-up · phase ${esc(P.warmup.phase || '—')} ${esc(P.warmup.phase_name || '')}</h4>${src('Warmup_10min')}
       ${P.warmup.rows.map((w) => `<details class="tf-it"><summary><span class="pill">${esc(w['Day type'])}</span><span class="mini">${esc(w['Warm-up ID'])}</span></summary><ol class="tf-wu">${WU_COLS.map((k) => `<li><span class="mini">${esc(k)}</span><div>${esc(w[k])}</div></li>`).join('')}</ol><p class="mini"><b>Pass rule:</b> ${esc(w['Clearance pass rule'])}</p><p class="mini"><b>Red flags:</b> ${esc(w["Red flags (don't progress)"])}</p></details>`).join('') || '<p class="mini">No warm-up rows.</p>'}`],
    ['clear', `Clear for full play`, `The sport's hardest action is the final test. Clearance drills are those whose "Main sports" names the ${esc(P.family || '')} family or the sport.`,
      `<p><b>Highest-intensity action:</b> ${esc(P.highest_action || '—')} ${src('Sport_Family_Groups')}</p>
       ${P.clearance.map((c) => `<details class="tf-it"><summary><span class="pill">${esc(c.id)} ${esc(c.title)}</span><span class="mini">matched “${esc(c.matched)}”</span></summary>${tfCard(c)}</details>`).join('') || '<p class="mini">No clearance drill names this sport.</p>'}
       ${P.atlas.map((a) => `<p class="mini"><b>Return-to-sport specifics (${esc(a.name)}):</b> ${esc(a.rts)}</p>`).join('')}`],
  ];
  const glance = [['Type', d.Type], ['Energy systems', d['Energy Systems (approx.)']], ['Family', `${P.family || '—'}${P.family_sports ? ` (${P.family_sports})` : ''}`], ['Week type', P.schedule], ['Key movements', d['Key Movements']], ['Positions / roles', d['Positions / Roles']], ['Unique skills', d['Unique Skills to Train']], ['Performer focus', d['Ultimate-Performer Focus']], ['Season', d['Season Structure']]];
  main.innerHTML = `${header('Sport biomechanics', 'What a sport asks of the body, explained: energy systems, qualities, key movements broken down to prime movers, tendons, ligaments, joint angles and line of force, injuries and prehab with their programs and tests, then a step-by-step plan from screening to full play. Open any item for its workbook detail.', 'PERFORMANCE')}
    <section class="card"><div class="bar">${await sportSelect('sb-s', s)}<span class="pill">${esc(P.family || '—')} family</span>${P.highest_action ? `<span class="pill warn" title="Highest-intensity action (clearance target)">⚡ ${esc(P.highest_action)}</span>` : ''}<a class="ghost-btn" href="#sb-plan">Step-by-step plan ↓</a><a class="ghost-btn" href="${href('transfer', s, s === 'Football (soccer)' ? 'Basketball' : 'Football (soccer)')}">Compare with another sport →</a></div><p class="fine">${esc(P.method)}</p></section>
    <div class="tr-grid">
      <section class="card s12"><div class="card-h"><h2>At a glance</h2>${src('Sports_Demands · Sport_Family')}</div>
        <div class="tf-glance"><table class="tt"><tbody>${glance.map(([k, v]) => `<tr><td class="mini" style="width:30%">${k}</td><td>${esc(v || '—')}</td></tr>`).join('')}</tbody></table>
          <div>${[['Base movements', P.biomechanics.length], ['Physical qualities', I.qualities.length], ['Common injuries', I.injuries.length], ['Prehab priorities', I.prehab.length], ['Test targets', P.kpis.length], ['Drill ladder levels', P.drills.length], ['Clearance drills', P.clearance.length]].map(([k, n]) => `<div class="tf-ov" style="grid-template-columns:150px 1fr"><b>${k}</b><span class="mini">${n}</span></div>`).join('')}
            <p class="mini">Open any chip below for the workbook rows behind it. The step plan puts them in order of work.</p></div></div></section>
      <section class="card s12"><div class="card-h"><h2>Movement biomechanics</h2>${src(P.sources.biomechanics)}</div><p class="mini tf-intro">Each base movement the sport relies on, matched from words in its Key Movements and Unique Skills text. Open one for what it loads.</p>${bioItems(P.biomechanics, true)}</section>
      <section class="card s4 tf-bucket"><div class="card-h"><h2>Physical qualities</h2>${src('Sports_Demands')}</div><p class="mini tf-intro">What it is, how it adapts, the dose, the program and the test.</p>${list('qualities')}</section>
      <section class="card s4 tf-bucket"><div class="card-h"><h2>Common injuries</h2>${src('Sports_Demands')}</div><p class="mini tf-intro">How it happens, how it is assessed, prevention or rehab program, clearance test.</p>${list('injuries')}</section>
      <section class="card s4 tf-bucket"><div class="card-h"><h2>Prehab priorities</h2>${src('Sports_Demands')}</div><p class="mini tf-intro">The program, its progression, when to advance or stop, and the evidence.</p>${list('prehab')}</section>
      <section class="card s12" id="sb-plan"><div class="card-h"><h2>Step-by-step: training for ${esc(s)}</h2><span class="mini">${steps.length} steps · open each step, then each item</span></div>
        <div class="tf-stepnav">${steps.map(([id, t], i) => `<a href="#tf-step-${id}" data-step="${id}"><span class="tf-num">${i + 1}</span>${t}</a>`).join('')}</div>
        ${steps.map(([id, t, w, body], i) => stepHtml(i + 1, id, t, w, body, i === 0)).join('')}
        <details class="tf-it" style="margin-top:10px"><summary><span class="mini">How items are linked (app word map, reviewable)</span></summary><p class="mini">Each quality, injury or prehab word is matched against these patterns; every match adds its workbook rows. A missing link means no pattern matched, not that nothing exists.</p>${Object.entries(P.link_rules).map(([k, v]) => `<p class="mini"><b>${k}:</b> ${v.map((r) => `<code>${esc(r)}</code>`).join(' · ')}</p>`).join('')}</details></section>
      <section class="card s12"><div class="card-h"><h2>Demands as written</h2>${src('Sports_Demands')}</div><table class="tt"><tbody>${Object.entries(d).filter(([k]) => k !== 'Sport').map(([k, v]) => `<tr><td class="mini" style="width:28%">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></section>
    </div>`;
  $('#sb-s').onchange = (e) => go('sportbio', e.target.value);
  main.querySelector('.bar a[href="#sb-plan"]').onclick = (e) => { e.preventDefault(); $('#sb-plan').scrollIntoView({ behavior: 'smooth' }); };
  main.querySelectorAll('.tf-stepnav a').forEach((x) => (x.onclick = (e) => { e.preventDefault(); const el = $(`#tf-step-${x.dataset.step}`); el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  main.querySelectorAll('[data-ms]').forEach((b) => (b.onclick = () => {
    const name = b.dataset.ms; location.hash = '#lab';
    let n = 0; const t = setInterval(() => { // the Motion Lab loads its twin first; then the Movement Studio plays the base movement
      if (window.__studio?.start && window.__studio.moves().includes(name)) { clearInterval(t); window.__studio.start(name); document.querySelector('#ms-move')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      else if (++n > 120) clearInterval(t);
    }, 500);
  }));
}

// ================================================================= SPORT -> SPORT
// Every explanation below is a workbook row; the page only groups and orders them. Linked rows come from the app's
// reviewable word maps (QUAL_LINKS / INJ_LINKS / PRE_LINKS in sport_science.py), shown under "How items are linked".
const ANAT = [['Prime movers (agonists)', 'Prime movers'], ['Synergists', 'Synergists'], ['Stabilisers / co-contractors', 'Stabilisers'], ['Tendons loaded', 'Tendons loaded'], ['Ligaments / capsule / fascia stressed', 'Ligaments / capsule stressed'], ['Joint angles & range', 'Joint angles & range'], ['Body position & line of force', 'Line of force']];
const BUCKET = {
  shared: ['Carries over', 'ok', (a, b) => `Already in ${a} and also asked for in ${b}: the athlete arrives with it. Keep it trained.`],
  related_in_b: ['Related in', 'acc', (a, b) => `${b} asks for something close to what ${a} trained (the two items share a word). Adapt it rather than start from zero.`],
  new_in_b: ['New for', 'warn', (a, b) => `${b} asks for it and ${a} did not: build it from the bottom of its progression.`],
  only_in_a: ['Less needed in', '', (a, b) => `Trained in ${a} but not listed for ${b}: it can drop to maintenance or fade.`],
};
function tfCard(c) {
  const link = c.kind === 'atlas' ? href('atlas', c.id) : c.kind === 'prog' ? href('programs', c.id) : null;
  return `<div class="tf-card tf-${c.kind}"><div class="tf-card-h"><span class="pill">${esc(c.kind_label)}</span><b>${esc(c.id)} · ${esc(c.title)}</b>${link ? `<a class="mini" href="${link}">open →</a>` : ''}<span class="mini tf-src">⟶ ${esc(c.table)}</span></div>
    <dl class="tf-dl">${c.fields.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`;
}
function moveBody(m, a, b) {
  const x = m.anatomy;
  return `<p class="mini">${m.word_a ? `Found in the ${esc(a)} text as “${esc(m.word_a)}”` : `Not in the ${esc(a)} text`} · ${m.word_b ? `in the ${esc(b)} text as “${esc(m.word_b)}”` : `not in the ${esc(b)} text`}.</p>
    <dl class="tf-dl">${ANAT.map(([k, l]) => (x[k] ? `<dt>${l}</dt><dd>${esc(x[k])}</dd>` : '')).join('')}</dl>
    <button class="ghost-btn" data-ms="${esc(x.base)}">Play in Motion Lab</button> <a class="mini" href="${href('anatomy', x.base)}">Anatomy map →</a>`;
}
function itemList(kind, items, E, a, b, open = false) {
  if (!items || !items.length) return '<p class="mini">— none</p>';
  return items.map((it) => {
    const e = E[kind][it];
    if (kind === 'moves') return `<details class="tf-it" ${open ? 'open' : ''}><summary><span class="pill">${esc(it)}</span><span class="mini">what it loads</span></summary>${e ? moveBody(e, a, b) : '<p class="mini">No Anatomy_Map row.</p>'}</details>`;
    const n = e?.cards?.length || 0;
    return `<details class="tf-it" ${open && n ? 'open' : ''}><summary><span class="pill">${esc(it)}</span><span class="mini">${n ? `${n} linked workbook row${n === 1 ? '' : 's'}` : 'no linked workbook row yet'}</span></summary>${n ? e.cards.map(tfCard).join('') : '<p class="mini">The workbook has no program, test, science or atlas row for this item yet; it is listed as written in Sports_Demands.</p>'}</details>`;
  }).join('');
}
function bucketCard(title, kind, x, E, a, b, s, intro) {
  return `<section class="card s6 tf-bucket"><div class="card-h"><h2>${title}</h2>${src(s)}</div><p class="mini tf-intro">${intro}</p>
    ${Object.entries(BUCKET).map(([k, [lab, cls, why]]) => `<div class="tf-row"><div class="tf-row-h"><span class="pill ${cls}">${lab}${k === 'shared' ? '' : ` ${esc(b)}`}</span><span class="mini">${(x[k] || []).length}</span></div>${itemList(kind, x[k], E, a, b)}</div>`).join('')}</section>`;
}
function stepHtml(n, id, title, why, body, open) {
  return `<details class="tf-step" id="tf-step-${id}" ${open ? 'open' : ''}><summary><span class="tf-num">${n}</span><span><b>${title}</b><span class="mini tf-step-why">${why}</span></span></summary><div class="tf-step-b">${body}</div></details>`;
}
function weekTable(w, label) {
  return `<div class="tf-week"><div class="card-h"><h3>${esc(label)} · ${esc(w.schedule || '—')}</h3><span class="pill">${fmt(w.total_au)} AU / week</span></div>
    <table class="tt"><thead><tr><th>Day</th><th>Focus</th><th>AU</th><th>Intensity</th></tr></thead><tbody>${w.days.map((r) => `<tr><td>${esc(r['Day label'] || r.Day)}<div class="mini">${esc(r.Day)}</div></td><td class="mini"><b>${esc(r['Session focus'])}</b><div>${esc(r['Main content (links)'])}</div><div class="tf-reason">${esc(r.Reasoning)}</div></td><td class="num">${esc(r['Base load (AU)'])}</td><td class="mini">${esc(r.Intensity)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No template.</td></tr>'}</tbody></table></div>`;
}
const WU_COLS = ['0:00-2:00 Mobility', '2:00-3:30 Activation & strength', '3:30-4:30 Loading hold (isometric)', '4:30-6:30 Dynamic movement', '6:30-8:30 Pre-game movement drills', '8:30-10:00 High-intensity clearance'];

async function transfer(main, args) {
  const a = args[0] || 'Basketball', b = args[1] || 'Football (soccer)', C = await sci('compare', { a, b }), E = C.explain, P = C.plan;
  const ct = C.counts, ov = (k, label, j) => `<div class="tf-ov"><b>${label}</b><span class="tf-ovbar"><i style="width:${ct[k].distinct ? (100 * ct[k].shared) / ct[k].distinct : 0}%"></i></span><span class="mini">${ct[k].shared} shared of ${ct[k].distinct} distinct${j != null ? ` = ${j}` : ''}</span></div>`;
  const sd = Object.fromEntries(C.side_by_side.map((r) => [r.field, r]));
  const newB = (x) => [...(x.new_in_b || []), ...(x.related_in_b || [])];
  const steps = [
    ['screen', `Screen and baseline for ${esc(b)}`, `Test the athlete against ${esc(b)}'s own targets first, so every later step starts from a measured number.`,
      `<p><b>${esc(b)} test targets</b> ${src('Sports_Demands · Elite KPI / Test Targets')}</p>
       ${P.kpis.map((k) => `<details class="tf-it"><summary><span class="pill ${k.code ? 'acc' : ''}">${esc(k.target)}</span><span class="mini">${k.code ? `feeds gate metric ${esc(k.code)}${k.protocol ? ' · protocol below' : ''}` : 'no matching gate metric'}</span></summary>${k.protocol ? tfCard(k.protocol) : '<p class="mini">No Testing_Protocols row feeds this target.</p>'}</details>`).join('') || '<p class="mini">—</p>'}
       ${P.atlas_b.map((x) => `<p class="mini"><b>Key tests (${esc(x.name)}, knowledge atlas):</b> ${esc(x.tests)}</p>`).join('')}`],
    ['protect', `Protect against ${esc(b)}'s injuries`, `Injuries that are new or different in ${esc(b)}: what causes them, how to test, and the prehab programs the workbook links to them.`,
      `<h4>Injury exposure new or related in ${esc(b)}</h4>${itemList('injuries', newB(C.injuries), E, a, b)}
       <h4>Prehab new or related in ${esc(b)}</h4>${itemList('prehab', newB(C.prehab), E, a, b)}
       ${C.injuries.shared.length ? `<h4>Injury exposure in both sports</h4>${itemList('injuries', C.injuries.shared, E, a, b)}` : ''}`],
    ['keep', `Keep what carries over from ${esc(a)}`, `These are already trained. The workbook rows below say how little is needed to hold them while new work is added.`,
      `<h4>Movements</h4>${itemList('moves', C.moves.shared, E, a, b)}<h4>Qualities</h4>${itemList('qualities', C.qualities.shared, E, a, b)}<h4>Prehab</h4>${itemList('prehab', C.prehab.shared, E, a, b)}
       <h4>How much keeps a quality</h4>${P.maintain.map(tfCard).join('')}
       ${P.methods_shared.length ? `<p class="mini"><b>Elite methods listed for both sports:</b> ${P.methods_shared.map(esc).join(' · ')}</p>` : ''}`],
    ['build', `Build the qualities ${esc(b)} needs`, `New and related qualities, each with what it is, how it adapts, the evidence-based dose, its program and its test.`,
      `${itemList('qualities', newB(C.qualities), E, a, b)}
       ${P.methods_b.length ? `<h4>Elite methods for ${esc(b)} not listed for ${esc(a)}</h4>${src('Elite_Methods · Best Sports')}${P.methods_b.map((m) => `<details class="tf-it"><summary><span class="pill">${esc(m.Method)}</span><span class="mini">${esc(m.Category)} · evidence ${esc(m.Evidence)}</span></summary><dl class="tf-dl">${['Protocol', 'Dose', 'Mechanism', 'Readiness Criteria', 'Best Phases', 'Risks / Precautions'].map((k) => (m[k] ? `<dt>${k}</dt><dd>${esc(m[k])}</dd>` : '')).join('')}</dl></details>`).join('')}` : ''}`],
    ['learn', `Learn the new movements, level by level`, `What each new movement loads, then ${esc(b)}'s drill ladder from the easiest level up. Each level has easier and alternative versions and the physio and S&C reason for it.`,
      `<h4>New movements in ${esc(b)}</h4>${itemList('moves', C.moves.new_in_b, E, a, b)}
       <h4>${esc(b)} drill ladder</h4>${src('Sport_Drills')}<ol class="tf-ladder">${P.drills.map((r) => `<li style="--c:${STAGE_COL[String(r.Level)] || 'var(--accent)'}"><div class="tf-lv">L${esc(r.Level)}</div><div><b>${esc(r['PRIMARY drill'])}</b><div class="mini">${esc(r['Level name'])} · typical phases ${esc(r['Typical phases'] || '—')}</div>
         <dl class="tf-dl"><dt>Easier, same goal</dt><dd>${esc(r['Alt A — easier, same goal'])}</dd><dt>Different set-up</dt><dd>${esc(r['Alt B — different set-up, same demand'])}</dd><dt>Variation / perceptual</dt><dd>${esc(r['Alt C — variation / perceptual'])}</dd><dt>Physio reason</dt><dd>${esc(r['Physio justification'])}</dd><dt>S&amp;C reason</dt><dd>${esc(r['S&C justification'])}</dd></dl></div></li>`).join('') || '<li>No ladder for this sport.</li>'}</ol>`],
    ['week', `Reshape the week`, `${esc(a)}'s weekly load shape against ${esc(b)}'s, day by day with the reason for each day, then ${esc(b)}'s 10-minute warm-up at full training.`,
      `<p class="mini">${P.week.a.schedule === P.week.b.schedule ? `Both sports use the same schedule type (${esc(P.week.b.schedule)}), so the week keeps its shape; the content changes.` : `The schedule type changes from ${esc(P.week.a.schedule)} to ${esc(P.week.b.schedule)}: ${fmt(P.week.a.total_au)} → ${fmt(P.week.b.total_au)} AU per template week.`} Season: ${esc(sd['Season Structure']?.a || '—')} → ${esc(sd['Season Structure']?.b || '—')}.</p>
       ${P.week.a.schedule === P.week.b.schedule ? weekTable(P.week.b, `${a} and ${b}`) : `<div class="tf-weeks">${weekTable(P.week.a, a)}${weekTable(P.week.b, b)}</div>`}
       <h4>${esc(b)} 10-minute warm-up · phase ${esc(P.warmup.phase || '—')} ${esc(P.warmup.phase_name || '')}</h4>${src('Warmup_10min')}
       ${P.warmup.rows.map((w) => `<details class="tf-it"><summary><span class="pill">${esc(w['Day type'])}</span><span class="mini">${esc(w['Warm-up ID'])}</span></summary><ol class="tf-wu">${WU_COLS.map((k) => `<li><span class="mini">${esc(k)}</span><div>${esc(w[k])}</div></li>`).join('')}</ol><p class="mini"><b>Pass rule:</b> ${esc(w['Clearance pass rule'])}</p><p class="mini"><b>Red flags:</b> ${esc(w["Red flags (don't progress)"])}</p></details>`).join('') || '<p class="mini">No warm-up rows.</p>'}`],
    ['clear', `Clear for full ${esc(b)} play`, `The hardest action of the new sport is the final test. Clearance drills are those whose "Main sports" names ${esc(b)}'s family or the sport.`,
      `<p><b>Highest-intensity action:</b> ${esc(P.highest_action.a || '—')} <span class="mini">(${esc(a)})</span> → <b>${esc(P.highest_action.b || '—')}</b> <span class="mini">(${esc(b)}, ${src('Sport_Family_Groups')})</span></p>
       ${P.clearance.map((c) => `<details class="tf-it"><summary><span class="pill">${esc(c.id)} ${esc(c.title)}</span><span class="mini">matched “${esc(c.matched)}”</span></summary>${tfCard(c)}</details>`).join('') || '<p class="mini">No clearance drill names this sport.</p>'}
       ${P.atlas_b.map((x) => `<p class="mini"><b>Return-to-sport specifics (${esc(x.name)}):</b> ${esc(x.rts)}</p>`).join('')}`],
    ['fade', `What can fade`, `Trained for ${esc(a)} but not listed for ${esc(b)}. Keep any that the athlete still needs for health or another role.`,
      `<h4>Movements</h4>${itemList('moves', C.moves.only_in_a, E, a, b)}<h4>Qualities</h4>${itemList('qualities', C.qualities.only_in_a, E, a, b)}<h4>Injury exposure that drops</h4>${itemList('injuries', C.injuries.only_in_a, E, a, b)}<h4>Prehab that drops</h4>${itemList('prehab', C.prehab.only_in_a, E, a, b)}`],
  ];
  main.innerHTML = `${header('Sport → sport transfer', 'Moving an athlete between sports, or cross-training: which movements and qualities carry over, what is new, what fades, and the injury and prehab picture of the new sport. Open any item for its workbook detail; the step plan below turns it into an order of work.', 'PERFORMANCE')}
    <section class="card"><div class="bar">From ${await sportSelect('tf-a', a)} to ${await sportSelect('tf-b', b)}<span class="pill ${C.family.same ? 'ok' : ''}">${C.family.same ? 'same family' : `${esc(C.family.a)} → ${esc(C.family.b)}`}</span>
      <span class="pill acc">movement overlap ${C.overlap.base_movements ?? '—'}</span><span class="pill acc">quality overlap ${C.overlap.qualities ?? '—'}</span><a class="ghost-btn" href="#tf-plan">Step-by-step plan ↓</a></div><p class="fine">${esc(C.method)}</p></section>
    <div class="tr-grid">
      <section class="card s12"><div class="card-h"><h2>At a glance</h2>${src('Sports_Demands · Sport_Family')}</div>
        <div class="tf-glance">
          <table class="tt"><thead><tr><th></th><th>${esc(a)}</th><th>${esc(b)}</th></tr></thead><tbody>
            <tr><td class="mini">Type</td><td>${esc(sd.Type?.a)}</td><td>${esc(sd.Type?.b)}</td></tr>
            <tr><td class="mini">Energy systems</td><td>${esc(sd['Energy Systems (approx.)']?.a)}</td><td>${esc(sd['Energy Systems (approx.)']?.b)}</td></tr>
            <tr><td class="mini">Family · week</td><td>${esc(C.family.a)} · ${esc(P.week.a.schedule)}</td><td>${esc(C.family.b)} · ${esc(P.week.b.schedule)}</td></tr>
            <tr><td class="mini">Performer focus</td><td>${esc(sd['Ultimate-Performer Focus']?.a)}</td><td>${esc(sd['Ultimate-Performer Focus']?.b)}</td></tr></tbody></table>
          <div>${ov('moves', 'Movements', C.overlap.base_movements)}${ov('qualities', 'Qualities', C.overlap.qualities)}${ov('injuries', 'Injuries')}${ov('prehab', 'Prehab')}
            <p class="mini">Overlap is the share of all distinct items the two sports have in common. 1 = identical lists, 0 = nothing shared. It compares the workbook's lists, not performance.</p></div>
        </div>
        <div class="tf-legend">${Object.values(BUCKET).map(([lab, cls, why]) => `<div><span class="pill ${cls}">${lab}${lab === 'Carries over' ? '' : ' …'}</span><span class="mini">${esc(why(a, b))}</span></div>`).join('')}</div></section>
      ${bucketCard('Base movements', 'moves', C.moves, E, a, b, 'Anatomy_Map via movement words', 'Movements are found from words in each sport\'s Key Movements and Unique Skills text. Open one to see the muscles, tendons, ligaments, joint angles and line of force it loads.')}
      ${bucketCard('Physical qualities', 'qualities', C.qualities, E, a, b, 'Sports_Demands', 'Open a quality for what it is, how it adapts, the evidence-based dose, the program that trains it and the test that measures it.')}
      ${bucketCard('Injury exposure', 'injuries', C.injuries, E, a, b, 'Sports_Demands', 'Open an injury for its mechanism, how it is assessed, the prevention or rehab program and the clearance test.')}
      ${bucketCard('Prehab priorities', 'prehab', C.prehab, E, a, b, 'Sports_Demands', 'Open a prehab item for the program, its progression, when to advance or stop, and its evidence.')}
      <section class="card s12" id="tf-plan"><div class="card-h"><h2>Step-by-step: ${esc(a)} → ${esc(b)}</h2><span class="mini">8 steps · open each step, then each item</span></div>
        <div class="tf-stepnav">${steps.map(([id, t], i) => `<a href="#tf-step-${id}" data-step="${id}"><span class="tf-num">${i + 1}</span>${t}</a>`).join('')}</div>
        ${steps.map(([id, t, w, body], i) => stepHtml(i + 1, id, t, w, body, i === 0)).join('')}
        <details class="tf-it" style="margin-top:10px"><summary><span class="mini">How items are linked (app word map, reviewable)</span></summary><p class="mini">Each quality, injury or prehab word is matched against these patterns; every match adds its workbook rows. A missing link means no pattern matched, not that nothing exists.</p>${Object.entries(C.link_rules).map(([k, v]) => `<p class="mini"><b>${k}:</b> ${v.map((r) => `<code>${esc(r)}</code>`).join(' · ')}</p>`).join('')}</details></section>
      <section class="card s12"><div class="card-h"><h2>Side by side</h2>${src('Sports_Demands')}</div><table class="tt"><thead><tr><th></th><th>${esc(a)}</th><th>${esc(b)}</th></tr></thead><tbody>${C.side_by_side.map((r) => `<tr><td class="mini">${esc(r.field)}</td><td class="mini">${esc(r.a)}</td><td class="mini">${esc(r.b)}</td></tr>`).join('')}</tbody></table></section></div>`;
  $('#tf-a').onchange = (e) => go('transfer', e.target.value, b); $('#tf-b').onchange = (e) => go('transfer', a, e.target.value);
  main.querySelector('.bar a[href="#tf-plan"]').onclick = (e) => { e.preventDefault(); $('#tf-plan').scrollIntoView({ behavior: 'smooth' }); };
  main.querySelectorAll('.tf-stepnav a').forEach((x) => (x.onclick = (e) => { e.preventDefault(); const d = $(`#tf-step-${x.dataset.step}`); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  main.querySelectorAll('[data-ms]').forEach((btn) => (btn.onclick = () => {
    const name = btn.dataset.ms; location.hash = '#lab';
    let n = 0; const t = setInterval(() => {
      if (window.__studio?.start && window.__studio.moves().includes(name)) { clearInterval(t); window.__studio.start(name); document.querySelector('#ms-move')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      else if (++n > 120) clearInterval(t);
    }, 500);
  }));
}

// ================================================================= PLAYER DEVELOPMENT
function spark(series, th, low) {
  if (!series.length) return '<span class="mini">no tests</span>';
  const ys = series.map((s) => s[1]).concat(th != null ? [th] : []), mn = Math.min(...ys), mx = Math.max(...ys), W = 140, H = 34, X = (i) => (series.length === 1 ? W / 2 : 4 + (i * (W - 8)) / (series.length - 1)), Y = (v) => H - 4 - ((v - mn) / (mx - mn || 1)) * (H - 8);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${th != null ? `<line x1="0" x2="${W}" y1="${Y(th)}" y2="${Y(th)}" stroke="#ffc067" stroke-dasharray="3 3"/>` : ''}<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${series.map((s, i) => `${X(i)},${Y(s[1])}`).join(' ')}"/>${series.map((s, i) => `<circle cx="${X(i)}" cy="${Y(s[1])}" r="2.5" fill="${th == null ? 'var(--accent2)' : (low ? s[1] <= th : s[1] >= th) ? '#64e6a8' : '#ff8fa3'}"/>`).join('')}</svg>`;
}
async function player(main, args) {
  const sel = await athleteSelect('pl-a', args[0]);
  if (!sel.first) { main.innerHTML = header('Player development', '', 'PERFORMANCE') + `<section class="card">${sel.html}</section>`; return; }
  const P = await sci('player', { id: sel.first }), a = P.athlete;
  const lags = P.metrics.filter((m) => m.lag);
  main.innerHTML = `${header('Player development', 'One athlete: every gate metric with its trend, the next phase\'s threshold, the gap, and whether the last change is bigger than the test\'s measurement error. Load, injuries and the sport\'s targets alongside.', 'PERFORMANCE')}
    <section class="card"><div class="bar">${sel.html}<span class="pill acc">${esc(a.sport || 'General')}</span><b style="color:${STAGE_COL[String(P.phase)[0]]}">Phase ${esc(P.phase)}</b><span class="mini">${esc(P.phase_name || '')} → next ${esc(P.next_phase || '—')}</span>
      <span class="pill ${lags.length ? 'warn' : 'ok'}">${lags.length} lag${lags.length === 1 ? '' : 's'}</span><span class="mini">${P.n_tests} test${P.n_tests === 1 ? '' : 's'} · last ${esc(P.last_test || '—')}</span>
      <a class="ghost-btn" href="${href('insights', a.id)}">Interpretation &amp; program →</a><a class="ghost-btn" href="${href('athlete', a.id)}">Log a test</a></div></section>
    <div class="tr-grid"><section class="card s8"><div class="card-h"><h2>Gate metrics</h2>${src('Phase_Gates · Phase_Metrics · Testing_Protocols')}</div><div class="tt-wrap" style="max-height:none"><table class="tt"><thead><tr><th>Metric</th><th>Trend (dashed = next gate)</th><th>Now</th><th>Next gate</th><th>Gap</th><th>Last change</th><th>MDC95</th></tr></thead><tbody>
      ${P.metrics.map((m) => `<tr class="${m.lag ? 'hot' : ''}"><td><b>${esc(m.code)}</b><div class="mini">${esc(m.metric)} · ${esc(m.test || '')}</div></td><td>${spark(m.series, m.next_gate, m.dir === '<=')}</td><td class="num">${m.value ?? '—'}</td><td class="num">${m.next_gate != null ? `${esc(m.dir)} ${m.next_gate}` : '—'}</td>
        <td class="num ${m.lag ? 'bad' : ''}">${m.gap ?? '—'}</td><td class="num">${m.change != null ? (m.change > 0 ? '+' : '') + m.change : '—'}${m.change_beyond_error != null ? `<div class="mini">${m.change_beyond_error ? 'beyond error' : 'within error'}</div>` : ''}</td><td class="num" title="${esc(m.reliability)}">${m.mdc95 ?? '—'}</td></tr>`).join('')}
      </tbody></table></div><p class="fine">${esc(P.method)}</p></section>
      <section class="card s4"><div class="card-h"><h2>Load</h2>${src('athletes_api.monitor')}</div>
        <table class="tt"><tbody><tr><td>7-day load</td><td class="num">${P.load.last.acute ?? '—'}</td></tr><tr><td>28-day weekly mean</td><td class="num">${P.load.last.chronic ?? '—'}</td></tr><tr><td>Acute:chronic</td><td class="num">${P.load.last.acwr ?? '—'}</td></tr><tr><td>Monotony</td><td class="num">${P.load.last.monotony ?? '—'}</td></tr><tr><td>Strain</td><td class="num">${P.load.last.strain ?? '—'}</td></tr>
        <tr><td>Largest pain-free weekly rise</td><td class="num">${P.load.tolerance.largest_ok_increase_pct != null ? P.load.tolerance.largest_ok_increase_pct + '%' : '—'}</td></tr></tbody></table>
        ${P.load.flags.map((f) => `<div class="note warn" style="margin-top:6px">${esc(f)}</div>`).join('')}<p class="fine">${esc(P.load.method)}</p>
        <div class="card-h" style="margin-top:10px"><h2>${esc(a.sport || 'Sport')} targets</h2>${src('Sports_Demands')}</div><p class="mini">${esc(P.sport_targets)}</p><p class="mini"><b>Common injuries:</b> ${esc(P.sport_injuries)}</p><p class="mini"><b>Prehab:</b> ${esc(P.prehab)}</p>
        <div class="card-h" style="margin-top:10px"><h2>Injury history</h2></div>${P.injuries.map((i) => `<div class="mini">${esc(i.day)} · ${esc(i.region || '')} ${esc(i.condition || '')} · ${esc(i.status || '')}</div>`).join('') || '<p class="mini">none logged</p>'}</section></div>`;
  $('#pl-a').onchange = (e) => go('player', e.target.value);
}

// ================================================================= TRAINING -> TRAINING
async function trainings(main, args) {
  const sel = await athleteSelect('tr2-a', args[0]);
  if (!sel.first) { main.innerHTML = header('Training ↔ training', '', 'PERFORMANCE') + `<section class="card">${sel.html}</section>`; return; }
  const [af, at, bf, bt] = [args[1] || ago(13), args[2] || ago(7), args[3] || ago(6), args[4] || today()];
  const R = await sci('trainings', { id: sel.first, af, at, bf, bt });
  const K = [['sessions', 'Sessions'], ['load', 'Load (AU)'], ['per_week_load', 'Load per week (AU)'], ['minutes', 'Minutes'], ['rpe', 'Mean RPE'], ['monotony', 'Monotony'], ['strain', 'Strain'], ['pain', 'Mean pain'], ['readiness', 'Mean readiness']];
  const kinds = [...new Set([...Object.keys(R.a.kinds), ...Object.keys(R.b.kinds)])];
  main.innerHTML = `${header('Training ↔ training', 'Compare two training periods for one athlete: volume, intensity, variation, strain, pain and readiness, and where the load went.', 'PERFORMANCE')}
    <section class="card"><div class="bar">${sel.html} A <input type="date" class="tr-in" id="t-af" value="${af}"> – <input type="date" class="tr-in" id="t-at" value="${at}"> B <input type="date" class="tr-in" id="t-bf" value="${bf}"> – <input type="date" class="tr-in" id="t-bt" value="${bt}"><button class="primary small" id="t-go">Compare</button></div><p class="fine">${esc(R.method)}</p></section>
    <div class="tr-grid"><section class="card s7"><div class="card-h"><h2>Period A vs period B</h2></div><table class="tt"><thead><tr><th></th><th>A</th><th>B</th><th>Change</th></tr></thead><tbody>
      ${K.map(([k, l]) => `<tr><td>${l}</td><td class="num">${R.a[k] ?? '—'}</td><td class="num">${R.b[k] ?? '—'}</td><td class="num ${R.delta_pct[k] > 30 ? 'bad' : ''}">${R.delta_pct[k] != null ? (R.delta_pct[k] > 0 ? '+' : '') + R.delta_pct[k] + '%' : '—'}</td></tr>`).join('')}</tbody></table></section>
      <section class="card s5"><div class="card-h"><h2>Where the load went</h2></div>${kinds.map((k) => { const x = R.a.kinds[k] || 0, y = R.b.kinds[k] || 0, m = Math.max(1, ...kinds.map((q) => Math.max(R.a.kinds[q] || 0, R.b.kinds[q] || 0))); return `<div class="comp" style="grid-template-columns:110px 1fr"><span class="mini">${esc(k)}</span><div><span class="vbar"><i style="width:${(100 * x) / m}%;background:var(--accent2)"></i></span><span class="vbar"><i style="width:${(100 * y) / m}%;background:var(--accent)"></i></span><div class="mini">A ${fmt(Math.round(x))} · B ${fmt(Math.round(y))} AU</div></div></div>`; }).join('') || '<p class="muted">No sessions in either period.</p>'}</section></div>`;
  $('#tr2-a').onchange = (e) => go('trainings', e.target.value, af, at, bf, bt);
  $('#t-go').onclick = () => go('trainings', $('#tr2-a').value, $('#t-af').value, $('#t-at').value, $('#t-bf').value, $('#t-bt').value);
}

// ================================================================= INTERPRETATION + PROGRAM
function actionsHtml(x) {
  if (!x || (!x.programs?.length && !x.methods?.length && !x.science?.length && !x.sport_drill)) return '';
  return `<div class="mini" style="margin-top:6px">${x.sport_drill ? `<div><b>Sport drill (${esc(x.sport_drill.level)}):</b> ${esc(x.sport_drill.drill)} · easier: ${esc(x.sport_drill.alt_easier)}</div>` : ''}
    ${x.programs?.length ? `<div><b>Programs:</b> ${x.programs.map((p) => `${esc(p.id)} ${esc(p.program)} <small>(${esc(p.duration)})</small>`).join(' · ')}</div>` : ''}
    ${x.methods?.length ? `<div><b>Methods allowed in this phase:</b> ${x.methods.map((m) => `${esc(m.method)} <small>${esc(m.dose)}, evidence ${esc(m.evidence)}</small>`).join(' · ')}</div>` : ''}
    ${x.science?.length ? `<div><b>Science:</b> ${x.science.map((s) => `<span title="${esc(s.refs)}">${esc(s.id)} ${esc(s.concept)} <small>(${esc(s.evidence)})</small></span>`).join(' · ')}</div>` : ''}</div>`;
}
async function insights(main, args) {
  const sel = await athleteSelect('in-a', args[0]);
  if (!sel.first) { main.innerHTML = header('Interpretation & program', '', 'PERFORMANCE') + `<section class="card">${sel.html}</section>`; return; }
  const weeks = +(args[1] || 4), [I, P] = await Promise.all([sci('interpret', { id: sel.first }), sci('plan', { id: sel.first, weeks })]);
  main.innerHTML = `${header('Interpretation & development program', 'Rule-based reading of the athlete\'s tests, load and history, each finding with its rule, its source and matched actions from the workbook; then a development block built from the largest gaps.', 'PERFORMANCE')}
    <section class="card"><div class="bar">${sel.html}<b style="color:${STAGE_COL[String(I.phase)[0]]}">Phase ${esc(I.phase)}</b><span class="mini">next ${esc(I.next_phase || '—')}</span>
      <label class="mini">Weeks <select class="tr-sel" id="in-w">${[2, 3, 4, 6, 8, 12].map((w) => `<option ${w === weeks ? 'selected' : ''}>${w}</option>`).join('')}</select></label>
      <a class="ghost-btn" href="${href('player', I.athlete.id)}">Player development</a></div><p class="fine">${esc(I.note)}</p></section>
    <div class="tr-grid"><section class="card s12"><div class="card-h"><h2>Findings</h2><small>${I.findings.length}</small></div>
      ${I.findings.map((f) => `<div class="note ${LV[f.level][0]}" style="margin:6px 0"><span class="pill ${LV[f.level][0]}">${LV[f.level][1]}</span> <b>${esc(f.finding)}</b><div class="mini">Rule: ${esc(f.rule)} · Source: ${esc(f.source)}</div>${actionsHtml(f.actions)}</div>`).join('') || '<p class="muted">No findings.</p>'}</section>
      <section class="card s12"><div class="card-h"><h2>Development program · ${P.weeks.length} weeks</h2>${src('Load_Schedule · Phase_System · Program_Library · Elite_Methods · Training_Science · Sport_Drills')}</div>
        <p class="mini"><b>Phase aim:</b> ${esc(P.phase_aim || '—')} · <b>RPE target:</b> ${esc(P.rpe_target || '—')} · <b>Sessions/week:</b> ${esc(P.sessions_per_week || '—')} · <b>Emphasis:</b> ${P.lags.map((l) => `${esc(l.code)} (gap ${l.gap})`).join(', ') || 'no lags: follow the phase plan'}</p>
        ${P.weeks.map((w) => `<details ${w.week === 1 ? 'open' : ''} style="margin:6px 0"><summary><b>Week ${w.week}</b> · target ${w.target_load != null ? fmt(w.target_load) + ' AU' : '—'}${w.cap_from_tolerance != null ? ` <small>(cap from tolerance ${fmt(w.cap_from_tolerance)})</small>` : ''}${w.retest.length ? ' · <span class="pill warn">retest</span>' : ''}</summary>
          <table class="tt"><thead><tr><th>Day</th><th>Focus</th><th>Main content</th><th>AU</th><th>Intensity</th></tr></thead><tbody>${w.days.map((d) => `<tr><td>${esc(d['Day label'] || d.Day)}</td><td class="mini">${esc(d['Session focus'])}</td><td class="mini">${esc(d['Main content'])}</td><td class="num">${esc(d['Target load (AU)'])}</td><td class="mini">${esc(d.Intensity)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No load schedule for this sport and stage.</td></tr>'}</tbody></table>
          ${w.emphasis.map((e) => `<div class="note" style="margin-top:6px"><b>${esc(e.code)} · ${esc(e.metric)}</b> (gap ${e.gap})${actionsHtml(e)}</div>`).join('')}
          ${w.retest.length ? `<div class="note warn">Retest: ${w.retest.map((r) => `${esc(r.code)} (${esc(r.protocol)} ${esc(r.test)})`).join(' · ')}</div>` : ''}</details>`).join('')}
        <p class="fine">${esc(P.method)}</p></section></div>`;
  $('#in-a').onchange = (e) => go('insights', e.target.value, weeks); $('#in-w').onchange = (e) => go('insights', $('#in-a').value, e.target.value);
}

// ================================================================= SQUAD LEARNING
async function squad(main, args) {
  const s = args[0] || '', C = await sci('cohort', { sport: s });
  main.innerHTML = `${header('Squad learning', 'What the group\'s data shows: where athletes sit on each test, the smallest worthwhile change for this group, and how each program has moved the tests of the athletes who did it.', 'PERFORMANCE')}
    <section class="card"><div class="bar"><select class="tr-sel" id="sq-s"><option value="">All sports</option>${(await sci('sports')).map((x) => `<option ${x.sport === s ? 'selected' : ''}>${esc(x.sport)}</option>`).join('')}</select><span class="pill acc">${C.athletes} athletes</span></div><p class="fine">${esc(C.method)}</p></section>
    <div class="tr-grid"><section class="card s6"><div class="card-h"><h2>Tests across the squad</h2></div><table class="tt"><thead><tr><th>Metric</th><th>n</th><th>Mean</th><th>SD</th><th>Range</th><th>SWC</th></tr></thead><tbody>${C.tests.map((t) => `<tr><td><b>${esc(t.code)}</b><div class="mini">${esc(t.metric)}</div></td><td class="num">${t.n}</td><td class="num">${t.mean}</td><td class="num">${t.sd ?? '—'}</td><td class="num">${t.min}–${t.max}</td><td class="num">${t.swc ?? '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No tests logged yet.</td></tr>'}</tbody></table></section>
      <section class="card s6"><div class="card-h"><h2>Program responses</h2></div><table class="tt"><thead><tr><th>Program</th><th>Metric</th><th>n</th><th>Mean change</th></tr></thead><tbody>${C.responses.map((r) => `<tr><td>${esc(r.program)}</td><td>${esc(r.code)}</td><td class="num">${r.n}</td><td class="num">${r.mean_change > 0 ? '+' : ''}${r.mean_change}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No athlete has tests both before and after a program assignment yet.</td></tr>'}</tbody></table></section></div>`;
  $('#sq-s').onchange = (e) => go('squad', e.target.value);
}
