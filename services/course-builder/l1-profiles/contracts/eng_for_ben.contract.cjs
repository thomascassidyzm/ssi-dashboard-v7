// eng_for_ben.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_ben.json
// (pair faeb14c6092d, known 1abba006465c) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_ben",
  known_lang: "ben",
  ratified: null,
  profile_version: "faeb14c6092d",
  known_profile_version: "1abba006465c",
  script: "other",
  freeGlue: ["আমি","তুমি","আপনি","সে","তিনি","আমরা","এটা","ওটা","এই","ওই","এখানে","ওখানে","আর","কিন্তু","তো","ও","ই","কি","কী","হ্যাঁ","টা","টি","একটা","কে","এর","র","তে","এ","থেকে","দিয়ে","জন্য","সাথে","মানে","খুব","একটু","ভালো","কেন","কোথায়","কখন","কত","কে"],
  stemStrip: [],
  npiTokens: ["মোটেও","একটুও","কিছুই","কেউই","কখনোই","কোথাও না","আদৌ","একদমই"],
  negationMarkers: /(^|[^\p{L}])(না|নি|নয়|নেই|নাই|নই|নও|নন)([^\p{L}]|$)/iu,
  negationWords: ["না","নি","নয়","নেই","নাই","নই","নও","নন"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "standard_variety": "Gloss in standard colloquial Bengali (চলিত ভাষা), never সাধু ভাষা. Use plain neutral vocabulary and avoid strongly regional forms.",
    "register_default": "Gloss target 'you' as আপনি with matching verb endings (বলুন, করবেন). Use তুমি only when the target chunk is clearly informal or intimate. Never use তুই.",
    "word_order": "Follow natural Bengali SOV order with the verb last. Do not mirror target word order.",
    "negation_placement": "Put না after the finite verb (যাই না). For past/perfect negation use the verb + নি (যাইনি). For negated existence use নেই, and for negated identity use নয়/না.",
    "zero_copula": "Do not gloss present-tense 'is/are' with a verb. Use zero copula (এটা ভালো), and use আছে only for existence or location.",
    "yes_no_question": "Gloss yes/no questions with কি after the subject (আপনি কি যাবেন?). Spell the question word 'what' as কী, distinct from the particle কি.",
    "experiencer_dative": "Gloss states and needs with a dative subject (আমার খিদে পেয়েছে, আমার লাগবে, আমার ভালো লাগে) rather than nominative 'I am hungry'.",
    "classifier": "Gloss definite 'the X' with the classifier টা/টি (বইটা), and 'a/one X' with একটা.",
    "postpositions": "Gloss prepositions as case endings or postpositions after the noun (টেবিলের উপরে, বাড়িতে).",
    "politeness_in_verb": "Gloss 'please' mainly through polite verb forms and একটু (একটু দেবেন?). Use দয়া করে only when the target chunk is explicitly formal.",
    "one_to_one": "Each target chunk gets exactly one fixed Bengali gloss, reused every time. Never vary synonyms for the same target form."
  },
  hazards: {"understanding":[["do_support_questions",4],["zero_copula_present",4],["svo_order",3],["articles",3],["dative_to_subject",3],["have_possession",3],["gendered_pronouns",3],["prepositions",3],["negative_question_answers",3],["third_person_s",2],["variable_tags",2]],"pronunciation":[["initial_s_clusters",4],["final_clusters",3],["v_w_merger",3],["th_sounds",3],["z_sound",3],["f_vs_ph",2],["vowel_contrasts",2],["word_stress",2],["vowel_reduction",2],["s_sh",2]]},
};
