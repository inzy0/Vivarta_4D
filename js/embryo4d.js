// Embryology 4D (Life tab): a schematic 4D embryo you can scrub day by day, a day-by-day ruler for days 1-60, the
// germ-layer pyramid (one cell -> layers -> sub-layers -> organs -> cell types), limb development, a defects atlas
// (what, how, when, how common, risk), growth charts and openly-licensed videos/images.
// Data: /rt/life/embryo4d.json (tools/embryo4d_build.py) and /rt/life/e4/media.json (tools/embryo4d_media.py).
// Numbers are copied from their tables (Flierman et al. 2023, Manner 2022, WHO Fetal Growth Charts 2017 - all CC BY 4.0);
// sentences are quoted verbatim from named open chapters; the 3D shapes are schematic, drawn in code.
// Education and research only; not medical advice.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { autoCentre } from './view_controls.js';
import { makeModel, LAYER } from './embryo4d_model.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const qh = (q) => q ? `<blockquote class="life-q">“${esc(q.q)}”<cite>${esc(q.src)}${q.sec ? ' · ' + esc(q.sec) : ''} · ${esc(q.lic)}</cite></blockquote>` : '';
const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const GERM = { ecto: '#bb9af7', meso: '#7dcfff', endo: '#e0af68', extra: '#a9b1d6', ectoderm: '#bb9af7', mesoderm: '#7dcfff', endoderm: '#e0af68', extraembryonic: '#a9b1d6', 'neural crest': '#ff9e64' };
const MAXDAY = 266;
const dayFromPos = (p) => (p <= 0.7 ? (p / 0.7) * 60 : 60 + ((p - 0.7) / 0.3) * (MAXDAY - 60));
const posFromDay = (d) => (d <= 60 ? (d / 60) * 0.7 : 0.7 + ((d - 60) / (MAXDAY - 60)) * 0.3);
const fmtDay = (d) => (d < 1 ? `day ${d.toFixed(1)}` : `day ${Math.floor(d)}`);

let E, MEDIA, EMB, ATLAS, view4d = null;

// ---------------- shared bits ----------------
function stageAt(d) { let s = E.stages[0]; for (const x of E.stages) if (x.day <= d + 1e-6) s = x; return s; }
function srcLine(o) { return `<p class="fine">Source: ${esc(o.src)} · ${esc(o.licence)}</p>`; }
function range(arr) { const v = (arr || []).filter((x) => x != null); return v.length ? [Math.min(...v), Math.max(...v)] : null; }
function whoAt(gaWeek) {
  const row = (k) => E.who[k].rows.find((r) => r[0] === gaWeek);
  if (!row('weight')) return null;
  return { w: row('weight')[5], w10: row('weight')[3], w90: row('weight')[7], hc: row('head')[5], fl: row('femur')[5], hl: row('humerus')[5] };
}
function videoHtml(v) {
  return `<figure class="life-vid e4-vid"><video src="/meridian-4D/rt/life/e4/${esc(v.file)}" controls preload="metadata" loop muted playsinline></video>
    <figcaption><b>${esc(v.what)}</b> — ${esc((v.description || '').slice(0, 220))}${v.author ? ' · ' + esc(v.author.slice(0, 90)) : ''} · ${esc(v.note)} · <a href="${esc(v.page)}" target="_blank" rel="noopener noreferrer">${esc(v.licence)} ↗</a></figcaption></figure>`;
}
function imageHtml(m) {
  return `<figure class="e4-img ${m.sensitive ? 'e4-sens' : ''}"><div class="e4-imgwrap"><img src="/meridian-4D/rt/life/e4/${esc(m.file)}" alt="${esc(m.what)}" loading="lazy">${m.sensitive ? '<button class="e4-reveal">Real specimen photo — tap to show</button>' : ''}</div>
    <figcaption><b>${esc(m.what)}</b> — ${esc((m.description || '').slice(0, 200))}${m.author ? ' · ' + esc(m.author.slice(0, 80)) : ''} · <a href="${esc(m.page)}" target="_blank" rel="noopener noreferrer">${esc(m.licence)} ↗</a></figcaption></figure>`;
}
const mediaOf = (group, kind = 'videos') => (MEDIA?.[kind] || []).filter((v) => v.group === group);
function wireReveal(el) { el.querySelectorAll('.e4-reveal').forEach((b) => (b.onclick = () => b.closest('.e4-img').classList.remove('e4-sens'))); }

