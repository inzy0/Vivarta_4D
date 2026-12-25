// Life tab → expandable trees + organ-system interactions. Data: /rt/life/lifetree.json (tools/life_tree_build.py).
//  1. Cell family tree: the curated, quoted lineage (zygote → germ layers → cell types) with the Cell Ontology's
//     in-between maturation stages, and every node expandable further: "develops into" and "kinds of" (sub-types),
//     as deep as the Cell Ontology goes. Click a node to open / shrink it; the panel quotes its definition.
//  2. Body organisation: human body → organ systems → organs → parts → tissues (MeSH 2026 anatomy tree), with the
//     Cell Ontology cells found in each organ, which expand into the cell graph.
//  3. Organ systems working together: a wheel of 11 systems; every link is one quoted textbook sentence.
// Nothing here is model-written: names/definitions are quoted from the Cell Ontology (CC BY 4.0) and MeSH (NLM),
// lineage quotes and interaction sentences from OpenStax / StatPearls.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND = { totipotent: '#ff9e64', pluripotent: '#f7768e', 'germ layer': '#bb9af7', 'multipotent stem': '#7dcfff', progenitor: '#7aa2f7', cell: '#9ece6a', 'germ cell': '#e0af68' };
const REL = { dev: '#9ece6a', stage: '#e0af68', kind: '#7dcfff', group: '#565f89', part: '#73daca', cells: '#bb9af7', sys: '#ff9e64' };
const SYS_MESH = { A02: ['skeletal', 'muscular'], A03: ['digestive'], A04: ['respiratory'], A05: ['urinary', 'reproductive'], A06: ['endocrine'], A07: ['cardiovascular'], A08: ['nervous'], A15: ['lymphatic', 'cardiovascular'], A17: ['integumentary'] };

const SYS_PREFIX = { 'A05.810': ['urinary'], 'A05.360': ['reproductive'], 'A02.835': ['skeletal'], 'A02.633': ['muscular'], 'A15.382': ['lymphatic'], 'A15.145': ['cardiovascular'] };
const sysOfTn = (tn) => { // longest MeSH branch prefix that maps to an organ system
  for (let t = tn; t; t = t.includes('.') ? t.slice(0, t.lastIndexOf('.')) : '') { if (SYS_PREFIX[t]) return SYS_PREFIX[t]; if (SYS_MESH[t]) return SYS_MESH[t]; }
  return [];
};
let D = null;
const cellName = (cl) => D.cells[cl]?.n || cl;

