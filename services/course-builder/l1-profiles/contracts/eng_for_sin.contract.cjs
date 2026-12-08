// eng_for_sin.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_sin.json
// (pair d0337880f0ac, known b4a545e769a2) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_sin",
  known_lang: "sin",
  ratified: null,
  profile_version: "d0337880f0ac",
  known_profile_version: "b4a545e769a2",
  script: "other",
  freeGlue: ["මම","මං","ඔයා","අපි","එයා","මේ","ඒ","අර","මේක","ඒක","අරක","ද","ත්","යි","ට","ගේ","එක්ක","කියලා","නම්","විතරයි","ඔව්","හරි"],
  stemStrip: [],
  npiTokens: ["කිසිම","කවදාවත්","කොහෙවත්","කවුරුවත්","මොකුත්","කිසිවක්","කිසිසේත්","එකක්වත්"],
  negationMarkers: /(^|[^\p{L}])(නෑ|නැහැ|නැති|නැද්ද|එපා|නෙවෙයි|නො)([^\p{L}]|$)/iu,
  negationWords: ["නෑ","නැහැ","නැති","නැද්ද","එපා","නෙවෙයි","නො"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "spoken_register": "Gloss into colloquial spoken Sinhala (නෑ, ඕනේ, කියන්නේ), never literary forms (නැත, අවශ්‍යය).",
    "verb_final": "Keep Sinhala SOV order with the verb or predicate last, whatever the target order.",
    "dative_experiencer": "Render want, need, can, understand, like, feel and think-seems with dative මට/ඔයාට plus ඕනේ/පුළුවන්/තේරෙනවා/හිතෙනවා.",
    "question_particle": "Mark yes/no questions with ද on the focused word or verb (යනවද?). With wh-questions use the -ේ focus form (කොහෙද යන්නේ?).",
    "pronoun_default": "Gloss target 'you' as ඔයා, and as ඔබ only for a clearly formal target form. Gloss 'I' as මං in casual chunks.",
    "no_articles": "Drop target articles. Render indefinite 'a/an' with -ක්/-එකක් only when it carries meaning.",
    "postpositions": "Map target prepositions to Sinhala case suffixes or postpositions (ට, එක්ක, ගැන, ළඟ) attached after the noun.",
    "subject_drop_kept": "Include the pronoun in the gloss when the target requires a subject, so the learner sees one Sinhala thought per target form.",
    "tag_mapping": "Map target tag questions and confirmation tags to නේද? consistently.",
    "one_to_one": "Each target chunk gets exactly one fixed Sinhala gloss. Never alternate synonyms (e.g. always ඕනේ, never අවශ්‍යයි)."
  },
  hazards: {"understanding":[["svo_order",4],["prepositions",4],["do_support",4],["wh_fronting",3],["articles",3],["have_vs_there_is",3],["negative_question_answers",3],["postnominal_relatives",3],["phrasal_verbs",3],["gendered_pronouns",2],["third_person_s",2]],"pronunciation":[["v_w_merger",3],["f_to_p",3],["th_sounds",3],["initial_s_cluster",3],["final_clusters",3],["weak_forms_schwa",3],["word_stress",2],["final_stop_vowel",2],["z_sound",2],["sh_vs_s",2],["question_intonation",2],["aspiration",1]]},
};
