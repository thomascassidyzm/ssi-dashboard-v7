/**
 * PHRASE v4, PER LEGO — the door builders call (job #544; Tom 2026-10-14: "phrase v4 is THE phrase builder").
 *
 *   POST /api/phrases/v4/generate/:courseCode  {seed, lego, lego_known?, lego_target?, lego_type?, seed_legos?}
 *
 * seed_legos (OPTIONAL; cs #728, the Slovak build stuck at seed 53): [{lego_index, known, target, type}],
 * the requested seed's EARLIER LEGOs that are not saved yet. A builder asks per LEGO before it submits the
 * seed, so without this the gates call "she wanted | chcela" (L01) untaught while writing L04's phrases.
 * The listed LEGOs count as known — target vocabulary, known-side English and the prompt's AVAILABLE list —
 * exactly as POST /api/seed/complete counts a seed's own LEGOs on save: EARLIER siblings only (canon P2,
 * "never a later sibling, no forward references"). It cannot widen that: an entry at or after the requested
 * index, one naming another seed_number, a duplicate, a target not inside this seed's own target sentence,
 * or one that contradicts a saved LEGO at that index is answered 400 BAD_SEED_LEGOS, before any model call.
 * Absent or [] = the door behaves exactly as before. A hold (below) recorded without seed_legos does not
 * block a request that carries them: it is a different request (lib/phrase-holds.cjs holdKey).
 *
 * The same request and the same response shape as POST /api/phrases/v3/generate (so a builder's
 * switch is one word in a URL): { ok, blocked, model, build[], use[], gate, score, attempts… }, plus
 *   pipeline: 'v4'
 *   v4:       { frames, frames_available, distinct_frames, per_phrase[] }   what was checked, and what was NOT
 *   staged_rows: the passed set in the shape POST /api/admin/phrase-v4/gap-fill takes, to land an
 *             existing course's LEGO with a preview, an undo file and (on a live course) Tom's go.
 * WRITES NOTHING. Logic and why: lib/phrase-generation-v4.cjs.
 *
 * Welsh is answered 409 WELSH_EXCLUDED (r-2026-09-27): its builders keep the v3 door.
 *
 * NO PACE HOLD (#477·AR; r-2026-11-19-no-pauses-the-pace-rulebook-never). This door once answered 429
 * WEEKLY_PACE while every SSi account was ahead of its weekly share (#412·AD); on 8 Dec 07:10Z that paused
 * Kai's glg/hin/pol/hrv builds for nearly five hours. Tom's ruling: pacing only steers WHICH account new work
 * goes to, it never pauses a job. The account choice lives in claude-config.cjs pickSpawnAccount (the spawn
 * this door makes); a refusal on a real usage limit is handled by the CLI retry and the builder's usage_limit
 * resume. "unpaced" in a request body is accepted and ignored.
 *
 * THE SPAWN CAP AND THE HOLD (#422·AD). Every Opus call this door makes waits for a slot in one cap shared
 * by every course build (lib/phrase-spawn-gate.cjs): over the cap a request QUEUES, it is never refused, and
 * one whose caller hangs up while queued is dropped unspent. A LEGO the gate refuses after its one retry is
 * HELD (lib/phrase-holds.cjs): the next ask for the same LEGO answers HELD_FOR_REVIEW with no model call,
 * until a person sends "retry_held": true. GET /api/phrases/held/:courseCode lists the holds.
 */
