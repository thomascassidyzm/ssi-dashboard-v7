// fra_for_eng.contract.cjs — GENERATED from services/course-builder/l1-profiles/fra_for_eng.json
// (pair 8182b8c550e5, known c20ecf0a1a7f) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "fra_for_eng",
  known_lang: "eng",
  ratified: null,
  profile_version: "8182b8c550e5",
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
  hazards: {"understanding":[["ne_pas_split",4],["object_pronoun_preverbal",4],["gender_articles",3],["partitive",3],["il_y_a_ago",2],["avoir_states",3],["depuis_present",3],["on_we",2],["tu_vous",2],["false_friends",2],["word_boundaries",3]],"pronunciation":[["front_rounded_u",5],["nasal_vowels",4],["uvular_r",3],["silent_finals",3],["liaison",3],["eu_vowels",3],["pure_vowels",2],["final_stress",3],["silent_h",2],["gn_palatal",2],["ill_glide",2]]},
};
