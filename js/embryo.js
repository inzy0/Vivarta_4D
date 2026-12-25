// Life tab → "Embryology, week by week" + "Stem cells on demand". Data: /rt/life/embryo.json (tools/embryo_build.py)
// and the stage quotes / pictures / clips already in life.json. Every sentence is quoted unchanged from StatPearls,
// OpenStax or the EBMT Handbook (licence shown on each quote). The drawings and animations are original schematics
// drawn here (not to scale, not from any image); cell counts in the stem-cell animation are illustrative doublings.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GERM = { ectoderm: '#bb9af7', mesoderm: '#7dcfff', endoderm: '#e0af68', extraembryonic: '#9aa5ce' };
const LVL = { basic: 'Basic', depth: 'In depth', adv: 'Advanced' };
let E = null, L = null, IMG = {}, VID = {};
const qt = (x) => (x?.q ? `<blockquote class="life-q">“${esc(x.q)}”<cite>${esc(x.src)}${x.sec ? ' · ' + esc(x.sec) : ''} · ${esc(x.lic)}</cite></blockquote>` : '');
const organ = (id) => E.organs.find((o) => o.id === id);
const layerCol = (k) => GERM[E.layers[k]?.germ] || '#9ece6a';
const chip = (id) => { const o = organ(id); return o ? `<button class="em-chip" data-organ="${id}" style="--c:${layerCol(o.layers[0])}">${esc(o.n)}</button>` : ''; };
const blockLabel = (w) => (w.a === w.b ? `Week ${w.a}` : `Weeks ${w.a}–${w.b}`);

