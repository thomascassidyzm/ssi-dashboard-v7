'use strict';
// cs #894: the judgement calls on top of the cs #459 plan. DROP = planned new rows not written, keyed "<LEGO id>|<known>", with why.
module.exports = {
  DROP: {
    "S0103L01|why are we trying to remember everything?": "P17: does not contain the LEGO 'non stiamo provando a' (and 'perché' there is 'why', S0021L01)",
    "S0129L01|we're happy that you're learning Italian": "P17: 'felici che tu stia' is not the LEGO 'felice che tu stia'",
    "S0234L02|I don't know anyone who works in that office": "standard Italian takes the subjunctive after 'nessuno che' (lavori); the indicative would teach the wrong mood",
    "S0129L01|he's happy that you're speaking Italian with me": "known side: 'he's' untaught at seed 129",
    "S0129L01|I'm really happy that you're trying": "known side: 'really' untaught until S0496",
    "S0129L01|she told me she's happy that you're well": "known side: 'told', 'she's' untaught at seed 129",
    "S0129L01|I know she's happy that you're practising speaking with me": "known side: 'she's', 'practising' untaught at seed 129",
    "S0130L01|it wasn't a surprise for me": "P17 on the known side: 'it wasn't a surprise' does not contain 'it was a surprise'",
    "S0130L01|he told me it was a surprise": "known side: 'told' untaught until S0211",
    "S0146L02|I've been happy since we tried to learn": "known side: 'been' untaught until S0254 (and the English tense does not match 'sono felice')",
    "S0146L02|it's been difficult since we tried to finish everything": "known side: 'been' untaught until S0254",
    "S0146L02|I understand more since we tried to listen": "'to listen' over 'sentire' while S0103 teaches 'to hear | sentire': a second English for one Italian, and 'listen' untaught",
    "S0230L01|I spoke with a young man yesterday": "known side: 'spoke' untaught at seed 230",
    "S0230L01|I want to speak with that young man": "P17: 'quel giovane uomo' does not contain the LEGO 'un giovane uomo'",
  },
  // planned rows re-worded on the KNOWN side only (Italian unchanged): "<LEGO id>|<planned known>" -> new known
  REWORD: {
    "S0050L03|it isn't possible": "it's not possible",
    "S0050L03|it isn't possible to finish now": "it's not possible to finish now",
    "S0050L03|I'm not trying to finish today if it isn't possible": "I'm not trying to finish today if it's not possible",
  },
  // English re-worded LIVE since the plan by a later Kai ruling; the plan's known side follows it. S0106: #897·AN applied Kai's
  // need-to/have-to split (dovere = "have to", avere bisogno di = "need to"), so "dobbiamo solo" is now "we just have to".
  KNOWN_SUB: { S0106L03: [['need to', 'have to']] },
  // reused half → the LEGO that teaches it, where it is not the plan's reuse_of (filled after S0235 lands)
  REUSE_AFTER: { S0236L01: 'S0235L01' }, // S0236's first half is S0235's first half once S0235 is split
  // target texts whose gendered word agrees with the SPEAKER (first person): the route's gender prep gives the female voice its form
  SPEAKER_GENDER: new Set([
    'sono troppo occupato', 'mi dispiace, ma non sono sicuro', 'niente mi renderebbe così nervoso', 'sono sicuro che niente mi renderebbe felice lì',
    'sarei stato', 'sarei stato felice', 'sarei stato qui', 'sarei stato lì', 'sarei stato felice di aiutarti', 'penso che sarei stato pronto',
    'sarei stato lì con te', 'sarei stato a casa tutto il giorno', 'certo che sarei stato felice',
  ]),
};
