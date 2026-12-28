# CLAUDE.md — Popty (ssi-dashboard-v7): the core; everything else is read on demand

This file is re-read on EVERY call of every worker, so it holds only what every turn needs and is capped at
**8,000 characters** (the landing door refuses growth past it, cs #686). Never append a ruling or history here.

| You need | Read |
|---|---|
| The full agent guide: every gate in detail, branch/staging-tier history, where things live, cross-repo map | `docs/claude/agent-guide.md` (grep it) |
| Working in `services/` (wiring, tests, sub-areas, conventions) | `docs/claude/services.md` |
| Working on pods (`tools/pods/`, the pods subsystem and its rulings) | `docs/claude/pods.md` |
| Course content canon | `course-methodology-canon.md`, `ralph-methodology.md`, `synonym-choice-architecture.md` (repo root) |
| Tom's rulings across the estate | `~/command-surface/tools/rulings "<words>"` |

## Code is the only truth (Tom, 2026-09-03)

Live code and the live database are the truth; markdown is history and is never cited as fact. Nothing in
`archive/` has standing. Capture what you learn as a test, a named function, or a comment at the decision point —
never a new `.md` explaining the system. Reports to Tom are published, not committed.

## Start here

1. `git fetch origin main`; don't build on a stale checkout.
2. Read `WORKLIST.md`; claim an item (`[ ]`→`[~] @you MM-DD`, commit only that line) before substantial work.

## Hard gates (detail and the incidents behind them: `docs/claude/agent-guide.md`)

- **Methodology rails:** ZUT (one known prompt → one target form); the known side is a controlled language;
  say known / target / seed, never "source"; quality over throughput. Read `course-methodology-canon.md` before
  fixing any content.
- **Never generate TTS** without a plan and explicit approval. Content passes end by QUEUEING an audio pass
  (`tools/course-optimization/queue-audio-pass.cjs`), never by rendering.
- **Audio has ONE route:** `POST /api/audio/render` on :3470 (or `tools/audio/render.cjs`). Never import
  `services/tts-service.cjs` or write a render script; a refusal is the answer, never retry.
- **Never delete generated assets** without a deletion plan + approval. **Make before break**: new clip generated
  and verified before the old one is touched.
- **Pods:** never edit a live pod in place (migration protocol, `docs/pods/pod-migration-protocol.md`); never render
  pod audio from unread drafted text (`docs/pods/text-approval-policy-2026-08-16.md`).
- **Course content is written only through Popty's routes** (DB-enforced, job #388; list in
  `services/shared/content-write-surfaces.cjs`). Every write carries an editor identity; a SQL sweep names itself
  with `serviceIdentity()` + `recordContentEdit()`; never backfill attribution.
- **No hand-written code against the database** (Tom's HARD RULE 2026-10-14): only Popty routes, committed
  `services/shared` helpers and committed tools run unchanged. `.env.psql` is the capped `agent_script` login.
- **"Welsh" means the current courses** (`cym_nv2_for_eng`, `cym_sv2_for_eng`); a retired one needs `--retired`. Ask
  `services/shared/current-course.cjs`. A course switch is finished only when `node tools/course-copy/course-switch.cjs
  <old course> --finish` accepts it: it lists everything in Popty and the learning app still reading the old one.
- **Never restart Popty's units by hand**: `node tools/deploy/restart-hold.cjs request --why "…"`.
- **Never use `@anthropic-ai/sdk`**: LLM calls go through the Claude CLI (`services/shared/claude-cli.cjs`).
- Preference, not rule: Cartesia over Azure where a Cartesia voice exists; voice config is the course builder's call.

## Cost and live learners (Tom, 2026-12-13: nobody decides without knowing the cost)

- **Builds cost money on Vercel.** We build on our own box; popty.app is built on watson-1 and uploaded prebuilt.
  Never add a Vercel build, preview or rebuild loop (detail: command-surface `ops/VERCEL-BUILD-GATES.md`).
- **The DB is the live learners' DB.** Every query Popty runs shares it with real lessons; a long query has crashed
  it before. Agent logins stop at 5 s per statement and 5 s per lock wait; the owner login is the migration window
  only (`ops/DB-ROLE-TIMEOUTS.md`). Analysis, stats and estate-wide scans run on the NIGHTLY COPY, not live.
- **Learner data is never wiped or overwritten**; sweeps only raise or add.
- **TTS and LLM credits cost per use**: count and price before any bulk run; the render route's spend guard is final.
- **The learning app's audio is served from Cloudflare R2, not AWS S3** — write new clips where the render route
  puts them; never point anything new at S3.
- Anything that emails or messages learners is real. No ad/tracking SDK in anything learners touch.

## Where work lands

Branch from `origin/main` and land on **`main`** directly (Tom, 2026-10-08; the staging tier is switched off, not
deleted). Fast-forward push only, never force. Nothing auto-merges. popty.app ships from `main` via
`popty-prod-deploy.timer` (urgent: `[hotfix]` subject or `systemctl --user start popty-prod-ship-now`). Never commit
onto someone else's branch; verify the branch in the same step as commit/push; stage explicit paths.

## File placement

Never create files in repo root. Evidence goes to `~/ssi-evidence/…` (`tools/lib/evidence-path.cjs`), never the
tracked tree. `scripts/` is the gitignored workspace; `tools/` is committed shared utilities.

## Where things live (pointers)

Estate facts: `GET /api/estate-map` (:3470). Course content is Supabase (`course_seeds` / `course_legos` /
`course_practice_phrases` / `course_audio`), never `lego_*.json`. The learning app reads Supabase directly, not the
manifest. Schema snapshot: `ssi-learning-app/supabase/schema.sql`. Seed submission: `POST /api/seed/complete`
(course-builder :3471). Services and ports: read `services/` and `ops/systemd/`, not a list.
