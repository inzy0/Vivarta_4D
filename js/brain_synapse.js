// Brain map -> Brain atlas studio -> "Synapse to ions": the deep end of the zoom ladder
// (whole brain -> cortex and real cells (H01) -> dendrite and spines -> one synapse -> ion channels in the membrane).
// The last three levels are a LABELLED SCHEMATIC drawn in three.js: shapes show the parts the text names, they are not to
// scale and not a reconstruction (real reconstructed cells are in the "Cortex to cells (H01)" tab). Every sentence shown
// is quoted verbatim from OpenStax Anatomy and Physiology (Betts et al., Rice University; openstax.org states CC BY-NC-SA 4.0), chapters 3, 4 and 12;
// the voltage trace is drawn through the values that text states (-70, -55, +30 mV, about 2 ms), not recorded or simulated.
// Nothing is written by a model. Education only.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SRC = 'OpenStax Anatomy and Physiology (Betts et al.), CC BY-NC-SA 4.0';
// OpenStax book pages state CC BY-NC-SA 4.0 (checked 2026-12-25): quoted verbatim, attributed, non-commercial. Dendrite spines/plasticity: Biology 2e
const SRC_BN = 'OpenStax Introduction to Behavioral Neuroscience, CC BY-NC-SA 4.0';
const SRC_BIO = 'OpenStax Biology 2e (Clark, Choi, Douglas), CC BY-NC-SA 4.0, access for free at openstax.org/books/biology-2e';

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
  soma: ['12.2', 'As you learned in the first section, the main part of a neuron is the cell body, which is also known as the soma (soma = “body”). The cell body contains the nucleus and most of the major organelles. But what makes neurons special is that they have many extensions of their cell membranes, which are generally referred to as processes.'],
  hillock: ['12.2', 'Where the axon emerges from the cell body, there is a special region referred to as the axon hillock. This is a tapering of the cell body toward the axon fiber. Within the axon hillock, the cytoplasm changes to a solution of limited components called axoplasm. Because the axon hillock represents the beginning of the axon, it is also referred to as the initial segment.'],
  myelin: ['12.2', 'Many axons are wrapped by an insulating substance called myelin, which is actually made from glial cells. Myelin acts as insulation much like the plastic or rubber that is used to insulate electrical wires. A key difference between myelin and the insulation on a wire is that there are gaps in the myelin covering of an axon. Each gap is called a node of Ranvier and is important to the way that electrical signals travel down the axon.'],
  terminal: ['12.2', 'At the end of the axon is the axon terminal, where there are usually several branches extending toward the target cell, each of which ends in an enlargement called a synaptic end bulb. These bulbs are what make the connection with the target cell at the synapse.'],
  psp: ['12.5', 'Postsynaptic potentials can be depolarizing or hyperpolarizing. Depolarization in a postsynaptic potential is called an excitatory postsynaptic potential (EPSP) because it causes the membrane potential to move toward threshold. Hyperpolarization in a postsynaptic potential is an inhibitory postsynaptic potential (IPSP) because it causes the membrane potential to move away from threshold.'],
  figA: ['Fig. 12.26', 'The result of summation of postsynaptic potentials is the overall change in the membrane potential. At point A, several different excitatory postsynaptic potentials add up to a large depolarization.'],
  figB: ['Fig. 12.26', 'At point B, a mix of excitatory and inhibitory postsynaptic potentials result in a different end result for the membrane potential.'],
  sum: ['12.4', 'Summation can be spatial or temporal, meaning it can be the result of multiple graded potentials at different locations on the neuron, or all at the same place but separated in time.'],
  noap: ['12.4', 'Because of the threshold, the action potential can be likened to a digital event—it either happens or it does not. If the threshold is not reached, then no action potential occurs.'],
  saltatory: ['12.4', 'Propagation along an unmyelinated axon is referred to as continuous conduction; along the length of a myelinated axon, it is saltatory conduction. Saltatory conduction is faster because the action potential basically jumps from one node to the next (saltare = “to leap”), and the new influx of Na+ renews the depolarized membrane.'],
  nodes: ['12.4', 'The distance between nodes is the optimal distance to keep the membrane still depolarized above threshold at the next node.'],
  meta: ['Fig. 12.28', 'A metabotropic receptor is a complex that causes metabolic changes in the cell when the neurotransmitter binds to it (1). After binding, the G protein hydrolyzes GTP and moves to the effector protein (2). When the G protein contacts the effector protein, a second messenger is generated, such as cAMP (3). The second messenger can then go on to cause changes in the neuron, such as opening or closing ion channels, metabolic changes, and changes in gene transcription.'],
  second: ['12.5', 'In neurons, these kinds of changes are often the basis of stronger connections between cells at the synapse and may be the basis of learning and memory.'],
  chol: ['12.5', 'The first group, which is a neurotransmitter system of its own, is the cholinergic system. It is the system based on acetylcholine. This includes the NMJ as an example of a cholinergic synapse, but cholinergic synapses are found in other parts of the nervous system.'],
  aa: ['12.5', 'Amino acid neurotransmitters are eliminated from the synapse by reuptake. A pump in the cell membrane of the presynaptic element, or sometimes a neighboring glial cell, will clear the amino acid from the synaptic cleft so that it can be recycled, repackaged in vesicles, and released again.'],
  aaeff: ['12.5', 'Glutamate is considered an excitatory amino acid, but only because Glu receptors in the adult cause depolarization of the postsynaptic cell. Glycine and GABA are considered inhibitory amino acids, again because their receptors cause hyperpolarization.'],
  amine: ['12.5', 'Serotonin is transported back into the presynaptic cell for repackaging. Dopamine is removed from the synapse by transport proteins in the presynaptic cell membrane.'],
  mixed: ['12.5', 'The biogenic amines have mixed effects. For example, the dopamine receptors that are classified as D1 receptors are excitatory whereas D2-type receptors are inhibitory. Biogenic amine receptors and neuropeptide receptors can have even more complex effects because some may not directly affect the membrane potential, but rather have an effect on gene transcription or other metabolic processes in the neuron.'],
  peptide: ['12.5', 'A neuropeptide is a neurotransmitter molecule made up of chains of amino acids connected by peptide bonds. Neuropeptides are often released at synapses in combination with another neurotransmitter, and they often act as hormones in other systems of the body, such as vasoactive intestinal peptide (VIP) or substance P.'],
  scale: ['12.2', 'If the myelin sheath were drawn to scale, the neuron would have to be immense—possibly covering an entire wall of the room in which you are sitting.'],
  bilayer: ['12.4', 'The cell membrane is a phospholipid bilayer, so only substances that can pass directly through the hydrophobic core can diffuse through unaided. Charged particles, which are hydrophilic by definition, cannot pass through the cell membrane without assistance. Transmembrane proteins, specifically channel proteins, make this possible.'],
  select: ['12.4', 'Ion channels are pores that allow specific charged particles to cross the membrane in response to an existing concentration gradient. Channels for cations (positive ions) will have negatively charged side chains in the pore. Channels for anions (negative ions) will have positively charged side chains in the pore.'],
  sizeex: ['12.4', 'Ion channels can also be specified by the diameter of the pore. The distance between the amino acids will be specific for the diameter of the ion when it dissociates from the water molecules surrounding it. This is called size exclusion.'],
  mech: ['12.4', 'A mechanically gated channel opens because of a physical distortion of the cell membrane. Many channels associated with the sense of touch (somatosensation) are mechanically gated. For example, as pressure is applied to the skin, these channels open and allow ions to enter the cell.'],
  vg: ['12.4', 'A voltage-gated channel is a channel that responds to changes in the electrical properties of the membrane in which it is embedded. Normally, the inner portion of the membrane is at a negative voltage. When that voltage becomes less negative, the channel begins to allow ions to cross the membrane.'],
  leakch: ['12.4', 'A leakage channel is randomly gated, meaning that it opens and closes at random, hence the reference to leaking. There is no actual event that opens the channel; instead, it has an intrinsic rate of switching between the open and closed states. Leakage channels contribute to the resting transmembrane voltage of the excitable membrane.'],
  pumpatp: ['12.4', 'The sodium/potassium pump requires energy in the form of adenosine triphosphate (ATP), so it is also referred to as an ATPase. As was explained in the cell chapter, the concentration of Na+ is higher outside the cell than inside, and the concentration of K+ is higher inside the cell than outside. That means that this pump is moving the ions against the concentration gradients for sodium and potassium, which is why it requires energy.'],
  surface: ['12.4', 'The concentration of ions in extracellular and intracellular fluids is largely balanced, with a net neutral charge. However, a slight difference in charge occurs right at the membrane surface, both internally and externally. It is the difference in this very limited region that has all the power in neurons (and muscle cells) to generate electrical signals, including action potentials.'],
  anions: ['12.4', 'The concentration of Na+ outside the cell is 10 times greater than the concentration inside. Also, the concentration of K+ inside the cell is greater than outside. The cytosol contains a high concentration of anions, in the form of phosphate ions and negatively charged proteins.'],
  pore: ['12.4', 'The concentration gradient for Na+ is so strong that it will continue to enter the cell even after the membrane potential has become zero, so that the voltage immediately around the pore begins to become positive. The electrical gradient also plays a role, as negative proteins below the membrane attract the sodium ion.'],
  subth: ['12.4', 'Any depolarization that does not change the membrane potential to -55 mV or higher will not reach threshold and thus will not result in an action potential.'],
  allnone: ['12.4', 'A stronger stimulus, which might depolarize the membrane well past threshold, will not make a “bigger” action potential. Action potentials are “all or none.”'],
  absref: ['12.4', 'Because voltage-gated Na+ channels are inactivated at the peak of the depolarization, they cannot be opened again for a brief time—the absolute refractory period.'],
  relref: ['12.4', 'Once that channel is back to its resting conformation (less than -55 mV), a new action potential could be started, but only by a stronger stimulus than the one that initiated the current action potential. This is because of the flow of K+ out of the cell.'],
  repol: ['12.4', 'As K+ starts to leave the cell, taking a positive charge with it, the membrane potential begins to move back toward its resting voltage. This is called repolarization, meaning that the membrane voltage moves back toward the -70 mV value of the resting membrane potential.'],
  graded: ['12.5', 'Local changes in the membrane potential are called graded potentials and are usually associated with the dendrites of a neuron. The amount of change in the membrane potential is determined by the size of the stimulus that causes it.'],
  gradtemp: ['Fig. 12.25', 'Graded potentials are temporary changes in the membrane voltage, the characteristics of which depend on the size of the stimulus. Some types of stimuli cause depolarization of the membrane, whereas others cause hyperpolarization.'],
  sumst: ['12.5', 'Summation can be spatial or temporal, meaning it can be the result of multiple graded potentials at different locations on the neuron, or all at the same place but separated in time.'],
  spatial: ['12.5', 'Spatial summation is related to associating the activity of multiple inputs to a neuron with each other.'],
  temporal: ['12.5', 'Temporal summation is the relationship of multiple action potentials from a single cell resulting in a significant change in the membrane potential.'],
  initseg: ['12.5', 'Graded potentials summate at a specific location at the beginning of the axon to initiate the action potential, namely the initial segment.'],
  spines: ['35.1', 'Dendrites can have small protrusions called dendritic spines, which further increase surface area for possible synaptic connections.', 1],
  spsyn: ['35.2', 'Synapses usually form between axon terminals and dendritic spines, but this is not universally true. There are also axon-to-axon, dendrite-to-dendrite, and axon-to-cell body synapses.', 1],
  plast: ['35.2', 'Synapses are not static structures. They can be weakened or strengthened. They can be broken, and new synapses can be made. Synaptic plasticity allows for these changes, which are all needed for a functioning nervous system. In fact, synaptic plasticity is the basis of learning and memory.', 1],
  ltp: ['35.2', 'Long-term potentiation (LTP) is a persistent strengthening of a synaptic connection. LTP is based on the Hebbian principle: cells that fire together wire together.', 1],
  mg: ['35.2', 'These receptors are normally blocked by magnesium ions; however, when the postsynaptic neuron is depolarized by multiple presynaptic inputs in quick succession (either from one neuron or multiple neurons), the magnesium ions are forced out allowing Ca2+ ions to pass into the postsynaptic cell.', 1],
  ampa: ['35.2', 'Next, Ca2+ ions entering the cell initiate a signaling cascade that causes a different type of glutamate receptor, called AMPA (α-amino-3-hydroxy-5-methyl-4-isoxazolepropionic acid) receptors, to be inserted into the postsynaptic membrane, since activated AMPA receptors allow positive ions to enter the cell.', 1],
  stronger: ['35.2', 'The insertion of additional AMPA receptors strengthens the synapse and means that the postsynaptic neuron is more likely to fire in response to presynaptic neurotransmitter release.', 1],
  f18ltp: ['Fig. 35.18', 'LTP arises when a single synapse is repeatedly stimulated. This stimulation causes a calcium- and CaMKII-dependent cellular cascade, which results in the insertion of more AMPA receptors into the postsynaptic membrane.', 1],
  ltd: ['35.2', 'Long-term depression (LTD) is essentially the reverse of LTP: it is a long-term weakening of a synaptic connection. One mechanism known to cause LTD also involves AMPA receptors.', 1],
  f18ltd: ['Fig. 35.18', 'LTD occurs when few glutamate molecules bind to NMDA receptors at a synapse (due to a low firing rate of the presynaptic neuron). The calcium that does flow through NMDA receptors initiates a different calcineurin and protein phosphatase 1-dependent cascade, which results in the endocytosis of AMPA receptors.', 1],
  weaker: ['35.2', 'The decrease in AMPA receptors in the membrane makes the postsynaptic neuron less responsive to glutamate released from the presynaptic neuron.', 1],
  prune: ['35.2', 'While it may seem counterintuitive, LTD may be just as important for learning and memory as LTP. The weakening and pruning of unused synapses allows for unimportant connections to be lost and makes the synapses that have undergone LTP that much stronger by comparison.', 1],
  cxgray: ['p. 50', 'The cerebral cortex is packed with neurons, about 16 billion of the total 86 billion neurons in the human brain, and is composed mostly of gray matter.', 'bn'],
  cxlayers: ['p. 50', 'Neurons in the cortex are typically arranged in six layers. Each layer contains unique neuron types and architecture.', 'bn'],
  cxareas: ['p. 50', 'The cortex is divided into specific functional areas: sensory, association and motor areas.', 'bn'],
  cxl4: ['p. 179', 'In mammals, in contrast, these kinds of sensory inputs project primarily to layer IV …', 'bn'],
  pyramid: ['Fig. 12.10', 'The pyramidal cell is a multipolar cell with a cell body that is shaped something like a pyramid.'],
  brodmann: ['13.2', 'In the early 1900s, a German neuroscientist named Korbinian Brodmann performed an extensive study of the microscopic anatomy—the cytoarchitecture—of the cerebral cortex and divided the cortex into 52 separate regions on the basis of the histology of the cortex.'],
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
.sy-opts[hidden],.sy-card[hidden]{display:none}.sy-opts{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px}.sy-opts button{border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:999px;padding:4px 11px;cursor:pointer}
.sy-opts button.on{color:var(--text);border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent)}.sy-opts select{max-width:100%}.sy-opts .muted{flex-basis:100%}
.sy-card{border:1px solid var(--line);border-radius:10px;padding:10px 14px;margin:0 0 10px}.sy-card small{color:var(--muted)}.sy-card dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;margin:8px 0 4px}
.sy-card dt{color:var(--muted);font-size:12.5px}.sy-card dd{margin:0;font-size:13.5px}.sy-card cite{font-size:11.5px;color:var(--muted);font-style:normal}
@media (max-width:640px){.sy-card dl{grid-template-columns:1fr}}
.sy-state{position:absolute;left:8px;top:8px;max-width:min(430px,56%);font-size:11.5px;line-height:1.45;color:#dfe6f5;background:rgba(6,12,24,.72);border-radius:8px;padding:6px 9px;pointer-events:none}
.sy-state[hidden]{display:none}.sy-state .op{color:#7dffa8}.sy-state .cl{color:#ff8a8a}.sy-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.sy-chips button{border:1px solid var(--line);background:transparent;color:var(--text);border-radius:999px;padding:3px 10px;cursor:pointer;font-size:12.5px}
@media (max-width:640px){.sy-state{font-size:10px;max-width:none;right:8px;top:106px}.sy-state .sy-x{display:none}}
.sy-q cite{display:block;margin-top:4px;font-size:11.5px;color:var(--muted);font-style:normal}
.sy-fade{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(120,170,255,.18),#03060d 70%);opacity:0;pointer-events:none;transition:opacity .28s ease}
.sy-fade.on{opacity:1}
.sy-title{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);text-align:center;color:#f4f7ff;pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.8);animation:sy-tt 2.4s ease forwards}
.sy-title[hidden]{display:none}.sy-title small{display:block;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#9fc0ff}.sy-title b{display:block;font-size:clamp(22px,4vw,38px);font-weight:700;margin:2px 0}.sy-title i{font-style:normal;font-size:13px;color:#cfd9ee}
@keyframes sy-tt{0%{opacity:0;transform:translate(-50%,-38%) scale(.96);filter:blur(6px)}18%{opacity:1;transform:translate(-50%,-50%) scale(1);filter:blur(0)}72%{opacity:1}100%{opacity:0;transform:translate(-50%,-58%)}}
.sy-wrap:fullscreen{height:100vh;border-radius:0}.sy-wrap:focus{outline:none}
.sy-guide{display:grid;grid-template-columns:1fr minmax(220px,340px);gap:12px 18px;align-items:start}.sy-guide[hidden]{display:none}.sy-guide h4{margin:0 0 4px;font-size:15px}.sy-guide .sub{font-size:13.5px;line-height:1.5;margin:0 0 6px}
.sy-guide .chk{border-left:1px solid var(--line);padding-left:14px}.sy-guide .chk p{font-size:13px;line-height:1.5;margin:4px 0 8px}.sy-guide .chk button{border:1px solid var(--line);background:transparent;color:var(--text);border-radius:999px;padding:3px 11px;margin:0 6px 6px 0;cursor:pointer}
.sy-guide .chk button.ok{border-color:#4cd38a;background:rgba(76,211,138,.16)}.sy-guide .chk button.no{border-color:#ff7a7a;background:rgba(255,122,122,.14)}.sy-guide .steps{display:flex;gap:4px;margin:6px 0 0}.sy-guide .steps span{flex:1;height:4px;border-radius:2px;background:var(--line)}.sy-guide .steps span.on{background:var(--accent)}
@media (max-width:640px){.sy-guide{grid-template-columns:1fr}.sy-guide .chk{border-left:0;padding-left:0;border-top:1px solid var(--line);padding-top:8px}.sy-bar [data-present]{display:none}}
@media (max-width:640px){.sy-ladder .sy-arr{display:none}.sy-wrap{height:62vh}.sy-lbl{font-size:10px}.sy-trace{width:200px;height:90px}}`;

// OpenStax Table 12.3 "Characteristics of Neurotransmitter Systems", cells verbatim; GABA/glycine split from glutamate only for
// the animation's effect (the table gives one row for amino acids). fate: how the animation clears it; post: dep / hyp / mix
const SYS = {
  ach: { pick: 'Acetylcholine (cholinergic)', name: 'Cholinergic', nt: 'Acetylcholine', rec: 'Nicotinic and muscarinic receptors', elim: 'Degradation by acetylcholinesterase', eff: 'Nicotinic receptor causes depolarization. Muscarinic receptors can cause both depolarization or hyperpolarization depending on the subtype.', fate: 'enzyme', enz: 'acetylcholinesterase', post: 'dep', q: 'chol' },
  glu: { pick: 'Glutamate (amino acid)', name: 'Amino acids', nt: 'Glutamate, glycine, GABA', rec: 'Glu receptors, gly receptors, GABA receptors', elim: 'Reuptake by neurons or glia', eff: 'Glu receptors cause depolarization. Gly and GABA receptors cause hyperpolarization.', fate: 'ng', post: 'dep', q: 'aa' },
  gaba: { pick: 'GABA or glycine (amino acid)', name: 'Amino acids', nt: 'Glutamate, glycine, GABA', rec: 'Glu receptors, gly receptors, GABA receptors', elim: 'Reuptake by neurons or glia', eff: 'Glu receptors cause depolarization. Gly and GABA receptors cause hyperpolarization.', fate: 'ng', post: 'hyp', q: 'aaeff' },
  amine: { pick: 'Serotonin, dopamine, norepinephrine (biogenic amines)', name: 'Biogenic amines', nt: 'Serotonin (5-HT), dopamine, norepinephrine, (epinephrine)', rec: '5-HT receptors, D1 and D2 receptors, α-adrenergic and β-adrenergic receptors', elim: 'Reuptake by neurons', eff: 'Depolarization or hyperpolarization depends on the specific receptor. For example, D1 receptors cause depolarization and D2 receptors cause hyperpolarization.', fate: 'n', post: 'mix', q: 'amine' },
  pep: { pick: 'Neuropeptides (e.g. beta-endorphin, substance P)', name: 'Neuropeptides', nt: 'Met-enkephalin, beta-endorphin, VIP, Substance P, etc.', rec: 'Receptors are too numerous to list, but are specific to the peptides.', elim: 'Degradation by enzymes called peptidases', eff: 'Depolarization or hyperpolarization depends on the specific receptor.', fate: 'enzyme', enz: 'peptidases', post: 'mix', q: 'peptide' },
};

// zoom ladder: the first two levels live in the studio's other tabs
const LEVELS = [
  ['brain', 'Whole brain', 'MRI + 3D tab'], ['cells', 'Real cortex cells', 'H01 tab'], ['cortex', 'Cortex slice', 'six layers'], ['neuron', 'One neuron', 'schematic'],
  ['dend', 'Dendrite & spines', 'schematic'], ['syn', 'One synapse', 'schematic'], ['ion', 'Ion channels', 'schematic'], ['kch', 'Inside a K⁺ channel', 'schematic'],
];
const CAM = { cortex: [V(-196, 3, 52), V(-220, 0, 0)], kch: [V(135.2, 2.6, 11.4), V(130, -0.1, 0)], spine: [V(3.3, 4.6, 6.6), V(0, 3.85, 0)], neuron: [V(-81.5, 9, 37), V(-81.5, 0, 0)], dend: [V(9, 7, 26), V(0, 2.4, 0)], syn: [V(4.2, 5.2, 7.4), V(0, 4.3, 0)], ion: [V(60, 4.2, 17.5), V(60, 0, 0)] };

export function synapseView(el, studio) {
  if (!document.getElementById('sy-css')) { const st = document.createElement('style'); st.id = 'sy-css'; st.textContent = CSS; document.head.appendChild(st); }
  el.innerHTML = `<p class="fine"><b>Zoom from the whole brain down to single ions.</b> The first two steps open the studio's real data (the MRI brain, then real reconstructed human cortical cells from H01). The rest are a <b>labelled schematic</b>: drawn to show the parts the textbook names, <b>not to scale and not a reconstruction</b>. Press <b>Fire</b> to play each step slowed down; every caption is quoted from ${esc(SRC)}.</p>
    <div class="sy-ladder">${LEVELS.map(([k, n, s], i) => `<button data-lv="${k}">${i ? '<span class="sy-arr">›</span>' : ''}<b>${n}</b><small>${s}</small></button>`).join('')}<button data-lv="all" class="primary small">▶ Zoom all the way</button></div>
    <div class="sy-opts" data-for="cortex" hidden><span class="fine"><b>Layer:</b></span>${['I', 'II', 'III', 'IV', 'V', 'VI'].map((n, i) => `<button data-layer="${i}">${n}</button>`).join('')}<button data-layer="-1" class="on">all</button><button data-dive class="primary small">🔍 Dive into one neuron</button>
      <span class="fine muted">Pyramidal neurons (orange, pyramid-shaped cell bodies) reach up through the layers; other neuron types (green); incoming sensory axons (blue). Layer thickness, cell counts and the firing pattern are illustrative, not measured.</span></div>
    <div class="sy-opts" data-for="neuron" hidden><span class="fine"><b>Inputs:</b></span><button data-nm="A" class="on">A · excitatory inputs add up</button><button data-nm="B">B · excitatory + inhibitory mix</button>
      <span class="fine muted">The textbook's own warning about drawings like this: “${esc(Q.scale[1])}” (${esc(SRC)}, section 12.2)</span></div>
    <div class="sy-opts" data-for="dend" hidden><span class="fine"><b>Summation:</b></span><button data-dm="one" class="on">One input</button><button data-dm="spatial">Spatial (several spines at once)</button><button data-dm="temporal">Temporal (one input, fast repeats)</button><button data-dm="mix">Excitatory + inhibitory</button>
      <span class="fine"><b>Plasticity (one spine):</b></span><button data-dm="ltp">LTP · strengthen</button><button data-dm="ltd">LTD · weaken</button>
      <span class="fine muted"><b style="color:#6fe39a">green = EPSP</b> (toward threshold), <b style="color:#ff6b6b">red = IPSP</b> (away from threshold); rings travel toward the cell body. Sizes and speeds are illustrative; the textbook gives −70 mV rest and −55 mV threshold.</span></div>
    <div class="sy-opts" data-for="syn" hidden><label class="fine"><b>Transmitter</b> <select data-sys>${Object.entries(SYS).map(([k, x]) => `<option value="${k}">${esc(x.pick)}</option>`).join('')}</select></label>
      <span class="fine"><b>Receptor</b></span><button data-rc="iono" class="on">Ionotropic (a channel)</button><button data-rc="meta">Metabotropic (G protein)</button></div>
    <div class="sy-opts" data-for="ion" hidden><label class="fine"><b>Stimulus</b> <select data-stim><option value="weak">weak (below threshold)</option><option value="th" selected>reaches threshold</option><option value="strong">strong (well past threshold)</option></select></label>
      <button data-again>⚡ Stimulate again (refractory test)</button><button data-press>👆 Press the membrane (mechanical channel)</button>
      <span class="fine muted">Membrane faces are coloured by charge: <b style="color:#6aa8ff">blue = negative</b>, <b style="color:#ff7a7a">red = positive</b> (inside measured relative to outside). Click any channel for what it does.</span></div>
    <div class="sy-wrap"><canvas class="sy-3d"></canvas><div class="sy-state" hidden></div><div class="sy-lbls"></div>
      <div class="sy-fade"></div><div class="sy-title" hidden></div><div class="sy-bar"><button data-out class="ghost-btn" title="Zoom out (←)">‹ Out</button><button data-fire class="primary small">⚡ Fire</button><button data-in class="ghost-btn" title="Go deeper (→)">Deeper ›</button><button data-pause class="ghost-btn">Pause</button><label class="fine">Speed <select data-spd><option value="0.5">slow</option><option value="1" selected>normal</option><option value="2">fast</option></select></label><button data-present class="ghost-btn" title="Full screen guided tour">⛶ Present</button><span class="fine sy-stage"></span></div>
      <canvas class="sy-trace" width="300" height="120" hidden></canvas></div>
    <blockquote class="sy-q"></blockquote>
    <div class="sy-card sy-guide" data-card="guide"></div>
    <div class="sy-card" data-card="dend" hidden></div><div class="sy-card" data-card="syn" hidden></div><div class="sy-card" data-card="ion" hidden></div>
    <p class="fine muted">Schematic sizes and timing are illustrative: the textbook gives the voltages (−70 mV rest, −55 mV threshold, +30 mV peak) and "approximately 2 milliseconds" for an action potential; the synapse steps here are slowed down so each can be seen. Real cell shapes: the H01 tab. Source: ${esc(SRC)}, quoted verbatim, chapters 3.1, 4.5, 12.2, 12.4 and 12.5, Figures 12.24, 12.25, 12.26, 12.27, 12.28 and Table 12.3; dendritic spines and plasticity from ${esc(SRC_BIO)}, sections 35.1 and 35.2 and Figure 35.18; cortex layers from ${esc(SRC_BN)}, pages 50 and 179.</p>
    <p class="fine">Keep learning: <a href="#ext">Extensions → Neuroscience learning</a> (open courses such as Neuromatch Academy, free textbooks, and connectome explorers like H01, MICrONS and FlyWire).</p>`;
  const cv = el.querySelector('.sy-3d'), lblHost = el.querySelector('.sy-lbls'), qEl = el.querySelector('.sy-q'), stEl = el.querySelector('.sy-stage'), tr = el.querySelector('.sy-trace');
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(window.__pxCap || 2, devicePixelRatio));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
  const oc = new OrbitControls(cam, cv); oc.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x302838, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(6, 12, 9); scene.add(dl);
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05, ...o });
  const glass = (c, op) => mat(c, { transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });
  const LB = []; const label = (name, p, lv, vis) => LB.push({ name, p, lv, vis }) - 1;
  const rnd = mulberry(7);

  // ---------------------------------------------------------- dendrite with spines, an axon with its bouton on one spine
  const IN_X = [-8, -4.5, 0, 3, 6]; // input spines (and one shaft input at x = 3) used by the summation demos
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 26, 32), mat(0xd9a7c7)); shaft.rotation.z = Math.PI / 2; scene.add(shaft);
  label('Dendrite (receives)', V(-11, -1.3, 0), 'dend', () => !plastic());
  const spines = new THREE.Group(); scene.add(spines);
  for (let i = 0; i < 34; i++) {
    const x = -12 + (i / 33) * 24, a = rnd() * Math.PI * 2; if (IN_X.some((q) => Math.abs(x - q) < 1.15)) continue;
    const dir = V(0, Math.sin(a), Math.cos(a)), len = 1.1 + rnd() * 0.9;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, len, 10), mat(0xd9a7c7)); neck.position.copy(dir.clone().multiplyScalar(1 + len / 2)).setX(x); neck.quaternion.setFromUnitVectors(V(0, 1, 0), dir); spines.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42 + rnd() * 0.2, 16, 12), mat(0xe7b6d4)); head.position.copy(dir.clone().multiplyScalar(1 + len + 0.35)).setX(x); spines.add(head);
  }
  label('Dendritic spines', V(9.5, 2.6, 1.6), 'dend', () => !plastic());
  // featured spine at x = 0 pointing up (+y): neck 1 -> 3.1, head centre 3.55
  const fNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 14), mat(0xd9a7c7)); fNeck.position.set(0, 2.05, 0); scene.add(fNeck);
  const headR = 0.9, headY = 3.4; const fHead = new THREE.Mesh(new THREE.SphereGeometry(headR, 32, 24), glass(0xe7b6d4, 0.42)); fHead.position.set(0, headY, 0); scene.add(fHead);
  const cleft = 0.16, bR = 1.15, bY = headY + headR + cleft + bR;
  const bouton = new THREE.Mesh(new THREE.SphereGeometry(bR, 36, 28), glass(0x8fd3ff, 0.3)); bouton.position.set(0, bY, 0); scene.add(bouton);
  const axCurve = new THREE.CatmullRomCurve3([V(-14, 9.5, -3), V(-7, 8.5, -1.5), V(-2.2, bY + 0.7, 0), V(0, bY, 0)]);
  const axon = new THREE.Mesh(new THREE.TubeGeometry(axCurve, 60, 0.32, 12), mat(0x8fd3ff)); scene.add(axon);
  label('Axon of another neuron', V(-9, 9.6, -2), 'dend', () => !plastic()); label('Synapse', V(0.6, headY + headR + 0.5, 1.2), 'dend', () => !plastic());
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
  label('Synaptic cleft', V(1.25, headY + headR + cleft / 2 - 0.02, 0), 'syn');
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
  const gp0 = V(rec[0].position.x, headY + headR - 0.24, rec[0].position.z), eff0 = V(0.4, headY + 0.42, 0.32);
  const gp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mat(0xff5ecf, { emissive: 0x5a0a40, emissiveIntensity: 0.4 })); gp.position.copy(gp0); scene.add(gp);
  const eff = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.28), mat(0x58c08a, { emissive: 0x000000 })); eff.position.copy(eff0); scene.add(eff);
  const CM = 50, cmPos = new Float32Array(CM * 3), cmG = new THREE.BufferGeometry(); cmG.setAttribute('position', new THREE.BufferAttribute(cmPos, 3));
  const cmPts = new THREE.Points(cmG, new THREE.PointsMaterial({ color: 0x9cf0ff, size: 0.06 })); cmPts.visible = false; scene.add(cmPts);
  const cmTo = Array.from({ length: CM }, () => { let q; do { q = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.5); } while (q.length() > 0.72); return q.add(V(0, headY, 0)); });
  const isMeta = () => S.rc === 'meta', X = () => SYS[S.sys];
  label('G protein', gp0.clone().add(V(-1.4, -0.45, 0.3)), 'syn', isMeta);
  label('Effector protein (e.g. adenylate cyclase)', eff0.clone().add(V(0.35, -0.2, 0.2)), 'syn', isMeta);
  label('Second messenger (cAMP)', V(-1.9, headY - 0.45, 0.5), 'syn', () => isMeta() && S.run && S.t > 6.6);
  const enz = []; for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), mat(0x9be37a)); const a = i * 0.9; m.position.set(Math.cos(a) * (0.2 + 0.07 * i), headY + headR + cleft * 0.55, Math.sin(a) * (0.2 + 0.07 * i)); scene.add(m); enz.push(m); }
  const enzLbl = label('Enzyme in the cleft', V(-3.05, headY + headR + cleft * 0.6, 0.3), 'syn', () => X().fate === 'enzyme');

  // ---------------------------------------------------------- dendrite level: more input spines, a shaft input, travelling PSP rings,
  // NMDA receptors with Mg2+ plugs and spare AMPA receptors for the plasticity demo (schematic, not to scale)
  const plastic = () => S.lv === 'dend' && (S.dm === 'ltp' || S.dm === 'ltd');
  const inp = []; // {x, head, bt}
  const inMat = (c) => mat(c, { emissive: 0x000000 });
  for (const [x, dy, dz] of [[-8, 0.8, 0.6], [-4.5, 0.95, 0.31], [6, 0.8, 0.6]]) {
    const dir = V(0, dy, dz).normalize(), len = 1.6, base = V(x, 0, 0);
    const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, len, 12), mat(0xd9a7c7)); nk.position.copy(base).add(dir.clone().multiplyScalar(1 + len / 2)); nk.quaternion.setFromUnitVectors(V(0, 1, 0), dir); scene.add(nk);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), inMat(0xe7b6d4)); hd.position.copy(base).add(dir.clone().multiplyScalar(1 + len + 0.4)); scene.add(hd);
    const bt = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), inMat(0x8fd3ff)); bt.position.copy(hd.position).add(dir.clone().multiplyScalar(0.52 + 0.1 + 0.44)); scene.add(bt);
    const ax = new THREE.CatmullRomCurve3([bt.position.clone(), bt.position.clone().add(dir.clone().multiplyScalar(1.4)).add(V(0.7, 0.4, 0)), bt.position.clone().add(dir.clone().multiplyScalar(3.6)).add(V(2.2, 1.4, -0.6))]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(ax, 24, 0.12, 8), mat(0x8fd3ff))); inp.push({ x, head: hd, bt });
  }
  inp.splice(2, 0, { x: 0, head: fHead, bt: bouton });
  { const dir = V(0, 0.55, 0.835).normalize(), bt = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), inMat(0x8fd3ff)); bt.position.set(3, 0, 0).add(dir.clone().multiplyScalar(1.05 + 0.42)); scene.add(bt);
    const ax = new THREE.CatmullRomCurve3([bt.position.clone(), bt.position.clone().add(V(0.9, 1.5, 1.2)), bt.position.clone().add(V(3.2, 3.6, 2.4))]); scene.add(new THREE.Mesh(new THREE.TubeGeometry(ax, 24, 0.12, 8), mat(0x8fd3ff)));
    inp.push({ x: 3, head: null, bt, shaft: true }); label('Input on the shaft (not every synapse is on a spine)', bt.position.clone().add(V(0.4, -0.1, 0.4)), 'dend', () => !plastic()); }
  const IN = (x) => inp.find((q) => q.x === x);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 18), mat(0xd9a7c7)); arrow.rotation.z = -Math.PI / 2; arrow.position.set(13.7, 0, 0); scene.add(arrow);
  label('Toward the cell body and initial segment', V(12.2, -1.6, 0.6), 'dend', () => !plastic());
  const RING = 12, rings = Array.from({ length: RING }, () => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.1, 8, 40), new THREE.MeshBasicMaterial({ color: 0x6fe39a, transparent: true, opacity: 0, depthWrite: false })); r.rotation.y = Math.PI / 2; r.visible = false; scene.add(r); return r; });
  const recHome = rec.map((r) => r.position.clone());
  const nmda = [], mg = [];
  for (const a of [0.55, 2.65, 4.75]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10), mat(0x2fc9a8)); n.position.set(Math.cos(a) * 0.36, headY + headR + 0.03, Math.sin(a) * 0.36); scene.add(n); nmda.push(n);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mat(0xdfe6ff, { emissive: 0x404a7a, emissiveIntensity: 0.6 })); m.position.copy(n.position).add(V(0, 0.15, 0)); scene.add(m); mg.push({ m, home: m.position.clone() }); }
  const spare = [0.2, 1.8, 3.4, 5.0].map((a, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8), recM.clone()); const home = V(Math.cos(a) * 0.32, headY - 0.05 + (i % 2) * 0.18, Math.sin(a) * 0.32), to = V(Math.cos(a + 0.6) * 0.52, headY + headR + 0.02, Math.sin(a + 0.6) * 0.52); m.position.copy(home); scene.add(m); return { m, home, to }; });
  const LTD_OUT = [1, 4, 7, 10];
  const GL = 40, glPos = new Float32Array(GL * 3), glG = new THREE.BufferGeometry(); glG.setAttribute('position', new THREE.BufferAttribute(glPos, 3));
  const glPts = new THREE.Points(glG, new THREE.PointsMaterial({ color: 0xffe066, size: 0.06 })); glPts.visible = false; scene.add(glPts);
  const CC = 30, ccPos = new Float32Array(CC * 3), ccG = new THREE.BufferGeometry(); ccG.setAttribute('position', new THREE.BufferAttribute(ccPos, 3));
  const ccPts = new THREE.Points(ccG, new THREE.PointsMaterial({ color: 0x6fe39a, size: 0.07 })); ccPts.visible = false; scene.add(ccPts);
  const glD = Array.from({ length: GL }, (_, i) => ({ a: V((rnd() - 0.5) * 1.1, bY - bR + 0.03, (rnd() - 0.5) * 1.1), b: (i % 3 ? rec[i % rec.length].position : nmda[i % 3].position).clone().add(V(0, 0.1, 0)) }));
  const ccD = Array.from({ length: CC }, (_, i) => ({ a: nmda[i % 3].position.clone(), b: V((rnd() - 0.5) * 1.0, headY - 0.1 + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 1.0) }));
  const pv = () => S.lv === 'dend' && plastic();
  label('NMDA receptor (Mg²⁺ block)', nmda[1].position.clone().add(V(-1.25, 0.32, 0.25)), 'dend', pv);
  label('AMPA receptors', V(0.75, headY + headR + 0.05, 0.6), 'dend', pv);
  label('Spare AMPA receptors (inside the spine)', V(0.5, headY - 0.35, 0.5), 'dend', () => pv() && S.dm === 'ltp' && S.t < 5.4);
  label('Ca²⁺ entering', V(-0.95, headY - 0.05, 0.6), 'dend', () => pv() && S.run && S.t > (S.dm === 'ltp' ? 3.2 : 1.6) && S.t < (S.dm === 'ltp' ? 4.8 : 3.0));
  label('Presynaptic terminal (glutamate)', V(-2.6, bY + 0.1, 0.5), 'dend', pv);

  // ---------------------------------------------------------- ion-channel membrane patch (placed at x = 60)
  // leakage, voltage-gated Na+ (two gates), voltage-gated K+, ligand-gated, mechanically gated, Na+/K+ pump; the head groups of
  // each leaflet are coloured by the local charge (inside relative to outside); large anions sit in the cytosol
  const IX = 60, ion = new THREE.Group(); ion.position.set(IX, 0, 0); scene.add(ion);
  const CX = { leak: -7.5, na: -4.5, k: -1.5, lig: 1.5, mech: 4.5, pump: 7.5 };
  const W = 19, Dp = 7, NI = 56, NK = 20, lip = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), mat(0xffffff), 2 * NI * NK), m4 = new THREE.Matrix4(); let li = 0;
  const lipAt = []; const holes = Object.values(CX);
  for (const y of [0.75, -0.75]) for (let i = 0; i < NI; i++) for (let k = 0; k < NK; k++) { const x = -W / 2 + (i + 0.5) * W / NI, z = -Dp / 2 + (k + 0.5) * Dp / NK; if (holes.some((h) => Math.hypot(x - h, z) < 0.85)) continue; m4.makeTranslation(x, y, z); lip.setMatrixAt(li, m4); lip.setColorAt(li, new THREE.Color(0xc9d3e6)); lipAt.push([x, y, z]); li++; }
  lip.count = li; ion.add(lip);
  const core = new THREE.Mesh(new THREE.BoxGeometry(W, 1.3, Dp), glass(0xe8d9a8, 0.35)); ion.add(core);
  const ch = {};
  const chan = (key, x, col, name) => { const g = new THREE.Group(); g.position.set(x, 0, 0); g.userData.key = key; for (let i = 0; i < 4; i++) { const sv = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.1, 12), mat(col)); sv.position.set(Math.cos(i * Math.PI / 2 + 0.78) * 0.45, 0, Math.sin(i * Math.PI / 2 + 0.78) * 0.45); g.add(sv); } ion.add(g); ch[key] = g; label(name, V(IX + x, ['na', 'lig'].includes(key) ? 2.35 : 1.55, 0.2), 'ion'); return g; };
  chan('leak', CX.leak, 0x9aa7b8, 'Leakage channel');
  const na = chan('na', CX.na, 0xffa94d, 'Voltage-gated Na⁺ channel');
  const actG = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), mat(0xff6b3d)); actG.position.set(0, 1.12, 0); na.add(actG);
  const inG = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), mat(0x7a2e8a)); inG.position.set(0, -1.6, 0.9); na.add(inG);
  label('activation gate', V(IX + CX.na + 0.8, 1.0, 0.9), 'ion'); label('inactivation gate', V(IX + CX.na + 0.8, -1.75, 1.1), 'ion');
  const kc = chan('k', CX.k, 0xb48cff, 'Voltage-gated K⁺ channel');
  const kG = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), mat(0x7b4fd6)); kG.position.set(0, -1.12, 0); kc.add(kG);
  chan('lig', CX.lig, 0x6fd6e3, 'Ligand-gated channel');
  const ligSite = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(0xffe066)); ligSite.position.set(0.6, 1.45, 0); ch.lig.add(ligSite); ligSite.visible = false;
  const mc = chan('mech', CX.mech, 0xd6a06f, 'Mechanically gated channel');
  const mG = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), mat(0xa86a3a)); mG.position.set(0, 1.12, 0); mc.add(mG);
  const finger = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 16), glass(0xffd9b0, 0.55)); finger.position.set(CX.mech, 4.6, 0); finger.visible = false; ion.add(finger);
  const pump = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 1.4), mat(0x58c08a, { emissive: 0x000000 })); pump.position.set(CX.pump, 0, 0); pump.userData.key = 'pump'; ion.add(pump); label('Na⁺/K⁺ pump (uses ATP)', V(IX + CX.pump, 2.45, 0.2), 'ion');
  label('Outside the cell', V(IX - 9.2, 3.6, 0), 'ion'); label('Inside the cell', V(IX - 9.2, -3.6, 0), 'ion'); label('Membrane (lipid bilayer)', V(IX + 8.6, 0.3, 3.2), 'ion');
  const ionM = (c) => new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), mat(c, { emissive: c, emissiveIntensity: 0.25 }), 90);
  const naI = ionM(0xffa94d), kI = ionM(0xb48cff); ion.add(naI); ion.add(kI);
  const naS = Array.from({ length: 90 }, (_, i) => ({ p: V(-W / 2 + rnd() * W, i < 80 ? 1.6 + rnd() * 2.4 : -1.6 - rnd() * 2.2, -Dp / 2 + rnd() * Dp), v: V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6), mv: null }));
  const kS = Array.from({ length: 90 }, (_, i) => ({ p: V(-W / 2 + rnd() * W, i < 80 ? -1.6 - rnd() * 2.4 : 1.6 + rnd() * 2.2, -Dp / 2 + rnd() * Dp), v: V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6), mv: null }));
  const anI = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 1), mat(0x3a4a8a, { roughness: 0.8 }), 14); ion.add(anI);
  for (let i = 0; i < 14; i++) { m4.makeTranslation(-W / 2 + 0.8 + rnd() * (W - 1.6), -2.2 - rnd() * 1.9, -Dp / 2 + 0.6 + rnd() * (Dp - 1.2)); anI.setMatrixAt(i, m4); }
  [...naS, ...kS].forEach((q) => (q.p0 = q.p.clone()));
  label('Na⁺ (mostly outside)', V(IX - 6, 3.9, -2.4), 'ion'); label('K⁺ (mostly inside)', V(IX + 1.5, -3.9, -2.4), 'ion'); label('Large anions (negative proteins, phosphate)', V(IX - 6.5, -4.3, 1.8), 'ion');
  const CH_Q = { leak: ['leakch', 'Leakage channel'], na: ['vg', 'Voltage-gated Na⁺ channel'], k: ['k', 'Voltage-gated K⁺ channel'], lig: ['ligand', 'Ligand-gated channel'], mech: ['mech', 'Mechanically gated channel'], pump: ['pumpatp', 'Na⁺/K⁺ pump'] };

  // ---------------------------------------------------------- one whole neuron (placed at x = NX): soma, dendrites with inputs,
  // axon hillock / initial segment, myelinated axon segments with nodes of Ranvier, an oligodendrocyte, axon terminal and end bulbs
  const NX = -95, neu = new THREE.Group(); scene.add(neu);
  const pink = mat(0xd9a7c7);
  const soma = new THREE.Mesh(new THREE.SphereGeometry(2, 36, 28), glass(0xe7b6d4, 0.55)); soma.position.set(NX, 0, 0); soma.scale.set(1, 0.9, 0.9); neu.add(soma);
  const nuc = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 18), mat(0x7c5cc4)); nuc.position.set(NX - 0.2, 0.1, 0); neu.add(nuc);
  const nucl = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), mat(0x3d2a7a)); nucl.position.set(NX - 0.05, 0.25, 0.45); neu.add(nucl);
  label('Cell body (soma)', V(NX + 0.4, 2.2, 0.6), 'neuron'); label('Nucleus', V(NX - 0.5, -0.7, 1.1), 'neuron');
  const tips = [];
  const tube = (pts, r, m = pink) => { neu.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 8), m)); };
  const perp = (d) => (Math.abs(d.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).cross(d).normalize();
  const branch = (from, dir, len, r, depth, path) => {
    const mid = from.clone().addScaledVector(dir, len * 0.5).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(len * 0.18)), end = from.clone().addScaledVector(dir, len);
    tube([from, mid, end], r); const pth = [...path, mid, end];
    if (!depth) { tips.push(pth); return; }
    const ax = perp(dir).applyAxisAngle(dir, rnd() * Math.PI);
    for (const sg of [-1, 1]) branch(end, dir.clone().applyAxisAngle(ax, sg * (0.45 + rnd() * 0.25)).normalize(), len * 0.7, r * 0.66, depth - 1, pth);
  };
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, d = V(-0.55, Math.cos(a), Math.sin(a)).normalize(), from = soma.position.clone().addScaledVector(d, 1.7); branch(from, d, 3.0, 0.32, 2, [from]); }
  const inputs = tips.filter((_, i) => i % 2 === 0).slice(0, 10).map((pth) => {
    const end = pth[pth.length - 1], prev = pth[pth.length - 2];
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), mat(0x8fd3ff, { emissive: 0x000000 })); b.position.copy(end).addScaledVector(end.clone().sub(prev).normalize(), 0.32); neu.add(b);
    const curve = new THREE.CatmullRomCurve3([...pth].reverse().concat([soma.position.clone()]));
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshBasicMaterial({ color: 0x6fe39a, transparent: true, opacity: 0.9 })); g.visible = false; neu.add(g);
    return { b, curve, g };
  });
  label('Dendrites (receive inputs)', tips[5][2].clone(), 'neuron'); label('Synapses from other neurons', inputs[1].b.position.clone().add(V(0, 0.55, 0)), 'neuron');
  const hill = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 1.0, 1.5, 20), mat(0xe7b6d4, { emissive: 0x000000 })); hill.rotation.z = -Math.PI / 2; hill.position.set(NX + 2.45, 0, 0); neu.add(hill);
  const iseg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.6, 14), mat(0x8fd3ff, { emissive: 0x000000 })); iseg.rotation.z = -Math.PI / 2; iseg.position.set(NX + 4.0, 0, 0); neu.add(iseg);
  label('Axon hillock = initial segment', V(NX + 3.2, -1.15, 0.5), 'neuron');
  const SEG = 6, SL = 3.6, GAP = 0.4, x0 = NX + 4.8, xe = x0 + SEG * (SL + GAP);
  const axCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, xe - x0, 14), mat(0x8fd3ff)); axCore.rotation.z = -Math.PI / 2; axCore.position.set((x0 + xe) / 2, 0, 0); neu.add(axCore);
  const nodes = [];
  for (let i = 0; i < SEG; i++) {
    const my = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, SL, 24), mat(0xf3ead2, { roughness: 0.4 })); my.rotation.z = -Math.PI / 2; my.position.set(x0 + i * (SL + GAP) + SL / 2, 0, 0); neu.add(my);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), mat(0xffd166, { emissive: 0x000000 })); ring.rotation.y = Math.PI / 2; ring.position.set(x0 + (i + 1) * (SL + GAP) - GAP / 2, 0, 0); neu.add(ring); nodes.push(ring);
  }
  label('Myelin sheath (one axon segment)', V(x0 + SL * 1.5 + GAP, 0.95, 0.4), 'neuron'); label('Node of Ranvier', V(nodes[2].position.x, -0.9, 0.4), 'neuron');
  const og0 = V(x0 + 1.5 * (SL + GAP), 3.4, 0.8), olig = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 14), mat(0x7fdc8c)); olig.position.copy(og0); neu.add(olig);
  for (const i of [0, 1, 2]) tube([og0, V(x0 + i * (SL + GAP) + SL / 2, 1.8, 0.4), V(x0 + i * (SL + GAP) + SL / 2, 0.6, 0)], 0.09, mat(0x7fdc8c));
  label('Oligodendrocyte (makes the myelin in the brain and spinal cord)', og0.clone().add(V(0, 1.0, 0)), 'neuron');
  const bulbs = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, end = V(xe + 2.4, Math.cos(a) * 1.4, Math.sin(a) * 1.4);
    tube([V(xe - 0.1, 0, 0), V(xe + 1.1, Math.cos(a) * 0.5, Math.sin(a) * 0.5), end], 0.15, mat(0x8fd3ff));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), mat(0x8fd3ff, { emissive: 0x000000 })); b.position.copy(end).add(V(0.25, 0, 0)); neu.add(b); bulbs.push(b);
  }
  label('Axon terminal', V(xe + 0.9, 1.25, 0.4), 'neuron'); label('Synaptic end bulbs', V(xe + 2.9, -1.8, 0.6), 'neuron');
  const apS = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6a0, transparent: true, opacity: 0.85 })); apS.visible = false; neu.add(apS);

  // ---------------------------------------------------------- shared glow sprites (additive, turned to face the camera each frame)
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const sprites = [];
  const glow = (col, size) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); sprites.push(m); return m; };

  // ---------------------------------------------------------- cortex slice (placed at x = -220): six layers, pyramidal neurons,
  // other neuron types and incoming sensory axons. Layer thickness, cell counts and the firing pattern are illustrative.
  const CXX = -220, CW = 44, CD = 14, TOP = 14, BOT = -14;
  const LW = [1.0, 0.8, 1.6, 1.0, 1.5, 1.4], LSUM = LW.reduce((a, b) => a + b, 0), LB_Y = [TOP]; LW.forEach((w) => LB_Y.push(LB_Y[LB_Y.length - 1] - (w / LSUM) * (TOP - BOT)));
  const layerAt = (i) => [LB_Y[i + 1], LB_Y[i]]; // [bottom, top] of layer i (0 = layer I)
  const ctx = new THREE.Group(); scene.add(ctx);
  const bands = LW.map((_, i) => { const [b, t] = layerAt(i); const m = new THREE.Mesh(new THREE.BoxGeometry(CW, t - b, CD), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x7fa6ff : 0xffc68a, transparent: true, opacity: 0.035, depthWrite: false })); m.position.set(CXX, (t + b) / 2, 0); ctx.add(m); return m; });
  const edgeM = new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.35 });
  for (const y of LB_Y) { const g = new THREE.BufferGeometry().setFromPoints([V(-CW / 2, y, CD / 2), V(CW / 2, y, CD / 2), V(CW / 2, y, -CD / 2), V(-CW / 2, y, -CD / 2), V(-CW / 2, y, CD / 2)]); const l = new THREE.Line(g, edgeM); l.position.x = CXX; ctx.add(l); }
  const wm = new THREE.Mesh(new THREE.BoxGeometry(CW, 3.2, CD), new THREE.MeshBasicMaterial({ color: 0xe8eef8, transparent: true, opacity: 0.06, depthWrite: false })); wm.position.set(CXX, BOT - 1.6, 0); ctx.add(wm);
  const lpos = [], lcol = [], cells = [], cA = new THREE.Color();
  const seg = (pts, col) => { cA.setHex(col); for (let i = 1; i < pts.length; i++) { lpos.push(pts[i - 1].x, pts[i - 1].y, pts[i - 1].z, pts[i].x, pts[i].y, pts[i].z); lcol.push(cA.r, cA.g, cA.b, cA.r, cA.g, cA.b); } };
  const path = (a, dir, len, n, wig) => { const pts = [a.clone()], d = dir.clone().normalize(); let p = a.clone(); for (let i = 0; i < n; i++) { d.add(V((rnd() - 0.5) * wig, (rnd() - 0.5) * wig * 0.4, (rnd() - 0.5) * wig)).normalize(); p = p.clone().addScaledVector(d, len / n); pts.push(p); } return pts; };
  const clampX = (v) => Math.max(-CW / 2 + 0.6, Math.min(CW / 2 - 0.6, v));
  const pyr = (layer, big) => {
    const [b, t] = layerAt(layer), soma = V(CXX + clampX((rnd() - 0.5) * CW), b + 0.2 + rnd() * (t - b - 0.4), (rnd() - 0.5) * (CD - 1));
    const DC = big ? 0xffa95c : 0xffc285, apical = path(soma, V(0, 1, 0), TOP - 0.4 - soma.y, Math.max(6, Math.round((TOP - soma.y) * 1.2)), 0.18); seg(apical, DC);
    const tip = apical[apical.length - 1]; for (let k = 0; k < 4 + (rnd() * 3 | 0); k++) seg(path(tip, V(rnd() - 0.5, 0.25, rnd() - 0.5), 1.6 + rnd() * 2.2, 6, 0.5), DC);
    for (let k = 0; k < 2 + (rnd() * 3 | 0); k++) { const at = apical[1 + (rnd() * (apical.length - 2) | 0)]; seg(path(at, V(rnd() - 0.5, 0.5, rnd() - 0.5), 1 + rnd() * 1.6, 5, 0.4), DC); }
    for (let k = 0; k < 4 + (rnd() * 3 | 0); k++) seg(path(soma, V(rnd() - 0.5, -0.35 - rnd() * 0.4, rnd() - 0.5), (big ? 1.6 : 1.1) + rnd() * 1.2, 5, 0.5), DC);
    const axon = path(soma, V(0, -1, 0), soma.y - BOT + 2.4, Math.round((soma.y - BOT) * 1.1) + 4, 0.1); seg(axon, 0xb9c8ff);
    cells.push({ soma, axon, kind: big ? 'pyrL' : 'pyr', layer }); };
  for (let i = 0; i < 70; i++) pyr(rnd() < 0.3 ? 1 : 2, false);
  for (let i = 0; i < 34; i++) pyr(4, true);
  for (let i = 0; i < 30; i++) pyr(5, false);
  for (let i = 0; i < 46; i++) { // other neuron types with short local dendrites (green): most in layer IV, some scattered
    const L = i < 30 ? 3 : [1, 2, 4, 5][i % 4], [b, t] = layerAt(L), soma = V(CXX + clampX((rnd() - 0.5) * CW), b + 0.2 + rnd() * (t - b - 0.4), (rnd() - 0.5) * (CD - 1));
    for (let k = 0; k < 6; k++) seg(path(soma, V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), 0.8 + rnd() * 1.1, 4, 0.6), 0x8fe08a);
    cells.push({ soma, axon: null, kind: 'other', layer: L }); }
  const thal = []; for (let i = 0; i < 12; i++) { // incoming sensory axons rising from the white matter into layer IV (blue)
    const [b, t] = layerAt(3), x = CXX + clampX((rnd() - 0.5) * (CW - 4)), z = (rnd() - 0.5) * (CD - 2), up = path(V(x, BOT - 3.4, z), V(0, 1, 0), (b + t) / 2 - BOT + 3.4, 14, 0.12); seg(up, 0x6aa8ff);
    const top = up[up.length - 1]; for (let k = 0; k < 5; k++) seg(path(top, V(rnd() - 0.5, (rnd() - 0.5) * 0.3, rnd() - 0.5), 1.4 + rnd() * 1.4, 5, 0.4), 0x6aa8ff); thal.push(up); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lcol, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false })); ctx.add(lines);
  const pyrIdx = cells.map((c, i) => (c.kind !== 'other' ? i : -1)).filter((i) => i >= 0), othIdx = cells.map((c, i) => (c.kind === 'other' ? i : -1)).filter((i) => i >= 0), l4Idx = othIdx.filter((i) => cells[i].layer === 3);
  const somaP = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.7, 4), mat(0xffffff), pyrIdx.length), somaO = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, 10, 8), mat(0xffffff), othIdx.length);
  const cBase = (c) => (c.kind === 'pyrL' ? 0xffa14d : c.kind === 'pyr' ? 0xffc89a : 0x9be88f);
  pyrIdx.forEach((ci, k) => { m4.makeTranslation(cells[ci].soma.x, cells[ci].soma.y + 0.1, cells[ci].soma.z); somaP.setMatrixAt(k, m4); somaP.setColorAt(k, new THREE.Color(cBase(cells[ci]))); cells[ci].inst = [somaP, k]; });
  othIdx.forEach((ci, k) => { m4.makeTranslation(cells[ci].soma.x, cells[ci].soma.y, cells[ci].soma.z); somaO.setMatrixAt(k, m4); somaO.setColorAt(k, new THREE.Color(cBase(cells[ci]))); cells[ci].inst = [somaO, k]; });
  ctx.add(somaP); ctx.add(somaO);
  const FEAT = pyrIdx.filter((i) => cells[i].kind === 'pyrL').sort((a, b) => (Math.abs(cells[a].soma.x - CXX) + Math.abs(cells[a].soma.z - 3)) - (Math.abs(cells[b].soma.x - CXX) + Math.abs(cells[b].soma.z - 3)))[0];
  const featG = glow(0xffd28a, 2.2); featG.position.copy(cells[FEAT].soma); featG.material.opacity = 0.7;
  const flashes = [], spikes = Array.from({ length: 48 }, () => ({ g: glow(0xfff0b0, 0.9), path: null, s: 0, sp: 0 }));
  const flashCell = (ci, col = 0xffffff) => { const c = cells[ci]; flashes.push({ ci, t: 0, col }); if (c.axon) { const sp = spikes.find((q) => !q.path); if (sp) { sp.path = c.axon; sp.s = 0; sp.sp = 1.6 + rnd(); sp.g.material.color.setHex(0xfff0b0); } } };
  const sendUp = (pts) => { const sp = spikes.find((q) => !q.path); if (sp) { sp.path = pts; sp.s = 0; sp.sp = 1.3; sp.g.material.color.setHex(0x8fc4ff); } };
  const cFl = new THREE.Color(); let ctxAcc = 0, hiL = -1;
  const paintCells = () => { cells.forEach((c) => { const [im, k] = c.inst; cA.setHex(cBase(c)); if (hiL >= 0 && c.layer !== hiL) cA.multiplyScalar(0.28); im.setColorAt(k, cA); }); somaP.instanceColor.needsUpdate = somaO.instanceColor.needsUpdate = true; };
  function hiLayer(i) { hiL = i; bands.forEach((b, k) => (b.material.opacity = i < 0 ? 0.035 : k === i ? 0.16 : 0.015)); lines.material.opacity = i < 0 ? 0.62 : 0.32; quote(i === 3 ? 'cxl4' : 'cxlayers'); stEl.textContent = i < 0 ? '' : `Layer ${['I', 'II', 'III', 'IV', 'V', 'VI'][i]} highlighted`; paintCells(); }
  const CTX_RUN = [[0, 1.8, 'cxl4', '1 · Sensory input arrives from below and spreads in layer IV (blue)'], [1.8, 3.4, 'cxlayers', '2 · Neurons in layer IV respond (illustrative pattern)'], [3.4, 5.6, 'pyramid', '3 · Pyramidal neurons fire; their axons run down to the white matter (illustrative)'], [5.6, 7.0, 'cxareas', '4 · Back to background activity']];
  function resetCtx() { flashes.length = 0; spikes.forEach((q) => { q.path = null; q.g.visible = false; }); paintCells(); }
  function ctxStep(t, dt) {
    ctxAcc += dt; const rate = t < 0 || t > 5.6 ? 0.12 : 0.05; // background firing, busier during a run
    while (ctxAcc > rate) { ctxAcc -= rate; if (t < 0 || t > 5.6 || (t > 3.4 && t < 5.6)) flashCell(pyrIdx[(rnd() * pyrIdx.length) | 0]); else if (t > 1.8) flashCell(l4Idx[(rnd() * l4Idx.length) | 0], 0x9cf09a); }
    if (t >= 0 && t < 1.6 && Math.floor((t - dt) * 7) !== Math.floor(t * 7)) sendUp(thal[(rnd() * thal.length) | 0]);
    for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t += dt; const c = cells[f.ci], [im, k] = c.inst, a = Math.max(0, 1 - f.t / 0.5);
      cA.setHex(cBase(c)); if (hiL >= 0 && c.layer !== hiL) cA.multiplyScalar(0.28); cA.lerp(cFl.setHex(f.col), a * 0.9); im.setColorAt(k, cA); if (a <= 0) flashes.splice(i, 1); }
    somaP.instanceColor.needsUpdate = somaO.instanceColor.needsUpdate = true;
    spikes.forEach((q) => { if (!q.path) { q.g.visible = false; return; } q.s += dt * q.sp / (q.path.length * 0.06); const f = Math.min(1, q.s), n = q.path.length - 1, j = Math.min(n - 1, Math.floor(f * n)); q.g.position.lerpVectors(q.path[j], q.path[j + 1], Math.min(1, f * n - j)); q.g.visible = S.lv === 'cortex'; q.g.material.opacity = 0.9 * (1 - f * 0.5); if (f >= 1) { q.path = null; q.g.visible = false; } });
    featG.visible = S.lv === 'cortex'; featG.scale.setScalar(1 + 0.15 * Math.sin(performance.now() / 300));
  }
  ['I', 'II', 'III', 'IV', 'V', 'VI'].forEach((n, i) => { const [b, t] = layerAt(i); label(`Layer ${n}`, V(CXX - CW / 2 - 0.6, (b + t) / 2, CD / 2), 'cortex'); });
  label('Brain surface', V(CXX + 6, TOP + 1.0, CD / 2), 'cortex'); label('White matter (axons)', V(CXX - 4, BOT - 2.2, CD / 2), 'cortex');
  label('Pyramidal neuron (pyramid-shaped cell body)', cells[FEAT].soma.clone().add(V(0.8, 0.2, 0.5)), 'cortex');
  label('Incoming sensory axons (blue)', V(CXX + 14, BOT - 3.0, CD / 2), 'cortex');

  // ---------------------------------------------------------- inside a K+ channel (placed at x = 130): four subunits around a pore, a narrow
  // selectivity filter and a gate at the inner end; K+ sheds its water shell inside the filter (size exclusion); Na+ does not pass
  const KX = 130, kg = new THREE.Group(); kg.position.set(KX, 0, 0); scene.add(kg);
  const lipK = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0xc9d3e6), 2 * 30 * 18); let lk = 0;
  for (const y of [1.55, -1.55]) for (let i = 0; i < 30; i++) for (let k = 0; k < 18; k++) { const x = -9 + i * 0.62, z = -5.4 + k * 0.62; if (Math.hypot(x, z) < 2.9 || z > 0.7) continue; /* front half cut away: a cross-section */ m4.makeTranslation(x, y, z); lipK.setMatrixAt(lk++, m4); }
  lipK.count = lk; kg.add(lipK); const kcore = new THREE.Mesh(new THREE.BoxGeometry(18.6, 2.6, 6.1), glass(0xe8d9a8, 0.16)); kcore.position.z = -2.35; kg.add(kcore);
  const helix = (r, h, turns, x, z, col) => { const pts = []; for (let i = 0; i <= 80; i++) { const a = (i / 80) * turns * Math.PI * 2; pts.push(V(x + Math.cos(a) * r, -h / 2 + (i / 80) * h, z + Math.sin(a) * r)); } return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.13, 8), mat(col, { roughness: 0.4 })); };
  const kInner = [];
  for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2 + Math.PI / 4, col = s % 2 ? 0x8a7cff : 0xb58cff;
    kg.add(helix(0.34, 5.2, 5, Math.cos(a) * 2.25, Math.sin(a) * 2.25, col));
    const piv = new THREE.Group(); piv.position.set(Math.cos(a) * 1.2, 1.4, Math.sin(a) * 1.2); kg.add(piv);
    const inner = helix(0.3, 4.2, 4, 0, 0, col); inner.position.set(0, -2.1, 0); piv.add(inner); piv.userData.a = a; kInner.push(piv); }
  const filtM = mat(0xff5a4a, { emissive: 0x4a0a05 }), filt = [];
  for (let r = 0; r < 4; r++) for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2 + Math.PI / 4, o = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), filtM); o.position.set(Math.cos(a) * 0.5, 0.9 + r * 0.38, Math.sin(a) * 0.5); kg.add(o); filt.push(o); }
  const watM = mat(0x9fe3ff, { transparent: true, opacity: 0.8 });
  const WDIR = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)];
  const kIons = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), mat(0xb48cff, { emissive: 0x3a1a7a, emissiveIntensity: 0.6 })); kg.add(m);
    const w = WDIR.map(() => { const q = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), watM); kg.add(q); return q; }); return { m, w, g: glow(0xc8a8ff, 0.9), p0: V((rnd() - 0.5) * 2.4, -3.6 - i * 0.55, (rnd() - 0.5) * 2.4) }; });
  const naK = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), mat(0xffa94d, { emissive: 0x5a2a00 })); kg.add(naK);
  const naW = WDIR.map(() => { const q = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), watM); kg.add(q); return q; });
  let kPassed = 0;
  const K_RUN = [[0, 1.4, 'k', '1 · The gate at the inner end opens'], [1.4, 3.4, 'sizeex', '2 · K⁺ sheds its water shell to fit the narrow selectivity filter'], [3.4, 6.6, 'select', '3 · K⁺ ions pass in single file and leave the cell'], [6.6, 8.4, 'repol', '4 · K⁺ leaving carries positive charge out: repolarization'], [8.4, 9.4, 'k', '5 · The gate closes']];
  function resetK() { kPassed = 0; kInner.forEach((p) => p.rotation.set(0, 0, 0)); kIons.forEach((q) => { q.m.position.copy(q.p0); q.done = false; }); }
  function kStep(t) {
    const T = performance.now() / 1000, open = t < 0 ? 0 : sm(t / 1.2) * (1 - sm((t - 8.4) / 0.8));
    kInner.forEach((p) => { const a = p.userData.a; p.rotation.set(Math.sin(a) * 0.32 * open, 0, -Math.cos(a) * 0.32 * open); });
    kIons.forEach((q, i) => {
      const f = t < 0 ? 0 : Math.max(0, Math.min(1, (t - 1.4 - i * 0.7) / 2.2)); let x, y, z;
      if (f <= 0) { x = q.p0.x + Math.sin(T * 2 + i) * 0.15; y = q.p0.y + Math.cos(T * 1.7 + i) * 0.12; z = q.p0.z; }
      else { y = q.p0.y + f * (4.2 - q.p0.y + 0.4); const pull = Math.min(1, f * 3); x = y < 0.4 ? q.p0.x * (1 - pull) : 0; z = y < 0.4 ? q.p0.z * (1 - pull) : 0; if (y > 3.4) { x = (i % 3 - 1) * 0.9 * (y - 3.4); z = ((i + 1) % 3 - 1) * 0.9 * (y - 3.4); } }
      q.m.position.set(x, y, z); const inFilter = y > 0.55 && y < 2.4; // the water shell is shed only inside the narrow filter
      q.w.forEach((w, j) => { w.visible = !inFilter; w.position.copy(q.m.position).addScaledVector(WDIR[j], 0.36); });
      q.g.visible = S.lv === 'kch' && inFilter; q.g.position.copy(q.m.position).add(kg.position);
      if (f >= 1 && !q.done) { q.done = true; kPassed++; } });
    const nf = t < 0 ? 0 : Math.max(0, Math.min(1, (t - 2.0) / 1.6)), ny = -3.2 + Math.sin(nf * Math.PI) * 3.4; // Na+ comes up, cannot enter the filter, goes back
    naK.position.set(1.0 + Math.sin(T) * 0.1, Math.min(ny, 0.35), 0.6); naW.forEach((w, j) => w.position.copy(naK.position).addScaledVector(WDIR[j], 0.3));
    filtM.emissiveIntensity = kIons.some((q) => q.m.position.y > 0.6 && q.m.position.y < 2.4) ? 1.6 : 0.4;
    if (S.lv === 'kch' && t >= 0) stateEl.hidden = false, stateEl.innerHTML = `<b>K⁺ through the channel:</b> ${kPassed} of ${kIons.length}<br>Gate: ${open > 0.5 ? '<b class="op">open</b>' : 'closed'}`;
  }
  label('Selectivity filter (narrowest part of the pore)', V(KX + 0.9, 2.6, 0.6), 'kch'); label('Gate (inner end)', V(KX + 1.6, -1.9, 1.2), 'kch');
  label('Channel protein: four subunits', V(KX - 3.6, 3.0, 0), 'kch'); label('K⁺ with its water shell', V(KX - 1.6, -3.6, 1.6), 'kch', () => !S.run);
  label('Na⁺ (does not pass this channel)', V(KX + 1.5, -1.6, 1.4), 'kch'); label('Outside the cell', V(KX - 8, 4.0, 0), 'kch'); label('Inside the cell', V(KX - 8, -4.0, 0), 'kch'); label('Membrane (cut open)', V(KX + 6.5, 1.9, 0.4), 'kch');

  // ---------------------------------------------------------- labels
  lblHost.innerHTML = LB.map((l, i) => `<span class="sy-lbl" data-i="${i}">${esc(l.name)}</span>`).join('');
  const lblEls = [...lblHost.children];
  if (matchMedia('(max-width: 640px)').matches) LB.forEach((l, i) => { if (i !== enzLbl) lblEls[i].textContent = l.name.split(' (')[0]; }); // phones: short names

  // ---------------------------------------------------------- state, camera glides, timelines
  const S = { lv: 'syn', dm: 'one', run: null, t: 0, pause: false, spd: 1, glide: null, tour: null, mode: 'A', sys: 'glu', rc: 'iono', moved: {}, stim: 'th', press: null, marks: [], v: -70 };
  const srcOf = (k) => (Q[k][2] === 'bn' ? SRC_BN : Q[k][2] ? SRC_BIO : SRC), citeOf = (ch) => (ch.startsWith('Fig') || ch.startsWith('p.') ? ch : 'section ' + ch);
  const quote = (k) => { const [ch, t] = Q[k]; qEl.innerHTML = `“${esc(t)}”<cite>${esc(srcOf(k))}, ${citeOf(ch)}</cite>`; };
  // ---------------------------------------------------------- guide card (what you see, quotes, progress, a self-check built from a quote)
  const LV_ORDER = ['cortex', 'neuron', 'dend', 'syn', 'ion', 'kch'];
  const GUIDE = {
    cortex: { sub: 'A schematic block of cortex cut from the brain surface down to the white matter: six layers, pyramidal neurons reaching up through them, other neuron types, and incoming sensory axons. Highlight a layer, press Fire for an illustrative wave of activity, or dive into one neuron.', q: ['cxgray', 'cxlayers', 'brodmann'], quiz: ['cxlayers', 'six', ['three', 'six', 'ten']] },
    neuron: { sub: 'One neuron from end to end: dendrites that receive, the cell body, the axon hillock and initial segment, a myelinated axon with nodes, and the terminals.', q: ['soma', 'neuron', 'pyramid'], quiz: ['soma', 'soma', ['axon', 'soma', 'synapse']] },
    dend: { sub: 'A stretch of dendrite covered in spines. Watch inputs add up on the way to the cell body, or zoom into one spine to see it strengthen or weaken.', q: ['spines', 'graded', 'sumst'], quiz: ['spines', 'dendritic spines', ['dendritic spines', 'myelin sheaths', 'nodes of Ranvier']] },
    syn: { sub: 'One synapse cut open: the end bulb with its vesicles, the cleft, and the receptors on the spine. Pick a transmitter and a receptor type, then Fire.', q: ['synapse', 'ca', 'fuse'], quiz: ['fuse', 'synaptic cleft', ['synaptic cleft', 'axon hillock', 'myelin sheath']] },
    ion: { sub: 'A patch of membrane with each kind of channel and the pump. Fire a stimulus, try a second one during the refractory period, or press the membrane.', q: ['select', 'absref', 'pumpatp'], quiz: ['absref', 'absolute refractory period', ['absolute refractory period', 'resting potential', 'summation']] },
    kch: { sub: 'Inside one potassium channel: four protein subunits around a pore, a narrow filter, and a gate. Fire to open it and watch K⁺ pass in single file.', q: ['sizeex', 'select', 'repol'], quiz: ['sizeex', 'size exclusion', ['size exclusion', 'summation', 'exocytosis']] },
  };
  const gEl = el.querySelector('[data-card=guide]'), fadeEl = el.querySelector('.sy-fade'), titleEl = el.querySelector('.sy-title');
  function showTitle(lv) { const i = LV_ORDER.indexOf(lv), L = LEVELS.find((x) => x[0] === lv); if (i < 0 || !L) return; titleEl.hidden = true; void titleEl.offsetWidth; titleEl.innerHTML = `<small>Level ${i + 1} of ${LV_ORDER.length}</small><b>${esc(L[1])}</b><i>${esc(L[2])}</i>`; titleEl.hidden = false; }
  function renderGuide(lv) {
    const G = GUIDE[lv]; if (!G) { gEl.hidden = true; return; } gEl.hidden = false; const i = LV_ORDER.indexOf(lv), L = LEVELS.find((x) => x[0] === lv);
    const [qk, ans, opts] = G.quiz, txt = Q[qk][1], at = txt.toLowerCase().indexOf(ans.toLowerCase());
    const cloze = at < 0 ? esc(txt) : esc(txt.slice(0, at)) + '<b>_____</b>' + esc(txt.slice(at + ans.length));
    gEl.innerHTML = `<div><h4>${esc(L[1])}</h4><p class="sub">${esc(G.sub)}</p>${G.q.map((k) => `<p class="fine">“${esc(Q[k][1])}” <cite>${esc(srcOf(k).split(',')[0])}, ${citeOf(Q[k][0])}</cite></p>`).join('')}<div class="steps">${LV_ORDER.map((_, k) => `<span class="${k <= i ? 'on' : ''}"></span>`).join('')}</div></div>
      <div class="chk"><b>Check yourself</b><p>${cloze}</p><div>${opts.map((o) => `<button data-a="${esc(o)}">${esc(o)}</button>`).join('')}</div><p class="fine muted" data-fb>Fill the gap from the quoted text.</p></div>`;
    gEl.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { const ok = b.dataset.a === ans; b.classList.add(ok ? 'ok' : 'no'); gEl.querySelector('[data-fb]').innerHTML = ok ? `Correct. “${esc(txt)}” <cite>${esc(srcOf(qk).split(',')[0])}, ${citeOf(Q[qk][0])}</cite>` : 'Not quite: try again.'; }));
  }

  const go = (lv, instant) => {
    if (lv === 'brain' || lv === 'cells') { studio?.tab?.(lv === 'brain' ? 'view' : 'cells'); return; }
    const prev = S.lv; S.lv = lv; el.querySelectorAll('[data-lv]').forEach((b) => b.classList.toggle('on', b.dataset.lv === lv));
    const [p0, t] = CAM[lv === 'dend' && (S.dm === 'ltp' || S.dm === 'ltd') ? 'spine' : lv], asp = cam.aspect || 1.6, p = t.clone().add(p0.clone().sub(t).multiplyScalar(Math.max(1, 1.45 / asp))); // tall phone screens: step back so the width fits
    const di = LV_ORDER.indexOf(lv) - LV_ORDER.indexOf(prev);
    if (instant) { cam.position.copy(p); oc.target.copy(t); }
    else if (di !== 0 && prev !== lv) { // a cut through a soft flash, then a dolly: in when going deeper, out when zooming back
      fadeEl.classList.add('on'); S.glide = null;
      setTimeout(() => { cam.position.copy(t.clone().add(p.clone().sub(t).multiplyScalar(di > 0 ? 2.4 : 0.35))); oc.target.copy(t); S.glide = { p0: cam.position.clone(), t0: t.clone(), p, t, s: 0, dur: 1.6 }; fadeEl.classList.remove('on'); }, 260);
      showTitle(lv);
    } else S.glide = { p0: cam.position.clone(), t0: oc.target.clone(), p, t, s: 0 };
    tr.hidden = !['ion', 'neuron', 'dend'].includes(lv); stop(); quote(lv === 'cortex' ? 'cxgray' : lv === 'kch' ? 'select' : lv === 'neuron' ? 'soma' : lv === 'dend' ? DM_Q[S.dm] : lv === 'syn' ? 'synapse' : 'rest'); renderGuide(lv); stEl.textContent = lv === 'ion' ? 'At rest: −70 mV' : '';
    el.querySelectorAll('.sy-opts').forEach((o) => (o.hidden = o.dataset.for !== lv)); card.hidden = lv !== 'syn'; dcard.hidden = lv !== 'dend'; icard.hidden = stateEl.hidden = lv !== 'ion'; applySyn();
    if (lv === 'ion') drawTrace(0, vIon(), 9.6, ION_NOTE); if (lv === 'neuron') drawTrace(0, vNeuF(), neuEnd(), NEU_NOTE); if (lv === 'dend') { const r = dendRun(); drawTrace(0, vDend, r[r.length - 1][1], dendNote()); }
  };
  // synapse: [start, end, quote key, stage text]; step 5 and 6 follow the chosen transmitter system and receptor class
  const postOf = () => X().post;
  const synSteps = () => {
    const post = postOf(), s5 = S.rc === 'meta' ? [6.0, 7.4, 'meta', '5 · Metabotropic receptor: G protein → effector protein → second messenger (cAMP)']
      : post === 'dep' ? [6.0, 7.4, 'psp', '5 · Ionotropic receptors open: depolarization, an EPSP (toward threshold)'] : post === 'hyp' ? [6.0, 7.4, 'psp', '5 · Ionotropic receptors open: hyperpolarization, an IPSP (away from threshold)']
      : [6.0, 7.4, 'mixed', '5 · The effect depends on the receptor: some excite (orange), some inhibit (blue)'];
    return [[0, 1.4, 'synapse', '1 · An action potential travels down the axon'], [1.4, 2.8, 'ca', '2 · Ca²⁺ channels open, Ca²⁺ enters'], [2.8, 4.2, 'fuse', '3 · Vesicles fuse: transmitter released'],
      [4.2, 6.0, 'bind', '4 · Transmitter crosses the cleft and binds receptors'], s5, [7.4, 9.6, X().q, `6 · Cleared: ${X().elim.toLowerCase()}`]];
  };
  // dendrite: summation of postsynaptic potentials (OpenStax A&P 12.5) and spine plasticity (OpenStax Biology 2e 35.2).
  // Each input makes an EPSP/IPSP that travels to the initial segment; the trace adds them there. Sizes illustrative.
  const DM_Q = { one: 'graded', spatial: 'sumst', temporal: 'sumst', mix: 'figB', ltp: 'ltp', ltd: 'ltd' };
  const DEV = { one: [[0, 0.5, 8]], spatial: [[-8, 0.5, 8], [-4.5, 0.55, 8], [0, 0.6, 8], [6, 0.65, 8]], temporal: [0, 1, 2, 3, 4].map((i) => [0, 0.4 + 0.3 * i, 8]), mix: [[-8, 0.5, 8], [0, 0.55, 8], [6, 0.6, 8], [-4.5, 0.55, -8], [3, 0.6, -8]] };
  const PSPK = (s) => (s < 0 ? 0 : (1 - Math.exp(-s / 0.12)) * Math.exp(-s));
  const ARR = 16, arrive = (x, t0) => t0 + (13 - x) / ARR;
  const sumAt = (t) => -70 + DEV[S.dm].reduce((v, [x, t0, a]) => v + a * PSPK(t - arrive(x, t0)), 0);
  const TC = {}, crossT = () => { if (!(S.dm in TC)) { TC[S.dm] = null; for (let t = 0; t < 7; t += 0.01) if (sumAt(t) >= -55) { TC[S.dm] = t; break; } } return TC[S.dm]; };
  const PL = { ltp: { pulses: [0.2, 0.6, 1.0, 1.4], test: 6.6, before: 4, after: 7 }, ltd: { pulses: [0.3], test: 5.2, before: 4, after: 2 } };
  const vPl = (t) => { const P = PL[S.dm]; return -70 + P.pulses.reduce((v, p) => v + P.before * PSPK(t - p - 0.15), 0) + P.after * PSPK(t - P.test - 0.15); };
  const vDend = (t) => { if (plastic()) return vPl(t); const tc = S.dm === 'spatial' || S.dm === 'temporal' ? crossT() : null; if (tc == null || t < tc) return sumAt(t);
    const s = t - tc; return s < 0.4 ? -55 + 85 * sm(s / 0.4) : s < 1.0 ? 30 - 108 * sm((s - 0.4) / 0.6) : s < 1.8 ? -78 + 8 * sm((s - 1.0) / 0.8) : -70; };
  const dendNote = () => (plastic() ? 'mV in this spine · EPSP sizes illustrative' : 'mV at the initial segment · summed sizes illustrative');
  function dendRun() {
    const m = S.dm;
    if (m === 'ltp') return [[0, 1.8, 'plast', '1 · Repeated input: glutamate is released again and again'], [1.8, 3.2, 'mg', '2 · The spine depolarizes: Mg²⁺ is forced out of the NMDA receptors'], [3.2, 4.8, 'f18ltp', '3 · Ca²⁺ enters through the NMDA receptors (CaMKII cascade)'],
      [4.8, 6.4, 'ampa', '4 · More AMPA receptors are inserted into the membrane'], [6.4, 8.2, 'stronger', '5 · Next release: more AMPA receptors, a larger EPSP']];
    if (m === 'ltd') return [[0, 1.6, 'f18ltd', '1 · Low-rate input: few glutamate molecules bind'], [1.6, 3.0, 'f18ltd', '2 · A little Ca²⁺ flows in through the NMDA receptors'], [3.0, 5.0, 'ltd', '3 · A different cascade: AMPA receptors are removed (endocytosis)'],
      [5.0, 6.8, 'weaker', '4 · Next release: fewer AMPA receptors, a smaller EPSP']];
    if (m === 'one') return [[0, 1.2, 'graded', '1 · One excitatory input on one spine'], [1.2, 2.6, 'gradtemp', '2 · A small, local EPSP spreads toward the cell body and fades'], [2.6, 4.2, 'subth', '3 · Alone it stays below −55 mV: no action potential']];
    if (m === 'mix') return [[0, 1.2, 'psp', '1 · Excitatory (green) and inhibitory (red) inputs arrive together'], [1.2, 2.8, 'figB', '2 · The IPSPs pull the sum away from threshold'], [2.8, 4.4, 'subth', '3 · −55 mV not reached: no action potential']];
    const tc = crossT(), first = m === 'spatial' ? ['spatial', '1 · Several inputs on different spines fire together'] : ['temporal', '1 · One input fires again and again, quickly'];
    return [[0, tc - 0.6, first[0], first[1]], [tc - 0.6, tc, 'sumst', m === 'spatial' ? '2 · Spatial summation: their EPSPs add up' : '2 · Temporal summation: each EPSP lands before the last has faded'],
      [tc, tc + 0.5, 'initseg', '3 · The sum reaches −55 mV at the initial segment'], [tc + 0.5, tc + 2.0, 'figA', '4 · An action potential starts (all or none)']];
  }
  // one neuron: OpenStax Fig 12.26 point A (excitatory inputs sum past threshold) or point B (excitatory + inhibitory mix)
  const NEU = {
    A: [[0, 1.6, 'psp', '1 · Inputs arrive on the dendrites: excitatory postsynaptic potentials (green)'], [1.6, 3.0, 'figA', '2 · They add up on the way to the axon hillock (summation)'], [3.0, 4.0, 'hillock', '3 · −55 mV reached at the initial segment: an action potential starts'],
      [4.0, 6.2, 'saltatory', '4 · It jumps from node to node along the myelin (saltatory conduction)'], [6.2, 8.0, 'nodes', '4 · Node spacing keeps it above threshold at the next node'], [8.0, 9.6, 'terminal', '5 · It reaches the synaptic end bulbs: on to the next synapse']],
    B: [[0, 1.6, 'psp', '1 · Excitatory (green) and inhibitory (red) inputs arrive'], [1.6, 3.0, 'figB', '2 · Summation: the inhibitory inputs pull the other way'], [3.0, 4.6, 'noap', '3 · Threshold (−55 mV) not reached: no action potential']],
  };
  const NEU_NOTE = 'mV at the axon hillock · summed step sizes illustrative';
  const neuEnd = () => NEU[S.mode][NEU[S.mode].length - 1][1];
  const vNeu = (t, m) => { if (t < 0.8) return -70; if (m === 'B') return t < 2.4 ? -70 + 7 * sm((t - 0.8) / 1.6) : -63 - 7 * sm((t - 2.4) / 2.2);
    if (t < 3.0) return -70 + 15 * sm((t - 0.8) / 2.2); if (t < 3.4) return -55 + 85 * sm((t - 3.0) / 0.4); if (t < 4.0) return 30 - 108 * sm((t - 3.4) / 0.6); if (t < 4.8) return -78 + 8 * sm((t - 4.0) / 0.8); return -70; };
  const vNeuF = () => (t) => vNeu(t, S.mode);
  // action potential, OpenStax Fig 12.24 stages; voltages only where the text gives them
  const AP = [[0, 1.6, 'rest', '1 · At rest −70 mV', -70, -70], [1.6, 3.2, 'thresh', '2 · Stimulus: depolarizes to −55 mV (threshold)', -70, -55], [3.2, 4.8, 'nagates', '3 · Na⁺ channels open: rapid rise toward +30 mV', -55, 30],
    [4.8, 6.4, 'k', '4 · Na⁺ inactivation gate closes, K⁺ channels open: repolarization', 30, -70], [6.4, 8.0, 'hyper', '5 · K⁺ keeps leaving: hyperpolarization', -70, null], [8.0, 9.6, 'pump', '6 · Back to rest; the Na⁺/K⁺ pump restores the gradients', null, -70]];
  // stimulus strength: strong reaches threshold sooner (time-warped stage 2), the rest of the action potential is identical (all or none)
  const warp = (t) => (t < 1.6 ? t : t < 2.4 ? 1.6 + (t - 1.6) * 2 : t + 0.8), unwarp = (T) => (T <= 1.6 ? T : T <= 3.2 ? 1.6 + (T - 1.6) / 2 : T - 0.8);
  const WEAK = [[0, 1.6, 'rest', '1 · At rest −70 mV'], [1.6, 2.8, 'subth', '2 · Weak stimulus: depolarizes, but stays below −55 mV'], [2.8, 4.8, 'noap', '3 · Threshold not reached: no action potential, back to rest']];
  const apFor = () => S.stim === 'weak' ? WEAK : S.stim === 'strong' ? AP.map((st, i) => [unwarp(st[0]), unwarp(st[1]), i === 1 ? 'allnone' : st[2], i === 1 ? '2 · Strong stimulus: well past −55 mV, quickly' : st[3]]) : AP;
  const baseT = () => (S.stim === 'strong' ? warp(S.t) : S.t);
  const vWeak = (t) => (t < 1.6 ? -70 : t < 2.6 ? -70 + 8 * sm((t - 1.6) / 1.0) : -62 - 8 * sm((t - 2.6) / 2.2));
  const vIon = () => (S.stim === 'weak' ? vWeak : S.stim === 'strong' ? (t) => vAt(warp(t)) : vAt);
  const ION_NOTE = 'mV · drawn through the textbook values, not a recording';
  const stop = () => { S.run = null; S.t = 0; S.marks = []; resetSyn(); resetIon(); resetNeu(); resetDend(); resetCtx(); resetK(); };
  const fire = () => { resetSyn(); resetNeu(); resetDend(); resetCtx(); resetK(); S.marks = []; if (S.lv === 'ion') resetIon(); S.run = S.lv === 'ion' ? apFor() : S.lv === 'cortex' ? CTX_RUN : S.lv === 'kch' ? K_RUN : S.lv === 'neuron' ? NEU[S.mode] : S.lv === 'dend' ? dendRun() : synSteps(); S.t = 0; S.stage = -1; };
  const dcard = el.querySelector('[data-card=dend]'), card = el.querySelector('[data-card=syn]'), icard = el.querySelector('[data-card=ion]'), stateEl = el.querySelector('.sy-state');
  function applySyn() {
    const x = X(), meta = S.rc === 'meta'; gp.visible = eff.visible = meta; enz.forEach((m) => (m.visible = x.fate === 'enzyme'));
    lblEls[enzLbl].textContent = `Enzyme in the cleft (${x.enz || 'none'})`; LB[enzLbl].w = 0;
    card.innerHTML = `<b>${esc(x.name)}</b> <small>Table 12.3, “Characteristics of Neurotransmitter Systems”, cells quoted</small><dl><dt>Neurotransmitters</dt><dd>${esc(x.nt)}</dd><dt>Receptors</dt><dd>${esc(x.rec)}</dd><dt>Elimination</dt><dd>${esc(x.elim)}</dd><dt>Postsynaptic effect</dt><dd>${esc(x.eff)}</dd></dl><cite>${esc(SRC)}, Table 12.3</cite>`;
  }
  el.querySelector('[data-sys]').value = S.sys;
  el.querySelector('[data-sys]').onchange = (e) => { S.sys = e.target.value; stop(); applySyn(); quote(X().q); stEl.textContent = ''; };
  el.querySelectorAll('[data-rc]').forEach((b) => (b.onclick = () => { S.rc = b.dataset.rc; el.querySelectorAll('[data-rc]').forEach((c) => c.classList.toggle('on', c === b)); stop(); applySyn(); quote(S.rc === 'meta' ? 'meta' : 'iono'); stEl.textContent = ''; }));
  el.querySelector('[data-stim]').onchange = (e) => { S.stim = e.target.value; stop(); quote(S.stim === 'weak' ? 'subth' : S.stim === 'strong' ? 'allnone' : 'thresh'); stEl.textContent = ''; drawTrace(0, vIon(), 9.6, ION_NOTE); };
  el.querySelector('[data-again]').onclick = () => {
    if (S.lv !== 'ion') return; const b = baseT();
    if (!S.run || S.stim === 'weak' || b >= 8.0) { fire(); return; }
    if (b < 3.2) { S.marks.push([S.t, '#9aa7b8']); quote('allnone'); stEl.textContent = 'Second stimulus: already on the way to threshold, and the action potential is all or none'; return; }
    if (b < 6.4) { S.marks.push([S.t, '#ff6b6b']); quote('absref'); stEl.textContent = 'Second stimulus ignored: absolute refractory period (Na⁺ inactivation gate is closed)'; return; }
    if (S.stim === 'strong') { S.marks = []; S.moved = {}; S.t = unwarp(1.6); S.stage = -1; quote('relref'); stEl.textContent = 'Relative refractory period: a strong second stimulus starts a new action potential'; return; }
    S.marks.push([S.t, '#ffb347']); quote('relref'); stEl.textContent = 'Second stimulus too weak: relative refractory period (K⁺ still leaving). Try the strong stimulus.';
  };
  el.querySelector('[data-press]').onclick = () => { if (S.lv !== 'ion') return; S.press = 0; S.moved.mech = 0; quote('mech'); };
  const showCh = (k) => { const [q, n] = CH_Q[k]; quote(q); stEl.textContent = n; };
  icard.innerHTML = `<b>How the membrane controls ions</b> <small>click a channel in 3D, or here</small><div class="sy-chips">${Object.entries(CH_Q).map(([k, [, n]]) => `<button data-ch="${k}">${n}</button>`).join('')}</div>
    ${['bilayer', 'select', 'sizeex', 'surface', 'anions'].map((k) => `<p class="fine">“${esc(Q[k][1])}”</p>`).join('')}<cite>${esc(SRC)}, section 12.4</cite>`;
  icard.querySelectorAll('[data-ch]').forEach((b) => (b.onclick = () => showCh(b.dataset.ch)));
  const ray = new THREE.Raycaster(); let down = null;
  cv.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  cv.addEventListener('pointerup', (e) => {
    if (S.lv !== 'ion' || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
    for (const hit of ray.intersectObjects([...Object.values(ch), pump], true)) { let o = hit.object; while (o && !o.userData.key) o = o.parent; if (o) { showCh(o.userData.key); return; } }
  });
  el.querySelectorAll('[data-nm]').forEach((b) => (b.onclick = () => { S.mode = b.dataset.nm; el.querySelectorAll('[data-nm]').forEach((c) => c.classList.toggle('on', c === b)); stop(); quote(S.mode === 'A' ? 'figA' : 'figB'); stEl.textContent = ''; drawTrace(0, vNeuF(), neuEnd(), NEU_NOTE); }));
  el.querySelectorAll('[data-dm]').forEach((b) => (b.onclick = () => { S.dm = b.dataset.dm; el.querySelectorAll('[data-dm]').forEach((c) => c.classList.toggle('on', c === b)); go('dend'); }));
  dcard.innerHTML = `<b>Inputs on a dendrite</b> <small>what the textbooks say</small>${['spines', 'spsyn', 'graded', 'sumst', 'initseg', 'plast'].map((k) => `<p class="fine">“${esc(Q[k][1])}” <cite>${Q[k][2] === 'bn' ? 'Behavioral Neuroscience' : Q[k][2] ? 'Biology 2e' : 'A&amp;P'} ${Q[k][0]}</cite></p>`).join('')}<cite>${esc(SRC)}; ${esc(SRC_BIO)}</cite>`;
  el.querySelector('[data-fire]').onclick = fire;
  const step = (d) => { const i = LV_ORDER.indexOf(S.lv) + d; if (i < 0) { go('cells'); return; } if (i < LV_ORDER.length) go(LV_ORDER[i]); };
  el.querySelector('[data-in]').onclick = () => step(1); el.querySelector('[data-out]').onclick = () => step(-1);
  const wrap = el.querySelector('.sy-wrap'); wrap.tabIndex = 0;
  wrap.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { step(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); } else if (e.key === ' ' || e.key === 'f') { fire(); e.preventDefault(); } });
  el.querySelector('[data-present]').onclick = () => { wrap.requestFullscreen?.().catch(() => {}); wrap.focus(); tour(); };
  el.querySelectorAll('[data-layer]').forEach((b) => (b.onclick = () => { el.querySelectorAll('[data-layer]').forEach((c) => c.classList.toggle('on', c === b)); hiLayer(+b.dataset.layer); }));
  el.querySelector('[data-dive]').onclick = () => { if (S.lv !== 'cortex') return; const f = cells[FEAT]; S.glide = { p0: cam.position.clone(), t0: oc.target.clone(), p: f.soma.clone().add(V(0, 1.2, 4.5)), t: f.soma.clone(), s: 0, dur: 1.1 }; quote('pyramid'); stEl.textContent = 'Diving into one pyramidal neuron…'; setTimeout(() => go('neuron'), 1150); };
  el.querySelector('[data-pause]').onclick = (e) => { S.pause = !S.pause; e.target.textContent = S.pause ? 'Resume' : 'Pause'; };
  el.querySelector('[data-spd]').onchange = (e) => (S.spd = +e.target.value);
  el.querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => (b.dataset.lv === 'all' ? tour() : go(b.dataset.lv))));
  // guided tour: each level gets its title card, a pause, one Fire, then the next level once the run has finished
  const TOUR = [['cortex', null], ['neuron', () => { S.mode = 'A'; }], ['dend', () => { S.dm = 'spatial'; el.querySelectorAll('[data-dm]').forEach((c) => c.classList.toggle('on', c.dataset.dm === 'spatial')); }], ['syn', null], ['ion', null], ['kch', null]];
  function tour() { S.tour = { i: -1, phase: 'next', t: 0 }; }
  function tourStep(dt) {
    const T = S.tour; T.t += dt;
    if (T.phase === 'next') { T.i++; if (T.i >= TOUR.length) { S.tour = null; return; } const [lv, pre] = TOUR[T.i]; pre?.(); go(lv); T.phase = 'wait'; T.t = 0; }
    else if (T.phase === 'wait' && T.t > 2.6) { fire(); T.phase = 'run'; T.t = 0; }
    else if (T.phase === 'run' && !S.run && T.t > 0.5) { T.phase = 'rest'; T.t = 0; }
    else if (T.phase === 'rest' && T.t > 1.6) T.phase = 'next';
  }

  function resetDend() {
    rings.forEach((r) => (r.visible = false)); inp.forEach((q) => { q.bt.material.emissive.setHex(0x000000); if (q.head && q.head !== fHead) q.head.material.emissive.setHex(0x000000); });
    bouton.material.emissive.setHex(0x000000); fHead.material.emissive?.setHex(0x000000);
    rec.forEach((r, i) => { r.position.copy(recHome[i]); r.scale.setScalar(1); r.visible = true; }); mg.forEach((g) => { g.m.position.copy(g.home); g.m.visible = true; });
    spare.forEach((q) => q.m.position.copy(q.home)); glPts.visible = ccPts.visible = false;
  }
  function dendStep(t) {
    if (plastic()) {
      const P = PL[S.dm], ltp = S.dm === 'ltp', pulses = [...P.pulses, P.test];
      bouton.material.emissive.setHex(pulses.some((p) => t > p && t < p + 0.35) ? 0x2a6a9a : 0x000000);
      glPts.visible = pulses.some((p) => t > p && t < p + 0.6);
      glD.forEach((d, i) => { const n = ltp ? GL : 14, k = i < n ? pulses.findIndex((p) => t > p && t < p + 0.6) : -1; const f = k < 0 ? 0 : sm((t - pulses[k] - (i % 8) * 0.02) / 0.4); const q = k < 0 ? V(0, -99, 0) : d.a.clone().lerp(d.b, f); glPos.set([q.x, q.y, q.z], i * 3); }); glG.attributes.position.needsUpdate = true;
      const out = ltp ? sm((t - 1.8) / 1.0) : sm((t - 1.6) / 0.8); mg.forEach((g, i) => { const go2 = ltp || i === 0; g.m.position.copy(g.home).add(V(0, go2 ? 0.25 * out : 0, go2 ? 0.5 * out : 0)); g.m.visible = !go2 || out < 0.97; });
      const c0 = ltp ? 3.2 : 1.6, c1 = ltp ? 4.8 : 3.0, nCa = ltp ? CC : 8; ccPts.visible = t > c0 && t < c1 + 0.4;
      ccD.forEach((d, i) => { const f = sm((t - c0 - (i % 10) * 0.06) / 1.1), q = i < nCa ? d.a.clone().lerp(d.b, f) : V(0, -99, 0); ccPos.set([q.x, q.y, q.z], i * 3); }); ccG.attributes.position.needsUpdate = true;
      fHead.material.color.setHex(t > c0 && t < c1 + 0.6 ? 0xc8f0d4 : 0xe7b6d4);
      if (ltp) spare.forEach((q, i) => q.m.position.lerpVectors(q.home, q.to, sm((t - 4.8 - i * 0.2) / 1.0)));
      else LTD_OUT.forEach((k, i) => { const f = sm((t - 3.0 - i * 0.25) / 1.2); rec[k].position.copy(recHome[k]).lerp(V(recHome[k].x * 0.6, headY + 0.1, recHome[k].z * 0.6), f); rec[k].scale.setScalar(1 - 0.4 * f); });
      const tp = P.test; rec.forEach((r, i) => { if (!ltp && LTD_OUT.includes(i)) return; r.material.emissive.setHex(0xff9a3d); r.material.emissiveIntensity = t > tp + 0.2 && t < tp + 1.0 ? 1.4 : 0.3; });
      if (ltp) spare.forEach((q) => { q.m.material.emissive.setHex(0xff9a3d); q.m.material.emissiveIntensity = t > tp + 0.2 && t < tp + 1.0 ? 1.4 : 0.3; });
      return;
    }
    const ev = DEV[S.dm];
    inp.forEach((q) => { const hit = ev.find(([x, t0]) => x === q.x && t > t0 - 0.25 && t < t0 + 0.15) || ev.find(([x, t0]) => x === q.x && Math.abs(t - t0) < 0.2); const inh = hit && hit[2] < 0;
      q.bt.material.emissive.setHex(hit ? (inh ? 0x8a1f1f : 0x2a6a9a) : 0x000000); if (q.head && q.head !== fHead) q.head.material.emissive.setHex(hit ? (inh ? 0x7a1010 : 0x1c6a34) : 0x000000); });
    let ri = 0; rings.forEach((r) => (r.visible = false));
    ev.forEach(([x, t0, a]) => { const s = t - t0; if (s < 0 || ri >= RING) return; const px = x + s * ARR; if (px > 13.3) return; const r = rings[ri++]; r.visible = true; r.position.set(px, 0, 0);
      r.material.color.setHex(a < 0 ? 0xff6b6b : 0x6fe39a); r.material.opacity = 0.85 * Math.exp(-s * 0.9); r.scale.setScalar(1 + 0.08 * Math.sin(s * 9)); });
  }
  function resetSyn() { ves.forEach((v) => { v.m.position.copy(v.home); v.m.scale.setScalar(1); v.m.visible = true; }); nt.visible = caPts.visible = naPts.visible = spike.visible = false; rec.forEach((r) => { r.material.emissive.setHex(0x2a1060); r.material.emissiveIntensity = 0.3; }); fHead.material.color.setHex(0xe7b6d4); gp.position.copy(gp0); eff.material.emissive.setHex(0x000000); cmPts.visible = false; enz.forEach((m) => m.scale.setScalar(1)); }
  function resetNeu() { inputs.forEach((x) => { x.b.material.emissive.setHex(0x000000); x.g.visible = false; }); [hill, iseg, ...nodes, ...bulbs].forEach((m) => (m.material.emissiveIntensity = 0)); apS.visible = false; }
  function resetIon() { S.moved = {}; mG.rotation.z = 0; finger.visible = false; S.press = null; dimple(0); S.v = -70; actG.position.y = 1.12; actG.rotation.z = 0; inG.position.set(0, -1.6, 0.9); kG.rotation.z = 0; [...naS, ...kS].forEach((q) => { q.mv = null; q.p.copy(q.p0); }); /* every run starts from the resting layout */ ligSite.visible = false; }
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  function synStep(t) {
    const x = X(), post = postOf(), meta = S.rc === 'meta';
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
      if (t > 7.4) { const g = sm((t - 7.4) / 1.8), fate = x.fate === 'enzyme' ? 2 : x.fate === 'n' ? 0 : i % 2; const dst = fate === 0 ? src.clone().add(V(0, 0.15, 0)) : fate === 1 ? V(d.to.x * 2.4, headY + 1.1, -1.4) : p.clone(); p = p.lerp(dst, g); if (fate === 2 && g > ((i * 0.618) % 1)) p.set(0, -99, 0); }
      ntPos.set([p.x, p.y, p.z], i * 3);
    }
    ntG.attributes.position.needsUpdate = true;
    rec.forEach((r, i) => { const inh = post === 'hyp' || (post === 'mix' && i % 2); const on = meta ? t > 4.6 && t < 6.4 || (i === 3 && t > 8.0 && t < 9.4) : t > 4.6 && t < 8; r.material.emissive.setHex(inh ? 0x3aa8ff : 0xff9a3d); r.material.emissiveIntensity = on ? 1.4 : 0.3; });
    fHead.material.color.setHex(!meta && t > 6 && t < 8.6 ? (post === 'hyp' ? 0x9cc8ff : post === 'dep' ? 0xffc9a8 : 0xe7b6d4) : 0xe7b6d4);
    enz.forEach((m, i) => { m.scale.setScalar(x.fate === 'enzyme' && t > 7.4 && t < 9.2 ? 1.6 + 0.4 * Math.sin(t * 9 + i) : 1); });
    naPts.visible = !meta && post !== 'hyp' && t > 6 && t < 8.6;
    if (meta) { gp.position.lerpVectors(gp0, eff0, sm((t - 6.0) / 0.8)); eff.material.emissive.setHex(t > 6.8 && t < 9.4 ? 0x2fa86a : 0x000000); cmPts.visible = t > 6.8 && t < 9.6;
      for (let i = 0; i < CM; i++) { const f = sm((t - 6.8 - (i % 10) * 0.05) / 1.4); const q = eff0.clone().lerp(cmTo[i], f); cmPos.set([q.x, q.y, q.z], i * 3); } cmG.attributes.position.needsUpdate = true; }
    for (let i = 0; i < NA; i++) { const r = rec[i % rec.length].position, f = sm((t - 6 - (i % 12) * 0.05) / 1.6); naPos.set([r.x * (1 - 0.4 * f), r.y + 0.2 - f * 1.3, r.z * (1 - 0.4 * f)], i * 3); }
    naG.attributes.position.needsUpdate = true;
  }
  let dimpled = 0;
  function dimple(f) { if (Math.abs(f - dimpled) < 0.01) return; dimpled = f; lipAt.forEach(([x, y, z], i) => { const d = Math.hypot(x - CX.mech, z); m4.makeTranslation(x, y - (d < 2.2 ? 0.45 * f * (1 - d / 2.2) : 0), z); lip.setMatrixAt(i, m4); }); lip.instanceMatrix.needsUpdate = true; }
  const cGrey = new THREE.Color(0xc9d3e6), cNeg = new THREE.Color(0x4f8dff), cPos = new THREE.Color(0xff5c5c), cTmp = new THREE.Color();
  function paintCharge(v, mech) {
    lipAt.forEach(([x, y], i) => {
      const near = Math.exp(-Math.abs(x - CX.na) / 3), loc = -70 + (v + 70) * (0.55 + 0.45 * near) + mech * 40 * Math.exp(-Math.abs(x - CX.mech) / 1.6);
      const f = Math.max(-1, Math.min(1, (y < 0 ? loc : -loc * 0.7) / 70)); cTmp.copy(cGrey).lerp(f < 0 ? cNeg : cPos, Math.min(1, Math.abs(f) * (f < 0 ? 0.9 : 1.8))); lip.setColorAt(i, cTmp);
    }); lip.instanceColor.needsUpdate = true;
  }
  const PH = (t, weak) => weak ? (t < 1.6 ? 'at rest, −70 mV' : t < 2.8 ? 'depolarizing (below threshold)' : 'back toward rest') : t < 1.6 ? 'at rest, −70 mV' : t < 3.2 ? 'depolarizing toward −55 mV' : t < 4.8 ? 'rising toward +30 mV' : t < 6.4 ? 'repolarizing' : t < 8.0 ? 'hyperpolarized' : 'back at rest, −70 mV';
  function ionStep(t, dt, kind) {
    const weak = kind === 'weak', ap = !weak && S.run;
    const naOpen = ap && t > 3.2 && t < 4.8, inact = ap && t > 4.6 && t < 6.4, kOpen = ap && t > 4.9 && t < 7.9, pumpOn = !S.run || t > 8.0 || weak;
    if (S.press != null) { S.press += dt; const f = sm(S.press / 0.8) * (1 - sm((S.press - 2.4) / 0.6)); finger.visible = S.press < 3; finger.position.y = 4.6 - 2.2 * f; dimple(f); mG.rotation.z = f > 0.5 ? -1.2 : 0; if (S.press > 3) { S.press = null; finger.visible = false; dimple(0); mG.rotation.z = 0; } }
    const pressing = S.press != null && S.press > 0.8 && S.press < 2.4;
    actG.rotation.z = naOpen || inact ? -1.2 : 0; actG.position.y = naOpen || inact ? 1.35 : 1.12;
    inG.position.lerp(inact ? V(0, -1.05, 0) : V(0, -1.6, 0.9), 0.15);
    kG.rotation.z = kOpen ? 1.2 : 0; ligSite.visible = !!S.run && t > 1.6 && t < (weak ? 2.8 : 3.4);
    // gated openings move a fixed number per opening (S.moved); the pump and leaks keep a small steady number moving
    const flow = (arr, x, down, n, tag, once) => { let c = once ? S.moved[tag] || 0 : arr.filter((s) => s.mv === tag).length; for (const s of arr) { if (c >= n) break; if (s.mv || (down ? s.p.y < 1 : s.p.y > -1)) continue; s.mv = tag; s.f = 0; s.a = s.p.clone(); s.b = V(x, down ? -2.3 : 2.3, (rnd() - 0.5) * 0.4); c++; } if (once) S.moved[tag] = c; };
    if (S.run && t > 1.6 && t < (weak ? 2.8 : 3.2)) flow(naS, CX.lig, true, weak ? 2 : 4, 'lig', 1);
    if (naOpen) flow(naS, CX.na, true, 9, 'na', 1);
    if (kOpen) flow(kS, CX.k, false, 9, 'k', 1);
    if (pressing) flow(naS, CX.mech, true, 4, 'mech', 1);
    if (pumpOn) { flow(naS, CX.pump, false, 9, 'pumpNa'); flow(kS, CX.pump, true, 6, 'pumpK'); }
    pump.material.emissive.setHex(pumpOn ? 0x1d5a3a : 0x000000);
    flow(naS, CX.leak, true, 1, 'leakNa'); flow(kS, CX.leak, false, 1, 'leakK');
    const upd = (arr, im) => { arr.forEach((s, i) => {
      if (s.mv) { s.f += dt * (s.mv.startsWith('leak') ? 0.25 : 0.9); const f = sm(s.f), mid = V(s.b.x, 0, 0); s.p.copy(f < 0.5 ? s.a.clone().lerp(mid.clone().setY(s.a.y > 0 ? 1.2 : -1.2), f * 2) : mid.clone().setY(s.b.y > 0 ? -1.2 : 1.2).lerp(s.b, (f - 0.5) * 2)); if (s.f >= 1) { s.mv = null; s.v.set(rnd() - 0.5, (s.b.y > 0 ? 1 : -1) * 0.4, rnd() - 0.5); } }
      else { s.p.addScaledVector(s.v, dt); const up = s.p.y > 0; if (Math.abs(s.p.y) < 1.5) { s.p.y = up ? 1.5 : -1.5; s.v.y *= -1; } if (Math.abs(s.p.y) > 4.4) { s.p.y = up ? 4.4 : -4.4; s.v.y *= -1; } if (Math.abs(s.p.x) > W / 2) s.v.x *= -1; if (Math.abs(s.p.z) > Dp / 2) s.v.z *= -1; }
      m4.makeTranslation(s.p.x, s.p.y, s.p.z); im.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = true; };
    upd(naS, naI); upd(kS, kI);
    S.v = S.run ? (weak ? vWeak(t) : vAt(t)) : -70; paintCharge(S.v, pressing ? 1 : 0);
    const o = (b) => (b ? '<b class="op">open</b>' : 'closed');
    stateEl.innerHTML = `<b>Membrane:</b> ${PH(S.run ? t : 0, weak)}<br>Na⁺ voltage-gated: activation gate ${o(naOpen || inact)} · inactivation gate ${inact ? '<b class="cl">closed</b>' : 'open'}<br>K⁺ voltage-gated: ${o(kOpen)}<br>Ligand-gated: ${o(ligSite.visible)} · Mechanical: ${o(pressing)}<span class="sy-x"><br>Leakage: opens and closes at random<br>Na⁺/K⁺ pump: ${pumpOn ? 'working (uses ATP)' : 'working in the background'}</span>`;
  }
  function neuStep(t) {
    const B = S.mode === 'B';
    inputs.forEach((x, i) => { const inh = B && i % 2 === 1, col = inh ? 0xff5c5c : 0x6fe39a, on = t > i * 0.08 && t < 0.7 + i * 0.08;
      x.b.material.emissive.setHex(on ? col : 0x000000); x.b.material.emissiveIntensity = on ? 1.2 : 0;
      const f = sm((t - 0.3 - i * 0.08) / 1.4); x.g.visible = t > 0.3 + i * 0.08 && f < 0.999; x.g.material.color.setHex(col); x.g.position.copy(x.curve.getPoint(f)); });
    const v = vNeu(t, S.mode); hill.material.emissive.setHex(0xffb347); hill.material.emissiveIntensity = Math.max(0, Math.min(1, (v + 70) / 15)) * 1.1;
    iseg.material.emissive.setHex(0xffd166); iseg.material.emissiveIntensity = !B && t > 3.0 && t < 4.2 ? 1.3 : 0;
    const k = !B && t >= 3.6 ? Math.floor(((t - 3.6) / (8.0 - 3.6)) * nodes.length) : -1, n = Math.min(nodes.length - 1, k);
    apS.visible = k >= 0 && t < 8.2; if (apS.visible) apS.position.copy(nodes[n].position);
    nodes.forEach((r, j) => { r.material.emissive.setHex(0xffd166); r.material.emissiveIntensity = k < 0 ? 0 : j === n && t < 8.2 ? 1.8 : j < n ? 0.25 : 0; });
    bulbs.forEach((b) => { b.material.emissive.setHex(0xfff1b8); b.material.emissiveIntensity = !B && t > 8.0 ? 1.3 : 0; });
  }
  // voltage trace through the quoted values; hyperpolarization drawn below -70 without a number (the text gives none)
  const vAt = (t) => { if (t < 1.6) return -70; if (t < 3.2) return -70 + 15 * sm((t - 1.6) / 1.6); if (t < 4.8) return -55 + 85 * sm((t - 3.2) / 1.6); if (t < 6.4) return 30 - 100 * sm((t - 4.8) / 1.6); if (t < 8.0) return -70 - 10 * Math.sin(Math.PI * (t - 6.4) / 3.2); return -80 + 10 * sm((t - 8.0) / 1.6); };
  function drawTrace(t, vf = vAt, tEnd = 9.6, note = 'mV · drawn through the textbook values, not a recording') {
    const g = tr.getContext('2d'), w = tr.width, h = tr.height, y = (v) => h - 14 - ((v + 90) / 130) * (h - 24), x = (s) => 30 + (s / tEnd) * (w - 40);
    g.clearRect(0, 0, w, h); g.font = '10px system-ui'; g.fillStyle = 'rgba(200,210,230,.8)'; g.strokeStyle = 'rgba(200,210,230,.25)';
    for (const [v, n] of [[30, '+30'], [-55, '−55'], [-70, '−70']]) { g.beginPath(); g.moveTo(30, y(v)); g.lineTo(w - 8, y(v)); g.stroke(); g.fillText(n, 2, y(v) + 3); }
    g.fillText(note, 30, 10, w - 36);
    if (S.lv === 'ion') S.marks.forEach(([mt, c]) => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(x(mt), 16); g.lineTo(x(mt), h - 6); g.stroke(); g.fillStyle = c; g.fillText('2nd', x(mt) + 2, 24); });
    g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.beginPath(); for (let s = 0; s <= t; s += 0.02) { const px = x(s), py = y(vf(s)); s ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
  }

  // ---------------------------------------------------------- loop
  let last = performance.now(), alive = true;
  const resize = () => { const r = cv.getBoundingClientRect(); if (!r.width) return; ren.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(cv);
  const loop = (now) => {
    if (!alive) return; requestAnimationFrame(loop);
    if (!cv.isConnected || cv.offsetParent === null) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000) * (S.pause ? 0 : S.spd); last = now;
    if (S.glide) { const G = S.glide; G.s = Math.min(1, G.s + dt / (G.dur || 1.8)); const f = sm(G.s); cam.position.lerpVectors(G.p0, G.p, f); oc.target.lerpVectors(G.t0, G.t, f); if (G.s >= 1) S.glide = null; }
    if (S.tour) tourStep(dt);
    if (S.run) {
      S.t += dt; const end = S.run[S.run.length - 1][1]; const k = S.run.findIndex((s) => S.t >= s[0] && S.t < s[1]);
      if (k >= 0 && k !== S.stage) { S.stage = k; quote(S.run[k][2]); stEl.textContent = S.run[k][3] + ' (slowed down)'; }
      if (S.lv === 'cortex') ctxStep(S.t, dt); else if (S.lv === 'kch') kStep(S.t, dt); else if (S.lv === 'syn') synStep(S.t); else if (S.lv === 'dend') { dendStep(S.t); drawTrace(S.t, vDend, end, dendNote()); } else if (S.lv === 'neuron') { neuStep(S.t); drawTrace(S.t, vNeuF(), end, NEU_NOTE); } else { ionStep(S.stim === 'weak' ? S.t : baseT(), dt, S.stim === 'weak' ? 'weak' : 'ap'); drawTrace(S.t, vIon(), S.stim === 'strong' ? 8.8 : S.stim === 'weak' ? 4.8 : 9.6, ION_NOTE); }
      if (S.t >= end) { if (S.lv === 'ion') quote(S.stim === 'weak' ? 'noap' : S.stim === 'strong' ? 'allnone' : 'time'); else if (S.lv === 'dend' && plastic()) quote(S.dm === 'ltp' ? 'f18ltp' : 'prune'); else if (S.lv === 'syn' && S.rc === 'meta') quote('second'); S.run = null; stEl.textContent += ' · done, press Fire again'; }
    } else if (S.lv === 'ion') ionStep(0, dt, 'idle'); else if (S.lv === 'cortex') ctxStep(-1, dt); else if (S.lv === 'kch') kStep(-1, dt);
    glia.visible = !plastic(); oc.update(); sprites.forEach((g) => g.quaternion.copy(cam.quaternion)); ren.render(scene, cam);
    const r = cv.getBoundingClientRect();
    const placed = []; // greedy: a label that would overlap one already drawn waits until the view turns
    LB.forEach((l, i) => { const e = lblEls[i]; if (l.lv !== S.lv || (l.vis && !l.vis())) { e.style.display = 'none'; return; }
      const p = l.p.clone().project(cam); if (p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) { e.style.display = 'none'; return; }
      let x = ((p.x + 1) / 2) * r.width + 6; const y = ((1 - p.y) / 2) * r.height - 10;
      if (!l.w) { e.style.display = ''; l.w = e.offsetWidth || 120; l.h = e.offsetHeight || 18; }
      x = Math.max(6, Math.min(x, r.width - l.w)); // keep the whole label inside the frame
      if (placed.some((q) => x < q[0] + q[2] && q[0] < x + l.w && y < q[1] + q[3] && q[1] < y + l.h)) { e.style.display = 'none'; return; }
      placed.push([x, y, l.w, l.h]); e.style.display = ''; e.style.transform = `translate(${x - 6}px, ${y + 10}px)`; });
  };
  resize(); go('syn', true); requestAnimationFrame(loop);
  return { go, fire, setSys: (k) => { const sel = el.querySelector('[data-sys]'); sel.value = k; sel.onchange({ target: sel }); }, setRc: (k) => el.querySelector(`[data-rc=${k}]`).click(), setMode: (k) => el.querySelector(`[data-nm=${k}]`).click(), setDend: (k) => el.querySelector(`[data-dm=${k}]`).click(), get state() { return S; }, labels: () => LB.map((l, i) => ({ name: l.name, lv: l.lv, shown: lblEls[i].style.display !== 'none', at: (() => { const p = l.p.clone().project(cam), r = cv.getBoundingClientRect(); return [Math.round(((p.x + 1) / 2) * r.width), Math.round(((1 - p.y) / 2) * r.height)]; })(), w: l.w })), dispose: () => { alive = false; ren.dispose(); } };
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
