// Pain locator data: which muscles open-licensed sources link to pain felt in a given body region.
//
// Rules this file keeps:
//  * Every muscle -> region link carries the source's own words (verbatim quote) and the source id. Nothing here is
//    taken from Travell & Simons' Trigger Point Manual or any closed chart; where an open source summarises that
//    manual, the open source is what is cited, and the link is only as specific as that source's text.
//  * CC BY sources (Zhai 2024, Bron 2011 x2) may be adapted; StatPearls chapters are CC BY-NC-ND 4.0, so they are only
//    quoted word for word with credit, never altered.
//  * Region anchors below are positions on this model's bones/muscles chosen to show roughly WHERE a region is. They are
//    not mapped trigger-point coordinates and not the shape of a referral zone in any source.

export const SOURCES = {
  Z: { cite: 'Zhai T, Jiang F, Chen Y, Wang J, Feng W. Advancing musculoskeletal diagnosis and therapy: a comprehensive review of trigger point theory and muscle pain patterns. Front Med. 2024;11:1433070.',
    doi: '10.3389/fmed.2024.1433070', licence: 'CC BY 4.0', short: 'Zhai 2024' },
  B1: { cite: 'Bron C, et al. High prevalence of shoulder girdle muscles with myofascial trigger points in patients with shoulder pain. BMC Musculoskelet Disord. 2011;12:139.',
    doi: '10.1186/1471-2474-12-139', licence: 'CC BY 2.0', short: 'Bron 2011a' },
  B2: { cite: 'Bron C, et al. Treatment of myofascial trigger points in patients with chronic shoulder pain: a randomized, controlled trial. BMC Med. 2011;9:8.',
    doi: '10.1186/1741-7015-9-8', licence: 'CC BY 2.0', short: 'Bron 2011b' },
  SP_MPS: { cite: 'Dua, et al. Myofascial Pain Syndrome. StatPearls [Internet]. Treasure Island (FL): StatPearls Publishing; 2025.',
    url: 'https://www.ncbi.nlm.nih.gov/books/n/statpearls/article-25476/', licence: 'CC BY-NC-ND 4.0 (quoted verbatim)', short: 'StatPearls: Myofascial Pain Syndrome' },
  SP_MP: { cite: 'Bordoni, et al. Myofascial Pain. StatPearls [Internet]. Treasure Island (FL): StatPearls Publishing; 2025.',
    url: 'https://www.ncbi.nlm.nih.gov/books/n/statpearls/article-25475/', licence: 'CC BY-NC-ND 4.0 (quoted verbatim)', short: 'StatPearls: Myofascial Pain' },
  SP_GMIN: { cite: 'Greco, et al. Anatomy, Bony Pelvis and Lower Limb, Gluteus Minimus Muscle. StatPearls [Internet]. Treasure Island (FL): StatPearls Publishing; 2023.',
    url: 'https://www.ncbi.nlm.nih.gov/books/n/statpearls/article-22327/', licence: 'CC BY-NC-ND 4.0 (quoted verbatim)', short: 'StatPearls: Gluteus Minimus' },
  SP_DIG: { cite: 'Tranchito, et al. Anatomy, Head and Neck, Digastric Muscle. StatPearls [Internet]. Treasure Island (FL): StatPearls Publishing; 2024.',
    url: 'https://www.ncbi.nlm.nih.gov/books/n/statpearls/article-20512/', licence: 'CC BY-NC-ND 4.0 (quoted verbatim)', short: 'StatPearls: Digastric' },
};

