'use strict';
// cs #498: hand read-back overrides (canon R0.13). Every row in plan/rows.tsv was read by hand; these are the rows where
// the mechanical proposal was wrong, incomplete or needed a reason recorded. Applied last by tools/propose.cjs.
module.exports = {
  // both forms in one row: only the dovere clause moves
  'ita_for_eng:S0059L02U07': { action: 'change', known_new: 'I need to remember what I have to do', note: 'both forms: first "need to" = ho bisogno di (keeps), second = devo (moves)' },
  'ita_for_eng:S0436L02U05': { action: 'keep', note: 'need = di cui hanno bisogno; dovremmo = should; nothing to move' },
  'ita_for_eng:S0438L02U04': { action: 'keep', note: 'needed = aveva bisogno di; dovesse = should; nothing to move' },
  // intro examples with no row of that English: read against the LEGO's own family
  'intro:S0358L01': { action: 'change', known_new: "The Italian for: 'to reach', as in — 'she said she had to run to reach them', is:", note: 'example has no row; its family says doveva correre per raggiungere (S0358L02U06). Judgement: intro example only, never prompted' },
  'intro:S0446L01': { action: 'change', known_new: "The Italian for: 'to break', as in — 'we have to break it', is:", note: 'example has no row; its family says dobbiamo rompere questo (S0446L01U04). Judgement: intro example only' },
  'intro:S0277L02': { action: 'keep', note: 'already "have to" (devo family)' },
  'intro:S0280L01': { action: 'keep', note: 'already "had to" = dovevo' },
  'intro:S0405L02': { action: 'keep', note: 'already "have to" = se dobbiamo' },
  'intro:S0549L01': { action: 'keep', note: 'already "have got to" = devo' },
  'intro:S0320L01': { action: 'keep', note: 'bisogno LEGO, keeps need' },
  'intro:S0354L01': { action: 'keep', note: 'bisogno LEGO, keeps need' },
  'intro:S0436L02': { action: 'keep', note: 'bisogno LEGO, keeps need' },
  'intro:S0497L02': { action: 'keep', note: 'bisogno LEGO, keeps need' },
  'intro:S0605L01': { action: 'keep', note: 'bisogno LEGO, keeps need' },
  'intro:S0652L01': { action: 'keep', note: 'bisogno LEGO, keeps need' },
  // read back: change stands, with a flag for Kai
  'ita_for_eng:S0210L02B02': { note: 'FLAG: bare "need to" -> bare "have to" (BUILD under "we have to"); "we have to" would read better but is the B01 text' },
  'ita_for_eng:S0408L02U02': { note: 'FLAG naturalness: "we have to have something to eat" (double have); grammatical' },
  'ita_for_eng:S0399L01U02': { note: 'FLAG naturalness: "we have to not lose" (was "we need to not lose"); same oddity as before' },
  'ita_for_eng:S0420L02U01': { note: 'removes a live ZUT clash: today same English as seed 420 (non hanno bisogno di)' },
  'seed319': { note: 'FLAG: its LEGO S0319L01 is "she must | deve", not in the seed (pre-existing L26); "has to" suits the split, LEGO left alone' },
  'ita_for_eng:S0489L04U05': { note: 'reverse clash: "I\'ll have to go" over ho bisogno di; prior doc #457 suggested "I need to go"' },
};
