/**
 * SPEAKER-AGREEMENT GUARD — a female voice takes the female form ONLY for a word that agrees with the speaker
 * ("I"), never for one about the addressee, a third party or "we" (cs #974, following #933·AN; Kai's rule).
 *
 * WHY THIS EXISTS. Gender prep asks a model for the female-speaker reading of each target text
 * (gender-haiku-service.ensureExpansionForText for new/edited texts and the render route; gender-prep-coordinator
 * for a whole-course rebuild). The prompts always said "speaker only", and the model kept answering
 * "sei pronta", "ti sei divertita", "non siamo perfette", "è troppo stanca", "estás segura": #933 nulled 44 such
 * ita rows by hand on 2 Dec, #142 skipped dozens in spa/por, #460 caught a he-row. A prompt is a wish; this is
 * the check. Every word the model changed is traced back to what it agrees with, in the TARGET text itself:
 *
 *   - walk left from the changed word through adverbs/negation ("non", "pas encore", "muy"), other changed words
 *     and copula participles ("stato", "été") to the nearest person cue: a copula/auxiliary form ("sono", "estás",
 *     "je suis"), a subject pronoun ("je", "tu", "nous"), or a speaker clitic ("mi", "m'").
 *   - through an infinitive copula ("essere", "d'être", "estar", "ficar") the controller is the nearest finite
 *     verb or subject pronoun further left in the same clause ("penso di essere pronto", "je n'ai pas l'impression
 *     d'être prête").
 *   - 1st person singular → the change stands. 2nd/3rd person → reverted. A participle on avere/avoir/haber/ter
 *     → reverted (it does not agree with the subject). "we" → reverted: a mixed or unknown group takes the
 *     masculine plural (the brief's default; #933 re-recorded "non siamo perfetti" masculine).
 *   - TWO STAGES (Kai, cs #983). Stage 1 is all of the above, and a person it finds is final. What it cannot decide
 *     it MARKS: a bare fragment ("tranquillo"), an I/he or I/you form ("se fossi", "estaba"), a walk that stopped at
 *     a word it does not know. Stage 2, for marked words only: find THAT word's English gloss in the known text(s)
 *     and read who it is said of ("as if I were ready" → I; "you seem tired to me", "I think you're tired" → you).
 *     A gloss with no person ("tired", "ready to go") is unclear, except a bare fragment whose known side is purely
 *     "I" (#974's rule). A word with no gloss falls back to #974's sentence-level rule for fragments and I/he forms.
 *     Still unknown → reverted AND FLAGGED. Never guessed: the masculine/default is what the text already says, so
 *     the unflagged worst case is the pre-prep audio.
 *
 * Only the word-level change is undone, so "sono stanca ma sei pronto" keeps stanca and loses pronta.
 * Languages with a lexicon here: ita, spa, por, fra, cat. Others (Slavic, Indo-Aryan, Semitic, Greek, Baltic,
 * Icelandic, Romanian) pass through UNGUARDED with a flag — their fix is the prompt only, which is a known gap.
 *
 * Pure: no I/O. guardSpeakerForm() is the one entry; the calibration set in ops/gender-prep-calibration/ is its
 * evidence (run.cjs there replays every stored model answer through it).
 */

const S = (s) => new Set(s.split(/\s+/).filter(Boolean))

