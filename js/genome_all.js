// DNA -> a working human: every human gene, what each one is and does, and what the body is built from and runs on.
// Data: /rt/genome/human_build.json and /rt/genome/genes_index.json (tools/genome_all_build.py); per-gene definitions come
// with /api/gene/model ("all"). Sources: NCBI Gene + RefSeq GRCh38.p14 annotation (public domain), UniProt 2026_04
// (CC BY 4.0), Gene Ontology (CC BY 4.0), Reactome (CC0), StatPearls (CC BY-NC-ND 4.0, one quoted sentence per nutrient).
// Counts are computed from those files; every sentence is copied, never written. Education and research only.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TYPE_COL = { 'protein-coding': '#06d6a0', ncRNA: '#4cc9f0', pseudo: '#9aa7c7', snoRNA: '#b388ff', rRNA: '#ffd166', tRNA: '#ff9e00', snRNA: '#ff70a6', scRNA: '#e9ff70', other: '#c9b6ff', unknown: '#666' };
const TYPE_N = { 'protein-coding': 'protein-coding', ncRNA: 'non-coding RNA', pseudo: 'pseudogene', snoRNA: 'snoRNA', rRNA: 'ribosomal RNA', tRNA: 'transfer RNA', snRNA: 'snRNA', scRNA: 'scRNA', other: 'other (e.g. immune gene segments)', unknown: 'unknown type' };
const geneBtn = (s) => `<a href="#" class="ga-g" data-gene="${esc(s)}">${esc(s)}</a>`;
let HB = null, IDX = null;

