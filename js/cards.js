// Tidy side columns (owner 2026-12-20: "everything more spaced and organised"). Every card in a tab's side column can
// fold to its heading (click the heading or the chevron); the choice is remembered per card in this browser.
// Secondary / reference cards start folded (list below, chosen per tab); the main controls and "Selected" stay open.
// Long explanation paragraphs show two lines with a "more" link. Nothing is removed: folded content stays in the page.

const START_FOLDED = {
  mirror: ['How accurate is the tracking?', 'Active zones', 'Movement → prime movers'],
  lab: ['Energy systems', 'Biomechanics (estimated)', 'Equipment (4D)', 'Drill detection', 'Joint map', 'Live sync', 'Movement tests', 'Rig audit'],
  atlas: ['Case body', 'Disease classes', 'Section planes', 'Dissection table'],
  brain: ['Feel & move', 'Connectome', 'Neurochemistry', 'All brain areas', 'Signal pathways', 'Spinal cord'],
  molecular: ['Learn', 'Physiology'],
};
const NEVER = /^(selected)\b/i;
const KEY = 'card-fold:';

function headOf(card) {
  for (const c of card.children) if (c.matches('h2, h3, .card-h') || c.querySelector?.(':scope > h2, :scope > h3')) return c;
  return null;
}
function store(k, v) { try { localStorage.setItem(KEY + k, v ? '1' : '0'); } catch (e) {} }
function stored(k) { try { return localStorage.getItem(KEY + k); } catch (e) { return null; } }

function setupCard(card, mode) {
  if (card.dataset.cf || card.tagName === 'DETAILS') return;
  const head = headOf(card); if (!head) return;
  const title = (head.matches('h2, h3') ? head : head.querySelector('h2, h3'))?.textContent.trim() || '';
  if (!title || NEVER.test(title)) return;
  card.dataset.cf = '1'; head.classList.add('cf-head');
  const k = `${mode}:${title.slice(0, 60)}`;
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cf-btn'; btn.setAttribute('aria-label', `Show or hide ${title}`);
  btn.textContent = '▾'; head.appendChild(btn);
  const set = (folded, save) => {
    card.classList.toggle('cf-collapsed', folded); btn.setAttribute('aria-expanded', String(!folded));
    if (save) store(k, folded);
    if (!folded) requestAnimationFrame(() => dispatchEvent(new Event('resize'))); // canvases inside re-measure
  };
  const s = stored(k);
  set(s != null ? s === '1' : (START_FOLDED[mode] || []).some((p) => title.startsWith(p)), false);
  head.addEventListener('click', (e) => {
    if (e.target.closest('a, input, select, textarea, label') || (e.target.closest('button') && e.target !== btn)) return;
    set(!card.classList.contains('cf-collapsed'), true);
  });
}

function clampText(scope) {
  scope.querySelectorAll('.card p.fine:not([data-clamp]), .card > p.muted:not([data-clamp])').forEach((p) => {
    p.dataset.clamp = '1';
    if (p.closest('.credits, .legal, #about-body, .opt-panel, .tg-menu, .iv') || (p.textContent || '').length < 240 || p.querySelector('input, select, button')) return;
    p.classList.add('clamp');
    const more = document.createElement('button'); more.type = 'button'; more.className = 'clamp-more'; more.textContent = 'more';
    more.onclick = (e) => { e.stopPropagation(); const open = p.classList.toggle('clamp-open'); more.textContent = open ? 'less' : 'more'; };
    p.after(more);
  });
}

function sweep() {
  document.querySelectorAll('main.mode').forEach((m) => {
    if (m.hidden) return;
    const mode = m.id.replace(/^mode-/, '');
    m.querySelectorAll('aside > .card, aside > section.card, .side > .card, .side > section.card').forEach((c) => setupCard(c, mode));
    clampText(m);
  });
}

let queued = false;
export function initCards() {
  sweep();
  new MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; sweep(); }, 250); })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
}
