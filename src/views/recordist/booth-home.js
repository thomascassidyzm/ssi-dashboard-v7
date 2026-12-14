/**
 * THE BOOTH'S HOME SCREEN, decided here and drawn by BoothHome.vue (Aran, 2026-10-14, job #347).
 *
 * He chose Option A of the #335 mockups — a home screen of cards, one per piece of work — with
 * Option B's "Up next" card on top and Option C's tickable boxes down the side, so he chooses
 * which batches and scripts he is doing and Up next only ever offers one of those.
 *
 * UP NEXT ORDER, his ruling: new sentences before practice phrases, then everything else in the
 * queue's own order. LEGOs sit between the two (job #378: "sentences, then LEGOs, then phrases"). Within a piece of work, the first ticked batch that still has lines to read
 * and can be opened (practice phrases are recommended one served batch at a time; every batch can still be opened by hand).
 *
 * The ticks are this browser's memory of what he is doing and nothing else: they decide what Up
 * next offers, never which lines are in the queue or how they are served. Stored as what he has
 * UNticked, so a piece of work that appears later starts ticked. An unticked piece of work is
 * also HIDDEN from the cards (Aran, job #378: "unchecking a tickbox on the right must hide the
 * matching card"); the tick list keeps it, so ticking it again brings it back.
 */

/** A batch's own id in the tick list. */
export const batchTickId = (trackKey, n) => `${trackKey}#${n}`

// The Introductions card (job #587) is new work too: every intro of the new Welsh courses.
// Pod 1 English (job #537) is new reading too: its card sits with the new work, after the phrases.
// Pod lines waiting on new words (job #551) are new reading too, and go first: the pod changes when they are read.
// The Encouragements card (job #104·AL) is new reading too: lines edited on the learner app's admin page, owed a take.
// The Health card (cs #851) is new work too: its scenes are new reading, and its pod section was on new-work cards before.
export const isNewWork = (t) =>
  t.kind === 'pinned' || t.kind === 'health' || t.kind === 'phrase' || t.kind === 'podknown' || t.kind === 'podswap' || t.kind === 'introsentence' || t.kind === 'encouragement' || (t.kind === 'lego' && !!t.newCourse) || (t.kind === 'seed' && (t.newCourse || t.seedExisting === false))

/** A piece of work cut into batches the reader ticks one by one (sentences, LEGOs, introductions). */
// The Health card's batches are its SECTIONS (Health pod, Scene 1, …; cs #851), each ticked like a batch.
export const hasBatchTicks = (t) => (t.kind === 'seed' || t.kind === 'lego' || t.kind === 'introsentence' || t.kind === 'health') && (t.batches || []).length > 1

// A line read on this device and still uploading is NOT left to read (job #791): `uploading` is
// set by withDeviceTakes below, and counts as done everywhere a batch is judged.
const left = (x) => Math.max(0, (x.total || 0) - (x.recorded || 0) - (x.uploading || 0))
export const isFinished = (t) => t.total > 0 && left(t) === 0

/**
 * THE DEVICE'S TAKES IN THE HOME COUNTS (Aran, 2026-10-15, job #791: "it shows me as NOT having
 * recorded any of the batches I have just done" — 242 takes were still on his Chromebook's shelf).
 * The summary counts what the SERVER holds; this adds, per batch, the lines with a take still on
 * this device as `uploading` (amber), never as `recorded` (green, the server's word).
 *   unsent      — line ids with bytes on this device the server has not confirmed
 *   placeOf(id) — {track, batch, recorded?} or null when this device does not know where the line is
 * A line the server already counts (a re-read of a recorded line) adds nothing, and a batch never
 * shows more than its total.
 */
export function withDeviceTakes(tracks, { unsent = [], placeOf = () => null } = {}) {
  const per = new Map()
  for (const id of unsent) {
    const p = placeOf(id)
    if (!p || p.recorded) continue
    const k = batchTickId(p.track, p.batch)
    per.set(k, (per.get(k) || 0) + 1)
  }
  if (!per.size) return tracks
  return tracks.map((t) => {
    let up = 0
    const batches = (t.batches || []).map((b) => {
      const n = Math.min(per.get(batchTickId(t.key, b.n)) || 0, Math.max(0, (b.total || 0) - (b.recorded || 0)))
      if (!n) return b
      up += n
      return { ...b, uploading: n }
    })
    return up ? { ...t, batches, uploading: up } : t
  })
}

