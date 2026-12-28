// Credits, licences and terms: the single source for the About tab and for CREDITS.html on the public sites
// (tools/anatomy_lab_static_export.py reads the template literals below). HTML only, no scripts, no ${...}.
// Every licence here was read at its source when the material was added (see the PROVENANCE.md files and the
// per-item licence fields in rt/); terms links were checked to resolve on 2026-12-20.

// One line shown at the top of the About tab and on CREDITS.html.
export const SAFETY_LINE = `Education and research only · not medical advice, not a medical device · free and non-commercial · every source keeps its own licence and is credited · provided as is, without warranty`;

export const LEGAL = `
<h3 id="terms">Terms of use</h3>
<p class="fine">Last reviewed 20 December 2026. By using this site you accept these terms. They are written in plain words; they are not legal advice to you.</p>
<ol class="terms">
<li><b>Education and research only.</b> Nothing here is medical, physiotherapy, nutrition or training advice for you. The site is not a medical device, does not diagnose or treat, and using it creates no clinician–patient relationship. In an emergency call your local emergency number (for example 112, 911 or 108).</li>
<li><b>Provided as is.</b> The site and everything on it are provided without warranty of any kind, express or implied, including accuracy, completeness, currency and fitness for a purpose. Sources can be out of date or wrong; read the original source, linked beside each item, before relying on anything.</li>
<li><b>Your own risk.</b> To the fullest extent the law allows, the creator is not liable for any loss, injury or damage from using, or relying on, this site. Exercise carries risk: get clearance from a qualified professional before starting or changing training. Tracking, angles, forces, scores and predictions are estimates, not measurements.</li>
<li><b>Research models.</b> AI and segmentation models shown here are research tools run on bundled open datasets and scored against expert labels. They are not validated for clinical use and must never be used on a real patient or to make a care decision. Predicted brain maps are model predictions, not brain recordings.</li>
<li><b>No patient data.</b> Do not enter, upload or record information about real patients or other people without their consent. The public site has no server that stores what you enter: camera, video, notes, files and profiles stay in your browser (see Privacy).</li>
<li><b>Third-party content keeps its own licence.</b> Every quoted text, image, 3D model, dataset and model belongs to its owner and stays under its own licence, shown beside it and in the credits below. Nothing on this site changes, extends or replaces those licences. If you reuse anything, follow the original licence, not this page.</li>
<li><b>Non-commercial.</b> The site is free: no ads, no payments, no paid features, no sponsorship. This is required, because much of the quoted material is licensed for non-commercial use only. Do not reuse its content commercially.</li>
<li><b>Names and trademarks.</b> Names of organisations, products, journals and services belong to their owners. They are named only to credit them; naming them does not mean they endorse, sponsor or are connected with this site. No organisation's logo is used.</li>
<li><b>Outside services and links.</b> Links to other sites, the live Europe PMC and Wikipedia results in the Ask window, the optional Google sign-in and the external-AI buttons run under those services' own terms and privacy policies (linked below). When you press an external-AI button, your browser sends your question to that service.</li>
<li><b>Acceptable use.</b> Do not use the site to harm anyone, to break the law, to scrape it at a scale that disrupts its hosting, or to present its content as your own or as clinical guidance.</li>
<li><b>Changes.</b> These terms and the credits may be updated; the date above changes when they do.</li>
</ol>

<h3 id="licence-keeping">How this site keeps to each licence</h3>
<div class="lic-wrap"><table class="lic-table">
<thead><tr><th>Licence</th><th>What it asks</th><th>What this site does</th></tr></thead>
<tbody>
<tr><td>Public domain, CC0, US federal works (NASA, CDC, FDA, NLM)</td><td>Nothing; agency names and logos must not suggest endorsement</td><td>Credited anyway, with source links; no agency logo is used and no endorsement is implied</td></tr>
<tr><td>CC BY (2.0, 2.5, 3.0, 3.0 IGO, 4.0)</td><td>Credit the author, link the licence, say if changed</td><td>Author or source, licence and link shown beside each item and listed here; resizing, cropping, format or 3D conversion is noted</td></tr>
<tr><td>CC BY-SA (2.0–4.0)</td><td>Credit, and share adapted material under the same licence</td><td>Credited; files adapted from share-alike sources (for example Z-Anatomy meshes, HCP1065 tracts, Wikimedia Commons media, Human Protein Atlas data) are shared under the same licence as their source</td></tr>
<tr><td>CC BY-NC and CC BY-NC-SA</td><td>Non-commercial use only (plus share-alike for NC-SA)</td><td>The site is free with no ads, payments or sponsorship; share-alike rule as above</td></tr>
<tr><td>CC BY-NC-ND (for example StatPearls)</td><td>Non-commercial, and no adapted versions</td><td>Quoted word for word, never edited, merged or rewritten, each with its citation and licence; the site is non-commercial</td></tr>
<tr><td>UK Non-commercial Government Licence</td><td>Non-commercial use, with attribution</td><td>Shown with its attribution beside each item; the site is non-commercial</td></tr>
<tr><td>Open-source software (MIT, Apache-2.0, BSD, MPL-2.0, Unlicense)</td><td>Keep the copyright and licence notice</td><td>Licence files ship with the bundled libraries (three.js, MediaPipe); Pyodide loads from its own distribution</td></tr>
<tr><td>Model weights (Apache-2.0, MIT, CC BY-SA, CC BY-NC, CC BY-NC-SA, Llama 3.2 Community)</td><td>Credit; non-commercial or share-alike where stated</td><td>Models run locally on open data; the site shows their outputs and scores, not the weights; the site is non-commercial</td></tr>
<tr><td>Data-use terms (EMBL-EBI, ENCODE, ClinVar, GTEx)</td><td>Attribution; ClinVar is not for direct diagnostic use</td><td>Attributed; nothing here is used for diagnosis</td></tr>
<tr><td>Sports rulebooks (IPF, IWF)</td><td>Copyright of the federation</td><td>Short factual points with page references only; the rulebooks are not republished</td></tr>
</tbody></table></div>

<h3 id="rights">Rights holders: corrections and removal</h3>
<p>If you own rights in anything shown here and want it credited differently or removed, message the creator through the LinkedIn profile at the top of this page, naming the item and where it appears. Each request is reviewed, and the item is corrected or taken down where needed. Errors in a quoted fact can be reported the same way.</p>
`;

