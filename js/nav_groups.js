// Header organiser (owner 2026-12-20: "the entire website looks too clumsy ... options in dropdowns, more spaced").
// Runs at start-up on every page: the 19 tab buttons are grouped into a few dropdown menus and the rarely used tool
// chips go into one Tools menu. The original buttons are MOVED, not copied, so every existing click handler,
// aria-selected update and `.tabs [data-mode]` selector keeps working. Skipped when only a few tabs are visible
// (the Training-only public site).

const GROUPS = [
  { key: 'move', label: 'Movement', modes: [
    ['mirror', 'Your camera: joint angles and range of motion live'],
    ['lab', 'Biomechanics studio, joints, muscles and forces'],
    ['diag', 'How trustworthy the measurements are'],
    ['train', 'Training system, programs, form check'],
  ] },
  { key: 'body', label: 'Body', modes: [
    ['atlas', 'Layer-by-layer 3D anatomy'],
    ['brain', 'Brain areas, networks and MRI'],
    ['molecular', 'Organ systems, proteins and pathways'],
    ['life', 'From one cell to a whole body'],
    ['genome', 'Genes, DNA and the proteins they make'],
  ] },
  { key: 'clin', label: 'Clinical', modes: [
    ['clinical', 'Conditions, quoted from open sources'],
    ['tests', 'Tests, labs and normal ranges'],
    ['injuries', 'Injury decision rules, special tests, guidelines and live evidence'],
    ['imaging', 'Scans, microscopy and AI segmentation'],
    ['academy', 'Learn to read X-ray, CT and MRI'],
    ['emergency', 'Emergency recognition and first steps'],
  ] },
  { key: 'more', label: 'Explore', modes: [
    ['nutrition', 'Foods, nutrients and energy'],
    ['space', 'The human body in space'],
    ['ext', 'Outside tools and sites'],
  ] },
];
const TOOL_IDS = ['cam-off-chip', 'gx-open', 'an-open', 'mp-open'];

let openMenu = null;
const close = () => { if (!openMenu) return; openMenu.menu.hidden = true; openMenu.btn.setAttribute('aria-expanded', 'false'); openMenu = null; };
function place(btn, menu) {
  const r = btn.getBoundingClientRect(), w = Math.max(menu.offsetWidth, 260);
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  menu.style.top = (r.bottom + 8) + 'px';
}
function wire(btn, menu) {
  btn.setAttribute('aria-haspopup', 'true'); btn.setAttribute('aria-expanded', 'false');
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (openMenu?.menu === menu) return close();
    close(); menu.hidden = false; place(btn, menu); btn.setAttribute('aria-expanded', 'true'); openMenu = { btn, menu };
    menu.querySelector('button, a')?.focus({ preventScroll: true });
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('button, a')) setTimeout(close, 0); });
}

function groupTabs(nav) {
  const tabs = [...nav.querySelectorAll('button[data-mode]')];
  const visible = tabs.filter((b) => getComputedStyle(b).display !== 'none');
  if (visible.length <= 6 || nav.dataset.grouped) return;
  nav.dataset.grouped = '1'; nav.classList.add('tabs-grouped');
  tabs.forEach((b, i) => { b.dataset.ord = String(i); });
  const byMode = Object.fromEntries(tabs.map((b) => [b.dataset.mode, b]));
  const about = byMode.about;
  for (const g of GROUPS) {
    const wrap = document.createElement('div'); wrap.className = 'tg'; wrap.dataset.group = g.key;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tg-btn';
    btn.innerHTML = `<span class="tg-l">${g.label}</span><span class="tg-cur"></span><span class="tg-car" aria-hidden="true">▾</span>`;
    const menu = document.createElement('div'); menu.className = 'tg-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
    for (const [m, desc] of g.modes) {
      const b = byMode[m]; if (!b) continue;
      b.classList.add('tg-item'); b.dataset.label = b.textContent.trim();
      b.innerHTML = `<b>${b.dataset.label}</b><small>${desc}</small>`;
      menu.appendChild(b);
    }
    wrap.append(btn); document.body.appendChild(menu); menu.dataset.group = g.key;
    wire(btn, menu);
    nav.insertBefore(wrap, about || null);
  }
  // keep every leftover tab (anything not listed above) visible in the bar, in its original order
  const sync = () => {
    for (const g of GROUPS) {
      const wrap = nav.querySelector(`.tg[data-group=${g.key}]`), menu = document.querySelector(`.tg-menu[data-group=${g.key}]`);
      const cur = menu?.querySelector('[aria-selected=true]');
      wrap.classList.toggle('on', !!cur);
      wrap.querySelector('.tg-cur').textContent = cur ? cur.dataset.label : '';
    }
  };
  sync(); new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
}

function groupTools(chips) {
  if (chips.dataset.grouped) return;
  chips.dataset.grouped = '1';
  const wrap = document.createElement('div'); wrap.className = 'tg tg-tools';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'chip tg-btn'; btn.title = 'Camera, drawing, player, hands-free';
  btn.innerHTML = '<span class="tg-l">Tools</span><span class="tg-car" aria-hidden="true">▾</span>';
  const menu = document.createElement('div'); menu.className = 'tg-menu tg-tools-menu'; menu.hidden = true; menu.setAttribute('role', 'menu');
  wrap.append(btn); document.body.appendChild(menu); wire(btn, menu);
  const author = chips.querySelector('.author');
  chips.insertBefore(wrap, author || null);
  const sweep = () => {
    for (const id of TOOL_IDS) { const el = document.getElementById(id); if (el && el.parentElement !== menu && chips.contains(el)) menu.appendChild(el); }
    wrap.hidden = !menu.children.length;
  };
  sweep(); new MutationObserver(sweep).observe(chips, { childList: true });
}

export function initNavGroups() {
  if (matchMedia('(max-width: 900px)').matches) return; // phones keep the existing ☰ menu and scrolling tab strip
  const nav = document.querySelector('header .tabs'), chips = document.getElementById('hdr-chips');
  if (nav) groupTabs(nav);
  if (chips) groupTools(chips);
  addEventListener('click', (e) => { if (openMenu && !openMenu.menu.contains(e.target)) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && openMenu) { const b = openMenu.btn; close(); b.focus(); } });
  addEventListener('resize', close); addEventListener('scroll', close, { passive: true });
}
