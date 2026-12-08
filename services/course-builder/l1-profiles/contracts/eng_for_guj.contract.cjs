// eng_for_guj.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_guj.json
// (pair ac587f6d742a, known 8b533724ca78) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_guj",
  known_lang: "guj",
  ratified: null,
  profile_version: "ac587f6d742a",
  known_profile_version: "8b533724ca78",
  script: "other",
  freeGlue: ["છે","છું","છો","હતું","અને","પણ","કે","તો","જ","ને","નો","ની","નું","ના","માં","થી","પર","માટે","સાથે","આ","એ","હું","તમે","મને","તમને","મારે","શું","હા"],
  stemStrip: [],
  npiTokens: ["કશું","જરાય","ક્યારેય","હજી સુધી","કોઈ પણ"],
  negationMarkers: /(^|[^\p{L}])(નથી|નહીં|નહિ|ના|ન|નહોતું)([^\p{L}]|$)/iu,
  negationWords: ["નથી","નહીં","નહિ","ના","ન","નહોતું"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "one_form_one_gloss": "Each target chunk always gets exactly one fixed Gujarati gloss; never vary the wording between prompts",
    "polite_tame": "Address the listener with તમે and plural verb forms by default; use તું only when the target form is explicitly informal",
    "dative_experiencer": "Gloss feel/know/like/want chunks with the natural dative form (મને ગમે છે, મારે જોઈએ છે) rather than forcing a nominative subject",
    "natural_sov": "Write glosses in natural Gujarati SOV order; never mirror the target's word order",
    "gender_default": "Where Gujarati past or participle forms mark gender, pick one form and keep it consistent for each chunk",
    "softener_mapping": "Add ને or જરા only when the target chunk itself carries a softener or politeness marker",
    "no_reduplication_unless_target": "Use ધીમે ધીમે or થોડું થોડું only if that exact gloss is fixed for the target form",
    "loanwords_ok": "Use everyday English loans Gujarati speakers really say (ટોઇલેટ, ઓકે, મિનિટ) when they are the natural first thought",
    "tags_explicit": "Gloss target question tags as ને? or બરાબર ને? consistently, and don't add tags the target lacks",
    "want_vs_must": "Disambiguate the મારે ... છે construction: use જોઈએ છે / ઇચ્છા છે for want and જ પડશે / પડે છે for must"
  },
  hazards: {"understanding":[["do_support_questions",5],["svo_order",4],["prepositions_before",4],["articles",4],["nominative_experiencer",4],["have_possession",3],["there_is_existential",3],["dummy_it",3],["negative_question_answers",3],["progressive_vs_simple",3],["you_no_politeness",2]],"pronunciation":[["v_w_merger",4],["th_sounds",4],["z_to_j",3],["s_cluster_epenthesis",4],["final_clusters",3],["ae_e_merger",3],["schwa_reduction",3],["word_stress",3],["sh_s_confusion",2],["long_short_i",2],["diphthongs",2]]},
};
