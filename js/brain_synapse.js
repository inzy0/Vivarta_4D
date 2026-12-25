// Brain map -> Brain atlas studio -> "Synapse to ions": the deep end of the zoom ladder
// (whole brain -> cortex and real cells (H01) -> dendrite and spines -> one synapse -> ion channels in the membrane).
// The last three levels are a LABELLED SCHEMATIC drawn in three.js: shapes show the parts the text names, they are not to
// scale and not a reconstruction (real reconstructed cells are in the "Cortex to cells (H01)" tab). Every sentence shown
// is quoted verbatim from OpenStax Anatomy and Physiology (Betts et al., Rice University, CC BY 4.0), chapters 3, 4 and 12;
// the voltage trace is drawn through the values that text states (-70, -55, +30 mV, about 2 ms), not recorded or simulated.
// Nothing is written by a model. Education only.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SRC = 'OpenStax Anatomy and Physiology (Betts et al.), CC BY 4.0';

// ------------------------------------------------------------------ quoted text (verbatim, OpenStax A&P)
const Q = {
  neuron: ['12.2', 'The other processes of the neuron are dendrites, which receive information from other neurons at specialized areas of contact called synapses. The dendrites are usually highly branched processes, providing locations for other neurons to communicate with the cell body. Information flows through a neuron from the dendrites, across the cell body, and down the axon.'],
  synapse: ['4.5', 'The synapse is the gap between nerve cells, or between a nerve cell and its target, for example, a muscle or a gland, across which the impulse is transmitted by chemical compounds known as neurotransmitters.'],
  ca: ['12.5', 'When an action potential reaches the axon terminals, voltage-gated Ca2+ channels in the membrane of the synaptic end bulb open. The concentration of Ca2+ increases inside the end bulb, and the Ca2+ ion associates with proteins in the outer surface of neurotransmitter vesicles.'],
  fuse: ['12.5', 'The Ca2+ facilitates the merging of the vesicle with the presynaptic membrane so that the neurotransmitter is released through exocytosis into the small gap between the cells, known as the synaptic cleft.'],
  bind: ['12.5', 'Once in the synaptic cleft, the neurotransmitter diffuses the short distance to the postsynaptic membrane and can interact with neurotransmitter receptors. Receptors are specific for the neurotransmitter, and the two fit together like a key and lock.'],
  iono: ['12.5', 'Neurotransmitters bind to one of two classes of receptors at the cell surface, ionotropic or metabotropic. Ionotropic receptors are ligand-gated ion channels, such as the nicotinic receptor for acetylcholine or the glycine receptor.'],
  clear: ['Fig. 12.27', 'The neurotransmitter is cleared from the synapse either by enzymatic degradation, neuronal reuptake, or glial reuptake.'],
  rest: ['12.4', 'With the ions distributed across the membrane at these concentrations, the difference in charge is measured at -70 mV, the value described as the resting membrane potential.'],
  leak: ['12.4', 'Leakage channels allow Na+ to slowly move into the cell or K+ to slowly move out, and the Na+/K+ pump restores them.'],
  ligand: ['12.4', 'A ligand-gated channel opens because a signaling molecule, a ligand, binds to the extracellular region of the channel. This type of channel is also known as an ionotropic receptor because when the ligand, known as a neurotransmitter in the nervous system, binds to the protein, ions cross the membrane changing its charge.'],
  thresh: ['12.4', 'The channels that start depolarizing the membrane because of a stimulus help the cell to depolarize from -70 mV to -55 mV. Once the membrane reaches that voltage, the voltage-gated Na+ channels open. This is what is known as the threshold.'],
  peak: ['12.4', 'The membrane potential will reach +30 mV by the time sodium has entered the cell.'],
  nagates: ['12.4', 'The voltage-gated Na+ channel actually has two gates. One is the activation gate, which opens when the membrane potential crosses -55 mV. The other gate is the inactivation gate, which closes after a specific period of time—on the order of a fraction of a millisecond.'],
  k: ['12.4', 'The voltage-gated K+ channel has only one gate, which is sensitive to a membrane voltage of -50 mV. However, it does not open as quickly as the voltage-gated Na+ channel does.'],
  hyper: ['12.4', 'Potassium continues to leave the cell for a short while and the membrane potential becomes more negative, resulting in the hyperpolarizing overshoot. Then the channel closes again and the membrane can return to the resting potential because of the ongoing activity of the non-gated channels and the Na+/K+ pump.'],
  pump: ['3.1', 'The negative electrical gradient is maintained because each Na+/K+ pump moves three Na+ ions out of the cell and two K+ ions into the cell for each ATP molecule that is used.'],
  time: ['12.4', 'All of this takes place within approximately 2 milliseconds. While an action potential is in progress, another one cannot be initiated. That effect is referred to as the refractory period.'],
};

