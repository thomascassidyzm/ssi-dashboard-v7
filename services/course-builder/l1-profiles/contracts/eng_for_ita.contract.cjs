// eng_for_ita.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_ita.json
// (pair 0a22a01c9d70, known b8e2f9678395) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_ita",
  known_lang: "ita",
  ratified: null,
  profile_version: "0a22a01c9d70",
  known_profile_version: "b8e2f9678395",
  script: "latin",
  freeGlue: ["il","lo","la","l'","i","gli","le","un","uno","una","un'","di","a","da","in","con","su","per","tra","fra","del","della","al","alla","nel","nella","e","o","ma","che","se","come","è","sono","c'è","ci sono","questo","questa","quello","molto","anche","qui","lì","sì"],
  stemStrip: [],
  npiTokens: ["mica","affatto","granché","alcun","alcuno","alcuna","minimamente","per niente","per nulla","ancora"],
  negationMarkers: /(^|[^\p{L}])(non|no|niente|nulla|nessuno|nessuna|mai|più|né|neanche|nemmeno|neppure|mica|affatto)([^\p{L}]|$)/iu,
  negationWords: ["non","no","niente","nulla","nessuno","nessuna","mai","più","né","neanche","nemmeno","neppure","mica","affatto"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "pro_drop": "Drop the subject pronoun as Italian does; include io/tu/lui only when the target marks contrast or emphasis.",
    "one_form": "Each target form gets one fixed Italian gloss used every time; never vary synonyms.",
    "chunk_not_word": "Gloss fixed target chunks with the natural Italian chunk (e.g. 'I'm hungry' = 'ho fame'), never word-for-word.",
    "register": "Default to tu; use Lei only when the target form is explicitly formal.",
    "articles": "Add the article Italian requires (il conto, la carta) even if the target has none.",
    "gender": "Use the masculine as unmarked when the target gives no gender; keep agreement consistent within a prompt.",
    "negation": "Use preverbal 'non' with negative concord (non ... niente/mai/nessuno) whatever the target's negation pattern.",
    "questions": "Keep declarative word order with '?'; never add auxiliaries or particles to mirror the target.",
    "past": "Gloss completed past events with the passato prossimo, not the passato remoto.",
    "polite_request": "Gloss polite wanting or ordering as 'vorrei', and permission as 'posso...?'.",
    "elision": "Use standard elisions and contractions (c'è, dov'è, l'acqua, anch'io, del, al).",
    "experiencer": "Gloss liking/needing with Italian dative verbs (mi piace, mi serve) whatever the target's structure."
  },
  hazards: {"understanding":[["do_support",5],["present_perfect",4],["false_friends",3],["contractions",4],["phrasal_verbs",4],["third_person_s",2],["obligatory_subject",3],["progressive_future",3],["how_long_since",3],["weak_forms_listening",4]],"pronunciation":[["th_sounds",4],["h_initial",3],["short_long_i",3],["ae_vs_uh",3],["schwa_weak",4],["final_consonants",4],["final_clusters",4],["ed_endings",3],["spelling_sound",4],["word_stress",3],["english_r",2]]},
};
