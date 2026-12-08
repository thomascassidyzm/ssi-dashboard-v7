// eng_for_urd.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_urd.json
// (pair 644c37b33da1, known 6f16e4968d3b) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_urd",
  known_lang: "urd",
  ratified: null,
  profile_version: "644c37b33da1",
  known_profile_version: "6f16e4968d3b",
  script: "arabic",
  freeGlue: ["ہے","ہیں","ہوں","تھا","تھی","تھے","کا","کی","کے","کو","نے","میں","سے","پر","تک","اور","یا","لیکن","مگر","کہ","بھی","ہی","تو","یہ","وہ","میں","آپ","ہم","کیا","جو","اگر","تب","پھر"],
  stemStrip: [],
  npiTokens: ["ہرگز","قطعاً","ذرا بھی","بالکل بھی","کبھی بھی","کچھ بھی","کوئی بھی","ابھی تک"],
  negationMarkers: /(^|[^\p{L}])(نہیں|نہ|مت)([^\p{L}]|$)/iu,
  negationWords: ["نہیں","نہ","مت"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "honorific_default": "Gloss 'you' and imperatives with آپ and -یں/-یے forms unless the target chunk is explicitly informal; then use تم",
    "gender_default": "Gloss first-person verbs in masculine (سکتا/سمجھا) unless the learner's gender is known; never mix genders within one prompt",
    "dative_experiencer": "Render target want/like/need/know-a-language with the natural Urdu dative (مجھے ... چاہیے/پسند ہے/آتی ہے), not a calqued nominative",
    "sov_order": "Always gloss in natural Urdu SOV order, with the verb last and question words in situ; never mirror target word order",
    "no_articles": "Do not render target articles; use یہ/وہ/ایک only when the target is demonstrative or the numeral 'one'",
    "compound_verbs": "Use natural compound verbs for requests and completed actions (دے دیں، کر لیا) where Urdu requires them",
    "one_to_one": "Each target chunk gets one fixed Urdu gloss reused everywhere; pick the most frequent everyday form, not the literary one",
    "everyday_register": "Prefer spoken Urdu, including common English loans (پلیز، سوری، ٹکٹ), over Persianate literary vocabulary",
    "tag_na": "Gloss any target tag question with ہے نا؟ or نا؟ regardless of the target tag's form",
    "no_diacritics": "Write unvocalized Nastaliq-style Urdu without zer/zabar/pesh, except where a pair would otherwise be ambiguous"
  },
  hazards: {"understanding":[["svo_order",4],["articles",5],["prepositions",4],["do_support",4],["experiencer_subject",3],["he_she",3],["present_perfect",3],["third_person_s",2],["negative_question_answer",3],["phrasal_verbs",3],["you_no_tv",1]],"pronunciation":[["v_w_merger",4],["th_sounds",3],["initial_s_cluster",4],["final_clusters",3],["alveolar_vs_retroflex",2],["schwa_weak_forms",3],["word_stress",3],["ae_e_vowels",2],["zh_sound",2],["z_vs_j",2],["short_long_i",2]]},
};