const CSS = `.sy-ladder{display:flex;flex-wrap:wrap;gap:6px;align-items:stretch;margin:8px 0}
.sy-ladder button{display:flex;flex-direction:column;align-items:flex-start;gap:1px;border:1px solid var(--line);background:color-mix(in srgb,var(--bg) 60%,transparent);color:var(--text);border-radius:10px;padding:6px 11px;cursor:pointer;position:relative}
.sy-ladder button small{color:var(--muted);font-size:11px}.sy-ladder button.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 16%,transparent)}
.sy-ladder .sy-arr{position:absolute;left:-9px;top:50%;transform:translateY(-50%);color:var(--muted)}.sy-ladder button.primary{justify-content:center;color:#02101d}
.sy-wrap{position:relative;height:clamp(380px,62vh,640px);border-radius:12px;overflow:hidden;border:1px solid var(--line);background:radial-gradient(700px 420px at 50% 40%,var(--bg2) 0%,#050a14 70%)}
.sy-3d{width:100%;height:100%;display:block;touch-action:none}.sy-lbls{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.sy-lbl{position:absolute;left:0;top:0;font-size:11.5px;color:#eef3ff;background:rgba(6,12,24,.72);border:1px solid rgba(255,255,255,.18);border-radius:6px;padding:1px 6px;white-space:nowrap;margin:-10px 0 0 6px}
.sy-bar{position:absolute;left:8px;right:8px;bottom:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:rgba(6,12,24,.66);border-radius:10px;padding:6px 8px;color:#eef3ff}
.sy-bar .fine{color:#dfe6f5}.sy-stage{font-weight:600}.sy-trace{position:absolute;right:8px;top:8px;width:300px;max-width:46%;height:120px;background:rgba(6,12,24,.72);border-radius:8px}
.sy-q{margin:10px 0;padding:10px 14px;border-left:3px solid var(--accent);background:color-mix(in srgb,var(--accent) 7%,transparent);border-radius:0 10px 10px 0;font-size:14px;line-height:1.5}
.sy-q cite{display:block;margin-top:4px;font-size:11.5px;color:var(--muted);font-style:normal}
@media (max-width:640px){.sy-ladder .sy-arr{display:none}.sy-wrap{height:62vh}.sy-lbl{font-size:10px}.sy-trace{width:200px;height:90px}}`;

// zoom ladder: the first two levels live in the studio's other tabs
const LEVELS = [
  ['brain', 'Whole brain', 'MRI + 3D tab'], ['cells', 'Cortex & real cells', 'H01 tab'],
  ['dend', 'Dendrite & spines', 'schematic'], ['syn', 'One synapse', 'schematic'], ['ion', 'Ion channels', 'schematic'],
];
const CAM = { dend: [V(9, 7, 26), V(0, 2.4, 0)], syn: [V(4.2, 5.2, 7.4), V(0, 4.3, 0)], ion: [V(60, 3.2, 14), V(60, 0, 0)] };

