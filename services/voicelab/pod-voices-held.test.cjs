/**
 * A POD PICK SHOWS AT ONCE WITHOUT REBUILDING THE LIST (cs #283, 2026-12-29).
 * Saving a pick used to drop the held list, and the next read rebuilt every
 * language while the person waited (28.8 s measured). Stub database only.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import express from 'express'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)

// The first GET must do its stamp check every time, so a moved source is seen at once.
process.env.VOICELAB_STAMP_CHECK_MS = '0'

// pod-sync builds its own live client; the list only needs these two from it.
const podSyncPath = require.resolve('../../tools/pod-sync.cjs')
require.cache[podSyncPath] = {
  id: podSyncPath, filename: podSyncPath, loaded: true,
  exports: { loadVoicePools: async () => ({}), poolKeysForCourse: () => ({ target: 'nld', known: 'eng' }) },
}
const { mount } = require('./router.cjs')

const OLD = { provider: 'cartesia', voice_id: 'old' }
const state = {
  picks: { nld: { f: { ...OLD, name: 'Old' } } },
  courses: [{ course_code: 'nld_for_eng', target_lang: 'nld', known_lang: 'eng', display_name: 'Dutch for English', status: 'live' }],
  pods: [{ id: 'nld:pod-1', course_code: 'nld_for_eng', slug: 'pod-1', pod_type: 'core', visibility: 'live', speakers: { Anna: { gender: 'f', target: OLD } } }],
  sentenceReads: 0,
  building: 0,
  mostBuilding: 0,
  failBuild: false,
}

function from (table) {
  const answer = async () => {
    if (table === 'courses') return { data: state.courses, error: null }
    if (table === 'listening_pods') return { data: state.pods, error: null }
    if (table === 'app_config') return { data: { value: structuredClone(state.picks) }, error: null }
    if (table === 'listening_pod_sentences') {
      state.sentenceReads++
      state.mostBuilding = Math.max(state.mostBuilding, ++state.building)
      await new Promise((r) => setTimeout(r, 20))
      state.building--
      if (state.failBuild) return { data: null, error: { message: 'statement timeout' } }
    }
    return { data: [], error: null }
  }
  const q = { then: (ok, no) => answer().then(ok, no) }
  for (const m of ['select', 'eq', 'in', 'order', 'limit', 'range', 'maybeSingle']) q[m] = () => q
  q.upsert = async (row) => { state.picks = structuredClone(row.value); return { error: null } }
  return q
}

let server, base
beforeAll(async () => {
  const app = express()
  app.use(express.json())
  const user = async () => ({ email: 'test@ssi' })
  mount(app, { requireAdmin: user, requireDashboardUser: user, logger: { log () {} }, supabase: () => ({ from }) })
  await new Promise((r) => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/voicelab/pod-voices`
})
afterAll(() => server && server.close())

const save = (voice_id) => fetch(`${base}/nld/pick`, {
  method: 'PUT', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ gender: 'f', voice: { provider: 'cartesia', voice_id } }),
})
const read = async (headers = {}) => {
  const res = await fetch(base, { headers })
  return { status: res.status, etag: res.headers.get('etag'), body: res.status === 200 ? await res.json() : null }
}
const slot = (r) => r.body.languages[0].slots[0]

describe('the held pod-voices list', () => {
  it('shows a saved pick on the next read, without a rebuild or a 304', async () => {
    const before = await read()
    expect(slot(before)).toMatchObject({ pick: { voice_id: 'old' }, drifted: false })
    expect((await read({ 'if-none-match': before.etag })).status).toBe(304)
    const builds = state.sentenceReads

    expect((await save('new')).status).toBe(200)
    const after = await read({ 'if-none-match': before.etag })
    expect(slot(after)).toMatchObject({ pick: { voice_id: 'new' }, drifted: true })
    expect(state.sentenceReads).toBe(builds)

    expect((await fetch(`${base}/nld/pick?gender=f`, { method: 'DELETE' })).status).toBe(200)
    const cleared = await read()
    expect(slot(cleared).pick).toBe(null)
    expect(cleared.body.summary).toMatchObject({ picked: 0, unpicked: 1 })
    expect(state.sentenceReads).toBe(builds)
  })

  it('a pick saved while a rebuild runs is in its answer, and only one rebuild runs', async () => {
    state.mostBuilding = 0
    const builds = state.sentenceReads
    const slow = fetch(`${base}?refresh=1`).then((r) => r.json())
    await new Promise((r) => setTimeout(r, 8))
    await save('during')
    const [a, b] = await Promise.all([slow, fetch(`${base}?refresh=1`).then((r) => r.json())])
    expect(a.languages[0].slots[0].pick.voice_id).toBe('during')
    expect(b.languages[0].slots[0].pick.voice_id).toBe('during')
    expect(state.mostBuilding).toBe(1)
    expect(state.sentenceReads).toBe(builds + 1)
  })

  it('a failed rebuild keeps the old list, with the live pick on it', async () => {
    const good = await read()
    state.courses = [{ ...state.courses[0], display_name: 'Dutch (new) for English' }]
    state.failBuild = true
    await save('after-failure')
    const kept = await read()
    expect(kept.status).toBe(200)
    expect(kept.body.builtAt).toBe(good.body.builtAt)
    expect(slot(kept).pick.voice_id).toBe('after-failure')

    state.failBuild = false
    expect((await read()).body.languages[0].label).toBe('Dutch (new)')
  })
})
