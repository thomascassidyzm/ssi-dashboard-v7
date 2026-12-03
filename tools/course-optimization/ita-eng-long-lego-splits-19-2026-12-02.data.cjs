'use strict';
// cs #899 — ita_for_eng 19 missed long LEGOs: split/keep PLAN, nothing applied. Kai reviews per LEGO; an apply job turns yeses into Popty edit-batch ops (dry run first, re-read live).
module.exports = {
 "_about": "cs #899 plan for ita_for_eng: the 19 long LEGOs the nightly scan missed (letter count), minus S0237L01 (ruled exception). PLAN ONLY, nothing applied, 0 chars. Baskets read live from Popty :3470 on 2026-12-02 ~12:50Z; course-wide context from QA copy ssi_copy_20261202t033000z (predates today's applies). Re-read live before applying. Doc for Kai: published by cs #899.",
 "course": "ita_for_eng",
 "chars_estimate_recommended": 2640,
 "chars_optional": 190,
 "legos": {
  "S0091L02": {
   "action": "split-reuse",
   "syllables": 9,
   "halves": [
    {
     "order": 1,
     "known": "enough",
     "target": "abbastanza",
     "is_new": true,
     "intro": "The Italian for: 'enough', as in — 'quickly enough', is:"
    },
    {
     "order": 2,
     "known": "quickly",
     "target": "velocemente",
     "reuse": "S0020L03"
    }
   ],
   "rows": "all stay under 'enough'",
   "optional_new_rows": [
    {
     "target": "non ho abbastanza tempo",
     "known": "I haven't got enough time"
    },
    {
     "target": "non è abbastanza",
     "known": "it isn't enough"
    }
   ],
   "live_basket": [
    {
     "phrase_id": "ita_for_eng:S0091L02B01",
     "role": "build",
     "known": "quickly enough",
     "target": "abbastanza velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02B03",
     "role": "build",
     "known": "to think quickly enough",
     "target": "pensare abbastanza velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02B04",
     "role": "build",
     "known": "it's difficult to think quickly enough",
     "target": "è difficile pensare abbastanza velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U01",
     "role": "use",
     "known": "I don't think I can speak quickly enough yet",
     "target": "non penso di poter parlare abbastanza velocemente ancora"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U02",
     "role": "use",
     "known": "can you write quickly enough to finish?",
     "target": "puoi scrivere abbastanza velocemente per finire?"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U03",
     "role": "use",
     "known": "I can't understand quickly enough when they speak",
     "target": "non riesco a capire abbastanza velocemente quando parlano"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U04",
     "role": "use",
     "known": "I'm trying to read quickly enough",
     "target": "sto provando a leggere abbastanza velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U05",
     "role": "use",
     "known": "it's not easy to do this quickly enough",
     "target": "non è facile fare questo abbastanza velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U06",
     "role": "use",
     "known": "I want to learn to speak quickly enough",
     "target": "voglio imparare a parlare abbastanza velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U07",
     "role": "use",
     "known": "can you do it quickly enough?",
     "target": "puoi fare questo abbastanza velocemente?"
    },
    {
     "phrase_id": "ita_for_eng:S0091L02U08",
     "role": "use",
     "known": "I can't think quickly enough about this",
     "target": "non riesco a pensare abbastanza velocemente a questo"
    }
   ]
  },
  "S0614L01": {
   "action": "split-reuse",
   "syllables": 10,
   "halves": [
    {
     "order": 1,
     "known": "where",
     "target": "dove",
     "reuse": "S0070L02"
    },
    {
     "order": 2,
     "known": "your family live",
     "target": "vive la tua famiglia",
     "is_new": true
    }
   ],
   "rows": "all stay under 'your family live'",
   "live_basket": [
    {
     "phrase_id": "ita_for_eng:S0614L01C01",
     "role": "component",
     "known": "where",
     "target": "dove"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01C02",
     "role": "component",
     "known": "your family live",
     "target": "vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01B01",
     "role": "build",
     "known": "where your family live",
     "target": "dove vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01B02",
     "role": "build",
     "known": "near where your family live",
     "target": "vicino a dove vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01B03",
     "role": "build",
     "known": "it's near where your family live",
     "target": "è vicino a dove vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01U01",
     "role": "use",
     "known": "I think it's near where your family live",
     "target": "penso che sia vicino a dove vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01U02",
     "role": "use",
     "known": "where does your family live?",
     "target": "dove vive la tua famiglia?"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01U03",
     "role": "use",
     "known": "I want to know where your family live",
     "target": "voglio sapere dove vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01U04",
     "role": "use",
     "known": "I don't know where your family live",
     "target": "non so dove vive la tua famiglia"
    },
    {
     "phrase_id": "ita_for_eng:S0614L01U05",
     "role": "use",
     "known": "can you tell me where your family live?",
     "target": "puoi dirmi dove vive la tua famiglia?"
    }
   ]
  },
  "S0343L02": {
   "action": "split-new",
   "syllables": 11,
   "halves": [
    {
     "order": 1,
     "known": "the economy",
     "target": "l'economia",
     "is_new": true,
     "new_rows": [
      {
       "target": "l'economia è importante",
       "known": "the economy is important"
      },
      {
       "target": "l'economia sta cambiando",
       "known": "the economy is changing"
      },
      {
       "target": "voglio capire l'economia",
       "known": "I want to understand the economy"
      },
      {
       "target": "è difficile capire l'economia",
       "known": "it's difficult to understand the economy"
      },
      {
       "target": "dobbiamo migliorare l'economia",
       "known": "we need to improve the economy"
      },
      {
       "target": "penso che l'economia stia cambiando",
       "known": "I think that the economy is changing"
      },
      {
       "target": "non è facile cambiare l'economia",
       "known": "it isn't easy to change the economy"
      }
     ]
    },
    {
     "order": 2,
     "known": "worried about",
     "target": "preoccupata per",
     "is_new": true
    }
   ],
   "rows": "all non-component rows -> 'worried about'; component tiles re-cut",
   "live_basket": [
    {
     "phrase_id": "ita_for_eng:S0343L02C04",
     "role": "component",
     "known": "worried",
     "target": "preoccupata"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02C03",
     "role": "component",
     "known": "about",
     "target": "per"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02C01",
     "role": "component",
     "known": "the",
     "target": "l'"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02C02",
     "role": "component",
     "known": "economy",
     "target": "economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02B01",
     "role": "build",
     "known": "worried about the economy",
     "target": "preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02B02",
     "role": "build",
     "known": "she's worried about the economy",
     "target": "è preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U01",
     "role": "use",
     "known": "she said she's worried about the economy",
     "target": "ha detto che è preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U02",
     "role": "use",
     "known": "do you think she's worried about the economy?",
     "target": "pensi che sia preoccupata per l'economia?"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U03",
     "role": "use",
     "known": "I'm sure she's worried about the economy",
     "target": "sono sicuro che è preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U04",
     "role": "use",
     "known": "that student who said something is worried about the economy",
     "target": "quella studentessa che ha detto qualcosa è preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U05",
     "role": "use",
     "known": "my mother is worried about the economy",
     "target": "mia madre è preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U06",
     "role": "use",
     "known": "she can't build a new life because she's worried about the economy",
     "target": "non può costruire una nuova vita perché è preoccupata per l'economia"
    },
    {
     "phrase_id": "ita_for_eng:S0343L02U07",
     "role": "use",
     "known": "who said that she's worried about the economy",
     "target": "che ha detto che è preoccupata per l'economia"
    }
   ]
  },
  "S0454L02": {
   "action": "split-new",
   "syllables": 9,
   "halves": [
    {
     "order": 1,
     "known": "at about six",
     "target": "verso le sei",
     "is_new": true,
     "new_rows": [
      {
       "target": "posso venire verso le sei",
       "known": "I can come at about six"
      },
      {
       "target": "voglio tornare verso le sei",
       "known": "I want to come back at about six"
      },
      {
       "target": "vuole tornare verso le sei",
       "known": "he wants to come back at about six"
      },
      {
       "target": "devo finire verso le sei",
       "known": "I need to finish at about six"
      },
      {
       "target": "puoi venire verso le sei?",
       "known": "can you come at about six?"
      },
      {
       "target": "penso di poter venire verso le sei",
       "known": "I think I can come at about six"
      },
      {
       "target": "ha detto che vuole partire verso le sei",
       "known": "she said she wants to leave at about six"
      }
     ]
    },
    {
     "order": 2,
     "known": "they came round",
     "target": "sono venuti",
     "is_new": true
    }
   ],
   "rows": "all non-component rows -> 'they came round'",
   "knock_on": "S0516L03 they came|sono venuti later shares the target; stays new",
   "live_basket": [
    {
     "phrase_id": "ita_for_eng:S0454L02C01",
     "role": "component",
     "known": "came",
     "target": "sono venuti"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02C02",
     "role": "component",
     "known": "towards",
     "target": "verso"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02C03",
     "role": "component",
     "known": "the six",
     "target": "le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02B01",
     "role": "build",
     "known": "they came round at about six",
     "target": "sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02B02",
     "role": "build",
     "known": "she said they came round at about six",
     "target": "ha detto che sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02B03",
     "role": "build",
     "known": "I asked if they came round at about six",
     "target": "ho chiesto se sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02U01",
     "role": "use",
     "known": "our friends came round at about six o'clock",
     "target": "i nostri amici sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02U02",
     "role": "use",
     "known": "they didn't say if they came round at about six",
     "target": "non hanno detto se sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02U03",
     "role": "use",
     "known": "she asked if they came round at about six",
     "target": "ha chiesto se sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02U04",
     "role": "use",
     "known": "I'm sure they came round at about six",
     "target": "sono sicuro che sono venuti verso le sei"
    },
    {
     "phrase_id": "ita_for_eng:S0454L02U05",
     "role": "use",
     "known": "I didn't know when they came round at about six",
     "target": "non sapevo quando sono venuti verso le sei"
    }
   ]
  },
  "S0605L01": {
   "action": "split-new",
   "syllables": 10,
   "halves": [
    {
     "order": 1,
     "known": "help",
     "target": "aiuto",
     "is_new": true,
     "new_rows": [
      {
       "target": "senza aiuto",
       "known": "without help"
      },
      {
       "target": "ho bisogno di aiuto",
       "known": "I need help"
      },
      {
       "target": "non ho bisogno di aiuto",
       "known": "I don't need help"
      },
      {
       "target": "non aveva bisogno di aiuto",
       "known": "he didn't need help"
      },
      {
       "target": "è difficile finire senza aiuto",
       "known": "it's difficult to finish without help"
      },
      {
       "target": "ho bisogno di aiuto per finire questo",
       "known": "I need help to finish this"
      },
      {
       "target": "non ha bisogno di aiuto adesso",
       "known": "he doesn't need help now"
      }
     ]
    },
    {
     "order": 2,
     "known": "we needed",
     "target": "avevamo bisogno di",
     "is_new": true
    }
   ],
   "rows": "non-component rows -> 'we needed' except ita_for_eng:S0605L01U07 -> 'help' (davvero breaks containment)",
   "live_basket": [
    {
     "phrase_id": "ita_for_eng:S0605L01C01",
     "role": "component",
     "known": "we needed",
     "target": "avevamo bisogno"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01C02",
     "role": "component",
     "known": "help",
     "target": "di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01B01",
     "role": "build",
     "known": "we needed help",
     "target": "avevamo bisogno di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01B02",
     "role": "build",
     "known": "we needed someone's help",
     "target": "avevamo bisogno di aiuto da qualcuno"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01B03",
     "role": "build",
     "known": "we needed some help",
     "target": "avevamo bisogno di un po' di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U01",
     "role": "use",
     "known": "we needed help at the time",
     "target": "avevamo bisogno di aiuto in quel periodo"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U02",
     "role": "use",
     "known": "we needed help to finish",
     "target": "avevamo bisogno di aiuto per finire"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U03",
     "role": "use",
     "known": "that's why we needed help",
     "target": "è per questo che avevamo bisogno di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U04",
     "role": "use",
     "known": "she saw that we needed help",
     "target": "ha visto che avevamo bisogno di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U05",
     "role": "use",
     "known": "we told them we needed help",
     "target": "gli abbiamo detto che avevamo bisogno di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U06",
     "role": "use",
     "known": "because we needed help",
     "target": "perché avevamo bisogno di aiuto"
    },
    {
     "phrase_id": "ita_for_eng:S0605L01U07",
     "role": "use",
     "known": "we really needed help",
     "target": "avevamo davvero bisogno di aiuto"
    }
   ]
  },
  "S0115L02": {
   "action": "re-cut",
   "syllables": 9,
   "change": [
    {
     "lego": "S0115L01",
     "known": "as if I were ready to",
     "target": "come se fossi pronto a"
    },
    {
     "lego": "S0115L02",
     "known": "to have a conversation",
     "target": "fare una conversazione"
    }
   ],
   "row_rewrites": [
    {
     "phrase_id": "ita_for_eng:S0115L01B01",
     "known": "as if I were ready to",
     "target": "come se fossi pronto a"
    },
    {
     "phrase_id": "ita_for_eng:S0115L01B03",
     "known": "I feel as if I were ready to try",
     "target": "mi sento come se fossi pronto a provare"
    },
    {
     "phrase_id": "ita_for_eng:S0115L01U11",
     "known": "I don't feel as if I were ready to speak now",
     "target": "non mi sento come se fossi pronto a parlare adesso"
    },
    {
     "phrase_id": "ita_for_eng:S0115L02B01",
     "known": "to have a conversation",
     "target": "fare una conversazione"
    }
   ],
   "live_basket": {
    "S0115L01": [
     {
      "phrase_id": "ita_for_eng:S0115L01B01",
      "role": "build",
      "known": "as if I were ready",
      "target": "come se fossi pronto"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01B03",
      "role": "build",
      "known": "I feel as if I were ready",
      "target": "mi sento come se fossi pronto"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01B04",
      "role": "build",
      "known": "as if I were ready to speak",
      "target": "come se fossi pronto a parlare"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01U02",
      "role": "use",
      "known": "I feel as if I were ready to do it",
      "target": "mi sento come se fossi pronto a farlo"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01U07",
      "role": "use",
      "known": "I feel as if I were ready to learn more",
      "target": "mi sento come se fossi pronto a imparare più"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01U09",
      "role": "use",
      "known": "I feel as if I were ready to speak Italian better",
      "target": "mi sento come se fossi pronto a parlare italiano meglio"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01U10",
      "role": "use",
      "known": "I feel as if I were ready to speak",
      "target": "mi sento come se fossi pronto a parlare"
     },
     {
      "phrase_id": "ita_for_eng:S0115L01U11",
      "role": "use",
      "known": "I don't feel as if I were ready now",
      "target": "non mi sento come se fossi pronto adesso"
     }
    ],
    "S0115L02": [
     {
      "phrase_id": "ita_for_eng:S0115L02B01",
      "role": "build",
      "known": "to have a conversation",
      "target": "a fare una conversazione"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02B03",
      "role": "build",
      "known": "as if I were ready to have a conversation",
      "target": "come se fossi pronto a fare una conversazione"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02B04",
      "role": "build",
      "known": "as if I weren't ready to have a conversation",
      "target": "come se non fossi pronto a fare una conversazione"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02U07",
      "role": "use",
      "known": "I feel as if I were ready to have a conversation now",
      "target": "mi sento come se fossi pronto a fare una conversazione adesso"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02U08",
      "role": "use",
      "known": "I don't feel as if I were ready to have a conversation",
      "target": "non mi sento come se fossi pronto a fare una conversazione"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02U09",
      "role": "use",
      "known": "I want to try to have a conversation now",
      "target": "voglio provare a fare una conversazione adesso"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02U10",
      "role": "use",
      "known": "I would like to start having a conversation",
      "target": "mi piacerebbe cominciare a fare una conversazione"
     },
     {
      "phrase_id": "ita_for_eng:S0115L02U11",
      "role": "use",
      "known": "I don't feel as if I'm ready to have a conversation",
      "target": "non mi sento come se fossi pronto a fare una conversazione"
     }
    ]
   }
  },
  "S0451_seed": {
   "action": "seed-fix",
   "seed": 451,
   "target_from": "hanno detto che cosa volevano fare",
   "target_to": "hanno detto quello che volevano fare",
   "why": "L26: LEGO and all rows say quello che"
  },
  "S0209L03_row_fixes": {
   "action": "row-fix (any decision)",
   "rows": [
    "ita_for_eng:S0209L03B03 known/target mismatch",
    "ita_for_eng:S0209L03B04 known/target mismatch",
    "ita_for_eng:S0209L03U05 wrong person: incontrandoci"
   ]
  }
 },
 "keep": {
  "S0080L01": "ZUT both cuts; #733 ruling",
  "S0110L03": "ZUT vs S0219L02 rilassarsi + K40 agreement",
  "S0201L03": "bare 'what' ZUT; K33",
  "S0347L01": "bare 'what' ZUT",
  "S0508L02": "K40 impersonal si; vs S0100L02",
  "S0544L02": "'it would be' -> sarebbe elsewhere (ZUT); K33/K40",
  "S0209L03": "close: 'meeting' noun sense (riunione) + K40 si",
  "S0237L02": "close: del fused; K40/ZUT",
  "S0451L01": "close: parts all taught; option B to do|fare",
  "S0475L03": "close: both halves already LEGOs; split darkens basket (P25)"
 },
 "none": {
  "S0348L01": "not-new repeat of S0201L03",
  "S0609L02": "not-new, built from S0608L01+S0608L03"
 },
 "already_ruled": {
  "S0237L01": "L3-X exception (Kai 2 Dec)"
 }
};