// ---------------- 4D viewer ----------------
function fourD(el) {
  el.innerHTML = `<div class="e4-4d">
    <div class="e4-left">
      <div class="e4-stage"><canvas></canvas><div class="e4-tip" hidden></div><div class="e4-scale"></div></div>
      <div class="e4-ctl">
        <button class="e4-play" title="Play / pause (space)">▶</button>
        <input class="e4-slider" type="range" min="0" max="1000" value="0" aria-label="Day after fertilisation">
        <span class="e4-day"></span>
        <select class="e4-speed" title="Playback speed"><option value="2">slow</option><option value="5" selected>normal</option><option value="12">fast</option></select>
      </div>
      <div class="e4-cs"></div>
      <div class="e4-tog">
        ${['ecto', 'meso', 'endo', 'crest', 'plur', 'extra', 'mom'].map((k) => `<label><input type="checkbox" data-l="${k}" checked><span class="life-k" style="--c:${LAYER[k].c}">${LAYER[k].n}</span></label>`).join('')}
        <label><input type="checkbox" class="e4-cut"> Cut open (see inside)</label>
        <label><input type="checkbox" class="e4-mem" checked> Membranes</label>
        <label class="e4-exl"><input type="checkbox" class="e4-exp"> Pull layers apart</label>
      </div>
      <p class="fine">Schematic model drawn in code — not a scan. Shapes are simplified; <b>what appears on which day</b> follows the Carnegie stage table (Flierman et al. 2023) and HsapDv definitions shown on the right. Drag to turn, scroll to zoom, hover any part for its name and germ layer. Days are counted from fertilisation.</p>
    </div>
    <aside class="e4-side"></aside></div>`;
  const cv = el.querySelector('canvas'), tip = el.querySelector('.e4-tip');
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  R.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio)); R.localClippingEnabled = true; R.outputColorSpace = THREE.SRGBColorSpace;
  const S = new THREE.Scene();
  S.add(new THREE.HemisphereLight(0xdfe8ff, 0x20202a, 1.1));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(3, 5, 4); S.add(dl);
  const dl2 = new THREE.DirectionalLight(0x9ecbff, 0.6); dl2.position.set(-4, -2, -3); S.add(dl2);
  const C = new THREE.PerspectiveCamera(38, 1.6, 0.01, 200); C.position.set(2.5, 2.2, 6.5);
  const OC = new OrbitControls(C, cv); OC.enableDamping = true;
  const model = makeModel({ stages: E.stages });
  let cur = null, day = 0, playing = false, lastBuild = -1, hl = null;
  const ac = autoCentre({ canvas: cv, camera: C, controls: OC, objects: () => (cur ? [cur] : []) });

  function size() { const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight; R.setSize(w, h, false); C.aspect = w / h; C.updateProjectionMatrix(); }
  new ResizeObserver(size).observe(cv.parentElement); size();

  function rebuild(force) {
    const key = Math.round(day * 4) / 4;
    if (!force && key === lastBuild) return;
    const prevPhase = phase(lastBuild); lastBuild = key;
    if (cur) { S.remove(cur); cur.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) o.material.dispose(); } }); }
    model.opts.highlight = hl;
    const out = model.build(day); cur = out.group;
    cur.traverse((o) => { if (o.isMesh && o.userData.hl) { o.material = o.material.clone(); o.material.emissive = new THREE.Color('#ff2850'); o.userData.own = true; } });
    S.add(cur);
    if (phase(key) !== prevPhase) setTimeout(() => ac.centre(500), 30);
    side(out);
  }
  function phase(d) { return d < 0 ? -1 : d < model.D.cs3 ? 0 : d < model.D.cs5 ? 1 : d < model.D.cs9 ? 2 : d < model.D.cs13 ? 3 : 4; }

  function side(out) {
    const st = stageAt(day), wk = Math.floor(day / 7) + 1;
    const lr = range(st.lengths_by_source), ar = range(st.ages_by_source);
    const fetal = day >= 56;
    const ga = Math.floor(day / 7) + 2, who = fetal ? whoAt(ga) : null;
    const near = E.days.filter((x) => Math.abs(x.day - day) <= 1.5).flatMap((x) => x.quotes).slice(0, 3);
    const risk = E.defects.filter((x) => x.week && x.when.some((q) => q.week === wk || q.week === ga)).slice(0, 8);
    el.querySelector('.e4-day').textContent = `${fmtDay(day)} · week ${wk}${fetal ? ` · ≈ ${ga} weeks of pregnancy` : ''}`;
    el.querySelector('.e4-scale').textContent = fetal
      ? (who ? `Real size ≈ ${who.w} g, head circumference ${who.hc} mm, femur ${who.fl} mm (WHO, 50th percentile, gestational week ${ga})` : 'Fetal period (WHO charts start at gestational week 14)')
      : `Model enlarged. Real length at Carnegie stage ${st.cs}: ${st.size_mm} mm${lr && lr[0] !== lr[1] ? ` (sources: ${lr[0]}–${lr[1]} mm)` : ''}`;
    el.querySelector('.e4-side').innerHTML = `
      <h3>${fetal ? 'Fetal period' : `Carnegie stage ${st.cs}`}</h3>
      <p class="fine muted">${fetal ? `Week ${wk} after fertilisation. After Carnegie stage 23 (about day ${E.stages[22].day}) the embryo is called a fetus.` : `Post-ovulation day ${esc(st.days_said)}${ar && ar[0] !== ar[1] ? ` · other sources: day ${ar[0]}–${ar[1]}` : ''} · size ${st.size_mm} mm`}</p>
      ${fetal ? (who ? `<div class="e4-stats"><span><b>${who.w} g</b>weight (10th–90th: ${who.w10}–${who.w90} g)</span><span><b>${who.hc} mm</b>head circumference</span><span><b>${who.fl} mm</b>femur</span><span><b>${who.hl} mm</b>humerus</span></div>${srcLine(E.who)}` : '<p class="fine">WHO growth charts start at gestational week 14.</p>')
        : `<p class="fine muted">What is present (Flierman et al. 2023, Table 3):</p><ul class="e4-feat">${st.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        ${st.hsapdv ? `<p class="fine muted">HsapDv ${esc(st.hsapdv.id)}:</p><p class="e4-def">${esc(st.hsapdv.def)}</p>` : ''}`}
      ${out?.somites ? `<p class="fine">Somite pairs shown: <b>${out.somites}${out.somites >= 30 ? '+' : ''}</b> (HsapDv counts per stage)</p>` : ''}
      ${near.length ? `<p class="fine muted">Around this day:</p>${near.map(qh).join('')}` : ''}
      ${risk.length ? `<p class="fine muted">Defects whose source places their timing in this week:</p><div class="e4-chips">${risk.map((x) => `<button class="e4-dchip" data-d="${x.id}">${esc(x.n)}</button>`).join('')}</div>` : ''}
      ${hl ? `<p class="fine"><span class="e4-hl">Highlighted region: ${esc(hl)}</span> <button class="e4-clearhl">clear</button></p>` : ''}`;
    el.querySelectorAll('.e4-dchip').forEach((b) => (b.onclick = () => openTab('defects', b.dataset.d)));
    el.querySelector('.e4-clearhl')?.addEventListener('click', () => { hl = null; rebuild(true); });
    el.querySelectorAll('.e4-csb').forEach((b) => b.classList.toggle('on', +b.dataset.cs === st.cs && !fetal));
  }

  // Carnegie stage jump buttons + fetal weeks
  el.querySelector('.e4-cs').innerHTML = E.stages.map((s) => `<button class="e4-csb" data-cs="${s.cs}" data-day="${s.day}" title="Carnegie stage ${s.cs}: day ${esc(s.days_said)}, ${s.size_mm} mm">${s.cs}</button>`).join('') +
    [9, 12, 16, 20, 24, 28, 32, 38].map((w) => `<button class="e4-csb e4-wk" data-day="${(w - 1) * 7}">wk ${w}</button>`).join('');
  el.querySelectorAll('.e4-csb').forEach((b) => (b.onclick = () => setDay(+b.dataset.day + 0.01)));

  const slider = el.querySelector('.e4-slider');
  function setDay(d, fromSlider) { day = Math.max(0, Math.min(MAXDAY, d)); if (!fromSlider) slider.value = Math.round(posFromDay(day) * 1000); rebuild(); }
  slider.oninput = () => { setDay(dayFromPos(slider.value / 1000), true); };
  const play = el.querySelector('.e4-play');
  play.onclick = () => { playing = !playing; play.textContent = playing ? '❚❚' : '▶'; if (playing && day >= MAXDAY - 0.5) setDay(0); };
  el.querySelectorAll('.e4-tog [data-l]').forEach((c) => (c.onchange = () => { c.checked ? model.opts.hidden.delete(c.dataset.l) : model.opts.hidden.add(c.dataset.l); rebuild(true); }));
  el.querySelector('.e4-cut').onchange = (e) => { model.setCut(e.target.checked); rebuild(true); };
  el.querySelector('.e4-mem').onchange = (e) => { model.opts.membranes = e.target.checked; rebuild(true); };
  el.querySelector('.e4-exp').onchange = (e) => { model.opts.explode = e.target.checked ? 1 : 0; rebuild(true); };

  // hover labels
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2();
  cv.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect(); mp.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mp, C);
    const hit = cur ? ray.intersectObject(cur, true).find((h) => h.object.visible && h.object.material.opacity > 0.3 && (!model.opts.cut || h.point.z <= 0.001)) : null;
    if (!hit) { tip.hidden = true; return; }
    const u = hit.object.userData; tip.hidden = false;
    tip.innerHTML = `<b>${esc(u.label)}</b><span class="life-k" style="--c:${LAYER[u.layer].c}">${LAYER[u.layer].n}</span>`;
    tip.style.left = Math.min(r.width - 260, e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px';
  });
  cv.addEventListener('pointerleave', () => (tip.hidden = true));
  cv.tabIndex = 0;
  cv.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); play.click(); } if (e.key === 'ArrowRight') setDay(day + 1); if (e.key === 'ArrowLeft') setDay(day - 1); });

  let tPrev = performance.now();
  (function loop(t) {
    requestAnimationFrame(loop);
    if (!cv.offsetParent) return;
    const dt = Math.min(0.1, (t - tPrev) / 1000); tPrev = t;
    if (playing) { const sp = +el.querySelector('.e4-speed').value; setDay(day + dt * sp * (day < 60 ? 1 : 4)); if (day >= MAXDAY) { playing = false; play.textContent = '▶'; } }
    if (cur) {
      const beatOn = day >= model.D.cs10;
      cur.traverse((o) => {
        if (!o.isMesh) return;
        if (o.userData.beat && beatOn && !RM) o.scale.setScalar(1 + 0.07 * Math.max(0, Math.sin(t / 1000 * Math.PI * 2 * 1.6)));
        if (o.userData.own) o.material.emissiveIntensity = 0.6 + 0.5 * Math.sin(t / 220);
      });
    }
    OC.update(); R.render(S, C);
  })(performance.now());
  setDay(0); setTimeout(() => ac.centre(0), 60);
  return { setDay, highlight(region, d) { hl = region; setDay(d); rebuild(true); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
}

// ---------------- day by day (all 266 days) ----------------
function readLink(src) { const u = E.links?.[src]; return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(src)} ↗</a>` : esc(src); }
function qhl(q) { // quote with a link to read the whole chapter
  if (!q) return '';
  const text = q.q ?? q.quote, sec = q.sec ?? q.section, lic = q.lic ?? q.licence;
  return `<blockquote class="life-q">“${esc(text)}”<cite>${readLink(q.src)}${sec ? ' · ' + esc(sec) : ''} · ${esc(lic)}</cite></blockquote>`;
}
function daysView(el) {
  const csStart = {}; E.stages.forEach((s) => { const d = Math.max(1, Math.round(s.day)); (csStart[d] = csStart[d] || []).push(s); });
  const quoteDays = new Set(E.days.filter((x) => x.quotes.length).map((x) => x.day));
  const weeks = Array.from({ length: 38 }, (_, i) => i + 1);
  el.innerHTML = `<p class="fine">Every day from fertilisation (day 1) to birth (day 266, the end of week 38 after fertilisation). Tap a day: the Carnegie stage or fetal week it falls in, what is present, what is forming that week organ by organ, defects whose source dates them to that week, the real size, and links to read every source in full. A <b>CS</b> badge marks the day a Carnegie stage starts; a dot marks days with a sentence that names that exact day.</p>
    <div class="e4-cal">${weeks.map((w) => `<div class="e4-calrow ${w <= 8 ? 'emb' : ''}"><span class="e4-calw">wk ${w}</span>${Array.from({ length: 7 }, (_, k) => { const d = (w - 1) * 7 + k + 1;
      return `<button class="e4-dcell ${csStart[d] ? 'cs' : ''}" data-d="${d}" title="day ${d}"><b>${d}</b>${csStart[d] ? `<i>CS${csStart[d].map((s) => s.cs).join('/')}</i>` : ''}${quoteDays.has(d) ? '<s></s>' : ''}</button>`; }).join('')}</div>`).join('')}</div>
    <div class="e4-dayd"></div>
    <details class="e4-how"><summary>How sure are these days and sizes? (published sources disagree)</summary>
      <p class="fine">Flierman et al. 2023 compared the age and length given for each Carnegie stage by different references. Their Tables 1 and 2, copied as published (– = not given):</p>
      <div class="e4-tablewrap"><table class="e4-table"><tr><th>CS</th>${E.stage_meta.ages_sources.map((s) => `<th>Age (days)<br><small>${esc(s)}</small></th>`).join('')}${E.stage_meta.lengths_sources.map((s) => `<th>Length (mm)<br><small>${esc(s)}</small></th>`).join('')}</tr>
      ${E.stages.map((s) => `<tr><td>${s.cs}</td>${(s.ages_by_source || []).map((v) => `<td>${v ?? '–'}</td>`).join('')}${(s.lengths_by_source || []).map((v) => `<td>${v ?? '–'}</td>`).join('')}</tr>`).join('')}</table></div>
      ${srcLine(E.stage_meta)}</details>`;
  const det = el.querySelector('.e4-dayd');
  const W = EMB?.weeks || [];
  const blockOf = (w) => W.findIndex((b) => b.a <= w && w <= b.b);
  const ols = (id) => `<a href="https://www.ebi.ac.uk/ols4/ontologies/hsapdv/classes?obo_id=${esc(id)}" target="_blank" rel="noopener noreferrer">HsapDv ${esc(id)} ↗</a>`;
  const show = (d) => {
    const wk = Math.ceil(d / 7), ga = wk + 2, embryonic = d <= 56;
    el.querySelectorAll('.e4-dcell').forEach((b) => b.classList.toggle('on', +b.dataset.d === d));
    const st = stageAt(d), fet = (E.fetal || []).find((f) => f.week === wk) || null, who = !embryonic ? whoAt(ga) : null;
    const dayQ = (E.days[d - 1]?.quotes) || [];
    const bi = blockOf(wk), blk = bi >= 0 ? W[bi] : null;
    const exactQ = blk ? blk.items.filter((q) => q.w === wk) : [];
    const weekQ = exactQ.length >= 2 || !blk ? exactQ : blk.items.slice(0, 12); // fetal weeks: fall back to the whole block
    const wkLabel = exactQ.length >= 2 || !blk ? `this week` : `weeks ${blk.a}–${blk.b}`;
    const basic = weekQ.filter((q) => q.lvl === 'basic').slice(0, 4), deeper = weekQ.filter((q) => q.lvl !== 'basic').slice(0, 8);
    const organs = (EMB?.organs || []).map((o) => ({ o, qs: (o.weeks || []).filter((q) => q.w === wk) })).filter((x) => x.qs.length);
    const atlasEv = (ATLAS?.events || []).filter((e) => e.w0 <= wk && wk <= e.w1 && e.w1 - e.w0 <= 4).slice(0, 6);
    const defs = E.defects.filter((x) => x.when.some((q) => q.week === wk || q.week === ga));
    const srcs = new Set([...dayQ, ...basic, ...deeper, ...organs.flatMap((x) => x.qs), ...atlasEv].map((q) => q.src).filter(Boolean));
    det.innerHTML = `<div class="e4-dhead"><h3>Day ${d}</h3><span class="e4-wk">week ${wk} after fertilisation</span><span class="e4-wk g">≈ ${ga} weeks of pregnancy (from the last period)</span>
        <button class="e4-go" data-day="${d}">Show day ${d} in 4D</button><button class="e4-go" data-prev>‹ day ${Math.max(1, d - 1)}</button><button class="e4-go" data-next>day ${Math.min(266, d + 1)} ›</button></div>
      ${embryonic ? `<div class="e4-dbox"><b>Carnegie stage ${st.cs}</b> · post-ovulation day ${esc(st.days_said)} · ${st.size_mm} mm long
          <ul class="e4-feat">${st.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${st.hsapdv ? `<p class="e4-def">${esc(st.hsapdv.def)} <small>${ols(st.hsapdv.id)}</small></p>` : ''}
          <p class="fine">Stage table: <a href="https://doi.org/10.3390/life13051084" target="_blank" rel="noopener noreferrer">Flierman et al. 2023 ↗</a> (CC BY 4.0)</p></div>`
        : `<div class="e4-dbox"><b>Fetal period, week ${wk}</b>${fet ? `<p class="e4-def">${esc(fet.def)} <small>${ols(fet.id)}</small></p>` : ''}
          ${who ? `<div class="e4-stats"><span><b>${who.w} g</b>weight (10th–90th: ${who.w10}–${who.w90} g)</span><span><b>${who.hc} mm</b>head circumference</span><span><b>${who.fl} mm</b>femur</span><span><b>${who.hl} mm</b>humerus</span></div><p class="fine">WHO Fetal Growth Charts, 50th percentile at gestational week ${ga}: <a href="https://doi.org/10.1371/journal.pmed.1002220" target="_blank" rel="noopener noreferrer">Kiserud et al. 2017 ↗</a> (CC BY 4.0)</p>` : '<p class="fine">The WHO growth charts start at gestational week 14.</p>'}</div>`}
      ${dayQ.length ? `<h4>Sentences that name this day</h4>${dayQ.map(qhl).join('')}` : ''}
      ${basic.length ? `<h4>${wkLabel === 'this week' ? 'This week' : 'Weeks ' + blk.a + '–' + blk.b}, in brief</h4>${basic.map(qhl).join('')}` : ''}
      ${deeper.length ? `<details open><summary>${wkLabel === 'this week' ? 'This week' : 'Weeks ' + blk.a + '–' + blk.b} in depth (${deeper.length})</summary>${deeper.map(qhl).join('')}</details>` : ''}
      ${organs.length ? `<h4>Organs developing in week ${wk}</h4><div class="e4-orgwk">${organs.map(({ o, qs }) => `<details><summary>${esc(o.n)} <small>${esc(o.sys)}</small></summary>${qs.slice(0, 3).map(qhl).join('')}</details>`).join('')}</div>` : ''}
      ${atlasEv.length ? `<details><summary>More dated sentences for this week (${atlasEv.length})</summary>${atlasEv.map((e) => qhl({ q: e.quote, src: e.src, sec: e.section, lic: e.licence })).join('')}</details>` : ''}
      ${defs.length ? `<h4>Defects whose source dates them to this week</h4><div class="e4-chips">${defs.map((x) => `<button class="e4-dchip" data-dd="${x.id}">${esc(x.n)}</button>`).join('')}</div>` : ''}
      ${!dayQ.length && !weekQ.length && !organs.length && !atlasEv.length ? '<p class="fine muted">No sentence in the library is dated to this exact week; the stage information above applies.</p>' : ''}
      <h4>Read more</h4><div class="e4-reads">${blk ? `<button class="e4-go" data-weekpanel="${bi}">Embryology, week by week: ${esc(blk.title)} (weeks ${blk.a}${blk.b !== blk.a ? '–' + blk.b : ''})</button>` : ''}
        <button class="e4-go" data-atlas="${wk}">Embryology atlas: week ${wk}</button>
        ${[...srcs].filter((s) => E.links?.[s]).map((s) => `<a class="e4-read" href="${esc(E.links[s])}" target="_blank" rel="noopener noreferrer">${esc(s)} ↗</a>`).join('')}</div>`;
    det.querySelector('[data-day]').onclick = () => { openTab('4d'); view4d?.setDay(d); };
    det.querySelector('[data-prev]').onclick = () => show(Math.max(1, d - 1));
    det.querySelector('[data-next]').onclick = () => show(Math.min(266, d + 1));
    det.querySelectorAll('[data-dd]').forEach((b) => (b.onclick = () => openTab('defects', b.dataset.dd)));
    det.querySelector('[data-weekpanel]')?.addEventListener('click', (e) => { const w = window.__embryoWeeks; document.querySelector('#life-embryo')?.scrollIntoView({ behavior: 'smooth' }); w?.tab('wk'); setTimeout(() => document.querySelector(`#life-embryo .em-wk[data-i="${e.target.dataset.weekpanel}"]`)?.click(), 120); });
    det.querySelector('[data-atlas]').onclick = () => { if (window.__embryo?.go) window.__embryo.go('week', wk); else document.querySelector('#life-atlas')?.scrollIntoView({ behavior: 'smooth' }); };
  };
  el.querySelectorAll('.e4-dcell').forEach((b) => (b.onclick = () => show(+b.dataset.d)));
  show(1);
  return { show };
}