// ------------------------------------------------------------------ schematic drawings, one per stage block
function drawing(a) {
  const C = { ecto: GERM.ectoderm, meso: GERM.mesoderm, endo: GERM.endoderm, cell: '#9ece6a', ink: '#cfe3ff', sac: 'rgba(125,207,255,.25)' };
  const t = (x, y, s, anchor = 'middle') => `<text x="${x}" y="${y}" class="em-t" text-anchor="${anchor}">${s}</text>`;
  if (a === 1) { // zygote -> 2 cells -> morula -> blastocyst
    const zona = (cx) => `<circle cx="${cx}" cy="120" r="34" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="2"/>`;
    const ring = (cx, r, rr, n) => Array.from({ length: n }, (_, i) => { const g = (i / n) * Math.PI * 2; return `<circle cx="${cx + Math.cos(g) * r}" cy="${120 + Math.sin(g) * r}" r="${rr}" fill="${C.cell}"/>`; }).join('');
    return zona(50) + `<circle cx="50" cy="120" r="24" fill="${C.cell}" class="em-pulse"/>` + t(50, 175, 'zygote')
      + zona(140) + ring(140, 12, 13, 2) + t(140, 175, '2 cells')
      + zona(230) + ring(230, 16, 9, 8) + ring(230, 5, 7, 3) + t(230, 175, 'morula')
      + zona(320) + ring(320, 27, 6, 16) + `<ellipse cx="308" cy="108" rx="13" ry="9" fill="${C.ecto}"/>` + t(320, 175, 'blastocyst')
      + `<path d="M85 120h18M175 120h18M265 120h18" stroke="${C.ink}" stroke-width="2" marker-end="url(#em-ar)"/>`;
  }
  if (a === 2) return `<rect x="10" y="150" width="360" height="80" rx="10" fill="rgba(224,175,104,.16)"/>${t(60, 222, 'uterine wall', 'start')}`
    + `<circle cx="190" cy="140" r="58" fill="none" stroke="${C.cell}" stroke-dasharray="5 4"/>${t(190, 74, 'trophoblast invades the wall')}`
    + `<ellipse cx="190" cy="128" rx="44" ry="10" fill="${C.ecto}"/><ellipse cx="190" cy="146" rx="44" ry="9" fill="${C.endo}"/>`
    + t(250, 126, 'epiblast', 'start') + t(250, 152, 'hypoblast', 'start') + `<path d="M150 118 q40 -36 80 0" fill="${C.sac}"/>` + t(190, 104, 'amniotic cavity');
  if (a === 3) return `<ellipse cx="190" cy="92" rx="150" ry="20" fill="${C.ecto}"/><ellipse cx="190" cy="128" rx="150" ry="16" fill="${C.meso}" class="em-fade"/><ellipse cx="190" cy="162" rx="150" ry="20" fill="${C.endo}"/>`
    + `<path d="M190 72v112" stroke="#fff" stroke-dasharray="4 4"/><rect x="183" y="122" width="14" height="12" rx="4" fill="#fff" opacity=".8"/>`
    + t(190, 64, 'primitive streak · notochord') + t(350, 96, 'ectoderm', 'end') + t(350, 132, 'mesoderm', 'end') + t(350, 166, 'endoderm', 'end');
  if (a <= 8) { // C-shaped embryo grows features week by week
    const s = 0.62 + (a - 4) * 0.11;
    const limb = a >= 5 ? (a >= 7 ? `<path d="M40 30 l26 14 m-6 -20 l10 22 m-26 2 l30 6" stroke="${C.meso}" stroke-width="5" stroke-linecap="round"/>` : `<ellipse cx="54" cy="36" rx="${a === 5 ? 9 : 14}" ry="${a === 5 ? 6 : 9}" fill="${C.meso}"/>`) : '';
    const leg = a >= 5 ? `<ellipse cx="38" cy="96" rx="${a >= 7 ? 16 : 9}" ry="${a >= 7 ? 9 : 6}" fill="${C.meso}"/>` : '';
    return `<g transform="translate(150 120) scale(${s})">
      <path d="M-20 -95 Q70 -100 78 -20 Q82 60 10 92 Q-40 108 -58 70 Q-30 70 -24 34 Q-62 26 -56 -26 Q-50 -80 -20 -95Z" fill="${C.cell}" opacity=".92"/>
      <path d="M-30 -84 Q55 -88 64 -18 Q68 50 8 80" fill="none" stroke="${C.ecto}" stroke-width="7" stroke-linecap="round"/>
      <circle cx="-16" cy="-6" r="${a >= 4 ? 15 : 0}" fill="#ff7a93" class="em-pulse"/>
      ${a >= 4 ? '<path d="M-44 -40 q8 -4 0 -10 m4 18 q8 -4 0 -10 m4 18 q8 -4 0 -10" stroke="#e0af68" stroke-width="3" fill="none"/>' : ''}
      ${a >= 5 ? `<circle cx="-28" cy="-64" r="${a >= 7 ? 7 : 5}" fill="#1a1b26" stroke="${C.ecto}" stroke-width="2"/>` : ''}
      ${limb}${leg}
      ${a >= 6 ? '<path d="M-6 -88 q10 6 4 16" stroke="#bb9af7" stroke-width="3" fill="none"/>' : ''}</g>`
      + t(150, 236, a === 4 ? 'folding · neural tube · heart tube beating' : a === 5 ? 'limb buds · eye · pharyngeal arches' : a === 6 ? 'hand plates · ear · gut loops' : a === 7 ? 'fingers separate · organs take shape' : 'all organ systems laid down')
      + `<text x="292" y="40" class="em-t" text-anchor="middle">heart</text><path d="M292 46 L ${150 - 16 * s} ${120 - 6 * s}" stroke="rgba(255,122,147,.5)"/>`;
  }
  const k = Math.min(1, (a - 9) / 28), s = 0.55 + k * 0.6; // fetus grows
  return `<ellipse cx="190" cy="125" rx="${120 + k * 50}" ry="${100 + k * 18}" fill="${C.sac}"/>
    <g transform="translate(190 125) scale(${s})"><path d="M-10 -70 Q48 -70 52 -18 Q55 34 8 58 Q-32 74 -52 42 Q-26 48 -24 12 Q-58 12 -52 -26 Q-45 -64 -10 -70Z" fill="${C.cell}" opacity="${0.75 + k * 0.25}"/>
      <circle cx="14" cy="-48" r="22" fill="${C.cell}"/><circle cx="20" cy="-52" r="3" fill="#1a1b26"/>
      <path d="M-30 -4 q-14 22 4 30 M10 30 q-6 24 14 30" stroke="#8fb86a" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="M-46 30 Q-90 60 -120 40" stroke="#e0af68" stroke-width="5" fill="none"/></g>`
    + t(190, 248, a < 13 ? 'fetus: growth and maturation' : a < 25 ? 'second trimester' : a < 37 ? 'third trimester' : 'term');
}

