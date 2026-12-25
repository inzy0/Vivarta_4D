// Ask window (Ctrl/Cmd+I or the floating "Ask" button): one question, three kinds of answer, all with references.
//  1. From this site: passages quoted unchanged from the site's own sources (index: tools/ask_index_build.py ->
//     rt/ask/), ranked with BM25; the best sentences are marked; each has its source, licence and an "Open page" link.
//     "This page" limits answers to the tab you are on. No language model and no generated text: free, unlimited, offline.
//  2. From the web (live): Europe PMC articles (best abstract sentence quoted) and Wikipedia summaries, fetched from
//     their free public APIs in this browser.
//  3. External AI: opens the question in an outside assistant (Perplexity, ChatGPT, Claude, Google AI mode, Consensus)
//     in a new tab. Their answers stay on their sites, under their own terms and free-tier limits; this site does not
//     check them. Nothing from the owner's own AI is used here.
// History stays in this browser (localStorage 'ask-hist').

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const B = '/Vivarta_4D/rt/ask/';
const STOP = new Set(`a an the and or of to in on at by for with from as is are was were be been being this that these those it its
into than then there their they them which who whom whose what when where while how also can may might will would should could
not no nor but if so such each other more most some any all both between within without over under about after before during
per via has have had do does did done using used use one two our we you your he she his her i me my mine us than very`.split(/\s+/));
export function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
  else if (w.length > 4 && w.endsWith('sses')) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  return w;
}
export const tok = (s) => (String(s).toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => w.length > 1 && w.length <= 30 && !STOP.has(w)).map(stem);
const fnv = (s) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h; };

let META = null, TABS = null, SPIDX = null, panel = null, busy = false;
const shardCache = new Map(), uCache = new Map(), spCache = new Map();
const TABNAME = { academy: 'Imaging Academy', atlas: '3D Atlas', lab: 'Motion Lab', brain: 'Brain map', clinical: 'Clinical', tests: 'Tests & labs', emergency: 'Emergency', train: 'Training 4D', genome: 'DNA → Protein', imaging: 'Imaging', life: 'Life', molecular: 'Body systems', nutrition: 'Nutrition', space: 'Space', tissue: 'Tissue 4D', mirror: 'Live Mirror', diag: 'Diagnostics', ext: 'Extensions', about: 'About' };
const curTab = () => (location.hash.slice(1).split('/')[0] || 'mirror');

