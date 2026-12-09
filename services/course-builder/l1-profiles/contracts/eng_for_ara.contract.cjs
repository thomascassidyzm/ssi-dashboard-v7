// eng_for_ara.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_ara.json
// (pair 559b379f86fd, known 0fcc8acc8588) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_ara",
  known_lang: "ara",
  ratified: null,
  profile_version: "559b379f86fd",
  known_profile_version: "0fcc8acc8588",
  script: "arabic",
  freeGlue: ["و","في","من","إلى","على","عن","مع","ب","ل","ال","هذا","هذه","هاد","هاي","أنا","أنت","إنت","هو","هي","نحن","إحنا","هم","أو","لكن","بس","يا","أن","إنّ","اللي","كمان","هون","هناك","شو","وين","كيف","ليش","مين","متى"],
  stemStrip: [],
  npiTokens: ["أبدًا","إطلاقًا","قط","بعد","لسّا","حدا","أحد","ولا","ولا شي","شي","حتى"],
  negationMarkers: /(^|[^\p{L}])(لا|ما|مش|مو|لم|لن|ليس|مب|غير|بدون|بلا)([^\p{L}]|$)/iu,
  negationWords: ["لا","ما","مش","مو","لم","لن","ليس","مب","غير","بدون","بلا"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "register": "Gloss into light, widely understood Arabic (white dialect or simple MSA). Avoid strongly local words and pick one consistent variety per course",
    "one_form": "Each target chunk maps to exactly one fixed Arabic gloss. Reuse the identical Arabic wording every time the chunk recurs",
    "addressee": "Default to masculine singular أنت/إنت for 'you'. Mark plural or feminine only when the target form itself distinguishes them",
    "no_copula": "Do not insert a copula for 'is/are' in present tense: 'the house is big' becomes البيت كبير",
    "existential": "Gloss 'there is/are' as في/فيه, not as يوجد",
    "word_order": "Use natural Arabic order (usually SVO in speech). Never mirror the target-language word order",
    "questions": "Mark yes/no questions with intonation and ? only. Do not add هل unless gloss register is MSA",
    "do_support": "Never gloss English auxiliaries (do/does/did) as separate words. They fold into the Arabic verb",
    "gender_it": "Render 'it' as هو or هي by the gender of the Arabic noun it refers to, or drop it when Arabic would",
    "diacritics": "Leave text unvowelled except where a shadda or vowel is needed to tell two words apart",
    "numbers": "Write numerals as Western digits unless the course setting specifies Arabic-Indic digits",
    "blessings": "Do not add formulaic blessings (إن شاء الله, الله يخليك) to a gloss unless the target chunk carries that meaning"
  },
  hazards: {"understanding":[["do_support_questions",5],["do_negation",4],["copula_be",4],["articles",4],["have_possession_verb",3],["present_perfect",3],["adjective_order",2],["it_dummy_subject",3],["third_person_s",2],["negative_question_answers",3],["phrasal_verbs",3],["inanimate_it",2]],"pronunciation":[["p_vs_b",4],["v_vs_f",3],["initial_clusters",4],["final_clusters",3],["short_vowels_i_e",3],["o_vs_u",3],["schwa_weak_forms",3],["th_sounds",2],["ch_affricate",2],["ng_final",2],["g_dzh",2],["rhotic_r",2]]},
};
