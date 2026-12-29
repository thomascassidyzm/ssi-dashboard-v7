// HOW BIG A PIECE MAY BE (cs #963, Tom 2026-12-29: "each clip is a manageable cognitive 'chunk' - approximately only a few
// syllables in each clip, whatever the language pairing"). THE ONE NUMBER is MAX_SYLLABLES (Tom 29 Oct: 2-3 in the first
// scenes, 4-5 when the meaning will not split, no more than 6). The checks read it from here and nowhere else.
// A piece is over size when EITHER side is. Over size is allowed only with a stated reason: the same sense in the same
// order in both languages comes first (Tom 2026-12-29), and some word orders cross.
// Counts are exact enough for spelled-out scripts. APPROXIMATE for scripts that do not write their vowels or their
// syllable breaks (Japanese characters count one each, so it is a floor; Arabic, Persian, Hebrew, Urdu, Thai, Indic final vowels) and for digits, which count as one each.
const { countSyllables, hasSyllableCounter } = require('../../../lib/syllable-counters.cjs');
const MAX_SYLLABLES = 6;
const words = (t) => String(t || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}'’]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
const sum = (t, f) => words(t).reduce((n, w) => n + Math.max(1, f(w)), 0);
const hits = (w, re) => (w.match(re) || []).length;