async function meta() {
  if (META === null) {
    META = await fetch(B + 'meta.json').then((r) => (r.ok ? r.json() : false)).catch(() => false);
    if (META) TABS = new Uint8Array(await fetch(B + 'tabs.bin').then((r) => r.arrayBuffer()));
  }
  return META;
}
async function shard(i) {
  if (!shardCache.has(i)) shardCache.set(i, fetch(`${B}t/${i}.bin`).then((r) => r.arrayBuffer()).then((ab) => {
    const b = new Uint8Array(ab), m = new Map(); let p = 0;
    const vi = () => { let n = 0, s = 0, c; do { c = b[p++]; n += (c & 0x7f) * 2 ** s; s += 7; } while (c & 0x80); return n; };
    const dec = new TextDecoder(); const nt = vi();
    for (let t = 0; t < nt; t++) {
      const L = b[p++]; const w = dec.decode(b.subarray(p, p + L)); p += L;
      const n = vi(), start = p;
      for (let k = 0; k < n; k++) { vi(); p++; }
      m.set(w, { n, start, end: p });
    }
    return { b, m };
  }));
  return shardCache.get(i);
}
function postings(sh, e) {
  const out = []; let p = e.start, id = 0; const b = sh.b;
  while (p < e.end) { let n = 0, s = 0, c; do { c = b[p++]; n += (c & 0x7f) * 2 ** s; s += 7; } while (c & 0x80); id += n; out.push(id, b[p++]); }
  return out;
}
async function ufile(j) {
  if (!uCache.has(j)) uCache.set(j, fetch(`${B}u/${j}.json`).then((r) => r.json()));
  return uCache.get(j);
}
async function spDoc(num) {
  if (!spCache.has(num)) spCache.set(num, fetch(`/api/clinical/doc?id=statpearls:article-${num}`).then((r) => r.json()).catch(() => null));
  return spCache.get(num);
}
async function spTitles() {
  if (!SPIDX) SPIDX = fetch('/Vivarta_4D/rt/sapi/clinical/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []).then((rows) => new Map(rows.map(([id, t, ty]) => [Number(String(id).split('-').pop()), [t, ty]])));
  return SPIDX;
}

// rank passages: BM25 over the stored term weights, all-terms bonus, small boost for the tab you are on
async function rank(q, scope) {
  const M = await meta(); if (!M) return [];
  const terms = [...new Set(tok(q))]; if (!terms.length) return [];
  const sc = new Map(), hit = new Map(), idf = {};
  await Promise.all(terms.map(async (w) => {
    const sh = await shard(fnv(w) % M.nshard), e = sh.m.get(w); if (!e) return;
    idf[w] = Math.log(1 + (M.N - e.n + 0.5) / (e.n + 0.5));
    const pl = postings(sh, e);
    for (let k = 0; k < pl.length; k += 2) { const id = pl[k]; sc.set(id, (sc.get(id) || 0) + idf[w] * (pl[k + 1] / 255) * (M.k1 + 1)); hit.set(id, (hit.get(id) || 0) + 1); }
  }));
  const here = M.tabs.indexOf(scope === 'page' ? curTab() : curTab());
  const nt = Object.keys(idf).length || 1;
  const out = [];
  for (const [id, s] of sc) {
    if (scope === 'page' && TABS[id] !== here) continue;
    const cover = hit.get(id) / nt;
    out.push([id, s * (0.35 + 0.65 * cover * cover) * (TABS[id] === here ? 1.15 : 1)]);
  }
  out.sort((a, b) => b[1] - a[1]);
  return { list: out.slice(0, 40), terms, idf };
}

const SENT = /(?<=[.!?])\s+(?=[A-Z(“"])|\n+/;
const CITE = /\s*\[\d+(?:\s*[,–-]\s*\d+)*\]/g;  // citation markers dropped, as on the pages
async function load(id) {
  const M = META, j = Math.floor(id / M.per_u), f = await ufile(j), r = f.u[id - j * M.per_u];
  if (id < M.site_passages) {
    const [title, wi, go, sec, text, si] = r; const s = si >= 0 ? f.s[si] : null;
    return { id, title, where: f.w[wi], go, sec, text, src: s ? { label: s[0], url: s[1], lic: s[2] } : null };
  }
  const [num, si, sec] = r; const T = (await spTitles()).get(num) || [`StatPearls chapter ${num}`, ''];
  const d = await spDoc(num); const s = d?.sections?.[si];
  return { id, title: T[0], where: `Clinical · StatPearls${T[1] ? ' · ' + T[1] : ''}`, go: `clinical:statpearls:article-${num}`, sec, text: s?.text || '',
    src: { label: `StatPearls: ${T[0]}`, url: d?.link || '', lic: 'CC BY-NC-ND 4.0', pub: d?.publisher || 'StatPearls Publishing' } };
}
// best sentences of a passage for the question (verbatim), with the words of the question marked
function bestSents(text, terms, idf) {
  const sents = text.replace(CITE, '').split(SENT).map((s) => s.trim()).filter((s) => s.length > 2);
  const scored = sents.map((s, i) => { const ws = new Set(tok(s)); let v = 0; for (const t of terms) if (ws.has(t)) v += idf[t] || 0.5; return [v - Math.abs(s.length - 220) / 2000, i]; });
  scored.sort((a, b) => b[0] - a[0]);
  const keep = scored.slice(0, 2).filter((x) => x[0] > 0).map((x) => x[1]).sort((a, b) => a - b);
  return { sents, keep, top: scored[0]?.[0] || 0 };
}
const mark = (s, terms) => esc(s).replace(/[A-Za-z0-9]+/g, (w) => (terms.includes(stem(w.toLowerCase())) && !STOP.has(w.toLowerCase()) ? `<mark>${w}</mark>` : w));

async function siteAnswer(q, scope) {
  const R = await rank(q, scope);
  if (!R.list?.length) return { items: [], R };
  const cand = await Promise.all(R.list.slice(0, 10).map(([id, s]) => load(id).then((p) => ({ ...p, score: s }))));
  const it = R.terms.reduce((a, t) => a + (R.idf[t] || 0), 0) || 1;
  for (const c of cand) { c.best = bestSents(c.text, R.terms, R.idf); const cov = Math.max(0, c.best.top) / it; c.final = c.score * (0.55 + 0.45 * cov) + c.best.top * 0.6; }
  cand.sort((a, b) => b.final - a.final);
  const seen = new Set(), items = [];
  for (const c of cand) { const k = c.best.sents[c.best.keep[0]] || c.text.slice(0, 80); if (!c.text || seen.has(k)) continue; seen.add(k); items.push(c); }
  return { items, R };
}

// live web: Europe PMC (abstract sentences) and Wikipedia (summaries); both free public APIs that allow browser calls
const tfetch = (u, ms = 9000) => { const a = new AbortController(); const t = setTimeout(() => a.abort(), ms); return fetch(u, { signal: a.signal }).finally(() => clearTimeout(t)); };
async function epmc(q) {
  const u = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&resultType=core&pageSize=6&sort=RELEVANCE`;
  const d = await tfetch(u).then((r) => r.json());
  return (d.resultList?.result || []).map((r) => ({ title: r.title, journal: r.journalInfo?.journal?.title || r.bookOrReportDetails?.publisher || '', year: r.pubYear,
    oa: r.isOpenAccess === 'Y', lic: r.license || '', abs: (r.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    url: r.pmcid ? `https://europepmc.org/article/PMC/${r.pmcid}` : r.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/` : r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/search?query=${encodeURIComponent(r.title || q)}`,
    type: (r.pubTypeList?.pubType || []).slice(0, 2).join(', ') }));
}
async function wiki(q) {
  const s = await tfetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json&origin=*`).then((r) => r.json());
  return Promise.all((s.query?.search || []).map(async (h) => {
    const d = await tfetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title.replace(/ /g, '_'))}`).then((r) => r.json()).catch(() => ({}));
    return { title: h.title, text: d.extract || '', url: d.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title)}` };
  }));
}

const AIS = [
  ['Perplexity', (p) => `https://www.perplexity.ai/search?q=${encodeURIComponent(p)}`, 'web answers with numbered sources'],
  ['ChatGPT', (p) => `https://chatgpt.com/?q=${encodeURIComponent(p)}`, 'free tier; turn on Search for sources'],
  ['Claude', (p) => `https://claude.ai/new?q=${encodeURIComponent(p)}`, 'free tier; sign-in needed'],
  ['Google AI mode', (p) => `https://www.google.com/search?udm=50&q=${encodeURIComponent(p)}`, 'web answers with links'],
  ['Consensus', (p) => `https://consensus.app/results/?q=${encodeURIComponent(p)}`, 'answers from research papers'],
  ['Google Scholar', (p) => `https://scholar.google.com/scholar?q=${encodeURIComponent(p)}`, 'papers, no AI'],
  ['PubMed', (p) => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(p)}`, 'papers, no AI'],
];
const prompt = (q, ctx) => `${q}${ctx ? `\n\n(Context: I am reading "${ctx}".)` : ''}\n\nPlease answer with references (author, year, title, link) for every claim, say how strong the evidence is, and say clearly when something is uncertain or not known.`;

function hist() { try { return JSON.parse(localStorage.getItem('ask-hist') || '[]'); } catch { return []; } }
function saveHist(q) { try { const h = hist().filter((x) => x !== q); h.unshift(q); localStorage.setItem('ask-hist', JSON.stringify(h.slice(0, 30))); } catch { /* storage blocked */ } }

function build() {
  panel = document.createElement('aside'); panel.className = 'ask-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Ask');
  panel.innerHTML = `<div class="ask-head"><b>✦ Ask</b><span class="fine">quoted answers · web · external AI</span>
      <div class="ask-scope" role="group" aria-label="Where to answer from"><button data-sc="site" class="on">Whole site</button><button data-sc="page">This page</button></div>
      <button class="ghost-btn tiny" id="ask-wide" title="Wider panel">⇔</button><button class="ghost-btn tiny" id="ask-x" title="Close (Esc)">✕</button></div>
    <div class="ask-body" id="ask-body"></div>
    <form class="ask-form" id="ask-form"><textarea id="ask-in" rows="2" placeholder="Ask anything: e.g. how does block periodisation work? Lachman test accuracy? signs of iron deficiency?" aria-label="Your question"></textarea>
      <button class="btn" type="submit">Ask</button></form>
    <p class="fine ask-foot">Ctrl+I opens and closes · Enter asks · Shift+Enter new line. Site answers are word-for-word quotes with their sources, not advice.</p>`;
  document.body.appendChild(panel);
  const fab = document.createElement('button'); fab.className = 'ask-fab'; fab.id = 'ask-fab'; fab.title = 'Ask (Ctrl+I)'; fab.innerHTML = '✦ Ask <kbd>Ctrl I</kbd>';
  fab.onclick = toggle; document.body.appendChild(fab);
  const inp = panel.querySelector('#ask-in');
  inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); panel.querySelector('#ask-form').requestSubmit(); } if (e.key === 'Escape') toggle(false); };
  panel.querySelector('#ask-form').onsubmit = (e) => { e.preventDefault(); const q = inp.value.trim(); if (q) { ask(q); inp.value = ''; } };
  panel.querySelector('#ask-x').onclick = () => toggle(false);
  panel.querySelector('#ask-wide').onclick = () => panel.classList.toggle('wide');
  panel.querySelectorAll('[data-sc]').forEach((b) => (b.onclick = () => { panel.querySelectorAll('[data-sc]').forEach((x) => x.classList.toggle('on', x === b)); }));
  welcome();
}
function welcome() {
  const h = hist();
  panel.querySelector('#ask-body').innerHTML = `<div class="ask-welcome"><p>Ask a question. You get:</p><ol>
    <li><b>From this site</b>: passages quoted word for word from the site's sources (${META ? META.N.toLocaleString() : 'all'} passages: StatPearls chapters, open-access papers, MeSH, Reactome, the exercise library…), each with its reference and a link to the page.</li>
    <li><b>From the web (live)</b>: Europe PMC papers and Wikipedia summaries, fetched now.</li>
    <li><b>External AI</b>: one click sends your question (asking for references) to Perplexity, ChatGPT, Claude, Google AI mode or Consensus in a new tab.</li></ol>
    <p class="fine">“This page” answers only from the tab you are on (${esc(TABNAME[curTab()] || curTab())}).</p>
    ${h.length ? `<p class="fine">Recent:</p><div class="ask-recent">${h.slice(0, 8).map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}</div>`;
  panel.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => ask(b.dataset.q)));
}
export function toggle(on) {
  if (!panel) build();
  const show = typeof on === 'boolean' ? on : panel.hidden;
  panel.hidden = !show; document.body.classList.toggle('ask-open', show);
  if (show) { meta().then(() => { if (!panel.querySelector('.ask-qa')) welcome(); }); setTimeout(() => panel.querySelector('#ask-in').focus(), 30); }
}

