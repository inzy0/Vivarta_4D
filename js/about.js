// About tab: creator, purpose, education-only notice, privacy and full credits. Kept out of the header so the top of
// every page stays clear (owner request 2026-11-24).
import { CREDITS, LEGAL, SAFETY_LINE } from './credits.js';
import './share_card.js'; // [data-vv-share] opens the share panel

const $ = (s) => document.querySelector(s);

// "Share Vivarta" card: the branded Vivarta QR (made from the logo; built and decode-checked by tools/share_card_build.py)
function shareCard() {
  const training = /\/Vivarta_Training_4D\//i.test(location.pathname);
  const qr = training ? '/Vivarta_4D/img/share/qr-training-logo.svg' : '/Vivarta_4D/img/share/qr-vivarta-logo.svg';
  const url = training ? 'https://inzy0.github.io/Vivarta_Training_4D/' : 'https://inzy0.github.io/Vivarta_4D/';
  const short = url.replace(/^https:\/\//, '').replace(/\/$/, '');
  const name = training ? 'training-4d-qr' : 'vivarta-4d-qr';
  return `<section class="card about-share" id="about-share">
    <button type="button" class="about-qr" data-vv-share aria-haspopup="dialog" aria-label="Open the share panel">
      <img src="${qr}" alt="Vivarta QR code: scan to open ${short}" width="220" height="220" loading="lazy"></button>
    <div><small class="mini">Share</small><h2>Scan, share, download</h2>
      <p>The Vivarta QR code is made from the logo: gradient dots, corner eyes drawn as the mark's ring and node, and the mark in the centre. Scan it with a phone camera to open <a href="${url}" target="_blank" rel="noopener">${short}</a>.</p>
      <div class="about-share-acts">
        <button type="button" class="vv-share-btn vv-share-sm" data-vv-share aria-haspopup="dialog">Share…</button>
        <button type="button" class="vv-share-btn vv-share-sm" data-vv-qrpng>Download QR (PNG)</button>
        <a class="vv-share-btn vv-share-sm" href="${qr}" download="${name}.svg">Download QR (SVG)</a>
      </div>
      <p class="fine">Clicking the Vivarta logo anywhere on the site opens the same QR code. Its error correction is set high, so it still scans with the logo in the middle.</p></div>
  </section>`;
}

export function startAbout() {
  const host = $('#about-body'); if (!host || host.dataset.ok) return; host.dataset.ok = '1';
  const pub = !!window.__STATIC_SITE;
  const img = document.querySelector('.author img')?.getAttribute('src') || '/Vivarta_4D/img/author.jpg';
  host.innerHTML = `
  <p class="safety-line" role="note">${SAFETY_LINE}. <a href="#about" data-jump="terms">Terms of use</a> · <a href="#about" data-jump="credits">Credits and licences</a></p>
  <section class="card about-hero">
    <img class="about-photo" src="${img}" alt="Inzamam Shaikh" width="120" height="120">
    <div><small class="mini">Created by</small><h2>Inzamam Shaikh</h2>
      <p><a href="https://www.linkedin.com/in/dr-inzamam-shaikh-pt-05059a199/" target="_blank" rel="noopener noreferrer">LinkedIn profile</a></p>
      <p class="fine">Vivarta 4D and Training 4D: anatomy, movement and training, built from openly licensed sources and the creator's own training system.</p></div>
  </section>
  ${shareCard()}
  <section class="card"><div class="card-h"><h2>What this is for</h2></div>
    <p>Learning and research in anatomy, biomechanics and training: a live skeletal mirror and Motion Lab 4D, a layer-by-layer 3D atlas with tissue, fascia and fascial chains, imaging, body systems, DNA to protein, clinical reading, and the Training 4D system (library, programs, divisions, performance, builder).</p>
    <p><b>Education and research only.</b> It is not a medical device, gives no diagnosis and is not medical advice. Overlays sit on surface landmarks and one reference anatomy. Forces and moments are estimates from mechanics, not measurements. If you have pain, an injury or a concern, see a qualified clinician.</p>
    <p class="fine">Text from sources is quoted unchanged with its licence and citation. No AI model writes any of the content shown here.</p></section>
  <section class="card"><div class="card-h"><h2>Privacy</h2></div>
    <ul>
      <li>The camera runs on your own device (MediaPipe in the browser). No frames leave it.</li>
      <li>Notes, labels, recordings, your profile, athletes and builder work stay in this browser${pub ? '' : ' or on this computer'}; accounts are on-device only, and you can export or import a backup.</li>
      ${pub ? '<li>This public copy runs Training 4D in your browser on a privacy-cleaned copy of the workbook. Nothing you enter is sent anywhere.</li>' : ''}
      ${pub && window.__GOOGLE_CLIENT_ID ? '<li>Sign in with Google (optional) uses Google Identity Services: Google confirms who you are and the page keeps your name, email and picture in this browser only, to keep your data apart. This site has no server and receives nothing; Google’s own privacy policy covers the sign-in itself. Sign-in does not sync between devices: use Export / Import.</li>' : ''}
      <li>The Ask window (Ctrl+I) answers from passages stored with the site. Live web results are fetched by your browser from Europe PMC and Wikipedia, and the external-AI buttons open those services in a new tab under their own terms; this site stores none of it beyond your recent questions in this browser.</li>
      <li>Form check (Training 4D): the video you choose is read by your browser and never uploaded or saved; tracking, scores, the exported video and the report are made on your device.</li>
    </ul></section>
  <section class="card legal" id="about-terms"><div class="card-h"><h2>Terms, licences and your safety</h2></div>${LEGAL}</section>
  <section class="card" id="about-credits"><div class="card-h"><h2>Credits and licences</h2></div>
    <p class="fine">Every platform, library, dataset, model and author whose work appears here, grouped by section. Open a group to read it; each item also carries its own credit where it is shown.</p>${CREDITS}</section>
  <p class="fine">Free and non-commercial.</p>`;
  host.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault(); const t = host.querySelector('#about-' + a.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