/**
 * WHAT THIS DEVICE HAS RECORDED OF THE BATCH ON SCREEN, by line id (job #818). `credit` is
 * { 'track#n': [lineId] }; returns it unchanged unless the lines on screen are the batch the
 * address names — `served` is the server's answer they came in ({ track, batch }), and until it
 * names `scope` the lines belong to the batch just left. Ids only ever accumulate, except that a refused take is taken back off.
 */
export function creditLoadedBatch(credit, { scope, served, lines, isRecorded, isRefused = () => false }) {
  if (!scope || !served || served.track !== scope.track || Number(served.batch) !== Number(scope.batch)) return credit
  const k = `${scope.track}#${scope.batch}`
  const have = new Set(credit[k] || [])
  const before = [...have].join()
  for (const l of lines || []) {
    // A take the server then refused is no longer recorded: it is credited no more (F54).
    if (isRefused(l)) have.delete(l.id)
    else if (isRecorded(l)) have.add(l.id)
  }
  return [...have].join() === before ? credit : { ...credit, [k]: [...have] }
}

// WHERE EACH LINE THIS DEVICE HAS OPENED SITS (job #791), so a take still on the shelf can be
// counted against its batch without reading the whole queue. lineId → [track, batch, recorded].
// Kept small: entries for lines no longer on the shelf are dropped once it passes PLACES_MAX.
const placesKey = (voiceId) => `booth.home.places.${voiceId}`
export const PLACES_MAX = 4000
export function loadPlaces(voiceId, storage = globalThis.localStorage) {
  try {
    const obj = JSON.parse((storage && storage.getItem(placesKey(voiceId))) || '{}')
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
  } catch { return {} }
}
/** Merge `entries` ({lineId: [track, batch, recorded]}) in; returns the stored map. */
export function savePlaces(voiceId, entries, { keep = null, storage = globalThis.localStorage } = {}) {
  let all = { ...loadPlaces(voiceId, storage), ...entries }
  const ids = Object.keys(all)
  if (ids.length > PLACES_MAX && keep) {
    const pruned = {}
    for (const id of ids) if (keep.has(id) || id in entries) pruned[id] = all[id]
    all = pruned
  }
  try { storage && storage.setItem(placesKey(voiceId), JSON.stringify(all)) } catch { /* private mode / full */ }
  return all
}
export function placeFromEntry(e) {
  return Array.isArray(e) && e.length >= 2 ? { track: e[0], batch: e[1], recorded: !!e[2] } : null
}

/**
 * UP NEXT'S RULE, not a lock: practice phrases are RECOMMENDED one served batch at a time, and
 * pass 2 only once pass 1 is finished. It decides what Up next and a whole-card tap offer; it no
 * longer decides what can be opened (Aran, job #697: "we should be able to open the current batch
 * or future batches").
 */
export function trackLocked(t, tracks) {
  if (t.kind !== 'phrase' || t.pass !== 2) return false
  // Pass 2 opens when pass 1 is finished everywhere — the server's rule spans every course, and
  // since job #179 a two-course reader has a pass-1 card per course.
  return tracks.some((x) => x.kind === 'phrase' && x.pass === 1 && !isFinished(x))
}
/** Is this the batch Up next may recommend? Sentences and LEGOs: any; phrases: the served one. */
export function batchRecommendable(t, b, tracks) {
  if (t.kind !== 'phrase') return true
  return !trackLocked(t, tracks) && !!b.current
}
/** Can the reader open this batch from the home cards or the tick panel? Every batch can be. */
export function batchOpenable() { return true }

/**
 * A POD HE HAS STARTED AND NOT FINISHED COMES FIRST (Kai, 2026-10-28, job #8·AA): "Pod 1 (and any
 * pod-type batch a recorder has started) should come up as the priority." Dan read 68 of his 91
 * Pod 1 lines, then Up next sent him on to new sentences (which rank above scripts) and the 22
 * left from scene 15 sat unremarked under "Other scripts". A script with at least one line
 * recorded (or uploading from this device) and lines still left is offered before anything else.
 * A pod nobody has started keeps its old place; nothing is locked and the ticks still win.
 */
// A Health card whose lines are a Welsh pod script (scriptPod, cs #851) counts too: Dan's and Eleri's Health pod did.
export const isStartedPod = (t) =>
  !!t && (t.kind === 'pod' || (t.kind === 'health' && !!t.scriptPod)) && !!t.podSlug && ((t.recorded || 0) + (t.uploading || 0)) > 0 && !isFinished(t)