async function ask(q) {
  if (busy) return; busy = true; saveHist(q);
  const scope = panel.querySelector('[data-sc].on')?.dataset.sc || 'site';
  const body = panel.querySelector('#ask-body');
  if (!body.querySelector('.ask-qa')) body.innerHTML = '';
  const tab = curTab(), ctx = TABNAME[tab] ? `${TABNAME[tab]} page of an anatomy and training education site` : '';
  const qa = document.createElement('section'); qa.className = 'ask-qa';
  qa.innerHTML = `<h4 class="ask-q">${esc(q)} <small class="muted">${scope === 'page' ? `this page (${esc(TABNAME[tab] || tab)})` : 'whole site'}</small></h4>
    <div class="ask-site"><p class="muted">Searching the site…</p></div>
    <details class="ask-web" open><summary>From the web (live)</summary><div class="ask-webres"><p class="muted">Fetching Europe PMC and Wikipedia…</p></div></details>
    <details class="ask-ai"><summary>Ask an external AI (new tab)</summary><div class="ask-aibtns">${AIS.map(([n, , d], i) => `<button class="ghost-btn tiny" data-ai="${i}" title="${esc(d)}">${esc(n)} ↗</button>`).join('')}
      <button class="ghost-btn tiny" data-copyp>Copy prompt</button></div>
      <p class="fine">Opens the outside service with your question and a request for references. Their answers are written by their AI, on their site, under their own terms and free-tier limits; check them against the quoted sources here.</p></details>`;
  body.appendChild(qa); qa.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const P = prompt(q, ctx);
  qa.querySelectorAll('[data-ai]').forEach((b) => (b.onclick = () => window.open(AIS[+b.dataset.ai][1](+b.dataset.ai >= 5 ? q : P), '_blank', 'noopener')));
  qa.querySelector('[data-copyp]').onclick = (e) => { navigator.clipboard?.writeText(P); e.target.textContent = 'Copied'; };
  try { await drawSite(qa.querySelector('.ask-site'), q, scope); } catch (e) { qa.querySelector('.ask-site').innerHTML = `<p class="muted">Site search failed: ${esc(e.message)}</p>`; }
  busy = false;
  drawWeb(qa.querySelector('.ask-webres'), q);
}

