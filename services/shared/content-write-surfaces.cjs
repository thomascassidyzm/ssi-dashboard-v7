// services/shared/content-write-surfaces.cjs
//
// EVERY SURFACE THAT WRITES COURSE CONTENT, in one list (Tom's ruling,
// 2026-09-01: cover them all in one pass, don't retrofit surface by surface).
//
// This is not documentation — it is the input to the identity gate. A route
// listed here cannot run without a resolved editor identity, and a route that
// writes course_seeds / course_legos / course_practice_phrases without being
// listed here is caught by services/shared/content-write-surfaces.test.cjs,
// which re-derives the list from the route sources and fails on a mismatch.
//
// `operation` is what goes in content_edit_events.operation. `service` names the
// process, so the log distinguishes the same-looking path on 3470 from 3471.
//
// `legos: true` marks a surface that INSERTS, UPDATES or DELETES course_legos.
// The gate refreshes course_round_index after those and only those, so a course
// cannot ship with a round map shorter than its own content (Tom's ruling,
// 2026-09-20 — see services/shared/round-index-refresh.cjs). A phrase-only or
// seed-only write moves no round, so it pays nothing. Forgetting the flag on a
// new lego-writing route is a test failure, not a silent stale course:
// content-write-surfaces.test.cjs re-derives the course_legos writers from the
// route sources and fails on a mismatch in either direction.

/** Course-code shape, e.g. spa_for_eng / eng_for_jpn. */
// An optional trailing _vN is a versioned/shadow rebuild (eng_for_zho_v5) — its own course, attributed to itself.
const COURSE_CODE_RE = /^[a-z]{2,4}(?:_[a-z0-9]+)?_for_[a-z]{2,4}(?:_v\d+)?$/;

// ─── course-builder-api (port 3471) ───────────────────────────────────────
const COURSE_BUILDER = [
  // The seed editor — the surface the ruling came from.
  { method: 'POST',   path: '/api/course/:courseCode/edit-cascade',        operation: 'seed-retranslate', legos: true },
  { method: 'POST',   path: '/api/course/:courseCode/approve-seeds',       operation: 'approve' },
  { method: 'POST',   path: '/api/course/:courseCode/translate',           operation: 'translate' },
  { method: 'POST',   path: '/api/course/:courseCode/reset-translations',  operation: 'reset-translations' },
  { method: 'PATCH',  path: '/api/seed/:courseCode/:seedNumber',           operation: 'seed-update' },

  // Decomposition submit — the agent build path.
  { method: 'POST',   path: '/api/seed/complete',                          operation: 'decomposition-submit', legos: true },
  { method: 'POST',   path: '/api/lego',                                   operation: 'lego-submit', legos: true },
  { method: 'POST',   path: '/api/batch',                                  operation: 'batch-submit', legos: true },
  { method: 'POST',   path: '/api/v2/decompose/finalize/:courseCode',      operation: 'decomposition-finalize', legos: true },
  { method: 'POST',   path: '/api/v2/phrases/:courseCode',                 operation: 'phrases-write' },
  { method: 'POST',   path: '/api/course/:code/finalize',                  operation: 'draft-finalize', legos: true },
  { method: 'POST',   path: '/api/course/:courseCode/components/backfill', operation: 'component-backfill', legos: true },

  // Build-lane mutations that destroy or re-approve content.
  { method: 'POST',   path: '/api/build/rebuild/:courseCode',              operation: 'rebuild-wipe', legos: true },
  { method: 'POST',   path: '/api/build/redo/:courseCode',                 operation: 'redo-wipe', legos: true },
    // redo-undo re-inserts the snapshotted legos through lib/redo-snapshot.cjs
  // restoreSnapshot(), so the route source itself never names course_legos and
  // the scanner cannot derive this one. Flagged by hand; LEGO_WRITERS_VIA_HELPERS
  // in the drift test carries the same reason.
  { method: 'POST',   path: '/api/build/redo-undo/:courseCode',            operation: 'redo-undo', legos: true },
  { method: 'POST',   path: '/api/build/mass-approve/:courseCode',         operation: 'approve' },
  { method: 'POST',   path: '/api/build/set-flags/:courseCode',            operation: 'flag' },
  { method: 'POST',   path: '/api/build/clear-flags/:courseCode',          operation: 'unflag' },
  { method: 'POST',   path: '/api/build/backfill-submit/:courseCode',      operation: 'backfill-submit' },

  // QA surfaces that edit or delete phrases.
  { method: 'PATCH',  path: '/api/phrases/:id',                            operation: 'phrase-edit' },
  { method: 'POST',   path: '/api/qa/flag',                                operation: 'flag' },
  { method: 'POST',   path: '/api/qa/bulk-flag',                           operation: 'flag' },
  { method: 'POST',   path: '/api/qa/mark-checked',                        operation: 'qa-mark-checked' },
  { method: 'POST',   path: '/api/qa/bulk-mark-checked',                   operation: 'qa-mark-checked' },
  { method: 'POST',   path: '/api/qa/reset/:courseCode',                   operation: 'qa-reset' },
  { method: 'POST',   path: '/api/qa/approve/:courseCode',                 operation: 'approve' },
  { method: 'DELETE', path: '/api/qa/phrase/:phraseId',                    operation: 'phrase-delete' },
  { method: 'DELETE', path: '/api/qa/flagged-phrases/:courseCode',         operation: 'phrase-delete' },

  // Whole-course destruction.
  { method: 'POST',   path: '/api/course/:courseCode/wipe',                operation: 'course-wipe' },
  { method: 'DELETE', path: '/api/course/:courseCode',                     operation: 'course-delete' },

  // Agent chat that can rewrite a seed's target text.
  { method: 'POST',   path: '/api/orchestrator/chat/:courseCode',          operation: 'orchestrator-seed-edit' },
].map(r => ({ ...r, service: 'course-builder' }));