// ------------------------------------------------------------------ panels
function weekPanel(host) {
  const W = E.weeks;
  host.innerHTML = `<div class="em-strip">${W.map((w, i) => `<button class="em-wk${i < 8 ? ' emb' : ''}" data-i="${i}" title="${esc(w.title)}"><b>${w.a === w.b ? w.a : `${w.a}–${w.b}`}</b></button>`).join('')}
      <button class="ghost-btn em-play">▶ Play</button></div>
    <div class="em-period"><span style="flex:8">Embryonic period · weeks 1–8</span><span style="flex:8">Fetal period · week 9 to birth</span></div>
    <div class="em-week"><div class="em-left"><svg viewBox="0 0 380 250" class="em-svg"><defs><marker id="em-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#cfe3ff"/></marker></defs><g class="em-draw"></g></svg>
      <p class="fine muted">Schematic drawing, not to scale.</p><div class="em-media"></div></div>
      <div class="em-right"></div></div>`;
  let cur = 0, lvl = 'basic', timer = null;
  const keyEvents = (w) => (L?.embryo || []).filter((e) => { const m = e.when.match(/(\d+)/); if (!m) return false; let n = +m[1]; if (/^Day/i.test(e.when)) n = Math.max(1, Math.ceil(n / 7)); return n >= w.a && n <= w.b; });
  const show = (i) => {
    cur = i; const w = W[i];
    host.querySelectorAll('.em-wk').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    host.querySelector('.em-draw').innerHTML = drawing(w.a);
    const ke = keyEvents(w);
    const media = ke.flatMap((e) => [...(VID[e.imgkey] || []).map((v) => `<figure class="life-vid sm"><video src="/Vivarta_4D/rt/life/vid/${esc(v.file)}" autoplay loop muted playsinline preload="metadata"></video><figcaption>${esc(v.title)} · <a href="${esc(v.page)}" target="_blank" rel="noopener noreferrer">${esc(v.licence)} ↗</a></figcaption></figure>`),
      ...(IMG[e.imgkey] || []).slice(0, 1).map((m) => `<figure class="life-fig"><img loading="lazy" src="/Vivarta_4D/rt/life/img/${esc(m.file)}" alt="${esc(m.title)}"><figcaption>${esc(m.title)}${m.author ? ' · ' + esc(m.author) : ''} · <a href="${esc(m.page)}" target="_blank" rel="noopener noreferrer">${esc(m.licence)} ↗</a></figcaption></figure>`)]);
    host.querySelector('.em-media').innerHTML = media.slice(0, 3).join('');
    const cnt = { basic: 0, depth: 0, adv: 0 }; w.items.forEach((x) => cnt[x.lvl]++);
    const items = w.items.filter((x) => x.lvl === lvl);
    host.querySelector('.em-right').innerHTML = `<h3>${blockLabel(w)} · ${esc(w.title)}</h3>
      ${ke.length ? `<div class="em-key"><p class="fine muted">Key events</p>${ke.map((e) => `<div><b>${esc(e.when)} · ${esc(e.title)}</b>${e.quote ? qt({ q: e.quote.quote, src: e.quote.src, sec: e.quote.section, lic: e.quote.licence }) : ''}</div>`).join('')}</div>` : ''}
      ${w.forming.length ? `<p class="fine muted">Forming or changing now (click for its full development story)</p><div class="em-chips">${w.forming.map(chip).join('')}</div>` : ''}
      <div class="em-lv">${Object.entries(LVL).map(([k, n]) => `<button class="chip-btn${k === lvl ? ' on' : ''}" data-lv="${k}">${n} (${cnt[k]})</button>`).join('')}</div>
      <div class="em-items">${items.length ? items.map((x) => `<div class="em-item"><span class="em-wbadge">wk ${x.w}</span>${x.organ ? chip(x.organ) : ''}${qt(x)}</div>`).join('') : '<p class="fine muted">No sentence at this level for these weeks; try another level.</p>'}</div>`;
    host.querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => { lvl = b.dataset.lv; show(cur); }));
  };
  host.querySelectorAll('.em-wk').forEach((b) => (b.onclick = () => { stop(); show(+b.dataset.i); }));
  const stop = () => { if (timer) { clearInterval(timer); timer = null; host.querySelector('.em-play').textContent = '▶ Play'; } };
  host.querySelector('.em-play').onclick = () => { if (timer) return stop(); host.querySelector('.em-play').textContent = '⏸ Pause'; timer = setInterval(() => { if (cur >= W.length - 1) return stop(); show(cur + 1); }, 4500); };
  show(0);
}

