// Injuries: sports + general injury clinical decision rules, physical-examination (special) tests and
// guidelines - each with its validated accuracy quoted EXACTLY as the cited primary source reports it
// (sensitivity / specificity / likelihood ratios with the 95% CIs the source gives), plus the full citation
// (PMID/DOI and the PMC open-access link where the paper is free). Backbone data: /rt/clinical/injuries.json
// (tools/injuries_build.py); nothing in it is generated or rounded. "Latest evidence & guidelines" is fetched
// live from Europe PMC (the free public API, same path as ask.js) per item and per region, so the catalogue
// is a verified spine and the literature stays current - every live figure sits in a paper you open.
// Education and research only: not a diagnosis, not medical advice, not a decision tool for any patient.

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND = { rule: 'Decision rule', test: 'Special test', guideline: 'Guideline' };
const KIND_COL = { rule: '#6fd3ff', test: '#64e6a8', guideline: '#ffc067' };

let D = null, started = false;
let fKind = 'all', fRegion = 'all', fQ = '';

export async function startInjuries(openId) {
  if (!started) {
    started = true;
    const body = $('#injuries-body');
    body.innerHTML = '<p class="muted" style="padding:20px">Loading injury rules, tests and guidelines…</p>';
    try {
      D = await (await fetch('/meridian-4D/rt/clinical/injuries.json')).json();
    } catch (e) {
      body.innerHTML = `<p class="muted" style="padding:20px">Could not load the injuries reference: ${esc(e.message)}.</p>`;
      started = false; return;
    }
    buildUI();
  }
  if (openId) focusItem(openId);
}

