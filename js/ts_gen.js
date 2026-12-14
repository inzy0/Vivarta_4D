// Training 4D -> High performance -> Program generator.
// Builds a full program sheet (week, day, session, order A1/B1/C1-C2, exercise, load type, target, load (auto), sets,
// reps, tempo, rest) for any level, goal, days a week, length, equipment and 1RMs. Every number comes from a rule in
// data/anatomy_lab/performance/program_rules.json (tools/program_rules_build.py), where each rule carries the
// sentences it is taken from, quoted unchanged from open-access articles and checked word for word at build time.
// Where no quote fixes a choice (which step inside a quoted range, how a deload splits volume and effort, exercise
// names per movement pattern) it is a SETTING: shown as such and editable. Same inputs + same "variation" number give
// the same plan; change any input for a new plan. Plans stay in this browser. Planning aid, not a prescription.
import { esc, fmt, href, header, PAL } from './training.js';

const $ = (s, r = document) => r.querySelector(s);
let R = null, LIB = null;
async function data() {
  if (R) return;
  const [r, l] = await Promise.all([fetch('/meridian-4D/rt/performance/program_rules.json'), fetch('/meridian-4D/rt/exercises/library.json').catch(() => null)]);
  if (!r.ok) throw new Error('Program rules not built (tools/program_rules_build.py)');
  R = await r.json();
  try { LIB = new Set(((await l.json()).exercises || []).map((e) => e.name.toLowerCase())); } catch { LIB = new Set(); }
}
const rule = (id) => R.rules.find((x) => x.id === id);
const use = (id) => rule(id).use;
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } } };

