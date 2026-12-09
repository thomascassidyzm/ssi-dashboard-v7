// services/shared/debut-practice.cjs
//
// EVERY DEBUT LEGO HAS PRACTICE PHRASES (Tom, 2026-09-30 10:35Z): "If a LEGO is
// debuted - ie is_new = true - it NEEDS phrases when it is new, when it is
// introduced. If it is not new it has no introduction and so it does not need any
// practice phrases."
//
// Why the flag decides it: the learning app builds a round ONLY for an is_new LEGO
// and every review pool draws from those rounds (canon P25, verified in
// generateLearningScript.ts). So a debut with no USE phrase is presented and then
// never enters spaced repetition, and a not-new LEGO's basket is never played at all.
//
// What BLOCKS (the release gate, the sweep exit check) — ONE thing:
//   - UNPRACTISED  — a debut whose seed-position floor asks for phrases and which has
//                    no real practice phrase at all: no BUILD and no USE row beyond the
//                    bare LEGO itself. Nothing exempts it — not even a later sibling's USE
//                    that contains it (job #909: that exemption let 49 Irish debuts with
//                    zero real rows through, e.g. gle S0053L01-L04).
// BUILD OR USE COUNTS (Tom, 2026-09-30 11:14Z, job #910): "Let's not make an artificial
// boundary cause meaningful problems in accounting." ita_for_eng S0001L02 parlare has
// BUILD "voglio parlare" with audio; #906's NO_USE block counted it missing. A debut with
// BUILD rows and no USE is practised — it is reported (THIN, noUse:true), never blocked.
// A row whose target IS the bare LEGO never counts — it is the LEGO, not practice
// of it (phrase-structure.cjs partitionBareLegoPhrases, the same rule the writers use).
// CARRIED is a REPORT, never an exemption: a BUILD-only debut whose LEGO appears, as whole
// words, inside a USE phrase of a LATER new LEGO of the same seed (P7 — fragments first,
// the sentence arrives with the next LEGO; ita_for_eng S0190L01 inside S0190L02U08) says so
// with carried_by, so a reader can tell a P7 basket from a basket a cut emptied of USE.

// WRITE-TIME GUARD (job #912, Tom 11:35Z: live courses "can't ever move off being alive", so a status
// gate never fires for them): the DATABASE refuses, at commit, any write on any course that MAKES a
// debut unpractised — trigger debut_keeps_practice, database/migrations/20260930_debut_practice_guard.sql,
// the SQL twin of UNPRACTISED below, pinned to it by services/shared/debut-practice-guard.db.test.js.
// Debuts already empty are grandfathered there and named daily by tools/qa/debut-practice/nightly.cjs.

// What is REPORTED and never blocks: a debut below its full floor but not empty
// (THIN — canon P10/P23, Kai's ruling that coverage counts stay warnings), a not-new
// LEGO carrying phrases nobody hears (DARK — P25), and is_new flags that disagree
// with first appearance. Few phrases at course start is normal; the floor ramp is
// phrase-structure.cjs phraseFloor and nothing here restates it.

const { phraseFloor, isBareLegoPhrase } = require('../course-builder/lib/phrase-structure.cjs');
const { normalizeForContainment } = require('../course-builder/lib/text-normalization.cjs');
const { loadRunningOrder, orderKey } = require('./running-order.cjs');
const { readAllPages } = require('./paged-read.cjs');