// RECORD-ONLY surfaces. These are GET routes that write course content as a
// side effect — `initializeCourseSeeds` lays down a course's canonical seed
// skeleton the first time anyone opens the translation view or the seed editor
// on an uninitialised course. Found by the 2026-09-01 worker sweep.
//
// They are gated differently on purpose: the gate NEVER refuses them. Refusing a
// GET would break the editor UI for a caller whose only sin is reading, and
// first-fill of the canonical skeleton is initialisation, not an edit. What the
// gate does do is capture the identity that already exists — these routes sit
// behind production-api's course-scope gate, so a remote caller is already a
// resolved dashboard user — and record it, so the skeleton is attributed to
// whoever caused it to exist rather than to nobody.
const RECORD_ONLY = [
  { method: 'GET', path: '/api/course/:courseCode/translate',    operation: 'seed-initialise' },
  { method: 'GET', path: '/api/course/:courseCode/seed-editor',  operation: 'seed-initialise' },
].map(r => ({ ...r, service: 'course-builder', recordOnly: true }));

// ─── production-api (port 3470) — direct content writes, not proxied ──────
const PRODUCTION_API = [
  { method: 'PATCH',  path: '/api/production/:courseCode/phrase/:phraseId',   operation: 'phrase-edit' },
  { method: 'DELETE', path: '/api/production/:courseCode/phrases/:phraseId',  operation: 'phrase-delete' },
  { method: 'POST',   path: '/api/production/:courseCode/phrases/batch-delete', operation: 'phrase-delete' },
  { method: 'POST',   path: '/api/admin/decomposition-backfill',             operation: 'decomposition-backfill' },
  // Kai's agents (r-2026-10-14-kai-is-team-his-agents-get): the two admin edit doors.
  { method: 'POST',   path: '/api/admin/recompute-decompositions',          operation: 'decomposition-recompute' },
  { method: 'POST',   path: '/api/admin/unapprove-seeds',                   operation: 'unapprove' },
  // Phrase v4's gap-fill landing (job #517): phrase.insert ops through the course-edit engine.
  { method: 'POST',   path: '/api/admin/phrase-v4/gap-fill',                operation: 'phrase-v4-gap-fill' },
  // The course-edit door (job #391): the routes agents use since #388 took their
  // SQL write away. Every op runs in shared/course-edit-ops.cjs, which can touch
  // course_legos, so all of them are lego writers for the round map.
  { method: 'POST',   path: '/api/production/:courseCode/edit',              operation: 'course-edit', legos: true },
  { method: 'POST',   path: '/api/production/:courseCode/edit-batch',        operation: 'course-edit', legos: true },
  // The same batch door, reached by a signed agent (job #544): /api/admin carries the agent front door.
  { method: 'POST',   path: '/api/admin/course-edit/:courseCode/edit-batch', operation: 'course-edit', legos: true },
  { method: 'PATCH',  path: '/api/production/:courseCode/lego/:legoId',      operation: 'lego-edit', legos: true },
  // The course editor (job #116·AK): an admin's Apply / Undo of a proposed change, run through the same course-edit engine.
  { method: 'POST',   path: '/api/production/:courseCode/course-editor/proposals/:pid/apply', operation: 'course-edit', legos: true },
  { method: 'POST',   path: '/api/production/:courseCode/course-editor/proposals/:pid/undo',  operation: 'course-edit', legos: true },
  // …and its "make new audio": a confirmed render's clip is linked into the line's empty slot through the same engine (#121·AK).
  { method: 'POST',   path: '/api/production/:courseCode/course-editor/render',              operation: 'course-edit', legos: true },
  { method: 'DELETE', path: '/api/production/:courseCode/seed/:seedNumber',  operation: 'seed-deprecate' },
  // Job #388: fill-only clip linking over the Supabase client (services/shared/link-clip.cjs).
  { method: 'POST',   path: '/api/production/:courseCode/link-clip',          operation: 'audio-link' },
  // 2026-11-09: a human take re-credited to the voice that recorded it (services/shared/clip-voice-relabel.cjs).
  { method: 'POST',   path: '/api/production/:courseCode/clip-voice-relabel', operation: 'audio-relabel' },
  // Job #143: lego_introductions re-synced from the LEGO's own link (services/shared/sync-intro-links.cjs).
  { method: 'POST',   path: '/api/production/:courseCode/sync-intro-links',   operation: 'audio-link' },
  // Job #374: a machine cut from a longer clip is stored (course_audio) and linked (services/shared/ingest-cut.cjs).
  { method: 'POST',   path: '/api/production/:courseCode/ingest-cut',         operation: 'audio-link' },
  // cs #673: a target clip that clicks at its end is stored again, faded, as a new recording and linked (services/shared/click-tail-repair.cjs).
  { method: 'POST',   path: '/api/production/:courseCode/click-tail-repair',  operation: 'audio-link' },
  // Job #628: existing trial clips filed as pod-only course_audio rows (services/shared/pod-audio.cjs).
  { method: 'POST',   path: '/api/production/:courseCode/pod-audio/file',     operation: 'audio-file' },
  // A listening pod's solo readers (job #391): who reads it, not what it says.
  { method: 'PATCH',  path: '/api/production/:courseCode/pod/:podId/solo-readers', operation: 'pod-solo-readers' },
  // Re-recording a held pod copy (cs #149, services/shared/pod-tool-routes.cjs): file the cut
  // clips, point the lines at them, put them back, cut the lines still played whole.
  { method: 'POST',   path: '/api/admin/pods/:courseCode/rerecord',      operation: 'pod-rerecord-publish' },
  { method: 'POST',   path: '/api/admin/pods/:courseCode/switch-clips',  operation: 'pod-clip-switch' },
  { method: 'POST',   path: '/api/admin/pods/:courseCode/undo-clips',    operation: 'pod-clip-undo' },
  { method: 'POST',   path: '/api/admin/pods/:courseCode/splice',        operation: 'pod-splice' },
  // The pod tools as routes (job #809, services/shared/pod-tool-routes.cjs): clone to a held
  // slug, move staged lines into the language's pod text, switch over with progress migrated.
  { method: 'POST',   path: '/api/admin/pods/:courseCode/clone',         operation: 'pod-clone' },
  { method: 'POST',   path: '/api/admin/pods/:courseCode/language-text', operation: 'pod-language-text' },
  { method: 'POST',   path: '/api/admin/pods/:courseCode/switchover',    operation: 'pod-switchover' },
].map(r => ({ ...r, service: 'production-api' }));

