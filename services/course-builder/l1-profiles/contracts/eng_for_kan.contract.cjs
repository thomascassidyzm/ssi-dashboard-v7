// eng_for_kan.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_kan.json
// (pair df73712bd198, known 8a1a827f817e) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_kan",
  known_lang: "kan",
  ratified: null,
  profile_version: "df73712bd198",
  known_profile_version: "8a1a827f817e",
  script: "other",
  freeGlue: ["ನಾನು","ನೀನು","ನೀವು","ಅವನು","ಅವಳು","ಅವರು","ನಾವು","ಅದು","ಇದು","ಈ","ಆ","ಮತ್ತು","ಮತ್ತೆ","ಆದ್ರೆ","ಅಥವಾ","ಅಂತ","ಇಲ್ಲಿ","ಅಲ್ಲಿ","ಏನು","ಎಲ್ಲಿ","ಯಾಕೆ","ಯಾರು","ಹೇಗೆ","ಯಾವಾಗ","ಎಷ್ಟು","ಯಾವುದು","ಹೌದು","ಸರಿ","ಸ್ವಲ್ಪ","ತುಂಬಾ","ಈಗ","ಆಮೇಲೆ"],
  stemStrip: [],
  npiTokens: ["ಏನೂ","ಯಾರೂ","ಎಲ್ಲೂ","ಯಾವತ್ತೂ","ಯಾವುದೂ","ಒಂದ್ಸಲನೂ","ಸ್ವಲ್ಪನೂ","ಏನೇನೂ","ಇನ್ನೂ (in 'not yet' sense)"],
  negationMarkers: /(^|[^\p{L}])(ಇಲ್ಲ|ಅಲ್ಲ|ಬೇಡ|ಬಾರದು|-ಅಲ್ಲ \(ಮಾಡಲ್ಲ, ಆಗಲ್ಲ\)|-ಲಿಲ್ಲ \(ಮಾಡ್ಲಿಲ್ಲ\)|ಬೇಕಿಲ್ಲ|ಗೊತ್ತಿಲ್ಲ)([^\p{L}]|$)/iu,
  negationWords: ["ಇಲ್ಲ","ಅಲ್ಲ","ಬೇಡ","ಬಾರದು","-ಅಲ್ಲ (ಮಾಡಲ್ಲ, ಆಗಲ್ಲ)","-ಲಿಲ್ಲ (ಮಾಡ್ಲಿಲ್ಲ)","ಬೇಕಿಲ್ಲ","ಗೊತ್ತಿಲ್ಲ"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "spoken_register": "Gloss in colloquial spoken Kannada (ಮಾಡ್ತೀನಿ, ಇದೀನಿ, ಬರುತ್ತೆ), not written/literary forms (ಮಾಡುತ್ತೇನೆ, ಬರುತ್ತದೆ).",
    "respect_default": "Address the listener with plural-respect ನೀವು and the -ಇ imperative (ಕೊಡಿ, ಹೇಳಿ) unless the target chunk is explicitly informal.",
    "one_form_one_gloss": "Each target chunk always gets the same Kannada gloss; never vary synonyms (e.g. always ಅರ್ಥ ಆಗ್ಲಿಲ್ಲ, never alternating with ಗೊತ್ತಾಗ್ಲಿಲ್ಲ).",
    "sov_order": "Keep natural Kannada SOV order with postpositions; do not mirror target word order in the gloss.",
    "dative_experiencer": "Gloss want/need/know/like/feel with a dative subject (ನನಗೆ ... ಬೇಕು/ಗೊತ್ತು/ಇಷ್ಟ/ಅನ್ಸುತ್ತೆ).",
    "question_clitic": "Gloss yes/no questions with the -ಆ clitic on the verb or predicate (ಇದೆಯಾ?, ಬರ್ತೀರಾ?), with no added question word.",
    "everyday_loans": "Use English loans Kannada speakers actually say (ಬಸ್, ಟಿಕೆಟ್, ಓಕೆ, ಸಾರಿ) rather than purist Sanskritized coinages.",
    "tense_aspect": "Use -ತೀನಿ for target present-habitual/future, -ತಾ ಇದೀನಿ for target progressive, and -ದೆ/-ತು for target past; keep these mappings fixed.",
    "quotative": "Render target reported speech and 'that'-clauses with ಅಂತ (ಬರ್ತೀನಿ ಅಂತ ಹೇಳಿದ), and hearsay with ಅಂತೆ.",
    "person_gender": "Gloss 3rd person with gender/respect-marked forms (ಅವನು/ಅವಳು/ಅವರು) that match the target referent, defaulting to respectful ಅವರು when the target is unmarked."
  },
  hazards: {"understanding":[["svo_order",5],["prepositions",4],["do_support",5],["articles",3],["have_possession",4],["wh_fronting",4],["third_person_s",2],["negative_question_answers",3],["relative_clause_after",3],["present_perfect",3]],"pronunciation":[["v_w_merger",4],["th_sounds",3],["f_sound",3],["z_sound",3],["initial_s_cluster",3],["final_consonants",3],["schwa_stress",4],["alveolar_retroflex",2],["ae_vowel",2],["sh_s",2]]},
};
