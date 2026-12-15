/**
 * booth-actor-queue.cjs — A HUMAN ACTOR SEES ONLY WHAT WE PUT IN THEIR QUEUE, IN OUR ORDER.
 *
 * Kai and Aran, 2026-10-16 (job #247, after #189's Next pod button), starting with Dan
 * (cym_s_for_eng, human_dan_cym_s):
 *   1. Show only what we deliberately put in the actor's queue. Dan's whole cast backlog is
 *      ~2,456 lines, most of them cym_sv2_for_eng test-course lines; he was shown a practice-
 *      phrase batch card off that plan on his Pod 1 link, and offered "See your other lines".
 *   2. Name the current pod by its display name ('Pod 1'), not by anything else.
 *   3. After Pod 1 comes the 206 silent Southern seed sentences (released cym_s_for_eng seeds,
 *      Welsh target1 slot, Dan cast fill-only; job #180) — NOT the one-line guess-game pod
 *      (job #867), and not behind every later pod. Pods not in the queue are not offered.
 *   4. The health pod (cym_s_for_eng, job #457) was added to Dan's and Eleri's queues and then
 *      TAKEN OUT again, Kai 2026-10-21 relaying Aran: artists must not see it for now.
 *      BACK IN, Aran 2026-12-01 (health plan v2.1, decision d15: "We'll be recording south soon,
 *      the necessary content needs to be in the recording booth for Eleri and Dan"), job #348·AN:
 *      a 'Health pod' step, the men's lines (Wil Hughes, GP Patient) on Dan,
 *      the women's (Nurse Siân, the Doctor) on Eleri. It is cast by the pod's own speaker list
 *      (pod-declared-cast.cjs), because no cast was ever saved for it.
 *      MOVED, Aran 2026-12-01 16:46Z (job #360·AN): health now sits AFTER the New Welsh
 *      (cym_sv2_for_eng) steps and before the 206 cym_s_for_eng seeds, on both booths.
 *      ONE 'Health' CARD (Aran, 2026-12-02, cs #851): the step is titled 'Health' and its booth card is the voice's
 *      Health card (health-card.cjs), whose first section is this pod. Same mechanism as the North cards (pod lines on
 *      a pod step), so it moved with them; the step key 'health' and its lines are unchanged, so no take moved. South
 *      has no scene content yet, so its card is the 'Health pod' section alone until a South scene is approved.
 *
 * Eleri (cym_s_for_eng, human_eleri_cym_s), Kai 2026-10-21 (Aran's change of plan, job #467):
 * Pod 1 (finished), then the NEW content, cym_sv2_for_eng, in its natural order — seed
 * sentences, then LEGOs, then the practice-phrase batches — and only AFTER that the 206
 * cym_s_for_eng seed sentences (kept, not deleted). Nothing about her casting changed and no
 * take was touched: this list only decides what her booth shows.
 *
 * Dan, Kai 2026-10-21 (job #754): the same order as Eleri — Pod 1, cym_sv2_for_eng (he is cast
 * target1 there) seeds, LEGOs, practice-phrase batches, then his 206 cym_s_for_eng seeds last.
 * Health stayed out then (see 4 for its return); no casting, voice slot or take was touched.
 *
 * A voice listed here has an EXPLICIT, ORDERED queue. Every read of its booth (home summary,
 * whole list, pod link, step link) is cut to the lines of these steps and nothing else, and the
 * practice-phrase plan is not sent at all. A voice NOT listed here keeps the booth it had: this
 * is opt-in per actor, so Aran's and Catrin's booths are untouched.
 *
 * To change what an actor is asked to read, edit their list: a step is either a pod
 * ({pod: '<slug>'}) or a kind of course line ({kind: 'seed', role: 'target1'}). Order is the
 * order the Next button walks.
 *
 * Pure: no I/O. The router passes the built queue in.
 */
'use strict'

const { primaryPhraseCourse, phraseTrackKey } = require('./booth-home.cjs')
const podTextSwaps = require('./pod-text-swaps.cjs')
// A 'podswap' line is a pod line waiting for new words (pod-text-swaps.cjs); in a controlled queue it is part of its pod.
const POD_KINDS = new Set(['pod', 'takeg', 'podswap'])