module.exports = function phrasesV4Routes(ctx) {
  const express = require('express');
  const router = express.Router();
  const { generateLegoPhrasesV4 } = require('../lib/phrase-generation-v4.cjs');
  const { PHRASE_MODEL } = require('../lib/phrase-generation.cjs');
  const { phraseSpawnGate, callerGoneSignal } = require('../lib/phrase-spawn-gate.cjs');
  const { phraseHolds, isGateRefusal, heldAnswer } = require('../lib/phrase-holds.cjs');
  const { parseSeedLegos } = require('../lib/phrase-generation-v4.cjs');

  router.get('/phrases/held/:courseCode', (req, res) => {
    const holds = phraseHolds().list(req.params.courseCode);
    res.json({ ok: true, course_code: req.params.courseCode, count: holds.length, holds, spawn_gate: phraseSpawnGate.stats() });
  });

  // cs #344: accepted sets that missed a variety floor, for a person to look at. Not holds.
  router.get('/phrases/flagged/:courseCode', (req, res) => {
    const flags = phraseHolds().listFlags(req.params.courseCode);
    res.json({ ok: true, course_code: req.params.courseCode, count: flags.length, flags });
  });

  router.post('/phrases/v4/generate/:courseCode', async (req, res) => {
    const courseCode = req.params.courseCode;
    const body = req.body || {};
    if (/^cym/.test(courseCode)) return res.status(409).json({ ok: false, code: 'WELSH_EXCLUDED', error: 'Welsh is excluded from phrase v4 (r-2026-09-27): use POST /api/phrases/v3/generate' });
    const seed = Number(body.seed);
    const lego = Number(body.lego ?? body.lego_index ?? 1);
    if (!Number.isInteger(seed) || seed < 1) return res.status(400).json({ ok: false, error: 'seed is required (a positive integer)' });
    if (!Number.isInteger(lego) || lego < 1) return res.status(400).json({ ok: false, error: 'lego must be a positive integer' });
    if (!/^[a-z]{2,4}_for_[a-z]{2,4}$/.test(courseCode)) return res.status(400).json({ ok: false, error: 'courseCode required (e.g. fra_for_eng)' });
    // Shape-checked before the hold, so a malformed seed_legos costs nothing at any hour.
    const sl = parseSeedLegos(body.seed_legos, { seed, lego });
    if (sl.error) return res.status(400).json({ ok: false, code: sl.code, pipeline: 'v4', course_code: courseCode, seed, lego, error: sl.error });
    const seedLegos = sl.seedLegos;
    const proposedLego = (body.lego_known && body.lego_target)
      ? { known: String(body.lego_known), target: String(body.lego_target), type: String(body.lego_type || 'A').toUpperCase() } : null;
    const held = phraseHolds().find(courseCode, seed, lego, proposedLego, seedLegos);
    if (held && body.retry_held !== true) {
      console.log(`[phrases-v4] ${courseCode} S${seed}L${lego} — HELD for review since ${held.held_at}; no model call`);
      return res.json(heldAnswer(held, 'v4'));
    }
    if (held) phraseHolds().release(courseCode, seed, lego, proposedLego, req.get('x-agent-id') || 'retry_held', seedLegos);
    try {
      const result = await generateLegoPhrasesV4(ctx.supabase, courseCode, seed, lego, { proposedLego, ...(seedLegos ? { seedLegos } : {}), signal: callerGoneSignal(res) });
      const hold = isGateRefusal(result) ? phraseHolds().record(courseCode, seed, lego, proposedLego, result, 'v4', seedLegos) : null;
      // A thin-variety set is accepted and flagged for review — never held, never retried (cs #344).
      if (!result.blocked && result.varietyFlags && result.varietyFlags.length) phraseHolds().flag(courseCode, seed, lego, proposedLego, result, 'v4', seedLegos);
      const dc = result.declarationCheck;
      const declWord = !dc || !dc.checked ? '' : (dc.pass ? ' declaration PASS' : ` declaration FAIL (floors: ${dc.floor_failures.join(',')})`) + (dc.flagged ? ` FLAGGED for variety (${dc.variety_flags.join(',')})` : '');
      const dropWord = result.dropped && result.dropped.length ? ` (DROPPED ${result.dropped.length}: ${result.dropped.map((d) => `${d.role} "${d.known}" — ${d.reasons.join('; ')}`).join(' | ')})` : '';
      console.log(`[phrases-v4] ${courseCode} S${seed}L${lego} — ${result.build.length} BUILD / ${result.use.length} USE on ${result.model} in ${(result.elapsedMs / 1000).toFixed(0)}s — ${result.blocked ? (hold ? 'BLOCKED, HELD for review' : 'BLOCKED') : 'gate PASS'}${dropWord}${declWord} after ${result.attempts.length} attempt(s); v4 frames ${result.v4.frames}`);
      // ok is the gate verdict, not "the HTTP call worked" (same contract as v3).
      res.json({ ok: !result.blocked, blocked: result.blocked, model: PHRASE_MODEL, ...result, ...(hold ? { held: true, code: 'HELD_FOR_REVIEW', hold } : {}) });
    } catch (err) {
      if (err.code === 'BAD_SEED_LEGOS') return res.status(400).json({ ok: false, code: err.code, pipeline: 'v4', course_code: courseCode, seed, lego, error: err.message });
      if (err.code === 'CLIENT_GONE') { console.log(`[phrases-v4] ${courseCode} S${seed}L${lego} — caller went away while queued; not spawned`); return; }
      console.error(`[phrases-v4] ${courseCode} S${seed}L${lego} FAILED: ${err.message}`);
      res.status(500).json({ ok: false, model: PHRASE_MODEL, pipeline: 'v4', course_code: courseCode, seed, lego, error: err.message });
    }
  });

  /**
   * POST /api/phrases/v4/revalidate/:courseCode  {seed, lego, lego_known?, lego_target?, lego_type?, seed_legos?, build[], use[]}
   * (cs #957) JUDGES a set you already have — a held basket, typically — with today's gates, floors and the
   * drop-one-phrase step, and NO model call: no spawn slot, no hold recorded or released.
   * Same answer shape as generate (ok, blocked, dropped[], staged_rows…). WRITES NOTHING to the course.
   * The frame tagger may still classify a never-seen known text (one cached Haiku call), as generate does.
   */
  router.post('/phrases/v4/revalidate/:courseCode', async (req, res) => {
    const courseCode = req.params.courseCode;
    const body = req.body || {};
    if (/^cym/.test(courseCode)) return res.status(409).json({ ok: false, code: 'WELSH_EXCLUDED', error: 'Welsh is excluded from phrase v4 (r-2026-09-27)' });
    const seed = Number(body.seed);
    const lego = Number(body.lego ?? body.lego_index ?? 1);
    if (!Number.isInteger(seed) || seed < 1 || !Number.isInteger(lego) || lego < 1) return res.status(400).json({ ok: false, error: 'seed and lego must be positive integers' });
    if (!/^[a-z]{2,4}_for_[a-z]{2,4}$/.test(courseCode)) return res.status(400).json({ ok: false, error: 'courseCode required (e.g. fra_for_eng)' });
    if (!Array.isArray(body.build) || !Array.isArray(body.use)) return res.status(400).json({ ok: false, error: 'build[] and use[] ({known, target}) are required: this route judges a set, it never writes one' });
    const sl = parseSeedLegos(body.seed_legos, { seed, lego });
    if (sl.error) return res.status(400).json({ ok: false, code: sl.code, pipeline: 'v4', course_code: courseCode, seed, lego, error: sl.error });
    const proposedLego = (body.lego_known && body.lego_target)
      ? { known: String(body.lego_known), target: String(body.lego_target), type: String(body.lego_type || 'A').toUpperCase() } : null;
    try {
      const result = await generateLegoPhrasesV4(ctx.supabase, courseCode, seed, lego, {
        proposedLego, ...(sl.seedLegos ? { seedLegos: sl.seedLegos } : {}), candidate: { build: body.build, use: body.use },
      });
      console.log(`[phrases-v4] REVALIDATE ${courseCode} S${seed}L${lego} — ${result.blocked ? 'still BLOCKED' : 'PASS'}${result.dropped && result.dropped.length ? ` after dropping ${result.dropped.length}` : ''}; no model call`);
      res.json({ ok: !result.blocked, ...result });
    } catch (err) {
      if (err.code === 'BAD_SEED_LEGOS') return res.status(400).json({ ok: false, code: err.code, pipeline: 'v4', course_code: courseCode, seed, lego, error: err.message });
      res.status(500).json({ ok: false, pipeline: 'v4', course_code: courseCode, seed, lego, error: err.message });
    }
  });

  return router;
};
