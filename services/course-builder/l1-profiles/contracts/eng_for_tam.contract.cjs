// eng_for_tam.contract.cjs — GENERATED from services/course-builder/l1-profiles/eng_for_tam.json
// (pair bb4ac19e200d, known 673f8f2eb99b) by services/course-builder/lib/l1-profile.cjs renderContract.
// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).
// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.
// ratified: null = advisory / warn-only until a human ratifies it.

module.exports = {
  course_code: "eng_for_tam",
  known_lang: "tam",
  ratified: null,
  profile_version: "bb4ac19e200d",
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
  hazards: {"understanding":[["svo_word_order",5],["do_support",5],["articles",4],["prepositions",4],["wh_inversion",4],["embedded_question",3],["negative_question_answer",3],["have_possession",3],["third_person_s",2],["postnominal_relative",3],["present_perfect",2]],"pronunciation":[["v_w_merger",4],["initial_s_cluster",4],["final_consonants",3],["f_sound",3],["z_sound",3],["initial_voicing",3],["stress_schwa",3],["th_sounds",2],["alveolar_retroflex",2],["initial_vowel_glide",2],["ae_vowel",2]]},
};
