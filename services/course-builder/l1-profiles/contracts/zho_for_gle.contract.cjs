// zho_for_gle.contract.cjs — GENERATED from services/course-builder/l1-profiles/zho_for_gle.json
// (pair 53ad61543fd5, known 246ad36255bd) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "zho_for_gle",
  known_lang: "gle",
  ratified: null,
  profile_version: "53ad61543fd5",
  known_profile_version: "246ad36255bd",
  script: "latin",
  freeGlue: ["agus","ach","nó","an","na","is","ar","le","do","de","i","sa","ag","ó","go","faoi","mé","tú","sé","sí","muid","sibh","siad","seo","sin","siúd","mo","do","a","ár","bhur","freisin","fós","anois","tá","bhí","beidh","é","í","iad","mar","nuair","má","dá"],
  stemStrip: [],
  npiTokens: ["ar chor ar bith","ar bith","riamh","choíche","puinn","mórán","dada","faic","tada","a dhath","aon"],
  negationMarkers: /(^|[^\p{L}])(ní|níl|níor|nach|nár|ná|gan|níorbh|char|cha)([^\p{L}]|$)/iu,
  negationWords: ["ní","níl","níor","nach","nár","ná","gan","níorbh","char","cha"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_dialect": "Pick one variety (An Caighdeán Oifigiúil, with 'cad'/'conas') and never mix in 'céard'/'cén chaoi' or 'cad é'/'goidé' variants.",
    "one_form_per_chunk": "Each target chunk always maps to exactly one fixed Irish string; no synonyms across lessons.",
    "yes_no_as_verb_echo": "Gloss target 'yes/no' with the matching Irish verb echo (Tá/Níl, Is ea/Ní hea) of the prompt's verb; never invent a standalone yes-word.",
    "possession_with_ag": "Gloss target 'have' with 'Tá … agam/agat'; gloss 'know (a fact)' with 'Tá a fhios agam'.",
    "copula_vs_ta": "Use the copula 'is' for identity or classification and 'tá' for state or location, matching what an Irish speaker would naturally say.",
    "prepositional_pronouns": "Always use fused prepositional pronouns (liom, agam, orm, uaim, duit), never preposition plus pronoun.",
    "mutations_correct": "Write all lenition and eclipsis correctly (an bhfuil, cá bhfuil, mo theach); never strip mutations for simplicity.",
    "want_frame": "Gloss target 'I want/I'd like' as 'Ba mhaith liom'; reserve 'Teastaíonn … uaim' for 'I need'.",
    "politeness_suffix": "Gloss target please as a trailing 'le do thoil'; gloss thanks as 'Go raibh maith agat'.",
    "tags_matched": "Gloss a target tag question with the Irish verb-matched tag (nach bhfuil?, nach ea?), consistent per prompt verb.",
    "natural_word_order": "Keep Irish verb-subject-object order and natural idiom; never mirror the target's word order."
  },
  hazards: {"understanding":[["modifier_before_noun",5],["svo_order",4],["time_place_preverbal",4],["question_particle_end",3],["wh_in_situ",3],["measure_words",4],["bu_vs_mei",3],["adjective_no_copula",4],["le_aspect",4],["you_merges_agam_ann",2]],"pronunciation":[["lexical_tones",5],["question_intonation_vs_tone",4],["third_tone_sandhi",3],["retroflex_series",4],["alveolopalatal_jqx",4],["aspiration_contrast",3],["front_rounded_u",3],["apical_vowels",3],["neutral_tone",2],["z_c_affricates",2]]},
};
