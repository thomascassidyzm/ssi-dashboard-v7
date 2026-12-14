/**
 * PHRASE GENERATION — the v3 prompt, on Opus, as the single tier.
 *
 * This is the production door for BUILD/USE phrase writing. It is the same
 * assembler the phrase lab measured (`tools/phrase-lab/build-prompt.cjs`),
 * called against the same per-seed inventory, so what ships is the artefact
 * that was tested rather than a re-typed cousin of it.
 *
 * WHY IN CODE RATHER THAN IN A BRIEF. The value of v3 is not its prose — it is
 * the computed AVAILABLE / BLOCKED inventory that makes the ZUT gate decidable
 * instead of guessed (the muy/bien rule, `tools/phrase-lab/inventory.cjs`). A
 * builder agent free-typing from a markdown brief cannot compute that table, so
 * a brief-only wiring would ship v3's sentences without v3's gate.
 *
 * MODEL: OPUS, SINGLE TIER. Tom's ruling, 2026-08-27, on the six-language
 * replication (`docs/course-optimization/phrase-lab-2026-08-27/SYNTHESIS.md`):
 * across 98 comparable LEGOs Opus 5 left 56 sets per 100 needing no human at
 * all against Sonnet 5's 22, and every call in this estate runs on the flat-rate
 * subscription, so the two arms cost the same zero dollars. There is no cheaper
 * tier to fall back to and no mixed-tier split to build — a fallback here would
 * silently reintroduce the arm the experiment rejected.
 *
 * ALL LLM CALLS GO THROUGH THE CLAUDE CLI, never the Anthropic SDK (estate rule;
 * a past SDK module silently billed ~$38/day).
 */

const path = require('path');
const os = require('os');
const { claudeChat } = require('../../shared/claude-cli.cjs');
const stageCache = require('../../shared/stage-cache.cjs');

// CONTENT-ADDRESSED PHRASE CALLS (chain link 2, plan d/45f826b6 step 2). With opts.stageCache set, every model call
// below is keyed by its full rendered prompt + this stage version + the resolved model and stored, so a rebuild
// replays the same answers (and, because the gates are deterministic, the same retries). Without it — every
// existing caller — the call is the plain claudeChat it always was. Bump PHRASE_STAGE_VERSION when the parse /
// gate code around the call changes what a stored answer turns into.
const PHRASE_STAGE_VERSION = 1;
function askPhraseModel(prompt, chatOpts, cacheSpec) {
  if (!cacheSpec) return claudeChat(prompt, chatOpts);
  const { model, ...rest } = chatOpts;
  return stageCache.cachedCall({
    stage: cacheSpec.stage || 'phrases', stageVersion: PHRASE_STAGE_VERSION,
    promptVersion: cacheSpec.promptVersion || 'v3', model, input: cacheSpec.input, prompt, chatOpts: rest,
  }, cacheSpec.refresh ? { refresh: true } : {}).then(r => r.text);
}
// Every Opus spawn below waits for a slot in ONE process-wide cap shared by all course builds (#422·AD).
const { phraseSpawnGate } = require('./phrase-spawn-gate.cjs');

// The CLI lives in ~/.local/bin. The course-builder systemd unit puts it on PATH;
// a shell, a cron job or a test harness that requires this module directly does
// not, and the failure is an ENOENT from execFile that reads like a model outage
// rather than a missing binary. Same guard the phrase lab carries.
const LOCAL_BIN = path.join(os.homedir(), '.local', 'bin');
if (!String(process.env.PATH || '').split(path.delimiter).includes(LOCAL_BIN)) {
  process.env.PATH = `${LOCAL_BIN}${path.delimiter}${process.env.PATH || ''}`;
}

const { buildPrompt } = require(path.join(__dirname, '../../../tools/phrase-lab/build-prompt.cjs'));
const { scoreSet } = require(path.join(__dirname, '../../../tools/phrase-lab/score.cjs'));
const { makeCourseCtx, checkPhraseSet, failureFeedback } = require(path.join(__dirname, '../../../tools/phrase-gate/gate-check.cjs'));
const { computeDeclaration, checkDeclaration, tagForCheck, recordDeclaration, frameSection } =
  require(path.join(__dirname, '../../../tools/frame-layer/declaration.cjs'));
