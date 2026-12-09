// eus_for_spa.contract.cjs — GENERATED from services/course-builder/l1-profiles/eus_for_spa.json
// (pair 5f1486c0d0de, known ddde1d61e8e9) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eus_for_spa",
  known_lang: "spa",
  ratified: null,
  profile_version: "5f1486c0d0de",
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
  hazards: {"understanding":[["verb_final_order",4],["ergative_k",4],["auxiliary_agreement",5],["negation_reorder",4],["case_suffixes",4],["article_suffix",3],["partitive_rik",3],["periphrastic_aspect",4],["prenominal_relative",3],["ba_affirmative_prefix",2]],"pronunciation":[["z_not_theta",4],["s_z_x_contrast",3],["affricates_tz_ts_tx",3],["hard_g",4],["j_variable",2],["final_k_cluster",3],["tzen_clusters",3],["silent_or_aspirated_h",1],["palatal_tt_dd_il",2],["stress_flat",2]]},
};
