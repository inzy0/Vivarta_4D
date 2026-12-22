import('./notes.js').then((m) => m.initNotes()).catch((e) => console.error('notes', e));

let atlasLoaded = false;
let labLoaded = false;
let brainLoaded = false;

function setMode(mode, push = false) {
  if (mode === 'mirror' || mode === 'lab' || mode === 'diag') loadMirror();
  const tab = mode === 'tissue' ? 'atlas' : mode; // Tissue, fascia & chains is the second view of the 3D Atlas tab
  document.querySelectorAll('.tabs button[data-mode], .tg-menu button[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === tab)));
  document.querySelectorAll('main.mode').forEach((m) => { m.hidden = m.id !== `mode-${mode}`; });
  if (mode === 'atlas' && !atlasLoaded) {
    atlasLoaded = true;
    import('./atlas.js').then((m) => m.startAtlas()).catch((e) => {
      document.querySelector('#atlas-status').textContent = `Atlas failed to load: ${e.message}`;
      console.error(e);
    });
  }
  if (mode === 'lab' && !labLoaded) {
    labLoaded = true;
    import('./motion_lab.js').then((m) => m.startMotionLab()).catch((e) => {
      document.querySelector('#lab-status').textContent = `Motion Lab failed to load: ${e.message}`;
      console.error(e);
    });
  }
  if (mode === 'brain' && !brainLoaded) {
    brainLoaded = true;
    import('./brain.js').then((m) => m.startBrain()).catch((e) => { document.querySelector('#brain-status').textContent = `Brain view failed to load: ${e.message}`; console.error(e); });
  }
  if (mode === 'molecular') import('./molecular.js').then((m) => m.startMolecular()).catch((e) => { document.querySelector('#mol-status').textContent = `Body systems failed to load: ${e.message}`; console.error(e); });
  if (mode === 'clinical') import('./clinical.js').then((m) => m.startClinical()).catch((e) => console.error(e));
  if (mode === 'tests') import('./tests.js').then((m) => m.startTests()).catch((e) => console.error(e));
  if (mode === 'injuries') { const iid = decodeURIComponent((location.hash.split('/')[1] || '')); import('./injuries.js').then((m) => m.startInjuries(iid)).catch((e) => console.error(e)); }
  if (mode === 'genome') import('./genome.js').then((m) => m.startGenome()).catch((e) => console.error(e));
  if (mode === 'train') import('./training.js').then((m) => m.startTraining()).catch((e) => { const el = document.querySelector('#tr-main'); if (el) el.innerHTML = `<p class="muted">Training System failed to load: ${e.message}</p>`; console.error(e); });
  if (mode === 'tissue') import('./tissue.js').then((m) => m.startTissue()).catch((e) => { const el = document.querySelector('#tis-status'); if (el) el.textContent = `Tissue Lab failed to load: ${e.message}`; console.error(e); });
  if (mode === 'academy') import('./academy.js').then((m) => m.startAcademy()).catch((e) => console.error(e));
  if (mode === 'nutrition') import('./nutrition.js').then((m) => m.startNutrition()).catch((e) => console.error(e));
  if (mode === 'emergency') import('./emergency.js').then((m) => m.startEmergency()).catch((e) => console.error(e));
  if (mode === 'space') import('./space.js').then((m) => m.startSpace()).catch((e) => console.error(e));
  if (mode === 'life') import('./life.js').then((m) => m.startLife()).catch((e) => { const el = document.querySelector('#life-body'); if (el) el.innerHTML = `<p class="muted">Life failed to load: ${e.message}</p>`; console.error(e); });
  if (mode === 'home') import('./home.js').then((m) => m.startHome()).catch((e) => console.error(e));
  if (mode === 'about') import('./about.js').then((m) => m.startAbout()).catch((e) => console.error(e));
  if (mode === 'ext') import('./extensions.js').then((m) => m.startExtensions()).catch((e) => console.error(e));
  if (mode === 'imaging') import('./imaging.js').then((m) => m.startImaging()).catch((e) => console.error(e));
  if (mode === 'diag') {
    import('./motion_lab.js').then((m) => m.startMotionLab()).then(() => import('./diagnostics.js')).then((d) => d.startDiagnostics()).catch((e) => console.error(e));
  }
  if (location.hash.slice(1).split('/')[0] !== mode) history[push ? 'pushState' : 'replaceState'](null, '', `#${mode}`); // tab clicks add a history entry so Back / Forward step between tabs
  updateNavArrows();
  try { localStorage.setItem('anatomy-lab-mode', mode); } catch { /* storage may be blocked */ }
}

document.querySelectorAll('.tabs button[data-mode], .tg-menu button[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode, true)));
// Back / Forward arrows in the header: the browser's own history (tabs and pages inside tabs), greyed out when there is nowhere to go
function updateNavArrows() {
  const nb = document.querySelector('#nav-back'), nf = document.querySelector('#nav-fwd'); if (!nb || !nf) return;
  const N = window.navigation;
  if (N && 'canGoBack' in N) { nb.disabled = !N.canGoBack; nf.disabled = !N.canGoForward; return; }
  const i = history.state?.navI ?? 0, max = +(sessionStorage.getItem('nav-max') || 0); nb.disabled = history.length <= 1; nf.disabled = i >= max;
}
document.querySelector('#nav-back')?.addEventListener('click', () => history.back());
document.querySelector('#nav-fwd')?.addEventListener('click', () => history.forward());
if (window.navigation && 'canGoBack' in window.navigation) window.navigation.addEventListener('currententrychange', updateNavArrows);
window.addEventListener('popstate', updateNavArrows);
window.addEventListener('hashchange', updateNavArrows);
// the camera module (pose models, 3D engine, scanner, AR) loads only when a camera view is opened: the landing page
// and the reading tabs no longer download it, which matters most on phones and slow connections
let mirrorP = null;
const loadMirror = () => (mirrorP ||= import('./mirror.js').then((m) => { m.initMirrorUI(); return m; }).catch((e) => { mirrorP = null; console.error('mirror', e); }));
document.querySelector('#cam-off-chip')?.addEventListener('click', () => { if (!mirrorP) window.dispatchEvent(new Event('cameras-off-all')); });
import('./site_search.js').then((m) => m.initSearch()).catch((e) => console.error(e));
import('./ask.js').then((m) => m.initAsk()).catch((e) => console.error(e));
import('./mini_player.js').then((m) => m.initPlayer()).catch((e) => console.error(e));
import('./annotate.js').then((m) => m.initAnnotate()).catch((e) => console.error(e));
import('./fold.js').then((m) => m.watchFolds()).catch((e) => console.error('fold', e));
import('./cards.js').then((m) => m.initCards()).catch((e) => console.error('cards', e));
import('./pagenav.js').then((m) => m.initPageNav()).catch((e) => console.error('pagenav', e));
import('./nav_groups.js').then((m) => m.initNavGroups()).catch((e) => console.error('nav', e));
import('./gesture.js').then((m) => m.initGestures()).catch((e) => console.error('gesture', e));
const MODES = ['home', 'mirror', 'lab', 'diag', 'atlas', 'tissue', 'brain', 'molecular', 'clinical', 'tests', 'injuries', 'genome', 'imaging', 'academy', 'train', 'nutrition', 'emergency', 'space', 'life', 'ext', 'about'];
let saved = 'mirror';
try { saved = localStorage.getItem('anatomy-lab-mode') || 'mirror'; } catch { /* ignore */ }
const fromHash = () => MODES.find((m) => m === location.hash.slice(1).split('/')[0]);
setMode(fromHash() || 'home'); // the bare address opens the landing page; a link like /#imaging opens that tab
void saved;
const brand = document.querySelector('#brand-home'); if (brand) { brand.onclick = () => { location.hash = '#home'; }; brand.onkeydown = (e) => { if (e.key === 'Enter') location.hash = '#home'; }; }
window.addEventListener('hashchange', () => { const m = fromHash(); if (m) setMode(m); });