const { separableSection } = require('./separable-verbs.cjs');
const { NEW_PAIRING_PHRASES, newPairingOf, hostFor, checkPairingSet } = require('./new-pairing.cjs');
// Kai, 2026-09-21 (job #491): a structural feature whose first showing is a
// pedagogy decision STOPS the build for an unruled course and is raised to
// a human with its precedents. The builder never decides it.
const { structuralStop, buildStructuralFlag, loadCourseSeeds, raiseStructuralFlag } = require('./structural-features.cjs');

/**
 * THE GATE IS A PRECONDITION, NOT AN INSTRUCTION. Tom's ruling on A-294,
 * 2026-08-28: "we should be doing is making sure that we do have the gate on
 * these, so they can't even come to me without having passed the gate
 * conditions, whatever ones we kept, as well as have the new scoring."
 *
 * So every generated set is run through the real /api/seed/complete gates
 * (tools/phrase-gate/gate-check.cjs) and the scorer (tools/phrase-lab/score.cjs)
 * before this function returns. A failing set is REGENERATED with its own
 * failures quoted back to the model — not returned with a warning, because a
 * warning is a thing a downstream sampler can ignore, and the whole point of
 * the ruling is that nothing ungated reaches a human.
 *
 * If it still fails after the retries, it comes back `blocked: true` carrying
 * its failure list. Blocked and named is honest; blocked and silently dropped
 * is not, so the caller gets the set and the reasons and must decide — and a
 * doc-builder showing sets to Tom shows only `gate.overallPass`.
 *
 * ONE RETRY, THEN HOLD (job #422·AD, Kai's go, 4 Nov 2026). Each retry is a
 * full fresh Opus call carrying the whole prompt (~52k tokens on a late seed),
 * and with two retries a LEGO cost 1.7-2.25 Opus calls on 4 Nov (Tom's Watson's
 * forensics, /d/fb91abbf, finding 4). The first retry is the one that earns its
 * keep: it is the only attempt that sees the gate's own reasons. A set that
 * fails again WITH those reasons in front of it is a fact about the LEGO or the
 * inventory, not bad luck, so it comes back blocked and the door HOLDS it for a
 * human (lib/phrase-holds.cjs) rather than letting a builder call again. The
 * bar is unchanged: the same gates, floors and declaration check judge every
 * attempt, and nothing that fails them is returned as passing.
 */
const MAX_GATE_RETRIES = 1;

/**
 * The single tier. Not a default with an override: an override is a fallback,
 * and a fallback is the mixed-tier setup the ruling removed.
 */
const PHRASE_MODEL = 'opus';

/**
 * Extended thinking is ON, unlike the CLI wrapper's default of 0. That default
 * is right for the deterministic translation-flex work it was built for; this
 * is genuinely generative authoring, and the lab arms that produced the ruling
 * were all run with it on. Running production with it off would ship a
 * handicapped Opus under the name of the one that was measured.
 */
const THINKING_TOKENS = 10000;

/** A generation call spends its time waiting on the API, not computing. */
const DEFAULT_TIMEOUT_MS = 600000;

