// Option folds (owner 2026-12-20: "all optional settings in a dropdown-like option, concise"). Any element marked
// data-fold="Label" becomes a compact dropdown button that opens a panel with its controls. The controls are moved,
// not copied, so their handlers keep working. Folds that sit next to each other share one toolbar row.
// Checkbox groups show how many are on, so a closed fold still tells you its state.

const panels = new Set();
const updaters = new Set();
export const refreshFolds = () => updaters.forEach((f) => f());
function summaryText(label, body) {
  const boxes = [...body.querySelectorAll('input[type=checkbox]')];
  return boxes.length ? `${label} · ${boxes.filter((b) => b.checked).length} on` : label;
}
function closeAll(except) { panels.forEach((d) => { if (d !== except) d.open = false; }); }

export function foldOptions(root = document) {
  root.querySelectorAll('[data-fold]:not([data-folded])').forEach((el) => {
    el.dataset.folded = '1';
    const label = el.dataset.fold;
    const d = document.createElement('details'); d.className = 'opt-fold';
    const s = document.createElement('summary'); s.className = 'opt-sum';
    const t = document.createElement('span'); s.append(t);
    s.insertAdjacentHTML('beforeend', '<span class="opt-car" aria-hidden="true">▾</span>');
    el.parentNode.insertBefore(d, el); d.append(s, el); el.classList.add('opt-panel');
    const upd = () => { t.textContent = summaryText(label, el); };
    upd(); el.addEventListener('change', upd); updaters.add(upd);
    d.addEventListener('toggle', () => { upd(); if (d.open) closeAll(d); });
    panels.add(d);
    // neighbouring folds share one row
    const prev = d.previousElementSibling;
    if (prev?.classList.contains('opt-row')) prev.append(d);
    else if (prev?.classList.contains('opt-fold')) { const row = document.createElement('div'); row.className = 'opt-row'; prev.parentNode.insertBefore(row, prev); row.append(prev, d); }
  });
}

let queued = false;
export function watchFolds() {
  foldOptions();
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; foldOptions(); }); })
    .observe(document.body, { childList: true, subtree: true });
  addEventListener('hashchange', () => setTimeout(refreshFolds, 300));
  [800, 2500, 6000].forEach((t) => setTimeout(refreshFolds, t)); // pages restore saved settings after start-up
}

addEventListener('click', (e) => { if (!e.target.closest('.opt-fold')) closeAll(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
