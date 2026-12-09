// eng_for_mar.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_mar.json
// (pair abbc0ad2cb1f, known eb62ca604a68) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_mar",
  known_lang: "mar",
  ratified: null,
  profile_version: "abbc0ad2cb1f",
  known_profile_version: "eb62ca604a68",
  script: "devanagari",
  freeGlue: ["मी","तू","तुम्ही","आम्ही","आपण","तो","ती","ते","हे","आहे","आहेत","होता","होती","आणि","पण","किंवा","म्हणून","की","जर","तर","का","ला","ना","च","सुद्धा","खूप","थोडं","आता","नंतर","आधी","इथे","तिथे","कुठे","काय","कोण","कधी","कसं","किती","कोणता","माझं","तुमचं","मला","तुम्हाला","हो"],
  stemStrip: [],
  npiTokens: ["अजिबात","मुळीच","बिलकुल","कधीच","काहीच","कोणीच","कुठेच","जराही","एकही","अजून (= not yet)"],
  negationMarkers: /(^|[^\p{L}])(नाही|नको|नका|नाहीत|नव्हता|नव्हती|नव्हतं|नसेल|नये|न)([^\p{L}]|$)/iu,
  negationWords: ["नाही","नको","नका","नाहीत","नव्हता","नव्हती","नव्हतं","नसेल","नये","न"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_form_per_chunk": "Every target chunk gets exactly one fixed Marathi gloss, reused verbatim every time it appears.",
    "spoken_register": "Gloss in everyday spoken standard Marathi (समजलं, कळलं, हवं आहे), not formal written forms (समजले, आवश्यक आहे).",
    "polite_default": "Address the listener with तुम्ही and plural imperatives (सांगा, बोला) unless the target chunk is explicitly informal.",
    "gender_default": "Use masculine first-person verb endings (शिकतोय, गेलो) consistently; never alternate genders within a course.",
    "dative_experiencer": "Render want/need/like/know/understand with the natural Marathi dative (मला हवं, मला आवडतं, मला माहीत) even when the target uses a nominative subject.",
    "sov_order": "Keep natural Marathi verb-final order in prompts; never mirror target word order.",
    "question_marking": "Mark yes/no questions with का? at the end; tag questions use ना? only when the target chunk is itself a tag.",
    "no_extra_softeners": "Add ना or जरा only when the target chunk carries a matching softener or please; otherwise keep prompts plain.",
    "everyday_loanwords": "Allow loanwords Marathi speakers actually use (बस, तिकीट, टॉयलेट, मोबाईल) instead of purist coinages.",
    "numbers_time": "Write numbers and times as spoken Marathi words (तीन वाजता), not digits.",
    "no_romanization": "Prompts are always in Devanagari; never use romanized Marathi."
  },
  hazards: {"understanding":[["svo_order",4],["do_support",5],["articles",3],["prepositions_before",3],["subject_not_dative",4],["wh_front",3],["he_she_object",2],["have_possession",3],["present_perfect",2],["there_is",3],["plural_s",2]],"pronunciation":[["v_w_merge",4],["th_sounds",3],["f_as_ph",2],["z_as_j",3],["retroflex_t_d",1],["schwa_reduction",3],["word_stress",3],["ae_vowel",2],["diphthong_o_e",2],["final_clusters",3],["initial_s_cluster",2],["short_long_i_u",2]]},
};