// Per-language lexicon. person: '1s' '1p' '2' '3' 'amb' (1s/3s or 1s/2s syncretism). have: the compound-tense
// auxiliary (its participle does not agree with the subject). copInf: infinitive copulas → controller search.
// skip: words that may sit between a cue and the agreeing word without changing who it agrees with.
const LEX = {
  ita: {
    p1s: S('io sarò sarei ero fui sto stavo starò starei mi sento sentivo resto rimango divento sembro voglio posso devo volevo potevo dovevo vorrei potrei dovrei penso spero credo ho avevo avrò avrei'),
    p1p: S('noi siamo saremo saremmo eravamo fummo stiamo stavamo ci restiamo rimaniamo diventiamo sembriamo vogliamo possiamo dobbiamo volevamo potevamo dovevamo vorremmo potremmo dovremmo abbiamo avevamo'),
    p2: S('tu sei sarai saresti eri fosti stai stavi starai staresti siete sarete sareste eravate ti vi voi senti resti rimani diventi sembri vuoi puoi devi volevi potevi dovevi vorresti potresti dovresti hai avevi pensi'),
    p3: S('lui lei loro è sarà sarebbe era fu sta stava starà starebbe saranno sarebbero erano furono stanno stavano fosse fossero si sembra resta rimane diventa sente vuole può deve voleva poteva doveva vorrebbe potrebbe dovrebbe ha hanno aveva avevano c\'è'),
    amb: S('sia fossi'),
    sono: true, // "sono" = I am (singular word) / they are (plural word)
    have: S('ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevano avrei avresti avrebbe avrò avrà abbia avuto'),
    copInf: S('essere esser stare sentirsi sentirmi sentirti restare rimanere diventare sembrare'),
    copPart: S('stato stata stati state'),
    skip: S('non molto troppo così già ancora più meno poco po\' un abbastanza tanto sempre mai davvero proprio appena piuttosto anche tutto completamente veramente quasi certo bene ben'),
    opener: S('che se quando perché ma e o mentre come'),
  },
  spa: {
    p1s: S('yo soy estoy fui estuve seré estaré me siento quedo quedé sigo quiero puedo debo tengo necesito pienso espero creo voy he'),
    p1p: S('nosotros somos estamos seremos estaremos éramos estábamos fuimos estuvimos nos queremos podemos debemos tenemos necesitamos vamos hemos'),
    p2: S('tú eres estás serás estarás serías estarías fuiste estuviste eras estabas te usted ustedes vosotros sois estáis quieres puedes debes tienes necesitas vas has'),
    p3: S('él ella ellos ellas es está será estará fue estuvo son están serán estarán eran estaban fueron se quiere puede debe tiene necesita va ha han'),
    amb: S('era estaba sería estaría fuera estuviera esté sea quería podía debía podría debería quisiera tenía había habría'),
    have: S('he has ha hemos habéis han había habías habíamos habían habría habrías haya hayas'),
    copInf: S('ser estar sentirme sentirse quedarme quedarse ponerme ponerse'),
    copPart: S('sido estado'),
    skip: S('no muy tan más menos ya todavía aún bastante demasiado realmente siempre nunca un poco bien así completamente totalmente casi también mucho tanto'),
    opener: S('que si cuando porque pero y o mientras como'),
  },
  por: {
    p1s: S('eu sou estou fui estive serei estarei me fico fiquei ficarei sinto quero posso devo tenho preciso acho espero vou'),
    p1p: S('nós somos estamos seremos estaremos fomos estivemos éramos estávamos nos ficamos queremos podemos devemos temos precisamos vamos'),
    p2: S('tu és estás serás estarás foste estiveste eras estavas te você vocês ficas ficaste queres podes deves tens'),
    p3: S('ele ela eles elas é está será estará foi esteve são estão serão eram estavam foram se fica ficou quer pode deve tem precisa vai'),
    amb: S('era estava seria estaria fosse esteja seja queria podia devia poderia deveria tinha'),
    have: S('tenho tens tem temos têm tinha tinhas tínhamos tinham hei há havia'),
    copInf: S('ser estar ficar sentir-me sentir-se'),
    copPart: S('sido estado ficado'),
    skip: S('não muito tão mais menos já ainda bem bastante demasiado realmente sempre nunca um pouco meio completamente totalmente quase também tanto'),
    opener: S('que se quando porque mas e ou enquanto como'),
  },
  fra: {
    // chu / chus / j'suis: spoken Québec French for "je suis" (fra_ca_for_eng; cs #983 hold-out — #974 dropped them all)
    p1s: S('je moi me suis serai serais fus chu chus'),
    p1p: S('nous sommes serons serions étions'),
    p2: S('tu toi te vous es seras êtes serez seriez étiez'),
    p3: S('il elle ils elles lui eux se est sera serait était sont seront seraient étaient ce'),
    amb: S('étais on'),
    have: S('ai as a avons avez ont avais avait avions aviez avaient aurai auras aura aurais aurait aurions auraient eu'),
    copInf: S('être rester devenir sentir paraître sembler'),
    copPart: S('été resté devenu'),
    skip: S('ne pas plus très trop si encore toujours déjà vraiment tellement assez aussi bien jamais presque tout un peu complètement'),
    opener: S('que qui quand parce mais et ou pendant comme si'),
    // elided clitics: j'/m'/t'/s'/l'/c'/n'/d'/qu' — first three decide the person on their own
    elide: { j: '1s', m: '1s', t: '2' }, // l'/c'/s'/n'/d'/qu' fall through to the word after them (l'impression is an article)
  },
  cat: {
    p1s: S('jo sóc estic seré estaré em em sento vull puc he'),
    p1p: S('nosaltres som estem serem estarem érem ens volem podem hem'),
    p2: S('tu ets estàs seràs estaràs et vostè vosaltres sou esteu vols pots has'),
    p3: S('ell ella ells elles és està serà estarà són estan seran estaran es vol pot ha han'),
    amb: S('era estava seria estaria'),
    have: S('he has ha hem heu han havia havíem'),
    copInf: S('ser estar sentir-me quedar-me'),
    copPart: S('estat sigut'),
    skip: S('no molt tan més menys ja encara bastant massa realment sempre mai un poc mica bé'),
    opener: S('que si quan perquè però i o mentre com'),
    elide: { m: '1s', t: '2' },
  },
}