/**
 * Up next's order: a started pod, then new sentences, LEGOs and the LEGO Introductions, practice phrases (pass 1,
 * pass 2), then the rest. The Introductions sit with the LEGOs, ahead of the phrases (Aran, 2026-11-02: he could
 * not find them under four phrase cards and wants to concentrate on them this week).
 */
export function orderedTracks(tracks) {
  // A PINNED card (cs #65·AO: lines a course is waiting on, marked pin_top on their want) is first of all.
  const rank = (t) => (t.kind === 'pinned' ? -2 : isStartedPod(t) || t.kind === 'podswap' ? -1 : t.kind === 'seed' && isNewWork(t) ? 0 : (t.kind === 'lego' && isNewWork(t)) || t.kind === 'introsentence' ? 1 : t.kind === 'phrase' ? 2 : 3)
  return tracks.map((t, i) => ({ t, i })).sort((a, b) => (rank(a.t) - rank(b.t)) || (a.i - b.i)).map((x) => x.t)
}

/**
 * WHY A PINNED LINE IS BACK (Aran, 2026-12-07, cs #633·AQ): one short line under a 'Record these first' line —
 * "<reason> · <D Mon>", the date in UK time ("Built-in mic, Tom judged unusable · 2 Dec"). No reason: null, and
 * the booth draws nothing — no placeholder, no guess. A reason with no usable date is the reason alone.
 */
export function pinWhy(line) {
  const reason = line && typeof line.pinReason === 'string' ? line.pinReason.trim() : ''
  if (!reason) return null
  const at = line.pinnedAt ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(line.pinnedAt) ? `${line.pinnedAt}T12:00:00Z` : line.pinnedAt) : null
  if (!at || Number.isNaN(at.getTime())) return reason
  const day = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })
  return `${reason} · ${day}`
}

/** The three groups on the page: new work, other scripts, finished. Empty tracks are dropped. */
export function groupTracks(tracks) {
  const live = tracks.filter((t) => t.total > 0)
  return {
    main: orderedTracks(live.filter((t) => isNewWork(t) && !isFinished(t))),
    other: live.filter((t) => !isNewWork(t) && !isFinished(t)),
    finished: live.filter(isFinished),
  }
}

export function isTicked(off, id) { return !off.has(id) }

/** The cards to draw: unticked ones are hidden. Returns {shown, hidden}. */
export function splitTicked(tracks, off = new Set()) {
  const shown = []
  const hidden = []
  for (const t of tracks) (isTicked(off, t.key) ? shown : hidden).push(t)
  return { shown, hidden }
}

/** The card list never repeats the Up next hero (Aran, 2026-10-15): drop the hero's section from it. */
export function withoutHero(tracks, hero) {
  return hero ? tracks.filter((t) => t.key !== hero.track.key) : tracks
}

/**
 * EVERY SECTION, ALWAYS LISTED (Aran, 2026-10-15, job #823: "This page should always show all the
 * available sets. They should all be listed in the right-hand side, and if they're checked in the
 * right-hand side they should appear on the left as well").
 *
 * The tick panel used to list only unfinished sections, so a section went missing the moment it
 * read as finished — all recorded, or all amber with takes still uploading (#791), or credited
 * with another batch's lines (#818) — which is how the North LEGOs and then the North sentences
 * vanished. The panel now lists every section with lines, finished ones last and marked so.
 */
export function tickableTracks(tracks) {
  const g = groupTracks(tracks)
  return [...g.main, ...g.other, ...g.finished]
}

/**
 * THE LEFT-HAND SIDE, decided in one place so it can be tested: Up next, the cards, the finished
 * rows, and what is hidden because he unticked it. Every ticked section is on the left — as the
 * Up next hero (whose card is not repeated, #708), as a card, or as a finished row — and every
 * unticked one is named in the hidden note. Nothing else drops a section.
 */
export function homeLayout(tracks, off = new Set()) {
  const g = groupTracks(tracks)
  const hero = upNext(tracks, off)
  const main = splitTicked(g.main, off)
  const other = splitTicked(g.other, off)
  const finished = splitTicked(g.finished, off)
  return {
    hero,
    main: withoutHero(main.shown, hero),
    other: withoutHero(other.shown, hero),
    finished: finished.shown,
    hidden: [...main.hidden, ...other.hidden, ...finished.hidden],
    tickables: [...g.main, ...g.other, ...g.finished],
  }
}