async function drawSite(el, q, scope) {
  if (!(await meta())) { el.innerHTML = '<p class="muted">The quoted-answer index is not part of this copy of the site. Use the web results and external AI below.</p>'; return; }
  const { items, R } = await siteAnswer(q, scope);
  if (!items.length) { el.innerHTML = `<p class="muted">No passage on ${scope === 'page' ? 'this page' : 'the site'} matches. ${scope === 'page' ? 'Try “Whole site”, or ' : ''}see the web results below.</p>`; return; }
  const card = (c, i) => {
    const s = c.best, first = s.keep.length ? s.keep : [0];
    const quote = first.map((k) => mark(s.sents[k], R.terms)).join(' … ');
    const ref = c.src ? `${esc(c.src.label || '')}${c.src.lic ? ` · ${esc(c.src.lic)}` : ''}${c.src.url ? ` · <a href="${esc(c.src.url)}" target="_blank" rel="noopener noreferrer">source ↗</a>` : ''}` : 'the site’s own data (sources on the page)';
    return `<article class="ask-card${i === 0 ? ' top' : ''}"><blockquote>“${quote}”</blockquote>
      <p class="ask-ref"><b>${esc(c.title)}</b>${c.sec ? ` · ${esc(c.sec)}` : ''}<br><span class="fine">${esc(c.where)} · ${ref}</span></p>
      <div class="ask-act"><button class="ghost-btn tiny" data-open="${i}">Open page →</button><button class="ghost-btn tiny" data-full="${i}">Whole passage</button><button class="ghost-btn tiny" data-copy="${i}">Copy with reference</button></div>
      <div class="ask-full" hidden>${mark(c.text.replace(CITE, ''), R.terms)}</div></article>`;
  };
  const n = items.length;
  el.innerHTML = `<p class="fine">From this site: ${n} best of ${R.list.length >= 40 ? '40+' : R.list.length} matching passages, quoted unchanged. Best match first.</p>${items.slice(0, 5).map(card).join('')}
    ${n > 5 ? `<details><summary>${n - 5} more passages</summary>${items.slice(5).map((c, i) => card(c, i + 5)).join('')}</details>` : ''}`;
  el.querySelectorAll('[data-open]').forEach((b) => (b.onclick = async () => { const c = items[+b.dataset.open]; (await import('./site_search.js')).goTo(c.go); if (matchMedia('(max-width: 900px)').matches) toggle(false); }));
  el.querySelectorAll('[data-full]').forEach((b) => (b.onclick = () => { const f = b.closest('.ask-card').querySelector('.ask-full'); f.hidden = !f.hidden; }));
  el.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => {
    const c = items[+b.dataset.copy], s = c.best;
    navigator.clipboard?.writeText(`“${(s.keep.length ? s.keep : [0]).map((k) => s.sents[k]).join(' … ')}”\n— ${c.src?.label || c.title}${c.src?.lic ? ` (${c.src.lic})` : ''}${c.src?.url ? ` ${c.src.url}` : ''}\nSeen on: ${c.where} › ${c.title}`);
    b.textContent = 'Copied';
  }));
}

