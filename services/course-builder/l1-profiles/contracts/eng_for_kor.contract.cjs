// eng_for_kor.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_kor.json
// (pair 660e3086d4c3, known 37550ae3e423) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_kor",
  known_lang: "kor",
  ratified: null,
  profile_version: "660e3086d4c3",
  known_profile_version: "37550ae3e423",
  script: "hangul",
  freeGlue: ["은","는","이","가","을","를","에","에서","에게","한테","도","만","하고","와","과","의","로","으로","까지","부터","그리고","하지만","그런데","이에요","예요","있어요","요","저","제","이거","그거","저거"],
  stemStrip: [],
  npiTokens: ["아무도","아무것도","아무데도","아무 데도","전혀","별로","그다지","하나도","조금도","결코","밖에","더 이상"],
  negationMarkers: /(^|[^\p{L}])(안|못|않다|않아요|없다|없어요|아니다|아니에요|아니요|말다|마세요|모르다|몰라요)([^\p{L}]|$)/iu,
  negationWords: ["안","못","않다","않아요","없다","없어요","아니다","아니에요","아니요","말다","마세요","모르다","몰라요"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "fixed_register": "Gloss every chunk in polite 해요체 and never vary speech level or honorifics between prompts",
    "one_thought_one_form": "Each target chunk gets exactly one fixed Korean gloss string, reused verbatim every time it appears",
    "pronoun_drop": "Omit 저/당신 when natural Korean would; when the target pronoun is contrastive or new, add 저는/당신은 so the learner hears the cue",
    "sov_order": "Write glosses in natural Korean SOV order and never mirror target word order",
    "tags_as_jyo": "Gloss target confirmation tags such as 'isn't it?', 'n'est-ce pas', 'right?' as ~죠? and nothing else",
    "negative_question_answers": "Gloss target replies to negative questions by meaning (e.g. 아니요, 갔어요) so the Korean yes/no inversion is never prompted literally",
    "no_particle_ambiguity": "Use 은/는 versus 이/가 consistently: 는 for the topic and 가 for new information",
    "request_forms": "Gloss polite requests as ~주시겠어요? for 'could you' and ~주세요 for 'please', keeping the two distinct",
    "want_vs_can": "Gloss 'want' as ~고 싶어요, 'can/may' as ~해도 돼요?, and 'be able' as ~ㄹ 수 있어요, never mixing them",
    "you_address": "Gloss the second person as 당신 only in prompts where it is needed, otherwise drop it"
  },
  hazards: {"understanding":[["negative_question_yes_no",5],["svo_order",4],["articles",4],["wh_do_support",4],["prepositions_before_noun",3],["plural_s",3],["third_person_s",3],["explicit_pronouns",3],["tag_questions",2],["phrasal_verbs",3],["modal_politeness",2]],"pronunciation":[["r_l_contrast",5],["f_vs_p",4],["v_vs_b",4],["th_sounds",4],["z_sound",3],["consonant_clusters",4],["final_consonants",4],["si_she",3],["wo_wu",2],["short_long_vowels",3],["word_stress_schwa",3]]},
};