/**
 * A PARTIAL SUMMARY NEVER DROPS A SECTION (job #823). When the server could not count one kind
 * of section this time (`partial: ['phrase']` — the practice-phrase plan read failed or timed
 * out), the sections of that kind from the home screen already drawn (or this device's kept one)
 * are carried over with their last known counts and marked `counting`, until a full answer
 * replaces them. Sections of every other kind come from the new answer as they are.
 */
export function keepListedSections(fresh, previous) {
  if (!fresh || !Array.isArray(fresh.tracks)) return fresh
  const partial = new Set(Array.isArray(fresh.partial) ? fresh.partial : [])
  if (fresh.phrases && fresh.phrases.unavailable) partial.add('phrase')
  if (!partial.size || !previous || !Array.isArray(previous.tracks)) return fresh
  const have = new Set(fresh.tracks.map((t) => t.key))
  const carried = previous.tracks
    .filter((t) => partial.has(t.kind) && !have.has(t.key))
    .map((t) => ({ ...t, counting: true }))
  if (!carried.length) return fresh
  const out = { ...fresh, tracks: [...fresh.tracks, ...carried] }
  // Keep the phrase summary the carried cards were drawn with, so their batch names still read.
  if (partial.has('phrase') && previous.phrases && !previous.phrases.unavailable) out.phrases = previous.phrases
  return out
}

/** A card's batch rows to draw: an unticked batch is hidden like an unticked card. */
export function shownBatches(t, off = new Set()) {
  if (!hasBatchTicks(t)) return t.batches || []
  return (t.batches || []).filter((b) => isTicked(off, batchTickId(t.key, b.n)))
}

/**
 * What Up next offers: {track, batch} or null. Ticks: a track unticked is skipped whole; a batch
 * unticked is skipped within its track.
 */
export function upNext(tracks, off = new Set()) {
  for (const t of orderedTracks(tracks)) {
    if (isFinished(t) || !isTicked(off, t.key) || trackLocked(t, tracks)) continue
    for (const b of t.batches || []) {
      if (left(b) === 0) continue
      if (!batchRecommendable(t, b, tracks)) continue
      if (hasBatchTicks(t) && !isTicked(off, batchTickId(t.key, b.n))) continue
      return { track: t, batch: b }
    }
  }
  return null
}

/**
 * THE NEXT BATCH WHEN ONE IS FINISHED (Aran, 2026-10-16, job #203: phrase.1 batch 2 done, and the
 * end screen's only way on was Home). `scope` is the batch just finished, {track, batch}. Returns
 * {track, batch} or null when nothing he has ticked is left anywhere.
 *   0. a pod he has started and not finished (isStartedPod), whatever section he has just left;
 *   1. a later batch of the same section with lines left — practice phrases too: the next batch
 *      is opened by hand, not waited for (job #697: "open the current batch or future batches");
 *   2. else the next section in Up next's order (orderedTracks), first the batch Up next would
 *      recommend, else its first batch with lines left;
 *   3. else whatever Up next offers anywhere (an earlier section or batch still owed).
 * The batch just finished is never offered, and the ticks are obeyed as Up next obeys them.
 */
