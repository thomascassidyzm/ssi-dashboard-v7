import { describe, it, expect } from 'vitest'
import sup from './build-supervisor.cjs'

const { STALL_MS, BACKOFF_MS, MAX_FRUITLESS_RESTARTS, MIN, stallVerdict, restartDecision, holdsVerdict, dueForHoldRecheck } = sup

const NOW = Date.parse('2026-12-08T12:00:00Z')
const running = (over = {}) => ({
  status: 'running', seeds_completed: 40, total_seeds: 300,
  last_heartbeat: new Date(NOW - 20e3).toISOString(),
  last_progress_at: new Date(NOW - 10 * MIN).toISOString(),
  started_at: new Date(NOW - 3 * 3600e3).toISOString(),
  metadata: {}, ...over,
})

describe('stallVerdict', () => {
  it('leaves a moving builder alone', () => {
    expect(stallVerdict(running(), { now: NOW }).stalled).toBe(false)
  })
  it('calls a builder stuck after STALL_MS with no new seed', () => {
    const v = stallVerdict(running({ last_progress_at: new Date(NOW - STALL_MS - MIN).toISOString() }), { now: NOW })
    expect(v.stalled).toBe(true)
    expect(v.cause).toMatch(/no new seed for 2\.0 h with the builder still alive at seed 40 of 300/)
  })
  it('refuses to judge a build nothing is observing (stale heartbeat)', () => {
    const v = stallVerdict(running({ last_heartbeat: new Date(NOW - 30 * MIN).toISOString(), last_progress_at: new Date(NOW - 5 * 3600e3).toISOString() }), { now: NOW })
    expect(v.stalled).toBe(false)
    expect(v.why).toMatch(/stale/)
  })
  it('counts only observed time: a fresh process does not inherit the gap', () => {
    const job = running({ last_progress_at: new Date(NOW - 5 * 3600e3).toISOString() })
    expect(stallVerdict(job, { now: NOW, observingSince: NOW - 10 * MIN }).stalled).toBe(false)
    expect(stallVerdict(job, { now: NOW, observingSince: NOW - 5 * 3600e3 }).stalled).toBe(true)
  })
  it('never second-guesses a stop already in flight', () => {
    const job = running({ stop_requested: true, last_progress_at: new Date(NOW - STALL_MS - MIN).toISOString() })
    expect(stallVerdict(job, { now: NOW }).stalled).toBe(false)
  })
})

describe('restartDecision', () => {
  const job = (meta, over = {}) => ({ total_seeds: 300, metadata: meta, ...over })
  const at = (ar) => Date.parse(ar.at) - NOW
  it('restarts a run that built seeds a minute later, and forgives the count', () => {
    const ar = restartDecision(job({ seeds_at_start: 40, seeds_at_stop: 48, fruitless: 2 }), { stop_reason: 'ended_early' }, new Date(NOW))
    expect(ar.state).toBe('scheduled')
    expect(ar.fruitless).toBe(0)
    expect(at(ar)).toBe(MIN)
  })
  it('restarts a zero-progress exit on a backoff instead of leaving it at Press Start', () => {
    const first = restartDecision(job({ seeds_at_start: 40, seeds_at_stop: 40 }), { stop_reason: 'ended_early' }, new Date(NOW))
    expect(first.state).toBe('scheduled')
    expect(at(first)).toBe(BACKOFF_MS[0])
    const third = restartDecision(job({ seeds_at_start: 40, seeds_at_stop: 40, fruitless: 2 }), { stop_reason: 'stuck' }, new Date(NOW))
    expect(at(third)).toBe(BACKOFF_MS[2])
  })
  it('parks in words once the backoffs are spent', () => {
    const ar = restartDecision(job({ seeds_at_start: 40, seeds_at_stop: 40, fruitless: MAX_FRUITLESS_RESTARTS }), { stop_reason: 'stuck', detail: 'the door held every LEGO' }, new Date(NOW))
    expect(ar.state).toBe('parked')
    expect(ar.parked_on).toBe('restarts')
    expect(ar.cause).toBe(`${MAX_FRUITLESS_RESTARTS} restarts in a row added no seed (stuck at 40 of 300). Last stop: the door held every LEGO`)
  })
})

describe('holdsVerdict', () => {
  it('parks when every seed left is waiting on a person', () => {
    const v = holdsVerdict({ remaining: [566, 650, 653], held: [566, 650, 653, 900] })
    expect(v.park).toBe(true)
    expect(v.cause).toBe('3 seeds left, every one waiting on a phrase set held for review (seeds 566, 650, 653). A restart cannot pass a hold: a person has to review them.')
  })
  it('does not park while one seed is free', () => {
    expect(holdsVerdict({ remaining: [566, 651], held: [566] })).toEqual({ park: false, free: [651] })
  })
  it('does not park a course with nothing left', () => {
    expect(holdsVerdict({ remaining: [], held: [1] }).park).toBe(false)
  })
})

describe('dueForHoldRecheck', () => {
  it('looks again every half hour, and only at a holds park', () => {
    const parked = (over) => ({ state: 'parked', parked_on: 'holds', ...over })
    expect(dueForHoldRecheck(parked({ hold_checked_at: new Date(NOW - 5 * MIN).toISOString() }), NOW)).toBe(false)
    expect(dueForHoldRecheck(parked({ hold_checked_at: new Date(NOW - 31 * MIN).toISOString() }), NOW)).toBe(true)
    expect(dueForHoldRecheck({ state: 'parked', parked_on: 'restarts', parked_at: new Date(0).toISOString() }, NOW)).toBe(false)
    expect(dueForHoldRecheck({ state: 'scheduled' }, NOW)).toBe(false)
  })
})
