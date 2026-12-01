'use strict';
// cs #459 — ita_for_eng scan family 5 (LEGOs over the 8-syllable cap, canon L3): split PLAN, nothing applied.
// Kai reviews per LEGO (published doc); a later apply job turns his yeses into Popty edits (edit-batch, dry run first).
// Keyed by LEGO id. status 'plan' = split proposed; 'hold' = no split passes the rails (reason + options).
// halves[].order: 'first' is introduced first. row_moves: existing rows by phrase id -> the half they go under (each contains it whole, P17).
// Re-read every basket live before applying: #455·AN / #458·AN work on the same course. chars = intro + 2x new LEGO target + per new row (known + 2x target).
module.exports = {
 "_about": "cs #459 family-5 plan for ita_for_eng: long-LEGO splits. PLAN ONLY, nothing applied. Kai reviews per LEGO; an apply job turns his yeses into Popty edits. Rows read live from Popty GET /api/production/ita_for_eng/lego/:id/basket on 2026-12-01; course context from the 2026-11-30 nightly QA copy dump. chars = intro + 2x new LEGO target + per new row (known + 2x target).",
 "course": "ita_for_eng",
 "total_chars_estimate": 14365,
 "not_over": [
  {
   "lego_id": "S0072L02",
   "target": "penso che tu stia parlando",
   "scansion": "pen-so-che-tu-stia-par-lan-do = 8",
   "builder": 9
  },
  {
   "lego_id": "S0191L01",
   "target": "no non mi dispiace affatto",
   "scansion": "no-non-mi-di-spia-ce‿af-fat-to = 8",
   "builder": 9
  },
  {
   "lego_id": "S0648L01",
   "target": "quello che ha detto, signora",
   "scansion": "quel-lo-che‿ha-det-to-si-gno-ra = 8",
   "builder": 9
  }
 ],
 "legos": {
  "S0050L03": {
   "lego_id": "S0050L03",
   "seed": 50,
   "seed_known": "I'm not trying to finish as quickly as possible",
   "seed_target": "non sto provando a finire il più velocemente possibile",
   "known": "as quickly as possible",
   "target": "il più velocemente possibile",
   "is_new": true,
   "scansion": "il-più-ve-lo-ce-men-te-pos-si-bi-le = 11",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 9,
   "halves": [
    {
     "order": "first",
     "known": "possible",
     "target": "possibile",
     "is_new": true,
     "syllables": 4,
     "syllables_builder": 3,
     "intro": "The Italian for: 'possible', is:",
     "chars": 50
    },
    {
     "order": "second",
     "known": "as quickly as",
     "target": "il più velocemente",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 6,
     "intro": "The Italian for: 'as quickly as', is:",
     "chars": 73
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0050L03B01",
     "role": "build",
     "known": "as quickly as possible",
     "target": "il più velocemente possibile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03B02",
     "role": "build",
     "known": "to finish as quickly as possible",
     "target": "finire il più velocemente possibile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03U01",
     "role": "use",
     "known": "I want to learn as quickly as possible",
     "target": "voglio imparare il più velocemente possibile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03U02",
     "role": "use",
     "known": "I want to improve as quickly as possible",
     "target": "voglio migliorare il più velocemente possibile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03U03",
     "role": "use",
     "known": "he wants to finish as quickly as possible",
     "target": "vuole finire il più velocemente possibile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03U04",
     "role": "use",
     "known": "I'd like to learn Italian as quickly as possible",
     "target": "mi piacerebbe imparare italiano il più velocemente possibile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03U05",
     "role": "use",
     "known": "I'm not trying to finish as quickly as possible",
     "target": "non sto provando a finire il più velocemente possibile",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0050L03C01",
     "known": "as quickly as",
     "target": "il più velocemente"
    },
    {
     "phrase_id": "ita_for_eng:S0050L03C02",
     "known": "possible",
     "target": "possibile"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "it's possible",
     "target": "è possibile",
     "under": "first",
     "chars": 35
    },
    {
     "role": "build",
     "known": "it isn't possible",
     "target": "non è possibile",
     "under": "first",
     "chars": 47
    },
    {
     "role": "build",
     "known": "if it's possible",
     "target": "se è possibile",
     "under": "first",
     "chars": 44
    },
    {
     "role": "use",
     "known": "I want to know if it's possible",
     "target": "voglio sapere se è possibile",
     "under": "first",
     "chars": 87
    },
    {
     "role": "use",
     "known": "is it possible to speak Italian with you?",
     "target": "è possibile parlare italiano con te?",
     "under": "first",
     "chars": 113
    },
    {
     "role": "use",
     "known": "it isn't possible to finish now",
     "target": "non è possibile finire adesso",
     "under": "first",
     "chars": 89
    },
    {
     "role": "use",
     "known": "I'm not trying to finish today if it isn't possible",
     "target": "non sto provando a finire oggi se non è possibile",
     "under": "first",
     "chars": 149
    },
    {
     "role": "use",
     "known": "it's possible to learn Italian",
     "target": "è possibile imparare italiano",
     "under": "first",
     "chars": 88
    }
   ],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 2 BUILD + 5 USE; the course norm here is 3 BUILD + 5 USE.",
    "BASKET IN FLUX (#455·AN): rows U01, U02 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 775
  },
  "S0073L02": {
   "lego_id": "S0073L02",
   "seed": 73,
   "seed_known": "thank you very much, but I've got more to learn",
   "seed_target": "grazie mille, ma ho ancora di più da imparare",
   "known": "I've got more to learn",
   "target": "ho ancora di più da imparare",
   "is_new": true,
   "scansion": "ho‿an-co-ra-di-più-da‿im-pa-ra-re = 9",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 8,
   "halves": [
    {
     "order": "first",
     "known": "I've got more to",
     "target": "ho ancora di più da",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 6,
     "intro": "The Italian for: 'I've got more to', is:",
     "chars": 78
    },
    {
     "order": "second",
     "known": "to learn",
     "target": "imparare",
     "is_new": false,
     "syllables": 4,
     "syllables_builder": 3,
     "reuse_of": "S0002L02"
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0073L02B01",
     "role": "build",
     "known": "I've got more to learn",
     "target": "ho ancora di più da imparare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0073L02U02",
     "role": "use",
     "known": "thank you very much, but I've got more to learn",
     "target": "grazie mille, ma ho ancora di più da imparare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0073L02U03",
     "role": "use",
     "known": "I've got more to learn today",
     "target": "ho ancora di più da imparare oggi",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0073L02U05",
     "role": "use",
     "known": "I've got more to learn now",
     "target": "ho ancora di più da imparare adesso",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0073L02U06",
     "role": "use",
     "known": "I know that I've got more to learn",
     "target": "so che ho ancora di più da imparare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0073L02U07",
     "role": "use",
     "known": "I'm trying because I've got more to learn",
     "target": "sto provando perché ho ancora di più da imparare",
     "to": "first"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0073L02C01",
     "known": "I've got",
     "target": "ho"
    },
    {
     "phrase_id": "ita_for_eng:S0073L02C02",
     "known": "more to learn",
     "target": "ancora di più da imparare"
    }
   ],
   "new_rows": [],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 1 BUILD + 5 USE; the course norm here is 3 BUILD + 6 USE.",
    "BASKET IN FLUX (#455·AN): rows U03, U05 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 78
  },
  "S0103L01": {
   "lego_id": "S0103L01",
   "seed": 103,
   "seed_known": "we're not trying to hear many more words",
   "seed_target": "non stiamo provando a sentire molte più parole",
   "known": "we're not trying to hear",
   "target": "non stiamo provando a sentire",
   "is_new": true,
   "scansion": "non-stia-mo-pro-van-do‿a-sen-ti-re = 9",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 13,
   "halves": [
    {
     "order": "first",
     "known": "we're not trying to",
     "target": "non stiamo provando a",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 7,
     "intro": "The Italian for: 'we're not trying to', is:",
     "chars": 85
    },
    {
     "order": "second",
     "known": "to hear",
     "target": "sentire",
     "is_new": true,
     "syllables": 3,
     "syllables_builder": 2,
     "intro": "The Italian for: 'to hear', is:",
     "chars": 45
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0103L01B01",
     "role": "build",
     "known": "we're not trying to hear",
     "target": "non stiamo provando a sentire",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01B02",
     "role": "build",
     "known": "we're not trying to hear this",
     "target": "non stiamo provando a sentire questo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01B03",
     "role": "build",
     "known": "we're not trying to hear that",
     "target": "non stiamo provando a sentire quello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01B04",
     "role": "build",
     "known": "we're not trying to hear more",
     "target": "non stiamo provando a sentire di più",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U02",
     "role": "use",
     "known": "we're not trying to hear what you want",
     "target": "non stiamo provando a sentire quello che vuoi",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U03",
     "role": "use",
     "known": "we're not trying to hear that now",
     "target": "non stiamo provando a sentire quello adesso",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U04",
     "role": "use",
     "known": "we're not trying to hear anything",
     "target": "non stiamo provando a sentire niente",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U05",
     "role": "use",
     "known": "we're not trying to hear what I think",
     "target": "non stiamo provando a sentire cosa penso",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U06",
     "role": "use",
     "known": "we're not trying to hear about it",
     "target": "non stiamo provando a sentire di questo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U07",
     "role": "use",
     "known": "we're not trying to hear the answer",
     "target": "non stiamo provando a sentire la risposta",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01U08",
     "role": "use",
     "known": "we're not trying to hear more words",
     "target": "non stiamo provando a sentire più parole",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0103L01C01",
     "known": "we're not trying",
     "target": "non stiamo provando"
    },
    {
     "phrase_id": "ita_for_eng:S0103L01C02",
     "known": "to hear",
     "target": "a sentire"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "we're not trying to speak",
     "target": "non stiamo provando a parlare",
     "under": "first",
     "chars": 83
    },
    {
     "role": "build",
     "known": "we're not trying to learn",
     "target": "non stiamo provando a imparare",
     "under": "first",
     "chars": 85
    },
    {
     "role": "build",
     "known": "we're not trying to finish",
     "target": "non stiamo provando a finire",
     "under": "first",
     "chars": 82
    },
    {
     "role": "use",
     "known": "we're not trying to learn everything today",
     "target": "non stiamo provando a imparare tutto oggi",
     "under": "first",
     "chars": 124
    },
    {
     "role": "use",
     "known": "we're not trying to speak Italian with you now",
     "target": "non stiamo provando a parlare italiano con te adesso",
     "under": "first",
     "chars": 150
    },
    {
     "role": "use",
     "known": "we're not trying to finish as quickly as possible",
     "target": "non stiamo provando a finire il più velocemente possibile",
     "under": "first",
     "chars": 163
    },
    {
     "role": "use",
     "known": "I know we're not trying to finish today",
     "target": "so che non stiamo provando a finire oggi",
     "under": "first",
     "chars": 119
    },
    {
     "role": "use",
     "known": "we're not trying to finish, we want to learn",
     "target": "non stiamo provando a finire, vogliamo imparare",
     "under": "first",
     "chars": 138
    },
    {
     "role": "use",
     "known": "we're not trying to practise speaking now",
     "target": "non stiamo provando a fare pratica parlando adesso",
     "under": "first",
     "chars": 141
    },
    {
     "role": "use",
     "known": "why are we trying to remember everything?",
     "target": "perché stiamo provando a ricordare tutto?",
     "under": "first",
     "chars": 123
    }
   ],
   "flags": [],
   "chars": 1338
  },
  "S0106L03": {
   "lego_id": "S0106L03",
   "seed": 106,
   "seed_known": "we don't need to feel happy, we just need to work hard",
   "seed_target": "non dobbiamo sentirci felici, dobbiamo solo lavorare sodo",
   "known": "we just need to work hard",
   "target": "dobbiamo solo lavorare sodo",
   "is_new": true,
   "scansion": "dob-bia-mo-so-lo-la-vo-ra-re-so-do = 11",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "halves": [
    {
     "order": "first",
     "known": "we just need to",
     "target": "dobbiamo solo",
     "is_new": true,
     "syllables": 5,
     "syllables_builder": 4,
     "intro": "The Italian for: 'we just need to', is:",
     "chars": 65
    },
    {
     "order": "second",
     "known": "to work hard",
     "target": "lavorare sodo",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 4,
     "intro": "The Italian for: 'to work hard', is:",
     "chars": 62
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0106L03B01",
     "role": "build",
     "known": "we just need to work hard",
     "target": "dobbiamo solo lavorare sodo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03B04",
     "role": "build",
     "known": "we just need to work hard today",
     "target": "dobbiamo solo lavorare sodo oggi",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U01",
     "role": "use",
     "known": "we just need to work hard to learn",
     "target": "dobbiamo solo lavorare sodo per imparare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U03",
     "role": "use",
     "known": "that is why we just need to work hard",
     "target": "ecco perché dobbiamo solo lavorare sodo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U04",
     "role": "use",
     "known": "we don't need to feel happy we just need to work hard",
     "target": "non dobbiamo sentirci felici dobbiamo solo lavorare sodo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U05",
     "role": "use",
     "known": "we just need to work hard and learn",
     "target": "dobbiamo solo lavorare sodo e imparare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U06",
     "role": "use",
     "known": "we just need to work hard now",
     "target": "dobbiamo solo lavorare sodo adesso",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U07",
     "role": "use",
     "known": "we just need to work hard to understand",
     "target": "dobbiamo solo lavorare sodo per capire",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03U08",
     "role": "use",
     "known": "we just need to work hard to change",
     "target": "dobbiamo solo lavorare sodo per cambiare",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0106L03C01",
     "known": "we just need",
     "target": "dobbiamo solo"
    },
    {
     "phrase_id": "ita_for_eng:S0106L03C02",
     "known": "to work hard",
     "target": "lavorare sodo"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "we just need to speak",
     "target": "dobbiamo solo parlare",
     "under": "first",
     "chars": 63
    },
    {
     "role": "build",
     "known": "we just need to learn",
     "target": "dobbiamo solo imparare",
     "under": "first",
     "chars": 65
    },
    {
     "role": "build",
     "known": "we just need to try",
     "target": "dobbiamo solo provare",
     "under": "first",
     "chars": 61
    },
    {
     "role": "use",
     "known": "we just need to practise speaking more",
     "target": "dobbiamo solo fare pratica parlando di più",
     "under": "first",
     "chars": 122
    },
    {
     "role": "use",
     "known": "we just need to finish this today",
     "target": "dobbiamo solo finire questo oggi",
     "under": "first",
     "chars": 97
    },
    {
     "role": "use",
     "known": "we just need to try again tomorrow",
     "target": "dobbiamo solo provare ancora domani",
     "under": "first",
     "chars": 104
    },
    {
     "role": "use",
     "known": "I think we just need to try",
     "target": "penso che dobbiamo solo provare",
     "under": "first",
     "chars": 89
    },
    {
     "role": "use",
     "known": "we don't need to feel happy, we just need to learn",
     "target": "non dobbiamo sentirci felici, dobbiamo solo imparare",
     "under": "first",
     "chars": 154
    },
    {
     "role": "use",
     "known": "we just need to speak Italian with you",
     "target": "dobbiamo solo parlare italiano con te",
     "under": "first",
     "chars": 112
    },
    {
     "role": "use",
     "known": "now we just need to understand",
     "target": "adesso dobbiamo solo capire",
     "under": "first",
     "chars": 84
    }
   ],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 2 BUILD + 7 USE; the course norm here is 3 BUILD + 7 USE.",
    "BASKET IN FLUX (#455·AN): rows U01, U05, U07, U08 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 1078
  },
  "S0127L02": {
   "lego_id": "S0127L02",
   "seed": 127,
   "seed_known": "that isn't why I wanted to see you",
   "seed_target": "non è per questo che volevo vederti",
   "known": "that isn't why I wanted",
   "target": "non è per questo che volevo",
   "is_new": true,
   "scansion": "non-è-per-que-sto-che-vo-le-vo = 9",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 13,
   "halves": [
    {
     "order": "first",
     "known": "that isn't why",
     "target": "non è per questo che",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 7,
     "intro": "The Italian for: 'that isn't why', is:",
     "chars": 78
    },
    {
     "order": "second",
     "known": "I wanted",
     "target": "volevo",
     "is_new": false,
     "syllables": 3,
     "syllables_builder": 2,
     "reuse_of": "S0030L01"
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0127L02B01",
     "role": "build",
     "known": "that isn't why I wanted",
     "target": "non è per questo che volevo",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02B03",
     "role": "build",
     "known": "that isn't why I wanted to do it",
     "target": "non è per questo che volevo farlo",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U01",
     "role": "use",
     "known": "that isn't why I wanted to go",
     "target": "non è per questo che volevo andare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U02",
     "role": "use",
     "known": "that isn't why I wanted to talk",
     "target": "non è per questo che volevo parlare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U03",
     "role": "use",
     "known": "that isn't why I wanted to learn",
     "target": "non è per questo che volevo imparare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U04",
     "role": "use",
     "known": "that isn't why I wanted to do this",
     "target": "non è per questo che volevo fare questo",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U05",
     "role": "use",
     "known": "that isn't why I wanted to say that",
     "target": "non è per questo che volevo dire quello",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U06",
     "role": "use",
     "known": "that isn't why I wanted to stay home",
     "target": "non è per questo che volevo stare a casa",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U07",
     "role": "use",
     "known": "that isn't why I wanted to try again",
     "target": "non è per questo che volevo provare ancora",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U08",
     "role": "use",
     "known": "that isn't why I wanted to see you this evening",
     "target": "non è per questo che volevo vederti stasera",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02U09",
     "role": "use",
     "known": "that isn't why I wanted to see you",
     "target": "non è per questo che volevo vederti",
     "to": "first"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0127L02C01",
     "known": "that isn't why",
     "target": "non è per questo che"
    },
    {
     "phrase_id": "ita_for_eng:S0127L02C02",
     "known": "I wanted",
     "target": "volevo"
    }
   ],
   "new_rows": [],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 2 BUILD + 9 USE; the course norm here is 3 BUILD + 7 USE.",
    "BASKET IN FLUX (#455·AN): rows U01, U02, U03 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 78
  },
  "S0129L01": {
   "lego_id": "S0129L01",
   "seed": 129,
   "seed_known": "I'm so happy that you're speaking so well",
   "seed_target": "sono così felice che tu stia parlando così bene",
   "known": "happy that you're speaking so well",
   "target": "felice che tu stia parlando così bene",
   "is_new": true,
   "scansion": "fe-li-ce-che-tu-stia-par-lan-do-co-sì-be-ne = 13",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 12,
   "halves": [
    {
     "order": "first",
     "known": "happy that you're",
     "target": "felice che tu stia",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 6,
     "intro": "The Italian for: 'happy that you're', is:",
     "chars": 77
    },
    {
     "order": "second",
     "known": "speaking so well",
     "target": "parlando così bene",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 6,
     "intro": "The Italian for: 'speaking so well', is:",
     "chars": 76
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0129L01B01",
     "role": "build",
     "known": "happy that you're speaking so well",
     "target": "felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01B04",
     "role": "build",
     "known": "so happy that you're speaking so well",
     "target": "così felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U01",
     "role": "use",
     "known": "I'm happy that you're speaking so well",
     "target": "sono felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U02",
     "role": "use",
     "known": "I'm so happy that you're speaking so well",
     "target": "sono così felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U03",
     "role": "use",
     "known": "he's happy that you're speaking so well",
     "target": "è felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U04",
     "role": "use",
     "known": "she's happy that you're speaking so well",
     "target": "è felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U05",
     "role": "use",
     "known": "I'm not happy that you're speaking so well",
     "target": "non sono felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U06",
     "role": "use",
     "known": "I'm happy that you're speaking so well today",
     "target": "sono felice che tu stia parlando così bene oggi",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U07",
     "role": "use",
     "known": "he told me he's happy that you're speaking so well",
     "target": "mi ha detto che è felice che tu stia parlando così bene",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01U08",
     "role": "use",
     "known": "I'm so happy that you're speaking so well now",
     "target": "sono così felice che tu stia parlando così bene adesso",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0129L01C01",
     "known": "happy that you're speaking",
     "target": "felice che tu stia parlando"
    },
    {
     "phrase_id": "ita_for_eng:S0129L01C02",
     "known": "so well",
     "target": "così bene"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "happy that you're well",
     "target": "felice che tu stia bene",
     "under": "first",
     "chars": 68
    },
    {
     "role": "build",
     "known": "I'm happy that you're well",
     "target": "sono felice che tu stia bene",
     "under": "first",
     "chars": 82
    },
    {
     "role": "build",
     "known": "happy that you're trying",
     "target": "felice che tu stia provando",
     "under": "first",
     "chars": 78
    },
    {
     "role": "use",
     "known": "I'm so happy that you're well today",
     "target": "sono così felice che tu stia bene oggi",
     "under": "first",
     "chars": 111
    },
    {
     "role": "use",
     "known": "he's happy that you're speaking Italian with me",
     "target": "è felice che tu stia parlando italiano con me",
     "under": "first",
     "chars": 137
    },
    {
     "role": "use",
     "known": "I'm really happy that you're trying",
     "target": "sono molto felice che tu stia provando",
     "under": "first",
     "chars": 111
    },
    {
     "role": "use",
     "known": "she told me she's happy that you're well",
     "target": "mi ha detto che è felice che tu stia bene",
     "under": "first",
     "chars": 122
    },
    {
     "role": "use",
     "known": "I'm not happy that you're trying to finish now",
     "target": "non sono felice che tu stia provando a finire adesso",
     "under": "first",
     "chars": 150
    },
    {
     "role": "use",
     "known": "we're happy that you're learning Italian",
     "target": "siamo felici che tu stia imparando italiano",
     "under": "first",
     "chars": 126
    },
    {
     "role": "use",
     "known": "I know she's happy that you're practising speaking with me",
     "target": "so che è felice che tu stia facendo pratica parlando con me",
     "under": "first",
     "chars": 176
    }
   ],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 2 BUILD + 8 USE; the course norm here is 3 BUILD + 7 USE.",
    "BASKET IN FLUX (#455·AN): rows U01, U03 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 1314
  },
  "S0130L01": {
   "lego_id": "S0130L01",
   "seed": 130,
   "seed_known": "that was a surrpise, because he's my friend",
   "seed_target": "è stata una sorpresa, perché è un mio amico",
   "known": "it was a surprise because",
   "target": "è stata una sorpresa perché",
   "is_new": true,
   "scansion": "è-sta-ta‿u-na-sor-pre-sa-per-ché = 9",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 13,
   "halves": [
    {
     "order": "first",
     "known": "it was a surprise",
     "target": "è stata una sorpresa",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 7,
     "intro": "The Italian for: 'it was a surprise', is:",
     "chars": 81
    },
    {
     "order": "second",
     "known": "because",
     "target": "perché",
     "is_new": true,
     "syllables": 2,
     "syllables_builder": 2,
     "intro": "The Italian for: 'because', is:",
     "chars": 43
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0130L01B01",
     "role": "build",
     "known": "it was a surprise because",
     "target": "è stata una sorpresa perché",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01B03",
     "role": "build",
     "known": "it was a surprise because he",
     "target": "è stata una sorpresa perché è",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01B04",
     "role": "build",
     "known": "it was a surprise because not",
     "target": "è stata una sorpresa perché non",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U01",
     "role": "use",
     "known": "it was a surprise because I didn't think so",
     "target": "è stata una sorpresa perché non lo pensavo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U02",
     "role": "use",
     "known": "it was a surprise because he told me",
     "target": "è stata una sorpresa perché mi ha detto",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U03",
     "role": "use",
     "known": "it was a surprise because he wanted to do it",
     "target": "è stata una sorpresa perché voleva farlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U04",
     "role": "use",
     "known": "it was a surprise because it wasn't easy",
     "target": "è stata una sorpresa perché non era facile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U05",
     "role": "use",
     "known": "it was a surprise because nobody told me anything",
     "target": "è stata una sorpresa perché nessuno mi ha detto niente",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U06",
     "role": "use",
     "known": "it was a surprise because I was thinking about something else",
     "target": "è stata una sorpresa perché stavo pensando ad altro",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U07",
     "role": "use",
     "known": "it was a surprise because I thought it was difficult",
     "target": "è stata una sorpresa perché pensavo che fosse difficile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01U08",
     "role": "use",
     "known": "it was a surprise because I wasn't thinking about it",
     "target": "è stata una sorpresa perché non stavo pensando a questo",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0130L01C01",
     "known": "it was a surprise",
     "target": "è stata una sorpresa"
    },
    {
     "phrase_id": "ita_for_eng:S0130L01C02",
     "known": "because",
     "target": "perché"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "it was a surprise for me",
     "target": "è stata una sorpresa per me",
     "under": "first",
     "chars": 78
    },
    {
     "role": "build",
     "known": "it was a surprise for you",
     "target": "è stata una sorpresa per te",
     "under": "first",
     "chars": 79
    },
    {
     "role": "build",
     "known": "today it was a surprise",
     "target": "oggi è stata una sorpresa",
     "under": "first",
     "chars": 73
    },
    {
     "role": "use",
     "known": "it was a surprise for everyone",
     "target": "è stata una sorpresa per tutti",
     "under": "first",
     "chars": 90
    },
    {
     "role": "use",
     "known": "I know it was a surprise for you",
     "target": "so che è stata una sorpresa per te",
     "under": "first",
     "chars": 100
    },
    {
     "role": "use",
     "known": "it was a surprise to see you",
     "target": "è stata una sorpresa vederti",
     "under": "first",
     "chars": 84
    },
    {
     "role": "use",
     "known": "it wasn't a surprise for me",
     "target": "non è stata una sorpresa per me",
     "under": "first",
     "chars": 89
    },
    {
     "role": "use",
     "known": "he told me it was a surprise",
     "target": "mi ha detto che è stata una sorpresa",
     "under": "first",
     "chars": 100
    },
    {
     "role": "use",
     "known": "it was a surprise to hear that",
     "target": "è stata una sorpresa sentire questo",
     "under": "first",
     "chars": 100
    },
    {
     "role": "use",
     "known": "it was a surprise, but I'm happy",
     "target": "è stata una sorpresa, ma sono felice",
     "under": "first",
     "chars": 104
    }
   ],
   "flags": [
    "RIPPLE: S0421L01 becomes a repeat (see note)."
   ],
   "chars": 1021
  },
  "S0146L02": {
   "lego_id": "S0146L02",
   "seed": 146,
   "seed_known": "nothing seems to be working since we tried to fix it",
   "seed_target": "niente sembra funzionare da quando abbiamo provato a sistemarlo",
   "known": "since we tried to fix it",
   "target": "da quando abbiamo provato a sistemarlo",
   "is_new": true,
   "scansion": "da-quan-do‿ab-bia-mo-pro-va-to‿a-si-ste-mar-lo = 12",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 14,
   "halves": [
    {
     "order": "first",
     "known": "since we tried",
     "target": "da quando abbiamo provato",
     "is_new": true,
     "syllables": 8,
     "syllables_builder": 8,
     "intro": "The Italian for: 'since we tried', is:",
     "chars": 88
    },
    {
     "order": "second",
     "known": "to fix it",
     "target": "a sistemarlo",
     "is_new": true,
     "syllables": 5,
     "syllables_builder": 4,
     "intro": "The Italian for: 'to fix it', is:",
     "chars": 57
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0146L02B01",
     "role": "build",
     "known": "since we tried to fix it",
     "target": "da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02B03",
     "role": "build",
     "known": "since we tried to fix it yesterday",
     "target": "da quando abbiamo provato a sistemarlo ieri",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02B04",
     "role": "build",
     "known": "I think since we tried to fix it",
     "target": "penso da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U01",
     "role": "use",
     "known": "everything since we tried to fix it",
     "target": "tutto da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U02",
     "role": "use",
     "known": "it's difficult since we tried to fix it",
     "target": "è difficile da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U03",
     "role": "use",
     "known": "I've been thinking since we tried to fix it",
     "target": "sto pensando da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U04",
     "role": "use",
     "known": "I'm worried since we tried to fix it",
     "target": "mi preoccupo da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U05",
     "role": "use",
     "known": "everything is worse since we tried to fix it",
     "target": "tutto è peggio da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U06",
     "role": "use",
     "known": "nothing works since we tried to fix it",
     "target": "niente funziona da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U07",
     "role": "use",
     "known": "I don't know what to do since we tried to fix it",
     "target": "non so cosa fare da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U08",
     "role": "use",
     "known": "I'm not happy since we tried to fix it",
     "target": "non sono contento da quando abbiamo provato a sistemarlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02U09",
     "role": "use",
     "known": "nothing seems to be working since we tried to fix it",
     "target": "niente sembra funzionare da quando abbiamo provato a sistemarlo",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0146L02C01",
     "known": "since we tried",
     "target": "da quando abbiamo provato"
    },
    {
     "phrase_id": "ita_for_eng:S0146L02C02",
     "known": "to fix it",
     "target": "a sistemarlo"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "since we tried to learn",
     "target": "da quando abbiamo provato a imparare",
     "under": "first",
     "chars": 95
    },
    {
     "role": "build",
     "known": "since we tried to speak",
     "target": "da quando abbiamo provato a parlare",
     "under": "first",
     "chars": 93
    },
    {
     "role": "build",
     "known": "since we tried to finish",
     "target": "da quando abbiamo provato a finire",
     "under": "first",
     "chars": 92
    },
    {
     "role": "use",
     "known": "I want to learn more since we tried to speak Italian",
     "target": "voglio imparare di più da quando abbiamo provato a parlare italiano",
     "under": "first",
     "chars": 186
    },
    {
     "role": "use",
     "known": "I like it more since we tried to speak with you",
     "target": "mi piace di più da quando abbiamo provato a parlare con te",
     "under": "first",
     "chars": 163
    },
    {
     "role": "use",
     "known": "it's easier since we tried to practise speaking",
     "target": "è più facile da quando abbiamo provato a fare pratica parlando",
     "under": "first",
     "chars": 171
    },
    {
     "role": "use",
     "known": "I feel better since we tried to work hard",
     "target": "mi sento meglio da quando abbiamo provato a lavorare sodo",
     "under": "first",
     "chars": 155
    },
    {
     "role": "use",
     "known": "I've been happy since we tried to learn",
     "target": "sono felice da quando abbiamo provato a imparare",
     "under": "first",
     "chars": 135
    },
    {
     "role": "use",
     "known": "it's been difficult since we tried to finish everything",
     "target": "è difficile da quando abbiamo provato a finire tutto",
     "under": "first",
     "chars": 159
    },
    {
     "role": "use",
     "known": "I understand more since we tried to listen",
     "target": "capisco di più da quando abbiamo provato a sentire",
     "under": "first",
     "chars": 142
    }
   ],
   "flags": [],
   "chars": 1536
  },
  "S0193L01": {
   "lego_id": "S0193L01",
   "seed": 193,
   "seed_known": "I'm sorry but I'm too busy today",
   "seed_target": "mi dispiace, ma oggi sono troppo occupato",
   "known": "I'm sorry but I'm too busy",
   "target": "mi dispiace, ma sono troppo occupato",
   "is_new": true,
   "scansion": "mi-di-spia-ce-ma-so-no-trop-po‿oc-cu-pa-to = 12",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 13,
   "halves": [
    {
     "order": "first",
     "known": "I'm sorry but",
     "target": "mi dispiace, ma",
     "is_new": true,
     "syllables": 5,
     "syllables_builder": 5,
     "intro": "The Italian for: 'I'm sorry but', is:",
     "chars": 67
    },
    {
     "order": "second",
     "known": "I'm too busy",
     "target": "sono troppo occupato",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 7,
     "intro": "The Italian for: 'I'm too busy', is:",
     "chars": 76
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0193L01B01",
     "role": "build",
     "known": "I'm sorry but I'm too busy",
     "target": "mi dispiace, ma sono troppo occupato",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01B03",
     "role": "build",
     "known": "I'm sorry but I'm too busy today",
     "target": "mi dispiace, ma sono troppo occupato oggi",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01B04",
     "role": "build",
     "known": "I'm sorry but I'm too busy right now",
     "target": "mi dispiace, ma sono troppo occupato adesso",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U01",
     "role": "use",
     "known": "I'm sorry but I'm too busy to do it",
     "target": "mi dispiace, ma sono troppo occupato per farlo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U02",
     "role": "use",
     "known": "I'm sorry but I'm too busy to help you",
     "target": "mi dispiace, ma sono troppo occupato per aiutarti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U03",
     "role": "use",
     "known": "I'm sorry but I'm too busy to think about it",
     "target": "mi dispiace, ma sono troppo occupato per pensarci",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U04",
     "role": "use",
     "known": "I'm sorry but I'm too busy to do it now",
     "target": "mi dispiace, ma sono troppo occupato per farlo adesso",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U05",
     "role": "use",
     "known": "I'm sorry but I'm too busy to do it tomorrow",
     "target": "mi dispiace, ma sono troppo occupato per farlo domani",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U06",
     "role": "use",
     "known": "I'm sorry but I'm too busy to talk now",
     "target": "mi dispiace, ma sono troppo occupato per parlare adesso",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U07",
     "role": "use",
     "known": "I'm sorry but I'm too busy to see you tomorrow night",
     "target": "mi dispiace, ma sono troppo occupato per vederti domani sera",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01U08",
     "role": "use",
     "known": "I'm sorry but I'm too busy to help you with that",
     "target": "mi dispiace, ma sono troppo occupato per aiutarti con questo",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0193L01C01",
     "known": "I'm sorry but",
     "target": "mi dispiace, ma"
    },
    {
     "phrase_id": "ita_for_eng:S0193L01C02",
     "known": "I'm too busy",
     "target": "sono troppo occupato"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "I'm sorry but I can't",
     "target": "mi dispiace, ma non posso",
     "under": "first",
     "chars": 71
    },
    {
     "role": "build",
     "known": "I'm sorry but I have to go",
     "target": "mi dispiace, ma devo andare",
     "under": "first",
     "chars": 80
    },
    {
     "role": "build",
     "known": "I'm sorry but not today",
     "target": "mi dispiace, ma non oggi",
     "under": "first",
     "chars": 71
    },
    {
     "role": "use",
     "known": "I'm sorry but I can't speak with you now",
     "target": "mi dispiace, ma non posso parlare con te adesso",
     "under": "first",
     "chars": 134
    },
    {
     "role": "use",
     "known": "I'm sorry but I don't want to do it",
     "target": "mi dispiace, ma non voglio farlo",
     "under": "first",
     "chars": 99
    },
    {
     "role": "use",
     "known": "I'm sorry but I think it's too difficult",
     "target": "mi dispiace, ma penso che sia troppo difficile",
     "under": "first",
     "chars": 132
    },
    {
     "role": "use",
     "known": "I'm sorry but I don't understand",
     "target": "mi dispiace, ma non capisco",
     "under": "first",
     "chars": 86
    },
    {
     "role": "use",
     "known": "I'm sorry but we have to wait",
     "target": "mi dispiace, ma dobbiamo aspettare",
     "under": "first",
     "chars": 97
    },
    {
     "role": "use",
     "known": "I'm sorry but I have to leave now",
     "target": "mi dispiace, ma devo andare via adesso",
     "under": "first",
     "chars": 109
    },
    {
     "role": "use",
     "known": "I'm sorry but I'm not sure",
     "target": "mi dispiace, ma non sono sicuro",
     "under": "first",
     "chars": 88
    }
   ],
   "flags": [
    "BASKET IN FLUX (#458·AN (seed 193 is on its list)): apply job re-reads first.",
    "BASKET IN FLUX (#455·AN): rows U01, U02, U04, U05 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 1110
  },
  "S0206L01": {
   "lego_id": "S0206L01",
   "seed": 206,
   "seed_known": "I enjoy the chance to practise speaking with you",
   "seed_target": "mi piace l'occasione di fare pratica parlando con te",
   "known": "I enjoy the chance to practise speaking",
   "target": "mi piace l'occasione di fare pratica parlando",
   "is_new": true,
   "scansion": "mi-pia-ce-loc-ca-sio-ne-di-fa-re-pra-ti-ca-par-lan-do = 16",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "halves": [
    {
     "order": "first",
     "known": "I enjoy the chance to",
     "target": "mi piace l'occasione di",
     "is_new": true,
     "syllables": 8,
     "syllables_builder": 7,
     "intro": "The Italian for: 'I enjoy the chance to', is:",
     "chars": 91
    },
    {
     "order": "second",
     "known": "to practise speaking",
     "target": "fare pratica parlando",
     "is_new": false,
     "syllables": 8,
     "syllables_builder": 7,
     "reuse_of": "S0005L02"
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0206L01B01",
     "role": "build",
     "known": "I enjoy the chance to practise speaking",
     "target": "mi piace l'occasione di fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01B03",
     "role": "build",
     "known": "enjoy the chance to practise speaking",
     "target": "mi piace l'occasione di fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U01",
     "role": "use",
     "known": "I enjoy the chance to practise speaking with you",
     "target": "mi piace l'occasione di fare pratica parlando con te",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U02",
     "role": "use",
     "known": "I enjoy the chance to practise speaking Italian",
     "target": "mi piace l'occasione di fare pratica parlando italiano",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U03",
     "role": "use",
     "known": "I enjoy the chance to practise speaking today",
     "target": "mi piace l'occasione di fare pratica parlando oggi",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U05",
     "role": "use",
     "known": "I know I enjoy the chance to practise speaking Italian",
     "target": "so che mi piace l'occasione di fare pratica parlando italiano",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U06",
     "role": "use",
     "known": "I enjoy the chance to practise speaking with my friends",
     "target": "mi piace l'occasione di fare pratica parlando con i miei amici",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U07",
     "role": "use",
     "known": "I enjoy the chance to practise speaking at home",
     "target": "mi piace l'occasione di fare pratica parlando a casa",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01U08",
     "role": "use",
     "known": "I enjoy the chance to practise speaking tomorrow",
     "target": "mi piace l'occasione di fare pratica parlando domani",
     "to": "first"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0206L01C01",
     "known": "I enjoy the chance",
     "target": "mi piace l'occasione"
    },
    {
     "phrase_id": "ita_for_eng:S0206L01C02",
     "known": "to practise speaking",
     "target": "di fare pratica parlando"
    }
   ],
   "new_rows": [],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 2 BUILD + 7 USE; the course norm here is 3 BUILD + 8 USE.",
    "BASKET IN FLUX (#455·AN): rows U02, U03, U08 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 91
  },
  "S0224L01": {
   "lego_id": "S0224L01",
   "seed": 224,
   "seed_known": "he's just started to learn",
   "seed_target": "ha appena cominciato a imparare",
   "known": "he's just started to learn",
   "target": "ha appena cominciato a imparare",
   "is_new": true,
   "scansion": "ha‿ap-pe-na-co-min-cia-to‿a‿im-pa-ra-re = 10",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 8,
   "halves": [
    {
     "order": "first",
     "known": "he's just started to",
     "target": "ha appena cominciato a",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 7,
     "intro": "The Italian for: 'he's just started to', is:",
     "chars": 88
    },
    {
     "order": "second",
     "known": "to learn",
     "target": "imparare",
     "is_new": false,
     "syllables": 4,
     "syllables_builder": 3,
     "reuse_of": "S0002L02"
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0224L01B01",
     "role": "build",
     "known": "he's just started to learn",
     "target": "ha appena cominciato a imparare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01B02",
     "role": "build",
     "known": "I know he's just started to learn",
     "target": "so che ha appena cominciato a imparare",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01B03",
     "role": "build",
     "known": "he's just started to learn with me",
     "target": "ha appena cominciato a imparare con me",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01U01",
     "role": "use",
     "known": "he's just started to learn Italian",
     "target": "ha appena cominciato a imparare italiano",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01U04",
     "role": "use",
     "known": "he's just started to learn the language",
     "target": "ha appena cominciato a imparare la lingua",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01U05",
     "role": "use",
     "known": "he's just started to learn this morning",
     "target": "ha appena cominciato a imparare stamattina",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01U06",
     "role": "use",
     "known": "I know he's just started to learn Italian",
     "target": "so che ha appena cominciato a imparare italiano",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0224L01U08",
     "role": "use",
     "known": "he's just started to learn something new",
     "target": "ha appena cominciato a imparare qualcosa di nuovo",
     "to": "first"
    }
   ],
   "component_tiles_to_recut": [],
   "new_rows": [],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 3 BUILD + 5 USE; the course norm here is 3 BUILD + 7 USE."
   ],
   "chars": 88
  },
  "S0228L01": {
   "lego_id": "S0228L01",
   "seed": 228,
   "seed_known": "that man has just started to practise speaking",
   "seed_target": "quell'uomo ha appena cominciato a fare pratica parlando",
   "known": "started to practise speaking",
   "target": "cominciato a fare pratica parlando",
   "is_new": true,
   "scansion": "co-min-cia-to‿a-fa-re-pra-ti-ca-par-lan-do = 12",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 13,
   "halves": [
    {
     "order": "first",
     "known": "started to",
     "target": "cominciato a",
     "is_new": true,
     "syllables": 4,
     "syllables_builder": 4,
     "intro": "The Italian for: 'started to', is:",
     "chars": 58
    },
    {
     "order": "second",
     "known": "to practise speaking",
     "target": "fare pratica parlando",
     "is_new": false,
     "syllables": 8,
     "syllables_builder": 7,
     "reuse_of": "S0005L02"
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0228L01B01",
     "role": "build",
     "known": "started to practise speaking",
     "target": "cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01B03",
     "role": "build",
     "known": "he has started to practise speaking",
     "target": "ha cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01B04",
     "role": "build",
     "known": "just started to practise speaking",
     "target": "appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U01",
     "role": "use",
     "known": "that man has just started to practise speaking",
     "target": "quell'uomo ha appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U02",
     "role": "use",
     "known": "he has just started to practise speaking",
     "target": "ha appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U03",
     "role": "use",
     "known": "I've just started to practise speaking",
     "target": "ho appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U04",
     "role": "use",
     "known": "she has just started to practise speaking",
     "target": "ha appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U05",
     "role": "use",
     "known": "I know he has just started to practise speaking",
     "target": "so che ha appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U06",
     "role": "use",
     "known": "I've just started to practise speaking with you",
     "target": "ho appena cominciato a fare pratica parlando con te",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U07",
     "role": "use",
     "known": "I think he has just started to practise speaking",
     "target": "penso che abbia appena cominciato a fare pratica parlando",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01U08",
     "role": "use",
     "known": "she has just started to practise speaking Italian",
     "target": "ha appena cominciato a fare pratica parlando italiano",
     "to": "first"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0228L01C01",
     "known": "started to",
     "target": "cominciato a"
    },
    {
     "phrase_id": "ita_for_eng:S0228L01C02",
     "known": "practise speaking",
     "target": "fare pratica parlando"
    }
   ],
   "new_rows": [],
   "flags": [],
   "chars": 58
  },
  "S0230L01": {
   "lego_id": "S0230L01",
   "seed": 230,
   "seed_known": "I know a young man who wants to work with you",
   "seed_target": "conosco un giovane uomo che vuole lavorare con te",
   "known": "a young man who wants to work",
   "target": "un giovane uomo che vuole lavorare",
   "is_new": true,
   "scansion": "un-gio-va-ne‿uo-mo-che-vuo-le-la-vo-ra-re = 12",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 9,
   "halves": [
    {
     "order": "first",
     "known": "a young man",
     "target": "un giovane uomo",
     "is_new": true,
     "syllables": 5,
     "syllables_builder": 5,
     "intro": "The Italian for: 'a young man', is:",
     "chars": 65
    },
    {
     "order": "second",
     "known": "who wants to work",
     "target": "che vuole lavorare",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 6,
     "intro": "The Italian for: 'who wants to work', is:",
     "chars": 77
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0230L01B01",
     "role": "build",
     "known": "a young man who wants to work",
     "target": "un giovane uomo che vuole lavorare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01B02",
     "role": "build",
     "known": "a young man who wants to work with you",
     "target": "un giovane uomo che vuole lavorare con te",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U01",
     "role": "use",
     "known": "I know a young man who wants to work",
     "target": "conosco un giovane uomo che vuole lavorare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U02",
     "role": "use",
     "known": "I know a young man who wants to work here",
     "target": "conosco un giovane uomo che vuole lavorare qui",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U03",
     "role": "use",
     "known": "I know a young man who wants to work today",
     "target": "conosco un giovane uomo che vuole lavorare oggi",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U04",
     "role": "use",
     "known": "I know a young man who wants to work with you",
     "target": "conosco un giovane uomo che vuole lavorare con te",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U05",
     "role": "use",
     "known": "I know a young man who wants to work with me",
     "target": "conosco un giovane uomo che vuole lavorare con me",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U06",
     "role": "use",
     "known": "I know a young man who wants to work tomorrow",
     "target": "conosco un giovane uomo che vuole lavorare domani",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0230L01U08",
     "role": "use",
     "known": "I know a young man who wants to work in the office",
     "target": "conosco un giovane uomo che vuole lavorare in ufficio",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [],
   "new_rows": [
    {
     "role": "build",
     "known": "I know a young man",
     "target": "conosco un giovane uomo",
     "under": "first",
     "chars": 64
    },
    {
     "role": "build",
     "known": "with a young man",
     "target": "con un giovane uomo",
     "under": "first",
     "chars": 54
    },
    {
     "role": "build",
     "known": "I saw a young man",
     "target": "ho visto un giovane uomo",
     "under": "first",
     "chars": 65
    },
    {
     "role": "use",
     "known": "a young man works in the office",
     "target": "un giovane uomo lavora in ufficio",
     "under": "first",
     "chars": 97
    },
    {
     "role": "use",
     "known": "I spoke with a young man yesterday",
     "target": "ho parlato con un giovane uomo ieri",
     "under": "first",
     "chars": 104
    },
    {
     "role": "use",
     "known": "a young man told me it was difficult",
     "target": "un giovane uomo mi ha detto che era difficile",
     "under": "first",
     "chars": 126
    },
    {
     "role": "use",
     "known": "I'd like to speak with a young man",
     "target": "mi piacerebbe parlare con un giovane uomo",
     "under": "first",
     "chars": 116
    },
    {
     "role": "use",
     "known": "I want to speak with that young man",
     "target": "voglio parlare con quel giovane uomo",
     "under": "first",
     "chars": 107
    },
    {
     "role": "use",
     "known": "a young man told me he wanted to see you",
     "target": "un giovane uomo mi ha detto che voleva vederti",
     "under": "first",
     "chars": 132
    },
    {
     "role": "use",
     "known": "I saw a young man with my friends",
     "target": "ho visto un giovane uomo con i miei amici",
     "under": "first",
     "chars": 115
    }
   ],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 2 BUILD + 7 USE; the course norm here is 3 BUILD + 7 USE.",
    "BASKET IN FLUX (#455·AN): rows U02, U03, U04, U05, U06 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 1122
  },
  "S0234L02": {
   "lego_id": "S0234L02",
   "seed": 234,
   "seed_known": "I met someone last night who works with your brother",
   "seed_target": "ho incontrato qualcuno ieri sera che lavora con tuo fratello",
   "known": "who works with your brother",
   "target": "che lavora con tuo fratello",
   "is_new": true,
   "scansion": "che-la-vo-ra-con-tuo-fra-tel-lo = 9 (10 if tu-o)",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "halves": [
    {
     "order": "first",
     "known": "who works",
     "target": "che lavora",
     "is_new": true,
     "syllables": 4,
     "syllables_builder": 3,
     "intro": "The Italian for: 'who works', is:",
     "chars": 53
    },
    {
     "order": "second",
     "known": "with your brother",
     "target": "con tuo fratello",
     "is_new": true,
     "syllables": 5,
     "syllables_builder": 5,
     "intro": "The Italian for: 'with your brother', is:",
     "chars": 73
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0234L02B01",
     "role": "build",
     "known": "who works with your brother",
     "target": "che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02B03",
     "role": "build",
     "known": "a man who works with your brother",
     "target": "un uomo che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02B04",
     "role": "build",
     "known": "someone who works with your brother",
     "target": "qualcuno che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U01",
     "role": "use",
     "known": "there was a man who works with your brother",
     "target": "c'era un uomo che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U02",
     "role": "use",
     "known": "I know the man who works with your brother",
     "target": "conosco l'uomo che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U03",
     "role": "use",
     "known": "I know someone who works with your brother",
     "target": "conosco qualcuno che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U04",
     "role": "use",
     "known": "do you know someone who works with your brother?",
     "target": "conosci qualcuno che lavora con tuo fratello?",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U05",
     "role": "use",
     "known": "I saw a woman who works with your brother",
     "target": "ho visto una donna che lavora con tuo fratello",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U06",
     "role": "use",
     "known": "my friend who works with your brother is here",
     "target": "il mio amico che lavora con tuo fratello è qui",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U07",
     "role": "use",
     "known": "the woman who works with your brother was very kind",
     "target": "la donna che lavora con tuo fratello era molto gentile",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0234L02U08",
     "role": "use",
     "known": "I met someone last night who works with your brother",
     "target": "ho incontrato qualcuno ieri sera che lavora con tuo fratello",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [],
   "new_rows": [
    {
     "role": "build",
     "known": "someone who works",
     "target": "qualcuno che lavora",
     "under": "first",
     "chars": 55
    },
    {
     "role": "build",
     "known": "a man who works here",
     "target": "un uomo che lavora qui",
     "under": "first",
     "chars": 64
    },
    {
     "role": "build",
     "known": "who works with me",
     "target": "che lavora con me",
     "under": "first",
     "chars": 51
    },
    {
     "role": "use",
     "known": "I know someone who works in the office",
     "target": "conosco qualcuno che lavora in ufficio",
     "under": "first",
     "chars": 114
    },
    {
     "role": "use",
     "known": "do you know someone who works here?",
     "target": "conosci qualcuno che lavora qui?",
     "under": "first",
     "chars": 99
    },
    {
     "role": "use",
     "known": "I met someone who works with my friends",
     "target": "ho incontrato qualcuno che lavora con i miei amici",
     "under": "first",
     "chars": 139
    },
    {
     "role": "use",
     "known": "the woman who works here wants to speak with you",
     "target": "la donna che lavora qui vuole parlare con te",
     "under": "first",
     "chars": 136
    },
    {
     "role": "use",
     "known": "a young man who works with me wants to learn Italian",
     "target": "un giovane uomo che lavora con me vuole imparare italiano",
     "under": "first",
     "chars": 166
    },
    {
     "role": "use",
     "known": "I want to speak with someone who works with you",
     "target": "voglio parlare con qualcuno che lavora con te",
     "under": "first",
     "chars": 137
    },
    {
     "role": "use",
     "known": "I don't know anyone who works in that office",
     "target": "non conosco nessuno che lavora in quell'ufficio",
     "under": "first",
     "chars": 138
    }
   ],
   "flags": [],
   "chars": 1225
  },
  "S0235L01": {
   "lego_id": "S0235L01",
   "seed": 235,
   "seed_known": "I met someone who said that he wanted to tell you something",
   "seed_target": "ho incontrato qualcuno che ha detto che voleva dirti qualcosa",
   "known": "who said that he wanted to tell you",
   "target": "che ha detto che voleva dirti",
   "is_new": true,
   "scansion": "che‿ha-det-to-che-vo-le-va-dir-ti = 9",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "halves": [
    {
     "order": "first",
     "known": "who said that",
     "target": "che ha detto che",
     "is_new": true,
     "syllables": 4,
     "syllables_builder": 5,
     "intro": "The Italian for: 'who said that', is:",
     "chars": 69
    },
    {
     "order": "second",
     "known": "he wanted to tell you",
     "target": "voleva dirti",
     "is_new": true,
     "syllables": 5,
     "syllables_builder": 4,
     "intro": "The Italian for: 'he wanted to tell you', is:",
     "chars": 69
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0235L01B01",
     "role": "build",
     "known": "who said that he wanted to tell you",
     "target": "che ha detto che voleva dirti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01B03",
     "role": "build",
     "known": "someone who said that he wanted to tell you",
     "target": "qualcuno che ha detto che voleva dirti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01B04",
     "role": "build",
     "known": "there was a man who said that he wanted to tell you",
     "target": "c'era un uomo che ha detto che voleva dirti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U01",
     "role": "use",
     "known": "I know the man who said that he wanted to tell you",
     "target": "conosco l'uomo che ha detto che voleva dirti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U03",
     "role": "use",
     "known": "I know someone who said that he wanted to tell you",
     "target": "conosco qualcuno che ha detto che voleva dirti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U04",
     "role": "use",
     "known": "do you know someone who said that he wanted to tell you?",
     "target": "conosci qualcuno che ha detto che voleva dirti?",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U05",
     "role": "use",
     "known": "the man who said that he wanted to tell you was happy",
     "target": "l'uomo che ha detto che voleva dirti era felice",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U06",
     "role": "use",
     "known": "my friend who said that he wanted to tell you is here",
     "target": "il mio amico che ha detto che voleva dirti è qui",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U07",
     "role": "use",
     "known": "I saw someone who said that he wanted to tell you something",
     "target": "ho visto qualcuno che ha detto che voleva dirti qualcosa",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U08",
     "role": "use",
     "known": "I think someone who said that he wanted to tell you was here yesterday",
     "target": "penso che qualcuno che ha detto che voleva dirti fosse qui ieri",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0235L01U09",
     "role": "use",
     "known": "I met someone who said that he wanted to tell you something",
     "target": "ho incontrato qualcuno che ha detto che voleva dirti qualcosa",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [],
   "new_rows": [
    {
     "role": "build",
     "known": "someone who said that it's difficult",
     "target": "qualcuno che ha detto che è difficile",
     "under": "first",
     "chars": 110
    },
    {
     "role": "build",
     "known": "a man who said that he can",
     "target": "un uomo che ha detto che può",
     "under": "first",
     "chars": 82
    },
    {
     "role": "build",
     "known": "who said that he was here",
     "target": "che ha detto che era qui",
     "under": "first",
     "chars": 73
    },
    {
     "role": "use",
     "known": "I know someone who said that it was easy",
     "target": "conosco qualcuno che ha detto che era facile",
     "under": "first",
     "chars": 128
    },
    {
     "role": "use",
     "known": "I saw a woman who said that she wanted to help",
     "target": "ho visto una donna che ha detto che voleva aiutare",
     "under": "first",
     "chars": 146
    },
    {
     "role": "use",
     "known": "do you know the man who said that he works here?",
     "target": "conosci l'uomo che ha detto che lavora qui?",
     "under": "first",
     "chars": 134
    },
    {
     "role": "use",
     "known": "I met someone who said that he knows you",
     "target": "ho incontrato qualcuno che ha detto che ti conosce",
     "under": "first",
     "chars": 140
    },
    {
     "role": "use",
     "known": "the young man who said that he wanted to work is here",
     "target": "il giovane uomo che ha detto che voleva lavorare è qui",
     "under": "first",
     "chars": 161
    },
    {
     "role": "use",
     "known": "the man who said that he was busy wants to see you",
     "target": "l'uomo che ha detto che era occupato vuole vederti",
     "under": "first",
     "chars": 150
    },
    {
     "role": "use",
     "known": "I met someone who said that it was a good idea",
     "target": "ho incontrato qualcuno che ha detto che era una buona idea",
     "under": "first",
     "chars": 162
    }
   ],
   "flags": [
    "BASKET IN FLUX (#455·AN): rows U07, U09 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 1424
  },
  "S0236L01": {
   "lego_id": "S0236L01",
   "seed": 236,
   "seed_known": "I know someone who said that she was going to try to help",
   "seed_target": "conosco qualcuno che ha detto che stava per provare ad aiutare",
   "known": "who said that she was going to try to",
   "target": "che ha detto che stava per provare ad",
   "is_new": true,
   "scansion": "che‿ha-det-to-che-sta-va-per-pro-va-re‿ad = 10",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 12,
   "halves": [
    {
     "order": "first",
     "known": "who said that",
     "target": "che ha detto che",
     "is_new": false,
     "syllables": 4,
     "syllables_builder": 5,
     "reuse_of": "S0235L01 (new first half, this plan)"
    },
    {
     "order": "second",
     "known": "she was going to try to",
     "target": "stava per provare ad",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 7,
     "intro": "The Italian for: 'she was going to try to', is:",
     "chars": 87
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0236L01B01",
     "role": "build",
     "known": "who said that she was going to try to",
     "target": "che ha detto che stava per provare ad",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01B02",
     "role": "build",
     "known": "who said that she was going to try to help",
     "target": "che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01B03",
     "role": "build",
     "known": "someone who said that she was going to try to help",
     "target": "qualcuno che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01B04",
     "role": "build",
     "known": "a woman who said that she was going to try to help",
     "target": "una donna che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U01",
     "role": "use",
     "known": "there was a woman who said that she was going to try to help",
     "target": "c'era una donna che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U02",
     "role": "use",
     "known": "I know someone who said that she was going to try to help",
     "target": "conosco qualcuno che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U03",
     "role": "use",
     "known": "do you know someone who said that she was going to try to help?",
     "target": "conosci qualcuno che ha detto che stava per provare ad aiutare?",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U04",
     "role": "use",
     "known": "I know the woman who said that she was going to try to help",
     "target": "conosco la donna che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U05",
     "role": "use",
     "known": "I saw someone who said that she was going to try to help",
     "target": "ho visto qualcuno che ha detto che stava per provare ad aiutare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U06",
     "role": "use",
     "known": "my friend who said that she was going to try to help is here",
     "target": "la mia amica che ha detto che stava per provare ad aiutare è qui",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U07",
     "role": "use",
     "known": "the woman who said that she was going to try to help was happy",
     "target": "la donna che ha detto che stava per provare ad aiutare era felice",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0236L01U08",
     "role": "use",
     "known": "I think someone who said that she was going to try to help was here",
     "target": "penso che qualcuno che ha detto che stava per provare ad aiutare fosse qui",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [],
   "new_rows": [],
   "flags": [
    "DEPENDS on S0235L01 being approved."
   ],
   "chars": 87
  },
  "S0288L01": {
   "lego_id": "S0288L01",
   "seed": 288,
   "seed_known": "most people I know like watching television",
   "seed_target": "alla maggior parte delle persone che conosco piace guardare la televisione",
   "known": "to most people",
   "target": "alla maggior parte delle persone",
   "is_new": true,
   "scansion": "al-la-mag-gior-par-te-del-le-per-so-ne = 11",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 7,
   "halves": [
    {
     "order": "first",
     "known": "to most",
     "target": "alla maggior parte delle",
     "is_new": true,
     "syllables": 8,
     "syllables_builder": 8,
     "intro": "The Italian for: 'to most', is:",
     "chars": 79
    },
    {
     "order": "second",
     "known": "people",
     "target": "persone",
     "is_new": false,
     "syllables": 3,
     "syllables_builder": 2,
     "reuse_of": "S0022L02"
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0288L01B01",
     "role": "build",
     "known": "to most people",
     "target": "alla maggior parte delle persone",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0288L01B02",
     "role": "build",
     "known": "it matters to most people",
     "target": "alla maggior parte delle persone importa",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0288L01B03",
     "role": "build",
     "known": "to most people here",
     "target": "alla maggior parte delle persone qui",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0288L01U04",
     "role": "use",
     "known": "Italian is important to most people here",
     "target": "l'italiano è importante alla maggior parte delle persone qui",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0288L01U06",
     "role": "use",
     "known": "this seems difficult to most people",
     "target": "questo sembra difficile alla maggior parte delle persone",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0288L01U07",
     "role": "use",
     "known": "most people here like Italian",
     "target": "l'italiano piace alla maggior parte delle persone qui",
     "to": "first"
    },
    {
     "phrase_id": "ita_for_eng:S0288L01U08",
     "role": "use",
     "known": "most people I know like watching television",
     "target": "alla maggior parte delle persone che conosco piace guardare la televisione",
     "to": "first"
    }
   ],
   "component_tiles_to_recut": [],
   "new_rows": [],
   "flags": [
    "THIN (already, not caused by the split): the kept basket has 3 BUILD + 4 USE; the course norm here is 3 BUILD + 6 USE."
   ],
   "chars": 79
  },
  "S0293L01": {
   "lego_id": "S0293L01",
   "seed": 293,
   "seed_known": "I have to find out where he's going to meet me",
   "seed_target": "devo scoprire dove ha intenzione di incontrarmi",
   "known": "to find out where he's going to",
   "target": "scoprire dove ha intenzione di",
   "is_new": true,
   "scansion": "sco-pri-re-do-ve‿ha‿in-ten-zio-ne-di = 9",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 13,
   "halves": [
    {
     "order": "first",
     "known": "to find out",
     "target": "scoprire",
     "is_new": false,
     "syllables": 3,
     "syllables_builder": 3,
     "reuse_of": "S0017L01"
    },
    {
     "order": "second",
     "known": "where he's going to",
     "target": "dove ha intenzione di",
     "is_new": true,
     "syllables": 6,
     "syllables_builder": 7,
     "intro": "The Italian for: 'where he's going to', is:",
     "chars": 85
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0293L01B01",
     "role": "build",
     "known": "to find out where he's going to",
     "target": "scoprire dove ha intenzione di",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01B03",
     "role": "build",
     "known": "I have to find out where he's going to",
     "target": "devo scoprire dove ha intenzione di",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01B04",
     "role": "build",
     "known": "I want to find out where he's going to",
     "target": "voglio scoprire dove ha intenzione di",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U01",
     "role": "use",
     "known": "I need to find out where he's going to be",
     "target": "devo scoprire dove ha intenzione di stare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U02",
     "role": "use",
     "known": "I want to find out where he's going to work",
     "target": "voglio scoprire dove ha intenzione di lavorare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U03",
     "role": "use",
     "known": "I have to find out where he's going to go",
     "target": "devo scoprire dove ha intenzione di andare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U04",
     "role": "use",
     "known": "I need to find out where he's going to stay",
     "target": "devo scoprire dove ha intenzione di restare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U05",
     "role": "use",
     "known": "I'm trying to find out where he's going to be tomorrow",
     "target": "sto cercando di scoprire dove ha intenzione di stare domani",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U06",
     "role": "use",
     "known": "I have to find out where he's going to be tomorrow morning",
     "target": "devo scoprire dove ha intenzione di stare domani mattina",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U07",
     "role": "use",
     "known": "I want to find out where he's going to speak",
     "target": "voglio scoprire dove ha intenzione di parlare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01U08",
     "role": "use",
     "known": "I have to find out where he's going to work tomorrow",
     "target": "devo scoprire dove ha intenzione di lavorare domani",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0293L01C01",
     "known": "to find out where",
     "target": "scoprire dove"
    },
    {
     "phrase_id": "ita_for_eng:S0293L01C02",
     "known": "he's going to",
     "target": "ha intenzione di"
    }
   ],
   "new_rows": [],
   "flags": [
    "BASKET IN FLUX (#455·AN): rows U01, U02, U03, U04, U07 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 85
  },
  "S0485L01": {
   "lego_id": "S0485L01",
   "seed": 485,
   "seed_known": "nothing would make me happier than to get away",
   "seed_target": "niente mi renderebbe più felice che andarmene",
   "known": "nothing would make me happier",
   "target": "niente mi renderebbe più felice",
   "is_new": true,
   "scansion": "nien-te-mi-ren-de-reb-be-più-fe-li-ce = 11",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "halves": [
    {
     "order": "first",
     "known": "nothing would make me",
     "target": "niente mi renderebbe",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 7,
     "intro": "The Italian for: 'nothing would make me', is:",
     "chars": 85
    },
    {
     "order": "second",
     "known": "happier",
     "target": "più felice",
     "is_new": true,
     "syllables": 4,
     "syllables_builder": 3,
     "intro": "The Italian for: 'happier', is:",
     "chars": 51
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0485L01B01",
     "role": "build",
     "known": "nothing would make me happier",
     "target": "niente mi renderebbe più felice",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01B02",
     "role": "build",
     "known": "nothing would make me happier than to know",
     "target": "niente mi renderebbe più felice che sapere",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01B03",
     "role": "build",
     "known": "nothing would make me happier than to go",
     "target": "niente mi renderebbe più felice che andare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01U01",
     "role": "use",
     "known": "nothing would make me happier than to wait",
     "target": "niente mi renderebbe più felice che aspettare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01U02",
     "role": "use",
     "known": "nothing would make me happier than to stop",
     "target": "niente mi renderebbe più felice che fermarti",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01U03",
     "role": "use",
     "known": "nothing would make me happier than a challenge",
     "target": "niente mi renderebbe più felice che una sfida",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01U04",
     "role": "use",
     "known": "nothing would make me happier than to climb",
     "target": "niente mi renderebbe più felice che salire",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01U05",
     "role": "use",
     "known": "nothing would make me happier than the end",
     "target": "niente mi renderebbe più felice che la fine",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0485L01C03",
     "known": "nothing",
     "target": "niente"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01C01",
     "known": "would make",
     "target": "mi renderebbe"
    },
    {
     "phrase_id": "ita_for_eng:S0485L01C02",
     "known": "me happier",
     "target": "più felice"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "nothing would make me happy",
     "target": "niente mi renderebbe felice",
     "under": "first",
     "chars": 81
    },
    {
     "role": "build",
     "known": "nothing would make me happy now",
     "target": "niente mi renderebbe felice adesso",
     "under": "first",
     "chars": 99
    },
    {
     "role": "build",
     "known": "nothing would make me so happy",
     "target": "niente mi renderebbe così felice",
     "under": "first",
     "chars": 94
    },
    {
     "role": "use",
     "known": "I think nothing would make me happy today",
     "target": "penso che niente mi renderebbe felice oggi",
     "under": "first",
     "chars": 125
    },
    {
     "role": "use",
     "known": "I know that nothing would make me happy here",
     "target": "so che niente mi renderebbe felice qui",
     "under": "first",
     "chars": 120
    },
    {
     "role": "use",
     "known": "nothing would make me as happy as speaking Italian",
     "target": "niente mi renderebbe felice come parlare italiano",
     "under": "first",
     "chars": 148
    },
    {
     "role": "use",
     "known": "nothing would make me so nervous",
     "target": "niente mi renderebbe così nervoso",
     "under": "first",
     "chars": 98
    },
    {
     "role": "use",
     "known": "I'm sure nothing would make me happy there",
     "target": "sono sicuro che niente mi renderebbe felice lì",
     "under": "first",
     "chars": 134
    }
   ],
   "flags": [
    "BASKET IN FLUX (#455·AN): rows U01, U02, U04 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 1035
  },
  "S0599L01": {
   "lego_id": "S0599L01",
   "seed": 599,
   "seed_known": "I'd have been happy to drive if you'd told me",
   "seed_target": "sarei stato felice di guidare se me l'avessi detto",
   "known": "I would have been happy to drive",
   "target": "sarei stato felice di guidare",
   "is_new": true,
   "scansion": "sa-rei-sta-to-fe-li-ce-di-gui-da-re = 11",
   "status": "plan",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "halves": [
    {
     "order": "first",
     "known": "I would have been",
     "target": "sarei stato",
     "is_new": true,
     "syllables": 4,
     "syllables_builder": 4,
     "intro": "The Italian for: 'I would have been', is:",
     "chars": 63
    },
    {
     "order": "second",
     "known": "happy to drive",
     "target": "felice di guidare",
     "is_new": true,
     "syllables": 7,
     "syllables_builder": 6,
     "intro": "The Italian for: 'happy to drive', is:",
     "chars": 72
    }
   ],
   "row_moves": [
    {
     "phrase_id": "ita_for_eng:S0599L01B01",
     "role": "build",
     "known": "I would have been happy to drive",
     "target": "sarei stato felice di guidare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01B02",
     "role": "build",
     "known": "I would have been happy to drive today",
     "target": "sarei stato felice di guidare oggi",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01B03",
     "role": "build",
     "known": "I would have been happy to drive again",
     "target": "sarei stato felice di guidare di nuovo",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01U01",
     "role": "use",
     "known": "I would have been happy to drive with you",
     "target": "sarei stato felice di guidare con te",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01U02",
     "role": "use",
     "known": "I think I would have been happy to drive",
     "target": "penso che sarei stato felice di guidare",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01U03",
     "role": "use",
     "known": "I would have been happy to drive on Saturday",
     "target": "sarei stato felice di guidare sabato",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01U04",
     "role": "use",
     "known": "I would have been happy to drive home",
     "target": "sarei stato felice di guidare fino a casa",
     "to": "second"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01U05",
     "role": "use",
     "known": "of course I would have been happy to drive",
     "target": "certo che sarei stato felice di guidare",
     "to": "second"
    }
   ],
   "component_tiles_to_recut": [
    {
     "phrase_id": "ita_for_eng:S0599L01C01",
     "known": "I would have been",
     "target": "sarei stato"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01C02",
     "known": "happy",
     "target": "felice"
    },
    {
     "phrase_id": "ita_for_eng:S0599L01C03",
     "known": "to drive",
     "target": "di guidare"
    }
   ],
   "new_rows": [
    {
     "role": "build",
     "known": "I would have been happy",
     "target": "sarei stato felice",
     "under": "first",
     "chars": 59
    },
    {
     "role": "build",
     "known": "I would have been here",
     "target": "sarei stato qui",
     "under": "first",
     "chars": 52
    },
    {
     "role": "build",
     "known": "I would have been there",
     "target": "sarei stato lì",
     "under": "first",
     "chars": 51
    },
    {
     "role": "use",
     "known": "I would have been happy to help you",
     "target": "sarei stato felice di aiutarti",
     "under": "first",
     "chars": 95
    },
    {
     "role": "use",
     "known": "I think I would have been ready",
     "target": "penso che sarei stato pronto",
     "under": "first",
     "chars": 87
    },
    {
     "role": "use",
     "known": "I would have been there with you",
     "target": "sarei stato lì con te",
     "under": "first",
     "chars": 74
    },
    {
     "role": "use",
     "known": "I would have been at home all day",
     "target": "sarei stato a casa tutto il giorno",
     "under": "first",
     "chars": 101
    },
    {
     "role": "use",
     "known": "of course I would have been happy",
     "target": "certo che sarei stato felice",
     "under": "first",
     "chars": 89
    }
   ],
   "flags": [
    "BASKET IN FLUX (#455·AN): rows U02, U05 are one-word-swap pairs that #455·AN is rewriting now; the apply job re-reads them first. The move rule is unchanged: they still contain the half they go under."
   ],
   "chars": 743
  },
  "S0108L01": {
   "lego_id": "S0108L01",
   "seed": 108,
   "seed_known": "we didn't expect to wake up in the middle of the night",
   "seed_target": "non ci aspettavamo di svegliarci nel mezzo della notte",
   "known": "we didn't expect to wake up",
   "target": "non ci aspettavamo di svegliarci",
   "is_new": true,
   "scansion": "non-ci‿a-spet-ta-va-mo-di-sve-gliar-ci = 10",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 11,
   "hold_reason": "ZUT",
   "detail": "Every cut leaves 'to wake up' on its own, and 'to wake up | svegliarmi' is already S0055L01. Same English, different Italian (svegliarci) is a ZUT reject. Keeping the person ('ci aspettavamo di svegliarci') is 9.",
   "options": [
    "Keep the clash under K23: split 'we didn't expect to | non ci aspettavamo di' + 'to wake up | svegliarci' with an 'as in' intro ('as in — we didn't expect to wake up'), every row carrying 'non ci aspettavamo'.",
    "Leave it at 10 syllables as a ruled exception to L3 (L3 is HARD, so only you can).",
    "Same shape as the L34 open case on gle_v2 ('to know'): unify and grow both break the 8-syllable cap."
   ]
  },
  "S0238L01": {
   "lego_id": "S0238L01",
   "seed": 238,
   "seed_known": "he wanted you to tell me yesterday",
   "seed_target": "voleva che tu me lo dicessi ieri",
   "known": "he wanted you to tell me",
   "target": "voleva che tu me lo dicessi",
   "is_new": true,
   "scansion": "vo-le-va-che-tu-me-lo-di-ces-si = 10",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 7,
   "hold_reason": "K40",
   "detail": "The subjunctive 'dicessi' is at the end and its trigger 'voleva che' at the start; any cut separates them, and a bare 'che' is not the trigger (K40).",
   "options": [
    "Leave at 10 as a ruled exception to L3.",
    "Re-cut the seed (out of scope here)."
   ],
   "also": "S0237L01 'he wanted me to tell you | voleva che te lo dicessi' is 9 by the same count and has the same problem, but the scan did not list it."
  },
  "S0246L02": {
   "lego_id": "S0246L02",
   "seed": 246,
   "seed_known": "I wanted her to help you but she was too busy",
   "seed_target": "volevo che lei ti aiutasse ma era troppo occupata",
   "known": "I wanted her to help you",
   "target": "volevo che lei ti aiutasse",
   "is_new": false,
   "scansion": "vo-le-vo-che-lei-ti‿a-iu-tas-se = 9",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 9,
   "hold_reason": "not-new + P25",
   "detail": "This LEGO is marked not-new, so its basket never plays (scan row 7). Its two halves already exist: 'I wanted | volevo' (S0030L01/S0204L01) and 'her to help you | che lei ti aiutasse' (S0204L02). Splitting turns it into two repeats and leaves its 9 rows with no played home in seed 246.",
   "options": [
    "Settle it with family 7 (the P25 re-homing of S0246L02): the rows move to a played basket, and the LEGO becomes the two seed-204 repeats.",
    "Note: S0204L02 'che lei ti aiutasse' is itself a bare-'che' subjunctive (K40), so re-using it carries that fault."
   ]
  },
  "S0247L02": {
   "lego_id": "S0247L02",
   "seed": 247,
   "seed_known": "I thought that book was fairly good",
   "seed_target": "pensavo che quel libro fosse abbastanza buono",
   "known": "I thought that book was",
   "target": "pensavo che quel libro fosse",
   "is_new": true,
   "scansion": "pen-sa-vo-che-quel-li-bro-fos-se = 9",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 12,
   "hold_reason": "K40",
   "detail": "'fosse' needs its trigger 'pensavo che' in the same LEGO; the smallest such piece is the whole 9-syllable LEGO. 'pensavo che' (S0124L01) + 'quel libro' (S0161L02) + 'fosse' would strand the subjunctive.",
   "options": [
    "Leave at 9 as a ruled exception to L3."
   ]
  },
  "S0277L02": {
   "lego_id": "S0277L02",
   "seed": 277,
   "seed_known": "yes I've got an important meeting early next week",
   "seed_target": "sì, ho una riunione importante all'inizio della prossima settimana",
   "known": "early next week",
   "target": "all'inizio della prossima settimana",
   "is_new": true,
   "scansion": "al-li-ni-zio-del-la-pros-si-ma-set-ti-ma-na = 13",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 7,
   "hold_reason": "ZUT",
   "detail": "Any cut makes 'next week' its own piece, and 'next week | la settimana prossima' is already S0059L03 (different word order). That is a ZUT reject. 'early' on its own would be glossed by 'all'inizio della'.",
   "options": [
    "Change seed 277 to 'all'inizio della settimana prossima' (both orders are correct Italian) — still no exact re-use, because 'della' swallows the 'la' of S0059L03.",
    "Leave at 11-13 as a ruled exception to L3."
   ]
  },
  "S0387L02": {
   "lego_id": "S0387L02",
   "seed": 387,
   "seed_known": "no I didn't think she was right",
   "seed_target": "no, non pensavo che avesse ragione",
   "known": "I didn't think she was right",
   "target": "non pensavo che avesse ragione",
   "is_new": true,
   "scansion": "non-pen-sa-vo-che‿a-ves-se-ra-gio-ne = 10",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 7,
   "hold_reason": "K40 + L25",
   "detail": "'avesse' needs 'non pensavo che' with it (K40). Cutting before 'ragione' breaks the idiom 'avere ragione' (to be right): 'I didn't think she was | non pensavo che avesse' cannot be glossed to match (L25).",
   "options": [
    "Leave at 10 as a ruled exception to L3."
   ]
  },
  "S0506L02": {
   "lego_id": "S0506L02",
   "seed": 506,
   "seed_known": "I used to live around here years ago before we moved",
   "seed_target": "vivevo da queste parti anni fa prima che ci trasferissimo",
   "known": "before we moved",
   "target": "prima che ci trasferissimo",
   "is_new": true,
   "scansion": "pri-ma-che-ci-tra-sfe-ris-si-mo = 9",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 9,
   "hold_reason": "K40",
   "detail": "'trasferissimo' needs its trigger 'prima che'; the smallest such piece is the whole 9-syllable LEGO.",
   "options": [
    "Leave at 9 as a ruled exception to L3."
   ]
  },
  "S0646L01": {
   "lego_id": "S0646L01",
   "seed": 646,
   "seed_known": "you're doing something sir",
   "seed_target": "sta facendo qualcosa, signore",
   "known": "you're doing something sir",
   "target": "sta facendo qualcosa, signore",
   "is_new": true,
   "scansion": "sta-fa-cen-do-qual-co-sa-si-gno-re = 10",
   "status": "hold",
   "read_live": "2026-12-01",
   "basket_size_live": 9,
   "hold_reason": "K40 (register)",
   "detail": "'sta facendo' is the formal 'you' (lei). English does not mark it; 'sir' is what selects it. K40's widening covers register forms: a bare 'you're doing something | sta facendo qualcosa' teaches the formal form for every 'you're doing'.",
   "options": [
    "Split 'you're doing something | sta facendo qualcosa' (7) + 'sir | signore' (re-use S0639L01), with an 'as in — you're doing something, sir' intro (K23 b) and every row keeping 'signore'.",
    "Leave at 10 as a ruled exception to L3."
   ]
  }
 }
};