const ACTOR_QUEUES = {
  human_dan_cym_s: [
    // Aran, 2026-12-02 (cs #65·AO): the South v2 lines where neither Dan nor Eleri has a human take — the last
    // audio blockers before Wednesday's launch — FIRST. Each is a re-record want with pin_top on the old
    // cym_s_for_eng TTS clip that the cym_sv2_for_eng slot shares (recordist-queue PINNED_KIND); his take replaces
    // that clip in place. The step empties itself as he reads them (the take clears the want).
    { key: 'pinned', title: 'Record these first', courseCode: 'cym_s_for_eng', kind: 'pinned' },
    // Kai 2026-12-15 (cs #638, T-495): a pin_top want on a cym_sv2_for_eng clip (S1037L03B01 target1, Dan's fumbled take) needs
    // this step, as Eleri's has; without it lineInStep drops the line from his booth.
    { key: 'pinned-sv2', title: 'Record these first', courseCode: 'cym_sv2_for_eng', kind: 'pinned' },
    { key: 'pod-1', title: 'Pod 1', courseCode: 'cym_s_for_eng', pod: 'pod-1' },
    // Pod 3 South (cs #947·AO, Aran 2026-12-04): declared cast in pod-declared-cast.cjs, so his/her lines only.
    { key: 'pod-3', title: 'Pod 3', courseCode: 'cym_s_for_eng', pod: 'pod-3' },
    // Kai, 2026-11-23 (cs #907): one live Southern practice phrase whose male slot is empty, named in
    // booth-wanted-phrases.cjs. A one-line step; it disappears from his queue once his take fills the slot.
    { key: 'wanted', title: 'One phrase for the live course', courseCode: 'cym_s_for_eng', kind: 'wantedphrase' },
    { key: 'sv2-seeds', title: 'New course: seed sentences', courseCode: 'cym_sv2_for_eng', kind: 'seed' },
    { key: 'sv2-legos', title: 'New course: LEGOs', courseCode: 'cym_sv2_for_eng', kind: 'lego' },
    { key: 'sv2-phrases', title: 'New course: practice phrases', courseCode: 'cym_sv2_for_eng', kind: 'phrase' },
    // The South health pod, his men's lines (d15, job #348·AN), AFTER the New Welsh (cym_sv2) steps and
    // before the 206 old seeds (Aran, 2026-12-01 16:46Z, job #360·AN).
    { key: 'health', title: 'Health', courseCode: 'cym_s_for_eng', pod: 'health' },
    { key: 'seeds', title: 'Seed sentences', courseCode: 'cym_s_for_eng', kind: 'seed', role: 'target1' },
  ],
  // Pod 1, then cym_sv2 in its natural order, then the 206 cym_s seeds (job #467).
  human_eleri_cym_s: [
    // The same pinned step as Dan's (cs #65·AO): empty unless a pin_top want names her.
    { key: 'pinned', title: 'Record these first', courseCode: 'cym_s_for_eng', kind: 'pinned' },
    // Aran, 2026-12-03 (cs #362): the five cym_sv2 South phrase rows cs #352 re-worded, both Welsh slots empty —
    // pinned by booth-wanted-phrases PINNED_PHRASE_LINES; her take fills her target2 slot (recordPhraseTake).
    { key: 'pinned-sv2', title: 'Record these first', courseCode: 'cym_sv2_for_eng', kind: 'pinned' },
    { key: 'pod-1', title: 'Pod 1', courseCode: 'cym_s_for_eng', pod: 'pod-1' },
    // Pod 3 South (cs #947·AO, Aran 2026-12-04): declared cast in pod-declared-cast.cjs, so his/her lines only.
    { key: 'pod-3', title: 'Pod 3', courseCode: 'cym_s_for_eng', pod: 'pod-3' },
    { key: 'sv2-seeds', title: 'New course: seed sentences', courseCode: 'cym_sv2_for_eng', kind: 'seed' },
    { key: 'sv2-legos', title: 'New course: LEGOs', courseCode: 'cym_sv2_for_eng', kind: 'lego' },
    { key: 'sv2-phrases', title: 'New course: practice phrases', courseCode: 'cym_sv2_for_eng', kind: 'phrase' },
    // The South health pod, her women's lines (d15, job #348·AN), AFTER the New Welsh (cym_sv2) steps and
    // before the 206 old seeds (Aran, 2026-12-01 16:46Z, job #360·AN).
    { key: 'health', title: 'Health', courseCode: 'cym_s_for_eng', pod: 'health' },
    { key: 'seeds', title: 'Seed sentences', courseCode: 'cym_s_for_eng', kind: 'seed', role: 'target2' },
  ],
}

/** The ordered steps of this voice's queue, or null when it has no controlled queue. */
function stepsFor(voiceId, queues = ACTOR_QUEUES) {
  const steps = queues[voiceId]
  return Array.isArray(steps) && steps.length ? steps : null
}

function lineInStep(line, step) {
  if (!line || !step || line.courseCode !== step.courseCode) return false
  if (step.pod) return POD_KINDS.has(line.kind || 'pod') && (line.podSlug === step.pod || line.podId === `${step.courseCode}:${step.pod}`)
  return line.kind === step.kind && (!step.role || line.role === step.role)
}

