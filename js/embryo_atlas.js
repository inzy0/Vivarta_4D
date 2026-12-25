// Embryology atlas (Life tab): week by week, organ timeline, germ layers -> organs, organ by organ (basic -> advanced),
// and stem cells (potency, the blood tree, tissue stem cells, which signal makes which line grow on demand).
// Data: /rt/life/embryo_atlas.json (tools/embryo_atlas_build.py). Every paragraph and sentence is quoted verbatim from a named open
// chapter (StatPearls CC BY-NC-ND 4.0, OpenStax CC BY-NC-SA 4.0); stages from HsapDv and lineage from Uberon (CC BY 3.0);
// cell names/IDs from the Cell Ontology (CC BY 4.0). Drawings are original schematics made in code. Nothing is written
// by a model. Education and research only; not medical advice.
import { scene } from './embryo_scenes.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cite = (q) => `${esc(q.src)}${q.section ? ' · ' + esc(q.section) : ''} · ${esc(q.licence)}`;
const qh = (q, extra = '') => q ? `<blockquote class="life-q ${extra}">“${esc(q.quote ?? q.text)}”<cite>${cite(q)}</cite></blockquote>` : '';
const clLink = (id, name) => id ? `<a class="ea-cl" href="http://purl.obolibrary.org/obo/${esc(id.replace(':', '_'))}" target="_blank" rel="noopener noreferrer" title="Cell Ontology ${esc(id)}">${esc(name || id)} · ${esc(id)} ↗</a>` : '';
const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAXW = 38;

let D, LC, OB; // data, layer colours, organs by id

function layerChips(codes) { return codes.map((c) => `<span class="life-k" style="--c:${LC[c].colour}">${esc(LC[c].name)}</span>`).join(' '); }
function sceneFor(w, sub = 0) {
  if (w === 1) return scene([0, 1, 2, 3][sub % 4]);
  if (w === 2) return scene(sub % 2 ? 5 : 4);
  if (w === 3) return scene(sub % 2 ? 7 : 6);
  if (w === 4) return scene(8);
  if (w <= 8) return scene(9);
  return scene(10 + Math.round(((w - 9) / (MAXW - 9)) * 6));
}
const evIn = (w) => D.events.filter((e) => e.w0 <= w && e.w1 >= w);
const stIn = (w) => D.stages.filter((s) => s.week === w);
const phaseOf = (w) => (w <= 8 ? 'Embryonic period' : 'Fetal period');

