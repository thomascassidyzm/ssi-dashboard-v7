// The re-recording routes (cs #149): held copies only, no caller-given plan path, one run at a time.
import { describe, it, expect } from 'vitest'

const fs = require('fs')
const os = require('os')
const path = require('path')
process.env.SSI_EVIDENCE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'pod-routes-'))
const { buildPodToolArgv, switchPlanPath, podToolRoute } = require('./pod-tool-routes.cjs')

const C = 'nld_for_eng'
const POD = 'pod-1-new-voices'
const quiet = { info () {} }

function call (tool, body, over = {}) {
  const ran = []
  const res = { code: 200, status (c) { this.code = c; return this }, json (b) { this.body = b; return this } }
  const handler = podToolRoute(tool, {
    gate: async () => ({ id: 'pods-test' }), databaseUrl: () => 'x', logger: quiet, podVisibility: async () => 'held',
    run: async (a) => { ran.push(a); return { exitCode: 0, stdout: '', stderr: '' } }, ...over,
  })
  return handler({ params: { courseCode: C }, body, contentEdit: over.contentEdit }, res).then(() => ({ res, ran }))
}

describe('arguments', () => {
  it('puts the course and stage first, and --go only on a publish apply', () => {
    expect(buildPodToolArgv('rerecord', C, { stage: 'publish', pod: POD, job: '#161', apply: true }).argv)
      .toEqual([C, 'publish', `--pod=${POD}`, '--job=#161', '--held-only', '--go'])
    expect(buildPodToolArgv('rerecord', C, { stage: 'snapshot', pod: POD, job: '#161', apply: true }).error).toBeTruthy()
    expect(buildPodToolArgv('rerecord', C, { stage: 'render', pod: POD, job: '#161' }).error).toBeTruthy()
  })
  it('splice needs named lines', () => {
    expect(buildPodToolArgv('splice', C, { pod: POD }).error).toBeTruthy()
    expect(buildPodToolArgv('splice', C, { pod: POD, orders: '22,24' }).argv).toEqual([C, `--pod=${POD}`, '--orders=22,24', '--held-only'])
    expect(buildPodToolArgv('splice', C, { pod: POD, orders: '22', recutEnglish: true }).argv).toEqual([C, `--pod=${POD}`, '--orders=22', '--recut-english', '--held-only'])
  })
  it('switch-clips takes no path', () => {
    expect(buildPodToolArgv('switch-clips', C, { pod: POD, plan: '/tmp/x.json' }).error).toBeTruthy()
    expect(buildPodToolArgv('switch-clips', C, { pod: POD, apply: true }).argv).toEqual([switchPlanPath(C, POD), '--held-only', '--apply'])
  })
  it('undo-clips takes only a rollback file name in this pod\'s own folder', () => {
    const file = 'switch-plan.rollback-2027-01-04T10-00-00-000Z.json'
    expect(buildPodToolArgv('undo-clips', C, { pod: POD, file, apply: true }).argv)
      .toEqual([path.join(path.dirname(switchPlanPath(C, POD)), file), '--held-only', '--apply'])
    for (const bad of ['switch-plan.json', '../' + file, '/tmp/' + file]) expect(buildPodToolArgv('undo-clips', C, { pod: POD, file: bad }).error).toBeTruthy()
  })
  it('leaves the older tools as they were', () => {
    expect(buildPodToolArgv('clone', C, { to: POD, apply: true }).argv)
      .toEqual([`--course=${C}`, `--to=${POD}`, '--visibility=held', '--apply'])
  })
})

describe('the handler', () => {
  it('records who and which pod before an apply runs, and does not run if that fails', async () => {
    const order = []
    const over = (record) => ({ run: async () => { order.push('run'); return { exitCode: 0, stdout: '', stderr: '' } }, contentEdit: { record, wroteNothing () {} } })
    await call('splice', { pod: POD, orders: '1', apply: true }, over(async (r) => { order.push(r.scope.pod_id) }))
    expect(order).toEqual([`${C}:${POD}`, 'run'])
    const failed = await call('splice', { pod: POD, orders: '1', apply: true }, over(async () => { throw new Error('no') }))
    expect(failed.res.code).toBe(503)
    expect(order.length).toBe(2)
  })
  it('refuses a pod that is not held', async () => {
    const { res, ran } = await call('splice', { pod: POD, orders: '1' }, { podVisibility: async () => 'live' })
    expect(res.code).toBe(409)
    expect(ran).toEqual([])
  })
  it('refuses the pods learners are given by name, even when they are marked held', async () => {
    const bodies = { splice: { orders: '1' }, 'switch-clips': {}, rerecord: { stage: 'snapshot', job: '#1' }, 'undo-clips': { file: 'splice.rollback-2027-01-04T10-00-00-000Z.json' } }
    for (const pod of ['pod-1', 'method-pod']) {
      for (const [tool, body] of Object.entries(bodies)) {
        const { res, ran } = await call(tool, { pod, ...body })
        expect([tool, res.code, ran.length]).toEqual([tool, 409, 0])
        expect(res.body.error).toMatch(/by name/)
      }
    }
  })
  it('applies only the plan that was dry run, and only for this pod', async () => {
    const file = switchPlanPath(C, POD)
    fs.writeFileSync(file, JSON.stringify({ podId: `${C}:pod-1`, rows: [] }))
    expect((await call('switch-clips', { pod: POD })).res.code).toBe(409)
    fs.writeFileSync(file, JSON.stringify({ podId: `${C}:${POD}`, rows: [] }))
    const dry = await call('switch-clips', { pod: POD })
    expect(dry.res.code).toBe(200)
    const planSha256 = dry.res.body.planSha256
    expect((await call('switch-clips', { pod: POD, apply: true })).res.code).toBe(409)
    expect((await call('switch-clips', { pod: POD, apply: true, planSha256 })).ran.length).toBe(1)
    fs.writeFileSync(file, JSON.stringify({ podId: `${C}:${POD}`, rows: [], edited: true }))
    expect((await call('switch-clips', { pod: POD, apply: true, planSha256 })).res.code).toBe(409)
  })
  it('refuses a second run while one is going, and frees the course after a failure', async () => {
    let finish
    const first = call('splice', { pod: POD, orders: '1' }, { run: () => new Promise((_, reject) => { finish = reject }) })
    await new Promise((resolve) => setImmediate(resolve))
    expect((await call('splice', { pod: POD, orders: '1' })).res.code).toBe(409)
    finish(new Error('stopped'))
    expect((await first).res.code).toBe(500)
    expect((await call('splice', { pod: POD, orders: '1' })).res.code).toBe(200)
  })
})