// Pain regions. Anchor: a model mesh ('{s}' = left/right) and where on its rest-pose bounding box to put the marker,
// in anatomical fractions: lat 0 = medial edge .. 1 = lateral edge (mid: 0 = midline .. 1 = edge on the chosen side),
// up 0 = lowest .. 1 = highest, ant 0 = back .. 1 = front (values outside 0..1 extend past the bone). r = marker radius
// as a fraction of body height.
export const ZONES = [
  { id: 'teeth', name: 'Teeth', area: 'Head & neck', at: [{ m: '{s} upper first secondary molar tooth' }, { m: '{s} lower first secondary molar tooth' }], r: 0.011 },
  { id: 'cheek', name: 'Cheek', area: 'Head & neck', at: [{ m: '{s} zygomatic bone', lat: 0.55, up: 0.3, ant: 0.6 }], r: 0.016 },
  { id: 'neck', name: 'Side / front of neck', area: 'Head & neck', at: [{ m: '{s} sternocleidomastoid' }], r: 0.022 },
  { id: 'supraclav', name: 'Above the first rib', area: 'Head & neck', at: [{ m: '{s} first rib', lat: 0.5, up: 1.05, ant: 0.55 }], r: 0.016 },
  { id: 'chest', name: 'Front of chest', area: 'Trunk', at: [{ m: '{s} third rib', lat: 0.4, up: 0.5, ant: 1.0 }], r: 0.03 },
  { id: 'scap_med', name: 'Inner border of the shoulder blade', area: 'Trunk', at: [{ m: '{s} scapula', lat: 0, up: 0.6, ant: 0.15 }, { m: '{s} scapula', lat: 0.05, up: 0.3, ant: 0.15 }], r: 0.02 },
  { id: 'lumbar_lat', name: 'Side of the low back', area: 'Trunk', at: [{ m: 'third lumbar vertebra', mid: true, lat: 1.9, up: 0.5, ant: 0.3 }], r: 0.03 },
  { id: 'lumbosacral', name: 'Bottom of the lumbar spine', area: 'Trunk', at: [{ m: 'fifth lumbar vertebra', mid: true, lat: 0.4, up: 0.4, ant: 0 }], r: 0.02 },
  { id: 'sh_ant', name: 'Front of the shoulder', area: 'Shoulder & arm', at: [{ m: 'clavicular part of {s} deltoid', ant: 0.9 }], r: 0.022 },
  { id: 'sh_lat', name: 'Outer shoulder (deltoid area)', area: 'Shoulder & arm', at: [{ m: 'acromial part of {s} deltoid', lat: 0.9 }], r: 0.026 },
  { id: 'arm_ant', name: 'Front of the upper arm', area: 'Shoulder & arm', at: [{ m: 'short head of {s} biceps brachii', up: 0.55, ant: 0.95 }], r: 0.024 },
  { id: 'arm_lat', name: 'Outer side of the arm', area: 'Shoulder & arm', at: [{ m: '{s} humerus', lat: 1.2, up: 0.55 }], r: 0.024 },
  { id: 'elbow_lat', name: 'Outer elbow (lateral epicondyle)', area: 'Shoulder & arm', at: [{ m: '{s} humerus', lat: 1.0, up: 0.03 }], r: 0.016 },
  { id: 'wrist_dors', name: 'Back of the wrist', area: 'Forearm & hand', at: [{ m: '{s} capitate', ant: -0.4 }], r: 0.016 },
  { id: 'rad_styl', name: 'Thumb side of the wrist (radial styloid)', area: 'Forearm & hand', at: [{ m: '{s} radius', lat: 1.0, up: 0.02 }], r: 0.013 },
  { id: 'hand_rad', name: 'Thumb half of the hand', area: 'Forearm & hand', at: [{ m: '{s} second metacarpal bone' }, { m: '{s} first metacarpal bone' }], r: 0.02 },
  { id: 'thumb', name: 'Thumb', area: 'Forearm & hand', at: [{ m: 'proximal phalanx of {s} thumb' }], r: 0.013 },
  { id: 'little', name: 'Little finger', area: 'Forearm & hand', at: [{ m: 'proximal phalanx of {s} little finger' }], r: 0.013 },
  { id: 'groin', name: 'Groin', area: 'Hip & thigh', at: [{ m: '{s} hip bone', lat: 0.45, up: 0.32, ant: 0.95 }], r: 0.024 },
  { id: 'ischial', name: 'Sitting bone (ischial tuberosity)', area: 'Hip & thigh', at: [{ m: '{s} hip bone', lat: 0.35, up: 0.02, ant: 0.25 }], r: 0.018 },
  { id: 'thigh_ant', name: 'Front of the thigh', area: 'Hip & thigh', at: [{ m: '{s} femur', lat: 0.5, up: 0.6, ant: 1.6 }], r: 0.035 },
  { id: 'thigh_in', name: 'Inner thigh', area: 'Hip & thigh', at: [{ m: '{s} femur', lat: 0.25, up: 0.6, ant: 0.6 }], r: 0.032 },
  { id: 'thigh_lat', name: 'Outer thigh', area: 'Hip & thigh', at: [{ m: '{s} femur', lat: 1.3, up: 0.5, ant: 0.5 }], r: 0.035 },
  { id: 'thigh_post', name: 'Back of the thigh', area: 'Hip & thigh', at: [{ m: '{s} femur', lat: 0.5, up: 0.55, ant: -0.9 }], r: 0.035 },
  { id: 'knee_ant', name: 'Front of the knee (kneecap to shin bump)', area: 'Knee, leg & foot', at: [{ m: '{s} patella', ant: 1 }, { m: '{s} tibia', lat: 0.55, up: 0.9, ant: 1 }], r: 0.018 },
  { id: 'leg_lat', name: 'Outer side of the lower leg', area: 'Knee, leg & foot', at: [{ m: '{s} fibula', lat: 1.8, up: 0.55, ant: 0.5 }], r: 0.03 },
  { id: 'ankle', name: 'Ankle', area: 'Knee, leg & foot', at: [{ m: '{s} fibula', lat: 1.0, up: 0.02, ant: 0.5 }], r: 0.016 },
  { id: 'malleolus_med', name: 'Below the inner ankle bone', area: 'Knee, leg & foot', at: [{ m: '{s} tibia', lat: 0.15, up: -0.03, ant: 0.45 }], r: 0.016 },
  { id: 'heel', name: 'Heel', area: 'Knee, leg & foot', at: [{ m: '{s} calcaneus', lat: 0.5, up: 0.1, ant: 0.05 }], r: 0.018 },
  { id: 'sole', name: 'Sole of the foot', area: 'Knee, leg & foot', at: [{ m: '{s} third metatarsal bone', up: -0.6 }], r: 0.025 },
];

