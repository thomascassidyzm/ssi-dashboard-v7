// eng_for_por.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_por.json
// (pair 150bc29c274c, known 15e3803cf651) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_por",
  known_lang: "por",
  ratified: null,
  profile_version: "150bc29c274c",
  known_profile_version: "15e3803cf651",
  script: "latin",
  freeGlue: ["o","a","os","as","um","uma","de","do","da","dos","das","em","no","na","nos","nas","para","pra","por","com","e","ou","mas","que","se","porque","eu","você","ele","ela","nós","eles","elas","me","te","meu","minha","seu","sua","isso","isto","aquilo","esse","essa","este","esta","aqui","ali","lá","muito","mais","menos","também","já","agora","só","bem","sim","é","está","tem"],
  stemStrip: [],
  npiTokens: ["sequer","nem sequer","nadinha","coisa alguma","de forma alguma","de jeito nenhum","em lugar nenhum","em parte alguma","nem um pouco","ainda (=yet, in 'ainda não')","mais (=anymore, in 'não ... mais')"],
  negationMarkers: /(^|[^\p{L}])(não|nunca|nem|nada|ninguém|nenhum|nenhuma|jamais)([^\p{L}]|$)/iu,
  negationWords: ["não","nunca","nem","nada","ninguém","nenhum","nenhuma","jamais"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "variety": "gloss in one variety consistently (default Brazilian: você, estou aprendendo, banheiro), never mixing with European forms in one course",
    "you_form": "render target 'you' as 'você' (o senhor/a senhora only when the target form is explicitly formal); never alternate with 'tu' for the same target form",
    "null_subject": "drop subject pronouns as natural Portuguese does, except where the target chunk stresses or contrasts the subject ('eu também')",
    "negative_concord": "gloss target negatives with Portuguese double negation ('não ... nada', 'não ... ninguém'), since a single 'nada' after the verb is ungrammatical",
    "one_form_one_gloss": "each target chunk always gets the same Portuguese prompt; pick 'queria' for polite wanting and 'quero' for plain wanting, and never swap them",
    "contractions": "use the written standard contractions (do, na, pelo); avoid 'pra'/'tá' in prompts unless the target chunk is itself colloquial",
    "states_with_estar_com": "gloss target 'be hungry/cold/thirsty' or 'have hunger' uniformly as 'estar com fome/frio/sede'",
    "tags": "render any target question tag as 'né?' for casual registers and 'não é?' for neutral ones, uninflected",
    "diminutives": "use a diminutive in the prompt only when the target chunk carries the same softening; otherwise use the plain noun",
    "gender": "for speaker-gendered forms (obrigado/obrigada, cansado/cansada), give the gloss matching the learner's chosen gender consistently",
    "word_order": "use natural Portuguese order, never calqued target order; questions are marked only by '?', without inversion"
  },
  hazards: {"understanding":[["do_support",5],["there_is_vs_have",4],["false_friends",3],["be_adjective_states",3],["phrasal_verbs",4],["present_perfect",3],["dummy_it_subject",3],["adjective_order",2],["contractions",2],["no_double_negation",2]],"pronunciation":[["th_sounds",4],["epenthetic_vowel",4],["initial_s_cluster",4],["r_vs_h",3],["short_long_vowels",3],["ae_vowel",3],["ed_endings",3],["t_d_palatalization",3],["final_nasal",2],["schwa_word_stress",3],["dark_l",1]]},
};