const normPair = (s) => String(s || '').toLowerCase()
  .replace(/[’`]/g, "'")
  .replace(/[.,!?;:"«»¿¡。？！，、()\-–—]+/g, ' ')
  .replace(/\s+/g, ' ').trim();

const legoIdOf = (l) => l.lego_id || `S${String(l.seed_number).padStart(4, '0')}L${String(l.lego_index).padStart(2, '0')}`;

// Whole-word containment on the normalised text: the LEGO's words appear contiguously in the
// phrase, bounded by spaces or the ends. normalizeForContainment already folds punctuation.
// Scripts written without spaces (Chinese, Japanese, Thai) have no word boundary to test, so
// there the containment is plain.
const UNSPACED_SCRIPT = /[\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF]/;
function containsWholeWords(phrase, lego) {
  const p = ` ${phrase} `.replace(/\s+/g, ' ');
  const l = String(lego || '').replace(/\s+/g, ' ').trim();
  if (l === '') return false;
  return UNSPACED_SCRIPT.test(l) ? p.includes(l) : p.includes(` ${l} `);
}

/** The first USE phrase of a LATER new LEGO of the same seed that contains this LEGO as whole words. */
function carrierOf(lego, seedUses) {
  const lt = normalizeForContainment(lego.target_text || '');
  return (seedUses || []).find((u) => u.lego_index > lego.lego_index && containsWholeWords(u.t, lt)) || null;
}

/**
 * Pure audit of one course.
 * @param {Array} legos    rows {seed_number, lego_index, is_new, known_text, target_text[, lego_id]}
 * @param {Array} phrases  rows {seed_number, lego_index, phrase_role, target_text} (components are ignored)
 * @param {object} [opts]
 * @param {object|null} [opts.order]  the course's running order (services/shared/running-order.cjs),
 *   when it has one: LEGOs are walked in running order and seeds dropped from it are not audited
 *   (job #949). Omitted/null = seed-number order, as always.
 * @returns {{debuts, blocking, thin, dark, isNew:{repeatNew, firstNotNew, neverDebuted}}}
 */
function auditDebutPractice(legos, phrases, { order = null } = {}) {
  const byLego = new Map();
  for (const p of phrases || []) {
    if (p.phrase_role !== 'build' && p.phrase_role !== 'use') continue;
    const k = `${p.seed_number}:${p.lego_index}`;
    if (!byLego.has(k)) byLego.set(k, []);
    byLego.get(k).push(p);
  }

  const ordered = [...(legos || [])]
    .filter((l) => !order || order.positionOf.has(l.seed_number))
    .sort((a, b) => orderKey(order, a.seed_number) - orderKey(order, b.seed_number) || a.lego_index - b.lego_index);
  const blocking = [];
  const thin = [];
  const dark = [];
  let debuts = 0;

  // USE rows of each seed's NEW LEGOs, for the carried-by-a-later-sibling test below.
  const seedUse = new Map();
  for (const l of ordered) {
    if (!l.is_new) continue;
    if (!seedUse.has(l.seed_number)) seedUse.set(l.seed_number, []);
    for (const p of byLego.get(`${l.seed_number}:${l.lego_index}`) || []) {
      if (p.phrase_role === 'use') seedUse.get(l.seed_number).push({ lego_index: l.lego_index, id: p.id, t: normalizeForContainment(p.target_text || '') });
    }
  }

  for (const l of ordered) {
    const rows = byLego.get(`${l.seed_number}:${l.lego_index}`) || [];
    const practising = rows.filter((p) => !isBareLegoPhrase(p.target_text, l.target_text));
    const build = practising.filter((p) => p.phrase_role === 'build').length;
    const use = practising.filter((p) => p.phrase_role === 'use').length;
    const bare = rows.length - practising.length;
    const entry = {
      lego_id: legoIdOf(l), seed_number: l.seed_number, lego_index: l.lego_index,
      known_text: l.known_text, target_text: l.target_text, build, use, bare,
    };
    if (!l.is_new) {
      if (rows.length) dark.push({ ...entry, rows: rows.length });
      continue;
    }
    debuts += 1;
    const { minBuild, minUse } = phraseFloor(l.seed_number, l.lego_index);
    entry.minBuild = minBuild; entry.minUse = minUse;
    // CARRIED (reported, never exempting — see the header): whole-word containment, so a
    // debut "a" is not carried by "cat", and only a debut that already has real practice.
    const carrier = use === 0 && build > 0 ? carrierOf(l, seedUse.get(l.seed_number)) : null;
    if (carrier) entry.carried_by = carrier.id || `L${String(carrier.lego_index).padStart(2, '0')}`;
    if (minBuild + minUse > 0 && build + use === 0) blocking.push({ ...entry, reason: 'UNPRACTISED' });
    else if (build < minBuild || use < minUse) thin.push(minUse > 0 && use === 0 ? { ...entry, noUse: true } : entry);
  }

  // is_new against first appearance: one debut per distinct known/target pair, at its first row.
  const groups = new Map();
  for (const l of ordered) {
    const k = `${normPair(l.known_text)}\u0000${normPair(l.target_text)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  const repeatNew = [];
  const firstNotNew = [];
  const neverDebuted = [];
  for (const rows of groups.values()) {
    const first = rows[0];
    const anyNew = rows.some((r) => r.is_new);
    // every debut after the pair's FIRST debut is a repeat; a single late debut is firstNotNew below
    const news = rows.filter((r) => r.is_new);
    news.slice(1).forEach((r) => repeatNew.push({
      lego_id: legoIdOf(r), known_text: r.known_text, target_text: r.target_text, first_debut: legoIdOf(news[0]),
    }));
    if (!first.is_new) {
      const later = rows.find((r) => r.is_new);
      (anyNew ? firstNotNew : neverDebuted).push({
        lego_id: legoIdOf(first), known_text: first.known_text, target_text: first.target_text,
        ...(later ? { debuts_at: legoIdOf(later) } : {}),
      });
    }
  }

  return { debuts, blocking, thin, dark, isNew: { repeatNew, firstNotNew, neverDebuted } };
}

// Pages through services/shared/paged-read.cjs: empty-page stop, error wrapped
// in a real Error, order on id appended behind the caller's own order clause.
const pageAll = (query) => readAllPages(query, { pageSize: 1000 });

/** Read one course (optionally only some seeds) and audit it. */
async function checkCourseDebutPractice(supabase, courseCode, { seeds = null } = {}) {
  const scoped = (q) => (seeds && seeds.length ? q.in('seed_number', seeds) : q);
  const legos = await pageAll(() => scoped(supabase.from('course_legos')
    .select('lego_id,seed_number,lego_index,is_new,known_text,target_text')
    .eq('course_code', courseCode))
    .order('seed_number').order('lego_index'));
  // Read in seed windows along the (course_code, seed_number, lego_index, position)
  // unique index: one OFFSET walk over a 20k-row course, or a keyset walk on the
  // text primary key, both hit the statement timeout (measured on ita_for_eng,
  // 2026-09-30).
  const phrases = [];
  const seedNums = [...new Set(legos.map((l) => l.seed_number))].sort((a, b) => a - b);
  const WINDOW = 20;
  for (let i = 0; i < seedNums.length; i += WINDOW) {
    const win = seedNums.slice(i, i + WINDOW);
    const rows = await pageAll(() => supabase.from('course_practice_phrases')
      .select('id,seed_number,lego_index,position,phrase_role,target_text')
      .eq('course_code', courseCode).in('seed_number', win).in('phrase_role', ['build', 'use'])
      .order('seed_number').order('lego_index').order('position'));
    phrases.push(...rows);
  }
  const audit = auditDebutPractice(legos, phrases, { order: await loadRunningOrder(supabase, courseCode) });
  // A seed-scoped read cannot see first appearances elsewhere in the course.
  if (seeds && seeds.length) audit.isNew = null;
  return { courseCode, seeds: seeds || null, ...audit };
}

/** Statuses a learner can reach — the transition the release gate guards. */
const LEARNER_FACING = new Set(['beta', 'released', 'live']);

/**
 * THE RELEASE GATE. A course cannot be moved to beta or live while any debut LEGO
 * has no real practice phrase (BUILD or USE, never the bare LEGO). Demotion (to draft/testing) is never gated.
 * Returns {allowed, blocking, thinCount, darkCount}.
 */
// NAMED EXEMPTIONS (Aran's GO 2026-12-09 12:04Z, job #821): debut-practice-exemptions.json lists, per
// course, the exact LEGO ids a human ruled may go live unpractised (Welsh v2's PARITY debuts — v1 has the
// same gaps). Only those ids are lifted; every other unpractised debut still blocks. The gate reports what
// it lifted, so the route can log it. Re-read on every call: removing an id needs no restart.
function releaseExemptions(courseCode) {
  try {
    const raw = require('fs').readFileSync(require('path').join(__dirname, 'debut-practice-exemptions.json'), 'utf8');
    const ids = (JSON.parse(raw).courses || {})[courseCode];
    return new Set(Array.isArray(ids) ? ids : []);
  } catch { return new Set(); }
}

async function releaseGate(supabase, courseCode, targetStatus) {
  if (!LEARNER_FACING.has(String(targetStatus))) return { allowed: true, gated: false };
  const audit = await checkCourseDebutPractice(supabase, courseCode);
  const exempt = releaseExemptions(courseCode);
  const blocking = audit.blocking.filter(b => !exempt.has(b.lego_id));
  const exempted = audit.blocking.filter(b => exempt.has(b.lego_id)).map(b => b.lego_id);
  return {
    allowed: blocking.length === 0,
    gated: true,
    debuts: audit.debuts,
    blocking,
    exempted,
    thinCount: audit.thin.length,
    darkCount: audit.dark.length,
  };
}

function describeBlocking(b) {
  const why = `no practice phrase at all${b.bare ? ` (${b.bare} bare-LEGO row(s) not counted)` : ''}`;
  return `${b.lego_id} "${b.known_text}" → "${b.target_text}": ${why}`;
}

module.exports = {
  auditDebutPractice, checkCourseDebutPractice, releaseGate, releaseExemptions, describeBlocking, normPair, LEARNER_FACING, containsWholeWords,
};
