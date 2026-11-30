/**
 * BRETON SOFT MUTATION = THE SAME TAUGHT WORD; HARDER MUTATIONS ARE NEW (Kai, course owner,
 * 2026-11-30, canon K29/P2).
 *   12:52Z — asked "Extend the 'mutated form = same taught word' rule from Welsh to Breton?": "Y"
 *   ("Gomz is komz, so a learner who has been taught komz already knows it").
 *   12:57Z — REFINED, superseding the plain reading: like Welsh, a SIMPLE SOFTENING (soft mutation,
 *   e.g. k->g komz/gomz) always counts as the same taught word. Harder mutations where the sound
 *   changes significantly (spirant, hard/provection, mixed, and any that change the sound a lot)
 *   must NOT be waved through: they count as new until that mutation type has been introduced, or
 *   later in the course once the learner has practised that type with introduced words.
 * The specimen: bre_for_fra 25 Nov, 47 phrases flagged because "komz" followed a taught "da gomz".
 *
 * Source for the tables (Wikipedia, "Breton mutations"; Ian Press, A Grammar of Modern Breton,
 * Mouton de Gruyter 1986, initial mutation):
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
 * ONLY THE SOFT COLUMN LICENSES (bretonLicensedForms). The other three are listed so the scan can
 * say WHICH harder mutation a flagged word is (bretonHarderLinks) — they never clear a word.
 * Note: mixed b->v, g->c'h, gw->w, m->v are spelled exactly like the soft forms, so on the page
 * they read as soft and are accepted; only mixed d->t is distinguishable (and equals hard d->t).
 * Taste call for Kai: soft g->c'h is a stop-to-fricative change, arguably "a lot"; it is kept
 * because his ruling names the soft mutation as a whole.
 *
 * "Until that mutation type has been introduced": nothing in the course data marks a mutation
 * type as introduced, so the checker cannot see it. Harder mutations are therefore ALWAYS new here
 * (the strict side); the scan tags them by type for a person to judge.
 *
 * c'h and ch are single letters (never split, never mutated: no row starts with c). gw is its own
 * initial: a gw- word takes the gw row, never the g row.
 *
 * DIRECTION AND AMBIGUITY. From each TAUGHT form t the accepted surface forms are:
 *   1. t and its soft mutation (taught komz -> gomz);
 *   2. if t can be the soft mutation of exactly ONE radical r, then r and r's soft form (taught
 *      gomz -> komz: the 25 Nov specimen), and any form from step 1 that is also a harder mutation
 *      of r is withdrawn (gomz -/-> c'homz: mutations do not stack). v- (from b- or m-) is ambiguous, so taught "vat"
 *      licenses neither "mat" nor "bat". A word that only LOOKS soft-mutated, with no taught base,
 *      stays untaught.
 * KNOWN HAZARD, inherent in spelling: a pair like gomz/komz or dor/tor reads BOTH ways — gomz as
 * the soft form of komz, or komz as the hard form of gomz. Rule 2 takes the soft reading, which
 * is what clears the specimen; the same rule therefore lets a taught radical "dor" license "tor"
 * (and gwir -> kwir, c'hoant -> goant). Nothing at the level of spelling can tell the two apart.
 * KNOWN HAZARD: a short untaught word of soft-mutation shape is accepted (taught "te" licenses
 * "de"); the nightly scan lists every word accepted this way (info.untaught_target_mutation_only).
 *
 * Applies only to courses whose TARGET is Breton ("bre_…"); every other course is untouched.
 */
'use strict';

// radical initial -> [mutated initial, mutation type]; longest initial first (gw before g).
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
const LICENSING = new Set(['soft']); // Kai 2026-11-30 12:57Z: soft only

function isBretonTarget(courseCode) {
  return typeof courseCode === 'string' && courseCode.startsWith('bre_');
}