// ------------------------------------------------------------------------------------------ week by week --
function weekView(el) {
  const counts = Array.from({ length: MAXW }, (_, i) => evIn(i + 1).length);
  const mx = Math.max(...counts);
  el.innerHTML = `<p class="fine">Pick a week. You see a schematic of the embryo or fetus at that time, the official stage it is in (Carnegie stages for weeks 1–8, fetal weeks after that), and every sentence in the library that dates something to that week, grouped by organ. Bar height = how many dated sentences the sources hold for that week. Sources count weeks either from fertilisation or from the last period; each quote keeps its own wording, so read the week as the source states it.</p>
    <div class="ea-weeks" role="tablist">${counts.map((n, i) => `<button class="ea-wk ${i < 8 ? 'emb' : 'fet'}" data-w="${i + 1}" title="Week ${i + 1}: ${n} dated sentences"><i style="height:${Math.round(6 + 34 * (n / mx))}px"></i><b>${i + 1}</b></button>`).join('')}</div>
    <div class="ea-wkctl"><button class="ghost-btn" id="ea-wplay">▶ Play weeks</button><button class="ghost-btn" id="ea-wprev">◀</button><button class="ghost-btn" id="ea-wnext">▶</button><span class="fine muted">Embryonic period = weeks 1–8 · fetal period = week 9 to birth</span></div>
    <div class="ea-wkbody"><div><div class="life-stage" id="ea-wscene"></div><div id="ea-wstage"></div></div><div id="ea-wev"></div></div>`;
  let cur = 1, sub = 0, timer = null, anim = null;
  const show = (w) => {
    cur = Math.max(1, Math.min(MAXW, w)); sub = 0;
    el.querySelectorAll('.ea-wk').forEach((b) => b.classList.toggle('on', +b.dataset.w === cur));
    const sc = el.querySelector('#ea-wscene');
    sc.innerHTML = sceneFor(cur); clearInterval(anim);
    if (cur <= 3 && !RM) anim = setInterval(() => { sub++; sc.innerHTML = sceneFor(cur, sub); }, 1100);
    const st = stIn(cur);
    el.querySelector('#ea-wstage').innerHTML = `<h3>Week ${cur} · ${phaseOf(cur)}</h3>` + (st.length ? st.map((s) => `<div class="ea-stage"><b>${esc(s.name)}</b> <span class="fine muted">starts about day ${esc(s.start_day)} after fertilisation</span>
      ${s.def ? `<blockquote class="life-q">“${esc(s.def)}”${s.comment ? `<br>“${esc(s.comment)}”` : ''}<cite>HsapDv ${esc(s.id)} · CC BY 3.0</cite></blockquote>` : ''}</div>`).join('') : '<p class="fine muted">No HsapDv stage starts in this week.</p>');
    const ev = evIn(cur);
    const by = {}; ev.forEach((e) => (by[e.organ] ||= []).push(e));
    el.querySelector('#ea-wev').innerHTML = `<h3>What the sources date to week ${cur} <small>${ev.length} sentences</small></h3>` + (ev.length ? Object.entries(by).map(([o, list]) => {
      const O = OB[o];
      return `<details class="ea-og" open><summary style="--c:${LC[O.layers[0]].colour}">${O.icon} ${esc(O.label)} <small>${list.length}</small> <button class="ea-open" data-organ="${esc(o)}">organ page →</button></summary>
        ${list.map((e) => `<blockquote class="life-q" style="border-color:${LC[O.layers[0]].colour}"><span class="ea-said">${esc(e.said)}</span> “${esc(e.quote)}”<cite>${cite(e)}</cite></blockquote>`).join('')}</details>`;
    }).join('') : '<p class="fine muted">No sentence in the library dates an event to exactly this week; the stage description on the left still applies.</p>');
  };
  el.querySelectorAll('.ea-wk').forEach((b) => (b.onclick = () => { stop(); show(+b.dataset.w); }));
  const stop = () => { clearInterval(timer); timer = null; el.querySelector('#ea-wplay').textContent = '▶ Play weeks'; };
  el.querySelector('#ea-wprev').onclick = () => { stop(); show(cur - 1); };
  el.querySelector('#ea-wnext').onclick = () => { stop(); show(cur + 1); };
  el.querySelector('#ea-wplay').onclick = (ev) => {
    if (timer) return stop();
    ev.target.textContent = '⏸ Pause'; if (cur >= MAXW) show(1);
    timer = setInterval(() => (cur >= MAXW ? stop() : show(cur + 1)), 2600);
  };
  show(1);
  return (w) => show(w);
}