// ---------------------------------------------------------------- settings: exercise names per pattern (structure, not findings)
// [beginner-friendly first]; gym = barbell / machines, db = dumbbells / kettlebells, bw = bodyweight / bands
const EX = {
  squat: { gym: ['Goblet Squat', 'Barbell Squat', 'Front Barbell Squat'], db: ['Goblet Squat', 'Dumbbell Squat'], bw: ['Bodyweight Squat', 'Alternate back lunges'] },
  hinge: { gym: ['Romanian Deadlift', 'Trap Bar Deadlift', 'Barbell Deadlift'], db: ['Dumbbell Romanian Deadlift', 'Kettlebell One-Legged Deadlift'], bw: ['Single Leg Glute Bridge', 'Hip Thrust'] },
  single: { gym: ['Dumbbell Lunges', 'Dumbbell Split Squat', 'Dumbbell Step Ups'], db: ['Dumbbell Lunges', 'Dumbbell Step Ups'], bw: ['Alternate back lunges', 'Bodyweight Walking Lunge'] },
  hpush: { gym: ['Dumbbell Bench Press', 'Barbell Bench Press - Medium Grip', 'Barbell Incline Bench Press - Medium Grip'], db: ['Dumbbell Bench Press', 'Pushups'], bw: ['Pushups', 'Push-Up Wide'] },
  hpull: { gym: ['Seated Cable Rows', 'Bent Over Barbell Row', 'One-Arm Dumbbell Row'], db: ['One-Arm Dumbbell Row', 'Bent Over Two-Dumbbell Row'], bw: ['Inverted Row', 'Band Assisted Pull-Up'] },
  vpush: { gym: ['Seated Dumbbell Press', 'Standing Military Press', 'Push Press'], db: ['Seated Dumbbell Press', 'Arnold Dumbbell Press'], bw: ['Pike Push Ups', 'Pushups'] },
  vpull: { gym: ['Wide-Grip Lat Pulldown', 'Pullups', 'Chin-Up'], db: ['Band Assisted Pull-Up', 'Pullups'], bw: ['Band Assisted Pull-Up', 'Pullups'] },
  core: { gym: ['Plank', 'Pallof Press', 'Hanging Leg Raise'], db: ['Plank', 'Pallof Press', 'Dead Bug'], bw: ['Plank', 'Dead Bug', 'Side Bridge'] },
  carry: { gym: ["Farmer's Walk"], db: ["Dumbbell farmer's carry"], bw: ['Plank'] },
  jump: { gym: ['Box Jump (Multiple Response)', 'Front Box Jump'], db: ['Box Jump (Multiple Response)', 'Front Box Jump'], bw: ['Box Jump (Multiple Response)', 'Front Box Jump'] },
  power: { gym: ['Push Press', 'Trap Bar Deadlift', 'Hang Clean'], db: ['Double Kettlebell Push Press', 'One-Arm Kettlebell Swings'], bw: ['Plyo Push-up', 'Front Box Jump'] },
  acc: { gym: ['Face Pull', 'Dumbbell Bicep Curl', 'Triceps Pushdown'], db: ['Dumbbell Bicep Curl', 'Dumbbell Bent Over Face Pull'], bw: ['Face pulls with yellow/green band', 'Bench Dips'] },
};
const MUSCLE = { squat: 'Quads', single: 'Quads', hinge: 'Glutes & hamstrings', hpush: 'Chest', vpush: 'Shoulders', hpull: 'Back', vpull: 'Back', acc: 'Arms & rear shoulder', core: 'Trunk', carry: 'Grip & trunk' };
const UPPER = new Set(['hpush', 'hpull', 'vpush', 'vpull', 'acc']);
// session layouts by days a week (settings); slot = [order, pattern, role] role: main | second | acc | power | jump
const L = {
  full: (k) => [['A1', k % 2 ? 'hinge' : 'squat', 'main'], ['B1', k % 2 ? 'vpush' : 'hpush', 'second'], ['B2', k % 2 ? 'vpull' : 'hpull', 'second'], ['C1', 'single', 'acc'], ['C2', 'core', 'acc'], ['D1', 'carry', 'acc']],
  lower: (k) => [['A1', k % 2 ? 'hinge' : 'squat', 'main'], ['B1', k % 2 ? 'squat' : 'hinge', 'second'], ['C1', 'single', 'acc'], ['C2', 'core', 'acc'], ['D1', 'carry', 'acc']],
  upper: (k) => [['A1', k % 2 ? 'vpush' : 'hpush', 'main'], ['B1', k % 2 ? 'vpull' : 'hpull', 'second'], ['C1', k % 2 ? 'hpush' : 'vpush', 'acc'], ['C2', k % 2 ? 'hpull' : 'vpull', 'acc'], ['D1', 'acc', 'acc'], ['D2', 'acc', 'acc']],
  power: () => [['A1', 'jump', 'jump'], ['B1', 'hinge', 'power'], ['C1', 'power', 'power'], ['D1', 'single', 'acc'], ['D2', 'core', 'acc'], ['E1', 'carry', 'acc']],
};
const SPLIT = {
  2: [['Full body A', 'full', 0], ['Full body B', 'full', 1]],
  3: [['Full body A', 'full', 0], ['Full body B', 'full', 1], ['Full body C', 'full', 2]],
  4: [['Upper A', 'upper', 0], ['Lower A', 'lower', 0], ['Upper B', 'upper', 1], ['Lower B', 'lower', 1]],
  5: [['Upper A', 'upper', 0], ['Lower A', 'lower', 0], ['Upper B', 'upper', 1], ['Lower B', 'lower', 1], ['Full body', 'full', 0]],
  6: [['Upper A', 'upper', 0], ['Lower A', 'lower', 0], ['Upper B', 'upper', 1], ['Lower B', 'lower', 1], ['Upper C', 'upper', 2], ['Lower C', 'lower', 2]],
};
const SPORT3 = [['Lower A', 'lower', 0], ['Upper A', 'upper', 0], ['Full body power', 'power', 0]];
const WEEKDAYS = { 2: 'Mon · Thu', 3: 'Mon · Wed · Fri', 4: 'Mon · Tue · Thu · Fri', 5: 'Mon · Tue · Wed · Fri · Sat', 6: 'Mon–Sat, Sun off' };
const LEVELS = [['beg', 'Beginner (new to training)'], ['nov', 'Novice (under ~1 year)'], ['int', 'Intermediate'], ['adv', 'Advanced'], ['elite', 'Elite / competing']];
const GOALS = [['health', 'Health & general strength'], ['strength', 'Maximal strength'], ['hyp', 'Muscle growth'], ['power', 'Power & jumping'], ['sport', 'Sport performance (strength + power)'], ['maint', 'Maintain (in-season / busy)']];
const DEF = { level: 'beg', goal: 'health', days: 3, weeks: 12, equip: 'gym', squat: '', bench: '', dead: '', press: '', taper: 0, youth: 0, deload: 0, seed: 1, name: '' };

// ---------------------------------------------------------------- the engine
const tbl = () => use('reps_pct').table;                       // [[pct, reps to failure]]
const pctFor = (repsToFail) => { const t = tbl(); let best = t[t.length - 1][0]; for (const [p, r] of t) if (r >= repsToFail) best = p; return best; };
const repsAt = (pct) => { const t = tbl(); for (const [p, r] of t) if (pct >= p) return r; return t[t.length - 1][1]; };
const roundTo = (x, s) => Math.round(x / s) * s;
const LIFT = { squat: 'squat', hinge: 'dead', hpush: 'bench', vpush: 'press' };

