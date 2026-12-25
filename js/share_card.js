// Share Vivarta 4D: a panel with the share card (the og:image), its QR code, copy link, native share and downloads.
// Opened by any element with [data-vv-share] (Home hero, About). Cards and QR codes are built by tools/share_card_build.py.
// The link always points to the public site, so a QR scanned from a local copy still opens something.
const PUB = {
  vivarta: { url: 'https://inzy0.github.io/meridian-4D/', card: '/meridian-4D/img/share/vivarta-share.png', qr: '/meridian-4D/img/share/qr-vivarta.svg' },
  training: { url: 'https://inzy0.github.io/training-4D/', card: '/meridian-4D/img/share/vivarta-share-training.png', qr: '/meridian-4D/img/share/qr-training.svg' },
};
const TEXT = 'Vivarta 4D: open anatomy, movement and training lab, quoted from named open sources. Education and research only.';

function target() {
  const kind = /\/training-4D\//i.test(location.pathname) ? 'training' : 'vivarta';
  return { ...PUB[kind], kind, local: !/\.github\.io$/i.test(location.hostname) };
}

let box = null, lastFocus = null;
function close() { if (!box) return; box.hidden = true; document.removeEventListener('keydown', onKey, true); lastFocus?.focus?.(); }
function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key === 'Tab') { // keep focus inside the panel
    const f = [...box.querySelectorAll('button, a[href], input')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
}
const say = (msg) => { const s = box.querySelector('.vvs-status'); s.textContent = msg; clearTimeout(say.t); say.t = setTimeout(() => { s.textContent = ''; }, 3200); };

async function qrPng(svgUrl) { // the QR as a 1024 px PNG, drawn from the SVG
  const img = new Image(); img.src = svgUrl; await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 1024, 1024);
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
function save(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

function build() {
  box = document.createElement('div'); box.className = 'vv-share'; box.hidden = true;
  box.innerHTML = `<div class="vvs-panel" role="dialog" aria-modal="true" aria-labelledby="vvs-h">
    <button type="button" class="vvs-x" data-x aria-label="Close">✕</button>
    <h3 id="vvs-h">Share Vivarta 4D</h3>
    <img class="vvs-card" alt="Vivarta 4D share card: the Vivarta mark and wordmark, Body · Brain · Movement, and a QR code that opens the site" width="1200" height="630">
    <div class="vvs-row"><input class="vvs-link" readonly aria-label="Link to share"><button type="button" class="vvs-btn" data-copy>Copy link</button></div>
    <div class="vvs-acts">
      <button type="button" class="vvs-btn vvs-main" data-share>Share…</button>
      <button type="button" class="vvs-btn" data-card>Download card (PNG)</button>
      <button type="button" class="vvs-btn" data-qrpng>Download QR (PNG)</button>
      <a class="vvs-btn" data-qrsvg download>Download QR (SVG)</a>
    </div>
    <p class="vvs-note"></p><p class="vvs-status" aria-live="polite"></p></div>`;
  document.body.appendChild(box);
  box.addEventListener('click', async (e) => {
    const t = target();
    if (e.target === box || e.target.closest('[data-x]')) { close(); return; }
    if (e.target.closest('[data-copy]')) {
      try { await navigator.clipboard.writeText(t.url); say('Link copied.'); } catch { box.querySelector('.vvs-link').select(); say('Press Ctrl+C to copy.'); }
    } else if (e.target.closest('[data-card]')) {
      save(await (await fetch(t.card)).blob(), t.kind === 'training' ? 'training-4d-share.png' : 'vivarta-4d-share.png'); say('Card downloaded.');
    } else if (e.target.closest('[data-qrpng]')) {
      save(await qrPng(t.qr), t.kind === 'training' ? 'training-4d-qr.png' : 'vivarta-4d-qr.png'); say('QR code downloaded.');
    } else if (e.target.closest('[data-share]')) {
      try {
        const file = new File([await (await fetch(t.card)).blob()], 'vivarta-4d.png', { type: 'image/png' });
        const data = { title: 'Vivarta 4D', text: TEXT, url: t.url };
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] });
        else if (navigator.share) await navigator.share(data);
        else { await navigator.clipboard.writeText(t.url); say('This browser has no share sheet: link copied instead.'); }
      } catch (err) { if (err?.name !== 'AbortError') say('Sharing did not work here: use Copy link or the downloads.'); }
    }
  });
}

export function openShare() {
  if (!box) build();
  const t = target();
  box.querySelector('.vvs-card').src = t.card;
  box.querySelector('.vvs-link').value = t.url;
  const a = box.querySelector('[data-qrsvg]'); a.href = t.qr; a.download = t.kind === 'training' ? 'training-4d-qr.svg' : 'vivarta-4d-qr.svg';
  box.querySelector('.vvs-note').textContent = t.local
    ? 'You are on this computer’s copy. The link and QR code open the public site.'
    : 'The QR code on the card opens this site. Education and research only.';
  lastFocus = document.activeElement; box.hidden = false;
  document.addEventListener('keydown', onKey, true);
  box.querySelector('[data-share]').focus();
}

if (!window.__vvShareBound) {
  window.__vvShareBound = true;
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-vv-share]'); if (b) { e.preventDefault(); openShare(); } });
}
