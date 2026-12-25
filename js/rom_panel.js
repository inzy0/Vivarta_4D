// ROM tracker panel: pick a joint, a plane and a movement (or several), see every plane of that joint live, and get
// the range of motion as peak, held end range and automatic trials, with the reasons a reading is not counted.
// Used by the Live mirror (camera) and Motion Lab (js/lab_rom.js). Maths and checks: js/rom_tracker.js.

import { MOVES, JOINTS, PLANES, NOT_MEASURED, RomEngine, RomSettings, runSelfTest } from './rom_tracker.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SIDE = { l: 'Left', r: 'Right' };
const f1 = (x, u = '°') => (Number.isFinite(x) ? `${x > 0 ? '+' : ''}${x.toFixed(1)}${u === '°' ? '°' : ' cm'}` : '—');
// a segment far out of the movement's plane has no angle in that plane: show 'off plane', never a number
export const offPlane = (t) => Number.isFinite(t?.oop) && t.oop > (RomSettings.tol ?? t.m.tol);
const OFF = '<span class="rom-low" title="The segment is out of this movement&rsquo;s plane: no valid angle in it">off plane</span>';
const fa = (x, u = '°') => (Number.isFinite(x) ? `${Math.abs(x).toFixed(1)}${u === '°' ? '°' : ' cm'}` : '—');
let NORMS = null;
const normsReady = fetch('/Vivarta_4D/rt/biomech/rom_norms.json').then((r) => (r.ok ? r.json() : null)).then((d) => { NORMS = d?.norms || {}; }).catch(() => { NORMS = {}; });
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

