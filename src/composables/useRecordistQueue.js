// src/composables/useRecordistQueue.js
//
// The upload queue for the ONE recordist surface (/r/:voiceId).
//
// Why not useUploadQueue? That one is a module-level singleton wired to the
// per-course JSON route (/api/production/:course/recording/upload) and keyed by
// item index. The recordist queue is BY LANGUAGE, not by course: a line is
// identified by its lineId, and the take goes to the multipart route
// POST /api/recording/voice/:voiceId/take. Bending the old singleton to carry
// both shapes would make a load-bearing file harder to read for every studio
// that already depends on it, so this is its own small thing.
//
// THE QUEUE IS NOT THE TAKE. Since 2026-09-03 this composable holds no audio:
// every take lives in IndexedDB (src/services/takeStore.js) from the instant it
// is captured, and this file is only the thing that walks that shelf and posts
// what is on it. That is the difference between "the tab closed and the take is
// gone" and "the tab closed and the take goes up next time the booth opens".
// Tom's ruling that night: "everything that is recorded is 100% uploaded.
// Always - we can NOT have things hanging and never getting to popty."
//
// So the three rules this file exists to keep:
//   1. Nothing is uploaded that was not persisted FIRST.
//   2. A transient failure is retried for ever — no MAX_RETRIES, no discard.
//   3. Bytes are deleted only on a 2xx with an audioId, or on a 4xx refusal
//      whose words are shown to the artist. Never on a timer, never on a count.
//
// Superseding: a re-read of a line drops any earlier take of the
// SAME line still waiting, and clears the stored clip for that line until the
// new take lands — playing the superseded clip while the screen says "stored"
// is the exact lie useStoredClip.js exists to prevent.

import { ref, reactive } from 'vue'
import { recordingApiBase as apiBase, withBoothKey } from '@/services/recordingApi'
import { openTakeStore, createTakeStore, createMemoryBackend, DURABLE_TAKES_FEATURE } from '@/services/takeStore'
import { createUploadConcurrency, inFlightKeys, CONCURRENCY_HEADER } from '@/services/uploadConcurrency'

export { DURABLE_TAKES_FEATURE }

/**
 * How long one upload attempt may run before it counts as failed.
 *
 * `fetch` has no timeout of its own. On a phone that walks out of signal
 * mid-post, the promise below simply never settles: the take sits on "Saving…
 * not playable yet" for ever, the whole sequential queue stops behind it, and
 * every line the recordist reads after that point queues up behind a request
 * that is never coming back. There is no terminal state and nothing on the
 * screen ever says so — which is the one failure this queue must not have.
 *
 * 90 s is deliberately generous: a 250 KB take on a bad connection, plus the
 * server's own trim, master, S3 write and provenance row, is a few seconds on a
 * good day and tens on a bad one. This is the "the network has gone" line, not
 * a performance budget. A timeout is transient, so the take stays on the shelf
 * and comes round again under the store's backoff.
 */
const UPLOAD_TIMEOUT_MS = 90000

/**
 * ASK THE BROWSER NOT TO EVICT THE SHELF (cs #601·AT, Kai 10 Dec: "check for any other routes whole
 * recording sessions could be lost"). Without this, IndexedDB is "best-effort" storage: Chrome may clear
 * it under low disk, and Safari's 7-day rule can wipe a site's storage after a week without a visit —
 * a week of unsent takes with it. persist() is silent on Chrome/Edge/Safari (granted or not, no dialog);
 * Firefox alone shows a permission prompt, so it is skipped there to keep this invisible. Fire and forget:
 * the answer changes nothing on screen, it only lowers the odds of the browser deleting takes.
 */
function requestDurableStorage() {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persist !== 'function') return
    if (/firefox/i.test(navigator.userAgent || '')) return
    const ask = typeof navigator.storage.persisted === 'function' ? navigator.storage.persisted() : Promise.resolve(false)
    ask.then(already => (already ? true : navigator.storage.persist())).catch(() => {})
  } catch { /* storage API absent or throwing: nothing to ask */ }
}