export async function humanBuild(host, openGene) {
  if (!HB) HB = await fetch('/Vivarta_4D/rt/genome/human_build.json').then((r) => r.json()).catch(() => null);
  if (!HB) { host.innerHTML = '<p class="muted">Run tools/genome_all_build.py.</p>'; return; }
  const T = HB.totals, maxC = Math.max(...HB.by_chrom.map((c) => c.n)), types = HB.by_type.map((t) => t.type);
  const bar = (n, max, col) => `<span class="ga-bar"><i style="width:${(100 * n / max).toFixed(1)}%;background:${col}"></i></span>`;
  const maxP = Math.max(...HB.processes.map((p) => p.genes)), maxD = Math.max(...HB.development.map((d) => d.genes)), maxM = Math.max(...HB.materials.map((m) => m.genes));
  host.innerHTML = `
    <p class="fine">A human is built and run from one genome: <b>${T.genes.toLocaleString()} genes</b> (NCBI Gene records that are genes; ${T.biological_regions_excluded.toLocaleString()} "biological regions" such as enhancers are not counted as genes). ${T.with_model.toLocaleString()} have an exact position and structure on the GRCh38 primary assembly (NCBI RefSeq annotation RS_2026_11); the rest are listed with their chromosome band. Built ${esc(HB.built)}.</p>
    <div class="ga-cols">
      <div><h3>Kinds of genes</h3>${HB.by_type.map((t) => `<div class="ga-row"><span class="ga-k" style="--c:${TYPE_COL[t.type] || '#888'}">${esc(t.label)}</span>${bar(t.n, HB.by_type[0].n, TYPE_COL[t.type] || '#888')}<b>${t.n.toLocaleString()}</b></div>`).join('')}
        <p class="fine">Protein-coding genes make proteins; RNA genes make working RNAs (ribosomes, tRNAs that bring amino acids, snRNAs that splice, microRNAs and long non-coding RNAs that regulate other genes); pseudogenes are gene copies that mostly no longer make a product.</p></div>
      <div><h3>Genes on each chromosome</h3><div class="ga-chroms">${HB.by_chrom.map((c) => `<div class="ga-ch" title="${c.chrom}: ${c.n.toLocaleString()} genes"><div class="ga-stack" style="height:${(100 * c.n / maxC).toFixed(1)}%">${types.map((t) => c.types[t] ? `<i style="flex:${c.types[t]};background:${TYPE_COL[t] || '#888'}"></i>` : '').join('')}</div><small>${c.chrom.replace('chr', '')}</small></div>`).join('')}</div>
        <p class="fine">Height = number of genes; colours = kinds (as on the left). chrM = the mitochondrial genome, inherited from the mother.</p></div>
    </div>
    <h3>The processes that build and run a body</h3><p class="fine">Reactome's top-level human pathways, with how many protein-coding genes take part (UniProt → Reactome). Open one for its sub-processes; tap a gene to follow it from DNA to protein.</p>
    <div class="ga-proc">${HB.processes.map((p) => `<details class="ga-p"><summary><span>${esc(p.name)}</span>${bar(p.genes, maxP, '#4cc9f0')}<b>${p.genes.toLocaleString()}</b></summary>
      <div class="ga-sub">${p.children.slice(0, 30).map((c) => `<details><summary>${esc(c.name)} <small>${c.genes.toLocaleString()} genes</small></summary><p class="ga-genes">${c.sample.map(geneBtn).join(' ')}${c.genes > c.sample.length ? ' …' : ''}</p></details>`).join('')}</div>
      <p class="fine"><a href="https://reactome.org/PathwayBrowser/#/${esc(p.id)}" target="_blank" rel="noopener noreferrer">Open ${esc(p.name)} in Reactome ↗</a></p></details>`).join('')}</div>
    <h3>Building the organs: development genes by organ system</h3><p class="fine">Genes annotated to each branch of "system development" (Gene Ontology, including sub-terms; human annotations, GOA).</p>
    <div class="ga-dev">${HB.development.map((d) => `<details><summary><span>${esc(d.name)}</span>${bar(d.genes, maxD, '#bb9af7')}<b>${d.genes.toLocaleString()}</b></summary><p class="ga-genes">${d.sample.map(geneBtn).join(' ')}${d.genes > d.sample.length ? ' …' : ''}</p></details>`).join('')}</div>
    <h3>Raw materials the body has to supply</h3><p class="fine">Many proteins only work with a metal ion or a vitamin-derived helper (a cofactor) bound to them, or use one in the reaction they speed up. Counted from UniProt's reviewed human entries: proteins listing the cofactor, or catalysed reactions that use it (and selenoproteins by name). Each nutrient's role sentence is quoted from its StatPearls chapter. These are counts of proteins, not amounts to eat.</p>
    <div class="ga-mat">${HB.materials.map((m) => `<div class="ga-m ${m.kind.replace(/\s/g, '')}"><header><b>${esc(m.nutrient)}</b><small>${esc(m.kind)}</small><span class="ga-n">${m.genes.toLocaleString()} proteins</span></header>${bar(m.genes, maxM, m.kind === 'mineral' ? '#ffd166' : m.kind === 'vitamin' ? '#06d6a0' : '#9aa7c7')}
      <p class="fine">${m.cofactors.length ? 'As cofactor: ' + m.cofactors.slice(0, 4).map((c) => `${esc(c.name)} (${c.proteins})`).join(', ') : ''}${Object.keys(m.how || {}).length ? ` · counted via ${Object.entries(m.how).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}</p>
      ${m.quote ? `<blockquote class="life-q">“${esc(m.quote.q)}”<cite>${esc(m.quote.src)} · ${esc(m.quote.sec)} · ${esc(m.quote.lic)}</cite></blockquote>` : '<p class="fine muted">No chapter in the library to quote for this one.</p>'}
      <details><summary class="fine">Genes</summary><p class="ga-genes">${m.sample.map(geneBtn).join(' ')}${m.genes > m.sample.length ? ' …' : ''}</p></details></div>`).join('')}</div>
    <h3>The molecules enzymes use most</h3><p class="fine">How many reviewed human enzymes have each molecule as a substrate or product in a catalysed reaction (UniProt / Rhea): energy (ATP, GTP), electron carriers (NAD, FAD), water, oxygen, phosphate and the protein side chains that signalling modifies.</p>
    <div class="ga-mets">${HB.metabolites.slice(0, 60).map((m) => `<span style="font-size:${(11 + 10 * Math.sqrt(m.reactions / HB.metabolites[0].reactions)).toFixed(1)}px" title="${m.reactions} enzymes">${esc(m.name)} <small>${m.reactions}</small></span>`).join('')}</div>
    <p class="fine cite">${Object.values(HB.sources).map(esc).join(' · ')}</p>`;
  host.querySelectorAll('[data-gene]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); openGene(a.dataset.gene); document.querySelector('#gn-head')?.scrollIntoView({ behavior: 'smooth' }); }));
}

export async function catalogue(host, openGene) {
  host.innerHTML = '<p class="muted">Loading the list of every human gene…</p>';
  if (!IDX) IDX = await fetch('/Vivarta_4D/rt/genome/genes_index.json').then((r) => r.json()).catch(() => null);
  if (!IDX) { host.innerHTML = '<p class="muted">Run tools/genome_all_build.py.</p>'; return; }
  const G = IDX.genes, types = [...new Set(G.map((g) => g[2]))], chroms = [...new Set(G.map((g) => g[3]).filter(Boolean))];
  let st = { t: '', c: '', q: '', page: 0 };
  host.innerHTML = `<div class="ga-filt"><input type="search" class="ga-q" placeholder="Filter by symbol or name (e.g. MIR, collagen, olfactory, TRNA)">
      <select class="ga-t"><option value="">all kinds</option>${types.map((t) => `<option value="${esc(t)}">${esc(TYPE_N[t] || t)}</option>`).join('')}</select>
      <select class="ga-c"><option value="">all chromosomes</option>${chroms.map((c) => `<option>${esc(c)}</option>`).join('')}</select><span class="fine ga-cnt"></span></div>
    <div class="ga-tablewrap"><table class="ga-table"><thead><tr><th>Gene</th><th>Name</th><th>Kind</th><th>Where</th><th>Protein</th></tr></thead><tbody></tbody></table></div>
    <div class="ga-pager"><button class="ghost-btn tiny" data-p="-1">‹ previous</button><span class="fine ga-pg"></span><button class="ghost-btn tiny" data-p="1">next ›</button></div>`;
  const tb = host.querySelector('tbody');
  const draw = () => {
    const q = st.q.toLowerCase();
    const rows = G.filter((g) => (!st.t || g[2] === st.t) && (!st.c || g[3] === st.c) && (!q || g[0].toLowerCase().startsWith(q) || (g[1] || '').toLowerCase().includes(q)));
    const per = 100, pages = Math.max(1, Math.ceil(rows.length / per)); st.page = Math.min(st.page, pages - 1);
    host.querySelector('.ga-cnt').textContent = `${rows.length.toLocaleString()} of ${G.length.toLocaleString()} genes`;
    host.querySelector('.ga-pg').textContent = `page ${st.page + 1} of ${pages}`;
    tb.innerHTML = rows.slice(st.page * per, st.page * per + per).map((g) => `<tr><td>${geneBtn(g[0])}</td><td>${esc(g[1])}</td><td><span class="ga-k" style="--c:${TYPE_COL[g[2]] || '#888'}">${esc(TYPE_N[g[2]] || g[2])}</span></td>
      <td>${g[3] ? esc(g[3]) : ''}${g[4] != null ? `:${(g[4] + 1).toLocaleString()}` : ''}${g[5] ? ` <small>${esc(g[5])}</small>` : ''}</td><td>${g[6] ? g[6] + ' aa' : ''}</td></tr>`).join('');
    tb.querySelectorAll('[data-gene]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); openGene(a.dataset.gene); document.querySelector('#gn-head')?.scrollIntoView({ behavior: 'smooth' }); }));
  };
  let tm = null;
  host.querySelector('.ga-q').oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => { st.q = e.target.value.trim(); st.page = 0; draw(); }, 150); };
  host.querySelector('.ga-t').onchange = (e) => { st.t = e.target.value; st.page = 0; draw(); };
  host.querySelector('.ga-c').onchange = (e) => { st.c = e.target.value; st.page = 0; draw(); };
  host.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { st.page = Math.max(0, st.page + +b.dataset.p); draw(); }));
  draw();
}

// Everything the sources say about one gene, verbatim; for any gene (coding, RNA, pseudogene)
export function geneAll(a) {
  if (!a || !a.symbol) return '<p class="fine muted">No extended record for this gene.</p>';
  const go = (s) => (s || '').split('; ').filter(Boolean).map((t) => t.replace(/\s*\[GO:\d+\]/, ''));
  const sec = (title, body) => (body ? `<div class="ga-sec"><h4>${title}</h4>${body}</div>` : '');
  const quote = (t, src) => (t ? `<blockquote class="life-q">“${esc(t)}”<cite>${src}</cite></blockquote>` : '');
  const chips = (arr) => (arr.length ? `<p class="ga-chips">${arr.slice(0, 40).map((x) => `<span>${esc(x)}</span>`).join('')}${arr.length > 40 ? ` <small>+${arr.length - 40} more</small>` : ''}</p>` : '');
  return `<p class="fine"><span class="ga-k" style="--c:${TYPE_COL[a.type] || '#888'}">${esc(TYPE_N[a.type] || a.type)}</span>${a.biotype ? ` <small>RefSeq: ${esc(a.biotype.replace(/_/g, ' '))}</small>` : ''} · <b>${esc(a.name)}</b>${a.map ? ` · band ${esc(a.map)}` : ''}${a.copies > 1 ? ` · ${a.copies} genes share this symbol` : ''}</p>
    <p class="fine">${a.aliases ? `Also called: ${esc(a.aliases)} · ` : ''}NCBI Gene <a href="https://www.ncbi.nlm.nih.gov/gene/${a.geneid}" target="_blank" rel="noopener noreferrer">${a.geneid} ↗</a>${a.hgnc ? ` · <a href="https://www.genenames.org/data/gene-symbol-report/#!/hgnc_id/${esc(a.hgnc)}" target="_blank" rel="noopener noreferrer">${esc(a.hgnc)} ↗</a>` : ''}${a.ensembl ? ` · <a href="https://www.ensembl.org/Homo_sapiens/Gene/Summary?g=${esc(a.ensembl)}" target="_blank" rel="noopener noreferrer">${esc(a.ensembl)} ↗</a>` : ''}${a.uniprot ? ` · <a href="https://www.uniprot.org/uniprotkb/${esc(a.uniprot)}" target="_blank" rel="noopener noreferrer">UniProt ${esc(a.uniprot)} ↗</a>` : ''}${a.mim ? ` · <a href="https://omim.org/entry/${esc(a.mim)}" target="_blank" rel="noopener noreferrer">MIM ${esc(a.mim)} ↗</a>` : ''}</p>
    ${sec('What it is', quote(a.summary, 'NCBI RefSeq summary · public domain') + quote(a.u_function, 'UniProt function · CC BY 4.0') + (!a.summary && !a.u_function ? `<p class="fine">${a.other_names ? `Other names in NCBI Gene: ${esc(a.other_names.slice(0, 400))}.` : 'NCBI Gene and UniProt give its name and position; no longer description is recorded for this gene yet.'}</p>` : ''))}
    ${sec('What it needs to work', (a.u_cofactor ? `<p class="fine"><b>Cofactors</b> (bound helpers: metals and vitamin-derived molecules): ${esc(a.u_cofactor)}</p>` : '') + (a.u_regulation ? quote(a.u_regulation, 'UniProt activity regulation · CC BY 4.0') : ''))}
    ${sec('The chemistry it runs', (a.u_ec ? `<p class="fine">Enzyme class EC ${esc(a.u_ec)}</p>` : '') + (a.u_reaction ? `<ul class="ga-rx">${a.u_reaction.split(/\s*;?\s*Reaction=|CATALYTIC ACTIVITY:/).map((r) => r.replace(/^Reaction=/, '').split(';')[0].trim()).filter((r) => r.includes('=')).slice(0, 8).map((r) => `<li>${esc(r)}</li>`).join('')}</ul><p class="fine">UniProt / Rhea · CC BY 4.0</p>` : ''))}
    ${sec('Where in the cell and in the body', quote(a.u_location, 'UniProt subcellular location · CC BY 4.0') + quote(a.u_tissue, 'UniProt tissue specificity · CC BY 4.0') + chips(go(a.go_cc)))}
    ${sec('When in development', quote(a.u_devstage, 'UniProt developmental stage · CC BY 4.0') + quote(a.u_induction, 'UniProt induction · CC BY 4.0'))}
    ${sec('Processes it takes part in (GO biological process)', chips(go(a.go_bp)))}
    ${sec('Molecular jobs (GO molecular function)', chips(go(a.go_mf)))}
    ${sec('Pathway', quote(a.u_pathway, 'UniProt pathway · CC BY 4.0'))}
    ${sec('When it goes wrong', quote(a.u_disease, 'UniProt disease involvement · CC BY 4.0'))}`;
}
