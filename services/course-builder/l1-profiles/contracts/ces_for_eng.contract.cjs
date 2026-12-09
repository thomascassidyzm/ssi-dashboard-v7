// ces_for_eng.contract.cjs — GENERATED from services/course-builder/l1-profiles/ces_for_eng.json
// (pair 66f5d6b1ff01, known c20ecf0a1a7f) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "ces_for_eng",
  known_lang: "eng",
  ratified: null,
  profile_version: "66f5d6b1ff01",
  known_profile_version: "c20ecf0a1a7f",
  script: "latin",
  freeGlue: ["the","a","an","and","or","but","to","of","in","on","at","for","with","is","are","it","that","this","I","you","he","she","we","they","do","does","be"],
  stemStrip: [],
  npiTokens: ["any","anything","anyone","anybody","ever","yet","at all","either"],
  negationMarkers: /(^|[^\p{L}])(not|n't|no|never|nothing|nobody|none|neither|nor)([^\p{L}]|$)/iu,
  negationWords: ["not","n't","no","never","nothing","nobody","none","neither","nor"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_thought_one_form": "Each target chunk gets exactly one fixed English gloss, reused identically every time the chunk appears",
    "natural_english": "Gloss into idiomatic spoken English the learner would actually say, never a word-by-word calque",
    "contractions": "Use contractions (I'm, don't, can't) as in speech, consistently",
    "politeness_marking": "Mark target formality by a fixed English cue, e.g. a '(polite)' tag or 'could you' vs 'can you', applied consistently",
    "ambiguous_you": "Disambiguate singular/plural or formal 'you' with a bracketed cue such as 'you (all)' or 'you (formal)'",
    "tags_invariant": "Gloss an invariant target tag with a single English tag ('…, right?') rather than auxiliary-matched tags",
    "no_explanation": "Glosses are prompts only and carry no grammar notes; disambiguating cues are limited to short brackets",
    "npi_under_negation": "Use npiTokens only inside a negated gloss, e.g. 'I don't have any'"
  },
  hazards: {"understanding":[["case_endings",4],["clitic_second_position",4],["libit_se_inversion",4],["gendered_forms",4],["verb_aspect",3],["pro_drop",2],["reflexive_verbs",3],["multiple_negation",3],["ty_vy",2],["number_agreement",3],["motion_verbs",2]],"pronunciation":[["r_hacek",5],["syllabic_rl",4],["initial_clusters",3],["vowel_length",3],["initial_stress",3],["ch_fricative",3],["c_is_ts",3],["palatals",3],["e_hacek_labials",2],["trilled_r",2],["voicing_assimilation",2],["unaspirated_stops",1]]},
};
