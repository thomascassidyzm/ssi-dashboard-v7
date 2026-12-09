// kor_for_hin.contract.cjs — GENERATED from services/course-builder/l1-profiles/kor_for_hin.json
// (pair 57c3f9185090, known 7a2f26e2c2f7) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "kor_for_hin",
  known_lang: "hin",
  ratified: null,
  profile_version: "57c3f9185090",
  known_profile_version: "7a2f26e2c2f7",
  script: "devanagari",
  freeGlue: ["मैं","मुझे","मेरा","तुम","आप","आपका","वह","यह","हम","है","हैं","हूँ","था","थी","का","की","के","को","में","से","पर","और","भी","तो","ही","ने","क्या","एक","हाँ","जी","कि","या"],
  stemStrip: [],
  npiTokens: ["ज़रा भी","एक भी","बिल्कुल भी","कतई","हरगिज़","रत्ती भर","अभी तक","कभी भी"],
  negationMarkers: /(^|[^\p{L}])(नहीं|न|ना|मत)([^\p{L}]|$)/iu,
  negationWords: ["नहीं","न","ना","मत"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "register": "Use आप and the polite -इए verb forms by default; use तुम only when the target chunk is explicitly informal.",
    "gender": "Use masculine first-person agreement (रहा/सकता) consistently so one thought gives one prompt.",
    "word_order": "Write natural SOV Hindi; never mirror the target word order.",
    "experiencer": "Keep idiomatic dative constructions (मुझे चाहिए, मुझे लगता है) rather than literal subject-verb renderings.",
    "yes_no_questions": "Always start a yes/no question with क्या so it is unambiguous as a prompt.",
    "no_hinglish": "Avoid English loanwords unless they are the everyday Hindi word (टॉयलेट, बस, फ़ोन).",
    "nukta": "Spell with nukta consistently (ज़रा, ख़्याल).",
    "one_to_one": "Each target chunk gets exactly one fixed Hindi gloss, reused verbatim every time.",
    "particles": "Gloss target tags with Hindi tags (है ना?, अच्छा?), not with explanations.",
    "numbers": "Write numbers as Hindi words, not digits."
  },
  hazards: {"understanding":[["topic_vs_subject",4],["object_particle",3],["possession_existential",3],["adjectives_are_verbs",4],["an_vs_mot",3],["speech_levels",3],["counters",3],["two_number_systems",3],["ending_nuance",2],["eseo_vs_e",3]],"pronunciation":[["three_way_stops",5],["ss_vs_s",4],["lenis_voicing",3],["eu_vowel",4],["eo_vowel",3],["unreleased_finals",3],["nasal_assimilation",3],["liaison",2],["s_before_i",2],["ui_diphthong",2],["rounded_glides",2],["flat_prosody",2]]},
};