function layerPanel(host) {
  const subs = Object.entries(E.layers);
  const byGerm = {}; subs.forEach(([k, v]) => (byGerm[v.germ] ||= []).push(k));
  const organsOf = (k) => E.organs.filter((o) => o.layers.includes(k));
  host.innerHTML = `<div class="em-layers"><svg viewBox="0 0 420 300" class="em-lsvg" role="img" aria-label="Germ layers schematic">
      <g data-sub="surface"><rect x="20" y="30" width="380" height="34" rx="12" fill="${GERM.ectoderm}"/><text x="30" y="52" class="em-lt">Surface ectoderm</text></g>
      <g data-sub="neural"><rect x="170" y="70" width="80" height="34" rx="17" fill="#9d7cd8"/><text x="210" y="91" class="em-lt" text-anchor="middle">Neural tube</text></g>
      <g data-sub="crest"><circle cx="150" cy="80" r="9" fill="#c0a8ff"/><circle cx="270" cy="80" r="9" fill="#c0a8ff"/><text x="40" y="88" class="em-lt">Neural crest ●</text></g>
      <g data-sub="axial"><circle cx="210" cy="130" r="14" fill="#2ac3de"/><text x="210" y="160" class="em-lt" text-anchor="middle">Notochord</text></g>
      <g data-sub="paraxial"><rect x="140" y="116" width="44" height="34" rx="8" fill="#7dcfff"/><rect x="236" y="116" width="44" height="34" rx="8" fill="#7dcfff"/><text x="120" y="112" class="em-lt" text-anchor="end">Somites</text></g>
      <g data-sub="intermediate"><rect x="104" y="122" width="30" height="22" rx="6" fill="#89ddff"/><rect x="286" y="122" width="30" height="22" rx="6" fill="#89ddff"/><text x="330" y="138" class="em-lt">Intermediate</text></g>
      <g data-sub="lateral"><path d="M20 118 h80 v30 h-80z M320 118 h80 v30 h-80z" fill="#5fb3d9"/><text x="24" y="172" class="em-lt">Lateral plate</text></g>
      <g data-sub="endoderm"><rect x="20" y="190" width="380" height="34" rx="12" fill="${GERM.endoderm}"/><text x="30" y="212" class="em-lt">Endoderm → gut tube</text></g>
      <g data-sub="extra"><rect x="20" y="240" width="380" height="30" rx="12" fill="none" stroke="${GERM.extraembryonic}" stroke-dasharray="6 4"/><text x="30" y="260" class="em-lt">Extra-embryonic: trophoblast, amnion, yolk sac, placenta</text></g>
    </svg><p class="fine muted">Schematic cross-section after gastrulation (not to scale). Click a layer.</p></div>
    <div class="em-ltree">${Object.entries(byGerm).map(([g, ks]) => `<div class="em-germ" style="--c:${GERM[g]}"><h4>${g[0].toUpperCase() + g.slice(1)}</h4>${ks.map((k) => `<button class="em-sub" data-sub="${k}">${esc(E.layers[k].n)} <small>${organsOf(k).length} organs</small></button>`).join('')}</div>`).join('')}</div>
    <div class="em-ldetail"></div>`;
  const det = host.querySelector('.em-ldetail');
  const pick = (k) => {
    host.querySelectorAll('[data-sub]').forEach((x) => x.classList.toggle('on', x.dataset.sub === k));
    const v = E.layers[k];
    det.innerHTML = `<h3 style="color:${layerCol(k)}">${esc(v.n)}</h3>${v.quotes.map(qt).join('')}
      <p class="fine muted">Organs that develop from it (open one for its week-by-week story)</p><div class="em-chips">${organsOf(k).map((o) => chip(o.id)).join('')}</div>`;
  };
  host.querySelectorAll('[data-sub]').forEach((x) => (x.onclick = () => pick(x.dataset.sub)));
  pick('surface');
}