// Deep-link target (#injuries/<id> or site search): clear filters so the card is visible, then scroll to and flash it.
function focusItem(id) {
  if (!D || !D.items.some((i) => i.id === id)) return;
  fKind = 'all'; fRegion = 'all'; fQ = '';
  const qEl = $('#inj-q'); if (qEl) qEl.value = '';
  $('#inj-kinds')?.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === 'all'));
  $('#inj-regions')?.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === 'all'));
  list();
  requestAnimationFrame(() => {
    const el = document.querySelector(`.inj-card[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('inj-flash');
    setTimeout(() => el.classList.remove('inj-flash'), 2200);
  });
}

function buildUI() {
  const regionCount = (rid) => D.items.filter((i) => i.region === rid).length;
  const body = $('#injuries-body');
  body.innerHTML = `
    <section class="inj-head card">
      <h2 class="grad">Injuries — rules, tests, guidelines & live evidence</h2>
      <p class="sub">Sports and general injuries. Every curated figure is quoted exactly as its cited source reports it, with a link to the paper. Open any item for the latest evidence and guidelines, fetched live from Europe PMC.</p>
      <p class="fine inj-note">${esc(D.note)}</p>
      <div class="inj-bar">
        <input id="inj-q" type="search" placeholder="Search a rule, test or body part (e.g. Lachman, Ottawa, ankle, concussion)" aria-label="Search injuries">
        <small class="fine" id="inj-count"></small>
      </div>
      <div class="inj-chips" id="inj-kinds" role="group" aria-label="Type">
        <button class="ghost-btn on" data-k="all">All <small>${D.items.length}</small></button>
        <button class="ghost-btn" data-k="rule">Decision rules <small>${D.counts.rules}</small></button>
        <button class="ghost-btn" data-k="test">Special tests <small>${D.counts.tests}</small></button>
        <button class="ghost-btn" data-k="guideline">Guidelines <small>${D.counts.guidelines}</small></button>
      </div>
      <div class="inj-chips" id="inj-regions" role="group" aria-label="Body region">
        <button class="inj-reg on" data-r="all">All regions</button>
        ${D.regions.map((r) => `<button class="inj-reg" data-r="${esc(r.id)}">${esc(r.name)}${regionCount(r.id) ? ` <small>${regionCount(r.id)}</small>` : ''}</button>`).join('')}
      </div>
    </section>
    <div id="inj-regionlive"></div>
    <div id="inj-list" class="inj-list"></div>`;

  $('#inj-kinds').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
    fKind = b.dataset.k; $('#inj-kinds').querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x === b)); list();
  }));
  $('#inj-regions').querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => {
    fRegion = b.dataset.r; $('#inj-regions').querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b)); list();
  }));
  let tm = null; $('#inj-q').oninput = () => { clearTimeout(tm); tm = setTimeout(() => { fQ = $('#inj-q').value.trim().toLowerCase(); list(); }, 150); };
  list();
}

function matches(it) {
  if (fKind !== 'all' && it.kind !== fKind) return false;
  if (fRegion !== 'all' && it.region !== fRegion) return false;
  if (fQ) {
    const hay = `${it.name} ${(it.aka || []).join(' ')} ${it.purpose} ${it.region}`.toLowerCase();
    const reg = (D.regions.find((r) => r.id === it.region) || {}).name || '';
    if (!hay.includes(fQ) && !reg.toLowerCase().includes(fQ)) return false;
  }
  return true;
}

function list() {
  const xs = D.items.filter(matches);
  $('#inj-count').textContent = `${xs.length} of ${D.items.length} shown`;
  const regionLive = $('#inj-regionlive');
  // when one region is picked, offer a live "latest for this region" panel (covers everything beyond the backbone)
  if (fRegion !== 'all') {
    const r = D.regions.find((x) => x.id === fRegion);
    regionLive.innerHTML = '';
    if (r) regionLive.append(livePanel(r.pmcq, `Latest evidence & guidelines — ${r.name}`, true));
  } else {
    regionLive.innerHTML = '';
  }
  const list = $('#inj-list');
  list.innerHTML = '';
  if (!xs.length) { list.innerHTML = '<p class="muted" style="padding:16px">No curated item matches. Try “All regions”, clear the search, or open a region above for the live literature.</p>'; return; }
  xs.forEach((it) => list.append(card(it)));
}

function src(it) {
  const s = D.sources[it.source]; if (!s) return '';
  const link = s.pmc ? `https://www.ncbi.nlm.nih.gov/pmc/articles/${esc(s.pmc)}/`
    : s.doi ? `https://doi.org/${esc(s.doi)}`
    : s.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${esc(s.pmid)}/` : '#';
  const tag = s.oa ? '<span class="inj-oa">open access</span>' : '<span class="inj-sub">subscription — figures as reported</span>';
  const ids = [s.pmid ? `PMID ${esc(s.pmid)}` : '', s.doi ? `DOI ${esc(s.doi)}` : ''].filter(Boolean).join(' · ');
  return `<p class="fine inj-src">Figures as reported in: <a href="${link}" target="_blank" rel="noopener">${esc(s.authors)}. ${esc(s.title)}. <i>${esc(s.journal)}</i> ${esc(s.year)}.</a> ${tag}<br><span class="inj-ids">${ids} — via PubMed/Europe PMC. Numbers are as printed in the source; not validated here.</span></p>`;
}

function metricsTable(it) {
  if (!it.metrics || !it.metrics.length) return '<p class="fine">No diagnostic-accuracy figures — this is a management guideline. See the source and the live evidence below.</p>';
  return `<table class="inj-metrics"><thead><tr><th>Measure</th><th>Value</th><th>95% CI</th><th>For</th></tr></thead><tbody>${it.metrics.map((m) => `<tr><td>${esc(m.label)}</td><td class="inj-val">${esc(m.value)}</td><td>${m.ci ? esc(m.ci) : '—'}</td><td class="fine">${esc(m.outcome || '')}${m.note ? `<br><span class="inj-mnote">${esc(m.note)}</span>` : ''}</td></tr>`).join('')}</tbody></table>`;
}

function card(it) {
  const region = (D.regions.find((r) => r.id === it.region) || {}).name || it.region;
  const el = document.createElement('article');
  el.className = 'inj-card card';
  el.dataset.id = it.id;
  el.innerHTML = `
    <div class="inj-top">
      <span class="inj-badge" style="--c:${KIND_COL[it.kind]}">${KIND[it.kind]}</span>
      <span class="inj-badge inj-reg-badge">${esc(region)}</span>
      ${(it.setting || []).map((s) => `<span class="inj-tag">${esc(s)}</span>`).join('')}
    </div>
    <h3>${esc(it.name)}${it.aka && it.aka.length ? ` <small class="inj-aka">${esc(it.aka.join(', '))}</small>` : ''}</h3>
    <p class="inj-purpose">${esc(it.purpose)}</p>
    ${it.criteria && it.criteria.length ? `<details class="inj-crit"><summary>${it.kind === 'test' ? 'How it is performed' : 'Components'}</summary><ul>${it.criteria.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></details>` : ''}
    ${metricsTable(it)}
    ${it.bottomLine ? `<p class="inj-bottom"><b>Bottom line:</b> ${esc(it.bottomLine)}</p>` : ''}
    ${src(it)}
    <div class="inj-liveslot"></div>`;
  const slot = el.querySelector('.inj-liveslot');
  slot.append(livePanel(it.pmcq, 'Latest evidence & guidelines (live)', false));
  return el;
}

// ---------------------------------------------------------------- live: Europe PMC (free public API)
const tfetch = (u, ms = 9000) => { const a = new AbortController(); const t = setTimeout(() => a.abort(), ms); return fetch(u, { signal: a.signal }).finally(() => clearTimeout(t)); };
const liveCache = new Map();

async function epmc(q, mode) {
  const key = `${mode}|${q}`;
  if (liveCache.has(key)) return liveCache.get(key);
  // mode 'latest' = newest first; mode 'guides' = systematic reviews / guidelines / consensus, by relevance
  const query = mode === 'guides'
    ? `(${q}) AND (systematic review OR meta-analysis OR guideline OR consensus)`
    : q;
  // Europe PMC needs a sort direction ("P_PDATE_D desc"); the bare field name returns HTTP 503.
  const sort = mode === 'latest' ? `&sort=${encodeURIComponent('P_PDATE_D desc')}` : '';
  const u = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&resultType=core&pageSize=8${sort}`;
  const d = await tfetch(u).then((r) => { if (!r.ok) throw new Error('Europe PMC HTTP ' + r.status); return r.json(); });
  const out = (d.resultList?.result || []).map((r) => ({
    title: r.title, journal: r.journalInfo?.journal?.title || r.bookOrReportDetails?.publisher || '', year: r.pubYear,
    oa: r.isOpenAccess === 'Y', lic: r.license || '',
    type: (r.pubTypeList?.pubType || []).filter((t) => !/journal article|research-article/i.test(t)).slice(0, 2).join(', '),
    url: r.pmcid ? `https://europepmc.org/article/PMC/${r.pmcid}` : r.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/` : r.doi ? `https://doi.org/${r.doi}` : `https://europepmc.org/search?query=${encodeURIComponent(r.title || q)}`,
  }));
  liveCache.set(key, out);
  return out;
}

function livePanel(query, label, open) {
  const wrap = document.createElement('details');
  wrap.className = 'inj-live';
  if (open) wrap.open = true;
  wrap.innerHTML = `<summary>${esc(label)}</summary>
    <div class="inj-livebar">
      <button class="ghost-btn tiny on" data-m="latest">Newest</button>
      <button class="ghost-btn tiny" data-m="guides">Reviews & guidelines</button>
      <a class="ghost-btn tiny" href="https://europepmc.org/search?query=${encodeURIComponent(query)}" target="_blank" rel="noopener">Open in Europe PMC ↗</a>
    </div>
    <div class="inj-liveresults"><p class="fine muted">Loading latest from Europe PMC…</p></div>`;
  const results = wrap.querySelector('.inj-liveresults');
  let mode = 'latest', loadedOnce = false;
  const run = async () => {
    results.innerHTML = '<p class="fine muted">Loading latest from Europe PMC…</p>';
    try {
      const rows = await epmc(query, mode);
      if (!rows.length) { results.innerHTML = '<p class="fine muted">No live results right now. Use “Open in Europe PMC”.</p>'; return; }
      results.innerHTML = `<ul class="inj-litlist">${rows.map((r) => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a> <small class="inj-lit-meta">${esc(r.journal)} ${esc(r.year)}${r.type ? ` · ${esc(r.type)}` : ''}${r.oa ? ' · <span class="inj-oa">OA</span>' : ''}</small></li>`).join('')}</ul>
      <p class="fine muted">Live from Europe PMC — figures sit in the papers you open; not endorsed or validated here.</p>`;
    } catch (e) {
      results.innerHTML = `<p class="fine muted">Live evidence unavailable (${esc(e.message)}). Use “Open in Europe PMC”.</p>`;
    }
  };
  wrap.querySelector('.inj-livebar').querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
    mode = b.dataset.m; wrap.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); run();
  }));
  // lazy: only fetch when first opened (or immediately if open)
  const maybeLoad = () => { if (!loadedOnce && wrap.open) { loadedOnce = true; run(); } };
  wrap.addEventListener('toggle', maybeLoad);
  if (open) maybeLoad();
  return wrap;
}