// ------------------------------------------------------------------ graph adapters (gid → children)
function cellGraph() {
  const T = Object.fromEntries(D.trunk.map((n) => [n.id, n]));
  const kidsOf = {}; D.trunk.forEach((n) => { if (n.parent) (kidsOf[n.parent] ||= []).push(n); });
  const trunkCL = new Set(D.trunk.map((n) => n.cl).filter(Boolean));
  D.trunk.forEach((n) => n.stages.forEach((s) => trunkCL.add(s)));
  const groupKinds = (cl) => (D.cells[cl]?.kinds.length ? [{ id: `G:kinds:${cl}`, rel: 'group' }] : []);
  const devOf = (cl, skip) => (D.cells[cl]?.dev || []).filter((x) => !skip.has(x)).map((x) => ({ id: `C:${x}`, rel: 'dev' }));
  return {
    root: 'T:zygote',
    kids(id) {
      const [t, a, b] = id.split(':').length > 2 && id.startsWith('G:') ? ['G', id.split(':')[1], id.split(':').slice(2).join(':')] : [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
      if (t === 'T') {
        const n = T[a]; if (!n) return [];
        const out = (kidsOf[a] || []).map((c) => (c.stages.length ? { id: `S:${c.id}:0`, rel: 'stage' } : { id: `T:${c.id}`, rel: 'dev' }));
        if (n.cl) out.push(...devOf(n.cl, trunkCL), ...groupKinds(n.cl));
        return out;
      }
      if (t === 'S') { // stage i on the way to trunk child a
        const [cid, i] = a.split(':'); const c = T[cid]; const k = +i;
        return [k + 1 < c.stages.length ? { id: `S:${cid}:${k + 1}`, rel: 'stage' } : { id: `T:${cid}`, rel: 'stage' }];
      }
      if (t === 'C') return [...devOf(a, new Set()), ...groupKinds(a)];
      if (t === 'G' && a === 'kinds') return D.cells[b].kinds.map((x) => ({ id: `C:${x}`, rel: 'kind' }));
      return [];
    },
    info(id) {
      if (id.startsWith('T:')) { const n = T[id.slice(2)]; return { label: n.name, color: KIND[n.kind] || KIND.cell, cl: n.cl, trunk: n }; }
      if (id.startsWith('S:')) { const [cid, i] = id.slice(2).split(':'); const cl = T[cid].stages[+i]; return { label: cellName(cl), color: REL.stage, cl, stage: true }; }
      if (id.startsWith('C:')) { const cl = id.slice(2); return { label: cellName(cl), color: REL.dev, cl }; }
      if (id.startsWith('G:kinds:')) { const cl = id.slice(8); return { label: `kinds of ${cellName(cl)} (${D.cells[cl].kinds.length})`, color: REL.group, group: 'kinds', cl }; }
      return { label: id };
    },
    names() { return [...D.trunk.map((n) => n.name), ...Object.values(D.cells).map((c) => c.n)]; },
  };
}

function bodyGraph() {
  const B = D.body;
  const meshKids = (tn) => (B.kids[tn] || []).map((x) => ({ id: `M:${x}`, rel: 'part' }));
  return {
    root: 'B:root',
    kids(id) {
      if (id === 'B:root') return [{ id: 'X:systems', rel: 'sys' }, ...B.tops.map((t) => ({ id: `M:${t}`, rel: 'part' }))];
      if (id === 'X:systems') return D.systems.map((s) => ({ id: `Y:${s.id}`, rel: 'sys' }));
      if (id.startsWith('Y:')) { // a system → its MeSH branch(es)
        const tns = Object.entries(SYS_MESH).filter(([, v]) => v.includes(id.slice(2))).map(([k]) => k);
        const extra = { skeletal: 'A02.835', muscular: 'A02.633', urinary: 'A05.810', reproductive: 'A05.360', lymphatic: 'A15.382', cardiovascular: '' }[id.slice(2)];
        const pick = extra ? [extra] : tns;
        return pick.filter((t) => B.tn[t]).map((t) => ({ id: `M:${t}`, rel: 'part' }));
      }
      if (id.startsWith('M:')) { const tn = id.slice(2), ui = B.tn[tn]; return [...meshKids(tn), ...(B.cells[ui] ? [{ id: `H:${ui}`, rel: 'group' }] : [])]; }
      if (id.startsWith('H:')) return B.cells[id.slice(2)].map((cl) => ({ id: `C:${cl}`, rel: 'cells' }));
      if (id.startsWith('C:') || id.startsWith('G:')) return cellGraph().kids(id);
      return [];
    },
    info(id) {
      if (id === 'B:root') return { label: 'Human body', color: '#f7768e' };
      if (id === 'X:systems') return { label: 'Organ systems (11)', color: REL.sys, group: 'systems' };
      if (id.startsWith('Y:')) { const s = D.systems.find((x) => x.id === id.slice(2)); return { label: `${s.ic} ${s.n} system`, color: REL.sys, sys: s.id }; }
      if (id.startsWith('M:')) { const tn = id.slice(2), ui = B.tn[tn], d = B.desc[ui]; return { label: d.n, color: tn.length === 3 ? REL.sys : REL.part, mesh: { tn, ui, ...d } }; }
      if (id.startsWith('H:')) return { label: `cells found here (${B.cells[id.slice(2)].length})`, color: REL.group, group: 'cells', ui: id.slice(2) };
      return cellGraph().info(id);
    },
    names() { return Object.values(B.desc).map((d) => d.n); },
  };
}

// ------------------------------------------------------------------ the collapsible tree widget
function treeWidget(host, G, { openDepth = 1, openIf = () => true, onSelect, height = '72vh' } = {}) {
  host.innerHTML = `<div class="lt-bar">
      <input class="lt-find" type="search" placeholder="Find a cell, tissue or organ…" list="${host.id}-names" aria-label="Find in tree">
      <datalist id="${host.id}-names"></datalist>
      <button class="ghost-btn lt-more" title="Open every shown branch one more level">＋ One more level</button>
      <button class="ghost-btn lt-less" title="Shrink back to the first levels">－ Collapse</button>
      <button class="ghost-btn lt-fit" title="Fit the whole shown tree">⌖ Fit</button>
      <button class="ghost-btn lt-zin" title="Zoom in">＋</button><button class="ghost-btn lt-zout" title="Zoom out">－</button>
      <span class="lt-count fine muted"></span></div>
    <div class="lt-view" style="height:${height}"><svg class="lt-svg"><g class="lt-g"></g></svg></div>`;
  const view = host.querySelector('.lt-view'), svg = host.querySelector('.lt-svg'), g = host.querySelector('.lt-g');
  const dl = host.querySelector('datalist'); dl.innerHTML = [...new Set(G.names())].sort().slice(0, 6000).map((n) => `<option value="${esc(n)}">`).join('');
  const cache = new Map(), kidsOf = (id) => { if (!cache.has(id)) cache.set(id, G.kids(id)); return cache.get(id); };
  let nk = 0;
  const make = (id, rel, parent) => ({ key: `n${nk++}`, id, rel, parent, open: false, kids: null, depth: parent ? parent.depth + 1 : 0 });
  const ancestors = (n) => { const s = new Set(); for (let p = n; p; p = p.parent) s.add(p.id); return s; };
  const children = (n) => { if (!n.kids) { const anc = ancestors(n); n.kids = kidsOf(n.id).filter((c) => !anc.has(c.id)).map((c) => make(c.id, c.rel, n)); } return n.kids; };
  const root = make(G.root, null, null);
  const openTo = (n, d) => { if (n.depth >= d || !openIf(n.id)) return; const k = children(n); if (k.length) n.open = true; k.forEach((c) => openTo(c, d)); };
  let tf = { x: 20, y: 20, k: 1 }, sel = null, pos = new Map(), lastW = 0, lastH = 0;
  const apply = () => g.setAttribute('transform', `translate(${tf.x},${tf.y}) scale(${tf.k})`);
  const visible = () => { const out = []; const walk = (n) => { out.push(n); if (n.open) n.kids.forEach(walk); }; walk(root); return out; };

  function layout() {
    const vis = visible(), ROW = 26; let leaf = 0; const colW = [];
    vis.forEach((n) => { const w = 34 + Math.min(46, G.info(n.id).label.length) * 6.6; colW[n.depth] = Math.max(colW[n.depth] || 120, w + 44); });
    const colX = [0]; for (let d = 1; d < colW.length; d++) colX[d] = colX[d - 1] + colW[d - 1];
    const place = (n) => {
      if (n.open && n.kids.length) { n.kids.forEach(place); n.y = (n.kids[0].y + n.kids[n.kids.length - 1].y) / 2; } else n.y = leaf++ * ROW;
      n.x = colX[n.depth];
    };
    place(root);
    lastW = colX[colX.length - 1] + colW[colW.length - 1]; lastH = leaf * ROW;
    return vis;
  }
  function draw() {
    const vis = layout(); pos = new Map(vis.map((n) => [n.key, n]));
    const edges = [], nodes = [];
    for (const n of vis) {
      const inf = G.info(n.id), lw = Math.min(46, inf.label.length) * 6.6 + 12;
      if (n.open) for (const c of n.kids) {
        const x1 = n.x + 8 + lw, y1 = n.y, x2 = c.x - 8, y2 = c.y, mx = (x1 + x2) / 2;
        edges.push(`<path class="lt-e lt-e-${c.rel}" d="M${n.x + 8} ${y1} H${x1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}"/>`);
      }
      const nkids = n.kids ? n.kids.length : kidsOf(n.id).length;
      const badge = nkids ? `<text class="lt-b" x="${lw + 14}" y="1">${n.open ? '−' : `+${nkids}`}</text>` : '';
      const lab = inf.label.length > 46 ? inf.label.slice(0, 45) + '…' : inf.label;
      nodes.push(`<g class="lt-n${sel === n ? ' sel' : ''}${inf.group ? ' grp' : ''}" data-k="${n.key}" transform="translate(${n.x},${n.y})"><title>${esc(inf.label)}</title>
        <circle r="${inf.group ? 5 : 7}" fill="${inf.color}"${nkids && !n.open ? ' class="more"' : ''}/><text x="12" y="1">${esc(lab)}</text>${badge}</g>`);
    }
    g.innerHTML = edges.join('') + nodes.join('');
    host.querySelector('.lt-count').textContent = `${vis.length} shown`;
    apply();
  }
  const screenOf = (n) => ({ x: tf.x + n.x * tf.k, y: tf.y + n.y * tf.k });
  const keepAt = (n, before) => { const after = screenOf(n); tf.x += before.x - after.x; tf.y += before.y - after.y; apply(); };
  function toggle(n, force) {
    const before = screenOf(n);
    const k = children(n); if (!k.length) return;
    n.open = force ?? !n.open; draw(); keepAt(n, before);
  }
  function select(n, center) {
    sel = n; draw();
    if (center) { const r = view.getBoundingClientRect(); tf.k = Math.max(tf.k, 0.95); tf.x = r.width * 0.3 - n.x * tf.k; tf.y = r.height / 2 - n.y * tf.k; apply(); }
    onSelect?.(G.info(n.id), n.id, api);
  }
  function fit() {
    const r = view.getBoundingClientRect(); const k = Math.min(1.4, Math.max(0.12, Math.min((r.width - 40) / Math.max(1, lastW), (r.height - 40) / Math.max(1, lastH))));
    tf = { k, x: 20, y: (r.height - lastH * k) / 2 }; apply();
  }
  g.addEventListener('click', (e) => {
    const el = e.target.closest('.lt-n'); if (!el) return; const n = pos.get(el.dataset.k); if (!n) return;
    sel = n; toggle(n); onSelect?.(G.info(n.id), n.id, api);
  });
  // pan / zoom
  let drag = null;
  view.addEventListener('pointerdown', (e) => { if (e.target.closest('.lt-n')) return; drag = { x: e.clientX, y: e.clientY, tx: tf.x, ty: tf.y }; view.setPointerCapture(e.pointerId); view.classList.add('grab'); });
  view.addEventListener('pointermove', (e) => { if (!drag) return; tf.x = drag.tx + e.clientX - drag.x; tf.y = drag.ty + e.clientY - drag.y; apply(); });
  view.addEventListener('pointerup', () => { drag = null; view.classList.remove('grab'); });
  const zoomAt = (f, cx, cy) => { const k = Math.min(3, Math.max(0.08, tf.k * f)); tf.x = cx - (cx - tf.x) * (k / tf.k); tf.y = cy - (cy - tf.y) * (k / tf.k); tf.k = k; apply(); };
  view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  host.querySelector('.lt-zin').onclick = () => { const r = view.getBoundingClientRect(); zoomAt(1.25, r.width / 2, r.height / 2); };
  host.querySelector('.lt-zout').onclick = () => { const r = view.getBoundingClientRect(); zoomAt(0.8, r.width / 2, r.height / 2); };
  host.querySelector('.lt-fit').onclick = fit;
  host.querySelector('.lt-more').onclick = () => {
    const vis = visible(); let added = 0;
    for (const n of vis) if (!n.open && children(n).length) { n.open = true; added += n.kids.length; if (added > 1500) break; }
    draw(); fit();
  };
  host.querySelector('.lt-less').onclick = () => { const close = (n) => { if (n.kids) n.kids.forEach(close); n.open = false; }; close(root); openTo(root, openDepth); draw(); home(); };
  // find: breadth-first search over the graph for the name, then open the path
  function find(name) {
    const want = name.trim().toLowerCase(); if (!want) return false;
    const q = [[G.root]], seen = new Set([G.root]); let path = null, steps = 0;
    while (q.length && steps < 60000) {
      const p = q.shift(), id = p[p.length - 1]; steps++;
      if (G.info(id).label.toLowerCase() === want) { path = p; break; }
      for (const c of kidsOf(id)) if (!seen.has(c.id)) { seen.add(c.id); q.push([...p, c.id]); }
    }
    if (!path) return false;
    let n = root;
    for (const id of path.slice(1)) { children(n); n.open = true; n = n.kids.find((c) => c.id === id); if (!n) return false; }
    select(n, true); return true;
  }
  const fi = host.querySelector('.lt-find');
  fi.addEventListener('change', () => { if (!find(fi.value)) fi.setCustomValidity('Not found in this tree'); else fi.setCustomValidity(''); fi.reportValidity(); });
  const api = { find, fit, draw, root, select };
  const home = () => { const r = view.getBoundingClientRect(); tf = { k: 0.9, x: 24, y: r.height / 2 - root.y * 0.9 }; apply(); };
  openTo(root, openDepth); draw(); requestAnimationFrame(home);
  return api;
}

// ------------------------------------------------------------------ detail panel
const qt = (text, cite) => (text ? `<blockquote class="life-q">“${esc(text)}”<cite>${cite}</cite></blockquote>` : '');
function cellDetail(cl) {
  const c = D.cells[cl]; if (!c) return '';
  const refs = c.r.map((r) => (r.startsWith('PMID:') ? `<a href="https://pubmed.ncbi.nlm.nih.gov/${esc(r.slice(5))}/" target="_blank" rel="noopener noreferrer">${esc(r)}</a>` : esc(r))).join(' · ');
  const chain = []; let x = cl; const seen = new Set([cl]);
  while (D.cells[x]?.from?.length && chain.length < 10) { x = D.cells[x].from.find((y) => !seen.has(y)); if (!x) break; seen.add(x); chain.push(cellName(x)); }
  return `${qt(c.d, `Cell Ontology definition · <a href="https://www.ebi.ac.uk/ols4/ontologies/cl/classes?obo_id=${esc(cl)}" target="_blank" rel="noopener noreferrer">${esc(cl)} ↗</a> · CC BY 4.0${refs ? ' · ' + refs : ''}`)}
    ${chain.length ? `<p class="fine"><b>Develops from</b> (Cell Ontology): ${chain.map(esc).join(' ← ')}</p>` : ''}
    ${c.dev.length ? `<p class="fine"><b>Develops into</b> (${c.dev.length}): ${c.dev.slice(0, 24).map((y) => esc(cellName(y))).join(', ')}${c.dev.length > 24 ? '…' : ''}</p>` : ''}
    ${c.kinds.length ? `<p class="fine"><b>Kinds</b> (${c.kinds.length}): ${c.kinds.slice(0, 24).map((y) => esc(cellName(y))).join(', ')}${c.kinds.length > 24 ? '…' : ''}</p>` : ''}
    ${c.in.length ? `<p class="fine"><b>Found in</b> (Cell Ontology part-of): ${c.in.map(esc).join(', ')}</p>` : ''}`;
}
function sysLinks(sid) {
  const L = D.interactions.filter((x) => x.a === sid || x.b === sid); if (!L.length) return '';
  const nm = (id) => D.systems.find((s) => s.id === id);
  return `<h4>Works with</h4>${L.map((x) => { const o = nm(x.a === sid ? x.b : x.a); return `<div class="lt-ix"><b>${o.ic} ${esc(o.n)} — ${esc(x.t)}</b>${qt(x.quote, `${esc(x.src)}${x.section ? ' · ' + esc(x.section) : ''} · ${esc(x.licence)}`)}</div>`; }).join('')}`;
}
function detail(el, inf, id) {
  let h = `<h3>${esc(inf.label)}</h3>`;
  if (inf.trunk) { const t = inf.trunk; h = `<h3>${esc(t.name)} <small class="muted">${esc(t.kind)}${t.cl ? ' · ' + esc(t.cl) : ''}</small></h3>${t.quote ? qt(t.quote.quote, `${esc(t.quote.src)}${t.quote.section ? ' · ' + esc(t.quote.section) : ''} · ${esc(t.quote.licence)}`) : ''}`; }
  if (inf.stage) h += '<p class="fine muted">In-between maturation stage (Cell Ontology develops-from chain).</p>';
  if (inf.group === 'kinds') h += '<p class="fine muted">Sub-types of this cell in the Cell Ontology. Open it to list them; each one can open further.</p>';
  if (inf.group === 'cells') h += '<p class="fine muted">Cell types the Cell Ontology records as part of this structure (or of its parts). Each opens into its own kinds and descendants.</p>';
  if (inf.group === 'systems') h += '<p class="fine muted">The 11 organ systems. Open one for its organs; the panel lists how it works with the others, each link quoted.</p>';
  if (inf.cl) h += cellDetail(inf.cl);
  if (inf.mesh) {
    const m = inf.mesh, cl = D.body.cl[m.ui];
    h += `${qt(m.s, `MeSH 2026 scope note · <a href="https://meshb.nlm.nih.gov/record/ui?ui=${esc(m.ui)}" target="_blank" rel="noopener noreferrer">${esc(m.ui)} ↗</a> · tree ${esc(m.tn)} · U.S. National Library of Medicine`)}
      ${cl ? `<p class="fine"><button class="ghost-btn lt-jump" data-cell="${esc(cellName(cl))}">Open “${esc(cellName(cl))}” in the cell tree</button></p>${cellDetail(cl)}` : ''}
      ${sysOfTn(m.tn).map((sid) => (m.tn.length > 3 ? `<p class="fine muted">Part of the ${esc(D.systems.find((x) => x.id === sid).n)} system.</p>` : '') + sysLinks(sid)).join('')}`;
  }
  if (inf.sys) h += sysLinks(inf.sys);
  el.innerHTML = h;
}

// ------------------------------------------------------------------ interaction wheel
function wheel(el) {
  const S = D.systems, N = S.length, R = 170, cx = 230, cy = 220;
  const P = S.map((s, i) => { const a = -Math.PI / 2 + (i / N) * Math.PI * 2; return { ...s, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a }; });
  const at = Object.fromEntries(P.map((p) => [p.id, p]));
  const pairs = {}; D.interactions.forEach((x, i) => { const k = [x.a, x.b].sort().join('|'); (pairs[k] ||= []).push(i); });
  const chords = Object.entries(pairs).map(([k, L]) => { const [a, b] = k.split('|'); const A = at[a], B = at[b];
    return `<path class="lt-ch" data-pair="${k}" d="M${A.x} ${A.y} Q${cx} ${cy} ${B.x} ${B.y}" style="stroke-width:${1.5 + L.length * 1.6}"/>`; }).join('');
  const dots = P.map((p) => { const lx = cx + (R + 26) * Math.cos(p.a), ly = cy + (R + 26) * Math.sin(p.a), anchor = Math.cos(p.a) > 0.3 ? 'start' : Math.cos(p.a) < -0.3 ? 'end' : 'middle';
    return `<g class="lt-sys" data-sys="${p.id}"><circle cx="${p.x}" cy="${p.y}" r="15"/><text x="${p.x}" y="${p.y + 5}" text-anchor="middle" class="lt-sic">${p.ic}</text><text x="${lx}" y="${ly + 4}" text-anchor="${anchor}" class="lt-sl">${esc(p.n)}</text></g>`; }).join('');
  el.innerHTML = `<div class="lt-wheel-wrap"><svg viewBox="-60 0 580 450" class="lt-wheel" role="img" aria-label="Organ systems interaction wheel">${chords}${dots}</svg>
    <div class="lt-wheel-list" id="lt-wl"></div></div>`;
  const list = el.querySelector('#lt-wl');
  const show = (idx, head) => { list.innerHTML = `<h4>${head}</h4>${idx.map((i) => { const x = D.interactions[i]; return `<div class="lt-ix"><b>${at[x.a].ic} ${esc(at[x.a].n)} ↔ ${at[x.b].ic} ${esc(at[x.b].n)} — ${esc(x.t)}</b>${qt(x.quote, `${esc(x.src)}${x.section ? ' · ' + esc(x.section) : ''} · ${esc(x.licence)}`)}</div>`; }).join('')}`; };
  const hi = (pred) => el.querySelectorAll('.lt-ch').forEach((c) => c.classList.toggle('on', pred(c.dataset.pair)));
  el.querySelectorAll('.lt-sys').forEach((g) => (g.onclick = () => { const s = g.dataset.sys; el.querySelectorAll('.lt-sys').forEach((x) => x.classList.toggle('on', x === g)); hi((k) => k.split('|').includes(s));
    show(D.interactions.map((x, i) => (x.a === s || x.b === s ? i : -1)).filter((i) => i >= 0), `${at[s].ic} ${esc(at[s].n)} works with…`); }));
  el.querySelectorAll('.lt-ch').forEach((c) => (c.onclick = () => { hi((k) => k === c.dataset.pair); show(pairs[c.dataset.pair], 'This link'); }));
  show(D.interactions.map((_, i) => i), `All ${D.interactions.length} links`);
}

// ------------------------------------------------------------------ section
export async function lifeTrees(host) {
  try { D = await (await fetch('/Vivarta_4D/rt/life/lifetree.json')).json(); } catch { host.innerHTML = '<p class="muted">Tree data not found.</p>'; return; }
  const nCells = Object.keys(D.cells).length;
  host.innerHTML = `<div class="lt-tabs" role="tablist">
      <button class="chip-btn on" data-lt="cells">🌳 Cell family tree</button>
      <button class="chip-btn" data-lt="body">🫀 Body: systems → organs → tissues → cells</button>
      <button class="chip-btn" data-lt="ix">🔗 Organ systems working together</button></div>
    <p class="fine lt-help">Click any node to <b>open or shrink</b> it (the <b>+n</b> shows how many branches are hidden); keep opening as far as the sources go. Drag to move, scroll to zoom, or type a name in Find. Lines: <span class="lt-k" style="--c:${REL.dev}">develops into</span> <span class="lt-k" style="--c:${REL.stage}">maturation stage</span> <span class="lt-k dash" style="--c:${REL.kind}">kind of</span> <span class="lt-k" style="--c:${REL.part}">part of</span> <span class="lt-k dot" style="--c:${REL.cells}">cells found here</span>.</p>
    <div class="lt-grid"><div class="lt-pane" id="lt-cells"></div><div class="lt-pane" id="lt-body" hidden></div><div class="lt-pane" id="lt-ix" hidden></div>
      <aside class="lt-detail life-detail" id="lt-detail"><p class="fine muted">Pick a node to see its quoted definition.</p></aside></div>
    <p class="fine muted">${nCells.toLocaleString()} human cell types · ${D.body.desc ? Object.keys(D.body.desc).length.toLocaleString() : 0} anatomy headings · ${D.interactions.length} quoted system links. ${esc(D.filter)} Sources: ${esc(D.sources.cl)}; ${esc(D.sources.mesh)}; ${esc(D.sources.uberon)}; ${esc(D.sources.book)}. The tree layout is a teaching view; the ontologies list relations, not how many cells exist.</p>`;
  const det = host.querySelector('#lt-detail');
  const onSelect = (inf, id) => { detail(det, inf, id); det.querySelectorAll('.lt-jump').forEach((b) => (b.onclick = () => { tab('cells'); trees.cells.find(b.dataset.cell); })); };
  const trees = {};
  const tab = (k) => {
    host.querySelectorAll('[data-lt]').forEach((b) => b.classList.toggle('on', b.dataset.lt === k));
    for (const p of ['cells', 'body', 'ix']) host.querySelector(`#lt-${p}`).hidden = p !== k;
    det.hidden = k === 'ix';
    if (k === 'cells' && !trees.cells) trees.cells = treeWidget(host.querySelector('#lt-cells'), cellGraph(), { openDepth: 40, openIf: (id) => /^[TS]:/.test(id), onSelect });
    if (k === 'body' && !trees.body) trees.body = treeWidget(host.querySelector('#lt-body'), bodyGraph(), { openDepth: 3, openIf: (id) => id === 'B:root' || id === 'X:systems', onSelect });
    if (k === 'ix' && !trees.ix) { wheel(host.querySelector('#lt-ix')); trees.ix = true; }
  };
  host.querySelectorAll('[data-lt]').forEach((b) => (b.onclick = () => tab(b.dataset.lt)));
  tab('cells');
  window.__lifeTrees = trees; // test/debug handle
}
