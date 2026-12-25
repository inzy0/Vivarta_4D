// Brain map -> Brain atlas studio: in-depth cards for the brain atlases its features follow (Cerebrarium, IMAIOS e-Anatomy, H01).
// Data: /rt/brain/studio/atlases.json (tools/ext_atlases_build.py). Every "they say" line is the maker's own words, re-checked on
// its page on the date shown; the video timeline gives the on-screen text and what is visible, observed from the clips
// the owner shared. Nothing from these sites is copied beyond these short quotes; open the links to use them.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function atlasesHtml() {
  return `<section class="card at-sec" id="ext-atlases"><div class="card-h"><h2>🧠 3D brain and imaging atlases, in detail</h2><small id="at-meta">loading…</small></div>
    <p class="fine">Two atlases worth knowing, described in full: what each maker says about it (quoted from their own pages and re-checked on the date shown), the numbers, how the images were made, what it costs, the terms, and a second-by-second walk through a short video of each. Listing is not an endorsement. Both are for learning anatomy, not for decisions about a patient.</p>
    <div id="at-body"></div></section>`;
}

function card(a) {
  const topics = [...new Set(a.said.map((s) => s.topic))];
  const host = (u) => { try { return new URL(u).pathname.replace(/\/$/, '') || '/'; } catch { return u; } };
  return `<article class="at-card" id="at-${esc(a.id)}">
    <header><div><h3><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.name)} ↗</a></h3><p class="fine">${esc(a.kind)} · by ${esc(a.maker)} · <a href="${esc(a.site)}" target="_blank" rel="noopener noreferrer">${esc(new URL(a.site).hostname)} ↗</a></p></div>
      <span class="ext-acc ${/^free/.test(a.access) ? 'ok' : ''}">${esc(a.access)}</span></header>
    <div class="at-nums">${a.numbers.map((n) => `<div><b>${esc(n.value)}</b><span>${esc(n.label)}</span>${n.url ? '' : '<small>from the video</small>'}</div>`).join('')}</div>
    <div class="at-grid">
      <div><h4>In their own words</h4>${topics.map((t) => `<details ${t === topics[0] ? 'open' : ''}><summary>${esc(t)} <small>${a.said.filter((s) => s.topic === t).length}</small></summary>
        ${a.said.filter((s) => s.topic === t).map((s) => `<blockquote class="life-q">“${esc(s.q)}”<cite><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(new URL(s.url).hostname)}${esc(host(s.url))} ↗</a> · checked ${esc(a.checked)}</cite></blockquote>`).join('')}</details>`).join('')}
        ${(a.notes || []).map((n) => `<p class="fine">${esc(n)}</p>`).join('')}</div>
      <div><h4>The video, second by second</h4><p class="fine">${esc(a.video.file)} · ${esc(a.video.creator)} · ${esc(a.video.length)}. ${esc(a.video.note)}</p>
        <ol class="at-tl">${a.video.timeline.map((x) => `<li><span class="at-t">${esc(x.t)}</span><div><p class="at-os">On screen: “${esc(x.on_screen)}”</p><p class="fine">Seen: ${esc(x.seen)}</p></div></li>`).join('')}</ol>
        <p class="fine">Similar in this lab: ${a.similar_here.map((s) => `<a href="${esc(s.hash)}">${esc(s.name)}</a>`).join(' · ')}</p></div>
    </div></article>`;
}

export async function atlasCards(host) {
  const D = await fetch('/Vivarta_4D/rt/brain/studio/atlases.json').then((r) => r.json()).catch(() => null);
  host.innerHTML = D ? `<p class="fine">${D.atlases.length} sources · every quote re-checked on its page on ${esc(D.checked)}</p>${D.atlases.map(card).join('')}` : '<p class="muted">Run tools/ext_atlases_build.py.</p>';
}

export async function bindAtlases(root) {
  const D = await fetch('/Vivarta_4D/rt/brain/studio/atlases.json').then((r) => r.json()).catch(() => null);
  const body = root.querySelector('#at-body'), meta = root.querySelector('#at-meta');
  if (!D) { body.innerHTML = '<p class="muted">Run tools/ext_atlases_build.py.</p>'; meta.textContent = ''; return; }
  meta.textContent = `${D.atlases.length} atlases · checked ${D.checked}`;
  body.innerHTML = D.atlases.map(card).join('');
}
