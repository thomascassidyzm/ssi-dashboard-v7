# services/ — the core (full guide: `docs/claude/services.md`, read on demand)

Capped like the root CLAUDE.md (cs #686): pointers only, never append rulings here.

- CommonJS `.cjs` only (`package.json` is `"type": "module"`); new files get `.cjs`.
- HTTP features are routers mounted into `production-api.cjs` under `/api/production/:courseCode/...` (that is what
  fires the course-scope auth gate), not new processes. Content-writing routes go in
  `shared/content-write-surfaces.cjs` or the drift test fails.
- Rules are pure functions plus a test; check `shared/` before writing a rule it may already own (provider ladder:
  `shared/tts-provider-policy.cjs`).
- Tests are co-located; run only the file you touched. Some `*.test.cjs` are plain `node` scripts (see
  `vite.config.js` `test.exclude`).
- Several `package.json` scripts point at files that no longer exist — verify before relying on one.