/**
 * PRIVATE / EPHEMERAL STORAGE (cs #631): Safari Private Browsing wipes the take shelf when the tab closes, so
 * takes not yet on Popty die with it. Safari 17+ private rejects storage.getDirectory() ("unknown transient
 * reason"); older private modes fail IndexedDB outright; a tiny quota is the same danger elsewhere.
 * Resolves true when the booth should warn loudly before recording.
 */
export async function detectEphemeralStorage() {
  try {
    if (typeof navigator === 'undefined') return false
    if (typeof indexedDB === 'undefined' || !indexedDB) return true
    const st = navigator.storage
    if (st && typeof st.getDirectory === 'function') {
      try { await st.getDirectory() } catch (e) { if (/transient|security|not allowed/i.test(String(e && e.message))) return true }
    }
    if (st && typeof st.estimate === 'function') {
      const { quota } = await st.estimate()
      if (typeof quota === 'number' && quota > 0 && quota < 150 * 1024 * 1024) return true
    }
    return false
  } catch { return false }
}

// One tab drains at a time. Two tabs open on the same booth would otherwise
// both post the same take off the same shelf. Deliberately the cheapest thing
// that works: a localStorage claim with a timestamp, stale after LOCK_TTL_MS,
// so a tab that dies holding it blocks nobody for longer than that.
const LOCK_KEY = 'ssi-recordist-drain-lock'
// The tab holding the lock refreshes it every LOCK_BEAT_MS, so the TTL is
// deliberately short: a tab that was KILLED mid-upload is the normal case here,
// not the exotic one, and its stale claim must not keep the reopened booth
// waiting. Eight seconds is long enough to survive a busy main thread and short
// enough that reopening the booth after a crash starts uploading almost at once.
const LOCK_TTL_MS = 8000
const LOCK_BEAT_MS = 3000
const LOCK_RETRY_MS = 4000

// A slow heartbeat so a queue that is waiting on nothing in particular — the
// network came back without an `online` event, the phone woke without a
// visibility change — still gets picked up.
const HEARTBEAT_MS = 30000