// ---------------- pyramid ----------------
const KIDS = { zygote: ['morula'], morula: ['icm', 'troph'], icm: ['epiblast', 'hypoblast'], troph: ['cyto', 'syncytio'], epiblast: ['ecto', 'meso', 'endo'], hypoblast: ['extra'], cyto: ['extra'], syncytio: ['extra'],
  ecto: ['surface', 'neural', 'crest'], meso: ['axial', 'paraxial', 'intermediate', 'lateral'], endo: ['endoderm'], extra: ['extra'] };
const GERM_OF = { ecto: 'ectoderm', meso: 'mesoderm', endo: 'endoderm', crest: 'neural crest' };
function pyramidView(el) {
  const T = E.pyramid, W = 1000, rowH = 92;
  const H = T.length * rowH + 30;
  const pos = {};
  T.forEach((tier, i) => {
    const n = tier.nodes.length, span = n > 6 ? W - 170 : Math.min(W - 170, 120 + i * 140), x0 = 150 + (W - 150 - span) / 2;
    tier.nodes.forEach((nd, j) => { pos[tier.t + ':' + nd.k] = { x: n === 1 ? x0 + span / 2 : x0 + (j / (n - 1)) * span, y: 30 + i * rowH, nd, tier: i }; });
  });
  const find = (k, tier) => pos[T[tier].t + ':' + k];
  let lines = '';
  T.forEach((tier, i) => {
    if (i === T.length - 1) return;
    tier.nodes.forEach((nd) => {
      const a = find(nd.k, i);
      const kids = i === T.length - 2 ? T[i + 1].nodes.filter((o) => (o.from || []).includes(nd.k)).map((o) => o.k) : (KIDS[nd.k] || []);
      kids.forEach((k) => { const b = find(k, i + 1); if (b) lines += `<path class="e4-pl" d="M${a.x} ${a.y + 14} C${a.x} ${a.y + 50} ${b.x} ${b.y - 50} ${b.x} ${b.y - 14}" stroke="${nd.c || GERM[E.layers[nd.k]?.germ] || '#7f97b5'}"/>`; });
    });
  });
  const nodes = Object.values(pos).map(({ x, y, nd, tier }) => {
    const c = nd.c || GERM[E.layers[nd.k]?.germ] || (nd.from ? GERM[E.layers[nd.from[0]]?.germ] : '#7f97b5');
    const small = tier === T.length - 1;
    const crowd = T[tier].nodes.length > 6, idx = T[tier].nodes.indexOf(nd);
    const lab = small ? `<text class="e4-pt sm" transform="rotate(55) translate(12 4)">${esc(nd.n)}</text>`
      : crowd ? `<text class="e4-pt cr" y="${idx % 2 ? 30 : -17}" text-anchor="middle">${esc(nd.n.replace(/ \(.*\)$/, ''))}</text>` : `<text class="e4-pt" y="-17" text-anchor="middle">${esc(nd.n)}</text>`;
    return `<g class="e4-pn" data-k="${nd.k}" data-t="${tier}" transform="translate(${x} ${y})" tabindex="0"><title>${esc(nd.n)}</title><circle r="${small ? 7 : 12}" fill="${c}"/>${lab}</g>`;
  }).join('');
  const tiers = T.map((t, i) => `<text class="e4-tt" x="6" y="${34 + i * rowH}">${esc(t.t)}</text><text class="e4-td" x="6" y="${50 + i * rowH}">CS${t.cs} · day ${t.day}</text>`).join('');
  el.innerHTML = `<p class="fine">The developmental pyramid: one cell at the top, widening layer by layer to every organ. Each row starts at the Carnegie stage shown on the left (day from Flierman et al. 2023). Lines show what gives rise to what; tap any node for its sources, the organs it builds, the cell types descended from it (Cell Ontology) and the signals it exchanges with neighbouring layers.</p>
    <div class="e4-pyrwrap"> <svg class="e4-pyr" viewBox="0 0 ${W} ${H + 170}" role="img" aria-label="Developmental pyramid">${tiers}${lines}${nodes}</svg></div>
    <div class="e4-pdet"></div>
    <h3>Layer talks to layer (induction)</h3><p class="fine">Development is driven by one tissue signalling to its neighbour. Sentences that name an induction between layers:</p>
    <div class="e4-ind">${E.inductions.map((q) => `<div class="ext-card">${q.layers.map((l) => `<span class="life-k" style="--c:${GERM[l] || GERM[E.layers[l]?.germ] || '#7f97b5'}">${esc(E.layers[l]?.n || { ecto: 'ectoderm', meso: 'mesoderm', apical: 'AER' }[l] || l)}</span>`).join(' ')}${qh(q)}</div>`).join('')}</div>`;
  const det = el.querySelector('.e4-pdet');
  const show = (k, tier) => {
    el.querySelectorAll('.e4-pn').forEach((g) => g.classList.toggle('on', g.dataset.k === k && +g.dataset.t === tier));
    const nd = T[tier].nodes.find((n) => n.k === k);
    let html = `<h3>${esc(nd.n)}</h3><p class="fine muted">${esc(T[tier].t)} · from Carnegie stage ${T[tier].cs} (day ${T[tier].day})</p>`;
    const germ = GERM_OF[k];
    if (germ && E.germ_cells[germ]) {
      const g = E.germ_cells[germ];
      html += `<p>Cell Ontology lists <b>${g.n}</b> human cell types descended from the ${esc(g.root_name)} (develops-into and sub-type links). It develops directly into: ${g.direct.map((c) => `<span class="life-k" style="--c:${GERM[germ]}">${esc(c.n)}</span>`).join(' ') || '—'}</p>
        <details><summary>First ${g.sample.length} descendants, nearest first</summary><p class="fine">${g.sample.map((c) => esc(c.n)).join(' · ')}</p></details>`;
    }
    const L = EMB?.layers?.[k];
    if (L) html += L.quotes.map((q) => qh({ q: q.q, src: q.src, sec: q.sec, lic: q.lic })).join('');
    const organs = (T[T.length - 1].nodes).filter((o) => (o.from || []).includes(k));
    if (organs.length) html += `<p class="fine muted">Builds:</p><div class="e4-chips">${organs.map((o) => `<span class="life-k" style="--c:${GERM[E.layers[k]?.germ]}">${esc(o.n)}</span>`).join('')}</div>`;
    if (nd.from) {
      html += `<p class="fine muted">Comes from:</p><div class="e4-chips">${nd.from.map((f) => `<span class="life-k" style="--c:${GERM[E.layers[f]?.germ]}">${esc(E.layers[f]?.n)}</span>`).join('')}</div>`;
      const org = EMB?.organs?.find((o) => o.id === k);
      if (org?.intro?.length) html += qh(org.intro[0]);
      const defs = E.defects.filter((x) => nd.from.includes(x.layer) && x.region && org && x.group.toLowerCase().includes((org.sys || '').toLowerCase().split(' ')[0]));
      if (defs.length) html += `<p class="fine muted">Defects in this area:</p><div class="e4-chips">${defs.map((x) => `<button class="e4-dchip" data-d="${x.id}">${esc(x.n)}</button>`).join('')}</div>`;
    }
    const ind = E.inductions.filter((q) => q.layers.includes(k) || (germ && q.layers.includes(k.slice(0, 4))));
    if (ind.length) html += `<p class="fine muted">Signals with neighbouring layers:</p>${ind.slice(0, 4).map(qh).join('')}`;
    det.innerHTML = html;
    det.querySelectorAll('.e4-dchip').forEach((b) => (b.onclick = () => openTab('defects', b.dataset.d)));
  };
  el.querySelectorAll('.e4-pn').forEach((g) => { g.onclick = () => show(g.dataset.k, +g.dataset.t); g.onkeydown = (e) => { if (e.key === 'Enter') show(g.dataset.k, +g.dataset.t); }; });
  show('epiblast', 3);
}

