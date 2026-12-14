/**
 * Spend cap + cost estimate for a course-build Start (cs #176·AV).
 * The builder refuses any Start without a spend cap (SPEND_CAP_REQUIRED, cs #169·AV, after the 13 Dec weekend
 * drain). This prices the requested seed range so the person pressing Start sees the cost beside the cap.
 *
 * tokens = input + output + cache writes + cache reads (services/shared/claude-usage.cjs) — the same sum the
 * builder enforces the cap against.
 */

// HEURISTIC, NOT MEASURED (cs #176·AV, 14 Dec): per-seed token logging only began in 54ef620fd and no build has
// run since, so there is no history to divide. 1M tokens/seed is a deliberate guess (a builder call runs ~35-52k
// tokens incl. cache reads per the 4 Nov burn report; ~20-30 calls a seed with gates and retries). Replace with
// the measured figure as soon as last_stop.tokens_used exists — measuredTokensPerSeed() does that automatically.
export const HEURISTIC_TOKENS_PER_SEED = 1_000_000

// Default range when nothing else is asked: a short, cheap run, never the whole remaining course.
export const DEFAULT_SEEDS_PER_RUN = 20

/** Tokens per seed from the last run, or null when it can't be measured. */
export function measuredTokensPerSeed(lastStop) {
  const t = Number(lastStop?.tokens_used)
  const from = Number(lastStop?.seeds_at_start)
  const to = Number(lastStop?.seeds_at_stop)
  if (!(t > 0) || !Number.isFinite(from) || !Number.isFinite(to) || to - from < 3) return null
  return Math.round(t / (to - from))
}

/** { seeds, perSeed, source, estimate, defaultCap } for building from `done` up to `target`. */
export function estimateRun({ done = 0, target = 0, lastStop = null } = {}) {
  const seeds = Math.max(0, (Number(target) || 0) - (Number(done) || 0))
  const measured = measuredTokensPerSeed(lastStop)
  const perSeed = measured || HEURISTIC_TOKENS_PER_SEED
  const estimate = seeds * perSeed
  // Default cap = estimate × 1.2, rounded up to the next million.
  const defaultCap = Math.max(1_000_000, Math.ceil((estimate * 1.2) / 1_000_000) * 1_000_000)
  return { seeds, perSeed, source: measured ? 'measured (last run)' : 'heuristic — not yet measured', estimate, defaultCap }
}

export function fmtTokens(n) {
  if (!Number.isFinite(n)) return '?'
  return n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n)
}

/** Body fields for /api/build/team-start; throws when there is no cap so nothing goes out uncapped. */
export function spendCapBody(capTokens, capSpawns) {
  const tokens = parseInt(capTokens, 10) > 0 ? parseInt(capTokens, 10) : null
  const spawns = parseInt(capSpawns, 10) > 0 ? parseInt(capSpawns, 10) : null
  if (!tokens && !spawns) throw new Error('Set a spend cap (tokens and/or spawns) before starting — nothing was started.')
  return { spend_cap: { tokens, spawns } }
}

/** Plain message for the builder's cap refusals. */
export function capErrorMessage(body) {
  if (body?.code === 'SPEND_CAP_REQUIRED') return `Spend cap needed: ${body.error}`
  if (body?.code === 'SPEND_CAP_REACHED') return `Spend cap reached: ${body.error}`
  return body?.error || null
}