const SURFACES = [...COURSE_BUILDER, ...RECORD_ONLY, ...PRODUCTION_API];

/** Turn '/api/course/:courseCode/edit-cascade' into a matcher. */
function toMatcher(route) {
  const parts = route.path.split('/').filter(Boolean);
  return {
    ...route,
    match(method, pathname) {
      if (method.toUpperCase() !== route.method) return false;
      const got = pathname.split('?')[0].split('/').filter(Boolean);
      if (got.length !== parts.length) return false;
      const params = {};
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].startsWith(':')) { params[parts[i].slice(1)] = decodeURIComponent(got[i]); continue; }
        if (parts[i] !== got[i]) return false;
      }
      this.params = params;
      return true;
    },
  };
}

const MATCHERS = SURFACES.map(toMatcher);

/** @returns {{surface: Object, params: Object}|null} */
function findSurface(method, pathname, service = null) {
  for (const m of MATCHERS) {
    if (service && m.service !== service) continue;
    if (m.match(method, pathname)) return { surface: m, params: { ...m.params } };
  }
  return null;
}

/** Best-effort course code: a route param, then any path segment, then the body. */
function courseCodeFrom(params, pathname, body) {
  for (const key of ['courseCode', 'code', 'course_code']) {
    if (params?.[key] && COURSE_CODE_RE.test(params[key])) return params[key];
  }
  for (const seg of (pathname || '').split('/')) {
    if (COURSE_CODE_RE.test(seg)) return seg;
  }
  const fromBody = body && (body.course_code || body.courseCode);
  if (typeof fromBody === 'string' && COURSE_CODE_RE.test(fromBody)) return fromBody;
  return null;
}

/** Every surface that mutates course_legos — the ones the round map depends on. */
const LEGO_WRITING_SURFACES = SURFACES.filter(s => s.legos);

module.exports = { SURFACES, COURSE_BUILDER, RECORD_ONLY, PRODUCTION_API, LEGO_WRITING_SURFACES, findSurface, courseCodeFrom, COURSE_CODE_RE };
