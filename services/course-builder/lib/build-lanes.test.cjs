/**
 * cs #110·AR — the two-lane build gate's decisions.
 * Run: npx vitest run services/course-builder/lib/build-lanes.test.cjs
 */
import { describe, it, expect } from 'vitest'
const { holdsLane, laneDecision, toPromote, maxConcurrentBuilds, lanesFor } = require('./build-lanes.cjs')

const q = (course_code, queued_at) => ({ course_code, status: 'pending', metadata: { queued_at } })

describe('build lanes', () => {
  it('defaults to two lanes; env overrides', () => {
    expect(maxConcurrentBuilds({})).toBe(2)
    expect(maxConcurrentBuilds({ MAX_CONCURRENT_BUILDS: '3' })).toBe(3)
    expect(maxConcurrentBuilds({ MAX_CONCURRENT_BUILDS: 'x' })).toBe(2)
  })

  it('cs #483: lanes follow the load gate — 4 green, 2 amber or unread', () => {
    expect(lanesFor({ green: true }, {})).toBe(4)
    expect(lanesFor({ green: false }, {})).toBe(2)
    expect(lanesFor(null, {})).toBe(2)
    expect(lanesFor({ green: true }, { MAX_CONCURRENT_BUILDS_GREEN: '6' })).toBe(6)
    expect(lanesFor({ green: true }, { MAX_CONCURRENT_BUILDS: '5' })).toBe(5)
    // amber with 4 running: nothing promoted, nothing killed
    expect(toPromote({ lanesHeld: 4, queued: [q('guj', '1')], max: lanesFor({ green: false }, {}) })).toEqual([])
  })

  it('the 8 Dec auto-resume burst: third and fourth starts queue', () => {
    expect(laneDecision({ courseCode: 'glg', lanesHeld: 0 }).run).toBe(true)
    expect(laneDecision({ courseCode: 'hin', lanesHeld: 1 }).run).toBe(true)
    const pol = laneDecision({ courseCode: 'pol', lanesHeld: 2 })
    expect(pol).toMatchObject({ run: false, position: 1 })
    const hrv = laneDecision({ courseCode: 'hrv', lanesHeld: 2, queued: [q('pol', '1')] })
    expect(hrv).toMatchObject({ run: false, position: 2 })
  })

  it('first come first served: a fresh start does not jump the queue', () => {
    expect(laneDecision({ courseCode: 'new', lanesHeld: 1, queued: [q('pol', '1')] }).run).toBe(false)
    expect(laneDecision({ courseCode: 'pol', lanesHeld: 1, queued: [q('pol', '1')] }).run).toBe(true)
    expect(laneDecision({ courseCode: 'hrv', lanesHeld: 1, queued: [q('pol', '1'), q('hrv', '2')] }).run).toBe(false)
    expect(laneDecision({ courseCode: 'hrv', lanesHeld: 0, queued: [q('pol', '1'), q('hrv', '2')] }).run).toBe(true)
  })

  it('promotes oldest first, only into free lanes', () => {
    const queued = [q('hrv', '2'), q('pol', '1'), q('slk', '3')]
    expect(toPromote({ lanesHeld: 2, queued })).toEqual([])
    expect(toPromote({ lanesHeld: 1, queued }).map((j) => j.course_code)).toEqual(['pol'])
    expect(toPromote({ lanesHeld: 0, queued }).map((j) => j.course_code)).toEqual(['pol', 'hrv'])
  })

  it('only a builder with a recorded, live process holds a lane', () => {
    const alive = () => true, dead = () => false
    const row = (o) => ({ status: 'running', machine_name: 'watson-1', metadata: { pid: 123 }, ...o })
    expect(holdsLane(row(), { machine: 'watson-1', isAlive: alive })).toBe(true)
    expect(holdsLane(row(), { machine: 'watson-1', isAlive: dead })).toBe(false)
    expect(holdsLane(row({ status: 'stalled' }), { machine: 'watson-1', isAlive: alive })).toBe(true)
    // pre-#482 rows "running" since July with no process recorded
    expect(holdsLane(row({ metadata: {} }), { machine: 'watson-1', isAlive: alive })).toBe(false)
    // another machine's builder: we cannot see it, so it counts
    expect(holdsLane(row({ machine_name: 'holmes' }), { machine: 'watson-1', isAlive: dead })).toBe(true)
    expect(holdsLane(row({ status: 'pending' }), { machine: 'watson-1', isAlive: alive })).toBe(false)
  })

  it('cs #522·AR: a builder found live by job id holds a lane even with no recorded pid', () => {
    const row = { id: 'j1', status: 'running', machine_name: 'watson-1', metadata: {} }
    expect(holdsLane(row, { machine: 'watson-1', liveJobIds: new Map([['j1', 42]]) })).toBe(true)
    expect(holdsLane(row, { machine: 'watson-1', liveJobIds: new Map() })).toBe(false)
  })

  it('cs #522·AR: finds the wrapper (topmost) process by its job-done url', () => {
    const { buildersFromProcs, jobIdInCmdline } = require('./build-job-runtime.cjs')
    const id = '56f981fd-603e-4a4c-b7b0-969fd91b3043'
    const url = `curl -s -X POST "http://localhost:3471/api/build/job-done/${id}?exit=$__cb_rc"`
    expect(jobIdInCmdline(`bash -c claude ... ; ${url}`)).toBe(id)
    expect(jobIdInCmdline('bash -c claude')).toBe(null)
    const m = buildersFromProcs([
      { pid: 200, ppid: 100, cmdline: `curl ${url}` },
      { pid: 100, ppid: 1, cmdline: `bash -c x ; ${url}` },
      { pid: 300, ppid: 1, cmdline: 'node other' },
    ])
    expect(m.get(id)).toBe(100)
    expect(m.size).toBe(1)
  })
})
