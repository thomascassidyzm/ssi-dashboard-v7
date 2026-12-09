// eng_for_pan.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_pan.json
// (pair e8c5f52573ff, known 3561c0ad601b) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_pan",
  known_lang: "pan",
  ratified: null,
  profile_version: "e8c5f52573ff",
  known_profile_version: "3561c0ad601b",
  script: "other",
  freeGlue: ["ਮੈਂ","ਤੂੰ","ਤੁਸੀਂ","ਉਹ","ਇਹ","ਅਸੀਂ","ਮੈਨੂੰ","ਤੁਹਾਨੂੰ","ਹੈ","ਹਾਂ","ਹੋ","ਨੇ","ਸੀ","ਆ","ਦਾ","ਦੀ","ਦੇ","ਨੂੰ","ਵਿੱਚ","ਤੇ","ਨਾਲ","ਤੋਂ","ਲਈ","ਅਤੇ","ਪਰ","ਕਿ","ਜੇ","ਤਾਂ","ਵੀ","ਹੀ","ਕੀ","ਕਿੱਥੇ","ਕੌਣ","ਕਦੋਂ","ਕਿਉਂ","ਕਿਵੇਂ","ਜੀ","ਇੱਕ","ਮੇਰਾ","ਤੁਹਾਡਾ"],
  stemStrip: [],
  npiTokens: ["ਕੋਈ ਵੀ","ਕੁਝ ਵੀ","ਕਦੇ ਵੀ","ਕਿਤੇ ਵੀ","ਹਾਲੇ ਤੱਕ","ਬਿਲਕੁਲ"],
  negationMarkers: /(^|[^\p{L}])(ਨਹੀਂ|ਨਾ|ਨ੍ਹੀਂ)([^\p{L}]|$)/iu,
  negationWords: ["ਨਹੀਂ","ਨਾ","ਨ੍ਹੀਂ"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_form": "Each target chunk gets exactly one fixed Punjabi gloss, reused every time.",
    "natural_order": "Gloss in natural Punjabi SOV order, never in target word order.",
    "register": "Default to ਤੁਸੀਂ forms; add ਜੀ only if the target chunk itself carries politeness.",
    "gender": "Use masculine verb agreement by default unless the target marks feminine; keep it consistent.",
    "dative_idioms": "Render need/want/feel with the natural dative (ਮੈਨੂੰ … ਚਾਹੀਦਾ / ਲੱਗਦਾ) when that is how Punjabi says it.",
    "colloquial_copula": "Use the spoken ਆ/ਹੈ consistently per course; don't alternate.",
    "no_extra_particles": "Don't add ਤਾਂ, ਵੀ, ਹੀ or ਨਾ unless the target chunk has an equivalent.",
    "distinct_prompts": "If two target forms differ, their Punjabi prompts must differ (e.g. ਹੌਲੀ = slowly, ਧੀਮੀ ਆਵਾਜ਼ ਵਿੱਚ = quietly).",
    "script": "Write in standard Gurmukhi spelling, no Shahmukhi or romanisation."
  },
  hazards: {"understanding":[["svo_order",4],["do_support",5],["articles",4],["prepositions",4],["wh_order",3],["nominative_experiencer",3],["he_she",3],["third_person_s",3],["simple_vs_progressive",3],["you_no_honorific",2],["phrasal_verbs",3]],"pronunciation":[["v_w_merger",4],["initial_s_cluster",4],["th_sounds",3],["final_clusters",3],["vowel_contrasts",3],["vowel_reduction",3],["word_stress",2],["z_sound",2],["sh_s",2],["f_ph",2],["question_intonation",2]]},
};
