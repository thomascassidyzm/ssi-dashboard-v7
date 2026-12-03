# tools/pods/ — the core (full guide and live rulings: `docs/claude/pods.md`, read on demand)

Capped like the root CLAUDE.md (cs #686): pointers only, never append rulings here.

1. Never edit a live pod in place: `pod-state-migrate.cjs` plans, `pod-switchover.cjs` applies in one transaction.
2. Make before break: the live pod is renamed (`pod-1-retired-<stamp>`), never deleted; audio ids carried across.
3. Ask `serving-slug.cjs` before any write.
4. Never render audio from unread drafted target text (`services/pod-text-approval.cjs`).
5. A tool writing over SQL names itself: `serviceIdentity('tools/pods/<file>.cjs')` + `recordContentEdit()`.

Find a tool by grepping headers, not filenames: `grep -l "<what you mean>" tools/pods/*.cjs | xargs -n1 head -30`.
