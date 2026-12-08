// eng_for_spa.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_spa.json
// (pair c0a4133877c4, known ddde1d61e8e9) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_spa",
  known_lang: "spa",
  ratified: null,
  profile_version: "c0a4133877c4",
  known_profile_version: "ddde1d61e8e9",
  script: "latin",
  freeGlue: ["el","la","los","las","un","una","unos","unas","de","del","a","al","en","con","sin","y","o","pero","que","por","para","es","son","está","están","hay","mi","tu","su","este","esta","eso","esto","muy","más","también","yo","tú","sí","aquí","allí","ahora","cuando","si","porque"],
  stemStrip: [],
  npiTokens: ["nada","nadie","ningún","ninguno","ninguna","nunca","jamás","tampoco","ni","en absoluto","para nada","todavía","aún"],
  negationMarkers: /(^|[^\p{L}])(no|nunca|jamás|nada|nadie|ningún|ninguno|ninguna|tampoco|ni)([^\p{L}]|$)/iu,
  negationWords: ["no","nunca","jamás","nada","nadie","ningún","ninguno","ninguna","tampoco","ni"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_thought_one_form": "each target chunk gets exactly one fixed Spanish gloss, reused identically every time it appears",
    "register_tu": "default to informal tú; use usted only when the target chunk is explicitly formal, and then always usted for that chunk",
    "pro_drop": "omit Spanish subject pronouns unless the target chunk carries contrast or emphasis (yo también, ¿y tú?)",
    "neutral_dialect": "use pan-Hispanic forms; avoid vosotros, voseo and regionalisms (coger, guay, mande, ahorita) in glosses",
    "punctuation": "always use opening ¿ and ¡ and full written accents",
    "natural_not_literal": "gloss with what a Spanish speaker would actually say (tengo hambre for 'I'm hungry'), never a word-for-word calque of the target",
    "ser_estar": "choose ser or estar by meaning (estar for location and temporary state) and keep that choice fixed per chunk",
    "gender_default": "use masculine-default agreement unless the target chunk marks gender; never mix within one chunk",
    "tense_choice": "gloss target past forms with the pretérito perfecto simple by default, and use the perfecto compuesto only for explicit 'just now' or 'ever' meanings",
    "clitics": "keep object clitics (lo, la, me, te) in normal Spanish position and do not drop or double them artificially",
    "diminutives": "do not use diminutives (-ito/-ita) in glosses unless the target chunk is itself diminutive"
  },
  hazards: {"understanding":[["do_support",5],["obligatory_subject",4],["be_for_states",3],["there_is_vs_they_are",3],["adjective_order",2],["phrasal_verbs",4],["false_friends",3],["possessive_gender",3],["can_cant",3],["any_some",2]],"pronunciation":[["s_cluster_epenthesis",4],["vowel_length",4],["schwa_weak_forms",4],["th_sounds",3],["b_v_merger",3],["h_vs_jota",2],["final_clusters_ed",5],["sh_ch_j",3],["voiced_z",2],["word_stress",3],["final_ng_m",2]]},
};