export function generate(o) {
  const used = new Set(['reps_pct']); const notes = [];
  const lv = o.level, goal = o.goal, days = Math.max(2, Math.min(6, +o.days || 3)), weeks = Math.max(4, Math.min(52, +o.weeks || 12));
  const pctMode = o.equip === 'gym' && ['int', 'adv', 'elite'].includes(lv) && ['squat', 'bench', 'dead', 'press'].some((k) => +o[k] > 0);
  // blocks and breaks
  let every = 0;
  const dl = use('deload');
  if (+o.deload > 0) every = +o.deload;
  else if (weeks <= use('deload_optional').weeks_max && ['beg', 'nov'].includes(lv)) { every = 0; used.add('deload_optional'); }
  else every = lv === 'beg' || lv === 'nov' ? dl.every_weeks[1] : lv === 'elite' ? dl.every_weeks[0] : 5;
  if (every) used.add('deload');
  const taperW = o.taper ? (weeks >= 12 ? use('taper').weeks[1] : use('taper').weeks[0]) : 0; if (taperW) used.add('taper');
  const kind = []; // per week: build | deload | taper
  for (let w = 1; w <= weeks; w++) kind.push(w > weeks - taperW ? 'taper' : every && w % every === 0 ? 'deload' : 'build');
  // position of a build week inside its block (0..n-1) for ramps
  const pos = []; let p = 0; for (const k of kind) { if (k === 'build') pos.push(p++); else { pos.push(p); p = 0; } }
  const blockLen = every ? every - 1 : Math.min(weeks - taperW, 6);
  const t = (w) => (blockLen > 1 ? Math.min(1, pos[w - 1] / (blockLen - 1)) : 0); // 0 -> 1 across the block

  const split = goal === 'sport' && days === 3 ? SPORT3 : SPLIT[days];
  if (goal === 'maint') used.add('maintenance');
  const H = use('public_health'), LB = use('load_by_level'), HV = use('hyp_volume'), PW = use('power_load');
  const rows = [];
  // weekly sets per muscle target (muscle growth) -> sets per exercise
  const exposures = {}; split.forEach(([, lay, k]) => L[lay](k).forEach(([, pat]) => { const m = MUSCLE[pat]; if (m) exposures[m] = (exposures[m] || 0) + 1; }));
  const pick = (pat, role, w, di, oi) => { const list = (EX[pat] || EX.core)[o.equip] || EX[pat].gym; const start = lv === 'beg' ? 0 : lv === 'nov' ? 0 : 1; const i = (start + (+o.seed - 1) + (role === 'acc' ? di + oi : 0)) % list.length; return list[Math.min(i, list.length - 1)]; };

  for (let w = 1; w <= weeks; w++) {
    const K = kind[w - 1], x = t(w);
    split.forEach(([sname, lay, k], di) => {
      L[lay](k).forEach(([ord, pat, role], oi) => {
        const ex = pick(pat, role, w, di, oi);
        let sets, reps, rir = null, pct = null, type = 'RIR', tempo = '2-0-1-0', rest = '90 s', note = '';
        const lower = !UPPER.has(pat);
        if (lv === 'beg' || goal === 'health') {
          used.add('public_health'); used.add('rir'); used.add('progress_reps');
          sets = Math.min(H.sets[1], H.sets[0] + Math.floor((w - 1) / 2));   // setting: +1 set every 2 weeks inside 1-3
          reps = role === 'main' ? '8-12' : `${H.reps[0] + 2}-${H.reps[1]}`;
          rir = 3 - Math.round(x); rest = role === 'main' ? '2 min' : '90 s';
          note = `Add load when you beat the top of the range by 1–2 reps (+${use('progress_reps')[lower ? 'lower_pct' : 'upper_pct'][0]}% or more)`;
        } else if (goal === 'hyp') {
          used.add('hyp_volume'); used.add('rest_hyp'); used.add('rir');
          const target = Math.round(HV.sets_week[0] + (HV.sets_week[1] - HV.sets_week[0]) * x);
          const m = MUSCLE[pat]; sets = m && role !== 'acc' || m && ['Quads', 'Back', 'Chest', 'Glutes & hamstrings', 'Shoulders'].includes(m) ? Math.max(2, Math.min(6, Math.round(target / (exposures[m] || 1)))) : 3;
          reps = role === 'main' ? '6-10' : '10-15'; rir = Math.max(0, 3 - Math.round(2 * x)); rest = role === 'main' ? '2 min' : '90 s';
        } else if (goal === 'power' || goal === 'sport') {
          if (role === 'jump') { sets = 3; reps = '3-5'; type = 'Bodyweight'; tempo = 'explosive'; rest = '2 min'; used.add('power_load'); note = `Loaded jumps: ~${PW.jump_pct}% 1RM`; }
          else if (role === 'power') { used.add('power_load'); pct = Math.round(PW.power_pct[0] + (PW.power_pct[1] - PW.power_pct[0]) * x); sets = 3; reps = '3-5'; type = '%1RM'; tempo = '2-0-X-0'; rest = '2 min'; note = 'Move each rep as fast as possible'; }
          else if (role === 'main') { ({ sets, reps, rir, pct, type, tempo, rest } = strength(x, lower)); used.add('load_by_level'); used.add('strength_reps'); }
          else { sets = 3; reps = '8-12'; rir = 2; used.add('rir'); }
        } else if (goal === 'maint') {
          const M = use('maintenance'); sets = role === 'acc' ? M.sets[0] : M.sets[0] + 1; reps = role === 'main' ? '4-6' : '8-12'; rir = 2; rest = role === 'main' ? '2-3 min' : '90 s'; used.add('rir');
        } else { // strength
          if (role === 'main') { ({ sets, reps, rir, pct, type, tempo, rest } = strength(x, lower)); used.add('load_by_level'); used.add('strength_reps'); }
          else { sets = 3; reps = role === 'second' ? '6-8' : '8-12'; rir = 2; used.add('rir'); }
        }
        // breaks
        if (K === 'deload') { sets = Math.max(1, Math.ceil(sets / 2)); if (rir != null) rir += 2; if (pct && role !== 'power') { pct = Math.max(40, pct - 10); if (lv === 'adv' || lv === 'elite') reps = String(Math.max(1, Math.min(5, repsAt(pct) - 4))); } note = 'Deload: half the sets, further from failure'; }
        if (K === 'taper') { const tp = use('taper'); sets = Math.max(1, Math.round(sets * (1 - tp.volume_cut[0] / 100 - 0.2))); if (pct && role !== 'power') { pct = Math.max(tp.pct_min, pct); reps = String(Math.max(1, Math.min(use('strength_reps').reps[1], repsAt(pct) - 2))); } note = `Taper: less volume, intensity ≥ ${tp.pct_min}% on main lifts`; if (role === 'main' && pct == null && type === 'RIR') rir = 2; }
        if (pct && type === '%1RM' && role !== 'power' && (lv === 'beg' || lv === 'nov' || !pctMode)) { type = 'RIR'; rir = 2; }
        if (type === '%1RM' && !pctMode) { type = 'RIR'; rir = rir ?? 2; }
        const lift = LIFT[pat]; const one = lift ? +o[lift] : 0;
        const load = type === '%1RM' && one > 0 && pct ? roundTo(one * pct / 100, R.settings.round_kg || 2.5) : null;
        rows.push({ week: w, day: di + 1, session: oi === 0 ? sname : '', order: ord, ex, known: LIB.has(ex.toLowerCase()), type, target: type === '%1RM' ? `${pct}%` : type === 'RIR' ? `${rir} RIR` : '—', load, sets, reps, tempo, rest, note, kind: K, pat });
      });
    });
  }
  function strength(x, lower) {
    if (lv === 'nov' || lv === 'beg' || lv === 'int') { const pct = Math.round(LB.novice.pct[0] + (LB.novice.pct[1] - LB.novice.pct[0]) * x); const reps = Math.round(LB.novice.reps[1] - (LB.novice.reps[1] - LB.novice.reps[0]) * x); return { sets: 3, reps: String(reps), rir: null, pct, type: '%1RM', tempo: '2-0-1-0', rest: '2-3 min' }; }
    // advanced / elite: %1RM rises by the lowest weekly step of the quoted range; reps = table reps at that load minus 2 in reserve, inside 1-5
    used.add('progress_week');
    const step = use('progress_week')[lower ? 'lower_pct' : 'upper_pct'][0];
    const pct = Math.min(R.settings.pct_cap || 90, Math.round(LB.advanced.pct[0] * Math.pow(1 + step / 100, x * (blockLen - 1))));
    const reps = Math.max(1, Math.min(use('strength_reps').reps[1], repsAt(pct) - 2));
    return { sets: lv === 'elite' ? 5 : 4, reps: String(reps), rir: 2, pct, type: '%1RM', tempo: '2-0-X-0', rest: '3 min' };
  }
  if (o.youth) used.add('youth');
  used.add('recovery_48h'); used.add('tempo_mix');
  if (goal === 'hyp' || lv === 'beg') used.add('timeline');
  // weekly sets per muscle (week 1 and the last build week) for the check chart
  const perMuscle = (w) => { const m = {}; rows.filter((r) => r.week === w).forEach((r) => { const k = MUSCLE[r.pat]; if (k) m[k] = (m[k] || 0) + r.sets; }); return m; };
  const lastBuild = kind.lastIndexOf('build') + 1 || 1;
  return { rows, kind, split, weeks, days, used: [...used], perMuscle: { first: perMuscle(1), peak: perMuscle(Math.min(lastBuild, blockLen || 1)) }, every, taperW, pctMode, notes };
}