// ------------------------------------------------------------------------------------ organ timeline chart --
const X0 = 170, XW = 720;
const xw = (w) => X0 + (w <= 12 ? ((w - 1) / 11) * 0.6 : 0.6 + ((w - 12) / (MAXW + 1 - 12)) * 0.4) * XW;
function timelineView(el, go) {
  const rows = D.organs.filter((o) => o.n_events);
  const H = 30 + rows.length * 22;
  const ticks = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20, 24, 28, 32, 36];
  let bars = '';
  rows.forEach((o, r) => {
    const y = 30 + r * 22, col = LC[o.layers[0]].colour;
    bars += `<g class="ea-row" data-organ="${esc(o.id)}"><text x="${X0 - 8}" y="${y + 11}" text-anchor="end" class="ea-rl">${o.icon} ${esc(o.label.length > 24 ? o.label.slice(0, 23) + '…' : o.label)}</text><rect x="${X0}" y="${y + 1}" width="${XW}" height="18" class="ea-rowbg"/></g>`;
    D.events.filter((e) => e.organ === o.id).forEach((e) => {
      const i = D.events.indexOf(e), a = xw(e.w0) - 3, b = xw(Math.min(e.w1, MAXW)) + 3;
      bars += `<rect class="ea-bar ${e.w1 - e.w0 > 5 ? 'wide' : ''}" data-e="${i}" x="${a.toFixed(1)}" y="${y + (e.w1 - e.w0 > 5 ? 8 : 4)}" width="${Math.max(6, b - a).toFixed(1)}" height="${e.w1 - e.w0 > 5 ? 4 : 12}" rx="${e.w1 - e.w0 > 5 ? 2 : 4}" fill="${col}"><title>${esc(e.said)} · ${esc(e.quote.slice(0, 140))}</title></rect>`;
    });
  });
  el.innerHTML = `<p class="fine">Every organ on one time axis. Each bar is one dated sentence from that organ's chapters (its length = the time span the sentence gives; thin bars are broad spans such as “first trimester”). Weeks 1–12 are stretched because most of the building happens there. Tap a bar to read the sentence; tap an organ name to open its page. Colour = the germ layer the organ is shown under.</p>
    <div class="ea-legend">${Object.keys(LC).map((k) => `<span class="life-k" style="--c:${LC[k].colour}">${esc(LC[k].name)}</span>`).join(' ')}</div>
    <div class="ea-tlwrap"><svg viewBox="0 0 ${X0 + XW + 20} ${H + 10}" class="ea-tl" role="img" aria-label="organ development timeline">
      <rect x="${X0}" y="20" width="${(xw(8.5) - X0).toFixed(1)}" height="${H - 20}" class="ea-embband"/><text x="${X0 + 4}" y="14" class="ea-tk">embryonic (weeks 1–8)</text><text x="${xw(9) + 4}" y="14" class="ea-tk">fetal (week 9 → birth)</text>
      ${ticks.map((w) => `<line x1="${xw(w)}" x2="${xw(w)}" y1="22" y2="${H}" class="ea-grid"/><text x="${xw(w)}" y="${H + 9}" text-anchor="middle" class="ea-tk">${w}</text>`).join('')}
      ${bars}</svg></div><div id="ea-tlq" class="life-detail"></div>`;
  const out = el.querySelector('#ea-tlq');
  el.querySelectorAll('.ea-bar').forEach((b) => (b.onclick = () => {
    el.querySelectorAll('.ea-bar.on').forEach((x) => x.classList.remove('on')); b.classList.add('on');
    const e = D.events[+b.dataset.e], O = OB[e.organ];
    out.innerHTML = `<b>${O.icon} ${esc(O.label)}</b> · <span class="ea-said">${esc(e.said)}</span> (${e.w1 !== e.w0 ? `weeks ${e.w0}–${e.w1}` : `week ${e.w0}`}) ${qh(e)}<button class="ghost-btn ea-open" data-organ="${esc(O.id)}">Open ${esc(O.label)} →</button>`;
    out.querySelector('.ea-open').onclick = () => go('organ', O.id);
  }));
  el.querySelectorAll('.ea-row').forEach((g) => (g.querySelector('text').onclick = () => go('organ', g.dataset.organ)));
}