export function nextBatchAfter(tracks, scope, off = new Set()) {
  if (!scope) return null
  const here = (t, b) => t.key === scope.track && b.n === scope.batch
  const usable = (t, b) => left(b) > 0 && !here(t, b) && (!hasBatchTicks(t) || isTicked(off, batchTickId(t.key, b.n)))
  const ordered = orderedTracks(tracks)
  const at = ordered.findIndex((t) => t.key === scope.track)
  if (at === -1) return null
  const cur = ordered[at]
  // A SECTIONED SCRIPT CARD IS READ THROUGH BEFORE ANYTHING ELSE (Aran, 2026-12-14, cs #760: "when I click on 'next
  // batch' after one of the vocab areas for Fred's game, it takes me to a health pod. I would rather have all the vocab
  // for Fred's game in one card"). On a voiceover card cut by section (Fred's game), Next batch is the next section
  // with lines left, then any earlier one still owed — even ahead of a started pod — and leaves the card only when done.
  if (cur.kind === 'voiceover' && isTicked(off, cur.key) && (cur.batches || []).some((b) => b.section)) {
    const bs = cur.batches || []
    const stay = bs.find((b) => b.n > scope.batch && usable(cur, b)) || bs.find((b) => b.n < scope.batch && usable(cur, b))
    if (stay) return { track: cur, batch: stay }
  }
  // 0. A POD HE HAS STARTED, before the next batch of anything else (Kai, 2026-10-28, job #8·AA):
  //    the end screen's "next batch" is how Dan drifted from Pod 1 into 502 new sentences.
  const pod = ordered.find((t) => t.key !== scope.track && isStartedPod(t) && isTicked(off, t.key))
  const podBatch = pod && (pod.batches || []).find((b) => usable(pod, b))
  if (podBatch) return { track: pod, batch: podBatch }
  // An unticked section offers none of its own batches (it falls through to the next ticked one).
  const later = !isTicked(off, cur.key) ? null : (cur.batches || []).find((b) => b.n > scope.batch && usable(cur, b))
  if (later) return { track: cur, batch: later }
  for (const t of ordered.slice(at + 1)) {
    if (isFinished(t) || !isTicked(off, t.key) || trackLocked(t, tracks)) continue
    const bs = (t.batches || []).filter((b) => usable(t, b))
    const b = bs.find((x) => batchRecommendable(t, x, tracks)) || bs[0]
    if (b) return { track: t, batch: b }
  }
  const up = upNext(tracks.map((t) => (t.key !== scope.track ? t
    : { ...t, batches: (t.batches || []).filter((b) => b.n !== scope.batch) })), off)
  return up
}

/** The batch to open when a whole card is tapped, or null when he should pick from its list. */
export function firstOpenBatch(t, tracks) {
  return (t.batches || []).find((b) => left(b) > 0 && batchRecommendable(t, b, tracks)) || null
}

const tickKey = (voiceId) => `booth.home.unticked.${voiceId}`
export function loadUnticked(voiceId, storage = globalThis.localStorage) {
  try {
    const raw = storage && storage.getItem(tickKey(voiceId))
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr : [])
  } catch { return new Set() }
}
export function saveUnticked(voiceId, off, storage = globalThis.localStorage) {
  try { storage && storage.setItem(tickKey(voiceId), JSON.stringify([...off])) } catch { /* private mode */ }
}

// WHICH SECTIONS' BATCH LISTS ARE OPEN in the tick panel (job #392): shut unless he opened one,
// remembered per section key on this device. Section keys name the course, so one list serves
// every voice's booth.
const TICKS_OPEN_KEY = 'popty.boothTicksOpen'
export function loadTicksOpen(storage = globalThis.localStorage) {
  try {
    const arr = JSON.parse((storage && storage.getItem(TICKS_OPEN_KEY)) || '[]')
    return Array.isArray(arr) ? arr.filter((k) => typeof k === 'string') : []
  } catch { return [] }
}
export function saveTicksOpen(keys, storage = globalThis.localStorage) {
  try { storage && storage.setItem(TICKS_OPEN_KEY, JSON.stringify([...new Set(keys)])) } catch { /* private mode */ }
}

// THE LAST HOME SCREEN, kept on this device (job #378). A phone coming back to the tab often
// reloads the page; the home screen is drawn from this at once and replaced by the server's
// answer when it lands, so a reload is never a blank "Getting your lines…" again.
const snapKey = (voiceId) => `booth.home.summary.${voiceId}`
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 3600 * 1000
export function loadSummarySnapshot(voiceId, storage = globalThis.localStorage, now = Date.now()) {
  try {
    const raw = storage && storage.getItem(snapKey(voiceId))
    const snap = raw ? JSON.parse(raw) : null
    if (!snap || !snap.data || !Array.isArray(snap.data.tracks) || now - snap.at > SNAPSHOT_MAX_AGE_MS) return null
    return snap.data
  } catch { return null }
}
// A SNAPSHOT THAT CANNOT BE SAVED IS NOT LEFT BEHIND (job #829): with the device's storage full
// (hundreds of takes' places kept beside it) the write failed silently and the OLDER snapshot
// stayed, to be drawn first on every arrival. It is removed instead, so a failed write costs a
// slower arrival, never an out-of-date home.
export function saveSummarySnapshot(voiceId, data, storage = globalThis.localStorage, now = Date.now()) {
  try { storage && storage.setItem(snapKey(voiceId), JSON.stringify({ at: now, data })) } catch {
    try { storage && storage.removeItem(snapKey(voiceId)) } catch { /* private mode */ }
  }
}