// ---------------------------------------------------------------- page
export async function page(p, main, args) {
  try { await data(); } catch (e) { main.innerHTML = `<section class="card"><p class="muted">${esc(e.message)}</p></section>`; return; }
  let o = { ...DEF, ...store.get('hp-gen-last', {}) };
  if (args[0]) try { o = { ...DEF, ...JSON.parse(decodeURIComponent(atob(args[0]))) }; } catch { /* bad link */ }
  const opt = (list, v) => list.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('');
  main.innerHTML = `${header('Program generator', `Build a full program sheet for any level, goal, week layout and length. Every number comes from a rule quoted unchanged from open-access research (${R.rules.length} rules, ${R.rules.reduce((a, r) => a + r.quotes.length, 0)} quotes, ${Object.keys(R.refs).length} articles, each checked word for word when built); choices no quote fixes are marked as settings. Change any input, or the variation number, for a new plan: there is no limit. A planning aid for healthy people, not a prescription. Pain, injury, illness, pregnancy or a medical condition: plan with your doctor or physiotherapist.`, `<a href="${href('hp')}">High performance</a> › program generator`)}
    <section class="card gen-form">
      <label>Level <select id="g-level">${opt(LEVELS, o.level)}</select></label>
      <label>Goal <select id="g-goal">${opt(GOALS, o.goal)}</select></label>
      <label>Days a week <select id="g-days">${opt([[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], o.days)}</select></label>
      <label>Weeks <input id="g-weeks" type="number" min="4" max="52" value="${o.weeks}"></label>
      <label>Equipment <select id="g-equip">${opt([['gym', 'Gym (barbell, machines)'], ['db', 'Dumbbells / kettlebells'], ['bw', 'Bodyweight / bands']], o.equip)}</select></label>
      <label>Deload every <select id="g-deload">${opt([[0, 'auto (from the rules)'], [4, '4 weeks'], [5, '5 weeks'], [6, '6 weeks'], [8, '8 weeks']], o.deload)}</select></label>
      <label title="1RM in kg; leave empty to use reps in reserve instead">Squat 1RM <input id="g-squat" type="number" min="0" value="${esc(o.squat)}" placeholder="kg"></label>
      <label>Bench 1RM <input id="g-bench" type="number" min="0" value="${esc(o.bench)}" placeholder="kg"></label>
      <label>Deadlift 1RM <input id="g-dead" type="number" min="0" value="${esc(o.dead)}" placeholder="kg"></label>
      <label>Overhead press 1RM <input id="g-press" type="number" min="0" value="${esc(o.press)}" placeholder="kg"></label>
      <label class="gen-chk"><input type="checkbox" id="g-taper" ${o.taper ? 'checked' : ''}> taper into a competition / test at the end</label>
      <label class="gen-chk"><input type="checkbox" id="g-youth" ${o.youth ? 'checked' : ''}> youth athlete</label>
      <label title="Same inputs, another exercise choice">Variation <input id="g-seed" type="number" min="1" max="99" value="${o.seed}"></label>
      <label>Plan name <input id="g-name" value="${esc(o.name)}" placeholder="optional"></label>
    </section>
    <div id="g-out"></div>`;
  const read = () => ({ level: $('#g-level').value, goal: $('#g-goal').value, days: +$('#g-days').value, weeks: +$('#g-weeks').value, equip: $('#g-equip').value, deload: +$('#g-deload').value,
    squat: $('#g-squat').value, bench: $('#g-bench').value, dead: $('#g-dead').value, press: $('#g-press').value, taper: $('#g-taper').checked ? 1 : 0, youth: $('#g-youth').checked ? 1 : 0, seed: +$('#g-seed').value || 1, name: $('#g-name').value.trim() });
  const run = () => { o = read(); store.set('hp-gen-last', o); render(o); };
  main.querySelectorAll('.gen-form input, .gen-form select').forEach((el) => (el.onchange = run));
  render(o);
}

