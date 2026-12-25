// "Life: molecule -> human" tab. One connected view across the levels of organisation, a cell family tree,
// an embryology timeline, and DNA -> biomolecules. Data: /rt/life/life.json (tools/life_build.py). Every sentence
// is quoted from a named open chapter (OpenStax CC BY-NC-SA, StatPearls CC BY-NC-ND); cell names/IDs from the
// Cell Ontology (CC BY 4.0). Nothing is written by a model. Education and research only; not medical advice.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND = { totipotent: '#ff9e64', pluripotent: '#f7768e', 'germ layer': '#bb9af7', 'multipotent stem': '#7dcfff', progenitor: '#7aa2f7', cell: '#9ece6a' };

function quoteHtml(q) {
  if (!q) return '';
  return `<blockquote class="life-q">“${esc(q.quote)}”<cite>${esc(q.src)}${q.section ? ' · ' + esc(q.section) : ''} · ${esc(q.licence)}</cite></blockquote>`;
}

function levels(D) {
  return `<section class="card life-sec" id="life-levels"><div class="card-h"><h2>🪜 Levels of organisation</h2><small>molecule → organism</small></div>
    <p class="fine">A human is built in nested levels: each level is made of the one below it and does something the parts alone cannot. Tap a level for what it is, what it needs, and what it is built from — each sentence quoted from its source.</p>
    <div class="life-ladder">${D.levels.map((l, i) => `<button class="life-rung" data-rung="${i}" style="--c:${['#7dcfff', '#7aa2f7', '#9ece6a', '#73daca', '#e0af68', '#ff9e64', '#f7768e'][i]}">
      <span class="life-ic">${l.icon}</span><b>${esc(l.label)}</b></button>${i < D.levels.length - 1 ? '<span class="life-up">↑</span>' : ''}`).join('')}</div>
    <div id="life-rung-detail" class="life-detail"></div></section>`;
}

function tree(D) {
  return `<section class="card life-sec" id="life-tree"><div class="card-h"><h2>🌳 Cell family tree, body organisation &amp; how systems work together</h2><small>open and shrink, as deep as the sources go</small></div>
    <p class="fine">From one fertilised cell, divisions branch into the three germ layers and then into every specialised cell, with the in-between maturation stages. Every node opens further: what it <b>develops into</b> and its <b>kinds</b> (sub-types). The second view goes from the whole body to organ systems, organs, their parts and tissues, and the cells found in each. The third shows how the organ systems work together. Colours on the cell tree mark potency: <span class="life-k" style="--c:#ff9e64">totipotent</span> <span class="life-k" style="--c:#f7768e">pluripotent</span> <span class="life-k" style="--c:#bb9af7">germ layer</span> <span class="life-k" style="--c:#7dcfff">stem</span> <span class="life-k" style="--c:#7aa2f7">progenitor</span> <span class="life-k" style="--c:#9ece6a">specialised cell</span>.</p>
    <div id="life-trees"><p class="fine muted">Loading the trees…</p></div></section>`;
}

function embryo() {
  return `<section class="card life-sec" id="life-embryo"><div class="card-h"><h2>🥚 Embryology, week by week</h2><small>one cell → a baby, basic to advanced</small></div>
    <p class="fine">Step through development week by week (weeks 1–8 one at a time, then the fetal period in 4-week blocks), see which organs are forming, and read each stage at three levels: <b>Basic</b>, <b>In depth</b> and <b>Advanced</b> (cells, signals, genes). Follow each germ layer to the organs it makes, see every organ's own timeline, and watch how stem cells grow into the cells the body needs on demand. Drawings are schematic; every sentence is quoted from its source.</p>
    <div id="life-embryo-body"><p class="fine muted">Loading embryology…</p></div></section>`;
}

function embryo4d() {
  return `<section class="card life-sec" id="life-e4"><div class="card-h"><h2>🧬 Embryology 4D — day by day, layer by layer</h2><small>4D model · pyramid · limbs · defects · growth · film</small></div>
    <p class="fine">Scrub a schematic 3D embryo through time from fertilisation to birth, follow each germ layer down the developmental pyramid, watch the limbs form, see when and how birth defects arise, and read the real growth numbers. Stage days and sizes come from published tables (CC BY 4.0); every sentence is quoted from its source; the 3D shapes are drawn in code. Education and research only.</p>
    <div id="life-e4-body"><p class="fine muted">Loading Embryology 4D…</p></div></section>`;
}

function atlas() {
  return `<section class="card life-sec" id="life-atlas"><div class="card-h"><h2>📚 Embryology atlas — week by week, organ by organ, stem cells</h2><small>basic → advanced, every line sourced</small></div>
    <div id="life-atlas-body"><p class="fine muted">Loading the embryology atlas…</p></div></section>`;
}

function dna(D) {
  return `<section class="card life-sec" id="life-dna"><div class="card-h"><h2>🧬 DNA → the molecules of the body</h2><small>one genome, every building block</small></div>
    <p class="fine">The same DNA is read to build proteins, and to run the pathways that make carbohydrates, fats, nucleic acids and blood cells. Each line quoted from its source.</p>
    <div class="ext-grid">${D.dna.map((x) => `<div class="ext-card"><b>${esc(x.icon)} ${esc(x.class)}</b>${quoteHtml(x.quote)}</div>`).join('')}</div>
    <h3>How the body builds them (pathways)</h3><p class="fine">Demand-driven: the body reads genes and runs these pathways when it needs the product.</p>
    <div class="ext-grid">${(D.pathways || []).map((x) => `<div class="ext-card"><b>${esc(x.icon)} ${esc(x.name)}</b>${quoteHtml(x.quote)}</div>`).join('')}</div></section>`;
}

