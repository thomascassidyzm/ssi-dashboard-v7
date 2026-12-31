// Filing an accepted list of set-aside takes from the page, slowly, and stopping by itself (cs #948; the rules are
// #528's, 31 Dec 2026). The booth's own route does the filing and holds every rule about a take
// (POST /api/recording/voice/:voiceId/parked/refile); this file only decides when to send the next one.
export const GAP_MS = 20_000 // between one word and the next, so a learner's lesson is never behind a queue of these
export const SLOW_MS = 30_000 // a word slower than this means the machine is struggling: stop
export const GIVE_UP_MS = 150_000
export const BUSY_TRIES = 6
export const BUSY_WAIT_MS = 10_000

/** Only the listener, signed in, and only once their answer is written down. Pure. */
export const mayFile = (email, set) =>
  String(email || '').trim().toLowerCase() === 'aran@hey.com' && !!String(set.okBasis || '').trim() && set.takes.length > 0

// Refusals that are about Popty or the sign-in, not about one word: the next word would get the same answer.
const NOT_ABOUT_THE_WORD = new Set([401, 403, 423, 429])

/** What Popty's answer to one word means: filed, already, busy, refused (this word only) or stop. Pure. */
export function readAnswer(take, { status, data = {} }) {
  if (status === 200 && data.ok === true && data.dryRun === false && data.audioId) {
    return data.text === take.word && data.lineId === take.lineId
      ? { kind: 'filed', audioId: data.audioId }
      : { kind: 'stop', why: `the list says “${take.word}” but Popty saved “${data.text}”` }
  }
  if (data.reason === 'already_filed') return { kind: 'already' }
  if (data.reason === 'booth_busy') return { kind: 'busy' }
  const aboutTheWord = status >= 400 && status < 500 && !NOT_ABOUT_THE_WORD.has(status) && data.reason && data.reason !== 'ok_required'
  if (aboutTheWord) return { kind: 'refused', why: data.error || data.reason }
  return { kind: 'stop', why: data.error || (status ? `Popty answered ${status}` : 'no answer from Popty, so that word may or may not be saved') }
}

/** Wait by the clock, not by counting ticks: a phone slows the ticks when its screen sleeps. False if stopped. */
async function pause(ms, { wait, now, stopped }) {
  for (const end = now() + ms; now() < end;) {
    if (stopped()) return false
    await wait(Math.min(500, end - now()))
  }
  return !stopped()
}

/**
 * One word: send it, wait out a busy booth, read the filed clip back.
 * deps: send(take) and readBack(take) answer { status, data }, never throw; wait(ms); now(); stopped().
 * Answers { kind: 'filed' | 'already' | 'refused' | 'stop' | 'halted', why, url, halt }. `halt`: this word is done, but
 * send no more. 'halted': Stop was pressed while waiting, nothing sent.
 */
export async function fileOne(take, deps) {
  let answer
  let ms
  for (let i = 0; i < BUSY_TRIES; i++) {
    if (i && !(await pause(BUSY_WAIT_MS, deps))) return { kind: 'halted' }
    const t0 = deps.now()
    answer = readAnswer(take, await deps.send(take))
    ms = deps.now() - t0
    if (answer.kind !== 'busy') break
  }
  if (answer.kind === 'busy') return { kind: 'stop', why: 'somebody is recording' }
  if (answer.kind === 'stop') return answer
  const halt = ms > SLOW_MS ? `“${take.word}” took ${Math.round(ms / 1000)} seconds, which is too slow` : null
  if (answer.kind === 'refused') return { ...answer, halt }
  if (answer.kind === 'already') return { ...answer, halt }
  const { data = {} } = await deps.readBack(take)
  if (data.audioId !== answer.audioId) return { kind: 'stop', why: `“${take.word}” was saved but could not be read back` }
  return { ...answer, url: data.url, halt }
}

/** The words one at a time, GAP_MS apart. onResult(take, result) after each. Answers why it stopped, or null at the end. */
export async function fileRest(takes, deps, onResult) {
  for (const take of takes) {
    // The gap comes first: the first word was filed only a moment before this began.
    if (!(await pause(GAP_MS, deps))) return 'you pressed Stop'
    const r = await fileOne(take, deps)
    if (r.kind === 'halted') return 'you pressed Stop'
    onResult(take, r)
    if (r.kind === 'stop') return `at “${take.word}”: ${r.why}`
    if (r.halt) return r.halt
  }
  return null
}

// Words this device has seen saved, so carrying on after closing the page does not wait 20 seconds for each of them
// again. Only a shortcut: without it Popty answers already_filed.
const SEEN = 'popty.setAsideFiled'
export function seenFiled() {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN)) || []) } catch { return new Set() }
}
export function noteFiled(parkedId) {
  try { localStorage.setItem(SEEN, JSON.stringify([...seenFiled().add(parkedId)])) } catch { /* private mode */ }
}
