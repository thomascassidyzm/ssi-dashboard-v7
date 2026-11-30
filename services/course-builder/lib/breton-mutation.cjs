/**
 * BRETON INITIAL MUTATION = THE SAME TAUGHT WORD (Kai, course owner, 2026-11-30 ~12:52Z, canon K29/P2):
 *   Asked "Extend the 'mutated form = same taught word' rule from Welsh to Breton?" — "Y".
 *   His reason, as put to him: "Gomz is komz, so a learner who has been taught komz already knows it,
 *   and that's exactly the reasoning behind the Welsh rule." The specimen: bre_for_fra, 47 phrases
 *   the 25 Nov scan flagged only because "komz" was used after the LEGO taught "da gomz".
 *
 * NOT WELSH PARITY. Welsh folds the SOFT mutation only (welsh-mutation.cjs). Breton, as
 * commissioned, folds all FOUR mutations below. Every one is a real Breton mutation in the source:
 *   Wikipedia, "Breton mutations" (consonant mutation tables); the same tables are in
 *   Ian Press, A Grammar of Modern Breton (Mouton de Gruyter, 1986), ch. on initial mutation.
 *
 *   radical   soft (lenition)   hard (provection)   spirant   mixed
 *   p         b                 -                   f         -
 *   t         d                 -                   z         -
 *   k         g                 -                   c'h       -
 *   b         v                 p                   -         v
 *   d         z                 t                   -         t
 *   g         c'h               k                   -         c'h
 *   gw        w                 kw                  -         w
 *   m         v                 -                   -         v
 *
 * c'h and ch are single letters (never split, never mutated: no row starts with c). gw is its own
 * initial: a gw- word takes the gw row, never the g row.
 *
 * DIRECTION AND AMBIGUITY (the commission: "recognition is from the TAUGHT base form to the mutated
 * surface form only — never accept a word whose de-mutation is ambiguous with an untaught base
 * unless that base is the taught one"). From each TAUGHT form t the accepted surface forms are:
 *   1. t itself and every mutation of t (t read as a radical: taught komz licenses gomz, c'homz);
 *   2. if t can itself be the mutation of exactly ONE other radical r, then r and every mutation of
 *      r (taught gomz licenses komz and c'homz — the 25 Nov specimen, where the LEGO taught the
 *      mutated form and the phrase used the radical).
 * When t's de-mutation is ambiguous (v- from b- or m-, z- from d- or t-, c'h- from g- or k-) step 2
 * is skipped: taught "vat" licenses neither "bat" nor "mat" — a word that only LOOKS like a radical
 * of a taught mutated form stays untaught unless it is itself taught. Two forms never meet at a
 * radical neither side shows (the looser scan tolerance of cs #342·AL did that).
 *
 * FRENCH LOOK-ALIKE GUARD (cs #567): a common French function word never passes AS A MUTATION.
 * The specimen: "fin de sizhun" in bre_for_fra — "de" (French, leaked into the Breton) was
 * accepted as the soft mutation of the taught Breton "te" in 4 rows, hiding the leak. The guard is
 * a short fixed list (FRENCH_FUNCTION_WORDS) rather than a length floor, because short real Breton
 * mutations must keep passing (va from ma, vo from bo). A listed word that is itself taught still
 * counts — the guard only stops it arriving through the mutation tables.
 *
 * KNOWN HAZARD, kept because the ruling names the mutation and the tables are mechanical: a short
 * untaught Breton-looking word of mutation shape is accepted (taught "da" licenses "ta", "za").
 * The nightly scan counts every word accepted only by this rule
 * (untaught_target_mutation_only, info) so what it waves through stays auditable.
 *
 * Applies only to courses whose TARGET is Breton ("bre_…"); every other course is untouched.
 */
'use strict';

// radical initial -> [mutated initial, mutation name]; longest initial first (gw before g).
const MUTATIONS = [
  ['gw', [['w', 'soft'], ['kw', 'hard'], ['w', 'mixed']]],
  ['p', [['b', 'soft'], ['f', 'spirant']]],
  ['t', [['d', 'soft'], ['z', 'spirant']]],
  ['k', [['g', 'soft'], ["c'h", 'spirant']]],
  ['b', [['v', 'soft'], ['p', 'hard'], ['v', 'mixed']]],
  ['d', [['z', 'soft'], ['t', 'hard'], ['t', 'mixed']]],
  ['g', [["c'h", 'soft'], ['k', 'hard'], ["c'h", 'mixed']]],
  ['m', [['v', 'soft'], ['v', 'mixed']]],
];

function isBretonTarget(courseCode) {
  return typeof courseCode === 'string' && courseCode.startsWith('bre_');
}

// French function words that a Breton mutation table could otherwise produce (de/du/des from te/tu/tes).
// le/la/les/et cannot be produced by any table today; they are listed so the guard reads as the rule it is.
const FRENCH_FUNCTION_WORDS = new Set(['de', 'du', 'des', 'le', 'la', 'les', 'et']);

const norm = (w) => String(w || '').normalize('NFC').toLowerCase().replace(/[’‘`´]/g, "'");

/** The radical initial of a word, or null when it starts with no mutable consonant (c'h / ch / a vowel / …). */
function radicalInitial(w) {
  for (const [r] of MUTATIONS) if (w.startsWith(r)) return r;
  return null;
}

/** Every mutated form of `word` read as a radical, as a Set (the word itself not included). */
function bretonMutations(word) {
  const w = norm(word);
  const out = new Set();
  const r = radicalInitial(w);
  if (!r || w.length <= r.length) return out;
  for (const [m] of MUTATIONS.find(([x]) => x === r)[1]) out.add(m + w.slice(r.length));
  return out;
}

/** Every OTHER radical `word` could be the mutation of (word itself excluded). */
function bretonRadicalsOf(word) {
  const w = norm(word);
  const out = new Set();
  for (const [r, ms] of MUTATIONS) {
    for (const [m] of ms) {
      // gw- read back through k->g gives kw- (soft of kw), the same answer the kw row gives: no special case
      if (w.startsWith(m) && w.length > m.length) out.add(r + w.slice(m.length));
    }
  }
  out.delete(w);
  return out;
}

/** Every surface form a taught form licenses (itself included) — rules 1 and 2 above. */
function bretonLicensedForms(taught) {
  const t = norm(taught);
  const out = new Set([t, ...bretonMutations(t)]);
  const radicals = bretonRadicalsOf(t);
  if (radicals.size === 1) {
    const [r] = radicals;
    out.add(r);
    for (const m of bretonMutations(r)) out.add(m);
  }
  for (const f of FRENCH_FUNCTION_WORDS) if (f !== t) out.delete(f);
  return out;
}

/** True when `surface` is the taught form `taught` or a form it licenses under the ruling. */
function isBretonMutationOf(taught, surface) {
  return bretonLicensedForms(taught).has(norm(surface));
}

module.exports = { MUTATIONS, FRENCH_FUNCTION_WORDS, isBretonTarget, bretonMutations, bretonRadicalsOf, bretonLicensedForms, isBretonMutationOf };