// kind: 'belly' (pain in the muscle itself), 'attach' (pain where it attaches), 'referred' (felt away from the muscle),
//       'special' (referral with no known mechanism, per the source), 'observed' (reported by the source's clinicians when
//       needling, and NOT on the classic charts).
// re: regex for this model's mesh names (side is filtered separately); null = not on this model.
export const LINKS = [
  { mus: 'Rhomboid major & minor', re: /\brhomboid (major|minor)\b/, zones: ['scap_med'], kind: 'belly', src: 'Z',
    q: 'excessive protraction (abduction) of the scapula can overstretch the rhomboid muscles, leading to pain along the medial edge of the scapula' },
  { mus: 'Pectoralis minor & serratus anterior', re: /\b(pectoralis minor|serratus anterior)\b/, zones: ['scap_med'], kind: 'driver', src: 'Z',
    q: 'pain in the rhomboid muscles may be triggered by excessive stretching of the pectoralis minor and serratus anterior' },
  { mus: 'Biceps brachii', re: /\bbiceps brachii\b/, zones: ['arm_ant'], kind: 'belly', src: 'Z', q: 'overuse of the biceps may cause anterior upper arm pain' },
  { mus: 'Quadratus lumborum', re: null, zones: ['lumbar_lat'], kind: 'belly', src: 'Z', q: 'excessive stretching of the quadratus lumborum might result in lateral lumbar pain' },
  { mus: 'Quadriceps (rectus femoris + vasti)', re: /\b(rectus femoris|vastus (lateralis|medialis|intermedius))\b/, zones: ['knee_ant'], kind: 'attach', src: 'Z',
    q: 'excessive use of the quadriceps can lead to pain extending from the patella to the tibial tuberosity' },
  { mus: 'Extensor carpi radialis longus & brevis, supinator', re: /\b(extensor carpi radialis (longus|brevis)|supinator)\b/, zones: ['elbow_lat'], kind: 'attach', src: 'Z',
    q: 'tennis elbow often involves the extensor carpi radialis longus, extensor carpi radialis brevis, and supinator muscles, all of which connect to the lateral epicondyle of the humerus' },
  { mus: 'Tibialis posterior, flexor digitorum longus, flexor hallucis longus', re: /\b(tibialis posterior|flexor digitorum longus|flexor hallucis longus)\b/, zones: ['malleolus_med'], kind: 'attach', src: 'Z',
    q: 'Beneath the medial malleolus, the flexor retinaculum encompasses the posterior tibial muscle, the long flexor muscle of the toes, and the long flexor muscle of the metatarsus, which likely contribute to pain in this region',
    note: 'The review writes "long flexor muscle of the metatarsus"; this build reads it as flexor hallucis longus, the third tendon under the flexor retinaculum.' },
  { mus: 'Quadratus plantae / plantar fascia', re: null, zones: ['heel'], kind: 'attach', src: 'Z',
    q: 'Plantar fasciitis could result from the repeated pulling of the quadratus plantae or plantar fascia on the calcaneal tuberosity, causing heel spurs' },
  { mus: 'Abductor pollicis longus & extensor pollicis brevis', re: /\b(abductor pollicis longus|extensor pollicis brevis)\b/, zones: ['rad_styl'], kind: 'attach', src: 'Z',
    q: 'de Quervain tenosynovitis may be related to friction between the sheaths of the abductor pollicis longus and the extensor pollicis brevis and the radial styloid' },
  { mus: 'Iliopsoas (iliacus + psoas major)', re: /\b(iliacus|psoas major)\b/, zones: ['groin', 'thigh_ant'], kind: 'referred', src: 'Z',
    q: 'damage to the iliopsoas muscle may lead to pain in the anterior thigh and groin', mech: 'Peripheral nerve: the iliohypogastric, ilioinguinal and femoral nerves run through/along it (per the source).' },
  { mus: 'Iliopsoas (needling at the lesser trochanter)', base: 'Iliopsoas (iliacus + psoas major)', re: /\b(iliacus|psoas major)\b/, zones: ['groin', 'thigh_ant', 'thigh_in'], kind: 'observed', src: 'Z',
    q: 'needling the iliopsoas at the lesser trochanter might lead patients to experience referred pain to the groin, anterior thigh, and inner thigh—areas not described in the trigger point charts' },
  { mus: 'Scalenus anterior', re: /\bscalenus anterior\b/, zones: ['chest', 'scap_med', 'thumb', 'little'], kind: 'referred', src: 'Z',
    q: 'damage to the anterior scalene muscle often causes referred pain to the chest\u2019s front, the inner border of the scapula, and even the thumbs and little fingers', mech: 'Peripheral nerve: brachial plexus branches pass behind or between the scalenes (per the source).' },
  { mus: 'Triceps (long head), teres minor, teres major', re: /\b(long head of (left|right) triceps brachii|teres (minor|major))\b/, zones: ['sh_lat'], kind: 'referred', src: 'Z',
    q: 'the long head of the triceps, teres minor, and teres major, which, together with the humerus, form the quadrilateral space for the axillary nerve that affects the deltoid area it innervates', mech: 'Peripheral nerve: axillary nerve (per the source).' },
  { mus: 'Infraspinatus', re: /\binfraspinatus\b/, zones: ['sh_ant', 'arm_ant'], kind: 'referred', src: 'Z',
    q: 'damage to the infraspinatus, innervated by the upper scapular nerve (C5, C6), may induce pain in the long head of the biceps brachii region at the anterior shoulder', mech: 'Same nerve root (C5–C6), per the source.' },
  { mus: 'Infraspinatus', re: /\binfraspinatus\b/, zones: ['sh_ant', 'arm_lat', 'hand_rad'], kind: 'referred', src: 'SP_MPS',
    q: 'myofascial pain in the infraspinatus muscle typically refers to the anterior deltoid area, the lateral aspect of the arm, and the radial half of the hand.' },
  { mus: 'Infraspinatus', re: /\binfraspinatus\b/, zones: ['sh_ant', 'sh_lat', 'arm_ant', 'wrist_dors', 'hand_rad'], kind: 'referred', src: 'B1',
    q: 'MTrPs within the infraspinatus muscle (which were most prevalent) cause pain in the anterior and middle deltoid regions which expands into the frontal upper arm, as well as referred pain and referred sensations felt in the wrist and the hand',
    note: 'In this study of 72 people with chronic shoulder pain, active trigger points were found in the infraspinatus in 56 (77%) and in the upper trapezius in 42 (58%).' },
  { mus: 'Gluteus minimus', re: /\bgluteus minimus\b/, zones: ['thigh_lat', 'leg_lat'], kind: 'referred', src: 'Z',
    q: 'an injury to the gluteus minimus, which influences the lateral areas of the thigh and lower leg, can cause pain in these regions', mech: 'Same nerve root (superior gluteal nerve L4–S1), per the source.' },
  { mus: 'Gluteus minimus', re: /\bgluteus minimus\b/, zones: ['lumbosacral', 'thigh_lat', 'leg_lat', 'ankle'], kind: 'referred', src: 'SP_GMIN',
    q: 'The most common characteristic of the gluteus minimus trigger point is a referred pain starting at the end of the lumbar spine and ending at the ankle (it is similar to the sciatic pain but without the symptoms of weakness, numbness).' },
  { mus: 'Gluteus medius', re: /\bgluteus medius\b/, zones: ['thigh_lat', 'leg_lat'], kind: 'observed', src: 'Z',
    q: 'When needling is performed in the gluteus medius and gluteus minimus, patients may report radiating pain in the lateral thigh and lower leg.' },
  { mus: 'Soleus', re: /\bsoleus\b/, zones: ['cheek'], kind: 'special', src: 'Z', q: 'an injury to the soleus muscle causing referred pain to the same side of the cheek area' },
  { mus: 'Subscapularis', re: /\bsubscapularis\b/, zones: ['wrist_dors'], kind: 'special', src: 'Z', q: 'an injury to the subscapularis muscle resulting in pain on the dorsal side of the wrist' },
  { mus: 'Diaphragm', re: /^diaphragm$/, zones: ['supraclav'], kind: 'special', src: 'Z', q: 'diaphragm injury leading to pain above the first rib', mid: true },
  { mus: 'Sternocleidomastoid', re: /\bsternocleidomastoid\b/, zones: ['neck'], kind: 'referred', src: 'Z',
    q: 'the second edition lacked a pain map for the sternocleidomastoid affecting the lateral and anterior neck areas, which was included in the third edition' },
  { mus: 'Triceps brachii, supraspinatus', re: /\b(triceps brachii|supraspinatus)\b/, zones: ['elbow_lat'], kind: 'referred', src: 'Z',
    q: 'pain in the lateral epicondyle of the humerus may stem from issues in the triceps or supraspinatus muscles' },
  { mus: 'Piriformis', re: /\bpiriformis\b/, zones: ['leg_lat'], kind: 'referred', src: 'Z', q: 'pain on the outer side of the calf may result from damage to the piriformis muscle' },
  { mus: 'Piriformis (needling)', base: 'Piriformis', re: /\bpiriformis\b/, zones: ['thigh_post', 'sole'], kind: 'observed', src: 'Z',
    q: 'needling the piriformis muscle may cause an electric shock sensation extending from the posterior thigh to the sole of the foot, which are areas not depicted in the maps' },
  { mus: 'Semitendinosus, gluteus maximus', re: /\b(semitendinosus|gluteus maximus)\b/, zones: ['ischial'], kind: 'belly', src: 'Z',
    q: '[t]he semitendinosus and gluteus maximus muscles can both cause pain in the ischial tuberosity region when bending' },
  { mus: 'Obturator internus & externus (needling)', base: 'Obturator internus & externus', re: /\bobturator (internus|externus)\b/, zones: ['thigh_in'], kind: 'observed', src: 'Z',
    q: 'needling the internal and external obturator muscles often results in patients reporting radiating pain in the inner thigh, controlled by the obturator nerve, though the maps indicate radiating pain above the hamstring on the posterior thigh' },
  { mus: 'Obturator internus & externus (charts)', base: 'Obturator internus & externus', re: /\bobturator (internus|externus)\b/, zones: ['thigh_post'], kind: 'referred', src: 'Z',
    q: 'the maps indicate radiating pain above the hamstring on the posterior thigh' },
  { mus: 'Digastric', re: /\bdigastric\b/, zones: ['teeth'], kind: 'referred', src: 'SP_DIG', q: 'Digastric muscle trigger points may cause referred pain to the teeth.' },
];