function render(o) {
  const G = generate(o);
  const out = $('#g-out');
  const lvN = LEVELS.find((l) => l[0] === o.level)[1], gN = GOALS.find((g) => g[0] === o.goal)[1];
  const builds = G.kind.filter((k) => k === 'build').length, dls = G.kind.filter((k) => k === 'deload').length;
  const INTENT = { health: 'build the habit, learn the main movement patterns and get stronger with a dose inside the public-health range', strength: 'raise the heaviest load you can lift on the main lifts', hyp: 'build muscle with enough hard sets per muscle each week, taken close to failure', power: 'move loads and your body faster: jumps and light-to-moderate loads lifted at full speed', sport: 'get stronger and more powerful for your sport: heavy main lifts, jumps and fast lifts', maint: 'keep what you have with the smaller weekly dose while sport or life is busy' };
  const link = `${location.origin}${location.pathname}${href('hp-gen', btoa(encodeURIComponent(JSON.stringify(o))))}`;
  out.innerHTML = `
    <section class="card gen-card"><h3>${esc(o.name || `${gN} · ${lvN}`)}</h3>
      <div class="gen-kv">
        <div><b>Intention</b><span>To ${esc(INTENT[o.goal])}.</span></div>
        <div><b>Plan</b><span>${G.weeks} weeks · ${G.days} days a week (${esc(WEEKDAYS[G.days])}) · ${esc(G.split.map((s) => s[0]).join(', '))} · ${G.pctMode ? 'main lifts as % of your 1RM' : 'effort as reps in reserve (RIR)'}</span></div>
        <div><b>How it should work</b><span>${esc(howText(o, G))} Each step is a quoted rule below.</span></div>
        <div><b>Breaks</b><span>${7 - G.days} rest days a week; ${dls ? `${dls} deload week${dls > 1 ? 's' : ''} (every ${G.every} weeks)` : 'no planned deload (short block, see the rule)'}${G.taperW ? `; ${G.taperW}-week taper at the end, then ${use('taper').off_days[0]}–${use('taper').off_days[1]} days off before the event` : ''}.</span></div>
        <div><b>How long, then what</b><span>${builds} build weeks${dls ? ` + ${dls} deload` : ''}${G.taperW ? ` + ${G.taperW} taper` : ''}. At the end, re-test (1RM or reps at a set load) and generate the next plan with the new numbers${o.level !== 'elite' ? ', at this level or the next' : ''}.${o.goal === 'hyp' || o.level === 'beg' ? ` Muscle growth is typically visible only after ${use('timeline').weeks} or more weeks.` : ''}</span></div>
      </div>
      ${o.goal === 'hyp' ? (() => { const hv = use('hyp_volume').sets_week; const low = Object.entries(G.perMuscle.peak).filter(([k, v]) => ['Chest', 'Back', 'Shoulders', 'Quads', 'Glutes & hamstrings'].includes(k) && v < hv[0]); return low.length ? `<p class="fine gen-warn">At the peak week ${esc(low.map(([k, v]) => `${k} gets ${v} sets`).join(', '))}, below the ${hv[0]}–${hv[1]} range: add an exercise for ${low.length > 1 ? 'them' : 'it'} or a training day.</p>` : ''; })() : ''}
      ${o.youth ? `<p class="fine gen-warn">Youth athlete: the youth rule below describes what worked in studies of youth athletes; children and adolescents train under a qualified coach, with technique first.</p>` : ''}
      <div class="gen-act"><button class="btn" id="g-csv">Download sheet (CSV, opens in Google Sheets / Excel)</button> <button class="ghost-btn" id="g-json">JSON</button> <button class="ghost-btn" id="g-print">Print</button> <button class="ghost-btn" id="g-copy">Copy link to this plan</button> <button class="ghost-btn" id="g-save">Save in this browser</button></div>
      <div id="g-saved" class="hp-chips" style="margin-top:6px"></div>
    </section>
    <div class="hp-two"><section class="card"><h3>Load across the weeks</h3>${waveSvg(G)}<p class="fine muted">Bars: weekly sets (all exercises). Line: main-lift target (% 1RM, or effort as 10 − RIR). Grey = deload, amber = taper.</p></section>
      <section class="card"><h3>Weekly sets per muscle</h3>${muscleSvg(G, o)}<p class="fine muted">${o.goal === 'hyp' ? `Band = ${use('hyp_volume').sets_week[0]}–${use('hyp_volume').sets_week[1]} sets per muscle per week from the muscle-growth rule. ` : ''}First week vs the last build week of the first block.</p></section></div>
    <section class="card"><h3>Program sheet</h3>
      <div class="hp-chips" id="g-wk"><button class="chip-btn on" data-w="0">All weeks</button>${G.kind.map((k, i) => `<button class="chip-btn ${k}" data-w="${i + 1}">W${i + 1}${k === 'deload' ? ' ⤓' : k === 'taper' ? ' ◆' : ''}</button>`).join('')}</div>
      <div class="gen-tw"><table class="gen-t"><thead><tr><th>Week</th><th>Day</th><th>Session</th><th>Order</th><th>Exercise</th><th>Load type</th><th>Target</th><th>Load (auto)</th><th>Sets</th><th>Reps</th><th>Tempo</th><th>Rest</th><th>Note</th></tr></thead><tbody id="g-body"></tbody></table></div>
      <p class="fine muted">Tempo = seconds down · pause · up · pause (X = as fast as possible). Load (auto) = your 1RM × target, rounded to ${R.settings.round_kg} kg. RIR = reps you could still do at the end of the set. Exercise names are a setting (swap any for one that suits you); ${G.rows.filter((r) => !r.known).length ? 'names marked ° are not in the site library' : 'all are in the site exercise library'}.</p></section>
    <section class="card"><h3>The rules this plan uses (${G.used.length})</h3><p class="fine muted">Quoted unchanged; the numbers the generator takes from each are shown first. Settings (not from a quote): ${esc(Object.entries(R.settings).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · '))}.</p>
      ${G.used.map((id) => rule(id)).filter(Boolean).map(ruleCard).join('')}</section>`;
  const body = $('#g-body');
  const show = (w) => { const rs = w ? G.rows.filter((r) => r.week === w) : G.rows.filter((r) => r.week <= Math.min(G.weeks, 4)); body.innerHTML = rs.map(rowHtml).join('') + (!w && G.weeks > 4 ? `<tr><td colspan="13" class="muted fine">Weeks 1–4 shown; pick a week above, or download the sheet for all ${G.weeks} weeks (${fmt(G.rows.length)} rows).</td></tr>` : ''); };
  show(0);
  out.querySelectorAll('#g-wk button').forEach((b) => (b.onclick = () => { out.querySelectorAll('#g-wk button').forEach((x) => x.classList.toggle('on', x === b)); show(+b.dataset.w); }));
  const fname = (o.name || `${o.goal}-${o.level}-${o.days}d-${o.weeks}w`).replace(/[^\w-]+/g, '_');
  $('#g-csv').onclick = () => dl(`${fname}.csv`, 'text/csv', toCsv(G));
  $('#g-json').onclick = () => dl(`${fname}.json`, 'application/json', JSON.stringify({ inputs: o, sheet: G.rows, rules: G.used, built: R.built }, null, 1));
  $('#g-print').onclick = () => window.print();
  $('#g-copy').onclick = async () => { try { await navigator.clipboard.writeText(link); $('#g-copy').textContent = 'Link copied ✓'; } catch { prompt('Copy this link', link); } };
  const saved = () => { const s = store.get('hp-gen-saved', []); $('#g-saved').innerHTML = s.map((x, i) => `<a class="chip-btn" href="${href('hp-gen', btoa(encodeURIComponent(JSON.stringify(x))))}">${esc(x.name || `${x.goal} · ${x.level} · ${x.days}d · ${x.weeks}w`)}</a><button class="chip-btn" data-del="${i}" title="Remove">×</button>`).join(''); $('#g-saved').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { s.splice(+b.dataset.del, 1); store.set('hp-gen-saved', s); saved(); })); };
  $('#g-save').onclick = () => { const s = store.get('hp-gen-saved', []); s.unshift(o); store.set('hp-gen-saved', s.slice(0, 40)); saved(); };
  saved();
}