// ---------------- limbs ----------------
function limbSvg(cs) { // 2D schematic of the hand at each limb stage (same rules as the 4D model)
  const plate = cs >= 15, rays = cs >= 17, notch = cs >= 18, sep = cs >= 20 ? Math.min(1, (cs - 19) / 3) : 0, len = Math.min(1, (cs - 11) / 12);
  const arm = 20 + len * 60, bend = cs >= 20 ? 0.5 : 0;
  let s = `<svg viewBox="0 0 120 160" class="e4-limb"><g transform="translate(60 150)">`;
  if (!plate) s += `<ellipse cx="0" cy="${-arm / 2}" rx="${12 + len * 4}" ry="${arm / 2 + 6}" fill="#7dcfff"/><path d="M${-10} ${-arm - 2} Q0 ${-arm - 14} 10 ${-arm - 2}" stroke="#c3a6ff" stroke-width="4" fill="none"/>`;
  else {
    s += `<rect x="-9" y="${-arm * 0.55}" width="18" height="${arm * 0.55}" rx="8" fill="#7dcfff"/>`;
    s += `<g transform="translate(0 ${-arm * 0.55}) rotate(${-bend * 40})"><rect x="-8" y="${-arm * 0.45}" width="16" height="${arm * 0.45}" rx="7" fill="#7dcfff"/>`;
    s += `<g transform="translate(0 ${-arm * 0.45})"><ellipse cx="0" cy="-14" rx="${rays ? 22 : 20}" ry="16" fill="#8fd3ff" opacity="${1 - sep * 0.6}"/>`;
    if (rays) for (let f = 0; f < 5; f++) { const a = (f - 2) * (0.32 + sep * 0.1), L = 12 + sep * 14; s += `<rect x="-3" y="${-L - 16}" width="6" height="${L}" rx="3" fill="${notch ? '#a9e1ff' : '#9bd7fb'}" transform="rotate(${a * 57} 0 -10)"/>`; }
    s += `</g></g>`;
  }
  return s + `</g></svg>`;
}
function limbsView(el) {
  const L = E.limb;
  const lc = (v) => v.toFixed(1);
  const sp = L.speed, maxF = Math.max(...sp.map((r) => r.femur_mm));
  const X = (ga) => 40 + ((ga - 14) / 26) * 520, Y = (v) => 210 - (v / (maxF * 1.05)) * 190;
  const band = (k) => { const rows = E.who[k].rows; return `<path d="M${rows.map((r) => `${X(r[0])} ${Y(r[3])}`).join(' L')} L${rows.slice().reverse().map((r) => `${X(r[0])} ${Y(r[7])}`).join(' L')}Z" class="e4-band ${k}"/>`; };
  const line = (k) => `<polyline class="e4-line ${k}" points="${E.who[k].rows.map((r) => `${X(r[0])},${Y(r[5])}`).join(' ')}"/>`;
  const gain = sp.filter((r) => r.femur_gain != null);
  const maxG = Math.max(...gain.map((r) => Math.max(r.femur_gain, r.humerus_gain)));
  el.innerHTML = `<p class="fine">How an arm and a leg grow: a bud of lateral plate mesoderm under a ridge of ectoderm (the AER), a paddle, digital rays, then fingers freed by programmed cell death. The stage features are copied from the Carnegie table (Flierman et al. 2023; HsapDv); the drawings are schematic.</p>
    <div class="e4-limbrow">${L.timeline.map((t) => `<div class="e4-limbcard"><div class="e4-limbpic">${limbSvg(t.cs)}</div><b>CS${t.cs} · day ${t.day} · ${t.size_mm} mm</b>
      <ul>${t.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${t.hsapdv ? `<p class="e4-def">${esc(t.hsapdv)}</p>` : ''}<button class="e4-go" data-day="${t.day}">Show in 4D</button></div>`).join('')}</div>
    <h3>The signals that shape a limb</h3><div class="ext-grid">${L.quotes.map((q) => `<div class="ext-card"><b>${esc(q.topic)}</b>${qh(q)}</div>`).join('')}</div>
    <h3>How fast the limb bones grow (weeks 14–40 of pregnancy)</h3>
    <div class="e4-charts"><figure><svg viewBox="0 0 580 240" class="e4-chart">${band('femur')}${band('humerus')}${line('femur')}${line('humerus')}
      ${[14, 20, 25, 30, 35, 40].map((g) => `<text x="${X(g)}" y="232" class="e4-ax" text-anchor="middle">${g}</text>`).join('')}${[0, 20, 40, 60, 80].map((v) => `<text x="30" y="${Y(v) + 4}" class="e4-ax" text-anchor="end">${v}</text><line x1="38" x2="560" y1="${Y(v)}" y2="${Y(v)}" class="e4-grid"/>`).join('')}
      <text x="560" y="${Y(sp[sp.length - 1].femur_mm) - 6}" class="e4-lab femur" text-anchor="end">femur</text><text x="560" y="${Y(sp[sp.length - 1].humerus_mm) + 14}" class="e4-lab humerus" text-anchor="end">humerus</text></svg>
      <figcaption>Length in mm (line: 50th percentile; band: 10th–90th) by gestational week. ${esc(E.who.age_note)}</figcaption></figure>
      <figure><svg viewBox="0 0 580 240" class="e4-chart">${gain.map((r) => `<rect x="${X(r.ga) - 7}" y="${210 - (r.femur_gain / maxG) * 180}" width="7" height="${(r.femur_gain / maxG) * 180}" class="e4-bar femur"><title>week ${r.ga}: femur +${lc(r.femur_gain)} mm</title></rect><rect x="${X(r.ga)}" y="${210 - (r.humerus_gain / maxG) * 180}" width="7" height="${(r.humerus_gain / maxG) * 180}" class="e4-bar humerus"><title>week ${r.ga}: humerus +${lc(r.humerus_gain)} mm</title></rect>`).join('')}
      ${[15, 20, 25, 30, 35, 40].map((g) => `<text x="${X(g)}" y="232" class="e4-ax" text-anchor="middle">${g}</text>`).join('')}<text x="40" y="20" class="e4-ax">mm gained per week (max ${maxG})</text></svg>
      <figcaption>Growth speed: the difference between one week's 50th-percentile length and the week before (computed from the WHO table). Bone growth is fastest in mid-pregnancy and slows towards term.</figcaption></figure></div>${srcLine(E.who)}
    <h3>Limb defects</h3><div class="e4-chips">${E.defects.filter((x) => x.region === 'limb').map((x) => `<button class="e4-dchip" data-d="${x.id}">${esc(x.n)}</button>`).join('')}</div>
    <h3>Limb development on film</h3><div class="life-vgrid">${mediaOf('limb').map(videoHtml).join('') || '<p class="fine muted">No clips.</p>'}</div>
    <div class="e4-imgs">${mediaOf('limb', 'images').map(imageHtml).join('')}</div>`;
  el.querySelectorAll('.e4-go').forEach((b) => (b.onclick = () => { openTab('4d'); view4d?.setDay(+b.dataset.day + 0.01); }));
  el.querySelectorAll('.e4-dchip').forEach((b) => (b.onclick = () => openTab('defects', b.dataset.d)));
  wireReveal(el);
}

// ---------------- defects ----------------
function defectsView(el, focus) {
  const groups = [...new Set(E.defects.map((x) => x.group))];
  const X = (w) => 30 + ((w - 1) / 39) * 900;
  const timed = E.defects.filter((x) => x.week);
  const lane = {}; groups.forEach((g, i) => (lane[g] = i));
  const tl = `<svg viewBox="0 0 960 ${40 + groups.length * 26}" class="e4-dtl">
    <rect x="${X(1)}" y="0" width="${X(8) - X(1)}" height="${20 + groups.length * 26}" class="e4-embp"/><text x="${X(1) + 4}" y="12" class="e4-ax">embryonic period (weeks 1–8): most organs form</text>
    ${groups.map((g, i) => `<text x="${X(40)}" y="${30 + i * 26}" class="e4-ax" text-anchor="end">${esc(g)}</text>`).join('')}
    ${[1, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40].map((w) => `<text x="${X(w)}" y="${34 + groups.length * 26}" class="e4-ax" text-anchor="middle">${w}</text>`).join('')}
    ${timed.map((x, i) => `<g class="e4-ddot" data-d="${x.id}"><circle cx="${X(x.week)}" cy="${26 + lane[x.group] * 26 + ((i % 3) - 1) * 5}" r="6"/><title>${esc(x.n)} — week ${x.week} as stated in the source</title></g>`).join('')}</svg>`;
  el.innerHTML = `<p class="fine">${E.defects.length} birth defects and outside exposures. For each: what it is, <b>how</b> it happens in development, <b>when</b> (the week as the source states it), <b>how common</b> and known <b>risk factors</b> — every line quoted from its chapter. Sources mix gestational weeks (from the last period) and weeks after fertilisation; read the quote for which one. Where a chapter has no matching sentence the slot says so. Education only — not medical advice.</p>
    <div class="e4-dtlwrap">${tl}</div>
    <div class="e4-chips e4-dgroups"><button class="on" data-g="">All</button>${groups.map((g) => `<button data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    <div class="e4-dlist"></div>
    <h3>Seen on ultrasound and in research models</h3><div class="life-vgrid">${mediaOf('defect').map(videoHtml).join('')}</div>`;
  const list = el.querySelector('.e4-dlist');
  const slot = (t, arr, empty) => `<p class="fine muted">${t}</p>${arr.length ? arr.map((q) => (q.week ? `<span class="e4-wk">week ${q.week} as stated</span>` : '') + qh(q)).join('') : `<p class="fine e4-none">${empty}</p>`}`;
  const card = (x) => `<article class="e4-dcard" id="e4d-${x.id}"><header><h3>${esc(x.n)}</h3>
      <span class="life-k" style="--c:${GERM[E.layers[x.layer]?.germ] || '#7f97b5'}">${x.layer ? esc(E.layers[x.layer].n) : 'not one germ layer'}</span>
      ${x.week ? `<span class="e4-wk">week ${x.week}</span>` : ''}<button class="e4-go" data-r="${x.region}" data-w="${x.week || ''}">Show the ${x.region === 'whole' ? 'embryo' : x.region} in 4D</button></header>
      ${x.define.map(qh).join('')}
      <div class="e4-dgrid"><div>${slot('How it happens', x.how, 'No mechanism sentence found in this chapter.')}</div><div>${slot('When', x.when, 'No timing sentence found in this chapter.')}</div>
      <div>${slot('How common', x.common, 'No frequency sentence found.')}</div><div>${slot('Risk factors and prevention', x.risk, 'No risk-factor sentence found.')}</div></div>
      <p class="fine">Chapter${x.chapters.length > 1 ? 's' : ''}: ${x.chapters.map(esc).join(', ')}</p></article>`;
  const render = (g) => {
    list.innerHTML = E.defects.filter((x) => !g || x.group === g).map(card).join('');
    list.querySelectorAll('.e4-go').forEach((b) => (b.onclick = () => { openTab('4d'); const w = +b.dataset.w || 5; view4d?.highlight(b.dataset.r, Math.min(MAXDAY, Math.max(20, w * 7 - 3))); }));
  };
  el.querySelectorAll('.e4-dgroups button').forEach((b) => (b.onclick = () => { el.querySelectorAll('.e4-dgroups button').forEach((x) => x.classList.toggle('on', x === b)); render(b.dataset.g); }));
  el.querySelectorAll('.e4-ddot').forEach((d) => (d.onclick = () => go(d.dataset.d)));
  const go = (id) => { const x = E.defects.find((d) => d.id === id); if (!x) return; el.querySelectorAll('.e4-dgroups button').forEach((b) => b.classList.toggle('on', b.dataset.g === x.group)); render(x.group); const c = list.querySelector('#e4d-' + id); c?.classList.add('flash'); c?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  render('');
  if (focus) setTimeout(() => go(focus), 50);
  return { go };
}

// ---------------- growth ----------------
function growthView(el) {
  const st = E.stages, maxD = 60;
  const X = (d) => 50 + (d / maxD) * 500, Y = (mm) => 210 - (Math.log10(mm / 0.1) / Math.log10(400)) * 190;
  const bandPts = st.map((s) => [s.day, range(s.lengths_by_source) || [s.size_mm, s.size_mm]]);
  const csChart = `<svg viewBox="0 0 580 250" class="e4-chart">
    <path class="e4-band femur" d="M${bandPts.map(([d, r]) => `${X(d)} ${Y(r[0])}`).join(' L')} L${bandPts.slice().reverse().map(([d, r]) => `${X(d)} ${Y(r[1])}`).join(' L')}Z"/>
    <polyline class="e4-line femur" points="${st.map((s) => `${X(s.day)},${Y(s.size_mm)}`).join(' ')}"/>
    ${st.map((s) => `<circle cx="${X(s.day)}" cy="${Y(s.size_mm)}" r="3.5" class="e4-pt2"><title>CS${s.cs}: day ${s.days_said}, ${s.size_mm} mm</title></circle>`).join('')}
    ${[0.1, 1, 10, 30].map((v) => `<line x1="48" x2="560" y1="${Y(v)}" y2="${Y(v)}" class="e4-grid"/><text x="44" y="${Y(v) + 4}" class="e4-ax" text-anchor="end">${v} mm</text>`).join('')}
    ${[0, 10, 20, 30, 40, 50, 60].map((d) => `<text x="${X(d)}" y="236" class="e4-ax" text-anchor="middle">day ${d}</text>`).join('')}</svg>`;
  const W = E.who.weight.rows, Xg = (g) => 50 + ((g - 14) / 26) * 500, maxW = W[W.length - 1][9];
  const Yw = (v) => 210 - (v / maxW) * 190;
  const wChart = `<svg viewBox="0 0 580 250" class="e4-chart"><path class="e4-band humerus" d="M${W.map((r) => `${Xg(r[0])} ${Yw(r[3])}`).join(' L')} L${W.slice().reverse().map((r) => `${Xg(r[0])} ${Yw(r[7])}`).join(' L')}Z"/>
    <polyline class="e4-line humerus" points="${W.map((r) => `${Xg(r[0])},${Yw(r[5])}`).join(' ')}"/>
    ${[0, 1000, 2000, 3000, 4000].map((v) => `<line x1="48" x2="560" y1="${Yw(v)}" y2="${Yw(v)}" class="e4-grid"/><text x="44" y="${Yw(v) + 4}" class="e4-ax" text-anchor="end">${v} g</text>`).join('')}
    ${[14, 20, 25, 30, 35, 40].map((g) => `<text x="${Xg(g)}" y="236" class="e4-ax" text-anchor="middle">wk ${g}</text>`).join('')}</svg>`;
  const gain = W.slice(1).map((r, i) => [r[0], r[5] - W[i][5]]), maxG = Math.max(...gain.map((g) => g[1]));
  const gChart = `<svg viewBox="0 0 580 250" class="e4-chart">${gain.map(([g, v]) => `<rect x="${Xg(g) - 7}" y="${210 - (v / maxG) * 180}" width="14" height="${(v / maxG) * 180}" class="e4-bar humerus"><title>week ${g}: +${v} g</title></rect>`).join('')}
    ${[15, 20, 25, 30, 35, 40].map((g) => `<text x="${Xg(g)}" y="236" class="e4-ax" text-anchor="middle">wk ${g}</text>`).join('')}<text x="50" y="18" class="e4-ax">grams gained per week (max ${maxG} g)</text></svg>`;
  const H = E.heart;
  el.innerHTML = `<h3>Embryo length, days 1–60</h3><figure>${csChart}<figcaption>Size at each Carnegie stage (line; logarithmic scale), with the spread between published references (band). From 0.125 mm on day 1 to ${st[22].size_mm} mm at stage 23 — about ${Math.round(st[22].size_mm / st[0].size_mm)} times longer in 8 weeks.</figcaption></figure>${srcLine(E.stage_meta)}
    <div class="e4-charts"><figure><h3>Estimated fetal weight</h3>${wChart}<figcaption>50th percentile (line) and 10th–90th percentile (band) by gestational week.</figcaption></figure>
    <figure><h3>How fast weight is gained</h3>${gChart}<figcaption>Difference between consecutive weeks' 50th percentiles (computed from the WHO table).</figcaption></figure></div>
    <p class="fine">${esc(E.who.age_note)}</p>${srcLine(E.who)}
    <details><summary>WHO table: weight, head circumference, femur and humerus (50th percentile)</summary><div class="e4-tablewrap"><table class="e4-table"><tr><th>Gestational week</th><th>Weight (g)</th><th>Head circ. (mm)</th><th>Femur (mm)</th><th>Humerus (mm)</th></tr>
      ${W.map((r, i) => `<tr><td>${r[0]}</td><td>${r[5]}</td><td>${E.who.head.rows[i][5]}</td><td>${E.who.femur.rows[i][5]}</td><td>${E.who.humerus.rows[i][5]}</td></tr>`).join('')}</table></div></details>
    <h3>When does the heart start beating?</h3><p class="fine">${esc(H.caption)}</p>
    <div class="e4-tablewrap"><table class="e4-table"><tr><th>Days after fertilisation</th><th>Gestational age (days)</th><th>Greatest length (mm)</th><th>Heart rate (bpm)</th><th>Reference in the review</th></tr>
      ${H.rows.map((r) => `<tr><td>${esc(r.pf_days)}</td><td>${esc(r.ga_days)}</td><td>${esc(r.length_mm)}</td><td>${esc(r.bpm)}</td><td>${esc(r.ref)}</td></tr>`).join('')}</table></div>${srcLine(H)}`;
}

// ---------------- media ----------------
const GROUP_T = { early: 'First days: cleavage and the first cell decisions', axis: 'Body plan: left-right, somites', neural: 'Neural tube and neural crest', heart: 'Heart: first beat and looping', organs: 'Organs: lungs, kidneys, vessels', limb: 'Limbs and bones', fetal: 'The fetus on ultrasound', defect: 'Defects (ultrasound and research models)' };
const IMG_T = { stage: 'Carnegie stages and early human embryos', early: 'Fertilisation, cleavage, blastocyst, implantation', layers: 'Germ layers, embryonic disc, folding', neural: 'Brain and nervous system', heart: 'Heart and vessels',
  face: 'Face, pharyngeal arches, eye and ear', gut: 'Gut, liver and yolk sac', uro: 'Kidneys and genitals', limb: 'Limbs', membranes: 'Placenta and membranes', fetus: 'The fetus', specimen: 'Real specimens by week', atlas: 'Atlas plates and other drawings' };
function mediaView(el) {
  const vids = MEDIA?.videos || [], imgs = MEDIA?.images || [];
  el.innerHTML = `<p class="fine">${vids.length} clips and ${imgs.length} images, each checked on its Wikimedia Commons page to be public domain, CC0, CC BY or CC BY-SA (checked ${esc(MEDIA?.checked || '')}). Many clips show mouse, chick, zebrafish or frog embryos or computer models — standard research footage for a process, not a human pregnancy; the caption says which. Real human specimen photos are hidden until you tap them.</p>
    ${Object.entries(GROUP_T).map(([g, t]) => { const v = vids.filter((x) => x.group === g); return v.length ? `<h3>${esc(t)}</h3><div class="life-vgrid">${v.map(videoHtml).join('')}</div>` : ''; }).join('')}
    <h3>Images</h3>${Object.entries(IMG_T).map(([g, t]) => { const v = imgs.filter((x) => x.group === g); return v.length ? `<details ${g === 'stage' || g === 'early' ? 'open' : ''}><summary><b>${esc(t)}</b> <small>${v.length} images${v.some((x) => x.sensitive) ? ' · real specimen photos blurred until tapped' : ''}</small></summary><div class="e4-imgs">${v.map(imageHtml).join('')}</div></details>` : ''; }).join('')}`;
  wireReveal(el);
}

// ---------------- mount ----------------
const TABS = [['4d', '🧬 4D embryo'], ['days', '📅 Day by day'], ['pyramid', '🔺 Layer pyramid'], ['limbs', '🖐 Limbs'], ['defects', '⚠ Defects'], ['growth', '📈 Growth'], ['media', '🎬 Videos & images']];
let openTab = () => {};
export async function embryo4d(host) {
  if (!host) return;
  const [e, m, emb, at] = await Promise.all([
    fetch('/meridian-4D/rt/life/embryo4d.json').then((r) => r.json()),
    fetch('/meridian-4D/rt/life/e4/media.json').then((r) => r.json()).catch(() => null),
    fetch('/meridian-4D/rt/life/embryo.json').then((r) => r.json()).catch(() => null),
    fetch('/meridian-4D/rt/life/embryo_atlas.json').then((r) => r.json()).catch(() => null),
  ]);
  E = e; MEDIA = m; EMB = emb; ATLAS = at;
  host.innerHTML = `<div class="e4-tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-t="${k}">${t}</button>`).join('')}</div>${TABS.map(([k]) => `<div class="e4-pane" data-p="${k}" hidden></div>`).join('')}`;
  const built = {};
  let defectsApi = null, daysApi = null;
  openTab = (k, focus) => {
    host.querySelectorAll('.e4-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === k));
    host.querySelectorAll('.e4-pane').forEach((p) => (p.hidden = p.dataset.p !== k));
    const pane = host.querySelector(`.e4-pane[data-p="${k}"]`);
    if (!built[k]) {
      built[k] = true;
      if (k === '4d') view4d = fourD(pane);
      if (k === 'days') daysApi = daysView(pane);
      if (k === 'pyramid') pyramidView(pane);
      if (k === 'limbs') limbsView(pane);
      if (k === 'defects') defectsApi = defectsView(pane, focus);
      if (k === 'growth') growthView(pane);
      if (k === 'media') mediaView(pane);
    } else if (k === 'defects' && focus) defectsApi?.go(focus);
    if (k === 'days' && focus) daysApi?.show(+focus);
    if (k !== '4d') pane.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  host.querySelectorAll('.e4-tabs button').forEach((b) => (b.onclick = () => openTab(b.dataset.t)));
  openTab('4d');
  window.__e4 = { E, get view() { return view4d; }, openTab };
}
