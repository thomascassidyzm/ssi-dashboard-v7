// eng_for_deu.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_deu.json
// (pair 4b117a2d7688, known b9ec9c463887) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_deu",
  known_lang: "deu",
  ratified: null,
  profile_version: "4b117a2d7688",
  known_profile_version: "b9ec9c463887",
  script: "latin",
  freeGlue: ["der","die","das","den","dem","des","ein","eine","einen","einem","einer","und","oder","aber","ich","du","er","sie","es","wir","ihr","Sie","mich","dich","mir","dir","ist","bin","bist","sind","seid","war","habe","hast","hat","haben","in","im","auf","mit","zu","zum","zur","von","vom","für","an","am","aus","bei","nach","auch","noch","schon","hier","da","dort","ja","nein","was","wo","wer","wie","wann","warum","mein","dein","sein","unser","dieser","diese","dieses","sehr","so","dann","jetzt","bitte","danke","wenn","dass","weil"],
  stemStrip: [],
  npiTokens: ["mehr","gar","überhaupt","jemals","einmal","sonderlich","unbedingt","ausstehen","geheuer","brauchen (+zu)","so recht","die Bohne"],
  negationMarkers: /(^|[^\p{L}])(nicht|kein|keine|keinen|keinem|keiner|keines|nie|niemals|nichts|niemand|nirgends|nirgendwo|nein|weder|noch nicht)([^\p{L}]|$)/iu,
  negationWords: ["nicht","kein","keine","keinen","keinem","keiner","keines","nie","niemals","nichts","niemand","nirgends","nirgendwo","nein","weder","noch nicht"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_form_one_gloss": "Each target chunk gets one fixed German gloss, reused identically everywhere.",
    "natural_word_order": "Gloss in natural German word order (verb-second, verb-final in subordinate clauses), never in target word order.",
    "du_vs_Sie": "Gloss informal target 'you' as du/dich/dir and formal as Sie/Ihnen; never mix them within one course.",
    "perfekt_for_past": "Gloss target past events with Perfekt ('ich habe gegessen'), except sein, haben and modals, which take Präteritum ('ich war', 'ich hatte', 'ich konnte').",
    "no_progressive_calque": "Gloss target progressive forms with the simple present, adding 'gerade' only where a contrast must be shown.",
    "nicht_vs_kein": "Gloss a negated indefinite or bare noun with kein-, and other negation with nicht in its natural position.",
    "tags_as_oder": "Gloss every target question tag as ', oder?' regardless of the target verb.",
    "particles_only_if_target_has_them": "Add mal, doch or ja only when the target chunk contains a matching softener, and then always use the same particle.",
    "gender_correct_articles": "Use the German noun's own gender and case for articles, never the target's gender.",
    "orthography": "Use standard German spelling: capitalized nouns, capitalized Sie, and ß/ss per current rules."
  },
  hazards: {"understanding":[["do_support",4],["progressive_aspect",3],["present_perfect_vs_past",4],["since_for_seit",3],["must_not_false_friend",4],["will_false_friend",4],["become_false_friend",3],["actually_false_friend",2],["where_who_wo_wer",3],["svo_word_order",3]],"pronunciation":[["th_sounds",4],["w_vs_v",4],["final_devoicing",3],["ae_vs_e",3],["initial_s_voicing",2],["english_r",2],["weak_forms_schwa",3],["dark_l",1],["ng_no_g",1],["diphthong_ou",2]]},
};
