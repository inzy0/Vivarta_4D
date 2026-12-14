# TRIBE v2 predicted brain responses (2026-12-14)

- Predictions: TRIBE v2 (facebook/tribev2, CC BY-NC 4.0, Meta FAIR), run locally by tools/tribe_predict.py (queue: tools/tribe_queue.py) on the clips listed in clips.json, each with its own licence. Model output for an 'average' brain, not a measurement of any person. Non-commercial; never training data.
- Encoders: V-JEPA 2 ViT-g (Apache-2.0), w2v-BERT 2.0 (MIT), Llama 3.2 3B (Llama 3.2 Community License, accepted by the owner 2026-12-13; loaded from Meta's gated repo with the owner's login, only for clips marked words_modelled; Built with Llama), WhisperX large-v3 word timing (BSD-2-Clause). Video and text encoders in float16; check against float32 in clips.json.
- Surface: fsaverage5 inflated and pial surfaces, sulcal depth and Destrieux labels from nilearn's copy of FreeSurfer (FreeSurfer Software License v1.0, LICENSE-FreeSurfer.txt). Converted to raw arrays; vertices, faces, labels unchanged.
- Networks: Yeo 2011 7 networks, split components, fsaverage5 (CBIG, MIT, LICENSE-Yeo2011-CBIG.txt).
- Sound / speech clips: Wikimedia Commons, licence per clip in sources.json (converted to 360 px VP9 + Opus for the site).