function stepOf(line, steps) {
  return steps.find((s) => lineInStep(line, s)) || null
}

/**
 * The queue cut to the actor's steps: lines outside every step are gone, the practice-phrase
 * plan is not sent, and the counts are counted over what is left. The same object back when the
 * voice has no controlled queue.
 */
function scopeQueue(voiceId, queue, queues = ACTOR_QUEUES) {
  const steps = stepsFor(voiceId, queues)
  if (!steps || !queue) return queue
  const inStep = (queue.lines || []).filter((l) => stepOf(l, steps))
  // A pending pod swap REPLACES the pod line it will change: the pod line (old words, already recorded) steps aside
  // for the new-words line, so the pod card owes the new words and not the old ones as well (job #849: Dan's Siân).
  const swapped = new Set()
  for (const l of inStep) {
    const sw = podTextSwaps.parsePodSwapLineId(l.id)
    if (l.kind === 'podswap' && sw) { swapped.add(sw.sentenceId); for (const d of l.duplicateOf || []) swapped.add(d.sentenceId) }
  }
  const stepsAside = (l) => (l.kind || 'pod') === 'pod' && swapped.has(l.id)
  const lines = inStep.filter((l) => !stepsAside(l)).map((l) => (l.kind === 'podswap' ? { ...l, inPodCard: true } : l))
  const asideAll = (queue.lines || []).filter((l) => stepOf(l, steps) && stepsAside(l))
  // The queue's own tally covers recorded lines too, which `lines` omits unless asked for them;
  // without one (an older cached queue) the counts fall back to the lines in hand.
  const tally = Array.isArray(queue.tally) ? queue.tally.filter((t) => stepOf(t, steps)) : null
  // The practice-phrase batch plan is sent only to an actor whose queue has a phrase step; the
  // non-enumerable readers (openPhraseBatch, allPhraseLines) do not survive the spread, so
  // they are carried over by hand.
  const keepPhrases = steps.some((s) => s.kind === 'phrase')
  // THE TOP NUMBER COUNTS THE WHOLE PHRASE PLAN (job #463). The tally is built from the cast lines
  // before the phrase plan is added (recordist-queue finishQueue, then withPhraseBatch), so it holds
  // no phrase lines, and `lines` holds only the one batch served. A phrase step whose course has
  // batches in the plan is counted over those batches — as nextStepFor counts it — and its lines are
  // taken out of the tally / line count so nothing is counted twice.
  const plan = keepPhrases && queue.phrases && !queue.phrases.unavailable && Array.isArray(queue.phraseBatches) ? queue.phraseBatches : null
  const planned = steps.filter((s) => s.kind === 'phrase' && plan && plan.some((b) => b && b.courseCode === s.courseCode))
  const planBatches = planned.length ? plan.filter((b) => b && planned.some((s) => s.courseCode === b.courseCode)) : []
  const notPlanned = (l) => !planned.some((s) => lineInStep(l, s))
  const counted = tally ? tally.filter(notPlanned) : lines.filter(notPlanned)
  // The tally still counts the pod lines that stepped aside (they are in `asideAll` only when the queue carries
  // recorded lines, which the home screen's does); take them off so the card and the top number agree.
  const total = (tally ? counted.reduce((n, t) => n + t.total, 0) : counted.length) - (tally ? asideAll.length : 0) +
    planBatches.reduce((n, b) => n + (b.total || 0), 0)
  const recorded = (tally ? counted.reduce((n, t) => n + t.recorded, 0) : counted.filter((l) => l.recorded).length) - (tally ? asideAll.filter((l) => l.recorded).length : 0) +
    planBatches.reduce((n, b) => n + (b.recorded || 0), 0)
  const inPods = (p) => steps.some((s) => s.pod && s.courseCode === p.courseCode && (p.podSlug === s.pod || p.podId === `${s.courseCode}:${s.pod}`))
  const scoped = {
    ...queue,
    lines,
    tally,
    total,
    recorded,
    remaining: total - recorded,
    phrases: keepPhrases ? queue.phrases || null : null,
    phraseBatches: keepPhrases ? queue.phraseBatches || null : null,
    openPhraseBatch: keepPhrases ? queue.openPhraseBatch || null : null,
    notReady: (queue.notReady || []).filter(inPods),
    handedOn: (queue.handedOn || []).filter(inPods),
    actorQueue: true,
  }
  if (keepPhrases && queue.allPhraseLines) {
    Object.defineProperty(scoped, 'allPhraseLines', { enumerable: false, configurable: true, value: queue.allPhraseLines })
  }
  if (keepPhrases && queue.openPhraseBatch) {
    Object.defineProperty(scoped, 'openPhraseBatch', { enumerable: false, configurable: true, value: queue.openPhraseBatch })
  }
  return scoped
}