const GUARDED_LANGUAGES = Object.keys(LEX)

// Object/reflexive clitics directly in front of a verb the lexicon does not know: "me sentía cansado", "rien ne me
// rendrait plus heureux", "tu ne me fais pas heureux", "ella me vio nervioso" — the word agrees with the clitic's person.
// Calibrated on #142/#241. "me pareces cansado" (you seem tired to me) is NOT this shape: see EXPERIENCER below.
const CLITIC = {
  ita: { mi: '1s', ti: '2', si: '3', ci: '1p', vi: '2' },
  spa: { me: '1s', te: '2', se: '3', nos: '1p', os: '2' },
  por: { me: '1s', te: '2', se: '3', nos: '1p' },
  fra: { me: '1s', te: '2', se: '3', nous: '1p', vous: '2' },
  cat: { em: '1s', et: '2', es: '3', ens: '1p', us: '2' },
}
// "seem" verbs take the clitic as a DATIVE experiencer ("me pareces cansado" = you seem tired TO ME, "mi sembri
// stanco", "tu me sembles fatigué"): the adjective agrees with the verb's own subject, so the verb form decides,
// not the clitic (cs #983, Kai's "me pareces cansado" row; before it the clitic rule read it as "I").
const EXPERIENCER = {
  spa: { 2: S('pareces parecías parecerás parecerías'), 3: S('parece parecía parecerá parecería parecen parecían') },
  por: { 2: S('pareces parecias'), 3: S('parece parecia parecem pareciam') },
  ita: { 2: S('sembri sembravi sembrerai sembreresti pari'), 3: S('sembra sembrava sembrerà sembrerebbe sembrano sembravano pare paiono') },
  fra: { 2: S('sembles semblais sembleras parais paraissais'), 3: S('semble semblait semblera semblerait semblent paraît paraissait paraissent') },
  cat: { 2: S('sembles semblaves'), 3: S('sembla semblava semblen') },
}
// -mente / -ment adverbs never change who a word agrees with ("mi sento assolutamente sbagliato").
const ADVERB_SUFFIX = { ita: /.{3,}mente$/, spa: /.{3,}mente$/, por: /.{3,}mente$/, cat: /.{3,}ment$/, fra: /.{2,}(?:e|é|am|em)ment$/ }
const INF_CLITIC = {
  // infinitive or gerund with its clitic: "sentirme", "sintiéndome" ("me vio sintiéndome nervioso")
  spa: { re: /(?:ar|er|ir|ír|ando|ándo|iendo|iéndo|yendo|yéndo)(me|te|se|nos)$/, person: { me: '1s', te: '2', se: '3', nos: '1p' } },
  ita: { re: /(?:ar|er|ir)(mi|ti|si|ci)$/, person: { mi: '1s', ti: '2', si: '3', ci: '1p' } },
}
// Portuguese enclisis: sinto-me, sente-se, sentes-te.
const ENCLITIC = { '-me': '1s', '-te': '2', '-se': '3', '-nos': '1p' }
// Words that agree with the speaker whatever the sentence says about anyone else: Portuguese "obrigado/obrigada"
// is the speaker's own thanks ("muito obrigado, mas tenho..." known "thank you" mentions "you", yet it is the speaker).
const ALWAYS_SPEAKER = { por: S('obrigado obrigados') }
// Words that are often an ADVERB ("solo quiero" = I just want): never feminised from the known side alone.
const ADVERB_TOO = { spa: S('solo'), ita: S('solo'), por: S('só') }