async function drawWeb(el, q) {
  const [E, W] = await Promise.allSettled([epmc(q), wiki(q)]);
  const terms = tok(q), idf = Object.fromEntries(terms.map((t) => [t, 1]));
  let h = '';
  if (E.status === 'fulfilled' && E.value.length) {
    h += `<h5>Europe PMC (research papers)</h5>${E.value.map((r) => { const b = r.abs ? bestSents(r.abs, terms, idf) : null;
      const quote = b && b.keep.length ? b.keep.map((k) => mark(b.sents[k], terms)).join(' … ') : '';
      return `<article class="ask-card web">${quote ? `<blockquote>“${quote}”</blockquote>` : ''}<p class="ask-ref"><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(r.title)}</b> ↗</a><br>
        <span class="fine">${esc(r.journal)} ${esc(r.year || '')}${r.type ? ` · ${esc(r.type)}` : ''}${r.oa ? ' · open access' : ''}${r.lic ? ` · ${esc(r.lic)}` : ''}${quote ? ' · sentence quoted from the abstract' : ''}</span></p></article>`; }).join('')}`;
  } else h += `<p class="muted">Europe PMC: ${E.status === 'rejected' ? 'not reachable (offline?)' : 'no papers found'}.</p>`;
  if (W.status === 'fulfilled' && W.value.length) {
    h += `<h5>Wikipedia</h5>${W.value.map((w) => `<article class="ask-card web">${w.text ? `<blockquote>${mark(w.text, terms)}</blockquote>` : ''}<p class="ask-ref"><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(w.title)}</b> ↗</a> <span class="fine">· Wikipedia summary, CC BY-SA 4.0</span></p></article>`).join('')}`;
  } else h += `<p class="muted">Wikipedia: ${W.status === 'rejected' ? 'not reachable (offline?)' : 'nothing found'}.</p>`;
  el.innerHTML = h + '<p class="fine">Live results from outside services, quoted as they publish them; not reviewed by this site.</p>';
}

export function initAsk() {
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'i') { e.preventDefault(); toggle(); }
    else if (e.key === 'Escape' && panel && !panel.hidden && panel.contains(document.activeElement)) toggle(false);
  });
  if (!panel) build();
}