function mapPanel(host) {
  const sys = [...new Set(E.organs.map((o) => o.sys))];
  const X = (w) => 150 + (w - 1) * 17, ROW = 22; let y = 30, rows = '';
  const ticks = [1, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40].map((w) => `<text x="${X(w)}" y="16" class="em-tk" text-anchor="middle">${w}</text><line x1="${X(w)}" x2="${X(w)}" y1="20" y2="9999" class="em-gl"/>`).join('');
  for (const s of sys) {
    rows += `<text x="4" y="${y + 12}" class="em-sys">${esc(s)}</text>`; y += ROW;
    for (const o of E.organs.filter((x) => x.sys === s)) {
      const ws = o.weeks.map((x) => x.w), c = layerCol(o.layers[0]);
      const bar = ws.length ? `<rect x="${X(Math.min(...ws)) - 4}" y="${y + 4}" width="${X(Math.max(...ws)) - X(Math.min(...ws)) + 8}" height="12" rx="6" fill="${c}" opacity=".22"/>` : '';
      rows += `<g class="em-row" data-organ="${o.id}"><text x="14" y="${y + 14}" class="em-on">${esc(o.n)}</text>${bar}${o.weeks.map((x, i) => `<circle cx="${X(x.w)}" cy="${y + 10}" r="5" fill="${c}" class="em-dot" data-o="${o.id}" data-k="${i}"/>`).join('')}</g>`;
      y += ROW;
    }
  }
  host.innerHTML = `<p class="fine">Each dot is one quoted sentence that names a week for that organ (hover or click to read it); the band spans the first to the last such week. Colour = the germ layer it comes from. Click an organ name for its whole story.</p>
    <div class="em-mapwrap"><svg viewBox="0 0 ${X(40) + 20} ${y + 10}" class="em-map" style="min-width:${X(40) + 20}px">${ticks.replace(/9999/g, y)}<text x="${X(20)}" y="${y + 8}" class="em-tk" text-anchor="middle">weeks (as each source states them)</text>${rows}</svg></div><div class="em-mapq"></div>`;
  const out = host.querySelector('.em-mapq');
  host.querySelectorAll('.em-dot').forEach((d) => { const f = () => { const o = organ(d.dataset.o), x = o.weeks[+d.dataset.k]; out.innerHTML = `<b>${esc(o.n)} · week ${x.w}</b>${qt(x)}`; }; d.onmouseenter = f; d.onclick = (e) => { e.stopPropagation(); f(); }; });
}