const norm = (w) => String(w || '').normalize('NFC').toLowerCase().replace(/[’‘`´]/g, "'");

function radicalInitial(w) {
  for (const [r] of MUTATIONS) if (w.startsWith(r)) return r;
  return null;
}

/** Map surface form -> Set of mutation types, for `word` read as a radical (word itself excluded). */
function mutationsOf(word, types) {
  const w = norm(word);
  const out = new Map();
  const r = radicalInitial(w);
  if (!r || w.length <= r.length) return out;
  for (const [m, type] of MUTATIONS.find(([x]) => x === r)[1]) {
    if (types && !types.has(type)) continue;
    const f = m + w.slice(r.length);
    if (!out.has(f)) out.set(f, new Set());
    out.get(f).add(type);
  }
  return out;
}

/** Map radical -> Set of types: every radical `word` could be a mutation of (word itself excluded). */
function radicalsOf(word, types) {
  const w = norm(word);
  const out = new Map();
  for (const [r, ms] of MUTATIONS) {
    for (const [m, type] of ms) {
      if (types && !types.has(type)) continue;
      if (!w.startsWith(m) || w.length <= m.length) continue;
      const x = r + w.slice(m.length);
      if (x === w) continue;
      if (!out.has(x)) out.set(x, new Set());
      out.get(x).add(type);
    }
  }
  return out;
}

/** The soft mutation(s) of `word` read as a radical, as a Set. */
function bretonMutations(word) { return new Set(mutationsOf(word, LICENSING).keys()); }

/** Every surface form a taught form licenses (itself included): soft only, rules 1 and 2 above. */
function bretonLicensedForms(taught) {
  const t = norm(taught);
  const out = new Set([t, ...bretonMutations(t)]);
  const radicals = radicalsOf(t, LICENSING);
  if (radicals.size === 1) {
    const [r] = radicals.keys();
    out.add(r);
    for (const m of bretonMutations(r)) out.add(m);
    // Mutations do not stack: when t reads as the soft form of r, a "soft form of t" that is also a
    // HARDER mutation of r is that harder mutation and stays new (taught gomz does not license
    // c'homz, the spirant of komz). Cost, on the strict side: a real radical d-/g- word loses its own
    // soft form when it could also be a soft form (taught "dor" does not license "zor").
    for (const [f, types] of mutationsOf(r)) if ([...types].some((x) => !LICENSING.has(x)) && f !== r && f !== t) out.delete(f);
  }
  return out;
}

/** True when `surface` is the taught form or a soft-mutation form it licenses. */
function isBretonMutationOf(taught, surface) {
  return bretonLicensedForms(taught).has(norm(surface));
}

/**
 * NOT a licence — a label. Map surface -> Set of HARDER types (hard / spirant / mixed) linking it to
 * the taught form, for forms bretonLicensedForms does NOT accept: taught as radical (dor -> tor
 * hard), or taught as a harder mutation of its radical (zad <- tad spirant, so "tad" is labelled).
 */
function bretonHarderLinks(taught) {
  const t = norm(taught);
  const ok = bretonLicensedForms(t);
  const out = new Map();
  // The most direct link labels a form; a later, longer path never adds to it.
  const put = (f, types) => {
    const hard = [...types].filter((x) => !LICENSING.has(x));
    if (f === t || ok.has(f) || out.has(f) || !hard.length) return;
    out.set(f, new Set(hard));
  };
  const rads = radicalsOf(t);
  const softRads = radicalsOf(t, LICENSING);
  // t is a soft form of one radical (gomz <- komz): its forms are that radical's, labelled first (c'homz: spirant)
  if (softRads.size === 1) for (const [r] of softRads) for (const [f, ftypes] of mutationsOf(r)) put(f, ftypes);
  for (const [f, types] of mutationsOf(t)) put(f, types);     // t as radical: dor -> zor (spirant via tor), penn -> fenn
  for (const [r, types] of rads) put(r, types);               // t as a harder mutation: zad <- tad (spirant)
  for (const [r] of rads) for (const [f, ftypes] of mutationsOf(r)) put(f, ftypes); // other sibling forms
  return out;
}

module.exports = { MUTATIONS, LICENSING, isBretonTarget, bretonMutations, bretonLicensedForms, isBretonMutationOf, bretonHarderLinks };
