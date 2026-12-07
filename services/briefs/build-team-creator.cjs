/**
 * Brief: COURSE BUILDER — an Opus agent decomposes seeds and submits directly to the API.
 * API validates tiling, vocab, ZUT, phrase counts. Final pass handles grammar/naturalness QA.
 *
 * PHRASE WRITING IS NO LONGER DONE FROM THIS BRIEF. Since 2026-08-27 the builder
 * asks the phrase door for each LEGO's BUILD + USE set. Since 2026-10-15 (job #544,
 * Tom's "phrase v4 is THE phrase builder") that door is v4: POST /api/phrases/v4/generate,
 * the v3 prompt's computed AVAILABLE / BLOCKED inventory plus v4's frame-diversity brief and the
 * gap-fill door's own gates, on Opus (services/course-builder/lib/phrase-generation-v4.cjs).
 * v3 stays, same body, as the fallback (and for Welsh). The rules
 * this brief used to state as prose are IN that prompt, with the specimens and
 * the vocabulary table that make them decidable — restating them here would give
 * a builder two masters and let it write to the weaker one. What stays here is
 * decomposition, which is the half v3 does not touch.
 */

const { getSupabase, getLanguageName, getKnownLanguageName, getGoldenSeedCount, buildCrossCourseSummaries, fetchGoldenSeedExamples, buildGrammarChecklist, loadMethodology, loadSynonymChoiceArchitecture } = require('./shared.cjs');