// Every vowel letter a nucleus, after the listed digraphs become one letter.
const vowels = (set, digraphs) => (t) => sum(t, (w) => hits(digraphs ? w.replace(digraphs, '\u0001') : w, new RegExp(`[${set}\u0001]`, 'gu')));
// Indic: independent vowels + consonants that keep a vowel; a virama silences one; Hindi, Punjabi, Gujarati and Bengali
// also drop the vowel of a bare final consonant.
const indic = (dropFinal) => (t) => sum(t, (w) => {
  const cs = [...w.normalize('NFD').replace(/[\u093c\u09bc\u0a3c\u0abc\u200c\u200d]/g, '')];
  let n = 0;
  cs.forEach((c, i) => {
    const o = c.codePointAt(0) & 0x7f, sinhala = c >= '\u0d80' && c <= '\u0dff', next = cs[i + 1];
    const indep = sinhala ? c >= '\u0d85' && c <= '\u0d96' : o >= 0x05 && o <= 0x14;
    const cons = sinhala ? c >= '\u0d9a' && c <= '\u0dc6' : o >= 0x15 && o <= 0x39;
    const dead = next && (sinhala ? next === '\u0dca' : (next.codePointAt(0) & 0x7f) === 0x4d);
    if (indep) n++;
    else if (cons && !dead && !(dropFinal && i === cs.length - 1 && n > 0)) n++;
  });
  return n;
});
// Scripts that leave short vowels out: about one syllable for every two letters.
const abjad = (t) => sum(t, (w) => Math.ceil([...w.replace(/\p{M}/gu, '')].length / 2));
const thaiSeg = new Intl.Segmenter('th', { granularity: 'word' });
// Thai: each written vowel is a syllable; a word with none is one for every two consonants.
const thai = (t) => [...thaiSeg.segment(String(t || ''))].filter((s) => s.isWordLike).reduce((n, { segment: w }) => {
  const v = hits(w.replace(/เ([ก-ฮ]{1,2})[็่้๊๋]*(า|ีย|ือ|อ)/g, 'เ$1').replace(/([ก-ฮ])[่้๊๋]*ัว/g, '$1ะ'), /[ะ-ูเ-ไ]/g);
  return n + Math.max(1, v || Math.ceil(hits(w, /[ก-ฮ]/g) / 2));
}, 0);
const chars = (t) => (String(t).match(/[\p{Script=Han}\p{Script=Hangul}]|[\p{Script=Hiragana}\p{Script=Katakana}ー]|\d+/gu) || []).filter((c) => !/[ゃゅょャュョぁぃぅぇぉァィゥェォ]/.test(c)).length;
const OWN = {
  zho: chars, jpn: chars, kor: chars,
  hye: vowels('աեէըիոօև', /ու|[իյ]ա/gu),
  ell: vowels('αεηιουωάέήίόύώϊϋΐΰ', /ου|ού|αι|αί|ει|εί|οι|οί|αυ|αύ|ευ|εύ|υι/gu),
  bul: vowels('аеиоуъюя'), ukr: vowels('аеиіїоуєюя'), rus: vowels('аеёиоуыэюя'),
  pol: vowels('aeiouyąęó', /i(?=[aeouąęó])[aeouąęó]/gu),
  ron: vowels('aeiouăâî', /ea|oa|ia|ie|io|ău|au|ei|ai|oi|âi|ui/gu),
  cat: vowels('aeiouàèéíïòóúü', /[aeo][iu]|qu[ei]|gu[ei]|ia|ió/gu),
  swa: vowels('aeiou'), tur: vowels('aeıioöuü'),
  fin: vowels('aeiouyäö', /aa|ee|ii|oo|uu|yy|ää|öö|[aeouyäö]i|[aeio]u|[äö]y|ie|uo|yö/gu),
  est: vowels('aeiouõäöü', /aa|ee|ii|oo|uu|õõ|ää|öö|üü|[aeouõäöü]i|[aeio]u|[aeoäõ]e/gu),
  eus: vowels('aeiou', /[aeo]i|[ae]u/gu),
  lav: vowels('aāeēiīouū', /ai|au|ei|ie|iu|ui|oi/gu),
  lit: vowels('aąeęėiįyouųū', /ai|au|ei|ie|iu|ui|uo|ią|ių|io|ia|iau/gu),
  dan: vowels('aeiouyæøå', /[aeouøy]j/gu), nor: vowels('aeiouyæøå', /ei|øy|au|ai/gu), swe: vowels('aeiouyåäö'),
  isl: vowels('aáeéiíoóuúyýæö', /au|ei|ey/gu),
  gle: (t) => sum(t, (w) => hits(w, /[aeiouáéíóú]+/gu)),
  ara: abjad, fas: abjad, heb: abjad, urd: abjad, tha: thai,
  hin: indic(true), pan: indic(true), guj: indic(true), ben: indic(true), nep: indic(false), sin: indic(false),
  tam: indic(false),
};
const APPROXIMATE = new Set(['jpn', 'ara', 'fas', 'heb', 'urd', 'tha', 'hin', 'pan', 'guj', 'ben', 'nep', 'sin', 'tam', 'gle']);
const base = (lang) => String(lang || '').split(/[-_]/)[0].toLowerCase();
const langsOf = (course) => course.split('_for_').map(base);
function syllables(text, lang) {
  const l = base(lang);
  if (OWN[l]) return OWN[l](text);
  // The shared English counter drops digits; every counter here gives a number one.
  if (hasSyllableCounter(l)) return countSyllables(String(text).replace(/\d+/g, ' '), l) + hits(String(text), /\d+/g);
  throw new Error(`no syllable count for '${l}': add one to size.cjs`);
}
/** Syllables on each side of one [target, known] pair. */
const sizeOf = (course, [target, known]) => { const [t, k] = langsOf(course); return [syllables(target, t), syllables(known, k)]; };
/** The pieces of one turn over size on either side: [{ i, target, known, sizes }]. */
const overSize = (course, pieces) => pieces.map((p, i) => ({ i, target: p[0], known: p[1], sizes: sizeOf(course, p) })).filter((x) => Math.max(...x.sizes) > MAX_SYLLABLES);
// NO CLIP HOLDS TWO SENTENCES, in any scene, on either side, whatever its reason (Tom 2026-12-29: "these should never have
// sentences that are run on ones"). An end is . ! ? (or its Chinese, Japanese, Indic, Urdu, Arabic or Armenian mark) with more
// words after it; an ellipsis only before a capital, because some pods write a pause inside a sentence that way. Thai writes no
// sentence end, so there the other side's count decides.
const TITLES = /(?<![\p{L}])(?:Mr|Mrs|Ms|Dr|St|Sr|Sra|Fr|Hr|bzw|Nr)\.$/u;
function sentenceList(text, lang) {
  let t = String(text || '').trim();
  if (base(lang) === 'hye') t = t.replace(/:/g, '։');
  const out = [];
  for (const x of t.split(/(?<=[.!?؟։]["'»”’)]*)\s+(?=["'«“‘(¿¡]*[\p{Lu}\p{Lo}\p{N}])|(?<=[。！？।۔]["'」』”]*)\s*|(?<=…)\s+(?=\p{Lu})/u)) {
    if (!/[\p{L}\p{N}]/u.test(x)) continue;
    if (out.length && TITLES.test(out[out.length - 1])) out[out.length - 1] += ` ${x}`; else out.push(x);
  }
  return out;
}
const twoSentences = (course, [target, known]) => { const [t, k] = langsOf(course); return sentenceList(target, t).length > 1 || sentenceList(known, k).length > 1; };
// FROM SCENE 11 the learner has the thread, so a full sentence stays one clip and the 6 syllables above do not apply. A LONG
// sentence is cut at the ends of its phrases (Tom 2026-12-29). Long is over LONG_SYLLABLES on the English side, so a turn is
// cut in the same places in every course; with no English side, on the shorter one. A phrase is at least MIN_PHRASE syllables,
// so "Yes, it overlooks the garden." is never cut at its comma.
const LAST_SMALL_SCENE = 10, LONG_SYLLABLES = 12, MIN_PHRASE = 4;
const PHRASE_END = /[,;:—–،、，]\s*|\s-\s/gu;
const PHRASE_END_EN = /(?:[,;:—–]|\s-)\s*|(?<!\bas)\s+(?=(?:and|but|or|because|so|if|when|that|where|who|while|as|how|what|than|until|since|before|after)\s)/giu;
function phrases(text, lang) {
  const out = []; let from = 0;
  for (const m of String(text).matchAll(base(lang) === 'eng' ? PHRASE_END_EN : PHRASE_END)) {
    const to = m.index + m[0].length;
    if (syllables(text.slice(from, to), lang) < MIN_PHRASE || syllables(text.slice(to), lang) < MIN_PHRASE) continue;
    out.push(text.slice(from, to).trim()); from = to;
  }
  return [...out, text.slice(from).trim()];
}
/** The phrases a long sentence could be cut into, or null when the piece is not long or has no phrase end inside it. */
function longPhrases(course, piece) {
  const langs = langsOf(course), sizes = sizeOf(course, piece), eng = langs.indexOf('eng');
  const side = eng >= 0 ? eng : sizes[0] <= sizes[1] ? 0 : 1;
  if (sizes[side] <= LONG_SYLLABLES) return null;
  const ps = phrases(piece[side], langs[side]);
  return ps.length > 1 ? ps : null;
}
/** Why a turn's pieces are refused on size, in words; [] when they stand. A piece is [target, known, ...]; why[i] is its reason. */
function sizeFaults(course, pieces, why = [], scene = 1) {
  return pieces.flatMap((p, i) => {
    const at = `piece ${i} "${p[0]}" / "${p[1]}"`;
    if (twoSentences(course, p)) return [`${at} holds more than one sentence: cut it at the sentence end`];
    if (why[i]) return [];
    if (scene > LAST_SMALL_SCENE) { const ps = longPhrases(course, p); return ps ? [`${at} is a long sentence (over ${LONG_SYLLABLES} syllables) with a phrase end inside: ${ps.join(' / ')}`] : []; }
    const sizes = sizeOf(course, p);
    return Math.max(...sizes) > MAX_SYLLABLES ? [`${at} is ${sizes.join(' and ')} syllables, over ${MAX_SYLLABLES}, with no reason it cannot be shorter`] : [];
  });
}
module.exports = { sizeFaults, sentenceList, twoSentences, longPhrases, MAX_SYLLABLES, LONG_SYLLABLES, LAST_SMALL_SCENE, APPROXIMATE, syllables, sizeOf, overSize, langsOf };