export function useRecordistQueue(options = {}) {
  const tabId = Math.random().toString(36).slice(2)
  const sessionStart = Date.now()

  // lineId -> { audioId, clipUrl } once the server has CONFIRMED the take
  const saved = reactive(new Map())
  // lineId -> the server's own words for why this take was not saved
  const failed = reactive(new Map())
  // The lines with bytes on this device that the server has not confirmed.
  // This is the honest "not safe yet" set, and the UI reads it directly.
  const unsentLines = reactive(new Set())

  const pendingCount = ref(0)
  const savedCount = ref(0)
  // Takes on the shelf from BEFORE this session — a tab that was closed, a
  // phone that slept, a session finished on a dead connection last week.
  const carriedOverCount = ref(0)
  const refusedCount = ref(0)
  // The live refused takes themselves ({lineId, text, lastError, refusedAt}) — what the booth home lists.
  const refusedTakes = ref([])
  // Old unsent takes are reported, never swept: audio that never reached the
  // server is not ours to delete, whatever its age.
  const staleCount = ref(0)
  // Is this device actually persisting? False means we are back to the old
  // in-memory behaviour and the booth is obliged to SAY SO.
  const persistent = ref(true)
  const storageNote = ref(null)
  const uploadingLine = ref(null)
  const lastError = ref(null)
  // cs #436: true once any take failed to store this session (non-2xx, network error, abort). Read by the red banner only.
  const uploadFailed = ref(false)
  // The latest take the server flagged as far below this speaker's usual quality (cs #13·AO), or null.
  const qualityDrop = ref(null)

  let store = null
  let storePromise = null
  let voiceId = options.voiceId || null
  let draining = false
  let wakeTimer = null
  let heartbeat = null
  let stopped = false

  function ensureStore() {
    if (store) return Promise.resolve(store)
    if (!storePromise) {
      // storeBackend is the seam the unit tests drive: the RULES are what they
      // are testing, and a real IndexedDB adapter can only honestly be proved
      // in a real browser, which is where it is proved.
      const opening = options.storeBackend
        ? Promise.resolve(createTakeStore(options.storeBackend, options.storeOptions || {}))
        : openTakeStore(options.storeOptions || {})
      storePromise = opening.then(s => {
        store = s
        persistent.value = s.available
        if (s.available && !options.storeBackend) requestDurableStorage()
        if (!s.available) {
          storageNote.value =
            'This browser will not keep recordings on the device, so a take is only safe once it has uploaded. Keep this page open until everything has saved.'
        }
        return s
      })
    }
    return storePromise
  }

  // What recorded this take: the microphone the recordist chose and the browser
  // it ran in. recording_device was NULL on all 154 archived takes when the
  // clipping was being diagnosed, so the question "which device, which browser"
  // could only be answered by guessing from the blob's mime string. It is one
  // field on a form that is already being posted.
  function describeDevice(micLabel, capture) {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || ''
    const legacy = [micLabel || 'default mic', ua].filter(Boolean).join(' · ').slice(0, 300)
    // The existing provenance field is persisted by every booth upload path. Keep its searchable
    // prefix, then the full applied track settings: no truncation and no guessed false values.
    return capture ? `${legacy} · track:${JSON.stringify(capture)}` : legacy
  }

  async function refreshCounts() {
    const s = await ensureStore()
    // ONE read, metadata only (#933). This runs on every advance; it used to
    // be three full reads of the shelf with every waiting take's audio in them.
    const { pending, refused, stale } = await s.snapshot(voiceId)
    unsentLines.clear()
    for (const rec of pending) unsentLines.add(rec.lineId)
    pendingCount.value = pending.length
    carriedOverCount.value = pending.filter(r => r.createdAt < sessionStart).length
    // A REFUSED TAKE IS A MARK OVER A LINE, NEVER A REASON TO READ IT AGAIN
    // once the line has been read again (Tom, 2026-09-11). The shelf keeps
    // every refused take for ever — that is right, it is somebody's audio —
    // but Aran's booth counted 35 of them at the top of a page that also said
    // "0 still to read": every one had since been re-read and accepted. So a
    // refused take on a line that now holds a confirmed take — this session's
    // (`saved`) or, on reload, the server's own answer via `isLineRecorded` —
    // is neither counted nor listed, and its mark is taken off the line.
    const live = refused.filter(rec => !lineNowRecorded(rec.lineId))
    refusedCount.value = live.length
    refusedTakes.value = live.map(r => ({ lineId: r.lineId, text: r.text || '', lastError: r.lastError || '', refusedAt: r.refusedAt || 0 }))
    staleCount.value = stale.length
    for (const rec of refused) if (lineNowRecorded(rec.lineId)) failed.delete(rec.lineId)
    for (const rec of live) if (!failed.has(rec.lineId)) failed.set(rec.lineId, rec.lastError)
  }

  // ONE question, asked of the booth's own answer first and the server's second.
  // `options.isLineRecorded` is the room's view of the server's `recorded`
  // flag, which the server derives from the one resolver
  // (services/voice-engine/take-selection.cjs isLineRecorded).
  function lineNowRecorded(lineId) {
    if (saved.has(lineId)) return true
    try { return !!(options.isLineRecorded && options.isLineRecorded(lineId)) } catch { return false }
  }

  /**
   * Adopt a voice and pick up anything left on the shelf — from this session or
   * from any session before it. THIS is the half that turns "persisted" into
   * "not lost": persisting without a reliable resume just moves the graveyard.
   */
  async function attach(id) {
    if (!id) return
    voiceId = id
    stopped = false
    await retryReaderRefusals()
    await refreshCounts()
    startWatchers()
    drain()
  }

  /**
   * Persist a take, THEN start trying to send it. The order is the feature: a
   * take that has not been written down cannot survive the tab, and the window
   * between "the artist read it" and "it is on the shelf" is the only window in
   * which audio can still be lost.
   */
  function queueTake({ voiceId: vid, lineId, text, blob, micLabel, capture, advance }) {
    const device = describeDevice(micLabel, capture)
    if (vid) voiceId = vid
    failed.delete(lineId)
    saved.delete(lineId)
    // Truthful immediately, before the write resolves: this line is NOT safe.
    unsentLines.add(lineId)
    pendingCount.value = unsentLines.size
    return ensureStore()
      .then(s => s.put({ voiceId: vid || voiceId, lineId, text, blob, device, advance }))
      .then(async () => { await refreshCounts(); drain() })
      .catch(async err => {
        // The shelf itself refused the take — out of quota, most likely. Never
        // lose the capture over it: move to a MEMORY shelf, which is exactly
        // the old behaviour, put the take on it so it still uploads, and tell
        // the artist the truth about what this device is doing.
        persistent.value = false
        storageNote.value =
          'This device would not store the recording, so this take is only safe once it has uploaded. Keep this page open until everything has saved.'
        lastError.value = (err && err.message) || String(err)
        try {
          const mem = createMemoryBackend()
          mem.available = false
          store = createTakeStore(mem)
          storePromise = Promise.resolve(store)
          await store.put({ voiceId: vid || voiceId, lineId, text, blob, device, advance })
          await refreshCounts()
        } catch { /* the blob is beyond saving; the words above are all we have */ }
        drain()
      })
  }

  // ── The drain ─────────────────────────────────────────────────────────────

  function scheduleWake(ms) {
    if (wakeTimer) clearTimeout(wakeTimer)
    wakeTimer = setTimeout(() => { wakeTimer = null; drain() }, Math.max(0, ms))
  }

  function holdsLock() {
    try {
      const raw = localStorage.getItem(LOCK_KEY)
      if (!raw) return false
      const lock = JSON.parse(raw)
      return lock && lock.owner === tabId
    } catch { return false }
  }

  function claimLock() {
    try {
      const raw = localStorage.getItem(LOCK_KEY)
      if (raw) {
        const lock = JSON.parse(raw)
        if (lock && lock.owner !== tabId && Date.now() - lock.ts < LOCK_TTL_MS) return false
      }
      localStorage.setItem(LOCK_KEY, JSON.stringify({ owner: tabId, ts: Date.now() }))
      return true
    } catch {
      // No localStorage is not a reason to stop uploading. A duplicate take is
      // recoverable; a lost one is not.
      return true
    }
  }

  function releaseLock() {
    try { if (holdsLock()) localStorage.removeItem(LOCK_KEY) } catch { /* nothing to release */ }
  }

  // TWO AT ONCE, FALLING BACK TO ONE (Aran, 2026-10-16, Phase 1, job #221).
  // The drain used to post one take and wait for its answer before touching the
  // next. It now keeps up to `pace.limit` takes on the wire, and `pace` (see
  // src/services/uploadConcurrency.js) holds that at ONE until the server has
  // both advertised more and answered cleanly a few times in a row, and drops
  // it back to ONE on any trouble. Every rule above still holds per take: each
  // one is on the shelf before it is posted, deleted only on its own 2xx, and
  // retried for ever. What is new is only WHICH takes may travel together:
  // never two of the same line, never two with the same words (inFlightKeys).
  const pace = options.pace || createUploadConcurrency()
  // rec.id -> the keys it holds; the shelf can drop a superseded record while
  // its upload is still running, so this, not the shelf, is what is on the wire
  const onWire = new Map()
  let kick = null
  let calledWhileDraining = false

  function busy(rec) {
    if (onWire.has(rec.id)) return true
    const keys = inFlightKeys(rec)
    for (const held of onWire.values()) if (held.some(k => keys.includes(k))) return true
    return false
  }

  function showUploading() {
    const last = Array.from(onWire.values()).pop()
    uploadingLine.value = last ? last.lineId : null
  }

  async function drain() {
    if (stopped || !voiceId) return
    // Already draining: wake the loop so a take queued while another is on the
    // wire can take the free slot now rather than when that one comes back.
    if (draining) { calledWhileDraining = true; if (kick) kick(); return }
    draining = true
    // Keep the claim fresh for as long as this tab is actually working, so the
    // TTL above only ever expires on a tab that has stopped existing.
    const beat = setInterval(() => {
      try { if (holdsLock()) localStorage.setItem(LOCK_KEY, JSON.stringify({ owner: tabId, ts: Date.now() })) } catch { /* no lock, no problem */ }
    }, LOCK_BEAT_MS)
    const running = new Set()
    calledWhileDraining = false
    try {
      const s = await ensureStore()
      let lockLost = false
      // Takes that left the shelf between being chosen and being loaded.
      const gone = new Set()
      const skip = r => gone.has(r.id) || busy(r)
      for (;;) {
        // Fill the free slots.
        while (!stopped && !lockLost && onWire.size < pace.limit) {
          const due = await s.nextDue(voiceId, { skip })
          if (!due) break
          if (!claimLock()) { lockLost = true; scheduleWake(LOCK_RETRY_MS); break }
          // The audio is read HERE, for this one take, and nowhere else. A take
          // that is no longer on the shelf — confirmed by another tab, or
          // superseded by a re-read — is not sent: that is the double-send
          // this load-before-post rules out.
          const rec = await s.load(due.id)
          if (!rec || rec.status !== due.status) { gone.add(due.id); continue }
          const keys = inFlightKeys(rec)
          keys.lineId = rec.lineId
          onWire.set(rec.id, keys)
          showUploading()
          const p = sendOne(s, rec).finally(() => {
            onWire.delete(rec.id)
            running.delete(p)
            showUploading()
          })
          running.add(p)
        }
        if (running.size === 0) {
          if (!stopped && !lockLost) {
            const soonest = await s.soonestDue(voiceId)
            if (soonest != null) scheduleWake(soonest - Date.now())
          }
          break
        }
        // Wait for a slot to free, or for a new take to be queued.
        await Promise.race([...running, new Promise(r => { kick = r })])
        kick = null
        calledWhileDraining = false
      }
    } catch (err) {
      lastError.value = (err && err.message) || String(err)
      scheduleWake(HEARTBEAT_MS)
      // Never leave an upload orphaned mid-flight: its own handler still runs.
      await Promise.allSettled([...running])
    } finally {
      clearInterval(beat)
      draining = false
      kick = null
      releaseLock()
      try { await refreshCounts() } catch { /* counts are cosmetic; the shelf is not */ }
    }
    // A take queued in the instant between "nothing left" and the loop ending
    // would otherwise wait for the heartbeat.
    if (calledWhileDraining && !stopped) { calledWhileDraining = false; drain() }
  }

  async function sendOne(s, rec) {
    const started = Date.now()
    try {
      const result = await doUpload(rec)
      pace.success(Date.now() - started)
      // CONFIRMED STORED — the server answered 2xx with an audioId. This is
      // the only path on which recorded audio is deleted from the device.
      await s.confirm(rec.id)
      if (result && result.parked) {
        // STORED BUT PARKED (cs #503): the bytes are safe on Popty, unlinked, so the phone lets go of them —
        // but the line is not done; it stays in the queue and is not counted as saved.
        if (!(await isSuperseded(s, rec))) failed.set(rec.lineId, result.message || 'Saved on Popty, not linked to this line yet.')
        lastError.value = null
      } else if (!(await isSuperseded(s, rec))) {
        saved.set(rec.lineId, { audioId: result?.audioId || null, clipUrl: result?.clipUrl || null })
        // The server's comparison of this take with the speaker's own usual takes (cs #13·AO). Saved,
        // but a lot noisier than usual: said on screen at once, until the artist dismisses it.
        if (result && result.qualityDrop && result.qualityDrop.message) qualityDrop.value = { ...result.qualityDrop, lineId: rec.lineId }
        savedCount.value = saved.size
        failed.delete(rec.lineId)
      }
      lastError.value = null
    } catch (err) {
      if (err && err.deterministic) {
        // The server's verdict on THESE bytes (a silent take, an unknown
        // line). Replaying them for ever is pointless — but they do not
        // vanish: the take stays on the shelf, marked refused, with the
        // server's own words on the screen. Not the server's trouble, so the
        // pace neither climbs nor falls on it.
        await s.markRefused(rec.id, (err && err.message) || 'The server would not take that recording.', err && err.status)
        failed.set(rec.lineId, (err && err.message) || 'The server would not take that recording.')
      } else {
        // Transient. Back to one at a time, count it, back off, KEEP IT. No
        // give-up point. The other slot's take, if any, runs to its own end.
        pace.trouble()
        uploadFailed.value = true
        await s.recordFailure(rec.id, (err && err.message) || 'Could not save that take.')
        lastError.value = (err && err.message) || 'Could not save that take.'
      }
    }
    try { await refreshCounts() } catch { /* cosmetic */ }
  }

  // A newer take of this line is already on the shelf, so this take's verdict
  // is stale either way — don't let it mark the line.
  async function isSuperseded(s, rec) {
    const pending = await s.pending(voiceId)
    return pending.some(r => r.lineId === rec.lineId && r.createdAt > rec.createdAt)
  }

  async function doUpload(item) {
    const form = new FormData()
    // Filename matters: the server reads the container from the extension when
    // the browser's blob type is bare (Safari sends audio/mp4 with no codecs).
    form.append('audio', item.blob, `take-${item.lineId}.${extFor(item.blob)}`)
    form.append('lineId', String(item.lineId))
    form.append('text', item.text || '')
    if (item.device) form.append('device', item.device)
    // ADVANCE TELEMETRY: rides on the upload it describes, so it costs no
    // request of its own and can never hold the line or the take.
    const adv = item.advance
    if (adv && adv.by) {
      form.append('advanceBy', String(adv.by))
      if (adv.gapMs != null) form.append('advanceGapMs', String(adv.gapMs))
      if (adv.thrSpeech != null) form.append('thrSpeech', String(adv.thrSpeech))
      if (adv.thrQuiet != null) form.append('thrQuiet', String(adv.thrQuiet))
      if (adv.voicedMs != null) form.append('voicedMs', String(adv.voicedMs))
    }
    const ctl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = ctl ? setTimeout(() => ctl.abort(), UPLOAD_TIMEOUT_MS) : null
    let res
    try {
      res = await fetch(
        withBoothKey(`${apiBase()}/api/recording/voice/${encodeURIComponent(item.voiceId)}/take`, item.voiceId),
        {
          method: 'POST',
          headers: {},
          body: form,
          ...(ctl ? { signal: ctl.signal } : {}),
        }
      )
    } catch (err) {
      // An abort is this timeout firing, and it must read as a network failure
      // rather than as the browser's own 'AbortError' — the recordist is being
      // told what happened to their take, not what happened to a promise.
      if (err && err.name === 'AbortError') {
        throw new Error('That take took too long to reach the server — it is saved on this device and will keep trying.')
      }
      throw err
    } finally {
      if (timer) clearTimeout(timer)
    }
    // The server's ceiling rides on every take reply, success or failure, so
    // setting it back to 1 on the server reaches a booth on its next answer.
    try { if (res.headers && res.headers.get) pace.advertise(res.headers.get(CONCURRENCY_HEADER)) } catch { /* no header, no change */ }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      const err = new Error(data.error || `That take did not save (${res.status}).`)
      err.status = res.status
      // NOTHING IS A VERDICT (cs #631, Tom: "never ever refuse uploads"): the server parks every lasting 4xx
      // and answers 200, so a non-2xx here means it could not even park the take. Keep it and resend for ever.
      err.deterministic = false
      throw err
    }
    return res.json()
  }

  // ── Waking up ─────────────────────────────────────────────────────────────

  let watching = false
  function onOnline() { scheduleWake(0) }
  function onVisible() { if (typeof document === 'undefined' || document.visibilityState === 'visible') scheduleWake(0) }

  function startWatchers() {
    if (watching || typeof window === 'undefined') return
    watching = true
    window.addEventListener('online', onOnline)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)
    heartbeat = setInterval(() => { if (pendingCount.value > 0) drain() }, HEARTBEAT_MS)
  }

  function stopWatchers() {
    if (!watching || typeof window === 'undefined') return
    watching = false
    window.removeEventListener('online', onOnline)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
    if (heartbeat) { clearInterval(heartbeat); heartbeat = null }
  }

  // A take the CLIENT judged unsendable (a silent blob) never reaches the
  // shelf, so it has no server verdict — but the recordist must still be told
  // in the same place, in the same words, as one the server rejected.
  function markFailed(lineId, reason) {
    saved.delete(lineId)
    unsentLines.delete(lineId)
    failed.set(lineId, reason)
  }

  /** The artist has given up on a refused take: this is the only human-driven delete. */
  async function discardRefused(lineId) {
    const s = await ensureStore()
    for (const rec of await s.refused(voiceId)) {
      if (rec.lineId === lineId) await s.discard(rec.id)
    }
    failed.delete(lineId)
    await refreshCounts()
  }

  /**
   * Clear the SCREEN, never the shelf. reset() used to throw the queue away,
   * and if it still did that it would be deleting recorded audio on a route
   * change — the exact thing this file now exists to make impossible.
   */
  function reset() {
    saved.clear()
    failed.clear()
    savedCount.value = 0
    if (wakeTimer) { clearTimeout(wakeTimer); wakeTimer = null }
    refreshCounts().catch(() => {})
  }

  function teardown() {
    stopped = true
    stopWatchers()
    if (wakeTimer) { clearTimeout(wakeTimer); wakeTimer = null }
    releaseLock()
  }

  function dismissQualityDrop() { qualityDrop.value = null }

  function isUnsent(lineId) { return unsentLines.has(lineId) }
  /** The bytes of a take still waiting on this device, so the booth can play it before it is up. */
  async function unsentBlob(lineId) {
    if (!unsentLines.has(lineId) || !voiceId) return null
    const s = await ensureStore()
    const meta = (await s.pending(voiceId)).filter(r => r.lineId === lineId).pop()
    const rec = meta && await s.load(meta.id)
    return (rec && rec.blob) || null
  }

  /** The bytes of a take the server refused, still on this device, so the re-record card can play it. */
  async function refusedBlob(lineId) {
    if (!voiceId) return null
    const s = await ensureStore()
    const meta = (await s.refused(voiceId)).filter(r => r.lineId === lineId).pop()
    const rec = meta && await s.load(meta.id)
    return (rec && rec.blob) || null
  }

  // Takes refused for who sent them, not what they hold, go up once more per booth open (takeStore
  // retryReaderRefusals, cs #832). Never over a line that already holds a confirmed take.
  async function retryReaderRefusals() {
    try {
      const s = await ensureStore()
      if (!s.retryReaderRefusals) return 0
      return await s.retryReaderRefusals(voiceId, { since: sessionStart, skip: r => lineNowRecorded(r.lineId) })
    } catch { return 0 }
  }

  /** Re-read the shelf against what is now recorded — call after the server's line list arrives. */
  async function reconcile() {
    if (await retryReaderRefusals()) drain()
    return refreshCounts()
  }

  return {
    attach, queueTake, markFailed, discardRefused, refusedBlob, reset, teardown, drain, reconcile,
    isUnsent, unsentBlob, qualityDrop, dismissQualityDrop,
    pendingCount, savedCount, carriedOverCount, refusedCount, refusedTakes, staleCount,
    persistent, storageNote, uploadingLine, lastError, uploadFailed,
    saved, failed, unsentLines,
  }
}

function extFor(blob) {
  const t = (blob && blob.type) || ''
  if (t.includes('webm')) return 'webm'
  if (t.includes('ogg')) return 'ogg'
  if (t.includes('mp4') || t.includes('m4a') || t.includes('aac')) return 'm4a'
  if (t.includes('wav')) return 'wav'
  return 'webm'
}