/** Parse the model's reply. Tolerates a code fence and stray prose either side. */
function parseModelJson(raw) {
  let s = String(raw || '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();
  const i = s.indexOf('{');
  const j = s.lastIndexOf('}');
  if (i === -1 || j === -1) throw new Error(`no JSON object in model output (first 200 chars: ${s.slice(0, 200)})`);
  return JSON.parse(s.slice(i, j + 1));
}

/**
 * Model output -> the submission shape used by POST /api/v2/phrases and by the
 * seed/complete markdown. Tolerant about shape, strict about content: a row
 * without both sides is dropped rather than submitted half-formed.
 *
 * `tiles` is carried through. It is the phrase showing its work — the thing that
 * makes the ZUT gate and the edge count exact rather than guessed — and it is
 * what a downstream checker adjudicates against.
 */
function normalise(parsed) {
  const out = { build: [], use: [] };
  for (const role of ['build', 'use']) {
    for (const p of parsed[role] || []) {
      if (!p || !p.known || !p.target) continue;
      out[role].push({
        known: String(p.known).trim(),
        target: String(p.target).trim(),
        tiles: (p.tiles || []).map((t) => ({ known: t.known, target: t.target, legoId: t.legoId })),
        // The model's own frame claim rides along so the declaration check can
        // AUDIT it against the matchers — it is never trusted as a fact.
        ...(p.frame ? { frame: String(p.frame).trim() } : {}),
      });
    }
  }
  return out;
}

/**
 * Generate the BUILD + USE set for ONE LEGO.
 *
 * Returns the phrases and the model that actually produced them — the caller
 * records the model rather than assuming it, so "did this run on Opus?" is
 * answerable from the output and not only from the source.
 *
 * Writes nothing. Submission and validation stay where they already are
 * (POST /api/v2/phrases, POST /api/seed/complete), so the floors, the tiling
 * gate, the vocabulary gate and ZUT all run on this output exactly as they ran
 * on the last builder's.
 */
/**
 * The retry prompt: the original brief, then the set the model just wrote, then
 * the gate's own words about what is wrong with it. The failures are quoted
 * verbatim from the gate rather than paraphrased — a paraphrase is where a
 * frame error gets introduced, and the model needs the offending phrase, not a
 * description of the category it belongs to.
 */
function retryPrompt(basePrompt, phrases, reasons) {
  return [
    basePrompt,
    '',
    '---',
    '',
    '## Your previous attempt was REFUSED by the gate',
    '',
    'This is not a style note. These phrases cannot be submitted as they stand.',
    'Rewrite the whole set. Keep what was fine, replace what is named below.',
    '',
    '### What you wrote',
    '',
    ...phrases.build.map((p) => `- BUILD: ${p.known} → ${p.target}`),
    ...phrases.use.map((p) => `- USE: ${p.known} → ${p.target}`),
    '',
    '### Why it was refused',
    '',
    ...reasons.map((r) => `- ${r}`),
    '',
    'Return the same JSON shape as before, and nothing else.',
  ].join('\n');
}

/**
 * DROP THE BAD PHRASE, NOT THE BASKET (Kai, 1 Dec 2026 00:01Z, "Yes on the Slovak issues": "dropping
 * single weak phrases instead of failing the whole set, same floors"; cs #957). Before this, one
 * stapled opener in an otherwise passing basket held the whole LEGO: 17 slk_for_eng LEGOs were held
 * that way (cs #937, d/dd498306).
 *
 * perPhraseOffenders names the phrases that a gate refused ONE BY ONE: anti-template rejects
 * (comma-tag, use-stem+tag, bare-repeat), bare LEGO copies, phrases that lose the LEGO, untaught
 * target words, ZUT collisions, untaught known-side English, and whatever the caller's extraCheck
 * names (v4: stapled opener, a USE that is not a sentence, a door refusal). Basket-level failures
 * (counts, BUILD/USE floors, recombination count, the declaration's variety floors) name no phrase
 * and are never "cured" by dropping: the remainder is judged again by EVERY gate at the SAME floors
 * and counts, and only a remainder that passes all of them is returned. Otherwise the door does what
 * it did before: retry with the reasons, then hold (canon L21/P10: if dropping leaves the LEGO short,
 * the answer is more phrases, not a short basket). Pure.
 */
function perPhraseOffenders(gate, extraOffenders, phrases, legoTarget) {
  const { partitionBareLegoPhrases } = require('./phrase-structure.cjs');
  const nt = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const nk = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const out = new Map(); // "role|target|known" -> offender
  const add = (role, p, reason) => {
    const key = `${role}|${nt(p.target)}|${nk(p.known)}`;
    if (!out.has(key)) out.set(key, { role, known: p.known, target: p.target, reasons: [] });
    if (!out.get(key).reasons.includes(reason)) out.get(key).reasons.push(reason);
  };
  const byTarget = (t, reason) => {
    for (const role of ['build', 'use']) for (const p of phrases[role] || []) if (nt(p.target) === nt(t)) add(role, p, reason);
  };
  const byKnown = (k, t, reason) => {
    for (const role of ['build', 'use']) for (const p of phrases[role] || []) {
      if (nk(p.known) === nk(k) && (t == null || nt(p.target) === nt(t))) add(role, p, reason);
    }
  };
  const g = (gate && gate.gates) || {};
  for (const r of (g.buildRecombination && g.buildRecombination.rejects) || []) {
    for (const p of phrases.build || []) if (nt(p.target) === nt(r.target)) add('build', p, r.class + (r.detail ? ` (${r.detail})` : ''));
  }
  if (g.bareLego && g.bareLego.pass === false) {
    for (const role of ['build', 'use']) for (const p of partitionBareLegoPhrases(phrases[role] || [], legoTarget).bare) add(role, p, 'bare LEGO copy');
  }
  if (g.containment && g.containment.pass === false) for (const t of g.containment.examples || []) byTarget(t, 'does not contain the LEGO');
  if (g.vocab && g.vocab.pass === false) for (const v of g.vocab.violations || []) byTarget(v.phrase, `untaught target word(s): ${v.unknown}`);
  if (g.zut && g.zut.pass === false) for (const c of g.zut.collisions || []) byKnown(c.known, c.new_target, `ZUT: "${c.known}" is already "${c.existing_target}"`);
  if (g.knownSide && g.knownSide.pass === false) for (const b of g.knownSide.breaches || []) byKnown(b.known, b.target, `known side: ${b.problem}`);
  for (const o of extraOffenders || []) {
    for (const p of phrases[o.role] || []) {
      if (nk(p.known) === nk(o.known) && (o.target == null || nt(p.target) === nt(o.target))) add(o.role, p, o.reason);
    }
  }
  return [...out.values()];
}

/** The basket with the named offenders taken out (order kept). Pure. */
function withoutOffenders(phrases, offenders) {
  const nt = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const gone = new Set(offenders.map((o) => `${o.role}|${nt(o.target)}|${nt(o.known)}`));
  const keep = (role) => (phrases[role] || []).filter((p) => !gone.has(`${role}|${nt(p.target)}|${nt(p.known)}`));
  return { build: keep('build'), use: keep('use') };
}

async function generateLegoPhrases(supabase, courseCode, seedNumber, legoIndex, opts = {}) {
  // debutInSameWrite: the caller flips this not-new LEGO back to NEW in the same transaction
  // that writes the basket (the debut_keeps_practice trigger refuses either half alone), so
  // the P25 refusal below does not apply to it. Job #468: a sole-new LEGO of its seed.
  // frameSectionFn / extraCheck are the v4 door's two seams (job #544, lib/phrase-generation-v4.cjs):
  // another frame section in place of v3's, and extra server-side checks whose reasons join the retry
  // and the verdict exactly as a gate failure does. Both default to nothing, so v3 is unchanged.
  const { timeout = DEFAULT_TIMEOUT_MS, proposedLego, gate: runGate = true, debutInSameWrite = false,
    frameSectionFn = frameSection, extraCheck = null, signal, seedLegos = null, candidate = null } = opts;
  // candidate (cs #957): a {build, use} set to JUDGE instead of asking the model — no model call, no retry.
  // The v4 revalidate door uses it to re-score a held basket against today's gates for free.
  // seedLegos: the v4 door's unsaved EARLIER LEGOs of this seed (cs #728). Null for every other caller.
  const { prompt: basePrompt, inventory, lego, seed } = await buildPrompt(supabase, courseCode, seedNumber, Number(legoIndex), { proposedLego, ...(seedLegos ? { seedLegos } : {}) });

  // A NOT-NEW LEGO GETS NO PHRASES (Tom, 2026-09-30; canon P25). The player builds
  // a round only for an is_new LEGO, so a basket written under a not-new one is never
  // heard — and the write door (POST /api/v2/phrases) refuses it anyway. Refuse here,
  // before paying for a model call: phrases worth drilling go under a NEW LEGO.
  // A Welsh not-new LEGO whose Welsh was taught under OTHER English is a new pairing: its few
  // phrases come from generatePairingPhrases below, filed under a new sibling (Aran, 2026-10-13).
  if (lego && lego.is_new === false && !lego.proposed && !debutInSameWrite) {
    return {
      courseCode, seedNumber, legoIndex: Number(legoIndex), legoId: lego.lego_id,
      legoKnown: lego.known_text, legoTarget: lego.target_text,
      seedKnown: seed?.known_text || null, seedTarget: seed?.target_text || null,
      model: null, promptChars: 0, elapsedMs: 0, build: [], use: [],
      gate: { overallPass: false, failingGates: ['notNew'], notNew: { reason: 'is_new=false: this LEGO has no introduction and its basket is never played (P25) — write phrases under a new LEGO instead' } },
      score: null, declaration: null, declarationCheck: null, declarationPath: null,
      blocked: true, attempts: [],
    };
  }

  // STOP AND SURFACE, before any model call. An unruled course whose LEGO or
  // seed carries a feature that needs a staged introduction (separable verbs
  // are the first) is not generated for: the flag goes to course_qa_flags for
  // Kai, and comes back in this result as `stoppedFor` whatever the DB did.
  const stop = structuralStop(courseCode, lego, seed);
  if (stop) {
    const flag = buildStructuralFlag(courseCode, stop.feature, await loadCourseSeeds(supabase, courseCode));
    let flagRaised;
    try { flagRaised = await raiseStructuralFlag(supabase, flag); }
    catch (e) { flagRaised = { raised: false, error: e.message }; }
    console.warn(`[phrase-generation] ${courseCode} S${seedNumber}L${legoIndex} STOPPED: ${stop.feature} needs Kai's ruling — ` +
      (flagRaised.raised ? `flag ${flagRaised.row.id} raised` : flagRaised.existing ? `flag ${flagRaised.existing.id} already open` : `flag NOT stored: ${flagRaised.error}`));
    return {
      courseCode, seedNumber, legoIndex: Number(legoIndex), legoId: lego.lego_id,
      legoKnown: lego.known_text, legoTarget: lego.target_text,
      seedKnown: seed?.known_text || null, seedTarget: seed?.target_text || null,
      model: null, promptChars: 0, elapsedMs: 0, build: [], use: [],
      gate: { overallPass: false, failingGates: ['structuralFeature'], structuralFeature: stop },
      score: null, declaration: null, declarationCheck: null, declarationPath: null,
      blocked: true, stoppedFor: flag, flagRaised, attempts: [],
    };
  }

  // THE DECLARATION, computed and RECORDED before the model is called (Tom's
  // acceptance condition, 2026-09-05). It states the derived teaching job, the
  // frame pool this basket can instantiate, the split sides this LEGO admits
  // and the floors in force — and it is the QA spec everything downstream
  // judges against. For a non-English known side it says `applicable:false`
  // honestly and the door behaves exactly as it did before frames existed.
  // If it cannot be computed at all the generation still runs — a missing
  // declaration is reported, never a reason to refuse phrases.
  let declaration = null;
  let declarationPath = null;
  try {
    declaration = await computeDeclaration(supabase, courseCode, seedNumber, Number(legoIndex), { proposedLego });
    declarationPath = recordDeclaration(declaration);
  } catch (e) {
    declaration = { declares: false, applicable: false, reason: `declaration failed: ${e.message}` };
  }

  // The prompt is a MERGE, not a replacement: the v3 prompt keeps the computed
  // AVAILABLE/BLOCKED inventory and the doctrine; the declaration adds the
  // frame pool and the basket brief. Same object in the prompt and in QA, so
  // the two cannot drift apart.
  // Kai's deu_for_eng separable-verb ruling (2026-09-21), merged the same way:
  // the section and the gate read one policy object, so the instruction the
  // builder gets and the check its output meets cannot drift apart. Empty for
  // every other course.
  const prompt = basePrompt + frameSectionFn(declaration) + separableSection(courseCode, seedNumber, lego);

  const started = Date.now();
  const gateCtx = runGate ? (seedLegos ? makeCourseCtx(supabase, courseCode, { seedLegos }) : makeCourseCtx(supabase, courseCode)) : null;
  const attempts = [];
  let phrases = null;
  let gate = null;
  let score = null;
  let declarationCheck = null;
  let extraReasons = [];
  let currentPrompt = prompt;

  // Every gate, the scorer, the declaration check and the caller's extraCheck, on one candidate set.
  // The same judge rules a model's set and a set with a bad phrase dropped (perPhraseOffenders above).
  async function judgeSet(ph) {
    const gate = await checkPhraseSet({
      courseCode,
      seedNumber,
      legoIndex: Number(legoIndex),
      legoId: lego.lego_id,
      legoKnown: lego.known_text,
      legoTarget: lego.target_text,
      components: lego.components,
      build: ph.build,
      use: ph.use,
    }, gateCtx);

    // The scorer is the second half of "the gate conditions ... as well as the
    // new scoring". It never blocks on its own — its shortfalls are named and
    // travel with the set — but its gate axis (a phrase the learner cannot
    // produce from their own prompt) is fed into the retry alongside the real
    // gates' failures, because that is the same defect seen from the other side.
    let score;
    try {
      score = scoreSet(inventory, [
        ...ph.build.map((p) => ({ ...p, role: 'build' })),
        ...ph.use.map((p) => ({ ...p, role: 'use' })),
      ]);
    } catch (e) {
      score = { error: e.message };
    }

    // THE DECLARATION CHECK — did this batch instantiate what it declared?
    // Pure re-derivation from the matchers; the model's per-phrase frame tags
    // are audited, never believed. Its shortfalls join the retry exactly as
    // gate failures do, each carrying its own rewrite instruction — the tool
    // that satisfies this gate is the frame section merged into the prompt
    // above, shipped in the same commit (Tom's ruling on gates and tools).
    // The frames it re-derives are classified by a Haiku-family model and
    // cached per text (tools/frame-layer/frame-tagger.cjs, Tom's 2026-10-07
    // no-regex ruling), so the new phrases are tagged first. If tagging fails
    // the check is reported as not run, never a reason to refuse phrases.
    const declRows = [
      ...ph.build.map((p) => ({ phrase_role: 'build', known_text: p.known, target_text: p.target, frame: p.frame, tiles: p.tiles })),
      ...ph.use.map((p) => ({ phrase_role: 'use', known_text: p.known, target_text: p.target, frame: p.frame, tiles: p.tiles })),
    ];
    let declarationCheck;
    try {
      if (tagForCheck) await tagForCheck(declaration, declRows);
      declarationCheck = checkDeclaration(declaration, declRows);
    } catch (e) {
      declarationCheck = { checked: false, pass: null, reason: `declaration check failed: ${e.message}` };
    }
    // CLAIM HONESTY DOES NOT BLOCK AND DOES NOT BURN AN ATTEMPT (Tom's ruling,
    // 2026-09-05). `declPass` is the CONTENT-FLOOR verdict alone; a wrong frame
    // tag is carried in `declarationCheck.claim_honesty` for a reader and never
    // reaches this line. On the four-basket run L02 and L03 — the two strongest
    // sets — burned all three attempts on claims and repaired none, because
    // there is no repair path for a dishonest claim.
    const declPass = !declarationCheck.checked || declarationCheck.pass;

    // Claim guidance rides along ONLY when a retry is already happening for a
    // real floor or gate failure: it costs nothing and may improve the next
    // attempt, but it never causes one.
    const extraOut = extraCheck ? await extraCheck({ phrases: ph, lego, seedNumber, legoIndex: Number(legoIndex) }) : [];
    // An extraCheck may name its offending phrases on `.offenders` ({role, known, target?, reason}); v4 does.
    const extraReasons = [...extraOut];
    const extraOffenders = extraOut.offenders || [];
    const floorReasons = [
      ...failureFeedback(gate),
      ...extraReasons,
      // `|| []`: a failing declaration without rewrite instructions crashed the whole run
      // (tur_for_eng S0010L04, job #906) instead of retrying on the gate's own reasons.
      ...(declPass ? [] : (declarationCheck.rewrite_instructions || [])),
    ];
    return { gate, score, declarationCheck, declPass, extraReasons, extraOffenders, floorReasons,
             pass: gate.overallPass && declPass && !extraReasons.length };
  }
  let dropped = [];

  for (let attempt = 0; attempt <= (runGate && !candidate ? MAX_GATE_RETRIES : 0); attempt += 1) {
    const raw = candidate ? null : await phraseSpawnGate.run(
      () => askPhraseModel(currentPrompt, { model: PHRASE_MODEL, timeout, thinkingTokens: THINKING_TOKENS },
        opts.stageCache ? { ...opts.stageCache, input: { courseCode, seedNumber: Number(seedNumber), legoIndex: Number(legoIndex) } } : null),
      { signal, label: `${courseCode} S${seedNumber}L${legoIndex} attempt ${attempt + 1}` });
    phrases = candidate ? normalise(candidate) : normalise(parseModelJson(raw));
    if (!runGate) break;

    const judged = await judgeSet(phrases);
    ({ gate, score, declarationCheck } = judged);
    extraReasons = judged.extraReasons;
    const declPass = judged.declPass;
    const floorReasons = judged.floorReasons;
    const reasons = floorReasons.length
      ? [...floorReasons, ...(declarationCheck.claim_instructions || [])]
      : [];
    attempts.push({ attempt: attempt + 1, overallPass: gate.overallPass && declPass && !extraReasons.length,
                    failingGates: gate.failingGates,
                    declarationFloors: declarationCheck.checked ? declarationCheck.floor_failures : null,
                    varietyFlags: declarationCheck.checked ? (declarationCheck.variety_flags || []) : null,
                    claimHonesty: declarationCheck.checked ? declarationCheck.claim_honesty : null,
                    reasons });
    if (gate.overallPass && declPass && !extraReasons.length) break;
    // DROP THE BAD PHRASE, NOT THE BASKET (cs #957): before paying for a retry, see whether the set
    // passes everything without the phrases a gate named one by one. Same gates, same floors, same counts.
    const offenders = perPhraseOffenders(gate, judged.extraOffenders, phrases, lego.target_text);
    if (offenders.length) {
      const remainder = withoutOffenders(phrases, offenders);
      const n = (x) => x.build.length + x.use.length;
      if (n(remainder) > 0 && n(remainder) < n(phrases)) {
        const after = await judgeSet(remainder);
        const last = attempts[attempts.length - 1];
        if (after.pass) {
          dropped = offenders.map((o) => ({ ...o, attempt: attempt + 1 }));
          last.dropped = offenders;
          last.passAfterDrop = true;
          phrases = remainder;
          ({ gate, score, declarationCheck } = after);
          extraReasons = after.extraReasons;
          console.log(`[phrase-generation] ${courseCode} S${seedNumber}L${legoIndex} attempt ${attempt + 1}: DROPPED ${offenders.length} phrase(s), remainder passes every gate at the same floors — ` +
            offenders.map((o) => `${o.role.toUpperCase()} "${o.known}" (${o.reasons.join('; ')})`).join(' | '));
          break;
        }
        last.dropTried = { offenders, stillFailing: [...after.floorReasons] };
      }
    }
    if (attempt === MAX_GATE_RETRIES) break;
    currentPrompt = retryPrompt(prompt, phrases, reasons);
  }

  // `blocked` is a CONTENT verdict: the real gates plus the declaration's five
  // content floors. Claim honesty is reported in `declarationCheck`, never here.
  const blocked = runGate
    ? !(gate.overallPass && !extraReasons.length && (!declarationCheck || !declarationCheck.checked || declarationCheck.pass))
    : false;

  return {
    courseCode,
    seedNumber,
    legoIndex: Number(legoIndex),
    legoId: lego.lego_id,
    legoKnown: lego.known_text,
    legoTarget: lego.target_text,
    seedKnown: seed?.known_text || null,
    seedTarget: seed?.target_text || null,
    model: candidate ? null : PHRASE_MODEL,
    promptChars: prompt.length,
    ...(candidate ? { revalidated: true } : {}),
    elapsedMs: Date.now() - started,
    build: phrases.build,
    use: phrases.use,
    // The verdict travels WITH the set. A downstream sampler or doc-builder can
    // then only show what carries a pass, without re-deriving anything.
    gate,
    score,
    // The declaration IS the QA spec: what this batch was built to instantiate,
    // recorded before the model was called, and the mechanical verdict on
    // whether it did. `declarationPath` is where the record lives on disk,
    // keyed by the deterministic lego id, surviving regeneration.
    declaration,
    declarationCheck,
    declarationPath,
    blocked,
    // cs #344: a set that passes with thin variety is ACCEPTED and named here for a person to review —
    // never a refusal, never a retry, never a hold.
    varietyFlags: !blocked && declarationCheck && declarationCheck.checked ? (declarationCheck.variety_flags || []) : [],
    attempts,
    ...(extraCheck ? { extraReasons } : {}),
    // Phrases taken out of the set so the rest could pass (cs #957): never silent.
    dropped,
  };
}

/** The section that turns the host LEGO's v3 prompt into a new-pairing job. */
function pairingSection(taught, taughtAs, host, existing) {
  const n = NEW_PAIRING_PHRASES.max;
  return [
    '',
    '---',
    '',
    '## THIS RUN IS DIFFERENT — a new pairing of taught Welsh (Aran, 2026-10-13)',
    '',
    'Ignore the BUILD/USE counts above. Do NOT write a basket for this LEGO: it already has one.',
    '',
    `The learner already knows the Welsh "${taught.target_text}" — taught as "${taughtAs.known_text}" = "${taughtAs.target_text}".`,
    `This seed uses the same Welsh for different English: "${taught.known_text}" = "${taught.target_text}".`,
    'That pairing gets no introduction. Instead it must crop up in a few longer practice sentences.',
    '',
    `Write exactly ${n} USE phrases and no BUILD phrases. EVERY phrase must:`,
    `- contain this LEGO, "${host.known_text}" = "${host.target_text}" (Welsh exactly as written), AND`,
    `- say "${taught.known_text}" in the English and "${taught.target_text}" in the Welsh, in that meaning;`,
    '- be a natural, longer sentence (five words or more on each side), using only AVAILABLE material;',
    '- differ from every phrase this LEGO already has:',
    ...existing.map((r) => `  - ${r.known_text} → ${r.target_text}`),
    '',
    'Return {"build": [], "use": [{"known": "...", "target": "..."}]} and nothing else.',
  ].join('\n');
}

/**
 * PRACTICE PHRASES FOR A NEW PAIRING OF TAUGHT WELSH (Aran, 2026-10-13; lib/new-pairing.cjs).
 * `legoIndex` is the NOT-NEW taught LEGO. The set is generated through the host's own v3 prompt
 * (same inventory, doctrine and model), checked by the real gates AS THE HOST'S PHRASES — minus
 * the basket-level count/BUILD gates, which judge a whole basket the host already has — plus the
 * pairing's own checks, retried exactly as generateLegoPhrases retries. Returns `use` rows for
 * the HOST (`hostIndex`); `held` names why there is nothing to generate.
 */
async function generatePairingPhrases(supabase, courseCode, seedNumber, legoIndex, opts = {}) {
  const { timeout = DEFAULT_TIMEOUT_MS, earlier, seedLegos, existing = [], signal } = opts;
  const taught = seedLegos.find((l) => l.lego_index === Number(legoIndex));
  const base = { courseCode, seedNumber, legoIndex: Number(legoIndex), build: [], use: [], attempts: [] };
  if (!taught) return { ...base, held: 'LEGO not found' };
  if (taught.is_new) return { ...base, held: 'LEGO is new: it gets a full basket, not a pairing set' };
  const pairing = newPairingOf(courseCode, taught, earlier);
  if (!pairing) return { ...base, held: 'not a new pairing (no earlier same Welsh, or same English too)' };
  const host = hostFor(seedLegos, taught.lego_index);
  if (!host) return { ...base, held: 'seed has no other NEW LEGO to carry the phrases (P25)' };

  const { prompt: hostPrompt } = await buildPrompt(supabase, courseCode, seedNumber, host.lego_index);
  const prompt = hostPrompt + pairingSection(taught, pairing.taughtAs, host, existing);
  const gateCtx = makeCourseCtx(supabase, courseCode);
  const BASKET_GATES = new Set(['buildCountSpec', 'buildUseFloors', 'buildRecombination']);
  let currentPrompt = prompt;
  let phrases = { build: [], use: [] };
  let pass = false;
  for (let attempt = 0; attempt <= MAX_GATE_RETRIES; attempt += 1) {
    const raw = await phraseSpawnGate.run(
      () => askPhraseModel(currentPrompt, { model: PHRASE_MODEL, timeout, thinkingTokens: THINKING_TOKENS },
        opts.stageCache ? { ...opts.stageCache, stage: 'pairing', input: { courseCode, seedNumber: Number(seedNumber), legoIndex: Number(legoIndex) } } : null),
      { signal, label: `${courseCode} S${seedNumber} pairing attempt ${attempt + 1}` });
    phrases = normalise(parseModelJson(raw));
    phrases.build = [];
    const gate = await checkPhraseSet({
      courseCode, seedNumber, legoIndex: host.lego_index, legoId: host.lego_id,
      legoKnown: host.known_text, legoTarget: host.target_text, components: host.components,
      build: [], use: phrases.use,
    }, gateCtx);
    const failing = gate.failingGates.filter((g) => !BASKET_GATES.has(g));
    const own = checkPairingSet(courseCode, taught, phrases.use, existing);
    const reasons = [...failureFeedback({ ...gate, failingGates: failing }), ...own.reasons];
    pass = failing.length === 0 && gate.gates.knownSide?.pass !== false && own.pass;
    base.attempts.push({ attempt: attempt + 1, pass, failingGates: failing, reasons });
    if (pass) break;
    currentPrompt = retryPrompt(prompt, phrases, reasons);
  }
  return {
    ...base, hostIndex: host.lego_index, hostKnown: host.known_text, hostTarget: host.target_text,
    legoKnown: taught.known_text, legoTarget: taught.target_text, taughtAs: pairing.taughtAs,
    model: PHRASE_MODEL, use: phrases.use, blocked: !pass,
  };
}

module.exports = {
  PHRASE_MODEL,
  perPhraseOffenders,
  withoutOffenders,
  generatePairingPhrases,
  THINKING_TOKENS,
  MAX_GATE_RETRIES,
  generateLegoPhrases,
  parseModelJson,
  normalise,
  buildPhrasePrompt: buildPrompt,
};