function howText(o, G) {
  const parts = [];
  if (o.level === 'beg' || o.goal === 'health') parts.push(`Start with 1 set per exercise and add a set every 2 weeks up to 3, 8–15 reps with 2–3 reps in reserve; when you beat the top of the range by 1–2 reps, add load.`);
  if (o.goal === 'hyp') parts.push(`Weekly hard sets per muscle climb from ${use('hyp_volume').sets_week[0]} to ${use('hyp_volume').sets_week[1]} across each block while sets get closer to failure (3 → 1 RIR), then a deload resets fatigue.`);
  if (o.goal === 'strength' || o.goal === 'sport') parts.push(G.pctMode && ['adv', 'elite'].includes(o.level) ? `Main lifts start at ${use('load_by_level').advanced.pct[0]}% of 1RM and rise by the lowest weekly step in the quoted range; reps fall to keep about 2 in reserve, as the reps–%1RM table predicts.` : `Main lifts climb from ${use('load_by_level').novice.pct[0]}% to ${use('load_by_level').novice.pct[1]}% of 1RM while reps drop from ${use('load_by_level').novice.reps[1]} to ${use('load_by_level').novice.reps[0]} across each block.`);
  if (o.goal === 'power' || o.goal === 'sport') parts.push(`Power work uses ${use('power_load').power_pct[0]}–${use('power_load').power_pct[1]}% of 1RM moved as fast as possible, plus jumps.`);
  if (o.goal === 'maint') parts.push(`2–4 sets per muscle group, 2–3 times a week, keeps the weekly dose at 4–12 sets per muscle.`);
  if (G.every) parts.push(`Every ${G.every}th week is a deload: half the sets and further from failure.`);
  return parts.join(' ');
}
const rowHtml = (r) => `<tr class="${r.kind}${r.session ? ' s0' : ''}"><td>${r.week}</td><td>${r.day}</td><td>${esc(r.session)}</td><td>${r.order}</td><td>${esc(r.ex)}${r.known ? '' : '°'}</td><td>${r.type}</td><td>${esc(r.target)}</td><td>${r.load != null ? r.load.toFixed(1) : ''}</td><td>${r.sets}</td><td>${esc(r.reps)}</td><td>${esc(r.tempo)}</td><td>${esc(r.rest)}</td><td class="fine">${esc(r.note)}</td></tr>`;
function toCsv(G) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Week', 'Day', 'Session Name', 'Order', 'Exercise', 'Load Type', 'Target', 'Load (auto)', 'Sets', 'Reps', 'Tempo', 'Rest', 'Week type', 'Note'];
  return [head.map(q).join(','), ...G.rows.map((r) => [r.week, r.day, r.session, r.order, r.ex, r.type, r.target, r.load ?? '', r.sets, r.reps, r.tempo, r.rest, r.kind, r.note].map(q).join(','))].join('\r\n');
}
function dl(name, type, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([type === 'text/csv' ? '﻿' + text : text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function ruleCard(r) {
  const nums = Object.entries(r.use).filter(([k]) => k !== 'table').map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join('–') : typeof v === 'object' ? Object.entries(v).map(([a, b]) => `${a} ${Object.entries(b).map(([c, d]) => `${c} ${Array.isArray(d) ? d.join('–') : d}`).join(', ')}`).join('; ') : v}`).join(' · ');
  const tbl = r.use.table ? `<div class="gen-tbl">${r.use.table.map(([p, n]) => `<span><b>${p}%</b> ${n}</span>`).join('')}</div>` : '';
  return `<details class="gen-rule"><summary><b>${esc(r.what)}</b> <small class="muted">${esc(nums)}</small></summary>${tbl}${r.quotes.map((q) => { const a = R.refs[q.pmcid] || {}; return `<blockquote class="hp-q">“${esc(q.text)}”<small>${esc(a.title || '')} (${esc(a.journal || '')}, ${esc(a.year || '')}), <a href="${esc(a.url || '#')}" target="_blank" rel="noopener">${esc(q.pmcid)}</a> · ${esc(a.lic || '')}</small></blockquote>`; }).join('')}${r.table_from ? `<p class="fine muted">Table: ${esc(r.table_from)}.</p>` : ''}</details>`;
}
function waveSvg(G) {
  const W = 640, H = 180, pad = 28, n = G.weeks, bw = (W - pad * 2) / n;
  const vol = []; const inten = [];
  for (let w = 1; w <= n; w++) { const rs = G.rows.filter((r) => r.week === w); vol.push(rs.reduce((a, r) => a + r.sets, 0)); const m = rs.filter((r) => r.order === 'A1' && r.type !== 'Bodyweight'); inten.push(m.length ? m.reduce((a, r) => a + (r.type === '%1RM' ? parseFloat(r.target) : (10 - parseFloat(r.target)) * 10), 0) / m.length : null); }
  const vmax = Math.max(...vol, 1), imax = 100, imin = 30;
  const y = (v) => H - pad - (v - imin) / (imax - imin) * (H - pad * 2);
  const pts = inten.map((v, i) => (v == null ? null : `${pad + bw * i + bw / 2},${y(v)}`)).filter(Boolean).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly volume and intensity">
    ${vol.map((v, i) => `<rect x="${pad + bw * i + 1}" y="${H - pad - (v / vmax) * (H - pad * 2)}" width="${Math.max(1, bw - 2)}" height="${(v / vmax) * (H - pad * 2)}" rx="2" fill="${G.kind[i] === 'deload' ? '#8a93a6' : G.kind[i] === 'taper' ? '#ffc067' : PAL[0]}" opacity=".55"><title>Week ${i + 1}: ${v} sets</title></rect>`).join('')}
    <polyline points="${pts}" fill="none" stroke="${PAL[2]}" stroke-width="2.5"/>
    ${inten.map((v, i) => (v == null ? '' : `<circle cx="${pad + bw * i + bw / 2}" cy="${y(v)}" r="3" fill="${PAL[2]}"><title>Week ${i + 1}: ${Math.round(v)}</title></circle>`)).join('')}
    ${[1, Math.ceil(n / 2), n].map((w) => `<text x="${pad + bw * (w - 1) + bw / 2}" y="${H - 8}" text-anchor="middle" class="t-muted">W${w}</text>`).join('')}</svg>`;
}
function muscleSvg(G, o) {
  const a = G.perMuscle.first, b = G.perMuscle.peak; const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const W = 640, rowH = 24, H = keys.length * rowH + 30, x0 = 170, max = Math.max(24, ...keys.map((k) => Math.max(a[k] || 0, b[k] || 0)));
  const X = (v) => x0 + (v / max) * (W - x0 - 20); const hv = use('hyp_volume').sets_week;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly sets per muscle">
    ${o.goal === 'hyp' ? `<rect x="${X(hv[0])}" y="4" width="${X(hv[1]) - X(hv[0])}" height="${H - 24}" fill="${PAL[2]}" opacity=".12"/>` : ''}
    ${keys.map((k, i) => `<text x="${x0 - 8}" y="${18 + i * rowH}" text-anchor="end" class="t-muted">${esc(k)}</text>
      <rect x="${x0}" y="${8 + i * rowH}" width="${X(a[k] || 0) - x0}" height="8" rx="3" fill="${PAL[1]}" opacity=".7"><title>week 1: ${a[k] || 0}</title></rect>
      <rect x="${x0}" y="${17 + i * rowH}" width="${X(b[k] || 0) - x0}" height="8" rx="3" fill="${PAL[0]}"><title>peak: ${b[k] || 0}</title></rect>
      <text x="${X(Math.max(a[k] || 0, b[k] || 0)) + 6}" y="${22 + i * rowH}" class="t-muted">${a[k] || 0} → ${b[k] || 0}</text>`).join('')}
    <text x="${x0}" y="${H - 4}" class="t-muted">■ week 1  ■ last build week of block 1</text></svg>`;
}
