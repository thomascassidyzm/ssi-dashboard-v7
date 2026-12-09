// ell_for_eng.contract.cjs — GENERATED from services/course-builder/l1-profiles/ell_for_eng.json
// (pair 8b14bd93e8ba, known c20ecf0a1a7f) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "ell_for_eng",
  known_lang: "eng",
  ratified: null,
  profile_version: "8b14bd93e8ba",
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
  hazards: {"understanding":[["nai_means_yes",4],["greek_question_mark",2],["preverbal_clitics",4],["aresei_inverted",4],["pro_drop",3],["na_instead_of_infinitive",4],["tha_future",3],["article_gender_case",3],["negative_concord",2],["polite_plural",2],["parakalo_multi",2]],"pronunciation":[["gamma_fricative",4],["chi_fricative",3],["delta_is_th",3],["digraph_stops",4],["marked_stress",4],["no_vowel_reduction",3],["tapped_r",3],["av_ev_diphthongs",3],["many_i_spellings",2],["initial_clusters",3],["unaspirated_stops",2],["sigma_voicing",1]]},
};
