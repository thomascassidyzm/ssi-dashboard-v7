/**
 * Seed 194 (C0194, the same sentence as seed 68) is left out of NEW courses (Aran, 16 Dec 2026): the slot stays
 * empty, 195+ keep their numbers, and a course laid without it still counts as complete one row short.
 * Courses that have the row count exactly as before.
 *
 * Run: npx vitest run services/course-builder/lib/retired-seed-slot
 */
import { describe, it, expect, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'

process.env.SSI_CLAUDE_SPAWN_LOG = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'retired-slot-')), 'spawns.jsonl')

const { withoutRetiredSlots, emptyRetiredSlots } = require('./canonical-source.cjs')
const { getBuildProgress, checkBuilds } = require('./build-manager.cjs')
const { finalizeJob } = require('./build-job-runtime.cjs')
const { detectCurrentStage } = require('./pipeline.cjs')
const briefs = require('../../briefs/shared.cjs')
const generateBuildTeamOrchestratorBrief = require('../../briefs/build-team-orchestrator.cjs')

function fake(tables) {
  return {
    from(table) {
      const filters = []
      let op = 'select', payload = null, head = false, one = false
      const run = () => {
        const hit = (tables[table] ||= []).filter((r) => filters.every((f) => f(r)))
        if (op === 'update') { hit.forEach((r) => Object.assign(r, payload)); return { data: hit, error: null } }
        if (head) return { data: null, count: hit.length, error: null }
        return { data: one ? hit[0] || null : hit, error: null }
      }
      const q = {
        select(_c, o) { head = !!o?.head; return q },
        update(p) { op = 'update'; payload = p; return q },
        eq(k, v) { filters.push((r) => r[k] === v); return q },
        neq(k, v) { filters.push((r) => r[k] !== v); return q },
        in(k, vs) { filters.push((r) => vs.includes(r[k])); return q },
        not(k) { filters.push((r) => r[k] != null); return q },
        order() { return q }, limit() { return q },
        single() { one = true; return q }, maybeSingle() { one = true; return q },
        then(res, rej) { return Promise.resolve().then(run).then(res, rej) },
      }
      return q
    },
  }
}

const canonical = Array.from({ length: 668 }, (_, i) => {
  const n = String(i + 1).padStart(4, '0')
  return { seed_number: i + 1, seed_id: `S${n}`, canonical_id: `C${n}`, source_text: `Seed ${i + 1}.` }
})
const COURSE = 'xxx_for_eng'

/** A course whose rows are `rows`, built up to seed `builtTo` except `undone`. */
function course(rows, { seedCount = 300, builtTo = seedCount, undone = [], jobs = [] } = {}) {
  const tables = {
    courses: [{ course_code: COURSE, seed_count: seedCount }],
    course_seeds: rows.map((r) => ({
      course_code: COURSE, seed_number: r.seed_number, target_text: 'x',
      decomposed_at: r.seed_number <= builtTo && !undone.includes(r.seed_number) ? '2026-12-29' : null,
    })),
    build_jobs: jobs,
  }
  return { tables, ctx: { supabase: fake(tables), config: {} } }
}
const newRows = () => withoutRetiredSlots(canonical, null)
let nextJob = 0
const job = (total_seeds, pass = 'build-team') => ({
  id: `j${++nextJob}`, course_code: COURSE, pass, status: 'running', total_seeds, started_at: new Date().toISOString(), metadata: {},
})

describe('new course: seed 194 left out', () => {
  it('drops only 194 and renumbers nothing', () => {
    const rows = newRows()
    expect(rows).toHaveLength(667)
    expect(rows.find((r) => r.seed_number === 194)).toBeUndefined()
    expect(rows.find((r) => r.seed_number === 68).source_text).toBe('Seed 68.')
    expect(rows.filter((r) => r.seed_number > 194)).toEqual(canonical.slice(194))
  })

  it.each([[300, 299], [668, 667]])('target %i is complete at %i rows', async (seedCount, built) => {
    const { ctx } = course(newRows(), { seedCount })
    expect(await getBuildProgress(ctx, COURSE)).toEqual({ completed: built, total: built, isComplete: true })
    expect(await detectCurrentStage(ctx.supabase, COURSE)).toBe('complete')
  })

  it('is NOT complete with a real seed still to build', async () => {
    const { ctx } = course(newRows(), { undone: [250] })
    expect((await getBuildProgress(ctx, COURSE)).isComplete).toBe(false)
    expect(await detectCurrentStage(ctx.supabase, COURSE)).toBe('decompose')
  })

  it('a target below 194 is untouched', async () => {
    const { ctx } = course(newRows(), { seedCount: 100 })
    expect((await getBuildProgress(ctx, COURSE)).total).toBe(100)
  })

  it.each([['build-team', 300], ['translate', 668]])('the build manager completes a %s job', async (pass, total) => {
    const j = job(total, pass)
    const { ctx } = course(newRows(), { jobs: [j] })
    await checkBuilds(ctx)
    expect(j.status).toBe('complete')
  })

  it('a clean builder exit is booked complete, with no restart asked for', async () => {
    const j = job(300)
    const { ctx } = course(newRows(), { jobs: [j] })
    const decideResume = vi.fn()
    const r = await finalizeJob(ctx, j, { exitCode: 0, decideResume })
    expect(r.outcome.status).toBe('complete')
    expect(decideResume).not.toHaveBeenCalled()
  })

  it('the builder is not asked for 194', async () => {
    const { ctx } = course(newRows(), { undone: [193, 194, 195] })
    briefs.setSupabase(ctx.supabase)
    const brief = await generateBuildTeamOrchestratorBrief(COURSE, { target: '300' })
    expect(brief).toContain('seeds=193,195"')
    expect(brief).toContain('**Target**: 299 seeds total')
  })
})

describe('courses that have seed 194: nothing changes', () => {
  it('built course still needs all 300', async () => {
    const { ctx } = course(canonical)
    expect(await getBuildProgress(ctx, COURSE)).toEqual({ completed: 300, total: 300, isComplete: true })
  })

  it('194 translated but not built is still owed: 299 of 300 is not complete', async () => {
    const j = job(300)
    const { ctx } = course(canonical, { undone: [194], jobs: [j] })
    expect(await getBuildProgress(ctx, COURSE)).toEqual({ completed: 299, total: 300, isComplete: false })
    await checkBuilds(ctx)
    expect(j.status).toBe('running')
    expect((await finalizeJob(ctx, j, { exitCode: 0 })).outcome.status).not.toBe('complete')
    briefs.setSupabase(ctx.supabase)
    const brief = await generateBuildTeamOrchestratorBrief(COURSE, { target: '300' })
    expect(brief).toContain('seeds=194"')
    expect(brief).toContain('- **Target**: 300 seeds total\n')
  })

  it('a course on its own list (Welsh) keeps its 194', () => {
    const list = canonical.map(({ seed_number, source_text }) => ({ seed_number, source_text }))
    expect(withoutRetiredSlots(list, 'L1')).toBe(list)
  })
})

describe('no rows, or a failed read: counts as before', () => {
  it('returns no empty slots', async () => {
    expect(await emptyRetiredSlots(fake({}), COURSE, 300)).toEqual([])
    const broken = { from: () => { throw new Error('down') } }
    expect(await emptyRetiredSlots(broken, COURSE, 300)).toEqual([])
  })
})