// --------------------------------------------------------------------------------- germ layers -> organs --
function layersView(el, go) {
  const cols = ['e', 'c', 'm', 'n', 'x'];
  const W = 900, top = 70, organsBy = cols.map((c) => D.organs.filter((o) => o.layers[0] === c && o.id !== 'early' && o.id !== 'ectoderm'));
  const rowsMax = Math.max(...organsBy.map((l) => l.length));
  const H = top + 70 + rowsMax * 34;
  const cx = (i) => 90 + i * ((W - 180) / (cols.length - 1));
  let svg = `<circle cx="${W / 2}" cy="26" r="17" class="ea-epi"/><text x="${W / 2}" y="30" text-anchor="middle" class="ea-tn">epiblast</text>`;
  cols.forEach((c, i) => {
    const x = cx(i), col = LC[c].colour;
    svg += `<path d="M${W / 2} 43 C ${W / 2} 60, ${x} 50, ${x} ${top - 4}" class="ea-flow" stroke="${col}"/>`;
    svg += `<g class="ea-lay" data-layer="${c}"><rect x="${x - 78}" y="${top}" width="156" height="30" rx="15" fill="${col}"/><text x="${x}" y="${top + 19}" text-anchor="middle" class="ea-ln">${esc(LC[c].name.replace(' (extra-embryonic)', ''))}</text></g>`;
  });
  // organs: under their first layer; extra curves to their other layers
  const pos = {};
  organsBy.forEach((list, i) => list.forEach((o, r) => { pos[o.id] = [cx(i), top + 70 + r * 34]; }));
  D.organs.forEach((o) => {
    const p = pos[o.id]; if (!p) return;
    o.layers.forEach((c, k) => {
      const lx = cx(cols.indexOf(c)), col = LC[c].colour;
      svg += `<path d="M${lx} ${top + 30} C ${lx} ${top + 50}, ${p[0]} ${p[1] - 30}, ${p[0]} ${p[1] - 12}" class="ea-flow ${k ? 'extra' : ''}" stroke="${col}"/>`;
    });
  });
  D.organs.forEach((o) => {
    const p = pos[o.id]; if (!p) return;
    svg += `<g class="ea-org" data-organ="${esc(o.id)}"><rect x="${p[0] - 80}" y="${p[1] - 12}" width="160" height="25" rx="7"/><text x="${p[0]}" y="${p[1] + 5}" text-anchor="middle" class="ea-tn">${o.icon} ${esc(o.label.length > 22 ? o.label.slice(0, 21) + '…' : o.label)}</text></g>`;
  });
  el.innerHTML = `<p class="fine">At gastrulation (week 3) the epiblast becomes three germ layers; the neural crest then breaks away from the edge of the neural tube, and the placenta and sacs form the support structures. Each organ sits under the layer it is mainly shown with; <b>dashed lines</b> mark the other layers that contribute to it. Tap a layer for its definition, or an organ to open its page.</p>
    <div class="ea-tlwrap"><svg viewBox="0 0 ${W} ${H}" class="ea-lmap" role="img" aria-label="germ layers to organs">${svg}</svg></div>
    <div id="ea-lq" class="life-detail"></div>`;
  const out = el.querySelector('#ea-lq');
  const showLayer = (c) => {
    const g = D.germ.find((x) => x.code === c);
    const list = D.organs.filter((o) => o.layers.includes(c) && o.id !== 'early');
    out.innerHTML = `<h3 style="color:${LC[c].colour}">${esc(LC[c].name)}</h3>${g ? qh(g.quote) : ''}
      <p class="fine muted">Organs shown with this layer (tap one):</p><div class="ea-chips">${list.map((o) => `<button class="ea-chip" data-organ="${esc(o.id)}">${o.icon} ${esc(o.label)}</button>`).join('')}</div>`;
    out.querySelectorAll('.ea-chip').forEach((b) => (b.onclick = () => go('organ', b.dataset.organ)));
  };
  el.querySelectorAll('.ea-lay').forEach((g) => (g.onclick = () => showLayer(g.dataset.layer)));
  el.querySelectorAll('.ea-org').forEach((g) => (g.onclick = () => go('organ', g.dataset.organ)));
  showLayer('e');
}

// ---------------------------------------------------------------------------------------- organ by organ --
const LEVELS = [['basic', 'Basic', 'what it is and why it matters'], ['core', 'How it develops', 'the development section, paragraph by paragraph'],
  ['advanced', 'Advanced', 'cells, molecules and signals'], ['clinical', 'When it goes wrong', 'conditions named in the chapter — reference only']];
