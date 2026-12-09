// eng_for_fra.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_fra.json
// (pair 897ecd0b3042, known 7e472b8ded51) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_fra",
  known_lang: "fra",
  ratified: null,
  profile_version: "897ecd0b3042",
  known_profile_version: "7e472b8ded51",
  script: "latin",
  freeGlue: ["le","la","les","l'","un","une","des","du","de","d'","à","au","aux","et","ou","mais","que","qu'","qui","en","y","ce","c'","ça","est","pour","avec","dans","sur","par","je","tu","il","elle","on","nous","vous","ils","elles","me","te","se","moi","toi","très","aussi","oui","non","si"],
  stemStrip: [],
  npiTokens: ["rien","personne","jamais","aucun","aucune","guère","plus","non plus","nulle part"],
  negationMarkers: /(^|[^\p{L}])(ne|n'|pas|non|jamais|rien|personne|plus|aucun|aucune|ni)([^\p{L}]|$)/iu,
  negationWords: ["ne","n'","pas","non","jamais","rien","personne","plus","aucun","aucune","ni"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_form_one_gloss": "Each target chunk always gets the same French gloss; never vary synonyms.",
    "spoken_register": "Gloss in natural spoken French (e.g. 'c'est combien ?'), not literary French.",
    "keep_ne": "Always write the full negation 'ne … pas' in prompts so the negation is unambiguous, even though speech drops 'ne'.",
    "vous_default": "Use 'vous' for polite or plural address and 'tu' only when the target form is explicitly informal; keep this consistent.",
    "no_calques": "Gloss target idioms with the equivalent French idiom, not a word-for-word translation.",
    "chunk_not_word": "Gloss multi-word target chunks as one French chunk; don't split them into word-by-word glosses.",
    "gender_neutral_default": "When the target doesn't mark gender, use the masculine default with no explanatory note.",
    "punctuation_questions": "Mark questions with ' ?' (French spacing) and use intonation word order rather than inversion.",
    "ellipsis_slots": "Mark slots to fill with '…' (e.g. 'Je voudrais …')."
  },
  hazards: {"understanding":[["do_support",5],["be_vs_have",4],["present_perfect",4],["progressive",3],["false_friends",3],["phrasal_verbs",3],["adjective_order",2],["possessive_his_her",3],["no_article_generic",3],["third_person_s",2]],"pronunciation":[["th_sounds",5],["h_aspirate",4],["short_i",4],["word_stress",4],["weak_forms",3],["english_r",3],["final_consonant_clusters",3],["ed_ending",3],["ng_sound",2],["w_vs_v",2]]},
};