/** The step a link names: ?step=<key>, else the step holding ?pod=<slug or id>, else null. */
function stepForLink(voiceId, { course, pod, step } = {}, queues = ACTOR_QUEUES) {
  const steps = stepsFor(voiceId, queues)
  if (!steps) return null
  return steps.find((s) => (step && s.key === step && (!course || s.courseCode === course)) ||
    (!step && pod && s.pod && (s.pod === pod || `${s.courseCode}:${s.pod}` === pod) && (!course || s.courseCode === course))) || null
}

/** What the booth says a step is: a pod by its name, a set of lines by its name and how many are left. */
function stepLabel(step, remaining) {
  return step.pod ? step.title : `${step.title} (${remaining})`
}

/**
 * Where a step link goes when its step is finished: the next step in the actor's order with
 * lines still owed, then round from the top. Shaped as the router's `podsDone` so the booth's
 * Next button reads it unchanged; `remainingOutsidePods` is always 0, because nothing outside
 * the queue is the actor's to see.
 *
 * A PHRASE STEP IS THE WHOLE PLAN, NOT THE BATCH ON SCREEN (Eleri, 2026-10-23). The queue's
 * `lines` carry only the ONE phrase batch the plan serves (recordist-queue.cjs withPhraseBatch),
 * so counting a phrase step over `lines` said "practice phrases (11)" with 11,883 still owed, and
 * a finished step never offered itself again — so the step link kept sending her back to the
 * eleven lines she had skipped in batch 3 and never on to batch 4. Pass the plan
 * (`{phrases, phraseBatches}`, as scopeQueue keeps them) and a phrase step is counted over every
 * batch of both passes; standing in it, Next is the plan's next batch with lines left
 * (`track`/`batch`, the home screen's own batch address), before any other step.
 * @returns {{current: object|null, nextPod: object|null, remainingOutsidePods: 0}|null}
 */
function nextStepFor(voiceId, lines, currentStep, queues = ACTOR_QUEUES, { phrases = null, phraseBatches = null } = {}) {
  const steps = stepsFor(voiceId, queues)
  if (!steps) return null
  const plan = phrases && !phrases.unavailable && Array.isArray(phraseBatches) && phraseBatches.length ? phraseBatches : null
  const owed = (b) => Math.max(0, (b.total || 0) - (b.recorded || 0))
  const planFor = (s) => (plan && s.kind === 'phrase' ? plan.filter((b) => b.courseCode === s.courseCode) : null)
  const tally = steps.map((s) => {
    const batches = planFor(s)
    const mine = batches ? null : (lines || []).filter((l) => lineInStep(l, s))
    const total = batches ? batches.reduce((n, b) => n + (b.total || 0), 0) : mine.length
    const remaining = batches ? batches.reduce((n, b) => n + owed(b), 0) : mine.filter((l) => !l.recorded).length
    return {
      step: s.key,
      title: s.title,
      label: stepLabel(s, remaining),
      courseCode: s.courseCode,
      podSlug: s.pod || null,
      podTitle: stepLabel(s, remaining),
      total,
      remaining,
    }
  })
  const at = currentStep ? steps.findIndex((s) => s.key === currentStep.key) : -1
  const order = at === -1 ? tally : [...tally.slice(at + 1), ...tally.slice(0, at)]
  // Standing in a phrase step: the plan's batches after the one served, in served order (pass 1,
  // then pass 2), numbered as the home screen's cards number them (1-based within a pass).
  let laterBatch = null
  const here = at === -1 ? null : steps[at]
  const batches = here ? planFor(here) : null
  if (batches) {
    // Numbered per card (course and pass), as the home screen's cards number them (job #179).
    const numbered = batches.map((b) => ({ b, n: batches.filter((x) => x.pass === b.pass && x.courseCode === b.courseCode).indexOf(b) + 1 }))
    const served = numbered.findIndex(({ b }) => b.pass === phrases.pass && b.batch === phrases.batch && b.courseCode === phrases.courseCode)
    const pick = numbered.slice(served + 1).find(({ b }) => owed(b) > 0)
    if (pick) {
      const left = owed(pick.b)
      const label = `${here.title}, pass ${pick.b.pass} batch ${pick.n} (${left})`
      laterBatch = { ...tally[at], label, podTitle: label, track: phraseTrackKey(pick.b.pass, pick.b.courseCode, primaryPhraseCourse(plan)), batch: pick.n, remaining: left }
    }
  }
  return {
    current: at === -1 ? null : tally[at],
    nextPod: laterBatch || order.find((t) => t.remaining > 0) || null,
    remainingOutsidePods: 0,
  }
}

module.exports = { ACTOR_QUEUES, stepsFor, lineInStep, scopeQueue, stepForLink, stepLabel, nextStepFor }