export const CREDITS = `
<details class="cr-sec" open><summary>Platforms and services this site uses</summary><ul class="credits">
<li><b>GitHub and GitHub Pages</b>: code and hosting of the public site. <a href="https://docs.github.com/en/site-policy/github-terms/github-terms-of-service" target="_blank" rel="noopener noreferrer">Terms of Service</a> · <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener noreferrer">Privacy Statement</a>.</li>
<li><b>jsDelivr</b>: delivers Pyodide to your browser for Training 4D. <a href="https://www.jsdelivr.com/terms" target="_blank" rel="noopener noreferrer">Terms</a>.</li>
<li><b>Google Identity Services</b> (optional sign-in; the page keeps your name, email and picture in your browser only). <a href="https://developers.google.com/identity/gsi/web/guides/overview" target="_blank" rel="noopener noreferrer">About</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">Google Terms</a> · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>.</li>
<li><b>Europe PMC</b> (EMBL-EBI): live literature results in the Ask window. <a href="https://www.ebi.ac.uk/about/terms-of-use" target="_blank" rel="noopener noreferrer">EMBL-EBI terms of use</a>.</li>
<li><b>Wikipedia</b> (Wikimedia Foundation): live summaries in the Ask window; text CC BY-SA 4.0. <a href="https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use" target="_blank" rel="noopener noreferrer">Terms of Use</a>.</li>
<li><b>NCBI / U.S. National Library of Medicine</b>: PubMed, PMC Open Access Subset and NCBI Bookshelf (including StatPearls). <a href="https://www.ncbi.nlm.nih.gov/home/about/policies/" target="_blank" rel="noopener noreferrer">Policies</a> · <a href="https://pmc.ncbi.nlm.nih.gov/tools/openftlist/" target="_blank" rel="noopener noreferrer">PMC Open Access Subset</a> · <a href="https://www.ncbi.nlm.nih.gov/books/NBK430685/" target="_blank" rel="noopener noreferrer">StatPearls</a>.</li>
<li><b>External AI buttons</b> (open your question in a new tab; nothing is sent until you press one): Perplexity (<a href="https://www.perplexity.ai/hub/legal/terms-of-service" target="_blank" rel="noopener noreferrer">terms</a>), ChatGPT (<a href="https://openai.com/policies/" target="_blank" rel="noopener noreferrer">policies</a>), Claude (<a href="https://www.anthropic.com/legal/consumer-terms" target="_blank" rel="noopener noreferrer">terms</a>), Google AI mode (<a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">terms</a>), Consensus (<a href="https://consensus.app/home/terms-of-service/" target="_blank" rel="noopener noreferrer">terms</a>). Search links: PubMed, Google Scholar, DOI.</li>
<li><b>LinkedIn</b>: the creator's profile link. <a href="https://www.linkedin.com/legal/user-agreement" target="_blank" rel="noopener noreferrer">User Agreement</a>.</li>
<li><b>Creative Commons</b>: the licences most material here uses. <a href="https://creativecommons.org/licenses/" target="_blank" rel="noopener noreferrer">About the licences</a>.</li>
</ul></details>

<details class="cr-sec"><summary>Software libraries</summary><ul class="credits">
<li><b>MediaPipe</b> tasks-vision and its pose, hand and face models (Google): Apache-2.0, licence file shipped with the library. Runs in your browser.</li>
<li><b>three.js</b>: MIT, licence file shipped with the library.</li>
<li><b>Pyodide</b> (runs Training 4D in the browser): MPL-2.0.</li>
</ul></details>

<details class="cr-sec"><summary>Colour themes and fonts (Theme picker)</summary><ul class="credits">
<li><b>Colour schemes</b>, used with their published colour values: <a href="https://draculatheme.com" target="_blank" rel="noopener">Dracula</a> (MIT), <a href="https://www.nordtheme.com" target="_blank" rel="noopener">Nord</a> (MIT), <a href="https://catppuccin.com" target="_blank" rel="noopener">Catppuccin</a> Mocha and Latte (MIT), <a href="https://github.com/folke/tokyonight.nvim" target="_blank" rel="noopener">Tokyo Night</a> by Folke Lemaitre (Apache-2.0), <a href="https://github.com/morhetz/gruvbox" target="_blank" rel="noopener">Gruvbox</a> dark and light by Pavel Pertsev (MIT), <a href="https://ethanschoonover.com/solarized/" target="_blank" rel="noopener">Solarized</a> dark and light by Ethan Schoonover (MIT), <a href="https://rosepinetheme.com" target="_blank" rel="noopener">Rosé Pine</a> and Rosé Pine Dawn (MIT), <a href="https://github.com/atom/one-dark-syntax" target="_blank" rel="noopener">One Dark</a> (GitHub, MIT), GitHub Light from <a href="https://github.com/primer/primitives" target="_blank" rel="noopener">Primer primitives</a> (GitHub, MIT). The names belong to their projects; this site is not made or endorsed by them. Small-print grey is adjusted on some schemes so text stays readable. With light schemes, 3D scenes, camera video and scan viewers keep a dark background so models and labels read as designed.</li>
<li><b>Fonts</b>, bundled from <a href="https://fontsource.org" target="_blank" rel="noopener">Fontsource</a> under the <a href="https://openfontlicense.org" target="_blank" rel="noopener">SIL Open Font License 1.1</a> (licence text beside each font in /fonts): Inter (The Inter Project Authors), IBM Plex Sans (IBM Corp.), Atkinson Hyperlegible (Braille Institute of America), Lexend (The Lexend Project Authors), Space Grotesk (The Space Grotesk Project Authors), Outfit (The Outfit Project Authors), Source Serif 4 (Adobe; licence file as distributed by Google Fonts), JetBrains Mono (The JetBrains Mono Project Authors); the Vivarta 4D wordmark uses Big Shoulders Display (Google Inc. / The Big Shoulders Project Authors), Fraunces (The Fraunces Project Authors) and Unbounded (The Unbounded Project Authors).</li>
</ul></details>

<details class="cr-sec"><summary>3D atlas, tissue, Motion Lab and exercises</summary><ul class="credits">
<li><b>BodyParts3D</b> (atlas muscles, bones, organs, vessels): "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International" (licence page of the Database Center for Life Science, read 2026-11-19; older file headers carry the earlier CC BY-SA 2.1 Japan notice).</li>
<li><b>Z-Anatomy</b>: "Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0" (nerves; ligaments, capsules, menisci, labra, discs, fasciae, bursae, attachment areas and the extra muscles in the Tissue view; the temporalis, masseter, medial and lateral pterygoids, rectus abdominis, internal oblique, transversus abdominis, pyramidalis, quadratus lumborum, quadratus plantae, latissimus dorsi, the muscles of facial expression (frontalis, occipitalis, orbicularis oculi and oris, zygomaticus major and minor, buccinator, risorius, levators and depressors of the lips, procerus, nasalis, corrugator supercilii), multifidus and rotatores in the 3D atlas, Motion Lab and pain locator, which BodyParts3D 4.0 lacks; the inner ear and kidney parts with non-commercial licences are not used). Adapted meshes stay CC BY-SA 4.0.</li>
<li><b>Fascial chains</b>: stations and per-transition evidence from Wilke J et al. (2016) Arch Phys Med Rehabil 97:454-61, doi:10.1016/j.apmr.2015.07.023; Wilke J &amp; Krause F (2019) Clin Anat 32:934-940, doi:10.1002/ca.23424; Krause F et al. (2016) J Anat 228:910-8, doi:10.1111/joa.12464; Myers T (2012) The Arm Lines, Massage &amp; Bodywork; Punjani A et al. (2025) Int J Ther Massage Bodywork 18(1):5-19, doi:10.3822/ijtmb.v18i1.1101. Cited as facts; their text is not reproduced. Quoted passages from PMC open-access articles carry their own licence.</li>
<li><b>Biomechanics segment parameters</b>: Zatsiorsky–Seluyanov adjusted by de Leva (1996), via BMClab/BMC (CC BY 4.0).</li>
<li><b>The Tendon Booklet</b>: the creator's own booklet; its cited links were checked and claims it marks "from memory" carry an "unverified" badge.</li>
<li><b>free-exercise-db</b>: The Unlicense (public domain). <b>wger</b>: licence (CC BY-SA 3.0 / 4.0, CC0) and author shown per exercise and image.</li>
</ul></details>

<details class="cr-sec"><summary>Brain map</summary><ul class="credits">
<li><b>HCP1065 tract atlas</b>: Yeh FC, Nat Commun 13, 4933 (2022), CC BY-SA 4.0.</li>
<li><b>HCP acknowledgement</b>: Data were provided in part by the Human Connectome Project, WU-Minn Consortium (Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657) funded by the 16 NIH Institutes and Centers that support the NIH Blueprint for Neuroscience Research; and by the McDonnell Center for Systems Neuroscience at Washington University.</li>
<li><b>CerebrA</b> cortical and subcortical labels: Manera AL et al. (2020), CC0. <b>CIT168 subcortical atlas</b>: Pauli WM, Nili AN, Tyszka JM (2018) Sci Data 5:180063, CC BY 4.0.</li>
<li><b>Yeo 2011 cortical networks</b>: Yeo BTT et al. (2011) J Neurophysiol 106:1125-1165; CBIG repository, MIT licence: "Copyright (c) 2016 Computational Brain Imaging Group (CBIG)", permission notice included with the data files.</li>
<li><b>H01 human cortex cells</b>: Shapson-Coe A et al., Science 2024 (Lichtman laboratory, Harvard; Connectomics at Google); data CC BY 4.0.</li>
<li><b>Predicted brain response</b>: TRIBE v2 by Meta FAIR (d'Ascoli et al. 2026, arXiv 2605.04326), CC BY-NC 4.0, run locally on open-licence clips (the site's own videos plus Wikimedia Commons clips with sound and speech: CDC and NASA public domain, San Francisco Department of Public Health CC BY 3.0, song thrush CC BY 2.0, Wikimania orchestra CC0, Bulau soundscape CC BY-SA 4.0; each credited beside its clip); predictions, not measurements. Encoders: V-JEPA 2 ViT-g (Meta, Apache-2.0), w2v-BERT 2.0 (Meta, MIT), WhisperX large-v3 word timing (BSD-2-Clause; Whisper weights MIT); Llama 3.2 3B only for clips marked 'words modelled': Built with Llama, under the <a href="https://www.llama.com/llama3_2/license/" target="_blank" rel="noopener noreferrer">Llama 3.2 Community License</a>, Copyright © Meta Platforms, Inc. Cortical surface: fsaverage5 from FreeSurfer (Fischl et al. 1999), with Destrieux gyri and sulci (Destrieux et al. 2010), obtained under license from The General Hospital Corporation, FreeSurfer Software License v1.0 (shipped with the data).</li>
</ul></details>

<details class="cr-sec"><summary>Imaging, microscopy and the AI segmentation lab</summary><ul class="credits">
<li><b>TotalSegmentator MRI dataset</b> v3.0.0 (body MRI, spinal cord surface, AI lab scans and expert labels): Zenodo 10.5281/zenodo.22688334, CC BY 4.0. <b>IXI dataset</b> (brain MRI of healthy volunteers, brain-development.org): CC BY-SA 3.0. <b>OpenNeuro ds000105</b> (fMRI): CC0.</li>
<li><b>MedMNIST</b> image sets (Yang J et al. 2023, Scientific Data), CC BY 4.0. Microscopy lab via MedMNIST+ (Zenodo 10.5281/zenodo.10519652): colorectal tissue, Kather JN et al. (2019) PLoS Med 16(1):e1002730; peripheral blood cells, Acevedo A et al. (2020) Data in Brief 30:105474; kidney cortex cells, Broad Bioimage Benchmark Collection BBBC051.</li>
<li><b>AI segmentation lab models</b> (run on the creator's computer on the bundled open scans; the public site shows their saved outlines and scores): MedSAM2 (wanglab; code Apache-2.0, weights CC BY-SA 4.0); ScribblePrompt UNet and SAM (Apache-2.0); SAM 2.1 tiny (Meta, Apache-2.0); nnInteractive v2.0 (code Apache-2.0, weights CC BY-NC-SA 4.0); SAM-Med3D-turbo (Apache-2.0); MRSegmentator (Apache-2.0); TotalSegmentator total_mr (Apache-2.0, task weights "openly available for any usage"); MONAI and MONAI Model Zoo (Apache-2.0): mindgrab (MIT) and prostate_mri_anatomy (Apache-2.0, weights CC BY 4.0, Zenodo 7040585). Scores computed with MONAI metrics.</li>
<li><b>Imaging teaching text</b>: StatPearls and NCBI Bookshelf / PMC open-access chapters, quoted unchanged with licence.</li>
</ul></details>

<details class="cr-sec"><summary>Clinical, tests, medicines and body systems</summary><ul class="credits">
<li><b>StatPearls</b> (NCBI Bookshelf): CC BY-NC-ND 4.0, quoted unchanged, non-commercial. <b>NCBI Bookshelf open-access books</b> and <b>PMC open-access articles</b>: licence shown with each quote (PMC Open Access Subset, courtesy of the U.S. National Library of Medicine). <b>OpenStax</b>: licence per book. Items under the UK Non-commercial Government Licence or from the Internet Archive carry their licence beside them.</li>
<li><b>Medications</b>: FDA structured product labels via openFDA (CC0 / public domain; <a href="https://open.fda.gov/terms/" target="_blank" rel="noopener noreferrer">openFDA terms</a>), quoted verbatim and shortened; DailyMed links.</li>
<li><b>Instruments and procedures</b>: StatPearls Equipment sections, quoted unchanged.</li>
<li><b>Body systems</b>: Human Protein Atlas (CC BY-SA 3.0), Reactome (CC0), STRING (CC BY 4.0), GWAS Catalog (EMBL-EBI terms of use), GTEx v8 summary statistics (open access).</li>
<li><b>Emergency</b>: StatPearls (CC BY-NC-ND 4.0, unchanged); WHO material under CC BY 3.0 IGO, credited per item (<a href="https://www.who.int/about/policies/publishing/copyright" target="_blank" rel="noopener noreferrer">WHO copyright</a>).</li>
</ul></details>

<details class="cr-sec"><summary>DNA → Protein, molecules and Life: cell → body</summary><ul class="credits">
<li><b>DNA → Protein</b>: hg38 reference genome and NCBI RefSeq gene models (UCSC Genome Browser, GenBank-derived), AlphaFold Protein Structure Database v6 (CC BY 4.0; Jumper et al. 2021, Varadi et al. 2024), ClinVar (NCBI; attribution, not for direct diagnostic use), ENCODE SCREEN candidate cis-regulatory elements (ENCODE data use policy), NCBI orthologs, BioGRID (MIT); explanations quoted from OpenStax and StatPearls.</li>
<li><b>Reactions</b>: Reactome Content Service (data CC0).</li>
<li><b>Embryology</b>: Carnegie stage tables from Flierman et al. (2023), Männer (2022) and WHO Fetal Growth Charts (2017), all CC BY 4.0, numbers copied from their tables; HsapDv human developmental stages (Bgee / OBO Foundry, CC BY 3.0; Carnegie stage text adapted by HsapDv from UNSW Embryology). Images and videos from Wikimedia Commons and open-access articles, each with its author and licence (public domain, CC0, CC BY, CC BY-SA) beside it.</li>
<li><b>Cell and tissue text</b>: StatPearls (CC BY-NC-ND 4.0) and open-access books and articles (CC BY, CC BY-NC-SA), quoted unchanged with licence.</li>
</ul></details>

<details class="cr-sec"><summary>Imaging Academy</summary><ul class="credits">
<li>Text quoted unchanged from StatPearls (CC BY-NC-ND 4.0) and open-access articles (CC BY, CC BY-NC, CC BY-NC-SA), licence with each passage.</li>
<li>Images from Wikimedia Commons and the CDC Public Health Image Library, each credited to its author (including "own work" uploaders) with its licence (CC BY, CC BY-SA, CC0, public domain) beside it.</li>
</ul></details>

<details class="cr-sec"><summary>Training 4D, performance and nutrition</summary><ul class="credits">
<li><b>Training 4D</b>: the creator's own training workbook (formulas ported and checked); a privacy-cleaned copy runs in the browser.</li>
<li><b>High performance, People and their methods</b>: sentences quoted unchanged from open-access articles (mostly CC BY, some CC BY-NC, CC BY-NC-SA, CC BY-SA, CC0), each with its article and licence. People are linked to a method only where a quoted sentence names both; naming a person does not mean they endorse this site.</li>
<li><b>Training equipment dimensions and form check</b>: IWF Technical and Competition Rules &amp; Regulations 2024 and IPF Technical Rulebook (effective 1 March 2026), quoted as facts with page references; the rulebooks themselves are not republished. Velocity context quoted from CC BY open-access articles (PMC9036296, PMC8898007, PMC8156188, PMC8973460). Pose tracking: MediaPipe Pose (Apache-2.0), in the browser.</li>
<li><b>Nutrition</b>: USDA FoodData Central, SR Legacy (April 2018), CC0; energy equation of Mifflin MD, St Jeor ST et al. (1990) Am J Clin Nutr 51(2):241-247, cited; quoted open-access passages carry their licence.</li>
</ul></details>

<details class="cr-sec"><summary>Space, Extensions and the Ask window</summary><ul class="credits">
<li><b>Space</b>: NASA Human Research Program pages, quoted with links and retrieval date. NASA content is generally not subject to copyright in the United States; it is used under the <a href="https://www.nasa.gov/nasa-brand-center/images-and-media/" target="_blank" rel="noopener noreferrer">NASA images and media guidelines</a>, without the NASA logo and without implying NASA endorsement.</li>
<li><b>Ask window</b>: answers come from passages stored with the site (each with its source and licence), plus live Europe PMC and Wikipedia results fetched by your browser.</li>
<li><b>Extensions</b>: links to outside sites only; nothing from them is copied here. Each site keeps its own terms.</li>
</ul></details>

<details class="cr-sec"><summary>Created by</summary><ul class="credits">
<li><b>Inzamam Shaikh</b>: idea, design, code, the Training 4D system and the Tendon Booklet. Everything not credited above to someone else is the creator's own work.</li>
</ul></details>
`;