function stemPanel(host) {
  const S = Object.fromEntries(E.stem.map((s) => [s.id, s]));
  const ladder = ['toti', 'pluri', 'multi', 'oligo', 'uni'];
  host.innerHTML = `<div class="em-stem">
    <div><h3>From one cell to every cell: the potency ladder</h3>${qt(S.what.quotes[0])}
      <div class="em-ladder">${ladder.map((k, i) => `<button class="em-step" data-st="${k}" style="--i:${i}"><b>${esc(S[k].t)}</b></button>`).join('')}</div><div class="em-stepq"></div>
      <h3>Self-renewal: keep one, send one</h3><svg viewBox="0 0 420 150" class="em-ren"><g class="em-rg"></g></svg>${S.self.quotes.map(qt).join('')}
      <h3>Where blood is made before birth</h3><div class="em-sites">${['Yolk sac', 'Aorta-gonad-mesonephros', 'Liver', 'Spleen', 'Bone marrow'].map((n, i) => `<span style="--i:${i}">${n}</span>`).join('<i>→</i>')}</div>${S.sites.quotes.map(qt).join('')}
      <h3>Reprogrammed stem cells</h3>${S.ips.quotes.map(qt).join('')}</div>
    <div><h3>Stem cells on demand</h3><p class="fine">Pick a need. The body senses it, sends a signal, and stem cells divide: one copy stays a stem cell, the other goes on to become the cell that is needed. Steps are quoted; the cell counts double at each stage as an illustration only.</p>
      <div class="em-dem">${E.demand.map((d) => `<button class="chip-btn" data-dem="${d.id}">${d.ic} ${esc(d.t)}</button>`).join('')}</div>
      <svg viewBox="0 0 460 260" class="em-dsvg"><g class="em-dg"></g></svg>
      <div class="em-dctl"><button class="ghost-btn em-dplay">▶ Play</button> <span class="fine muted em-dnote"></span></div>
      <ol class="em-dsteps"></ol>${qt(S.choose.quotes[0])}</div></div>`;
  const sq = host.querySelector('.em-stepq');
  host.querySelectorAll('.em-step').forEach((b) => (b.onclick = () => { host.querySelectorAll('.em-step').forEach((x) => x.classList.toggle('on', x === b)); sq.innerHTML = S[b.dataset.st].quotes.map(qt).join(''); }));
  host.querySelector('.em-step').click();
  // self-renewal loop: stem cell divides; one daughter stays (same colour), the other moves on and differentiates
  const rg = host.querySelector('.em-rg'); let rt = 0;
  const ren = () => { if (!host.isConnected) return; rt = (rt + 1) % 4;
    rg.innerHTML = `<circle cx="70" cy="75" r="26" fill="#7dcfff"/><text x="70" y="125" class="em-t" text-anchor="middle">stem cell</text>`
      + (rt >= 1 ? `<circle cx="${rt >= 2 ? 190 : 110}" cy="75" r="22" fill="${rt >= 3 ? '#9ece6a' : '#7aa2f7'}" class="em-move"/>` : '')
      + (rt >= 2 ? `<text x="190" y="125" class="em-t" text-anchor="middle">${rt >= 3 ? 'specialised cell' : 'progenitor'}</text>` : '')
      + (rt >= 3 ? `<circle cx="300" cy="55" r="14" fill="#9ece6a"/><circle cx="300" cy="95" r="14" fill="#9ece6a"/><circle cx="350" cy="75" r="14" fill="#9ece6a"/><text x="330" y="135" class="em-t" text-anchor="middle">more of them</text>` : '')
      + `<text x="12" y="22" class="em-t">${rt >= 1 ? 'divides → one stays a stem cell, one moves on' : ''}</text>`;
    setTimeout(ren, 1300); };
  ren();
  // demand simulator
  const dg = host.querySelector('.em-dg'), ol = host.querySelector('.em-dsteps'), note = host.querySelector('.em-dnote');
  let D = null, k = 0, timer = null;
  const drawD = () => {
    const n = D.cascade.length, dx = 380 / Math.max(1, n - 1);
    let g = `<text x="10" y="22" class="em-t">${D.ic} ${esc(D.t)}</text>`;
    g += `<path d="M30 60 C 80 40, 120 40, 150 70" stroke="#ffd166" stroke-width="${k >= 1 ? 3 : 1}" fill="none" stroke-dasharray="6 5" class="${k >= 1 ? 'em-flow' : ''}" marker-end="url(#em-ar2)"/><text x="40" y="48" class="em-t">${k >= 1 ? 'signal' : ''}</text>`;
    D.cascade.forEach((name, i) => {
      const x = 40 + i * dx, on = k >= 2 && i <= Math.min(n - 1, (k - 2) * Math.ceil(n / Math.max(1, D.steps.length - 1)) + 1), cnt = on ? Math.min(32, 2 ** i) : (i === 0 ? 1 : 0);
      const col = i === 0 ? '#7dcfff' : i === n - 1 ? '#9ece6a' : '#7aa2f7';
      for (let j = 0; j < Math.max(1, Math.min(cnt, 16)); j++) { const cx = x + ((j % 4) - 1.5) * 11, cy = 140 + Math.floor(j / 4) * 11 - 18; g += `<circle cx="${cx}" cy="${cy}" r="${i === 0 ? 13 : 5}" fill="${col}" opacity="${cnt ? 1 : 0.2}" ${on ? 'class="em-pop"' : ''}/>`; }
      g += `<text x="${x}" y="${190 + (i % 2) * 14}" class="em-t" text-anchor="middle">${esc(name)}</text>`;
      if (i < n - 1) g += `<path d="M${x + 16} 132 L${x + dx - 18} 132" stroke="rgba(207,227,255,.35)" marker-end="url(#em-ar2)"/>`;
    });
    if (k >= D.steps.length) g += `<text x="230" y="240" class="em-t" text-anchor="middle">${esc(D.cascade[n - 1])}: supply rises to meet the demand</text>`;
    dg.innerHTML = `<defs><marker id="em-ar2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#cfe3ff"/></marker></defs>` + g;
    ol.innerHTML = D.steps.map((s, i) => `<li class="${i < k ? 'done' : i === k ? 'now' : ''}"><b>${esc(s.label)}</b>${qt(s)}</li>`).join('');
    note.textContent = `step ${Math.min(k + 1, D.steps.length)} of ${D.steps.length}`;
  };
  const stopD = () => { clearInterval(timer); timer = null; host.querySelector('.em-dplay').textContent = '▶ Play'; };
  const choose = (id) => { stopD(); D = E.demand.find((d) => d.id === id); k = 0; host.querySelectorAll('[data-dem]').forEach((b) => b.classList.toggle('on', b.dataset.dem === id)); drawD(); };
  host.querySelectorAll('[data-dem]').forEach((b) => (b.onclick = () => choose(b.dataset.dem)));
  host.querySelector('.em-dplay').onclick = () => { if (timer) return stopD(); if (k >= D.steps.length) k = 0; host.querySelector('.em-dplay').textContent = '⏸ Pause';
    timer = setInterval(() => { k++; drawD(); if (k >= D.steps.length) stopD(); }, 2600); drawD(); };
  ol.onclick = (e) => { const li = e.target.closest('li'); if (!li) return; k = [...ol.children].indexOf(li); stopD(); drawD(); };
  choose(E.demand[0].id);
}