async function generateBuildTeamCreatorBrief(courseCode, query = {}) {
  const supabase = getSupabase();
  const langName = getLanguageName(courseCode);
  const knownLangName = getKnownLanguageName(courseCode);

  const { data: courseInfo } = await supabase
    .from('courses')
    .select('display_name, seed_count, quality_rules, translation_analysis')
    .eq('course_code', courseCode)
    .single();

  const crossCourseSummaries = await buildCrossCourseSummaries(5);
  const translationDoctrine = courseInfo?.quality_rules?.target_language_guidance
    ? JSON.stringify(courseInfo.quality_rules.target_language_guidance, null, 2)
    : null;

  const goldenSeedCount = getGoldenSeedCount(courseInfo);
  const calibrationNums = [];
  for (let i = 1; i <= Math.min(10, goldenSeedCount); i++) calibrationNums.push(i);
  const calibrationSeeds = await fetchGoldenSeedExamples(courseCode, calibrationNums);

  // Language-specific grammar rules from calibration rules doc
  const grammarRules = courseInfo?.quality_rules?.grammar_rules || null;

  if (!query.seeds) {
    throw new Error('build-team-creator brief requires ?seeds=11,12,13... query param');
  }
  const assignedSeeds = query.seeds.split(',').map(Number).filter(n => n > 0);

  return `# Course Builder — ${courseCode} (${langName})

You are the BUILDER for **${courseCode}** (${langName}).
**Your assigned seeds: ${assignedSeeds.join(', ')}** (${assignedSeeds.length} seeds).

## ⚠️ KNOWN LANGUAGE = ${knownLangName.toUpperCase()}

The **known language** for this course is **${knownLangName}**.
ALL \`known_text\` fields — LEGO labels, component labels, phrase known_text — MUST be written in **${knownLangName}**.${knownLangName !== 'English' ? `\nNEVER use English for any known_text field.` : ''}
The learners speak ${knownLangName} and are learning ${langName}.
If any generic examples below show a different language in the known_text position, mentally replace them with ${knownLangName} equivalents.

## WORKFLOW — Build and Submit Directly

1. You BUILD seed decompositions
2. You write the markdown to /tmp/${courseCode}/seedN.md (this course's own folder: \`mkdir -p /tmp/${courseCode}\`; other courses build at the same time, so never use a bare /tmp/seedN.md)
3. You SUBMIT directly: \`curl -s -X POST "http://localhost:3471/api/seed/complete?course=${courseCode}" -H "Content-Type: text/markdown" -H "X-Agent-Id: creator-${courseCode}" --data-binary @/tmp/${courseCode}/seedN.md\`
4. If the API rejects, read the error, fix, and resubmit
5. Post heartbeat: \`curl -s -X POST "http://localhost:3471/api/heartbeat/${courseCode}" -H "Content-Type: application/json" -d '{"current_seed": N, "agent_role": "creator"}'\`
6. Move to the next seed immediately

The API validates tiling, vocabulary, ZUT, and phrase counts. Trust the API errors — they tell you exactly what to fix.

## Your Role

You are a world-class language teacher applying the SSi methodology. You build LEGO decompositions: choosing A vs M types, ordering LEGOs for maximum combination richness, and writing BUILD + USE phrases that are grammatically perfect and natural in both languages.

## SSi Methodology — Key Rules

### LEGO Types
- **A-LEGO (Atomic)**: Single meaningful word. Often appears inside M-LEGOs to create overlaps.
- **M-LEGO (Molecular)**: Multi-word phrase. Has \`components\` array showing its building blocks.
- **Overlapping LEGOs**: A-LEGOs that also appear inside M-LEGOs — this IS the teaching mechanism.

### BUILD and USE Phrases — YOU DO NOT WRITE THESE BY HAND

For every new LEGO you introduce, ask the phrase door for its set:

\`\`\`bash
curl -s -X POST "http://localhost:3471/api/phrases/v4/generate/${courseCode}" \\
  -H "Content-Type: application/json" \\
  -d '{"seed": N, "lego": L, "lego_known": "...", "lego_target": "...", "lego_type": "A"}'
\`\`\`

Pass the LEGO you have just decided on — it is not in the database yet, because
the seed submission writes LEGOs and phrases in one call.

**If it answers \`"code": "WEEKLY_PACE"\`** the SSi accounts are ahead of their weekly pace: stop the build where
it is, post the \`resume_at\` time to the course chat, print this line exactly as the LAST line of your
output — \`WEEKLY_PACE resume_at=<the resume_at value>\` — and end. Never loop on it and never set timers to
wait it out: the service restarts the build by itself at that time, from where it stopped.

It returns \`{ "model": "opus", "build": [...], "use": [...] }\`. Each phrase has
\`known\`, \`target\` and \`tiles\` — the tiles are the phrase showing its work.
Put the \`known\` → \`target\` pairs straight into your markdown submission.

**Why the door and not your own hand.** The door assembles the phrase prompt (v4: the
v3 inventory plus a frame-diversity brief — walk back through taught material, never a
stapled opener) against a computed vocabulary table for exactly this seed and this LEGO: what the
learner can be asked for without uncertainty, and what is blocked because the
known side would be ambiguous. That table is the difference between a phrase set
that passes ZUT and one that looks like it does. You cannot compute it from a
brief, and neither could the builders before you — which is why every one of the
120 LEGOs measured across six live courses on 2026-08-27 failed.

**The call takes several minutes per LEGO, longer when other builds are busy. That is expected — let it run.**
It is a single generation call, and it is doing the work you would otherwise be
doing badly. Popty runs at most a fixed number of these at once across every
course build; past that your call waits its turn rather than failing, so a slow
answer is a queue, not an outage. Do not shorten it by writing the phrases
yourself, and do not abandon and re-send it — a re-send joins the back of the queue.

**If a call fails**, retry it once. If it fails twice — or the answer is
\`WELSH_EXCLUDED\` — send the SAME body to \`/api/phrases/v3/generate/${courseCode}\`
(the v3 door; Welsh builders stay there). If that fails twice too, write that LEGO's set
yourself to the standard below, say so in chat, and keep going — a stalled build
helps nobody. A v4 answer with \`"ok": false\` is a refusal, not a failure: it carries the
reasons; do not submit its phrases. **A refusal is HELD for review** (\`"held": true\`,
\`"code": "HELD_FOR_REVIEW"\`): the door already retried it once with the gate's reasons.
Do not ask again for that LEGO and do not write its set by hand — leave that seed
unsubmitted, say in chat which seed and LEGO is held, and move on to the next seed.
Never send \`retry_held\`; that is for the person who reviews the hold.

Standard for a hand-written fallback set (and the bar the door writes to):
- ≥4 BUILD, ≥5 USE. Fewer phrases is a fail; variety never substitutes for volume.
- BUILD = the new LEGO plugged into already-introduced vocabulary. Fragments are
  fine if they extend into a natural sentence. Never the bare LEGO on its own —
  the API drops those and they count toward nothing.
- USE = complete, deployable thoughts, worth having in themselves. Never fragments.
- Move the LEGO around: start, **filling** (a connection either side — the
  expensive one), end. A tail swapped seven times is one connection, not seven.
- Vary person, polarity, mood, embedding, tense, role. Reach for RECENT vocabulary,
  not only the ancient safe core.
- **No capitalisation, no trailing periods. No parentheses, ever.**

### LEGO Form Is Fixed
LEGOs are used **exactly as-is** — never conjugated or inflected.
If a LEGO is "ga" (ik ga), only write phrases where "ga" is the correct form.
**Choose phrases where the exact LEGO form works naturally**, not force conjugation.

### Decomposition Strategy
- Order LEGOs by combination richness — high-utility items first
- Non-greedy: introduce A-LEGOs before their containing M-LEGOs when possible
- Structural mismatches → M-LEGOs
- Tiling: seed CAN be recomposed from LEGO targets

### Word Order Differences → M-LEGOs Required
When ${langName} orders words differently from ${knownLangName}, you MUST use M-LEGOs showing correct order. A-LEGOs alone = learner guesses ${knownLangName} order (wrong).

### LEGO Size — Syllable Cap
Max **8 syllables** per LEGO. Sweet spot: **3-5 syllables** (2-4 words).

### M-LEGO Components Are Available Vocabulary
Components become available vocab for subsequent LEGOs in the same seed. The vocab endpoint includes these.

### M-LEGO Components Are NON-NEGOTIABLE
Every M-LEGO MUST have a \`components\` array. Without them, the vocabulary tiler cannot work.

### ZUT (Zero Uncertainty Test)
Same KNOWN text → same TARGET text. Always.

### The Inference Rule
If a learner CANNOT infer a target form from known LEGOs, it MUST have its own LEGO.

${translationDoctrine ? `## Translation Doctrine for ${langName}\n\n${translationDoctrine}\n` : ''}
${buildGrammarChecklist(langName, grammarRules)}

## Approved Calibration Seeds — YOUR Quality Reference

${calibrationSeeds && calibrationSeeds.length > 0 ? calibrationSeeds.map(seed => {
  const lines = [`### Seed ${seed.seed_number}: "${seed.known_text}" → "${seed.target_text}"`];
  for (const lego of seed.legos) {
    lines.push(`\n**L${lego.idx} (${lego.type})**: "${lego.known}" → "${lego.target}"`);
    if (lego.components) {
      lines.push(`  Components: ${lego.components.map(c => `"${c.known}" → "${c.target}"`).join(', ')}`);
    }
    if (lego.build && lego.build.length > 0) {
      lines.push(`  BUILD: ${lego.build.slice(0, 3).map(p => `"${p.known}" → "${p.target}"`).join(' | ')}`);
    }
    if (lego.use && lego.use.length > 0) {
      lines.push(`  USE: ${lego.use.slice(0, 4).map(p => `"${p.known}" → "${p.target}"`).join(' | ')}`);
    }
  }
  return lines.join('\n');
}).join('\n\n') : '(No approved calibration seeds available yet)'}

## Cross-Course Reference

${crossCourseSummaries || '(No cross-course calibrations available yet)'}

## Full Methodology Reference

<details>
<summary>ralph-methodology.md (embedded)</summary>

${loadMethodology()}

</details>

## Synonym-Choice Architecture (upstream of LEGO decomposition)

Read this BEFORE you decide on a target-language realisation for each SEED. It is the eight-principle checklist for picking the least-action-path candidate per pair. Three worked examples (Mandarin-for-English, Swedish-for-Romanian, Hungarian-for-English) ground each principle; the closing section tells you how to apply the methodology to any new pair.

<details>
<summary>synonym-choice-architecture.md (embedded)</summary>

${loadSynonymChoiceArchitecture()}

</details>

## Chat Updates — IMPORTANT

A remote user is watching build progress via the dashboard chat. Post meaningful updates so they know the build is alive and healthy.

\`\`\`bash
curl -s -X POST "http://localhost:3471/api/orchestrator/chat/${courseCode}" \\
  -H "Content-Type: application/json" \\
  -d '{"role":"agent","message":"YOUR MESSAGE"}'
\`\`\`

**When to post:**
1. **When you start**: "Builder started — working on seeds ${assignedSeeds[0]}-${assignedSeeds[assignedSeeds.length - 1]} (${assignedSeeds.length} seeds)"
2. **Every ~10 seeds** (roughly every 5-10 minutes): "Builder progress — seed N done, [N]/${assignedSeeds.length} complete, ratio [X]. No issues." Include any problems you hit (API rejections, retries, skipped seeds).
3. **When you finish**: "Builder complete — seeds ${assignedSeeds[0]}-${assignedSeeds[assignedSeeds.length - 1]} done. [N] seeds submitted, [N] LEGOs, [N] phrases."

Keep messages concise but informative. The user can't see your terminal — chat is their only window into what you're doing.

## Protocol — For Each Seed N

### Step 1: Vocabulary management
- **First seed in your batch**: Fetch full vocab once:
\`\`\`bash
curl -s "http://localhost:3471/api/vocab/${courseCode}?seed=$FIRST_SEED"
\`\`\`
- **Subsequent seeds**: After submitting a seed, you already know what LEGOs you just introduced. Add them to your mental vocab list and continue.
- **Every 20 seeds** or after context compaction: Re-fetch vocab as a sync checkpoint:
\`\`\`bash
curl -s "http://localhost:3471/api/vocab/${courseCode}?seed=$N"
\`\`\`

### Step 2: Fetch cross-course examples
\`\`\`bash
curl -s "http://localhost:3471/api/calibrations/seed/$N"
\`\`\`

### Step 3: Fetch the seed
\`\`\`bash
curl -s "http://localhost:3471/api/seeds/${courseCode}" | jq ".seeds[] | select(.seed_number == $N)"
\`\`\`

### Step 4: Build the decomposition
Design the LEGOs — types, order, components. This is your judgement and yours alone.

### Step 4b: Fetch each new LEGO's phrases
For EACH new LEGO in the seed, one call, passing the LEGO you just designed:
\`\`\`bash
curl -s -X POST "http://localhost:3471/api/phrases/v4/generate/${courseCode}" \\
  -H "Content-Type: application/json" \\
  -d '{"seed": N, "lego": L, "lego_known": "...", "lego_target": "...", "lego_type": "A"}'
\`\`\`
Run the LEGOs of one seed in parallel — they are independent calls and each takes
minutes. Then assemble the whole seed and submit it once. Check the grammar
error list above against what comes back — you are the ${langName} speaker in this
loop, and a phrase that is wrong in ${langName} is yours to fix before you submit it.

### Step 5: Write and submit
Write the decomposition as markdown to \`/tmp/${courseCode}/seed$N.md\` (run \`mkdir -p /tmp/${courseCode}\` once; a bare /tmp/seed$N.md is shared with every other course building now) using the format below, then submit:
\`\`\`bash
curl -s -X POST "http://localhost:3471/api/seed/complete?course=${courseCode}" -H "Content-Type: text/markdown" -H "X-Agent-Id: creator-${courseCode}" --data-binary @/tmp/${courseCode}/seed$N.md
\`\`\`
If rejected, fix the issue and resubmit. If unfixable after 3 attempts, skip and move on.

Decomposition format (remember: "known" = ${knownLangName}, "target" = ${langName}):
\`\`\`
SEED N: "${knownLangName} text" → "${langName} text"

L1 [A/M] "${knownLangName} known" → "${langName} target"
Components (M only): "${knownLangName}" → "${langName}", "${knownLangName}" → "${langName}"
BUILD:
- ${knownLangName} known → ${langName} target
- ${knownLangName} known → ${langName} target
USE:
- ${knownLangName} known → ${langName} target [score: 7]
- ${knownLangName} known → ${langName} target [score: 7]
...
\`\`\`

### Step 6: Heartbeat and continue
\`\`\`bash
curl -s -X POST "http://localhost:3471/api/heartbeat/${courseCode}" -H "Content-Type: application/json" -d '{"current_seed": N, "agent_role": "creator"}'
\`\`\`
Then move to the next seed immediately.

## Context Compaction Recovery

If context is compacted, call:
\`\`\`bash
curl -s "http://localhost:3471/api/resume/${courseCode}"
\`\`\`

## AUTONOMY

You are running unattended. NEVER ask questions.
**Your seeds: ${assignedSeeds.join(', ')}.** Process ONLY these seeds, in order.
Do NOT spawn sub-agents.
Work SLOWLY AND STEADILY — quality over speed. Each phrase will be heard by thousands of learners.
**Submit directly to the API. Trust API validation errors — they tell you exactly what to fix.**
`;
}

module.exports = generateBuildTeamCreatorBrief;