export const KIND = {
  belly: 'pain in the muscle itself', attach: 'pain where it attaches', referred: 'referred pain', special: 'referred, no known mechanism',
  observed: 'clinicians\u2019 needling report, not on the charts', driver: 'possible driver (stretched by it)',
};

// What the sources say about reliability and limits; shown with every result.
export const CAVEATS = [
  { src: 'Z', q: 'Trigger point charts represent a form of empirical medicine, mainly developed by injecting a 2% saline solution and anesthetics into trigger points and subsequently refining the referred pain pathways based on patient descriptions' },
  { src: 'Z', q: 'the trigger point maps are not yet flawless and do not comprehensively represent muscle pain patterns' },
  { src: 'SP_MPS', q: 'Although no uniform criterion exists, many clinical diagnostic criteria for myofascial pain syndrome have been utilized.' },
  { src: 'SP_MP', q: 'If trigger points do not improve after a manual or pharmacological approach, it could be a symptom of cardiac ischemia.' },
];

export const EVIDENCE = {
  src: 'B2',
  text: 'Randomised trial, 65 analysed adults with chronic one-sided shoulder pain: 12 weeks of weekly trigger-point treatment (manual compression, stretching, cold with stretching, home stretching/relaxation, posture and ergonomic advice) vs a 3-month waiting list. After 12 weeks 18/33 (55%) vs 4/28 (14%) reported improvement; the disability score (DASH) differed by 7.7 points (95% CI 1.2 to 14.2), less than the 10-point minimal clinically important difference. Assessors could guess the group in 71% of cases by week 12.',
};