export function synapseView(el, studio) {
  if (!document.getElementById('sy-css')) { const st = document.createElement('style'); st.id = 'sy-css'; st.textContent = CSS; document.head.appendChild(st); }
  el.innerHTML = `<p class="fine"><b>Zoom from the whole brain down to single ions.</b> The first two steps open the studio's real data (the MRI brain, then real reconstructed human cortical cells from H01). The last three are a <b>labelled schematic</b>: drawn to show the parts the textbook names, <b>not to scale and not a reconstruction</b>. Press <b>Fire</b> to play each step slowed down; every caption is quoted from ${esc(SRC)}.</p>
    <div class="sy-ladder">${LEVELS.map(([k, n, s], i) => `<button data-lv="${k}">${i ? '<span class="sy-arr">›</span>' : ''}<b>${n}</b><small>${s}</small></button>`).join('')}<button data-lv="all" class="primary small">▶ Zoom all the way</button></div>
    <div class="sy-wrap"><canvas class="sy-3d"></canvas><div class="sy-lbls"></div>
      <div class="sy-bar"><button data-fire class="primary small">⚡ Fire</button><button data-pause class="ghost-btn">Pause</button><label class="fine">Speed <select data-spd><option value="0.5">slow</option><option value="1" selected>normal</option><option value="2">fast</option></select></label><span class="fine sy-stage"></span></div>
      <canvas class="sy-trace" width="300" height="120" hidden></canvas></div>
    <blockquote class="sy-q"></blockquote>
    <p class="fine muted">Schematic sizes and timing are illustrative: the textbook gives the voltages (−70 mV rest, −55 mV threshold, +30 mV peak) and "approximately 2 milliseconds" for an action potential; the synapse steps here are slowed down so each can be seen. Real cell shapes: the H01 tab. Source: ${esc(SRC)}, quoted verbatim, chapters 3.1, 4.5, 12.2, 12.4 and 12.5.</p>
    <p class="fine">Keep learning: <a href="#ext">Extensions → Neuroscience learning</a> (open courses such as Neuromatch Academy, free textbooks, and connectome explorers like H01, MICrONS and FlyWire).</p>`;
  const cv = el.querySelector('.sy-3d'), lblHost = el.querySelector('.sy-lbls'), qEl = el.querySelector('.sy-q'), stEl = el.querySelector('.sy-stage'), tr = el.querySelector('.sy-trace');
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
  const oc = new OrbitControls(cam, cv); oc.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x302838, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(6, 12, 9); scene.add(dl);
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05, ...o });
  const glass = (c, op) => mat(c, { transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });
  const LB = []; const label = (name, p, lv) => LB.push({ name, p, lv });
  const rnd = mulberry(7);

  // ---------------------------------------------------------- dendrite with spines, an axon with its bouton on one spine
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 26, 32), mat(0xd9a7c7)); shaft.rotation.z = Math.PI / 2; scene.add(shaft);
  label('Dendrite (receives)', V(-9, -1.3, 0), 'dend');
  const spines = new THREE.Group(); scene.add(spines);
  for (let i = 0; i < 34; i++) {
    const x = -12 + (i / 33) * 24, a = rnd() * Math.PI * 2; if (Math.abs(x) < 1.2 && Math.sin(a) > 0.3) continue;
    const dir = V(0, Math.sin(a), Math.cos(a)), len = 1.1 + rnd() * 0.9;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, len, 10), mat(0xd9a7c7)); neck.position.copy(dir.clone().multiplyScalar(1 + len / 2)).setX(x); neck.quaternion.setFromUnitVectors(V(0, 1, 0), dir); spines.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42 + rnd() * 0.2, 16, 12), mat(0xe7b6d4)); head.position.copy(dir.clone().multiplyScalar(1 + len + 0.35)).setX(x); spines.add(head);
  }
  label('Dendritic spines', V(7, 2.6, 1.6), 'dend');
  // featured spine at x = 0 pointing up (+y): neck 1 -> 3.1, head centre 3.55
  const fNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 14), mat(0xd9a7c7)); fNeck.position.set(0, 2.05, 0); scene.add(fNeck);
  const headR = 0.9, headY = 3.4; const fHead = new THREE.Mesh(new THREE.SphereGeometry(headR, 32, 24), glass(0xe7b6d4, 0.42)); fHead.position.set(0, headY, 0); scene.add(fHead);
  const cleft = 0.16, bR = 1.15, bY = headY + headR + cleft + bR;
  const bouton = new THREE.Mesh(new THREE.SphereGeometry(bR, 36, 28), glass(0x8fd3ff, 0.3)); bouton.position.set(0, bY, 0); scene.add(bouton);
  const axCurve = new THREE.CatmullRomCurve3([V(-14, 9.5, -3), V(-7, 8.5, -1.5), V(-2.2, bY + 0.7, 0), V(0, bY, 0)]);
  const axon = new THREE.Mesh(new THREE.TubeGeometry(axCurve, 60, 0.32, 12), mat(0x8fd3ff)); scene.add(axon);
  label('Axon of another neuron', V(-9, 9.6, -2), 'dend'); label('Synapse', V(0.6, headY + headR + 0.5, 1.2), 'dend');
  // synapse level parts
  const vesG = new THREE.Group(); scene.add(vesG); const ves = [];
  const vesM = mat(0xfff1b8, { emissive: 0x5a4400, emissiveIntensity: 0.3 });
  for (let i = 0; i < 46; i++) {
    let p; do { p = V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).multiplyScalar(bR * 0.78); } while (p.length() > bR * 0.78 || p.y > 0.4);
    const docked = i < 8, home = docked ? V(Math.cos(i * 0.785) * 0.42, -bR + 0.17, Math.sin(i * 0.785) * 0.42) : p;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), vesM); m.position.copy(home).add(V(0, bY, 0)); vesG.add(m); ves.push({ m, home: m.position.clone(), docked });
  }
  label('Synaptic vesicles (neurotransmitter)', V(-0.7, bY - 0.1, 0.4), 'syn');
  for (const [x, z, r] of [[0.45, -0.25, 0.5], [-0.35, 0.3, -0.6]]) {
    const mi = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 6, 14), mat(0xff8a5c)); mi.position.set(x, bY + 0.55, z); mi.rotation.set(r, 0, 1.2); scene.add(mi);
  }
  label('Mitochondrion', V(0.5, bY + 0.62, -0.25), 'syn');
  const caM = mat(0x6fe39a, { emissive: 0x0b4a22, emissiveIntensity: 0.4 }), caCh = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, p = V(Math.cos(a) * 0.78, bY - Math.sqrt(bR * bR - 0.61), Math.sin(a) * 0.78); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 10), caM); c.position.copy(p); c.lookAt(V(0, bY, 0)); c.rotateX(Math.PI / 2); scene.add(c); caCh.push(p); }
  label('Voltage-gated Ca²⁺ channels', V(0.85, bY - 0.95, 0.4), 'syn');
  label('Presynaptic end bulb (axon terminal)', V(0.2, bY + 1.25, 0), 'syn');
  const psd = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), mat(0x8a2a4a)); psd.position.set(0, headY + headR - 0.08, 0); scene.add(psd);
  const recM = mat(0xb48cff, { emissive: 0x2a1060, emissiveIntensity: 0.3 }), rec = [];
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.18 + 0.38 * ((i * 0.37) % 1); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8), recM.clone()); m.position.set(Math.cos(a) * r, headY + headR + 0.02, Math.sin(a) * r); scene.add(m); rec.push(m); }
  label('Receptors on the postsynaptic membrane', V(-0.75, headY + headR - 0.35, 0.6), 'syn');
  label('Synaptic cleft', V(1.25, headY + headR + cleft / 2 + 0.12, 0), 'syn');
  label('Dendritic spine (postsynaptic)', V(0.9, headY - 0.3, 0), 'syn');
  const glia = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-2.6, headY + 1.5, 0.4), V(-1.6, headY + 1.2, -1.0), V(0, headY + 1.05, -1.5), V(1.6, headY + 1.2, -1.0), V(2.6, headY + 1.6, 0.3)]), 48, 0.33, 12), glass(0x7fdc8c, 0.5)); scene.add(glia);
  label('Astrocyte process (glial reuptake)', V(2.3, headY + 1.75, -0.6), 'syn');
  // transmitter, Ca2+ and spine Na+ particles
  const NT = 160, ntPos = new Float32Array(NT * 3), ntG = new THREE.BufferGeometry(); ntG.setAttribute('position', new THREE.BufferAttribute(ntPos, 3));
  const nt = new THREE.Points(ntG, new THREE.PointsMaterial({ color: 0xffe066, size: 0.06 })); nt.visible = false; scene.add(nt);
  const ntD = Array.from({ length: NT }, (_, i) => ({ v: i % 8, to: rec[i % rec.length].position.clone(), fate: i % 3, j: V(rnd() - 0.5, 0, rnd() - 0.5).multiplyScalar(0.5) }));
  const CA = 60, caPos = new Float32Array(CA * 3), caG = new THREE.BufferGeometry(); caG.setAttribute('position', new THREE.BufferAttribute(caPos, 3));
  const caPts = new THREE.Points(caG, new THREE.PointsMaterial({ color: 0x6fe39a, size: 0.07 })); caPts.visible = false; scene.add(caPts);
  const NA = 60, naPos = new Float32Array(NA * 3), naG = new THREE.BufferGeometry(); naG.setAttribute('position', new THREE.BufferAttribute(naPos, 3));
  const naPts = new THREE.Points(naG, new THREE.PointsMaterial({ color: 0xffa94d, size: 0.07 })); naPts.visible = false; scene.add(naPts);
  const spike = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6a0, transparent: true, opacity: 0.85 })); spike.visible = false; scene.add(spike);

  // ---------------------------------------------------------- ion-channel membrane patch (placed at x = 60)
  const IX = 60, ion = new THREE.Group(); ion.position.set(IX, 0, 0); scene.add(ion);
  const W = 16, Dp = 7, lip = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), mat(0xc9d3e6), 2 * 48 * 20), m4 = new THREE.Matrix4(); let li = 0;
  const holes = [-6, -3, 0, 3, 6];
  for (const y of [0.75, -0.75]) for (let i = 0; i < 48; i++) for (let k = 0; k < 20; k++) { const x = -W / 2 + (i + 0.5) * W / 48, z = -Dp / 2 + (k + 0.5) * Dp / 20; if (holes.some((h) => Math.hypot(x - h, z) < 0.85)) continue; m4.makeTranslation(x, y, z); lip.setMatrixAt(li++, m4); }
  lip.count = li; ion.add(lip);
  const core = new THREE.Mesh(new THREE.BoxGeometry(W, 1.3, Dp), glass(0xe8d9a8, 0.35)); ion.add(core);
  const ch = {};
  const chan = (key, x, col, name) => { const g = new THREE.Group(); g.position.set(x, 0, 0); for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.1, 12), mat(col)); s.position.set(Math.cos(i * Math.PI / 2 + 0.78) * 0.45, 0, Math.sin(i * Math.PI / 2 + 0.78) * 0.45); g.add(s); } ion.add(g); ch[key] = g; label(name, V(IX + x, 1.55, 0.2), 'ion'); return g; };
  chan('leak', -6, 0x9aa7b8, 'Leakage channel');
  const na = chan('na', -3, 0xffa94d, 'Voltage-gated Na⁺ channel');
  const actG = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), mat(0xff6b3d)); actG.position.set(0, 1.12, 0); na.add(actG);
  const inG = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), mat(0x7a2e8a)); inG.position.set(0, -1.6, 0.9); na.add(inG);
  label('activation gate', V(IX - 2.2, 1.0, 0.9), 'ion'); label('inactivation gate', V(IX - 2.2, -1.75, 1.1), 'ion');
  const kc = chan('k', 0, 0xb48cff, 'Voltage-gated K⁺ channel');
  const kG = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), mat(0x7b4fd6)); kG.position.set(0, -1.12, 0); kc.add(kG);
  chan('lig', 3, 0x6fd6e3, 'Ligand-gated channel');
  const ligSite = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(0xffe066)); ligSite.position.set(0.6, 1.45, 0); ch.lig.add(ligSite); ligSite.visible = false;
  const pump = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 1.4), mat(0x58c08a)); pump.position.set(6, 0, 0); ion.add(pump); label('Na⁺/K⁺ pump (uses ATP)', V(IX + 6, 1.7, 0.2), 'ion');
  label('Outside the cell', V(IX - 7.5, 3.6, 0), 'ion'); label('Inside the cell', V(IX - 7.5, -3.6, 0), 'ion'); label('Membrane (lipid bilayer)', V(IX + 7.4, 0.3, 3.2), 'ion');
  const ionM = (c) => new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), mat(c, { emissive: c, emissiveIntensity: 0.25 }), 90);
  const naI = ionM(0xffa94d), kI = ionM(0xb48cff); ion.add(naI); ion.add(kI);
  const naS = Array.from({ length: 90 }, (_, i) => ({ p: V(-W / 2 + rnd() * W, i < 78 ? 1.6 + rnd() * 2.4 : -1.6 - rnd() * 2.2, -Dp / 2 + rnd() * Dp), v: V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6), mv: null }));
  const kS = Array.from({ length: 90 }, (_, i) => ({ p: V(-W / 2 + rnd() * W, i < 78 ? -1.6 - rnd() * 2.4 : 1.6 + rnd() * 2.2, -Dp / 2 + rnd() * Dp), v: V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6), mv: null }));
  label('Na⁺ (mostly outside)', V(IX - 4.8, 3.9, -2.4), 'ion'); label('K⁺ (mostly inside)', V(IX + 1.5, -3.9, -2.4), 'ion');

  // ---------------------------------------------------------- labels
  lblHost.innerHTML = LB.map((l, i) => `<span class="sy-lbl" data-i="${i}">${esc(l.name)}</span>`).join('');
  const lblEls = [...lblHost.children];

  // ---------------------------------------------------------- state, camera glides, timelines
  const S = { lv: 'syn', run: null, t: 0, pause: false, spd: 1, glide: null, tour: null };
  const quote = (k) => { const [ch, t] = Q[k]; qEl.innerHTML = `“${esc(t)}”<cite>${esc(SRC)}, ${ch.startsWith('Fig') ? ch : 'section ' + ch}</cite>`; };
  const go = (lv, instant) => {
    if (lv === 'brain' || lv === 'cells') { studio?.tab?.(lv === 'brain' ? 'view' : 'cells'); return; }
    S.lv = lv; el.querySelectorAll('[data-lv]').forEach((b) => b.classList.toggle('on', b.dataset.lv === lv));
    const [p0, t] = CAM[lv], asp = cam.aspect || 1.6, p = t.clone().add(p0.clone().sub(t).multiplyScalar(Math.max(1, 1.45 / asp))); // tall phone screens: step back so the width fits
    if (instant) { cam.position.copy(p); oc.target.copy(t); } else S.glide = { p0: cam.position.clone(), t0: oc.target.clone(), p, t, s: 0 };
    tr.hidden = lv !== 'ion'; stop(); quote(lv === 'dend' ? 'neuron' : lv === 'syn' ? 'synapse' : 'rest'); stEl.textContent = lv === 'ion' ? 'At rest: −70 mV' : '';
    if (lv === 'ion') drawTrace(0);
  };
  // synapse: [start, end, quote key, stage text]
  const SYN = [[0, 1.4, 'synapse', '1 · An action potential travels down the axon'], [1.4, 2.8, 'ca', '2 · Ca²⁺ channels open, Ca²⁺ enters'], [2.8, 4.2, 'fuse', '3 · Vesicles fuse: transmitter released'],
    [4.2, 6.0, 'bind', '4 · Transmitter crosses the cleft and binds receptors'], [6.0, 7.4, 'iono', '5 · Ionotropic receptors let ions into the spine'], [7.4, 9.6, 'clear', '6 · Cleared: enzymes, reuptake, glia']];
  // action potential, OpenStax Fig 12.24 stages; voltages only where the text gives them
  const AP = [[0, 1.6, 'rest', '1 · At rest −70 mV', -70, -70], [1.6, 3.2, 'thresh', '2 · Stimulus: depolarizes to −55 mV (threshold)', -70, -55], [3.2, 4.8, 'nagates', '3 · Na⁺ channels open: rapid rise toward +30 mV', -55, 30],
    [4.8, 6.4, 'k', '4 · Na⁺ inactivation gate closes, K⁺ channels open: repolarization', 30, -70], [6.4, 8.0, 'hyper', '5 · K⁺ keeps leaving: hyperpolarization', -70, null], [8.0, 9.6, 'pump', '6 · Back to rest; the Na⁺/K⁺ pump restores the gradients', null, -70]];
  const stop = () => { S.run = null; S.t = 0; resetSyn(); resetIon(); };
  const fire = () => { if (S.lv === 'dend') go('syn'); S.run = S.lv === 'ion' ? AP : SYN; S.t = 0; S.stage = -1; };
  el.querySelector('[data-fire]').onclick = fire;
  el.querySelector('[data-pause]').onclick = (e) => { S.pause = !S.pause; e.target.textContent = S.pause ? 'Resume' : 'Pause'; };
  el.querySelector('[data-spd]').onchange = (e) => (S.spd = +e.target.value);
  el.querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => (b.dataset.lv === 'all' ? tour() : go(b.dataset.lv))));
  function tour() { go('dend'); S.tour = [[2.6, () => { go('syn'); }], [5.2, fire], [15.5, () => go('ion')], [18.2, fire]]; S.tourT = 0; }

  function resetSyn() { ves.forEach((v) => { v.m.position.copy(v.home); v.m.scale.setScalar(1); v.m.visible = true; }); nt.visible = caPts.visible = naPts.visible = spike.visible = false; rec.forEach((r) => r.material.emissiveIntensity = 0.3); }
  function resetIon() { actG.position.y = 1.12; actG.rotation.z = 0; inG.position.set(0, -1.6, 0.9); kG.rotation.z = 0; naS.forEach((s) => (s.mv = null)); kS.forEach((s) => (s.mv = null)); ligSite.visible = false; }
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  function synStep(t) {
    const tipA = axCurve.getPoint(Math.min(1, t / 1.4)); spike.visible = t < 1.5; spike.position.copy(tipA);
    caPts.visible = t > 1.4 && t < 4.4;
    for (let i = 0; i < CA; i++) { const c = caCh[i % caCh.length], f = sm((t - 1.4 - (i % 10) * 0.08) / 1.2); const p = c.clone().lerp(V(c.x * 0.5, bY - 0.55 + (i % 7) * 0.05, c.z * 0.5), f); caPos.set([p.x, p.y - (1 - f) * 0.25, p.z], i * 3); }
    caG.attributes.position.needsUpdate = true;
    ves.forEach((v, i) => { if (!v.docked) return; const f = sm((t - 2.8 - i * 0.06) / 0.9); v.m.position.copy(v.home).add(V(0, -0.1 * f, 0)); v.m.scale.setScalar(1 - 0.9 * f); v.m.visible = f < 0.98 || t > 8.8; if (t > 8.8) { const g = sm((t - 8.8) / 0.7); v.m.position.copy(v.home); v.m.scale.setScalar(g); } });
    nt.visible = t > 3.0 && t < 9.4;
    const cy = headY + headR + cleft * 0.5;
    for (let i = 0; i < NT; i++) {
      const d = ntD[i], src = ves[d.v].home.clone().setY(bY - bR + 0.02), f = sm((t - 3.2 - (i % 20) * 0.03) / 1.6);
      let p = src.clone().lerp(d.to.clone().add(V(0, 0.1, 0)), f).add(d.j.clone().multiplyScalar(Math.sin(f * Math.PI) * 0.6)); p.y = Math.max(p.y, cy - cleft * 0.45);
      if (t > 7.4) { const g = sm((t - 7.4) / 1.8); const dst = d.fate === 0 ? src.clone().add(V(0, 0.15, 0)) : d.fate === 1 ? V(d.to.x * 2.4, headY + 1.1, -1.4) : p.clone(); p = p.lerp(dst, g); if (d.fate === 2 && g > 0.5 && (i % 2)) p.set(0, -99, 0); }
      ntPos.set([p.x, p.y, p.z], i * 3);
    }
    ntG.attributes.position.needsUpdate = true;
    rec.forEach((r) => (r.material.emissiveIntensity = t > 4.6 && t < 8 ? 1.4 : 0.3));
    naPts.visible = t > 6 && t < 8.6;
    for (let i = 0; i < NA; i++) { const r = rec[i % rec.length].position, f = sm((t - 6 - (i % 12) * 0.05) / 1.6); naPos.set([r.x * (1 - 0.4 * f), r.y + 0.2 - f * 1.3, r.z * (1 - 0.4 * f)], i * 3); }
    naG.attributes.position.needsUpdate = true;
  }
  function ionStep(t, dt) {
    const naOpen = t > 3.2 && t < 4.8, inact = t > 4.6 && t < 8.0, kOpen = t > 4.9 && t < 7.9, pumpOn = t > 8.0;
    actG.rotation.z = naOpen || inact ? -1.2 : 0; actG.position.y = naOpen || inact ? 1.35 : 1.12;
    inG.position.lerp(inact ? V(0, -1.05, 0) : V(0, -1.6, 0.9), 0.15);
    kG.rotation.z = kOpen ? 1.2 : 0; ligSite.visible = t > 1.6 && t < 3.4;
    const flow = (arr, x, down, n, tag) => { let c = arr.filter((s) => s.mv === tag).length; for (const s of arr) { if (c >= n) break; if (s.mv || (down ? s.p.y < 1 : s.p.y > -1)) continue; s.mv = tag; s.f = 0; s.a = s.p.clone(); s.b = V(x, down ? -2.3 : 2.3, (rnd() - 0.5) * 0.4); c++; } };
    if (t > 1.6 && t < 3.2) flow(naS, 3, true, 6, 'lig');
    if (naOpen) flow(naS, -3, true, 22, 'na');
    if (kOpen) flow(kS, 0, false, 24, 'k');
    if (pumpOn) { flow(naS, 6, false, 9, 'pumpNa'); flow(kS, 6, true, 6, 'pumpK'); }
    flow(naS, -6, true, 1, 'leakNa'); flow(kS, -6, false, 1, 'leakK');
    const upd = (arr, im) => { arr.forEach((s, i) => {
      if (s.mv) { s.f += dt * (s.mv.startsWith('leak') ? 0.25 : 0.9); const f = sm(s.f), mid = V(s.b.x, 0, 0); s.p.copy(f < 0.5 ? s.a.clone().lerp(mid.clone().setY(s.a.y > 0 ? 1.2 : -1.2), f * 2) : mid.clone().setY(s.b.y > 0 ? -1.2 : 1.2).lerp(s.b, (f - 0.5) * 2)); if (s.f >= 1) { s.mv = null; s.v.set(rnd() - 0.5, (s.b.y > 0 ? 1 : -1) * 0.4, rnd() - 0.5); } }
      else { s.p.addScaledVector(s.v, dt); const up = s.p.y > 0; if (Math.abs(s.p.y) < 1.5) { s.p.y = up ? 1.5 : -1.5; s.v.y *= -1; } if (Math.abs(s.p.y) > 4.4) { s.p.y = up ? 4.4 : -4.4; s.v.y *= -1; } if (Math.abs(s.p.x) > W / 2) s.v.x *= -1; if (Math.abs(s.p.z) > Dp / 2) s.v.z *= -1; }
      m4.makeTranslation(s.p.x, s.p.y, s.p.z); im.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = true; };
    upd(naS, naI); upd(kS, kI);
  }
  // voltage trace through the quoted values; hyperpolarization drawn below -70 without a number (the text gives none)
  const vAt = (t) => { if (t < 1.6) return -70; if (t < 3.2) return -70 + 15 * sm((t - 1.6) / 1.6); if (t < 4.8) return -55 + 85 * sm((t - 3.2) / 1.6); if (t < 6.4) return 30 - 100 * sm((t - 4.8) / 1.6); if (t < 8.0) return -70 - 10 * Math.sin(Math.PI * (t - 6.4) / 3.2); return -80 + 10 * sm((t - 8.0) / 1.6); };
  function drawTrace(t) {
    const g = tr.getContext('2d'), w = tr.width, h = tr.height, y = (v) => h - 14 - ((v + 90) / 130) * (h - 24), x = (s) => 30 + (s / 9.6) * (w - 40);
    g.clearRect(0, 0, w, h); g.font = '10px system-ui'; g.fillStyle = 'rgba(200,210,230,.8)'; g.strokeStyle = 'rgba(200,210,230,.25)';
    for (const [v, n] of [[30, '+30'], [-55, '−55'], [-70, '−70']]) { g.beginPath(); g.moveTo(30, y(v)); g.lineTo(w - 8, y(v)); g.stroke(); g.fillText(n, 2, y(v) + 3); }
    g.fillText('mV · drawn through the textbook values, not a recording', 30, 10);
    g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.beginPath(); for (let s = 0; s <= t; s += 0.04) { const X = x(s), Y = y(vAt(s)); s ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke();
  }

  // ---------------------------------------------------------- loop
  let last = performance.now(), alive = true;
  const resize = () => { const r = cv.getBoundingClientRect(); if (!r.width) return; ren.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(cv);
  const loop = (now) => {
    if (!alive) return; requestAnimationFrame(loop);
    if (!cv.isConnected || cv.offsetParent === null) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000) * (S.pause ? 0 : S.spd); last = now;
    if (S.glide) { const G = S.glide; G.s = Math.min(1, G.s + dt / 1.8); const f = sm(G.s); cam.position.lerpVectors(G.p0, G.p, f); oc.target.lerpVectors(G.t0, G.t, f); if (G.s >= 1) S.glide = null; }
    if (S.tour) { S.tourT += dt; while (S.tour.length && S.tourT >= S.tour[0][0]) S.tour.shift()[1](); if (!S.tour.length) S.tour = null; }
    if (S.run) {
      S.t += dt; const end = S.run[S.run.length - 1][1]; const k = S.run.findIndex((s) => S.t >= s[0] && S.t < s[1]);
      if (k >= 0 && k !== S.stage) { S.stage = k; quote(S.run[k][2]); stEl.textContent = S.run[k][3] + ' (slowed down)'; }
      if (S.run === SYN) synStep(S.t); else { ionStep(S.t, dt); drawTrace(S.t); }
      if (S.t >= end) { if (S.run === AP) quote('time'); S.run = null; stEl.textContent += ' · done, press Fire again'; }
    } else if (S.lv === 'ion') ionStep(0, dt);
    oc.update(); ren.render(scene, cam);
    const r = cv.getBoundingClientRect();
    LB.forEach((l, i) => { const e = lblEls[i]; if (l.lv !== S.lv) { e.style.display = 'none'; return; }
      const p = l.p.clone().project(cam); if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) { e.style.display = 'none'; return; }
      e.style.display = ''; e.style.transform = `translate(${((p.x + 1) / 2) * r.width}px, ${((1 - p.y) / 2) * r.height}px)`; });
  };
  resize(); go('syn', true); requestAnimationFrame(loop);
  return { go, fire, get state() { return S; }, dispose: () => { alive = false; ren.dispose(); } };
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
