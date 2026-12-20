// "On this page" bar for long tabs (owner 2026-12-20: "more organised ... arranged"). A slim bar sticks under the
// header with the page's sections: click to jump, the section you are reading is highlighted, and each section
// heading gets a fold chevron (all open by default; your choice is remembered). Many sections → a "Jump to" list.
// Tabs with their own navigation (Training 4D sidebar, Body systems) are left alone.

const PAGES = ['life', 'genome', 'nutrition', 'emergency', 'space', 'ext'];
const CHIP_MAX = 9;
const KEY = 'sec-fold:';

const headOf = (c) => c.querySelector(':scope > h2, :scope > .card-h, :scope > h3');
const titleOf = (h) => (h.matches('h2, h3') ? h : h.querySelector('h2, h3'))?.textContent.trim().replace(/\s+/g, ' ') || '';
const clean = (t) => {
  let x = t.replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s*[—:(].*$/, '').replace(/,.*$/, '').trim();
  if (x.length > 26) x = x.slice(0, 26).replace(/\s+\S*$/, '') + '…';
  return x;
};

function sections(m) {
  return [...m.querySelectorAll('section, .card')].filter((c) => !c.classList.contains('pn-bar') && (c.offsetHeight > 120 || c.classList.contains('cf-collapsed')) && headOf(c) && !c.parentElement.closest('section, .card') && !c.closest('aside, .side'));
}

function foldable(c, mode, title) {
  if (c.dataset.cf) return; c.dataset.cf = '1';
  const head = headOf(c); head.classList.add('cf-head');
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cf-btn'; btn.textContent = '▾'; btn.setAttribute('aria-label', `Show or hide ${title}`);
  head.appendChild(btn);
  const k = `${mode}:${title.slice(0, 60)}`;
  const set = (f, save) => { c.classList.toggle('cf-collapsed', f); btn.setAttribute('aria-expanded', String(!f)); if (save) try { localStorage.setItem(KEY + k, f ? '1' : '0'); } catch (e) {} if (!f) requestAnimationFrame(() => dispatchEvent(new Event('resize'))); };
  let s = null; try { s = localStorage.getItem(KEY + k); } catch (e) {}
  set(s === '1', false);
  head.addEventListener('click', (e) => {
    if (e.target.closest('a, input, select, textarea, label') || (e.target.closest('button') && e.target !== btn)) return;
    set(!c.classList.contains('cf-collapsed'), true);
  });
}

function build(m) {
  const mode = m.id.replace(/^mode-/, '');
  const secs = sections(m); if (secs.length < 4 || m.dataset.pn === String(secs.length)) return;
  m.dataset.pn = String(secs.length);
  m.querySelector(':scope > .pn-bar')?.remove(); m._pnIO?.disconnect();
  const items = secs.map((c, i) => { const t = titleOf(headOf(c)); c.classList.add('pn-sec'); foldable(c, mode, t); return { c, t, short: clean(t) || t.slice(0, 34) }; });
  const bar = document.createElement('nav'); bar.className = 'pn-bar'; bar.setAttribute('aria-label', 'On this page');
  const go = (c) => { if (c.classList.contains('cf-collapsed')) c.querySelector('.cf-btn')?.click(); c.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  if (items.length <= CHIP_MAX) {
    bar.innerHTML = '<span class="pn-l">On this page</span>' + items.map((it, i) => `<button type="button" data-i="${i}" title="${it.t.replace(/"/g, '&quot;')}">${it.short}</button>`).join('');
    bar.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => go(items[+b.dataset.i].c)));
  } else {
    bar.innerHTML = `<span class="pn-l">On this page</span><label class="pn-jump">Jump to <select><option value="">${items.length} sections…</option>${items.map((it, i) => `<option value="${i}">${it.t.replace(/</g, '&lt;')}</option>`).join('')}</select></label><span class="pn-cur"></span>`;
    const sel = bar.querySelector('select'); sel.onchange = () => { if (sel.value !== '') go(items[+sel.value].c); sel.value = ''; };
  }
  // Life had its own (non-sticky) link row with the same sections: the bar replaces it
  if (mode === 'life') { const row = [...m.querySelectorAll('a[href^="#"]')].filter((a) => a.getBoundingClientRect().top < 600)[0]?.parentElement; if (row && row.querySelectorAll('a[href^="#"]').length >= 4) row.classList.add('pn-replaced'); }
  m.prepend(bar);
  // highlight the section in view
  const spy = () => {
    const line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pn-top')) || 130) + 140;
    let i = -1, first = -1;
    items.forEach((it, k) => {
      const r = it.c.getBoundingClientRect(), shown = r.height > 0;
      const b = bar.querySelector(`[data-i="${k}"]`); if (b) b.hidden = !shown; // sections hidden by the page itself
      if (!shown) return; if (first < 0) first = k; if (r.top <= line) i = k;
    });
    if (i < 0) i = first;
    bar.querySelectorAll('[data-i]').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    const cur = bar.querySelector('.pn-cur'); if (cur) cur.textContent = i >= 0 ? items[i].short : '';
    const onB = i >= 0 && bar.querySelector(`[data-i="${i}"]`); if (onB) bar.scrollLeft = Math.max(0, onB.offsetLeft - bar.clientWidth / 2 + onB.offsetWidth / 2);
  };
  let qq = false; const onScroll = () => { if (qq) return; qq = true; requestAnimationFrame(() => { qq = false; if (!m.hidden) spy(); }); };
  m._pnIO?.disconnect?.(); addEventListener('scroll', onScroll, { passive: true }); m._pnIO = { disconnect: () => removeEventListener('scroll', onScroll) }; spy();
}

function placeBar() {
  const h = document.querySelector('header.hdr'); if (!h) return;
  document.documentElement.style.setProperty('--pn-top', Math.max(0, Math.round(h.getBoundingClientRect().bottom + 8)) + 'px');
}

export function initPageNav() {
  const run = () => PAGES.forEach((p) => { const m = document.getElementById(`mode-${p}`); if (m && !m.hidden) build(m); });
  let q = false;
  new MutationObserver(() => { if (q) return; q = true; setTimeout(() => { q = false; run(); }, 600); })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  run(); placeBar();
  let r = false; addEventListener('scroll', () => { if (r) return; r = true; requestAnimationFrame(() => { r = false; placeBar(); }); }, { passive: true });
  addEventListener('resize', placeBar);
}