const LEAD = /^[¿¡"«“(‘'\-—–]+/
const TRAIL = /[.,;:!?…"»”)’\-—–]+$/
const ENDS_CLAUSE = /[.,;:!?…]["»”)]*$/

function core(tok) { return tok.toLowerCase().replace(LEAD, '').replace(TRAIL, '') }

/** Masculine-plural original word? Used where one form means "I am" or "they are" (ita "sono"). */
function isPluralWord(w, lang) {
  if (lang === 'ita') return /i$/.test(w)
  return /s$/.test(w)
}

/** The person a single token marks, or null. mode 'direct' treats a have-auxiliary as 'have'. */
function cueOf(c, L, mode, agreeing, lang) {
  if (!c) return null
  // elision: j'aurais, m'a, t'es, c'est, n'ai, d'être, qu'il, c'è, l'ho
  const el = c.match(/^([a-zàèéìòù]{1,2})['’](.+)$/)
  if (el) {
    const [, pre, rest] = el
    if (L.elide && L.elide[pre]) {
      return { person: L.elide[pre], via: c }
    }
    if (lang === 'ita' && c === "c'è") return { person: '3', via: c }
    return cueOf(rest, L, mode, agreeing, lang) || (L.copInf.has(rest) ? { copInf: true } : null)
  }
  if (lang === 'ita' && c === 'sono') return { person: isPluralWord(agreeing, lang) ? '3' : '1s', via: c }
  if (mode === 'direct' && L.have.has(c)) return { person: 'have', via: c }
  if (L.p1s.has(c)) return { person: '1s', via: c }
  if (L.p1p.has(c)) return { person: '1p', via: c }
  if (L.p2.has(c)) return { person: '2', via: c }
  if (L.p3.has(c)) return { person: '3', via: c }
  if (L.amb.has(c)) return { person: 'amb', via: c }
  if (L.copInf.has(c)) return { copInf: true }
  return null
}

/** Who the word at index i (in the original tokens) agrees with, read from the target text alone. */
function referentInTarget(tokens, i, changed, lang) {
  const L = LEX[lang]
  const agreeing = core(tokens[i])
  if (ALWAYS_SPEAKER[lang] && ALWAYS_SPEAKER[lang].has(agreeing)) return { person: '1s', via: agreeing }
  let mode = 'direct'
  if (/^[¿¡]/.test(tokens[i])) return { person: null, why: 'clause-start', bare: true }
  for (let j = i - 1; j >= 0; j--) {
    const tok = tokens[j]
    if (ENDS_CLAUSE.test(tok)) break
    const c = core(tok)
    if (changed.has(j)) { if (/^[¿¡]/.test(tok)) break; continue }
    // a copula participle ("estado", "stato", "été"): the have-aux in front of it is the copula's own tense, so it
    // names the subject ("habría estado encantado" = I would have been happy).
    if (L.copPart.has(c)) { if (mode === 'direct') mode = 'copula-perfect'; if (/^[¿¡]/.test(tok)) break; continue }
    // coordinated agreeing words: "contente e surpreendido" — "e" between two changed words is transparent.
    if (L.opener.has(c) && /^(e|y|et|i|ed)$/.test(c) && changed.has(j - 1)) continue
    if (lang === 'por') { const en = c.match(/(-me|-te|-se|-nos)$/); if (en) return { person: ENCLITIC[en[1]], via: c } }
    // an infinitive carrying its own clitic names who it is about: "empezando a sentirme cansado", "dejarme solo",
    // "sentirsi stanco" — the clitic is the reflexive subject or the object the word describes.
    const inf = INF_CLITIC[lang] && c.match(INF_CLITIC[lang].re)
    if (inf) return { person: INF_CLITIC[lang].person[inf[1]], via: c }
    const cue = cueOf(c, L, mode === 'controller' || mode === 'copula-perfect' ? 'controller' : 'direct', agreeing, lang)
    if (cue && cue.person) return cue
    const exp = EXPERIENCER[lang] && (EXPERIENCER[lang][2].has(c) ? '2' : EXPERIENCER[lang][3].has(c) ? '3' : null)
    if (exp) return { person: exp, via: c }
    if (cue && cue.copInf) { mode = 'controller' }
    else if (L.skip.has(c) || ADVERB_SUFFIX[lang].test(c)) { /* transparent */ }
    else if (CLITIC[lang] && j > 0 && CLITIC[lang][core(tokens[j - 1])] && !L.opener.has(c)) {
      return { person: CLITIC[lang][core(tokens[j - 1])], via: `${core(tokens[j - 1])} ${c}` }
    }
    else if (mode === 'controller' && !L.opener.has(c)) { /* look past the governing verb's complements */ }
    else return { person: null, why: `stopped at "${c}"`, stopped: true }
    if (/^[¿¡]/.test(tok)) break
  }
  return { person: null, why: 'no person cue in the clause', bare: true }
}

/**
 * Who the KNOWN side says the sentence is about. '1s' only when it is purely "I" (no you/he/she/they/we/it).
 * Returns '1s' | 'other' | null (cannot tell, or the known texts disagree).
 */
function referentInKnown(knownTexts) {
  const verdicts = new Set()
  for (const k of knownTexts || []) {
    if (!k || typeof k !== 'string') continue
    const t = ` ${k} `
    const me = /\b(I|I'm|I'd|I've|I'll|me|myself|my own)\b/i.test(t) || /[我私僕]/.test(t)
    const other = /\b(you|your|yourself|he|she|him|her|they|them|we|us|ourselves|it|it's|someone|everyone|nobody|people)\b/i.test(t) ||
      /[你您他她它们們あなた彼]/.test(t)
    if (me && !other) verdicts.add('1s')
    else if (other) verdicts.add('other')
  }
  if (verdicts.size !== 1) return null
  return [...verdicts][0]
}

// STAGE 2 — the known side, asked about ONE WORD (cs #983; Kai: "If you can tell who the sentence refers to why
// can't the check?"). English glosses of the words gender prep feminises, keyed by the masculine target form: the
// guard finds THAT word's meaning in the known text and reads who it is said of, instead of asking whether the
// sentence mentions "I" anywhere ("me pareces cansado" = "you seem tired to me" mentions "me"; "I think you're
// tired" mentions "I" — in both, "tired" is said of "you"). A word with no gloss here cannot be tied to the known side.
const G = (glosses, ...forms) => forms.map(f => [f, glosses])
const GLOSS = Object.fromEntries([
  ...G(['tired', 'exhausted', 'weary'], 'stanco', 'cansado', 'fatigué', 'cansat', 'esausto', 'agotado', 'épuisé', 'exausto'),
  ...G(['ready', 'prepared'], 'pronto', 'listo', 'preparado', 'prêt', 'préparé', 'preparato', 'preparat', 'llest'),
  ...G(['willing', 'ready', 'prepared'], 'disposto', 'dispuesto', 'disposé', 'disposat'),
  ...G(['happy', 'glad', 'pleased', 'delighted', 'content'], 'contento', 'content', 'heureux', 'encantado', 'ravi', 'satisfeito', 'satisfecho', 'soddisfatto', 'satisfait', 'feliç'),
  ...G(['sure', 'certain', 'confident'], 'sicuro', 'seguro', 'sûr', 'segur', 'certo', 'convinto', 'convencido', 'convaincu'),
  ...G(['busy'], 'occupato', 'ocupado', 'occupé', 'ocupat'),
  ...G(['nervous', 'anxious'], 'nervoso', 'nervioso', 'nerveux', 'nerviós', 'ansioso', 'anxieux'),
  ...G(['alone', 'on my own', 'by myself', 'lonely'], 'solo', 'sozinho', 'só', 'seul', 'sol'),
  ...G(['excited', 'thrilled'], 'emozionato', 'emocionado', 'entusiasta'),
  ...G(['surprised', 'amazed'], 'sorpreso', 'sorprendido', 'surpreendido', 'surpris', 'sorprès', 'stupito'),
  ...G(['worried', 'concerned'], 'preoccupato', 'preocupado', 'inquiet', 'preocupat'),
  ...G(['sorry'], 'désolé', 'dispiaciuto'),
  ...G(['wrong'], 'sbagliato', 'equivocado', 'errado'),
  ...G(['quiet', 'silent'], 'silenzioso', 'zitto', 'callado', 'silencioso', 'calado', 'silencieux', 'callat'),
  ...G(['patient'], 'patient'),
  ...G(['lost'], 'perso', 'perdido', 'perdu', 'perdut'),
  ...G(['bored'], 'annoiato', 'aburrido', 'entediado', 'ennuyé', 'avorrit'),
  ...G(['angry', 'cross', 'annoyed'], 'arrabbiato', 'enojado', 'enfadado', 'zangado', 'fâché', 'enfadat'),
  ...G(['married'], 'sposato', 'casado', 'marié', 'casat'),
  ...G(['interested'], 'interessato', 'interesado', 'interessado', 'intéressé', 'interessat'),
  ...G(['grateful', 'thankful'], 'grato', 'agradecido', 'reconnaissant', 'agraït'),
  ...G(['confused'], 'confuso', 'confundido', 'confus'),
  ...G(['scared', 'afraid', 'frightened'], 'spaventato', 'asustado', 'assustado', 'effrayé'),
])
const ALONE = new Set(['alone', 'lonely'])
const OWN_1S = /\b(on my own|by myself)\b/i
const OWN_OTHER = /\b(on (your|his|her|its|our|their) own|by (yourself|yourselves|himself|herself|itself|ourselves|themselves))\b/i
const EN_1S = new Set(["i", "i'm", "i'd", "i've", "i'll", "me", "myself"])
const EN_OTHER = new Set(["you", "you're", "you'd", "you've", "you'll", "yourself", "he", "he's", "he'd", "she", "she's", "she'd", "it", "it's",
  "they", "they're", "they'd", "we", "we're", "we'd", "we've", "him", "her", "them", "us", "one", "someone", "everyone", "nobody", "people"])
// Between a pronoun and the word it is said of, only these may stand: adverbs, copulas and auxiliaries, "to"/"as if",
// and subject-control verbs ("I want to be ready"). Anything else (a noun, a lexical verb) breaks the tie → unclear.
const EN_SKIP = new Set(("very too so really not n't never always still already just quite rather a little bit more most less " +
  "completely totally absolutely almost nearly fully even all pretty enough extremely incredibly also now yet " +
  "am is are was were be been being 'm 's 're feel feels felt feeling seem seems seemed look looks looked get gets got getting " +
  "become became stay stayed remain remained will would 'll 'd shall should could can might must may have has had 've " +
  "do does did don't doesn't didn't won't wouldn't can't cannot couldn't shouldn't isn't aren't wasn't weren't haven't hasn't hadn't " +
  "to as if like though want wants wanted need needs needed try tries tried trying hope hoped hoping expect expected going gonna wanna and or").split(' '))
// "alone" follows the action ("I can't do it alone", "so that I don't stay here alone"): allow the verb and its object.
const EN_SKIP_ALONE = new Set('do doing did done stay staying stayed say saying live living go going travel work it this that here there home'.split(' '))
const EN_BOUNDARY = new Set('because but so when since while although though until before after that which who if'.split(' '))
const GLOSS_WORDS = new Set([].concat(...Object.values(GLOSS)).filter(g => !g.includes(' ')))

function enTokens(k) {
  const raw = k.replace(/[’‘]/g, "'").replace(/([.,;:!?…"()\[\]—–]|-{2,})/g, ' | ').split(/\s+/).filter(Boolean)
  const t = raw.map(w => w.toLowerCase())
  t.raw = raw
  return t
}

/** "you and I are", "my wife and I", "Tom and I" = we. "…time and I should be ready" = a new clause, still "I". */
function isCoordinatedI(t, j) {
  if (t[j] !== 'i' && t[j] !== 'me') return false
  if (t[j - 1] !== 'and' && t[j - 1] !== 'or') return false
  if (/^(are|were|'re|have|'ve)$/.test(t[j + 1] || '')) return true
  const before = t[j - 2]
  if (!before) return false
  if (EN_OTHER.has(before) || EN_1S.has(before)) return true
  if (/^(my|your|his|her|our|their)$/.test(t[j - 3] || '')) return true // "my wife and I"
  return j - 2 > 0 && /^[A-Z]/.test(t.raw[j - 2]) // a name, not the sentence's first word
}

/** Who ONE occurrence of a gloss (at index g) is said of: '1s' | 'other' | null. */
function enReferentAt(t, g, alone) {
  for (let j = g - 1; j >= 0; j--) {
    const w = t[j]
    if (w === '|') return null
    if (EN_1S.has(w)) return isCoordinatedI(t, j) ? 'other' : '1s'
    if (EN_OTHER.has(w)) {
      // "do it alone": an "it/this/that" right after a verb is its object, not the subject.
      if (alone && /^(it|this|that)$/.test(w) && j > 0 && !EN_BOUNDARY.has(t[j - 1]) && t[j - 1] !== '|') continue
      return 'other'
    }
    if (EN_SKIP.has(w) || GLOSS_WORDS.has(w)) continue // GLOSS_WORDS: "I'm happy and surprised"
    if (alone && EN_SKIP_ALONE.has(w)) continue
    return null
  }
  return null
}

/**
 * Stage 2: who the known side says THIS word is about. Returns { person: '1s' | 'other' | null, why } or null when
 * the word has no gloss or no known text contains it (the caller then cannot tie the word to the known side at all).
 */
function wordReferentInKnown(word, nextWord, knownTexts) {
  const glosses = GLOSS[word] || (word === 'tout' || word === 'tutto' ? GLOSS[nextWord] : null) // "tout seul"
    || GLOSS[word.replace(/s$/, '')] || GLOSS[word.replace(/i$/, 'o')] || GLOSS[word.replace(/x$/, '')]
  if (!glosses) return null
  const verdicts = []
  for (const k of knownTexts || []) {
    if (!k || typeof k !== 'string') continue
    if (glosses.includes('on my own')) {
      if (OWN_1S.test(k)) verdicts.push('1s')
      if (OWN_OTHER.test(k)) verdicts.push('other')
    }
    const t = enTokens(k)
    t.forEach((w, g) => { if (glosses.includes(w)) verdicts.push(enReferentAt(t, g, ALONE.has(w))) })
  }
  if (!verdicts.length) return null
  const definite = new Set(verdicts.filter(Boolean))
  // One known text may be a bare "tired" (unclear) and another "I'm tired": the definite one decides. Known texts
  // that disagree ("I'm ready" and "are you ready") leave it unclear.
  if (definite.size === 1) return { person: [...definite][0], why: `known side: "${glosses[0]}" is said of ${[...definite][0] === '1s' ? 'the speaker' : 'someone else'}` }
  return { person: null, why: definite.size ? 'known side: the word is said of the speaker in one place and of someone else in another' : `known side: "${glosses[0]}" is not tied to a person` }
}

/** Same word, gender morphology only? (stanco/stanca, prêt/prête, heureux/heureuse, contento/contenta) */
function looksLikeGenderPair(a, b) {
  const x = core(a), y = core(b)
  if (x === y) return true
  let p = 0
  while (p < x.length && p < y.length && x[p] === y[p]) p++
  return p >= Math.min(x.length, y.length) - 3 && p >= 2
}

/**
 * The one entry. original: the stored (masculine/default) text. variant: the model's reading for one seat.
 * Returns { form, kept, reverted, flags } where form is the guarded reading, or null when nothing survives (no
 * variant: the text is spoken as written). flags are the reverts the guard could NOT decide — never silently.
 */
function guardSpeakerForm({ language, original, variant, knownTexts = [] }) {
  const out = { form: null, kept: [], reverted: [], flags: [] }
  if (!variant || typeof variant !== 'string' || variant === original) return out
  if (!LEX[language]) {
    out.form = variant
    out.flags.push({ why: 'unguarded-language', language })
    return out
  }
  const a = original.split(/\s+/).filter(Boolean)
  const b = variant.split(/\s+/).filter(Boolean)
  if (a.length !== b.length) {
    out.flags.push({ why: 'shape-changed', detail: 'the model changed the word count; reading dropped' })
    return out
  }
  const changed = new Set()
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed.add(i)
  const known = referentInKnown(knownTexts)
  const result = a.slice()
  for (const i of changed) {
    const change = `${core(a[i])}→${core(b[i])}`
    if (!looksLikeGenderPair(a[i], b[i])) { out.reverted.push({ change, why: 'not-a-gender-change' }); out.flags.push({ change, why: 'not-a-gender-change' }); continue }
    // STAGE 1 — the target grammar (Kai's shape, cs #983 amendment). A person it finds (I / you / he / we / an
    // avere-participle) is FINAL: the known side never overrides it. What it cannot decide it MARKS: a bare fragment,
    // an I/he-or-I/you form ("se fossi", "estaba"), or a walk that stopped at a word it does not know.
    let ref = referentInTarget(a, i, changed, language)
    let source = 'target'
    const marked = (!ref.person && (ref.bare || ref.stopped)) || ref.person === 'amb'
    // STAGE 2 — only a marked word is looked up in the known side, and only a known side that ties THAT word to
    // "I" keeps the feminine: "I'm tired", "I was ready", "as if I were ready", "I can't do it alone". "you seem
    // tired to me" and "I think you're tired" tie it to "you" → masculine. A known text that names the word but not
    // who it is said of ("tired", "ready to go") stays unclear → masculine + flag, never guessed feminine.
    if (marked) {
      const w = wordReferentInKnown(core(a[i]), a[i + 1] ? core(a[i + 1]) : '', knownTexts)
      const adverbToo = ADVERB_TOO[language] && ADVERB_TOO[language].has(core(a[i]))
      if (w && w.person) { ref = { person: w.person, via: w.why }; source = 'known' }
      // The word is in the known text but not tied to a person ("happy with how much I've learnt"): a bare fragment
      // whose known side is purely "I" (no you/he/she/we/it anywhere) keeps #974's reading; otherwise unclear.
      else if (w && ref.bare && known === '1s') { ref = { person: '1s', via: 'known side: purely first person' }; source = 'known' }
      else if (w) { ref = { person: null, why: w.why } }
      // No gloss for the word (or no known text contains it): #974's sentence-level rule, for a bare fragment or an
      // I/he verb only — a known text that is purely "I" ("I'm sure") keeps it, any other person reverts. Never for
      // a walk that stopped ("hablando lo suficientemente rápido": "I" there says who speaks, not what the word
      // agrees with), and never for a word that is also an adverb ("solo" = just).
      else if (!ref.stopped && !adverbToo && known) { ref = { person: known === '1s' ? '1s' : 'other' }; source = 'known' }
    }
    if (ref.person === '1s') { result[i] = b[i]; out.kept.push({ change, via: ref.via || source }); continue }
    if (ref.person === '1p') { out.reverted.push({ change, why: 'we: mixed/unknown group takes the masculine plural' }); continue }
    if (ref.person === 'have') { out.reverted.push({ change, why: `participle with "${ref.via}" does not agree with the subject` }); continue }
    if (ref.person === '2' || ref.person === '3' || ref.person === 'other') {
      out.reverted.push({ change, why: `refers to ${ref.person === '2' ? 'the addressee' : ref.person === 'other' ? 'someone else (known side)' : 'a third party'}${ref.via ? ` ("${ref.via}")` : ''}` })
      continue
    }
    const why = ref.person === 'amb' ? `"${ref.via}" can be I or he/she and the known side does not say` : `undeterminable (${ref.why})`
    // needsKnown (cs #199·AO): a word only the known side can place. With NO known text at all this revert is not a
    // reading but a missing input — the render route holds such a text instead of storing/speaking the masculine
    // (render-gender-prep.cjs). 'shape-changed' / 'not-a-gender-change' / 'unguarded-language' are not marked: no
    // English would change them.
    out.reverted.push({ change, why }); out.flags.push({ change, why, needsKnown: true })
  }
  const form = result.join(' ')
  // rebuild with the original's own spacing where nothing changed
  if (form === a.join(' ')) return out
  let n = 0
  out.form = original.trim().split(/(\s+)/).map(t => (/^\s+$/.test(t) ? t : result[n++])).join('')
  return out
}

module.exports = { guardSpeakerForm, referentInTarget, referentInKnown, wordReferentInKnown, GUARDED_LANGUAGES }
