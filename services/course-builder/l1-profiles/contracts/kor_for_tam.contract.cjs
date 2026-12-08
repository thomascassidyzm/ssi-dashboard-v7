// kor_for_tam.contract.cjs — GENERATED from services/course-builder/l1-profiles/kor_for_tam.json
// (pair 60c39c573393, known 673f8f2eb99b) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "kor_for_tam",
  known_lang: "tam",
  ratified: null,
  profile_version: "60c39c573393",
  known_profile_version: "673f8f2eb99b",
  script: "other",
  freeGlue: ["நான்","நீங்க","அவர்","அது","இது","என்","எனக்கு","உங்களுக்கு","ஒரு","-உம்","-ஆ","-ஏ","-தான்","ஆனா","அப்புறம்","இங்க","அங்க","கொஞ்சம்","ரொம்ப","கூட","மேல","-க்கு","-ல"],
  stemStrip: [],
  npiTokens: ["எதுவும்","ஒண்ணும்","யாரும்","எங்கேயும்","எப்பவும்","இன்னும்","ஒருபோதும்","கொஞ்சம் கூட"],
  negationMarkers: /(^|[^\p{L}])(இல்லை|இல்ல|-ல|வேண்டாம்|-ஆது|மாட்டேன்|மாட்டாங்க|கூடாது|முடியாது|தெரியாது)([^\p{L}]|$)/iu,
  negationWords: ["இல்லை","இல்ல","-ல","வேண்டாம்","-ஆது","மாட்டேன்","மாட்டாங்க","கூடாது","முடியாது","தெரியாது"],
  glossSynonyms: {},
  glossUnits: [],
  constructions: [],
  clusterRounds: {},
  clusterSeeds: {},
  glossRules: {
    "spoken_register": "Gloss in everyday spoken Tamil (புரியல, எங்க, இருக்கு), not literary Tamil (புரியவில்லை, எங்கே).",
    "polite_default": "Address 'you' as நீங்க and use -ங்க verb endings unless the target chunk is clearly familiar.",
    "one_gloss_one_form": "Each target chunk always gets the same Tamil gloss; never use two Tamil wordings for one target form, or one wording for two forms.",
    "verb_final": "Keep natural Tamil SOV order in the gloss even when the target order differs; never copy target word order into Tamil.",
    "dative_experiencer": "Gloss want, like, know, feel and hunger with the dative frame (எனக்கு வேணும், எனக்குப் பிடிக்கும், எனக்குத் தெரியும்).",
    "particles_for_tags": "Render target question tags with இல்லையா? or -ஆ, emphasis with -தான் or -ஏ, and 'too' with -உம்.",
    "pronoun_drop": "Drop the subject pronoun in the gloss when the Tamil verb ending already shows it, unless the target stresses the pronoun.",
    "no_english_mixing": "Avoid English loan words in glosses (except fixed items like டாய்லெட், காபி) so the prompt stays clearly Tamil."
  },
  hazards: {"understanding":[["topic_vs_subject",4],["honorific_si",3],["speech_levels",3],["an_vs_mot",3],["two_copulas",4],["locative_e_eseo",3],["two_number_systems",4],["counters",2],["benefactive_juda",2],["dropped_subject",2]],"pronunciation":[["tense_consonants",5],["aspirated_vs_plain",4],["eo_vs_o",3],["eu_and_ui",3],["unreleased_finals",3],["nasal_assimilation",3],["resyllabification",2],["liquid_r_l",2],["no_vowel_length",1],["s_before_i",2]]},
};
