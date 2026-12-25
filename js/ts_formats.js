// Training 4D -> High performance -> Program formats + Program designer.
// Formats: splits, set structures, conditioning, recovery and rest days, mindset, group / individual set-ups,
// nutrition phases and training styles. What each one is and why it is used is shown only in sentences quoted
// unchanged from open-access articles (data/anatomy_lab/performance/performance.json, "format:<group>" entries,
// tools/performance_build.py FORMATS). "Discussed in N articles" counts the open-access sport articles that name it;
// it is a measure of how much the open literature talks about a format, not of quality or of gym popularity.
// Designer: a program = phases (weeks, goal, rep range, split, nutrition numbers, reasoning) and days (exercises with
// A1/A2 labels, sets, reps, rest, format). Every number is the user's own; the templates are day layouts to edit.
// "Your 4-month plan" is the owner's post entered as written (not a source). Plans stay in this browser.
import { esc, fmt, go, href, header, PAL } from './training.js';

const $ = (s, r = document) => r.querySelector(s);
let D = null;
async function data() {
  if (D) return D;
  const r = await fetch('/Vivarta_4D/rt/performance/performance.json'); if (!r.ok) throw new Error('High-performance data not built (tools/performance_build.py)');
  D = await r.json(); return D;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const GROUPS = [
  ['split', 'Splits', 'How the week is divided: whole body, upper / lower, push / pull / legs, body parts, frequency.'],
  ['set', 'Set formats', 'How sets are organised: straight, A1/A2 supersets, circuits, drop sets, clusters, tempo, failure.'],
  ['cond', 'Conditioning', 'Energy-system work: HIIT, sprint intervals, repeated sprints, tempo, steady state, games.'],
  ['recovery', 'Rest & recovery', 'Rest days, active recovery (rest with light activity), deloads, sleep.'],
  ['mind', 'Mindset', 'Goals, imagery, self-talk, motivation, attention and the coach-athlete relationship.'],
  ['setup', 'Group / individual', 'Group sessions, individualised programmes, supervision.'],
  ['nutrition', 'Nutrition phases', 'Deficit, reverse diet, surplus, diet breaks, protein, recomposition.'],
  ['style', 'Training styles', 'Powerlifting, weightlifting, bodybuilding, calisthenics, kettlebells, strongman, hybrid, Pilates, yoga.'],
];
const FORMATS = () => D.methods.filter((m) => String(m.kind).startsWith('format:')).map((m) => ({ ...m, group: m.kind.slice(7) }));
const METHOD = (n) => D.methods.find((m) => m.name === n);
const ref = (pid) => D.refs[pid] || { pmcid: pid, title: pid, url: `https://pmc.ncbi.nlm.nih.gov/articles/${pid}/`, lic: '', year: '', journal: '' };
const quote = (q) => { const r = ref(q.pmcid); return `<blockquote class="hp-q">“${esc(q.text)}”<small>${q.sec ? `${esc(q.sec)} · ` : ''}${esc(r.title)} (${esc(r.journal)}, ${esc(r.year)}), <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(q.pmcid)}</a> · ${esc(r.lic)}</small></blockquote>`; };

export async function page(p, main, args) {
  try { await data(); } catch (e) { main.innerHTML = `<section class="card"><p class="muted">${esc(e.message)}</p></section>`; return; }
  if (p === 'hp-formats') return explorer(main, args);
  if (p === 'hp-program') return builder(main, args);
}

// ================================================================= FORMAT EXPLORER
function explorer(main, args) {
  const F = FORMATS();
  if (!F.length) { main.innerHTML = `${header('Program formats', '')}<section class="card"><p class="muted">Formats are not in this build of the data yet (run tools/performance_build.py).</p></section>`; return; }
  const g = store.get('hp-fg', 'split');
  const sel = F.find((f) => f.name === args[0]) || F.find((f) => f.group === g) || F[0];
  const grp = sel.group;
  const list = F.filter((f) => f.group === grp);
  const max = Math.max(...F.map((f) => f.n_articles), 1);
  main.innerHTML = `${header('Program formats', `Splits, set formats, conditioning, rest and recovery, mindset, group and individual set-ups, nutrition phases and training styles. What each is and why it is used is shown only in sentences quoted from open-access articles (pool of ${fmt(D.pool_size)} sport and training articles). Build your own program with them in the <a href="${href('hp-program')}">Program designer</a>.`, `<a href="${href('hp')}">High performance</a> › program formats`)}
    <section class="card"><div class="hp-chips">${GROUPS.map(([k, n, d]) => `<button class="chip-btn ${k === grp ? 'on' : ''}" data-g="${k}" title="${esc(d)}">${esc(n)} <small>${F.filter((f) => f.group === k).length}</small></button>`).join('')}</div>
      <p class="fine muted" style="margin:6px 0 0">${esc(GROUPS.find((x) => x[0] === grp)?.[2] || '')}</p>
      <div class="hp-chips" style="margin-top:8px">${list.map((f) => `<a class="chip-btn ${f === sel ? 'on' : ''}" href="${href('hp-formats', f.name)}">${esc(f.name)} <small>${f.n_articles}</small></a>`).join('')}</div></section>
    <div class="hp-two"><section class="card"><h3>${esc(sel.name)}</h3>
      <p class="fine muted">Named in ${fmt(sel.n_sentences_found)} sentences in ${fmt(sel.n_articles)} open-access articles; ${sel.quotes.length} shown, sentences that say what it is first, at most two per article.</p>
      ${sel.quotes.map(quote).join('') || '<p class="muted">No sentence found in the open-access pool. Nothing is written in its place.</p>'}
      <p><button class="btn" id="fx-use">Use in my program →</button></p></section>
    <section class="card"><h3>How often the open literature discusses each format</h3><p class="fine muted">Articles in the pool that name the format (all groups). A count of discussion, not a ranking of quality or of how many people train this way.</p>
      <div id="fx-pop"></div></section></div>`;
  $('#fx-pop').innerHTML = popChart(F, max, sel);
  main.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { store.set('hp-fg', b.dataset.g); const f = F.find((x) => x.group === b.dataset.g); go('hp-formats', f.name); }));
  $('#fx-use').onclick = () => { const P = progStore(); const p = P.list.find((x) => x.id === P.cur) || P.list[0]; const ph = p.phases[0]; if (!ph.formats.includes(sel.name)) ph.formats.push(sel.name); saveProg(P); go('hp-program'); };
}
function popChart(F, max, sel) {
  const rows = [...F].sort((a, b) => b.n_articles - a.n_articles);
  const W = 520, rh = 17, lw = 230, H = rows.length * rh + 24;
  const gi = (g) => GROUPS.findIndex((x) => x[0] === g);
  return `<svg class="hp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Articles per format">
    ${rows.map((f, i) => { const w = Math.max(2, (W - lw - 50) * f.n_articles / max); const y = 8 + i * rh;
      return `<a href="${href('hp-formats', f.name)}"><text x="${lw - 6}" y="${y + 11}" text-anchor="end" font-size="10.5" fill="${f === sel ? '#fff' : 'var(--muted)'}">${esc(f.name.length > 38 ? f.name.slice(0, 37) + '…' : f.name)}</text>
        <rect x="${lw}" y="${y + 2}" width="${w}" height="${rh - 5}" rx="3" fill="${PAL[gi(f.group) % PAL.length]}" opacity="${f === sel ? 1 : 0.7}"/><text x="${lw + w + 4}" y="${y + 11}" font-size="10" fill="var(--muted)">${f.n_articles}</text></a>`; }).join('')}
  </svg><div class="hp-chips fine">${GROUPS.map(([k, n], i) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${PAL[i % PAL.length]}"></i> ${esc(n)}</span>`).join(' ')}</div>`;
}

// ================================================================= PROGRAM BUILDER
const DAY_TYPES = { strength: ['Strength', '#6fd3ff'], cond: ['Conditioning', '#ffc067'], run: ['Run', '#ff8fa3'], active: ['Active recovery', '#64e6a8'], rest: ['Rest', '#6b7a90'], skill: ['Skill / sport', '#b49bff'] };
const FMTS = ['straight', 'superset (A1/A2)', 'tri-set', 'giant set', 'circuit', 'drop set', 'rest-pause', 'cluster', 'pyramid', 'wave', 'EMOM', 'AMRAP', 'interval', 'continuous', 'complex / contrast'];
const R = (lab, ex, sets = '', reps = '', rest = '', fm = 'straight', note = '') => ({ lab, ex, sets, reps, rest, fmt: fm, note });
const Day = (name, type, focus, rows = []) => ({ name, type, focus, rows });
const ul4 = (repsNote) => [
  Day('Day 1', 'strength', 'Upper (push + pull)', [R('A1', 'Horizontal push', '', repsNote, '', 'superset (A1/A2)'), R('A2', 'Horizontal pull', '', repsNote, '', 'superset (A1/A2)'), R('B1', 'Vertical push', '', repsNote, '', 'superset (A1/A2)'), R('B2', 'Vertical pull', '', repsNote, '', 'superset (A1/A2)')]),
  Day('Day 2', 'strength', 'Lower (squat focus)', [R('A1', 'Squat', '', repsNote), R('B1', 'Split squat', '', repsNote), R('C1', 'Leg extension', '', repsNote), R('C2', 'Calf raise', '', repsNote, '', 'superset (A1/A2)')]),
  Day('Day 3', 'cond', 'Cardio', [R('', 'Cardio session', '', '', '', 'continuous')]),
  Day('Day 4', 'strength', 'Upper (push + pull)', [R('A1', 'Incline push', '', repsNote, '', 'superset (A1/A2)'), R('A2', 'Row', '', repsNote, '', 'superset (A1/A2)')]),
  Day('Day 5', 'strength', 'Lower (hinge focus)', [R('A1', 'Deadlift / hinge', '', repsNote), R('B1', 'Romanian deadlift', '', repsNote), R('C1', 'Hip thrust', '', repsNote), R('D1', 'Hamstring curl', '', repsNote)]),
  Day('Day 6', 'cond', 'Cardio (optional 2nd)', [R('', 'Cardio session (optional)', '', '', '', 'continuous')]),
  Day('Day 7', 'rest', 'Rest'),
];
// the owner's post, entered as written (exercise names and prescriptions unchanged; blanks where the post gives none)
function postPlan() {
  const p1 = { name: 'Fat loss', weeks: 8, goal: 'Fat loss', reps: '8-12', kcal: { mode: 'deficit', lo: 600, hi: 600, step: '' }, protein: [2, 2], fat: [0.7, 0.7], food: 'Whole foods 90% of the time',
    why: 'From the post: "Eating in a 600+ deficit to burn as much fat as possible in 8 weeks." 4 strength + 1-2 cardio sessions weekly; carbs fill the rest.', mind: '', formats: ['Upper / lower split', 'Energy deficit for fat loss', 'Protein intake for training', 'Supersets and paired sets (A1/A2)'], days: ul4('8-12') };
  const p2 = { name: 'Reverse diet', weeks: 4, goal: 'Reverse diet', reps: '6-10', kcal: { mode: 'reverse', lo: 100, hi: 200, step: 'weekly' }, protein: [2, 2], fat: [0.75, 0.75], food: 'Whole foods 90% of the time',
    why: 'From the post: "Calories go up 100-200 weekly until you\'re at your new maintenance."', mind: '', formats: ['Reverse dieting', 'Upper / lower split', 'Protein intake for training'], days: ul4('6-10') };
  const p3 = { name: 'Lean gain', weeks: 8, goal: 'Lean gain', reps: '4-8', kcal: { mode: 'surplus', lo: 200, hi: 300, step: '' }, protein: [1.8, 2], fat: [0.7, 1], food: '95% whole foods',
    why: 'From the post: "Eat in a 200-300 surplus and enter a lean gain phase. Building as much lean muscle mass as possible while keeping fat off. Every 6-8 weeks have a 7-10 day mini cut to maintain low body fat %." 5x strength, 2x conditioning.',
    minicut: { every: 7, days: 9 }, mind: '', formats: ['Energy surplus and lean gain', 'Diet breaks, refeeds and intermittent restriction', 'Push / pull / legs', 'High-intensity interval training (HIIT)', 'Concurrent training and interference'],
    days: [
      Day('Day 1', 'strength', 'Upper push (chest, shoulders, triceps)', [R('A1', 'DB bench press', '', '', '', 'superset (A1/A2)'), R('A2', 'DB push press', '', '', '', 'superset (A1/A2)'), R('B1', 'Incline DB bench press', '', '', '', 'superset (A1/A2)'), R('B2', 'DB lateral raise', '', '', '', 'superset (A1/A2)'),
        R('C1', 'DB seated shoulder press', '', '10-12', '', 'superset (A1/A2)'), R('C2', 'Tricep extension', '', '10-12', '', 'superset (A1/A2)'), R('Core', 'Cable ab crunch'), R('Core', 'Hanging leg raise'), R('ESD', 'Sprint', '5', '40 s', '20 s', 'interval')]),
      Day('Day 2', 'strength', 'Upper pull (back, biceps) + run', [R('A1', 'Weighted pull up', '', '', '', 'superset (A1/A2)'), R('A2', 'DB bicep curl', '', '', '', 'superset (A1/A2)'), R('B1', 'Seated row', '', '', '', 'superset (A1/A2)'), R('B2', 'Three point DB row', '', '', '', 'superset (A1/A2)'),
        R('C1', 'Lat pull down', '', '', '', 'superset (A1/A2)'), R('C2', 'DB bicep curl', '', '', '', 'superset (A1/A2)'), R('D1', 'Seated bicep curl', '', '', '', 'superset (A1/A2)'), R('D2', 'DB hammer curl', '', '', '', 'superset (A1/A2)'), R('ESD', 'Sprint', '10', '20 s', '10 s', 'interval')]),
      Day('Day 3', 'run', 'Run', [R('', '5-6 km race-pace run', '1', '5-6 km', '', 'continuous')]),
      Day('Day 4', 'strength', 'Lower push (squat focus)', [R('A1', 'Back squat'), R('B1', 'DB split squat'), R('C1', 'Leg extension', '', '', '', 'superset (A1/A2)'), R('C2', 'S/L calf raise', '', '', '', 'superset (A1/A2)'),
        R('Core', 'Kneeling Pallof press', '', '12'), R('Core', 'Kneeling ab chop', '', '12'), R('ESD', 'Sprint', '6', '90 s', '45 s', 'interval')]),
      Day('Day 5', 'strength', 'Upper push & pull (full upper body)', [R('A1', 'DB bench press', '', '', '', 'superset (A1/A2)'), R('A2', 'DB bent over row', '', '', '', 'superset (A1/A2)'), R('B1', 'Incline DB bench press', '', '', '', 'superset (A1/A2)'), R('B2', 'Incline DB row', '', '', '', 'superset (A1/A2)'),
        R('C1', 'Barbell strict press', '', '', '', 'superset (A1/A2)'), R('C2', 'Chin up', '', '', '', 'superset (A1/A2)'), R('Core', 'Hollow hold'), R('Core', 'Plank'), R('ESD', 'Rower sprint', '8', '30 s', '15 s', 'interval')]),
      Day('Day 6', 'strength', 'Lower pull (hinge focus)', [R('A1', 'Trap bar deadlift'), R('B1', 'BB RDL'), R('C1', 'BB hip thrust'), R('D1', 'S/L hamstring curl'), R('ESD', 'Intervals', '6', '90 s on', '45 s', 'interval')]),
      Day('Day 7', 'cond', 'Interval session', [R('', '800 m repeats', '5', '800 m', '90 s', 'interval'), R('', '400 m repeats', '5', '400 m', '90 s', 'interval')]),
    ] };
  return { id: 'post', name: 'Your 4-month plan (from your post)', bw: 80, maint: 2600, origin: 'Entered from the owner\'s post as written; not a source. Change anything.', phases: [p1, p2, p3] };
}
const T = (id, name, desc, formats, days, extra = {}) => ({ id, name, desc, formats, days, ...extra });
const P_ = (n) => R('', n);
const TEMPLATES = [
  T('scratch', 'From scratch: 2-3 full-body days', 'Whole-body sessions with rest days between; each main pattern once per session.', ['Full-body sessions', 'Training frequency', 'Straight (traditional) sets', 'Goal setting'],
    [Day('Mon', 'strength', 'Full body A', ['Squat pattern', 'Horizontal push', 'Hinge pattern', 'Horizontal pull', 'Carry', 'Trunk'].map(P_)), Day('Tue', 'active', 'Walk / mobility'), Day('Wed', 'strength', 'Full body B', ['Split squat', 'Vertical push', 'Hip thrust', 'Vertical pull', 'Trunk'].map(P_)), Day('Thu', 'rest', 'Rest'), Day('Fri', 'strength', 'Full body A', ['Squat pattern', 'Horizontal push', 'Hinge pattern', 'Horizontal pull'].map(P_)), Day('Sat', 'active', 'Light activity'), Day('Sun', 'rest', 'Rest')]),
  T('ul4', 'Upper / lower, 4 days', 'Two upper and two lower days; each region twice a week.', ['Upper / lower split', 'Training frequency', 'Supersets and paired sets (A1/A2)'], ul4('')),
  T('ppl6', 'Push / pull / legs, 6 days', 'Push, pull and legs, each twice a week, one rest day.', ['Push / pull / legs', 'Training frequency', 'Bodybuilding'],
    [Day('Mon', 'strength', 'Push', ['Bench press', 'Overhead press', 'Incline press', 'Lateral raise', 'Triceps'].map(P_)), Day('Tue', 'strength', 'Pull', ['Pull up', 'Row', 'Rear delt', 'Biceps'].map(P_)), Day('Wed', 'strength', 'Legs', ['Squat', 'RDL', 'Leg press', 'Calf raise'].map(P_)),
      Day('Thu', 'strength', 'Push', []), Day('Fri', 'strength', 'Pull', []), Day('Sat', 'strength', 'Legs', []), Day('Sun', 'rest', 'Rest')]),
  T('pplul5', 'Push / pull / legs + upper / lower, 5 days', 'Three PPL days then an upper and a lower day.', ['Push / pull / legs', 'Upper / lower split', 'Training frequency'],
    [Day('Mon', 'strength', 'Push'), Day('Tue', 'strength', 'Pull'), Day('Wed', 'strength', 'Legs'), Day('Thu', 'rest', 'Rest'), Day('Fri', 'strength', 'Upper'), Day('Sat', 'strength', 'Lower'), Day('Sun', 'active', 'Active recovery')]),
  T('bp5', 'Body-part split, 5 days', 'One or two muscle groups per day, each trained once a week.', ['Body-part (split) routines', 'Training frequency', 'Bodybuilding', 'Drop sets'],
    [Day('Mon', 'strength', 'Chest'), Day('Tue', 'strength', 'Back'), Day('Wed', 'strength', 'Legs'), Day('Thu', 'strength', 'Shoulders'), Day('Fri', 'strength', 'Arms'), Day('Sat', 'active', 'Light activity'), Day('Sun', 'rest', 'Rest')]),
  T('pl4', 'Powerlifting-style, 4 days', 'Squat, bench press and deadlift practised several times a week with variations.', ['Powerlifting', 'Undulating periodisation', 'Autoregulation: RPE, RIR, APRE', 'Wave loading'],
    [Day('Mon', 'strength', 'Squat + bench', ['Back squat', 'Bench press', 'Row'].map(P_)), Day('Tue', 'rest', 'Rest'), Day('Wed', 'strength', 'Deadlift + bench variation', ['Deadlift', 'Close-grip bench', 'Pull up'].map(P_)), Day('Thu', 'active', 'Mobility'),
      Day('Fri', 'strength', 'Squat variation + bench', ['Pause squat', 'Bench press', 'Accessories'].map(P_)), Day('Sat', 'strength', 'Deadlift variation + press', ['Deficit deadlift', 'Overhead press'].map(P_)), Day('Sun', 'rest', 'Rest')]),
  T('wl', 'Weightlifting-style, 4-5 days', 'Snatch, clean and jerk and their pulls and squats.', ['Olympic weightlifting', 'Complex and contrast training', 'Cluster sets'],
    [Day('Mon', 'strength', 'Snatch + squat', ['Snatch', 'Snatch pull', 'Back squat'].map(P_)), Day('Tue', 'strength', 'Clean & jerk', ['Clean and jerk', 'Front squat'].map(P_)), Day('Wed', 'active', 'Mobility'), Day('Thu', 'strength', 'Snatch variation', ['Hang snatch', 'Overhead squat'].map(P_)),
      Day('Fri', 'strength', 'Clean variation + jerk', ['Power clean', 'Jerk', 'Clean pull'].map(P_)), Day('Sat', 'skill', 'Technique'), Day('Sun', 'rest', 'Rest')]),
  T('hybrid', 'Hybrid athlete (HYROX-style)', 'Strength days and running / erg days in the same week.', ['Hybrid / concurrent athletes (HYROX-style)', 'Concurrent training and interference', 'Threshold and tempo running', 'Low-intensity steady state (zone 2, LSD)'],
    [Day('Mon', 'strength', 'Lower strength'), Day('Tue', 'run', 'Threshold run'), Day('Wed', 'strength', 'Upper strength'), Day('Thu', 'cond', 'Erg intervals'), Day('Fri', 'strength', 'Full body + sleds / carries'), Day('Sat', 'run', 'Long easy run'), Day('Sun', 'rest', 'Rest')]),
  T('team', 'Team sport in season: 2 micro-doses', 'Short strength doses around matches and training.', ['Microdosing and minimal effective dose', 'Training frequency', 'Small-sided games', 'Post-activation performance enhancement'],
    [Day('MD+1', 'active', 'Recovery'), Day('MD+2', 'strength', 'Micro-dose strength A (15-20 min)'), Day('MD-4', 'skill', 'Team training'), Day('MD-3', 'strength', 'Micro-dose power B (15 min)'), Day('MD-2', 'skill', 'Team training'), Day('MD-1', 'skill', 'Activation / speed'), Day('MD', 'skill', 'Match')]),
  T('group', 'Group class: stations', 'A circuit of stations; athletes rotate on a clock.', ['Group-based training', 'Circuit training', 'EMOM and AMRAP', 'High-intensity functional training (CrossFit-style)'],
    [Day('Mon', 'cond', 'Station circuit', ['Station 1: squat', 'Station 2: push', 'Station 3: hinge', 'Station 4: pull', 'Station 5: carry', 'Station 6: erg'].map((n) => R('', n, '', '', '', 'circuit'))), Day('Wed', 'cond', 'EMOM', []), Day('Fri', 'cond', 'Partner AMRAP', [])]),
  T('cal', 'Calisthenics, 4 days', 'Bodyweight progressions for push, pull, legs and skills.', ['Calisthenics and bodyweight training', 'Isometric training', 'Upper / lower split'],
    [Day('Mon', 'strength', 'Push', ['Push up progression', 'Dip progression', 'Handstand practice'].map(P_)), Day('Tue', 'strength', 'Pull', ['Pull up progression', 'Row progression'].map(P_)), Day('Wed', 'rest', 'Rest'), Day('Thu', 'strength', 'Legs', ['Pistol squat progression', 'Nordic curl progression'].map(P_)), Day('Fri', 'skill', 'Skills + core'), Day('Sat', 'active', 'Mobility'), Day('Sun', 'rest', 'Rest')]),
  T('endur', 'Endurance runner + 2 strength days', 'Mostly easy running, a few hard sessions, two strength days.', ['Polarised and pyramidal intensity distribution', 'Low-intensity steady state (zone 2, LSD)', 'Threshold and tempo running', 'Concurrent training and interference'],
    [Day('Mon', 'run', 'Easy run'), Day('Tue', 'run', 'Intervals'), Day('Wed', 'strength', 'Strength A'), Day('Thu', 'run', 'Easy run'), Day('Fri', 'strength', 'Strength B'), Day('Sat', 'run', 'Long run'), Day('Sun', 'rest', 'Rest')]),
];
const QUESTIONS = ['What is the goal of this phase, and how will you measure it?', 'Why this split for this person and schedule?', 'Why this rep range and these set formats?', 'How will load or volume progress week to week?', 'Where are the rest and light-activity days, and why there?', 'What would make you change the plan (fatigue, pain, missed sessions, results)?', 'Group or individual: what changes for each athlete?', 'What mindset or coaching cue matters most in this phase?'];

function newPhase(n = 'Phase') { return { name: n, weeks: 4, goal: '', reps: '', kcal: { mode: 'maintenance', lo: 0, hi: 0, step: '' }, protein: [1.6, 2], fat: [0.8, 1], food: '', why: '', mind: '', formats: [], days: ul4('') }; }
function progStore() {
  const P = store.get('hp-programs', null);
  if (P?.list?.length) return P;
  const p = postPlan(); return { cur: p.id, list: [p] };
}
const saveProg = (P) => store.set('hp-programs', P);
const kcalOf = (p, ph, wkInPhase) => {
  const k = ph.kcal || {}; const m = +p.maint || 0; const mid = ((+k.lo || 0) + (+k.hi || 0)) / 2;
  if (k.mode === 'deficit') return m - mid; if (k.mode === 'surplus') return m + mid;
  if (k.mode === 'reverse') { const prev = p.phases[p.phases.indexOf(ph) - 1]; const start = prev && prev.kcal?.mode === 'deficit' ? m - ((+prev.kcal.lo + +prev.kcal.hi) / 2) : m; return Math.min(m, start + mid * (wkInPhase + 1)); }
  return m;
};
const PG = [['Conditioning', /sprint|\brun\b|running|rower|\berg\b|interval|cardio|800 m|400 m|bike|repeats/i], ['Squat', /squat|leg press|leg extension|pistol/i], ['Hinge', /deadlift|rdl|hinge|hip thrust|hamstring|nordic|good morning|swing|clean pull|snatch pull|pull-through/i], ['Single leg', /split|lunge|step|s\/l|single|pistol/i], ['Horizontal push', /bench|push up|press-up|dip|chest|incline/i],
  ['Vertical push', /overhead|shoulder press|push press|strict press|jerk|handstand|lateral raise/i], ['Horizontal pull', /row/i], ['Vertical pull', /pull up|pull-up|chin|lat pull|pulldown/i], ['Arms', /curl|tricep|hammer/i], ['Trunk', /core|plank|crunch|leg raise|hollow|pallof|chop|trunk/i], ['Calf', /calf/i]];
const pg = (n) => (PG.find(([, r]) => r.test(n || '')) || ['Other'])[0];

function builder(main) {
  const P = progStore();
  let p = P.list.find((x) => x.id === P.cur) || P.list[0];
  let phi = 0, dayi = 0;
  const save = () => saveProg(P);
  main.innerHTML = `${header('Program designer', 'Phases, weekly splits, sessions, nutrition numbers and your reasoning in one editable plan. Start from your 4-month plan or a template, change anything, and check each choice against quoted evidence. Every number here is yours; templates are day layouts, not prescriptions.', `<a href="${href('hp')}">High performance</a> › <a href="${href('hp-formats')}">program formats</a> › designer`)}
    <section class="card"><div class="bar hp-bar"><select class="tr-sel" id="pb-sel"></select><input class="tr-in" id="pb-name" style="width:240px" aria-label="Program name">
      <label>Body weight (kg) <input class="tr-in" type="number" id="pb-bw" style="width:70px"></label><label>Maintenance (kcal) <input class="tr-in" type="number" id="pb-mt" style="width:80px"></label>
      <span style="flex:1"></span><button class="ghost-btn" id="pb-new">New from template…</button><button class="ghost-btn" id="pb-del">Delete</button><button class="ghost-btn" id="pb-json">JSON</button><button class="ghost-btn" id="pb-csv">CSV</button><label class="ghost-btn" style="cursor:pointer">Import<input type="file" id="pb-imp" accept=".json" hidden></label><button class="ghost-btn" id="pb-print">Print</button></div>
      <p class="fine muted" id="pb-origin"></p><div id="pb-tl"></div></section>
    <section class="card"><div class="bar hp-bar"><b>Phase</b><div id="pb-phs" class="hp-chips"></div><button class="ghost-btn tiny" id="pb-addph">+ phase</button></div><div id="pb-ph"></div></section>
    <section class="card"><h3>Week of this phase</h3><div id="pb-week"></div><div id="pb-day"></div></section>
    <section class="card"><div class="hp-two"><div><h3>Sets per pattern (this phase's week)</h3><div id="pb-pat"></div></div><div><h3>Week shape</h3><div id="pb-mix"></div></div></div></section>
    <section class="card"><h3>Evidence for this phase's formats</h3><p class="fine muted">Quoted from open-access articles; add or remove formats in the phase above or in <a href="${href('hp-formats')}">Program formats</a>.</p><div id="pb-ev"></div></section>
    <dialog class="pb-dlg" id="pb-tdlg"><h3>Start a new program</h3><div id="pb-tlist"></div><p><button class="ghost-btn" id="pb-tx">Cancel</button></p></dialog>`;
  const all = () => { top(); phases(); week(); charts(); evidence(); };
  function top() {
    $('#pb-sel').innerHTML = P.list.map((x) => `<option value="${esc(x.id)}" ${x === p ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    $('#pb-name').value = p.name; $('#pb-bw').value = p.bw; $('#pb-mt').value = p.maint;
    $('#pb-origin').textContent = p.origin || '';
    $('#pb-tl').innerHTML = timeline();
    $('#pb-tl').querySelectorAll('[data-ph]').forEach((g) => (g.onclick = () => { phi = +g.dataset.ph; dayi = 0; all(); }));
  }
  function timeline() {
    const wks = p.phases.reduce((a, ph) => a + (+ph.weeks || 0), 0) || 1, W = 760, H = 170, x0 = 50, w = (W - x0 - 10) / wks;
    const pts = []; let wk = 0;
    const cuts = [];
    p.phases.forEach((ph) => { for (let i = 0; i < (+ph.weeks || 0); i++) { if (ph.minicut && ph.minicut.every && (i + 1) % ph.minicut.every === 0) cuts.push(wk); pts.push([wk++, kcalOf(p, ph, i)]); } });
    const ks = pts.map((x) => x[1]).filter((x) => x > 0), lo = Math.min(...ks, +p.maint) - 150, hi = Math.max(...ks, +p.maint) + 150;
    const Y = (k) => 30 + (H - 60) * (1 - (k - lo) / Math.max(1, hi - lo));
    let acc = 0;
    return `<svg class="hp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Program timeline and calories">
      ${p.phases.map((ph, i) => { const x = x0 + acc * w, ww = (+ph.weeks || 0) * w; acc += +ph.weeks || 0;
        return `<g data-ph="${i}" style="cursor:pointer"><rect x="${x}" y="4" width="${Math.max(0, ww - 2)}" height="20" rx="5" fill="${PAL[i % PAL.length]}" opacity="${i === phi ? 0.95 : 0.45}"/><text x="${x + 6}" y="18" font-size="11" fill="#071220">${esc(ph.name)} · ${ph.weeks} wk</text></g>`; }).join('')}
      ${cuts.map((i) => `<rect x="${x0 + i * w}" y="28" width="${w}" height="${H - 50}" fill="#ff8fa3" opacity=".18"/><text x="${x0 + (i + 0.5) * w}" y="40" font-size="9" text-anchor="middle" fill="#ff8fa3">mini-cut</text>`).join('')}
      <line x1="${x0}" x2="${W - 10}" y1="${Y(+p.maint)}" y2="${Y(+p.maint)}" stroke="var(--muted)" stroke-dasharray="4 4"/><text x="4" y="${Y(+p.maint) + 4}" font-size="10" fill="var(--muted)">maint.</text>
      <polyline fill="none" stroke="#ffc067" stroke-width="2" points="${pts.map(([i, k]) => `${x0 + (i + 0.5) * w},${Y(k)}`).join(' ')}"/>
      ${pts.map(([i, k]) => `<circle cx="${x0 + (i + 0.5) * w}" cy="${Y(k)}" r="2.5" fill="#ffc067"><title>Week ${i + 1}: ${Math.round(k)} kcal</title></circle>`).join('')}
      ${Array.from({ length: wks }, (_, i) => (i % 2 === 0 ? `<text x="${x0 + (i + 0.5) * w}" y="${H - 6}" font-size="9" text-anchor="middle" fill="var(--muted)">${i + 1}</text>` : '')).join('')}
      <text x="${W - 10}" y="${H - 6}" font-size="9" text-anchor="end" fill="var(--muted)">week</text></svg>
      <p class="fine muted">Orange line: daily calories from your maintenance and each phase's setting (deficit, reverse steps, surplus); pink bands: mini-cut weeks you set (calories for those are yours to decide). Click a phase to edit it.</p>`;
  }
  function phases() {
    $('#pb-phs').innerHTML = p.phases.map((ph, i) => `<button class="chip-btn ${i === phi ? 'on' : ''}" data-pi="${i}">${esc(ph.name)}</button>`).join('');
    $('#pb-phs').querySelectorAll('[data-pi]').forEach((b) => (b.onclick = () => { phi = +b.dataset.pi; dayi = 0; all(); }));
    const ph = p.phases[phi]; const bw = +p.bw || 0;
    const pr = ph.protein.map((x) => Math.round(x * bw)), ft = ph.fat.map((x) => Math.round(x * bw));
    const k0 = kcalOf(p, ph, 0), kN = kcalOf(p, ph, (+ph.weeks || 1) - 1);
    const carbs = (k) => [Math.round((k - pr[1] * 4 - ft[1] * 9) / 4), Math.round((k - pr[0] * 4 - ft[0] * 9) / 4)];
    const c0 = carbs(k0);
    $('#pb-ph').innerHTML = `<div class="hp-form">
      <label>Name <input class="tr-in" data-f="name" value="${esc(ph.name)}" style="width:150px"></label><label>Weeks <input class="tr-in" type="number" min="1" data-f="weeks" value="${esc(ph.weeks)}" style="width:60px"></label>
      <label>Goal <input class="tr-in" data-f="goal" value="${esc(ph.goal)}" style="width:150px"></label><label>Rep range <input class="tr-in" data-f="reps" value="${esc(ph.reps)}" style="width:70px"></label>
      <label>Calories <select class="tr-sel" data-k="mode">${['maintenance', 'deficit', 'surplus', 'reverse'].map((m) => `<option ${m === ph.kcal.mode ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label>${ph.kcal.mode === 'reverse' ? '+kcal per week' : 'kcal'} <input class="tr-in" type="number" data-k="lo" value="${esc(ph.kcal.lo)}" style="width:62px">–<input class="tr-in" type="number" data-k="hi" value="${esc(ph.kcal.hi)}" style="width:62px"></label>
      <label>Protein g/kg <input class="tr-in" type="number" step="0.1" data-m="protein:0" value="${ph.protein[0]}" style="width:56px">–<input class="tr-in" type="number" step="0.1" data-m="protein:1" value="${ph.protein[1]}" style="width:56px"></label>
      <label>Fat g/kg <input class="tr-in" type="number" step="0.05" data-m="fat:0" value="${ph.fat[0]}" style="width:56px">–<input class="tr-in" type="number" step="0.05" data-m="fat:1" value="${ph.fat[1]}" style="width:56px"></label>
      <label>Mini-cut every <input class="tr-in" type="number" min="0" data-mc="every" value="${ph.minicut?.every || ''}" style="width:50px"> wk</label>
      <label>Food rule <input class="tr-in" data-f="food" value="${esc(ph.food)}" style="width:200px"></label></div>
      <div class="pb-kpis"><div class="pb-kpi"><b>${Math.round(k0)}${kN !== k0 ? ` → ${Math.round(kN)}` : ''}</b><small>kcal / day</small></div><div class="pb-kpi"><b>${pr[0]}${pr[1] !== pr[0] ? `–${pr[1]}` : ''} g</b><small>protein</small></div>
        <div class="pb-kpi"><b>${ft[0]}${ft[1] !== ft[0] ? `–${ft[1]}` : ''} g</b><small>fat</small></div><div class="pb-kpi"><b>${c0[0]}${c0[1] !== c0[0] ? `–${c0[1]}` : ''} g</b><small>carbs (the rest, week 1)</small></div></div>
      <p class="fine muted">Arithmetic from your numbers: protein and fat = g/kg × ${bw} kg; carbs = (calories − protein × 4 − fat × 9) ÷ 4. Your settings, not a recommendation; see the quoted evidence below and the Nutrition tab.</p>
      <div class="hp-two"><label class="hp-ta">Reasoning: why this phase looks like this<textarea class="tr-in" data-f="why" rows="4">${esc(ph.why)}</textarea></label>
        <label class="hp-ta">Mindset and coaching focus<textarea class="tr-in" data-f="mind" rows="4" placeholder="e.g. the goal you set, cues, how you will keep going on hard weeks">${esc(ph.mind)}</textarea></label></div>
      <details><summary class="fine">Reasoning checklist</summary><ul class="fine">${QUESTIONS.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></details>
      <p class="fine">Formats in this phase: ${ph.formats.map((f, i) => `<span class="chip-btn on">${esc(f)} <button class="ghost-btn tiny" data-rmf="${i}" aria-label="Remove">×</button></span>`).join(' ')}
        <select class="tr-sel" id="pb-addf"><option value="">+ add a format or method…</option>${GROUPS.map(([k, n]) => `<optgroup label="${esc(n)}">${FORMATS().filter((f) => f.group === k).map((f) => `<option>${esc(f.name)}</option>`).join('')}</optgroup>`).join('')}<optgroup label="Periodisation & methods">${D.methods.filter((m) => m.kind === 'method').map((m) => `<option>${esc(m.name)}</option>`).join('')}</optgroup></select>
        <button class="ghost-btn tiny" id="pb-delph">Delete phase</button><button class="ghost-btn tiny" id="pb-dupph">Duplicate phase</button></p>`;
    const B = $('#pb-ph');
    B.querySelectorAll('[data-f]').forEach((el) => (el.onchange = () => { ph[el.dataset.f] = el.type === 'number' ? +el.value : el.value; save(); all(); }));
    B.querySelectorAll('[data-k]').forEach((el) => (el.onchange = () => { ph.kcal[el.dataset.k] = el.dataset.k === 'mode' ? el.value : +el.value; save(); all(); }));
    B.querySelectorAll('[data-m]').forEach((el) => (el.onchange = () => { const [k, i] = el.dataset.m.split(':'); ph[k][+i] = +el.value; save(); all(); }));
    B.querySelectorAll('[data-mc]').forEach((el) => (el.onchange = () => { ph.minicut = +el.value ? { every: +el.value, days: 9 } : null; save(); all(); }));
    B.querySelectorAll('[data-rmf]').forEach((el) => (el.onclick = () => { ph.formats.splice(+el.dataset.rmf, 1); save(); all(); }));
    $('#pb-addf').onchange = (e) => { if (e.target.value && !ph.formats.includes(e.target.value)) { ph.formats.push(e.target.value); save(); all(); } };
    $('#pb-delph').onclick = () => { if (p.phases.length > 1 && confirm(`Delete phase "${ph.name}"?`)) { p.phases.splice(phi, 1); phi = 0; save(); all(); } };
    $('#pb-dupph').onclick = () => { p.phases.splice(phi + 1, 0, JSON.parse(JSON.stringify({ ...ph, name: ph.name + ' (copy)' }))); save(); all(); };
  }
  function week() {
    const ph = p.phases[phi];
    $('#pb-week').innerHTML = `<div class="hp-week">${ph.days.map((d, i) => `<button class="hp-sess ${i === dayi ? 'on' : ''}" data-d="${i}" style="border-left:4px solid ${(DAY_TYPES[d.type] || DAY_TYPES.rest)[1]}">${esc(d.name)}<small>${esc(d.focus)}</small><small>${esc((DAY_TYPES[d.type] || ['?'])[0])} · ${d.rows.length} rows</small></button>`).join('')}
      <button class="ghost-btn" id="pb-addday">+ day</button></div>`;
    $('#pb-week').querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { dayi = +b.dataset.d; week(); }));
    $('#pb-addday').onclick = () => { ph.days.push(Day(`Day ${ph.days.length + 1}`, 'rest', 'Rest')); dayi = ph.days.length - 1; save(); all(); };
    const d = ph.days[dayi]; if (!d) { $('#pb-day').innerHTML = ''; return; }
    $('#pb-day').innerHTML = `<div class="hp-form" style="margin-top:10px"><label>Day <input class="tr-in" data-df="name" value="${esc(d.name)}" style="width:90px"></label>
        <label>Type <select class="tr-sel" data-df="type">${Object.entries(DAY_TYPES).map(([k, [n]]) => `<option value="${k}" ${k === d.type ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Focus <input class="tr-in" data-df="focus" value="${esc(d.focus)}" style="width:260px"></label>
        <button class="ghost-btn tiny" id="pb-dup-d">Duplicate day</button><button class="ghost-btn tiny" id="pb-del-d">Delete day</button><button class="ghost-btn tiny" id="pb-to-sa" title="Copy this day into the Session architect as a new session">→ Session architect</button></div>
      <div class="rom-tablewrap"><table class="rom-trials hp-items"><thead><tr><th>Label</th><th>Exercise / work</th><th>Sets</th><th>Reps / time</th><th>Rest</th><th>Format</th><th>Pattern</th><th>Note</th><th></th></tr></thead><tbody>
      ${d.rows.map((r, i) => `<tr><td><input class="tr-in" data-r="${i}:lab" value="${esc(r.lab)}" style="width:50px"></td><td><input class="tr-in" data-r="${i}:ex" value="${esc(r.ex)}" style="width:200px"></td>
        <td><input class="tr-in" data-r="${i}:sets" value="${esc(r.sets)}" style="width:46px"></td><td><input class="tr-in" data-r="${i}:reps" value="${esc(r.reps)}" style="width:80px"></td><td><input class="tr-in" data-r="${i}:rest" value="${esc(r.rest)}" style="width:60px"></td>
        <td><select class="tr-sel" data-r="${i}:fmt">${FMTS.map((f) => `<option ${f === r.fmt ? 'selected' : ''}>${f}</option>`).join('')}</select></td><td class="fine">${esc(pg(r.ex))}</td>
        <td><input class="tr-in" data-r="${i}:note" value="${esc(r.note)}" style="width:120px"></td><td><button class="ghost-btn tiny" data-rm="${i}" aria-label="Remove">×</button></td></tr>`).join('')}
      </tbody></table></div><p><button class="ghost-btn tiny" id="pb-addrow">+ row</button> <span class="fine muted">Blank sets / reps where your plan gives none. Labels A1/A2 mean paired sets done back to back.</span></p>`;
    const B = $('#pb-day');
    B.querySelectorAll('[data-df]').forEach((el) => (el.onchange = () => { d[el.dataset.df] = el.value; save(); all(); }));
    B.querySelectorAll('[data-r]').forEach((el) => (el.onchange = () => { const [i, k] = el.dataset.r.split(':'); d.rows[+i][k] = el.value; save(); charts(); if (k === 'ex') week(); }));
    B.querySelectorAll('[data-rm]').forEach((el) => (el.onclick = () => { d.rows.splice(+el.dataset.rm, 1); save(); all(); }));
    $('#pb-addrow').onclick = () => { d.rows.push(R('', '')); save(); week(); };
    $('#pb-dup-d').onclick = () => { ph.days.splice(dayi + 1, 0, JSON.parse(JSON.stringify(d))); save(); all(); };
    $('#pb-del-d').onclick = () => { ph.days.splice(dayi, 1); dayi = 0; save(); all(); };
    $('#pb-to-sa').onclick = () => {
      const st = store.get('hp-week', null); if (!st) { alert('Open the Session architect once first, then send days to it.'); return; }
      const blk = (r) => (/^ESD|cond/i.test(r.lab) || DAY_TYPES[d.type]?.[0] !== 'Strength' ? 'Conditioning' : /^A/i.test(r.lab) ? 'Primary' : /^B/i.test(r.lab) ? 'Secondary' : 'Accessory');
      const s = { id: `s${Date.now().toString(36)}`, name: `${p.name.slice(0, 18)} · ${d.name}`, day: Math.min(7, dayi + 1), dose: 'standard', blocks: ['Raise', 'Primary activation', 'Secondary activation', 'Mobilise', 'Counter-movement / potentiation', 'Primary', 'Secondary', 'Accessory', 'Conditioning', 'Cool-down'].map((n) => ({ name: n, desc: '', min: 5, items: [] })) };
      d.rows.forEach((r) => s.blocks.find((b) => b.name === blk(r)).items.push({ name: r.ex, pattern: pg(r.ex), side: /split|s\/l|single|lunge|step/i.test(r.ex) ? 'unilateral' : 'bilateral', sets: r.sets || '', reps: r.reps || '', load: '', tempo: '', rest: r.rest || '' }));
      st.sessions.push(s); store.set('hp-week', st); go('hp-session');
    };
  }
  function charts() {
    const ph = p.phases[phi];
    const cnt = {}; ph.days.forEach((d) => d.rows.forEach((r) => { const g = pg(r.ex); cnt[g] = (cnt[g] || 0) + (parseFloat(r.sets) || 1); }));
    const rows = Object.entries(cnt).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...rows.map((x) => x[1]));
    $('#pb-pat').innerHTML = rows.length ? `<svg class="hp-svg" viewBox="0 0 380 ${rows.length * 20 + 10}">${rows.map(([g, v], i) => `<text x="110" y="${i * 20 + 17}" text-anchor="end" font-size="11" fill="var(--muted)">${esc(g)}</text><rect x="116" y="${i * 20 + 6}" width="${(230 * v) / mx}" height="13" rx="3" fill="${PAL[i % PAL.length]}"/><text x="${120 + (230 * v) / mx}" y="${i * 20 + 17}" font-size="10" fill="var(--muted)">${v}</text>`).join('')}</svg>
      <p class="fine muted">Sets where given, otherwise 1 per row; pattern guessed from the exercise name.</p>` : '<p class="muted">No exercises yet.</p>';
    const ty = {}; ph.days.forEach((d) => { ty[d.type] = (ty[d.type] || 0) + 1; });
    const tot = ph.days.length || 1; let a0 = -Math.PI / 2;
    const arcs = Object.entries(ty).map(([k, v]) => { const a1 = a0 + (2 * Math.PI * v) / tot; const big = a1 - a0 > Math.PI ? 1 : 0; const pth = v === tot ? `<circle cx="80" cy="80" r="62" fill="${DAY_TYPES[k][1]}"/>` : `<path d="M80 80 L${80 + 62 * Math.cos(a0)} ${80 + 62 * Math.sin(a0)} A62 62 0 ${big} 1 ${80 + 62 * Math.cos(a1)} ${80 + 62 * Math.sin(a1)} Z" fill="${DAY_TYPES[k][1]}"/>`; a0 = a1; return pth; }).join('');
    $('#pb-mix').innerHTML = `<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 160 160" width="150" height="150">${arcs}<circle cx="80" cy="80" r="34" fill="var(--bg2)"/><text x="80" y="85" text-anchor="middle" font-size="14" fill="var(--text)">${tot} days</text></svg>
      <ul class="fine" style="list-style:none;padding:0">${Object.entries(ty).map(([k, v]) => `<li><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${DAY_TYPES[k][1]}"></i> ${DAY_TYPES[k][0]}: ${v}</li>`).join('')}</ul></div>`;
  }
  function evidence() {
    const ph = p.phases[phi];
    $('#pb-ev').innerHTML = ph.formats.map((n) => { const m = METHOD(n); if (!m) return `<details><summary>${esc(n)}</summary><p class="muted">Not in this data build.</p></details>`;
      return `<details><summary><b>${esc(n)}</b> <small class="muted">${m.quotes.length} quotes · ${m.n_articles} articles</small> <a class="fine" href="${String(m.kind).startsWith('format') ? href('hp-formats', n) : href('hp-methods', n)}">open</a></summary>${m.quotes.slice(0, 4).map(quote).join('') || '<p class="muted">No sentence found in the open-access pool.</p>'}</details>`; }).join('') || '<p class="muted">Add formats to this phase to see the evidence for them.</p>';
  }
  $('#pb-sel').onchange = (e) => { P.cur = e.target.value; p = P.list.find((x) => x.id === P.cur); phi = 0; dayi = 0; save(); all(); };
  $('#pb-name').onchange = (e) => { p.name = e.target.value; save(); top(); };
  $('#pb-bw').onchange = (e) => { p.bw = +e.target.value; save(); all(); };
  $('#pb-mt').onchange = (e) => { p.maint = +e.target.value; save(); all(); };
  $('#pb-addph').onclick = () => { p.phases.push(newPhase(`Phase ${p.phases.length + 1}`)); phi = p.phases.length - 1; save(); all(); };
  $('#pb-del').onclick = () => { if (P.list.length > 1 && confirm(`Delete "${p.name}"?`)) { P.list = P.list.filter((x) => x !== p); p = P.list[0]; P.cur = p.id; save(); all(); } };
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  $('#pb-json').onclick = () => dl(`${p.name.replace(/[^\w-]+/g, '_')}.json`, JSON.stringify(p, null, 1), 'application/json');
  $('#pb-csv').onclick = () => { const rows = [['phase', 'weeks', 'day', 'type', 'focus', 'label', 'exercise', 'sets', 'reps', 'rest', 'format', 'note']];
    p.phases.forEach((ph) => ph.days.forEach((d) => (d.rows.length ? d.rows : [{}]).forEach((r) => rows.push([ph.name, ph.weeks, d.name, d.type, d.focus, r.lab || '', r.ex || '', r.sets || '', r.reps || '', r.rest || '', r.fmt || '', r.note || '']))));
    dl(`${p.name.replace(/[^\w-]+/g, '_')}.csv`, rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); };
  $('#pb-imp').onchange = async (e) => { try { const x = JSON.parse(await e.target.files[0].text()); if (!x.phases) throw new Error('not a program'); x.id = `p${Date.now().toString(36)}`; P.list.push(x); P.cur = x.id; p = x; phi = 0; save(); all(); } catch (er) { alert(`Could not import: ${er.message}`); } };
  $('#pb-print').onclick = () => window.print();
  const dlg = $('#pb-tdlg');
  $('#pb-new').onclick = () => {
    $('#pb-tlist').innerHTML = `<div class="hp-tgrid"><button class="hp-tcard" data-t="post"><b>Your 4-month plan (from your post)</b><small>Fat loss 8 wk → reverse diet 4 wk → lean gain; 7-day split as written.</small></button>${TEMPLATES.map((t) => `<button class="hp-tcard" data-t="${t.id}"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small><small class="muted">${t.formats.map(esc).join(' · ')}</small></button>`).join('')}<button class="hp-tcard" data-t="blank"><b>Blank</b><small>One phase, empty week.</small></button></div>`;
    dlg.showModal();
    dlg.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => {
      const t = b.dataset.t; let x;
      if (t === 'post') x = postPlan();
      else if (t === 'blank') x = { name: 'New program', bw: p.bw || 80, maint: p.maint || 2500, origin: '', phases: [{ ...newPhase('Phase 1'), days: [] }] };
      else { const tp = TEMPLATES.find((y) => y.id === t); x = { name: tp.name, bw: p.bw || 80, maint: p.maint || 2500, origin: `Template: ${tp.desc} A day layout to edit, not a prescription.`, phases: [{ ...newPhase('Phase 1'), weeks: 6, formats: [...tp.formats], days: JSON.parse(JSON.stringify(tp.days)) }] }; }
      x.id = `p${Date.now().toString(36)}`; P.list.push(x); P.cur = x.id; p = x; phi = 0; dayi = 0; save(); dlg.close(); all();
    }));
  };
  $('#pb-tx').onclick = () => dlg.close();
  all();
}