function organCard(id) {
  const o = organ(id); if (!o) return;
  let m = document.querySelector('#em-modal');
  if (!m) { m = document.createElement('div'); m.id = 'em-modal'; m.className = 'em-modal'; document.body.appendChild(m); m.onclick = (e) => { if (e.target === m || e.target.closest('.em-x')) m.hidden = true; }; addEventListener('keydown', (e) => { if (e.key === 'Escape') m.hidden = true; }); }
  const sec = (title, arr, extra = '') => (arr.length ? `<h4>${title}</h4>${extra}${arr.map(qt).join('')}` : '');
  m.innerHTML = `<div class="em-card"><button class="em-x ghost-btn" aria-label="Close">✕</button>
    <h2>${esc(o.n)} <small class="muted">${esc(o.sys)}</small></h2>
    <div class="em-chips">${o.layers.map((k) => `<span class="em-chip" style="--c:${layerCol(k)}">${esc(E.layers[k].n)}</span>`).join('')}</div>
    ${sec('In short', o.intro)}${sec('Where it comes from', o.origin)}
    ${o.weeks.length ? `<h4>Week by week</h4><ol class="em-tl">${o.weeks.map((x) => `<li><span class="em-wbadge">wk ${x.w}</span>${qt(x)}</li>`).join('')}</ol>` : ''}
    ${sec('How it develops', o.dev)}${sec('Advanced: cells, signals and genes', o.mol)}
    ${sec('When development goes wrong', o.wrong, '<p class="fine muted">For learning; not medical advice.</p>')}
    <p class="fine muted">Chapters: ${o.chapters.map(esc).join(' · ')}</p></div>`;
  m.hidden = false; m.querySelector('.em-card').scrollTop = 0;
}

export async function embryology(host, life, img, vid) {
  L = life; IMG = img || {}; VID = vid || {};
  try { E = await (await fetch('/Vivarta_4D/rt/life/embryo.json')).json(); } catch { host.innerHTML = '<p class="muted">Embryology data not found.</p>'; return; }
  const nq = E.weeks.reduce((a, w) => a + w.items.length, 0) + E.organs.reduce((a, o) => a + o.intro.length + o.origin.length + o.dev.length + o.mol.length + o.wrong.length + o.weeks.length, 0);
  host.innerHTML = `<div class="lt-tabs">${[['wk', '📅 Week by week'], ['ly', '🧫 Germ layers → organs'], ['mp', '🗺️ Organ development map'], ['sc', '🌱 Stem cells on demand']].map(([k, n], i) => `<button class="chip-btn${i ? '' : ' on'}" data-em="${k}">${n}</button>`).join('')}</div>
    <div class="em-pane" data-p="wk"></div><div class="em-pane" data-p="ly" hidden></div><div class="em-pane" data-p="mp" hidden></div><div class="em-pane" data-p="sc" hidden></div>
    <p class="fine muted">${nq.toLocaleString()} sentences across ${E.organs.length} organs and ${E.weeks.length} stages. ${esc(E.note)} ${esc(E.sources)} Education and research only; not medical advice.</p>`;
  const built = {}, make = { wk: weekPanel, ly: layerPanel, mp: mapPanel, sc: stemPanel };
  const tab = (k) => { host.querySelectorAll('[data-em]').forEach((b) => b.classList.toggle('on', b.dataset.em === k)); host.querySelectorAll('.em-pane').forEach((p) => { p.hidden = p.dataset.p !== k; });
    if (!built[k]) { built[k] = true; make[k](host.querySelector(`.em-pane[data-p="${k}"]`)); } };
  host.querySelectorAll('[data-em]').forEach((b) => (b.onclick = () => tab(b.dataset.em)));
  host.addEventListener('click', (e) => { const c = e.target.closest('[data-organ]'); if (c && host.contains(c)) organCard(c.dataset.organ); });
  tab('wk');
  window.__embryoWeeks = { tab, organCard, E }; // test/debug handle
}