export class RomPanel {
  constructor(host, engine, opt = {}) {
    this.host = host; this.E = engine; this.opt = opt; this.key = `rom-ui-${opt.source || 'x'}`;
    const st = load(this.key, {});
    this.joint = st.joint || 'shoulder'; this.side = st.side || 'r'; this.plane = st.plane || 'all';
    this.focus = st.focus || 'sh_flex_r'; this.tracked = new Set(st.tracked || []); this.overlay = st.overlay ?? true;
    this.lastUi = 0; this.msg = '';
    this.build(); normsReady.then(() => this.render(true));
  }
  persist() { save(this.key, { joint: this.joint, side: this.side, plane: this.plane, focus: this.focus, tracked: [...this.tracked], overlay: this.overlay }); }
  build() {
    const h = this.host;
    h.classList.add('rom-card');
    h.innerHTML = `
      <div class="card-h"><h2>ROM tracker · every joint, every plane</h2>
        <span><button class="ghost-btn" data-act="neutral" title="Stand in anatomical position: arms by the sides, palms forward, facing the camera">Set neutral</button>
        <button class="ghost-btn" data-act="test">Self-test</button></span></div>
      <p class="fine rom-msg" data-el="msg"></p>
      <div class="rom-pick">
        <label>Joint <select data-el="joint">${JOINTS.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')}</select></label>
        <span class="rom-seg" data-el="side">${['l', 'r', 'both'].map((s) => `<button data-side="${s}">${s === 'both' ? 'Both' : SIDE[s]}</button>`).join('')}</span>
      </div>
      <div class="rom-planes" data-el="planes">${['all', ...Object.keys(PLANES)].map((p) => `<button data-plane="${p}" ${p !== 'all' ? `style="--pc:${PLANES[p].colour}"` : ''}>${p === 'all' ? 'All planes' : `${PLANES[p].name} <small>· ${PLANES[p].axis}</small>`}</button>`).join('')}</div>
      <div class="rom-tablewrap"><table class="rom-moves"><thead><tr><th title="Track this movement">Track</th><th>Movement</th><th>Plane</th><th>Now</th><th>Peak + / −</th><th>Held + / −</th><th></th></tr></thead><tbody data-el="rows"></tbody></table></div>
      <div class="rom-focus" data-el="focus"></div>
      <details class="rom-trackedbox" open><summary><b>Tracked movements</b> <small data-el="tcount"></small></summary>
        <div class="rom-tablewrap"><table class="rom-tracked"><thead><tr><th>Movement</th><th>Now</th><th>Peak + / −</th><th>Held + / −</th><th>Trials</th><th>Status</th></tr></thead><tbody data-el="trows"></tbody></table></div>
        <p class="btnrow"><button class="ghost-btn" data-act="csv">Download CSV</button><button class="ghost-btn" data-act="untrack">Clear list</button><button class="ghost-btn" data-act="resetall">Reset all ranges</button><button class="ghost-btn" data-act="clearzero">Clear all zeros</button></p>
      </details>
      <div class="rom-settings">
        <label>Plane tolerance <select data-el="tol"><option value="">per movement</option><option>10</option><option>15</option><option>20</option><option>30</option></select></label>
        <label>Hold to count <select data-el="hold"><option value="0.4">0.4 s</option><option value="0.6">0.6 s</option><option value="1">1.0 s</option><option value="2">2.0 s</option></select></label>
        <label><input type="checkbox" data-el="strict"> Strict: compensated frames don't count</label>
        <label><input type="checkbox" data-el="overlay"> Show on ${this.opt.source === 'lab' ? 'the twin' : 'the video'}</label>
      </div>
      <div data-el="test"></div>
      <p class="fine">Each movement is the angle of a segment inside one anatomical plane of its parent segment (thorax, pelvis, upper arm, forearm, thigh, shank), from 3D landmarks the camera model estimates. A reading counts toward range of motion only when its landmarks are seen, the segment stays in the plane (tolerance), the test position holds and, in strict mode, nothing compensates. <b>Peak</b> = furthest filtered reading; <b>held</b> = furthest position kept still for the hold time (the goniometer equivalent). Trials are found automatically: out of neutral and back. <b>View quality</b> = how much of the movement is across the image rather than toward or away from the camera, where depth is estimated (100% = ideal). Not validated against a goniometer or motion capture (gate V1): a learning and self-tracking tool, not a clinical measurement.</p>`;
    this.$ = (n) => h.querySelector(`[data-el="${n}"]`);
    this.$('joint').value = this.joint; this.$('tol').value = RomSettings.tol ?? ''; this.$('hold').value = String(RomSettings.hold); this.$('strict').checked = RomSettings.strict; this.$('overlay').checked = this.overlay;
    h.addEventListener('change', (e) => {
      const el = e.target;
      if (el === this.$('joint')) { this.joint = el.value; const first = this.moves()[0]; if (first) this.focus = first.key; }
      else if (el === this.$('tol')) RomSettings.tol = el.value ? +el.value : null;
      else if (el === this.$('hold')) RomSettings.hold = +el.value;
      else if (el === this.$('strict')) RomSettings.strict = el.checked;
      else if (el === this.$('overlay')) this.overlay = el.checked;
      else if (el.dataset.track) { el.checked ? this.tracked.add(el.dataset.track) : this.tracked.delete(el.dataset.track); }
      this.persist(); this.render(true);
    });
    h.addEventListener('click', (e) => {
      const b = e.target.closest('button, tr[data-key]'); if (!b || e.target.matches('input')) return;
      if (b.dataset.side) { this.side = b.dataset.side; const m = this.moves().find((x) => x.m.id === this.E.tracks.get(this.focus)?.m.id) || this.moves()[0]; if (m) this.focus = m.key; }
      else if (b.dataset.plane) this.plane = b.dataset.plane;
      else if (b.dataset.key) this.focus = b.dataset.key;
      else if (b.dataset.act) this.act(b.dataset.act, b);
      this.persist(); this.render(true);
    });
  }
  moves() { // rows for the chosen joint, side and plane filter
    const out = [];
    for (const m of MOVES) {
      if (m.joint !== this.joint || (this.plane !== 'all' && m.plane !== this.plane)) continue;
      for (const k of m.side ? (this.side === 'both' ? ['l', 'r'] : [this.side]) : [null]) out.push({ m, k, key: k ? `${m.id}_${k}` : m.id });
    }
    return out;
  }
  name(tr) { return `${tr.k ? `${SIDE[tr.k]} ` : ''}${JOINTS.find((j) => j[0] === tr.m.joint)[1].split(' (')[0].toLowerCase()} · ${tr.m.label.toLowerCase()}`; }
  act(a, b) {
    const E = this.E;
    if (a === 'neutral') {
      if (!E.last) { this.msg = 'No body in view yet: start the camera (or Demo) first.'; return; }
      E.startNeutral(1.5, 3, (n) => { this.msg = `Neutral set: ${n} readings zeroed (median of 1.5 s). Rotation tests keep their own start position (elbow / knee bent 90°).`; this.render(true); });
      this.msg = 'Stand in anatomical position: tall, arms by your sides, palms forward, facing the camera. Starting in 3 s…';
    } else if (a === 'test') {
      const r = runSelfTest(Date.now() % 100000 + 1);
      const bad = r.rows.filter((x) => x.err > 0.01 || x.cond);
      let html = `<div class="rom-test ${r.pass ? 'ok' : 'bad'}"><b>${r.pass ? 'Pass' : 'FAIL'}</b>: ${r.n} synthetic poses with known angles (${MOVES.length} movements, both sides, normal and mirrored camera worlds, random orientation). Worst error <b class="mono">${r.worst.toExponential(1)}°</b>.${bad.length ? ` Failing: ${bad.slice(0, 6).map((x) => `${esc(x.key)} expected ${x.exp} got ${x.got.toFixed(2)} ${esc(x.cond)}`).join('; ')}` : ''} This checks the geometry, not the camera's accuracy.</div>`;
      if (this.opt.twinTest) { const t = this.opt.twinTest(); html += t; }
      this.$('test').innerHTML = html;
    } else if (a === 'zero') { if (!E.zeroHere(this.focus)) this.msg = 'Nothing to zero: this movement is not being measured right now.'; else this.msg = `Zeroed: this position is now 0 for ${this.name(E.tracks.get(this.focus))}.`; }
    else if (a === 'unzero') { E.clearZero(this.focus); this.msg = 'Zero cleared for this movement.'; }
    else if (a === 'reset') E.tracks.get(this.focus)?.reset();
    else if (a === 'resetall') E.tracks.forEach((t) => t.reset());
    else if (a === 'clearzero') { E.clearZero(); this.msg = 'All zeros cleared.'; }
    else if (a === 'untrack') this.tracked.clear();
    else if (a === 'trackfocus') { this.tracked.has(this.focus) ? this.tracked.delete(this.focus) : this.tracked.add(this.focus); }
    else if (a === 'csv') this.csv();
  }
  csv() {
    const rows = [['movement', 'plane', 'axis', 'unit', 'peak_positive', 'peak_negative', 'held_positive', 'held_negative', 'trial', 'direction', 'trial_peak', 'trial_held', 'trial_valid_pct', 'trial_compensation']];
    const keys = this.tracked.size ? [...this.tracked] : [this.focus];
    for (const key of keys) {
      const t = this.E.tracks.get(key); if (!t) continue; const m = t.m;
      const base = [this.name(t), m.plane, PLANES[m.plane].axis, m.unit, t.maxP, t.maxN, t.heldP, t.heldN].map((x) => (typeof x === 'number' ? (Number.isFinite(x) ? x.toFixed(2) : '') : x));
      if (!t.trials.length) rows.push([...base, '', '', '', '', '', '']);
      t.trials.forEach((r, i) => rows.push([...base, i + 1, r.dir > 0 ? m.pos : m.neg, r.peak.toFixed(2), Number.isFinite(r.held) ? r.held.toFixed(2) : '', (100 * r.nOk / Math.max(1, r.n)).toFixed(0), r.compTxt]));
    }
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `rom_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  tick(t) { if (t - this.lastUi > 0.16) { this.lastUi = t; this.render(); } }
  isFresh(tr) { return !!this.E.last && Number.isFinite(tr.v) && tr.lastT >= 0 && this.E.last.t - tr.lastT < 0.5; }
  status(tr) {
    if (!this.isFresh(tr)) return ['off', tr.why || 'not seen'];
    return tr.ok ? (tr.comp.length ? ['warn', `counting; compensation: ${tr.comp.map((c) => c.txt).join(', ')}`] : ['ok', 'counting']) : ['bad', tr.why];
  }
  render(force) {
    if (!force && this.host.offsetParent === null) return; // hidden tab: nothing to draw
    const E = this.E, now = performance.now() / 1000;
    this.host.querySelectorAll('[data-side]').forEach((b) => b.classList.toggle('on', b.dataset.side === this.side));
    this.host.querySelectorAll('[data-plane]').forEach((b) => b.classList.toggle('on', b.dataset.plane === this.plane));
    const cap = E.capture; const cd = cap ? cap.from - now : 0;
    this.$('msg').textContent = cap ? (cd > 0 ? `Stand in anatomical position… ${Math.ceil(cd)}` : 'Hold still… measuring neutral') : this.msg;
    if (!E.last) this.$('msg').textContent ||= this.opt.source === 'lab' ? 'Start the camera, or press Demo motion, to feed the tracker.' : 'Start the camera to feed the tracker.';
    const fresh = (tr) => this.isFresh(tr);
    // movement rows for the chosen joint
    const rows = this.moves().map(({ m, k, key }) => {
      const t = E.tracks.get(key), [st, why] = fresh(t) ? this.status(t) : ['off', 'not seen yet'], u = m.unit;
      return `<tr data-key="${key}" class="${key === this.focus ? 'sel' : ''}"><td><input type="checkbox" data-track="${key}" ${this.tracked.has(key) ? 'checked' : ''} aria-label="Track"></td>
        <td>${k ? `<b>${k.toUpperCase()}</b> ` : ''}${esc(m.label)}${m.prec === 'low' ? ' <small class="rom-low">low precision</small>' : ''}</td>
        <td><span class="rom-pl" style="--pc:${PLANES[m.plane].colour}">${PLANES[m.plane].name}</span></td>
        <td class="mono">${offPlane(t) ? OFF : f1(t.v, u)}</td><td class="mono">${f1(t.maxP > -Infinity ? t.maxP : NaN, u)} / ${f1(t.maxN < Infinity ? t.maxN : NaN, u)}</td>
        <td class="mono">${f1(t.heldP, u)} / ${f1(t.heldN, u)}</td><td><i class="rom-dot ${st}" title="${esc(why)}"></i></td></tr>`;
    });
    const nm = NOT_MEASURED.filter((x) => x.joint === this.joint && (this.plane === 'all' || x.plane === this.plane)).map((x) =>
      `<tr class="rom-nm"><td></td><td>${esc(x.label)}</td><td><span class="rom-pl" style="--pc:${PLANES[x.plane].colour}">${PLANES[x.plane].name}</span></td><td colspan="4">not measured: ${esc(x.why)}</td></tr>`);
    this.$('rows').innerHTML = rows.join('') + nm.join('') || '<tr><td colspan="7" class="muted">No movement of this joint in this plane.</td></tr>';
    this.renderFocus(now);
    // tracked list
    const tk = [...this.tracked].filter((k) => E.tracks.has(k));
    this.$('tcount').textContent = tk.length ? `${tk.length} selected` : 'tick movements above to track them together';
    this.$('trows').innerHTML = tk.map((key) => {
      const t = E.tracks.get(key), u = t.m.unit, [st, why] = fresh(t) ? this.status(t) : ['off', 'not seen yet'];
      return `<tr data-key="${key}" class="${key === this.focus ? 'sel' : ''}"><td>${esc(this.name(t))}</td><td class="mono">${offPlane(t) ? OFF : f1(t.v, u)}</td>
        <td class="mono">${f1(t.maxP > -Infinity ? t.maxP : NaN, u)} / ${f1(t.maxN < Infinity ? t.maxN : NaN, u)}</td><td class="mono">${f1(t.heldP, u)} / ${f1(t.heldN, u)}</td>
        <td class="mono">${t.trials.length}</td><td><i class="rom-dot ${st}"></i> <small>${esc(why)}</small></td></tr>`;
    }).join('') || '<tr><td colspan="6" class="muted">None yet.</td></tr>';
  }
  renderFocus() {
    const t = this.E.tracks.get(this.focus); const host = this.$('focus');
    if (!t) { host.innerHTML = ''; return; }
    const m = t.m, u = m.unit, pl = PLANES[m.plane], [st, why] = this.status(t);
    const norms = (NORMS || {})[m.norm || ''] || [];
    const other = m.side ? this.E.tracks.get(`${m.id}_${t.k === 'l' ? 'r' : 'l'}`) : null;
    const q = t.q; const qTxt = this.E.last?.opt?.exact ? 'exact (no camera: driven by Demo or the Studio)' : Number.isFinite(q) ? `${(q * 100).toFixed(0)}% ${q >= 0.7 ? '(good: movement is across the image)' : q >= 0.4 ? '(fair)' : `(poor: mostly toward / away from the camera; best: ${pl.view})`}` : '—';
    const tri = t.trials.slice(-8);
    const lastN = (d) => t.trials.filter((r) => r.dir === d).slice(-3).map((r) => (Number.isFinite(r.held) ? r.held : r.peak));
    const ms = (a) => { if (!a.length) return '—'; const mu = a.reduce((x, y) => x + y, 0) / a.length; const sd = a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - mu) ** 2, 0) / (a.length - 1)) : NaN; return `${fa(mu, u)}${Number.isFinite(sd) ? ` ± ${sd.toFixed(1)}` : ''} (n ${a.length})`; };
    host.innerHTML = `
      <div class="rom-fh"><h3>${esc(this.name(t))}</h3><span class="rom-pl big" style="--pc:${pl.colour}">${pl.name} plane · ${pl.axis}</span></div>
      <div class="rom-fgrid">
        ${gauge(t, norms, pl.colour)}
        <dl class="rom-dl">
          <dt>Now</dt><dd>${offPlane(t) ? `${OFF} <small>(move in the ${esc(pl.name.toLowerCase())} plane to read it)</small>` : `<b class="mono">${fa(t.v, u)}</b> ${Number.isFinite(t.v) ? esc(t.v >= 0 ? m.pos : m.neg) : ''}`} <small class="mono">${Number.isFinite(t.sd) ? `± ${t.sd.toFixed(1)} over 1 s` : ''}</small></dd>
          <dt>Peak</dt><dd class="mono">${fa(t.maxP > -Infinity ? t.maxP : NaN, u)} ${esc(m.pos)} · ${fa(t.maxN < Infinity ? t.maxN : NaN, u)} ${esc(m.neg)}</dd>
          <dt>Held end range</dt><dd class="mono">${fa(t.heldP, u)} ${esc(m.pos)} · ${fa(t.heldN, u)} ${esc(m.neg)}</dd>
          <dt>Status</dt><dd><i class="rom-dot ${st}"></i> ${esc(why)}</dd>
          <dt>Out of plane</dt><dd class="mono">${Number.isFinite(t.oop) ? `${t.oop.toFixed(1)}° (limit ${RomSettings.tol ?? m.tol}°)` : '—'}</dd>
          <dt>View quality</dt><dd>${esc(qTxt)}</dd>
          <dt>Valid frames</dt><dd class="mono">${t.n ? `${(100 * t.nOk / t.n).toFixed(0)}%` : '—'}</dd>
          ${other ? `<dt>${SIDE[other.k]} side</dt><dd class="mono">held ${fa(other.heldP, u)} / ${fa(other.heldN, u)} · peak ${fa(other.maxP > -Infinity ? other.maxP : NaN, u)} / ${fa(other.maxN < Infinity ? other.maxN : NaN, u)}${Number.isFinite(t.heldP) && Number.isFinite(other.heldP) ? ` · difference ${(t.heldP - other.heldP).toFixed(1)}` : ''}</dd>` : ''}
        </dl>
      </div>
      <p class="btnrow"><button class="ghost-btn" data-act="zero">Zero here</button><button class="ghost-btn" data-act="unzero">Clear zero</button><button class="ghost-btn" data-act="reset">Reset</button>
        <button class="ghost-btn ${this.tracked.has(this.focus) ? 'on' : ''}" data-act="trackfocus">${this.tracked.has(this.focus) ? 'Tracked ✓' : 'Track this'}</button>
        <small class="muted">${this.E.tare[this.focus] != null ? `zeroed (offset ${this.E.tare[this.focus].toFixed(1)})` : m.zero === 'tare' ? 'not zeroed yet' : 'geometric zero'}</small></p>
      <p class="fine"><b>How to test:</b> ${esc(m.how)}${m.note ? ` <i>${esc(m.note)}</i>` : ''} Best camera view: ${esc(pl.view)}.</p>
      ${norms.length ? norms.map((n) => `<blockquote class="rom-q">“${esc(n.quote)}” <small>${esc(n.src)} (${esc(n.lic)})${n.kind ? ` · ${esc(n.kind)}` : ''}</small></blockquote>`).join('') : `<p class="fine muted">No normal value quoted: none found for this movement in the local open library (StatPearls, OpenStax), so none is shown.</p>`}
      <table class="rom-trials"><thead><tr><th>Trial</th><th>Direction</th><th>Peak</th><th>Held</th><th>Valid</th><th>Compensation</th></tr></thead><tbody>
        ${tri.length ? tri.map((r, i) => `<tr><td>${t.trials.length - tri.length + i + 1}</td><td>${esc(r.dir > 0 ? m.pos : m.neg)}</td><td class="mono">${fa(r.peak, u)}</td><td class="mono">${fa(r.held, u)}</td><td class="mono">${(100 * r.nOk / Math.max(1, r.n)).toFixed(0)}%</td><td><small>${esc(r.compTxt || 'none')}</small></td></tr>`).join('') : '<tr><td colspan="6" class="muted">Move out of neutral and back: each excursion is a trial.</td></tr>'}
      </tbody></table>
      <p class="fine">Last 3 trials (held, else peak): ${esc(m.pos)} ${ms(lastN(1))} · ${esc(m.neg)} ${ms(lastN(-1))}</p>`;
  }
  focusTrack() { return this.E.tracks.get(this.focus); }
}

// dial: 0 at the top, positive clockwise; quoted normal bands in green, peak ticks, held diamonds
function gauge(t, norms, colour) {
  if (t.m.unit !== '°') {
    const s = (v) => 110 + Math.max(-10, Math.min(10, v)) * 9;
    return `<svg class="rom-gauge" viewBox="0 0 220 120" role="img" aria-label="Live value"><rect x="20" y="52" width="180" height="16" rx="8" style="fill:var(--line)"/>
      ${Number.isFinite(t.v) && !offPlane(t) ? `<rect x="${Math.min(110, s(t.v))}" y="52" width="${Math.abs(s(t.v) - 110)}" height="16" fill="${colour}"/>` : ''}<line x1="110" x2="110" y1="44" y2="76" stroke="currentColor"/>
      <text x="110" y="34" text-anchor="middle" class="rom-gv">${Number.isFinite(t.v) ? `${t.v.toFixed(1)} cm` : '—'}</text><text x="20" y="94" class="rom-gs">−10 cm</text><text x="200" y="94" text-anchor="end" class="rom-gs">+10 cm</text></svg>`;
  }
  const cx = 110, cy = 110, r = 84, pt = (a, rr = r) => [cx + rr * Math.sin(a / 57.29578), cy - rr * Math.cos(a / 57.29578)];
  const arc = (a, b, rr = r) => { if (b < a) [a, b] = [b, a]; b = Math.min(b, a + 359.9); const [x1, y1] = pt(a, rr), [x2, y2] = pt(b, rr); return `M${x1.toFixed(1)},${y1.toFixed(1)} A${rr},${rr} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(1)},${y2.toFixed(1)}`; };
  const band = (a, b) => `<path d="${arc(a, b)}" stroke="#39d98a" stroke-opacity=".45" stroke-width="12" fill="none"/>`;
  let bands = '';
  for (const n of norms) { if (n.pos) bands += band(n.pos[0], n.pos[1] === n.pos[0] ? n.pos[0] + 1.5 : n.pos[1]); if (n.neg) bands += band(-n.neg[1], n.neg[1] === n.neg[0] ? -n.neg[0] + 1.5 : -n.neg[0]); }
  const tick = (a, c, w = 2) => { const [x1, y1] = pt(a, r - 12), [x2, y2] = pt(a, r + 10); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"/>`; };
  const dia = (a) => { const [x, y] = pt(a, r + 16); return `<path d="M${x},${y - 5} l5,5 l-5,5 l-5,-5z" fill="#ffd166"/>`; };
  const v = offPlane(t) ? NaN : t.v;
  const lab = [0, 45, 90, 135, 180, -45, -90, -135].map((a) => { const [x, y] = pt(a, r - 24); return `<text x="${x}" y="${y + 3}" text-anchor="middle" class="rom-gs">${a}</text>`; }).join('');
  return `<svg class="rom-gauge" viewBox="0 0 220 220" role="img" aria-label="Live angle dial">
    <circle cx="${cx}" cy="${cy}" r="${r}" style="stroke:var(--line)" stroke-width="10" fill="none"/>${bands}${lab}
    ${Number.isFinite(v) && Math.abs(v) > 0.2 ? `<path d="${arc(0, v)}" stroke="${colour}" stroke-width="7" fill="none" stroke-linecap="round"/>` : ''}
    ${tick(0, 'currentColor', 1)}${t.maxP > -Infinity ? tick(t.maxP, '#fff') : ''}${t.maxN < Infinity ? tick(t.maxN, '#fff') : ''}
    ${Number.isFinite(t.heldP) ? dia(t.heldP) : ''}${Number.isFinite(t.heldN) ? dia(t.heldN) : ''}
    ${Number.isFinite(v) ? (() => { const [x, y] = pt(v, r - 2); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${colour}" stroke-width="3"/>`; })() : ''}
    <circle cx="${cx}" cy="${cy}" r="30" style="fill:var(--bg2,#0b1626)"/>
    <text x="${cx}" y="${cy + 6}" text-anchor="middle" class="rom-gv">${Number.isFinite(v) ? `${v.toFixed(1)}°` : '—'}</text></svg>`;
}

// ------------------------------------------------------------------ 2D overlay on the camera image
const TOK = (k) => (k === 'l' ? { sh: 11, el: 13, wr: 15, pk: 17, ix: 19, hp: 23, kn: 25, an: 27, he: 29, to: 31 } : { sh: 12, el: 14, wr: 16, pk: 18, ix: 20, hp: 24, kn: 26, an: 28, he: 30, to: 32 });
export function drawRomOverlay(ctx, panel, sm, scale) {
  const t = panel?.focusTrack(); if (!panel?.overlay || !t || !panel.isFresh(t) || !t.m.d2) return;
  const m = t.m, d = m.d2, T = TOK(t.k || 'r');
  const mp = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const at0 = tok(d.at);
  function tok(x) {
    if (typeof x === 'number') return sm[x];
    if (x === 'S') return mp(sm[11], sm[12]); if (x === 'H') return mp(sm[23], sm[24]); if (x === 'E') return mp(sm[7], sm[8]);
    if (x === 'HAND') return mp(sm[T.ix], sm[T.pk]);
    if (x === 'UP') return { x: at0.x, y: at0.y - scale }; if (x === 'RIGHTX') return { x: at0.x + scale, y: at0.y };
    return sm[T[x]];
  }
  if (!at0) return;
  const seg = ([a, b]) => { const A = tok(a), B = tok(b); return A && B ? [B.x - A.x, B.y - A.y] : null; };
  const ref = seg(d.ref), cur = seg(d.cur); if (!ref || !cur) return;
  const H = ctx.canvas.height, col = PLANES[m.plane].colour, R = Math.min(scale * 0.45, H * 0.11); // arc stays a sensible size up close
  ctx.save();
  const a1 = Math.atan2(ref[1], ref[0]), a2 = Math.atan2(cur[1], cur[0]); let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  ctx.lineWidth = Math.max(2, Math.min(4, scale * 0.04)); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(at0.x, at0.y); ctx.lineTo(at0.x + Math.cos(a1) * R * 1.6, at0.y + Math.sin(a1) * R * 1.6); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, Math.min(6, scale * 0.06));
  ctx.beginPath(); ctx.moveTo(at0.x, at0.y); ctx.lineTo(at0.x + Math.cos(a2) * R * 1.6, at0.y + Math.sin(a2) * R * 1.6); ctx.stroke();
  ctx.globalAlpha = 0.35; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(at0.x, at0.y); ctx.arc(at0.x, at0.y, R, a1, a1 + da, da < 0); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(at0.x, at0.y, R, a1, a1 + da, da < 0); ctx.stroke();
  const txt = `${t.k ? t.k.toUpperCase() + ' ' : ''}${m.label.split(' / ')[0].split(' (')[0]} ${offPlane(t) ? 'off plane' : `${Math.abs(t.v).toFixed(1)}${m.unit === '°' ? '°' : ' cm'} ${t.v >= 0 ? m.pos : m.neg}`}`;
  const sub2 = `${PLANES[m.plane].name} plane · held ${Number.isFinite(t.v >= 0 ? t.heldP : t.heldN) ? Math.abs(t.v >= 0 ? t.heldP : t.heldN).toFixed(1) : '—'}${t.ok ? '' : ' · not counted'}`;
  // read-out: a compact card pinned to the top-left corner (no longer a banner over the face that grew with closeness)
  const fs = Math.round(Math.max(12, Math.min(18, ctx.canvas.width / 90))), pad = fs * 0.7;
  ctx.font = `600 ${fs}px system-ui, sans-serif`; const w1 = ctx.measureText(txt).width;
  ctx.font = `${fs * 0.8}px system-ui, sans-serif`; const w2 = ctx.measureText(sub2).width;
  const w = Math.max(w1, w2) + pad * 2 + 4, h = fs * 2.6, x = Math.round(fs * 0.8), y = Math.round(fs * 0.8);
  ctx.fillStyle = 'rgba(5,12,24,.78)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, fs * 0.45) : ctx.rect(x, y, w, h); ctx.fill();
  ctx.fillStyle = t.ok ? col : '#ffb347'; ctx.fillRect(x, y + fs * 0.35, 3, h - fs * 0.7);
  ctx.textBaseline = 'alphabetic'; ctx.font = `600 ${fs}px system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(txt, x + pad + 4, y + fs * 1.15);
  ctx.font = `${fs * 0.8}px system-ui, sans-serif`; ctx.fillStyle = t.ok ? '#cfe' : '#ffcf99'; ctx.fillText(sub2, x + pad + 4, y + fs * 2.15);
  ctx.restore();
  return [x, y, w, h];
}

// ------------------------------------------------------------------ Live mirror glue (camera world: y down, z away from the camera)
let MIRROR = null;
export function mirrorRom() {
  if (MIRROR) return MIRROR;
  const host = document.getElementById('mirror-rom-card'); if (!host) return null;
  const E = new RomEngine('rom-tare-mirror');
  MIRROR = { E, panel: new RomPanel(host, E, { source: 'mirror' }) };
  return MIRROR;
}
export function mirrorRomFeed(world, raw, t) {
  const R = mirrorRom(); if (!R) return;
  const vis = raw.map((p) => ((p.visibility ?? 1) >= 0.5 && p.y < 1.02 && p.y > -0.02 && p.x > -0.02 && p.x < 1.02 ? p.visibility ?? 1 : 0));
  R.E.feed(world, vis, t, { down: [0, 1, 0], view: [0, 0, 1], camX: [1, 0, 0] });
  R.panel.tick(t);
}
export function mirrorRomDraw(ctx, sm, scale) { return MIRROR ? drawRomOverlay(ctx, MIRROR.panel, sm, scale) : null; } // returns the read-out box