function organView(el) {
  const groups = [...new Set(D.organs.map((o) => o.system))];
  el.innerHTML = `<div class="ea-organ"><nav class="ea-olist">${groups.map((g) => `<p class="ea-grp">${esc(g)}</p>${D.organs.filter((o) => o.system === g).map((o) => `<button class="ea-ob" data-organ="${esc(o.id)}"><span>${o.icon}</span> ${esc(o.label)} <i style="background:${LC[o.layers[0]].colour}"></i></button>`).join('')}`).join('')}</nav><div id="ea-odetail"></div></div>`;
  const det = el.querySelector('#ea-odetail');
  let level = 'basic';
  const render = (id) => {
    const O = OB[id]; if (!O) return;
    el.querySelectorAll('.ea-ob').forEach((b) => b.classList.toggle('on', b.dataset.organ === id));
    const ev = D.events.filter((e) => e.organ === id);
    const lin = O.lineage?.chain;
    det.innerHTML = `<h3>${O.icon} ${esc(O.label)}</h3>
      <div class="ea-meta">${layerChips(O.layers)} <span class="fine muted">· ${O.chapters.length} chapter${O.chapters.length > 1 ? 's' : ''}: ${O.chapters.map(esc).join(' · ')}</span></div>
      ${lin ? `<div class="ea-lin"><span class="fine muted">Uberon lineage${O.lineage.partial ? ' (as far as Uberon records it)' : ''}:</span> ${lin.map((c, i) => `${i ? ` <span class="ea-how">${esc(c.how)}</span> ` : ''}<a href="http://purl.obolibrary.org/obo/${esc(c.id.replace(':', '_'))}" target="_blank" rel="noopener noreferrer" class="ea-ln2">${esc(c.name)}</a>`).join(' ')}</div>` : ''}
      ${O.layer_evidence.map((x) => x.quote ? `<p class="fine muted">Why it is shown under ${esc(LC[x.layer].name)}:</p>${qh(x.quote)}` : `<p class="fine muted">${esc(LC[x.layer].name)}: no sentence in these chapters names the layer; shown there by the standard germ-layer classification.</p>`).join('')}
      ${ev.length ? `<h4>Its timeline <small>${ev.length} dated sentences</small></h4><svg viewBox="0 0 900 46" class="ea-mini">${[1, 4, 8, 12, 20, 28, 36].map((w) => `<line x1="${xw(w) - 150}" x2="${xw(w) - 150}" y1="6" y2="30" class="ea-grid"/><text x="${xw(w) - 150}" y="42" text-anchor="middle" class="ea-tk">wk ${w}</text>`).join('')}
        ${ev.map((e, k) => `<rect class="ea-bar" data-k="${k}" x="${(xw(e.w0) - 153).toFixed(1)}" y="${8 + (k % 3) * 7}" width="${Math.max(6, xw(Math.min(e.w1, MAXW)) - xw(e.w0) + 6).toFixed(1)}" height="6" rx="3" fill="${LC[O.layers[0]].colour}"><title>${esc(e.said)}</title></rect>`).join('')}</svg>
        <details class="ea-evl"><summary>Read the dated sentences in time order</summary>${ev.map((e) => `<blockquote class="life-q"><span class="ea-said">wk ${e.w0}${e.w1 !== e.w0 ? '–' + e.w1 : ''} · ${esc(e.said)}</span> “${esc(e.quote)}”<cite>${cite(e)}</cite></blockquote>`).join('')}</details>` : ''}
      <div class="ea-levels">${LEVELS.map(([k, n, h]) => `<button class="ea-lv ${k === level ? 'on' : ''}" data-lv="${k}" title="${esc(h)}" ${O.levels[k].length ? '' : 'disabled'}>${esc(n)} <small>${O.levels[k].length}</small></button>`).join('')}</div>
      <div id="ea-paras"></div>`;
    const paras = det.querySelector('#ea-paras');
    const showLv = (k) => {
      level = k; det.querySelectorAll('.ea-lv').forEach((b) => b.classList.toggle('on', b.dataset.lv === k));
      const L = O.levels[k];
      const note = LEVELS.find((x) => x[0] === k)[2];
      paras.innerHTML = `<p class="fine muted">${esc(note)} · read top to bottom, each paragraph exactly as written in the source${k === 'clinical' ? ' · listed for learning, never a diagnosis' : ''}.</p>` +
        (L.length ? L.map((p, i) => `<div class="ea-para"><span class="ea-pn">${i + 1}</span><div><p>${esc(p.text)}</p><cite class="fine muted">${esc(p.src)} · ${esc(p.section)} · ${esc(p.licence)}</cite></div></div>`).join('') : '<p class="fine muted">The chapters have no section at this level.</p>');
    };
    det.querySelectorAll('.ea-lv').forEach((b) => (b.onclick = () => showLv(b.dataset.lv)));
    det.querySelectorAll('.ea-mini .ea-bar').forEach((b) => (b.onclick = () => { const d = det.querySelector('.ea-evl'); d.open = true; d.querySelectorAll('blockquote')[+b.dataset.k]?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
    showLv(O.levels[level].length ? level : 'core');
  };
  el.querySelectorAll('.ea-ob').forEach((b) => (b.onclick = () => { render(b.dataset.organ); if (innerWidth < 900) det.scrollIntoView({ behavior: 'smooth' }); }));
  render('early');
  return render;
}

// ------------------------------------------------------------------------------------ stem cells & demand --
function stemView(el) {
  const S = D.stem;
  // potency staircase
  const stair = S.potency.slice(1, 6);
  const pot = `<svg viewBox="0 0 620 230" class="ea-stair" role="img" aria-label="potency staircase">${stair.map((p, i) => {
    const x = 20 + i * 118, y = 20 + i * 38;
    return `<g class="ea-step" data-p="${i + 1}"><rect x="${x}" y="${y}" width="112" height="${210 - y}" rx="8" fill="${p.colour}" opacity=".85"/><text x="${x + 56}" y="${y + 22}" text-anchor="middle" class="ea-ln">${esc(p.label)}</text><text x="${x + 56}" y="${y + 40}" text-anchor="middle" class="ea-sm">${esc(p.cell || '')}</text></g>`;
  }).join('')}<text x="610" y="222" text-anchor="end" class="ea-tk">more specialised →</text><text x="20" y="12" class="ea-tk">← can become more kinds of cell</text></svg>`;
  // blood tree
  const B = S.blood, kids = (id) => B.filter((b) => b.parent === id);
  const P = {}; P.hsc = [330, 34]; P.mpp = [330, 100]; P.cmp = [170, 170]; P.clp = [520, 170];
  kids('cmp').forEach((b, i) => (P[b.id] = [30 + i * 64, 262]));
  kids('clp').forEach((b, i) => (P[b.id] = [450 + i * 80, 262]));
  const edge = (b) => `M${P[b.parent][0]} ${P[b.parent][1] + 14} C ${P[b.parent][0]} ${(P[b.parent][1] + P[b.id][1]) / 2}, ${P[b.id][0]} ${(P[b.parent][1] + P[b.id][1]) / 2}, ${P[b.id][0]} ${P[b.id][1] - 14}`;
  const tree = `<svg viewBox="0 0 680 300" class="ea-btree" role="img" aria-label="blood cell family tree">
    ${B.filter((b) => b.parent).map((b) => `<path id="ea-e-${b.id}" d="${edge(b)}" class="ea-be" data-to="${b.id}"/>`).join('')}
    <g id="ea-dots"></g>
    ${B.map((b) => `<g class="ea-bn" data-b="${b.id}"><circle cx="${P[b.id][0]}" cy="${P[b.id][1]}" r="${b.parent ? (kids(b.id).length ? 15 : 12) : 19}"/><text x="${P[b.id][0]}" y="${P[b.id][1] + (kids(b.id).length || !b.parent ? -24 : 27)}" text-anchor="middle" class="ea-tn">${esc(b.label.replace(' → platelets', ''))}</text></g>`).join('')}
    <path d="M${P.hsc[0] + 19} ${P.hsc[1] - 6} a 14 14 0 1 1 0 12" class="ea-self"/><text x="${P.hsc[0] + 54}" y="${P.hsc[1] + 4}" class="ea-sm">self-renews</text></svg>`;
  el.innerHTML = `<p class="fine">Basic to advanced: what a stem cell is, the ladder of potency from the fertilised egg down to one fixed cell type, how one blood stem cell makes every blood cell, which body signal makes which line grow when the body needs more, and the stem cells that keep repairing tissues through life. Drawings are schematic; every sentence is quoted.</p>
    <h3>1 · What a stem cell is</h3>${qh(S.potency[0].quote)}${qh(S.potency[6].quote)}${qh(S.potency[7].quote)}
    <h3>2 · The potency ladder <small>tap a step</small></h3><div class="ea-tlwrap">${pot}</div><div id="ea-potq" class="life-detail"></div>
    <h3>3 · Watch one cell become many</h3>
    <p class="fine">A stem cell divides; one daughter stays a stem cell (self-renewal, so the supply never runs out), the other becomes a progenitor that keeps dividing and specialising. Press Divide to step through it.</p>
    <div class="ea-divwrap"><svg viewBox="0 0 640 170" class="ea-div" id="ea-div"></svg><div><button class="ghost-btn" id="ea-divb">➗ Divide</button> <button class="ghost-btn" id="ea-divr">↺ Reset</button><p class="fine muted" id="ea-divt"></p></div></div>
    <h3>4 · One blood stem cell → every blood cell, on demand</h3>
    <p class="fine">Pick what the body needs. The line that grows lights up and cells flow along it; the signal that drives it, and the sentences that say so, appear below. (Flow speed is illustrative, not a measured rate.)</p>
    <div class="ea-dem">${S.demand.map((d) => `<button class="ea-db" data-d="${esc(d.id)}">${d.icon} ${esc(d.label)}</button>`).join('')}<button class="ea-db" data-d="">⚖️ Steady state</button></div>
    <div class="ea-tlwrap">${tree}</div><div id="ea-demq" class="life-detail"></div>
    <h3>5 · Where blood is made before birth</h3>
    <div class="ea-sites">${S.sites.map((s) => `<div class="ea-site"><b>${esc(s.site)}</b>${s.w ? `<span class="ea-said">week ${s.w[0]}${s.w[1] !== s.w[0] ? '–' + s.w[1] : ''}</span>` : ''}${qh(s.quote)}</div>`).join('<span class="ea-arrow">→</span>')}</div>
    <h3>6 · Stem cells that repair the body through life</h3>
    <div class="ext-grid">${S.tissue.map((t) => `<div class="ext-card ea-tc"><b>${t.icon} ${esc(t.label)}</b><svg viewBox="0 0 220 60" class="ea-mdiv"><circle cx="30" cy="30" r="16" class="s"/><path d="M48 30 H 92" class="a"/><circle cx="112" cy="18" r="11" class="s"/><circle cx="112" cy="44" r="11" class="d"/><path d="M126 44 H 158" class="a"/><circle cx="176" cy="44" r="10" class="f"/><circle cx="198" cy="44" r="10" class="f"/></svg>
      <p class="fine"><b>Makes:</b> ${esc(t.makes)} ${clLink(t.cl, t.cell)}</p>${t.quotes.map((q) => qh(q)).join('')}</div>`).join('')}</div>`;

  // potency detail
  const pq = el.querySelector('#ea-potq');
  const showPot = (i) => { const p = S.potency[i]; el.querySelectorAll('.ea-step').forEach((g) => g.classList.toggle('on', +g.dataset.p === i)); pq.innerHTML = `<b style="color:${p.colour}">${esc(p.label)}</b> ${clLink(p.cl, p.cell)}${qh(p.quote)}`; };
  el.querySelectorAll('.ea-step').forEach((g) => (g.onclick = () => showPot(+g.dataset.p)));
  showPot(1);

  // division animation (schematic, generations of an asymmetric division)
  const dv = el.querySelector('#ea-div'), dt = el.querySelector('#ea-divt');
  let gen = 0;
  const drawDiv = () => {
    const stems = [[60, 85]], prog = [], fin = [];
    for (let g = 1; g <= gen; g++) { prog.push([60 + g * 100, 50]); for (let k = 0; k < 2; k++) fin.push([88 + g * 100 + k * 22, 112 + k * 22]); }
    dv.innerHTML = `${stems.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="24" class="s ${gen ? 'pulse' : ''}"/><text x="${x}" y="${y + 40}" text-anchor="middle" class="ea-sm">stem cell</text>`).join('')}
      ${prog.map(([x, y], i) => `<path d="M${i ? prog[i - 1][0] + 14 : 84} ${i ? y : 80} Q ${x - 30} ${y - 10}, ${x - 16} ${y}" class="a"/><circle cx="${x}" cy="${y}" r="15" class="d enter"/>`).join('')}
      ${fin.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" class="f enter"/>`).join('')}
      ${gen ? `<text x="${prog[prog.length - 1][0]}" y="22" text-anchor="middle" class="ea-sm">progenitors</text><text x="${fin[fin.length - 1][0]}" y="160" text-anchor="middle" class="ea-sm">specialised cells</text>` : ''}`;
    dt.textContent = gen ? `Division ${gen}: still one stem cell; ${prog.length} progenitor${prog.length > 1 ? 's' : ''} made so far, ${fin.length} specialised cells.` : 'One stem cell, waiting for a signal.';
  };
  el.querySelector('#ea-divb').onclick = () => { if (gen < 5) gen++; drawDiv(); };
  el.querySelector('#ea-divr').onclick = () => { gen = 0; drawDiv(); };
  drawDiv();

  // demand -> path highlight + flowing dots
  const dq = el.querySelector('#ea-demq'), dots = el.querySelector('#ea-dots');
  const setDemand = (id) => {
    const d = S.demand.find((x) => x.id === id);
    el.querySelectorAll('.ea-db').forEach((b) => b.classList.toggle('on', b.dataset.d === (id || '')));
    const on = new Set(d ? d.path : []);
    el.querySelectorAll('.ea-be').forEach((p) => p.classList.toggle('on', on.has(p.dataset.to)));
    el.querySelectorAll('.ea-bn').forEach((g) => g.classList.toggle('on', on.has(g.dataset.b)));
    const edges = d ? d.path.filter((n) => n !== 'hsc') : B.filter((b) => b.parent).map((b) => b.id);
    dots.innerHTML = RM ? '' : edges.map((n) => [0, 1, 2].map((k) => `<circle r="${d ? 4.5 : 3}" class="ea-dot ${d ? 'hot' : ''}"><animateMotion dur="${d ? 1.4 : 4.5}s" begin="${(k * (d ? 0.47 : 1.5)).toFixed(2)}s" repeatCount="indefinite"><mpath href="#ea-e-${n}"/></animateMotion></circle>`).join('')).join('');
    dq.innerHTML = d ? `<h4>${d.icon} ${esc(d.label)}</h4><p><b>Signal:</b> ${esc(d.signal)} · <b>grows:</b> ${d.path.filter((n) => !['hsc', 'mpp'].includes(n)).map((n) => esc(B.find((b) => b.id === n).label)).join(', ')}</p>${d.quotes.map((q) => qh(q)).join('')}`
      : `<p class="fine">In steady state every line ticks over slowly. Tap any cell in the tree for what it is.</p>${qh(B[0].quote)}`;
  };
  el.querySelectorAll('.ea-db').forEach((b) => (b.onclick = () => setDemand(b.dataset.d)));
  el.querySelectorAll('.ea-bn').forEach((g) => (g.onclick = () => {
    const b = B.find((x) => x.id === g.dataset.b);
    dq.innerHTML = `<h4>${esc(b.label)}</h4>${clLink(b.cl, b.cl_name)}${b.quote ? qh(b.quote) : '<p class="fine muted">Named in the Cell Ontology; its role is in the quotes of its parent progenitor.</p>'}`;
  }));
  setDemand('');
}

// ------------------------------------------------------------------------------------------------- mount --
export async function embryoAtlas(host) {
  D = await fetch('/Vivarta_4D/rt/life/embryo_atlas.json').then((r) => r.json()).catch(() => null);
  if (!D) { host.innerHTML = '<p class="muted">Embryology atlas data not available.</p>'; return; }
  LC = D.layers; OB = Object.fromEntries(D.organs.map((o) => [o.id, o]));
  const TABS = [['week', '📅 Week by week'], ['timeline', '🧭 All organs on one timeline'], ['layers', '🟣 Germ layers → organs'], ['organ', '🫀 Organ by organ'], ['stem', '🌱 Stem cells & growth on demand']];
  const nParas = D.organs.reduce((a, o) => a + Object.values(o.levels).reduce((b, l) => b + l.length, 0), 0);
  host.innerHTML = `<p class="fine">${D.organs.length} organ groups from ${new Set(D.organs.flatMap((o) => o.chapters)).size} embryology chapters · ${nParas} paragraphs · ${D.events.length} dated sentences · ${D.stages.length} HsapDv stages. Sources: ${esc(D.sources.library)}; ${esc(D.sources.hsapdv)}; ${esc(D.sources.uberon)}; ${esc(D.sources.cell_ontology)}. Built ${esc(D.built)}.</p>
    <div class="ea-tabs" role="tablist">${TABS.map(([k, n]) => `<button class="ea-tab" data-t="${k}">${n}</button>`).join('')}</div>
    ${TABS.map(([k]) => `<div class="ea-pane" data-p="${k}" hidden></div>`).join('')}`;
  const panes = Object.fromEntries(TABS.map(([k]) => [k, host.querySelector(`.ea-pane[data-p="${k}"]`)]));
  const made = {};
  let organRender = null, weekShow = null;
  const go = (t, arg) => {
    host.querySelectorAll('.ea-tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    Object.entries(panes).forEach(([k, p]) => (p.hidden = k !== t));
    if (!made[t]) {
      made[t] = true;
      if (t === 'week') weekShow = weekView(panes.week);
      if (t === 'timeline') timelineView(panes.timeline, go);
      if (t === 'layers') layersView(panes.layers, go);
      if (t === 'organ') organRender = organView(panes.organ);
      if (t === 'stem') stemView(panes.stem);
    }
    if (t === 'organ' && arg) organRender(arg);
    if (t === 'week' && arg) weekShow(arg);
    if (arg) host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  host.querySelectorAll('.ea-tab').forEach((b) => (b.onclick = () => go(b.dataset.t)));
  host.addEventListener('click', (e) => { const b = e.target.closest('.ea-open'); if (b && b.dataset.organ && !b.onclick) { e.preventDefault(); go('organ', b.dataset.organ); } });
  go('week');
  window.__embryo = { go, D };
}