function film(D, VID) {
  const groups = Object.entries(VID || {}).filter(([, v]) => v && v.length);
  if (!groups.length) return '';
  const label = { mitosis: 'Cell division (mitosis)', cleavage: 'Cleavage', morula: 'Morula', blastocyst: 'Blastocyst', gastrulation: 'Gastrulation', neural: 'Neural tube', organogenesis: 'Organogenesis / beating heart', fetal20: 'Development' };
  const n = groups.reduce((a, [, v]) => a + v.length, 0);
  return `<section class="card life-sec" id="life-film"><div class="card-h"><h2>🎬 Development on film</h2><small>${n} openly-licensed clips</small></div>
    <p class="fine">Real microscopy and animation clips, each checked at Wikimedia Commons to be public domain or Creative Commons (CC BY / CC BY-SA). They play in your browser; click a clip to enlarge. Many show model organisms or cultured cells — standard teaching footage for a process, not a specific human pregnancy. Education and research only.</p>
    ${groups.map(([k, vids]) => `<h3>${esc(label[k] || k)}</h3><div class="life-vgrid">${vids.map((v) => `<figure class="life-vid">
      <video src="/Vivarta_4D/rt/life/vid/${esc(v.file)}" controls preload="metadata" loop muted playsinline></video>
      <figcaption>${esc(v.description || v.title)}${v.author ? ' · ' + esc(v.author) : ''}${v.note ? ' · ' + esc(v.note) : ''} · <a href="${esc(v.page)}" target="_blank" rel="noopener noreferrer">${esc(v.licence)} ↗</a></figcaption></figure>`).join('')}</div>`).join('')}</section>`;
}

function heal(D) {
  if (!D.heal?.length) return '';
  return `<section class="card life-sec" id="life-heal"><div class="card-h"><h2>🩺 Disease → healing → recovery</h2><small>how the body repairs itself</small></div>
    <p class="fine">When tissue is injured, the body runs an ordered repair programme — inflammation, clotting, rebuilding, remodelling. Each stage quoted from its source. Education and research only; not treatment advice.</p>
    <ol class="life-timeline">${D.heal.map((h) => `<li><span class="life-when">${esc(h.icon)}</span><div><b>${esc(h.stage)}</b>${quoteHtml(h.quote)}</div></li>`).join('')}</ol></section>`;
}

export async function startLife() {
  const host = document.querySelector('#life-body'); if (!host || host.dataset.ok) return;
  const D = await fetch('/Vivarta_4D/rt/life/life.json').then((r) => r.json()).catch(() => null);
  if (!D) { host.innerHTML = '<p class="muted">Life data not available.</p>'; return; }
  host.dataset.ok = '1';
  const [IMG, VID] = await Promise.all([
    fetch('/Vivarta_4D/rt/life/img/images.json').then((r) => r.json()).catch(() => ({})),
    fetch('/Vivarta_4D/rt/life/vid/videos.json').then((r) => r.json()).catch(() => ({})),
  ]);
  const hasFilm = Object.values(VID || {}).some((v) => v && v.length);
  host.innerHTML = `<div class="life-head"><h1>Life: from a molecule to a human</h1>
    <p class="fine">One connected picture, basic to advanced: the levels a body is built in, the family tree of its cells, how an embryo forms, and how one genome makes every kind of molecule. Sources read ${esc(D.checked)}. Every sentence is quoted — ${esc(D.sources.library)}; cell names ${esc(D.sources.cell_ontology)}. Education and research only, not medical advice.</p>
    <nav class="life-nav">${[['life-levels', 'Levels'], ['life-tree', 'Cell tree'], ['life-embryo', 'Embryology week by week'], ['life-e4', 'Embryology 4D'], ['life-atlas', 'Embryology atlas'], ...(hasFilm ? [['life-film', 'On film']] : []), ['life-dna', 'DNA → molecules'], ['life-heal', 'Healing']].map(([id, n]) => `<a href="#life/${id}">${n}</a>`).join('')}</nav></div>
    ${levels(D)}${tree(D)}${embryo()}${embryo4d()}${atlas()}${film(D, VID)}${dna(D)}${heal(D)}`;

  const ld = host.querySelector('#life-rung-detail');
  host.querySelectorAll('.life-rung').forEach((b) => (b.onclick = () => {
    host.querySelectorAll('.life-rung').forEach((x) => x.classList.toggle('on', x === b));
    const l = D.levels[+b.dataset.rung];
    ld.innerHTML = `<h3>${l.icon} ${esc(l.label)}</h3><p class="fine muted">What it is</p>${quoteHtml(l.define)}
      <p class="fine muted">What it needs</p>${quoteHtml(l.needs)}<p class="fine muted">What it is built from</p>${quoteHtml(l.source)}`;
    ld.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));
  host.querySelector('.life-rung')?.click();

  import('./life_tree.js').then((m) => m.lifeTrees(host.querySelector('#life-trees')));
  import('./embryo_atlas.js').then((m) => m.embryoAtlas(host.querySelector('#life-atlas-body'))).catch((e) => { host.querySelector('#life-atlas-body').innerHTML = `<p class="muted">Embryology atlas failed to load: ${esc(e.message)}</p>`; console.error(e); });

  import('./embryo4d.js').then((m) => m.embryo4d(host.querySelector('#life-e4-body'))).catch((e) => { host.querySelector('#life-e4-body').innerHTML = `<p class="muted">Embryology 4D failed to load: ${esc(e.message)}</p>`; console.error(e); });
  import('./embryo.js').then((m) => m.embryology(host.querySelector('#life-embryo-body'), D, IMG, VID));

  if (location.hash.startsWith('#life/')) host.querySelector(`#${CSS.escape(location.hash.slice(6))}`)?.scrollIntoView();
}
